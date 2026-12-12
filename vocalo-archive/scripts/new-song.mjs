// 使い方: npm run new:song
// 質問に答えると src/content/songs/<ID>.md を作る。
// 音源ファイルを指定すると R2 にアップロードし、画像は public/images/songs/ にコピーする。
import { writeFileSync, copyFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ask, choose, close, list, idOk, dateOk, urlOk, today, ids, q, arr, block, ROOT, SONGS_DIR, PRODUCERS_DIR } from './lib.mjs';

const STATUSES = ['完全削除', '非公開', '再投稿あり'];
const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];
const unquote = (p) => p.replace(/^["']|["']$/g, ''); // ドラッグ&ドロップで付くクォートを外す

const producers = ids(PRODUCERS_DIR);
if (producers.length === 0) {
  console.log('P が登録されていません。先に npm run new:p で P を追加してください。');
  process.exit(1);
}

console.log('\n― 楽曲を追加します ―\n');
const existing = new Set(ids(SONGS_DIR));
const id = await ask('ID（URL になる。例: sample-p-first-song）', { required: true, check: (v) => idOk(v) ?? (existing.has(v) ? 'その ID はすでにあります' : null) });
const title = await ask('曲名', { required: true });
const reading = await ask('読み（ひらがな）', { required: true });
const romaji = await ask('ローマ字表記');

console.log(`\n登録済みの P: ${producers.join(', ')}`);
const pIds = list(await ask('P の ID（複数ならカンマ区切り）', {
  required: true,
  check: (v) => { const bad = list(v).filter((x) => !producers.includes(x)); return bad.length ? `未登録の P です: ${bad.join(', ')}（先に npm run new:p）` : null; },
}));
const vocals = list(await ask('使用音源（複数ならカンマ区切り）', { required: true, def: '初音ミク' }));

const posted = await ask('投稿日（YYYY-MM-DD）', { required: true, check: dateOk });
const deleted = await ask('削除日（YYYY-MM-DD・不明なら空欄）', { check: dateOk });
const status = await choose('状態', STATUSES);
const host = await ask('投稿先', { required: true, def: 'ニコニコ動画' });
const originalId = await ask('元の動画ID（例: sm00000000）');
const originalUrl = await ask('元のURL', { check: urlOk });
const reason = await ask('削除理由（公式の情報のみ）', { def: '不明' });
const reasonSource = reason !== '不明' ? await ask('削除理由の出典（例: 本人の告知 2016.09.30）') : '';
const reasonSourceUrl = reasonSource ? await ask('出典のURL', { check: urlOk }) : '';
const tags = list(await ask('タグ（カンマ区切り）'));

// 音源
let audio = '';
const audioPath = unquote(await ask('音源ファイルのパス（ドラッグ&ドロップ可）', { check: (v) => { const p = unquote(v); return !existsSync(p) ? 'ファイルが見つかりません' : AUDIO_TYPES[extname(p).toLowerCase()] ? null : `対応形式: ${Object.keys(AUDIO_TYPES).join(' ')}`; } }));
if (audioPath) {
  const ext = extname(audioPath).toLowerCase();
  const key = `songs/${id}${ext}`;
  const bucket = process.env.R2_BUCKET;
  if (!bucket) {
    console.log('  注意: .env に R2_BUCKET が設定されていないため、アップロードを省略しました。');
    console.log(`    あとで手動でアップロードしてください: npx wrangler r2 object put <バケット名>/${key} --file "${audioPath}" --remote`);
  } else {
    console.log(`  R2 にアップロードしています: ${bucket}/${key}`);
    const r = spawnSync('npx', ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', audioPath, '--content-type', AUDIO_TYPES[ext], '--remote'], { stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) console.log('  注意: アップロードに失敗しました。npx wrangler login を済ませているか確認してください。ファイルは作成します。');
  }
  audio = key;
}

// 画像
let image = '';
const imagePath = unquote(await ask('サムネイル画像のパス', { check: (v) => { const p = unquote(v); return !existsSync(p) ? 'ファイルが見つかりません' : IMAGE_EXT.includes(extname(p).toLowerCase()) ? null : `対応形式: ${IMAGE_EXT.join(' ')}`; } }));
if (imagePath) {
  const dir = join(ROOT, 'public/images/songs');
  mkdirSync(dir, { recursive: true });
  const name = `${id}${extname(imagePath).toLowerCase()}`;
  copyFileSync(imagePath, join(dir, name));
  image = `/images/songs/${name}`;
}

// 歌詞
const lyricsPath = unquote(await ask('歌詞のテキストファイルのパス（あとでファイルに直接書いてもよい）', { check: (v) => (existsSync(unquote(v)) ? null : 'ファイルが見つかりません') }));
const lyrics = lyricsPath ? readFileSync(lyricsPath, 'utf8') : '';

close();

const fm = [
  `title: ${q(title)}`,
  `reading: ${q(reading)}`,
  romaji && `romaji: ${q(romaji)}`,
  `producers: ${arr(pIds)}`,
  `vocals: ${arr(vocals)}`,
  `posted: ${q(posted)}`,
  deleted && `deleted: ${q(deleted)}`,
  `status: ${q(status)}`,
  `host: ${q(host)}`,
  originalId && `originalId: ${q(originalId)}`,
  originalUrl && `originalUrl: ${q(originalUrl)}`,
  `reason: ${q(reason)}`,
  reasonSource && `reasonSource: ${q(reasonSource)}`,
  reasonSourceUrl && `reasonSourceUrl: ${q(reasonSourceUrl)}`,
  `tags: ${arr(tags)}`,
  audio && `audio: ${q(audio)}`,
  image && `image: ${q(image)}`,
  `addedAt: ${q(today())}`,
  lyrics.trim() ? `lyrics: ${block(lyrics)}` : '# lyrics: |\n#   歌詞をここに書く（各行の頭に半角スペース2つ）',
].filter(Boolean);

const file = join(SONGS_DIR, `${id}.md`);
writeFileSync(file, `---\n${fm.join('\n')}\n---\n\nここに解説や経緯を書く。\n`);
console.log(`\n作成しました: src/content/songs/${id}.md`);
console.log('解説を書いたら、npm run dev で確認してから git push してください。');
