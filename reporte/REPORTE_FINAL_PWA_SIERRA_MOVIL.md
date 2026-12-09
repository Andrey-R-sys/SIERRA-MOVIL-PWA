# Reporte Final — Sierra Móvil PWA (Proyecto Integrador)

## 1. Tabla de correspondencia (C1 a C12)

| Característica | Pantalla / Módulo en Sierra Móvil | Archivos de implementación |
| :--- | :--- | :--- |
| **C1. App shell y repositorio** | Barra superior persistente, pestañas de navegación (`Inicio`, `Bases y GPS`, `Rutas y Horarios`, `Choferes y Qroride`), contenedor principal y pie de página. | `public/index.html`, `public/styles.css`, `.gitignore` |
| **C2. Manifiesto instalable** | Instalación como app `standalone`, íconos reales `192x192` y `512x512`, `background_color: "#0f3d2e"` igual al Splash. | `public/manifest.webmanifest`, `public/icons/icon-192.png`, `public/icons/icon-512.png` |
| **C3. Service Worker activo y offline** | Registro automático, precaché del App Shell, indicador `En línea / Sin conexión` y página de respaldo `offline.html`. | `public/sw.js`, `public/app.js`, `public/offline.html` |
| **C4. Estrategias de caché** | `Cache First` para estáticos (`sierra-static-v1.0.0`) y `Network First` para `/api/*` y `/ficha/*` (`sierra-data-v1.0.0`). | `public/sw.js` |
| **C5. Vistas CSR y Ficha SSR hidratada** | 3 vistas CSR (`Bases y GPS`, `Rutas y Horarios`, `Choferes y Qroride`) + `Splash` + `Home`, más Ficha SSR `/ficha/:id` hidratada con `window.__INITIAL_DATA__` e IndexedDB. | `public/index.html`, `public/app.js`, `server/index.js` |
| **C6. Splash y Home con botón de instalación** | Splash `#0f3d2e` coincidente con `manifest.webmanifest` y botón `Instalar Sierra Móvil` en Home (`beforeinstallprompt`). | `public/index.html`, `public/styles.css`, `public/app.js` |
| **C7. IndexedDB y localStorage** | IndexedDB (`sierra-movil-db`: `catalog`, `favorites`, `sync_queue`) y `localStorage` (`sierra_municipality_filter`, `sierra_last_tab`). | `public/db.js`, `public/app.js` |
| **C8. Background Sync sin duplicados** | Formulario Qroride offline en `Choferes y Qroride`, cola en IndexedDB con `idempotencyKey` UUID y deduplicación en `POST /api/sync/requests`. | `public/app.js`, `public/sw.js`, `server/index.js` |
| **C9. Actualización del Service Worker** | Detección de `updatefound` + banner `Nueva versión de Sierra Móvil disponible` con botón `Actualizar ahora` (`SKIP_WAITING`). | `public/app.js`, `public/sw.js` |
| **C10. Notificaciones Push** | Suscripción VAPID en Home (`Activar alertas Push`) y envío desde `POST /api/push/send` con título y texto de Sierra Móvil. | `public/app.js`, `public/sw.js`, `server/index.js` |
| **C11. Elemento físico + alternativa** | Geolocalización GPS en `Bases y GPS` para calcular distancia a sitios de taxi; si se niega el permiso, se activa selector manual de localidad. | `public/index.html`, `public/app.js` |
| **C12. Pruebas y publicación** | Pruebas automatizadas con `node --test`, workflow de GitHub Pages para `public/` y servidor Express listo para nube. | `tests/pwa.test.js`, `.github/workflows/deploy-pages.yml` |

---

## 2. Justificación de plataformas y herramientas

- **Frontend PWA (HTML5, CSS3, JavaScript ES6+ nativo)**: Evita sobrecarga de empaquetadores en la capa web, permite control directo del ciclo de vida del Service Worker, `IndexedDB` e hidratación SSR sin dependencias pesadas.
- **Backend SSR, Sync y Push (Node.js v24 + Express 5 + `web-push`)**: Unifica el renderizado SSR de `/ficha/:id`, la API REST de catálogo, la deduplicación por `idempotencyKey` y el envío de notificaciones Push VAPID.
- **Publicación**: Frontend estático en **GitHub Pages** (`.github/workflows/deploy-pages.yml`) y backend Node.js en servicio compatible (Render / Railway / Fly.io) mediante `PORT` y `CORS_ORIGIN`.

---

## 3. Parámetros de configuración

- `manifest.webmanifest`: `display: "standalone"`, `start_url: "./index.html"`, `scope: "./"`, `theme_color: "#0f3d2e"`, `background_color: "#0f3d2e"`.
- `sw.js`: `CACHE_VERSION = 'v1.0.0'`, `STATIC_CACHE = 'sierra-static-v1.0.0'`, `DATA_CACHE = 'sierra-data-v1.0.0'`.
- Seguridad (`.gitignore` + `.env.example`): Ninguna clave privada VAPID o credencial se guarda en el repositorio; `.env` está excluido en `.gitignore` y el servidor genera claves VAPID en memoria si no se proveen por variables de entorno.

---

## 4. Lista anti-fallas (T01 a T12)

| Código | Verificación anti-falla | Estado en Sierra Móvil PWA |
| :--- | :--- | :--- |
| **T01** | Manifiesto enlazado, válido y con íconos reales 192 y 512 | Verificado (`manifest.webmanifest` + PNG reales en `public/icons/`) |
| **T02** | Color de Splash idéntico a `background_color` del manifiesto | Verificado (`#0f3d2e` en ambos) |
| **T03** | Service Worker registrado en alcance correcto y activo | Verificado (`./sw.js` con scope `./`) |
| **T04** | Funcionamiento offline real (App Shell + datos locales) | Verificado (`APP_SHELL` + `catalog.json` + IndexedDB + `offline.html`) |
| **T05** | Estrategias diferenciadas (Cache First estáticos / Network First datos) | Verificado en `fetch` de `public/sw.js` |
| **T06** | Vistas CSR propias del proyecto + Ficha SSR hidratada | Verificado (3 vistas CSR Sierra Gorda + `/ficha/:id` con `window.__INITIAL_DATA__`) |
| **T07** | Botón de instalación visible ante `beforeinstallprompt` | Verificado (`#btn-install` en Home) |
| **T08** | Persistencia dual con IndexedDB y localStorage | Verificado (`sierra-movil-db` + claves `sierra_*`) |
| **T09** | Background Sync idempotente sin duplicados | Verificado (`idempotencyKey` UUID deduplicado en servidor) |
| **T10** | Aviso de actualización de versión del Service Worker | Verificado (`#update-banner` + `SKIP_WAITING` + `controllerchange`) |
| **T11** | Push con título/texto del proyecto y sin claves privadas en Git | Verificado (`web-push` con `.env` ignorado en Git) |
| **T12** | Sensor/GPS con alternativa funcional si se niega el permiso | Verificado (`navigator.geolocation` + selector manual `#manual-location`) |

---

## 5. Tabla de casos de prueba (`npm test`)

| ID | Caso de prueba | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- |
| **CP-01** | Validación de `manifest.webmanifest`, íconos 192/512 y color de Splash `#0f3d2e` | `display === 'standalone'`, PNGs existentes y color coincidente | Aprobado |
| **CP-02** | Revisión de eventos `install`, `activate`, `fetch`, `SKIP_WAITING`, `sync` y `push` en `sw.js` | Todos los manejadores presentes | Aprobado |
| **CP-03** | Renderizado SSR e hidratación en `GET /ficha/ruta-jalpan-qro` | HTTP 200, HTML con `window.__INITIAL_DATA__` e hidratación `SierraDB` | Aprobado |
| **CP-04** | Envío duplicado a `POST /api/sync/requests` con mismo `idempotencyKey` | 1er envío `deduplicated: false`; 2do envío `deduplicated: true`, `total: 1` | Aprobado |
| **CP-05** | Consulta de clave pública VAPID en `GET /api/push/public-key` | Retorna clave pública válida sin exponer clave privada | Aprobado |

---

## 6. Bitácora de commits (Fases 0 a 13)

Generada en el repositorio Git local de esta carpeta mediante commits por fase (`Fase 0` a `Fase 13`). Para exportar este reporte a PDF desde VS Code o el navegador, abra la vista previa Markdown / HTML e imprima como PDF (`Ctrl+P` -> Guardar como PDF).
