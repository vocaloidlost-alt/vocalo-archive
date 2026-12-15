// ランダムに1曲開くボタン用：ページのある曲の URL の一覧
import { getCollection } from 'astro:content';

export async function GET() {
  const songs = await getCollection('songs', (s) => s.data.page);
  return new Response(JSON.stringify(songs.map((s) => `/songs/${s.id}/`)), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
