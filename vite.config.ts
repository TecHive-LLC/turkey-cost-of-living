import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so the build works both on GitHub Pages (/<repo>/) and any static host.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
});
