import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { STATUSES, RELATIONS } from './lib/constants';

// 日付は "YYYY-MM-DD"。日まで分からなければ "YYYY-MM" や "YYYY" でもよい。
// YAML でクォートを忘れて日付や数値として読まれても、文字列に直してから検証する。
const date = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'number' ? String(v) : v),
  z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, '日付は YYYY-MM-DD（または YYYY-MM / YYYY）で書いてください'),
);

const producers = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/producers' }),
  schema: z.object({
    name: z.string(),
    reading: z.string(),
    aliases: z.array(z.string()).default([]),
    links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
  }),
});

const songs = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/songs' }),
  schema: z.object({
    title: z.string(),
    reading: z.string(),
    romaji: z.string().optional(),
    // producers/ のファイル名（拡張子なし）で指定。存在しないIDはビルドエラーになる
    producers: z.array(reference('producers')).min(1),
    vocals: z.array(z.string()).min(1),
    posted: date,
    deleted: date.optional(),
    status: z.enum(STATUSES),
    host: z.string(),
    originalId: z.string().optional(),
    originalUrl: z.url().optional(),
    reason: z.string().default('不明'),
    reasonSource: z.string().optional(),
    reasonSourceUrl: z.url().optional(),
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
    // R2 上のファイル名（例: "songs/sample-01.mp3"）か、完全なURL
    audio: z.string().optional(),
    // public/ からのパス（例: "/images/songs/sample-01.webp"）
    image: z.string().optional(),
    lyrics: z.string().optional(),
    // このサイトに記録した日。トップの「最近追加された曲」に使う
    addedAt: date,
  }),
});

export const collections = { producers, songs };
