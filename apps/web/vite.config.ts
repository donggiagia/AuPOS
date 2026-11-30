import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-precache',
      closeBundle() {
        const dist = resolve(import.meta.dirname, 'dist');
        const files = readdirSync(resolve(dist, 'assets'))
          .filter((f) => !f.endsWith('.map'))
          .map((f) => `/assets/${f}`);
        const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
        const version = createHash('sha256')
          .update(html + files.join(','))
          .digest('hex')
          .slice(0, 12);
        const template = readFileSync(resolve(import.meta.dirname, 'public/sw.js'), 'utf8');
        writeFileSync(
          resolve(dist, 'sw.js'),
          template
            .replace('__BUILD_VERSION__', version)
            .replace(
              '"__PRECACHE_FILES__"',
              JSON.stringify(['/', '/index.html', '/icon.svg', '/manifest.webmanifest', '/kds.webmanifest', '/kiosk.webmanifest', ...files]).slice(
                1,
                -1
              )
            )
        );
      },
    },
  ],
  server: { port: 5173, proxy: { '/api': { target: 'http://localhost:3100', changeOrigin: false } } },
  build: { sourcemap: false, target: 'es2022' },
});
