import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('C2: Manifiesto instalable válido y color de Splash igual al fondo', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');

  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#f8fafc');
  assert.ok(css.includes('.splash-screen') && css.includes('background:' + manifest.background_color));

  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/icons/icon-192.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/icons/icon-512.png')));
});

test('C3, C4, C8, C9, C10: Service Worker incluye caché, sync, actualización y push', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.ok(sw.includes("addEventListener('install'"));
  assert.ok(sw.includes("addEventListener('activate'"));
  assert.ok(sw.includes("addEventListener('fetch'"));
  assert.ok(sw.includes('SKIP_WAITING'));
  assert.ok(sw.includes("addEventListener('sync'"));
  assert.ok(sw.includes("addEventListener('push'"));
});

test('C5, C8, C10: Servidor SSR hidratado, Background Sync sin duplicados y Push VAPID', async () => {
  const app = await createApp({ databaseUrl: '', databasePath: ':memory:' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // C5: Ficha SSR hidratada
    const fichaRes = await fetch(`${base}/ficha/ruta-jalpan-qro`);
    assert.equal(fichaRes.status, 200);
    const html = await fichaRes.text();
    assert.ok(html.includes('Jalpan de Serra - Santiago de Querétaro'));
    assert.ok(html.includes('window.__INITIAL_DATA__'));
    assert.ok(html.includes('SierraDB.toggleFavorite'));

    // C8: Idempotencia en Background Sync
    const payload = {
      idempotencyKey: 'test-uuid-001',
      passenger: 'Ana Pérez',
      origin: 'Jalpan Centro',
      destination: 'Pinal de Amoles'
    };
    const first = await fetch(`${base}/api/sync/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then((r) => r.json());
    assert.equal(first.ok, true);
    assert.equal(first.deduplicated, false);
    assert.equal(first.total, 1);

    const second = await fetch(`${base}/api/sync/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then((r) => r.json());
    assert.equal(second.ok, true);
    assert.equal(second.deduplicated, true);
    assert.equal(second.total, 1);

    // C10: Clave pública VAPID disponible sin exponer privada
    const keyRes = await fetch(`${base}/api/push/public-key`).then((r) => r.json());
    assert.ok(typeof keyRes.publicKey === 'string' && keyRes.publicKey.length > 20);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await app.locals.store.close();
  }
});
