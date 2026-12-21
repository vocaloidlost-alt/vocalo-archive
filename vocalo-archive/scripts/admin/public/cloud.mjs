// インターネット版の管理画面で使う。曲やボカロPの読み書き（core.mjs）をブラウザの中で動かし、
// 変更はまとめて「下書き」（GitHub の admin-draft ブランチ）に保存する。
// 読み込みと保存は Cloudflare の管理用 Worker（scripts/admin/worker.mjs）を通して GitHub に届く。
import * as YAML from 'https://cdn.jsdelivr.net/npm/yaml@2.9.0/browser/index.js';
import { createCore } from '/core.mjs';

const H = { 'x-admin': '1' };
let mem = null; // 最後に読み込んだ下書きの中身 { texts, bins, constants, r2, audioBase }

async function req(method, path, body) {
  const res = await fetch(path, { method, headers: { ...H, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({ errors: [`サーバーからの応答を読めませんでした（${res.status}）`] }));
  if (res.status === 401 && json.login) { location.href = '/api/login'; await new Promise(() => {}); }
  if (!res.ok) throw Object.assign(new Error('api'), { errors: json.errors || ['エラーが発生しました'], status: res.status });
  return json;
}

async function loadFiles() {
  const r = await req('GET', '/api/files');
  mem = { texts: new Map(Object.entries(r.texts)), bins: new Map(Object.entries(r.bins)), constants: r.constants, r2: r.r2, audioBase: r.audioBase };
}

/** 読み込んだ中身の上で動く store。書き込みは changes にためる */
function makeStore() {
  const texts = new Map(mem.texts);
  const bins = new Map(mem.bins);
  const orig = new Set([...mem.texts.keys(), ...mem.bins.keys()]);
  const changes = new Map();
  const del = (p) => { if (orig.has(p)) changes.set(p, { delete: true }); else changes.delete(p); };
  const store = {
    list(dir) {
      const pre = `${dir.replace(/\/$/, '')}/`;
      const names = new Set();
      for (const k of [...texts.keys(), ...bins.keys()]) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) names.add(k.slice(pre.length));
      return [...names];
    },
    read: (p) => (texts.has(p) ? texts.get(p) : null),
    write(p, v) {
      if (typeof v === 'string') { texts.set(p, v); bins.delete(p); changes.set(p, { text: v }); }
      else { texts.delete(p); bins.set(p, 'new'); changes.set(p, { base64: toBase64(v) }); }
    },
    remove(p) { texts.delete(p); bins.delete(p); del(p); },
    exists: (p) => texts.has(p) || bins.has(p),
    rename(a, b) {
      if (texts.has(a)) { const t = texts.get(a); store.write(b, t); store.remove(a); return; }
      if (bins.has(a)) {
        const pending = changes.get(a);
        bins.set(b, bins.get(a));
        changes.set(b, pending?.base64 ? pending : { sha: bins.get(a) });
        bins.delete(a);
        del(a);
      }
    },
  };
  return { store, changes };
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** core の操作を1つ実行し、成功したら変更を下書きに保存する */
async function run(fn, message) {
  await loadFiles();
  const { store, changes } = makeStore();
  const core = createCore({ YAML, constantsSrc: mem.constants, store, r2: mem.r2, audioBase: mem.audioBase, mode: 'cloud' });
  const result = await fn(core);
  if (result.status !== 200) return result;
  if (changes.size) {
    const list = [...changes].map(([path, c]) => ({ path, ...c }));
    await req('POST', '/api/commit', { message: typeof message === 'function' ? message(result) : message, changes: list });
  }
  mem = null;
  return result;
}

const title = (b) => String(b?.data?.title || b?.data?.name || '').trim();

/** app.js の api() から呼ばれる。ブラウザ内で処理する操作なら結果を返し、Worker に任せるものは null を返す */
export async function handle(method, path, body, raw) {
  const url = new URL(path, location.origin);
  const p = url.pathname;
  const q = (k) => url.searchParams.get(k) || '';
  if (method === 'GET' && p === '/api/data') {
    await loadFiles();
    const { store } = makeStore();
    const core = createCore({ YAML, constantsSrc: mem.constants, store, r2: mem.r2, audioBase: mem.audioBase, mode: 'cloud' });
    return { status: 200, ...core.data(), today: today() };
  }
  if (method === 'POST' && p === '/api/song') return run((c) => c.saveSong(body), `曲を保存: ${title(body)}`);
  if (method === 'DELETE' && p.startsWith('/api/song/')) return run((c) => c.deleteSong(decodeURIComponent(p.slice(10))), `曲を削除: ${decodeURIComponent(p.slice(10))}`);
  if (method === 'POST' && p === '/api/bulk') return run((c) => c.bulkEdit(body), `曲をまとめて編集（${(body?.ids || []).length}曲）`);
  if (method === 'GET' && p === '/api/diff') {
    const path = q('path');
    const at = path.search(/(src|public)\//);
    const rel = at >= 0 ? path.slice(at) : '';
    if (!rel) return { status: 200, kind: 'file' };
    const isMd = rel.endsWith('.md');
    const get = async (ref) => {
      if (!isMd) return null;
      const r = await fetch(`/api/blob?ref=${ref}&path=${encodeURIComponent(rel)}`);
      return r.ok ? (await r.json()).text : null;
    };
    await loadFiles();
    const [before, after] = await Promise.all([get('main'), get('draft')]);
    const { store } = makeStore();
    const core = createCore({ YAML, constantsSrc: mem.constants, store, mode: 'cloud' });
    const d = core.diffFile(rel, before, isMd ? after : '');
    if (rel.startsWith('public/images/')) d.image = '/' + rel.slice('public/'.length);
    return { status: 200, ...d };
  }
  if (method === 'POST' && p === '/api/order') return run((c) => c.setOrder(body), `並び番号を振り直し（${(body?.ids || []).length}曲）`);
  if (method === 'POST' && p === '/api/stubs') return run((c) => c.addStubs(body), `曲名をまとめて追加（${(body?.titles || []).length}曲）`);
  if (method === 'POST' && p === '/api/producer') return run((c) => c.saveProducer(body), `ボカロPを保存: ${title(body)}`);
  if (method === 'DELETE' && p.startsWith('/api/producer/')) return run((c) => c.deleteProducer(decodeURIComponent(p.slice(14))), `ボカロPを削除: ${decodeURIComponent(p.slice(14))}`);
  if (method === 'POST' && (p === '/api/upload/image' || p === '/api/upload/picon')) {
    const bytes = new Uint8Array(await raw.arrayBuffer());
    return run((c) => (p === '/api/upload/image' ? c.uploadImage(q('id'), q('ext').toLowerCase(), bytes) : c.uploadProducerIcon(q('id'), q('ext').toLowerCase(), bytes)), `画像を追加: ${q('id')}`);
  }
  return null;
}
