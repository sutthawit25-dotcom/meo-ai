import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

const alias = { '@shared': resolve('src/shared'), '@services': resolve('src/services') };

export default defineConfig({
  main: {
    resolve: { alias },
    build: { externalizeDeps: false, lib: { entry: resolve('electron/main/index.ts') } },
  },
  preload: {
    resolve: { alias },
    // Sandboxed preloads must be a single CommonJS file.
    build: {
      externalizeDeps: false,
      lib: { entry: resolve('electron/preload/index.ts'), formats: ['cjs'] },
      rollupOptions: { output: { entryFileNames: 'index.cjs' } },
    },
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: { alias },
    plugins: [react(), tailwindcss()],
    build: { rollupOptions: { input: { pet: resolve('src/renderer/pet/index.html'), name: resolve('src/renderer/name/index.html') } } },
  },
});
