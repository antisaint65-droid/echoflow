// EchoFlow service worker: offline app shell. Same-origin only — it never touches other sites.
// AI model weights are cached separately by the inference engine ("transformers-cache").
const VERSION = 'echoflow-v29';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './fonts/Lato-Regular.woff2', './fonts/Lato-Bold.woff2', './fonts/Lato-Italic.woff2',
  './js/daw.js', './js/plugins.js', './js/dsp-worklet.js', './js/db.js', './js/models.js', './js/fx.js', './js/labs.js', './js/security.js', './js/sha256.js', './js/chatter.js', './js/capture-worklet.js', './js/cleanup.js', './js/studio.js', './js/phoneai.js',
  './workers/common.js', './workers/guard.js', './workers/musicgen.worker.js', './workers/llm.worker.js', './workers/whisper.worker.js',
  './workers/analyze.worker.js', './workers/selftest.worker.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('echoflow-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never intercept or cache other origins
  // Revalidate with the server every time (cheap 304s) so a new release shows up on the next reload, not 10 minutes later.
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
