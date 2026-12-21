import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { STATUSES, RELATIONS, ACTIVITIES, LINK_KINDS, LINK_STATES, POST_STATES } from './lib/constants';

// 日付は "YYYY-MM-DD"。日まで分からなければ "YYYY-MM" や "YYYY" でもよい。
// YAML でクォートを忘れて日付や数値として読まれても、文字列に直してから検証する。
const toStr = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'number' ? String(v) : v);
const date = z.preprocess(
  toStr,
  z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, '日付は YYYY-MM-DD（または YYYY-MM / YYYY）で書いてください'),
);
// 空文字は「未入力」として扱う
const optDate = z.preprocess((v) => (v === '' || v === null ? undefined : toStr(v)), date.optional());

const producers = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/producers' }),
  schema: z.object({
    name: z.string(),
    reading: z.string(),
    aliases: z.array(z.string()).default([]),
    // 活動期間。activeTo は空なら活動中、分からなければ "不明"
    activeFrom: optDate,
    activeTo: z.preprocess((v) => (v === '' || v === null ? undefined : toStr(v)), z.union([z.literal('不明'), date]).optional()),
    // 以前の「更新停止（告知なし）」は「更新停止」として扱う
    activity: z.preprocess((v) => (v === '更新停止（告知なし）' ? '更新停止' : v), z.enum(ACTIVITIES).default('不明')),
    // アイコン画像（正方形）。public/ からのパス（例: "/images/producers/sample-p.webp"）
    icon: z.string().optional(),
    links: z
      .array(
        z.object({
          label: z.string(),
          url: z.url(),
          // 省略すると URL のドメインから自動で判定する。以前の「関連情報」は「関連リンク」として扱う
          kind: z.preprocess((v) => (v === '関連情報' ? '関連リンク' : v), z.enum(LINK_KINDS).optional()),
          state: z.enum(LINK_STATES).default('利用可能'),
        }),
      )
      .default([]),
    // 出来事の年表（デビュー・活動休止など）。date は YYYY / YYYY-MM / YYYY-MM-DD
    // ---- プロフィール（欄ごとに分けた形。profile: 2 のとき、本文は「補足」として表示する） ----
    platforms: z.array(z.string()).default([]),
    // 活動歴。kind が debut / last の行は song（曲名）から文を作る
    events: z.array(z.object({ date: optDate, text: z.string().optional(), kind: z.enum(['debut', 'last']).optional(), song: z.string().optional() })).default([]),
    songStatus: z.array(z.string()).default([]),
    songStatusNote: z.string().optional(),
    profile: z.number().optional(),
  }),
});

const songs = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/songs' }),
  schema: z.object({
    title: z.string(),
    // false の曲は個別ページを作らず、一覧に曲名だけを出す。省略時は true（以前のデータのため）
    page: z.boolean().default(true),
    // ボカロPごとの番号（元々の投稿順）。ページの URL は「ボカロPのID-番号」
    no: z.preprocess((v) => (typeof v === 'number' ? String(v).padStart(3, '0') : v), z.string().regex(/^\d{3}$/).optional()),
    reading: z.string().optional(),
    romaji: z.string().optional(),
    // 曲名の別表記（英題・略称など）
    altTitles: z.array(z.string()).default([]),
    // クレジット（role は「作詞・作曲」「イラスト」など自由に書ける）
    credits: z.array(z.object({ role: z.string(), name: z.string() })).default([]),
    // 収録アルバム・頒布物。release は日付やイベント名を自由に
    albums: z.array(z.object({ title: z.string(), release: z.string().optional(), url: z.url().optional() })).default([]),
    // producers/ のファイル名（拡張子なし）で指定。存在しないIDはビルドエラーになる
    producers: z.array(reference('producers')).min(1),
    vocals: z.array(z.string()).default([]),
    posted: optDate,
    deleted: optDate,
    // 以前の「状態」（完全削除など）が残っていたら「未発掘」として扱う
    status: z.preprocess((v) => ((STATUSES as readonly unknown[]).includes(v) ? v : '未発掘'), z.enum(STATUSES)),
    // 投稿先（複数）。host は投稿先の名前、id は動画ID
    posts: z
      .array(z.object({ host: z.string(), id: z.string().optional(), url: z.url().optional(), state: z.enum(POST_STATES).default('削除済み') }))
      .default([]),
    // 以前の形式（投稿先が1つだけ）。posts が空なら、これを投稿先の1件目として扱う
    host: z.string().optional(),
    originalId: z.string().optional(),
    originalUrl: z.url().optional(),
    // 発掘元（どこから見つかったか）。任意
    sources: z.array(z.object({ label: z.string(), url: z.url().optional() })).default([]),
    // 関連リンク（初音ミクwiki など）。VocaDB は vocadb から自動で先頭に出る
    links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
    // 発掘された映像が見られるページ（YouTube・ニコニコ・bilibili は埋め込んで表示する）
    videos: z.array(z.object({ label: z.string().optional(), url: z.url() })).default([]),
    tags: z.array(z.string()).default([]),
    // 関連する曲（リメイク版・リメイク元・カバーの原曲）。song にこのアーカイブの曲IDを入れるとリンクになる
    related: z
      .array(
        z.object({
          type: z.enum(RELATIONS),
          title: z.string(),
          author: z.string().optional(),
          url: z.url().optional(),
          song: reference('songs').optional(),
        }),
      )
      .default([]),
    // VocaDB の曲 ID（https://vocadb.net/S/<ID>）
    vocadb: z.number().int().positive().optional(),
    // R2 上のファイル名（例: "songs/sample-01.mp3"）か、完全なURL
    audio: z.string().optional(),
    // public/ からのパス（例: "/images/songs/sample-01.webp"）
    image: z.string().optional(),
    // サムネイルの比率
    imageRatio: z.enum(['16:9', '4:3']).default('16:9'),
    lyrics: z.string().optional(),
    // 動画時間（例: "4:05"、"1:02:30"）
    duration: z.string().optional(),
    // 並び番号（そのボカロPの曲の中での順番。管理画面だけで使う）
    order: z.number().int().optional(),
    // このサイトに記録した日 / 個別ページを公開した日
    addedAt: optDate,
    publishedAt: optDate,
  }),
});

export const collections = { producers, songs };
