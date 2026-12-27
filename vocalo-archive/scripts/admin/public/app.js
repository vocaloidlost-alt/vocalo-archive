// 管理画面のクライアント。データは server.mjs の /api/* から読み書きする

// ---------- 設定 ----------
const TAG_PRESETS = { 作品の位置づけ: ['オリジナル曲', 'デビュー作', 'リメイク元', 'リメイク版', 'カバー'] };
const VOCAL_PRESETS = ['初音ミク', '鏡音リン', '鏡音レン', '巡音ルカ', 'MEIKO', 'KAITO', 'GUMI', 'IA', '結月ゆかり', '重音テト', 'v flower', '可不', '歌愛ユキ', 'Fukase'];
const HOST_PRESETS = ['ニコニコ動画', 'YouTube', 'piapro', 'SoundCloud', 'bilibili', 'X（旧Twitter）'];
// 入力候補は src/lib/constants.ts から読む（なければ上の一覧）
const preset = (k, fallback = []) => (D?.presets?.[k]?.length ? D.presets[k] : fallback);
const datalist = (id, items) => `<datalist id="${id}">${[...new Set(items)].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
// 表記の揺れをなくすための比べ方（全角半角・大文字小文字・空白の違いを無視）
const looseKey = (v) => String(v).normalize('NFKC').toLowerCase().replace(/[\s・･]/g, '').replace(/[〜～]/g, '~');
const fixVocal = (v) => (D?.vocalAliases || {})[String(v).normalize('NFKC').replace(/～/g, '〜').trim().toLowerCase()] || v;
const RELATION_LABEL = { リメイク版: 'この曲のリメイク版', リメイク元: 'この曲のリメイク元', 原曲: 'この曲がカバーした原曲' };

// ---------- 共通 ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDate = (d) => (d ? String(d).replaceAll('-', '.') : '不明');
const ICONS = {
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  next: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  dn: '<path d="m6 9 6 6 6-6"/>',
  grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  wand: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
};
const icon = (n, size = 20) => `<svg class="icon" style="width:${size}px;height:${size}px" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// インターネット版では、曲やボカロPの読み書きをブラウザの中（cloud.mjs）で行う
let CLOUD = null;
async function api(method, path, body, raw) {
  if (CLOUD) {
    const r = await CLOUD.handle(method, path, body, raw);
    if (r) {
      if (r.status && r.status >= 400) throw Object.assign(new Error('api'), { errors: r.errors || ['エラーが発生しました'], log: r.log });
      return r;
    }
  }
  const opts = { method, headers: { 'x-admin': '1' } };
  if (raw) { opts.body = raw; opts.headers['content-type'] = 'application/octet-stream'; }
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['content-type'] = 'application/json'; }
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({ errors: [`サーバーからの応答を読めませんでした（${res.status}）`] }));
  if (res.status === 401 && json.login) { location.href = '/api/login'; await new Promise(() => {}); }
  if (!res.ok) throw Object.assign(new Error('api'), { errors: json.errors || ['エラーが発生しました'], log: json.log });
  return json;
}

let D = null;
let LANINFO = { enabled: false, urls: [] };
let dirty = false;
const load = async () => { D = await api('GET', '/api/data'); };
const pById = (id) => D.producers.find((p) => p.id === id);
const sById = (id) => D.songs.find((s) => s.id === id);
const pNames = (ids = []) => ids.map((id) => pById(id)?.data.name ?? id).join('、');

// ---------- このブラウザに残す情報（一時保存・前回の続き・一覧の状態） ----------
const ls = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
const draftKey = (kind, id) => `admin-draft:${kind}:${id || 'new'}`;
const fmtTime = (t) => { const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function draftBanner(draft) {
  return `<div class="notice draft-banner" role="status"><h2>${icon('history')}保存していない入力が残っています（${fmtTime(draft.at)}）</h2>
    <p>前に入力して、保存しないまま閉じた内容です。${draft.hasFile ? '選んでいた画像・音源ファイルは残っていないので、選び直してください。' : ''}</p>
    <div class="actions"><button type="button" class="btn btn-sm btn-primary" data-draft="restore">続きを入れる</button><button type="button" class="btn btn-sm" data-draft="drop">消す</button></div></div>`;
}
/** 入力中の内容を、少し間をおいてこのブラウザに一時保存する */
function autosave(f, key, collect) {
  let timer = 0;
  const run = () => { clearTimeout(timer); timer = setTimeout(() => { if (dirty) ls.set(key, { at: Date.now(), ...collect() }); }, 800); };
  ['input', 'change', 'multichange'].forEach((t) => f.addEventListener(t, run));
}
// 解説・プロフィールの書式ボタン
const mdBar = () => `<div class="mdbar" role="toolbar" aria-label="書式"><button type="button" data-md="link">${icon('link', 16)}リンク</button><button type="button" data-md="b"><b>B</b>太字</button><button type="button" data-md="h">見出し</button><button type="button" data-md="ul">${icon('list', 16)}箇条書き</button></div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-md]');
  if (!b) return;
  const ta = b.closest('.field').querySelector('textarea');
  const v = ta.value, s0 = ta.selectionStart, s1 = ta.selectionEnd, sel = v.slice(s0, s1);
  const ls0 = v.lastIndexOf('\n', s0 - 1) + 1;
  const le = v.indexOf('\n', s0) < 0 ? v.length : v.indexOf('\n', s0);
  const kind = b.dataset.md;
  if (kind === 'link') {
    const ins = `[${sel || 'リンクの文字'}](https://)`;
    ta.setRangeText(ins, s0, s1, 'end');
    ta.setSelectionRange(s0 + ins.length - 9, s0 + ins.length - 1);
  } else if (kind === 'b') {
    const ins = `**${sel || '太字にする文字'}**`;
    ta.setRangeText(ins, s0, s1, 'end');
    if (!sel) ta.setSelectionRange(s0 + 2, s0 + ins.length - 2);
  } else if (kind === 'h') {
    // 見出しは、その行全体を太字の1行にする（サイトでは段落の見出しとして表示）
    const line = v.slice(ls0, le).replace(/^\*\*|\*\*$/g, '') || '見出し';
    ta.setRangeText(`**${line}**`, ls0, le, 'end');
  } else if (kind === 'ul') {
    ta.setRangeText('- ', ls0, ls0, 'end');
  }
  ta.focus();
  ta.dispatchEvent(new Event('input', { bubbles: true }));
});
// Ctrl+S（Mac は ⌘+S）で保存
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
  const f = $('#f');
  if (!f || $('#dlg').open) return;
  e.preventDefault();
  f.requestSubmit();
});
// PC版の表示（スマホでも PC と同じ幅で表示する）
const VIEW_KEY = 'admin-view';
const isPcView = () => { try { return localStorage.getItem(VIEW_KEY) === 'pc'; } catch { return false; } };
const smallTouch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
// 画面に収まる倍率（PC版の表示では 1280px 幅を画面に縮めて表示する）
function baseScale() {
  if (!isPcView()) return 1;
  const w = innerWidth > innerHeight && screen.width < screen.height ? screen.height : screen.width;
  return Math.min(1, Math.round((w / 1280) * 1000) / 1000);
}
const baseViewport = () => (isPcView() ? `width=1280, initial-scale=${baseScale()}` : 'width=device-width, initial-scale=1');
function applyView() {
  const m = document.querySelector('meta[name=viewport]');
  if (m) m.content = baseViewport();
}
applyView();
addEventListener('orientationchange', () => setTimeout(applyView, 200));
// 入力欄を押したときに iPhone が勝手に拡大・縮小しないようにする
// ・スマホ表示：入力欄の文字を 16px にしてあるので、iPhone は自動で拡大しない。画面の倍率には触らない（触ると縮小されてしまう）
// ・PC表示：画面を縮めて表示しているので、押した瞬間の倍率のまま止める。入力が終わったら、そのときの倍率のまま止めるのをやめる
// 今の倍率は「画面の幅 ÷ 見えている幅」で測る（iPhone の screen.width は横向きでも縦向きの幅のまま）
function currentScale() {
  const w = innerWidth > innerHeight && screen.width < screen.height ? screen.height : screen.width;
  const vw = window.visualViewport?.width || innerWidth;
  return Math.round((w / vw) * 1000) / 1000;
}
let zoomLocked = false;
function lockZoom() {
  if (!isPcView()) return;
  const m = document.querySelector('meta[name=viewport]');
  if (!m) return;
  const now = currentScale();
  m.content = `width=1280, initial-scale=${now}, maximum-scale=${now}`;
  zoomLocked = true;
}
document.addEventListener('touchstart', (e) => { if (e.target.closest?.('input, textarea, select, [contenteditable]')) lockZoom(); }, { passive: true, capture: true });
document.addEventListener('focusout', () => {
  if (!zoomLocked) return;
  setTimeout(() => {
    if (document.activeElement?.matches?.('input, textarea, select')) return;
    zoomLocked = false;
    const m = document.querySelector('meta[name=viewport]');
    if (m && isPcView()) m.content = `width=1280, initial-scale=${currentScale()}`;
  }, 300);
});

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
}

function errorBox(errors, title = '保存できませんでした') {
  return `<div class="notice error" role="alert" tabindex="-1"><h2>${icon('alert')}${esc(title)}</h2><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
}
function showErrors(el, errors, title) {
  el.innerHTML = errorBox(errors, title);
  el.hidden = false;
  el.firstElementChild.focus();
  el.scrollIntoView({ block: 'center' });
}

// ---------- ひらがな → ローマ字（ID の自動作成用） ----------
const KANA = {};
'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をwo がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu ぁa ぃi ぅu ぇe ぉo ゃya ゅyu ょyo ゎwa ゐi ゑe'
  .split(' ').forEach((p) => { KANA[p[0]] = p.slice(1); });
const YOON = {};
for (const [k, c] of Object.entries({ き: 'k', ぎ: 'g', に: 'n', ひ: 'h', び: 'b', ぴ: 'p', み: 'm', り: 'r' })) { YOON[k + 'ゃ'] = c + 'ya'; YOON[k + 'ゅ'] = c + 'yu'; YOON[k + 'ょ'] = c + 'yo'; }
for (const [k, c] of Object.entries({ し: 'sh', じ: 'j', ち: 'ch', ぢ: 'j' })) { YOON[k + 'ゃ'] = c + 'a'; YOON[k + 'ゅ'] = c + 'u'; YOON[k + 'ょ'] = c + 'o'; YOON[k + 'ぇ'] = c + 'e'; }
Object.assign(YOON, { ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', うぃ: 'wi', うぇ: 'we', うぉ: 'wo', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', つぁ: 'tsa' });

function toRomaji(input) {
  const s = input.normalize('NFKC').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).toLowerCase();
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (YOON[two]) { out += YOON[two]; i++; continue; }
    const c = s[i];
    if (c === 'っ') { const nx = YOON[s.slice(i + 1, i + 3)] || KANA[s[i + 1]] || ''; out += nx ? (nx.startsWith('ch') ? 't' : nx[0]) : ''; continue; }
    if (c === 'ん') { out += /^[aiueoy]/.test(KANA[s[i + 1]] || '') ? "n-" : 'n'; continue; }
    if (c === 'ー') continue;
    if (KANA[c] !== undefined) { out += KANA[c]; continue; }
    if (/[a-z0-9]/.test(c)) { out += c; continue; }
    out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '');
}
function uniqueId(base, taken, own) {
  if (!base) return '';
  let id = base, n = 2;
  while (taken.includes(id) && id !== own) id = `${base}-${n++}`;
  return id;
}

// ---------- URL から投稿先と動画IDを判別 ----------
// Wayback Machine のURL（web.archive.org/web/日時/元のURL。日時が「*」のものも）なら、後ろの元のURLだけにする
function unwrapWayback(u) {
  const m = String(u ?? '').trim().match(/^(?:https?:\/\/)?(?:www\.)?web\.archive\.org\/web\/[^/]*\/(.+)$/i);
  if (!m) return u;
  let inner = m[1].replace(/^(https?):\/+/i, '$1://');
  if (!/^https?:\/\//i.test(inner)) inner = `https://${inner}`;
  return inner;
}
function detectUrl(u) {
  let url;
  try { url = new URL(u.trim()); } catch { return null; }
  const h = url.hostname.replace(/^(www|sp|m)\./, '');
  if (/(^|\.)nicovideo\.jp$/.test(h) || h === 'nico.ms') return { host: 'ニコニコ動画', id: url.pathname.match(/((?:sm|nm|so)\d+)/)?.[1] };
  if (h === 'youtube.com' || h === 'music.youtube.com') return { host: 'YouTube', id: url.searchParams.get('v') || url.pathname.match(/\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1] };
  if (h === 'youtu.be') return { host: 'YouTube', id: url.pathname.slice(1) || undefined };
  if (h === 'piapro.jp') return { host: 'piapro', id: url.pathname.match(/\/(?:t|content)\/([\w-]+)/)?.[1] };
  if (h === 'pixiv.net') return { host: 'pixiv', id: url.pathname.match(/\/artworks\/(\d+)/)?.[1] || url.searchParams.get('illust_id') || undefined };
  if (h === 'soundcloud.com') return { host: 'SoundCloud' };
  if (h.endsWith('bilibili.com')) return { host: 'bilibili', id: url.pathname.match(/(BV\w+|av\d+)/)?.[1] };
  if (h === 'x.com' || h === 'twitter.com') return { host: 'X' };
  return { host: h };
}

// ---------- 部品 ----------
function multi(name, values, listId, placeholder) {
  return `<div class="multi" data-multi="${name}">${values.map(multiItem).join('')}<input type="text" ${listId ? `list="${listId}"` : ''} placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></div>`;
}
const multiItem = (v) => `<span class="item" data-value="${esc(v)}">${esc(v)}<button type="button" aria-label="${esc(v)}を外す">${icon('x', 16)}</button></span>`;
const multiValues = (root, name) => $$(`[data-multi="${name}"] .item`, root).map((i) => i.dataset.value);
async function multiAdd(box, raw) {
  let vals = raw.split(/[,、，]/).map((s) => s.trim()).filter(Boolean);
  if (box.dataset.multi === 'vocals') {
    vals = vals.map((v) => { const fixed = fixVocal(v); if (fixed !== v) toast(`「${v}」を「${fixed}」に直しました`); return fixed; });
  }
  if (box.dataset.multi === 'newtags') {
    const known = [...new Set([...D.songs.flatMap((s) => s.data.tags || []), ...$$('[name="tag"]').map((i) => i.value)])];
    const out = [];
    for (const v of vals) {
      const near = known.find((t) => t !== v && looseKey(t) === looseKey(v));
      if (near && (await confirmDialog('似ているタグがあります', `「${v}」と似ているタグ「${near}」がすでにあります。表記を揃えるため、「${near}」を使いますか？`, `「${near}」を使う`))) {
        const ck = $$('[name="tag"]').find((i) => i.value === near);
        if (ck) { ck.checked = true; markDirty(); continue; }
        out.push(near);
      } else out.push(v);
    }
    vals = out;
  }
  const have = $$('.item', box).map((i) => i.dataset.value);
  for (const v of vals) if (!have.includes(v)) $('input', box).insertAdjacentHTML('beforebegin', multiItem(v));
  $('input', box).value = '';
  markDirty();
  box.dispatchEvent(new Event('multichange', { bubbles: true }));
}
document.addEventListener('keydown', (e) => {
  const inp = e.target.closest?.('.multi input');
  if (!inp) return;
  if ((e.key === 'Enter' || e.key === ',' || e.key === '、') && !e.isComposing) {
    e.preventDefault();
    if (inp.value.trim()) multiAdd(inp.parentElement, inp.value);
  } else if (e.key === 'Backspace' && !inp.value) {
    const items = $$('.item', inp.parentElement);
    items.at(-1)?.remove();
    markDirty();
  }
});
document.addEventListener('focusout', (e) => {
  const inp = e.target.closest?.('.multi input');
  if (inp && inp.value.trim()) multiAdd(inp.parentElement, inp.value);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('.multi .item button');
  if (b) { const box = b.closest('.multi'); b.closest('.item').remove(); markDirty(); box.dispatchEvent(new Event('multichange', { bubbles: true })); }
});


// ---------- 読みの自動入力 ----------
// 読み（と曲のローマ字表記）が空のあいだは、曲名・名前を入れると自動で入る。手で直したらそれ以降は上書きしない
let yomiMod = null;
const loadYomi = () => (yomiMod ||= import('/yomi.mjs').catch((e) => { yomiMod = null; throw e; }));
async function getYomi(title) { return (await loadYomi()).yomi(title); }
const yomiButton = () => `<button type="button" class="linkish" data-yomi style="min-height:0">${icon('wand')}読みを自動で入れる</button>`;
function attachYomi(f, src, targets) {
  const last = {};
  for (const t of targets) last[t] = f.elements[t].value ? null : '';
  let timer = 0, seq = 0;
  const run = async (force) => {
    const title = f.elements[src].value;
    const want = targets.filter((t) => force || f.elements[t].value === last[t]);
    if (!want.length) return;
    const my = ++seq;
    const btn = $('[data-yomi]', f);
    if (force && btn) btn.disabled = true;
    try {
      const y = await getYomi(title);
      if (my !== seq) return;
      for (const t of want) {
        if (!force && f.elements[t].value !== last[t]) continue;
        const v = y[t] ?? '';
        f.elements[t].value = v;
        last[t] = v;
        f.elements[t].dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch { if (force) toast('読みを調べられませんでした。通信状態を確かめてください'); }
    finally { if (btn) btn.disabled = false; }
  };
  f.addEventListener('input', (e) => {
    if (e.target.name !== src) return;
    clearTimeout(timer);
    timer = setTimeout(() => run(false), 400);
  });
  $('[data-yomi]', f)?.addEventListener('click', () => run(true));
  loadYomi().then((m) => m.preloadYomi()).catch(() => {});
  return { refresh: () => run(false) };
}

const field = (label, inner, { req = false, hint = '' } = {}) =>
  `<label class="field"><span class="label">${esc(label)}${req ? '<span class="req">必須</span>' : ''}</span>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
const text = (name, value, attrs = '') => `<input type="text" name="${name}" value="${esc(value ?? '')}" ${attrs}>`;

function markDirty() { dirty = true; }

/** ファイル選択欄にドラッグ＆ドロップを付ける。落とした画像を input に入れて change を発生させる */
function attachDrop(drop, input, onReject) {
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('image/'));
    if (!file) { onReject?.(); return; }
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---------- ダイアログ ----------
const dlg = $('#dlg');
function openDialog(title, html) {
  $('#dlg-title').textContent = title;
  $('#dlg-body').innerHTML = html;
  dlg.showModal();
}
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
function confirmDialog(title, message, okLabel = 'OK', danger = false) {
  return new Promise((resolve) => {
    openDialog(title, `<p>${message}</p><div class="actions" style="margin-top:24px"><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okLabel)}</button><button type="button" class="btn" data-close>キャンセル</button></div>`);
    const done = (v) => { dlg.removeEventListener('close', onClose); resolve(v); };
    const onClose = () => done(false);
    dlg.addEventListener('close', onClose);
    $('[data-ok]', dlg).addEventListener('click', () => { dlg.removeEventListener('close', onClose); dlg.close(); resolve(true); });
  });
}

// ---------- ルーティング ----------
let lastHash = location.hash;
let skipGuard = false;
async function route() {
  if (!skipGuard && dirty && location.hash !== lastHash) {
    if (!confirm('保存していない変更があります。破棄して移動しますか？')) { skipGuard = true; location.hash = lastHash; return; }
  }
  skipGuard = false;
  dirty = false;
  lastHash = location.hash;
  const h = location.hash.slice(1) || 'songs';
  const [view, arg] = h.split('/');
  renderNav(view);
  const v = $('#view');
  if (view === 'songs') viewSongs(v);
  else if (view === 'song') viewSongForm(v, arg ? decodeURIComponent(arg) : null);
  else if (view === 'newsong') viewSongForm(v, null, arg ? decodeURIComponent(arg) : null);
  else if (view === 'producers') viewProducers(v);
  else if (view === 'producer') viewProducerForm(v, arg ? decodeURIComponent(arg) : null);
  else if (view === 'todo') viewTodo(v);
  else if (view === 'publish') viewPublish(v);
  else if (view === 'update') viewUpdate(v);
  else viewSongs(v);
  if (view !== 'songs' && h !== '') window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

function renderNav(view) {
  const cur = { song: 'songs', newsong: 'songs', producer: 'producers' }[view] || view;
  const items = [
    ['songs', '曲', D.songs.length],
    ['producers', 'ボカロP', D.producers.length],
    ['todo', '未入力', todoCount()],
    ['publish', '公開', null],
  ];
  $('#nav').innerHTML = items.map(([k, l, n]) => `<a href="#${k}" ${cur === k ? 'aria-current="page"' : ''}>${l}${n !== null ? `<span class="count">${n}</span>` : ''}</a>`).join('')
    + (LANINFO.enabled ? `<button type="button" class="btn btn-sm" id="open-phone">${icon('phone', 16)}スマホで開く</button>` : '')
    + (smallTouch || isPcView() ? `<button type="button" class="btn btn-sm" id="view-toggle">${icon('monitor', 16)}${isPcView() ? 'スマホ版の表示に戻す' : 'PC版の表示'}</button>` : '');
  $('#view-toggle')?.addEventListener('click', () => { try { if (isPcView()) localStorage.removeItem(VIEW_KEY); else localStorage.setItem(VIEW_KEY, 'pc'); } catch {} applyView(); renderNav(view); });
  $('#open-phone')?.addEventListener('click', showPhoneDialog);
  document.querySelector('.logo').firstChild.textContent = D.siteName || '管理画面';
}

const STATUS_COLORS = { 未発掘: '#ffffff', 一部発掘: '#ffd43d', 映像発掘: '#9a9a9a', 音源発掘: '#5e5e5e', 発掘済み: '#1a1a1c' };
const digLabel = (s) => `<span class="dig"><i style="background:${STATUS_COLORS[s] || '#fff'}"></i>${esc(s)}</span>`;
const pageLabel = (s) => (s.data.page ? `<span class="chip">公開</span>` : `<span class="chip muted">ページなし</span>`);
const cmpStr = (a, b) => (a && b ? String(a).localeCompare(String(b)) : a ? -1 : b ? 1 : 0);
// 並び順：ページのある曲は番号順。番号のない曲はその後ろに、最初に追加した順（記録した日 → 追加した順）
const draftNo = (id) => Number(id.match(/-draft-(\d+)$/)?.[1] ?? Infinity);
const songOrder = (a, b) => (a.data.no || b.data.no
  ? cmpStr(a.data.no, b.data.no) || a.id.localeCompare(b.id)
  : cmpStr(a.data.addedAt, b.data.addedAt) || draftNo(a.id) - draftNo(b.id) || a.id.localeCompare(b.id));

// 投稿日の古い順。投稿日が分からない曲は最後。同じ日・投稿日なしどうしは追加した順（記録した日 → 追加した順）
const postedOrder = (a, b) => cmpStr(a.data.posted, b.data.posted)
  || cmpStr(a.data.addedAt, b.data.addedAt) || draftNo(a.id) - draftNo(b.id) || a.id.localeCompare(b.id);
/** そのボカロP（1人目）の曲を並び番号の順に並べたもの。並び番号のない曲は後ろに投稿日順で続く。
 * 番号の候補・ボカロPページの一覧・前後の曲に使う */
const orderOf = (s) => (Number.isInteger(s.data.order) ? s.data.order : Infinity);
const orderList = (pid) => D.songs.filter((s) => s.data.producers?.[0] === pid).sort((a, b) => orderOf(a) - orderOf(b) || postedOrder(a, b));
const lastOrder = (pid) => Math.max(0, ...D.songs.filter((s) => s.data.producers?.[0] === pid && Number.isInteger(s.data.order)).map((s) => s.data.order));

// ---------- 曲の一覧 ----------
const LIST_KEY = 'admin-songs-ui';
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function viewSongs(v) {
  const ui = { q: '', flt: '', p: '', sort: 'p', ...(ls.get(LIST_KEY) || {}) };
  const sel = new Set();
  const last = ls.get('admin-last');
  const lastSong = last && sById(last.id);
  const lastDraft = lastSong && ls.get(draftKey('song', last.id));
  const pList = [...D.producers].sort((a, b) => a.data.reading.localeCompare(b.data.reading, 'ja'));
  const FLT = [['', 'すべて'], ['page', 'ページあり'], ['nopage', 'ページなし'], ['miss', '足りない情報あり'], ['recent', '最近追加（7日以内）']];
  const SORTS = [['p', 'ボカロPごと'], ['added', '記録した日（新しい順）'], ['posted', '投稿日（古い順）'], ['posted-desc', '投稿日（新しい順）'], ['title', '曲名（五十音順）']];
  v.innerHTML = `
    ${lastSong ? `<div class="notice resume"><h2>${icon('history')}前回の続き</h2><p><b>${esc(lastSong.data.title)}</b>（${esc(pNames(lastSong.data.producers))}）を開いていました（${fmtTime(last.at)}）。${lastDraft ? '保存していない入力が残っています。' : ''}</p><div class="actions"><a class="btn btn-sm btn-primary" href="${esc(last.hash)}">続きから編集${icon('next', 16)}</a></div></div>` : ''}
    <div class="page-head">
      <div><h1>曲</h1><p>${D.songs.length}曲を記録しています（うちページ公開 ${D.songs.filter((s) => s.data.page).length}曲）</p></div>
      <div class="actions"><a class="btn btn-primary" href="#newsong">${icon('plus')}曲を追加</a></div>
    </div>
    <p class="hint" style="color:var(--mute);font-size:14px;margin-bottom:24px">曲名だけをまとめて登録するときは、「ボカロP」の画面から追加できます。</p>
    <div class="search-row">
      ${field('絞り込み', `<input type="search" id="q" value="${esc(ui.q)}" placeholder="曲名・読み・P名・動画ID">`)}
      ${field('ボカロP', `<select id="pf"><option value="">すべて</option>${pList.map((p) => `<option value="${esc(p.id)}" ${ui.p === p.id ? 'selected' : ''}>${esc(p.data.name)}</option>`).join('')}</select>`)}
      ${field('並び順', `<select id="sort">${SORTS.map(([k, l]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    </div>
    <div class="choices" role="group" aria-label="絞り込み" id="flt" style="margin-bottom:24px">${FLT.map(([k, l]) => `<button type="button" class="pill" data-flt="${k}" aria-pressed="${ui.flt === k}">${l}</button>`).join('')}</div>
    <p class="label" id="count" style="margin-bottom:8px"></p>
    <table class="list songs"><thead><tr><th class="ck"><input type="checkbox" id="all" aria-label="表示中の曲をすべて選ぶ"></th><th class="th-img"><span class="sr">サムネイル</span></th><th>曲名</th><th>ボカロP</th><th>投稿日</th><th>発掘状況</th><th>ページ</th></tr></thead><tbody id="rows"></tbody></table>
    <div class="bulkbar" id="bulk" hidden>
      <b id="bulk-n"></b>
      <select id="bulk-act" aria-label="まとめてする操作"><option value="status">発掘状況を変える</option><option value="addTag">タグを足す</option><option value="removeTag">タグを外す</option></select>
      <span id="bulk-val"></span>
      <button type="button" class="btn btn-sm" id="bulk-go">まとめて変える</button>
      <button type="button" class="linkish" id="bulk-clear">選ぶのをやめる</button>
    </div>
    <datalist id="tag-list">${[...new Set(D.songs.flatMap((s) => s.data.tags || []))].sort((a, b) => a.localeCompare(b, 'ja')).map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`;

  const saveUi = () => ls.set(LIST_KEY, { ...ui, scroll: scrollY });
  const filtered = () => {
    const q = ui.q.trim().toLowerCase();
    const recent = daysAgo(7);
    return D.songs.filter((s) => (!q || [s.id, s.data.title, s.data.reading, s.data.romaji, ...(s.data.altTitles || []), ...(s.data.posts || []).map((p) => p.id), pNames(s.data.producers)].join(' ').toLowerCase().includes(q))
      && (!ui.p || s.data.producers?.includes(ui.p))
      && (ui.flt !== 'page' || s.data.page) && (ui.flt !== 'nopage' || !s.data.page)
      && (ui.flt !== 'miss' || missing(s).length) && (ui.flt !== 'recent' || (s.data.addedAt || '') >= recent));
  };
  const sorters = {
    added: (a, b) => cmpStr(b.data.addedAt, a.data.addedAt) || a.data.title.localeCompare(b.data.title, 'ja'),
    posted: (a, b) => cmpStr(a.data.posted, b.data.posted) || a.data.title.localeCompare(b.data.title, 'ja'),
    'posted-desc': (a, b) => cmpStr(b.data.posted, a.data.posted) || a.data.title.localeCompare(b.data.title, 'ja'),
    title: (a, b) => (a.data.reading || a.data.title).localeCompare(b.data.reading || b.data.title, 'ja'),
  };
  const statusSel = (s) => `<select class="st-sel" data-st="${esc(s.id)}" aria-label="${esc(s.data.title)}の発掘状況">${D.statuses.map((x) => `<option ${x === s.data.status ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const row = (s) => `<tr data-id="${esc(s.id)}">
      <td class="ck"><input type="checkbox" data-sel="${esc(s.id)}" ${sel.has(s.id) ? 'checked' : ''} aria-label="${esc(s.data.title)}を選ぶ"></td>
      <td class="img">${s.data.image ? `<img src="${esc(s.data.image)}" alt="" loading="lazy">` : '<span class="noimg"></span>'}</td>
      <td class="t"><a href="#song/${encodeURIComponent(s.id)}">${esc(s.data.title)}</a>${s.data.page ? `<span class="sub mono">/songs/${esc(s.id)}/</span>` : ''}${missing(s).length ? `<span class="sub">足りない情報：${esc(missing(s).join('、'))}</span>` : ''}</td>
      <td class="pn">${esc(pNames(s.data.producers))}</td>
      <td class="mono">${s.data.posted ? esc(fmtDate(s.data.posted)) : '—'}</td>
      <td>${statusSel(s)}</td>
      <td>${pageLabel(s)}</td></tr>`;
  const draw = () => {
    const list = filtered();
    $('#count').textContent = `${list.length}曲`;
    $$('#flt [data-flt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.flt === ui.flt)));
    let html = '';
    if (!list.length) html = `<tr><td colspan="7" class="empty">${D.songs.length ? '該当する曲はありません' : 'まだ曲がありません。「曲を追加」か、ボカロPの画面から登録してください。'}</td></tr>`;
    else if (ui.sort === 'p') {
      // ボカロPごと：五十音順のボカロPの見出しの下に、番号順（ページのない曲は後ろ）
      const groups = new Map();
      for (const s of list) { const k = s.data.producers?.[0] || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
      const keys = [...groups.keys()].sort((a, b) => (pById(a)?.data.reading || '').localeCompare(pById(b)?.data.reading || '', 'ja'));
      html = keys.map((k) => `<tr class="grp"><td colspan="7"><a href="#producer/${encodeURIComponent(k)}">${esc(pById(k)?.data.name || 'ボカロP未設定')}</a><span class="label">${groups.get(k).length}曲</span></td></tr>${groups.get(k).sort(songOrder).map(row).join('')}`).join('');
    } else html = [...list].sort(sorters[ui.sort] || sorters.added).map(row).join('');
    $('#rows').innerHTML = html;
    $('#all').checked = list.length > 0 && list.every((s) => sel.has(s.id));
    drawBulk();
  };
  const drawBulk = () => {
    $('#bulk').hidden = sel.size === 0;
    $('#bulk-n').textContent = `${sel.size}曲を選択中`;
    const act = $('#bulk-act').value;
    const cur = $('#bulk-val').dataset.act;
    if (cur === act) return;
    $('#bulk-val').dataset.act = act;
    $('#bulk-val').innerHTML = act === 'status'
      ? `<select id="bulk-v" aria-label="変えたあとの発掘状況">${D.statuses.map((x) => `<option>${esc(x)}</option>`).join('')}</select>`
      : `<input type="text" id="bulk-v" list="tag-list" placeholder="タグの名前" aria-label="タグの名前">`;
  };

  $('#q').addEventListener('input', (e) => { ui.q = e.target.value; saveUi(); draw(); });
  $('#pf').addEventListener('change', (e) => { ui.p = e.target.value; saveUi(); draw(); });
  $('#sort').addEventListener('change', (e) => { ui.sort = e.target.value; saveUi(); draw(); });
  $('#flt').addEventListener('click', (e) => { const b = e.target.closest('[data-flt]'); if (!b) return; ui.flt = b.dataset.flt; saveUi(); draw(); });
  $('#rows').addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.sel) { t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel); draw(); return; }
    if (t.dataset.st) {
      // 一覧から発掘状況をその場で変える（すぐ保存）
      const s = sById(t.dataset.st);
      t.disabled = true;
      try {
        await api('POST', '/api/bulk', { ids: [s.id], action: 'status', value: t.value });
        await load();
        toast(`「${s.data.title}」を${t.value}にしました`);
      } catch (err) { toast((err.errors || ['保存できませんでした']).join(' ')); t.value = s.data.status; }
      t.disabled = false;
      renderNav('songs');
    }
  });
  $('#all').addEventListener('change', (e) => { for (const s of filtered()) e.target.checked ? sel.add(s.id) : sel.delete(s.id); draw(); });
  $('#bulk-act').addEventListener('change', drawBulk);
  $('#bulk-clear').addEventListener('click', () => { sel.clear(); draw(); });
  $('#bulk-go').addEventListener('click', async () => {
    const action = $('#bulk-act').value, value = $('#bulk-v').value.trim();
    if (!value) { toast('タグの名前を入力してください'); return; }
    const label = action === 'status' ? `発掘状況を「${value}」にします` : action === 'addTag' ? `タグ「${value}」を足します` : `タグ「${value}」を外します`;
    if (!(await confirmDialog('まとめて変える', `選んだ ${sel.size}曲の${label}。よろしいですか？（サイトへの反映は「公開」から）`, '変える'))) return;
    const btn = $('#bulk-go');
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/bulk', { ids: [...sel], action, value });
      await load();
      sel.clear();
      toast(`${r.count}曲を変えました`);
      renderNav('songs');
      draw();
    } catch (err) { toast((err.errors || ['保存できませんでした']).join(' ')); }
    btn.disabled = false;
  });
  // 曲を開くときに、一覧のスクロール位置を覚えておく
  $('#rows').addEventListener('click', (e) => { if (e.target.closest('a')) saveUi(); });
  draw();
  requestAnimationFrame(() => scrollTo(0, ui.scroll || 0));
}

// ---------- 曲のフォーム ----------
function producerChoices(selected) {
  const ordered = [...selected.map(pById).filter(Boolean), ...[...D.producers].sort((a, b) => a.data.reading.localeCompare(b.data.reading, 'ja')).filter((p) => !selected.includes(p.id))];
  return D.producers.length
    ? ordered.map((p) => `<label class="choice"><input type="checkbox" name="producer" value="${esc(p.id)}" ${selected.includes(p.id) ? 'checked' : ''}><span>${esc(p.data.name)}</span></label>`).join('')
    : '<p class="hint">まだボカロPが登録されていません。下のボタンから追加してください。</p>';
}

function tagChoices(selected) {
  const presetAll = Object.values(TAG_PRESETS).flat();
  const others = [...new Set(D.songs.flatMap((s) => s.data.tags || []).concat(selected))].filter((t) => !presetAll.includes(t)).sort((a, b) => a.localeCompare(b, 'ja'));
  const ch = (t) => `<label class="choice"><input type="checkbox" name="tag" value="${esc(t)}" ${selected.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`;
  return Object.entries(TAG_PRESETS).map(([g, ts]) => `<div class="group-label">${esc(g)}</div><div class="choices">${ts.map(ch).join('')}</div>`).join('')
    + (others.length ? `<div class="group-label">これまでに使ったタグ</div><div class="choices">${others.map(ch).join('')}</div>` : '');
}

function relatedRow(r = {}, selfId) {
  const songOpts = D.songs.filter((s) => s.id !== selfId).sort((a, b) => a.data.title.localeCompare(b.data.title, 'ja'));
  return `<div class="row-card" data-related>
    <div class="row-top">
      <label class="field" style="flex:1"><span class="label">種類</span>
        <select name="r-type">${D.relations.map((t) => `<option value="${esc(t)}" ${r.type === t ? 'selected' : ''}>${esc(RELATION_LABEL[t] || t)}</option>`).join('')}</select>
      </label>
      <button type="button" class="icon-btn" data-remove-row aria-label="この関連する曲を外す">${icon('trash')}</button>
    </div>
    <label class="field"><span class="label">このWikiに登録済みの曲から選ぶ</span>
      <select name="r-song"><option value="">選ばない（外部の曲・未登録の曲）</option>${songOpts.map((s) => `<option value="${esc(s.id)}" ${r.song === s.id ? 'selected' : ''}>${esc(s.data.title)}（${esc(pNames(s.data.producers))}）</option>`).join('')}</select>
    </label>
    <div class="grid2">
      ${field('曲名', text('r-title', r.title), { req: true })}
      ${field('作者', text('r-author', r.author))}
    </div>
    ${field('URL', `<input type="url" name="r-url" value="${esc(r.url ?? '')}" placeholder="https://">`)}
  </div>`;
}

const pairRow = (kind, a = {}, labels) => `<div class="row-card" data-${kind}><div class="row-top"><div class="grid2" style="flex:1">
  ${field(labels[0], text(`${kind}-label`, a.label, `placeholder="${esc(labels[2] || '')}" ${kind === 'src' ? 'list="src-list"' : kind === 'slink' ? 'list="linklabel-list"' : ''}`))}
  ${field(labels[1], `<input type="url" name="${kind}-url" value="${esc(a.url ?? '')}" placeholder="https://">`)}
  </div><button type="button" class="icon-btn" data-remove-row aria-label="この行を外す">${icon('trash')}</button></div></div>`;
const postRow = (p = {}) => `<div class="row-card" data-post><div class="row-top"><div style="flex:1;display:grid;gap:16px">
  ${field('URL', `<input type="url" name="post-url" value="${esc(p.url ?? '')}" placeholder="https://www.nicovideo.jp/watch/sm00000000">`)}
  <div class="grid2">
    ${field('投稿先', text('post-host', p.host, 'list="host-list" placeholder="ニコニコ動画"'))}
    ${field('動画ID', text('post-id', p.id, 'class="mono-in" placeholder="sm00000000"'))}
  </div>
  <div class="field"><span class="label">状態</span><select name="post-state">${D.postStates.map((st) => `<option value="${esc(st)}" ${(p.state || '削除済み') === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select></div>
  </div><button type="button" class="icon-btn" data-remove-row aria-label="この投稿先を外す">${icon('trash')}</button></div></div>`;
const songLinkRow = (a) => pairRow('slink', a, ['ラベル', 'URL', '初音ミクwiki など']);
const ROLE_PRESETS = ['作詞', '作曲', '編曲', 'イラスト', '動画', '調声', '作詞・作曲', 'ミックス', 'マスタリング'];
const creditRow = (c = {}) => `<div class="row-card" data-credit><div class="row-top"><div class="grid2" style="flex:1">
  ${field('役割', text('c-role', c.role, 'list="role-list" placeholder="作詞・作曲"'))}
  ${field('名前', text('c-name', c.name, 'placeholder="しずくP"'))}
  </div><button type="button" class="icon-btn" data-remove-row aria-label="このクレジットを外す">${icon('trash')}</button></div></div>`;
const albumRow = (a = {}) => `<div class="row-card" data-album><div class="row-top"><div style="flex:1;display:grid;gap:16px">
  ${field('名前', text('a-title', a.title, 'placeholder="1st アルバム『温室の記録』"'))}
  <div class="grid2">${field('頒布・発売（任意）', text('a-release', a.release, 'placeholder="2012-10-28 ボーマス22 など"'))}${field('URL（任意）', `<input type="url" name="a-url" value="${esc(a.url ?? '')}" placeholder="https://">`)}</div>
  </div><button type="button" class="icon-btn" data-remove-row aria-label="この収録先を外す">${icon('trash')}</button></div></div>`;
// 活動歴の1行。kind が debut / last の行は、曲名から「「曲名」でデビュー」などの文を作る
const EVENT_KINDS = { debut: ['デビュー曲', '「曲名」でデビュー と表示します'], last: ['最後の楽曲', '「曲名」を最後に楽曲の更新が停止 と表示します'] };
const eventRow = (x = {}) => `<div class="row-card ev-row" data-event data-kind="${esc(x.kind || '')}"><div class="row-top">
  <div class="ev-move"><span class="ev-grip" title="ドラッグで並べ替え（PC）" aria-hidden="true">${icon('grip', 18)}</span><button type="button" class="icon-btn" data-ev-move="up" aria-label="上へ">${icon('up', 20)}</button><button type="button" class="icon-btn" data-ev-move="down" aria-label="下へ">${icon('dn', 20)}</button></div>
  <div class="grid2 ev-grid" style="flex:1">
    ${field('日付', text('e-date', x.date, 'class="mono-in" placeholder="2012-04"'))}
    ${x.kind && EVENT_KINDS[x.kind] ? field(EVENT_KINDS[x.kind][0], text('e-song', x.song, 'list="psong-list" placeholder="曲名"'), { hint: EVENT_KINDS[x.kind][1] }) : field('出来事', text('e-text', x.text, 'placeholder="活動休止を告知" list="event-list"'))}
  </div><button type="button" class="icon-btn" data-remove-row aria-label="この行を外す">${icon('trash')}</button></div></div>`;
// 最初の1文（サイトと同じ作り方）
function producerLead(d) {
  const yr = (v) => (v && v !== '不明' ? `${String(v).slice(0, 4)}年` : '');
  const active = d.activity === '活動中';
  const from = yr(d.activeFrom), to = active ? '' : yr(d.activeTo);
  const span = from && to ? (from === to ? `${from}に` : `${from}から${to}まで`) : from ? `${from}から` : to ? `${to}まで` : '';
  const xs = d.platforms || [];
  const place = xs.length ? `${xs.length === 1 ? xs[0] : xs.length === 2 ? `${xs[0]}と${xs[1]}` : xs.join('・')}を中心に` : '';
  return `${span}${place}${active ? '活動している' : '活動していた'}ボカロP。`;
}
// 前の形（1つの文章）のプロフィールを、欄ごとに分ける。分けられなかった部分は「補足」に残す
function parseProfile(body) {
  const out = { platforms: [], events: [], songStatus: [], rest: '', from: '', to: '' };
  const rest = [];
  let sec = '', lastHead = '';
  const pushRest = (line) => { if (sec && lastHead !== sec) { rest.push('', `**${sec}**`, ''); lastHead = sec; } rest.push(line); };
  const presets = preset('songStatus');
  for (const raw of String(body || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const h = line.match(/^\*\*(.+?)\*\*$/);
    if (h) { sec = h[1]; continue; }
    if (!line) { if (rest.length && rest[rest.length - 1] !== '') rest.push(''); continue; }
    if (line.includes('〇〇')) continue; // 書き換えていないひな形の部分
    const item = line.replace(/^[-・*]\s*/, '');
    if (!sec) {
      const m = line.match(/^(?:(\d{4})年(?:から|に))?(?:(\d{4})年まで)?(.*?)を中心に活動(?:していた|している)ボカロP。?$/);
      if (m) { out.from = m[1] || ''; out.to = m[2] || ''; m[1] = m[3]; let xs = m[1].split(/[・、]/).map((x) => x.trim()).filter(Boolean); if (xs.length === 1 && xs[0].includes('と')) xs = xs[0].split('と'); out.platforms = xs; continue; }
      if (/^(?:\d{4}年(?:から|に))?(?:\d{4}年まで)?活動(?:していた|している)ボカロP。?$/.test(line)) continue;
      pushRest(line);
    } else if (sec === '活動歴') {
      const m = item.match(/^(\d{4})年(?:(\d{1,2})月)?(?:(\d{1,2})日)?[：:]\s*(.+)$/);
      if (!m) { pushRest(line); continue; }
      const date = [m[1], m[2] && m[2].padStart(2, '0'), m[3] && m[3].padStart(2, '0')].filter(Boolean).join('-');
      const t = m[4].trim();
      const deb = t.match(/^「(.+)」でデビュー$/), last = t.match(/^「(.+)」を最後に楽曲の更新が停止/);
      out.events.push(deb ? { date, kind: 'debut', song: deb[1] } : last ? { date, kind: 'last', song: last[1] } : { date, text: t });
    } else if (sec === '楽曲状況' && presets.includes(item)) out.songStatus.push(item);
    else pushRest(line);
  }
  out.rest = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out;
}
const sourceRow = (a) => pairRow('src', a, ['発掘元', 'URL（任意）', '週刊VOCALOIDランキング #123（3:45〜）']);
const videoRow = (a) => pairRow('vid', a, ['説明（任意）', '映像のURL', '再投稿された動画']);

/** そのボカロPで使われている番号と、番号の候補
 * 候補は並び番号（フォームの「並び番号」欄の値。空なら保存してある並び番号、それもなければ最後の次）。
 * その番号がほかの曲で使われていたら、空いている次の番号にする */
function usedNumbers(pid, selfId, formOrder) {
  const mine = D.songs.filter((s) => s.data.producers?.[0] === pid);
  const used = mine.filter((s) => s.id !== selfId && s.data.page && s.data.no).map((s) => s.data.no).sort();
  const self = selfId ? mine.find((s) => s.id === selfId) : null;
  const pos = Number(formOrder) > 0 ? Number(formOrder) : Number.isInteger(self?.data.order) ? self.data.order : lastOrder(pid) + 1;
  let n = pos;
  while (used.includes(String(n).padStart(3, '0')) && n < 999) n++;
  return { used, next: String(n).padStart(3, '0'), pos };
}

/** 同じボカロP（1人目）の曲を並び番号の順に並べて、この曲の前後で「ページをまだ作っていない曲」を探す */
function songNeighbors(song) {
  const pid = song?.data.producers?.[0];
  if (!pid) return { prev: null, next: null };
  const order = orderList(pid);
  const i = order.findIndex((s) => s.id === song.id);
  if (i < 0) return { prev: null, next: null };
  const hit = (s) => (s ? { s, n: Number.isInteger(s.data.order) ? s.data.order : null } : null);
  return { prev: hit(order.slice(0, i).reverse().find((x) => !x.data.page)), next: hit(order.slice(i + 1).find((x) => !x.data.page)) };
}
function songNav(song) {
  if (!song) return '';
  const { prev, next } = songNeighbors(song);
  const b = (hit, dir) => {
    const lbl = dir === 'prev' ? '保存して前の未作成の曲へ' : '保存して次の未作成の曲へ';
    if (!hit) return `<button type="button" class="btn sn-${dir}" disabled>${dir === 'prev' ? icon('back') : ''}<span class="sn-t"><span>${lbl}</span><span class="sub">未作成の曲はもうありません</span></span>${dir === 'next' ? icon('next') : ''}</button>`;
    const { s, n } = hit;
    const no = n ? `${n}番 ` : '';
    return `<button type="button" class="btn sn-${dir}" data-go="${esc(s.id)}">${dir === 'prev' ? icon('back') : ''}<span class="sn-t"><span>${lbl}</span><span class="sub">${no}「${esc(s.data.title)}」</span></span>${dir === 'next' ? icon('next') : ''}</button>`;
  };
  return `<nav class="song-nav" aria-label="前後の未作成の曲">${b(prev, 'prev')}${b(next, 'next')}</nav>`;
}

function viewSongForm(v, id, presetP, restore) {
  const song = id ? sById(id) : null;
  if (id && !song) { v.innerHTML = `<p>曲「${esc(id)}」が見つかりません。</p><p><a href="#songs">曲の一覧へ</a></p>`; return; }
  const dkey = draftKey('song', id || `new-${presetP || ''}`);
  const draft = restore ? null : ls.get(dkey);
  const blank = { producers: presetP ? [presetP] : [], vocals: [], tags: [], related: [], sources: [], videos: [], status: '未発掘', addedAt: D.today, page: false };
  const d = restore ? { ...blank, ...restore.data } : song?.data ?? blank;
  const body = restore ? (restore.body ?? '') : song ? song.body : '';
  // 「前回の続き」用に、最後に開いた曲を覚えておく
  if (song) ls.set('admin-last', { hash: `#song/${encodeURIComponent(song.id)}`, id: song.id, title: song.data.title, at: Date.now() });
  const siteLink = song && song.data.page && D.siteUrl ? `<a class="btn btn-sm" href="${esc(D.siteUrl)}/songs/${encodeURIComponent(song.id)}/" target="_blank" rel="noopener">${icon('external', 16)}サイトでこのページを見る</a>` : '';
  const vocalOpts = [...new Set([...preset('vocals', VOCAL_PRESETS), ...D.songs.flatMap((s) => s.data.vocals || [])])];
  const backTo = d.producers?.[0] && pById(d.producers[0]) ? `#producer/${encodeURIComponent(d.producers[0])}` : '#songs';
  const backLabel = d.producers?.[0] && pById(d.producers[0]) ? `${esc(pById(d.producers[0]).data.name)} のページ` : '曲の一覧';

  v.innerHTML = `
    <div class="page-head">
      <div><a href="${backTo}" class="linkish">${icon('back')}${backLabel}</a><h1>${song ? esc(d.title) : '曲を追加'}</h1>
      ${song && !d.page ? '<p>ボカロPの画面で曲名だけ登録した曲です。分かっている情報を足して、準備ができたら「ページを公開する」にチェックを入れてください。</p>' : ''}</div>
      ${siteLink ? `<div class="actions site-link">${siteLink}<span class="hint">まだ公開していない変更は、サイトには出ていません。</span></div>` : ''}
    </div>
    ${draft ? draftBanner(draft) : ''}
    <div id="errors" hidden></div>
    <div class="notice warn" id="dups" hidden></div>
    <div class="edit-grid">
    <form class="form" id="f" novalidate>
      <fieldset class="fs"><legend>VocaDBから読み込む</legend>
        ${field('VocaDBの曲のURL', `<input type="url" id="vdb-url" value="${d.vocadb ? `https://vocadb.net/S/${d.vocadb}` : ''}" placeholder="https://vocadb.net/S/12345">`, { hint: '貼り付けると自動で読み込み、取り込める内容を下に表示します。' })}
        <div><button type="button" class="btn btn-sm" id="vdb-load">読み込む</button></div>
        <div id="vdb-result" aria-live="polite"></div>
        <input type="hidden" name="vocadb" value="${esc(d.vocadb ?? '')}">
      </fieldset>
      <fieldset class="fs"><legend>曲名とボカロP</legend>
        ${field('曲名', text('title', d.title), { req: true })}
        <div class="field"><span class="label">曲名の別表記</span>${multi('altTitles', d.altTitles || [], '', '英題・略称など。入力して Enter')}<span class="hint">曲ページの読みの下に表示し、検索でも見つかるようになります。</span></div>
        <div class="field"><span class="label">ボカロP<span class="req">必須</span></span>
          <div class="choices" id="pchoices">${producerChoices(d.producers || [])}</div>
          <span class="hint">複数選んだときは、最初に選んだボカロPの番号でページのURLを作ります。</span>
          <div><button type="button" class="linkish" id="add-p">${icon('plus')}新しいボカロPを追加</button></div>
        </div>
        <div class="field"><span class="label">発掘状況<span class="req">必須</span></span>
          <div class="choices" role="radiogroup">${D.statuses.map((s) => `<label class="choice"><input type="radio" name="status" value="${esc(s)}" ${d.status === s ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
          <span class="hint">一部発掘：ランキング動画などに一部だけ残っている ／ 音源発掘：音源のみ ／ 映像発掘：映像のみ ／ 発掘済み：音源と映像の両方</span>
        </div>
      </fieldset>

      <fieldset class="fs"><legend>ページ</legend>
        ${field('並び番号', `<input type="text" name="order" value="${esc(d.order ?? (song ? '' : (presetP ? lastOrder(presetP) + 1 : '')))}" class="mono-in" inputmode="numeric" style="max-width:160px" autocomplete="off">`, { hint: 'そのボカロPの曲の中での順番。今ある番号を入れると、その番号の曲から後ろが1つずつ下がります。新しい曲で空欄なら最後に入ります。ページを公開するときの番号の候補になります。' })}
        <label class="choice" style="align-self:start"><input type="checkbox" name="page" ${d.page ? 'checked' : ''}><span>ページを公開する</span></label>
        <div id="no-box" ${d.page ? '' : 'hidden'}>
          ${field('番号（そのボカロPの中での投稿順）', text('no', d.no ? String(Number(d.no)) : '', 'class="mono-in" inputmode="numeric" style="max-width:160px"'), { req: true, hint: '<span id="no-hint"></span>' })}
        </div>
        <span class="hint" id="page-note">${d.page ? '' : 'チェックを入れるまで、この曲は一覧に曲名だけが表示されます。'}</span>
      </fieldset>

      <fieldset class="fs"><legend>読みと音源</legend>
        <div class="grid2">
          ${field('読み（ひらがな）', text('reading', d.reading), { hint: `英語の曲名も、読み方をひらがなで書きます。曲名を入れると自動で入ります（間違っていたら直してください）。<br>${yomiButton()}` })}
          ${field('ローマ字表記', text('romaji', d.romaji), { hint: '日本語の曲名のときだけ。' })}
        </div>
        <div class="field"><span class="label">使用音源</span>
          ${multi('vocals', d.vocals || [], 'vocal-list', '入力して Enter（候補から選べます）')}
          <datalist id="vocal-list">${vocalOpts.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        </div>
      </fieldset>

      <fieldset class="fs"><legend>投稿と削除</legend>
        <div class="field"><span class="label">投稿先</span>
          <span class="hint">ニコニコ動画・YouTube など、投稿された場所をいくつでも登録できます。URLを貼ると、投稿先と動画IDを自動で入れます。</span>
          <div class="rows" id="posts">${(d.posts || []).map(postRow).join('')}</div>
          <div><button type="button" class="btn btn-sm" id="add-post">${icon('plus', 16)}投稿先を追加</button></div>
          ${datalist('host-list', preset('hosts', HOST_PRESETS))}${datalist('src-list', preset('sources'))}${datalist('linklabel-list', [...preset('links'), ...D.songs.flatMap((x) => (x.data.links || []).map((l) => l.label))])}
        </div>
        <div class="grid2">
          ${field('投稿日', text('posted', d.posted, 'class="mono-in" placeholder="2011-04-02"'), { hint: '分からなければ空欄。2011-04 や 2011 でも可。' })}
          ${field('削除日', text('deleted', d.deleted, 'class="mono-in" placeholder="2016-09-30"'), { hint: '分かる場合だけ。' })}
          ${field('動画時間', text('duration', d.duration, 'class="mono-in" placeholder="4:05" style="max-width:160px"'), { hint: '4:05 や 1:02:30 の形。分からなければ空欄。' })}
        </div>
      </fieldset>

      <fieldset class="fs"><legend>発掘元と映像</legend>
        <p class="hint" style="color:var(--mute);font-size:14px">どちらも任意です。発掘元は、どこから見つかったかの記録です。</p>
        <div class="rows" id="sources">${(d.sources || []).map(sourceRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-src">${icon('plus', 16)}発掘元を追加</button></div>
        <div class="rows" id="videos">${(d.videos || []).map(videoRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-vid">${icon('plus', 16)}映像のリンクを追加</button></div>
      </fieldset>

      <fieldset class="fs"><legend>クレジットと収録</legend>
        <p class="hint" style="color:var(--mute);font-size:14px">どちらも任意です。クレジットは「役割」と「名前」の組で、何行でも追加できます。役割は候補から選ぶか、自由に書けます。</p>
        <div class="rows" id="credits">${(d.credits || []).map(creditRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-credit">${icon('plus', 16)}クレジットを追加</button></div>
        <datalist id="role-list">${ROLE_PRESETS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <div class="rows" id="albums">${(d.albums || []).map(albumRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-album">${icon('plus', 16)}収録アルバム・頒布物を追加</button></div>
      </fieldset>

      <fieldset class="fs"><legend>関連リンク</legend>
        <p class="hint" style="color:var(--mute);font-size:14px">初音ミクwiki・ニコニコ大百科などへのリンクです。URLを貼るとラベルを自動で入れます。VocaDB から読み込んだ曲は、VocaDB のリンクが自動で先頭に表示されます。</p>
        <div class="rows" id="slinks">${(d.links || []).map(songLinkRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-slink">${icon('plus', 16)}関連リンクを追加</button></div>
      </fieldset>

      <fieldset class="fs"><legend>タグ</legend>
        <div id="tagchoices">${tagChoices(d.tags || [])}</div>
        <div class="field"><span class="label">新しいタグ</span>${multi('newtags', [], '', '入力して Enter')}</div>
      </fieldset>

      <fieldset class="fs"><legend>関連する曲</legend>
        <p class="hint" style="color:var(--mute);font-size:14px">リメイク版・リメイク元・カバーの原曲を記録します。種類に合わせて「リメイク元」「リメイク版」「カバー」のタグが自動で付きます。</p>
        <div class="rows" id="related">${(d.related || []).map((r) => relatedRow(r, song?.id)).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-rel">${icon('plus', 16)}関連する曲を追加</button></div>
      </fieldset>

      <fieldset class="fs"><legend>音源と画像</legend>
        <div class="field"><span class="label">音源</span>
          ${d.audio ? `<div class="current-file"><span class="mono">${esc(d.audio)}</span><label class="choice"><input type="checkbox" name="audio-remove"><span>登録を外す</span></label></div>` : ''}
          ${D.r2
            ? `<input type="file" name="audio-file" accept=".mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,audio/*"><span class="hint">保存するときに R2 にアップロードします。</span>`
            : `<input type="file" disabled aria-describedby="r2-note"><span class="hint" id="r2-note">R2 が未設定のため、今はアップロードできません。曲の情報だけ保存されます（設定方法は README の「音源の置き場所」）。</span>`}
          <input type="hidden" name="audio" value="${esc(d.audio ?? '')}">
        </div>
        <div class="field"><span class="label">サムネイル画像</span>
          <div class="current-file">
            <img id="image-preview" src="${esc(d.image ?? '')}" alt="" ${d.image ? '' : 'hidden'}>
            ${d.image ? '<label class="choice"><input type="checkbox" name="image-remove"><span>画像を外す</span></label>' : ''}
          </div>
          <div class="drop" id="image-drop">
            <span>ここに画像をドラッグ＆ドロップ、または</span>
            <input type="file" name="image-file" accept=".jpg,.jpeg,.png,.webp,.gif,.avif,image/*" aria-label="サムネイル画像を選ぶ">
          </div>
          <span class="hint" id="image-hint">保存するとアップロードされます。</span>
          <div class="choices" role="radiogroup" aria-label="サムネイルの比率">${['16:9', '4:3'].map((r) => `<label class="choice"><input type="radio" name="imageRatio" value="${r}" ${(d.imageRatio || '16:9') === r ? 'checked' : ''}><span>${r}</span></label>`).join('')}</div>
          <span class="hint">楽曲ページでは、選んだ比率で表示します（画像の比率が違うときは中央を切り抜きます）。画像を選ぶと、近いほうを自動で選びます。</span>
          <input type="hidden" name="image" value="${esc(d.image ?? '')}">
        </div>
      </fieldset>

      <fieldset class="fs"><legend>解説と歌詞</legend>
        ${field('解説', `${mdBar()}<textarea name="body" class="tall">${esc(body)}</textarea>`, { hint: '空行で段落が分かれます。上のボタンで、リンク・太字・見出し・箇条書きを入れられます。' })}
        ${field('歌詞', `<textarea name="lyrics" class="tall">${esc(d.lyrics ?? '')}</textarea>`)}
        <div class="grid2">
          ${field('記録した日', text('addedAt', d.addedAt, 'class="mono-in"'))}
          ${field('ページを公開した日', text('publishedAt', d.publishedAt, 'class="mono-in"'), { hint: 'ページを公開すると自動で入ります。トップの「最近ページが公開された曲」の並び順に使います。' })}
        </div>
      </fieldset>

      <div class="sticky-actions">
        <div class="left">
          <button type="submit" class="btn btn-primary">${icon('save')}保存</button>
          <button type="button" class="btn" id="preview">${icon('eye')}<span class="btn-t">プレビュー</span></button>
        </div>
        <div class="right">${song ? `<button type="button" class="btn btn-danger" id="del">${icon('trash')}<span class="btn-t">削除</span></button>` : ''}</div>
      </div>
      ${songNav(song)}
    </form>
    <aside class="live-pv" aria-label="サイトでの見え方"><div class="pvh"><span>サイトでの見え方</span><span>保存前の内容</span></div><div class="pvbox"><iframe title="サイトでの見え方" tabindex="-1"></iframe></div></aside>
    </div>`;

  const f = $('#f');
  // 一時保存：続きを入れる／消す、入力中は自動で保存
  $('[data-draft="restore"]')?.addEventListener('click', () => { viewSongForm(v, id, presetP, draft); markDirty(); toast('前の入力を入れました。確かめてから保存してください'); });
  $('[data-draft="drop"]')?.addEventListener('click', (e) => { ls.del(dkey); e.target.closest('.draft-banner').remove(); });
  autosave(f, dkey, () => ({ data: collectSong(f), body: f.elements.body.value, hasFile: Boolean(f.elements['image-file']?.files?.length || f.elements['audio-file']?.files?.length) }));
  livePreview(f);
  const firstP = () => $$('[name="producer"]:checked', f).map((i) => i.value)[0];
  function updateNo() {
    const on = f.elements.page.checked;
    f.elements.no.closest('.field').querySelector('.req')?.toggleAttribute('hidden', Boolean(song && song.data.page && !song.data.no && !song.id.includes('-draft-')));
    $('#no-box').hidden = !on;
    $('#page-note').textContent = on ? '' : 'チェックを入れるまで、この曲は一覧に曲名だけが表示されます。';
    if (!on) return;
    const pid = firstP();
    if (!pid) { $('#no-hint').textContent = '先にボカロPを選んでください。'; return; }
    const { used, next, pos } = usedNumbers(pid, song?.id, f.elements.order.value);
    const raw = f.elements.no.value.trim();
    const no = /^\d{1,3}$/.test(raw) ? raw.padStart(3, '0') : '';
    const legacy = song && song.data.page && !song.data.no && !song.id.includes('-draft-');
    const clash = no && used.includes(no);
    $('#no-hint').innerHTML = `${!no && legacy ? `以前の形式で作ったページです。番号を入れなければ、URL は今の <span class="mono">/songs/${esc(song.id)}/</span> のままです。番号を入れると <span class="mono">/songs/${esc(pid)}-番号/</span> に変わります。<br>` : ''}${no ? `URL：<span class="mono">/songs/${esc(pid)}-${no}/</span>${clash ? '　<b style="color:#ce0000">この番号はすでに使われています</b>' : ''}<br>` : ''}使用済み：<span class="mono">${used.length ? used.join(', ') : 'なし'}</span>　候補（並び番号 ${pos}）：<button type="button" class="linkish mono" id="use-next" style="min-height:0">${next}</button>`;
    $('#use-next').addEventListener('click', () => { f.elements.no.value = String(Number(next)); markDirty(); updateNo(); });
  }
  updateNo();
  const songYomi = attachYomi(f, 'title', ['reading', 'romaji']);

  f.addEventListener('input', (e) => {
    markDirty();
    const n = e.target.name;
    if (n === 'no') { f.elements.no.value = f.elements.no.value.replace(/[^0-9]/g, '').slice(0, 3); updateNo(); }
    if (n === 'order') { f.elements.order.value = f.elements.order.value.normalize('NFKC').replace(/[^0-9]/g, '').slice(0, 4); if (f.elements.page.checked) updateNo(); }
    if (n === 'post-url' || n === 'post-host' || n === 'post-id') {
      const row = e.target.closest('[data-post]');
      const host = $('[name="post-host"]', row), pid = $('[name="post-id"]', row), purl = $('[name="post-url"]', row);
      if (n === 'post-url') {
        const un = unwrapWayback(purl.value);
        if (un !== purl.value) { purl.value = un; toast('Wayback Machine のURLだったので、元のURLだけにしました'); }
        const r = detectUrl(purl.value);
        if (r?.host && (!host.value || host.dataset.auto)) { host.value = r.host; host.dataset.auto = '1'; }
        if (r?.id && (!pid.value || pid.dataset.auto)) { pid.value = r.id; pid.dataset.auto = '1'; }
      }
      if (n === 'post-host') delete host.dataset.auto;
      if (n === 'post-id') {
        delete pid.dataset.auto;
        const oid = pid.value.trim();
        if (/^(sm|nm|so)\d+$/.test(oid) && !purl.value) { purl.value = `https://www.nicovideo.jp/watch/${oid}`; if (!host.value) host.value = 'ニコニコ動画'; }
      }
    }
    if (n === 'slink-url') {
      const row = e.target.closest('[data-slink]');
      const g = guessLink(e.target.value);
      const lab = $('[name="slink-label"]', row);
      if (g && (!lab.value || lab.dataset.auto)) { lab.value = g.label; lab.dataset.auto = '1'; }
    }
    if (n === 'slink-label') delete e.target.dataset.auto;
    if (n === 'r-song') {
      const row = e.target.closest('[data-related]');
      const s = sById(e.target.value);
      if (s) { $('[name="r-title"]', row).value = s.data.title; $('[name="r-author"]', row).value = pNames(s.data.producers); }
    }
    if (['title', 'post-id', 'post-url'].includes(n)) checkDups();
  });
  f.addEventListener('change', (e) => {
    const n = e.target.name;
    if (['producer', 'r-song', 'status', 'tag', 'page'].includes(n)) markDirty();
    if (n === 'producer') { checkDups(); updateNo(); }
    if (n === 'page') {
      if (f.elements.page.checked && !f.elements.no.value && firstP()) f.elements.no.value = String(Number(usedNumbers(firstP(), song?.id, f.elements.order.value).next));
      updateNo();
    }
  });

  function checkDups() {
    const title = f.elements.title.value.trim().toLowerCase();
    const names = [title, ...multiValues(f, 'altTitles').map((x) => x.trim().toLowerCase())].filter(Boolean);
    const mine = $$('[data-post]', f).map((r) => ({ id: $('[name="post-id"]', r).value.trim(), url: $('[name="post-url"]', r).value.trim() }));
    const ps = $$('[name="producer"]:checked', f).map((i) => i.value);
    const hits = [];
    const vdb = f.elements.vocadb.value;
    for (const s of D.songs) {
      if (s.id === song?.id) continue;
      if (vdb && String(s.data.vocadb) === vdb) hits.push(`VocaDBの同じ曲が「${s.data.title}」（${pNames(s.data.producers)}）として登録されています`);
      else if (mine.some((m) => (s.data.posts || []).some((p) => (m.id && p.id === m.id) || (m.url && p.url === m.url)))) hits.push(`同じ動画（投稿先）が「${s.data.title}」に登録されています`);
      else if (names.length && [s.data.title, ...(s.data.altTitles || [])].some((x) => names.includes(x.trim().toLowerCase())) && (!ps.length || ps.some((p) => s.data.producers?.includes(p)))) hits.push(`同じ曲名（別表記を含む）の曲がすでにあります：「${s.data.title}」（${pNames(s.data.producers)}）`);
    }
    const box = $('#dups');
    box.hidden = !hits.length;
    box.innerHTML = hits.length ? `<h2>${icon('alert')}重複していないか確認してください</h2><ul>${hits.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
  }
  checkDups();
  f.addEventListener('multichange', (e) => { if (e.target.dataset.multi === 'altTitles') checkDups(); });

  // ---- VocaDB から読み込む ----
  const norm = (x) => String(x || '').normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const matchP = (name) => D.producers.find((p) => [p.data.name, ...(p.data.aliases || [])].some((x) => norm(x) === norm(name)));
  let vdb = null;
  let vdbTimer;
  async function loadVocadb() {
    const u = $('#vdb-url').value.trim();
    if (!u) return;
    $('#vdb-result').innerHTML = '<p class="hint">VocaDB から読み込んでいます…</p>';
    try {
      const r = await api('GET', `/api/vocadb?url=${encodeURIComponent(u)}`);
      vdb = r.song;
      drawVocadb();
    } catch (err) { vdb = null; $('#vdb-result').innerHTML = errorBox(err.errors, '読み込めませんでした'); }
  }
  function drawVocadb() {
    const v = vdb;
    const cur = (n) => f.elements[n]?.value.trim() ?? '';
    const curPosts = () => $$('[data-post]', f).map((r) => `${$('[name="post-host"]', r).value} ${$('[name="post-id"]', r).value}`.trim()).filter(Boolean).join('／');
    const curP = $$('[name="producer"]:checked', f).map((i) => i.value);
    const matched = v.producers.map((n) => ({ n, p: matchP(n) }));
    const pIds = [...new Set(matched.filter((m) => m.p).map((m) => m.p.id))];
    const relType = v.original ? (v.songType === 'Cover' ? '原曲' : 'リメイク元') : '';
    const relSong = v.original ? D.songs.find((s) => s.data.vocadb === v.original.vocadb) : null;
    const rows = [
      ['title', '曲名', v.title, cur('title')],
      ['romaji', 'ローマ字表記', v.romaji, cur('romaji')],
      ['producers', 'ボカロP', pIds.map((id) => pById(id).data.name).join('、'), curP.map((id) => pById(id)?.data.name ?? id).join('、'), pIds.length ? null : '照らし合わせられるボカロPがいません'],
      ['vocals', '使用音源', v.vocals.join('、'), multiValues(f, 'vocals').join('、')],
      ['altTitles', '曲名の別表記', (v.altTitles || []).join('、'), multiValues(f, 'altTitles').join('、')],
      ['credits', 'クレジット', (v.credits || []).map((c) => `${c.role}：${c.name}`).join('／'), $$('[data-credit]', f).map((r) => `${$('[name="c-role"]', r).value}：${$('[name="c-name"]', r).value}`).join('／')],
      ['posted', '投稿日', v.posted, cur('posted')],
      ['duration', '動画時間', v.duration, cur('duration')],
      ['posts', '投稿先', v.posts.map((p) => `${p.host} ${p.id}（${p.state}）`).join('／'), curPosts()],
      ['lyrics', '歌詞（日本語）', v.lyrics ? `${v.lyrics.split('\n')[0]}…（${v.lyrics.split('\n').length}行）` : '', cur('lyrics') ? `入力済み（${cur('lyrics').split('\n').length}行）` : ''],
      ['tag-original', 'タグ', v.songType === 'Original' && !$$('[name="tag"]:checked', f).some((i) => i.value === 'オリジナル曲') ? 'オリジナル曲' : '', ''],
      ['related', `関連する曲（${relType}）`, v.original ? `${v.original.title || `VocaDB ${v.original.vocadb}`}${v.original.author ? `（${v.original.author}）` : ''}${relSong ? ' ※このWikiの曲とつなぐ' : ''}` : '', ''],
    ].filter(([, , val]) => val);
    const unmatched = matched.filter((m) => !m.p).map((m) => m.n);
    $('#vdb-result').innerHTML = `
      <div class="notice">
        <h2>VocaDB の曲 ${v.vocadb}「${esc(v.title)}」</h2>
        <p class="hint" style="color:var(--mute);font-size:14px">チェックを入れた項目を入れます。空欄の項目には最初からチェックが入っています。入力済みの項目は、チェックを入れると上書きします。</p>
        <table class="list vdb"><thead><tr><th>入れる</th><th>項目</th><th>VocaDB の内容</th><th>今の内容</th></tr></thead><tbody>
        ${rows.map(([k, l, val, now, note]) => `<tr>
          <td><input type="checkbox" class="vdb-ck" data-k="${k}" aria-label="${esc(l)}を入れる" ${!now || now === val ? 'checked' : ''}></td>
          <td>${esc(l)}</td>
          <td>${esc(val)}${note ? `<span class="sub">${esc(note)}</span>` : ''}</td>
          <td>${now ? esc(now) : '<span class="sub">空欄</span>'}${now && now !== val && k !== 'related' ? '<span class="sub">チェックすると上書き</span>' : ''}</td></tr>`).join('')}
        </tbody></table>
        ${unmatched.length ? `<div class="vdb-new"><p>このWikiにまだ登録されていないボカロP：</p><div class="actions">${unmatched.map((n) => `<button type="button" class="btn btn-sm" data-addp="${esc(n)}">${icon('plus', 16)}「${esc(n)}」を追加</button>`).join('')}</div></div>` : ''}
        <div class="actions"><button type="button" class="btn btn-primary btn-sm" id="vdb-apply">この内容で入れる</button></div>
      </div>`;
    $$('[data-addp]', $('#vdb-result')).forEach((b) => b.addEventListener('click', () => quickAddProducer(() => { drawVocadb(); }, b.dataset.addp)));
    $('#vdb-apply').addEventListener('click', () => applyVocadb(pIds, relType, relSong));
  }
  function applyVocadb(pIds, relType, relSong) {
    const v = vdb;
    const on = (k) => $(`.vdb-ck[data-k="${k}"]`)?.checked;
    for (const k of ['title', 'romaji', 'posted', 'duration', 'lyrics']) if (on(k)) f.elements[k].value = v[k];
    if (on('title')) songYomi.refresh();
    if (on('posts')) { $('#posts').innerHTML = v.posts.map(postRow).join(''); }
    if (on('tag-original')) { const t = $('[name="tag"][value="オリジナル曲"]', f); if (t) t.checked = true; }
    if (on('producers')) { $('#pchoices').innerHTML = producerChoices(pIds); updateNo(); }
    if (on('credits')) $('#credits').innerHTML = (v.credits || []).map(creditRow).join('');
    if (on('altTitles')) {
      const box = $('[data-multi="altTitles"]', f);
      $$('.item', box).forEach((i) => i.remove());
      for (const x of v.altTitles || []) $('input', box).insertAdjacentHTML('beforebegin', multiItem(x));
    }
    if (on('vocals')) {
      const box = $('[data-multi="vocals"]', f);
      $$('.item', box).forEach((i) => i.remove());
      for (const x of v.vocals) $('input', box).insertAdjacentHTML('beforebegin', multiItem(x));
    }
    if (on('related') && v.original) {
      const title = v.original.title || relSong?.data.title || '';
      const exists = $$('[data-related]', f).some((row) => $('[name="r-title"]', row).value === title);
      if (!exists) {
        $('#related').insertAdjacentHTML('beforeend', relatedRow({ type: relType, title, author: v.original.author, song: relSong?.id, url: relSong ? '' : `https://vocadb.net/S/${v.original.vocadb}` }, song?.id));
      }
    }
    f.elements.vocadb.value = v.vocadb;
    markDirty();
    checkDups();
    $('#vdb-result').innerHTML = '<div class="notice" role="status"><h2>VocaDB の内容を入れました</h2><p>内容を確かめてから、下の「保存」を押してください。</p></div>';
    // 読み込んだ表が畳まれて画面がずれるので、曲名の欄が画面の一番上に来るように合わせる
    const fs = f.elements.title?.closest('fieldset');
    if (fs) {
      const top = $('.top');
      const head = top && getComputedStyle(top).position === 'sticky' ? top.getBoundingClientRect().height : 0;
      scrollTo({ top: scrollY + fs.getBoundingClientRect().top - head - 8 });
    }
  }
  // 前後の曲へ。変更があれば保存してから、なければそのまま移る
  let goAfter = null;
  $$('[data-go]', f).forEach((b) => b.addEventListener('click', () => {
    if (!dirty) { scrollTo(0, 0); location.hash = `#song/${encodeURIComponent(b.dataset.go)}`; return; }
    goAfter = b.dataset.go;
    f.requestSubmit();
  }));
  $('#vdb-load').addEventListener('click', loadVocadb);
  $('#vdb-url').addEventListener('input', () => {
    clearTimeout(vdbTimer);
    if (/vocadb\.net\/(S|Song\/Details)\/\d+/i.test($('#vdb-url').value)) vdbTimer = setTimeout(loadVocadb, 300);
  });

  attachDrop($('#image-drop'), f.elements['image-file'], () => { $('#image-hint').innerHTML = '<b style="color:#ce0000">画像ファイルをドロップしてください。</b>'; });
  f.elements['image-file'].addEventListener('change', () => {
    const file = f.elements['image-file'].files[0];
    if (!file) return;
    markDirty();
    const pv = $('#image-preview');
    pv.src = URL.createObjectURL(file);
    pv.hidden = false;
    $('#image-hint').textContent = `「${file.name}」を選びました。保存するとアップロードされます。`;
    const im = new Image();
    im.onload = () => {
      const r = im.naturalWidth / im.naturalHeight;
      const pick = Math.abs(r - 16 / 9) <= Math.abs(r - 4 / 3) ? '16:9' : '4:3';
      $(`[name="imageRatio"][value="${pick}"]`, f).checked = true;
      $('#image-hint').textContent = `「${file.name}」（${im.naturalWidth}×${im.naturalHeight}）を選びました。比率は ${pick} にしました。保存するとアップロードされます。`;
    };
    im.src = pv.src;
  });

  const addRow = (box, html) => { $(box).insertAdjacentHTML('beforeend', html); markDirty(); $(`${box} > :last-child input, ${box} > :last-child select`)?.focus(); };
  $('#add-rel').addEventListener('click', () => addRow('#related', relatedRow({}, song?.id)));
  $('#add-src').addEventListener('click', () => addRow('#sources', sourceRow()));
  $('#add-vid').addEventListener('click', () => addRow('#videos', videoRow()));
  $('#add-post').addEventListener('click', () => addRow('#posts', postRow()));
  $('#add-slink').addEventListener('click', () => addRow('#slinks', songLinkRow()));
  $('#add-credit').addEventListener('click', () => addRow('#credits', creditRow()));
  $('#add-album').addEventListener('click', () => addRow('#albums', albumRow()));
  f.addEventListener('click', (e) => { const b = e.target.closest('[data-remove-row]'); if (b) { b.closest('.row-card').remove(); markDirty(); } });

  $('#add-p').addEventListener('click', () => quickAddProducer((newId) => {
    const sel = [...$$('[name="producer"]:checked', f).map((i) => i.value), newId];
    $('#pchoices').innerHTML = producerChoices(sel);
    markDirty();
    updateNo();
  }));

  $('#preview').addEventListener('click', () => {
    const data = collectSong(f);
    openDialog('プレビュー', `<p class="hint" style="color:var(--mute);font-size:14px;margin-bottom:16px">サイトと同じ文字・色で表示しています（まだ保存されていません）。</p><iframe title="楽曲ページのプレビュー"></iframe>`);
    $('#dlg-body iframe').srcdoc = previewHtml(data);
  });

  $('#del')?.addEventListener('click', async () => {
    const ok = await confirmDialog('曲を削除', `「${esc(d.title)}」を削除します。ほかの曲からのリンクは外れ、曲名だけが残ります。${d.audio ? '<br>R2 上の音源ファイルは残ります。' : ''}<br>この操作は「公開」するまでは、サイトには反映されません。`, '削除する', true);
    if (!ok) return;
    try {
      await api('DELETE', `/api/song/${encodeURIComponent(song.id)}`);
      dirty = false;
      ls.del(dkey);
      if (ls.get('admin-last')?.id === song.id) ls.del('admin-last');
      await load();
      toast('削除しました');
      location.hash = backTo;
    } catch (err) { showErrors($('#errors'), err.errors, '削除できませんでした'); }
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', f);
    btn.disabled = true;
    const go = goAfter; goAfter = null;
    const data = collectSong(f);
    // アップロードするファイルの名前は、保存後の ID が決まっていないので、仮の名前（ボカロPのID-番号 か 元の ID）を使う
    const fileId = data.page && firstP() && /^\d{1,3}$/.test(String(data.no)) ? `${firstP()}-${String(data.no).padStart(3, '0')}` : (song?.id || `${firstP() || 'song'}-new`);
    try {
      const img = f.elements['image-file'].files[0];
      if (img) {
        const ext = '.' + img.name.split('.').pop().toLowerCase();
        const r = await api('POST', `/api/upload/image?id=${encodeURIComponent(fileId)}&ext=${encodeURIComponent(ext)}`, undefined, img);
        data.image = r.path;
      }
      const au = f.elements['audio-file']?.files?.[0];
      if (au) {
        toast('音源をアップロードしています…');
        const ext = '.' + au.name.split('.').pop().toLowerCase();
        const r = await api('POST', `/api/upload/audio?id=${encodeURIComponent(fileId)}&ext=${encodeURIComponent(ext)}`, undefined, au);
        data.audio = r.key;
      }
      const res = await api('POST', '/api/song', { prevId: song?.id ?? null, data, body: f.elements.body.value });
      dirty = false;
      ls.del(dkey);
      await load();
      toast(data.page && !song?.data.page ? 'ページを公開する設定で保存しました（サイトへの反映は「公開」から）' : '保存しました');
      skipGuard = true;
      // 「保存して前／次の曲へ」のときは、その曲の編集画面へ
      const to = go && D.songs.some((s) => s.id === go) ? go : res.id;
      if (go) scrollTo(0, 0);
      if (location.hash === `#song/${encodeURIComponent(to)}`) route(); else location.hash = `#song/${encodeURIComponent(to)}`;
    } catch (err) {
      showErrors($('#errors'), err.errors);
      if (go) $('#errors').scrollIntoView({ block: 'center' });
    } finally { btn.disabled = false; }
  });
}

function collectSong(f) {
  const val = (n) => f.elements[n]?.value ?? '';
  const tags = [...$$('[name="tag"]:checked', f).map((i) => i.value), ...multiValues(f, 'newtags')];
  const pairs = (kind) => $$(`[data-${kind}]`, f).map((row) => ({ label: $(`[name="${kind}-label"]`, row).value, url: $(`[name="${kind}-url"]`, row).value }));
  return {
    title: val('title'), page: f.elements.page.checked, no: val('no'), vocadb: val('vocadb'),
    reading: val('reading'), romaji: val('romaji'),
    producers: $$('[name="producer"]:checked', f).map((i) => i.value),
    vocals: multiValues(f, 'vocals'),
    posts: $$('[data-post]', f).map((r) => ({ host: $('[name="post-host"]', r).value, id: $('[name="post-id"]', r).value, url: $('[name="post-url"]', r).value, state: $('[name="post-state"]', r).value })),
    posted: val('posted'), deleted: val('deleted'), duration: val('duration'),
    status: $('[name="status"]:checked', f)?.value ?? '',
    sources: pairs('src'), videos: pairs('vid'), links: pairs('slink'),
    altTitles: multiValues(f, 'altTitles'),
    credits: $$('[data-credit]', f).map((r) => ({ role: $('[name="c-role"]', r).value, name: $('[name="c-name"]', r).value })),
    albums: $$('[data-album]', f).map((r) => ({ title: $('[name="a-title"]', r).value, release: $('[name="a-release"]', r).value, url: $('[name="a-url"]', r).value })),
    imageRatio: $('[name="imageRatio"]:checked', f)?.value ?? '16:9',
    tags: [...new Set(tags)],
    related: $$('[data-related]', f).map((row) => ({
      type: $('[name="r-type"]', row).value, song: $('[name="r-song"]', row).value,
      title: $('[name="r-title"]', row).value, author: $('[name="r-author"]', row).value, url: $('[name="r-url"]', row).value,
    })),
    audio: f.elements['audio-remove']?.checked ? '' : val('audio'),
    image: f.elements['image-remove']?.checked ? '' : val('image'),
    lyrics: val('lyrics'), order: val('order'), addedAt: val('addedAt'), publishedAt: val('publishedAt'), body: val('body'),
  };
}

// ---------- プレビュー ----------
function embedUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return ''; }
  const h = u.hostname.replace(/^(www|m|sp)\./, '');
  if (h === 'youtube.com' || h === 'music.youtube.com') { const id = u.searchParams.get('v') || u.pathname.match(/\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1]; return id ? `https://www.youtube-nocookie.com/embed/${id}` : ''; }
  if (h === 'youtu.be') return u.pathname.slice(1) ? `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` : '';
  if (/(^|\.)nicovideo\.jp$/.test(h) || h === 'nico.ms') { const id = u.pathname.match(/((?:sm|nm|so)\d+)/)?.[1]; return id ? `https://embed.nicovideo.jp/watch/${id}` : ''; }
  if (h.endsWith('bilibili.com')) { const bv = u.pathname.match(/(BV\w+)/)?.[1]; return bv ? `https://player.bilibili.com/player.html?bvid=${bv}&autoplay=0` : ''; }
  return '';
}
function mdToHtml(md) {
  return md.trim().split(/\n{2,}/).filter(Boolean).map((p) => {
    const h = esc(p).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
    return `<p>${h}</p>`;
  }).join('');
}
// PCで画面が広いときだけ、曲の編集の右側に「サイトでの見え方」を出す
function livePreview(f) {
  const aside = $('.live-pv');
  const frame = $('.live-pv iframe');
  if (!aside || !frame) return;
  const W = 760; // サイトのスマホ幅に近い見え方を縮小して表示する
  const wide = matchMedia('(min-width: 1200px)');
  const fitScale = () => { const k = aside.clientWidth / W; frame.style.width = `${W}px`; frame.style.transform = `scale(${k})`; frame.style.height = `${Math.round((innerHeight - 160) / k)}px`; $('.pvbox', aside).style.height = `${innerHeight - 160}px`; };
  let timer = 0;
  const draw = () => {
    if (!wide.matches || !document.contains(frame)) return;
    let y = 0;
    try { y = frame.contentWindow.scrollY; } catch {}
    frame.onload = () => { try { frame.contentWindow.scrollTo(0, y); } catch {} };
    frame.srcdoc = previewHtml(collectSong(f));
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(draw, 500); };
  ['input', 'change', 'multichange'].forEach((t) => f.addEventListener(t, later));
  new ResizeObserver(fitScale).observe(aside);
  wide.addEventListener('change', draw);
  fitScale();
  draw();
}

function previewHtml(d) {
  const ps = pNames(d.producers) || '（ボカロP 未選択）';
  const rel = (d.related || []).filter((r) => r.title).map((r) => `<div><dt>${esc(r.type)}</dt><dd>${r.song || r.url ? `<a href="#">${esc(r.title)}</a>` : esc(r.title)}${r.author ? `（${esc(r.author)}）` : ''}</dd></div>`).join('');
  const src = (d.sources || []).filter((s) => s.label);
  const vids = (d.videos || []).filter((v) => v.url);
  const links = [...(d.vocadb ? [{ label: 'VocaDB', url: `https://vocadb.net/S/${d.vocadb}` }] : []), ...(d.links || []).filter((l) => l.url)];
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700;900&family=Noto+Sans+Mono:wght@400;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/site.css"><style>
  .hero{padding-top:64px}.by{display:flex;flex-wrap:wrap;gap:8px 24px;margin-bottom:16px}
  .thumb{width:100%;aspect-ratio:16/9;object-fit:cover;margin-bottom:24px;border:1px solid var(--rule)}
  .dates{display:grid;gap:24px}dl{margin:32px 0 0;padding-top:24px;border-top:1px solid var(--rule);display:grid;gap:16px}
  dt{font-size:14px;font-weight:700;color:var(--mute);line-height:1.5}dd{margin:0;font-size:16px}.src{display:block;font-size:14px;color:var(--mute)}
  .box{border:1px solid var(--rule);border-radius:8px;padding:24px;color:var(--mute)}.desc{margin-top:48px}
  details{margin-top:48px;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
  summary{cursor:pointer;min-height:56px;display:flex;align-items:center;font-size:20px;font-weight:700}.lyr{margin:0 0 32px;white-space:pre-line;line-height:2}
  .dig{display:inline-flex;align-items:center;gap:8px;font-weight:700}.dig i{width:12px;height:12px;border:1px solid var(--ink);display:inline-block}
  ul.plain{list-style:none;margin:0;padding:0}</style></head><body>
  <section class="wrap hero"><div class="by"><span><a href="#">${esc(ps)}</a></span>${(d.vocals || []).length ? `<span>${esc(d.vocals.join('、'))}</span>` : ''}${d.page && d.no ? `<span class="mono">No.${esc(String(d.no).padStart(3, '0'))}</span>` : ''}</div>
  <h1 class="title-xl">${esc(d.title || '（曲名）')}</h1>${d.reading || d.romaji ? `<div class="yomi">${esc(d.reading)}${d.romaji ? `${d.reading ? ' / ' : ''}${esc(d.romaji)}` : ''}</div>` : ''}</section>
  <div class="wrap"><section class="cols section-sm"><div class="span-4">
  ${d.image ? `<img class="thumb" src="${esc(d.image)}" alt="" style="aspect-ratio:${d.imageRatio === '4:3' ? '4 / 3' : '16 / 9'}">` : ''}
  <div class="dates"><div><div class="label">投稿日</div><div class="big-num">${esc(fmtDate(d.posted))}</div></div>
  ${d.deleted ? `<div><div class="label">削除日</div><div class="big-num">${esc(fmtDate(d.deleted))}</div></div>` : ''}
  ${d.duration ? `<div><div class="label">動画時間</div><div class="big-num">${esc(d.duration)}</div></div>` : ''}
  <div><div class="label">発掘状況</div>${d.status ? digLabel(d.status) : '（未選択）'}</div></div>
  <dl><div><dt>投稿先</dt><dd>${(d.posts || []).filter((p) => p.host).length ? (d.posts || []).filter((p) => p.host).map((p) => `<div><span style="${p.state === '削除済み' ? 'text-decoration:line-through;color:#767676' : ''}">${esc(p.host)}</span> ${p.id ? `<span class="mono">${esc(p.id)}</span>` : ''} <span class="label">${esc(p.state)}</span></div>`).join('') : '不明'}</dd></div>
  ${src.length ? `<div><dt>発掘元</dt><dd><ul class="plain">${src.map((s) => `<li>${s.url ? `<a href="#">${esc(s.label)}</a>` : esc(s.label)}</li>`).join('')}</ul></dd></div>` : ''}
  ${rel}
  </dl></div>
  <div class="span-8">${d.audio ? `<div class="box">音源：${esc(d.audio)}（サイトではプレイヤーが表示されます）</div>` : ''}
  ${vids.map((v) => { const em = embedUrl(v.url); return em ? `<figure style="margin:${d.audio ? '32px' : '0'} 0 0"><div style="position:relative;aspect-ratio:16/9;border:1px solid var(--rule)"><iframe src="${esc(em)}" style="position:absolute;inset:0;width:100%;height:100%;border:0" allowfullscreen></iframe></div>${v.label ? `<figcaption class="label">${esc(v.label)}</figcaption>` : ''}</figure>` : `<p><a href="#">${esc(v.label || '映像を見る')}</a></p>`; }).join('')}
  <div class="prose desc">${mdToHtml(d.body || '')}</div>
  ${d.lyrics?.trim() ? `<details open><summary>歌詞</summary><p class="lyr">${esc(d.lyrics.trim())}</p></details>` : ''}
  </div></section>
  ${links.length ? `<section class="section"><h2 class="title-l">関連リンク</h2><ul class="plain" style="margin-top:24px">${links.map((l) => `<li style="min-height:48px;border-bottom:1px solid var(--rule);display:flex;align-items:center"><a href="#">${esc(l.label)}</a></li>`).join('')}</ul></section>` : ''}
  ${d.tags.length ? `<section style="margin-top:64px;padding-top:24px;border-top:1px solid var(--rule)"><span class="label">タグ</span>　${d.tags.map((t) => `<a href="#">${esc(t)}</a>`).join('　')}</section>` : ''}
  </div></body></html>`;
}

// ---------- ボカロP の追加（曲のフォームから） ----------
// （プロフィールのひな形は、欄ごとに分けた形になったため使わない）

function quickAddProducer(onAdded, presetName = '') {
  openDialog('新しいボカロPを追加', `
    <div id="qp-errors" hidden></div>
    <form id="qp" class="form" style="gap:24px" novalidate>
      <div class="grid2">${field('名前', text('name', ''), { req: true })}${field('読み（ひらがな）', text('reading', ''), { req: true, hint: yomiButton() })}</div>
      ${field('ID（URLになる部分）', text('id', '', 'class="mono-in" autocomplete="off"'), { req: true, hint: '読みから自動で作ります。' })}
      <p class="hint" style="color:var(--mute);font-size:14px">プロフィールやリンクは、あとで「ボカロP」の画面から追加できます。</p>
      <div class="actions"><button type="submit" class="btn btn-primary">${icon('plus')}追加</button><button type="button" class="btn" data-close>キャンセル</button></div>
    </form>`);
  const f = $('#qp');
  let touched = false;
  const taken = D.producers.map((p) => p.id);
  f.addEventListener('input', (e) => {
    if (e.target.name === 'reading' && !touched) f.elements.id.value = uniqueId(toRomaji(f.elements.reading.value), taken);
    if (e.target.name === 'id') { touched = true; f.elements.id.value = f.elements.id.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); }
  });
  const qy = attachYomi(f, 'name', ['reading']);
  if (presetName) { f.elements.name.value = presetName; qy.refresh(); f.elements.reading.focus(); } else f.elements.name.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('POST', '/api/producer', { id: f.elements.id.value.trim(), prevId: null, data: { name: f.elements.name.value, reading: f.elements.reading.value, aliases: [], links: [], activity: '不明', profile: 2 }, body: '' });
      const keepDirty = dirty;
      await load();
      dirty = keepDirty;
      dlg.close();
      toast('ボカロPを追加しました');
      onAdded(res.id);
    } catch (err) { showErrors($('#qp-errors'), err.errors, '追加できませんでした'); }
  });
}

// ---------- ボカロP の一覧 ----------
function viewProducers(v) {
  const count = (id) => D.songs.filter((s) => s.data.producers?.includes(id)).length;
  const list = [...D.producers].sort((a, b) => a.data.reading.localeCompare(b.data.reading, 'ja'));
  v.innerHTML = `
    <div class="page-head">
      <div><h1>ボカロP</h1><p>${D.producers.length}人を記録しています（読みの五十音順）</p></div>
      <div class="actions"><a class="btn btn-primary" href="#producer">${icon('plus')}ボカロPを追加</a></div>
    </div>
    <table class="list"><thead><tr><th>名前</th><th>活動状況</th><th>曲数</th></tr></thead><tbody>
    ${list.length ? list.map((p) => `<tr><td class="t"><a href="#producer/${encodeURIComponent(p.id)}">${esc(p.data.name)}</a><span class="sub">${esc(p.data.reading)}　<span class="mono">${esc(p.id)}</span></span></td><td>${esc(p.data.activity || '不明')}</td><td class="mono">${count(p.id)}</td></tr>`).join('')
      : '<tr><td colspan="3" class="empty">まだボカロPがいません。「ボカロPを追加」から登録してください。</td></tr>'}
    </tbody></table>`;
}

// ---------- 更新ファイルの取り込み（送られてきた zip をそのまま入れる） ----------
// zip を読む（ブラウザに入っている展開の仕組みを使う。追加の部品はいらない）
async function readZip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip ファイルではないようです');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip の中身を読めませんでした');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, '/');
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = u8.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = data.slice();
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else throw new Error(`対応していない圧縮の形式です（${name}）`);
    out.push({ name, bytes });
  }
  return out;
}
// zip の中身が「update-〇〇」などのフォルダに入っていても、プロジェクトの中の場所に直す
const PROJECT_TOP = ['src', 'scripts', 'public', 'package.json', 'package-lock.json', 'astro.config.mjs', 'wrangler.jsonc', 'README.md', 'tsconfig.json', '.gitignore', '.env.example'];
function toProjectPaths(names) {
  let parts = names.map((x) => x.split('/'));
  while (parts.length && parts.every((x) => x.length > 1 && x[0] === parts[0][0]) && !PROJECT_TOP.includes(parts[0][0])) parts = parts.map((x) => x.slice(1));
  return parts.map((x) => x.join('/'));
}
const UPDATE_DENY = /^(src\/content\/|node_modules\/|\.git\/|dist\/|\.wrangler\/|\.astro\/|__MACOSX\/)|(^|\/)(\.env[^/]*|\.dev\.vars|\.DS_Store|Thumbs\.db)$/;
const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
async function gitSha(u8) {
  if (!crypto.subtle) return null; // http で開いたスマホ（LAN の場合）などでは計算できない
  const head = new TextEncoder().encode(`blob ${u8.length}\0`);
  const all = new Uint8Array(head.length + u8.length); all.set(head); all.set(u8, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function viewUpdate(v) {
  v.innerHTML = `
    <div class="page-head"><div><a href="#publish" class="linkish">${icon('back')}公開</a><h1>更新ファイルの取り込み</h1>
      <p>送られてきた更新用の zip を、展開せずにそのまま選びます。取り込んだファイルは下書きに入り、「公開」でサイトと管理画面に反映されます。</p></div></div>
    <div class="field upd-pick"><span class="label">更新用の zip</span>
      <input type="file" id="upd-file" accept=".zip,application/zip,application/x-zip-compressed">
      <span class="hint">曲・ボカロPのデータ（src/content）や秘密の設定（.env など）は、zip に入っていても取り込みません。</span></div>
    <div id="upd-res"></div>`;
  let files = [];
  $('#upd-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    const res = $('#upd-res');
    if (!file) return;
    res.innerHTML = '<p class="loading">zip を読んでいます…</p>';
    try {
      const entries = (await readZip(await file.arrayBuffer())).filter((x) => !/^__MACOSX\//.test(x.name) && !/(^|\/)\.DS_Store$/.test(x.name));
      const paths = toProjectPaths(entries.map((x) => x.name));
      const all = entries.map((x, i) => ({ path: paths[i], bytes: x.bytes }));
      const skip = all.filter((x) => UPDATE_DENY.test(x.path));
      files = all.filter((x) => !UPDATE_DENY.test(x.path));
      for (const x of files) x.sha = await gitSha(x.bytes);
      const { shas } = await api('POST', '/api/update/check', { paths: files.map((x) => x.path) });
      for (const x of files) x.state = shas[x.path] === null || shas[x.path] === undefined ? 'new' : !x.sha ? 'unknown' : shas[x.path] === x.sha ? 'same' : 'changed';
      const LABEL = { new: ['新しいファイル', 'chip'], changed: ['変わるファイル', 'chip warn'], same: ['同じ内容', 'chip muted'], unknown: ['上書きする', 'chip'] };
      const todo = files.filter((x) => x.state !== 'same');
      res.innerHTML = `
        <h2 class="title-l" style="margin-top:32px">${esc(file.name)}：${files.length}ファイル</h2>
        <ul class="changes upd-list">${files.map((x) => `<li><span class="${LABEL[x.state][1]}">${LABEL[x.state][0]}</span><span class="path">${esc(x.path)}</span></li>`).join('')}</ul>
        ${skip.length ? `<div class="notice" style="margin-top:16px"><h2>取り込まないファイル（${skip.length}件）</h2><ul>${skip.map((x) => `<li class="mono" style="font-size:14px">${esc(x.path)}</li>`).join('')}</ul></div>` : ''}
        ${files.some((x) => x.path.startsWith('scripts/admin/')) ? `<p class="hint" style="margin-top:16px">管理画面のプログラムが含まれています。${CLOUD ? '公開してから数分で管理画面が新しくなります（そのあとページを読み込み直してください）。' : '取り込んだあと、管理画面を起動し直すと新しくなります。'}</p>` : ''}
        <div class="actions" style="margin-top:24px"><button type="button" class="btn btn-primary" id="upd-go" ${todo.length ? '' : 'disabled'}>${icon('upload')}${todo.length ? `${todo.length}ファイルを取り込む` : '取り込む変更はありません'}</button></div>`;
      $('#upd-go')?.addEventListener('click', async () => {
        const btn = $('#upd-go');
        btn.disabled = true;
        btn.textContent = '取り込んでいます…';
        try {
          const r = await api('POST', '/api/update/apply', { files: todo.map((x) => ({ path: x.path, base64: toB64(x.bytes) })), message: `更新ファイルを取り込み: ${file.name}` });
          res.innerHTML = `<div class="notice" role="status"><h2>${icon('check')}${r.count}ファイルを取り込みました</h2>
            <p>${CLOUD ? '下書きに入りました。' : 'フォルダのファイルを書き換えました。'}「公開」から送ると、サイト${r.admin ? 'と管理画面' : ''}に反映されます。${r.admin && !CLOUD ? '管理画面は、起動し直すと新しくなります。' : ''}</p>
            <div class="actions"><a class="btn btn-primary" href="#publish">公開画面へ</a></div></div>`;
        } catch (err) { res.insertAdjacentHTML('beforeend', errorBox(err.errors || [String(err.message || err)], '取り込めませんでした')); btn.disabled = false; btn.textContent = 'もう一度取り込む'; }
      });
    } catch (err) { res.innerHTML = errorBox(err.errors || [String(err.message || err)], 'zip を読めませんでした'); }
  });
}

/** 並び番号を ids の順に振り直して、画面を描き直す */
async function applyOrder(p, ids, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await api('POST', '/api/order', { producer: p.id, ids });
    dirty = false;
    await load();
    toast(r.changed ? `${r.changed}曲の並び番号を振り直しました` : '並び番号は変わりませんでした');
    skipGuard = true;
    route();
  } catch (err) { toast((err.errors || ['振り直せませんでした'])[0]); if (btn) btn.disabled = false; }
}

// ---------- VocaDB からボカロPの曲を取り込む（曲名だけ） ----------
const SONG_TYPES = { Original: 'オリジナル', Cover: 'カバー', Remix: 'リミックス', Remaster: 'リマスター', Instrumental: 'インスト', Mashup: 'マッシュアップ', MusicPV: 'PV', DramaPV: 'ドラマ', Other: 'その他' };
function vocadbImport(p) {
  const res = $('#vdbp-res');
  let list = [], showAll = false;
  const mine = () => D.songs.filter((s) => s.data.producers?.includes(p.id));
  const known = () => new Set(mine().flatMap((s) => [s.data.title, ...(s.data.altTitles || [])]).map(looseKey));
  const knownIds = () => new Set(mine().map((s) => Number(s.data.vocadb)).filter(Boolean));
  const visible = () => list.filter((x) => showAll || x.type === 'Original');
  const draw = () => {
    const vis = visible();
    const n = vis.filter((x) => x.ck && !x.done).length;
    res.innerHTML = `
      <p class="label">${esc(res.dataset.artist || '')}：${list.length}曲（オリジナル曲 ${list.filter((x) => x.type === 'Original').length}曲・登録済み ${list.filter((x) => x.done).length}曲）</p>
      <label class="choice" style="margin-top:8px"><input type="checkbox" id="vdbp-all" ${showAll ? 'checked' : ''}><span>カバー・リミックスなども表示</span></label>
      <div class="actions" style="margin-top:8px"><button type="button" class="btn btn-sm" data-pick="all">すべて選ぶ</button><button type="button" class="btn btn-sm" data-pick="none">すべて外す</button><button type="button" class="btn btn-sm" data-pick="del">削除済みかもの曲だけ選ぶ</button></div>
      <table class="list vdbp-list"><thead><tr><th class="ck"><span class="sr">選ぶ</span></th><th>曲名</th><th>投稿日</th><th>種類</th><th></th></tr></thead><tbody>
      ${vis.map((x) => `<tr class="${x.done ? 'done' : ''}"><td class="ck"><input type="checkbox" data-i="${list.indexOf(x)}" ${x.ck && !x.done ? 'checked' : ''} ${x.done ? 'disabled' : ''} aria-label="${esc(x.title)}を取り込む"></td>
        <td class="t">${esc(x.title)}</td><td class="mono">${x.posted ? esc(fmtDate(x.posted)) : '—'}</td><td>${esc(SONG_TYPES[x.type] || x.type)}</td>
        <td>${x.done ? '<span class="chip muted">登録済み</span>' : x.maybeDeleted ? '<span class="chip warn">削除済みかも</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">曲がありません</td></tr>'}
      </tbody></table>
      <div class="actions" style="margin-top:16px"><button type="button" class="btn btn-primary" id="vdbp-add" ${n ? '' : 'disabled'}>${icon('plus')}選んだ ${n}曲を追加</button>${matched().length ? `<button type="button" class="btn" id="vdbp-order">VocaDB の並びで並び番号を振る（登録済み ${matched().length}曲）</button>` : ''}</div>
      ${matched().length ? '<p class="hint">「VocaDB の並びで並び番号を振る」：登録済みの曲に、この表の並び（公開日の古い順）で 1, 2, 3… と振り直します。VocaDB にない曲は、その後ろに今の順番のまま続きます。</p>' : ''}`;
  };
  // この表の並びで、登録済みの曲（このボカロPが1人目）を探す
  const matched = () => {
    const mineP = D.songs.filter((s) => s.data.producers?.[0] === p.id);
    const seen = new Set();
    return list.map((x) => mineP.find((s) => Number(s.data.vocadb) === x.vocadb) || mineP.find((s) => [s.data.title, ...(s.data.altTitles || [])].some((t) => [x.title, ...(x.names || [])].some((v) => looseKey(t) === looseKey(v)))))
      .filter((s) => s && !seen.has(s.id) && seen.add(s.id));
  };
  $('#vdbp-load').addEventListener('click', async () => {
    const btn = $('#vdbp-load');
    btn.disabled = true;
    res.innerHTML = '<p class="hint">VocaDB から読み込んでいます…（曲が多いと少しかかります）</p>';
    try {
      const r = await api('GET', `/api/vocadb-artist?url=${encodeURIComponent($('#vdbp-url').value)}`);
      const names = known(), ids = knownIds();
      list = r.songs.map((x) => ({ ...x, done: [x.title, ...(x.names || [])].some((v) => names.has(looseKey(v))) || ids.has(x.vocadb), ck: true }));
      res.dataset.artist = r.artist;
      draw();
    } catch (err) { res.innerHTML = errorBox(err.errors || ['読み込めませんでした'], '読み込めませんでした'); }
    btn.disabled = false;
  });
  res.addEventListener('change', (e) => {
    if (e.target.id === 'vdbp-all') { showAll = e.target.checked; draw(); return; }
    if (e.target.dataset.i) { list[Number(e.target.dataset.i)].ck = e.target.checked; draw(); }
  });
  res.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pick]');
    if (b) {
      for (const x of visible()) x.ck = b.dataset.pick === 'all' ? true : b.dataset.pick === 'none' ? false : x.maybeDeleted;
      draw();
      return;
    }
    if (e.target.closest('#vdbp-order')) {
      if (dirty && !(await confirmDialog('保存していない変更があります', '上のボカロPの情報に保存していない変更があります。続けると、その変更は破棄されます。続けますか？', '続ける'))) return;
      await applyOrder(p, matched().map((s) => s.id), e.target.closest('#vdbp-order'));
      return;
    }
    if (e.target.closest('#vdbp-add')) {
      const pick = visible().filter((x) => x.ck && !x.done);
      if (!pick.length) return;
      if (dirty && !(await confirmDialog('保存していない変更があります', '上のボカロPの情報に保存していない変更があります。曲を追加すると、その変更は破棄されます。続けますか？', '続ける'))) return;
      const btn = $('#vdbp-add');
      btn.disabled = true;
      try {
        const r = await api('POST', '/api/stubs', { producer: p.id, titles: pick.map((x) => x.title) });
        dirty = false;
        await load();
        toast(`${r.ids?.length ?? pick.length}曲を追加しました`);
        skipGuard = true;
        route();
      } catch (err) { res.insertAdjacentHTML('beforeend', errorBox(err.errors || ['追加できませんでした'], '追加できませんでした')); btn.disabled = false; }
    }
  });
}

// ---------- ボカロP のフォーム ----------
function guessLink(url) {
  let u;
  try { u = new URL(url.trim()); } catch { return null; }
  const h = u.hostname.replace(/^(www|sp|m)\./, '');
  const info = (D.infoDomains || []).some((d) => h === d || h.endsWith(`.${d}`));
  const names = [
    [/nicovideo\.jp$/, 'ニコニコ動画'], [/^dic\.nicovideo\.jp$/, 'ニコニコ大百科'], [/youtube\.com$|youtu\.be$/, 'YouTube'], [/^(x|twitter)\.com$/, 'X（旧Twitter）'],
    [/piapro\.jp$/, 'piapro'], [/soundcloud\.com$/, 'SoundCloud'], [/bilibili\.com$/, 'bilibili'], [/^w\.atwiki\.jp$/, u.pathname.startsWith('/hmiku') ? '初音ミクwiki' : 'atwiki'],
    [/vocadb\.net$/, 'VocaDB'], [/utaitedb\.net$/, 'UtaiteDB'], [/^dic\.pixiv\.net$/, 'ピクシブ百科事典'], [/wikipedia\.org$/, 'Wikipedia'], [/fandom\.com$/, 'Fandom'],
    [/bandcamp\.com$/, 'Bandcamp'], [/booth\.pm$/, 'BOOTH'], [/instagram\.com$/, 'Instagram'], [/tiktok\.com$/, 'TikTok'], [/lit\.link$/, 'lit.link'],
  ];
  const hit = names.filter(([re]) => re.test(h)).pop();
  return { kind: info ? '関連リンク' : 'アカウント', label: hit ? hit[1] : h };
}

const linkRow = (l = {}) => `<div class="row-card" data-link><div class="row-top"><div style="flex:1;display:grid;gap:16px">
  ${field('URL', `<input type="url" name="l-url" value="${esc(l.url ?? '')}" placeholder="https://">`, { hint: '貼り付けると、ラベルと種類を自動で入れます。' })}
  <div class="grid2">
    ${field('ラベル', text('l-label', l.label, 'placeholder="ニコニコ動画、VocaDB など" list="plink-list"'))}
    ${field('種類', `<select name="l-kind"><option value="">自動で判定</option>${D.linkKinds.map((k) => `<option value="${esc(k)}" ${l.kind === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`)}
  </div>
  ${field('状態', `<select name="l-state">${D.linkStates.map((s) => `<option value="${esc(s)}" ${(l.state || '利用可能') === s ? 'selected' : ''}>${esc(s)}${D.deadStates.includes(s) ? '（リンクを押せない表示にする）' : ''}</option>`).join('')}</select>`)}
  </div><button type="button" class="icon-btn" data-remove-row aria-label="このリンクを外す">${icon('trash')}</button></div></div>`;

function collectProducer(f) {
  return {
    id: f.elements.id.value.trim(),
    data: {
      icon: f.elements['icon-remove']?.checked ? '' : f.elements.icon.value,
      name: f.elements.name.value, reading: f.elements.reading.value, aliases: multiValues(f, 'aliases'),
      activeFrom: f.elements.activeFrom.value, activeTo: f.elements.activeTo.value,
      activity: $('[name="activity"]:checked', f)?.value ?? '不明',
      links: $$('[data-link]', f).map((r) => ({ label: $('[name="l-label"]', r).value, url: $('[name="l-url"]', r).value, kind: $('[name="l-kind"]', r).value, state: $('[name="l-state"]', r).value })),
      platforms: multiValues(f, 'platforms'),
      events: $$('[data-event]', f).map((r) => (r.dataset.kind ? { kind: r.dataset.kind, date: $('[name="e-date"]', r).value, song: $('[name="e-song"]', r).value } : { date: $('[name="e-date"]', r).value, text: $('[name="e-text"]', r).value })),
      songStatus: $$('[name="songStatus"]:checked', f).map((i) => i.value),
      songStatusNote: f.elements.songStatusNote.value,
      profile: 2,
    },
    body: f.elements.body.value,
  };
}

function viewProducerForm(v, id, restore) {
  const p = id ? pById(id) : null;
  if (id && !p) { v.innerHTML = `<p>ボカロP「${esc(id)}」が見つかりません。</p><p><a href="#producers">ボカロPの一覧へ</a></p>`; return; }
  const dkey = draftKey('producer', id);
  const draft = restore ? null : ls.get(dkey);
  let d = restore ? { aliases: [], links: [], activity: '不明', ...restore.data } : p?.data ?? { aliases: [], links: [], activity: '不明' };
  let bodyText = restore ? restore.body : p ? p.body : '';
  // 前の形（1つの文章）のプロフィールなら、開いたときに欄ごとに分ける（保存するまでは元のまま）
  let converted = false;
  if (!restore && p && !p.data.profile && (p.body || '').trim()) {
    const x = parseProfile(p.body);
    d = { ...d, platforms: d.platforms?.length ? d.platforms : x.platforms, events: [...(d.events || []), ...x.events], songStatus: x.songStatus, activeFrom: d.activeFrom || x.from, activeTo: d.activeTo || x.to };
    bodyText = x.rest;
    converted = true;
  }
  const evs = d.events?.length ? d.events : [{ kind: 'debut' }, { kind: 'last' }];
  const ssOpts = [...new Set([...preset('songStatus'), ...(d.songStatus || [])])];
  const siteLink = p && D.siteUrl ? `<div class="actions site-link"><a class="btn btn-sm" href="${esc(D.siteUrl)}/p/${encodeURIComponent(p.id)}/" target="_blank" rel="noopener">${icon('external', 16)}サイトでこのページを見る</a><span class="hint">まだ公開していない変更は、サイトには出ていません。</span></div>` : '';
  // 並び番号の順（このボカロPが1人目の曲）。合作で2人目以降の曲は後ろに投稿日順
  const songs = p ? [...orderList(p.id), ...D.songs.filter((s) => s.data.producers?.[0] !== p.id && s.data.producers?.includes(p.id)).sort(postedOrder)] : [];
  const noOrder = p ? orderList(p.id).filter((s) => !Number.isInteger(s.data.order)).length : 0;
  v.innerHTML = `
    <div class="page-head"><div><a href="#producers" class="linkish">${icon('back')}ボカロPの一覧</a><h1>${p ? esc(p.data.name) : 'ボカロPを追加'}</h1></div>${siteLink}</div>
    ${draft ? draftBanner(draft) : ''}
    <div id="errors" hidden></div>
    <form class="form" id="f" novalidate>
      <fieldset class="fs"><legend>名前</legend>
        <div class="grid2">${field('名前', text('name', d.name), { req: true })}${field('読み（ひらがな）', text('reading', d.reading), { req: true, hint: `ボカロP一覧の並び順に使います。名前を入れると自動で入ります。<br>${yomiButton()}` })}</div>
        ${field('ID（URLになる部分）', text('id', restore?.id ?? p?.id ?? '', 'class="mono-in" autocomplete="off" spellcheck="false"'), { req: true, hint: p && songs.length ? `変更すると、曲側の指定と、ページを公開した曲のURL（${esc(p.id)}-001 など）も書き換えます。` : '読みから自動で作ります。' })}
        <div class="field"><span class="label">別名</span>${multi('aliases', d.aliases || [], '', '入力して Enter')}</div>
      </fieldset>
      <fieldset class="fs"><legend>アイコン</legend>
        <div class="field"><span class="label">アイコン画像（正方形）</span>
          <div class="current-file">
            <img id="icon-preview" class="picon" src="${esc(d.icon ?? '')}" alt="" ${d.icon ? '' : 'hidden'}>
            ${d.icon ? '<label class="choice"><input type="checkbox" name="icon-remove"><span>アイコンを外す</span></label>' : ''}
          </div>
          <div class="drop" id="icon-drop">
            <span>ここに画像をドラッグ＆ドロップ、または</span>
            <input type="file" name="icon-file" accept=".jpg,.jpeg,.png,.webp,.gif,.avif,image/*" aria-label="アイコン画像を選ぶ">
          </div>
          <span class="hint" id="icon-hint">ボカロPのページで、名前の右に表示します。正方形でない画像は、中央を正方形に切り抜いて表示します。</span>
          <input type="hidden" name="icon" value="${esc(d.icon ?? '')}">
        </div>
      </fieldset>
      <fieldset class="fs"><legend>活動</legend>
        <div class="grid2">
          ${field('活動開始', text('activeFrom', d.activeFrom, 'class="mono-in" placeholder="2009 または 2009-04"'))}
          ${field('活動終了', text('activeTo', d.activeTo, 'class="mono-in" placeholder="2014 または 不明"'), { hint: '活動中なら空欄。分からなければ「不明」。両方空欄なら、曲の投稿日から自動で計算します。' })}
        </div>
        <div class="field"><span class="label">活動状況</span>
          <div class="choices" role="radiogroup">${D.activities.map((a) => `<label class="choice"><input type="radio" name="activity" value="${esc(a)}" ${(d.activity || '不明') === a ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</div>
          <span class="hint">「引退」「活動休止」は本人が告知した場合だけ。告知がなく更新が止まっているときは「更新停止」。</span>
        </div>
      </fieldset>
      <fieldset class="fs"><legend>プロフィール</legend>
        ${converted ? '<div class="notice warn"><h2>プロフィールを欄ごとに分けました</h2><p>前の形の文章を、下の欄に自動で分けました（まだ保存されていません）。分けられなかった部分は「補足」に残しています。確かめてから保存してください。</p></div>' : ''}
        <div class="field"><span class="label">主な活動の場</span>${multi('platforms', d.platforms || [], 'platform-list', 'ニコニコ動画 など。入力して Enter')}<span class="hint">複数選べます。最初の1文に使います。</span></div>
        <div class="lead-pv"><span class="label">最初の1文（活動開始・終了・活動状況・主な活動の場から自動で作ります）</span><p id="lead-pv"></p></div>
        <div class="field"><span class="label">活動歴</span><span class="hint">上から順に表示します。「上へ」「下へ」で並べ替えられます（PCではドラッグでも動かせます）。日付は 2012 / 2012-04 / 2012-04-01 のどれでも入力できます。</span>
          <div class="rows" id="events">${evs.map(eventRow).join('')}</div>
          <div class="actions"><button type="button" class="btn btn-sm" id="add-event">${icon('plus', 16)}出来事を追加</button><button type="button" class="btn btn-sm" data-add-kind="debut">${icon('plus', 16)}デビューの行</button><button type="button" class="btn btn-sm" data-add-kind="last">${icon('plus', 16)}最後の楽曲の行</button></div>
        </div>
        <div class="field"><span class="label">楽曲状況</span>
          <div class="choices ss">${ssOpts.map((t) => `<label class="choice"><input type="checkbox" name="songStatus" value="${esc(t)}" ${(d.songStatus || []).includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>
          ${text('songStatusNote', d.songStatusNote, 'placeholder="一言書き足す（任意）"')}
          <span class="hint">当てはまるものをすべて選びます。定型文は src/lib/presets.ts で増やせます。</span>
        </div>
        ${field('補足（自由に書く）', `${mdBar()}<textarea name="body" class="tall">${esc(bodyText)}</textarea>`, { hint: '上の欄に入らないこと。サイトでは楽曲状況の下に表示します。空行で段落が分かれ、**見出し** や「- 」の箇条書きが使えます。' })}
      </fieldset>
      <fieldset class="fs"><legend>リンク</legend>
        <div class="rows" id="links">${(d.links || []).map(linkRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-link">${icon('plus', 16)}リンクを追加</button></div>
      </fieldset>
      <div class="sticky-actions">
        <div class="left"><button type="submit" class="btn btn-primary">${icon('save')}保存</button></div>
        <div class="right">${p ? `<button type="button" class="btn btn-danger" id="del" ${songs.length ? 'disabled aria-describedby="del-note"' : ''}>${icon('trash')}<span class="btn-t">削除</span></button>` : ''}</div>
      </div>
      ${p && songs.length ? '<p class="hint" id="del-note" style="color:var(--mute);font-size:14px;margin-top:-32px">曲が登録されているボカロPは削除できません。先に曲を削除するか、別のボカロPに付け替えてください。</p>' : ''}
    </form>
    ${datalist('plink-list', [...preset('links'), ...D.producers.flatMap((x) => (x.data.links || []).map((l) => l.label))])}${datalist('event-list', preset('events'))}${datalist('platform-list', [...preset('hosts', HOST_PRESETS), ...D.producers.flatMap((x) => x.data.platforms || [])])}${datalist('psong-list', songs.map((x) => x.data.title))}
    ${p ? `
    <section class="fs" style="margin-top:64px">
      <h2 class="title-l" style="border-bottom:1px solid var(--rule);padding-bottom:8px">このボカロPの曲（${songs.length}曲）</h2>
      <div id="stub-errors" hidden></div>
      ${songs.length ? `<p class="hint" style="margin:0 0 8px">並び番号の順です。並び番号は、ページを公開するときの番号の候補になります。間に曲を入れたいときは、曲の編集画面で並び番号を入れてください。</p>
        <p class="hint pmark-key" style="margin:0 0 8px"><span class="pmark on">${icon('check', 14)}</span>ページ作成済み　<span class="pmark"></span>まだ作っていない</p>
        ${noOrder ? `<div class="notice" style="margin-bottom:16px"><p>並び番号のない曲が ${noOrder}曲あります。下の「VocaDB から曲を取り込む」で読み込むと、VocaDB の並び（公開日の古い順）で番号を振れます。VocaDB にない場合は投稿日順でも振れます。</p><div class="actions" style="margin-top:8px"><button type="button" class="btn btn-sm" id="order-posted">投稿日順で並び番号を振る</button></div></div>` : ''}
        <table class="list plist-songs"><thead><tr><th>並び番号</th><th>曲名</th><th>発掘状況</th><th>ページ</th><th></th></tr></thead><tbody>
        ${songs.map((s) => `<tr class="${s.data.page ? 'pg-on' : ''}"><td class="mono"><span class="pnum"><span class="pmark ${s.data.page ? 'on' : ''}" title="${s.data.page ? 'ページ作成済み' : 'ページ未作成'}">${s.data.page ? icon('check', 14) : ''}</span>${s.data.producers?.[0] === p.id && Number.isInteger(s.data.order) ? s.data.order : '—'}</span></td><td class="t">${esc(s.data.title)}<span class="sub mono">${s.data.posted ? esc(fmtDate(s.data.posted)) : '投稿日不明'}</span></td><td>${digLabel(s.data.status)}</td><td>${pageLabel(s)}${s.data.page && s.data.no ? ` <span class="mono" style="font-size:14px;color:var(--mute)">No.${esc(s.data.no)}</span>` : ''}</td><td><a href="#song/${encodeURIComponent(s.id)}">${s.data.page ? '編集' : '詳しく編集'}</a></td></tr>`).join('')}
      </tbody></table>` : '<p class="empty">まだ曲がありません。</p>'}
      <form id="stubs" class="field" style="margin-top:24px" novalidate>
        <span class="label">曲名をまとめて追加</span>
        <textarea name="titles" class="stub-titles" rows="12" placeholder="曲名を1行に1曲ずつ"></textarea>
        <span class="hint">曲名だけを「未発掘」「ページなし」で登録します。情報は、あとで各曲の「詳しく編集」から足せます。</span>
        <div class="actions"><button type="submit" class="btn">${icon('plus')}この曲名で追加</button><a class="linkish" href="#newsong/${encodeURIComponent(p.id)}">1曲ずつ詳しく追加</a></div>
      </form>
      <section class="vdbp" aria-labelledby="vdbp-h">
        <h3 id="vdbp-h">VocaDB から曲を取り込む</h3>
        <p class="hint">VocaDB のボカロPのページのURLを貼ると、曲の一覧が出ます。チェックした曲を、曲名だけで追加します（未発掘・ページなし）。</p>
        <div class="vdbp-row">${field('VocaDB のボカロPのURL', '<input type="url" id="vdbp-url" placeholder="https://vocadb.net/Ar/12345">')}<button type="button" class="btn" id="vdbp-load">${icon('search', 20)}読み込む</button></div>
        <div id="vdbp-res"></div>
      </section>
    </section>` : '<p class="hint" style="color:var(--mute);font-size:14px;margin-top:32px">保存すると、このボカロPの曲をまとめて追加できるようになります。</p>'}`;

  const f = $('#f');
  $('[data-draft="restore"]')?.addEventListener('click', () => { viewProducerForm(v, id, draft); markDirty(); toast('前の入力を入れました。確かめてから保存してください'); });
  $('[data-draft="drop"]')?.addEventListener('click', (e) => { ls.del(dkey); e.target.closest('.draft-banner').remove(); });
  autosave(f, dkey, () => ({ ...collectProducer(f), hasFile: Boolean(f.elements['icon-file']?.files?.length) }));
  let touched = Boolean(p);
  const taken = D.producers.map((x) => x.id);
  attachYomi(f, 'name', ['reading']);
  f.addEventListener('input', (e) => {
    markDirty();
    const n = e.target.name;
    if (n === 'reading' && !touched) f.elements.id.value = uniqueId(toRomaji(f.elements.reading.value), taken, p?.id);
    if (n === 'id') { touched = true; f.elements.id.value = f.elements.id.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); }
    if (n === 'l-url') {
      const row = e.target.closest('[data-link]');
      const g = guessLink(e.target.value);
      const lab = $('[name="l-label"]', row);
      if (g && (!lab.value || lab.dataset.auto)) { lab.value = g.label; lab.dataset.auto = '1'; }
      if (g) $('[name="l-kind"]', row).value = g.kind;
    }
    if (n === 'l-label') delete e.target.dataset.auto;
  });
  f.addEventListener('change', (e) => {
    if (['activity', 'l-kind', 'l-state', 'icon-remove'].includes(e.target.name)) markDirty();
    if (e.target.name === 'icon-file') {
      markDirty();
      const file = e.target.files[0];
      const pv = $('#icon-preview');
      if (!file) return;
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        pv.src = url; pv.hidden = false;
        const square = Math.abs(im.naturalWidth - im.naturalHeight) <= 2;
        $('#icon-hint').innerHTML = square ? `正方形の画像です（${im.naturalWidth}×${im.naturalHeight}）。保存するとアップロードされます。`
          : `<b style="color:#a58000">正方形ではありません（${im.naturalWidth}×${im.naturalHeight}）。</b>サイトでは、プレビューのように中央を正方形に切り抜いて表示します。`;
      };
      im.src = url;
    }
  });
  // アイコン画像のドラッグ＆ドロップ
  attachDrop($('#icon-drop'), f.elements['icon-file'], () => { $('#icon-hint').innerHTML = '<b style="color:#ce0000">画像ファイルをドロップしてください。</b>'; });
  $('#add-event').addEventListener('click', () => { $('#events').insertAdjacentHTML('beforeend', eventRow()); markDirty(); $('#events > :last-child input').focus(); });
  $$('[data-add-kind]', f).forEach((b) => b.addEventListener('click', () => { $('#events').insertAdjacentHTML('beforeend', eventRow({ kind: b.dataset.addKind })); markDirty(); $('#events > :last-child input').focus(); }));
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove-row]');
    if (b && b.closest('#events')) { b.closest('.row-card').remove(); markDirty(); return; }
    // 活動歴の並べ替え（上へ・下へ）
    const mv = e.target.closest('[data-ev-move]');
    if (mv) {
      const row = mv.closest('.ev-row');
      const to = mv.dataset.evMove === 'up' ? row.previousElementSibling : row.nextElementSibling?.nextElementSibling ?? null;
      if (mv.dataset.evMove === 'up' && !to) return;
      if (mv.dataset.evMove === 'down' && !row.nextElementSibling) return;
      row.parentElement.insertBefore(row, to);
      markDirty();
      mv.focus();
    }
  });
  // 活動歴の並べ替え（PCではつまみをドラッグ）
  const evBox = $('#events');
  let dragRow = null;
  evBox.addEventListener('mousedown', (e) => { const g = e.target.closest('.ev-grip'); if (g) g.closest('.ev-row').draggable = true; });
  evBox.addEventListener('dragstart', (e) => { dragRow = e.target.closest('.ev-row'); dragRow?.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
  evBox.addEventListener('dragover', (e) => {
    if (!dragRow) return;
    e.preventDefault();
    const over = e.target.closest('.ev-row');
    if (!over || over === dragRow) return;
    const r = over.getBoundingClientRect();
    evBox.insertBefore(dragRow, e.clientY < r.top + r.height / 2 ? over : over.nextElementSibling);
  });
  evBox.addEventListener('dragend', () => { if (dragRow) { dragRow.classList.remove('dragging'); dragRow.draggable = false; dragRow = null; markDirty(); } });
  // 最初の1文を、入力に合わせて作り直す
  const drawLead = () => { $('#lead-pv').textContent = producerLead({ activeFrom: f.elements.activeFrom.value, activeTo: f.elements.activeTo.value, activity: $('[name="activity"]:checked', f)?.value, platforms: multiValues(f, 'platforms') }); };
  ['input', 'change', 'multichange'].forEach((t) => f.addEventListener(t, drawLead));
  drawLead();
  if (converted) markDirty();
  $('#add-link').addEventListener('click', () => { $('#links').insertAdjacentHTML('beforeend', linkRow()); markDirty(); $('#links > :last-child input').focus(); });
  $('#links').addEventListener('click', (e) => { const b = e.target.closest('[data-remove-row]'); if (b) { b.closest('[data-link]').remove(); markDirty(); } });
  $('#del')?.addEventListener('click', async () => {
    if (!(await confirmDialog('ボカロPを削除', `「${esc(d.name)}」を削除します。`, '削除する', true))) return;
    try { await api('DELETE', `/api/producer/${encodeURIComponent(p.id)}`); dirty = false; await load(); toast('削除しました'); location.hash = '#producers'; }
    catch (err) { showErrors($('#errors'), err.errors, '削除できませんでした'); }
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = f.elements.body.value;
    if (body.includes('〇〇') && !(await confirmDialog('プロフィールに「〇〇」が残っています', 'ひな形の「〇〇」の部分が書き換えられていません。このまま保存しますか？', 'このまま保存する'))) return;
    const { data } = collectProducer(f);
    try {
      const iconFile = f.elements['icon-file'].files[0];
      if (iconFile) {
        const ext = '.' + iconFile.name.split('.').pop().toLowerCase();
        const r = await api('POST', `/api/upload/picon?id=${encodeURIComponent(f.elements.id.value.trim())}&ext=${encodeURIComponent(ext)}`, undefined, iconFile);
        data.icon = r.path;
      }
      const res = await api('POST', '/api/producer', { id: f.elements.id.value.trim(), prevId: p?.id ?? null, data, body });
      dirty = false; ls.del(dkey); await load(); toast('保存しました'); skipGuard = true;
      if (location.hash === `#producer/${encodeURIComponent(res.id)}`) route(); else location.hash = `#producer/${encodeURIComponent(res.id)}`;
    } catch (err) { showErrors($('#errors'), err.errors); }
  });
  // 曲名をまとめて追加する欄は、書く量に合わせて伸ばす
  const grow = (t) => { t.style.height = 'auto'; t.style.height = `${Math.max(t.scrollHeight + 2, 0)}px`; };
  $('.stub-titles')?.addEventListener('input', (e) => grow(e.target));
  if (p) vocadbImport(p);
  // 並び番号を投稿日順で振る（投稿日の分からない曲は後ろに、今の並びのまま）
  $('#order-posted')?.addEventListener('click', async (e) => {
    if (dirty && !(await confirmDialog('保存していない変更があります', '上のボカロPの情報に保存していない変更があります。続けると、その変更は破棄されます。続けますか？', '続ける'))) return;
    const mine = orderList(p.id);
    const ids = [...mine.filter((s) => s.data.posted).sort(postedOrder), ...mine.filter((s) => !s.data.posted)].map((s) => s.id);
    await applyOrder(p, ids, e.currentTarget);
  });
  $('#stubs')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const titles = e.target.elements.titles.value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!titles.length) { showErrors($('#stub-errors'), ['曲名を1行に1曲ずつ入力してください'], '追加できませんでした'); return; }
    if (dirty && !(await confirmDialog('保存していない変更があります', '上のボカロPの情報に保存していない変更があります。曲を追加すると、その変更は破棄されます。続けますか？', '続ける'))) return;
    try {
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      const items = await Promise.all(titles.map(async (title) => {
        try { const y = await getYomi(title); return { title, reading: y.reading, romaji: y.romaji }; } catch { return { title }; }
      })).finally(() => { btn.disabled = false; });
      const r = await api('POST', '/api/stubs', { producer: p.id, titles: items });
      dirty = false; await load(); toast(`${r.ids.length}曲を追加しました`); route();
    } catch (err) { showErrors($('#stub-errors'), err.errors, '追加できませんでした'); }
  });
}

// ---------- 未入力の一覧 ----------
const CHECKS = [
  ['解説', (s) => !s.body.trim()],
  ['歌詞', (s) => !s.data.lyrics?.trim()],
  ['投稿日', (s) => !s.data.posted],
  ['音源', (s) => !s.data.audio],
  ['画像', (s) => !s.data.image],
];
const P_CHECKS = [
  ['プロフィール', (p) => !p.body.trim() || p.body.includes('〇〇')],
  ['活動期間', (p) => !p.data.activeFrom],
  ['活動状況', (p) => !p.data.activity || p.data.activity === '不明'],
];
const missing = (s) => (s.data.page ? CHECKS.filter(([, fn]) => fn(s)).map(([l]) => l) : []);
const pMissing = (p) => P_CHECKS.filter(([, fn]) => fn(p)).map(([l]) => l);
const todoCount = () => D.songs.filter((s) => missing(s).length).length + D.producers.filter((p) => pMissing(p).length).length;

function viewTodo(v) {
  let only = '';
  const draw = () => {
    const pages = D.songs.filter((s) => s.data.page);
    const rows = pages.map((s) => ({ s, m: missing(s) })).filter((r) => r.m.length && (!only || r.m.includes(only)));
    const prows = D.producers.map((p) => ({ p, m: pMissing(p) })).filter((r) => r.m.length);
    v.innerHTML = `
      <div class="page-head"><div><h1>未入力</h1><p>情報が足りないボカロPと、ページを公開している曲の一覧です。</p></div></div>
      <h2 class="title-l" style="margin-bottom:16px">ボカロP</h2>
      <table class="list" style="margin-bottom:64px"><thead><tr><th>名前</th><th>足りない項目</th></tr></thead><tbody>
      ${prows.length ? prows.map(({ p, m }) => `<tr><td class="t"><a href="#producer/${encodeURIComponent(p.id)}">${esc(p.data.name)}</a></td><td><div class="chips">${m.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div></td></tr>`).join('')
        : '<tr><td colspan="2" class="empty">足りない項目はありません。</td></tr>'}
      </tbody></table>
      <h2 class="title-l" style="margin-bottom:16px">ページを公開している曲</h2>
      <div class="choices" role="group" aria-label="項目で絞り込み" style="margin-bottom:24px">
        <button type="button" class="btn btn-sm" data-only="" aria-pressed="${!only}">すべて</button>
        ${CHECKS.map(([l]) => `<button type="button" class="btn btn-sm" data-only="${l}" aria-pressed="${only === l}">${l}なし（${pages.filter((s) => missing(s).includes(l)).length}）</button>`).join('')}
      </div>
      <table class="list"><thead><tr><th>曲名</th><th>足りない項目</th></tr></thead><tbody>
      ${rows.length ? rows.map(({ s, m }) => `<tr><td class="t"><a href="#song/${encodeURIComponent(s.id)}">${esc(s.data.title)}</a><span class="sub">${esc(pNames(s.data.producers))}</span></td><td><div class="chips">${m.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div></td></tr>`).join('')
        : '<tr><td colspan="2" class="empty">該当する曲はありません。</td></tr>'}
      </tbody></table>`;
    $$('[data-only]', v).forEach((b) => b.addEventListener('click', () => { only = b.dataset.only; draw(); }));
  };
  draw();
}

// ---------- 公開 ----------
function describeChange(c) {
  const path = c.path.includes(' -> ') ? c.path.split(' -> ')[1] : c.path;
  const kind = c.code === 'D' ? '削除' : c.code === '??' || c.code === 'A' ? '追加' : c.code.startsWith('R') ? '名前変更' : '更新';
  let m = path.match(/src\/content\/songs\/([^/]+)\.md$/);
  if (m) return { kind, what: '曲', name: sById(m[1])?.data.title ?? m[1], path };
  m = path.match(/src\/content\/producers\/([^/]+)\.md$/);
  if (m) return { kind, what: 'ボカロP', name: pById(m[1])?.data.name ?? m[1], path };
  if (/public\/images\//.test(path)) return { kind, what: '画像', name: path.split('/').pop(), path };
  return { kind, what: 'サイト・管理画面のファイル', name: path.replace(/^.*?((src|scripts|public)\/)/, '$1'), path };
}
function autoMessage(list) {
  const groups = {};
  for (const c of list) {
    if (c.what === '画像' || c.what === 'ファイル') continue;
    const k = `${c.what}を${c.kind}`;
    (groups[k] ||= []).push(c.name);
  }
  const parts = Object.entries(groups).map(([k, ns]) => `${k}: ${ns.join('、')}`);
  return parts.length ? parts.join(' / ') : 'サイトを更新';
}

const FIELD_LABELS = {
  title: '曲名', page: 'ページ', no: '番号', reading: '読み', romaji: 'ローマ字表記', altTitles: '曲名の別表記', producers: 'ボカロP', vocals: '使用音源',
  posted: '投稿日', deleted: '削除日', duration: '動画時間', status: '発掘状況', posts: '投稿先', sources: '発掘元', videos: '映像', links: 'リンク', credits: 'クレジット', albums: '収録',
  vocadb: 'VocaDB', tags: 'タグ', related: '関連する曲', audio: '音源', image: 'サムネイル画像', imageRatio: 'サムネイルの比率', lyrics: '歌詞', addedAt: '記録した日',
  publishedAt: 'ページを公開した日', name: '名前', aliases: '別名', activeFrom: '活動開始', activeTo: '活動終了', activity: '活動状況', icon: 'アイコン', events: '出来事の年表',
};
function diffHtml(d) {
  if (d.image) return `<div class="diff">${d.removed ? '画像を削除します' : '新しい画像'}</div>${d.removed ? '' : `<img class="diff-img" src="${esc(d.image)}" alt="">`}`;
  if (d.kind !== 'md') return '<div class="diff">中身は表示できないファイルです</div>';
  const val = (k, x) => (k === 'page' ? (x === 'true' ? '公開する' : x === 'false' ? '公開しない' : x) : x);
  const lines = (ls) => ls.slice(0, 80).map((l) => `<span class="${l.t === '+' ? 'a' : 'd'}">${l.t === '+' ? '＋' : '－'} ${esc(l.s) || '（空行）'}</span>`).join('\n') + (ls.length > 80 ? `\n…ほか ${ls.length - 80}行` : '');
  const rows = d.fields.map((f) => {
    const label = esc(FIELD_LABELS[f.key] || f.key);
    if (f.lines) return `<div class="drow"><b>${label}</b><div class="dl">${lines(f.lines)}</div></div>`;
    const a = val(f.key, f.before), b = val(f.key, f.after);
    return `<div class="drow"><b>${label}</b><span>${a ? `<span class="d">${esc(a)}</span>` : '<span class="none">（なし）</span>'} → ${b ? `<span class="a">${esc(b)}</span>` : '<span class="none">（なし）</span>'}</span></div>`;
  });
  if (d.body) rows.push(`<div class="drow"><b>${d.fields.some((f) => f.key === 'name') || /producers/.test(d.path || '') ? '本文' : '解説・プロフィール'}</b><div class="dl">${lines(d.body)}</div></div>`);
  return `<div class="diff">${d.added ? '<p class="hint">新しく追加するファイルです。</p>' : d.removed ? '<p class="hint">削除するファイルです。</p>' : ''}${rows.join('') || '<p class="hint">内容の違いはありません（書き方だけが変わっています）。</p>'}</div>`;
}

async function viewPublish(v) {
  v.innerHTML = '<div class="page-head"><div><h1>公開</h1></div></div><p class="loading">変更を確認しています…</p>';
  let st;
  try { st = await api('GET', '/api/git'); } catch (err) { st = { ok: false, error: err.errors.join('\n') }; }
  if (!st.ok) {
    v.innerHTML = `<div class="page-head"><div><h1>公開</h1></div></div>${errorBox([st.error || 'git の状態を読み取れませんでした'], 'git を使えません')}`;
    return;
  }
  const list = st.changes.map(describeChange);
  const nothing = !list.length && !st.ahead;
  v.innerHTML = `
    <div class="page-head"><div><h1>公開</h1><p>${CLOUD ? '保存した内容は「下書き」として貯まっています。公開すると、下書きをまとめてサイトに反映します（数分かかります）。' : '変更を GitHub に送信すると、数分でサイトに反映されます。'}</p></div><div class="actions"><a class="btn btn-sm" href="#update">${icon('upload', 16)}更新ファイルを取り込む</a></div></div>
    ${nothing ? '<p>公開していない変更はありません。</p>' : `
      <section class="fs" id="chg" style="gap:16px">
        <h2 class="title-l">公開される変更（${list.length}件）</h2>
        ${['曲', 'ボカロP', '画像', 'サイト・管理画面のファイル'].map((g) => {
          const items = list.filter((c) => c.what === g);
          return items.length ? `<h3 class="chg-group">${g}（${items.length}件）</h3><ul class="changes">${items.map((c) => `<li><span class="kind">${esc(c.kind)}</span><span class="chg-body"><b>${esc(c.name)}</b><br><span class="path">${esc(c.path)}</span><div class="chg-diff" hidden></div></span><button type="button" class="linkish" data-diff="${esc(c.path)}" aria-expanded="false">中身を見る</button></li>`).join('')}</ul>` : '';
        }).join('')}
        ${st.ahead ? `<p class="hint">ほかに、まだ送信していない保存済みの変更（コミット）が ${st.ahead} 件あります。一緒に送信します。</p>` : ''}
        ${list.length ? field('変更の説明（コミットメッセージ）', `<input type="text" id="msg" value="${esc(autoMessage(list))}">`, { hint: '自動で作っています。変更してもかまいません。' }) : ''}
        <div class="actions"><button type="button" class="btn btn-primary" id="go">${icon('upload')}GitHub に送信して公開</button></div>
      </section>`}
    <div id="result" style="margin-top:32px"></div>`;
  // 「中身を見る」：項目ごとの前と後を表示する
  $('#chg')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-diff]');
    if (!b) return;
    const box = $('.chg-diff', b.closest('li'));
    const open = b.getAttribute('aria-expanded') === 'true';
    b.setAttribute('aria-expanded', String(!open));
    b.textContent = open ? '中身を見る' : '閉じる';
    box.hidden = open;
    if (open || box.dataset.done) return;
    box.innerHTML = '<p class="hint">読み込んでいます…</p>';
    try {
      box.innerHTML = diffHtml(await api('GET', `/api/diff?path=${encodeURIComponent(b.dataset.diff.split(' -> ').pop())}`));
      box.dataset.done = '1';
    } catch (err) { box.innerHTML = `<p class="hint">読み込めませんでした（${esc((err.errors || []).join(' '))}）</p>`; }
  });
  $('#go')?.addEventListener('click', async () => {
    const btn = $('#go');
    btn.disabled = true;
    btn.innerHTML = `${icon('upload')}送信しています…`;
    try {
      const r = await api('POST', '/api/publish', { message: $('#msg')?.value || 'サイトを更新' });
      $('#result').innerHTML = `<div class="notice" role="status"><h2>送信しました</h2><p>Cloudflare が自動でビルドし、数分でサイトに反映されます。</p></div><details style="margin-top:16px"><summary class="label">実行結果の詳細</summary><pre class="log">${esc(r.log)}</pre></details>`;
      toast('送信しました');
      setTimeout(() => viewPublish(v).then(() => { $('#result').innerHTML = '<div class="notice" role="status"><h2>送信しました</h2><p>Cloudflare が自動でビルドし、数分でサイトに反映されます。</p></div>'; }), 1500);
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = `${icon('upload')}GitHub に送信して公開`;
      $('#result').innerHTML = `${errorBox(err.errors, '送信できませんでした')}${err.log ? `<pre class="log">${esc(err.log)}</pre>` : ''}`;
    }
  });
}

// ---------- スマホで開く ----------
function loadScript(src) {
  return new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = reject; document.head.append(s); });
}
async function showPhoneDialog() {
  const urls = LANINFO.urls;
  openDialog('スマホで開く', urls.length ? `
    <p>スマホを、このパソコンと同じ Wi-Fi につないでから、カメラで QR コードを読み取ってください。一度開けば、次からはブックマークから開けます。</p>
    <div id="qr" style="margin:24px 0;width:240px;height:240px"></div>
    <p class="label">QR コードが読めないときは、このアドレスを入力</p>
    ${urls.map((u) => `<p class="mono" style="overflow-wrap:anywhere;font-size:14px">${esc(u)}</p>`).join('')}
    <p class="hint" style="color:var(--mute);font-size:14px;margin-top:16px">このアドレスには、ほかの人が開けないようにするための鍵が含まれています。人に教えないでください。開けないときは、Windows のファイアウォールで Node.js が「プライベート ネットワーク」で許可されているか確認してください。</p>`
    : '<p>このパソコンのネットワークのアドレスが見つかりません。Wi-Fi につながっているか確認してください。</p>');
  if (!urls.length) return;
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
    new window.QRCode($('#qr'), { text: urls[0], width: 240, height: 240, correctLevel: window.QRCode.CorrectLevel.M });
  } catch { $('#qr').outerHTML = '<p class="hint">QR コードを表示できませんでした（インターネットにつながっていない可能性があります）。下のアドレスを入力してください。</p>'; }
}

// ---------- 起動 ----------
try {
  const mode = await fetch('/api/mode', { headers: { 'x-admin': '1' } }).then((r) => r.json()).catch(() => ({ mode: 'local' }));
  if (mode.mode === 'cloud') {
    try { CLOUD = await import('/cloud.mjs'); }
    catch { throw Object.assign(new Error('cloud'), { errors: ['管理画面の部品を読み込めませんでした。インターネットにつながっているか確認して、開き直してください'] }); }
    document.querySelector('.logo span').textContent = '管理画面（インターネット版）';
  }
  await load();
  try { LANINFO = await api('GET', '/api/lan'); } catch {}
  route();
} catch (err) {
  $('#view').innerHTML = errorBox(err.errors || [String(err)], '管理画面を開けませんでした');
}
