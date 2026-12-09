// Builds the stone review page (stone-lab.html) on its own, with relative paths, so it can be published as a
// stand-alone page: `pnpm exec vite build -c vite.lab.config.ts` (output in dist-lab, or LAB_OUT).
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: process.env.LAB_OUT || 'dist-lab',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: { input: { lab: resolve(import.meta.dirname, 'stone-lab.html') } },
  },
});
