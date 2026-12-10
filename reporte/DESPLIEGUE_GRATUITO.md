# Publicación de Sierra Móvil

GitHub Pages sirve el frontend en <https://josecruzgg.github.io/SIERRA-MOVIL-PWA/>. El servicio Express en otro origen ejecuta la ficha SSR, la sincronización de solicitudes y el envío Web Push. El [Blueprint de Render](../render.yaml) instala Express y enlaza un PostgreSQL administrado por red privada. La alternativa es conectar el servicio a un proyecto Supabase ya autorizado por el equipo.

## Render y base de datos

1. Conectar el repositorio `JOSECRUZgg/SIERRA-MOVIL-PWA` como un Blueprint en Render y usar la rama `codex/pwa-entrega`. Revisar que **web** y **Postgres** estén configurados en `free` antes de aplicar.
2. Cuando el servicio esté activo, abrir `https://<servidor>/api/health`. Debe devolver HTTP 200 y `storage: postgresql`. Abrir también `/ficha/ruta-jalpan-qro` directamente. Se debe ver el contenido inicial y cargar `/styles.css` desde el servidor.
3. Render inyecta `DATABASE_URL` desde la conexión privada de PostgreSQL. El servidor genera un par VAPID estable en esa base. `PWA_TEST_TOKEN` se genera como variable protegida. Solo se expone la clave pública VAPID. Para usar Supabase, configurar `DATABASE_URL` del pooler en el servidor y retirar la referencia al Postgres administrado de ese Blueprint antes de crearlo. Conservar las claves VAPID al cambiar de proveedor si se deben mantener las suscripciones.

En Render, el servicio gratuito puede tardar en responder después de estar inactivo. El PostgreSQL administrado gratuito vence a los 30 días. Para conservar el despliegue después de la evaluación, usar la base Supabase del equipo u otro almacenamiento persistente ya disponible.

## Enlace con GitHub Pages

1. Crear o actualizar `PWA_API_BASE_URL` en Settings → Secrets and variables → Actions → Variables con el origen público exacto del servidor. Incluir `https://` y dejar la ruta vacía.
2. Ejecutar el workflow **Publicar Sierra Móvil PWA** para `codex/pwa-entrega`. Tras el despliegue, abrir `config.js` en la URL de Pages y confirmar el origen publicado.
3. Ejecutar `node tests/verify-public-deployment.mjs --frontend https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ --backend https://<servidor>`. Para la prueba aislada de deduplicación añadir `--isolated-sync` y pasar `PWA_TEST_TOKEN` por una variable de entorno protegida. El modo predeterminado consulta únicamente recursos públicos.
4. Ejecutar el procedimiento de [recepción push en dispositivo](prueba-publica-push.md) y la [lista antifallas](lista-antifallas-oficial.md) usando la versión pública. Registrar fecha, navegador, URL y resultados. La contestación HTTP del proveedor Push y la notificación visible son evidencias distintas.

Referencias: [Blueprint de Render](https://render.com/docs/blueprint-spec), [límites del plan gratuito](https://render.com/docs/free), [base de datos de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) y [publicación de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
