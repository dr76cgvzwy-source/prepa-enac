import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// IMPORTANT : en local, l'adresse (http://localhost:5317) doit toujours rester la même,
// car le navigateur range les données de l'appli par adresse.
const PORT = 5317;

/**
 * Génère sw.js (mode hors ligne) avec la liste de tous les fichiers du build.
 * Page : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
 * Fichiers : cache d'abord (leurs noms changent à chaque version).
 */
function serviceWorker(): Plugin {
  return {
    name: 'prepa-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      // Fichiers du dossier public/ (à tenir à jour si on en ajoute).
      const publicFiles = ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.webmanifest'];
      const files = ['./', ...Object.keys(bundle), ...publicFiles].filter((f) => f !== 'sw.js' && !f.endsWith('.map'));
      const version = Date.now().toString(36);
      const source = `// Généré au build : ne pas modifier.
const CACHE = 'prepa-enac-${version}';
const FILES = ${JSON.stringify(files.map((f) => (f === './' ? f : './' + f)))};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    const fromNet = fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return res; });
    const timeout = new Promise((_, rej) => setTimeout(rej, 4000));
    e.respondWith(Promise.race([fromNet, timeout]).catch(() => caches.match('./').then((r) => r || fromNet)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Chemins relatifs : la même version marche en local et sur GitHub Pages (sous-dossier).
  base: './',
  plugins: [react(), serviceWorker()],
  server: { port: PORT, strictPort: true, host: 'localhost' },
  preview: { port: PORT, strictPort: true, host: 'localhost' },
  build: { chunkSizeWarningLimit: 2000 },
});
