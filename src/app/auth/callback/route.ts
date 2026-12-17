import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

// 会員制コミュニティのため、ITAGRE VillageのDiscordサーバーの現メンバーかどうかを
// ログインのたびに確認する（退会者が引き続きログインできてしまわないように）。
// サーバーを退出した瞬間ではなく、次にログインを試みたタイミングでのブロックになる点に注意。
//
// 確認結果は public.member_verifications に記録し、DB側のRLSはこの記録がある人にだけ
// 閲覧・投稿を許す(supabase/migrations/0007_member_verification.sql)。
// こうしておくことで、このcallbackを通らずにセッションを得る方法があったとしても、
// 会員確認を通っていない人はデータを読めない
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID;

// true: 会員 / false: 非会員 / null: 確認できなかった(Discord API側の不調等)
async function checkGuildMembership(
  providerToken: string,
  guildId: string,
): Promise<boolean | null> {
  try {
    const res = await fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    if (!res.ok) return null;
    const guilds = (await res.json()) as { id: string }[];
    return guilds.some((g) => g.id === guildId);
  } catch {
    return null;
  }
}

async function recordMembership(userId: string, isMember: boolean) {
  const admin = createAdminClient();
  if (!admin) {
    console.error(
      "SUPABASE_SERVICE_ROLE_KEY が未設定のため会員確認を記録できません",
    );
    return;
  }
  const { error } = isMember
    ? await admin
        .from("member_verifications")
        .upsert({ user_id: userId, verified_at: new Date().toISOString() })
    : await admin.from("member_verifications").delete().eq("user_id", userId);
  if (error) console.error("member verification write failed:", error.message);
}

// Discord OAuthからのリダイレクト先。認可コードをセッションに交換する。
// ログイン後の戻り先はトップページ固定（戻り先をURLパラメータで受け取ると、
// 別サイトへ飛ばすリンクに悪用される余地があるため受け付けない）
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      // ギルドIDが未設定(ローカル開発等)の場合は確認自体を行わず会員扱いにする
      let membership: boolean | null = true;
      if (DISCORD_GUILD_ID) {
        const providerToken = data.session?.provider_token;
        membership = providerToken
          ? await checkGuildMembership(providerToken, DISCORD_GUILD_ID)
          : null;
      }

      if (membership === false) {
        await recordMembership(data.user.id, false);
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/?error=not_member`);
      }
      // 確認できなかった場合(null)は記録を変えない。過去に確認済みの会員はそのまま使え、
      // 初めての人は会員確認が済むまでデータが見えない（画面に再ログインの案内が出る）
      if (membership === true) {
        await recordMembership(data.user.id, true);
      }
      return NextResponse.redirect(`${origin}/`);
    }
    console.error("auth callback error:", error?.message);
  }

  return NextResponse.redirect(`${origin}/`);
}
