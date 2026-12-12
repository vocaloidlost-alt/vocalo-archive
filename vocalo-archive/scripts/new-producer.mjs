// 使い方: npm run new:p
// 質問に答えると src/content/producers/<ID>.md を作る。
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask, close, list, idOk, urlOk, ids, q, arr, PRODUCERS_DIR } from './lib.mjs';

console.log('\n― P を追加します ―\n');
const existing = new Set(ids(PRODUCERS_DIR));
const id = await ask('ID（URL になる。例: sample-p）', { required: true, check: (v) => idOk(v) ?? (existing.has(v) ? 'その ID はすでにあります' : null) });
const name = await ask('名前', { required: true });
const reading = await ask('読み（ひらがな・一覧の並び順に使う）', { required: true });
const aliases = list(await ask('別名（カンマ区切り）'));

const links = [];
console.log('リンクを追加します（ラベルを空欄にすると終了）');
for (;;) {
  const label = await ask('  ラベル（例: X、YouTube、ニコニコ）');
  if (!label) break;
  const url = await ask('  URL', { required: true, check: urlOk });
  links.push({ label, url });
}
close();

const body = [
  '---',
  `name: ${q(name)}`,
  `reading: ${q(reading)}`,
  `aliases: ${arr(aliases)}`,
  links.length ? `links:\n${links.map((l) => `  - label: ${q(l.label)}\n    url: ${q(l.url)}`).join('\n')}` : 'links: []',
  '---',
  '',
  'ここにプロフィールや活動歴を書く。',
  '',
].join('\n');

writeFileSync(join(PRODUCERS_DIR, `${id}.md`), body);
console.log(`\n作成しました: src/content/producers/${id}.md`);
