const CACHE_NAME = 'busbib-v299';
const PHOTO_CACHE_NAME = 'busbib-photos-v4';
const NAVIGATION_TIMEOUT_MS = 4000;
const PHOTO_CACHE_MAX_ENTRIES = 6; // max ± 4 MB aan foto's op het toestel
const PHOTO_CACHE_MAX_BYTES = 700 * 1024;
let photoCacheWrite = Promise.resolve();
const APP_SHELL_CACHE_KEY = '/index.html';
const CORE_ASSETS = [
  '/',
  APP_SHELL_CACHE_KEY,
  '/css/busbib.css?v=20261201-05',
  '/js/config.js?v=20261201-05',
  '/js/boot.js?v=20261201-05',
  '/js/translations.js?v=20261201-05',
  '/js/app.js?v=20261201-05',
  '/manifest.json',
  '/manifest-windows.json',
  '/media/brand/busbib-beeldmerk.svg',
  '/media/brand/icons/favicon.svg?v=5',
  '/media/brand/icons/apple-touch-icon.png',
  '/media/brand/icons/android-chrome-192x192.png',
  '/media/icons/navicon.png',
  '/media/icons/navicon_green.png',
  '/media/icons/hansea.png',
];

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

function isExternalLibraryRequest(href) {
  try {
    const url = new URL(href);
    return (url.hostname === 'unpkg.com' && url.pathname.startsWith('/leaflet/')) ||
      url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  } catch (_) {
    return false;
  }
}

function cacheInBackground(event, requestOrUrl, response) {
  if (!isHttpCacheRequest(requestOrUrl)) return;
  event.waitUntil(putInCache(requestOrUrl, response).catch(() => {}));
}

async function cacheVehiclePhoto(request, response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > PHOTO_CACHE_MAX_BYTES) return;
  if (!response.headers.get('content-type')?.startsWith('image/')) return;

  photoCacheWrite = photoCacheWrite.catch(error => {
    console.warn('Fotocache bijwerken mislukt', error);
  }).then(async () => {
    const cache = await caches.open(PHOTO_CACHE_NAME);
    await cache.put(request, response);
    const requests = await cache.keys();
    const excessCount = requests.length - PHOTO_CACHE_MAX_ENTRIES;
    if (excessCount > 0) {
      await Promise.all(requests.slice(0, excessCount).map((cachedRequest) => cache.delete(cachedRequest)));
    }
  });
  return photoCacheWrite;
}

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(CORE_ASSETS);
      await self.skipWaiting();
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
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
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
    event.respondWith(fetch(request).catch(() => caches.match(APP_SHELL_CACHE_KEY, { ignoreSearch: true })));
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
        if (response && response.ok) cacheInBackground(event, APP_SHELL_CACHE_KEY, response.clone());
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
        try { return await networkPromise; } catch (__) { return offlineTextResponse; }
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
      url.hostname === 'unpkg.com' && url.pathname.startsWith('/leaflet/') ||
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
    // Eigen bestanden: enkel de vaste app-bestanden (CORE_ASSETS) staan in de
    // cache. Gegevens (dataset, API) en andere bestanden gaan via het netwerk en
    // de gewone browsercache, zodat de site geen megabytes op het toestel achterlaat.
    const assetKey = `${url.pathname}${url.search}`;
    if (!isSameOriginStaticAsset || !CORE_ASSETS.includes(assetKey)) {
      return;
    }
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response && response.status === 200) cacheInBackground(event, request, response.clone());
        return response;
      }).catch(() => offlineTextResponse))
    );
  }
});

// ===== Windows 11-widget "BUSBIB Live" =====
const WIDGET_TAG = 'busbib-live';
const WIDGET_UPDATE_MS = 10 * 60 * 1000;

async function renderWidget(widget) {
  if (!self.widgets || !widget?.definition) return;
  const { tag, msAcTemplate, data } = widget.definition;
  const [template, payload] = await Promise.all([
    fetch(msAcTemplate, { cache: 'no-store' }).then(r => r.text()),
    fetch(data, { cache: 'no-store' }).then(r => r.text())
  ]);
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
  const urls = { open: '/?source=widget', search: '/?action=search&source=widget' };
  if (event.action === 'refresh') {
    event.waitUntil(refreshAllWidgets());
    return;
  }
  const target = urls[event.action] || urls.open;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(c => new URL(c.url).origin === self.location.origin);
    if (existing) {
      await existing.focus();
      if ('navigate' in existing) await existing.navigate(target);
    } else {
      await clients.openWindow(target);
    }
  })());
});

self.addEventListener('periodicsync', event => {
  if (event.tag === WIDGET_TAG) event.waitUntil(refreshAllWidgets());
});

// ===== Achtergrond: badge met meldingen voor favoriete lijnen =====
async function refreshAlertBadge() {
  if (!self.navigator || !('setAppBadge' in self.navigator)) return;
  const state = await caches.open('bbstate-v1');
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
