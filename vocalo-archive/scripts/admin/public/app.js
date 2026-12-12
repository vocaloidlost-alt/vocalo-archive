// 管理画面のクライアント。データは server.mjs の /api/* から読み書きする

// ---------- 設定 ----------
const TAG_PRESETS = { 作品の位置づけ: ['デビュー作', 'リメイク元', 'リメイク版', 'カバー'] };
const VOCAL_PRESETS = ['初音ミク', '鏡音リン', '鏡音レン', '巡音ルカ', 'MEIKO', 'KAITO', 'GUMI', 'IA', '結月ゆかり', '重音テト', 'v flower', '可不', '歌愛ユキ', 'Fukase'];
const HOST_PRESETS = ['ニコニコ動画', 'YouTube', 'piapro', 'SoundCloud', 'bilibili', 'X'];
const RELATION_LABEL = { リメイク版: 'この曲のリメイク版', リメイク元: 'この曲のリメイク元', 原曲: 'この曲がカバーした原曲' };

// ---------- 共通 ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDate = (d) => (d ? String(d).replaceAll('-', '.') : '不明');
const ICONS = {
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
};
const icon = (n, size = 20) => `<svg class="icon" style="width:${size}px;height:${size}px" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

async function api(method, path, body, raw) {
  const opts = { method, headers: { 'x-admin': '1' } };
  if (raw) { opts.body = raw; opts.headers['content-type'] = 'application/octet-stream'; }
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['content-type'] = 'application/json'; }
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({ errors: [`サーバーからの応答を読めませんでした（${res.status}）`] }));
  if (!res.ok) throw Object.assign(new Error('api'), { errors: json.errors || ['エラーが発生しました'], log: json.log });
  return json;
}

let D = null;
let dirty = false;
const load = async () => { D = await api('GET', '/api/data'); };
const pById = (id) => D.producers.find((p) => p.id === id);
const sById = (id) => D.songs.find((s) => s.id === id);
const pNames = (ids = []) => ids.map((id) => pById(id)?.data.name ?? id).join('、');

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
function detectUrl(u) {
  let url;
  try { url = new URL(u.trim()); } catch { return null; }
  const h = url.hostname.replace(/^(www|sp|m)\./, '');
  if (/(^|\.)nicovideo\.jp$/.test(h) || h === 'nico.ms') return { host: 'ニコニコ動画', id: url.pathname.match(/((?:sm|nm|so)\d+)/)?.[1] };
  if (h === 'youtube.com' || h === 'music.youtube.com') return { host: 'YouTube', id: url.searchParams.get('v') || url.pathname.match(/\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1] };
  if (h === 'youtu.be') return { host: 'YouTube', id: url.pathname.slice(1) || undefined };
  if (h === 'piapro.jp') return { host: 'piapro', id: url.pathname.match(/\/t\/([\w-]+)/)?.[1] };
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
function multiAdd(box, raw) {
  const vals = raw.split(/[,、，]/).map((s) => s.trim()).filter(Boolean);
  const have = $$('.item', box).map((i) => i.dataset.value);
  for (const v of vals) if (!have.includes(v)) $('input', box).insertAdjacentHTML('beforebegin', multiItem(v));
  $('input', box).value = '';
  markDirty();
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
  if (b) { b.closest('.item').remove(); markDirty(); }
});

const field = (label, inner, { req = false, hint = '' } = {}) =>
  `<label class="field"><span class="label">${esc(label)}${req ? '<span class="req">必須</span>' : ''}</span>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
const text = (name, value, attrs = '') => `<input type="text" name="${name}" value="${esc(value ?? '')}" ${attrs}>`;

function markDirty() { dirty = true; }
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
  else if (view === 'producers') viewProducers(v);
  else if (view === 'producer') viewProducerForm(v, arg ? decodeURIComponent(arg) : null);
  else if (view === 'todo') viewTodo(v);
  else if (view === 'publish') viewPublish(v);
  else viewSongs(v);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

function renderNav(view) {
  const todo = D.songs.filter((s) => missing(s).length).length;
  const cur = { song: 'songs', producer: 'producers' }[view] || view;
  const items = [
    ['songs', '曲', D.songs.length],
    ['producers', 'P', D.producers.length],
    ['todo', '未入力', todo],
    ['publish', '公開', null],
  ];
  $('#nav').innerHTML = items.map(([k, l, n]) => `<a href="#${k}" ${cur === k ? 'aria-current="page"' : ''}>${l}${n !== null ? `<span class="count">${n}</span>` : ''}</a>`).join('');
}

// ---------- 曲の一覧 ----------
function viewSongs(v) {
  v.innerHTML = `
    <div class="page-head">
      <div><h1>曲</h1><p>${D.songs.length}曲を記録しています</p></div>
      <div class="actions"><a class="btn btn-primary" href="#song">${icon('plus')}曲を追加</a></div>
    </div>
    <div class="search-row">${field('絞り込み', '<input type="search" id="q" placeholder="曲名・読み・P名・動画ID">')}</div>
    <table class="list"><thead><tr><th>曲名</th><th>P</th><th>投稿日</th><th>削除日</th><th>状態</th></tr></thead><tbody id="rows"></tbody></table>`;
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const list = [...D.songs]
      .sort((a, b) => String(b.data.addedAt).localeCompare(String(a.data.addedAt)) || a.data.title.localeCompare(b.data.title, 'ja'))
      .filter((s) => !q || [s.id, s.data.title, s.data.reading, s.data.romaji, s.data.originalId, pNames(s.data.producers)].join(' ').toLowerCase().includes(q));
    $('#rows').innerHTML = list.length
      ? list.map((s) => `<tr>
          <td class="t"><a href="#song/${encodeURIComponent(s.id)}">${esc(s.data.title)}</a><span class="sub mono">${esc(s.id)}</span></td>
          <td>${esc(pNames(s.data.producers))}</td>
          <td class="mono">${esc(fmtDate(s.data.posted))}</td>
          <td class="mono">${esc(fmtDate(s.data.deleted))}</td>
          <td>${esc(s.data.status)}</td></tr>`).join('')
      : `<tr><td colspan="5" class="empty">${D.songs.length ? '該当する曲はありません' : 'まだ曲がありません。「曲を追加」から登録してください。'}</td></tr>`;
  };
  $('#q').addEventListener('input', draw);
  draw();
}

// ---------- 曲のフォーム ----------
function producerChoices(selected) {
  return D.producers.length
    ? [...D.producers].sort((a, b) => a.data.reading.localeCompare(b.data.reading, 'ja'))
        .map((p) => `<label class="choice"><input type="checkbox" name="producer" value="${esc(p.id)}" ${selected.includes(p.id) ? 'checked' : ''}><span>${esc(p.data.name)}</span></label>`).join('')
    : '<p class="hint">まだ P が登録されていません。右のボタンから追加してください。</p>';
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
    <label class="field"><span class="label">このアーカイブに登録済みの曲から選ぶ</span>
      <select name="r-song"><option value="">選ばない（外部の曲・未登録の曲）</option>${songOpts.map((s) => `<option value="${esc(s.id)}" ${r.song === s.id ? 'selected' : ''}>${esc(s.data.title)}（${esc(pNames(s.data.producers))}）</option>`).join('')}</select>
    </label>
    <div class="grid2">
      ${field('曲名', text('r-title', r.title), { req: true })}
      ${field('作者', text('r-author', r.author))}
    </div>
    ${field('URL', `<input type="url" name="r-url" value="${esc(r.url ?? '')}" placeholder="https://">`)}
  </div>`;
}

function viewSongForm(v, id) {
  const song = id ? sById(id) : null;
  if (id && !song) { v.innerHTML = `<p>曲「${esc(id)}」が見つかりません。</p><p><a href="#songs">曲の一覧へ</a></p>`; return; }
  const d = song?.data ?? { producers: [], vocals: [], tags: [], related: [], status: '', reason: '不明', addedAt: D.today };
  const body = song ? song.body : '';
  const vocalOpts = [...new Set([...VOCAL_PRESETS, ...D.songs.flatMap((s) => s.data.vocals || [])])];

  v.innerHTML = `
    <div class="page-head">
      <div><a href="#songs" class="linkish">${icon('back')}曲の一覧</a><h1>${song ? esc(d.title) : '曲を追加'}</h1></div>
    </div>
    <div id="errors" hidden></div>
    <div class="notice warn" id="dups" hidden></div>
    <form class="form" id="f" novalidate>
      <fieldset class="fs"><legend>曲名</legend>
        <div class="grid2">
          ${field('曲名', text('title', d.title), { req: true })}
          ${field('読み（ひらがな）', text('reading', d.reading), { req: true, hint: '英語の曲名も、読み方をひらがなで書きます。' })}
        </div>
        <div class="grid2">
          ${field('ローマ字表記', text('romaji', d.romaji), { hint: '日本語の曲名のときだけ。任意です。' })}
          ${field('ID（URLになる部分）', text('id', song?.id ?? '', 'class="mono-in" autocomplete="off" spellcheck="false"'), { req: true, hint: `読みから自動で作ります。半角英小文字・数字・ハイフン。<span id="id-url" class="mono"></span>` })}
        </div>
      </fieldset>

      <fieldset class="fs"><legend>作者と音源</legend>
        <div class="field"><span class="label">P<span class="req">必須</span></span>
          <div class="choices" id="pchoices">${producerChoices(d.producers || [])}</div>
          <div><button type="button" class="linkish" id="add-p">${icon('plus')}新しい P を追加</button></div>
        </div>
        <div class="field"><span class="label">使用音源<span class="req">必須</span></span>
          ${multi('vocals', d.vocals || [], 'vocal-list', '入力して Enter（候補から選べます）')}
          <datalist id="vocal-list">${vocalOpts.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        </div>
      </fieldset>

      <fieldset class="fs"><legend>投稿と削除</legend>
        ${field('元のURL', `<input type="url" name="originalUrl" value="${esc(d.originalUrl ?? '')}" placeholder="https://www.nicovideo.jp/watch/sm00000000">`, { hint: '貼り付けると、投稿先と動画IDを自動で入れます。' })}
        <div class="grid2">
          ${field('投稿先', `${text('host', d.host, 'list="host-list"')}<datalist id="host-list">${HOST_PRESETS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`, { req: true })}
          ${field('元の動画ID', text('originalId', d.originalId, 'class="mono-in"'), { hint: '例: sm00000000。ニコニコのIDだけ入れても、URLを自動で作ります。' })}
        </div>
        <div class="grid2">
          ${field('投稿日', text('posted', d.posted, 'class="mono-in" placeholder="2011-04-02"'), { req: true, hint: '日まで分からなければ 2011-04 や 2011 でも可。' })}
          ${field('削除日', text('deleted', d.deleted, 'class="mono-in" placeholder="2016-09-30"'), { hint: '分からなければ空欄。' })}
        </div>
        <div class="field"><span class="label">状態<span class="req">必須</span></span>
          <div class="choices" role="radiogroup">${D.statuses.map((s) => `<label class="choice"><input type="radio" name="status" value="${esc(s)}" ${d.status === s ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
        </div>
        ${field('削除理由', text('reason', d.reason), { hint: '本人や公式が発表した内容だけを書きます。分からなければ「不明」。' })}
        <div class="grid2">
          ${field('削除理由の出典', text('reasonSource', d.reasonSource, 'placeholder="本人の告知（2016.09.30）"'))}
          ${field('出典のURL', `<input type="url" name="reasonSourceUrl" value="${esc(d.reasonSourceUrl ?? '')}" placeholder="https://">`)}
        </div>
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
          ${d.image ? `<div class="current-file"><img src="${esc(d.image)}" alt=""><label class="choice"><input type="checkbox" name="image-remove"><span>画像を外す</span></label></div>` : ''}
          <input type="file" name="image-file" accept=".jpg,.jpeg,.png,.webp,.gif,.avif,image/*">
          <input type="hidden" name="image" value="${esc(d.image ?? '')}">
        </div>
      </fieldset>

      <fieldset class="fs"><legend>解説と歌詞</legend>
        ${field('解説', `<textarea name="body" class="tall">${esc(body)}</textarea>`, { hint: '空行で段落が分かれます。リンクは [文字](https://...) の形で書けます。' })}
        ${field('歌詞', `<textarea name="lyrics" class="tall">${esc(d.lyrics ?? '')}</textarea>`)}
        ${field('記録した日', text('addedAt', d.addedAt, 'class="mono-in"'), { hint: 'トップの「最近追加された曲」の並び順に使います。' })}
      </fieldset>

      <div class="sticky-actions">
        <div class="left">
          <button type="submit" class="btn btn-primary">${icon('save')}保存</button>
          <button type="button" class="btn" id="preview">${icon('eye')}プレビュー</button>
        </div>
        <div class="right">${song ? `<button type="button" class="btn btn-danger" id="del">${icon('trash')}削除</button>` : ''}</div>
      </div>
    </form>`;

  const f = $('#f');
  const idInput = f.elements.id;
  let idTouched = Boolean(song);
  const takenIds = D.songs.map((s) => s.id);
  const updateIdUrl = () => { $('#id-url').textContent = idInput.value ? ` → /songs/${idInput.value}/` : ''; };
  updateIdUrl();

  f.addEventListener('input', (e) => {
    markDirty();
    const n = e.target.name;
    if (n === 'reading' && !idTouched) { idInput.value = uniqueId(toRomaji(f.elements.reading.value), takenIds, song?.id); updateIdUrl(); }
    if (n === 'id') { idTouched = true; idInput.value = idInput.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); updateIdUrl(); }
    if (n === 'originalUrl') {
      const r = detectUrl(f.elements.originalUrl.value);
      if (r?.host && (!f.elements.host.value || f.elements.host.dataset.auto)) { f.elements.host.value = r.host; f.elements.host.dataset.auto = '1'; }
      if (r?.id && (!f.elements.originalId.value || f.elements.originalId.dataset.auto)) { f.elements.originalId.value = r.id; f.elements.originalId.dataset.auto = '1'; }
    }
    if (n === 'host') delete f.elements.host.dataset.auto;
    if (n === 'originalId') {
      delete f.elements.originalId.dataset.auto;
      const oid = f.elements.originalId.value.trim();
      if (/^(sm|nm|so)\d+$/.test(oid) && !f.elements.originalUrl.value) {
        f.elements.originalUrl.value = `https://www.nicovideo.jp/watch/${oid}`;
        if (!f.elements.host.value) f.elements.host.value = 'ニコニコ動画';
      }
    }
    if (n === 'r-song') {
      const row = e.target.closest('[data-related]');
      const s = sById(e.target.value);
      if (s) { $('[name="r-title"]', row).value = s.data.title; $('[name="r-author"]', row).value = pNames(s.data.producers); }
    }
    if (['title', 'originalId', 'originalUrl', 'producer'].includes(n)) checkDups();
  });
  f.addEventListener('change', (e) => { if (['producer', 'r-song', 'status', 'tag'].includes(e.target.name)) { markDirty(); if (e.target.name === 'producer') checkDups(); } });

  function checkDups() {
    const title = f.elements.title.value.trim().toLowerCase();
    const oid = f.elements.originalId.value.trim();
    const ourl = f.elements.originalUrl.value.trim();
    const ps = $$('[name="producer"]:checked', f).map((i) => i.value);
    const hits = [];
    for (const s of D.songs) {
      if (s.id === song?.id) continue;
      if (oid && s.data.originalId === oid) hits.push(`動画ID「${oid}」が「${s.data.title}」と同じです`);
      else if (ourl && s.data.originalUrl === ourl) hits.push(`元のURLが「${s.data.title}」と同じです`);
      else if (title && s.data.title.trim().toLowerCase() === title && (!ps.length || ps.some((p) => s.data.producers?.includes(p)))) hits.push(`同じ曲名の曲がすでにあります：「${s.data.title}」（${pNames(s.data.producers)}）`);
    }
    const box = $('#dups');
    box.hidden = !hits.length;
    box.innerHTML = hits.length ? `<h2>${icon('alert')}重複していないか確認してください</h2><ul>${hits.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
  }
  checkDups();

  $('#add-rel').addEventListener('click', () => { $('#related').insertAdjacentHTML('beforeend', relatedRow({}, song?.id)); markDirty(); $('#related [data-related]:last-child select').focus(); });
  $('#related').addEventListener('click', (e) => { const b = e.target.closest('[data-remove-row]'); if (b) { b.closest('[data-related]').remove(); markDirty(); } });

  $('#add-p').addEventListener('click', () => quickAddProducer((newId) => {
    const sel = [...$$('[name="producer"]:checked', f).map((i) => i.value), newId];
    $('#pchoices').innerHTML = producerChoices(sel);
    markDirty();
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
      await load();
      toast('削除しました');
      location.hash = '#songs';
    } catch (err) { showErrors($('#errors'), err.errors, '削除できませんでした'); }
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', f);
    btn.disabled = true;
    const data = collectSong(f);
    const newId = f.elements.id.value.trim();
    try {
      const img = f.elements['image-file'].files[0];
      if (img) {
        const ext = '.' + img.name.split('.').pop().toLowerCase();
        const r = await api('POST', `/api/upload/image?id=${encodeURIComponent(newId)}&ext=${encodeURIComponent(ext)}`, undefined, img);
        data.image = r.path;
      }
      const au = f.elements['audio-file']?.files?.[0];
      if (au) {
        toast('音源をアップロードしています…');
        const ext = '.' + au.name.split('.').pop().toLowerCase();
        const r = await api('POST', `/api/upload/audio?id=${encodeURIComponent(newId)}&ext=${encodeURIComponent(ext)}`, undefined, au);
        data.audio = r.key;
      }
      const res = await api('POST', '/api/song', { id: newId, prevId: song?.id ?? null, data, body: f.elements.body.value });
      dirty = false;
      await load();
      toast('保存しました');
      skipGuard = true;
      if (location.hash === `#song/${encodeURIComponent(res.id)}`) route(); else location.hash = `#song/${encodeURIComponent(res.id)}`;
    } catch (err) {
      showErrors($('#errors'), err.errors);
    } finally { btn.disabled = false; }
  });
}

function collectSong(f) {
  const val = (n) => f.elements[n]?.value ?? '';
  const tags = [...$$('[name="tag"]:checked', f).map((i) => i.value), ...multiValues(f, 'newtags')];
  return {
    title: val('title'), reading: val('reading'), romaji: val('romaji'),
    producers: $$('[name="producer"]:checked', f).map((i) => i.value),
    vocals: multiValues(f, 'vocals'),
    originalUrl: val('originalUrl'), host: val('host'), originalId: val('originalId'),
    posted: val('posted'), deleted: val('deleted'),
    status: $('[name="status"]:checked', f)?.value ?? '',
    reason: val('reason'), reasonSource: val('reasonSource'), reasonSourceUrl: val('reasonSourceUrl'),
    tags: [...new Set(tags)],
    related: $$('[data-related]', f).map((row) => ({
      type: $('[name="r-type"]', row).value, song: $('[name="r-song"]', row).value,
      title: $('[name="r-title"]', row).value, author: $('[name="r-author"]', row).value, url: $('[name="r-url"]', row).value,
    })),
    audio: f.elements['audio-remove']?.checked ? '' : val('audio'),
    image: f.elements['image-remove']?.checked ? '' : val('image'),
    lyrics: val('lyrics'), addedAt: val('addedAt'), body: val('body'),
  };
}

// ---------- プレビュー ----------
function mdToHtml(md) {
  return md.trim().split(/\n{2,}/).filter(Boolean).map((p) => {
    const h = esc(p).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\n/g, '<br>');
    return `<p>${h}</p>`;
  }).join('');
}
function previewHtml(d) {
  const ps = pNames(d.producers) || '（P 未選択）';
  const rel = (d.related || []).filter((r) => r.title).map((r) => `<div><dt>${esc(r.type)}</dt><dd>${r.song || r.url ? `<a href="#">${esc(r.title)}</a>` : esc(r.title)}${r.author ? `（${esc(r.author)}）` : ''}</dd></div>`).join('');
  const st = esc(d.status || '（状態 未選択）');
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
  .status{font-weight:700}</style></head><body>
  <section class="wrap hero"><div class="by"><span><a href="#">${esc(ps)}</a></span><span>${esc((d.vocals || []).join('、'))}</span></div>
  <h1 class="title-xl">${esc(d.title || '（曲名）')}</h1><div class="yomi">${esc(d.reading)}${d.romaji ? ` / ${esc(d.romaji)}` : ''}</div></section>
  <section class="wrap cols section-sm"><div class="span-4">
  ${d.image ? `<img class="thumb" src="${esc(d.image)}" alt="">` : ''}
  <div class="dates"><div><div class="label">投稿日</div><div class="big-num">${esc(fmtDate(d.posted))}</div></div>
  <div><div class="label">削除日</div><div class="big-num"><mark>${esc(fmtDate(d.deleted))}</mark></div><span class="status">${st}</span></div></div>
  <dl><div><dt>投稿先</dt><dd>${esc(d.host)}${d.originalId ? ` <span class="mono">${esc(d.originalId)}</span>` : ''}</dd></div>
  <div><dt>削除理由</dt><dd>${esc(d.reason || '不明')}${d.reasonSource ? `<span class="src">出典：${esc(d.reasonSource)}</span>` : ''}</dd></div>
  ${d.tags.length ? `<div><dt>タグ</dt><dd>${d.tags.map(esc).join('、')}</dd></div>` : ''}${rel}
  <div><dt>記録した日</dt><dd class="mono">${esc(fmtDate(d.addedAt))}</dd></div></dl></div>
  <div class="span-8"><div class="box">${d.audio ? `音源：${esc(d.audio)}（サイトではプレイヤーが表示されます）` : '音源は登録されていません'}</div>
  <div class="prose desc">${mdToHtml(d.body || '')}</div>
  ${d.lyrics?.trim() ? `<details open><summary>歌詞</summary><p class="lyr">${esc(d.lyrics.trim())}</p></details>` : ''}
  </div></section></body></html>`;
}

// ---------- P の追加（曲のフォームから） ----------
function quickAddProducer(onAdded) {
  openDialog('新しい P を追加', `
    <div id="qp-errors" hidden></div>
    <form id="qp" class="form" style="gap:24px" novalidate>
      <div class="grid2">${field('名前', text('name', ''), { req: true })}${field('読み（ひらがな）', text('reading', ''), { req: true })}</div>
      ${field('ID（URLになる部分）', text('id', '', 'class="mono-in" autocomplete="off"'), { req: true, hint: '読みから自動で作ります。' })}
      <p class="hint" style="color:var(--mute);font-size:14px">プロフィールやリンクは、あとで「P」の画面から追加できます。</p>
      <div class="actions"><button type="submit" class="btn btn-primary">${icon('plus')}追加</button><button type="button" class="btn" data-close>キャンセル</button></div>
    </form>`);
  const f = $('#qp');
  let touched = false;
  const taken = D.producers.map((p) => p.id);
  f.addEventListener('input', (e) => {
    if (e.target.name === 'reading' && !touched) f.elements.id.value = uniqueId(toRomaji(f.elements.reading.value), taken);
    if (e.target.name === 'id') { touched = true; f.elements.id.value = f.elements.id.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); }
  });
  f.elements.name.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('POST', '/api/producer', { id: f.elements.id.value.trim(), prevId: null, data: { name: f.elements.name.value, reading: f.elements.reading.value, aliases: [], links: [] }, body: 'ここにプロフィールや活動歴を書く。' });
      const keepDirty = dirty;
      await load();
      dirty = keepDirty;
      dlg.close();
      toast('P を追加しました');
      onAdded(res.id);
    } catch (err) { showErrors($('#qp-errors'), err.errors, '追加できませんでした'); }
  });
}

// ---------- P の一覧 ----------
function viewProducers(v) {
  const count = (id) => D.songs.filter((s) => s.data.producers?.includes(id)).length;
  const list = [...D.producers].sort((a, b) => a.data.reading.localeCompare(b.data.reading, 'ja'));
  v.innerHTML = `
    <div class="page-head">
      <div><h1>P</h1><p>${D.producers.length}人を記録しています（読みの五十音順）</p></div>
      <div class="actions"><a class="btn btn-primary" href="#producer">${icon('plus')}P を追加</a></div>
    </div>
    <table class="list"><thead><tr><th>名前</th><th>読み</th><th>曲数</th></tr></thead><tbody>
    ${list.length ? list.map((p) => `<tr><td class="t"><a href="#producer/${encodeURIComponent(p.id)}">${esc(p.data.name)}</a><span class="sub mono">${esc(p.id)}</span></td><td>${esc(p.data.reading)}</td><td class="mono">${count(p.id)}</td></tr>`).join('')
      : '<tr><td colspan="3" class="empty">まだ P がいません。「P を追加」から登録してください。</td></tr>'}
    </tbody></table>`;
}

// ---------- P のフォーム ----------
const linkRow = (l = {}) => `<div class="row-card" data-link><div class="row-top"><div class="grid2" style="flex:1">
  ${field('ラベル', text('l-label', l.label, 'placeholder="X、YouTube、ニコニコ など"'))}
  ${field('URL', `<input type="url" name="l-url" value="${esc(l.url ?? '')}" placeholder="https://">`)}
  </div><button type="button" class="icon-btn" data-remove-row aria-label="このリンクを外す">${icon('trash')}</button></div></div>`;

function viewProducerForm(v, id) {
  const p = id ? pById(id) : null;
  if (id && !p) { v.innerHTML = `<p>P「${esc(id)}」が見つかりません。</p><p><a href="#producers">P の一覧へ</a></p>`; return; }
  const d = p?.data ?? { aliases: [], links: [] };
  const songs = p ? D.songs.filter((s) => s.data.producers?.includes(p.id)) : [];
  v.innerHTML = `
    <div class="page-head"><div><a href="#producers" class="linkish">${icon('back')}P の一覧</a><h1>${p ? esc(d.name) : 'P を追加'}</h1></div></div>
    <div id="errors" hidden></div>
    <form class="form" id="f" novalidate>
      <fieldset class="fs"><legend>名前</legend>
        <div class="grid2">${field('名前', text('name', d.name), { req: true })}${field('読み（ひらがな）', text('reading', d.reading), { req: true, hint: 'P の一覧の並び順に使います。' })}</div>
        ${field('ID（URLになる部分）', text('id', p?.id ?? '', 'class="mono-in" autocomplete="off" spellcheck="false"'), { req: true, hint: p && songs.length ? `変更すると、この P の曲 ${songs.length}曲の指定も自動で書き換えます。` : '読みから自動で作ります。' })}
        <div class="field"><span class="label">別名</span>${multi('aliases', d.aliases || [], '', '入力して Enter')}</div>
      </fieldset>
      <fieldset class="fs"><legend>リンク</legend>
        <div class="rows" id="links">${(d.links || []).map(linkRow).join('')}</div>
        <div><button type="button" class="btn btn-sm" id="add-link">${icon('plus', 16)}リンクを追加</button></div>
      </fieldset>
      <fieldset class="fs"><legend>プロフィール</legend>
        ${field('プロフィール', `<textarea name="body" class="tall">${esc(p?.body ?? '')}</textarea>`, { hint: '空行で段落が分かれます。' })}
      </fieldset>
      ${p ? `<fieldset class="fs"><legend>この P の曲（${songs.length}曲）</legend>${songs.length ? `<ul>${songs.map((s) => `<li><a href="#song/${encodeURIComponent(s.id)}">${esc(s.data.title)}</a></li>`).join('')}</ul>` : '<p class="empty">まだ曲がありません。</p>'}</fieldset>` : ''}
      <div class="sticky-actions">
        <div class="left"><button type="submit" class="btn btn-primary">${icon('save')}保存</button></div>
        <div class="right">${p ? `<button type="button" class="btn btn-danger" id="del" ${songs.length ? 'disabled aria-describedby="del-note"' : ''}>${icon('trash')}削除</button>` : ''}</div>
      </div>
      ${p && songs.length ? '<p class="hint" id="del-note" style="color:var(--mute);font-size:14px;margin-top:-32px">曲が登録されている P は削除できません。先に曲を削除するか、別の P に付け替えてください。</p>' : ''}
    </form>`;
  const f = $('#f');
  let touched = Boolean(p);
  const taken = D.producers.map((x) => x.id);
  f.addEventListener('input', (e) => {
    markDirty();
    if (e.target.name === 'reading' && !touched) f.elements.id.value = uniqueId(toRomaji(f.elements.reading.value), taken, p?.id);
    if (e.target.name === 'id') { touched = true; f.elements.id.value = f.elements.id.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); }
  });
  $('#add-link').addEventListener('click', () => { $('#links').insertAdjacentHTML('beforeend', linkRow()); markDirty(); });
  $('#links').addEventListener('click', (e) => { const b = e.target.closest('[data-remove-row]'); if (b) { b.closest('[data-link]').remove(); markDirty(); } });
  $('#del')?.addEventListener('click', async () => {
    if (!(await confirmDialog('P を削除', `「${esc(d.name)}」を削除します。`, '削除する', true))) return;
    try { await api('DELETE', `/api/producer/${encodeURIComponent(p.id)}`); dirty = false; await load(); toast('削除しました'); location.hash = '#producers'; }
    catch (err) { showErrors($('#errors'), err.errors, '削除できませんでした'); }
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: f.elements.name.value, reading: f.elements.reading.value, aliases: multiValues(f, 'aliases'),
      links: $$('[data-link]', f).map((r) => ({ label: $('[name="l-label"]', r).value, url: $('[name="l-url"]', r).value })),
    };
    try {
      const res = await api('POST', '/api/producer', { id: f.elements.id.value.trim(), prevId: p?.id ?? null, data, body: f.elements.body.value });
      dirty = false; await load(); toast('保存しました'); skipGuard = true;
      if (location.hash === `#producer/${encodeURIComponent(res.id)}`) route(); else location.hash = `#producer/${encodeURIComponent(res.id)}`;
    } catch (err) { showErrors($('#errors'), err.errors); }
  });
}

// ---------- 未入力の一覧 ----------
const CHECKS = [
  ['解説', (s) => !s.body.trim() || s.body.includes('ここに解説')],
  ['歌詞', (s) => !s.data.lyrics?.trim()],
  ['削除日', (s) => !s.data.deleted],
  ['削除理由', (s) => !s.data.reason || s.data.reason === '不明'],
  ['出典', (s) => s.data.reason && s.data.reason !== '不明' && !s.data.reasonSource],
  ['音源', (s) => !s.data.audio],
  ['画像', (s) => !s.data.image],
];
const missing = (s) => CHECKS.filter(([, fn]) => fn(s)).map(([l]) => l);

function viewTodo(v) {
  let only = '';
  const draw = () => {
    const rows = D.songs.map((s) => ({ s, m: missing(s) })).filter((r) => r.m.length && (!only || r.m.includes(only)));
    v.innerHTML = `
      <div class="page-head"><div><h1>未入力</h1><p>情報が足りない曲の一覧です。少しずつ埋めていくときの目印にしてください。</p></div></div>
      <div class="choices" role="group" aria-label="項目で絞り込み" style="margin-bottom:24px">
        <button type="button" class="btn btn-sm" data-only="" aria-pressed="${!only}">すべて</button>
        ${CHECKS.map(([l]) => `<button type="button" class="btn btn-sm" data-only="${l}" aria-pressed="${only === l}">${l}なし（${D.songs.filter((s) => missing(s).includes(l)).length}）</button>`).join('')}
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
  if (m) return { kind, what: 'P', name: pById(m[1])?.data.name ?? m[1], path };
  if (/public\/images\//.test(path)) return { kind, what: '画像', name: path.split('/').pop(), path };
  return { kind, what: 'ファイル', name: path.split('/').pop(), path };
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
    <div class="page-head"><div><h1>公開</h1><p>変更を GitHub に送信すると、数分でサイトに反映されます。</p></div></div>
    ${nothing ? '<p>公開していない変更はありません。</p>' : `
      <section class="fs" style="gap:16px">
        <h2 class="title-l">公開される変更（${list.length}件）</h2>
        ${list.length ? `<ul class="changes">${list.map((c) => `<li><span class="kind">${esc(c.kind)}</span><span><b>${esc(c.what)}</b>：${esc(c.name)}<br><span class="path">${esc(c.path)}</span></span></li>`).join('')}</ul>` : ''}
        ${st.ahead ? `<p class="hint">ほかに、まだ送信していない保存済みの変更（コミット）が ${st.ahead} 件あります。一緒に送信します。</p>` : ''}
        ${list.length ? field('変更の説明（コミットメッセージ）', `<input type="text" id="msg" value="${esc(autoMessage(list))}">`, { hint: '自動で作っています。変更してもかまいません。' }) : ''}
        <div class="actions"><button type="button" class="btn btn-primary" id="go">${icon('upload')}GitHub に送信して公開</button></div>
      </section>`}
    <div id="result" style="margin-top:32px"></div>`;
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

// ---------- 起動 ----------
try {
  await load();
  route();
} catch (err) {
  $('#view').innerHTML = errorBox(err.errors || [String(err)], '管理画面を開けませんでした');
}
