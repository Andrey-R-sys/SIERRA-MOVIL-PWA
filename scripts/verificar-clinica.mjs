import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { chromium } from 'playwright';
import { DRIVERS_DIRECTORY, SCHEDULED_ROUTES, TAXI_STANDS } from '../server/data.js';
import { createApp } from '../server/index.js';

const browserChannel = process.env.BROWSER_CHANNEL || 'msedge';
const output = fileURLToPath(new URL('../reporte/evidencias/', import.meta.url));
const demoRoute = 'ruta-jalpan-qro';
const light = 'rgb(248, 250, 252)';
const dark = 'rgb(15, 23, 42)';
let departure = '08:17';
let apiRequests = 0;
let updateWorker = false;
const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

const app = await createApp({ databasePath: ':memory:', databaseUrl: undefined });
const fixture = express();
fixture.get('/api/catalog', (_request, response) => {
  apiRequests += 1;
  const routes = SCHEDULED_ROUTES.map((route) => route.id === demoRoute ? {
    ...route,
    itineraries: route.itineraries.map((itinerary, index) => index === 0 ? {
      ...itinerary,
      departureTime: departure,
    } : itinerary),
  } : route);
  response.json({ stands: TAXI_STANDS, routes, drivers: DRIVERS_DIRECTORY });
});
fixture.get('/sw.js', (_request, response) => {
  const source = updateWorker ? worker.replace(/const CACHE_VERSION = '(.*?)';/, "const CACHE_VERSION = '$1-ensayo';") : worker;
  response.type('application/javascript').set('Cache-Control', 'no-store').send(source);
});
fixture.use(app);

const server = fixture.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const ficha = `${origin}/ficha/${demoRoute}`;
const result = {
  fecha: new Date().toISOString(),
  origen: origin,
  modo: `Playwright con ${browserChannel} sin interfaz visible, servidor local y SQLite en memoria`,
  T03: 'PENDIENTE',
  T04: 'PENDIENTE',
  T05: 'PENDIENTE',
  T06: 'PENDIENTE',
  T09: 'PENDIENTE',
  detalles: {},
};

async function record(id, test) {
  try {
    result.detalles[id] = await test();
    result[id] = 'APROBADO';
    console.log(`${id} APROBADO`);
  } catch (error) {
    result[id] = 'FALLÓ';
    result.detalles[id] = { error: error.message };
    process.exitCode = 1;
    console.error(`${id} FALLÓ`, error);
  }
}

async function openControlledApp(page) {
  await page.goto(origin);
  await page.locator('#splash-screen').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
}

async function withContext(browser, options, check) {
  const context = await browser.newContext(options);
  try {
    return await check(context, await context.newPage());
  } finally {
    await context.close();
  }
}

async function testTheme() {
  const temp = path.resolve(tmpdir());
  const profile = mkdtempSync(path.join(temp, 'sierra-tema-'));
  assert.equal(path.dirname(profile), temp);
  assert.match(path.basename(profile), /^sierra-tema-/);
  const options = { channel: browserChannel, headless: true, viewport: { width: 430, height: 875 } };
  let context;

  const getTheme = (page) => page.evaluate(() => ({
    atributo: document.documentElement.dataset.theme,
    localStorage: localStorage.getItem('sierra_theme'),
    fondoInicio: getComputedStyle(document.body).backgroundColor,
    fondoSplash: getComputedStyle(document.querySelector('#splash-screen')).backgroundColor,
    controlPulsado: document.getElementById('btn-theme').getAttribute('aria-pressed'),
  }));

  try {
    context = await chromium.launchPersistentContext(profile, options);
    const page = context.pages()[0];
    await openControlledApp(page);
    assert.equal((await getTheme(page)).fondoInicio, light);
    await page.getByRole('button', { name: 'Tema oscuro' }).press('Space');
    assert.equal((await getTheme(page)).fondoInicio, dark);
    assert.equal(await page.evaluate(async () => Boolean(await caches.match('./theme.js'))), true);
    await page.locator('.nav-tab[data-view="rutas"]').click();
    assert.equal(await page.locator('.route-card').first().evaluate((card) => getComputedStyle(card).backgroundColor), 'rgb(23, 35, 54)');
    await page.locator('.nav-tab[data-view="home"]').click();
    await context.close();

    context = await chromium.launchPersistentContext(profile, options);
    const reopened = context.pages()[0];
    await openControlledApp(reopened);
    const reopenedTheme = await getTheme(reopened);
    assert.deepEqual(reopenedTheme, {
      atributo: 'dark', localStorage: 'dark', fondoInicio: dark, fondoSplash: light, controlPulsado: 'true',
    });

    await context.setOffline(true);
    await reopened.reload();
    await reopened.locator('#splash-screen').waitFor({ state: 'hidden' });
    assert.deepEqual(await getTheme(reopened), reopenedTheme);
    const screenshot = await reopened.locator('.settings-grid').screenshot();
    await reopened.getByRole('button', { name: 'Tema oscuro' }).click();
    await reopened.reload();
    await reopened.locator('#splash-screen').waitFor({ state: 'hidden' });
    const revertedTheme = await getTheme(reopened);
    assert.deepEqual(revertedTheme, {
      atributo: 'light', localStorage: 'light', fondoInicio: light, fondoSplash: light, controlPulsado: 'false',
    });

    const evidence = 'E20_tema_persistente.png';
    writeFileSync(path.join(output, evidence), screenshot);
    return {
      teclado: 'Espacio', trasCerrarYReabrir: reopenedTheme, trasRecargarOffline: 'dark',
      retornoAClaroOffline: revertedTheme, captura: evidence,
    };
  } finally {
    await context?.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

let browser;
try {
  browser = await chromium.launch({ channel: browserChannel, headless: true });

  await record('T03', () => withContext(browser, {}, async (context, page) => {
    await openControlledApp(page);
    await page.locator('.nav-tab[data-view="rutas"]').click();
    const routeCard = page.locator('.route-card').filter({
      has: page.locator(`.fav-btn[data-id="${demoRoute}"]`),
    });
    const scheduleVisible = (time) => routeCard.getByText(`${time} hrs`, { exact: true }).first().waitFor();
    await scheduleVisible(departure);
    const requestsBeforeChange = apiRequests;
    const before = departure;
    departure = '09:43';
    await page.reload();
    await scheduleVisible(departure);
    assert.ok(apiRequests > requestsBeforeChange);
    const cached = await page.evaluate(async (id) => {
      const response = await caches.match('/api/catalog');
      const catalog = await response.json();
      return catalog.routes.find((route) => route.id === id).itineraries[0].departureTime;
    }, demoRoute);
    assert.equal(cached, departure);
    const requestsBeforeOffline = apiRequests;
    await context.setOffline(true);
    await page.reload();
    await scheduleVisible(departure);
    assert.equal(apiRequests, requestsBeforeOffline);
    return { endpoint: '/api/catalog', ruta: demoRoute, original: before, cambioEnRed: departure, nuevaCopiaOffline: cached };
  }));

  await record('T04', () => withContext(browser, {}, async (context, page) => {
    await openControlledApp(page);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && /Response|body stream/i.test(message.text())) errors.push(message.text());
    });
    const first = await page.goto(ficha);
    assert.equal(first.status(), 200);
    assert.equal(first.fromServiceWorker(), true);
    const favorite = page.locator('#hydrate-fav');
    await favorite.click();
    assert.match(await page.locator('#hydrate-status').textContent(), /guardada offline/);
    await context.setOffline(true);
    const offline = await page.reload();
    assert.equal(offline.fromServiceWorker(), true);
    await page.waitForFunction(() => document.getElementById('hydrate-fav').textContent.includes('Quitar'));
    assert.deepEqual(errors, []);
    return { ruta: new URL(ficha).pathname, primeraVisita: 200, controlServiceWorker: true, favoritoTrasRecargarOffline: true, errores: errors };
  }));

  await record('T05', () => withContext(browser, { serviceWorkers: 'block' }, async (_context, page) => {
    const cssResponse = page.waitForResponse((response) => response.url() === `${origin}/styles.css`);
    await page.goto(ficha);
    const style = await cssResponse;
    assert.equal(style.status(), 200);
    assert.equal(style.fromServiceWorker(), false);
    assert.match(style.headers()['content-type'], /^text\/css/);
    const borderRadius = await page.locator('main .card').evaluate((card) => getComputedStyle(card).borderRadius);
    assert.equal(borderRadius, '22px');
    return { solicitud: '/styles.css', status: style.status(), red: true, radioCalculadoDeTarjeta: borderRadius };
  }));

  await record('T06', () => withContext(browser, {}, async (_context, page) => {
    await openControlledApp(page);
    const before = await page.evaluate(() => performance.timeOrigin);
    try {
      updateWorker = true;
      await page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; await reg.update(); });
      await page.locator('#update-banner').waitFor({ state: 'visible' });
      await page.locator('#btn-update-sw').click();
      await page.waitForFunction((initial) => performance.timeOrigin !== initial, before);
      await page.locator('#splash-screen').waitFor({ state: 'hidden' });
      const installedCaches = await page.evaluate(() => caches.keys());
      assert(installedCaches.some((key) => key.startsWith('sierra-static-') && key.endsWith('-ensayo')));
      assert(installedCaches.filter((key) => key.startsWith('sierra-static-')).length === 1);
      return { primeraSesionSinRecargaPrevia: true, avisoVisible: true, recargaTrasAceptar: true, cacheNuevo: installedCaches.find((key) => key.startsWith('sierra-static-')) };
    } finally {
      updateWorker = false;
    }
  }));

  await record('T09', testTheme);
} finally {
  try {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
    await app.locals.store.close();
  } finally {
    writeFileSync(path.join(output, 'verificacion_correcciones.json'), `${JSON.stringify(result, null, 2)}\n`);
  }
}
