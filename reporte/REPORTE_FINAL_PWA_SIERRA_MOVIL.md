# Reporte final de Sierra Móvil como PWA

Proyecto de movilidad para la Sierra Gorda de Querétaro. La entrega web conserva los módulos públicos y la identidad de la aplicación original e incorpora instalación, funcionamiento offline, sincronización y notificaciones.

| Dato | Información |
| --- | --- |
| Integrantes | Oliver Edson Montes Rodríguez; José Cruz Ramírez Fortanel; Andrey Romero Rivera |
| Actividad | Proyecto final · Tu proyecto integrador como PWA |
| Docente de la actividad | Daniel Martínez Trejo |
| Fecha y versión | 10 de diciembre de 2026 · versión 1.2.0 |
| Repositorio | https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA |
| Aplicación | https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ |
| Validación | 10 pruebas del servidor y 13 recorridos del navegador aprobados |
| Cierre pendiente | Conectar el servidor público con Supabase; acreditar instalación, GPS físico, push externo y autorización docente |

Estado de la entrega: implementación y verificaciones locales completas para el alcance documentado; frontend publicado. No se declara terminada la publicación del servidor ni se presenta una prueba emulada como evidencia de un dispositivo físico o de un proveedor externo.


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
| Datos del servidor | SQLite para desarrollo y PostgreSQL para Supabase. El mismo contrato de almacenamiento se comprobó con una base PostgreSQL local aislada. |
| Publicación | Pages para el frontend; Render Free preparado para Express y Supabase del equipo para datos persistentes. |


## 2 Tabla de correspondencia C1 a C12

Las referencias E señalan capturas y recorridos reproducibles. Los registros completos están en reporte/evidencias. Un estado pendiente no se sustituye por la mera presencia de código.

| Código y característica | Pantalla y comportamiento | Evidencia y alcance |
| --- | --- | --- |
| C1 App shell y repositorio | Barra Sierra Móvil y navegación inferior persistente. Repositorio publicado con 14 commits de fases y correcciones posteriores. | E01, E14, E17 y bitácora |
| C2 Manifiesto instalable | standalone; íconos reales 192 y 512; fondo de Splash, manifiesto y aplicación #f8fafc. DevTools no reportó errores de instalabilidad. | E00, E01 y JSON; instalación del SO pendiente |
| C3 Service worker y offline | Shell precargado y activo. Recarga offline de vistas, catálogo, favoritos, marcadores y geometrías locales. | E07, E19 y registro del navegador |
| C4 Estrategias de caché | Cache First para estáticos y Network First para el catálogo, incluso en otro origen. La API sin caché responde JSON de error, no HTML. | Cachés registradas en el JSON |
| C5 CSR y SSR hidratada | Mapa, Choferes y Horarios se renderizan en cliente. /ficha/:id entrega HTML completo y después activa favoritos. | E03, E11, E12, E14, E15; servidor público pendiente |
| C6 Splash e Inicio | Identidad de Sierra Móvil, Home con acceso al mapa, instalación y alertas; ayuda de instalación para navegadores sin prompt. | E00 y E01 |
| C7 IndexedDB y localStorage | Catálogo, favoritos y cola en sierra-movil-db; municipio y pestaña en localStorage. Persisten tras recargar. | E04 y registro de almacenamiento |
| C8 Background Sync sin duplicados | Cola con UUID estable, reintentos del SW y fallback manual. Clave primaria SQL evita duplicados concurrentes y después de reiniciar. | E08, E09 y diez pruebas del servidor |
| C9 Aviso de nueva versión | Worker en espera, banner visible, botón Actualizar ahora y recarga después de cambiar el controlador. | E10; actualización real en el ensayo local |
| C10 Notificaciones push | Suscripción y envío con web-push; claves privadas solo en servidor; título y texto de Sierra Móvil. Evento del navegador inyectado por DevTools. | JSON y pruebas controladas; entrega real externa pendiente |
| C11 GPS y alternativa | Ubicación en mapa y distancias. Al denegar permiso se activa selector manual de localidad. | E05 y E06; coordenadas emuladas, GPS físico pendiente |
| C12 Pruebas y publicación | Diez pruebas del servidor con PostgreSQL temporal y trece recorridos del navegador. Frontend publicado en Pages; backend preparado para Render Free y Supabase. | E17 a E19, logs y GitHub Actions; backend pendiente |


## 3 Justificación de plataformas y herramientas

El frontend web nativo permite conservar la interfaz del proyecto y controlar directamente instalación, caché e IndexedDB. Leaflet se distribuye dentro del shell para que el mapa conserve marcadores y geometrías locales sin depender de un CDN. Las teselas externas de OpenStreetMap no se precargan masivamente; el mapa base y las fotografías pueden faltar sin conexión, mientras la consulta de datos y los trazos guardados siguen disponibles.

Node.js y Express resuelven en un mismo servidor SSR, API, sincronización y push. La idempotencia se garantiza en SQL, mediante una clave primaria, de forma que los reintentos concurrentes y los reinicios no creen solicitudes repetidas. SQLite simplifica la ejecución local; PostgreSQL permite usar Supabase sin depender del disco efímero de Render Free.

GitHub Pages conserva un frontend estático gratuito y reproducible mediante Actions. Render Free ejecutaría el servidor y Supabase Free conservaría sus datos. No se contrató ningún plan de pago. El equipo confirmó que dispone de Supabase, pero todavía no se aportó la conexión privada ni una cuenta de alojamiento del servidor. Las instrucciones detalladas están en DESPLIEGUE_GRATUITO.md.


## 4 Parámetros de configuración

| Parámetro | Valor o tratamiento |
| --- | --- |
| Versión | 1.2.0 |
| Node.js | 24.15.0 de la rama 24 |
| Manifest display / start_url / scope | standalone / ./index.html / ./ |
| theme_color / background_color | #0f766e / #f8fafc |
| Cachés | sierra-static-v1.2.0 y sierra-data-v1.2.0 |
| IndexedDB | sierra-movil-db, versión 1: catalog, favorites, sync_queue |
| localStorage | sierra_municipality_filter y sierra_last_tab |
| Sincronización | sync-sierra-requests; idempotencyKey es clave primaria |
| PWA_API_BASE_URL | URL HTTPS pública del servidor, configurada como variable de GitHub Actions |
| DATABASE_URL | Cadena PostgreSQL privada de Supabase. No se incluye su valor |
| DATABASE_PATH | data/sierra.sqlite, solo desarrollo local |
| VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY | Variables del servidor. Solo la clave pública se expone por la API |
| CORS_ORIGIN / PUBLIC_APP_URL | https://josecruzgg.github.io / https://josecruzgg.github.io/SIERRA-MOVIL-PWA/ |

La configuración pública se genera en cada despliegue a partir de PWA_API_BASE_URL. Las contraseñas, DATABASE_URL y VAPID_PRIVATE_KEY nunca se incorporan al frontend. En Supabase se usa el esquema sierra_pwa, no expuesto por la API pública, con RLS activo. Las claves VAPID de producción se leen del entorno y no se duplican en la base de datos.


## 5 Lista anti-fallas T01 a T12

Esta tabla documenta los doce controles utilizados en la entrega. No se recibió el documento original de la Actividad Fallas ni la guía íntegra de fases; por tanto, el equipo debe contrastar sus enunciados y numeración con los materiales del docente antes de presentar.

| Código | Control | Resultado comprobado |
| --- | --- | --- |
| T01 | Manifiesto enlazado e íconos PNG reales 192 y 512 | Verificado en archivos y navegador |
| T02 | Color de Splash idéntico al fondo y al background_color | Verificado: #f8fafc |
| T03 | Worker activo con alcance de la subcarpeta de la aplicación | Verificado localmente y en Pages |
| T04 | Recarga offline con shell y datos locales | Verificado; mapas base externos requieren red |
| T05 | Cache First para estáticos y Network First para datos | Verificado también entre dos orígenes |
| T06 | Vistas propias y contenido SSR antes de ejecutar JavaScript | Verificado localmente; SSR público pendiente |
| T07 | Instalación desde Home y orientación cuando no hay prompt | Prompt observado; instalación del SO pendiente |
| T08 | Persistencia dual y recuperación después de recargar | Verificado en IndexedDB y localStorage |
| T09 | Sync conserva la clave y el servidor impide duplicados | Verificado con reinicio y concurrencia SQLite/PostgreSQL |
| T10 | Aviso de actualización antes de activar el worker nuevo | Verificado con dos versiones en el ensayo |
| T11 | Push del proyecto y protección de claves privadas | Evento inyectado y pruebas controladas; envío real pendiente |
| T12 | GPS con alternativa usable si se niega el permiso | Verificado en navegador; pendiente en teléfono físico |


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


## 7 Publicación y cierre de la entrega

Repositorio: https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA. Rama: codex/pwa-entrega. Frontend: https://josecruzgg.github.io/SIERRA-MOVIL-PWA/. El historial mantiene los catorce commits originales de fases y añade correcciones sin reescribirlos.

La verificación del frontend público tiene estado APROBADO. Los resultados de GitHub Actions y el código HTTP de la URL se conservan como evidencia. Mientras no se configure el servidor, la versión estática permite consultar datos, guardar favoritos y poner solicitudes en cola, y no presenta los servicios de red como operativos.

| Pendiente externo | Acción necesaria para acreditarlo |
| --- | --- |
| Servidor y Supabase | Crear o conectar Render Free, definir DATABASE_URL del pooler de Supabase y claves VAPID estables; verificar /api/health con storage postgresql. |
| Conexión de Pages | Definir PWA_API_BASE_URL en las variables de Actions y volver a publicar. Ejecutar SSR y Sync en la URL final. |
| Push externo | Suscribir un navegador compatible, usar Probar alerta Push y capturar la notificación real recibida. |
| Instalación y GPS físico | Instalar desde un navegador normal y probar GPS permitido y denegado en un teléfono real. |
| Autorización docente | Enviar o acreditar el comentario privado con la tabla de correspondencia; no se inventa una aprobación ni se puede volver previa una autorización posterior. |
| Presentación | Ensayar diez minutos con el guion; todos los integrantes deben poder explicar cualquier C1 a C12. |


## 8 Bitácora real de commits

La tabla se obtiene de git log, con el hash, fecha y descripción realmente guardados. El CSV anexo contiene también el hash completo, autor y zona horaria. Corte del historial: c6f2eea. El commit que incorpora este reporte puede ser posterior a ese corte; el historial remoto permite consultarlo sin introducir una referencia circular en el documento.

| Commit | Fecha | Descripción |
| --- | --- | --- |
| b9ba878 | 2026-12-09 | Fase 0: Inicialización de repositorio, dependencias y protección de claves |
| 724fe04 | 2026-12-09 | Fase 1: App Shell, paleta Sierra Gorda y estilos responsivos |
| daf15e1 | 2026-12-09 | Fase 2: Manifiesto instalable standalone e íconos 192x192 y 512x512 |
| 9976de9 | 2026-12-09 | Fase 3: Página de respaldo offline y manejo de desconexión |
| b104a8b | 2026-12-09 | Fase 4: Splash, Home con botón de instalación y 3 vistas CSR de Sierra Móvil |
| 0fb342e | 2026-12-09 | Fase 5: Datos del dominio Sierra Móvil (bases de taxi, rutas y choferes IQT) |
| 7968932 | 2026-12-09 | Fase 6: Capa de persistencia offline en IndexedDB (sierra-movil-db) |
| 34a4d57 | 2026-12-09 | Fase 7: Service Worker con Cache First, Network First y precaché App Shell |
| f5248fb | 2026-12-09 | Fase 8: Cliente SPA, preferencias en localStorage y cola Background Sync |
| f582633 | 2026-12-09 | Fase 9: Servidor Express con API de catálogo y Ficha SSR hidratada |
| 71eac5a | 2026-12-09 | Fase 10: Configuración de despliegue en la nube para SSR, Sync y Push |
| 02a5fc0 | 2026-12-09 | Fase 11: Workflow de publicación automática en GitHub Pages |
| 0aa3de1 | 2026-12-09 | Fase 12: Pruebas automatizadas C1-C12 y verificación anti-fallas T01-T12 |
| 63cfa1f | 2026-12-09 | Fase 13: Reporte final en Markdown y PDF con bitácora y casos de prueba |
| 50a51fd | 2026-12-10 | fix: conservar Sierra Movil original y completar persistencia, offline y despliegue PWA |
| bfdb621 | 2026-12-10 | fix: esperar hidratacion y verificar mapa, filtros y perfiles originales |
| 0257805 | 2026-12-10 | ci: actualizar acciones oficiales y separar construccion y publicacion de Pages |
| c6f2eea | 2026-12-10 | fix: proteger datos de Supabase y aclarar servicios pendientes en Pages |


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


## 10 Referencias y archivos de entrega

Requisitos: consigna Proyecto final · Tu proyecto integrador como PWA proporcionada por el equipo, publicada el 2 de diciembre. Código, historial Git, JSON de verificaciones y capturas se inspeccionaron directamente. No se atribuyen comprobaciones a una lista docente que no se tuvo disponible.

GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages

Render Free: https://render.com/docs/free

Conexión PostgreSQL en Supabase: https://supabase.com/docs/guides/database/connecting-to-postgres

Pausa de proyectos gratuitos: https://supabase.com/docs/guides/platform/free-project-pausing

SQLite de Node.js 24: https://nodejs.org/download/release/v24.15.0/docs/api/sqlite.html

Leaflet y licencia: https://leafletjs.com/ y public/vendor/leaflet/LICENSE

Datos cartográficos: https://www.openstreetmap.org/copyright

Documentos anexos: reporte final en PDF, HTML y Markdown; BITACORA_COMMITS.csv; TABLA_PARA_AUTORIZACION.md; DESPLIEGUE_GRATUITO.md; GUION_DEMOSTRACION_10_MINUTOS.md; evidencias con capturas, registros e inventario SHA-256. El reporte expone los pendientes para evitar que la documentación afirme un despliegue o una autorización inexistentes.
