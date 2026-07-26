import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// 会員制コミュニティのため、ITAGRE VillageのDiscordサーバーの現メンバーかどうかを
// ログインのたびに確認する（退会者が引き続きログインできてしまわないように）。
// サーバーを退出した瞬間ではなく、次にログインを試みたタイミングでのブロックになる点に注意
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID;

// 診断用（原因特定後に削除する）。このトークンに実際どのスコープが付与されているかを
// Discord自身に確認する。guildsスコープの有無を直接確認できる
async function logGrantedScopes(providerToken: string) {
  try {
    const res = await fetch("https://discord.com/api/oauth2/@me", {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    const body = await res.text();
    console.log("guild check: oauth2/@me", res.status, body);
  } catch (err) {
    console.log("guild check: oauth2/@me fetch failed", err);
  }
}

async function isGuildMember(
  providerToken: string,
  guildId: string,
): Promise<boolean> {
  await logGrantedScopes(providerToken);
  try {
    const res = await fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    // Discord API側の一時的な不調でログイン不能になるのを避けるため、
    // 確認自体が失敗した場合はブロックしない(fail-open)
    if (!res.ok) {
      console.log("guild check: discord API error", res.status);
      return true;
    }
    const guilds = (await res.json()) as { id: string }[];
    const member = guilds.some((g) => g.id === guildId);
    // 診断用ログ（原因特定後に削除する）。トークン自体は出さず、比較対象のIDのみ記録する
    console.log("guild check:", {
      configuredGuildId: guildId,
      returnedGuildIds: guilds.map((g) => g.id),
      member,
    });
    return member;
  } catch {
    return true;
  }
}

// Discord OAuthからのリダイレクト先。認可コードをセッションに交換する。
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const providerToken = data.session?.provider_token;
      // 診断用ログ（原因特定後に削除する）
      console.log("guild check: providerToken present?", !!providerToken);
      if (DISCORD_GUILD_ID && providerToken) {
        const member = await isGuildMember(providerToken, DISCORD_GUILD_ID);
        if (!member) {
          await supabase.auth.signOut();
          return NextResponse.redirect(`${origin}/?error=not_member`);
        }
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
    console.error("auth callback error:", error.message);
  }

  return NextResponse.redirect(`${origin}/`);
}
