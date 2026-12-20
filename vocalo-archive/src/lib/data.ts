import { getCollection, type CollectionEntry } from 'astro:content';
import { INFO_DOMAINS } from './constants';

export type Song = CollectionEntry<'songs'>;
export type Producer = CollectionEntry<'producers'>;

/** "2011-04-02" → "2011.04.02" */
// 日付はサイト全体で「2012-03-21」の形（データのまま）で表示する
export const fmtDate = (d?: string, empty = '不明') => (d ? d : empty);
export const year = (d: string) => d.slice(0, 4);

export function audioUrl(file?: string) {
  if (!file) return undefined;
  if (/^https?:\/\//.test(file)) return file;
  const base = (import.meta.env.PUBLIC_AUDIO_BASE ?? '').replace(/\/$/, '');
  return base ? `${base}/${file.replace(/^\//, '')}` : undefined;
}

/** リンクの種類。指定がなければドメインで判定する */
export function linkKind(l: { url: string; kind?: string }) {
  if (l.kind) return l.kind;
  try {
    const h = new URL(l.url).hostname.replace(/^www\./, '');
    return INFO_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) ? '関連リンク' : 'アカウント';
  } catch {
    return 'アカウント';
  }
}

/** 映像の URL から埋め込み用の URL を作る。対応していないサービスは undefined */
export function embedUrl(raw: string) {
  let u: URL;
  try { u = new URL(raw); } catch { return undefined; }
  const h = u.hostname.replace(/^(www|m|sp)\./, '');
  if (h === 'youtube.com' || h === 'music.youtube.com') {
    const id = u.searchParams.get('v') || u.pathname.match(/\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1];
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : undefined;
  }
  if (h === 'youtu.be') return u.pathname.slice(1) ? `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` : undefined;
  if (/(^|\.)nicovideo\.jp$/.test(h) || h === 'nico.ms') {
    const id = u.pathname.match(/((?:sm|nm|so)\d+)/)?.[1];
    return id ? `https://embed.nicovideo.jp/watch/${id}` : undefined;
  }
  if (h.endsWith('bilibili.com')) {
    const bv = u.pathname.match(/(BV\w+)/)?.[1];
    const av = u.pathname.match(/av(\d+)/)?.[1];
    return bv ? `https://player.bilibili.com/player.html?bvid=${bv}&autoplay=0` : av ? `https://player.bilibili.com/player.html?aid=${av}&autoplay=0` : undefined;
  }
  return undefined;
}

/** 曲の投稿先一覧。以前の形式（host・originalId・originalUrl）も1件目として扱う */
export function postsOf(d: Song['data']) {
  if (d.posts.length) return d.posts;
  return d.host ? [{ host: d.host, id: d.originalId, url: d.originalUrl, state: '削除済み' as const }] : [];
}

const byReading = (a: Producer, b: Producer) => a.data.reading.localeCompare(b.data.reading, 'ja');
/** 並び順：番号 → 投稿日 → 記録した日（不明なものは後ろ） */
const cmp = (a?: string, b?: string) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
// 曲名だけ登録した曲（〇〇-draft-3 など）の、追加した順の番号
const draftNo = (id: string) => Number(id.match(/-draft-(\d+)$/)?.[1] ?? Infinity);
// 並び順：ページのある曲は番号順。番号のない曲はその後ろに、最初に追加した順（記録した日 → 追加した順）
export const songOrder = (a: Song, b: Song) => {
  if (a.data.no || b.data.no) return cmp(a.data.no, b.data.no) || a.id.localeCompare(b.id);
  return cmp(a.data.addedAt, b.data.addedAt) || draftNo(a.id) - draftNo(b.id) || a.id.localeCompare(b.id);
};

/** 全曲と全Pを読み込み、曲にP名を付けて返す */
export async function loadAll() {
  const producers = (await getCollection('producers')).sort(byReading);
  const pMap = new Map(producers.map((p) => [p.id, p]));
  const songs = (await getCollection('songs')).sort(songOrder);
  const withP = songs.map((s) => ({
    song: s,
    producers: s.data.producers.map((r) => pMap.get(r.id)!).filter(Boolean),
  }));
  return { producers, pMap, songs: withP };
}

export type SongRow = Awaited<ReturnType<typeof loadAll>>['songs'][number];

export const songsOf = (rows: SongRow[], pid: string) => rows.filter((r) => r.producers.some((p) => p.id === pid));

/** 活動期間の表示。入力がなければ曲の投稿日から計算する */
export function activeSpan(p: Producer, rows: SongRow[]) {
  const { activeFrom, activeTo } = p.data;
  if (activeFrom || activeTo) {
    const from = activeFrom ? fmtDate(activeFrom) : '不明';
    const to = activeTo === '不明' ? '不明' : activeTo ? fmtDate(activeTo) : '';
    return `${from}–${to}`;
  }
  const ys = rows.map((r) => r.song.data.posted).filter(Boolean).map((d) => year(d!)).sort();
  return ys.length ? (ys[0] === ys.at(-1) ? ys[0] : `${ys[0]}–${ys.at(-1)}`) : '不明';
}

// ---- ボカロPのプロフィール（欄ごとに分けた形）から文を作る ----
const yearOf = (v?: string) => (v && v !== '不明' ? `${v.slice(0, 4)}年` : '');
const joinPlaces = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? '' : xs.length === 2 ? `${xs[0]}と${xs[1]}` : xs.join('・'));
/** 最初の1文：「2010年から2013年までニコニコ動画を中心に活動していたボカロP。」 */
export function producerLead(d: { activeFrom?: string; activeTo?: string; activity?: string; platforms?: string[] }) {
  const active = d.activity === '活動中';
  const from = yearOf(d.activeFrom), to = active ? '' : yearOf(d.activeTo);
  const span = from && to ? (from === to ? `${from}に` : `${from}から${to}まで`) : from ? `${from}から` : to ? `${to}まで` : '';
  const place = d.platforms?.length ? `${joinPlaces(d.platforms)}を中心に` : '';
  return `${span}${place}${active ? '活動している' : '活動していた'}ボカロP。`;
}
/** 活動歴の日付：2012-04 → 2012年4月 */
export const jpDate = (v?: string) => {
  if (!v) return '';
  const [y, m, dd] = v.split('-');
  return `${y}年${m ? `${Number(m)}月` : ''}${dd ? `${Number(dd)}日` : ''}`;
};
/** 活動歴の1行の文 */
export function eventText(x: { kind?: string; song?: string; text?: string }) {
  if (x.kind === 'debut') return x.song ? `「${x.song}」でデビュー` : 'デビュー';
  if (x.kind === 'last') return x.song ? `「${x.song}」を最後に楽曲の更新が停止` : '楽曲の更新が停止';
  return x.text ?? '';
}
