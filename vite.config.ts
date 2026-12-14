import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@ui': r('./packages/ui'),
      '@platform': r('./packages/platform-core'),
      '@sdk': r('./packages/game-sdk'),
      '@games': r('./games'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5180,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    assetsInlineLimit: 2048,
  },
});
