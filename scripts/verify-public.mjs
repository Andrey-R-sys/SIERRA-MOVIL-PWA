import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const output = new URL('../reporte/evidencias/', import.meta.url);
mkdirSync(output, { recursive: true });
const profile = mkdtempSync(path.join(tmpdir(), 'sierra-public-'));
const context = await chromium.launchPersistentContext(profile, { channel: 'msedge', headless: true, viewport: { width: 1120, height: 850 } });
const page = await context.newPage();
const result = { date: new Date().toISOString(), url: 'https://josecruzgg.github.io/SIERRA-MOVIL-PWA/', checks: [], backend: 'Pendiente de conexión a Render Free y Supabase' };
try {
  const response = await page.goto(result.url, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  await page.locator('#splash-screen').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelectorAll('.driver-card').length === 8);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  result.checks.push('HTTP 200, catálogo original y service worker activo');
  await page.screenshot({ path: fileURLToPath(new URL('E17_publicada.png', output)), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.nav-tab[data-view="unidades"]').click();
  await page.locator('.leaflet-container').waitFor({ state: 'visible' });
  await page.screenshot({ path: fileURLToPath(new URL('E18_publicada_mapa.png', output)), fullPage: false });
  await context.setOffline(true);
  await page.reload();
  await page.locator('#splash-screen').waitFor({ state: 'hidden' });
  await page.locator('#offline-banner').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelectorAll('.transport-marker').length > 0);
  result.checks.push('Frontend publicado recarga offline y conserva marcadores y geometrías');
  await page.screenshot({ path: fileURLToPath(new URL('E19_publicada_offline.png', output)), fullPage: false });
  result.status = 'APROBADO';
  console.log(JSON.stringify(result));
} catch (error) { result.status = 'FALLÓ'; result.error = error.message; process.exitCode = 1; console.error(error); }
finally {
  writeFileSync(new URL('verificacion_publicada.json', output), JSON.stringify(result, null, 2));
  await context.close();
  if (!path.resolve(profile).startsWith(path.resolve(tmpdir()) + path.sep)) throw new Error('Ruta temporal inválida');
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
