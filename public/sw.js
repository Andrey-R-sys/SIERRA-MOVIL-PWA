importScripts('./config.js', './connection.js', './db.js');

const CACHE_VERSION = 'v1.2.1';
const STATIC_CACHE = `sierra-static-${CACHE_VERSION}`;
const DATA_CACHE = `sierra-data-${CACHE_VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './offline.html',
  './styles.css',
  './theme.js',
  './db.js',
  './app.js',
  './config.js',
  './connection.js',
  './map.js',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './data/catalog.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => /^sierra-(static|data)-/.test(key) && key !== STATIC_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// C4: Estrategias de caché (Cache First para estáticos, Network First para datos y fichas SSR)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isLocal = url.origin === self.location.origin;
  const isBackend = url.origin === self.SierraConnection.origin;
  if (!isLocal && !isBackend) return;
  if (isLocal && url.pathname.endsWith('/config.js')) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }

  // Network First para API y fichas SSR
  if ((isBackend && url.pathname === '/api/catalog') || (isLocal && url.pathname.startsWith('/ficha/'))) {
    event.respondWith(
      fetch(request, { signal: AbortSignal.timeout(8000) })
        .then(async (response) => {
          if (!response.ok) throw new Error('Servicio no disponible');
          if (response.ok) {
            const copy = response.clone();
            await (await caches.open(DATA_CACHE)).put(request, copy);
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (request.mode === 'navigate'
          ? caches.match('./offline.html')
          : new Response(JSON.stringify({ error: 'Sin catálogo en caché' }), { status: 503, headers: { 'Content-Type': 'application/json' } })))
    );
    return;
  }
  if (!isLocal || url.pathname.startsWith('/api/')) return;

  // Navegación SPA: Network First con fallback a App Shell cacheado y offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('./index.html').then((r) => r || caches.match('./offline.html')))
    );
    return;
  }

  // Cache First para recursos estáticos
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

// C9: Actualización controlada del Service Worker
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// C8: Background Sync sin duplicados
async function flushSyncQueue() {
  const queue = await self.SierraDB.getSyncQueue();
  for (const item of queue) {
    try {
      const res = await fetch(self.SierraConnection.url('/api/sync/requests'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) {
        await self.SierraDB.removeSyncItem(item.idempotencyKey);
      }
    } catch {
      // Se reintentará en el siguiente ciclo de sincronización
    }
  }
  const remaining = await self.SierraDB.getSyncQueue();
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  clients.forEach((client) => client.postMessage({ type: 'SYNC_COMPLETED', pending: remaining.length }));
  // Rechazar waitUntil permite que el navegador reprograme el evento fallido.
  if (remaining.length) throw new Error('Quedan solicitudes pendientes; reintentar sincronización.');
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-sierra-requests') {
    event.waitUntil(flushSyncQueue());
  }
});

// C10: Notificaciones Push de Sierra Móvil
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Sierra Móvil — Aviso de Ruta',
    body: 'Consulta tus horarios y unidades disponibles en la Sierra Gorda.',
    url: './index.html'
  };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      data: { url: payload.url || './index.html' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
