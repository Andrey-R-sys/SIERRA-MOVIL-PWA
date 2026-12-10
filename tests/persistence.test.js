import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';
import pg from 'pg';

async function serve(options = {}) {
  const app = await createApp({ databasePath: ':memory:', ...options });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return {
    app,
    url: `http://127.0.0.1:${server.address().port}`,
    async close() { await new Promise(resolve => server.close(resolve)); await app.locals.store.close(); }
  };
}
const request = { idempotencyKey: 'persistencia-uuid-001', passenger: 'Persona de prueba', origin: 'Jalpan', destination: 'Pinal' };
const post = (server, endpoint, body) => fetch(server.url + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/evidencia-no-real', keys: { p256dh: 'clave-publica-de-prueba', auth: 'autenticacion-de-prueba' } };

test('C8/C10: solicitudes, suscripciones y VAPID sobreviven al reinicio del proceso', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'sierra-persistence-'));
  let server;
  try {
    server = await serve({ databasePath: path.join(directory, 'test.sqlite') });
    assert.equal((await (await post(server, '/api/sync/requests', request)).json()).deduplicated, false);
    const key = await fetch(server.url + '/api/push/public-key').then(r => r.json());
    assert.equal((await post(server, '/api/push/subscribe', subscription)).status, 201);
    await server.close(); server = null;
    server = await serve({ databasePath: path.join(directory, 'test.sqlite') });
    const retry = await (await post(server, '/api/sync/requests', request)).json();
    assert.equal(retry.deduplicated, true);
    assert.equal(retry.total, 1);
    assert.deepEqual(await fetch(server.url + '/api/push/public-key').then(r => r.json()), key);
    assert.equal((await server.app.locals.store.all('subscriptions')).length, 1);
  } finally { if (server) await server.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('C8: veinte reintentos concurrentes producen un solo registro', async () => {
  const server = await serve();
  try {
    const results = await Promise.all(Array.from({ length: 20 }, () => post(server, '/api/sync/requests', request)));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    assert.equal(results.filter(r => r.status === 200).length, 19);
    assert.equal((await server.app.locals.store.all('requests')).length, 1);
  } finally { await server.close(); }
});

test('C8: campos inválidos son rechazados y el listado no expone datos personales', async () => {
  const server = await serve();
  try {
    for (const invalid of [{}, { ...request, passenger: '  ' }, { ...request, origin: {} }, { ...request, notes: 'x'.repeat(1001) }]) {
      assert.equal((await post(server, '/api/sync/requests', invalid)).status, 400);
    }
    await post(server, '/api/sync/requests', request);
    assert.deepEqual(await fetch(server.url + '/api/sync/requests').then(r => r.json()), { total: 1 });
  } finally { await server.close(); }
});

test('C10: suscripciones inválidas y envíos sin destinatario se rechazan', async () => {
  const server = await serve();
  try {
    for (const invalid of [{}, { ...subscription, endpoint: 'http://127.0.0.1/internal' }, { ...subscription, keys: {} }]) {
      assert.equal((await post(server, '/api/push/subscribe', invalid)).status, 400);
    }
    assert.equal((await post(server, '/api/push/send', {})).status, 400);
  } finally { await server.close(); }
});

test('C10: entrega controlada conserva suscripciones ante fallo temporal y elimina solo las expiradas', async () => {
  let mode = 'success';
  let sentPayload;
  const server = await serve({ sendNotification: async (_subscription, payload) => {
    if (mode !== 'success') throw Object.assign(new Error('Proveedor simulado'), { statusCode: Number(mode) });
    sentPayload = JSON.parse(payload);
  } });
  try {
    await post(server, '/api/push/subscribe', subscription);
    const send = () => post(server, '/api/push/send', { subscriptionEndpoint: subscription.endpoint });
    assert.equal((await send()).status, 200);
    assert.match(sentPayload.title, /Sierra Móvil/);
    assert.match(sentPayload.body, /Sierra Móvil/);
    mode = '503'; assert.equal((await send()).status, 502);
    assert.equal((await server.app.locals.store.all('subscriptions')).length, 1);
    mode = '410'; assert.equal((await send()).status, 502);
    assert.equal((await server.app.locals.store.all('subscriptions')).length, 0);
  } finally { await server.close(); }
});

test('C5: ficha SSR válida sin ejecutar JavaScript y 404 para rutas inexistentes', async () => {
  const server = await serve();
  try {
    const html = await fetch(server.url + '/ficha/ruta-jalpan-qro').then(r => r.text());
    assert.match(html, /<h1>Jalpan de Serra/);
    assert.match(html, /window\.__INITIAL_DATA__/);
    assert.equal((await fetch(server.url + '/ficha/no-existe')).status, 404);
    const key = await fetch(server.url + '/api/push/public-key').then(r => r.json());
    assert.deepEqual(Object.keys(key), ['publicKey']);
  } finally { await server.close(); }
});

test('C8 PostgreSQL: deduplicación persistente, concurrencia y esquema privado', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const options = { databaseUrl: process.env.TEST_DATABASE_URL };
  let server = await serve(options);
  const payload = { ...request, idempotencyKey: 'postgresql-' + crypto.randomUUID() };
  try {
    const results = await Promise.all(Array.from({ length: 10 }, () => post(server, '/api/sync/requests', payload)));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    await server.close(); server = await serve(options);
    assert.equal((await (await post(server, '/api/sync/requests', payload)).json()).deduplicated, true);
    assert.equal(server.app.locals.store.kind, 'postgresql');
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      const { rows } = await pool.query("SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sierra_pwa' AND c.relname='store'");
      assert.equal(rows[0].relrowsecurity, true);
    } finally { await pool.end(); }
  } finally { await server.close(); }
});
