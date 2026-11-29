# MXW01 Web — v1

Aplicación personal para imprimir texto e imágenes con una MXW01 desde Chrome Android mediante Web Bluetooth. Editor visual con formato, modo Markdown explícito, una familia tipográfica para toda la nota, tres tamaños y alineaciones, ajuste de líneas, previsualización monocroma y movimiento de papel. El contenido se procesa exclusivamente en el navegador y no se conserva al cerrar la pestaña. Sin cuentas, backend de impresión ni historial.

## Editor visual y Markdown

El modo **Visual** es el predeterminado. Selecciona texto y pulsa **Negrita** o **Cursiva** (combinables). **Título 1**, **Título 2** y **Párrafo** afectan al bloque; **Viñetas** y **Lista numerada** crean listas planas. La zona de edición facilita escribir; la vista previa de papel es la referencia exacta del resultado impreso, no la geometría del editor. No hay formato por tamaño/fuente individual, listas anidadas, tablas, enlaces activos ni imágenes dentro de notas.

**Modo de edición → Markdown** permite editar/importar Markdown pegándolo como texto. Se admite `# Título`, `## Subtítulo`, `**negrita**`, `*cursiva*`, `***ambas***`, `- elemento` (también `* elemento`) y `1. elemento`. El formato inline se limita a delimitadores cerrados dentro de la misma línea; no pretende implementar CommonMark completo ni todas sus combinaciones anidadas. Los elementos no admitidos quedan como texto literal. Al volver a Visual se interpreta únicamente ese vocabulario. La conversión normaliza los marcadores de listas y escapa símbolos literales; no conserva byte por byte la sintaxis original. Los párrafos y líneas vacías se conservan.

Pegar desde otra app inserta **solo texto plano**: no importa HTML ni descarga imágenes. HTML, scripts, URLs e imágenes Markdown no se ejecutan ni se cargan. El contenido recibido desde Compartir se abre siempre en Visual como texto literal, sin interpretar Markdown; quien quiera interpretarlo debe elegir Markdown y editarlo explícitamente. No hay conexión ni impresión automática.

**Tipografía de la nota** elige una única familia global: Sans (sin remates), Serif (con remates) o Mono (ancho fijo). Son familias genéricas locales del navegador, disponibles sin red; el aspecto concreto, los glifos y la síntesis de negrita/cursiva dependen del dispositivo. No se incluyen fuentes descargadas, manuscritas ni servicios externos. El tamaño y la alineación son también globales; los títulos escalan el tamaño base. Emojis, escritura compleja y glifos ausentes requieren comprobar la vista previa en el dispositivo final.

La composición mide el texto con cada estilo real del canvas, ajusta palabras y divide palabras largas por grafemas cuando el navegador ofrece `Intl.Segmenter`. Reserva margen para los trazos de cursiva y para ascendentes/descendentes. Convierte ese mismo canvas a blanco/negro y empaqueta sus píxeles para BLE: lo previsualizado es lo enviado. El límite sigue siendo **384 px de ancho, 4096 filas y 5000 caracteres** (texto visible en Visual, fuente en Markdown). Un cambio Visual → Markdown que necesite más de 5000 caracteres escapados se rechaza sin perder la nota. Al exceder la altura no se imprime ni se recorta silenciosamente. Nada se guarda al cerrar/recargar.

Implementación sin dependencias de ejecución: modelo y conversión en `web/rich-text.js`, lectura/escritura segura del DOM y controles en `web/editor.js`, medición/dibujo en `web/rich-layout.js`. Los botones usan la API de edición `execCommand` de Chromium (obsoleta en el estándar, aún disponible en Chrome para conservar selección/deshacer); hay que comprobar teclado/selección/IME y ergonomía en Android real. El modelo impreso normaliza listas a un solo nivel.

### Verificación aislada del editor

Rama de trabajo `features/rich-text-editor`; sin commit, push ni despliegue de producción. TDD con fallos observados antes de implementar el parser, el layout, la UI visual, la conservación de literales/énfasis combinado, palabras largas y la expansión de Markdown. Las pruebas adicionales de seguridad/límites cubren también regresiones ya soportadas; no se presentan como fallos nuevos.

```sh
npm test
docker build -t mxw01-web:editor-test .
docker run -d --name mxw01-editor-test --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges:true -p127.0.0.1:18083:8080 mxw01-web:editor-test
docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -e TEST_BASE_URL=http://127.0.0.1:18083 -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.58.2-noble npm run test:browser
```

Si existe un contenedor de pruebas anterior con ese nombre, retirar **solo `mxw01-editor-test`** antes de recrearlo. No usar los puertos de producción 18081 ni de la prueba PWA 18082. La prueba LAN de compatibilidad sigue consultando por defecto el servicio HTTP existente en 18081, sin modificarlo.

Verificación de esta rama: **25/25 pruebas Node y 23/23 Chromium aprobadas** (imagen Playwright 1.58.2, destino aislado 18083). Pruebas Node de Markdown/layout y regresiones BLE/imágenes; Chromium para botones, ida/vuelta Markdown, familias globales, márgenes sin recorte con títulos/cursivas, 360/1280 px, límites, pegado seguro, Compartir multipart real, uso offline y ausencia de persistencia. La prueba GATT simulada compara todos los bytes enviados con los píxeles de una nota formateada. No sustituye una impresión física ni valida el menú nativo de Android. El worker sube a caché `mxw01-shell-v3`, incluye los tres módulos nuevos y mantiene las actualizaciones sin `skipWaiting`.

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

Selecciona Imagen en Contenido a imprimir y carga un PNG o JPEG (hasta 10 MB y 24 megapíxeles). Se ajusta proporcionalmente a 384 píxeles de ancho, con máximo 4096 filas y relleno blanco hasta 90 filas para imágenes muy bajas. Transparencias sobre fondo blanco, conversión por luminancia y umbral ajustable de 0 a 255. La previsualización utiliza exactamente el raster enviado a la impresora; no se suben archivos ni se cargan URLs externas. Cambiar a texto conserva la nota y permite volver a la imagen seleccionada durante la misma sesión.

Se usa el mismo transporte BLE y confirmación que texto. Validado con pruebas unitarias y Chromium, incluido envío de imagen mediante GATT simulado. Pendiente impresión física de imágenes y validación en Android real; no afirmar calidad de papel a partir de los tests. Sin recorte, rotación, tramado fotográfico, PDF o procesamiento por lotes.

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

El repositorio local todavía no tiene remoto configurado. Para que se ejecute hay que subirlo a un repositorio GitHub con Actions y publicación de paquetes permitidas. El workflow está validado con actionlint y el Dockerfile se ha construido localmente; la publicación real queda pendiente del primer push autorizado.

## Pruebas

    npm ci --ignore-scripts
    npm test
    docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.58.2-noble npm run test:browser

El directorio temporal indicado pertenece al contenedor efímero. Las dependencias npm son solo para pruebas y están fijadas en package-lock.json.

Verificación: 8 pruebas Node y 3 Chromium pasaron. Incluyen frames BLE con uno y dos bytes de terminación, transmisión en bloques de 20 bytes, bloqueo de duplicados, desconexión y ausencia de confirmación, raster monocromo y layout a 360 y 1280 px. El usuario confirmó que funciona con su impresora desde Android tras corregir la recepción BLE; acepta la v1. Esa confirmación manual no sustituye una matriz exhaustiva de firmwares o errores físicos.

## Protocolo y límites

Referencia Python: https://github.com/PinThePenguinOne/MXW01_Thermal-Printer-Tool
Commit consultado: `7dc731135aef5461b0bcac0ffcbf11fd00d5b0ba`.
Referencia para respuestas con un byte final: https://github.com/eliorpom-cmd/print-on-my-desk/blob/main/docs/09-protocol.md

Ancho 384 px, 48 bytes/fila, bits LSB primero. Secuencia B1/A2/A1/A2/A9, datos AE03, AD y espera de AA. CRC de comandos con polinomio 0x07. Las respuestas entrantes pueden tener solo un byte final (7+n), aunque los comandos salientes usen dos (8+n). No imponer a respuestas el formato saliente.

Se prueban servicios AE30 y AF30; el selector permite elegir el dispositivo y después valida características AE01/AE02/AE03. Sin garantía de compatibilidad con otras impresoras. Una confirmación AA es un reconocimiento de protocolo, no una comprobación óptica del papel.

Máximo 5000 caracteres y 4096 filas, sin reintentos automáticos. Ante error o falta de confirmación se desconecta: comprobar papel antes de repetir para evitar duplicados parciales. Mantener abierta la página durante el trabajo. La familia tipográfica elegida depende del dispositivo, pero vista previa y envío usan el mismo raster. Emojis y glifos no disponibles pueden no reproducirse. La interfaz es adaptable a PC; Bluetooth Windows/Linux queda fuera de la validación v1.

Las imágenes se desarrollan en `features/image-printing`; no se fusiona ni despliega automáticamente esta rama. Para pruebas aisladas puede usarse `TEST_BASE_URL` en Playwright; `LAN_URL` permite cambiar el destino HTTP no seguro de su prueba de compatibilidad.
