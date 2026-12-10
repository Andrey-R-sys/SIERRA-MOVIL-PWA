# Reporte final de Sierra Móvil como PWA

Proyecto de movilidad para la Sierra Gorda de Querétaro. La entrega web conserva los módulos públicos y la identidad de la aplicación original e incorpora instalación, funcionamiento offline, sincronización y notificaciones.

| Dato | Información |
| --- | --- |
| Integrantes | Oliver Edson Montes Rodríguez; José Cruz Ramírez Fortanel; Andrey Romero Rivera |
| Actividad | Proyecto final · Tu proyecto integrador como PWA |
| Docente de la actividad | Daniel Martínez Trejo |
| Fecha y versión | 10 de diciembre de 2026 · versión 1.2.1 |
| Repositorio | https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA |
| Aplicación | https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ |
| Validación | 10 pruebas del servidor y 13 recorridos del navegador aprobados |
| Servidor público | Publicación del servidor pendiente de verificación. |
| Corrección académica | Lista T01 a T12 corregida con la guía original de la Clínica. Entrega complementaria de la tabla. |

Estado de la entrega. Frontend publicado en GitHub Pages. Las pruebas distinguen ejecución local, verificación pública y comprobaciones en dispositivo. Las capturas anteriores conservan sus condiciones originales.


## 1 Alcance y continuidad del proyecto original

La PWA integra Mapa, Choferes y Horarios, además de Splash e Inicio. Se conservaron el buscador flotante, los filtros Todos, Taxis, Autobuses y Vans, las tarjetas blancas, el acento turquesa y la navegación inferior. Se reutilizó el catálogo original: tres sitios de taxi, ocho choferes y cuatro rutas, junto con geometrías viales ya incluidas en el proyecto.

La consulta pública funciona sin autenticación. La administración de usuarios, los cambios de rutas y la operación real de transportistas de la aplicación nativa no forman parte de los tres módulos seleccionados. La solicitud Qroride demuestra almacenamiento y sincronización; no confirma una reserva de transporte.

El catálogo es una instantánea académica del 10 de diciembre a las 08:00, generada a partir de src/data/mockTransportData.ts y sus geometrías. Las etiquetas de estado, fotografías y horarios corresponden a ejemplos del proyecto; no acreditan disponibilidad o verificación oficial de las personas representadas.

| Elemento | Implementación y finalidad |
| --- | --- |
| Frontend | HTML, CSS y JavaScript; Leaflet local para el mapa y las geometrías. |
| Persistencia del navegador | IndexedDB para catálogo, favoritos y cola; localStorage para preferencias. |
| Service worker | Shell offline, estrategias de caché, sincronización, aviso de versión y manejador push. |
| Servidor Express | Ficha SSR hidratada, API de catálogo, validación de solicitudes, deduplicación y VAPID. |
| Datos del servidor | SQLite para desarrollo y PostgreSQL para el servidor publicado. El mismo contrato de almacenamiento se comprobó con una base PostgreSQL local aislada. |
| Publicación | Pages para el frontend; Render Free ejecuta Express. PostgreSQL gestionado conserva las operaciones entre reinicios cuando el servidor está desplegado. |


## 2 Tabla de correspondencia C1 a C12

Las referencias E señalan capturas y recorridos reproducibles. Los registros completos están en reporte/evidencias. Un estado pendiente no se sustituye por la mera presencia de código.

| Código y característica | Pantalla y comportamiento | Evidencia y alcance |
| --- | --- | --- |
| C1 App shell y repositorio | Barra Sierra Móvil y navegación inferior persistente. Repositorio publicado con 14 commits de fases y correcciones posteriores. | E01, E14, E17 y bitácora |
| C2 Manifiesto instalable | standalone; íconos reales 192 y 512; fondo de Splash, manifiesto y aplicación #f8fafc. DevTools no reportó errores de instalabilidad. | E00, E01 y JSON; instalación del SO pendiente |
| C3 Service worker y offline | Shell precargado y activo. Recarga offline de vistas, catálogo, favoritos, marcadores y geometrías locales. | E07, E19 y registro del navegador |
| C4 Estrategias de caché | Cache First para estáticos y Network First para el catálogo, incluso en otro origen. La API sin caché responde JSON de error, no HTML. | Cachés registradas en el JSON |
| C5 CSR y SSR hidratada | Mapa, Choferes y Horarios se renderizan en cliente. /ficha/:id entrega HTML completo y después activa favoritos. | E03, E11, E12, E14, E15. Publicación del servidor pendiente de verificación. |
| C6 Splash e Inicio | Identidad de Sierra Móvil, Home con acceso al mapa, instalación y alertas; ayuda de instalación para navegadores sin prompt. | E00 y E01 |
| C7 IndexedDB y localStorage | Catálogo, favoritos y cola en sierra-movil-db; municipio, pestaña y tema en localStorage. Persisten tras recargar. | E04 y registro de almacenamiento |
| C8 Background Sync sin duplicados | Cola con UUID estable, reintentos del SW y fallback manual. Clave primaria SQL evita duplicados concurrentes y después de reiniciar. | E08, E09 y diez pruebas del servidor |
| C9 Aviso de nueva versión | Worker en espera, banner visible, botón Actualizar ahora y recarga después de cambiar el controlador. | E10; actualización real en el ensayo local |
| C10 Notificaciones push | Suscripción y envío con web-push; claves privadas solo en servidor; título y texto de Sierra Móvil. Evento del navegador inyectado por DevTools. | JSON y pruebas controladas; entrega real externa pendiente |
| C11 GPS y alternativa | Ubicación en mapa y distancias. Al denegar permiso se activa selector manual de localidad. | E05 y E06; coordenadas emuladas, GPS físico pendiente |
| C12 Pruebas y publicación | Diez pruebas del servidor con PostgreSQL temporal y trece recorridos del navegador. Frontend en Pages, servidor Express en Render y almacenamiento PostgreSQL. | E17 a E19 y GitHub Actions. Publicación del servidor pendiente de verificación. |


## 3 Justificación de plataformas y herramientas

El frontend web nativo permite conservar la interfaz del proyecto y controlar directamente instalación, caché e IndexedDB. Leaflet se distribuye dentro del shell para que el mapa conserve marcadores y geometrías locales sin depender de un CDN. Las teselas externas de OpenStreetMap no se precargan masivamente; el mapa base y las fotografías pueden faltar sin conexión, mientras la consulta de datos y los trazos guardados siguen disponibles.

Node.js y Express resuelven en un mismo servidor SSR, API, sincronización y push. La idempotencia se garantiza en SQL, mediante una clave primaria, de forma que los reintentos concurrentes y los reinicios no creen solicitudes repetidas. SQLite simplifica la ejecución local; PostgreSQL conserva las operaciones aunque el disco del servicio web gratuito sea efímero.

GitHub Pages publica el cliente vía Actions. El Blueprint de Render prepara Express y PostgreSQL en red privada. La base gratuita incluida vence a los 30 días. Supabase es una alternativa si el equipo ya cuenta con el proyecto y configura su conexión en el servidor. DESPLIEGUE_GRATUITO.md recoge los dos caminos.


## 4 Parámetros de configuración

| Parámetro | Valor o tratamiento |
| --- | --- |
| Versión | 1.2.1 |
| Node.js | 24.15.0 de la rama 24 |
| Manifest display / start_url / scope | standalone / ./index.html / ./ |
| theme_color / background_color | #0f766e / #f8fafc |
| Cachés | sierra-static-v1.2.1 y sierra-data-v1.2.1 |
| IndexedDB | sierra-movil-db, versión 1: catalog, favorites, sync_queue |
| localStorage | sierra_municipality_filter, sierra_last_tab y sierra_theme |
| Sincronización | sync-sierra-requests; idempotencyKey es clave primaria |
| PWA_API_BASE_URL | URL HTTPS pública del servidor, configurada como variable de GitHub Actions |
| DATABASE_URL | Conexión privada a PostgreSQL, inyectada por Render o configurada para el pooler de Supabase |
| DATABASE_PATH | data/sierra.sqlite, solo desarrollo local |
| VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY | Opcionales si se generan y conservan en PostgreSQL. La API expone únicamente la clave pública |
| CORS_ORIGIN / PUBLIC_APP_URL | https://josecruzgg.github.io / https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ |

El frontend incorpora el origen HTTPS de PWA_API_BASE_URL. La conexión PostgreSQL, la clave privada VAPID y el token de verificación aislada permanecen en el servidor. Los datos usan el esquema privado sierra_pwa con RLS activo. Sin un par VAPID configurado, el servidor genera uno y lo conserva en PostgreSQL.


## 5 Lista anti-fallas T01 a T12

Los IDs y títulos provienen de la guía original de la UTSJR Clínica de PWA, Actividad de Reforzamiento de la Unidad II, pp. 3–4. Las pruebas se adaptan a los módulos de Sierra Móvil. El procedimiento completo y la evidencia por caso están en reporte/lista-antifallas-oficial.md.

| ID | Falla de la guía | Resultado y alcance de la evidencia |
| --- | --- | --- |
| T01 | La app no funciona sin señal | Service worker activo con control de la app en el origen probado. E07 y E19. |
| T02 | Sin red sale el dinosaurio de Chrome | Precaché de shell y respaldo. E07 y E19 documentan recarga offline. |
| T03 | Horarios viejos | Verificado en local: horario inicial A, nuevo B con red y B sin red. |
| T04 | Falla la primera vez la ficha del servidor | Primera visita bajo control del worker y favorito tras recarga offline. Publicación del servidor pendiente de verificación. |
| T05 | Ficha del servidor sin diseño | CSS /styles.css HTTP 200 y diseño aplicado en la primera carga local. Publicación del servidor pendiente de verificación. |
| T06 | Las actualizaciones no llegan | Actualización probada en la primera sesión controlada. |
| T07 | Reseñas que no se envían solas | En Sierra Móvil se aplica a solicitudes de viaje. E08 y E09 documentan la reconexión local. Falta acreditar envío automático con las pestañas cerradas. |
| T08 | Notificación «undefined» | Payload con título y cuerpo. Se acreditó el manejador mediante un evento controlado. La recepción de un proveedor externo se comprueba por separado. |
| T09 | El tema oscuro se olvida | Tema probado al cerrar y reabrir el mismo perfil. |
| T10 | «Cerca de mí» vacío | E05 documenta la alternativa por localidad al denegar GPS en el navegador. |
| T11 | Se ve como página web | Configuración standalone y elegibilidad comprobadas. Lanzamiento desde el icono del sistema pendiente. |
| T12 | Pantalla de carga negra | Manifiesto y Splash claro usan #f8fafc en E00. Queda la captura del arranque en frío en Android. |


## 6 Casos de prueba y resultados

Se ejecutaron diez pruebas del servidor, incluida una instancia PostgreSQL temporal real, y trece recorridos en Edge mediante Playwright. El ensayo separó el frontend bajo /SIERRA-MOVIL/ y el backend en otro origen local. No se detectaron errores JavaScript de página. DevTools devolvió una lista vacía de errores de instalabilidad en un perfil normal temporal.

| ID | Caso del servidor | Resultado |
| --- | --- | --- |
| S01 | Solicitudes, suscripciones y VAPID local persisten después de reiniciar | Aprobado |
| S02 | Veinte envíos concurrentes con la misma clave producen un registro | Aprobado |
| S03 | Campos inválidos se rechazan y el listado no expone datos personales | Aprobado |
| S04 | Se rechazan suscripciones inválidas y envíos sin destinatario | Aprobado |
| S05 | Proveedor push controlado: texto correcto, fallo temporal y expiración | Aprobado; proveedor simulado |
| S06 | Ficha SSR tiene HTML inicial y devuelve 404 para ruta inexistente | Aprobado |
| S07 | PostgreSQL: persistencia, diez envíos concurrentes y reinicio | Aprobado en clúster local aislado |
| S08 | Manifiesto, colores e íconos instalables | Aprobado |
| S09 | Manejadores de install, activate, fetch, sync, push y actualización | Aprobado; comprobación de código |
| S10 | SSR, idempotencia y consulta exclusiva de clave pública VAPID | Aprobado |

| ID | Recorrido del navegador | Resultado |
| --- | --- | --- |
| E01 | App shell y Home con backend en otro origen | APROBADO |
| E02 | Manifiesto, íconos y fondo coinciden; SW activo en subcarpeta | APROBADO |
| E03 | Favoritos IndexedDB y preferencia localStorage sobreviven a recarga | APROBADO |
| E04 | GPS denegado muestra alternativa manual funcional | APROBADO |
| E05 | GPS permitido calcula distancias con coordenadas emuladas | APROBADO |
| E06 | Recarga offline conserva vistas y catálogo | APROBADO |
| E07 | Solicitud offline se guarda y al reconectar se envía una sola vez | APROBADO |
| E08 | Network First guarda el catálogo de otro origen en caché | APROBADO |
| E09 | Actualización real del SW muestra aviso y cambia el controlador | APROBADO |
| E10 | Ficha SSR tiene contenido sin JavaScript y se hidrata con favoritos | APROBADO |
| E11 | Pantalla móvil sin desbordamiento horizontal | APROBADO |
| E12 | Evento push inyectado por DevTools muestra título y texto del proyecto | APROBADO |
| E13 | Mapa y directorio conservan los módulos del proyecto original | APROBADO |

La prueba S05 utiliza un proveedor push controlado para revisar éxitos, errores temporales y suscripciones vencidas. E12 inyecta un evento push por DevTools y comprueba la notificación que muestra el navegador. Ninguna de las dos equivale al envío externo completo por un proveedor de internet. E05 utiliza coordenadas emuladas; el GPS físico queda pendiente.

Registros: pruebas_servidor.txt; verificacion_navegador.json; verificacion_publicada.json; ficha_ssr_original.html. El comando npm test omite la prueba PostgreSQL si no se define TEST_DATABASE_URL; scripts/test-postgres.ps1 la ejecuta con una base local aislada y la detiene al terminar.

Pruebas del backend de esta revisión en SQLite local. Incluyen SSR, autorización del envío de prueba y reintento 201/200 sobre un registro aislado. PostgreSQL de esta revisión se acredita por separado. Registro: pruebas_backend_revision.txt.

Verificaciones de la revisión. T03 APROBADO, T04 APROBADO, T05 APROBADO, T06 APROBADO, T09 APROBADO. Registro: verificacion_correcciones.json.


## 7 Publicación y cierre de la entrega

Repositorio: https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA. Rama: codex/pwa-entrega. Frontend: https://josecruzgg.github.io/SIERRA-MOVIL-PWA/. El historial mantiene los catorce commits originales de fases y añade correcciones sin reescribirlos.

Verificación del frontend público: APROBADO. Publicación del servidor pendiente de verificación.

| Pendiente externo | Acción necesaria para acreditarlo |
| --- | --- |
| Servidor HTTPS | Conectar el Blueprint en Render y verificar /api/health con almacenamiento PostgreSQL. |
| Conexión de Pages | Definir PWA_API_BASE_URL en las variables de Actions y volver a publicar. Ejecutar SSR y Sync en la URL final. |
| Push externo | Suscribir un navegador compatible, usar Probar alerta Push y capturar la notificación real recibida. |
| Instalación y GPS físico | Instalar desde un navegador normal y probar GPS permitido y denegado en un teléfono real. |
| Autorización docente | El historial de la entrega carece del acuse previo. La tabla se ofrece como corrección posterior para el comentario privado de la actividad. |
| Presentación | Ensayar diez minutos con el guion; todos los integrantes deben poder explicar cualquier C1 a C12. |


## 8 Bitácora real de commits

La tabla se obtiene de git log, con el hash, fecha y descripción realmente guardados. El CSV anexo contiene también el hash completo, autor y zona horaria. Corte del historial: c39be48. El commit que incorpora este reporte puede ser posterior a ese corte; el historial remoto permite consultarlo sin introducir una referencia circular en el documento.

Observación registrada. Los catorce commits de fase se registraron del 13:45:11 al 13:45:23 del 9 de diciembre de 2026, UTC-6 (12 segundos). El historial se conserva y las pruebas de esta revisión se registran con cambios posteriores.

| Commit | Fecha y hora | Descripción |
| --- | --- | --- |
| b9ba878 | 2026-12-09 13:45:11 | Fase 0: Inicialización de repositorio, dependencias y protección de claves |
| 724fe04 | 2026-12-09 13:45:11 | Fase 1: App Shell, paleta Sierra Gorda y estilos responsivos |
| daf15e1 | 2026-12-09 13:45:12 | Fase 2: Manifiesto instalable standalone e íconos 192x192 y 512x512 |
| 9976de9 | 2026-12-09 13:45:12 | Fase 3: Página de respaldo offline y manejo de desconexión |
| b104a8b | 2026-12-09 13:45:12 | Fase 4: Splash, Home con botón de instalación y 3 vistas CSR de Sierra Móvil |
| 0fb342e | 2026-12-09 13:45:12 | Fase 5: Datos del dominio Sierra Móvil (bases de taxi, rutas y choferes IQT) |
| 7968932 | 2026-12-09 13:45:12 | Fase 6: Capa de persistencia offline en IndexedDB (sierra-movil-db) |
| 34a4d57 | 2026-12-09 13:45:12 | Fase 7: Service Worker con Cache First, Network First y precaché App Shell |
| f5248fb | 2026-12-09 13:45:12 | Fase 8: Cliente SPA, preferencias en localStorage y cola Background Sync |
| f582633 | 2026-12-09 13:45:13 | Fase 9: Servidor Express con API de catálogo y Ficha SSR hidratada |
| 71eac5a | 2026-12-09 13:45:13 | Fase 10: Configuración de despliegue en la nube para SSR, Sync y Push |
| 02a5fc0 | 2026-12-09 13:45:13 | Fase 11: Workflow de publicación automática en GitHub Pages |
| 0aa3de1 | 2026-12-09 13:45:13 | Fase 12: Pruebas automatizadas C1-C12 y verificación anti-fallas T01-T12 |
| 63cfa1f | 2026-12-09 13:45:23 | Fase 13: Reporte final en Markdown y PDF con bitácora y casos de prueba |
| 50a51fd | 2026-12-10 09:33:28 | fix: conservar Sierra Movil original y completar persistencia, offline y despliegue PWA |
| bfdb621 | 2026-12-10 09:35:02 | fix: esperar hidratacion y verificar mapa, filtros y perfiles originales |
| 0257805 | 2026-12-10 09:38:20 | ci: actualizar acciones oficiales y separar construccion y publicacion de Pages |
| c6f2eea | 2026-12-10 09:47:00 | fix: proteger datos de Supabase y aclarar servicios pendientes en Pages |
| ff7cc63 | 2026-12-10 10:29:23 | docs: completar reporte PWA con portada del equipo, 19 evidencias y bitacora real |
| c39be48 | 2026-12-10 14:23:46 | fix: preparar backend HTTPS y resolver fallas de actualizacion y tema |


## 9 Evidencias visuales y trazabilidad

Las capturas se generaron ejecutando la PWA y no son maquetas. Las figuras locales proceden de un entorno aislado de navegador; las figuras de Pages se identifican expresamente. Los archivos JSON incluyen resultados, almacenamiento, cachés, alcance del worker y el modo de las pruebas.

| Evento de prueba | Texto observado |
| --- | --- |
| Título | Sierra Móvil - Aviso de Ruta |
| Cuerpo | Consulta tus horarios en Sierra Móvil. |
| Método | Evento inyectado por DevTools; no es entrega real de un proveedor Push. |

Se adjunta un inventario SHA-256 para verificar la integridad de capturas y registros. Las imágenes conservan sus dimensiones de captura; la paginación solo cambia su escala de presentación.


## Splash de Sierra Móvil

![Splash de Sierra Móvil](evidencias/E00_splash.png)

C2 y C6. Fondo claro coherente con la aplicación y el manifiesto.


## Inicio e instalación

![Inicio e instalación](evidencias/E01_home.png)

C1 y C6. Acceso a los módulos y botón real de instalación del navegador.


## Horarios del proyecto original

![Horarios del proyecto original](evidencias/E03_rutas.png)

C5. Operadores, rutas e itinerarios importados de Sierra Móvil; son datos de demostración.


## Preferencias y favoritos persistentes

![Preferencias y favoritos persistentes](evidencias/E04_persistencia.png)

C7. El municipio y el favorito siguen presentes después de recargar.


## Alternativa al permiso de ubicación

![Alternativa al permiso de ubicación](evidencias/E05_gps_denegado.png)

C11. El selector manual sigue permitiendo ubicar al usuario en el mapa.


## Ubicación permitida en el navegador

![Ubicación permitida en el navegador](evidencias/E06_gps_permitido_emulado.png)

C11. La prueba emplea coordenadas emuladas de Jalpan; no acredita GPS físico.


## Consulta sin conexión

![Consulta sin conexión](evidencias/E07_offline.png)

C3 y C4. La recarga conserva las rutas sin depender de una respuesta del servidor.


## Solicitud guardada sin red

![Solicitud guardada sin red](evidencias/E08_cola_offline.png)

C7 y C8. El formulario informa que la solicitud está pendiente, sin declararla enviada.


## Sincronización al reconectar

![Sincronización al reconectar](evidencias/E09_sincronizada.png)

C8. Cola vacía tras reconectar; la verificación del servidor confirma un solo registro.


## Nueva versión disponible

![Nueva versión disponible](evidencias/E10_actualizacion.png)

C9. Se observó el banner al registrar realmente una versión distinta del service worker.


## Ficha con JavaScript deshabilitado

![Ficha con JavaScript deshabilitado](evidencias/E11_ssr_sin_javascript.png)

C5. El servidor ya entrega el nombre, horarios, tarifa y paradas en el HTML inicial.


## Ficha después de la hidratación

![Ficha después de la hidratación](evidencias/E12_ssr_hidratada.png)

C5 y C7. El botón se habilita al terminar la preparación y guarda el favorito en IndexedDB.


## Inicio adaptado al teléfono

![Inicio adaptado al teléfono](evidencias/E13_movil.png)

C6 y C12. Vista de 390 por 844 píxeles, sin desbordamiento horizontal de la página.


## Mapa con la identidad de Sierra Móvil

![Mapa con la identidad de Sierra Móvil](evidencias/E14_mapa_original.png)

C1, C5 y C11. Buscador flotante, filtros, marcadores, controles y navegación inferior.


## Directorio de choferes

![Directorio de choferes](evidencias/E15_directorio_original.png)

C5. Datos del catálogo original, tarjetas blancas y acciones de consulta.


## Perfil del conductor

![Perfil del conductor](evidencias/E16_perfil_conductor.png)

C5. Consulta del vehículo y opción de ubicarlo en el mapa.


## Frontend publicado en GitHub Pages

![Frontend publicado en GitHub Pages](evidencias/E17_publicada.png)

C12. Captura de la URL HTTPS pública, distinta del ensayo local.


## Mapa en el frontend público

![Mapa en el frontend público](evidencias/E18_publicada_mapa.png)

C1 y C12. La versión publicada conserva el mapa y la navegación de la app original.


## Frontend público sin conexión

![Frontend público sin conexión](evidencias/E19_publicada_offline.png)

C3 y C12. La versión publicada recarga sin red y conserva datos, marcadores y geometrías locales.


## Tema oscuro después de reabrir

![Tema oscuro después de reabrir](evidencias/E20_tema_persistente.png)

T09 y C7. Edge conservó el tema oscuro al cerrar y reabrir el perfil local y al recargar sin conexión.


## 10 Referencias y archivos de entrega

Requisitos: consigna Proyecto final · Tu proyecto integrador como PWA proporcionada por el equipo, publicada el 2 de diciembre. Código, historial Git, JSON de verificaciones y capturas se inspeccionaron directamente. La lista antifallas se cotejó con Clínica de PWA. Actividad de Reforzamiento AWP, Unidad II, UTSJR, SEP–DIC 2026, pp. 3–4 (Reforzamiento-AWP-Unidad2-Alumno.pdf).

GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages

Render Free: https://render.com/docs/free

Conexión PostgreSQL en Supabase: https://supabase.com/docs/guides/database/connecting-to-postgres

Pausa de proyectos gratuitos: https://supabase.com/docs/guides/platform/free-project-pausing

SQLite de Node.js 24: https://nodejs.org/download/release/v24.15.0/docs/api/sqlite.html

Leaflet y licencia: https://leafletjs.com/ y public/vendor/leaflet/LICENSE

Datos cartográficos: https://www.openstreetmap.org/copyright

Documentos anexos: reporte final en PDF, HTML y Markdown; BITACORA_COMMITS.csv; TABLA_PARA_AUTORIZACION.md; DESPLIEGUE_GRATUITO.md; GUION_DEMOSTRACION_10_MINUTOS.md; evidencias con capturas, registros e inventario SHA-256. El reporte expone los pendientes para evitar que la documentación afirme un despliegue o una autorización inexistentes.
