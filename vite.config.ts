import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineExtensionConfig } from 'asyar-sdk/vite';

// Production build. The SDK helper fixes the entries (src/view.ts, src/worker.ts),
// the output layout (dist/view.html, dist/view.js, dist/worker.js) and base './'.
export default defineExtensionConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  config: { plugins: [svelte()] },
});
