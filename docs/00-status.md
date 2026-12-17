# イタビ村民マップ 進み具合（2026-12-18 時点）

会員がお気に入りの場所（ドッグラン・カフェ・駅など）を共有する会員限定マップ。自宅の場所を載せるものではない。
仕様の正は `CLAUDE.md`、Next.js 16 の注意は `AGENTS.md`。

## 構成
- Next.js 16.5（App Router・TypeScript）＋ Supabase（DB・認証・Storage・RLS、無料枠）＋ MapLibre GL / MapTiler ＋ Tailwind
- 本番：https://itagre-village-map.vercel.app/ （GitHub の master へ push すると Vercel が自動で公開）
- ログインは Discord OAuth のみ（Supabase の Email ログインは 2026-12-18 に無効化。**再び有効にしない**）
- 閲覧・投稿は「会員確認済み」の人だけ（migration 0007。下記）
- 開発用サーバーは `wi/.claude/launch.json` の `itagre-map`（ポート 4420）

## できていること
- 2026-07-20 MVP（ログイン・マップ登録・プロフィール編集・ピン設置・スポット登録・一覧・検索・都道府県フィルター。CLAUDE.md のフェーズ1〜8）
- 2026-07-21 場所検索（Google Places → Yahoo! → MapTiler → Nominatim の順に試す）、入力中の候補表示、現在地ボタン
- 2026-07-21〜24 Instagram リンク・誕生日（任意）、Discord アプリ内ブラウザで開いたときの注意表示
- 2026-07-25〜30 ズーム時のピンずれ修正、ポップアップに「この場所へズーム」
- 2026-09-15 プロフィール保存に失敗したときエラーを出すように修正
- 2026-12-17 地図が真っ白になる不具合を修正（コミット b59cb7d）
  - 原因：12/4 のセキュリティ作業で MapTiler の鍵の許可サイトを `localhost` だけにしたため、本番が 403 で断られていた（Claude が「未公開」と思い込んで案内したミス）。許可サイトに `itagre-village-map.vercel.app` を追加して解決
  - 再発防止：地図データの取得に失敗しても MapTiler → OpenFreeMap → 背景だけ の順に切り替え、真っ白にならない（`src/lib/mapBrandStyle.ts`）
- 2026-12-18 セキュリティ対策（コミット d178cad、本番で会員ログインの動作確認済み）
  - Supabase の Email ログインが有効で、メール登録すれば非会員でも全員の情報を読めた → Email ログインを無効化
  - 会員確認を DB 側でも強制：`member_verifications` 表＋`is_verified_member()`（migration 0007、本番に適用済み。既存の村民 33 人を確認済みとして記録）。ログイン時に `SUPABASE_SERVICE_ROLE_KEY`（Vercel の Production に設定済み、Sensitive）で記録・削除する
  - 記録の無いログイン中の人には「ログインし直す」案内を出す（`MemberCheckNotice.tsx`）
  - 場所検索 API（3本）を会員限定に（未ログインは 401）。検索語は 100 文字まで
  - ログイン後の戻り先パラメータ（`next`）を廃止（別サイトへ飛ばす悪用を防ぐ）
  - Next.js 16.2→16.5.3、MapLibre 5.24.2 に更新（npm audit 0 件）

## 残っていること（優先度順）
1. **メールで登録された人がいないかの確認**：Supabase の SQL Editor で次を実行し、0 なら問題なし。1 以上なら中身を確かめて削除を検討
   `select count(*) from auth.users where raw_app_meta_data->>'provider' is distinct from 'discord';`
2. **MapTiler の鍵を開発用と本番用に分ける**：今は1本の鍵に `localhost` と本番URLの両方を許可している。`localhost` は誰でも名乗れるので本番の鍵には残さない方がよい。手順：開発用の鍵を新しく作り `localhost` のみ許可 → `.env.local` を開発用に差し替え → 本番の鍵から `localhost` を外す（この順番で）
3. **画像の置き場所（villager-photos）を画像専用にする**：バケットに `allowed_mime_types`（jpeg/png/webp/gif）を設定する。今は画面側でしか制限していない
4. **アップロード画像の一覧を外から見えなくする**：`villager_photos_select_all` ポリシーを外す（公開バケットなので画像の表示には不要。今は写真の持ち主のユーザーIDの一覧が見える）
5. **名前・場所名・スポット名・説明に文字数の上限**：DB の check 制約で付ける（今は紹介文 100 字だけ）
6. **場所検索をシンプルにする**：5サービス → Yahoo! と OpenStreetMap(Nominatim) の2つに絞る案。Google は 12/4 時点で 403 のままで、入力中の候補表示は 7 月から動いていない可能性が高い。絞ると Google の鍵・課金の心配も消える。Nominatim は利用ルール上、アプリ名入りの User-Agent を送る必要がある（今は未対応）
7. **無料の地図（OpenFreeMap）に切り替わったときに地名が英語で出る**：`preferJapaneseLabel()` が `name:en` しか置き換えていない。`name:latin`・`name_en` も対象にすれば直る
8. 以前からの残り
   - スポットの編集・削除の画面：CLAUDE.md では「未実装」だが、git log には 07-20 に「spot edit/delete」のコミットがある → 実際の状態を確かめる
   - `src/types/database.ts` は手書き → `supabase gen types typescript` の出力に置き換える
   - 管理者に上げる画面がない（今は SQL を直接実行）。村民ピンの都道府県は近い値で出している

## 最初に開くファイル
`CLAUDE.md`、`src/components/home/HomeScreen.tsx`、`src/components/map/VillageMap.tsx`、`src/app/auth/callback/route.ts`、`src/app/api/geocode/route.ts`、`supabase/migrations/`、`.env.local.example`（必要な環境変数の名前）
