import { writeFileSync } from 'node:fs';

const configured = (process.env.PWA_API_BASE_URL || '').trim();
let apiBaseUrl = '';
if (configured) {
  let url;
  try { url = new URL(configured); } catch { throw new Error('PWA_API_BASE_URL debe ser una URL HTTPS.'); }
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.username || url.password || url.search || url.hash) {
    throw new Error('PWA_API_BASE_URL debe ser un origen HTTPS público, sin ruta, parámetros ni credenciales.');
  }
  apiBaseUrl = url.origin;
}
writeFileSync(new URL('../public/config.js', import.meta.url), `// Configuración pública generada para el despliegue.\nglobalThis.SIERRA_CONFIG = Object.freeze(${JSON.stringify({ apiBaseUrl })});\n`);
console.log(apiBaseUrl ? `Backend público configurado: ${apiBaseUrl}` : 'Sin backend remoto: catálogo estático y cola local.');
