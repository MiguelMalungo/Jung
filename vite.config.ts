import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The web app runs on 5173 while developing, or on PORT when another program already has 5173,
// and talks to the server on 8787.
// Folders ending in .nosync are kept out of iCloud Drive, which this project lives in.
const api = `http://127.0.0.1:${process.env.JUNG_API_PORT || 8787}`;

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist.nosync',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    port: Number(process.env.PORT) || 5173,
    strictPort: true,
    proxy: {
      '/api': { target: api, changeOrigin: false },
      '/media': { target: api, changeOrigin: false },
    },
    watch: {
      ignored: ['**/data.nosync/**', '**/dist.nosync/**', '**/dist-browser.nosync/**', '**/git.nosync/**', '**/browser/gerado/**', '**/docs/**'],
    },
  },
});
