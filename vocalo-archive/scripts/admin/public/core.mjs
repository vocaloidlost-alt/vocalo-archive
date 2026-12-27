// 管理画面の中身（曲・ボカロPの読み書き、入力のチェック、VocaDB の読み込み）。
// パソコン版（server.mjs）と、インターネット版（ブラウザで動く）の両方から使う。
// ファイルの読み書きはすべて store を通す。store は次の関数を持つ：
//   list(dir) → ファイル名の配列 / read(path) → 文字列 / write(path, 文字列か Uint8Array)
//   remove(path) / exists(path) / rename(from, to)
// path はプロジェクトのフォルダからの相対パス（例: src/content/songs/xxx.md）
// ---- 更新ファイルの取り込み（管理画面から zip で入れる）で、書き換えてよいファイルか ----
// 曲・ボカロPのデータ、秘密の設定、作業用のフォルダは取り込まない
const UPDATE_DENY = /^(src\/content\/|node_modules\/|\.git\/|dist\/|\.wrangler\/|\.astro\/|__MACOSX\/)|(^|\/)(\.env[^/]*|\.dev\.vars|\.DS_Store|Thumbs\.db)$/;
export const updatePathOk = (p) => typeof p === 'string' && p.length > 0 && p.length < 300 && !p.startsWith('/') && !p.includes('\\') && !p.split('/').some((x) => x === '..' || x === '.' || x === '') && !UPDATE_DENY.test(p);

export function createCore({ YAML, constantsSrc, store, fetchFn = globalThis.fetch.bind(globalThis), r2 = false, audioBase = '', vocadbApi = 'https://vocadb.net', mode = 'local' }) {
  const SONGS_DIR = 'src/content/songs';
  const PRODUCERS_DIR = 'src/content/producers';
  const IMG_DIR = 'public/images/songs';
  const PICON_DIR = 'public/images/producers';
  const extOf = (p) => { const m = String(p).match(/\.[^./]+$/); return m ? m[0] : ''; };

  // ---- 定数はサイトと同じものを src/lib/constants.ts から読む ----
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
  // 本番のサイトのアドレス。constants.ts に SITE_URL があればそちらを使う
  const SITE_URL = ((constantsSrc.match(/SITE_URL\s*=\s*'([^']*)'/) || [])[1] || 'https://vocaloidlost-wiki.vocaloidlost.workers.dev').replace(/\/$/, '');

  const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
  const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
  const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
  const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

  // ---- 動画時間（"4:05" / "1:02:30"）----
  const secToDuration = (sec) => {
    const n = Math.round(Number(sec));
    if (!Number.isFinite(n) || n <= 0) return '';
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  // 入力を整える。全角数字・全角コロン・「4分5秒」も受け付ける。形が正しくなければ ''
  const fmtDuration = (raw) => {
    const t = String(raw ?? '').normalize('NFKC').replace(/\s/g, '');
    let m = t.match(/^(?:(\d+)時間)?(?:(\d+)分)?(?:(\d+)秒)?$/);
    if (m && (m[1] || m[2] || m[3])) return secToDuration((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0));
    m = t.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})$/);
    if (!m || +m[3] > 59 || (m[1] && +m[2] > 59)) return '';
    return secToDuration((+m[1] || 0) * 3600 + +m[2] * 60 + +m[3]);
  };

  // ---- Markdown（YAML の前書き＋本文）の読み書き ----
  function parseMd(text) {
    const m = text.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) return { data: {}, body: text };
    return { data: YAML.parse(m[1]) ?? {}, body: m[2].replace(/^\r?\n/, '').replace(/\s+$/, '') };
  }

  function writeMd(path, data, body) {
    const doc = new YAML.Document(data);
    const ly = doc.get('lyrics', true);
    if (ly && typeof ly === 'object') ly.type = 'BLOCK_LITERAL';
    const fm = doc.toString({ lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });
    store.write(path, `---\n${fm}---\n\n${(body || '').trim()}\n`);
  }

  const listIds = (dir) => store.list(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const str = (v) => (v === undefined || v === null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));

  function loadSongs() {
    return listIds(SONGS_DIR).map((id) => {
      const { data, body } = parseMd(store.read(`${SONGS_DIR}/${id}.md`));
      for (const k of ['posted', 'deleted', 'addedAt', 'publishedAt', 'duration']) if (data[k] !== undefined) data[k] = str(data[k]);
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
      const { data, body } = parseMd(store.read(`${PRODUCERS_DIR}/${id}.md`));
      for (const k of ['activeFrom', 'activeTo']) if (data[k] !== undefined) data[k] = str(data[k]);
      if (data.activity === '更新停止（告知なし）') data.activity = '更新停止';
      if (Array.isArray(data.links)) for (const l of data.links) if (l && l.kind === '関連情報') l.kind = '関連リンク';
      if (!ACTIVITIES.includes(data.activity)) data.activity = '不明';
      return { id, data, body };
    });
  }

  // ---- 入力の整形と検証 ----
  const clean = (v) => (typeof v === 'string' ? v.trim() : v);
  // 表記を揃える（曲名・解説・歌詞には使わない）：全角の英数字→半角、「～」→「〜」、空白をまとめて前後を消す
  const tidy = (v) => (typeof v === 'string' ? v.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/～/g, '〜').replace(/[ \u3000\t]+/g, ' ').trim() : v);
  const PRESETS = {
    vocals: readList('VOCAL_PRESETS'), hosts: readList('HOST_PRESETS'), sources: readList('SOURCE_PRESETS'),
    links: readList('LINK_LABEL_PRESETS'), events: readList('EVENT_PRESETS'), songStatus: readList('SONG_STATUS_PRESETS'),
  };
  const VOCAL_FIX = new Map(readList('VOCAL_ALIASES').map((x) => x.split('=')).filter((x) => x.length === 2).map(([a, b]) => [tidy(a).toLowerCase(), tidy(b)]));
  const fixVocal = (v) => VOCAL_FIX.get(tidy(v).toLowerCase()) || tidy(v);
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
    opt('reading');
    if (s('romaji')) d.romaji = tidy(s('romaji'));
    d.producers = arr('producers');
    if (!d.producers.length) e.push('ボカロP を1人以上選んでください');
    for (const p of d.producers) if (!producerIds.includes(p)) e.push(`ボカロP「${p}」が見つかりません`);
    const vocals = [...new Set(arr('vocals').map(fixVocal))]; if (vocals.length) d.vocals = vocals;
    if (s('posted')) { d.posted = s('posted'); if (!DATE_RE.test(d.posted)) e.push('投稿日は YYYY-MM-DD（または YYYY-MM / YYYY）で入力してください'); }
    if (s('deleted')) { d.deleted = s('deleted'); if (!DATE_RE.test(d.deleted)) e.push('削除日の形式が正しくありません'); }
    if (s('duration')) { const du = fmtDuration(s('duration')); if (du) d.duration = du; else e.push('動画時間は 4:05 や 1:02:30 の形で入力してください'); }
    d.status = s('status'); if (!STATUSES.includes(d.status)) e.push('発掘状況を選んでください');
    const posts = (Array.isArray(input.posts) ? input.posts : [])
      .map((p) => { const o = { host: tidy(p.host ?? '') }; if (clean(p.id)) o.id = tidy(p.id); if (clean(p.url)) o.url = clean(p.url); o.state = POST_STATES.includes(p.state) ? p.state : '削除済み'; return o; })
      .filter((p) => p.host || p.id || p.url);
    for (const p of posts) { if (!p.host) e.push('投稿先の名前（ニコニコ動画など）を入力してください'); if (p.url && !isUrl(p.url)) e.push(`投稿先「${p.host}」のURLの形式が正しくありません`); }
    if (posts.length) d.posts = posts;

    const sources = (Array.isArray(input.sources) ? input.sources : [])
      .map((x) => { const o = { label: tidy(x.label ?? '') }; if (clean(x.url)) o.url = clean(x.url); return o; })
      .filter((x) => x.label || x.url);
    for (const x of sources) { if (!x.label) e.push('発掘元の説明を入力してください'); if (x.url && !isUrl(x.url)) e.push(`発掘元「${x.label}」のURLの形式が正しくありません`); }
    if (sources.length) d.sources = sources;
    const videos = (Array.isArray(input.videos) ? input.videos : [])
      .map((x) => { const o = {}; if (clean(x.label)) o.label = tidy(x.label); o.url = clean(x.url ?? ''); return o; })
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
    const tags = new Set(arr('tags').map(tidy));
    for (const r of related) tags.add({ リメイク版: 'リメイク元', リメイク元: 'リメイク版', 原曲: 'カバー' }[r.type]);
    tags.delete(undefined);
    if (tags.size) d.tags = [...tags];
    if (related.length) d.related = related;

    const links = (Array.isArray(input.links) ? input.links : [])
      .map((l) => ({ label: tidy(l.label ?? ''), url: clean(l.url ?? '') }))
      .filter((l) => l.label || l.url);
    for (const l of links) { if (!l.label) e.push('関連リンクのラベルを入力してください'); if (!isUrl(l.url)) e.push(`関連リンク「${l.label}」のURLの形式が正しくありません`); }
    if (links.length) d.links = links;

    // 曲名の別表記（英題・略称など）
    const alt = [...new Set(arr('altTitles'))].filter((x) => x !== d.title);
    if (alt.length) d.altTitles = alt;
    // クレジット（作詞・作曲など）
    const credits = (Array.isArray(input.credits) ? input.credits : [])
      .map((c) => ({ role: tidy(c.role ?? ''), name: clean(c.name ?? '') }))
      .filter((c) => c.role || c.name);
    for (const c of credits) {
      if (!c.role) e.push(`クレジット「${c.name}」の役割（作詞・作曲など）を入力してください`);
      if (!c.name) e.push(`クレジット（${c.role}）の名前を入力してください`);
    }
    if (credits.length) d.credits = credits;
    // 収録アルバム・頒布物
    const albums = (Array.isArray(input.albums) ? input.albums : [])
      .map((a) => { const o = { title: clean(a.title ?? '') }; if (clean(a.release)) o.release = tidy(a.release); if (clean(a.url)) o.url = clean(a.url); return o; })
      .filter((a) => a.title || a.release || a.url);
    for (const a of albums) {
      if (!a.title) e.push('収録アルバム・頒布物の名前を入力してください');
      if (a.url && !isUrl(a.url)) e.push(`収録アルバム「${a.title}」のURLの形式が正しくありません`);
    }
    if (albums.length) d.albums = albums;

    opt('audio'); opt('image');
    if (d.image && input.imageRatio === '4:3') d.imageRatio = '4:3';
    if (String(input.vocadb ?? '').trim()) {
      const v = Number(String(input.vocadb).trim());
      if (Number.isInteger(v) && v > 0) d.vocadb = v; else e.push('VocaDB の曲 ID が正しくありません');
    }
    // 並び番号（そのボカロPの曲の中での順番。管理画面だけで使う）
    if (s('order')) {
      const o = Number(s('order').normalize('NFKC'));
      if (Number.isInteger(o) && o > 0) d.order = o; else e.push('並び番号は1以上の数字で入力してください');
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
        const o = { label: tidy(l.label ?? ''), url: clean(l.url ?? '') };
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
    // ---- プロフィール（欄ごとに分けた形） ----
    // 主な活動の場（複数）
    const platforms = [...new Set((Array.isArray(input.platforms) ? input.platforms : []).map(tidy).filter(Boolean))];
    if (platforms.length) d.platforms = platforms;
    // 活動歴：並べた順のまま保存する。kind が debut / last の行は「曲名」から文を作る
    const events = (Array.isArray(input.events) ? input.events : []).map((x) => {
      const o = {};
      const date = tidy(x.date ?? '');
      if (date) o.date = date;
      if (x.kind === 'debut' || x.kind === 'last') { o.kind = x.kind; const song = clean(x.song ?? ''); if (song) o.song = song; }
      else { const t = tidy(x.text ?? ''); if (t) o.text = t; }
      return o;
    }).filter((x) => (x.kind ? x.date || x.song : x.date || x.text));
    for (const x of events) {
      const what = x.kind === 'debut' ? 'デビュー' : x.kind === 'last' ? '最後の楽曲' : `「${x.text || ''}」`;
      if (x.date && !DATE_RE.test(x.date)) e.push(`活動歴（${what}）の日付は YYYY・YYYY-MM・YYYY-MM-DD のどれかで入力してください`);
      if (!x.kind && !x.text) e.push(`活動歴の ${x.date} の出来事を入力してください`);
    }
    if (events.length) d.events = events;
    // 楽曲状況（定型文から選ぶ＋一言）
    const songStatus = [...new Set((Array.isArray(input.songStatus) ? input.songStatus : []).map(clean).filter(Boolean))];
    if (songStatus.length) d.songStatus = songStatus;
    if (tidy(input.songStatusNote ?? '')) d.songStatusNote = tidy(input.songStatusNote);
    // 欄ごとに分けた形で保存したことの印（本文は「補足」として扱う）
    if (input.profile) d.profile = 2;
    return { data: d, errors: e };
  }

  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ---- 曲・P の保存と削除 ----
  // 曲のファイル名（ID）：ページを公開した曲は「ボカロPのID-番号」、ページのない曲は「ボカロPのID-draft-連番」（URL には出ない）
  // 曲名だけ登録した曲の ID。今ある番号のいちばん大きいものの次にする（あとから追加した曲ほど番号が大きく、追加した順に並ぶ）
  function draftId(pid, taken) {
    const re = new RegExp(`^${pid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-draft-(\\d+)$`);
    const max = Math.max(0, ...taken.map((x) => Number(x.match(re)?.[1] || 0)));
    return `${pid}-draft-${max + 1}`;
  }

  /** 曲のファイル名を変え、画像のファイル名とほかの曲からのリンクも合わせる */
  function renameSong(songs, prevId, id, d) {
    if (d.image?.startsWith(`/images/songs/${prevId}.`)) {
      const ext = extOf(d.image);
      const from = `${IMG_DIR}/${prevId}${ext}`;
      if (store.exists(from)) { store.rename(from, `${IMG_DIR}/${id}${ext}`); d.image = `/images/songs/${id}${ext}`; }
    }
    if (store.exists(`${SONGS_DIR}/${prevId}.md`)) store.remove(`${SONGS_DIR}/${prevId}.md`);
    for (const s of songs) {
      if (s.id === prevId || !Array.isArray(s.data.related)) continue;
      let changed = false;
      for (const r of s.data.related) if (r.song === prevId) { r.song = id; changed = true; }
      if (changed) writeMd(`${SONGS_DIR}/${s.id}.md`, s.data, s.body);
    }
  }

  // ---- 並び番号 ----
  // そのボカロP（1人目）の曲のうち並び番号のある曲を番号順に並べ、self を want 番目に入れて 1, 2, 3… と振り直す。
  // 同じ番号の曲があれば、その曲から後ろが1つずつ下がる。self が null なら詰めるだけ（削除・付け替えのあと）
  function reorder(pid, selfId, want) {
    if (!pid) return;
    const all = loadSongs();
    const list = all.filter((x) => x.data.producers?.[0] === pid && x.id !== selfId && Number.isInteger(x.data.order))
      .sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
    if (selfId && Number.isInteger(want)) {
      const self = all.find((x) => x.id === selfId);
      if (self) list.splice(Math.min(Math.max(want, 1) - 1, list.length), 0, self);
    }
    list.forEach((x, i) => {
      if (x.data.order === i + 1) return;
      x.data.order = i + 1;
      writeMd(`${SONGS_DIR}/${x.id}.md`, x.data, x.body);
    });
  }
  const lastOrder = (pid) => Math.max(0, ...loadSongs().filter((x) => x.data.producers?.[0] === pid).map((x) => (Number.isInteger(x.data.order) ? x.data.order : 0)));

  /** 並び番号をまとめて振り直す。ids の順に 1, 2, 3…。ids にないそのボカロPの曲は、その後ろに今の並びのまま続ける */
  function setOrder({ producer, ids } = {}) {
    if (!listIds(PRODUCERS_DIR).includes(producer)) return { status: 404, errors: ['ボカロP が見つかりません'] };
    const mine = loadSongs().filter((x) => x.data.producers?.[0] === producer);
    const want = (Array.isArray(ids) ? ids : []).map((id) => mine.find((x) => x.id === id)).filter(Boolean);
    const seen = new Set(want.map((x) => x.id));
    const rest = mine.filter((x) => !seen.has(x.id)).sort((a, b) => (a.data.order ?? Infinity) - (b.data.order ?? Infinity));
    let changed = 0;
    [...want, ...rest].forEach((x, i) => {
      if (x.data.order === i + 1) return;
      x.data.order = i + 1;
      writeMd(`${SONGS_DIR}/${x.id}.md`, x.data, x.body);
      changed++;
    });
    return { status: 200, changed };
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

    // 並び番号：新しい曲で空欄なら最後に足す。番号があれば、その位置に入れて後ろの曲を下げる
    const oldP = prev?.data.producers?.[0];
    const want = d.order ?? (!prev ? lastOrder(p0) + 1 : undefined);
    if (prevId && prevId !== id) renameSong(songs, prevId, id, d);
    writeMd(`${SONGS_DIR}/${id}.md`, d, body);
    if (want !== undefined) reorder(p0, id, want);
    if (oldP && oldP !== p0) reorder(oldP, null);
    return { status: 200, id };
  }

  function deleteSong(id) {
    if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
    const file = `${SONGS_DIR}/${id}.md`;
    if (!store.exists(file)) return { status: 404, errors: ['曲が見つかりません'] };
    const { data } = parseMd(store.read(file));
    store.remove(file);
    if (Number.isInteger(data.order)) reorder(data.producers?.[0], null); // 後ろの曲の番号を詰める
    if (typeof data.image === 'string' && data.image.startsWith('/images/songs/')) {
      const img = `public${data.image}`;
      if (store.exists(img)) store.remove(img);
    }
    // ほかの曲からのリンクを外す（曲名は残す）
    for (const s of loadSongs()) {
      if (!Array.isArray(s.data.related)) continue;
      let changed = false;
      for (const r of s.data.related) if (r.song === id) { delete r.song; changed = true; }
      if (changed) writeMd(`${SONGS_DIR}/${s.id}.md`, s.data, s.body);
    }
    return { status: 200 };
  }

  /** ボカロP のページから曲名だけをまとめて登録する */
  function addStubs({ producer, titles }) {
    if (!listIds(PRODUCERS_DIR).includes(producer)) return { status: 404, errors: ['ボカロP が見つかりません'] };
    // 曲名だけ、または { title, reading, romaji }（読みは管理画面が自動で付ける）
    const list = (Array.isArray(titles) ? titles : [])
      .map((t) => (typeof t === 'string' ? { title: t } : t || {}))
      .map((t) => ({ title: clean(t.title), reading: clean(t.reading), romaji: clean(t.romaji) }))
      .filter((t) => t.title);
    if (!list.length) return { status: 400, errors: ['曲名を1行に1曲ずつ入力してください'] };
    const taken = listIds(SONGS_DIR);
    const ids = [];
    let order = lastOrder(producer); // 並び番号は今の最後の続きから、上から順に
    for (const { title, reading, romaji } of list) {
      const id = draftId(producer, taken);
      taken.push(id);
      writeMd(`${SONGS_DIR}/${id}.md`, { title, ...(reading ? { reading } : {}), ...(romaji ? { romaji } : {}), page: false, producers: [producer], status: '未発掘', order: ++order, addedAt: today() }, '');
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
        const ext = extOf(d.icon);
        const from = `${PICON_DIR}/${prevId}${ext}`;
        if (store.exists(from)) { store.rename(from, `${PICON_DIR}/${id}${ext}`); d.icon = `/images/producers/${id}${ext}`; }
      }
      store.remove(`${PRODUCERS_DIR}/${prevId}.md`);
      // 曲側の指定を書き換え、ページのある曲はファイル名（URL）も新しい ID に合わせる
      let songs = loadSongs();
      for (const s of songs) {
        if (!Array.isArray(s.data.producers) || !s.data.producers.includes(prevId)) continue;
        s.data.producers = s.data.producers.map((p) => (p === prevId ? id : p));
        writeMd(`${SONGS_DIR}/${s.id}.md`, s.data, s.body);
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
          writeMd(`${SONGS_DIR}/${next}.md`, s.data, s.body);
        }
      }
    }
    writeMd(`${PRODUCERS_DIR}/${id}.md`, d, body);
    return { status: 200, id };
  }

  function deleteProducer(id) {
    if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
    const file = `${PRODUCERS_DIR}/${id}.md`;
    if (!store.exists(file)) return { status: 404, errors: ['ボカロP が見つかりません'] };
    const used = loadSongs().filter((s) => (s.data.producers || []).includes(id));
    if (used.length) return { status: 409, errors: [`このボカロP の曲が ${used.length} 曲あるため削除できません（${used.slice(0, 5).map((s) => s.data.title).join('、')}${used.length > 5 ? ' ほか' : ''}）。先に曲を削除するか、別のボカロP に付け替えてください`] };
    const { data } = parseMd(store.read(file));
    store.remove(file);
    if (typeof data.icon === 'string' && data.icon.startsWith('/images/producers/')) {
      const img = `public${data.icon}`;
      if (store.exists(img)) store.remove(img);
    }
    return { status: 200 };
  }

  // ---- 画像 ----
  function uploadImage(id, ext, bytes) {
    if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
    if (!IMAGE_EXT.includes(ext)) return { status: 400, errors: [`画像は ${IMAGE_EXT.join(' ')} のどれかにしてください`] };
    for (const e of IMAGE_EXT) { const f = `${IMG_DIR}/${id}${e}`; if (store.exists(f)) store.remove(f); }
    store.write(`${IMG_DIR}/${id}${ext}`, bytes);
    return { status: 200, path: `/images/songs/${id}${ext}` };
  }
  function uploadProducerIcon(id, ext, bytes) {
    if (!ID_RE.test(id)) return { status: 400, errors: ['ボカロP の ID を先に入力してください（半角英小文字・数字・ハイフン）'] };
    if (!IMAGE_EXT.includes(ext)) return { status: 400, errors: [`画像は ${IMAGE_EXT.join(' ')} のどれかにしてください`] };
    for (const e of IMAGE_EXT) { const f = `${PICON_DIR}/${id}${e}`; if (store.exists(f)) store.remove(f); }
    store.write(`${PICON_DIR}/${id}${ext}`, bytes);
    return { status: 200, path: `/images/producers/${id}${ext}` };
  }
  function checkAudio(id, ext) {
    if (!ID_RE.test(id)) return { status: 400, errors: ['ID が正しくありません'] };
    if (!AUDIO_TYPES[ext]) return { status: 400, errors: [`音源は ${Object.keys(AUDIO_TYPES).join(' ')} のどれかにしてください`] };
    return null;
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
    const r = await fetchFn(`${vocadbApi}/api/songs/${id}?fields=${fields}&lang=Default`, { headers: { accept: 'application/json' } });
    if (r.status === 404) throw Object.assign(new Error('notfound'), { status: 404 });
    if (!r.ok) throw new Error(`VocaDB ${r.status}`);
    return r.json();
  }
  // 名前は VocaDB に登録されている元の表記（KAITO・syudou など）のまま。日本語の別名（カイト等）には変えない
  const artistName = (a) => a.artist?.defaultName || a.artist?.name || a.name || '';
  // ---- VocaDB のボカロPの曲一覧（ボカロPの画面の「VocaDB から曲を取り込む」用） ----
  async function vocadbArtistSongs(rawUrl) {
    const raw = String(rawUrl || '').trim();
    let id = /^\d+$/.test(raw) ? Number(raw) : null;
    if (!id) {
      try {
        const u = new URL(raw);
        const m = /(^|\.)vocadb\.net$/.test(u.hostname) && u.pathname.match(/\/(?:Ar|Artist\/Details)\/(\d+)/i);
        if (m) id = Number(m[1]);
      } catch {}
    }
    if (!id) return { status: 400, errors: ['VocaDB のボカロPのURL（https://vocadb.net/Ar/12345 の形）を入れてください'] };
    const get = async (path) => {
      const r = await fetchFn(`${vocadbApi}${path}`, { headers: { accept: 'application/json' } });
      if (r.status === 404) throw Object.assign(new Error('notfound'), { status: 404 });
      if (!r.ok) throw new Error(`VocaDB ${r.status}`);
      return r.json();
    };
    try {
      const artist = await get(`/api/artists/${id}?lang=Default`);
      const songs = [];
      for (let start = 0; start < 3000; start += 100) {
        const page = await get(`/api/songs?artistId[]=${id}&artistParticipationStatus=OnlyMainAlbums&maxResults=100&start=${start}&getTotalCount=true&sort=PublishDate&fields=PVs,Names&lang=Default`);
        for (const s of page.items || []) {
          const jp = (s.names || []).find((n) => n.language === 'Japanese')?.value;
          const pvs = (s.pvs || []).filter((p) => p.pvType === 'Original');
          songs.push({
            vocadb: s.id, title: s.defaultName || s.name || jp || '', type: s.songType || '', posted: String(s.publishDate || '').slice(0, 10),
            maybeDeleted: pvs.length > 0 && pvs.every((p) => p.disabled),
            // 登録済みかを調べるための、ほかの表記（日本語名・ローマ字など）
            names: [...new Set((s.names || []).map((n) => n.value).filter(Boolean))],
          });
        }
        if (start + 100 >= (page.totalCount ?? 0) || !(page.items || []).length) break;
      }
      songs.sort((a, b) => (a.posted || '9999').localeCompare(b.posted || '9999'));
      return { status: 200, artist: artist.defaultName || artist.name || '', songs: songs.filter((s) => s.title) };
    } catch (err) {
      if (err.status === 404) return { status: 404, errors: [`VocaDB にボカロP ${id} が見つかりません`] };
      return { status: 502, errors: ['VocaDB に接続できませんでした。インターネットにつながっているか確認してください'] };
    }
  }
  async function vocadbSong(rawUrl) {
    const id = vocadbIdFrom(rawUrl);
    if (!id) return { status: 400, errors: ['VocaDB の曲のURL（https://vocadb.net/S/12345 の形）を入れてください'] };
    let s;
    try { s = await vocadbGet(id, 'Artists,Names,PVs,Lyrics'); }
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
    // クレジット（歌った音源とレーベルなどは除く）
    const ROLE_JA = { Lyricist: '作詞', Composer: '作曲', Arranger: '編曲', VoiceManipulator: '調声', Illustrator: 'イラスト', Animator: '動画', Mixer: 'ミックス', Mastering: 'マスタリング', Instrumentalist: '演奏', Chorus: 'コーラス', Encoder: 'エンコード', Other: 'その他' };
    const ROLE_ORDER = Object.values(ROLE_JA);
    const CAT_DEFAULT = { Producer: ['作詞', '作曲'], Illustrator: ['イラスト'], Animator: ['動画'] };
    const credits = [];
    for (const a of artists) {
      if (has(a, 'Vocalist') || has(a, 'Label') || has(a, 'Circle') || has(a, 'Subject')) continue;
      const raw = String(a.roles && a.roles !== 'Default' ? a.roles : '').split(/,\s*/).filter(Boolean);
      let roles = raw.map((r) => ROLE_JA[r]).filter(Boolean);
      if (!roles.length) roles = String(a.categories || '').split(/,\s*/).flatMap((c) => CAT_DEFAULT[c] || []);
      const name = artistName(a);
      if (!roles.length || !name) continue;
      roles = [...new Set(roles)].sort((x, y) => ROLE_ORDER.indexOf(x) - ROLE_ORDER.indexOf(y));
      credits.push({ role: roles.join('・'), name });
    }
    const out = {
      vocadb: id,
      // 曲名も元の表記のまま（英語やローマ字の曲名を日本語の別名に変えない）
      title: s.defaultName || s.name || jp || '',
      romaji: romaji && romaji !== (s.defaultName || s.name || jp) ? romaji : '',
      producers, vocals,
      posted: day(pv?.publishDate) || day(s.publishDate),
      // VocaDB でオリジナルとされている動画すべて（古い順）
      posts: pvs.map((p) => ({ host: PV_HOSTS[p.service] || p.service, id: p.pvId || '', url: p.url || '', state: p.disabled ? '削除済み' : '閲覧可能' })),
      credits,
      // 別表記：曲名・ローマ字表記以外の名前（英語名など）
      altTitles: [...new Set(names.map((n) => n.value).filter((x) => x && x !== (s.defaultName || s.name || jp) && x !== romaji))],
      songType: s.songType || '',
      // 動画時間：VocaDB の曲の長さ。なければ最初に投稿された動画の長さ
      duration: secToDuration(s.lengthSeconds) || secToDuration(pv?.length),
      // 歌詞：日本語の元の歌詞だけ（訳やローマ字は入れない）
      lyrics: String((s.lyrics || []).find((l) => l.translationType === 'Original' && (l.cultureCodes || [l.cultureCode]).some((c) => String(c || '').toLowerCase().startsWith('ja')))?.value || '').replace(/\r\n/g, '\n').trim(),
      original: null,
    };
    if (s.originalVersionId) {
      try {
        const o = await vocadbGet(s.originalVersionId, 'Artists');
        out.original = { vocadb: s.originalVersionId, title: o.defaultName || o.name || '', author: (o.artists || []).filter((a) => has(a, 'Producer')).map(artistName).join('、') };
      } catch { out.original = { vocadb: s.originalVersionId, title: '', author: '' }; }
    }
    return { status: 200, song: out };
  }


  // ---- 一覧からまとめて編集（発掘状況を変える・タグを足す・タグを外す） ----
  function bulkEdit({ ids, action, value } = {}) {
    const e = [];
    const list = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
    const v = clean(value ?? '');
    if (!list.length) e.push('曲を選んでください');
    if (!['status', 'addTag', 'removeTag'].includes(action)) e.push('操作が正しくありません');
    if (action === 'status' && !STATUSES.includes(v)) e.push('発掘状況を選んでください');
    if ((action === 'addTag' || action === 'removeTag') && !v) e.push('タグを入力してください');
    if (e.length) return { status: 400, errors: e };
    const songs = loadSongs();
    const changed = [];
    for (const id of list) {
      const s = songs.find((x) => x.id === id);
      if (!s) continue;
      const d = s.data;
      if (action === 'status') { if (d.status === v) continue; d.status = v; }
      if (action === 'addTag') { d.tags = Array.isArray(d.tags) ? d.tags : []; if (d.tags.includes(v)) continue; d.tags.push(v); }
      if (action === 'removeTag') { if (!(d.tags || []).includes(v)) continue; d.tags = d.tags.filter((t) => t !== v); if (!d.tags.length) delete d.tags; }
      writeMd(`${SONGS_DIR}/${id}.md`, d, s.body);
      changed.push(id);
    }
    return { status: 200, count: changed.length, ids: changed };
  }

  // ---- 公開画面用：ファイルの前と後を、項目ごとの違いにする ----
  const fmtVal = (v) => {
    if (v === undefined || v === null || v === '') return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? Object.values(x).filter((y) => y !== '' && y != null).map(fmtVal).join(' ') : fmtVal(x))).join('／');
    if (typeof v === 'object') return Object.values(v).filter((y) => y !== '' && y != null).map(fmtVal).join(' ');
    return String(v);
  };
  function lineDiff(x, y) {
    const a = x ? x.split('\n') : [], b = y ? y.split('\n') : [];
    if (a.length * b.length > 250000) return [...a.map((s) => ({ t: '-', s })), ...b.map((s) => ({ t: '+', s }))];
    const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
      else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) out.push({ t: '+', s: b[j++] });
      else out.push({ t: '-', s: a[i++] });
    }
    return out;
  }
  function diffFile(path, before, after) {
    if (!/\.md$/.test(path)) return { kind: 'file', added: before == null, removed: after == null };
    const a = before != null ? parseMd(before) : { data: {}, body: '' };
    const b = after != null ? parseMd(after) : { data: {}, body: '' };
    const fields = [];
    for (const k of [...new Set([...Object.keys(a.data), ...Object.keys(b.data)])]) {
      const x = fmtVal(a.data[k]), y = fmtVal(b.data[k]);
      if (x === y) continue;
      if (x.includes('\n') || y.includes('\n')) fields.push({ key: k, lines: lineDiff(x, y) });
      else fields.push({ key: k, before: x, after: y });
    }
    return { kind: 'md', added: before == null, removed: after == null, fields, body: a.body === b.body ? null : lineDiff(a.body, b.body) };
  }

  function data() {
    return {
      songs: loadSongs(), producers: loadProducers(), statuses: STATUSES, relations: RELATIONS,
      activities: ACTIVITIES, postStates: POST_STATES, linkKinds: LINK_KINDS, linkStates: LINK_STATES, deadStates: DEAD_STATES, infoDomains: INFO_DOMAINS, siteName: SITE_NAME, siteUrl: SITE_URL, presets: PRESETS, vocalAliases: Object.fromEntries(VOCAL_FIX),
      r2, audioBase, today: today(), mode,
    };
  }

  return { data, vocadbArtistSongs, bulkEdit, diffFile, saveSong, deleteSong, addStubs, setOrder, saveProducer, deleteProducer, uploadImage, uploadProducerIcon, checkAudio, vocadbSong, loadSongs, loadProducers, AUDIO_TYPES, ID_RE };
}
