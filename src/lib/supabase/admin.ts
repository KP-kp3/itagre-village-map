import { createClient } from "@supabase/supabase-js";

// サーバー専用。RLSを無視して書き込めるservice_roleキーを使うため、
// 絶対にクライアントコンポーネント("use client")からimportしないこと。
// SUPABASE_SERVICE_ROLE_KEY には NEXT_PUBLIC_ を付けない（付けるとブラウザに漏れる）。
// 用途は会員確認の記録(public.member_verifications)の書き込みのみ
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
