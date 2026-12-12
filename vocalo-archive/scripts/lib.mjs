import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SONGS_DIR = join(ROOT, 'src/content/songs');
export const PRODUCERS_DIR = join(ROOT, 'src/content/producers');

// 入力行をキューにためて 1 行ずつ取り出す（貼り付けやパイプ入力でも取りこぼさない）
const rl = createInterface({ input: stdin, terminal: stdin.isTTY });
const queue = [];
const waiting = [];
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : queue.push(l)));
rl.on('close', () => { while (waiting.length) waiting.shift()(''); });
const nextLine = (prompt) => {
  stdout.write(prompt);
  return queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => waiting.push(r));
};
export const close = () => rl.close();

/**
 * 質問して答えを返す。
 * opts.required: 空を許さない / opts.def: 既定値 / opts.check: (v) => エラーメッセージ or null
 */
export async function ask(q, { required = false, def = '', check } = {}) {
  for (;;) {
    const hint = def ? `（空欄で「${def}」）` : required ? '' : '（任意・空欄で省略）';
    const v = (await nextLine(`${q}${hint}: `)).trim() || def;
    if (required && !v) { console.log('  入力してください'); continue; }
    const err = v && check ? check(v) : null;
    if (err) { console.log(`  ${err}`); continue; }
    return v;
  }
}

export async function choose(q, options) {
  options.forEach((o, i) => console.log(`  ${i + 1}. ${o}`));
  for (;;) {
    const v = (await nextLine(`${q}（番号）: `)).trim();
    const n = Number(v);
    if (n >= 1 && n <= options.length) return options[n - 1];
    console.log('  一覧の番号を入力してください');
  }
}

export const list = (v) => v.split(/[,、，]/).map((s) => s.trim()).filter(Boolean);
export const idOk = (v) => (/^[a-z0-9][a-z0-9-]*$/.test(v) ? null : '半角英小文字・数字・ハイフンで入力してください（例: hachi-matryoshka）');
export const dateOk = (v) => (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(v) ? null : 'YYYY-MM-DD の形式で入力してください（YYYY-MM や YYYY も可）');
export const urlOk = (v) => { try { new URL(v); return null; } catch { return 'URL の形式が正しくありません'; } };
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const ids = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : []);

/** YAML の値として安全な文字列（ダブルクォート） */
export const q = (s) => JSON.stringify(s);
export const arr = (xs) => `[${xs.map(q).join(', ')}]`;
/** 複数行テキストを YAML のリテラルブロックにする */
export const block = (text) => '|\n' + text.replace(/\r\n/g, '\n').trimEnd().split('\n').map((l) => (l ? `  ${l}` : '')).join('\n');
