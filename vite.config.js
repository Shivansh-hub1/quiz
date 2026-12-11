import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'emit-offline-assets',
      configureServer(server) {
        server.middlewares.use('/offline-bank.json', (req, res) => {
          const qbPath = path.resolve(__dirname, 'jee-main-question-bank.json');
          const raw = JSON.parse(fs.readFileSync(qbPath, 'utf8'));
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(raw.questions || []));
        });
      },
      closeBundle() {
        const distDir = path.resolve(__dirname, 'dist');
        const scheduleSrc = path.resolve(__dirname, 'jee-2027-plan-review.html');
        if (fs.existsSync(scheduleSrc)) {
          fs.copyFileSync(scheduleSrc, path.join(distDir, 'jee-2027-plan-review.html'));
        }

        const qbPath = path.resolve(__dirname, 'jee-main-question-bank.json');
        if (fs.existsSync(qbPath)) {
          const raw = JSON.parse(fs.readFileSync(qbPath, 'utf8'));
          fs.writeFileSync(path.join(distDir, 'offline-bank.json'), JSON.stringify(raw.questions || []));
        }

        const swPath = path.join(distDir, 'sw.js');
        if (fs.existsSync(swPath)) {
          const assetsDir = path.join(distDir, 'assets');
          const builtAssets = fs.existsSync(assetsDir)
            ? fs.readdirSync(assetsDir).map((f) => `/assets/${f}`)
            : [];
          const precacheList = [
            '/',
            '/index.html',
            '/manifest.webmanifest',
            '/icon.svg',
            '/offline-bank.json',
            '/jee-2027-plan-review.html',
            ...builtAssets
          ];
          const swContent = fs.readFileSync(swPath, 'utf8')
            .replace('__PRECACHE_ASSETS__', JSON.stringify(precacheList))
            .replace('__SHELL_CACHE__', `focusflow-shell-${Date.now()}`);
          fs.writeFileSync(swPath, swContent);
        }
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
