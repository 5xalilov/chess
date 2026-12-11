import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Dev: `npm run dev:server` (port 8080) + `npm run dev:web` (port 5173, proxies /api and /ws).
export default defineConfig({
  plugins: [preact()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': { target: 'ws://localhost:8080', ws: true },
    },
  },
  build: { target: 'es2020', sourcemap: false, chunkSizeWarningLimit: 900 },
});
