import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// API Route用。リクエストしてきた人が会員確認済みの村民でなければ401を返す。
// 場所検索API(src/app/api/geocode/)は有料のGoogle Places等をサーバー側で呼ぶため、
// 誰でも呼べると第三者に無料枠を使い切られたり課金されたりするおそれがある。
// 判定はDB側のis_verified_member()に任せる（PostgRESTがログインのトークンの署名を検証するため、
// Cookieを偽造しても通らない）
export async function rejectIfNotMember(): Promise<NextResponse | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_verified_member");
  if (error || data !== true) {
    return NextResponse.json({ error: "members only" }, { status: 401 });
  }
  return null;
}

// 検索語の長さの上限。地名・施設名としては十分で、極端に長い入力を外部APIへ流さない
export const MAX_QUERY_LENGTH = 100;
