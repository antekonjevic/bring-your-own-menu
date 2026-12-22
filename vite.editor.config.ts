import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('./src/editor', import.meta.url));
const repo = fileURLToPath(new URL('.', import.meta.url));

// The editor is a separate app, served at /edit/. Guests never download it.
export default defineConfig({
  root,
  base: './',
  plugins: [vue()],
  server: { fs: { allow: [repo] } },
  // The renderer is loaded on the first export; found up front, it does not make the dev server reload the page then.
  optimizeDeps: { include: ['vue/server-renderer'] },
  build: {
    outDir: fileURLToPath(new URL('./.build/editor', import.meta.url)),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: { index: `${root}/index.html`, preview: `${root}/preview.html` },
    },
  },
});
