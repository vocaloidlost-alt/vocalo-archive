// 管理画面のサーバー。手元のパソコンだけで動く（127.0.0.1 にしか公開しない）
// 起動: npm run admin  または「管理画面を開く.bat」をダブルクリック
import http from 'node:http';
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync, renameSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import YAML from 'yaml';

const ADMIN_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(ADMIN_DIR, '..', '..');
const SONGS_DIR = join(ROOT, 'src/content/songs');
const PRODUCERS_DIR = join(ROOT, 'src/content/producers');
const IMG_DIR = join(ROOT, 'public/images/songs');
const PUBLIC_DIR = join(ADMIN_DIR, 'public');

const R2_BUCKET = process.env.R2_BUCKET || '';
const AUDIO_BASE = (process.env.PUBLIC_AUDIO_BASE || '').replace(/\/$/, '');

// ---- 定数はサイトと同じものを src/lib/constants.ts から読む ----
const constantsSrc = readFileSync(join(ROOT, 'src/lib/constants.ts'), 'utf8');
const readList = (name) => {
  const m = constantsSrc.match(new RegExp(`${name}\\s*=\\s*\\[([^\\]]*)\\]`));
  return m ? [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]) : [];
};
const STATUSES = readList('STATUSES');
const RELATIONS = readList('RELATIONS');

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
    for (const k of ['posted', 'deleted', 'addedAt']) if (data[k] !== undefined) data[k] = str(data[k]);
    return { id, data, body };
  });
}
function loadProducers() {
  return listIds(PRODUCERS_DIR).map((id) => {
    const { data, body } = parseMd(readFileSync(join(PRODUCERS_DIR, `${id}.md`), 'utf8'));
    return { id, data, body };
  });
}

// ---- 入力の整形と検証 ----
const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const isUrl = (v) => { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };

function normalizeSong(input, producerIds, songIds) {
  const e = [];
  const d = {};
  const s = (k) => clean(input[k] ?? '');
  const arr = (k) => (Array.isArray(input[k]) ? input[k].map(clean).filter(Boolean) : []);

  d.title = s('title'); if (!d.title) e.push('曲名を入力してください');
  d.reading = s('reading'); if (!d.reading) e.push('読みを入力してください');
  if (s('romaji')) d.romaji = s('romaji');
  d.producers = arr('producers');
  if (!d.producers.length) e.push('P を1人以上選んでください');
  for (const p of d.producers) if (!producerIds.includes(p)) e.push(`P「${p}」が見つかりません`);
  d.vocals = arr('vocals'); if (!d.vocals.length) e.push('使用音源を1つ以上入力してください');
  d.posted = s('posted');
  if (!DATE_RE.test(d.posted)) e.push('投稿日は YYYY-MM-DD（または YYYY-MM / YYYY）で入力してください');
  if (s('deleted')) { d.deleted = s('deleted'); if (!DATE_RE.test(d.deleted)) e.push('削除日の形式が正しくありません'); }
  d.status = s('status'); if (!STATUSES.includes(d.status)) e.push('状態を選んでください');
  d.host = s('host'); if (!d.host) e.push('投稿先を入力してください');
  if (s('originalId')) d.originalId = s('originalId');
  if (s('originalUrl')) { d.originalUrl = s('originalUrl'); if (!isUrl(d.originalUrl)) e.push('元のURLの形式が正しくありません'); }
  d.reason = s('reason') || '不明';
  if (s('reasonSource')) d.reasonSource = s('reasonSource');
  if (s('reasonSourceUrl')) { d.reasonSourceUrl = s('reasonSourceUrl'); if (!isUrl(d.reasonSourceUrl)) e.push('出典のURLの形式が正しくありません'); }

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

  if (s('audio')) d.audio = s('audio');
  if (s('image')) d.image = s('image');
  d.addedAt = s('addedAt') || today();
  if (!DATE_RE.test(d.addedAt)) e.push('記録した日の形式が正しくありません');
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
  d.links = (Array.isArray(input.links) ? input.links : [])
    .map((l) => ({ label: clean(l.label ?? ''), url: clean(l.url ?? '') }))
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
function saveSong({ id, prevId, data, body }) {
  if (!ID_RE.test(id || '')) return { status: 400, errors: ['ID は半角英小文字・数字・ハイフンで入力してください'] };
  if (prevId && !ID_RE.test(prevId)) return { status: 400, errors: ['元の ID が正しくありません'] };
  const songs = loadSongs();
  const songIds = songs.map((s) => s.id);
  if ((!prevId || prevId !== id) && songIds.includes(id)) return { status: 409, errors: [`ID「${id}」はすでに使われています`] };
  if (prevId && !songIds.includes(prevId)) return { status: 404, errors: ['編集中の曲が見つかりません。画面を読み込み直してください'] };

  const { data: d, errors } = normalizeSong(data || {}, listIds(PRODUCERS_DIR), [...songIds.filter((x) => x !== prevId), id]);
  if (errors.length) return { status: 400, errors };

  if (prevId && prevId !== id) {
    // 画像のファイル名も ID に合わせる
    if (d.image?.startsWith(`/images/songs/${prevId}.`)) {
      const ext = extname(d.image);
      const from = join(IMG_DIR, `${prevId}${ext}`);
      if (existsSync(from)) { renameSync(from, join(IMG_DIR, `${id}${ext}`)); d.image = `/images/songs/${id}${ext}`; }
    }
    unlinkSync(join(SONGS_DIR, `${prevId}.md`));
    // ほかの曲からのリンクを付け替える
    for (const s of songs) {
      if (s.id === prevId || !Array.isArray(s.data.related)) continue;
      let changed = false;
      for (const r of s.data.related) if (r.song === prevId) { r.song = id; changed = true; }
      if (changed) writeMd(join(SONGS_DIR, `${s.id}.md`), s.data, s.body);
    }
  }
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

function saveProducer({ id, prevId, data, body }) {
  if (!ID_RE.test(id || '')) return { status: 400, errors: ['ID は半角英小文字・数字・ハイフンで入力してください'] };
  const ids = listIds(PRODUCERS_DIR);
  if ((!prevId || prevId !== id) && ids.includes(id)) return { status: 409, errors: [`ID「${id}」はすでに使われています`] };
  if (prevId && !ids.includes(prevId)) return { status: 404, errors: ['編集中の P が見つかりません。画面を読み込み直してください'] };
  const { data: d, errors } = normalizeProducer(data || {});
  if (errors.length) return { status: 400, errors };
  if (prevId && prevId !== id) {
    unlinkSync(join(PRODUCERS_DIR, `${prevId}.md`));
    for (const s of loadSongs()) {
      if (!Array.isArray(s.data.producers) || !s.data.producers.includes(prevId)) continue;
      s.data.producers = s.data.producers.map((p) => (p === prevId ? id : p));
      writeMd(join(SONGS_DIR, `${s.id}.md`), s.data, s.body);
    }
  }
  writeMd(join(PRODUCERS_DIR, `${id}.md`), d, body);
  return { status: 200, id };
}

function deleteProducer(id) {
  if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
  const file = join(PRODUCERS_DIR, `${id}.md`);
  if (!existsSync(file)) return { status: 404, errors: ['P が見つかりません'] };
  const used = loadSongs().filter((s) => (s.data.producers || []).includes(id));
  if (used.length) return { status: 409, errors: [`この P の曲が ${used.length} 曲あるため削除できません（${used.map((s) => s.data.title).join('、')}）。先に曲を削除するか、別の P に付け替えてください`] };
  unlinkSync(file);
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

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);

    // 別のサイトからの書き込みを防ぐ（専用ヘッダーがあるリクエストだけ受け付ける）
    if (req.method !== 'GET') {
      const host = req.headers.host || '';
      if (req.headers['x-admin'] !== '1' || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return send(res, 403, { errors: ['forbidden'] });
    }

    if (req.method === 'GET') {
      if (path === '/') return serveFile(res, join(PUBLIC_DIR, 'index.html'));
      if (path === '/app.js' || path === '/admin.css') return serveFile(res, join(PUBLIC_DIR, path.slice(1)));
      if (path === '/site.css') return serveFile(res, join(ROOT, 'src/styles/global.css'));
      if (path.startsWith('/images/') && !path.includes('..')) return serveFile(res, join(ROOT, 'public', path));
      if (path === '/api/data') {
        return send(res, 200, {
          songs: loadSongs(), producers: loadProducers(), statuses: STATUSES, relations: RELATIONS,
          r2: Boolean(R2_BUCKET && AUDIO_BASE), audioBase: AUDIO_BASE, today: today(),
        });
      }
      if (path === '/api/git') return send(res, 200, await gitState());
      return send(res, 404, 'not found', 'text/plain');
    }

    if (req.method === 'POST' && path === '/api/song') return reply(res, saveSong(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/song/')) return reply(res, deleteSong(path.slice(10)));
    if (req.method === 'POST' && path === '/api/producer') return reply(res, saveProducer(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/producer/')) return reply(res, deleteProducer(path.slice(14)));
    if (req.method === 'POST' && path === '/api/upload/image') {
      return reply(res, await uploadImage(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 20e6)));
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
  if (err.code === 'EADDRINUSE' && PORT < 4340) { PORT++; server.listen(PORT, '127.0.0.1'); return; }
  console.error(err);
  process.exit(1);
});
server.on('listening', () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`\n管理画面: ${url}`);
  console.log('終了するときは、この画面で Ctrl + C を押すか、ウィンドウを閉じてください。\n');
  if (!R2_BUCKET || !AUDIO_BASE) console.log('（R2 が未設定のため、音源のアップロードは使えません）\n');
  openBrowser(url);
});
server.listen(PORT, '127.0.0.1');
