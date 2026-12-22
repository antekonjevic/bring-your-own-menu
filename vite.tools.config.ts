import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// Bundles the Node build scripts together with the Vue renderer, so the
// build can render the menu with exactly the components the editor uses.
export default defineConfig({
  plugins: [vue()],
  build: {
    ssr: true,
    outDir: '.build/tools',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: {
      input: { site: 'build/site.ts', menu: 'build/menu.ts', schema: 'build/schema.ts', fixtures: 'build/fixtures.ts' },
      output: { format: 'es', entryFileNames: '[name].js' },
    },
  },
});
