import { getCollection, type CollectionEntry } from 'astro:content';

export type Song = CollectionEntry<'songs'>;
export type Producer = CollectionEntry<'producers'>;

/** "2011-04-02" → "2011.04.02" */
export const fmtDate = (d?: string) => (d ? d.replaceAll('-', '.') : '不明');

export const year = (d: string) => d.slice(0, 4);

export function audioUrl(file?: string) {
  if (!file) return undefined;
  if (/^https?:\/\//.test(file)) return file;
  const base = (import.meta.env.PUBLIC_AUDIO_BASE ?? '').replace(/\/$/, '');
  return base ? `${base}/${file.replace(/^\//, '')}` : undefined;
}

const byReading = (a: Producer, b: Producer) => a.data.reading.localeCompare(b.data.reading, 'ja');

/** 全曲と全Pを読み込み、曲にP名を付けて返す */
export async function loadAll() {
  const producers = (await getCollection('producers')).sort(byReading);
  const pMap = new Map(producers.map((p) => [p.id, p]));
  const songs = (await getCollection('songs')).sort((a, b) => a.data.posted.localeCompare(b.data.posted));
  const withP = songs.map((s) => ({
    song: s,
    producers: s.data.producers.map((r) => pMap.get(r.id)!).filter(Boolean),
  }));
  return { producers, pMap, songs: withP };
}

export type SongRow = Awaited<ReturnType<typeof loadAll>>['songs'][number];

export const songsOf = (rows: SongRow[], pid: string) =>
  rows.filter((r) => r.producers.some((p) => p.id === pid));
