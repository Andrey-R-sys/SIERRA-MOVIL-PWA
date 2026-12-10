import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createECDH } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';
import pg from 'pg';

async function serve(options = {}) {
  const app = await createApp({ databaseUrl: '', databasePath: ':memory:', verificationToken: '', ...options });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return {
    app,
    url: `http://127.0.0.1:${server.address().port}`,
    async close() { await new Promise(resolve => server.close(resolve)); await app.locals.store.close(); }
  };
}
const request = { idempotencyKey: 'persistencia-uuid-001', passenger: 'Persona de prueba', origin: 'Jalpan', destination: 'Pinal' };
const post = (server, endpoint, body, token) => fetch(server.url + endpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body)
});
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/evidencia-no-real',
  keys: {
    p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
    auth: Buffer.alloc(16, 1).toString('base64url')
  }
};
const verificationToken = 'prueba-aislada-con-credencial-local';

function assertIsolatedResult(result, storage) {
  assert.deepEqual(result, { ok: true, storage, firstStatus: 201, replayStatus: 200, count: 1, isolated: true });
}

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

test('C8: la verificación autenticada aísla las operaciones de la prueba', async () => {
  const disabled = await serve();
  try {
    assert.equal((await post(disabled, '/api/verification/sync', {}, verificationToken)).status, 404);
  } finally { await disabled.close(); }

  const server = await serve({ verificationToken });
  try {
    const verify = token => post(server, '/api/verification/sync', {}, token);
    assert.equal((await verify()).status, 401);
    assert.equal((await verify('credencial-incorrecta')).status, 401);
    assert.equal((await post(server, '/api/sync/requests', request)).status, 201);
    const persisted = await server.app.locals.store.all('requests');
    const proof = await verify(verificationToken);
    assert.equal(proof.status, 200);
    assertIsolatedResult(await proof.json(), 'sqlite');
    assert.deepEqual(await server.app.locals.store.all('requests'), persisted);
  } finally { await server.close(); }
});

test('C10: suscripciones inválidas y envíos sin destinatario se rechazan', async () => {
  const server = await serve();
  try {
    for (const invalid of [
      {},
      { ...subscription, endpoint: 'http://127.0.0.1/internal' },
      { ...subscription, keys: {} },
      { ...subscription, keys: { ...subscription.keys, p256dh: Buffer.alloc(65).toString('base64url') } },
      { ...subscription, keys: { ...subscription.keys, auth: Buffer.alloc(15).toString('base64url') } }
    ]) {
      assert.equal((await post(server, '/api/push/subscribe', invalid)).status, 400);
    }
    assert.equal((await post(server, '/api/push/send', {})).status, 400);
  } finally { await server.close(); }
});

test('C10: entrega controlada conserva suscripciones ante fallo temporal y elimina solo las expiradas', async () => {
  let mode = 'success';
  let time = Date.now();
  let sends = 0;
  let sentPayload;
  const server = await serve({ now: () => time, sendNotification: async (_subscription, payload) => {
    sends++;
    if (mode !== 'success') throw Object.assign(new Error('Proveedor simulado'), { statusCode: Number(mode) });
    sentPayload = JSON.parse(payload);
  } });
  try {
    const subscribed = await post(server, '/api/push/subscribe', subscription);
    assert.equal(subscribed.status, 201);
    const { testToken } = await subscribed.json();
    assert.equal(typeof testToken, 'string');
    assert(testToken.length >= 24);
    const send = token => post(server, '/api/push/send', { subscriptionEndpoint: subscription.endpoint }, token);
    assert.equal((await send()).status, 401);
    assert.equal((await send('token-incorrecto')).status, 401);
    assert.equal(sends, 0);
    assert.equal((await send(testToken)).status, 200);
    assert.match(sentPayload.title, /Sierra Móvil/);
    assert.match(sentPayload.body, /Sierra Móvil/);
    assert.equal((await send(testToken)).status, 429);
    assert.equal(sends, 1);
    time += 61_000;
    mode = '503'; assert.equal((await send(testToken)).status, 502);
    assert.equal((await server.app.locals.store.all('subscriptions')).length, 1);
    time += 61_000;
    mode = '410'; assert.equal((await send(testToken)).status, 502);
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
  const options = { databaseUrl: process.env.TEST_DATABASE_URL, verificationToken };
  let server = await serve(options);
  const payload = { ...request, idempotencyKey: 'postgresql-' + crypto.randomUUID() };
  try {
    const results = await Promise.all(Array.from({ length: 10 }, () => post(server, '/api/sync/requests', payload)));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    await server.close();
    server = null;
    server = await serve(options);
    assert.equal((await (await post(server, '/api/sync/requests', payload)).json()).deduplicated, true);
    assert.equal(server.app.locals.store.kind, 'postgresql');
    const persisted = await server.app.locals.store.all('requests');
    const proof = await post(server, '/api/verification/sync', {}, verificationToken);
    assert.equal(proof.status, 200);
    assertIsolatedResult(await proof.json(), 'postgres');
    assert.deepEqual(await server.app.locals.store.all('requests'), persisted);
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      const { rows } = await pool.query("SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sierra_pwa' AND c.relname='store'");
      assert.equal(rows[0].relrowsecurity, true);
    } finally { await pool.end(); }
  } finally {
    if (server) {
      try { await server.app.locals.store.delete('requests', payload.idempotencyKey); }
      finally { await server.close(); }
    }
  }
});
