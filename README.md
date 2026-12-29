# MXW01 Web — v1

## Versión estable en GitHub Pages

Workflow preparado en `.github/workflows/pages.yml` para publicar `dist/` desde `master`, sin baterías completas. Activación y límites: [GitHub Pages](docs/github-pages.md).

## Flujo vigente de desarrollo y publicación

`npm run deploy` ejecuta build → despliegue → comparación exacta por HTTPS, con rollback a la imagen anterior ante fallo, **sin baterías de pruebas automáticas**. Solo si se solicita expresamente, `npm run deploy -- --full-tests` añade las suites Node 22 y Chromium aislado. `npm run deploy -- --rollback` restaura la publicación previa. Versiones de recursos y precache automáticos; rama/commit/estado visibles; actualización PWA explícita y protegida entre ventanas. Uso, requisitos, límites y migración inicial: [publicación y versiones](docs/development-workflow.md).

Las secciones de verificación de funcionalidades siguientes conservan evidencia histórica; sus versiones manuales, estados «sin commit» y comandos de publicación directa no describen el flujo vigente. No incrementar versiones a mano ni desplegar saltándose el script.

Aplicación personal para imprimir texto e imágenes con una MXW01 desde Chrome Android mediante Web Bluetooth. Editor visual con formato, modo Markdown explícito, una familia tipográfica para toda la nota, tamaño entero de 8–96 px, rotación de texto 0°/90°/180°/270° y alineaciones, ajuste de líneas, previsualización monocroma y movimiento de papel. El contenido se procesa exclusivamente en el navegador y no se conserva al cerrar la pestaña. Sin cuentas, backend de impresión ni historial.

## Editor visual y Markdown

El componente completo **TOAST UI Editor 3.2.3** aporta su propia interfaz, barra de herramientas, menú de encabezados y pestañas **Markdown / WYSIWYG**, sin recrearlos en la app. WYSIWYG es el modo inicial. Se muestran negrita, cursiva, H1/H2, párrafo y listas planas. El menú nativo oculta H3–H6; el filtro transaccional también rechaza formatos no imprimibles introducidos por teclado. Deshacer/Rehacer usa los atajos de la biblioteca (Ctrl/Cmd+Z y Ctrl/Cmd+Shift+Z), no botones propios. No se promete historial compartido al cambiar de modo.

Markdown se interpreta y serializa con **ToastMark, incluido en TOAST UI**. La aplicación adapta el AST oficial a bloques/runs imprimibles; no contiene un parser Markdown. Dos pequeños escapes de salida corrigen prefijos de texto literal `+ ` y `2) ` que la biblioteca no escapa. Antes de cambiar de pestaña se compara el contenido/estilo imprimible; si la conversión es destructiva, se veta con aviso conservando el documento/fuente. La sintaxis no conserva los bytes originales. Saltos suaves y líneas vacías se comprueban contra el raster, no contra una geometría idéntica del editor.

HTML (incluido `<strong>`), enlaces, imágenes, código, tablas, citas, tareas, H3–H6 y listas anidadas no son formatos imprimibles. En Markdown generan un aviso claro, mantienen íntegra la fuente y deshabilitan solo la impresión de texto. No se ejecutan ni se cargan URLs remotas. La previsualización HTML de la biblioteca se sanea con una lista mínima de etiquetas y sin atributos. Pegar y soltar no permiten importar HTML o imágenes remotas; pegar inserta exclusivamente `text/plain`. El texto recibido desde Compartir se importa mediante HTML escapado como texto literal, sin interpretar Markdown. Una imagen seleccionada sigue siendo independiente de errores del borrador de texto. No hay conexión ni impresión automática.

**Tipografía de la nota**, tamaño y alineación son metadatos globales externos al editor: 30 familias Fontsource más Sans/Serif/Mono genéricos, tamaño entero de 8–96 px, rotación de texto 0°/90°/180°/270° y alineaciones. Un único desplegable nativo reúne las 33 opciones, sin buscador ni selector de categorías; en Chrome 135 o posterior cada opción se muestra con su propia fuente, que se descarga al verse en la lista abierta (en otros navegadores, como Firefox, una lista propia hace lo mismo). Los valores y etiquetas de las seis familias anteriores se conservan. No se exportan en Markdown. El bitmap monocromo del canvas es la referencia exacta que se empaqueta para BLE; su presentación en pantalla añade una simulación orientativa de intensidad sin modificar los píxeles. Se mantienen 384 px de ancho, 4096 filas y 5000 caracteres (texto imprimible en WYSIWYG, fuente en Markdown). No se trunca ni imprime una nota demasiado alta; se rechaza abrir Markdown si el escape supera 5000. Las familias Fontsource incluyen los glifos Latin (acentos españoles); otros alfabetos y emojis pueden depender del dispositivo. Los estilos sin diseño propio se sintetizan y se indican al seleccionar la familia.

`web/editor.js` instancia el componente completo y las políticas de entrada/conversión. `web/rich-text.js` adapta AST/HTML inerte a impresión, `web/print-model.js` valida transacciones del modelo oficial ProseMirror, y `web/rich-layout.js` conserva la composición/raster. El HTML generado por `getHTML()` se sanea antes del adaptador, nunca se utiliza HTML externo sin escapar. Los eventos IME son responsabilidad de la biblioteca/ProseMirror; selección táctil, teclado móvil y ergonomía requieren Android real.

### Dependencias y seguridad

**Advertencia de mantenimiento:** el README oficial de [TOAST UI Editor](https://github.com/nhn/tui.editor/tree/master/apps/editor) indica que el proyecto está archivado y no mantenido. npm marca `@toast-ui/editor@3.2.3` como deprecated. Se implementa el componente acordado, pero esto exige una decisión explícita antes de producción; cero avisos de auditoría no equivale a mantenimiento futuro.

Editor y DOMPurify usan MIT. Dependencias fijadas: editor 3.2.3, DOMPurify 3.5.0, esbuild 0.28.2 y Playwright 1.58.2. Se fuerza DOMPurify 3.5.0 también para la dependencia transitiva del editor mediante `overrides`: su rango original 2.x produce avisos de seguridad. No se modifica la biblioteca instalada. `npm audit` con este lockfile informa **0 vulnerabilidades**; la integración real se prueba con la versión saneadora sustituida. Telemetría desactivada explícitamente con `usageStatistics:false`.

Bundle JS y CSS local con esbuild, sin CDN. `web/catalog.js` es el manifiesto tipado de 30 dependencias Fontsource 5.x fijadas en npm/lockfile (23 variables y 7 estáticas). `scripts/fonts.js` copia desde `node_modules` solo Latin normal/negrita 400/700 y cursivas disponibles, o dos archivos variables como máximo por familia, con licencias originales OFL/Apache y metadata en `dist/font-catalog.json`. No hay binarios de fuentes copiados manualmente en Git. El build falla si las versiones no coinciden. El CSS declara caras pero no las descarga: el desplegable usa tipografía genérica, sin muestras automáticas. Se cargan las cuatro combinaciones antes de medir e imprimir, con bloqueo de impresión y error sin sustitución si faltan. El worker **no precachea WOFF2**: guarda solo las caras solicitadas en `mxw01-fonts-v1`, con lista exacta de URLs locales inmutables con hash de contenido. Ese caché se conserva entre releases y pestañas; solo las fuentes usadas están disponibles sin red y el navegador puede desalojarlas. No se guardan notas, nombres de archivos ni preferencias tipográficas. Node >=22 (`node:22.22.0-alpine`), nginx no privilegiado en build multietapa. La CSP conserva scripts y hojas de estilo solo del mismo origen; la única excepción es **`style-src-attr 'unsafe-inline'`**, requerida por alturas, posiciones y menús que la biblioteca asigna a atributos style. No se permite `unsafe-inline` para scripts ni para etiquetas style, ni conexiones o imágenes externas. Las pruebas comprueban ausencia de peticiones externas y de violaciones CSP también sin red.

### Verificación aislada de TOAST UI

Rama `features/toast-ui-editor`, creada sin descartar los cambios no confirmados que estaban en `features/tiptap-editor`. La instantánea anterior sigue en `features/rich-text-editor`, commit `d4b1310eec8b3ecb42dc470c21f0c3299b30acf9`. Sin commit ni push. Por petición del usuario se restauran las pestañas nativas Markdown/WYSIWYG y sus guardas de conversión, con publicación autorizada en producción.

```sh
npm ci --ignore-scripts
npm run build
npm test
docker build -t mxw01-web:toast-test .
docker run -d --name mxw01-toast-test --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges:true -p127.0.0.1:18085:8080 mxw01-web:toast-test
docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -e TEST_BASE_URL=http://127.0.0.1:18085 -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.58.2-noble npm run test:browser
```

Retirar/recrear únicamente `mxw01-toast-test` al reconstruir las pruebas aisladas. Después de verificarlas, desplegar producción 18081 con `docker compose up -d --build`; no modificar las comparaciones 18083/18084. La prueba de HTTP inseguro usa un origen de prueba enrutado al servicio aislado, sin abrir el puerto a la LAN. La PWA usa `mxw01-shell-toast-3` y `sw.js?v=toast-3`; app.js, app.css, style.css, pwa.js y rich-layout.js tienen URLs `?v=toast-3` para evitar caché antigua del proxy. No se usa `skipWaiting` ni se persiste contenido.

Verificación de la restauración: prueba de pestañas primero en rojo (el switch no existía), después verde. **32/32 tests Node y 35/35 Chromium** en Docker aislado, sin omitidos. Producción HTTPS: **28/28 Chromium**, con cambios de pestaña, guardas de conversión, Compartir y PWA/offline. `npm run build`, build Docker y `git diff --check` correctos.

Cobertura: interfaz nativa completa, acciones de barra y atajos de historial, prefijos literales, estrellas de borde con énfasis, saltos dobles, límites y reemplazo de selección, márgenes y raster BLE igual al preview, imágenes y borradores inválidos independientes, Compartir multipart, ausencia de almacenamiento, PWA offline y seguridad de recursos. Tests Node adaptan el AST entregado por la biblioteca; las conversiones reales se verifican en Chromium. Pendientes IME/selección móvil e impresión física; GATT simulado no los acredita.

## Tamaño y rotación de texto

Número y deslizador sincronizados admiten **cada entero entre 8 y 96 px**, con **24 px** por defecto. El límite es deliberado para el papel de 384 puntos: permite letra pequeña y títulos de hasta 144 px, sin ofrecer tamaños ilimitados que no quepan. La legibilidad física de 8 px no está garantizada. Una edición vacía, no numérica, fraccionaria o fuera de rango borra el raster y bloquea la impresión; no reutiliza la nota anterior ni recorta el valor silenciosamente.

La rotación de texto es independiente de la imagen. **0° y 180°** usan la composición habitual de 384 px; 180° conserva exactamente tamaño y píxeles. **90° y 270°** componen primero a lo largo del papel, hasta 4096 px: cada párrafo ocupa una línea mientras quepa; los más largos se envuelven dentro de ese máximo. El largo se ajusta al ancho medido de la línea más larga, con 12 px de margen por extremo y mínimo 90 filas. Las líneas juntas deben caber dentro de los 384 px transversales. Si no caben se muestra un error: reducir letra, acortar nota o usar 0°/180°. Nunca se encoge toda la nota ni se cortan glifos para hacerla caber.

El giro es una permutación entera de los píxeles monocromos después del umbral, sin interpolación ni transformaciones CSS. La misma vista se empaqueta para BLE. Se conservan fuente, estilos, alineación, fondo blanco opaco, márgenes y guardas de carga/operaciones. Los controles no se guardan al cerrar. Sin cambios en protocolo ni pruebas físicas.

Pruebas focalizadas: `tests/text-size-limits.test.js` y `tests/browser/text-size-rotation.spec.js`; para comparar el valor inicial con una compilación aislada anterior, indicar `BASELINE_URL`. La publicación de revisión sin commit con el proyecto Compose habitual está autorizada explícitamente en esta ampliación, como excepción al flujo opcional de árbol limpio descrito arriba; no autoriza commit, push ni merge.

## Layout adaptable

En escritorio la vista previa acompaña a los ajustes al desplazarse por la nota; el panel tiene altura limitada y sus controles de impresión y movimiento siguen accesibles mediante desplazamiento. En móvil la vista previa compacta permanece arriba dentro del área de trabajo, limitada al 40 % de la altura disponible: se puede recorrer el papel largo sin perder el editor. Los controles de impresión y movimiento quedan debajo del editor, fuera de la franja fija. Los deslizadores conservan un área táctil de 44 px y sitúan el título y el valor juntos, inmediatamente encima de la barra. No se modifican el raster, el protocolo ni las guardas de carga/operaciones.

Regresiones focalizadas: `tests/browser/responsive-layout.spec.js` comprueba notas e imágenes largas, ajustes accesibles sin quedar tapados, sliders próximos a sus títulos, desplazamiento del papel y ausencia de desbordamiento horizontal en móvil vertical/horizontal y escritorio. `tests/browser/catalog.spec.js` comprueba el desplegable nativo con teclado y las descargas/caché bajo demanda. La ergonomía con teclado virtual y el selector del sistema requieren comprobación adicional en Android real.

## Instalación como app (PWA)

Primera fase en `features/installable-pwa`, ampliada con recepción desde el menú Compartir de Android. Incluye manifiesto, iconos normales y adaptables, apertura independiente y caché local de la interfaz para poder abrirla sin red después de una primera carga correcta. No es un APK ni una app nativa.

En Chrome para Android, abre la URL HTTPS y usa **Instalar app** cuando el navegador ofrezca la instalación. Si no aparece el botón: menú ⋮ → Añadir a pantalla de inicio → Instalar. La disponibilidad depende del navegador y sus criterios; en iPhone/iPad se puede añadir desde Safari, pero Web Bluetooth no permite imprimir allí. Pendiente validar la instalación y la impresión desde la app instalada en el Android real.

Solo se guardan recursos estáticos de la interfaz: ni notas, ni imágenes seleccionadas, ni trabajos Bluetooth. Cerrar o recargar sigue perdiendo el contenido. No se solicita Bluetooth al instalar; cada conexión sigue siendo manual. Las actualizaciones esperan a que se cierren las ventanas de la app para no sustituir recursos durante una impresión. Al modificar la interfaz hay que incrementar `CACHE` en `web/sw.js` y mantener `ASSETS` sincronizado con las URLs de los módulos. No añadir `skipWaiting` sin un flujo de actualización seguro.

La CSP permite conexiones únicamente al mismo origen para preparar la caché. El service worker sirve los recursos GET enumerados y procesa localmente el POST de Compartir. La instalación en Android fue confirmada por el usuario; la impresión desde la app instalada y la nueva recepción nativa siguen pendientes de comprobación manual.

No se ha creado commit ni push.

## Recibir desde Compartir (Android / Chrome)

El manifiesto registra un Web Share Target POST multipart. El texto compartido (título, texto y enlace, sin duplicados exactos) se pega automáticamente en modo Texto. Una imagen PNG/JPEG se abre automáticamente en modo Imagen con previsualización. Si se comparte imagen con leyenda, tiene prioridad la imagen. Se admite una imagen por envío, máximo 10 MB y 24 megapíxeles; texto máximo 5000 caracteres, sin truncado silencioso. Se mantienen los límites de altura del raster. No conecta Bluetooth ni imprime automáticamente.

El service worker procesa el POST localmente y lo entrega a la página en memoria, sin subirlo al servidor ni escribir contenido en caché, localStorage o IndexedDB. La respuesta lleva `no-store` y el nodo temporal se elimina al consumirlo. Recargar pierde el contenido. El navegador/SO puede mantener su propio estado de navegación. Hace falta haber abierto la app una vez para activar el worker.

Tras desplegar, abrir con conexión y cerrar todas las ventanas/pestañas de la app para activar la actualización. Chrome/Android puede tardar en actualizar los destinos de compartir del WebAPK ya instalado. Si MXW01 no aparece, desinstalar la app y reinstalar desde la URL HTTPS actualizada. La aparición en el selector nativo requiere validación en Android real; los tests ejercitan el POST multipart real en Chromium, no simulan el menú del SO.

## Impresión de imágenes

Selecciona Imagen en Contenido a imprimir y carga un PNG o JPEG (hasta 10 MB y 24 megapíxeles). Se ajusta proporcionalmente a 384 píxeles de ancho, con máximo 4096 filas y relleno blanco hasta 90 filas para imágenes muy bajas. Transparencias sobre fondo blanco, conversión por luminancia y umbral ajustable de 0 a 255. El bitmap de la previsualización utiliza exactamente el raster enviado a la impresora, con una simulación visual de intensidad solo en pantalla; no se suben archivos ni se cargan URLs externas. Cambiar a texto conserva la nota y permite volver a la imagen seleccionada durante la misma sesión.

**Invertir colores** (desactivado por defecto) intercambia el blanco y negro final después del umbral o del tramado Bayer/Floyd–Steinberg: no cambia el original ni la difusión de error. Las transparencias se componen primero sobre blanco y también se invierten dentro de la imagen; el relleno hasta 90 filas permanece blanco. Funciona con rotación y reflejos, se conserva al alternar Texto/Imagen y se reinicia al cargar o recibir otra imagen. No afecta al texto y se bloquea durante carga, conexión o impresión. Vista previa y bytes BLE representan el mismo negativo. No aumenta los límites de tamaño ni promete calidad fotográfica en papel.

Verificación aislada de inversión en `features/image-inversion`, basada en `features/toast-ui-editor` (`f05fd61`), sin fusionar, commit, push ni despliegue en producción. Imagen `mxw01-web:inversion-test`, contenedor `mxw01-inversion-test`, puerto loopback **18086**; misma configuración read-only/tmpfs/cap-drop del ejemplo anterior. Recursos modificados y caché PWA versionados como `inversion-1`, sin `skipWaiting`. TDD: negativos y validación booleana primero en rojo en Node; checkbox ausente primero en rojo en Chromium. Resultado: **36/36 Node y 36/36 Chromium**, sin omitidos; build local, Docker multietapa y `git diff --check` correctos. Se comprueba negativo exacto de píxeles/bytes en los tres modos, reversibilidad, transparencia, relleno blanco, independencia del texto, reinicio al cargar/compartir, bloqueo durante envío y raster BLE simulado idéntico a la vista previa.

Se usa el mismo transporte BLE y confirmación que texto. Validado con pruebas unitarias y Chromium, incluido envío de imagen mediante GATT simulado. Pendiente impresión física de imágenes y validación en Android real; no afirmar calidad de papel a partir de los tests. Sin recorte, PDF o procesamiento por lotes. Rotación, reflejos y tramado Bayer/Floyd–Steinberg disponibles.

### Niveles de imagen opcionales

**Ajustar niveles de imagen** está desactivado por defecto: conserva exactamente los píxeles y bytes anteriores, también con extremos neutros 0 / 255. **Limpiar fondo** baja el punto blanco (255 por defecto); **Oscurecer figura** sube el negro (0 por defecto). Ambos muestran el valor y actualizan la vista previa al instante, sin modificar ni acumular cambios sobre la imagen original. Los extremos no pueden cruzarse. **Restablecer niveles** desactiva el ajuste y vuelve a 0 / 255; seleccionar o recibir otra imagen también lo reinicia. Alternar Texto/Imagen conserva el ajuste y no afecta al texto. Se bloquea durante carga y operaciones.

La luminancia, ya compuesta sobre blanco y redimensionada/transformada, se remapea como `clip((L-negro)*255/(blanco-negro),0,255)` antes del umbral/Bayer/Floyd–Steinberg. Cuando los extremos no son neutros, los píxeles recortados al blanco se mantienen blancos incluso con umbral alto: no reciben puntos por desplazamiento del umbral ni por error entrante y no difunden error. Invertir colores sigue siendo el complemento final exacto dentro de las filas de imagen; el relleno mínimo de papel permanece blanco. No es eliminación semántica del fondo ni garantiza calidad física.

API compatible: `monochrome(rgba,width,height,threshold,mode,invert,{blackPoint:0,whitePoint:255})`; omitir el séptimo argumento conserva el camino anterior. Si se indica, ambos extremos deben ser enteros finitos en 0–255 con negro < blanco; se rechazan opciones incompletas o inválidas. Versiones de recursos generadas automáticamente por el build; no se cambian manualmente.

## Histograma informativo de imágenes

Al cargar una imagen, **Distribución de tonos** muestra 256 niveles de luminancia (negro 0 → blanco 255), con altura proporcional al número de píxeles y el máximo indicado en texto. Se analiza la imagen ajustada a 384 px y transformada, sobre blanco y antes de niveles, umbral, tramado o inversión; el relleno mínimo del papel no cuenta. Los ajustes tonales no cambian la distribución de referencia.

La línea naranja continua representa el umbral; con niveles activos se lleva a la escala original mediante `negro + umbral × (blanco − negro) / 255`. Umbral 0 no produce negro antes de invertir. En Bayer/Floyd la línea naranja discontinua es solo una referencia de oscuridad (128 neutro), **no un corte blanco/negro**. Con niveles activos aparecen también el punto negro punteado y el punto blanco azul a trazos. La leyenda textual explica valores, trazos y el efecto anterior a la inversión sin depender solo del color.

Es únicamente informativo: no admite clics, arrastre ni foco de teclado, no cambia los controles ni los píxeles de impresión. Se oculta sin imagen válida o en modo texto. Los 48 rasters sintéticos de referencia conservados en `tests/fixtures/histogram-rasters.json` comprueban identidad con la versión anterior en los tres modos, con/sin niveles, inversión y umbrales extremos. La simulación BLE sigue comprobando los bytes enviados contra la vista previa; no acredita impresión física.

## Regla de la vista previa

La vista previa de texto e imagen incluye a su derecha una regla vertical informativa: una línea, rayas por milímetro, marcas intermedias cada 5 mm y números cada centímetro. Comparte el desplazamiento del papel y se reajusta al tamaño visible, a la altura del raster y a las rotaciones; no añade marcas al canvas ni modifica los bytes de impresión.

La estimación usa **8 puntos por milímetro** (384 puntos ≈ 48 mm imprimibles), documentados en la medición del raster de [print-on-my-desk, sección 10](https://github.com/eliorpom-cmd/print-on-my-desk/blob/main/docs/09-protocol.md#10--paper-feed-measured). Es una referencia nominal, no una calibración de esta unidad ni una regla física del monitor. La regla comienza en el borde superior del papel y suma **9 mm de margen superior ya existente, según la medición del usuario**, a la altura del raster enviado (incluido su relleno mínimo). La vista previa muestra ese espacio blanco fuera del canvas: el contenido empieza en 9 mm. No se añaden filas al envío ni se ordenan movimientos para crearlo. No incluye otros avances, retrocesos ni distancia adicional hasta la cuchilla. No cambia ni interpreta las unidades de A3/A4.

## Intensidad de impresión

Control global **Intensidad de impresión** para texto e imágenes, separado del umbral, tramado e inversión. Cada carga nueva selecciona **Máxima (93)**; no se persiste. Admite enteros de **16 a 93** (escala nativa A2 `0x10`–`0x5D`, paso 1), muestra el valor elegido y se bloquea durante conexión, operaciones y carga de imagen. Ajusta el calentamiento solicitado a la impresora y muestra una simulación visual orientativa, sin modificar los píxeles del canvas ni el raster BLE. No expresa vatios, energía porcentual ni una relación proporcional de potencia.

**Simulación orientativa de intensidad; el resultado depende del papel y de la impresora.** El deslizador actualiza al instante la opacidad CSS del mismo canvas de texto e imagen sobre papel blanco, de 0,25 (16) a 1 (93). Es una elección estética no calibrada, no una predicción de oscuridad física ni una relación proporcional de energía. En 93 conserva la apariencia anterior. No vuelve a renderizar ni modifica RGBA, umbral, tramado, inversión o bytes: la intensidad real solo se aplica una vez mediante A2. El aviso visible también describe el canvas para accesibilidad.

`web/printer.js` exporta `MIN_PRINT_INTENSITY`, `MAX_PRINT_INTENSITY` y `DEFAULT_PRINT_INTENSITY` (93). La API `printer.print(bytes, height, progress, {intensity: 16})` captura el valor al iniciar el trabajo y envía ese mismo valor en **ambos comandos A2**. Omitir la opción vuelve al máximo en cada trabajo, sin heredar el anterior. Rechaza valores no enteros o fuera de rango antes de escribir bytes o alterar el estado. No cambia la prueba inicial de motor, los movimientos manuales ni el retroceso normal configurable de 5 mm; no incluye retorno experimental al inicio.

El rango se limita al documentado por [JoshBothell](https://github.com/JoshBothell/MXW01-ThermalPrinterDriver/blob/main/docs/protocol.md). Sus pruebas no observaron más oscuridad por encima de `0x5D` en su firmware: es una referencia, no un límite universal demostrado para todas las unidades. No se ofrecen 94–255 ni calentamiento experimental. El control no promete corregir zonas negras pálidas; papel, batería y firmware requieren pruebas físicas independientes.

Rama `features/print-intensity`, sin commit ni push. Publicación de este ajuste autorizada por el usuario. Se conserva la restauración normal no confirmada previa en `.git/backup-normal-before-intensity-20261201T003319Z/` (tar de archivos, diff binario, estado, rama y HEAD). Caché y recursos modificados: `intensity-2`, sin `skipWaiting`. Pruebas aisladas: imagen `mxw01-web:intensity-test`, contenedor `mxw01-intensity-test`, **127.0.0.1:18089**, filesystem read-only, tmpfs, sin capabilities. GATT simulado no acredita calidad en papel ni validación Android.

Pruebas de la intensidad: **56/56 Node** (48 de nivel superior y 8 subpruebas), **40/40 Chromium**, sin omitidas; `npm run build`, build Docker y `git diff --check` correctos. TDD rojo→verde para A2 seleccionado, validación sin efectos, control global ausente, bloqueo y paso del valor desde la interfaz al transporte. Se comprueban dos frames A2 completos por trabajo, mínimo/intermedio/máximo/default, snapshot del valor, texto e imágenes con cambios 16→93→16, bitmap/raster intactos, inversión independiente, reinicio al recargar, bloqueo durante decodificación y caché/offline actualizada. La captura única de opciones y el bloqueo de carga comparten implementación ya cubierta y se añaden como regresiones, no como rojos fabricados.

## Retroceso automático después de imprimir

Por defecto, cada impresión de texto o imagen solicita **un único retroceso de unos 5 mm** (A4, distancia `[5, 0]`) tras recibir AA, esperar 500 ms y comprobar reposo mediante una respuesta A1 nueva (al menos 8 bytes, estado 0 y error 0). Conserva el bloqueo de impresión hasta recibir el ACK del movimiento y confirmar de nuevo reposo. El movimiento manual y la prueba inicial de 3 mm permanecen independientes; no se añaden filas blancas ni avance automático.

### Cambiar la distancia (sin añadir controles a la interfaz)

Edita únicamente la constante exportada al principio de **`web/printer.js`**:

```js
export const POST_PRINT_RETRACTION_MM = 5;
```

Admite un **entero de 0 a 30 mm**; **`0` desactiva** el retroceso automático, la espera de 500 ms y sus comprobaciones de motor posteriores a AA. La confirmación de impresión y su tratamiento de errores se conservan. No afecta al movimiento manual ni a la prueba inicial. No cambies `dist/printer.js`: es un archivo generado. Para pruebas/integraciones, `new Printer({postPrintRetractionMm: 7})` permite otra distancia por instancia; el constructor valida el valor antes de conectar o enviar bytes. `printer.postPrintRetractionMm` conserva el valor elegido al construir; transporte, mensaje de éxito y error de retroceso usan esa misma propiedad, sin otra cifra fija en la interfaz.

Después de editar, ejecuta `npm run build` y reconstruye la imagen del destino autorizado. Para la PWA, incrementa conjuntamente la versión de `web/sw.js` (`CACHE` y `ASSETS`), los módulos importados en `web/app.js`, los recursos de `web/index.html` y el registro de `web/pwa.js` (actualmente `intensity-restored-1`). Tras publicar con autorización, abre con conexión y cierra todas las ventanas/pestañas de la app para que se active la nueva caché; no se utiliza `skipWaiting`. Las pruebas aisladas siguientes no despliegan producción.

Sin confirmación de impresión, con error o desconexión previa no se envía A4. Si la impresión ya terminó pero falla el retroceso o su comprobación, se desconecta y avisa expresamente: **«La impresión terminó, pero … retroceso … No repitas la impresión»**. No hay reintentos de impresión ni de movimiento. AA conserva su interpretación anterior; no se cambia su payload.

**Precaución:** la distancia es aproximada y depende del firmware. Retroceder 5 mm puede sacar el papel del rodillo si queda poco enganchado. Mantén papel suficiente y comprueba el resultado. ACK y reposo acreditan protocolo, no movimiento físico; esta ampliación solo se verifica con GATT simulado, sin acciones sobre la impresora real ni evidencia física o Android.

Ajuste configurable desarrollado sin nuevos commits, push ni despliegue en producción, sobre `8314ddc` en `features/post-print-retraction`. La PR #5 ya estaba fusionada al consultar su estado; no se modifica. Shell, transporte y registro del worker versionados como `retraction-3`, caché `mxw01-shell-retraction-3`, ASSETS sincronizado, sin `skipWaiting`. Contenedor exclusivo `mxw01-retraction-test`, imagen `mxw01-web:retraction-test`, loopback **18087**, filesystem read-only, tmpfs y sin capabilities:

```sh
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work" -w /work node:22.22.0-alpine sh -c 'npm run build && npm test'
docker build -t mxw01-web:retraction-test .
docker run -d --name mxw01-retraction-test --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges:true -p127.0.0.1:18087:8080 mxw01-web:retraction-test
docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -e TEST_BASE_URL=http://127.0.0.1:18087 -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.58.2-noble npm run test:browser
```

TDD: primero rojo por ausencia de A1/A4/A1; después rojo por mensaje genérico al faltar el ACK; Chromium primero rojo por ausencia del mensaje de retroceso. Un segundo rojo de desconexión asíncrona detectó y eliminó el texto contradictorio de impresión parcial: la causa técnica se conserva en `cause`, no se añade al mensaje visible. Cobertura adicional de regresión: rechazo/ACK vacío, error o longitud inválida de estado, motor ocupado antes y después, respuesta ausente, desconexión, respuestas antiguas A1/A4, bloqueo durante ACK y reposo final, y timeout de impresión sin A4. Texto e imágenes conservan comparación de todos los bytes BLE con el preview.

Resultado final aislado del ajuste configurable: `npm run build` y build Docker correctos, **53/53 pruebas Node** (45 de nivel superior y 8 subpruebas), **38/38 Chromium**, sin omitidas; `git diff --check` correcto. TDD adicional rojo→verde para constante/valor por defecto y distancias 7/30, desactivación con 0, rechazo de valores inválidos sin Bluetooth/bytes y distancia del mensaje de error. Chromium cambia solo la constante servida a 7/0 y comprueba transporte y mensaje juntos; conserva la cobertura de 5 mm por defecto. Se corrigió una aserción PWA heredada que aún esperaba `retraction-1` y se comprueba el registro `retraction-3`. Node 22.22.0 en contenedor, Playwright 1.58.2. Producción sin modificar; no hay validación física nueva.

## Movimiento manual de papel

La interfaz permite avanzar o retroceder con una distancia entera seleccionable de 1 a 30 mm por pulsación (5 mm por defecto). Distancias aproximadas según firmware; el límite reduce el riesgo, pero no impide sacar el papel del rodillo con pulsaciones sucesivas. Se usan A3/A4 sin imprimir filas en blanco. Comprueba que quede papel enganchado antes de retroceder. Se valida el rango tanto en interfaz como en el controlador; no se permite solapar movimientos ni impresión.

Verificación de esta ampliación: 16 pruebas Node y 3 Chromium, con direcciones, distancias, límites y bloqueo de controles. Pruebas BLE simuladas, pendiente comprobar los movimientos manuales en la impresora real.

## Prueba automática al conectar

Cada conexión desde la interfaz comprueba el estado, solicita avanzar unos 3 mm (A3) y retroceder la misma distancia (A4), sin imprimir. Espera confirmación y reposo entre movimientos y bloquea otros trabajos mientras dura. Dejar papel colocado y la salida libre. Ante error se desconecta y no reintenta ni envía automáticamente un movimiento compensatorio.

Referencia de A3/A4 y unidades aproximadas, verificadas por sus autores en firmware 1.9.3.1.2: https://github.com/JoshBothell/MXW01-ThermalPrinterDriver/blob/main/docs/protocol.md . La distancia y compatibilidad dependen del firmware; pendiente confirmar el nuevo ciclo con la unidad del usuario. El ACK y estado de reposo no garantizan movimiento físico.

Verificación adicional: 6 pruebas de motor con GATT simulado (14 pruebas Node en total) y 3 Chromium, incluyendo el inicio automático y bloqueo del botón de impresión. No se ha creado commit de esta función.

## Desarrollo y despliegue

Proyecto en lxc-dev: `/home/dev/mxw01-web`, acceso `ssh dev`.

    docker compose up -d --build
    docker compose ps

URL: https://mxw01.proxlocal.duckdns.org/
Nginx Proxy Manager termina HTTPS y dirige a `http://192.168.1.128:18081`.
Compose publica explícitamente la IP LAN y loopback, no todas las interfaces. No hay autenticación propia; usar en red de confianza. La imagen nginx no privilegiada corre como UID/GID 101, con filesystem de solo lectura, sin capabilities ni acceso al Bluetooth del servidor. La etiqueta base fija versión, no digest.

Para detener únicamente esta app:

    docker compose down

Los cambios en web requieren reconstruir la imagen. Mantener URLs de módulos versionadas para evitar versiones obsoletas en caché del proxy. HTTP por IP permite editar, pero Web Bluetooth en Android requiere HTTPS confiable.

## Imagen automática en GitHub Actions

El workflow `.github/workflows/docker-image.yml` se ejecuta con cada push a `master`. Ejecuta las pruebas unitarias, construye la imagen Linux amd64 y la publica en GitHub Container Registry (GHCR), usando el `GITHUB_TOKEN` automático con permiso `packages: write`, sin secretos adicionales.

Imágenes: `ghcr.io/<propietario>/<repositorio>:master` y `ghcr.io/<propietario>/<repositorio>:sha-<SHA-completo>`, con el nombre del repositorio en minúsculas. No realiza despliegues ni modifica el contenedor de lxc-dev. La visibilidad del paquete depende de los permisos de GitHub; no se cambia automáticamente a público.

La publicación se activa únicamente con un push autorizado a `master`; las ramas de editor no despliegan ni publican automáticamente.

## Pruebas

    npm ci --ignore-scripts
    npm test
    docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.58.2-noble npm run test:browser

El directorio temporal indicado pertenece al contenedor efímero. Las dependencias npm de ejecución, build y pruebas están fijadas en package-lock.json. Ejecutar `npm run build` antes de servir `dist/`; no servir directamente `web/`.

Verificación: 8 pruebas Node y 3 Chromium pasaron. Incluyen frames BLE con uno y dos bytes de terminación, transmisión en bloques de 20 bytes, bloqueo de duplicados, desconexión y ausencia de confirmación, raster monocromo y layout a 360 y 1280 px. El usuario confirmó que funciona con su impresora desde Android tras corregir la recepción BLE; acepta la v1. Esa confirmación manual no sustituye una matriz exhaustiva de firmwares o errores físicos.

## Protocolo y límites

Referencia Python: https://github.com/PinThePenguinOne/MXW01_Thermal-Printer-Tool
Commit consultado: `7dc731135aef5461b0bcac0ffcbf11fd00d5b0ba`.
Referencia para respuestas con un byte final: https://github.com/eliorpom-cmd/print-on-my-desk/blob/main/docs/09-protocol.md

Ancho 384 px, 48 bytes/fila, bits LSB primero. Secuencia B1/A2/A1/A2/A9, datos AE03, AD y espera de AA. CRC de comandos con polinomio 0x07. Las respuestas entrantes pueden tener solo un byte final (7+n), aunque los comandos salientes usen dos (8+n). No imponer a respuestas el formato saliente.

Se prueban servicios AE30 y AF30; el selector permite elegir el dispositivo y después valida características AE01/AE02/AE03. Sin garantía de compatibilidad con otras impresoras. Una confirmación AA es un reconocimiento de protocolo, no una comprobación óptica del papel.

Máximo 5000 caracteres y 4096 filas, sin reintentos automáticos. Ante error o falta de confirmación se desconecta: comprobar papel antes de repetir para evitar duplicados parciales. Mantener abierta la página durante el trabajo. La familia tipográfica elegida depende del dispositivo, pero vista previa y envío usan el mismo raster. Emojis y glifos no disponibles pueden no reproducirse. La interfaz es adaptable a PC; Bluetooth Windows/Linux queda fuera de la validación v1.

Las imágenes se desarrollan en `features/image-printing`; no se fusiona ni despliega automáticamente esta rama. Para pruebas aisladas puede usarse `TEST_BASE_URL` en Playwright; la prueba de contexto inseguro se enruta al mismo servicio aislado sin depender de producción.

## Exploración QR retirada

La app no incluye modo QR/Raw. La investigación, pruebas con teléfono y propuesta de visor independiente quedan en [el traspaso QR](docs/qr-exploration.md); no forman parte del alcance actual.
