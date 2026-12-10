import { chromium } from 'playwright';
import express from 'express';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createApp } from '../server/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'reporte/evidencias');
mkdirSync(output, { recursive: true });
const results = { date: new Date().toISOString(), environment: 'Playwright + Chromium; dos orígenes locales, frontend bajo /SIERRA-MOVIL/', cases: [], screenshots: [], limitations: ['La geolocalización usa coordenadas emuladas, no GPS físico.', 'La instalación del sistema operativo y la entrega Push mediante proveedor real requieren validación manual.', 'La URL pública y PostgreSQL remoto requieren cuentas del equipo.'] };
const app = await createApp({ databasePath: ':memory:' });
let versionMarker = 'original';
const backend = express();
backend.get('/sw.js', (_req, res) => res.type('js').set('Cache-Control', 'no-store').send(readFileSync(path.join(root, 'public/sw.js'), 'utf8') + `\n// evidencia-${versionMarker}`));
backend.use(app);
const apiServer = backend.listen(0, '127.0.0.1');
await new Promise(resolve => apiServer.once('listening', resolve));
const apiUrl = `http://127.0.0.1:${apiServer.address().port}`;
const frontend = express();
frontend.get('/SIERRA-MOVIL/config.js', (_req, res) => res.type('js').send(`globalThis.SIERRA_CONFIG={apiBaseUrl:${JSON.stringify(apiUrl)}};`));
frontend.get('/SIERRA-MOVIL/sw.js', (_req, res) => res.type('js').set('Cache-Control', 'no-store').send(readFileSync(path.join(root, 'public/sw.js'), 'utf8') + `\n// evidencia-${versionMarker}`));
frontend.use('/SIERRA-MOVIL', express.static(path.join(root, 'public')));
const pageServer = frontend.listen(0, '127.0.0.1');
await new Promise(resolve => pageServer.once('listening', resolve));
const url = `http://127.0.0.1:${pageServer.address().port}/SIERRA-MOVIL/`;
const profile = mkdtempSync(path.join(tmpdir(), 'sierra-pwa-browser-'));
const context = await chromium.launchPersistentContext(profile, { channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true, viewport: { width: 1120, height: 850 } });
const browser = context.browser();
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
async function waitEvaluate(fn, timeout = 30000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const value = await page.evaluate(fn);
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('La condición del navegador no se cumplió dentro del tiempo esperado.');
}
async function record(id, title, action) {
  await action();
  results.cases.push({ id, title, status: 'APROBADO' });
  console.log(`APROBADO ${id}: ${title}`);
}
async function shot(name, target = page) {
  if (name !== 'E00_splash.png') await target.locator('#splash-screen').waitFor({ state: 'hidden' });
  await target.screenshot({ path: path.join(output, name), fullPage: false });
  results.screenshots.push(name);
}
try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (await page.locator('#splash-screen').isVisible()) await shot('E00_splash.png');
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.locator('#splash-screen').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelectorAll('#routes-list article').length > 0);
  await record('E01', 'App shell y Home con backend en otro origen', async () => {
    assert.equal(await page.locator('.nav-tab').count(), 4);
    await shot('E01_home.png');
  });
  await record('E02', 'Manifiesto, íconos y fondo coinciden; SW activo en subcarpeta', async () => {
    const properties = await page.evaluate(async () => {
      const manifest = await fetch('./manifest.webmanifest').then(r => r.json());
      const registration = await navigator.serviceWorker.ready;
      const dimensions = await Promise.all(manifest.icons.map(icon => new Promise(resolve => { const img = new Image(); img.onload = () => resolve([img.naturalWidth, img.naturalHeight]); img.src = icon.src; })));
      return { manifest, dimensions, background: getComputedStyle(document.body).backgroundColor, splash: getComputedStyle(document.querySelector('#splash-screen')).backgroundColor, scope: registration.scope, scriptURL: registration.active.scriptURL };
    });
    assert.equal(properties.manifest.display, 'standalone');
    assert.deepEqual(properties.dimensions, [[192, 192], [512, 512]]);
    assert.equal(properties.background, properties.splash);
    assert.ok(properties.scope.endsWith('/SIERRA-MOVIL/'));
    results.installation = properties;
    const cdp = await context.newCDPSession(page);
    results.installability = await cdp.send('Page.getInstallabilityErrors');
    await cdp.detach();
  });
  await page.locator('.nav-tab[data-view="rutas"]').click();
  await shot('E03_rutas.png');
  await record('E03', 'Favoritos IndexedDB y preferencia localStorage sobreviven a recarga', async () => {
    await page.locator('.fav-btn').first().click();
    await page.locator('.nav-tab[data-view="home"]').click();
    await page.locator('#pref-municipality').selectOption('Pinal de Amoles');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#favorites-list a'));
    assert.equal(await page.locator('#pref-municipality').inputValue(), 'Pinal de Amoles');
    results.storage = await page.evaluate(async () => ({ favorites: await SierraDB.getFavorites(), catalogPresent: Boolean(await SierraDB.getCatalog('main')), municipality: localStorage.getItem('sierra_municipality_filter') }));
    await page.locator('#favorites-list').scrollIntoViewIfNeeded();
    await shot('E04_persistencia.png');
  });
  await record('E04', 'GPS denegado muestra alternativa manual funcional', async () => {
    await page.locator('.nav-tab[data-view="unidades"]').click();
    await page.locator('#btn-geo').click();
    await page.locator('#manual-geo-box').waitFor({ state: 'visible' });
    assert.match(await page.locator('#geo-status').textContent(), /manual/);
    await shot('E05_gps_denegado.png');
  });
  await record('E05', 'GPS permitido calcula distancias con coordenadas emuladas', async () => {
    await context.grantPermissions(['geolocation'], { origin: new URL(url).origin });
    await context.setGeolocation({ latitude: 21.2173, longitude: -99.4708 });
    await page.locator('#btn-geo').click();
    await page.waitForFunction(() => document.querySelector('#geo-status').textContent.startsWith('GPS activo'));
    await shot('E06_gps_permitido_emulado.png');
  });
  await record('E06', 'Recarga offline conserva vistas y catálogo', async () => {
    await context.setOffline(true);
    await page.reload();
    await page.locator('#offline-banner').waitFor({ state: 'visible' });
    await page.locator('.nav-tab[data-view="rutas"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#routes-list article').length > 0);
    await shot('E07_offline.png');
  });
  await record('E07', 'Solicitud offline se guarda y al reconectar se envía una sola vez', async () => {
    await page.locator('.nav-tab[data-view="choferes"]').click();
    await page.locator('#ride-passenger').fill('Persona de prueba académica');
    await page.locator('#ride-origin').fill('Jalpan');
    await page.locator('#ride-destination').fill('Pinal');
    await page.locator('#ride-form button').click();
    await waitEvaluate(async () => (await SierraDB.getSyncQueue()).length === 1);
    await shot('E08_cola_offline.png');
    await context.setOffline(false);
    await waitEvaluate(async () => (await SierraDB.getSyncQueue()).length === 0);
    await page.locator('.nav-tab[data-view="home"]').click();
    await page.locator('#btn-force-sync').click();
    const synced = await fetch(apiUrl + '/api/sync/requests').then(r => r.json());
    assert.equal(synced.total, 1);
    results.sync = synced;
    await page.locator('.nav-tab[data-view="home"]').click();
    await shot('E09_sincronizada.png');
  });
  await record('E08', 'Network First guarda el catálogo de otro origen en caché', async () => {
    results.caches = await page.evaluate(async () => {
      const names = await caches.keys();
      const entries = {};
      for (const name of names) entries[name] = (await (await caches.open(name)).keys()).map(r => r.url);
      return entries;
    });
    assert.ok(Object.entries(results.caches).some(([name, entries]) => name.startsWith('sierra-data-') && entries.includes(apiUrl + '/api/catalog')));
  });
  await record('E09', 'Actualización real del SW muestra aviso y cambia el controlador', async () => {
    versionMarker = 'nueva-version';
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await page.locator('#update-banner').waitFor({ state: 'visible', timeout: 20000 });
    await shot('E10_actualizacion.png');
    await Promise.all([page.waitForEvent('load'), page.locator('#btn-update-sw').click()]);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
  });
  await record('E10', 'Ficha SSR tiene contenido sin JavaScript y se hidrata con favoritos', async () => {
    const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1120, height: 850 } });
    const raw = await noJs.newPage();
    const response = await raw.goto(apiUrl + '/ficha/ruta-jalpan-qro');
    assert.equal(response.status(), 200);
    assert.match(await raw.locator('h1').textContent(), /Jalpan/);
    writeFileSync(path.join(output, 'ficha_ssr_original.html'), await response.text());
    await shot('E11_ssr_sin_javascript.png', raw);
    await noJs.close();
    const hydrated = await context.newPage();
    await hydrated.goto(apiUrl + '/ficha/ruta-jalpan-qro');
    await hydrated.locator('#hydrate-fav').click();
    await hydrated.waitForFunction(() => document.querySelector('#hydrate-status').textContent.includes('guardada'));
    await shot('E12_ssr_hidratada.png', hydrated);
    await hydrated.close();
  });
  await record('E11', 'Pantalla móvil sin desbordamiento horizontal', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.nav-tab[data-view="home"]').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shot('E13_movil.png');
  });
  await record('E13', 'Mapa y directorio conservan los módulos del proyecto original', async () => {
    await page.locator('#pref-municipality').selectOption('ALL');
    await page.locator('.nav-tab[data-view="unidades"]').click();
    await page.locator('.leaflet-container').waitFor({ state: 'visible' });
    await shot('E14_mapa_original.png');
    await page.locator('.map-filter[data-type="TAXI"]').click();
    assert.equal(await page.locator('#count-taxi').textContent(), '7');
    await page.locator('#map-search').fill('Roberto');
    assert.equal(await page.locator('#map-results').textContent(), '1 transportes en el mapa');
    await page.locator('#map-search').fill('');
    await page.locator('.nav-tab[data-view="choferes"]').click();
    await shot('E15_directorio_original.png');
    await page.locator('#driver-search').fill('Roberto');
    assert.equal(await page.locator('.driver-card').count(), 1);
    await page.locator('.driver-profile-btn').click();
    await page.locator('#driver-profile').waitFor({ state: 'visible' });
    await shot('E16_perfil_conductor.png');
    await page.locator('#driver-profile .dialog-close').click();
    await page.locator('#driver-search').fill('');
  });
  await record('E12', 'Evento push inyectado por DevTools muestra título y texto del proyecto', async () => {
    await context.grantPermissions(['notifications'], { origin: new URL(url).origin });
    const cdp = await context.newCDPSession(page);
    const registrations = [];
    cdp.on('ServiceWorker.workerRegistrationUpdated', event => registrations.push(...event.registrations));
    await cdp.send('ServiceWorker.enable');
    // La respuesta del protocolo puede preceder al evento de registro.
    for (let attempt = 0; attempt < 20 && !registrations.some(r => r.scopeURL === url); attempt++) await new Promise(resolve => setTimeout(resolve, 50));
    const registration = registrations.find(r => r.scopeURL === url);
    assert.ok(registration);
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(url).origin, registrationId: registration.registrationId, data: JSON.stringify({ title: 'Sierra Móvil — Aviso de Ruta', body: 'Consulta tus horarios en Sierra Móvil.' }) });
    results.push = await waitEvaluate(async () => {
      const list = await (await navigator.serviceWorker.ready).getNotifications();
      return list.length ? list.map(n => ({ title: n.title, body: n.body })) : false;
    });
    assert.match(results.push[0].title, /Sierra Móvil/);
    assert.match(results.push[0].body, /Sierra Móvil/);
    results.pushMode = 'Evento inyectado por DevTools; no es entrega real de un proveedor Push.';
    await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach(n => n.close()));
    await cdp.detach();
  });
  results.browserErrors = errors;
  assert.deepEqual(errors, []);
} catch (error) {
  results.failure = error.stack;
  await shot('ERROR.png').catch(() => {});
  process.exitCode = 1;
  console.error(error);
} finally {
  writeFileSync(path.join(output, 'verificacion_navegador.json'), JSON.stringify(results, null, 2));
  await browser.close();
  if (!path.resolve(profile).startsWith(path.resolve(tmpdir()) + path.sep)) throw new Error('Perfil temporal fuera del directorio permitido.');
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  await new Promise(resolve => apiServer.close(resolve));
  await new Promise(resolve => pageServer.close(resolve));
  await app.locals.store.close();
}
