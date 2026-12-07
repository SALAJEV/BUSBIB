// Eén versie voor de hele app. index.html gebruikt dezelfde ?v=-waarde; vergeten aan te passen is geen
// probleem meer: app-bestanden worden altijd op de achtergrond ververst (stale-while-revalidate).
const VERSION = '20261208-03';
const CACHE_NAME = `busbib-${VERSION}`;
const PHOTO_CACHE_NAME = 'busbib-photos-v4';
const STATE_CACHE_NAME = 'bbstate-v1';
const SHARE_CACHE = 'bbshare-v1';
const NAVIGATION_TIMEOUT_MS = 4000;
const PHOTO_CACHE_MAX_ENTRIES = 6; // max ± 4 MB aan foto's op het toestel
const PHOTO_CACHE_MAX_BYTES = 700 * 1024;
const APP_SHELL_CACHE_KEY = '/index.html';
const OFFLINE_PAGE = '/offline.html';
// Vaste app-bestanden. Ze worden bewaard onder hun pad zonder ?v=, zodat elke versie in index.html werkt.
const CORE_ASSETS = [
  '/',
  APP_SHELL_CACHE_KEY,
  OFFLINE_PAGE,
  '/css/busbib.css',
  '/js/config.js',
  '/js/boot.js',
  '/js/translations.js',
  '/js/app.js',
  '/manifest.json',
  '/manifest-windows.json',
  '/media/brand/busbib-beeldmerk.svg',
  '/media/brand/icons/favicon.svg',
  '/media/brand/icons/apple-touch-icon.png',
  '/media/brand/icons/android-chrome-192x192.png',
  '/media/icons/navicon.png',
  '/media/icons/navicon_green.png',
  '/media/icons/hansea.png',
];
const CORE_PATHS = new Set(CORE_ASSETS);

function isHttpCacheRequest(requestOrUrl) {
  try {
    const requestUrl = requestOrUrl instanceof Request
      ? requestOrUrl.url
      : new URL(requestOrUrl, self.location.href).href;
    const protocol = new URL(requestUrl).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch (_) {
    return false;
  }
}

async function putInCache(requestOrUrl, response) {
  if (!isHttpCacheRequest(requestOrUrl)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(requestOrUrl, response);
}

// Cloudflare Pages stuurt /index.html en /offline.html door naar /en /offline. Een doorgestuurd antwoord
// mag niet als pagina gebruikt worden, dus bewaren we een "schone" kopie zonder doorverwijzing.
async function cleanResponse(response) {
  if (!response.redirected) return response;
  const body = await response.blob();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

function isExternalLibraryRequest(href) {
  try {
    const url = new URL(href);
    return (url.hostname === 'unpkg.com' && url.pathname.startsWith('/leaflet')) ||
      url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  } catch (_) {
    return false;
  }
}

function cacheInBackground(event, requestOrUrl, response) {
  if (!isHttpCacheRequest(requestOrUrl)) return;
  event.waitUntil(putInCache(requestOrUrl, response).catch(() => {}));
}

// Foto's worden één voor één weggeschreven. Elke schrijfactie vangt haar eigen fouten op,
// zodat één mislukte foto de volgende nooit blokkeert en de wachtrij nooit stilvalt.
let photoCacheQueue = Promise.resolve();
async function writeVehiclePhoto(request, response) {
  const cache = await caches.open(PHOTO_CACHE_NAME);
  await cache.put(request, response);
  const requests = await cache.keys();
  const excess = requests.length - PHOTO_CACHE_MAX_ENTRIES;
  for (let index = 0; index < excess; index += 1) {
    await cache.delete(requests[index]).catch(() => false);
  }
}
function cacheVehiclePhoto(request, response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > PHOTO_CACHE_MAX_BYTES) return Promise.resolve(false);
  if (!response.headers.get('content-type')?.startsWith('image/')) return Promise.resolve(false);
  const task = () => writeVehiclePhoto(request, response).then(() => true, (error) => {
    console.warn('Foto kon niet in de cache', error);
    return false;
  });
  const result = photoCacheQueue.then(task, task);
  photoCacheQueue = result.then(() => undefined, () => undefined);
  return result;
}

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Vers ophalen (met ?v= om de browsercache te omzeilen) en bewaren onder het gewone pad.
      await Promise.all(CORE_ASSETS.map(async (path) => {
        const response = await fetch(`${path}${path.includes('?') ? '&' : '?'}v=${VERSION}`, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        await cache.put(path, await cleanResponse(response));
      }));
      // Bij een eerste installatie meteen actief worden; bij een update wacht de nieuwe versie
      // tot de gebruiker op "Vernieuwen" tikt (zie SKIP_WAITING hieronder).
      if (!self.registration.active) await self.skipWaiting();
    })()
  );
});

// Activate event: clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (
            (cacheName.startsWith('busbib-') || cacheName.startsWith('busbibliotheek-')) &&
            cacheName !== CACHE_NAME &&
            cacheName !== PHOTO_CACHE_NAME
          ) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(async () => {
      // Oude losse bestanden uit vroegere versies opruimen: enkel de app-bestanden blijven.
      const cache = await caches.open(CACHE_NAME);
      const keep = new Set(CORE_ASSETS.map(asset => new URL(asset, self.location.origin).href));
      keep.add(new URL(APP_SHELL_CACHE_KEY, self.location.origin).href);
      const requests = await cache.keys();
      await Promise.all(requests.filter(request => !keep.has(request.url) && !isExternalLibraryRequest(request.url)).map(request => cache.delete(request)));
    }).then(() => self.registration.navigationPreload?.enable().catch(() => {}))
      .then(() => self.clients.claim())
      .then(() => refreshAllWidgets().catch(() => {}))
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const offlineTextResponse = new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=UTF-8' }
  });

  if (url.searchParams.has('network-check')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(() => new Response(null, { status: 204, statusText: 'No Content' }))
        .catch(() => new Response(null, { status: 503, statusText: 'Offline' }))
    );
    return;
  }

  // Delen naar BUSBIB (Windows/Android deelmenu): foto's gaan naar het insturen-formulier, tekst/links naar de zoekbalk.
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share-target') {
    event.respondWith((async () => {
      try {
        const form = await request.formData();
        const file = form.getAll('photo').find(item => item && typeof item === 'object' && /^image\//i.test(item.type || ''));
        if (file) {
          const store = await caches.open(SHARE_CACHE);
          await store.put('/__bb/shared-photo', new Response(file, { headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name || 'foto.jpg') } }));
          return Response.redirect('/?action=sharedphoto&source=share', 303);
        }
        const target = new URL('/', self.location.origin);
        ['shared_title', 'shared', 'shared_url'].forEach(key => {
          const value = form.get(key);
          if (typeof value === 'string' && value.trim()) target.searchParams.set(key, value.slice(0, 500));
        });
        return Response.redirect(target.href, 303);
      } catch (error) {
        return Response.redirect('/', 303);
      }
    })());
    return;
  }

  if (request.method !== 'GET') {
    return;
  }

  const isVehiclePhotoRequest =
    url.origin === self.location.origin &&
    url.pathname.startsWith('/media/photos/');

  if (isVehiclePhotoRequest) {
    if (request.headers.has('range')) return;
    const photoKey = request.url;
    event.respondWith(
      caches.open(PHOTO_CACHE_NAME).then(cache => cache.match(photoKey)).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (response && response.status === 200) {
            event.waitUntil(cacheVehiclePhoto(photoKey, response.clone()).catch(error => console.warn('Fotocache opslaan mislukt', error)));
          }
          return response;
        }).catch(() => offlineTextResponse);
      })
    );
    return;
  }

  // Losse pagina's (zoals /privacy) zijn geen app-shell: gewoon van het netwerk halen
  if (request.mode === 'navigate' && /^\/privacy(?:\.html)?\/?$/.test(new URL(request.url).pathname)) {
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }

  // HTML navigation: network first (with preload and timeout) and cached shell fallback
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cachedShell = () => caches.match(APP_SHELL_CACHE_KEY, { ignoreSearch: true });
      const networkPromise = (async () => {
        const preload = event.preloadResponse ? await event.preloadResponse : null;
        return preload || fetch(request, { cache: 'no-store' });
      })();
      networkPromise.then(response => {
        if (response && response.ok && !response.redirected) cacheInBackground(event, APP_SHELL_CACHE_KEY, response.clone());
      }).catch(() => {});

      try {
        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), NAVIGATION_TIMEOUT_MS)
        );
        const response = await Promise.race([networkPromise, timeout]);
        if (response && (response.ok || !(await cachedShell()))) return response;
        return (await cachedShell()) || response;
      } catch (_) {
        // Slow or failed network: prefer the cached shell, otherwise keep waiting for the network
        const cached = await cachedShell();
        if (cached) return cached;
        try { return await networkPromise; } catch (__) { return offlinePage(); }
      }
    })());
    return;
  }

  if (url.pathname.includes('/api')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).catch(() =>
        new Response(JSON.stringify({ error: 'Realtime tijdelijk niet beschikbaar' }), {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' }
        })
      )
    );
    return;
  }

  if (request.cache === 'no-store') {
    event.respondWith(fetch(request).catch(() => offlineTextResponse));
    return;
  }

  const isSameOriginStaticAsset =
    url.origin === self.location.origin &&
    !url.pathname.includes('/api') &&
    !url.pathname.startsWith('/media/');


  // External calls: network first, fallback to cache
  if (url.hostname !== self.location.hostname) {
    const cacheExternalAsset =
      url.hostname === 'unpkg.com' && url.pathname.startsWith('/leaflet') ||
      url.hostname === 'fonts.googleapis.com' ||
      url.hostname === 'fonts.gstatic.com';
    if (!cacheExternalAsset) return;
    event.respondWith(
      fetch(request)
        .then(response => {
          // Cache successful responses
          if (response && response.status === 200) {
            const clonedResponse = response.clone();
            cacheInBackground(event, request, clonedResponse);
          }
          return response;
        })
        .catch(() => {
          // Fall back to cache if network fails
          return caches.match(request).then(cached => cached || offlineTextResponse);
        })
    );
  } else {
    // Eigen bestanden: enkel de vaste app-bestanden staan in de cache (onder hun pad zonder ?v=).
    // Antwoord meteen uit de cache en haal op de achtergrond de nieuwste versie op (stale-while-revalidate).
    // Gegevens (dataset, API) en andere bestanden gaan via het netwerk en de gewone browsercache.
    if (!isSameOriginStaticAsset || !CORE_PATHS.has(url.pathname)) {
      return;
    }
    const cacheKey = url.pathname;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(cacheKey);
      const network = fetch(request, { cache: 'no-cache' }).then(response => {
        if (response && response.status === 200) return cache.put(cacheKey, response.clone()).then(() => response);
        return response;
      });
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      try { return await network; } catch (_) { return offlineTextResponse; }
    })());
  }
});

async function offlinePage() {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(OFFLINE_PAGE))
    || (await cache.match(APP_SHELL_CACHE_KEY))
    || new Response('<!doctype html><meta charset="utf-8"><title>Offline – BUSBIB</title><p>Je bent offline.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ===== Windows 11-widget "BUSBIB Live" =====
const WIDGET_TAG = 'busbib-live';
const WIDGET_UPDATE_MS = 10 * 60 * 1000;

async function fetchTextWithRetry(url, attempts = 2) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
  throw lastError;
}

// Haalt template en gegevens op (met een tweede poging). Lukt dat niet, dan toont de widget
// de laatste goede gegevens, zonder "Nu live", zodat hij nooit leeg of kapot is.
async function renderWidget(widget) {
  if (!self.widgets || !widget?.definition) return;
  const { tag, msAcTemplate, data } = widget.definition;
  const state = await caches.open(STATE_CACHE_NAME);
  const templateKey = '/__bb/widget-template.json';
  const dataKey = '/__bb/widget-data.json';
  let template;
  try {
    template = await fetchTextWithRetry(msAcTemplate);
    await state.put(templateKey, new Response(template));
  } catch (_) {
    const cached = await state.match(templateKey);
    if (!cached) return;
    template = await cached.text();
  }
  let payload;
  try {
    payload = await fetchTextWithRetry(data);
    JSON.parse(payload);
    await state.put(dataKey, new Response(payload));
  } catch (_) {
    const cached = await state.match(dataKey);
    if (!cached) return;
    try {
      const stale = JSON.parse(await cached.text());
      stale.isLive = false;
      payload = JSON.stringify(stale);
    } catch (__) {
      return;
    }
  }
  await self.widgets.updateByTag(tag, { template, data: payload });
}

async function refreshAllWidgets() {
  if (!self.widgets) return;
  const widget = await self.widgets.getByTag(WIDGET_TAG).catch(() => null);
  if (widget) await renderWidget(widget);
}

self.addEventListener('widgetinstall', event => {
  event.waitUntil((async () => {
    await renderWidget(event.widget);
    try {
      if (self.registration.periodicSync) {
        await self.registration.periodicSync.register(WIDGET_TAG, { minInterval: WIDGET_UPDATE_MS });
      }
    } catch (_) {}
  })());
});

self.addEventListener('widgetresume', event => {
  event.waitUntil(renderWidget(event.widget));
});

self.addEventListener('widgetuninstall', event => {
  event.waitUntil((async () => {
    try {
      const remaining = await self.widgets.getByTag(WIDGET_TAG);
      if ((!remaining || !remaining.instances?.length) && self.registration.periodicSync) {
        await self.registration.periodicSync.unregister(WIDGET_TAG);
      }
    } catch (_) {}
  })());
});

self.addEventListener('widgetclick', event => {
  const urls = { open: '/?source=widget', search: '/?action=search&source=widget', map: '/map?source=widget', line: '/line?source=widget', stop: '/stop?source=widget', random: '/?action=random&source=widget' };
  if (event.action === 'refresh') {
    event.waitUntil(refreshAllWidgets());
    return;
  }
  const target = urls[event.action] || urls.open;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(c => new URL(c.url).origin === self.location.origin);
    // Bestaand app-venster hergebruiken; lukt navigeren niet (bv. niet door deze service worker beheerd), dan een nieuw venster.
    if (existing) {
      try {
        await existing.focus();
        if ('navigate' in existing && await existing.navigate(target)) return;
      } catch (_) {}
    }
    await clients.openWindow(target);
  })());
});

self.addEventListener('periodicsync', event => {
  if (event.tag === WIDGET_TAG) event.waitUntil(refreshAllWidgets());
});

// ===== Achtergrond: badge met meldingen voor favoriete lijnen =====
async function refreshAlertBadge() {
  if (!self.navigator || !('setAppBadge' in self.navigator)) return;
  const state = await caches.open(STATE_CACHE_NAME);
  const stored = await state.match('/__bb/favorite-lines.json');
  const ids = stored ? await stored.json().catch(() => []) : [];
  if (!ids.length) { await self.navigator.clearAppBadge().catch(() => {}); return; }
  const norm = (v) => String(v || '').trim().toLowerCase();
  const wanted = new Set(ids.map(norm));
  const response = await fetch('/api?resource=gtfsalerts&format=json', { cache: 'no-store' });
  if (!response.ok) return;
  const data = await response.json();
  const entities = Array.isArray(data?.entity) ? data.entity : Array.isArray(data?.entities) ? data.entities : [];
  const now = Date.now() / 1000;
  const count = entities.filter((entity) => {
    const alert = entity?.alert;
    if (!alert) return false;
    const periods = alert.activePeriod || alert.active_period || [];
    if (periods.length && !periods.some((p) => (!p.start || Number(p.start) <= now) && (!p.end || Number(p.end) >= now))) return false;
    const selectors = alert.informedEntity || alert.informed_entity || [];
    return selectors.some((s) => wanted.has(norm(s.routeId || s.route_id || s.trip?.routeId || s.trip?.route_id)));
  }).length;
  if (count > 0) await self.navigator.setAppBadge(count).catch(() => {});
  else await self.navigator.clearAppBadge().catch(() => {});
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'busbib-alerts') event.waitUntil(refreshAlertBadge().catch(() => {}));
});
