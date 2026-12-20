// インターネット版の管理画面（Cloudflare Worker）。
// 画面のファイル（public/）を配り、GitHub への読み書きと R2 への音源のアップロードを中継する。
// 曲やボカロPの中身の処理はブラウザ側（public/cloud.mjs と public/core.mjs）で行う。
//
// 必要な設定（Cloudflare の Worker の「設定」→「変数とシークレット」）
//   GITHUB_TOKEN        … GitHub のアクセストークン（シークレット）
//   GITHUB_REPO         … 例: vocaloidlost-alt/vocalo-archive
//   BASE_DIR            … リポジトリの中でサイトが入っているフォルダ（例: vocalo-archive。直下なら空）
//   MAIN_BRANCH         … 公開用のブランチ（通常 main）
//   DRAFT_BRANCH        … 下書き用のブランチ（通常 admin-draft）
//   ADMIN_PASSWORD      … 管理画面のパスワード（シークレット）。これか、下の Cloudflare Access のどちらかが必要
//   ACCESS_TEAM_DOMAIN  … （Cloudflare Access を使う場合）チーム名のドメイン（例: xxxx.cloudflareaccess.com）
//   ACCESS_AUD          … （Cloudflare Access を使う場合）アプリケーションの「Audience（AUD）タグ」
//   PUBLIC_AUDIO_BASE   … 音源の公開URL（R2 を使うとき）。R2 のバケットは AUDIO という名前でつなぐ
import { createCore, updatePathOk } from './public/core.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const fail = (msg, status = 500) => Object.assign(new Error(msg), { status });

// ---- Cloudflare Access のログインの確認（署名を検証する） ----
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
let certCache = null;
async function verifyAccess(req, env) {
  const token = req.headers.get('cf-access-jwt-assertion');
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const dec = (x) => JSON.parse(new TextDecoder().decode(b64url(x)));
  let header, payload;
  try { header = dec(h); payload = dec(p); } catch { return null; }
  const team = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD) || payload.iss !== `https://${team}` || !payload.exp || payload.exp * 1000 < Date.now()) return null;
  if (!certCache || certCache.at < Date.now() - 3600e3) {
    const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!r.ok) return null;
    certCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  }
  const jwk = certCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  return ok ? payload.email || 'ok' : null;
}

// ---- パスワードでのログイン（Cloudflare Access を使わない場合） ----
const enc = new TextEncoder();
async function sessionToken(env) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('vocalo-archive-admin-session-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const cookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === name)?.[1] || '';
function sameStr(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
async function verifyPassword(req, env) {
  if (!env.ADMIN_PASSWORD) return null;
  const c = cookie(req, 'admin_session');
  return c && sameStr(c, await sessionToken(env)) ? 'password' : null;
}
const loginPage = (msg = '') => new Response(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ログイン | 管理画面</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/app-icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="WIKI管理"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="theme-color" content="#1a1a1c">
<style>body{margin:0;font:17px/1.6 system-ui,'Noto Sans JP',sans-serif;background:#f4f5f7;color:#1a1a1c}main{max-width:420px;margin:15vh auto;padding:0 16px}h1{font-size:24px}
label{display:block;font-weight:700;font-size:14px;margin:24px 0 8px}input{width:100%;box-sizing:border-box;height:48px;border:1px solid #666;border-radius:8px;padding:0 16px;font-size:16px}
button{margin-top:16px;width:100%;height:48px;border:0;border-radius:8px;background:#1a1a1c;color:#fff;font-weight:700;font-size:16px}p.err{color:#ce0000;font-weight:700}</style></head>
<body><main><h1>管理画面にログイン</h1>${msg ? `<p class="err">${msg}</p>` : ''}<form method="post" action="/api/login"><label for="pw">パスワード</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus><button type="submit">ログイン</button></form></main></body></html>`, { status: msg ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

// ---- GitHub ----
function cfg(env) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw fail('GitHub の設定（GITHUB_TOKEN と GITHUB_REPO）がまだです。README の手順を確認してください', 500);
  return {
    repo: env.GITHUB_REPO,
    base: env.BASE_DIR ? `${env.BASE_DIR.replace(/^\/|\/$/g, '')}/` : '',
    main: env.MAIN_BRANCH || 'main',
    draft: env.DRAFT_BRANCH || 'admin-draft',
    api: env.GITHUB_API || 'https://api.github.com',
  };
}
async function gh(env, method, path, body, accept = 'application/vnd.github+json') {
  const c = cfg(env);
  return fetch(`${c.api}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept, 'user-agent': 'vocalo-archive-admin', 'x-github-api-version': '2022-11-28', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function ghJson(env, method, path, body) {
  const r = await gh(env, method, path, body);
  if (r.status === 401) throw fail('GitHub のアクセストークンが正しくないか、期限が切れています', 502);
  if (r.status === 403) throw fail('GitHub のアクセストークンに、このリポジトリへの書き込みの権限がありません', 502);
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  return { status: r.status, data };
}
async function refSha(env, branch) {
  const r = await ghJson(env, 'GET', `/repos/${cfg(env).repo}/git/ref/heads/${branch}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw fail(`ブランチ ${branch} を読めませんでした（${r.status}）`, 502);
  return r.data.object.sha;
}

/** 下書きのブランチを用意し、公開済みの内容（パソコン版から送った変更など）を取り込む */
async function syncDraft(env) {
  const c = cfg(env);
  const mainSha = await refSha(env, c.main);
  if (!mainSha) throw fail(`ブランチ ${c.main} が見つかりません。GITHUB_REPO と MAIN_BRANCH を確認してください`, 500);
  const draft = await refSha(env, c.draft);
  if (!draft) {
    const r = await ghJson(env, 'POST', `/repos/${c.repo}/git/refs`, { ref: `refs/heads/${c.draft}`, sha: mainSha });
    if (r.status !== 201) throw fail('下書き用のブランチを作れませんでした', 502);
    return mainSha;
  }
  if (draft === mainSha) return draft;
  const cmp = await ghJson(env, 'GET', `/repos/${c.repo}/compare/${c.draft}...${c.main}`);
  if (cmp.status !== 200) throw fail('下書きと公開済みの内容を比べられませんでした', 502);
  if (cmp.data.ahead_by === 0) return draft; // 公開済みの側に新しい変更はない
  if (cmp.data.behind_by === 0) {
    await ghJson(env, 'PATCH', `/repos/${c.repo}/git/refs/heads/${c.draft}`, { sha: mainSha, force: false });
    return mainSha;
  }
  const m = await ghJson(env, 'POST', `/repos/${c.repo}/merges`, { base: c.draft, head: c.main, commit_message: '公開済みの内容を下書きに取り込み' });
  if (m.status === 409) throw fail('下書きと公開済みの内容で、同じファイルが別々に変更されています。パソコン版で同じ曲を編集していないか確認してください', 409);
  return refSha(env, c.draft);
}

/** 下書きの中身（曲・ボカロPのファイル、画像の一覧、定数）をまとめて読む */
async function files(env) {
  const c = cfg(env);
  await syncDraft(env);
  const [owner, name] = c.repo.split('/');
  const ex = (p) => `${c.draft}:${c.base}${p}`;
  const query = `query($o:String!,$n:String!,$s:String!,$p:String!,$c:String!,$q:String!,$i1:String!,$i2:String!){repository(owner:$o,name:$n){
    songs:object(expression:$s){...T} producers:object(expression:$p){...T}
    constants:object(expression:$c){... on Blob{text}}
    presets:object(expression:$q){... on Blob{text}}
    img1:object(expression:$i1){... on Tree{entries{name oid}}} img2:object(expression:$i2){... on Tree{entries{name oid}}}}}
    fragment T on Tree{entries{name oid object{... on Blob{text}}}}`;
  const r = await gh(env, 'POST', '/graphql', {
    query,
    variables: { o: owner, n: name, s: ex('src/content/songs'), p: ex('src/content/producers'), c: ex('src/lib/constants.ts'), q: ex('src/lib/presets.ts'), i1: ex('public/images/songs'), i2: ex('public/images/producers') },
  });
  const out = await r.json().catch(() => null);
  if (!r.ok || !out?.data?.repository) throw fail(`下書きの内容を読めませんでした（${out?.errors?.[0]?.message || r.status}）`, 502);
  const repo = out.data.repository;
  const texts = {};
  for (const [dir, t] of [['src/content/songs', repo.songs], ['src/content/producers', repo.producers]]) {
    for (const e of t?.entries || []) if (e.name.endsWith('.md') && typeof e.object?.text === 'string') texts[`${dir}/${e.name}`] = e.object.text;
  }
  const bins = {};
  for (const [dir, t] of [['public/images/songs', repo.img1], ['public/images/producers', repo.img2]]) for (const e of t?.entries || []) bins[`${dir}/${e.name}`] = e.oid;
  if (!repo.constants?.text) throw fail('src/lib/constants.ts が見つかりません。BASE_DIR の設定を確認してください', 500);
  return { texts, bins, constants: repo.constants.text + '\n' + (repo.presets?.text || ''), r2: Boolean(env.AUDIO && env.PUBLIC_AUDIO_BASE), audioBase: (env.PUBLIC_AUDIO_BASE || '').replace(/\/$/, '') };
}

/** 変更をまとめて1つのコミットにして、下書きに保存する */
async function commit(env, changes, message, { update = false } = {}) {
  const c = cfg(env);
  if (!Array.isArray(changes) || !changes.length) return { status: 200 };
  // ふだんの保存は曲・ボカロP・画像だけ。更新ファイルの取り込みは、データ以外のファイルを書き換えられる
  for (const ch of changes) {
    const ok = update ? updatePathOk(ch.path) : typeof ch.path === 'string' && !ch.path.includes('..') && /^(src\/content|public\/images)\//.test(ch.path);
    if (!ok) throw fail(`保存できないファイルが含まれています（${String(ch.path).slice(0, 80)}）`, 400);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await refSha(env, c.draft);
    const hc = await ghJson(env, 'GET', `/repos/${c.repo}/git/commits/${head}`);
    const tree = [];
    for (const ch of changes) {
      const path = `${c.base}${ch.path}`;
      if (ch.delete) tree.push({ path, mode: '100644', type: 'blob', sha: null });
      else if (typeof ch.text === 'string') tree.push({ path, mode: '100644', type: 'blob', content: ch.text });
      else if (ch.base64) {
        const b = await ghJson(env, 'POST', `/repos/${c.repo}/git/blobs`, { content: ch.base64, encoding: 'base64' });
        if (b.status !== 201) throw fail(update ? `ファイルを保存できませんでした（${ch.path}）` : '画像を保存できませんでした', 502);
        tree.push({ path, mode: '100644', type: 'blob', sha: b.data.sha });
      } else if (ch.sha) tree.push({ path, mode: '100644', type: 'blob', sha: ch.sha });
    }
    const t = await ghJson(env, 'POST', `/repos/${c.repo}/git/trees`, { base_tree: hc.data.tree.sha, tree });
    if (t.status !== 201) throw fail(`保存できませんでした（${t.data?.message || t.status}）`, 502);
    const cm = await ghJson(env, 'POST', `/repos/${c.repo}/git/commits`, { message: String(message || '管理画面から保存').slice(0, 300), tree: t.data.sha, parents: [head] });
    if (cm.status !== 201) throw fail('保存できませんでした（コミット）', 502);
    const up = await ghJson(env, 'PATCH', `/repos/${c.repo}/git/refs/heads/${c.draft}`, { sha: cm.data.sha, force: false });
    if (up.status === 200) return { status: 200, head: cm.data.sha };
    // 別の端末から同時に保存された：最新の下書きの上でやり直す
  }
  throw fail('ほかの端末から同時に保存されたため、保存できませんでした。もう一度保存してください', 409);
}

/** 公開されていない変更（下書きと公開済みの差）の一覧 */
async function state(env) {
  const c = cfg(env);
  await syncDraft(env);
  const cmp = await ghJson(env, 'GET', `/repos/${c.repo}/compare/${c.main}...${c.draft}`);
  if (cmp.status !== 200) return { ok: false, error: '下書きと公開済みの内容を比べられませんでした' };
  const code = { added: 'A', removed: 'D', modified: 'M', renamed: 'R' };
  const changes = (cmp.data.files || []).map((f) => ({ code: code[f.status] || 'M', path: f.status === 'renamed' ? `${f.previous_filename} -> ${f.filename}` : f.filename }));
  return { ok: true, changes, ahead: 0 };
}

/** 下書きを公開用のブランチにまとめて反映する */
async function publish(env, message) {
  const c = cfg(env);
  await syncDraft(env);
  const cmp = await ghJson(env, 'GET', `/repos/${c.repo}/compare/${c.main}...${c.draft}`);
  if (cmp.status === 200 && cmp.data.ahead_by === 0) return { status: 200, log: '公開していない変更はありません' };
  const m = await ghJson(env, 'POST', `/repos/${c.repo}/merges`, { base: c.main, head: c.draft, commit_message: String(message || 'サイトを更新').slice(0, 300) });
  if (m.status === 409) throw fail('公開済みの内容とぶつかったため、公開できませんでした', 409);
  if (m.status !== 201 && m.status !== 204) throw fail(`公開できませんでした（${m.status}）`, 502);
  const mainSha = await refSha(env, c.main);
  await ghJson(env, 'PATCH', `/repos/${c.repo}/git/refs/heads/${c.draft}`, { sha: mainSha, force: false });
  return { status: 200, log: `公開しました（${String(mainSha).slice(0, 7)}）。Cloudflare のビルドが終わると、サイトに反映されます。` };
}

/** 下書きにあるファイル（画像・サイトの CSS）をそのまま返す */
async function raw(env, path, type) {
  const c = cfg(env);
  const r = await gh(env, 'GET', `/repos/${c.repo}/contents/${c.base}${path}?ref=${encodeURIComponent(c.draft)}`, null, 'application/vnd.github.raw');
  if (!r.ok) return new Response('not found', { status: 404 });
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
}

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname);
    const isApi = path.startsWith('/api/') || path === '/site.css' || path.startsWith('/images/');
    if (!isApi) return env.ASSETS.fetch(req);

    // パスワードでのログイン
    if (path === '/api/login') {
      if (!env.ADMIN_PASSWORD) return loginPage('パスワード（ADMIN_PASSWORD）が設定されていません。README の手順を確認してください');
      if (req.method === 'GET') return loginPage();
      const form = await req.formData().catch(() => null);
      const pw = String(form?.get('password') || '');
      const a = await crypto.subtle.digest('SHA-256', enc.encode(pw)), b = await crypto.subtle.digest('SHA-256', enc.encode(env.ADMIN_PASSWORD));
      const ok = sameStr(btoa(String.fromCharCode(...new Uint8Array(a))), btoa(String.fromCharCode(...new Uint8Array(b))));
      if (!ok) { await new Promise((r) => setTimeout(r, 1000)); return loginPage('パスワードが違います'); }
      return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `admin_session=${await sessionToken(env)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000` } });
    }

    // ログインの確認（Cloudflare Access か、パスワード）。どちらも済んでいなければ何もさせない
    if (path !== '/api/mode') {
      const who = (await verifyAccess(req, env)) || (await verifyPassword(req, env));
      if (!who) {
        if (!env.ADMIN_PASSWORD && !(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD)) return json({ errors: ['ログインの方法（ADMIN_PASSWORD か Cloudflare Access）が設定されていません。README の手順を確認してください'] }, 403);
        return json({ errors: ['ログインしてください'], login: Boolean(env.ADMIN_PASSWORD) }, 401);
      }
    }
    if (req.method !== 'GET' && req.headers.get('x-admin') !== '1') return json({ errors: ['forbidden'] }, 403);

    try {
      if (req.method === 'GET') {
        if (path === '/api/mode') return json({ mode: 'cloud' });
        if (path === '/api/lan') return json({ enabled: false, urls: [] });
        if (path === '/api/files') return json(await files(env));
        if (path === '/api/git') return json(await state(env));
        // 公開画面の「中身を見る」用：公開済み（main）か下書きのファイルの中身
        if (path === '/api/blob') {
          const rel = url.searchParams.get('path') || '';
          if (rel.includes('..') || !/^(src\/content|public\/images)\//.test(rel)) return json({ errors: ['読めないファイルです'] }, 400);
          const c = cfg(env);
          const ref = url.searchParams.get('ref') === 'main' ? c.main : c.draft;
          const r = await gh(env, 'GET', `/repos/${c.repo}/contents/${c.base}${rel}?ref=${encodeURIComponent(ref)}`, null, 'application/vnd.github.raw');
          return json(r.ok ? { text: await r.text() } : { text: null });
        }
        if (path === '/api/vocadb-artist') {
          const core = createCore({ YAML: null, constantsSrc: '', store: null, vocadbApi: env.VOCADB_API || 'https://vocadb.net' });
          const r = await core.vocadbArtistSongs(url.searchParams.get('url'));
          return json(r, r.status);
        }
        if (path === '/api/vocadb') {
          const core = createCore({ YAML: null, constantsSrc: '', store: null, vocadbApi: env.VOCADB_API || 'https://vocadb.net' });
          const r = await core.vocadbSong(url.searchParams.get('url'));
          return json(r, r.status);
        }
        if (path === '/site.css') return raw(env, 'src/styles/global.css', 'text/css; charset=utf-8');
        if (path.startsWith('/images/') && !path.includes('..')) {
          const ext = (path.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
          return raw(env, `public${path}`, TYPES[ext] || 'application/octet-stream');
        }
      }
      if (req.method === 'POST' && path === '/api/commit') {
        const b = await req.json();
        return json(await commit(env, b.changes, b.message));
      }
      if (req.method === 'POST' && path === '/api/publish') {
        const b = await req.json();
        return json(await publish(env, b.message));
      }
      // 更新ファイルの取り込み：下書きにある今のファイルの指紋（git の sha）を返す
      if (req.method === 'POST' && path === '/api/update/check') {
        const b = await req.json();
        const c = cfg(env);
        await syncDraft(env);
        const t = await ghJson(env, 'GET', `/repos/${c.repo}/git/trees/${encodeURIComponent(c.draft)}?recursive=1`);
        if (t.status !== 200) return json({ errors: ['今のファイルの一覧を読めませんでした'] }, 502);
        const have = new Map((t.data.tree || []).filter((x) => x.type === 'blob' && x.path.startsWith(c.base)).map((x) => [x.path.slice(c.base.length), x.sha]));
        const shas = {};
        for (const p of Array.isArray(b.paths) ? b.paths : []) if (updatePathOk(p)) shas[p] = have.get(p) ?? null;
        return json({ shas });
      }
      // 更新ファイルの取り込み：下書きに入れる
      if (req.method === 'POST' && path === '/api/update/apply') {
        const b = await req.json();
        const files = Array.isArray(b.files) ? b.files : [];
        await commit(env, files.map((x) => ({ path: x.path, base64: x.base64 })), String(b.message || `更新ファイルを取り込み（${files.length}件）`), { update: true });
        return json({ count: files.length, admin: files.some((x) => String(x.path).startsWith('scripts/admin/')) });
      }
      if (req.method === 'POST' && path === '/api/upload/audio') {
        if (!env.AUDIO || !env.PUBLIC_AUDIO_BASE) return json({ errors: ['R2 が設定されていません（AUDIO のバケットと PUBLIC_AUDIO_BASE）'] }, 400);
        const id = url.searchParams.get('id') || '';
        const ext = (url.searchParams.get('ext') || '').toLowerCase();
        const core = createCore({ YAML: null, constantsSrc: '', store: null });
        const bad = core.checkAudio(id, ext);
        if (bad) return json(bad, bad.status);
        const key = `songs/${id}${ext}`;
        await env.AUDIO.put(key, req.body, { httpMetadata: { contentType: core.AUDIO_TYPES[ext] } });
        return json({ status: 200, key });
      }
      return json({ errors: ['not found'] }, 404);
    } catch (err) {
      return json({ errors: [err.message || String(err)] }, err.status || 500);
    }
  },
};
