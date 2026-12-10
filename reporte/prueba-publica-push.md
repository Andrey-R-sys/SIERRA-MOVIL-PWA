# Verificación pública y prueba de alertas de Sierra Móvil

La verificación exige dos URLs HTTPS accesibles sin iniciar sesión: GitHub Pages para el frontend y el servidor de Sierra Móvil para fichas SSR, sincronización y alertas. Ejecuta el procedimiento contra una versión ya publicada. Conserva en el reporte el commit del frontend y la versión del servidor que se probaron.

## 1. Verificar Pages y el servidor

Desde la raíz del repositorio, reemplaza el valor de `$backend` con el origen HTTPS publicado en Render. Ejecuta la comprobación de solo lectura y guarda su salida.

```powershell
$frontend = 'https://josecruzgg.github.io/SIERRA-MOVIL-PWA/'
$backend = 'https://<servicio-de-sierra-movil>.onrender.com'
node tests/verify-public-deployment.mjs --frontend $frontend --backend $backend |
  Set-Content -Encoding utf8 reporte/evidencias/verificacion_backend_publico.json
if ($LASTEXITCODE -ne 0) { throw 'Falló la verificación pública.' }
```

El JSON indica si el frontend, el manifiesto, el worker y la configuración web se sirven correctamente, si el origen de Pages tiene acceso al catálogo y supera las solicitudes previas de CORS, si el servidor usa PostgreSQL y si dos fichas de rutas distintas contienen sus datos en el HTML de la respuesta inicial. También verifica que una ruta inexistente responda HTTP 404 y que el servidor publique una clave VAPID válida. La prueba de dispositivo aparece como `MANUAL`.

Registra sincronización idempotente cuando el responsable haya habilitado la prueba aislada en el servidor. Con `PWA_TEST_TOKEN` cargado en el entorno de la terminal por una vía privada, usa este comando. El servidor comprueba una inserción y un reenvío con la misma clave dentro de una prueba aislada, sin conservar las solicitudes sintéticas en el conjunto de datos de usuarios.

```powershell
node tests/verify-public-deployment.mjs --frontend $frontend --backend $backend --isolated-sync |
  Set-Content -Encoding utf8 reporte/evidencias/verificacion_backend_publico.json
if ($LASTEXITCODE -ne 0) { throw 'Falló la verificación pública o la prueba aislada.' }
```

Para aceptar C8 en el servidor, el resultado debe mostrar `firstStatus: 201`, `replayStatus: 200`, `count: 1` e `isolated: true`. Si el servidor carece de la prueba aislada, conserva `OMITIDO` y no envíes una solicitud sintética al formulario ni a `/api/sync/requests` del entorno con datos de usuarios. El ciclo del navegador —guardar offline, recuperar conexión y vaciar la cola— se cubre con el entorno aislado de `npm run test:browser`. Registra esa ejecución como evidencia local. Los valores de `PWA_TEST_TOKEN` y de las claves privadas quedan fuera del JSON, las capturas y el reporte.

## 2. Recibir una notificación en un dispositivo físico

Usa un dispositivo del equipo conectado a Internet, con notificaciones habilitadas para el navegador y sin un modo de concentración que oculte la alerta. Prueba con la dirección HTTPS de GitHub Pages que apunta al servidor verificado. Conserva una sesión normal del navegador.

1. En Android, abre Sierra Móvil en Chrome e instálala desde el menú o el botón **Instalar Sierra Móvil**. En iPhone o iPad con iOS/iPadOS 16.4 o posterior, abre la URL en Safari, elige **Compartir → Agregar a pantalla de inicio** y luego abre Sierra Móvil desde su icono. [Compatibilidad de Web Push en iOS y iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
2. En **Inicio**, toca **Activar alertas** y acepta el permiso del sistema. Comprueba que Sierra Móvil confirme la activación y aparezca **Probar alerta Push**. Realiza la prueba sobre tu propia suscripción. [Permisos y contexto seguro de PushManager](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)
3. Toca **Probar alerta Push**. Abre el centro de notificaciones del dispositivo. Si haces una grabación, muestra el toque, el envío y el aviso del sistema en una misma secuencia. El aviso esperado tiene el título **Sierra Móvil — Aviso de Ruta** y el texto **Próxima salida Jalpan — Querétaro. Consulta los horarios de Sierra Móvil.**
4. Si el aviso aparece, tócalo y comprueba que abre Sierra Móvil. Si hay aceptación del proveedor pero el sistema no presenta el aviso, registra el resultado como **Pendiente de recepción**. Si aparece un error, registra el mensaje visible y el estado de los permisos. Prueba de nuevo cuando termine la ventana de espera indicada por la aplicación.
5. En un perfil o dispositivo de prueba diferente, deniega el permiso de notificaciones. Comprueba que se informa el estado y que puedes consultar horarios o mapa. Si debes repetir en el mismo dispositivo, restablece el permiso desde los ajustes del navegador o del sistema.

La recepción visible del título y el texto acredita la entrega al dispositivo. El mensaje de envío en la app y la inyección de un evento desde DevTools sirven como comprobaciones de componentes por separado.

## 3. Registrar la evidencia

| Campo | Registro de la ejecución |
| --- | --- |
| Fecha, hora y zona | |
| URL pública del frontend y del servidor | |
| Commit del frontend y versión del backend | |
| Modelo, sistema y navegador | |
| Instalación y permiso concedido | |
| Resultado del envío y recepción en el sistema | |
| Título, texto y acción al tocar el aviso | |
| Resultado con permiso denegado | |
| Nombre de la captura o del video | |

Recorta cualquier notificación ajena, dato personal, ID del dispositivo o detalle de suscripción que aparezca en la evidencia. Si todavía falta configurar el backend o probar un dispositivo, deja pendiente la verificación correspondiente y conserva la evidencia pública de Pages como comprobación independiente.
