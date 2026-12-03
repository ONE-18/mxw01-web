# Archivos locales TXT y Markdown

La primera entrega de archivos permite abrir **un `.txt` o `.md`** desde «Archivo TXT o Markdown», dentro del editor de texto. Se reutilizan TOAST UI completo, sus pestañas y el mismo raster/transporte de texto. No conecta ni imprime al abrir; revisar siempre la vista previa. La imagen seleccionada se conserva y el selector no cambia los ajustes de intensidad, tipografía, tamaño o alineación.

- TXT se inserta como texto literal en WYSIWYG, incluidos `#`, asteriscos y etiquetas HTML. La inserción usa la API de texto de TOAST, no HTML sin escapar.
- MD se abre en la pestaña Markdown mediante `setMarkdown` oficial; conserva la fuente. Solo se imprime el subconjunto ya admitido: párrafos/saltos, H1/H2, negrita, cursiva y listas planas. HTML, enlaces, imágenes, código, tablas, citas y listas anidadas conservan el borrador con aviso, borran la vista previa y bloquean la impresión de texto. No hay un parser Markdown adicional ni carga de recursos remotos.
- La extensión, sin distinguir mayúsculas, determina el tipo. Se ignora MIME para tolerar selectores móviles que lo omiten o lo asignan mal; otro sufijo se rechaza incluso si declara `text/plain`.
- UTF-8 estricto mediante `TextDecoder` con `fatal:true`; BOM UTF-8 inicial omitido. CRLF y CR se normalizan a LF. Otra codificación, archivo vacío o solo espacios se rechaza sin reemplazar la nota.
- Máximo **32 KiB** antes de leer y **5000 unidades UTF-16 JavaScript** tras normalizar, igual que el editor. No se trunca. El límite de **4096 filas** se aplica al raster con el tamaño/tipografía elegidos; una nota demasiado alta permanece editable pero no imprimible.
- Un borrador modificado o una imagen seleccionada exige confirmar el reemplazo de la nota. Cancelar conserva contenido y raster; los errores de lectura/validación tampoco los modifican. Se reutiliza el criterio de cambios de la actualización PWA.
- Lectura con bloqueo de edición, conexión, impresión, movimientos y activación PWA; selecciones concurrentes se ignoran mientras se lee. Se vacía el input para poder volver a elegir el mismo archivo.
- Nombre de archivo mostrado como texto, sin almacenamiento persistente ni subida. La apertura funciona offline tras precachear la aplicación.

## Alcance y comprobación

El origen histórico es `docs/v3-plan.md` guardado en `stash@{1}^3` (conservado sin aplicar): entonces era una propuesta no autorizada; esta entrega sigue la autorización posterior de implementar archivos. Markdown usa ahora el editor oficial existente, no una promesa de soporte completo del formato.

Las pruebas automatizadas ejercitan importación real del navegador, límites/codificación, conservación/cancelación, seguridad de HTML/recursos, offline, bloqueos y bytes exactos del raster enviado por GATT simulado. Intensidad global y retroceso normal de 5 mm no cambian. **No se han realizado impresiones físicas**: instalación/selector Android y resultado real en papel requieren validación en el dispositivo.

PDF, Office, OCR, lotes, colas, exportación y QR quedan fuera de alcance. TOAST UI 3.2.3 sigue siendo la prueba autorizada previamente de una dependencia deprecada/archivada; no se cambia de editor ni se afirma mantenimiento activo.
