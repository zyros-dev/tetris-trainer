import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // emptyOutDir would delete the .gitkeep that lets Go embed an unbuilt dist.
  build: { outDir: 'dist', emptyOutDir: false, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  server: { proxy: { '/api': 'http://localhost:8080' } },
});
