// Tests of the build that runs in a browser: the same stand-ins the build uses, exercised
// from Node. What needs a real page (IndexedDB, the canvas) is checked by hand in a browser.
import { defineConfig } from 'vitest/config';
import { packageStandIns, standIns } from './vite.browser.config.ts';

export default defineConfig({
  plugins: [standIns()],
  resolve: { alias: packageStandIns() },
  test: {
    environment: 'node',
    include: ['browser/**/*.test.ts'],
  },
});
