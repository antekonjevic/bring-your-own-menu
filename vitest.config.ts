import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Keep CSS imported with ?raw: the renderer inlines it into the stylesheet it writes.
    css: { include: /.+/ },
  },
});
