# イタビ村民マップ 進み具合（2026-12-10 時点で整理）

会員がお気に入りの場所（ドッグラン・カフェ・駅など）を共有する会員限定マップ。自宅の場所を載せるものではない。
仕様の正は `CLAUDE.md`、Next.js 16 の注意は `AGENTS.md`。

## 構成
- Next.js 16（App Router・TypeScript）＋ Supabase（DB・認証・Storage・RLS、無料枠）＋ MapLibre GL / MapTiler ＋ Tailwind
- ログインは Discord OAuth。**イタビの Discord サーバーの現メンバーだけ**がログインでき、閲覧もログインした人に限る（migration 0006）
- 公開先は Vercel（CLAUDE.md に記載。本番URLはファイル中に見当たらない）
- git 管理（GitHub に origin あり）。未コミットの変更なし

## できていること
- 2026-07-20 MVP（ログイン・マップ登録・プロフィール編集・ピン設置・スポット登録・一覧・検索・都道府県フィルター。CLAUDE.md のフェーズ1〜8）
- 2026-07-21 場所検索（Google Places → Yahoo! → MapTiler → Nominatim の順に試す）、入力中の候補表示、現在地ボタン
- 2026-07-21〜24 Instagram リンク・誕生日（任意）、Discord アプリ内ブラウザで開いたときの注意表示
- 2026-07-25〜30 ズーム時のピンずれ修正、ポップアップに「この場所へズーム」
- 2026-09-15（最終コミット）プロフィール保存に失敗したときエラーを出すように修正

## 残っていること・確かめること
1. スポットの編集・削除の画面：CLAUDE.md では「未実装」、git log には 07-20 に「spot edit/delete」のコミットがある → 実際の状態を確かめる
2. 本番に出ているかの確認（Vercel のURLと稼働状況）
3. 村民一覧をすべて実データにする
4. `src/types/database.ts` は手書き → `supabase gen types typescript` の出力に置き換える
5. 管理者に上げる画面がない（今は SQL を直接実行）。村民ピンの都道府県は近い値で出している

## 最初に開くファイル
`CLAUDE.md`、`src/components/home/HomeScreen.tsx`、`src/components/map/VillageMap.tsx`、`src/app/auth/callback/route.ts`、`src/app/api/geocode/route.ts`、`supabase/migrations/`、`.env.local.example`（必要な環境変数の名前）
