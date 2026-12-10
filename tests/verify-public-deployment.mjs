import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';

const help = 'Uso: node tests/verify-public-deployment.mjs --frontend URL --backend URL [--isolated-sync] [--local]';

function parseUrl(value, label, local) {
  assert(value, 'Indica --' + label + '.');
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  assert(local ? loopback && ['http:', 'https:'].includes(url.protocol) : !loopback && url.protocol === 'https:',
    label + ' debe usar ' + (local ? 'una dirección de loopback.' : 'una URL pública HTTPS.'));
  assert(!url.username && !url.password && !url.search && !url.hash, label + ' debe carecer de credenciales, consulta y fragmento.');
  if (label === 'backend') assert.equal(url.pathname, '/', 'El backend debe indicarse como un origen sin ruta.');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

async function request(url, options = {}) {
  return fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(60_000),
    ...options
  });
}

async function readText(url, contentType) {
  const response = await request(url);
  assert.equal(response.status, 200, url.pathname + ' devolvió HTTP ' + response.status + '.');
  assert.match(response.headers.get('content-type') || '', contentType, 'Tipo de contenido inesperado en ' + url.pathname + '.');
  return response.text();
}

async function readJson(url, options) {
  const response = await request(url, options);
  assert.equal(response.status, 200, url.pathname + ' devolvió HTTP ' + response.status + '.');
  assert.match(response.headers.get('content-type') || '', /json/i, 'Se esperaba JSON en ' + url.pathname + '.');
  return response.json();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);
}

async function verify(values) {
  const frontend = parseUrl(values.frontend, 'frontend', values.local);
  const backend = parseUrl(values.backend, 'backend', values.local);
  assert(values.local || frontend.origin !== backend.origin, 'Indica orígenes diferentes para Pages y para el servidor público.');
  const token = process.env.PWA_TEST_TOKEN;
  if (values['isolated-sync']) assert(token?.trim(), 'Define PWA_TEST_TOKEN en el entorno para usar --isolated-sync.');
  const results = {
    date: new Date().toISOString(),
    environment: values.local ? 'loopback' : 'público',
    frontend: frontend.href,
    backend: backend.origin,
    cases: []
  };

  async function record(id, title, check) {
    try {
      results.cases.push({ id, title, status: 'APROBADO', ...(await check()) });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido.';
      results.cases.push({ id, title, status: 'FALLIDO', detail: token ? message.replaceAll(token, '[oculto]') : message });
      return false;
    }
  }

  await record('C12-PAGES', 'PWA accesible en la URL del frontend', async () => {
    const html = await readText(frontend, /text\/html/i);
    assert(html.includes('Sierra Móvil') && /rel=["']manifest["']/i.test(html), 'El HTML no corresponde a Sierra Móvil PWA.');
    const manifestUrl = new URL('manifest.webmanifest', frontend);
    const manifest = await readJson(manifestUrl);
    assert.equal(manifest.display, 'standalone', 'El manifiesto debe usar el modo standalone.');
    const scope = new URL(manifest.scope, manifestUrl);
    const start = new URL(manifest.start_url, manifestUrl);
    assert.equal(scope.href, frontend.href, 'El alcance del manifiesto debe coincidir con la ruta publicada.');
    assert(start.origin === scope.origin && start.pathname.startsWith(scope.pathname), 'El inicio de la PWA debe quedar dentro del alcance.');
    await readText(new URL('sw.js', frontend), /javascript/i);
    return { scope: scope.href };
  });

  const connected = await record('C12-CONEXION', 'Configuración del frontend y acceso CORS al backend', async () => {
    const config = await readText(new URL('config.js', frontend), /javascript/i);
    const literal = config.match(/globalThis\.SIERRA_CONFIG\s*=\s*Object\.freeze\s*\((\{[\s\S]*?\})\)\s*;/)?.[1];
    assert(literal, 'No se encontró la configuración pública generada.');
    let apiBaseUrl = '';
    if (!/^\{\s*apiBaseUrl\s*:\s*''\s*\}$/.test(literal)) {
      ({ apiBaseUrl } = JSON.parse(literal));
    }
    const configured = apiBaseUrl || (values.local && frontend.origin === backend.origin ? backend.origin : '');
    assert(configured, 'La PWA todavía no tiene PWA_API_BASE_URL.');
    assert.equal(configured.replace(/\/$/, ''), backend.origin, 'La PWA apunta a un backend diferente del indicado.');
    if (frontend.origin !== backend.origin) {
      const response = await request(new URL('/api/catalog', backend), { headers: { Origin: frontend.origin } });
      assert.equal(response.status, 200, 'El catálogo no respondió HTTP 200 al origen de Pages.');
      const allow = response.headers.get('access-control-allow-origin');
      assert(allow === frontend.origin || allow === '*', 'El backend no permite el origen del frontend.');
      await response.body?.cancel();
      for (const path of ['/api/sync/requests', '/api/push/subscribe', '/api/push/send']) {
        const requestedHeaders = path === '/api/push/send' ? 'authorization, content-type' : 'content-type';
        const preflight = await request(new URL(path, backend), {
          method: 'OPTIONS',
          headers: {
            Origin: frontend.origin,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': requestedHeaders
          }
        });
        assert(preflight.ok, 'El preflight de ' + path + ' devolvió HTTP ' + preflight.status + '.');
        assert([frontend.origin, '*'].includes(preflight.headers.get('access-control-allow-origin')),
          'El preflight de ' + path + ' no permite el origen de Pages.');
        assert(/\bPOST\b/.test(preflight.headers.get('access-control-allow-methods') || ''),
          'El preflight de ' + path + ' debe anunciar POST.');
        const allowedHeaders = (preflight.headers.get('access-control-allow-headers') || '').toLowerCase();
        assert(requestedHeaders.split(', ').every(header => allowedHeaders.split(/\s*,\s*/).includes(header)),
          'El preflight de ' + path + ' omite una cabecera requerida.');
        await preflight.body?.cancel();
      }
    }
  });

  const healthy = await record('C12-BACKEND', 'Servidor de Sierra Móvil y motor de almacenamiento', async () => {
    const health = await readJson(new URL('/api/health', backend));
    assert(health.ok === true && health.app === 'Sierra Móvil PWA' && typeof health.version === 'string',
      'La respuesta no identifica una instancia de Sierra Móvil PWA.');
    assert(['postgres', 'postgresql', ...(values.local ? ['sqlite'] : [])].includes(health.storage),
      'El despliegue público debe informar uso de PostgreSQL.');
    return { version: health.version, storage: health.storage };
  });

  await record('C5-SSR', 'Dos fichas contienen sus datos en el HTML inicial y una ruta inexistente devuelve 404', async () => {
    const { routes } = await readJson(new URL('/api/catalog', backend));
    assert(Array.isArray(routes), 'El catálogo debe incluir rutas.');
    const selected = [];
    for (const route of routes) {
      if (route?.id && route.name && !selected.some(item => item.id === route.id || item.name === route.name)) selected.push(route);
      if (selected.length === 2) break;
    }
    assert.equal(selected.length, 2, 'El catálogo debe contener dos rutas distintas.');
    for (const route of selected) {
      const html = await readText(new URL('/ficha/' + encodeURIComponent(route.id), backend), /text\/html/i);
      const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
      const heading = markup.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.trim();
      const visible = markup.replace(/<[^>]+>/g, ' ');
      assert.equal(heading, escapeHtml(route.name), 'El título de la ficha no coincide con la ruta solicitada.');
      for (const field of ['origin', 'destination', 'schedule']) {
        assert(typeof route[field] === 'string' && route[field].trim() && visible.includes(escapeHtml(route[field])),
          'El campo ' + field + ' no aparece en el HTML inicial de ' + route.id + '.');
      }
    }
    const missing = await request(new URL('/ficha/__verificacion_ruta_inexistente__', backend));
    assert.equal(missing.status, 404, 'Una ruta inexistente debe responder HTTP 404.');
    await missing.body?.cancel();
    return { routes: selected.map(route => route.id) };
  });

  await record('C10-CLAVE', 'El servidor publica una clave VAPID válida para suscribir el dispositivo', async () => {
    const { publicKey } = await readJson(new URL('/api/push/public-key', backend));
    assert(typeof publicKey === 'string' && /^[A-Za-z0-9_-]{87}$/.test(publicKey), 'La clave VAPID pública debe usar base64url.');
    const decoded = Buffer.from(publicKey, 'base64url');
    assert(decoded.length === 65 && decoded[0] === 4, 'La clave VAPID debe ser un punto público P-256 sin comprimir.');
  });

  const syncCase = { id: 'C8-AISLADO', title: 'Inserción y reenvío idempotente sobre datos aislados del servidor' };
  if (!values['isolated-sync'] || !connected || !healthy) {
    results.cases.push({
      ...syncCase,
      status: 'OMITIDO',
      detail: values['isolated-sync']
        ? 'Antes de enviar el token deben aprobarse la identidad del servidor y la conexión de Pages.'
        : 'Modo de solo lectura. Usa --isolated-sync y PWA_TEST_TOKEN para validar el endpoint aislado.'
    });
  } else {
    await record(syncCase.id, syncCase.title, async () => {
      const result = await readJson(new URL('/api/verification/sync', backend), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token }
      });
      assert(result.ok === true && result.isolated === true, 'El servidor debe confirmar la ejecución sobre datos aislados.');
      assert(result.firstStatus === 201 && result.replayStatus === 200 && result.count === 1,
        'Se esperaba una inserción 201, un reenvío 200 y un solo registro.');
      assert(['postgres', 'postgresql', ...(values.local ? ['sqlite'] : [])].includes(result.storage), 'La prueba reportó un motor inesperado.');
      return { storage: result.storage, firstStatus: result.firstStatus, replayStatus: result.replayStatus, count: result.count, isolated: true };
    });
  }
  results.cases.push({
    id: 'C10-DISPOSITIVO',
    title: 'Recepción de notificación desde el proveedor en un dispositivo físico',
    status: 'MANUAL',
    detail: 'Consulta reporte/prueba-publica-push.md para registrar la entrega real.'
  });
  if (results.cases.some(item => item.status === 'FALLIDO') ||
      (values['isolated-sync'] && results.cases.some(item => item.id === syncCase.id && item.status !== 'APROBADO'))) process.exitCode = 1;
  console.log(JSON.stringify(results, null, 2));
}

try {
  const { values } = parseArgs({
    options: { frontend: { type: 'string' }, backend: { type: 'string' }, 'isolated-sync': { type: 'boolean' }, local: { type: 'boolean' }, help: { type: 'boolean' } }
  });
  if (values.help) console.log(help);
  else await verify(values);
} catch (error) {
  console.error(error instanceof TypeError && error.code === 'ERR_INVALID_URL' ? 'Indica URLs válidas.' : error.message);
  console.error(help);
  process.exitCode = 1;
}
