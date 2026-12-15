// 曲名・名前から「読み（ひらがな）」と「ローマ字表記」を自動で作る。
// 正確さより手軽さ優先。間違っていたら手で直す前提。
//   日本語 … kuromoji（形態素解析の辞書）で読みを調べる
//   英語   … CMU 発音辞書で発音を調べ、カタカナ英語ふうのひらがなにする
//   辞書にない英字 … ローマ字として読めればローマ字読み、読めなければそのまま残す
// 辞書はどちらも、初めて使うときに jsDelivr から読み込む（ブラウザがキャッシュする）。

const CDN = globalThis.YOMI_CDN || 'https://cdn.jsdelivr.net/npm/';
const KUROMOJI = `${CDN}kuromoji@0.1.2/build/kuromoji.js`;
const KUROMOJI_DICT = `${CDN}kuromoji@0.1.2/dict/`;
const CMU = `${CDN}cmu-pronouncing-dictionary@3/index.js`;

// ---------- かな ----------
export const kataToHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const hasJapanese = (s) => /[぀-ヿ㐀-鿿々〆ヵヶ]/.test(s);
const isLatinWord = (s) => /^[A-Za-z][A-Za-z']*$/.test(s);

// ---------- ローマ字 → ひらがな ----------
const R2H = {};
(() => {
  const V = ['a', 'i', 'u', 'e', 'o'];
  const rows = {
    '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど',
    n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ',
  };
  for (const [c, ks] of Object.entries(rows)) V.forEach((v, i) => { R2H[c + v] = ks[i]; });
  Object.assign(R2H, {
    ya: 'や', yu: 'ゆ', yo: 'よ', ye: 'いぇ', wa: 'わ', wo: 'を', wi: 'うぃ', we: 'うぇ',
    shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', fyu: 'ふゅ',
    va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ', tsa: 'つぁ',
    xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', xtu: 'っ',
  });
  for (const [c, k] of Object.entries({ k: 'き', g: 'ぎ', n: 'に', h: 'ひ', b: 'び', p: 'ぴ', m: 'み', r: 'り' })) {
    R2H[c + 'ya'] = k + 'ゃ'; R2H[c + 'yu'] = k + 'ゅ'; R2H[c + 'yo'] = k + 'ょ';
  }
  for (const [c, k] of Object.entries({ sh: 'し', ch: 'ち', j: 'じ' })) {
    R2H[c + 'a'] = k + 'ゃ'; R2H[c + 'u'] = k + 'ゅ'; R2H[c + 'o'] = k + 'ょ'; R2H[c + 'e'] = k + 'ぇ';
  }
  Object.assign(R2H, { sya: 'しゃ', syu: 'しゅ', syo: 'しょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ', zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ' });
})();
const VOWELS = 'aiueo';

// strict … 人が書いたローマ字（Sayonara など）として読めるかを見る。読めなければ null
export function romajiToHira(input, strict = false) {
  const s = input.toLowerCase();
  let out = '';
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '-' || c === 'ー') { out += 'ー'; i++; continue; }
    if (c === "'" ) { i++; continue; }
    if (strict && (c === 'x' || c === 'l' || c === 'q' || c === 'c' && s[i + 1] !== 'h')) return null;
    if (c === 'n') {
      const nx = s[i + 1];
      if (nx === "'") { out += 'ん'; i += 2; continue; }
      if (nx === undefined || (!VOWELS.includes(nx) && nx !== 'y')) {
        out += 'ん';
        i += nx === 'n' && !VOWELS.includes(s[i + 2] || '') && s[i + 2] !== 'y' ? 2 : 1;
        continue;
      }
    }
    // 促音（kk, tt, tch など）
    if (c !== 'n' && !VOWELS.includes(c) && (s[i + 1] === c || (c === 't' && s[i + 1] === 'c' && s[i + 2] === 'h'))) { out += 'っ'; i++; continue; }
    let hit = false;
    for (const len of [3, 2, 1]) {
      const k = s.slice(i, i + len);
      if (R2H[k]) { out += R2H[k]; i += len; hit = true; break; }
    }
    if (!hit) { if (strict) return null; i++; }
  }
  return out.replace(/ー{2,}/g, 'ー');
}

// ---------- 英語（CMU 発音記号）→ ひらがな ----------
const VOW = { AA: 'a', AE: 'a', AH: 'a', AO: 'o', AW: 'au', AY: 'ai', EH: 'e', ER: 'aー', EY: 'ei', IH: 'i', IY: 'iー', OW: 'oー', OY: 'oi', UH: 'u', UW: 'uー' };
const CON = { B: 'b', CH: 'ch', D: 'd', DH: 'z', F: 'f', G: 'g', HH: 'h', JH: 'j', K: 'k', L: 'r', M: 'm', N: 'n', NG: 'ng', P: 'p', R: 'r', S: 's', SH: 'sh', T: 't', TH: 's', V: 'b', W: 'w', Y: 'y', Z: 'z', ZH: 'j' };
const SHORT = new Set(['AE', 'EH', 'IH', 'AH', 'UH', 'AA', 'AO']);
const YOON_OK = new Set(['k', 'g', 'n', 'h', 'b', 'p', 'm', 'r', 'f']);

function syl(c, v) {
  const f = v[0], rest = v.slice(1);
  const special = {
    't+i': 'texi', 't+u': 'toxu', 'd+i': 'dexi', 'd+u': 'doxu', 'h+u': 'fu',
    'w+i': 'uxi', 'w+e': 'uxe', 'w+o': 'uxo', 'w+u': 'u', 'y+i': 'i', 'y+e': 'ixe',
  }[`${c}+${f}`];
  if (special) return special + rest;
  if (c === 'ng') return "n'g" + v;
  return c + v;
}
function coda(c, ph, prevVowel, next) {
  if (ph === 'R') return prevVowel ? 'ー' : 'ru';
  if (ph === 'L') return 'ru';
  if (ph === 'N') return "n'";
  if (ph === 'NG') return next === 'K' || next === 'G' ? "n'" : "n'gu";
  if (ph === 'M' && (next === 'B' || next === 'P')) return "n'";
  if (c === 't' || c === 'd') return c + 'o';
  if (c === 'ch' || c === 'j') return c + 'i';
  if (c === 'sh') return 'shu';
  if (c === 'y' || c === 'w') return '';
  if (c === 'h') return 'hu';
  return c + 'u';
}

export function arpabetToHira(pron, spelling = '') {
  const ps = pron.trim().split(/\s+/);
  const base = (p) => p.replace(/\d$/, '');
  const isV = (p) => /\d$/.test(p);
  const oSpelled = /o/.test(spelling) && !/a/.test(spelling);
  let out = '';
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i], b = base(p);
    if (isV(p)) {
      out += vowel(i);
      continue;
    }
    const c = CON[b];
    if (!c) continue;
    const nx = ps[i + 1];
    const prev = ps[i - 1];
    // 小さい「っ」：短い母音のあとの p/t/k/ch/sh/j が語末（＋s）、または強勢つき母音のあとの p/k/ch
    if (['P', 'T', 'K', 'CH', 'SH', 'JH'].includes(b) && prev && isV(prev) && SHORT.has(base(prev))) {
      const final = i === ps.length - 1 || (i === ps.length - 2 && ['S', 'Z'].includes(nx));
      if (final || (['P', 'K', 'CH'].includes(b) && /1$/.test(prev) && nx && isV(nx))) out += 'xtu';
    }
    // T + S で終わる → つ
    if (b === 'T' && nx === 'S' && i + 2 === ps.length) { out += 'tsu'; i++; continue; }
    if (nx && isV(nx)) {
      out += syl(c, vowel(i + 1));
      i++;
      continue;
    }
    if (b !== 'Y' && nx === 'Y' && ps[i + 2] && isV(ps[i + 2]) && YOON_OK.has(c)) {
      const v = vowel(i + 2);
      out += v[0] === 'i' ? c + v : c + 'y' + v;
      i += 2;
      continue;
    }
    out += coda(c, b, prev && isV(prev), nx && base(nx));
  }
  return romajiToHira(out).replace(/ー{2,}/g, 'ー');

  function vowel(i) {
    const p = ps[i], b = base(p), stressed = /[12]$/.test(p), last = i === ps.length - 1;
    let v = VOW[b];
    if (b === 'AA' && oSpelled) v = 'o';
    if (b === 'AO' && stressed && (last || ['L', 'R'].includes(base(ps[i + 1] || '')))) v = 'oー';
    if (b === 'IY' && !stressed && !last) v = 'i';
    if (b === 'OW' && !stressed && !last) v = 'o';
    if (b === 'UW' && !stressed && !last) v = 'u';
    // 母音のあとの R は長音にまとめる
    if (base(ps[i + 1] || '') === 'R' && !(ps[i + 2] && isV(ps[i + 2])) && !v.endsWith('ー')) v += 'ー';
    return v;
  }
}

// 英字の1語 → ひらがな（読めなければ null）
const LETTERS = 'えー びー しー でぃー いー えふ じー えいち あい じぇー けー える えむ えぬ おー ぴー きゅー あーる えす てぃー ゆー ぶい だぶりゅー えっくす わい ぜっと'.split(' ');
export function englishWord(word, dict, preferRomaji = false) {
  // 大文字1文字（〇〇P の P など）はアルファベットの読み
  if (/^[A-Z]$/.test(word)) return LETTERS[word.charCodeAt(0) - 65];
  const w = word.toLowerCase();
  const fromRomaji = romajiToHira(w, true);
  if (preferRomaji && fromRomaji) return fromRomaji;
  const pron = dict?.[w];
  if (pron) return arpabetToHira(pron, w);
  return fromRomaji;
}

// ---------- 曲名全体 ----------
// tokens は kuromoji の形式（surface_form, reading, pos, pos_detail_1）
export function buildYomi(tokens, dict) {
  const latin = tokens.map((t) => t.surface_form).filter(isLatinWord);
  // 英字がすべてローマ字として読めて、英語辞書にない語を含む → ローマ字の曲名とみなす（例：Sayonara Miku）
  const romajiTitle = latin.length > 0 && latin.every((w) => romajiToHira(w.toLowerCase(), true)) && latin.some((w) => !dict?.[w.toLowerCase()]);
  let reading = '';
  const words = [];
  for (const t of tokens) {
    const s = t.surface_form;
    if (/^\s+$/.test(s)) { reading += ' '; continue; }
    if (isLatinWord(s)) {
      reading += englishWord(s, dict, romajiTitle) ?? s;
      words.push({ text: s, latin: true });
      continue;
    }
    const kana = t.reading && t.reading !== '*' ? kataToHira(t.reading) : /^[぀-ヿー]+$/.test(s) ? kataToHira(s) : s;
    reading += kana;
    const attach = t.pos === '助動詞' || t.pos_detail_1 === '接尾' || t.pos_detail_1 === '非自立' || t.pos === '記号';
    words.push({ text: kana, attach, particle: t.pos === '助詞', symbol: t.pos === '記号' || !/^[぀-ゟー]+$/.test(kana) });
  }
  reading = reading.replace(/\s+/g, ' ').trim();
  // ローマ字表記は、日本語を含む曲名のときだけ
  let romaji = '';
  if (tokens.some((t) => hasJapanese(t.surface_form))) {
    const parts = [];
    for (const w of words) {
      const r = w.latin ? w.text : w.symbol ? w.text : hiraToRomaji(w.text);
      if (!r) continue;
      const cased = w.latin || w.particle || w.symbol ? r : r[0].toUpperCase() + r.slice(1);
      if (w.attach && parts.length) parts[parts.length - 1] += cased.toLowerCase(); else parts.push(cased);
    }
    romaji = parts.join(' ').replace(/、/g, ',').replace(/。/g, '.').replace(/\s+([,.!?！？])/g, '$1').replace(/([,.])(?=\S)/g, '$1 ');
    if (romaji) romaji = romaji[0].toUpperCase() + romaji.slice(1);
  }
  return { reading, romaji };
}

// ---------- ひらがな → ローマ字（ヘボン式、長音記号は省く） ----------
const H2R = {};
for (const [k, v] of Object.entries(R2H)) if (!(v in H2R) && !k.startsWith('x') && !/^(sy|ty|zy|jy|wo|hu|si|ti|tu|zi|di|du)/.test(k) && k.length <= 3) H2R[v] = k;
Object.assign(H2R, { を: 'wo', し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu', ゔ: 'vu', ゐ: 'i', ゑ: 'e', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo', てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du' });
export function hiraToRomaji(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two.length === 2 && H2R[two]) { out += H2R[two]; i++; continue; }
    const c = s[i];
    if (c === 'っ') { const nx = H2R[s.slice(i + 1, i + 3)] || H2R[s[i + 1]] || ''; out += nx ? (nx.startsWith('ch') ? 't' : nx[0]) : ''; continue; }
    if (c === 'ん') { out += 'n'; continue; }
    if (c === 'ー') continue;
    out += H2R[c] ?? c;
  }
  return out;
}

// ---------- 辞書の読み込み ----------
let tokenizerP = null, cmuP = null;
function loadScript(src) {
  return new Promise((ok, ng) => {
    if (globalThis.kuromoji) return ok();
    const el = document.createElement('script');
    el.src = src; el.onload = () => ok(); el.onerror = () => ng(new Error('kuromoji を読み込めませんでした'));
    document.head.append(el);
  });
}
function tokenizer() {
  if (!tokenizerP) {
    tokenizerP = (async () => {
      await loadScript(KUROMOJI);
      // kuromoji は辞書の URL の「//」を「/」に潰してしまうので、読み込むあいだだけ直す
      const XO = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (m, url, ...rest) {
        if (typeof url === 'string') url = url.replace(/^(https?):\/(?!\/)/, '$1://');
        return XO.call(this, m, url, ...rest);
      };
      try {
        return await new Promise((ok, ng) => globalThis.kuromoji.builder({ dicPath: KUROMOJI_DICT }).build((err, t) => (err ? ng(err) : ok(t))));
      } finally { XMLHttpRequest.prototype.open = XO; }
    })();
    tokenizerP.catch(() => { tokenizerP = null; });
  }
  return tokenizerP;
}
function cmu() {
  if (!cmuP) {
    cmuP = import(/* @vite-ignore */ CMU).then((m) => m.dictionary || m.default);
    cmuP.catch(() => { cmuP = null; });
  }
  return cmuP;
}

// 曲名 → { reading, romaji }。辞書が読み込めなければ例外
export async function yomi(title) {
  const text = String(title || '').normalize('NFKC').trim();
  if (!text) return { reading: '', romaji: '' };
  const needJa = hasJapanese(text);
  const needEn = /[A-Za-z]/.test(text);
  const [tk, dict] = await Promise.all([
    needJa ? tokenizer() : null,
    needEn ? cmu().catch(() => null) : null,
  ]);
  const tokens = tk ? tk.tokenize(text) : splitSimple(text);
  return buildYomi(tokens, dict);
}
// 日本語を含まないときは辞書を使わずに分ける
function splitSimple(text) {
  return (text.match(/[A-Za-z][A-Za-z']*|\s+|[^A-Za-z\s]+/g) || []).map((s) => ({ surface_form: s, pos: /^[A-Za-z]/.test(s) ? '名詞' : '記号' }));
}
export function preloadYomi() { tokenizer().catch(() => {}); }
