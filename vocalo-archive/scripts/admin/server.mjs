// 管理画面のサーバー（パソコン版）。手元のパソコンだけで動く（127.0.0.1 にしか公開しない）
// 起動: npm run admin  または「管理画面を開く.bat」をダブルクリック
// 曲やボカロPの読み書きの中身は public/core.mjs（インターネット版と共通）にある
import http from 'node:http';
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync, renameSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir, networkInterfaces } from 'node:os';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import * as YAML from 'yaml';
import { createCore, updatePathOk } from './public/core.mjs';

const ADMIN_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(ADMIN_DIR, '..', '..');
const PUBLIC_DIR = join(ADMIN_DIR, 'public');

const R2_BUCKET = process.env.R2_BUCKET || '';
const AUDIO_BASE = (process.env.PUBLIC_AUDIO_BASE || '').replace(/\/$/, '');

// ---- パソコンのフォルダを読み書きする store ----
const abs = (p) => join(ROOT, p);
const fsStore = {
  list: (dir) => (existsSync(abs(dir)) ? readdirSync(abs(dir)) : []),
  read: (p) => readFileSync(abs(p), 'utf8'),
  write: (p, v) => { mkdirSync(dirname(abs(p)), { recursive: true }); writeFileSync(abs(p), v); },
  remove: (p) => { if (existsSync(abs(p))) unlinkSync(abs(p)); },
  exists: (p) => existsSync(abs(p)),
  rename: (a, b) => { mkdirSync(dirname(abs(b)), { recursive: true }); renameSync(abs(a), abs(b)); },
};
// 定数（src/lib/constants.ts）は毎回読み直す（サイト側で変えたらすぐ反映されるように）
const core = () => createCore({
  YAML, store: fsStore, constantsSrc: readFileSync(join(ROOT, 'src/lib/constants.ts'), 'utf8') + '\n' + (existsSync(join(ROOT, 'src/lib/presets.ts')) ? readFileSync(join(ROOT, 'src/lib/presets.ts'), 'utf8') : ''),
  r2: Boolean(R2_BUCKET && AUDIO_BASE), audioBase: AUDIO_BASE, vocadbApi: process.env.VOCADB_API || 'https://vocadb.net', mode: 'local',
});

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

// 公開画面用：まだ GitHub に送っていない変更の「前」と「後」を比べる
async function fileDiff(path) {
  const at = path.search(/(src|public)\//);
  const rel = at >= 0 ? path.slice(at) : '';
  if (!rel || rel.includes('..')) return { kind: 'file' };
  const show = async (rev) => {
    const r = await run('git', ['show', `${rev}:./${rel}`], { stdio: ['ignore', 'pipe', 'ignore'] });
    return r.code === 0 ? r.out : null;
  };
  const isMd = rel.endsWith('.md');
  const before = isMd ? ((await show('@{u}')) ?? (await show('HEAD'))) : null;
  let after = null;
  try { after = isMd ? readFileSync(join(ROOT, rel), 'utf8') : (existsSync(join(ROOT, rel)) ? '' : null); } catch {}
  const d = core().diffFile(rel, before, after);
  if (rel.startsWith('public/images/') && after !== null) d.image = '/' + rel.slice('public/'.length);
  return d;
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
  // インターネット版の管理画面で公開した変更を先に取り込む
  const pull = await run('git', ['pull', '--no-rebase', '--no-edit']);
  log.push(pull.out);
  if (pull.code !== 0) return { status: 500, errors: ['GitHub の最新の内容を取り込めませんでした（同じファイルを別の場所でも編集した可能性があります）'], log: log.join('\n') };
  const push = await run('git', ['push']);
  log.push(push.out);
  if (push.code !== 0) return { status: 500, errors: ['GitHub への送信（push）に失敗しました'], log: log.join('\n') };
  return { status: 200, log: log.join('\n') };
}

// ---- アップロード ----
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

async function uploadAudio(id, ext, buf) {
  if (!R2_BUCKET || !AUDIO_BASE) return { status: 400, errors: ['R2 が設定されていません（.env の R2_BUCKET と PUBLIC_AUDIO_BASE）'] };
  const c = core();
  const bad = c.checkAudio(id, ext);
  if (bad) return bad;
  const AUDIO_TYPES = c.AUDIO_TYPES;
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.webmanifest': 'application/manifest+json' };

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
      if (['/app.js', '/admin.css', '/core.mjs', '/yomi.mjs', '/manifest.webmanifest'].includes(path) || /^\/app-icons\/[a-z0-9-]+\.(png|svg)$/.test(path)) return serveFile(res, join(PUBLIC_DIR, path.slice(1)));
      if (path === '/site.css') return serveFile(res, join(ROOT, 'src/styles/global.css'));
      if (path.startsWith('/images/') && !path.includes('..')) return serveFile(res, join(ROOT, 'public', path));
      if (path === '/api/mode') return send(res, 200, { mode: 'local' });
      if (path === '/api/data') return send(res, 200, core().data());
      if (path === '/api/git') return send(res, 200, await gitState());
      if (path === '/api/diff') return send(res, 200, await fileDiff(url.searchParams.get('path') || ''));
      if (path === '/api/vocadb-artist') { const r = await core().vocadbArtistSongs(url.searchParams.get('url')); return send(res, r.status, r); }
      if (path === '/api/vocadb') { const r = await core().vocadbSong(url.searchParams.get('url')); return send(res, r.status, r); }
      if (path === '/api/lan') return send(res, 200, isLocal(req) ? { enabled: LAN, urls: LAN ? lanUrls() : [] } : { enabled: false, urls: [], remote: true });
      return send(res, 404, 'not found', 'text/plain');
    }

    if (req.method === 'POST' && path === '/api/song') return reply(res, core().saveSong(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/song/')) return reply(res, core().deleteSong(path.slice(10)));
    if (req.method === 'POST' && path === '/api/bulk') return reply(res, core().bulkEdit(JSON.parse(await readBody(req, 1e6))));
    if (req.method === 'POST' && path === '/api/order') return reply(res, core().setOrder(JSON.parse(await readBody(req, 1e6))));
    if (req.method === 'POST' && path === '/api/stubs') return reply(res, core().addStubs(JSON.parse(await readBody(req, 1e6))));
    if (req.method === 'POST' && path === '/api/producer') return reply(res, core().saveProducer(JSON.parse(await readBody(req, 5e6))));
    if (req.method === 'DELETE' && path.startsWith('/api/producer/')) return reply(res, core().deleteProducer(path.slice(14)));
    if (req.method === 'POST' && path === '/api/upload/image') {
      return reply(res, core().uploadImage(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 20e6)));
    }
    if (req.method === 'POST' && path === '/api/upload/picon') {
      return reply(res, core().uploadProducerIcon(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 20e6)));
    }
    if (req.method === 'POST' && path === '/api/upload/audio') {
      return reply(res, await uploadAudio(url.searchParams.get('id') || '', (url.searchParams.get('ext') || '').toLowerCase(), await readBody(req, 300e6)));
    }
    // 更新ファイルの取り込み：今のファイルとの違いを調べる（git と同じ方法で中身の指紋を作る）
    if (req.method === 'POST' && path === '/api/update/check') {
      const { paths } = JSON.parse(await readBody(req, 1e6));
      const shas = {};
      for (const p of Array.isArray(paths) ? paths : []) {
        if (!updatePathOk(p)) continue;
        const f = join(ROOT, p);
        if (!existsSync(f)) { shas[p] = null; continue; }
        const buf = readFileSync(f);
        shas[p] = createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
      }
      return send(res, 200, { shas });
    }
    // 更新ファイルの取り込み：ファイルを書き込む
    if (req.method === 'POST' && path === '/api/update/apply') {
      const { files } = JSON.parse(await readBody(req, 60e6));
      const list = Array.isArray(files) ? files : [];
      const bad = list.filter((x) => !updatePathOk(x.path)).map((x) => x.path);
      if (bad.length) return send(res, 400, { errors: [`取り込めないファイルが含まれています：${bad.join('、')}`] });
      for (const x of list) {
        const f = join(ROOT, x.path);
        mkdirSync(dirname(f), { recursive: true });
        writeFileSync(f, Buffer.from(String(x.base64 || ''), 'base64'));
      }
      return send(res, 200, { count: list.length, admin: list.some((x) => x.path.startsWith('scripts/admin/')) });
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
  if (err.code === 'EADDRINUSE' && PORT < 4340) { PORT++; // 起動時に、インターネット版の管理画面で公開した変更を取り込んでおく（変更が残っていなければ）
(async () => {
  const st = await run('git', ['status', '--porcelain', '--', '.']);
  if (st.code === 0 && !st.out.trim()) {
    const r = await run('git', ['pull', '--ff-only']);
    if (r.code === 0 && !/Already up to date|すでに最新/.test(r.out)) console.log('GitHub の最新の内容を取り込みました。');
  }
  server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1');
})(); return; }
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
// 起動時に、インターネット版の管理画面で公開した変更を取り込んでおく（変更が残っていなければ）
(async () => {
  const st = await run('git', ['status', '--porcelain', '--', '.']);
  if (st.code === 0 && !st.out.trim()) {
    const r = await run('git', ['pull', '--ff-only']);
    if (r.code === 0 && !/Already up to date|すでに最新/.test(r.out)) console.log('GitHub の最新の内容を取り込みました。');
  }
  server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1');
})();
