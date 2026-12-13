// 管理画面のサーバー。手元のパソコンだけで動く（127.0.0.1 にしか公開しない）
// 起動: npm run admin  または「管理画面を開く.bat」をダブルクリック
import http from 'node:http';
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync, renameSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir, networkInterfaces } from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import YAML from 'yaml';

const ADMIN_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(ADMIN_DIR, '..', '..');
const SONGS_DIR = join(ROOT, 'src/content/songs');
const PRODUCERS_DIR = join(ROOT, 'src/content/producers');
const IMG_DIR = join(ROOT, 'public/images/songs');
const PICON_DIR = join(ROOT, 'public/images/producers');
const PUBLIC_DIR = join(ADMIN_DIR, 'public');

const R2_BUCKET = process.env.R2_BUCKET || '';
const AUDIO_BASE = (process.env.PUBLIC_AUDIO_BASE || '').replace(/\/$/, '');

// ---- 定数はサイトと同じものを src/lib/constants.ts から読む ----
const constantsSrc = readFileSync(join(ROOT, 'src/lib/constants.ts'), 'utf8');
const readList = (name) => {
  const m = constantsSrc.match(new RegExp(`const ${name}[^=]*=\\s*\\[([^\\]]*)\\]`));
  return m ? [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]) : [];
};
const STATUSES = readList('STATUSES');
const RELATIONS = readList('RELATIONS');
const ACTIVITIES = readList('ACTIVITIES');
const LINK_KINDS = readList('LINK_KINDS');
const LINK_STATES = readList('LINK_STATES');
const DEAD_STATES = readList('DEAD_STATES');
const INFO_DOMAINS = readList('INFO_DOMAINS');
const POST_STATES = readList('POST_STATES');
const SITE_NAME = (constantsSrc.match(/SITE_NAME\s*=\s*'([^']*)'/) || [])[1] || '';

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

// ---- Markdown（YAML の前書き＋本文）の読み書き ----
function parseMd(text) {
  const m = text.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  return { data: YAML.parse(m[1]) ?? {}, body: m[2].replace(/^\r?\n/, '').replace(/\s+$/, '') };
}

function writeMd(file, data, body) {
  const doc = new YAML.Document(data);
  const ly = doc.get('lyrics', true);
  if (ly && typeof ly === 'object') ly.type = 'BLOCK_LITERAL';
  const fm = doc.toString({ lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });
  writeFileSync(file, `---\n${fm}---\n\n${(body || '').trim()}\n`);
}

const listIds = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : []);
const str = (v) => (v === undefined || v === null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));

function loadSongs() {
  return listIds(SONGS_DIR).map((id) => {
    const { data, body } = parseMd(readFileSync(join(SONGS_DIR, `${id}.md`), 'utf8'));
    for (const k of ['posted', 'deleted', 'addedAt', 'publishedAt']) if (data[k] !== undefined) data[k] = str(data[k]);
    // 以前の形式のデータに合わせる（page がなければページあり、旧「状態」は未発掘）
    if (data.page === undefined) data.page = true;
    if (!STATUSES.includes(data.status)) data.status = '未発掘';
    if (data.no !== undefined) data.no = String(data.no).padStart(3, '0');
    // 以前の形式（投稿先が1つ）を投稿先の1件目に直す
    if (!Array.isArray(data.posts) && data.host) data.posts = [{ host: data.host, ...(data.originalId ? { id: data.originalId } : {}), ...(data.originalUrl ? { url: data.originalUrl } : {}), state: '削除済み' }];
    delete data.host; delete data.originalId; delete data.originalUrl;
    return { id, data, body };
  });
}
function loadProducers() {
  return listIds(PRODUCERS_DIR).map((id) => {
    const { data, body } = parseMd(readFileSync(join(PRODUCERS_DIR, `${id}.md`), 'utf8'));
    for (const k of ['activeFrom', 'activeTo']) if (data[k] !== undefined) data[k] = str(data[k]);
    if (data.activity === '更新停止（告知なし）') data.activity = '更新停止';
    if (Array.isArray(data.links)) for (const l of data.links) if (l && l.kind === '関連情報') l.kind = '関連リンク';
    if (!ACTIVITIES.includes(data.activity)) data.activity = '不明';
    return { id, data, body };
  });
}

// ---- 入力の整形と検証 ----
const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const isUrl = (v) => { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };
const padNo = (v) => (/^\d{1,3}$/.test(String(v ?? '').trim()) ? String(v).trim().padStart(3, '0') : null);

function normalizeSong(input, producerIds, songIds, legacyId) {
  const e = [];
  const d = {};
  const s = (k) => clean(input[k] ?? '');
  const arr = (k) => (Array.isArray(input[k]) ? input[k].map(clean).filter(Boolean) : []);
  const opt = (k) => { if (s(k)) d[k] = s(k); };

  d.title = s('title'); if (!d.title) e.push('曲名を入力してください');
  d.page = Boolean(input.page);
  if (d.page) {
    const no = padNo(input.no);
    // 以前の形式で作ったページ（番号なし）は、番号を入れなければ今の URL のまま残す
    if (!no && legacyId && !String(input.no ?? '').trim()) { /* 番号なしのまま */ }
    else if (!no || no === '000') e.push('ページを公開するときは、番号（1〜999）を入力してください');
    else d.no = no;
  } else if (padNo(input.no)) d.no = padNo(input.no);
  opt('reading'); opt('romaji');
  d.producers = arr('producers');
  if (!d.producers.length) e.push('ボカロP を1人以上選んでください');
  for (const p of d.producers) if (!producerIds.includes(p)) e.push(`ボカロP「${p}」が見つかりません`);
  const vocals = arr('vocals'); if (vocals.length) d.vocals = vocals;
  if (s('posted')) { d.posted = s('posted'); if (!DATE_RE.test(d.posted)) e.push('投稿日は YYYY-MM-DD（または YYYY-MM / YYYY）で入力してください'); }
  if (s('deleted')) { d.deleted = s('deleted'); if (!DATE_RE.test(d.deleted)) e.push('削除日の形式が正しくありません'); }
  d.status = s('status'); if (!STATUSES.includes(d.status)) e.push('発掘状況を選んでください');
  const posts = (Array.isArray(input.posts) ? input.posts : [])
    .map((p) => { const o = { host: clean(p.host ?? '') }; if (clean(p.id)) o.id = clean(p.id); if (clean(p.url)) o.url = clean(p.url); o.state = POST_STATES.includes(p.state) ? p.state : '削除済み'; return o; })
    .filter((p) => p.host || p.id || p.url);
  for (const p of posts) { if (!p.host) e.push('投稿先の名前（ニコニコ動画など）を入力してください'); if (p.url && !isUrl(p.url)) e.push(`投稿先「${p.host}」のURLの形式が正しくありません`); }
  if (posts.length) d.posts = posts;

  const sources = (Array.isArray(input.sources) ? input.sources : [])
    .map((x) => { const o = { label: clean(x.label ?? '') }; if (clean(x.url)) o.url = clean(x.url); return o; })
    .filter((x) => x.label || x.url);
  for (const x of sources) { if (!x.label) e.push('発掘元の説明を入力してください'); if (x.url && !isUrl(x.url)) e.push(`発掘元「${x.label}」のURLの形式が正しくありません`); }
  if (sources.length) d.sources = sources;
  const videos = (Array.isArray(input.videos) ? input.videos : [])
    .map((x) => { const o = {}; if (clean(x.label)) o.label = clean(x.label); o.url = clean(x.url ?? ''); return o; })
    .filter((x) => x.label || x.url);
  for (const x of videos) if (!isUrl(x.url)) e.push(`映像のURL${x.label ? `（${x.label}）` : ''}の形式が正しくありません`);
  if (videos.length) d.videos = videos;

  const related = (Array.isArray(input.related) ? input.related : [])
    .map((r) => {
      const o = { type: clean(r.type), title: clean(r.title ?? '') };
      if (clean(r.author)) o.author = clean(r.author);
      if (clean(r.url)) o.url = clean(r.url);
      if (clean(r.song)) o.song = clean(r.song);
      return o;
    })
    .filter((r) => r.title || r.song);
  for (const r of related) {
    if (!RELATIONS.includes(r.type)) e.push('関連する曲の種類を選んでください');
    if (!r.title) e.push('関連する曲の曲名を入力してください');
    if (r.url && !isUrl(r.url)) e.push(`関連する曲「${r.title}」のURLの形式が正しくありません`);
    if (r.song && !songIds.includes(r.song)) e.push(`関連する曲「${r.title}」のリンク先が見つかりません`);
  }

  // 関連する曲に合わせてタグを自動で付ける
  const tags = new Set(arr('tags'));
  for (const r of related) tags.add({ リメイク版: 'リメイク元', リメイク元: 'リメイク版', 原曲: 'カバー' }[r.type]);
  tags.delete(undefined);
  if (tags.size) d.tags = [...tags];
  if (related.length) d.related = related;

  const links = (Array.isArray(input.links) ? input.links : [])
    .map((l) => ({ label: clean(l.label ?? ''), url: clean(l.url ?? '') }))
    .filter((l) => l.label || l.url);
  for (const l of links) { if (!l.label) e.push('関連リンクのラベルを入力してください'); if (!isUrl(l.url)) e.push(`関連リンク「${l.label}」のURLの形式が正しくありません`); }
  if (links.length) d.links = links;

  opt('audio'); opt('image');
  if (d.image && input.imageRatio === '4:3') d.imageRatio = '4:3';
  if (String(input.vocadb ?? '').trim()) {
    const v = Number(String(input.vocadb).trim());
    if (Number.isInteger(v) && v > 0) d.vocadb = v; else e.push('VocaDB の曲 ID が正しくありません');
  }
  d.addedAt = s('addedAt') || today();
  if (!DATE_RE.test(d.addedAt)) e.push('記録した日の形式が正しくありません');
  if (s('publishedAt')) d.publishedAt = s('publishedAt');
  const lyrics = (input.lyrics ?? '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  if (lyrics.trim()) d.lyrics = lyrics;
  return { data: d, errors: e };
}

function normalizeProducer(input) {
  const e = [];
  const d = {};
  d.name = clean(input.name ?? ''); if (!d.name) e.push('名前を入力してください');
  d.reading = clean(input.reading ?? ''); if (!d.reading) e.push('読みを入力してください');
  d.aliases = (Array.isArray(input.aliases) ? input.aliases : []).map(clean).filter(Boolean);
  const from = clean(input.activeFrom ?? '');
  const to = clean(input.activeTo ?? '');
  if (from) { if (!DATE_RE.test(from)) e.push('活動開始は YYYY または YYYY-MM で入力してください'); d.activeFrom = from; }
  if (to) { if (to !== '不明' && !DATE_RE.test(to)) e.push('活動終了は YYYY・YYYY-MM か「不明」で入力してください'); d.activeTo = to; }
  d.activity = ACTIVITIES.includes(input.activity) ? input.activity : '不明';
  const icon = clean(input.icon ?? '');
  if (icon) { if (!/^\/images\/producers\/[a-z0-9-]+\.[a-z]+$/.test(icon)) e.push('アイコン画像のパスが正しくありません'); d.icon = icon; }
  d.links = (Array.isArray(input.links) ? input.links : [])
    .map((l) => {
      const o = { label: clean(l.label ?? ''), url: clean(l.url ?? '') };
      const kind = l.kind === '関連情報' ? '関連リンク' : l.kind;
      if (LINK_KINDS.includes(kind)) o.kind = kind;
      o.state = LINK_STATES.includes(l.state) ? l.state : '利用可能';
      return o;
    })
    .filter((l) => l.label || l.url);
  for (const l of d.links) {
    if (!l.label) e.push('リンクのラベルを入力してください');
    if (!isUrl(l.url)) e.push(`リンク「${l.label}」のURLの形式が正しくありません`);
  }
  return { data: d, errors: e };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---- 曲・P の保存と削除 ----
// 曲のファイル名（ID）：ページを公開した曲は「ボカロPのID-番号」、ページのない曲は「ボカロPのID-draft-連番」（URL には出ない）
function draftId(pid, taken) {
  let k = 1;
  while (taken.includes(`${pid}-draft-${k}`)) k++;
  return `${pid}-draft-${k}`;
}

/** 曲のファイル名を変え、画像のファイル名とほかの曲からのリンクも合わせる */
function renameSong(songs, prevId, id, d) {
  if (d.image?.startsWith(`/images/songs/${prevId}.`)) {
    const ext = extname(d.image);
    const from = join(IMG_DIR, `${prevId}${ext}`);
    if (existsSync(from)) { renameSync(from, join(IMG_DIR, `${id}${ext}`)); d.image = `/images/songs/${id}${ext}`; }
  }
  if (existsSync(join(SONGS_DIR, `${prevId}.md`))) unlinkSync(join(SONGS_DIR, `${prevId}.md`));
  for (const s of songs) {
    if (s.id === prevId || !Array.isArray(s.data.related)) continue;
    let changed = false;
    for (const r of s.data.related) if (r.song === prevId) { r.song = id; changed = true; }
    if (changed) writeMd(join(SONGS_DIR, `${s.id}.md`), s.data, s.body);
  }
}

function saveSong({ prevId, data, body }) {
  if (prevId && !ID_RE.test(prevId)) return { status: 400, errors: ['元の ID が正しくありません'] };
  const songs = loadSongs();
  const songIds = songs.map((s) => s.id);
  if (prevId && !songIds.includes(prevId)) return { status: 404, errors: ['編集中の曲が見つかりません。画面を読み込み直してください'] };

  const prev = prevId ? songs.find((s) => s.id === prevId) : null;
  const legacy = prev && prev.data.page && !prev.data.no && !prevId.includes('-draft-');
  const { data: d, errors } = normalizeSong(data || {}, listIds(PRODUCERS_DIR), songIds.filter((x) => x !== prevId), legacy);
  if (errors.length) return { status: 400, errors };

  // ページを公開した日：今回はじめて公開するなら今日、以前からページがある曲なら記録した日
  if (d.page && !d.publishedAt) d.publishedAt = prev?.data.page ? (prev.data.addedAt || today()) : today();

  const p0 = d.producers[0];
  let id;
  if (d.page && !d.no) {
    id = prevId; // 以前の形式のページ
  } else if (d.page) {
    id = `${p0}-${d.no}`;
    if (id !== prevId && songIds.includes(id)) {
      const other = songs.find((s) => s.id === id);
      return { status: 409, errors: [`${p0} の番号 ${d.no} は「${other?.data.title ?? id}」で使われています`] };
    }
  } else {
    id = prevId || draftId(p0, songIds);
  }
  if (!ID_RE.test(id)) return { status: 400, errors: ['ボカロP の ID が正しくありません'] };

  if (prevId && prevId !== id) renameSong(songs, prevId, id, d);
  writeMd(join(SONGS_DIR, `${id}.md`), d, body);
  return { status: 200, id };
}

function deleteSong(id) {
  if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
  const file = join(SONGS_DIR, `${id}.md`);
  if (!existsSync(file)) return { status: 404, errors: ['曲が見つかりません'] };
  const { data } = parseMd(readFileSync(file, 'utf8'));
  unlinkSync(file);
  if (typeof data.image === 'string' && data.image.startsWith('/images/songs/')) {
    const img = join(ROOT, 'public', data.image);
    if (existsSync(img)) unlinkSync(img);
  }
  // ほかの曲からのリンクを外す（曲名は残す）
  for (const s of loadSongs()) {
    if (!Array.isArray(s.data.related)) continue;
    let changed = false;
    for (const r of s.data.related) if (r.song === id) { delete r.song; changed = true; }
    if (changed) writeMd(join(SONGS_DIR, `${s.id}.md`), s.data, s.body);
  }
  return { status: 200 };
}

/** ボカロP のページから曲名だけをまとめて登録する */
function addStubs({ producer, titles }) {
  if (!listIds(PRODUCERS_DIR).includes(producer)) return { status: 404, errors: ['ボカロP が見つかりません'] };
  const list = (Array.isArray(titles) ? titles : []).map(clean).filter(Boolean);
  if (!list.length) return { status: 400, errors: ['曲名を1行に1曲ずつ入力してください'] };
  const taken = listIds(SONGS_DIR);
  const ids = [];
  for (const title of list) {
    const id = draftId(producer, taken);
    taken.push(id);
    writeMd(join(SONGS_DIR, `${id}.md`), { title, page: false, producers: [producer], status: '未発掘', addedAt: today() }, '');
    ids.push(id);
  }
  return { status: 200, ids };
}

function saveProducer({ id, prevId, data, body }) {
  if (!ID_RE.test(id || '')) return { status: 400, errors: ['ID は半角英小文字・数字・ハイフンで入力してください'] };
  const ids = listIds(PRODUCERS_DIR);
  if ((!prevId || prevId !== id) && ids.includes(id)) return { status: 409, errors: [`ID「${id}」はすでに使われています`] };
  if (prevId && !ids.includes(prevId)) return { status: 404, errors: ['編集中の ボカロP が見つかりません。画面を読み込み直してください'] };
  const { data: d, errors } = normalizeProducer(data || {});
  if (errors.length) return { status: 400, errors };
  if (prevId && prevId !== id) {
    // アイコン画像のファイル名も ID に合わせる
    if (d.icon?.startsWith(`/images/producers/${prevId}.`)) {
      const ext = extname(d.icon);
      const from = join(PICON_DIR, `${prevId}${ext}`);
      if (existsSync(from)) { renameSync(from, join(PICON_DIR, `${id}${ext}`)); d.icon = `/images/producers/${id}${ext}`; }
    }
    unlinkSync(join(PRODUCERS_DIR, `${prevId}.md`));
    // 曲側の指定を書き換え、ページのある曲はファイル名（URL）も新しい ID に合わせる
    let songs = loadSongs();
    for (const s of songs) {
      if (!Array.isArray(s.data.producers) || !s.data.producers.includes(prevId)) continue;
      s.data.producers = s.data.producers.map((p) => (p === prevId ? id : p));
      writeMd(join(SONGS_DIR, `${s.id}.md`), s.data, s.body);
    }
    songs = loadSongs();
    const taken = songs.map((s) => s.id);
    for (const s of songs) {
      if (s.data.producers?.[0] !== id) continue;
      let next = null;
      if (s.data.page !== false && s.data.no && s.id === `${prevId}-${s.data.no}`) next = `${id}-${s.data.no}`;
      else if (s.data.page === false && s.id.startsWith(`${prevId}-draft-`)) next = draftId(id, taken);
      if (next && !taken.includes(next)) {
        taken.push(next);
        renameSong(songs, s.id, next, s.data);
        writeMd(join(SONGS_DIR, `${next}.md`), s.data, s.body);
      }
    }
  }
  writeMd(join(PRODUCERS_DIR, `${id}.md`), d, body);
  return { status: 200, id };
}

function deleteProducer(id) {
  if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
  const file = join(PRODUCERS_DIR, `${id}.md`);
  if (!existsSync(file)) return { status: 404, errors: ['ボカロP が見つかりません'] };
  const used = loadSongs().filter((s) => (s.data.producers || []).includes(id));
  if (used.length) return { status: 409, errors: [`このボカロP の曲が ${used.length} 曲あるため削除できません（${used.slice(0, 5).map((s) => s.data.title).join('、')}${used.length > 5 ? ' ほか' : ''}）。先に曲を削除するか、別のボカロP に付け替えてください`] };
  const { data } = parseMd(readFileSync(file, 'utf8'));
  unlinkSync(file);
  if (typeof data.icon === 'string' && data.icon.startsWith('/images/producers/')) {
    const img = join(ROOT, 'public', data.icon);
    if (existsSync(img)) unlinkSync(img);
  }
  return { status: 200 };
}

// ---- コマンドの実行（git / wrangler） ----
function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, ...opts });
    let out = '';
    p.stdout?.on('data', (b) => (out += b));
    p.stderr?.on('data', (b) => (out += b));
    p.on('error', (err) => resolve({ code: -1, out: out + String(err) }));
    p.on('close', (code) => resolve({ code, out }));
  });
}

async function gitState() {
  const st = await run('git', ['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-uall', '--', '.']);
  if (st.code !== 0) return { ok: false, error: st.out.trim() };
  const changes = st.out.split('\n').filter(Boolean).map((l) => ({ code: l.slice(0, 2).trim(), path: l.slice(3).replace(/^"|"$/g, '') }));
  const ahead = await run('git', ['rev-list', '--count', '@{u}..HEAD']);
  return { ok: true, changes, ahead: ahead.code === 0 ? Number(ahead.out.trim()) : 0 };
}

async function publish(message) {
  const log = [];
  const state = await gitState();
  if (!state.ok) return { status: 500, errors: [state.error], log: '' };
  if (state.changes.length) {
    const add = await run('git', ['add', '-A', '--', '.']);
    log.push(add.out);
    const commit = await run('git', ['commit', '-m', message || '更新']);
    log.push(commit.out);
    if (commit.code !== 0) return { status: 500, errors: ['コミットに失敗しました'], log: log.join('\n') };
  }
  const push = await run('git', ['push']);
  log.push(push.out);
  if (push.code !== 0) return { status: 500, errors: ['GitHub への送信（push）に失敗しました'], log: log.join('\n') };
  return { status: 200, log: log.join('\n') };
}

// ---- VocaDB から曲の情報を読み込む ----
const PV_HOSTS = { NicoNicoDouga: 'ニコニコ動画', Youtube: 'YouTube', Piapro: 'piapro', SoundCloud: 'SoundCloud', Bilibili: 'bilibili', Vimeo: 'Vimeo', Bandcamp: 'Bandcamp' };
const vocadbIdFrom = (u) => {
  const s = String(u || '').trim();
  if (/^\d+$/.test(s)) return Number(s);
  try {
    const url = new URL(s);
    if (!/(^|\.)vocadb\.net$/.test(url.hostname)) return null;
    const m = url.pathname.match(/\/(?:S|Song\/Details)\/(\d+)/i);
    return m ? Number(m[1]) : null;
  } catch { return null; }
};
const day = (iso) => (iso ? String(iso).slice(0, 10) : '');
async function vocadbGet(id, fields) {
  const r = await fetch(`${process.env.VOCADB_API || 'https://vocadb.net'}/api/songs/${id}?fields=${fields}&lang=Japanese`, { headers: { accept: 'application/json', 'user-agent': 'vocalo-archive-admin' } });
  if (r.status === 404) throw Object.assign(new Error('notfound'), { status: 404 });
  if (!r.ok) throw new Error(`VocaDB ${r.status}`);
  return r.json();
}
const artistName = (a) => a.artist?.name || a.name || '';
async function vocadbSong(rawUrl) {
  const id = vocadbIdFrom(rawUrl);
  if (!id) return { status: 400, errors: ['VocaDB の曲のURL（https://vocadb.net/S/12345 の形）を入れてください'] };
  let s;
  try { s = await vocadbGet(id, 'Artists,Names,PVs'); }
  catch (err) {
    if (err.status === 404) return { status: 404, errors: [`VocaDB に曲 ${id} が見つかりません`] };
    return { status: 502, errors: ['VocaDB に接続できませんでした。パソコンがインターネットにつながっているか確認してください'] };
  }
  const names = s.names || [];
  const jp = names.find((n) => n.language === 'Japanese')?.value;
  const romaji = names.find((n) => n.language === 'Romaji')?.value;
  const artists = s.artists || [];
  const has = (a, c) => String(a.categories || '').split(/,\s*/).includes(c);
  const producers = [...new Set(artists.filter((a) => has(a, 'Producer')).map(artistName).filter(Boolean))];
  const vocals = [...new Set(artists.filter((a) => has(a, 'Vocalist') && !a.isSupport).map(artistName).filter(Boolean))];
  // 最初に投稿された動画（オリジナルの PV のうち一番古いもの）
  const pvs = (s.pvs || []).filter((p) => p.pvType === 'Original').sort((a, b) => String(a.publishDate || '9999').localeCompare(String(b.publishDate || '9999')));
  const pv = pvs[0];
  const out = {
    vocadb: id,
    title: jp || s.defaultName || s.name || '',
    romaji: romaji && romaji !== (jp || s.defaultName) ? romaji : '',
    producers, vocals,
    posted: day(pv?.publishDate) || day(s.publishDate),
    // VocaDB でオリジナルとされている動画すべて（古い順）
    posts: pvs.map((p) => ({ host: PV_HOSTS[p.service] || p.service, id: p.pvId || '', url: p.url || '', state: p.disabled ? '削除済み' : '閲覧可能' })),
    songType: s.songType || '',
    original: null,
  };
  if (s.originalVersionId) {
    try {
      const o = await vocadbGet(s.originalVersionId, 'Artists');
      out.original = { vocadb: s.originalVersionId, title: o.name || o.defaultName || '', author: (o.artists || []).filter((a) => has(a, 'Producer')).map(artistName).join('、') };
    } catch { out.original = { vocadb: s.originalVersionId, title: '', author: '' }; }
  }
  return { status: 200, song: out };
}

// ---- アップロード ----
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function uploadImage(id, ext, buf) {
  if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
  if (!IMAGE_EXT.includes(ext)) return { status: 400, errors: [`画像は ${IMAGE_EXT.join(' ')} のどれかにしてください`] };
  mkdirSync(IMG_DIR, { recursive: true });
  for (const e of IMAGE_EXT) { const f = join(IMG_DIR, `${id}${e}`); if (existsSync(f)) unlinkSync(f); }
  writeFileSync(join(IMG_DIR, `${id}${ext}`), buf);
  return { status: 200, path: `/images/songs/${id}${ext}` };
}

async function uploadProducerIcon(id, ext, buf) {
  if (!ID_RE.test(id)) return { status: 400, errors: ['ボカロP の ID を先に入力してください（半角英小文字・数字・ハイフン）'] };
  if (!IMAGE_EXT.includes(ext)) return { status: 400, errors: [`画像は ${IMAGE_EXT.join(' ')} のどれかにしてください`] };
  mkdirSync(PICON_DIR, { recursive: true });
  for (const e of IMAGE_EXT) { const f = join(PICON_DIR, `${id}${e}`); if (existsSync(f)) unlinkSync(f); }
  writeFileSync(join(PICON_DIR, `${id}${ext}`), buf);
  return { status: 200, path: `/images/producers/${id}${ext}` };
}

async function uploadAudio(id, ext, buf) {
  if (!R2_BUCKET || !AUDIO_BASE) return { status: 400, errors: ['R2 が設定されていません（.env の R2_BUCKET と PUBLIC_AUDIO_BASE）'] };
  if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
  if (!AUDIO_TYPES[ext]) return { status: 400, errors: [`音源は ${Object.keys(AUDIO_TYPES).join(' ')} のどれかにしてください`] };
  const tmp = join(tmpdir(), `vocalo-archive-${Date.now()}${ext}`);
  writeFileSync(tmp, buf);
  const key = `songs/${id}${ext}`;
  // npx を経由せず、インストール済みの wrangler を node で直接動かす（Windows でパスに空白があっても安全）
  const wrangler = join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
  if (!existsSync(wrangler)) return { status: 500, errors: ['wrangler が見つかりません。npm install を実行してください'] };
  const r = await run(process.execPath, [wrangler, 'r2', 'object', 'put', `${R2_BUCKET}/${key}`, '--file', tmp, '--content-type', AUDIO_TYPES[ext], '--remote']);
  try { unlinkSync(tmp); } catch {}
  if (r.code !== 0) return { status: 500, errors: ['R2 へのアップロードに失敗しました。npx wrangler login を済ませているか確認してください'], log: r.out };
  return { status: 200, key };
}

// ---- HTTP ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const reply = (res, r) => send(res, r.status, r);

function serveFile(res, file) {
  if (!existsSync(file)) return send(res, 404, 'not found', 'text/plain');
  send(res, 200, readFileSync(file), TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
}

let PORT = Number(process.env.ADMIN_PORT) || 4322;

// ---- スマホから使うモード（ADMIN_LAN=1）----
// 同じ Wi-Fi のスマホから開けるようにする。パソコン以外からのアクセスには「鍵」が必要
const LAN = process.env.ADMIN_LAN === '1';
const lanIps = () => Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
const KEY_FILE = join(ROOT, 'node_modules/.cache/vocalo-admin-key');
function loadKey() {
  try { const k = readFileSync(KEY_FILE, 'utf8').trim(); if (k.length >= 20) return k; } catch {}
  const k = randomBytes(18).toString('base64url');
  mkdirSync(dirname(KEY_FILE), { recursive: true });
  writeFileSync(KEY_FILE, k);
  return k;
}
const KEY = LAN ? loadKey() : '';
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const cookieKey = (req) => (req.headers.cookie || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === 'admin_key')?.[1] || '';
const lanUrls = () => lanIps().map((ip) => `http://${ip}:${PORT}/?key=${KEY}`);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);

    // パソコン以外（スマホなど）からは、鍵を確認する
    if (!isLocal(req)) {
      if (!LAN) return send(res, 403, 'forbidden', 'text/plain');
      const k = url.searchParams.get('key');
      if (k && same(k, KEY)) {
        res.writeHead(302, { location: '/', 'set-cookie': `admin_key=${KEY}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000` });
        return res.end();
      }
      if (!same(cookieKey(req), KEY)) {
        return send(res, 401, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:24px;line-height:1.7"><h1 style="font-size:20px">開けませんでした</h1><p>パソコンの管理画面の「スマホで開く」に表示される QR コードから開いてください。</p></body>', 'text/html; charset=utf-8');
      }
    }

    // 別のサイトからの書き込みを防ぐ（専用ヘッダーがあり、このサーバーあてのリクエストだけ受け付ける）
    if (req.method !== 'GET') {
      const host = (req.headers.host || '').replace(/:\d+$/, '');
      const okHosts = ['127.0.0.1', 'localhost', ...(LAN ? lanIps() : [])];
      if (req.headers['x-admin'] !== '1' || !okHosts.includes(host)) return send(res, 403, { errors: ['forbidden'] });
    }

    if (req.method === 'GET') {
      if (path === '/') return serveFile(res, join(PUBLIC_DIR, 'index.html'));
      if (path === '/app.js' || path === '/admin.css') return serveFile(res, join(PUBLIC_DIR, path.slice(1)));
      if (path === '/site.css') return serveFile(res, join(ROOT, 'src/styles/global.css'));
      if (path.startsWith('/images/') && !path.includes('..')) return serveFile(res, join(ROOT, 'public', path));
      if (path === '/api/data') {
        return send(res, 200, {
          songs: loadSongs(), producers: loadProducers(), statuses: STATUSES, relations: RELATIONS,
          activities: ACTIVITIES, postStates: POST_STATES, linkKinds: LINK_KINDS, linkStates: LINK_STATES, deadStates: DEAD_STATES, infoDomains: INFO_DOMAINS, siteName: SITE_NAME,
          r2: Boolean(R2_BUCKET && AUDIO_BASE), audioBase: AUDIO_BASE, today: today(),
        });
      }
      if (path === '/api/git') return send(res, 200, await gitState());
      if (path === '/api/vocadb') { const r = await vocadbSong(url.searchParams.get('url')); return send(res, r.status, r); }
      if (path === '/api/lan') return send(res, 200, isLocal(req) ? { enabled: LAN, urls: LAN ? lanUrls() : [] } : { enabled: false, urls: [], remote: true });
      return send(res, 404, 'not found', 'text/plain');
    }

    if (req.method === 'POST' && path === '/api/song') return reply(res, saveSong(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/song/')) return reply(res, deleteSong(path.slice(10)));
    if (req.method === 'POST' && path === '/api/stubs') return reply(res, addStubs(JSON.parse(await readBody(req, 1e6))));
    if (req.method === 'POST' && path === '/api/producer') return reply(res, saveProducer(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/producer/')) return reply(res, deleteProducer(path.slice(14)));
    if (req.method === 'POST' && path === '/api/upload/image') {
      return reply(res, await uploadImage(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 20e6)));
    }
    if (req.method === 'POST' && path === '/api/upload/picon') {
      return reply(res, await uploadProducerIcon(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 20e6)));
    }
    if (req.method === 'POST' && path === '/api/upload/audio') {
      return reply(res, await uploadAudio(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 300e6)));
    }
    if (req.method === 'POST' && path === '/api/publish') {
      const { message } = JSON.parse(await readBody(req, 1e5));
      return reply(res, await publish(String(message || '').slice(0, 500)));
    }
    send(res, 404, { errors: ['not found'] });
  } catch (err) {
    send(res, 500, { errors: [String(err?.message || err)] });
  }
});

function openBrowser(url) {
  if (process.env.ADMIN_NO_OPEN) return;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && PORT < 4340) { PORT++; server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1'); return; }
  console.error(err);
  process.exit(1);
});
server.on('listening', () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`\n管理画面: ${url}`);
  console.log('終了するときは、この画面で Ctrl + C を押すか、ウィンドウを閉じてください。\n');
  if (!R2_BUCKET || !AUDIO_BASE) console.log('（R2 が未設定のため、音源のアップロードは使えません）\n');
  if (LAN) {
    console.log('スマホから使うモードで起動しました。同じ Wi-Fi のスマホから開けます。');
    console.log('パソコンの管理画面の右上「スマホで開く」の QR コードを、スマホで読み取ってください。');
    if (!lanIps().length) console.log('（Wi-Fi などのネットワークが見つかりません。パソコンがネットワークにつながっているか確認してください）');
    console.log('初めて起動したときに Windows のファイアウォールの確認が出たら、「プライベート ネットワーク」で許可してください。\n');
  }
  openBrowser(url);
});
server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1');
