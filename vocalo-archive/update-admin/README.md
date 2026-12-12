# 削除曲アーカイブ

ボカロPの削除された楽曲を記録する、個人用の Wiki サイトです。
[Astro](https://astro.build/) で静的サイトを生成し、Cloudflare Pages で公開します。音源は Cloudflare R2 に置きます。

- 1曲＝1ファイル（`src/content/songs/<ID>.md`）、P 1人＝1ファイル（`src/content/producers/<ID>.md`）
- P のページ、一覧、タグ、検索はファイルから自動で作られる
- 書き間違い（存在しない P の ID、日付の形式など）はビルド時にエラーになる

---

## 1. 必要なもの

- Node.js 22.12 以上
- Git と GitHub アカウント
- Cloudflare アカウント（無料プランで可）

## 2. はじめに一度だけやること

```sh
npm install
cp .env.example .env      # 中身はあとで「5. 音源の置き場所」で埋める
npm run dev               # http://localhost:4321 で確認
```

見本として `sample-p`（P）と `sample-01`〜`03`（曲）が入っています。実際のデータを入れたら削除してください。

## 3. 曲と P を追加する（管理画面）

フォルダの中の **「管理画面を開く.bat」をダブルクリック**すると、ブラウザに管理画面が開きます（初回は必要なパッケージのインストールが先に走ります）。
Mac などでは `npm run admin` で開きます。黒い画面（cmd）は、管理画面を使っている間は閉じないでください。

管理画面でできること:

- **曲**：追加・編集・削除。P は一覧から選び、その場で新しい P も追加できる
  - 読みを入れると ID（URL）を自動で作る
  - 元のURLを貼ると、投稿先と動画IDを自動で入れる（ニコニコ、YouTube、piapro、bilibili など）
  - 動画IDや曲名が既存の曲と同じなら警告を出す
  - 「プレビュー」で、サイトと同じ見た目で確認できる
  - 関連する曲（リメイク版・リメイク元・カバーの原曲）を記録すると、タグが自動で付く
- **P**：追加・編集・削除（曲が登録されている P は削除できない）。ID を変えると、曲側の指定も自動で書き換える
- **未入力**：解説・歌詞・削除日・削除理由・出典・音源・画像が足りない曲の一覧
- **公開**：変更したファイルの一覧を確認し、ボタン1つで GitHub に送信（数分でサイトに反映）

ファイルを直接編集してもかまいません。管理画面は開き直すと最新の内容を読み込みます。

### 曲ファイルの項目

| 項目 | 必須 | 内容 |
|---|---|---|
| `title` | ○ | 曲名 |
| `reading` | ○ | 読み（ひらがな） |
| `romaji` | | ローマ字表記 |
| `producers` | ○ | P の ID の配列。例: `["sample-p"]` |
| `vocals` | ○ | 使用音源の配列。例: `["初音ミク", "GUMI"]` |
| `posted` | ○ | 投稿日。`"2011-04-02"`。分からなければ `"2011-04"` や `"2011"` |
| `deleted` | | 削除日（形式は `posted` と同じ）。不明なら書かない |
| `status` | ○ | `"完全削除"` / `"非公開"` / `"再投稿あり"` |
| `host` | ○ | 投稿先。例: `"ニコニコ動画"` |
| `originalId` | | 元の動画ID。例: `"sm00000000"` |
| `originalUrl` | | 元のURL |
| `reason` | | 削除理由。公式の情報だけを書く。省略すると「不明」 |
| `reasonSource` / `reasonSourceUrl` | | 削除理由の出典と、そのURL |
| `tags` | | タグの配列 |
| `related` | | 関連する曲の配列。`type`（`リメイク版` / `リメイク元` / `原曲`）、`title`、`author`、`url`、`song`（このアーカイブの曲ID） |
| `audio` | | R2 上のファイル名（例: `"songs/xxx.mp3"`）か、完全なURL |
| `image` | | 画像のパス（例: `"/images/songs/xxx.webp"`） |
| `lyrics` | | 歌詞。`lyrics: |` の次の行から、各行の頭に半角スペース2つ |
| `addedAt` | ○ | このサイトに記録した日。トップの「最近追加された曲」の順番に使う |

文字列は `"` で囲んでおくと安全です（特に日付）。

### 状態の種類を増やしたいとき

`src/lib/constants.ts` の `STATUSES` に追加し、`src/components/Status.astro` にアイコンを割り当てます。管理画面は同じファイルを読むので、変更は不要です。

## 4. 公開する（Cloudflare Pages）

1. GitHub に新しいリポジトリを作り、このフォルダを push する
2. Cloudflare ダッシュボードの **Workers & Pages** → **作成** → **Pages** → **Git に接続** で、そのリポジトリを選ぶ
3. ビルドの設定
   - フレームワーク プリセット: **Astro**
   - ビルドコマンド: `npm run build`
   - ビルド出力ディレクトリ: `dist`
   - 環境変数: `NODE_VERSION` = `22`、`PUBLIC_AUDIO_BASE` = 音源の公開URL（次の章）
4. 保存してデプロイすると `https://<プロジェクト名>.pages.dev` で公開される
5. `astro.config.mjs` の `site` を、そのURLに書き換えて push する

以後は `git push` するたびに自動で再ビルド・公開されます。

## 5. 音源の置き場所（Cloudflare R2）

1. Cloudflare ダッシュボードの **R2** でバケットを作る（例: `vocalo-archive-audio`）
2. バケットの **設定** → **パブリックアクセス** で、次のどちらかを有効にする
   - **r2.dev サブドメイン**: すぐ使える。`https://pub-xxxx.r2.dev` のようなURLになる（Cloudflare は本番用途には独自ドメインを推奨している）
   - **カスタムドメイン**: 独自ドメインを持っている場合はこちら
3. `.env` を書く
   ```
   R2_BUCKET=vocalo-archive-audio
   PUBLIC_AUDIO_BASE=https://pub-xxxx.r2.dev
   ```
4. 一度だけ Cloudflare にログインする
   ```sh
   npx wrangler login
   ```
5. Cloudflare Pages の環境変数 `PUBLIC_AUDIO_BASE` にも同じURLを入れる

設定後に管理画面を開き直すと、曲の画面で音源ファイルを選べるようになり、保存時に `songs/<曲のID>.mp3` という名前でアップロードされます。
手動でアップロードする場合:

```sh
npx wrangler r2 object put vocalo-archive-audio/songs/<ID>.mp3 --file ./xxx.mp3 --content-type audio/mpeg --remote
```

## 6. 検索

[Pagefind](https://pagefind.app/) を使っています。`npm run build` のときに索引が作られるため、`npm run dev` では検索ページが動きません。手元で試すときは次のようにします。

```sh
npm run build && npm run preview
```

曲名・P名・解説・歌詞が検索対象です。楽曲一覧ページの絞り込み（状態・P・音源・投稿年・タグ）は、検索とは別に常に動きます。
絞り込みはURLでも指定できます。例: `/songs/?status=完全削除&p=sample-p`

## 7. フォルダ構成

```
src/
  content/
    producers/      P 1人＝1ファイル
    songs/          1曲＝1ファイル
  content.config.ts 項目の定義（ここを変えると、入力できる項目が変わる）
  lib/              定数・共通の関数
  components/       プレイヤー、曲の表、アイコンなど
  layouts/Base.astro  全ページ共通のヘッダー・フッター
  pages/
    index.astro       トップ
    songs/            楽曲一覧・楽曲ページ
    p/                P一覧・Pページ
    tags/             タグ一覧・タグ別
    search.astro      検索
  styles/global.css   色・文字・余白の基準
public/images/songs/  サムネイル画像
scripts/admin/        管理画面（npm run admin）
```

## 8. デザインの決まりごと

`src/styles/global.css` の冒頭にまとめています。

- 文字は Noto Sans JP。本文 17px、14px 未満は使わない
- 余白は 8 の倍数（`--s1`=8px … `--s12`=96px の変数を使う）
- 色は白・黒・黄色（強調）。リンクは青、訪問済みは紫
- アイコンは Lucide の線アイコンを `src/components/Icon.astro` に埋め込んで使う（絵文字は使わない）
- 左に色線を付けたカードや、枠で囲んだタイルは使わない。区切り線と表で構成する
- 参考: [デジタル庁デザインシステム](https://design.digital.go.jp/dads/)

## 9. あとで管理画面を付けるとき

ブラウザから編集したくなったら、[Keystatic](https://keystatic.com/) を追加するのが手軽です。
項目はすべて平らな構造（入れ子は P の `links` だけ）にしてあるので、`content.config.ts` と同じ項目を Keystatic 側に定義すれば、今のファイルをそのまま編集できます。
