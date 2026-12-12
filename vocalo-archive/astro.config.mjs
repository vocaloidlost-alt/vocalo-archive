// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // 公開しているサイトのURL
  site: 'https://vocaloidlost-wiki.vocaloidlost.workers.dev',
  build: { format: 'directory' },
});
