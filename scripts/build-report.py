"""Construye el reporte desde las verificaciones reales y el historial Git."""
from pathlib import Path
from datetime import datetime
import csv
import hashlib
import json
import re
import subprocess
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'reporte'
EVIDENCE = OUT / 'evidencias'
browser = json.loads((EVIDENCE / 'verificacion_navegador.json').read_text(encoding='utf-8'))
assert not browser.get('failure'), 'No se puede declarar aprobado un recorrido fallido'
assert len(browser['cases']) == 13
server = (EVIDENCE / 'pruebas_servidor.txt').read_text(encoding='utf-8-sig')
assert re.search(r'pass\s+10', server), 'Se requiere la ejecución completa, con PostgreSQL'
publication_file = EVIDENCE / 'verificacion_publicada.json'
publication = json.loads(publication_file.read_text(encoding='utf-8')) if publication_file.exists() else {}
commits = []
history = subprocess.check_output(['git', 'log', '--reverse', '--date=iso-strict', '--format=%H|%ad|%an|%s'], cwd=ROOT).decode('utf-8')
for line in history.splitlines():
    sha, date, author, message = line.split('|', 3)
    commits.append({'hash': sha, 'date': date, 'author': author, 'message': message})
assert all(any(c['message'].startswith(f'Fase {i}:') for c in commits) for i in range(14))
with (OUT / 'BITACORA_COMMITS.csv').open('w', newline='', encoding='utf-8-sig') as stream:
    writer = csv.writer(stream)
    writer.writerow(['Commit completo', 'Fecha y zona horaria', 'Autor', 'Descripción'])
    writer.writerows([c['hash'], c['date'], c['author'], c['message']] for c in commits)
manifest = json.loads((ROOT / 'public/manifest.webmanifest').read_text(encoding='utf-8'))
package = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
catalog = json.loads((ROOT / 'public/data/catalog.json').read_text(encoding='utf-8'))

correspondence = [
 ('C1', 'App shell y repositorio', 'Barra Sierra Móvil y navegación inferior persistente. Repositorio publicado con 14 commits de fases y correcciones posteriores.', 'E01, E14, E17 y bitácora'),
 ('C2', 'Manifiesto instalable', 'standalone; íconos reales 192 y 512; fondo de Splash, manifiesto y aplicación #f8fafc. DevTools no reportó errores de instalabilidad.', 'E00, E01 y JSON; instalación del SO pendiente'),
 ('C3', 'Service worker y offline', 'Shell precargado y activo. Recarga offline de vistas, catálogo, favoritos, marcadores y geometrías locales.', 'E07, E19 y registro del navegador'),
 ('C4', 'Estrategias de caché', 'Cache First para estáticos y Network First para el catálogo, incluso en otro origen. La API sin caché responde JSON de error, no HTML.', 'Cachés registradas en el JSON'),
 ('C5', 'CSR y SSR hidratada', 'Mapa, Choferes y Horarios se renderizan en cliente. /ficha/:id entrega HTML completo y después activa favoritos.', 'E03, E11, E12, E14, E15; servidor público pendiente'),
 ('C6', 'Splash e Inicio', 'Identidad de Sierra Móvil, Home con acceso al mapa, instalación y alertas; ayuda de instalación para navegadores sin prompt.', 'E00 y E01'),
 ('C7', 'IndexedDB y localStorage', 'Catálogo, favoritos y cola en sierra-movil-db; municipio y pestaña en localStorage. Persisten tras recargar.', 'E04 y registro de almacenamiento'),
 ('C8', 'Background Sync sin duplicados', 'Cola con UUID estable, reintentos del SW y fallback manual. Clave primaria SQL evita duplicados concurrentes y después de reiniciar.', 'E08, E09 y diez pruebas del servidor'),
 ('C9', 'Aviso de nueva versión', 'Worker en espera, banner visible, botón Actualizar ahora y recarga después de cambiar el controlador.', 'E10; actualización real en el ensayo local'),
 ('C10', 'Notificaciones push', 'Suscripción y envío con web-push; claves privadas solo en servidor; título y texto de Sierra Móvil. Evento del navegador inyectado por DevTools.', 'JSON y pruebas controladas; entrega real externa pendiente'),
 ('C11', 'GPS y alternativa', 'Ubicación en mapa y distancias. Al denegar permiso se activa selector manual de localidad.', 'E05 y E06; coordenadas emuladas, GPS físico pendiente'),
 ('C12', 'Pruebas y publicación', 'Diez pruebas del servidor con PostgreSQL temporal y trece recorridos del navegador. Frontend publicado en Pages; backend preparado para Render Free y Supabase.', 'E17 a E19, logs y GitHub Actions; backend pendiente'),
]
anti = [
 ('T01', 'Manifiesto enlazado e íconos PNG reales 192 y 512', 'Verificado en archivos y navegador'),
 ('T02', 'Color de Splash idéntico al fondo y al background_color', 'Verificado: #f8fafc'),
 ('T03', 'Worker activo con alcance de la subcarpeta de la aplicación', 'Verificado localmente y en Pages'),
 ('T04', 'Recarga offline con shell y datos locales', 'Verificado; mapas base externos requieren red'),
 ('T05', 'Cache First para estáticos y Network First para datos', 'Verificado también entre dos orígenes'),
 ('T06', 'Vistas propias y contenido SSR antes de ejecutar JavaScript', 'Verificado localmente; SSR público pendiente'),
 ('T07', 'Instalación desde Home y orientación cuando no hay prompt', 'Prompt observado; instalación del SO pendiente'),
 ('T08', 'Persistencia dual y recuperación después de recargar', 'Verificado en IndexedDB y localStorage'),
 ('T09', 'Sync conserva la clave y el servidor impide duplicados', 'Verificado con reinicio y concurrencia SQLite/PostgreSQL'),
 ('T10', 'Aviso de actualización antes de activar el worker nuevo', 'Verificado con dos versiones en el ensayo'),
 ('T11', 'Push del proyecto y protección de claves privadas', 'Evento inyectado y pruebas controladas; envío real pendiente'),
 ('T12', 'GPS con alternativa usable si se niega el permiso', 'Verificado en navegador; pendiente en teléfono físico'),
]
parameters = [
 ('Versión', package['version']), ('Node.js', '24.15.0 de la rama 24'),
 ('Manifest display / start_url / scope', 'standalone / ./index.html / ./'),
 ('theme_color / background_color', manifest['theme_color'] + ' / ' + manifest['background_color']),
 ('Cachés', 'sierra-static-v1.2.0 y sierra-data-v1.2.0'),
 ('IndexedDB', 'sierra-movil-db, versión 1: catalog, favorites, sync_queue'),
 ('localStorage', 'sierra_municipality_filter y sierra_last_tab'),
 ('Sincronización', 'sync-sierra-requests; idempotencyKey es clave primaria'),
 ('PWA_API_BASE_URL', 'URL HTTPS pública del servidor, configurada como variable de GitHub Actions'),
 ('DATABASE_URL', 'Cadena PostgreSQL privada de Supabase. No se incluye su valor'),
 ('DATABASE_PATH', 'data/sierra.sqlite, solo desarrollo local'),
 ('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY', 'Variables del servidor. Solo la clave pública se expone por la API'),
 ('CORS_ORIGIN / PUBLIC_APP_URL', 'https://josecruzgg.github.io / https://josecruzgg.github.io/SIERRA-MOVIL-PWA/'),
]
server_cases = [
 ('S01', 'Solicitudes, suscripciones y VAPID local persisten después de reiniciar', 'Aprobado'),
 ('S02', 'Veinte envíos concurrentes con la misma clave producen un registro', 'Aprobado'),
 ('S03', 'Campos inválidos se rechazan y el listado no expone datos personales', 'Aprobado'),
 ('S04', 'Se rechazan suscripciones inválidas y envíos sin destinatario', 'Aprobado'),
 ('S05', 'Proveedor push controlado: texto correcto, fallo temporal y expiración', 'Aprobado; proveedor simulado'),
 ('S06', 'Ficha SSR tiene HTML inicial y devuelve 404 para ruta inexistente', 'Aprobado'),
 ('S07', 'PostgreSQL: persistencia, diez envíos concurrentes y reinicio', 'Aprobado en clúster local aislado'),
 ('S08', 'Manifiesto, colores e íconos instalables', 'Aprobado'),
 ('S09', 'Manejadores de install, activate, fetch, sync, push y actualización', 'Aprobado; comprobación de código'),
 ('S10', 'SSR, idempotencia y consulta exclusiva de clave pública VAPID', 'Aprobado'),
]
captions = {
 'E00_splash.png': ('Splash de Sierra Móvil', 'C2 y C6. Fondo claro coherente con la aplicación y el manifiesto.'),
 'E01_home.png': ('Inicio e instalación', 'C1 y C6. Acceso a los módulos y botón real de instalación del navegador.'),
 'E03_rutas.png': ('Horarios del proyecto original', 'C5. Operadores, rutas e itinerarios importados de Sierra Móvil; son datos de demostración.'),
 'E04_persistencia.png': ('Preferencias y favoritos persistentes', 'C7. El municipio y el favorito siguen presentes después de recargar.'),
 'E05_gps_denegado.png': ('Alternativa al permiso de ubicación', 'C11. El selector manual sigue permitiendo ubicar al usuario en el mapa.'),
 'E06_gps_permitido_emulado.png': ('Ubicación permitida en el navegador', 'C11. La prueba emplea coordenadas emuladas de Jalpan; no acredita GPS físico.'),
 'E07_offline.png': ('Consulta sin conexión', 'C3 y C4. La recarga conserva las rutas sin depender de una respuesta del servidor.'),
 'E08_cola_offline.png': ('Solicitud guardada sin red', 'C7 y C8. El formulario informa que la solicitud está pendiente, sin declararla enviada.'),
 'E09_sincronizada.png': ('Sincronización al reconectar', 'C8. Cola vacía tras reconectar; la verificación del servidor confirma un solo registro.'),
 'E10_actualizacion.png': ('Nueva versión disponible', 'C9. Se observó el banner al registrar realmente una versión distinta del service worker.'),
 'E11_ssr_sin_javascript.png': ('Ficha con JavaScript deshabilitado', 'C5. El servidor ya entrega el nombre, horarios, tarifa y paradas en el HTML inicial.'),
 'E12_ssr_hidratada.png': ('Ficha después de la hidratación', 'C5 y C7. El botón se habilita al terminar la preparación y guarda el favorito en IndexedDB.'),
 'E13_movil.png': ('Inicio adaptado al teléfono', 'C6 y C12. Vista de 390 por 844 píxeles, sin desbordamiento horizontal de la página.'),
 'E14_mapa_original.png': ('Mapa con la identidad de Sierra Móvil', 'C1, C5 y C11. Buscador flotante, filtros, marcadores, controles y navegación inferior.'),
 'E15_directorio_original.png': ('Directorio de choferes', 'C5. Datos del catálogo original, tarjetas blancas y acciones de consulta.'),
 'E16_perfil_conductor.png': ('Perfil del conductor', 'C5. Consulta del vehículo y opción de ubicarlo en el mapa.'),
 'E17_publicada.png': ('Frontend publicado en GitHub Pages', 'C12. Captura de la URL HTTPS pública, distinta del ensayo local.'),
 'E18_publicada_mapa.png': ('Mapa en el frontend público', 'C1 y C12. La versión publicada conserva el mapa y la navegación de la app original.'),
 'E19_publicada_offline.png': ('Frontend público sin conexión', 'C3 y C12. La versión publicada recarga sin red y conserva datos, marcadores y geometrías locales.'),
}

styles = getSampleStyleSheet()
font = 'Helvetica'
if Path('C:/Windows/Fonts/arial.ttf').exists():
    pdfmetrics.registerFont(TTFont('Sierra', 'C:/Windows/Fonts/arial.ttf'))
    pdfmetrics.registerFont(TTFont('Sierra-Bold', 'C:/Windows/Fonts/arialbd.ttf'))
    font = 'Sierra'
bold = font + '-Bold' if font == 'Sierra' else 'Helvetica-Bold'
styles.add(ParagraphStyle(name='Text', fontName=font, fontSize=10, leading=15, spaceAfter=10, textColor=colors.HexColor('#334155')))
styles.add(ParagraphStyle(name='Cell', fontName=font, fontSize=8.4, leading=11.5, spaceAfter=0))
styles.add(ParagraphStyle(name='Head', fontName=bold, fontSize=19, leading=24, textColor=colors.HexColor('#0f172a'), spaceAfter=18, keepWithNext=True))
styles.add(ParagraphStyle(name='SmallText', fontName=font, fontSize=8.5, leading=12, textColor=colors.HexColor('#64748b'), spaceAfter=8))
styles.add(ParagraphStyle(name='CoverTitle', fontName=bold, fontSize=29, leading=35, textColor=colors.HexColor('#0f172a'), spaceAfter=22))
styles.add(ParagraphStyle(name='CaptionText', fontName=font, fontSize=10, leading=15, textColor=colors.HexColor('#475569'), spaceAfter=14))
story = []
markdown = []
html = []
def normalize(text): return str(text).replace('\u2011', '-').replace('—', '-').replace('–', '-')
def para(text, style='Text'): return Paragraph(escape(normalize(text)).replace('\n', '<br/>'), styles[style])
def heading(title, page=False):
    if page: story.append(PageBreak())
    story.append(para(title, 'Head')); markdown.append('\n## ' + title + '\n'); html.append('<h2>' + escape(title) + '</h2>')
def text(value):
    story.append(para(value)); markdown.append(value + '\n'); html.append('<p>' + escape(value) + '</p>')
def table(headers, rows, widths):
    cells = [[para(value, 'Cell') for value in row] for row in [headers] + list(rows)]
    grid = Table(cells, colWidths=widths, repeatRows=1, hAlign='LEFT')
    grid.setStyle(TableStyle([('BACKGROUND', (0,0),(-1,0),colors.HexColor('#e5f3f1')),('GRID',(0,0),(-1,-1),.5,colors.HexColor('#d9e2e8')),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f8fafc')])]))
    story.append(grid)
    markdown.append('| ' + ' | '.join(headers) + ' |\n| ' + ' | '.join(['---'] * len(headers)) + ' |')
    markdown.extend('| ' + ' | '.join(normalize(v).replace('|','/') for v in row) + ' |' for row in rows)
    markdown.append('')
    html.append('<table><thead><tr>' + ''.join('<th>'+escape(h)+'</th>' for h in headers) + '</tr></thead><tbody>' + ''.join('<tr>'+''.join('<td>'+escape(normalize(v))+'</td>' for v in row)+'</tr>' for row in rows) + '</tbody></table>')

story.append(Spacer(1,24))
story.append(para('SIERRA MÓVIL', 'SmallText'))
story.append(para('Reporte final del proyecto integrador como PWA', 'CoverTitle'))
markdown.append('# Reporte final de Sierra Móvil como PWA\n')
html.append('<h1>Reporte final de Sierra Móvil como PWA</h1>')
text('Proyecto de movilidad para la Sierra Gorda de Querétaro. La entrega web conserva los módulos públicos y la identidad de la aplicación original e incorpora instalación, funcionamiento offline, sincronización y notificaciones.')
table(['Dato', 'Información'], [
 ('Integrantes', 'Oliver Edson Montes Rodríguez; José Cruz Ramírez Fortanel; Andrey Romero Rivera'),
 ('Actividad', 'Proyecto final · Tu proyecto integrador como PWA'),
 ('Docente de la actividad', 'Daniel Martínez Trejo'),
 ('Fecha y versión', '10 de diciembre de 2026 · versión ' + package['version']),
 ('Repositorio', 'https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA'),
 ('Aplicación', 'https://josecruzgg.github.io/SIERRA-MOVIL-PWA/'),
 ('Validación', '10 pruebas del servidor y 13 recorridos del navegador aprobados'),
 ('Cierre pendiente', 'Conectar el servidor público con Supabase; acreditar instalación, GPS físico, push externo y autorización docente'),
], [118,398])
text('Estado de la entrega: implementación y verificaciones locales completas para el alcance documentado; frontend publicado. No se declara terminada la publicación del servidor ni se presenta una prueba emulada como evidencia de un dispositivo físico o de un proveedor externo.')

heading('1 Alcance y continuidad del proyecto original', True)
text('La PWA integra Mapa, Choferes y Horarios, además de Splash e Inicio. Se conservaron el buscador flotante, los filtros Todos, Taxis, Autobuses y Vans, las tarjetas blancas, el acento turquesa y la navegación inferior. Se reutilizó el catálogo original: tres sitios de taxi, ocho choferes y cuatro rutas, junto con geometrías viales ya incluidas en el proyecto.')
text('La consulta pública funciona sin autenticación. La administración de usuarios, los cambios de rutas y la operación real de transportistas de la aplicación nativa no forman parte de los tres módulos seleccionados. La solicitud Qroride demuestra almacenamiento y sincronización; no confirma una reserva de transporte.')
text('El catálogo es una instantánea académica del 10 de diciembre a las 08:00, generada a partir de src/data/mockTransportData.ts y sus geometrías. Las etiquetas de estado, fotografías y horarios corresponden a ejemplos del proyecto; no acreditan disponibilidad o verificación oficial de las personas representadas.')
table(['Elemento', 'Implementación y finalidad'], [
 ('Frontend', 'HTML, CSS y JavaScript; Leaflet local para el mapa y las geometrías.'),
 ('Persistencia del navegador', 'IndexedDB para catálogo, favoritos y cola; localStorage para preferencias.'),
 ('Service worker', 'Shell offline, estrategias de caché, sincronización, aviso de versión y manejador push.'),
 ('Servidor Express', 'Ficha SSR hidratada, API de catálogo, validación de solicitudes, deduplicación y VAPID.'),
 ('Datos del servidor', 'SQLite para desarrollo y PostgreSQL para Supabase. El mismo contrato de almacenamiento se comprobó con una base PostgreSQL local aislada.'),
 ('Publicación', 'Pages para el frontend; Render Free preparado para Express y Supabase del equipo para datos persistentes.'),
], [118,398])

heading('2 Tabla de correspondencia C1 a C12', True)
text('Las referencias E señalan capturas y recorridos reproducibles. Los registros completos están en reporte/evidencias. Un estado pendiente no se sustituye por la mera presencia de código.')
table(['Código y característica', 'Pantalla y comportamiento', 'Evidencia y alcance'], [(c+' '+n,b,e) for c,n,b,e in correspondence], [120,245,151])

heading('3 Justificación de plataformas y herramientas', True)
text('El frontend web nativo permite conservar la interfaz del proyecto y controlar directamente instalación, caché e IndexedDB. Leaflet se distribuye dentro del shell para que el mapa conserve marcadores y geometrías locales sin depender de un CDN. Las teselas externas de OpenStreetMap no se precargan masivamente; el mapa base y las fotografías pueden faltar sin conexión, mientras la consulta de datos y los trazos guardados siguen disponibles.')
text('Node.js y Express resuelven en un mismo servidor SSR, API, sincronización y push. La idempotencia se garantiza en SQL, mediante una clave primaria, de forma que los reintentos concurrentes y los reinicios no creen solicitudes repetidas. SQLite simplifica la ejecución local; PostgreSQL permite usar Supabase sin depender del disco efímero de Render Free.')
text('GitHub Pages conserva un frontend estático gratuito y reproducible mediante Actions. Render Free ejecutaría el servidor y Supabase Free conservaría sus datos. No se contrató ningún plan de pago. El equipo confirmó que dispone de Supabase, pero todavía no se aportó la conexión privada ni una cuenta de alojamiento del servidor. Las instrucciones detalladas están en DESPLIEGUE_GRATUITO.md.')
heading('4 Parámetros de configuración', True)
table(['Parámetro', 'Valor o tratamiento'], parameters, [167,349])
text('La configuración pública se genera en cada despliegue a partir de PWA_API_BASE_URL. Las contraseñas, DATABASE_URL y VAPID_PRIVATE_KEY nunca se incorporan al frontend. En Supabase se usa el esquema sierra_pwa, no expuesto por la API pública, con RLS activo. Las claves VAPID de producción se leen del entorno y no se duplican en la base de datos.')

heading('5 Lista anti-fallas T01 a T12', True)
text('Esta tabla documenta los doce controles utilizados en la entrega. No se recibió el documento original de la Actividad Fallas ni la guía íntegra de fases; por tanto, el equipo debe contrastar sus enunciados y numeración con los materiales del docente antes de presentar.')
table(['Código', 'Control', 'Resultado comprobado'], anti, [43,255,218])

heading('6 Casos de prueba y resultados', True)
text('Se ejecutaron diez pruebas del servidor, incluida una instancia PostgreSQL temporal real, y trece recorridos en Edge mediante Playwright. El ensayo separó el frontend bajo /SIERRA-MOVIL/ y el backend en otro origen local. No se detectaron errores JavaScript de página. DevTools devolvió una lista vacía de errores de instalabilidad en un perfil normal temporal.')
table(['ID', 'Caso del servidor', 'Resultado'], server_cases, [43,335,138])
table(['ID', 'Recorrido del navegador', 'Resultado'], [(c['id'],c['title'],c['status']) for c in sorted(browser['cases'], key=lambda c:c['id'])], [43,380,93])
text('La prueba S05 utiliza un proveedor push controlado para revisar éxitos, errores temporales y suscripciones vencidas. E12 inyecta un evento push por DevTools y comprueba la notificación que muestra el navegador. Ninguna de las dos equivale al envío externo completo por un proveedor de internet. E05 utiliza coordenadas emuladas; el GPS físico queda pendiente.')
text('Registros: pruebas_servidor.txt; verificacion_navegador.json; verificacion_publicada.json; ficha_ssr_original.html. El comando npm test omite la prueba PostgreSQL si no se define TEST_DATABASE_URL; scripts/test-postgres.ps1 la ejecuta con una base local aislada y la detiene al terminar.')

heading('7 Publicación y cierre de la entrega', True)
text('Repositorio: https://github.com/JOSECRUZgg/SIERRA-MOVIL-PWA. Rama: codex/pwa-entrega. Frontend: https://josecruzgg.github.io/SIERRA-MOVIL-PWA/. El historial mantiene los catorce commits originales de fases y añade correcciones sin reescribirlos.')
text('La verificación del frontend público tiene estado ' + publication.get('status','PENDIENTE DE REGISTRAR') + '. Los resultados de GitHub Actions y el código HTTP de la URL se conservan como evidencia. Mientras no se configure el servidor, la versión estática permite consultar datos, guardar favoritos y poner solicitudes en cola, y no presenta los servicios de red como operativos.')
table(['Pendiente externo', 'Acción necesaria para acreditarlo'], [
 ('Servidor y Supabase', 'Crear o conectar Render Free, definir DATABASE_URL del pooler de Supabase y claves VAPID estables; verificar /api/health con storage postgresql.'),
 ('Conexión de Pages', 'Definir PWA_API_BASE_URL en las variables de Actions y volver a publicar. Ejecutar SSR y Sync en la URL final.'),
 ('Push externo', 'Suscribir un navegador compatible, usar Probar alerta Push y capturar la notificación real recibida.'),
 ('Instalación y GPS físico', 'Instalar desde un navegador normal y probar GPS permitido y denegado en un teléfono real.'),
 ('Autorización docente', 'Enviar o acreditar el comentario privado con la tabla de correspondencia; no se inventa una aprobación ni se puede volver previa una autorización posterior.'),
 ('Presentación', 'Ensayar diez minutos con el guion; todos los integrantes deben poder explicar cualquier C1 a C12.'),
], [120,396])

heading('8 Bitácora real de commits', True)
text('La tabla se obtiene de git log, con el hash, fecha y descripción realmente guardados. El CSV anexo contiene también el hash completo, autor y zona horaria. Corte del historial: ' + commits[-1]['hash'][:7] + '. El commit que incorpora este reporte puede ser posterior a ese corte; el historial remoto permite consultarlo sin introducir una referencia circular en el documento.')
table(['Commit', 'Fecha', 'Descripción'], [(c['hash'][:7],c['date'][:10],c['message']) for c in commits], [63,70,383])

heading('9 Evidencias visuales y trazabilidad', True)
text('Las capturas se generaron ejecutando la PWA y no son maquetas. Las figuras locales proceden de un entorno aislado de navegador; las figuras de Pages se identifican expresamente. Los archivos JSON incluyen resultados, almacenamiento, cachés, alcance del worker y el modo de las pruebas.')
pushes = browser.get('push', [])
if pushes:
    table(['Evento de prueba', 'Texto observado'], [('Título',pushes[0]['title']),('Cuerpo',pushes[0]['body']),('Método',browser.get('pushMode','Evento controlado de navegador'))], [120,396])
text('Se adjunta un inventario SHA-256 para verificar la integridad de capturas y registros. Las imágenes conservan sus dimensiones de captura; la paginación solo cambia su escala de presentación.')
for filename, (title, caption) in captions.items():
    path = EVIDENCE / filename
    if not path.exists(): continue
    heading(title, True)
    story.append(para(caption, 'CaptionText'))
    width,height = ImageReader(str(path)).getSize()
    scale = min(516 / width, 540 / height)
    image = Image(str(path), width=width*scale, height=height*scale)
    image.hAlign = 'CENTER'
    story.append(image)
    story.append(Spacer(1,12))
    story.append(para('Archivo: evidencias/' + filename, 'SmallText'))
    markdown.append(f'![{title}](evidencias/{filename})\n\n{caption}\n')
    html.append(f'<figure><img src="evidencias/{filename}" alt="{escape(title)}"><figcaption>{escape(caption)}</figcaption></figure>')

heading('10 Referencias y archivos de entrega', True)
text('Requisitos: consigna Proyecto final · Tu proyecto integrador como PWA proporcionada por el equipo, publicada el 2 de diciembre. Código, historial Git, JSON de verificaciones y capturas se inspeccionaron directamente. No se atribuyen comprobaciones a una lista docente que no se tuvo disponible.')
for source in [
 'GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages',
 'Render Free: https://render.com/docs/free',
 'Conexión PostgreSQL en Supabase: https://supabase.com/docs/guides/database/connecting-to-postgres',
 'Pausa de proyectos gratuitos: https://supabase.com/docs/guides/platform/free-project-pausing',
 'SQLite de Node.js 24: https://nodejs.org/download/release/v24.15.0/docs/api/sqlite.html',
 'Leaflet y licencia: https://leafletjs.com/ y public/vendor/leaflet/LICENSE',
 'Datos cartográficos: https://www.openstreetmap.org/copyright',
]: text(source)
text('Documentos anexos: reporte final en PDF, HTML y Markdown; BITACORA_COMMITS.csv; TABLA_PARA_AUTORIZACION.md; DESPLIEGUE_GRATUITO.md; GUION_DEMOSTRACION_10_MINUTOS.md; evidencias con capturas, registros e inventario SHA-256. El reporte expone los pendientes para evitar que la documentación afirme un despliegue o una autorización inexistentes.')

def page_frame(canvas, doc):
    canvas.saveState()
    canvas.setFont(font,8)
    canvas.setFillColor(colors.HexColor('#64748b'))
    canvas.drawString(48, 769, 'SIERRA MÓVIL  /  PROYECTO INTEGRADOR PWA')
    canvas.drawRightString(564, 769, '10 DIC 2026')
    canvas.setStrokeColor(colors.HexColor('#e2e8f0'));canvas.line(48,758,564,758)
    canvas.drawString(48,25,'Versión ' + package['version'] + ' · Evidencia local y publicación del frontend')
    canvas.drawRightString(564,25, 'Página ' + str(doc.page))
    canvas.restoreState()

pdf = OUT / 'REPORTE_FINAL_PWA_SIERRA_MOVIL.pdf'
SimpleDocTemplate(str(pdf), pagesize=(612,792), leftMargin=48, rightMargin=48, topMargin=52, bottomMargin=46, title='Reporte final de Sierra Móvil como PWA', author='Equipo Sierra Móvil').build(story, onFirstPage=page_frame, onLaterPages=page_frame)
(OUT / 'REPORTE_FINAL_PWA_SIERRA_MOVIL.md').write_text('\n'.join(markdown),encoding='utf-8')
html_css='body{font:16px/1.6 system-ui;max-width:1000px;margin:48px auto;padding:0 24px;color:#0f172a}h1,h2{line-height:1.25}h2{margin-top:42px}table{width:100%;border-collapse:collapse;margin:20px 0}td,th{border:1px solid #d9e2e8;padding:10px;text-align:left;vertical-align:top}th{background:#e5f3f1}img{display:block;max-width:100%;max-height:700px;margin:20px auto}figcaption{color:#64748b}figure{page-break-inside:avoid}@media print{body{font-size:11px;margin:0}h2{break-after:avoid}thead{display:table-header-group}img{max-height:600px}}'
(OUT / 'REPORTE_FINAL_PWA_SIERRA_MOVIL.html').write_text('<!doctype html><html lang="es"><meta charset="utf-8"><title>Reporte final Sierra Móvil PWA</title><style>'+html_css+'</style><body>'+''.join(html)+'</body></html>',encoding='utf-8')
approval = '# Tabla de correspondencia para autorización\n\nTexto preparado para copiar en el comentario privado del docente. No acredita que ya se haya enviado ni aprobado.\n\n| Código | Módulo y característica |\n| --- | --- |\n' + '\n'.join('| '+c+' | '+n+': '+b+' |' for c,n,b,e in correspondence)
(OUT / 'TABLA_PARA_AUTORIZACION.md').write_text(approval+'\n',encoding='utf-8')
inventory = []
for path in sorted(EVIDENCE.iterdir()):
    if path.is_file() and path.name != 'inventario_sha256.json': inventory.append({'file':path.name,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
(EVIDENCE / 'inventario_sha256.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'pdf':str(pdf),'commits':len(commits),'browser_cases':len(browser['cases']),'screenshots':len([p for p in EVIDENCE.glob('E*.png')]),'publication':publication.get('status')},ensure_ascii=False))
