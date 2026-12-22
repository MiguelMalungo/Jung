import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['shared/**/*.test.ts', 'server/**/*.test.ts'],
    exclude: ['node_modules/**', 'data.nosync/**', 'dist.nosync/**'],
  },
});
