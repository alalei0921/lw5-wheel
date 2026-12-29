const CACHE = 'lw5-home-v112-studio';
const DEMO_PAGE = './smart-home/lights-demo.html';
const ASSETS = [
  './',
  './index.html',
  './classic.html',
  './felt/home.js?ui=99',
  './felt/limen.js?ui=111',
  './felt/connection.js?ui=108',
  './felt/direct.js?ui=107',
  './felt/shades.js?ui=99',
  './felt/balloon.webp',
  './felt/home.css?ui=112',
  './felt/sleep.js',
  './felt/air.webp',
  './felt/conflict.webp',
  './felt/curtain.webp',
  './felt/daisy.webp',
  './felt/dog.webp',
  './felt/evening.webp',
  './felt/heart.webp',
  './felt/islands.webp',
  './felt/kiss.webp',
  './felt/lamp.webp',
  './felt/lift.webp',
  './felt/studio.svg',
  './felt/light.webp',
  './felt/market.webp',
  './felt/moon.webp',
  './felt/mute.webp',
  './felt/night.webp',
  './felt/noon.webp',
  './felt/spring.webp',
  './felt/stock.webp',
  './felt/sun.webp',
  './felt/supplement.webp',
  './felt/toolbox.webp',
  './felt/travel.webp',
  './felt/wheel.webp',
  './manifest.webmanifest',
  './supplements/setup.html',
  './home-bg.jpg',
  './shared/supplements-v1.css',
  './shared/supplements-store-v1.js',
  './shared/supplements-v1.js',
  './shared/dog-calendar-core-v3.js?v=87',
  './shared/dog-status-v1.js?v=84',
  './shared/app-ui-v1.css',
  './shared/app-ui-v1.js',
  './shared/local-control-v1.js',
  './shared/lights-on-v1.js?ui=97',
  './shared/lights-on-v1.css?ui=78',
  './shared/lights-on-universe.js?scene=95',
  './shared/lights-on-universe.css',
  './shared/elevator-v1.css',
  './shared/elevator-v1.css?ui=98',
  './shared/elevator-v1.js?ui=98',
  './shared/elevator-v1.js',
  './shared/elevator-ascent-v1.js',
  './shared/particle-light-v1.js',
  './shared/scene-depth-v1.js',
  './shared/elevator-config-v1.js',
  './vendor/three.module.min.js',
  './vendor/three.core.min.js',
  './vendor/nebula-visuals-v2.js',
  './wheel/',
  './wheel/index.html',
  './wheel/style.css',
  './wheel/main.js',
  './wheel/scene.js',
  './wheel/audio.js',
  './wheel/wheel-core.js',
  './wheel/view-core.js',
  './wheel/background.js',
  './wheel/physics.js',
  './wheel/spatial-room.js',
  './wheel/room-motion.js',
  './wheel/portrait-core.js',
  './wheel/vendor/cannon-es.js',
  './wheel/assets/start.png',
  './wheel/assets/reward-bg.jpg',
  './stock/',
  './stock/index.html',
  './stock/bg.jpg',
  './islands/',
  './islands/index.html',
  './islands/about.html',
  './islands/buildings.js',
  './islands/caustics.js',
  './islands/characters.js',
  './islands/breach.js',
  './islands/offshore.js',
  './islands/coconut-effects.js',
  './islands/dynamics.js',
  './islands/gestures.js',
  './islands/journal-store.js',
  './islands/journal.css',
  './islands/journal.js',
  './islands/marine-assets.js',
  './islands/marine-models.js',
  './islands/marine-preload.js',
  './islands/marine.js',
  './islands/palms.js',
  './islands/radar.js',
  './islands/ratings-state.js',
  './islands/scene-layout.js',
  './islands/scene.js',
  './islands/reef-finish.js',
  './islands/reef-traffic.js',
  './islands/spray.js',
  './islands/shaders.js',
  './islands/shore-models.js',
  './islands/star-rating.css',
  './islands/star-rating.js',
  './islands/tables.js',
  './islands/terrain.js',
  './islands/vendor/BufferGeometryUtils.js',
  './islands/vendor/GLTFLoader.js',
  './islands/vendor/SkeletonUtils.js',
  './islands/water.js',
  './islands/whale-asset.js',
  './travel/',
  './travel/index.html',
  './travel/bg.jpg',
  './conflict/',
  './conflict/index.html',
  './conflict/bg-intro.jpg',
  './conflict/bg-snapshot.jpg',
  './smart-home/hyperion.html',
  './smart-home/aurora.html',
  './smart-home/chione.html',
  './smart-home/panel-mute.html',
  DEMO_PAGE,
  './smart-home/lights-preview.html',
  './licenses/blackhole-MIT.txt',
  './smart-home/hyperion-bg.jpg',
  './smart-home/aurora-bg.jpg',
  './smart-home/chione-bg.jpg',
  './icons/apple-touch-icon.png',
  './icons/icon-192x192.png',
  './icons/icon-512x512.png'
];

const INSTALLED_PAGES = new Set(ASSETS.filter(url => url.endsWith('/') || url.endsWith('.html'))
  .map(url => new URL(url, self.location.href).pathname));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const existed = (await caches.keys()).includes(CACHE);
    const cache = await caches.open(CACHE);
    try {
      await cache.addAll(ASSETS.map(url => new Request(new URL(url, self.location.href), {cache:'reload'})));
    } catch (error) {
      if (!existed) await caches.delete(CACHE);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter(k => k.startsWith('lw5-home-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  const scope = new URL(self.registration.scope);
  if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || url.pathname.includes('/api/')) return;
  // The shared calendar handles its own authenticated reads and refreshes.
  // Keep this whole route out of the home worker's offline cache.
  const calendar = new URL('dog-calendar/', scope).pathname;
  if (url.pathname === calendar.slice(0, -1) || url.pathname.startsWith(calendar)) return;
  if (url.pathname.endsWith('.mp4') || req.headers.has('range')) return;
  // Old links used timestamps to reload HTML. Keep one offline copy per page.
  if (url.pathname === new URL('sw.js', scope).pathname) return;
  const key = new URL(url);
  // All three scenes ship identical Three.js modules. Share one offline copy;
  // the manifest regression checks that their contents stay interchangeable.
  const relative = key.pathname.slice(scope.pathname.length);
  if (relative === 'felt/time.txt') return;
  if (relative === 'felt.html' || relative === 'duo.html' || relative === 'connect.html' || relative === 'steady.html') key.pathname = new URL('index.html',scope).pathname;
  const sharedThree = relative.match(/^(?:wheel|islands)\/vendor\/(three\.(?:module|core)\.min\.js)$/);
  if (sharedThree) key.pathname = new URL('vendor/' + sharedThree[1], scope).pathname;
  const navigation = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (navigation) {
    key.searchParams.delete('v');
    key.searchParams.delete('ts');
  }
  const installedPage = INSTALLED_PAGES.has(key.pathname);
  if (installedPage) key.search = '';
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key.href);
    // Keep an installed HTML shell and its scripts on the same release, including
    // when a newer install is incomplete. Query parameters remain in location.href.
    if (cached && (!navigation || installedPage)) return cached;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cached ? 3000 : 12000);
    try {
      const response = await fetch(req, {signal:controller.signal});
      if (!response.ok && cached) return cached;
      if (response.ok && response.type === 'basic') {
        event.waitUntil(cache.put(key.href, response.clone()).catch(() => {}));
      }
      return response;
    } catch (_) {
      if (cached) return cached;
      if (!navigation) return Response.error();
      return new Response('<!doctype html><html lang="zh-CN"><meta name="viewport" content="width=device-width,initial-scale=1"><title>暂时无法加载</title><body style="font-family:system-ui;padding:40px 24px;text-align:center"><h2>暂时无法加载页面</h2><p>请连接网络后重试</p><button onclick="location.reload()" style="padding:14px 24px">重试</button><p><a href="' + scope.pathname + '">返回主页</a></p></body></html>', {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
    } finally { clearTimeout(timer); }
  })());
});
