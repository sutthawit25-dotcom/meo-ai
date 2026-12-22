import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Browser version for GitHub Pages: the same cat code, with a web page in place of the Electron window. */
export default defineConfig({
  root: resolve('src/renderer'),
  base: './',
  publicDir: resolve('assets'),
  resolve: { alias: { '@shared': resolve('src/shared'), '@services': resolve('src/services') } },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve('dist-web'), emptyOutDir: true, target: 'es2022',
    rollupOptions: { input: { index: resolve('src/renderer/index.html'), pet: resolve('src/renderer/pet/index.html') } },
  },
});
