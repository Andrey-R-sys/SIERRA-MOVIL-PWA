# Tabla de correspondencia para autorización

Anexo de la corrección posterior para el comentario privado de la actividad. La tabla se presenta con fecha real de corrección. Se requiere el acuse del envío si el docente admite la corrección.

| Código | Módulo y característica |
| --- | --- |
| C1 | App shell y repositorio: Barra Sierra Móvil y navegación inferior persistente. Repositorio publicado con 14 commits de fases y correcciones posteriores. |
| C2 | Manifiesto instalable: standalone; íconos reales 192 y 512; fondo de Splash, manifiesto y aplicación #f8fafc. DevTools no reportó errores de instalabilidad. |
| C3 | Service worker y offline: Shell precargado y activo. Recarga offline de vistas, catálogo, favoritos, marcadores y geometrías locales. |
| C4 | Estrategias de caché: Cache First para estáticos y Network First para el catálogo, incluso en otro origen. La API sin caché responde JSON de error, no HTML. |
| C5 | CSR y SSR hidratada: Mapa, Choferes y Horarios se renderizan en cliente. /ficha/:id entrega HTML completo y después activa favoritos. |
| C6 | Splash e Inicio: Identidad de Sierra Móvil, Home con acceso al mapa, instalación y alertas; ayuda de instalación para navegadores sin prompt. |
| C7 | IndexedDB y localStorage: Catálogo, favoritos y cola en sierra-movil-db; municipio, pestaña y tema en localStorage. Persisten tras recargar. |
| C8 | Background Sync sin duplicados: Cola con UUID estable, reintentos del SW y fallback manual. Clave primaria SQL evita duplicados concurrentes y después de reiniciar. |
| C9 | Aviso de nueva versión: Worker en espera, banner visible, botón Actualizar ahora y recarga después de cambiar el controlador. |
| C10 | Notificaciones push: Suscripción y envío con web-push; claves privadas solo en servidor; título y texto de Sierra Móvil. Evento del navegador inyectado por DevTools. |
| C11 | GPS y alternativa: Ubicación en mapa y distancias. Al denegar permiso se activa selector manual de localidad. |
| C12 | Pruebas y publicación: Diez pruebas del servidor con PostgreSQL temporal y trece recorridos del navegador. Frontend en Pages, servidor Express en Render y almacenamiento PostgreSQL. |
