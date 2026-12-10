# Demostración de Sierra Móvil en diez minutos

Cada integrante debe poder explicar cualquier C1 a C12, porque la asignación será aleatoria. El guion organiza el recorrido; no reemplaza esa preparación.

| Tiempo | Acción | Qué explicar |
| --- | --- | --- |
| 0:00 a 1:00 | Abrir Splash e Inicio; mostrar el repositorio | Proyecto propio, tres módulos y shell persistente. C1, C5, C6. |
| 1:00 a 2:00 | Mostrar el manifiesto e instalación en navegador normal | standalone, íconos y fondo idéntico. C2, C6. |
| 2:00 a 3:00 | Entrar al mapa, buscar una unidad y cambiar filtros | Se conserva el proyecto original. Usar GPS y después denegarlo para mostrar la alternativa. C11. |
| 3:00 a 4:00 | Abrir Choferes, buscar y ver un perfil | Navegación CSR, directorio original y enlaces de contacto. C5. |
| 4:00 a 5:00 | Abrir Horarios y una ficha SSR; guardar favorito | HTML servido antes de JavaScript, hidratación y almacenamiento. C5, C7. |
| 5:00 a 6:00 | Activar el tema oscuro, reabrir y consultar sin red | localStorage, IndexedDB, shell y catálogo guardados. C3, C4, C7. |
| 6:00 a 7:00 | Enviar una solicitud offline y reconectar | Cola persistente, clave única, un registro aunque se reintente. C8. |
| 7:00 a 8:00 | Mostrar un aviso de versión nueva y actualizar | Worker en espera, decisión del usuario y cambio de controlador. C9. |
| 8:00 a 9:00 | Recibir una alerta Push real | Suscripción, claves VAPID privadas en el servidor y texto del proyecto. C10. |
| 9:00 a 10:00 | Mostrar resultados, bitácora, URL y límites de la demo | Pruebas, publicación y lista anti-fallas. C12. |

## Preparación de la exposición

Comprobar el endpoint /api/health del servidor HTTPS, la conexión en config.js de Pages y el estado de PostgreSQL. Abrir el catálogo con red y tener el PDF disponible. Usar datos ficticios en las solicitudes. Preparar dos versiones distintas del service worker para demostrar el aviso, sin cambiarlo automáticamente durante la explicación.

Si el servidor público todavía no se ha conectado, usar `npm start` para demostrar localmente SSR, Sync y Push, e informar que eso no equivale a cumplir la publicación del servidor. Las capturas de DevTools del reporte prueban el manejador push, no una entrega externa real.

## Preguntas que todos deben poder responder

Qué guarda cada caché; cómo se recupera el catálogo sin red; por qué localStorage no sustituye IndexedDB; dónde se asegura la idempotencia; por qué una clave privada no puede ir en `config.js`; qué ocurre al rechazar GPS; cómo espera el worker nuevo; por qué Pages necesita otro servidor; y qué datos son demostrativos.
