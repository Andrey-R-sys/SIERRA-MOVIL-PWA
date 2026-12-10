import path from 'node:path';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import webpush from 'web-push';
import { openStore } from './store.js';
import { TAXI_STANDS, SCHEDULED_ROUTES, DRIVERS_DIRECTORY } from './data.js';
import project from '../package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasBearer(req, expected) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') || '');
  if (!match) return false;
  const digest = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(match[1]), digest(expected));
}

function createPushQuota(maxPerMinute, now) {
  const attempts = new Map();
  let currentMinute;
  return (key) => {
    const minute = Math.floor(now() / 60000);
    if (minute !== currentMinute) {
      attempts.clear();
      currentMinute = minute;
    }
    const count = attempts.get(key) || 0;
    if (count >= maxPerMinute || (!attempts.has(key) && attempts.size >= 10000)) return false;
    attempts.set(key, count + 1);
    return true;
  };
}

function pushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  let endpoint;
  try { endpoint = new URL(value); } catch { return null; }
  const host = endpoint.hostname;
  const knownProvider = host === 'fcm.googleapis.com' || host === 'web.push.apple.com'
    || host.endsWith('.push.apple.com') || host.endsWith('.push.services.mozilla.com')
    || host.endsWith('.notify.windows.com');
  if (!knownProvider || endpoint.protocol !== 'https:' || endpoint.port
      || endpoint.username || endpoint.password || endpoint.hash) return null;
  return endpoint.href;
}

function pushKey(value, length, prefix) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  const canonical = bytes.toString('base64url');
  if (bytes.length !== length || (prefix !== undefined && bytes[0] !== prefix)
      || value.replace(/=+$/, '') !== canonical) return null;
  return canonical;
}

function pushCapability(privateKey, subscription) {
  const { endpoint, keys } = subscription;
  return createHmac('sha256', privateKey)
    .update(JSON.stringify(['sierra:push-test', endpoint, keys.p256dh, keys.auth]))
    .digest('base64url');
}

async function insertSyncRequest(store, data, collection = 'requests') {
  const { idempotencyKey, passenger, origin, destination, notes, createdAt } = data;
  const record = {
    idempotencyKey,
    passenger,
    origin,
    destination,
    notes: notes || '',
    createdAt: createdAt || new Date().toISOString(),
    syncedAt: new Date().toISOString()
  };
  return await store.insert(collection, idempotencyKey, record) ? 201 : 200;
}

export async function createApp(options = {}) {
  const production = process.env.NODE_ENV === 'production';
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  if (production && !databaseUrl) {
    throw new Error('Producción requiere DATABASE_URL para almacenar solicitudes y suscripciones de forma persistente.');
  }
  if (Boolean(publicKey) !== Boolean(privateKey)) {
    throw new Error('Configura ambas claves VAPID o deja ambas vacías para generarlas en la base de datos.');
  }
  const store = await openStore({ databaseUrl, databasePath: options.databasePath ?? process.env.DATABASE_PATH });
  let vapidDetails;
  try {
    const keys = publicKey ? { publicKey, privateKey } : await store.getOrCreate('settings', 'vapid', webpush.generateVAPIDKeys);
    vapidDetails = { subject: process.env.VAPID_SUBJECT || 'mailto:soporte@sierramovil.mx', ...keys };
    webpush.setVapidDetails(vapidDetails.subject, vapidDetails.publicKey, vapidDetails.privateKey);
  } catch (error) {
    await store.close();
    throw error;
  }

  const now = options.now ?? Date.now;
  const subscribeQuota = createPushQuota(8, now);
  const sendIpQuota = createPushQuota(6, now);
  const sendSubscriptionQuota = createPushQuota(1, now);
  const verificationToken = options.verificationToken ?? process.env.PWA_TEST_TOKEN;
  const app = express();
  app.locals.store = store;
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.CORS_ORIGIN || (production ? false : '*') }));
  app.use(express.json({ limit: '16kb' }));
  app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.get(['/sw.js', '/config.js'], (_req, res, next) => { res.setHeader('Cache-Control', 'no-cache'); next(); });
  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Sierra Móvil PWA', version: project.version, storage: store.kind, timestamp: new Date().toISOString() });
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
    const status = await insertSyncRequest(store, { idempotencyKey, passenger, origin, destination, notes, createdAt });
    return res.status(status).json({ ok: true, deduplicated: status === 200, idempotencyKey, total: await store.count('requests') });
  });

  app.get('/api/sync/requests', async (_req, res) => {
    res.json({ total: await store.count('requests') });
  });

  app.post('/api/verification/sync', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!verificationToken) return res.sendStatus(404);
    if (!hasBearer(req, verificationToken)) return res.status(401).json({ ok: false, error: 'Autorización requerida.' });
    const idempotencyKey = randomUUID();
    const collection = 'verification:' + idempotencyKey;
    const probe = {
      idempotencyKey,
      passenger: 'Verificación automática',
      origin: 'Origen de prueba',
      destination: 'Destino de prueba'
    };
    let firstStatus, replayStatus, count;
    try {
      firstStatus = await insertSyncRequest(store, probe, collection);
      replayStatus = await insertSyncRequest(store, probe, collection);
      count = await store.count(collection);
    } finally {
      await store.delete(collection, idempotencyKey);
    }
    const ok = firstStatus === 201 && replayStatus === 200 && count === 1;
    const storage = store.kind === 'postgresql' ? 'postgres' : 'sqlite';
    return res.status(ok ? 200 : 500).json({ ok, storage, firstStatus, replayStatus, count, isolated: true });
  });

  // C10: Push Notifications
  app.get('/api/push/public-key', (_req, res) => {
    res.json({ publicKey: vapidDetails.publicKey });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!subscribeQuota(req.ip)) {
      return res.set('Retry-After', '60').status(429).json({ ok: false, error: 'Intenta registrar las alertas en un minuto.' });
    }
    const endpoint = pushEndpoint(req.body?.endpoint);
    const p256dh = pushKey(req.body?.keys?.p256dh, 65, 4);
    const auth = pushKey(req.body?.keys?.auth, 16);
    if (!endpoint || !p256dh || !auth) return res.status(400).json({ ok: false, error: 'Suscripción inválida.' });

    const subscription = { endpoint, keys: { p256dh, auth } };
    const created = await store.insert('subscriptions', endpoint, subscription);
    const saved = created ? subscription : await store.get('subscriptions', endpoint);
    if (!saved || pushKey(saved.keys?.p256dh, 65, 4) !== p256dh || pushKey(saved.keys?.auth, 16) !== auth) {
      return res.status(409).json({ ok: false, error: 'La suscripción registrada tiene claves diferentes.' });
    }
    const testToken = pushCapability(vapidDetails.privateKey, saved);
    return res.status(created ? 201 : 200).json({ ok: true, testToken });
  });

  app.post('/api/push/send', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const endpoint = pushEndpoint(req.body?.subscriptionEndpoint);
    if (!endpoint) return res.status(400).json({ ok: false, error: 'Activa las alertas en este dispositivo antes de probarlas.' });
    if (!sendIpQuota(req.ip)) {
      return res.set('Retry-After', '60').status(429).json({ ok: false, error: 'Espera un minuto antes de enviar otra alerta.' });
    }
    const sub = await store.get('subscriptions', endpoint);
    if (!sub || !hasBearer(req, pushCapability(vapidDetails.privateKey, sub))) {
      return res.status(401).json({ ok: false, error: 'Autorización de suscripción requerida.' });
    }
    if (!sendSubscriptionQuota(endpoint)) {
      return res.set('Retry-After', '60').status(429).json({ ok: false, error: 'Este dispositivo ya solicitó una alerta este minuto.' });
    }
    const payload = JSON.stringify({
      title: 'Sierra Móvil — Aviso de Ruta',
      body: 'Próxima salida Jalpan — Querétaro. Consulta los horarios de Sierra Móvil.',
      url: process.env.PUBLIC_APP_URL || './index.html'
    });
    try {
      const send = options.sendNotification || webpush.sendNotification;
      await send(sub, payload, { vapidDetails, TTL: 60, timeout: 10000 });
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
  app.listen(port, '0.0.0.0', () => {
    console.log(`Sierra Móvil PWA escuchando en http://localhost:${port}`);
  });
}
