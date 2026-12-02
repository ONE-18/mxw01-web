# Exploración QR retirada: traspaso para otra sesión

## Decisión y alcance actual

El usuario ha declarado los QR fuera del alcance de esta aplicación. Se ha retirado **toda la implementación QR**, su selector Normal/Raw, ayudas, dependencias y pruebas exclusivas, restaurando la aplicación de impresión anterior desde una instantánea comprobada. Este documento es memoria de investigación, **no una petición para reactivar Raw**. Cualquier visor o proyecto QR futuro debe tratarse como aplicación independiente y requerir un nuevo acuerdo explícito.

Se conservan la intensidad global **16–93, 93 en cada carga**, la simulación orientativa CSS sobre fondo blanco (sin alterar canvas ni raster), el retroceso normal configurable de **5 mm**, las pestañas nativas Markdown/WYSIWYG de TOAST UI, imágenes e inversión de colores, Compartir y PWA offline. No reintroducir experimentos de retorno, doble pasada o movimiento físico. El experimento anterior de retorno ya estaba retirado; imprimir dos veces no produjo más oscuridad según el usuario y las estimaciones de avance no quedaron calibradas.

## Recuperación y procedencia del código archivado

Repositorio remoto: `dev:/home/dev/mxw01-web`; URL de la aplicación: <https://mxw01.proxlocal.duckdns.org/>.

- Rama de trabajo anterior: `features/raw-qr`. HEAD: `a626bf01ba149307620898a5aa9798d9ae9a3d0e`.
- La intensidad y los QR eran **cambios sin commit**. La rama por sí sola NO conserva esos cambios.
- Antes de restaurar se archivaron todos los archivos del proyecto seguidos y no ignorados, incluidos los QR no seguidos, y se comparó cada archivo archivado byte a byte con el original.
- Archivo completo retirado: `.git/snapshots/raw-retired-20261202T215515Z.tar.gz`.
- SHA-256: `2ca9c68a90eb927889603bfa5d2252ab761a90f89213e96f8bef6123008dc771`.
- Diff binario y manifiesto de rutas/HEAD/rama: `.git/snapshots/raw-retired-20261202T215515Z.patch` y `.git/snapshots/raw-retired-20261202T215515Z.json`. El tar, no solo el patch, conserva los archivos que no estaban seguidos por Git.
- Restauración selectiva desde `.git/snapshots/print-intensity-before-raw.tar.gz`, con su `.patch` previo intacto. SHA-256 histórico: `8554e0c417bf3cc1ebba07b5e059b3e47d582ce93d78923f7f37bb7983e2db58`.
- Se comprobaron los 45 archivos de esa instantánea; solo se retiraron los cuatro extras QR conocidos: `web/raw-qr.js`, `tests/raw-qr.test.js`, `tests/browser/raw.spec.js`, `docs/raw-qr-format.md`. Se restauraron también package/lock, build e imagen originales.
- Rama de limpieza: `chore/remove-qr`, sin reset, commit ni push. Después de restaurar se cambió la versión de recursos/worker de `intensity-2` a **`intensity-restored-1`** para evitar cachés antiguas. Activación del worker diferida, sin `skipWaiting`: cerrar todas las ventanas de la app para activar la actualización.

Los archivos bajo `.git/snapshots` son locales y no se publican con Git ni con nginx. Conservarlos o copiarlos explícitamente si se cambia de máquina. El código archivado sirve para consultar lo investigado; no extraer el tar encima de la app activa ni restaurarlo automáticamente.

## Necesidad que se exploró

Poder llevar texto o los bytes originales de una imagen en papel, dentro de QR, sin depender de la aplicación de impresión para leerlos. La exploración reveló dos problemas distintos: capacidad física limitada y compatibilidad del lector para **abrir** lo que ya sabe **decodificar**. Un QR bien formado no convierte cualquier cámara en un recuperador de archivos o en un navegador de HTML embebido.

El selector experimental Normal/Raw era global e independiente de Texto/Imagen; Normal era el valor inicial. Raw tomaba el texto UTF-8 del espejo `#text` mantenido por TOAST UI: texto plano del modo visual o fuente literal actual de Markdown. No era una exportación de diseño ni prometía conservar una fuente anterior a conversiones del editor. No recortaba espacios o saltos. Para imágenes tomaba `File.arrayBuffer()` del PNG/JPEG seleccionado o recibido mediante Compartir, no el canvas ni una imagen recomprimida. Rotación, espejo, umbral, tramado e inversión no alteraban esos bytes. Validaba PNG/JPEG decodificable, 10 MB y 24 MP; el límite Normal de 4096 filas no se aplicaba a las dimensiones del original Raw.

## Primer formato: sobre estructurado

Cada QR llevaba el prefijo literal **`MXW01RAW1:`** seguido de un array JSON compacto:

```text
[1,sha256,index,total,filename,mime,byteLength,"base64",data]
```

Era un segmento byte ASCII. Versión 1; SHA-256 hexadecimal minúsculo de **todos los bytes originales**; índices desde 1; total entre 1 y 10; nombre y MIME originales (texto: `texto.txt`, `text/plain;charset=utf-8`); longitud total; codificación base64 RFC 4648 con padding y contenido del bloque. Cada código repetía todos los metadatos. Los caracteres Unicode del nombre se escapaban por unidad UTF-16 como `\uXXXX`, incluidos pares sustitutos; JSON los recuperaba sin truncar. Nombres largos podían impedir que cupiese el sobre aunque los datos estuviesen por debajo del máximo.

Los bloques eran de hasta **192 bytes**, máximo **10 códigos / 1920 bytes originales**, mínimo 1. Solo el último podía ser menor. UTF-8 podía quedar dividido entre códigos: concatenar bytes antes de decodificar. Sin compresión, cifrado, autenticación ni historial. Muchas fotos exceden 1920 bytes; se rechazaban, no se reducían ni se subían a un servidor.

### Geometría y papel

Generador local `qrcode@1.5.4` (MIT), sin CDN: versión QR **15**, corrección **M**, matriz **77×77 módulos**, módulos enteros **4×4 px** y zona tranquila de **4 módulos / 16 px** por lado. QR con márgenes **340×340 px**, centrado a x=22 en ancho 384; matriz útil desde x=38. Sin interpolación.

Cada parte ocupaba **388 filas**: primeras 32 para etiqueta, QR completo y=32..371 y 16 blancas finales. Máximo **3880 filas**, dentro del límite de raster 4096. Toda la serie era **un solo trabajo BLE**, no una impresión por QR, con las guardas del transporte y el retroceso normal de 5 mm al final. No se modificó el transporte para los QR ni se añadieron pasadas.

La estimación `filas / 8` daba hasta **485 mm** de raster, **no una medida física**. No incluía el avance final del firmware ni acreditaba desplazamiento real. Intensidad más baja podía empeorar la lectura; la simulación CSS no cambiaba los bits. ECC M no garantiza recuperar códigos cortados, manchas arbitrarias ni una parte completa perdida.

## Revisión: texto corto directamente legible

El teléfono del usuario leyó correctamente un sobre de prueba que incluía `Hola` como `SG9sYQ==`, pero mostró el JSON/base64, no el texto útil esperado. Era una decodificación correcta, con mala interoperabilidad para su objetivo. El usuario no quería depender de esta app para leer texto.

Se cambió el texto UTF-8 válido para intentar **primero un único QR estándar con todos los bytes exactos**, sin prefijo, JSON, base64, nombre ni hash. La capacidad real comprobada de la biblioteca en versión 15/M fue **412 bytes**; 193 bytes todavía caben en texto directo, por lo que el tamaño de bloque 192 no era la capacidad QR. `Hola` se leía como `Hola`. Acentos/emojis se comprobaron digitalmente; no se añadió ECI y no se prometió la misma interpretación UTF-8 en todo lector.

Solo un error real de capacidad llevaba al sobre; otros errores no se ocultaban como fragmentación. Texto de 413 bytes o superior pasaba al formato estructurado dentro de sus límites. El texto directo no lleva nombre, MIME ni hash verificable por el lector. **El usuario eligió expresamente mantener PNG/JPEG en el sobre**, incluso con un solo código: no convertir imágenes a data URI. La recuperación de imágenes y texto multipartes quedó **aplazada explícitamente y nunca se implementó**.

## Pruebas digitales y observaciones físicas

El estado retirado tenía pruebas con decodificador independiente `jsqr@1.4.0` (Apache-2.0, solo desarrollo): texto exacto, Unicode, fronteras 193/412/413 bytes, UTF-8 inválido, metadatos, SHA completo, PNG/JPEG originales, máximo de 10 códigos y rechazos. Chromium decodificaba los códigos del canvas real y comparaba el raster completo con GATT simulado; también cubría carreras, Compartir y offline.

Los registros históricos de la iteración final indicaron **63/63 Node 22, 53/53 Chromium aislado y 25/25 contra HTTPS**. Están en `.git/snapshots/direct-text-node.log`, `direct-text-browser.log`, `direct-text-build.log`, `direct-text-deploy.log` y `direct-text-https.log`. Son evidencia de la implementación ahora archivada, no de la app sin QR. El documento técnico archivado se escribió antes de la prueba con teléfono y decía que aún estaba pendiente: esta sección incorpora la observación posterior del usuario, sin convertirla en una matriz física de compatibilidad.

La lectura de la prueba en papel con la cámara del usuario sí recuperó el sobre y `SG9sYQ==`. No se debe generalizar ese resultado a todas las imágenes, múltiples partes, intensidades o teléfonos. No se ha hecho nueva impresión física durante la retirada; las pruebas BLE automatizadas simulan GATT, no una impresora.

## Ensayo de HTML completo dentro de un QR

Se generó fuera de la app un PNG de prueba: `C:/Users/juang/hermes-workspace/qr-html-offline-test.png`. Contenía una URL **`data:text/html;...` con el HTML completo**, sin JavaScript externo ni visor remoto. Un decodificador independiente confirmó el payload.

La cámara del teléfono informó **«no hay aplicación compatible»**, mientras que copiar y pegar manualmente la misma URL en el navegador sí funcionó. Conclusión: el contenido no estaba corrupto; el escáner/sistema no ofrecía un manejador para esa URL. No prometer que una cámara común abra data URLs o ejecute HTML embebido. Base64 y el propio HTML consumen capacidad: un solo QR con contenido autocontenido no elimina este límite.

## Propuesta futura, independiente: visor estático HTTPS

Se propuso otro proyecto/contenedor que sirviese una aplicación estática. Un QR contendría una URL HTTPS con **payload tipado y versionado en el fragmento `#`**, no en ruta ni query. El navegador descargaría la interfaz y JavaScript local leería el fragmento para renderizar texto o PNG/JPEG con seguridad. No ejecutar HTML/JavaScript arbitrario del payload.

- El fragmento **no forma parte de la petición HTTP** al servidor; no se subirían archivos ni se necesitarían base de datos, cuentas o almacenamiento de contenido.
- Eso no significa «sin hosting»: el visor y sus recursos deben estar alojados. El servidor puede ver la visita y datos normales de conexión, aunque no el fragmento. Historial, capturas o extensiones del navegador pueden exponer la URL completa.
- Offline exige haber cacheado antes el visor, por ejemplo mediante PWA; una primera visita sin conexión no funciona. El contenido seguiría estando dentro del QR, pero su presentación dependería de un visor compatible.
- Esquema explícito/versionado, tipos y límites estrictos, librerías locales, sin analytics ni URLs externas derivadas del contenido. Renderizar texto como texto y crear imágenes solo tras validar tipo/tamaño; nada de `innerHTML` no confiable, scripts o rutas tomadas del nombre.
- Medir capacidad con la URL real: hostname, prefijo HTTPS, versión y codificación añaden sobrecarga. La sobrecarga de una URL puede ser pequeña frente a HTML entero, pero nunca es cero; base64 también reduce capacidad útil.
- Un ensamblador multi-QR podría ser una fase posterior; no fingir que ya existe ni asumir lectura múltiple por la cámara del sistema.

**No se implementó ningún visor, no se eligió dominio ni se crearon contenedores para él.** Tampoco hay recuperador de sobres en la aplicación retirada ni en la actual. Esta es una comparación de alternativas, no un proyecto autorizado pendiente de ejecutar.

### Requisitos si se acuerda un recuperador en otra sesión

Validar prefijo, versión, esquema, tipos enteros, límites, índices, longitud declarada y base64 canónico. Agrupar comparando **todos los metadatos**, no solo SHA: archivos con bytes idénticos pero nombre/MIME distintos comparten digest. Detectar partes faltantes, aceptar duplicados idénticos y rechazar duplicados conflictivos. Ordenar, concatenar bytes, verificar longitud completa y SHA-256 antes de ofrecer el resultado. SHA detecta alteraciones accidentales, **no autentica al autor**. Nombre/MIME son entrada no confiable: no ejecutar, interpretar rutas ni abrir HTML arbitrario. Mantener límites antes de asignar memoria o decodificar imágenes.

## Privacidad, durabilidad y próximos límites

Cualquier persona con los códigos puede leerlos: no hay cifrado ni autenticación. No poner información sensible en papel suponiendo que base64 la protege. El papel térmico se degrada; conservar originales y no considerarlo copia duradera única. Las limitaciones de capacidad hacen que la mayoría de fotografías no quepan. No sacrificar silenciosamente el original ni presentar hashes como garantías de autoría.

Antes de cualquier continuación: confirmar que el usuario quiere **otro proyecto**, elegir entre texto directo, sobre recuperable o URL de visor, acordar infraestructura/privacidad/offline y hacer pruebas reales de cámara y papel. No reintroducir QR en MXW01 Web por defecto.

## Verificación de la retirada

Los registros nuevos se guardan en `.git/snapshots/qr-removal-*.log` y `qr-removal-verification.json`. Node mínimo se verifica en `node:22.22.0-alpine`; Playwright `v1.58.2-noble` usa Node **24.13.0**, no Node 22. Se reinstalan dependencias con `npm ci --ignore-scripts`, se ejecutan todas las pruebas restantes (sin omitir QR: sus archivos se han retirado), build y contenedor aislado `mxw01-qr-cleanup-test` en `127.0.0.1:18091`. Solo tras verde completo se despliega con Docker Compose y se releen los recursos HTTPS exactos, selector ausente y módulo QR no servido. Ver los registros finales, no inferir un éxito físico de los tests automáticos.

Resultado final verificado: **56/56 Node, 40/40 Chromium aislado y 40/40 Chromium contra HTTPS de producción**, cero fallos y cero omitidos; build npm, imagen Docker y `git diff --check` correctos. Contenedor de producción `mxw01-web-web-1` saludable. Los 44 archivos de la instantánea anterior distintos de README coinciden byte a byte tras sustituir únicamente la versión de caché; README conserva lo anterior y añade documentación. Package/lock ya no contienen `qrcode` ni `jsqr`; `dist` no contiene el módulo retirado. Recursos HTTPS completos comparados byte a byte con `dist`; `raw-qr.js` y `raw-qr.js?v=raw-2` responden **404**. DOM real sin selector ni texto Raw/QR, intensidad min=16/max=93/value=93, worker y única caché activos `intensity-restored-1`.

Evidencia exacta: `.git/snapshots/qr-removal-node22.log`, `qr-removal-build.log`, `qr-removal-browser.log`, `qr-removal-deploy.log`, `qr-removal-https-resources.log`, `qr-removal-https-browser.log`, `qr-removal-verification.json`, `qr-removal-verification-https.json`, `qr-removal-live-dom.json`. El primer intento de Chromium encontró un `test-results/.last-run.json` previo sin permiso de escritura; se resolvió usando directorios de resultados nuevos bajo `.git/snapshots`, sin borrar ni cambiar permisos de resultados anteriores. La advertencia npm sobre TOAST UI archivado sigue vigente; la reinstalación informó cero vulnerabilidades. No se ha hecho nueva prueba física ni creado commit/push.
