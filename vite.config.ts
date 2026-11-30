import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {PNG} from 'pngjs';

const SW_SOURCE = `
const CACHE = 'iims-cache-v2';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const net = await fetch(event.request);
        const cache = await caches.open(CACHE);
        cache.put('/index.html', net.clone());
        return net;
      } catch {
        const cache = await caches.open(CACHE);
        const fallback = await cache.match('/index.html');
        return fallback || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const net = await fetch(event.request);
      cache.put(event.request, net.clone());
      return net;
    })());
  }
});
`;

/**
 * Generates the PWA assets (manifest, service worker, app icons) into dist/
 * at build time. Icons are rendered from the BAF logo (base64 module) so the
 * repository stays text-only. Any failure is non-fatal: the build still ships.
 */
function iimsPwaAssets() {
  return {
    name: 'iims-pwa-assets',
    closeBundle() {
      try {
        const root = __dirname;
        const dist = path.resolve(root, 'dist');
        const iconsDir = path.join(dist, 'icons');
        fs.mkdirSync(iconsDir, {recursive: true});

        const logoTs = fs.readFileSync(path.resolve(root, 'src/assets/bafLogo.ts'), 'utf8');
        const match = logoTs.match(/base64,([A-Za-z0-9+/=]+)/);
        if (!match) return;
        const srcBuffer = Buffer.from(match[1], 'base64');

        let icons: Array<Record<string, string>> = [];
        try {
          const src = PNG.sync.read(srcBuffer);
          const makeIcon = (size: number): Buffer => {
            const out = new PNG({width: size, height: size});
            // Background: app dark navy #070b14
            for (let i = 0; i < out.data.length; i += 4) {
              out.data[i] = 7; out.data[i + 1] = 11; out.data[i + 2] = 20; out.data[i + 3] = 255;
            }
            const scale = Math.min((size * 0.88) / src.width, (size * 0.88) / src.height);
            const tw = Math.max(1, Math.round(src.width * scale));
            const th = Math.max(1, Math.round(src.height * scale));
            const ox = Math.round((size - tw) / 2);
            const oy = Math.round((size - th) / 2);
            for (let y = 0; y < th; y++) {
              for (let x = 0; x < tw; x++) {
                const sx = Math.floor((x / tw) * src.width);
                const sy = Math.floor((y / th) * src.height);
                const si = (sy * src.width + sx) * 4;
                const alpha = src.data[si + 3] / 255;
                if (alpha === 0) continue;
                const di = ((oy + y) * size + (ox + x)) * 4;
                out.data[di] = Math.round(src.data[si] * alpha + out.data[di] * (1 - alpha));
                out.data[di + 1] = Math.round(src.data[si + 1] * alpha + out.data[di + 1] * (1 - alpha));
                out.data[di + 2] = Math.round(src.data[si + 2] * alpha + out.data[di + 2] * (1 - alpha));
                out.data[di + 3] = 255;
              }
            }
            return PNG.sync.write(out);
          };
          fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), makeIcon(192));
          fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), makeIcon(512));
          icons = [
            {src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ];
        } catch {
          fs.writeFileSync(path.join(iconsDir, 'icon.png'), srcBuffer);
          icons = [{src: '/icons/icon.png', sizes: '250x314', type: 'image/png', purpose: 'any'}];
        }

        const manifest = {
          name: 'IIMS',
          short_name: 'IIMS',
          description: 'Individual Item Management System',
          id: '/',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#070b14',
          theme_color: '#070b14',
          icons,
        };
        fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
        fs.writeFileSync(path.join(dist, 'sw.js'), SW_SOURCE.trim() + '\n');
      } catch (err) {
        console.warn('PWA asset generation skipped:', err);
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), iimsPwaAssets()],
    build: {
      // Inline assets (e.g. the BAF logo PNG) as data URIs so the
      // single-file preview build carries the logo inside the JS bundle.
      assetsInlineLimit: 200000,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
