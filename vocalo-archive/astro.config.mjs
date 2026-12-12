// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // 公開後のURLに書き換える（例: https://xxxx.pages.dev）
  site: 'https://example.pages.dev',
  build: { format: 'directory' },
});
