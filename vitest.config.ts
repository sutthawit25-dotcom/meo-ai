import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@shared': resolve('src/shared'), '@services': resolve('src/services') } },
  test: { include: ['tests/**/*.test.ts'] },
});
