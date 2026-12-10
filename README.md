# Sierra Móvil PWA

Versión web del proyecto Sierra Móvil para consultar el mapa de transporte, el directorio de choferes y los horarios de la Sierra Gorda. Conserva el diseño de la app original: mapa claro, buscador flotante, filtros de transporte, tarjetas blancas, acento turquesa y navegación inferior.

- Repositorio: https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA
- Frontend: https://josecruzgg.github.io/SIERRA-MOVIL-PWA/
- Rama de entrega: `codex/pwa-entrega`.
- Servidor público de SSR, Sync y Push: el Blueprint prepara el servicio y PostgreSQL privado. Consultar el estado de verificación en el reporte corregido.

El catálogo procede de `src/data/mockTransportData.ts` del proyecto original. Es una instantánea académica, no disponibilidad en vivo ni horarios confirmados por las transportistas. La PWA incorpora los tres módulos públicos; la administración de usuarios de la app nativa queda fuera del alcance de esta entrega.

## Ejecutar el proyecto completo

Requiere Node.js 24.15 o posterior de la rama 24.

```powershell
npm ci
npm start
```

Abrir http://localhost:3000. Sin variables privadas usa SQLite en `data/sierra.sqlite` y conserva las claves VAPID locales entre reinicios. Esa carpeta está excluida de Git.

## Pruebas y evidencias

```powershell
npm test
npm run test:browser
```

La segunda orden usa Edge instalado, con un perfil temporal independiente. También admite `BROWSER_CHANNEL=chrome` si se dispone de Chrome. Prueba frontend y servidor en dos orígenes locales para reproducir la separación de Pages y el servidor. Genera capturas y un registro JSON en `reporte/evidencias/`.

Para comprobar PostgreSQL con una instalación local aislada:

```powershell
.\scripts\test-postgres.ps1
```

El script crea un clúster temporal, vinculado únicamente a `127.0.0.1`, y lo detiene al terminar. No accede al proyecto Supabase. La prueba PostgreSQL se omite en `npm test` cuando no se define `TEST_DATABASE_URL`.

Las pruebas de push del navegador inyectan un evento mediante DevTools; la entrega completa a través de un proveedor y la instalación en el sistema operativo requieren una comprobación manual en el despliegue final.

## Documentos de entrega

- [Reporte final en PDF](reporte/REPORTE_FINAL_PWA_SIERRA_MOVIL.pdf).
- [Reporte editable en Word con la portada indicada](reporte/REPORTE_FINAL_PWA_SIERRA_MOVIL.docx).
- [Reporte editable en Markdown](reporte/REPORTE_FINAL_PWA_SIERRA_MOVIL.md).
- [Publicación con Render y PostgreSQL](reporte/DESPLIEGUE_GRATUITO.md).
- [Lista antifallas oficial T01–T12](reporte/lista-antifallas-oficial.md).
- [Validación real de push en el dispositivo](reporte/prueba-publica-push.md).
- [Guion para la demostración de diez minutos](reporte/GUION_DEMOSTRACION_10_MINUTOS.md).
- [Bitácora de commits](reporte/BITACORA_COMMITS.csv).
- [Matriz de correspondencia para el comentario privado](reporte/TABLA_PARA_AUTORIZACION.md).

## Comportamiento PWA

El shell y las bibliotecas están alojados localmente y usan Cache First. El catálogo de la API usa Network First con respaldo en caché e IndexedDB. Los favoritos y la cola se conservan en IndexedDB; municipio, última pestaña y tema, en localStorage. La sincronización reintenta sin cambiar la clave de idempotencia. El servidor impide duplicados mediante una clave primaria y PostgreSQL conserva la deduplicación entre reinicios.

Sin conexión permanecen disponibles los módulos y las geometrías locales del mapa. Las teselas de OpenStreetMap y las fotografías externas requieren red y no se descargan masivamente; las fotografías tienen un respaldo con iniciales.

## Seguridad de la configuración

Solo `PWA_API_BASE_URL`, una URL pública, se incorpora a `public/config.js`. La conexión PostgreSQL y la clave privada VAPID permanecen en el servidor. Si no se proporciona un par VAPID, se genera y conserva en el almacén privado. En Supabase, los datos del servidor se almacenan en el esquema privado `sierra_pwa`, con RLS activado y sin publicarlo en la API de datos.

La ficha SSR devuelve HTML antes de ejecutar JavaScript y habilita favoritos después de hidratarse. Al alojarse en otro origen, sus favoritos pertenecen al almacenamiento de ese origen; los del frontend Pages se guardan de forma independiente.

Leaflet se distribuye con su licencia en `public/vendor/leaflet/`. El mapa muestra la atribución a OpenStreetMap.

El PDF usa la portada proporcionada por el equipo, con sus datos actualizados al proyecto PWA. Para reconstruir los documentos: ejecutar `scripts/build-report.py` y después `scripts/finish-document.py` con Python y las bibliotecas ReportLab, python-docx, lxml y pypdf.
