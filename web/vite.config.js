import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Khi chay dev, Vite chuyen cac loi goi /api va /uploads sang may chu Node o cong 4000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
