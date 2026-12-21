const CORE_CACHE_NAME = 'nana-christmas-core-v6';
const GESTURE_CACHE_NAME = 'nana-christmas-gesture-v1';
const CORE_ASSETS = [
  './',
  './__gate/gate.css',
  './__gate/gate.js',
  './tree.html',
  './favicon.png',
  './personalization.js',
  './experience.js',
  './experience.css',
  './intro-cinematic.js',
  './intro-cinematic.css',
  './assets/index-Cg_oghAg.js',
  './assets/index-auIkoduB.css',
  './assets/scene-BaFkoqbC.js',
  './fonts/cormorant.woff2',
  './fonts/cormorant-italic.woff2',
  './gallery/b1f055c7424a3f80.webp',
  './gallery/e2dd833fb967a78c.webp',
  './gallery/6ae4e27524c1775f.webp',
  './gallery/fe4665d976423839.webp',
  './gallery/154122c71239f1d0.webp',
  './gallery/6ecbad51dc8e21c0.webp',
  './gallery/4cacca770ac520b1.webp',
  './gallery/427a2d9c97849ffc.webp',
];
const GESTURE_ASSETS = [
  './mediapipe/hands/hands.js',
  './mediapipe/hands/hands.binarypb',
  './mediapipe/hands/hands_solution_packed_assets_loader.js',
  './mediapipe/hands/hand_landmark_lite.tflite',
  './mediapipe/hands/hands_solution_simd_wasm_bin.js',
  './mediapipe/hands/hands_solution_packed_assets.data',
  './mediapipe/hands/hands_solution_simd_wasm_bin.wasm',
];

async function cacheAssetList(cache, assets, fetchCache) {
  await Promise.allSettled(
    assets.map(async (asset) => {
      if (await cache.match(asset)) return;
      const response = await fetch(new Request(asset, { cache: fetchCache }));
      if (response.ok) await cache.put(asset, response);
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CORE_CACHE_NAME);
      await cacheAssetList(cache, CORE_ASSETS, 'reload');
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const gestureCache = await caches.open(GESTURE_CACHE_NAME);
      for (const name of names.filter((name) => name.startsWith('nana-christmas-static-'))) {
        const legacyCache = await caches.open(name);
        await Promise.allSettled(
          GESTURE_ASSETS.map(async (asset) => {
            if (await gestureCache.match(asset)) return;
            const response = await legacyCache.match(asset);
            if (response) await gestureCache.put(asset, response);
          }),
        );
      }
      await Promise.all(
        names
          .filter(
            (name) =>
              (name.startsWith('nana-christmas-core-') && name !== CORE_CACHE_NAME) ||
              name.startsWith('nana-christmas-static-'),
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_GESTURE') return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(GESTURE_CACHE_NAME);
      await cacheAssetList(cache, GESTURE_ASSETS, 'default');
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const scope = new URL('./', self.location.href);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if (request.headers.has('range')) return;

  event.respondWith(
    (async () => {
      const isGestureAsset = url.pathname.includes('/mediapipe/hands/');
      const cache = await caches.open(
        isGestureAsset ? GESTURE_CACHE_NAME : CORE_CACHE_NAME,
      );
      const cacheKey =
        request.mode === 'navigate'
          ? new URL(url.origin + url.pathname).href
          : request;
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await cache.put(cacheKey, response.clone());
      }
      return response;
    })(),
  );
});
