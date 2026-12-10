import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import webpush from 'web-push';
import { openStore } from './store.js';
import { TAXI_STANDS, SCHEDULED_ROUTES, DRIVERS_DIRECTORY } from './data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function createApp(options = {}) {
  if (process.env.NODE_ENV === 'production' && (!process.env.DATABASE_URL || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY)) {
    throw new Error('Producción requiere DATABASE_URL y ambas claves VAPID en variables privadas.');
  }
  const store = await openStore({ databaseUrl: process.env.DATABASE_URL, databasePath: process.env.DATABASE_PATH, ...options });
  const app = express();
  app.locals.store = store;
  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json({ limit: '16kb' }));
  app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.get(['/sw.js', '/config.js'], (_req, res, next) => { res.setHeader('Cache-Control', 'no-cache'); next(); });
  app.use(express.static(PUBLIC_DIR));

  // Almacén en memoria para sincronización idempotente (C8) y suscripciones Push (C10)

  // Claves VAPID desde variables de entorno o generadas en memoria (nunca hardcodeadas)
  const vapidKeys =
    process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
      ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
      : (await store.get('settings', 'vapid')) || webpush.generateVAPIDKeys();
  if (!process.env.VAPID_PRIVATE_KEY) await store.put('settings', 'vapid', vapidKeys);

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:soporte@sierramovil.mx',
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Sierra Móvil PWA', version: '1.2.0', storage: store.kind, timestamp: new Date().toISOString() });
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({ stands: TAXI_STANDS, routes: SCHEDULED_ROUTES, drivers: DRIVERS_DIRECTORY });
  });

  // C5: Ficha SSR hidratada
  app.get('/ficha/:id', (req, res) => {
    const route = SCHEDULED_ROUTES.find((r) => r.id === req.params.id);
    if (!route) {
      return res.status(404).send('<h1>Ruta no encontrada</h1><a href="/">Volver a Sierra Móvil</a>');
    }
    const safeJson = JSON.stringify(route).replace(/</g, '\\u003c');
    const appUrl = process.env.PUBLIC_APP_URL || '/';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#0f766e" />
  <title>${escapeHtml(route.name)} — Ficha SSR | Sierra Móvil</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <img src="/icons/icon-192.png" alt="Sierra Móvil" />
      <span>Sierra Móvil · Ficha SSR</span>
    </div>
    <a class="btn btn-accent btn-sm" href="${escapeHtml(appUrl)}">Volver al inicio</a>
  </header>
  <main class="container">
    <article class="card">
      <span class="badge">${escapeHtml(route.category)}</span>
      <h1>${escapeHtml(route.name)}</h1>
      <p class="muted">${escapeHtml(route.operator)} · Estado: <strong>${escapeHtml(route.status)}</strong></p>
      <p><strong>Origen:</strong> ${escapeHtml(route.origin)}<br />
         <strong>Destino:</strong> ${escapeHtml(route.destination)}<br />
         <strong>Horarios:</strong> ${escapeHtml(route.schedule)}<br />
         <strong>Duración estimada:</strong> ${escapeHtml(route.duration)}<br />
         <strong>Tarifa:</strong> $${escapeHtml(route.fareMxn)} MXN</p>
      <h3>Paradas principales</h3>
      <ul>${route.stops.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
      <p class="muted">${escapeHtml(route.notes)}</p>
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:1rem;">
        <button id="hydrate-fav" class="btn btn-primary" type="button" disabled>Preparando favoritos...</button>
        <span id="hydrate-status" class="muted"></span>
      </div>
    </article>
  </main>
  <script>window.__INITIAL_DATA__ = ${safeJson};</script>
  <script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);</script>
  <script src="/db.js"></script>
  <script>
    (async () => {
      const data = window.__INITIAL_DATA__;
      const btn = document.getElementById('hydrate-fav');
      const status = document.getElementById('hydrate-status');
      const favs = await window.SierraDB.getFavorites();
      let isFav = favs.some((f) => f.id === data.id);
      const syncLabel = () => {
        btn.textContent = isFav ? 'Quitar de favoritos (IndexedDB)' : 'Guardar en favoritos (IndexedDB)';
      };
      syncLabel();
      btn.addEventListener('click', async () => {
        isFav = await window.SierraDB.toggleFavorite({ id: data.id, name: data.name, kind: 'route' });
        syncLabel();
        status.textContent = isFav ? 'Ficha hidratada y guardada offline.' : 'Eliminada de favoritos.';
      });
      btn.disabled = false;
    })();
  </script>
</body>
</html>`);
  });

  // C8: Background Sync idempotente (sin duplicados)
  app.post('/api/sync/requests', async (req, res) => {
    const { idempotencyKey, passenger, origin, destination, notes, createdAt } = req.body || {};
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(idempotencyKey || '') ||
      ![passenger, origin, destination].every(value => typeof value === 'string' && value.trim() && value.length <= 200) ||
      (notes !== undefined && (typeof notes !== 'string' || notes.length > 1000))) {
      return res.status(400).json({ ok: false, error: 'Faltan campos requeridos o idempotencyKey.' });
    }
    const record = {
      idempotencyKey,
      passenger: String(passenger),
      origin: String(origin),
      destination: String(destination),
      notes: String(notes || ''),
      createdAt: createdAt || new Date().toISOString(),
      syncedAt: new Date().toISOString()
    };
    const inserted = await store.insert('requests', idempotencyKey, record);
    return res.status(inserted ? 201 : 200).json({ ok: true, deduplicated: !inserted, idempotencyKey, total: (await store.all('requests')).length });
  });

  app.get('/api/sync/requests', async (_req, res) => {
    res.json({ total: (await store.all('requests')).length });
  });

  // C10: Push Notifications
  app.get('/api/push/public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const sub = req.body;
    let endpoint;
    try { endpoint = new URL(sub?.endpoint); } catch { /* validación abajo */ }
    const validHost = endpoint && (endpoint.hostname === 'fcm.googleapis.com' || endpoint.hostname === 'web.push.apple.com' || endpoint.hostname.endsWith('.push.apple.com') || endpoint.hostname.endsWith('.push.services.mozilla.com'));
    if (endpoint?.protocol !== 'https:' || !validHost || !sub?.keys?.p256dh || !sub?.keys?.auth) return res.status(400).json({ ok: false, error: 'Suscripción inválida.' });
    await store.put('subscriptions', sub.endpoint, sub);
    res.status(201).json({ ok: true });
  });

  app.post('/api/push/send', async (req, res) => {
    const sub = typeof req.body?.subscriptionEndpoint === 'string' && await store.get('subscriptions', req.body.subscriptionEndpoint);
    if (!sub) return res.status(400).json({ ok: false, error: 'Activa las alertas en este dispositivo antes de probarlas.' });
    const payload = JSON.stringify({
      title: 'Sierra Móvil — Aviso de Ruta',
      body: 'Próxima salida Jalpan — Querétaro. Consulta los horarios de Sierra Móvil.',
      url: '/'
    });
    try {
      await (options.sendNotification || webpush.sendNotification.bind(webpush))(sub, payload);
      return res.json({ ok: true, sent: 1 });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) await store.delete('subscriptions', sub.endpoint);
      return res.status(502).json({ ok: false, error: 'El proveedor Push no entregó el mensaje; puedes reintentar.' });
    }
  });

  app.use((error, _req, res, _next) => {
    res.status(error.status === 400 ? 400 : 500).json({ ok: false, error: 'No se pudo procesar la solicitud.' });
  });

  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const app = await createApp();
  app.listen(port, () => {
    console.log(`Sierra Móvil PWA escuchando en http://localhost:${port}`);
  });
}
