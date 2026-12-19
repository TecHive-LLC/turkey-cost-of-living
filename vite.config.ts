import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { resolve } from 'node:path';

// base './' so the build works both on GitHub Pages (/<repo>/) and any static host.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        prices: resolve(import.meta.dirname, 'prices.html'),
        sources: resolve(import.meta.dirname, 'sources.html'),
        method: resolve(import.meta.dirname, 'method.html'),
      },
    },
  },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
});
