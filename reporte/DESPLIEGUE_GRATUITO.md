# Publicación gratuita de Sierra Móvil

El frontend y el servidor son dos servicios distintos. GitHub Pages publica los archivos estáticos; Render ejecuta Express para SSR, sincronización y push. La base de datos Supabase del equipo conserva las solicitudes y suscripciones cuando Render reinicia. Seleccionar únicamente los planes Free y no activar complementos de pago.

## 1 Preparar Supabase

1. Abrir el proyecto existente y seleccionar **Connect**.
2. Copiar la cadena PostgreSQL del pooler para conexiones IPv4. Se puede usar Transaction pooler; el servidor no depende de sentencias preparadas con nombre.
3. Sustituir la contraseña en el panel privado de Render, no en archivos públicos ni en este documento. Mantener la configuración TLS indicada por Supabase, normalmente `sslmode=require`.
4. La cuenta PostgreSQL debe poder crear el esquema `sierra_pwa`. El servidor crea automáticamente su tabla y activa Row Level Security. No añadir ese esquema a los esquemas expuestos por la API de Supabase.

La URL del proyecto y una clave pública `anon` no sustituyen la cadena PostgreSQL. No utilizar una clave `service_role` en el navegador.

## 2 Preparar las claves Push

En una terminal local dentro de la PWA:

```powershell
npx web-push generate-vapid-keys --json
```

Copiar `publicKey` a `VAPID_PUBLIC_KEY` y `privateKey` a `VAPID_PRIVATE_KEY` en las variables privadas de Render. Conservar el mismo par entre despliegues. No pegar el resultado en GitHub, capturas o reportes.

## 3 Crear el servidor en Render Free

1. Iniciar sesión en https://dashboard.render.com/ y crear un **Web Service** desde el repositorio `JOSECRUZgg/SIERRA-MOVIL-PWA`.
2. Elegir la rama `codex/pwa-entrega`, runtime Node y plan **Free**. Directorio raíz: vacío.
3. Build Command: `npm ci --omit=dev`. Start Command: `npm start`. Health Check: `/api/health`.
4. Añadir las variables de la tabla. Render asigna `PORT`; no es necesario fijarlo.

| Variable | Valor o procedencia |
| --- | --- |
| NODE_ENV | production |
| NODE_VERSION | 24.15.0 |
| DATABASE_URL | Cadena PostgreSQL privada del pooler de Supabase |
| VAPID_PUBLIC_KEY | Clave pública generada localmente |
| VAPID_PRIVATE_KEY | Clave privada generada localmente |
| VAPID_SUBJECT | Un correo de contacto real del equipo con prefijo mailto: |
| CORS_ORIGIN | https://josecruzgg.github.io |
| PUBLIC_APP_URL | https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ |

La configuración `render.yaml` contiene el mismo despliegue Free. No incluye disco de pago. En producción el servidor se niega a arrancar si falta PostgreSQL o alguna clave VAPID, para evitar una demostración que pierda datos silenciosamente.

## 4 Conectar GitHub Pages con el servidor

1. Copiar el origen HTTPS asignado por Render, sin barra final ni ruta.
2. En el repositorio GitHub abrir **Settings → Secrets and variables → Actions → Variables**.
3. Crear la variable pública `PWA_API_BASE_URL` con ese origen. No es un secreto ni lleva contraseñas.
4. Ejecutar de nuevo el workflow **Publicar Sierra Móvil PWA** desde Actions.
5. Abrir el frontend y aceptar la actualización del service worker cuando aparezca el aviso.

Las llamadas API y los enlaces de las fichas usan esa URL. El service worker también la carga para sincronizar cuando no está abierta la página. Mientras no se configure, Pages permite consultar el catálogo y guardar solicitudes; mantiene deshabilitados los enlaces y alertas que necesitan servidor.

## 5 Cerrar las verificaciones pendientes

- Abrir `/api/health` en Render: debe devolver `ok: true`, versión 1.2.0 y `storage: postgresql`.
- Abrir una ficha desde Horarios y guardar un favorito. Comprobar el contenido inicial con JavaScript deshabilitado y la interacción al habilitarlo.
- Guardar una solicitud sin conexión; reconectar y comprobar un solo registro en `sierra_pwa.store`.
- Reiniciar Render y reenviar el mismo identificador: debe deduplicarlo.
- Activar alertas desde un navegador compatible y usar **Probar alerta Push**. Guardar la notificación real con título y texto de Sierra Móvil.
- Instalar desde un navegador normal y documentar el modo standalone. El modo privado no es válido para esta prueba.
- Probar GPS en un teléfono real y repetir con el permiso denegado.
- Añadir URL del servidor, fecha, dispositivo y resultados al reporte. No marcar estos pasos como aprobados sin ejecutarlos.

Render Free puede suspenderse por inactividad y su primer arranque puede tardar. Abrir el servidor antes de la exposición. Supabase Free puede pausar proyectos poco activos; revisar el panel antes de presentar. Estas limitaciones no se solucionan guardando SQLite en el disco efímero de Render.

Fuentes: https://render.com/docs/free y https://supabase.com/docs/guides/database/connecting-to-postgres y https://supabase.com/docs/guides/platform/free-project-pausing.
