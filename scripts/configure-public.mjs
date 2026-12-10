import { writeFileSync } from 'node:fs';
const apiBaseUrl = (process.env.PWA_API_BASE_URL || '').replace(/\/$/, '');
if (apiBaseUrl && !/^https:\/\/[^/]+$/.test(apiBaseUrl)) throw new Error('PWA_API_BASE_URL debe ser un origen HTTPS sin ruta.');
writeFileSync(new URL('../public/config.js', import.meta.url), `// Configuración pública generada para el despliegue.\nglobalThis.SIERRA_CONFIG = Object.freeze(${JSON.stringify({ apiBaseUrl })});\n`);
console.log(apiBaseUrl ? `Backend público configurado: ${apiBaseUrl}` : 'Sin backend remoto: modo local / catálogo estático.');
