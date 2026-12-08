import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'copy-schedule-html',
      closeBundle() {
        const src = path.resolve(__dirname, 'jee-2027-plan-review.html');
        const dest = path.resolve(__dirname, 'dist', 'jee-2027-plan-review.html');
        if (fs.existsSync(src)) fs.copyFileSync(src, dest);
      }
    }
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true
      }
    }
  }
});
