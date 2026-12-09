import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import webpush from 'web-push';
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

export function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  // Almacén en memoria para sincronización idempotente (C8) y suscripciones Push (C10)
  const syncedRequests = new Map();
  const pushSubscriptions = new Map();

  // Claves VAPID desde variables de entorno o generadas en memoria (nunca hardcodeadas)
  const vapidKeys =
    process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
      ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
      : webpush.generateVAPIDKeys();

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:soporte@sierramovil.mx',
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Sierra Móvil PWA', timestamp: new Date().toISOString() });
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
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#0f3d2e" />
  <title>${escapeHtml(route.name)} — Ficha SSR | Sierra Móvil</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <img src="/icons/icon-192.png" alt="Sierra Móvil" />
      <span>Sierra Móvil · Ficha SSR</span>
    </div>
    <a class="btn btn-accent btn-sm" href="/">Volver al inicio</a>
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
        <button id="hydrate-fav" class="btn btn-primary" type="button">Guardar en favoritos (IndexedDB)</button>
        <span id="hydrate-status" class="muted"></span>
      </div>
    </article>
  </main>
  <script>window.__INITIAL_DATA__ = ${safeJson};</script>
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
    })();
  </script>
</body>
</html>`);
  });

  // C8: Background Sync idempotente (sin duplicados)
  app.post('/api/sync/requests', (req, res) => {
    const { idempotencyKey, passenger, origin, destination, notes, createdAt } = req.body || {};
    if (!idempotencyKey || !passenger || !origin || !destination) {
      return res.status(400).json({ ok: false, error: 'Faltan campos requeridos o idempotencyKey.' });
    }
    if (syncedRequests.has(idempotencyKey)) {
      return res.status(200).json({
        ok: true,
        deduplicated: true,
        item: syncedRequests.get(idempotencyKey),
        total: syncedRequests.size
      });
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
    syncedRequests.set(idempotencyKey, record);
    return res.status(201).json({ ok: true, deduplicated: false, item: record, total: syncedRequests.size });
  });

  app.get('/api/sync/requests', (_req, res) => {
    res.json({ items: Array.from(syncedRequests.values()) });
  });

  // C10: Push Notifications
  app.get('/api/push/public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const sub = req.body;
    if (!sub?.endpoint) return res.status(400).json({ ok: false, error: 'Suscripción inválida.' });
    pushSubscriptions.set(sub.endpoint, sub);
    res.status(201).json({ ok: true, subscribers: pushSubscriptions.size });
  });

  app.post('/api/push/send', async (req, res) => {
    const payload = JSON.stringify({
      title: req.body?.title || 'Sierra Móvil — Aviso de Ruta',
      body: req.body?.body || 'Tu unidad en Sierra Gorda está próxima a salir.',
      url: '/'
    });
    let sent = 0;
    for (const [endpoint, sub] of pushSubscriptions.entries()) {
      try {
        await webpush.sendNotification(sub, payload);
        sent++;
      } catch {
        pushSubscriptions.delete(endpoint);
      }
    }
    res.json({ ok: true, sent, activeSubscribers: pushSubscriptions.size });
  });

  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Sierra Móvil PWA escuchando en http://localhost:${port}`);
  });
}
