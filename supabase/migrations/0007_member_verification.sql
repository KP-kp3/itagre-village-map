-- ITAGRE Village Map: Discordサーバーの会員確認をDB側でも強制する
--
-- これまでは src/app/auth/callback/route.ts のギルド確認（ログイン画面での1回の確認）だけが
-- 会員/非会員の境目で、RLSは「ログイン済みか(auth.uid() is not null)」しか見ていなかった。
-- そのため、メールアドレスでの登録など callback を通らずにセッションを得る方法があると、
-- 非会員でも全員の登録情報を読めてしまっていた（2026-12-18にメール登録が有効だったことを確認し、無効化済み）。
--
-- 対策として「会員確認済み」の記録(member_verifications)を設け、閲覧・投稿はその記録がある人だけに許す。
-- この表はRLS有効・ポリシー無しのため、ブラウザ(anon/authenticated)からは読み書きできず、
-- サーバー専用のservice_roleキーを使う callback だけが書き込める。
-- ログインのたびに callback がギルド参加を確認し、会員なら記録・非会員なら記録を削除する。

create table if not exists public.member_verifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now()
);

alter table public.member_verifications enable row level security;
-- ポリシーは意図的に作らない（service_role以外は一切アクセス不可）

-- 現在のユーザーが会員確認済みか。security definerでmember_verificationsのRLSを介さず参照する
create or replace function public.is_verified_member()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.member_verifications where user_id = auth.uid()
  );
$$;

revoke all on function public.is_verified_member() from public;
grant execute on function public.is_verified_member() to anon, authenticated;

-- 既存ユーザーの移行：マップ登録またはスポット登録をしたことがある人は、
-- 過去にログイン時のギルド確認を通った会員とみなして記録する。
-- それ以外（ログインしただけの人、ギルド確認で弾かれた非会員）は記録しない。
-- 該当者は次回ログインし直した時点で確認・記録される。
insert into public.member_verifications (user_id)
select u.id
from auth.users u
where coalesce(u.raw_app_meta_data ->> 'provider', '') = 'discord'
  and (
    exists (select 1 from public.villagers v where v.user_id = u.id)
    or exists (select 1 from public.spots s where s.user_id = u.id)
  )
on conflict (user_id) do nothing;

-- =========================================================
-- 閲覧：会員確認済みの人だけ（自分自身の行は確認前でも読める。
-- ヘッダーのアイコン表示や「マップに登録済みか」の判定に使うため）
-- =========================================================
drop policy if exists "villagers_select_authenticated" on public.villagers;
create policy "villagers_select_members"
  on public.villagers for select
  using (public.is_verified_member() or auth.uid() = user_id);

drop policy if exists "spots_select_authenticated" on public.spots;
create policy "spots_select_members"
  on public.spots for select
  using (public.is_verified_member());

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_members"
  on public.profiles for select
  using (public.is_verified_member() or auth.uid() = id);

-- =========================================================
-- 投稿・編集・削除：本人かつ会員確認済み（管理者は従来どおり全件可）
-- =========================================================
drop policy if exists "villagers_insert_own" on public.villagers;
create policy "villagers_insert_own"
  on public.villagers for insert
  with check (auth.uid() = user_id and public.is_verified_member());

drop policy if exists "villagers_update_own_or_admin" on public.villagers;
create policy "villagers_update_own_or_admin"
  on public.villagers for update
  using ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin())
  with check ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin());

drop policy if exists "villagers_delete_own_or_admin" on public.villagers;
create policy "villagers_delete_own_or_admin"
  on public.villagers for delete
  using ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin());

drop policy if exists "spots_insert_own" on public.spots;
create policy "spots_insert_own"
  on public.spots for insert
  with check (auth.uid() = user_id and public.is_verified_member());

drop policy if exists "spots_update_own_or_admin" on public.spots;
create policy "spots_update_own_or_admin"
  on public.spots for update
  using ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin())
  with check ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin());

drop policy if exists "spots_delete_own_or_admin" on public.spots;
create policy "spots_delete_own_or_admin"
  on public.spots for delete
  using ((auth.uid() = user_id and public.is_verified_member()) or public.is_admin());

-- プロフィール画像のアップロード・上書き・削除も会員確認済みの本人のみ
drop policy if exists "villager_photos_insert_own" on storage.objects;
create policy "villager_photos_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'villager-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_verified_member()
  );

drop policy if exists "villager_photos_update_own" on storage.objects;
create policy "villager_photos_update_own"
  on storage.objects for update
  using (
    bucket_id = 'villager-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_verified_member()
  );

drop policy if exists "villager_photos_delete_own" on storage.objects;
create policy "villager_photos_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'villager-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_verified_member()
  );

-- 確認用：移行で記録された人数
select count(*) as verified_members from public.member_verifications;
