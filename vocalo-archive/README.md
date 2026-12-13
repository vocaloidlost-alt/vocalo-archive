# 失われたVOCALOID WIKI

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

- **ボカロP**：追加・編集・削除
  - 活動期間（開始・終了）と活動状況
  - プロフィール（新しく追加すると、ひな形が入っています）
  - リンクは「アカウント」と「関連リンク」に分かれ、URL を貼るとラベルと種類を自動で入れる。アカウントの状態（削除済み・凍結・非公開・更新停止）も記録でき、削除済みなどのリンクは取り消し線と状態の表示で区別される（リンク自体は押せる）
  - アイコン画像（正方形）をアップロードすると、ボカロPのページで名前の右に表示する
  - **曲名をまとめて追加**：1行に1曲ずつ貼り付けると、「未発掘」「ページなし」で登録する
  - ID を変えると、曲側の指定とページの URL も書き換える。曲が登録されているボカロPは削除できない
- **曲**：追加・編集・削除
  - 必須は曲名・ボカロP・発掘状況（未発掘・一部発掘・映像発掘・音源発掘・発掘済み）だけ
  - 「ページを公開する」にチェックを入れると、番号（そのボカロPの中での投稿順）を入れて個別ページを作る。URL は `/songs/<ボカロPのID>-<番号>/`
  - **VocaDB の曲の URL を貼ると**、曲名・ローマ字表記・ボカロP・使用音源・投稿日・投稿先（VocaDB でオリジナルとされている動画すべて）・原曲（カバーやリメイクの場合）・「オリジナル曲」タグ（オリジナル曲の場合）を読み込む。空欄の項目にはそのまま、入力済みの項目はチェックしたものだけ上書きする。未登録のボカロPはその場で追加できる。読み込んだ曲の楽曲ページには VocaDB へのリンクが出る（パソコンがインターネットにつながっている必要がある）
  - 投稿先（ニコニコ動画・YouTube など）をいくつでも登録できる。URL を貼ると投稿先と動画 ID を自動で入れる。同じ動画がほかの曲に登録されていれば警告を出す（同じ曲名でも保存はできる）
  - 発掘元（任意）と、映像が見られるページのリンク（YouTube・ニコニコ動画・bilibili は楽曲ページに埋め込まれる）を記録できる
  - 関連リンク（初音ミクwiki など）を記録できる。URL を貼るとラベルを自動で入れる
  - サムネイル画像は 16:9 か 4:3 を選べる（画像を選ぶと近いほうを自動で選ぶ）
  - 関連する曲（リメイク版・リメイク元・カバーの原曲）を記録すると、タグが自動で付く
  - 「プレビュー」で、サイトと同じ見た目で確認できる
- **未入力**：プロフィールや活動期間が足りないボカロPと、解説・歌詞・投稿日・音源・画像が足りないページ公開済みの曲の一覧
- **公開**：変更したファイルの一覧を確認し、ボタン1つで GitHub に送信（数分でサイトに反映）

### スマホから使う（同じ Wi-Fi の中だけ）

「管理画面をスマホでも開く.bat」をダブルクリックすると、同じ Wi-Fi につないだスマホからも管理画面を使えます。

1. パソコンで開いた管理画面の右上「スマホで開く」を押す
2. 表示された QR コードをスマホのカメラで読み取る（一度開けば、次からはブックマークから開ける）
3. 初めて起動したときに Windows のファイアウォールの確認が出たら、「プライベート ネットワーク」で許可する

- パソコンで管理画面を起動している間だけ使えます。外出先からは使えません
- QR コードのアドレスには、ほかの人が開けないようにする「鍵」が含まれています。人に教えないでください
- 鍵を変えたいときは、`node_modules/.cache/vocalo-admin-key` を削除してから起動し直します（スマホで開き直す必要があります）

### 外出先から使う（インターネット版の管理画面）

パソコンを使わずに、スマホのブラウザだけで「編集 → 保存 → 公開」までできる管理画面です。画面と使い方はパソコン版と同じです。

- 「保存」した内容は、GitHub の **下書き用のブランチ（admin-draft）** に貯まります。この時点ではサイトは変わりません
- 「公開」を押すと、下書きをまとめて本番（main）に反映し、Cloudflare がサイトをビルドし直します
- スマホで下書きして、パソコンで続きを編集して公開する（またはその逆）こともできます。パソコン版の管理画面は、起動時と公開時に GitHub の最新の内容を自動で取り込みます
- 音源のアップロードは、R2 を設定したら使えます（`scripts/admin/wrangler.admin.jsonc` の `r2_buckets` と `PUBLIC_AUDIO_BASE`）

#### 最初の設定（一度だけ・パソコンで）

1. **GitHub のアクセストークンを作る**（リポジトリの持ち主のアカウントで）
   - GitHub の右上のアイコン → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
   - Token name：わかりやすい名前（例：vocalo-archive-admin）
   - Expiration：有効期限（切れたら作り直して、手順 3 の GITHUB_TOKEN を入れ替える）
   - Repository access：**Only select repositories** で `vocalo-archive` だけを選ぶ
   - Permissions → Repository permissions → **Contents** を **Read and write** にする
   - 作成したトークンは一度しか表示されないので、すぐにコピーしておく
2. **Cloudflare に管理画面用の Worker を作る**
   - Workers & Pages → 作成（Create application）→ Continue with GitHub → `vocalo-archive` を選ぶ
   - Project name：`vocaloidlost-admin`
   - Build command：空欄
   - Deploy command：`npx wrangler deploy -c scripts/admin/wrangler.admin.jsonc`
   - Root directory（詳細設定の中）：`vocalo-archive`
3. **合言葉を入れる**：作った `vocaloidlost-admin` → Settings → Variables and Secrets → Add で、種類を **Secret** にして次の2つを追加する
   - `GITHUB_TOKEN`：手順 1 のトークン
   - `ADMIN_PASSWORD`：管理画面のパスワード。**20文字以上の、ほかで使っていないもの**にする（パスワード管理アプリで作るのがおすすめ）
4. **下書きでビルドが走らないようにする**：`vocaloidlost-wiki` と `vocaloidlost-admin` の両方で、Settings → Build → Branch control（ブランチの設定）を開き、本番ブランチ（main）以外のビルド（non-production branch builds）を**オフ**にする。オンのままだと、下書きを保存するたびにビルドが走る
5. `https://vocaloidlost-admin.<アカウント名>.workers.dev` を開き、パスワードでログインする。スマホではホーム画面に追加しておくと便利

管理画面の作りを更新したときは、パソコンから公開（push）すると、Cloudflare が自動で入れ替えます。

（任意）パスワードの代わりに Cloudflare Access（メールに届くコードでのログイン）も使えます。Access を設定したら、`scripts/admin/wrangler.admin.jsonc` の `ACCESS_TEAM_DOMAIN` と `ACCESS_AUD` を書き換えます。

ファイルを直接編集してもかまいません。管理画面は開き直すと最新の内容を読み込みます。

### 曲ファイルの項目

ファイル名は、ページを公開した曲が `<ボカロPのID>-<番号>.md`、ページのない曲が `<ボカロPのID>-draft-<連番>.md` です（管理画面が自動で付けます）。

| 項目 | 必須 | 内容 |
|---|---|---|
| `title` | ○ | 曲名 |
| `producers` | ○ | ボカロP の ID の配列。例: `["sample-p"]` |
| `status` | ○ | 発掘状況。`未発掘` / `一部発掘` / `映像発掘` / `音源発掘` / `発掘済み` |
| `page` | | `true` で個別ページを作る。省略時は `true`（以前のデータのため） |
| `no` | | そのボカロPの中での番号（3桁）。ページの URL に使う |
| `reading` / `romaji` | | 読み（ひらがな）とローマ字表記 |
| `vocals` | | 使用音源の配列 |
| `posted` / `deleted` | | 投稿日・削除日。`"2011-04-02"`、`"2011-04"`、`"2011"` のどれか |
| `posts` | | 投稿先の配列。`host`（ニコニコ動画など）、`id`（動画 ID）、`url`、`state`（`削除済み` / `非公開` / `閲覧可能`）。以前の `host` / `originalId` / `originalUrl` も1件目として扱う |
| `sources` | | 発掘元の配列。`label` と `url`（任意） |
| `videos` | | 映像が見られるページの配列。`label`（任意）と `url`。YouTube・ニコニコ動画・bilibili は楽曲ページに埋め込んで表示する |
| `links` | | 関連リンクの配列。`label` と `url`（初音ミクwiki など）。`vocadb` があれば VocaDB のリンクが先頭に自動で出る |
| `tags` | | タグの配列 |
| `related` | | 関連する曲の配列。`type`（`リメイク版` / `リメイク元` / `原曲`）、`title`、`author`、`url`、`song`（この Wiki の曲 ID） |
| `vocadb` | | VocaDB の曲 ID（数字）。楽曲ページに VocaDB へのリンクを出す |
| `audio` / `image` | | 音源（R2 上のファイル名か URL）と画像のパス |
| `imageRatio` | | サムネイルの比率。`16:9`（省略時）か `4:3` |
| `lyrics` | | 歌詞 |
| `addedAt` / `publishedAt` | | 記録した日 / ページを公開した日（トップの「最近ページが公開された曲」に使う） |

### ボカロPファイルの項目

| 項目 | 内容 |
|---|---|
| `name` / `reading` / `aliases` | 名前・読み・別名 |
| `activeFrom` / `activeTo` | 活動開始・終了。終了が空なら活動中、分からなければ `"不明"` |
| `activity` | `活動中` / `活動休止` / `引退` / `更新停止` / `不明` |
| `icon` | アイコン画像（正方形）のパス。例: `"/images/producers/sample-p.webp"`。管理画面でアップロードすると `public/images/producers/` に保存される |
| `links` | `label`、`url`、`kind`（`アカウント` / `関連リンク`、省略時は URL から判定）、`state`（`利用可能` / `削除済み` / `凍結` / `非公開` / `更新停止`） |

### 発掘状況・活動状況の種類を変えたいとき

`src/lib/constants.ts` の `STATUSES`（と `STATUS_COLORS`）や `ACTIVITIES` を書き換えます。管理画面は同じファイルを読むので、変更は不要です（管理画面の色の一覧だけは `scripts/admin/public/app.js` の `STATUS_COLORS` も合わせてください）。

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
