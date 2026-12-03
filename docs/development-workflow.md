# Publicación y versiones

## Comando único (lxc-dev)

Desde `/home/dev/mxw01-web`, con árbol limpio y cambios confirmados:

```sh
npm run deploy
npm run deploy -- --rollback
```

Requiere Docker/Compose, curl, Git y flock. **`npm run deploy` no ejecuta baterías de pruebas Node ni Chromium por defecto.** El coordinador funciona con Node 18 del host y el build usa **Node 22.22.0** en Docker. Construye una imagen etiquetada sin reutilizar `latest`, con dependencias del lockfile, abre un candidato endurecido en un puerto loopback efímero para leer su versión y sustituye el servicio Compose. Conserva puertos, healthcheck, usuario no privilegiado, filesystem read-only, tmpfs y restricciones de seguridad. El bloqueo `.git/mxw01-deploy.lock` impide publicaciones simultáneas.

Las pruebas concretas del código modificado se ejecutan por separado cuando corresponda, sin repetirlas automáticamente al publicar. Las suites completas siguen disponibles **solo bajo petición explícita**, nunca como paso obligatorio ni automático de cada cambio o PR:

```sh
npm run deploy -- --full-tests
```

Ese modo opcional instala las dependencias de pruebas en el repositorio mediante Node 22 en Docker, ejecuta la suite Node y Chromium/Playwright completo sobre el candidato antes de publicar. No se ha eliminado ningún test. El rollback conserva su comando anterior y no ejecuta baterías.

Antes de construir captura el ID exacto de la imagen en ejecución. Tras publicar espera salud (máximo 90 s), comprueba el ID de imagen y compara por HTTPS **los bytes de HTML, worker, cada recurso precacheado y cada WOFF2 de la lista bajo demanda** con la imagen, además de `version.json`. Si falla después de cambiar el servicio, restaura la imagen anterior sin reconstruir y verifica su ID y recursos. Un fallo de restauración se informa como `ROLLBACK FAILED`, no como éxito. Para una versión antigua sin metadata solo puede cotejar el HTML exacto además del ID. Nunca se eliminan imágenes automáticamente: conserva como mínimo la actual y la anterior.

Estado y override de imagen quedan dentro de `.git/deploy/<proyecto>/` (no se envían al contexto Docker ni a Git). El rollback manual alterna la imagen actual y la previa guardadas. No usar `docker compose up --build` como sustituto del script: omite sus verificaciones y el registro de rollback. No ejecutar si se conoce una impresión física activa; el servidor no puede inspeccionar Bluetooth en otros dispositivos.

Prueba aislada del mismo procedimiento, sin modificar producción:

```sh
DEPLOY_PROJECT=mxw01-workflow-smoke DEPLOY_COMPOSE=.git/deploy/smoke.json DEPLOY_URL=http://127.0.0.1:18093 npm run deploy
DEPLOY_PROJECT=mxw01-workflow-smoke DEPLOY_COMPOSE=.git/deploy/smoke.json DEPLOY_URL=http://127.0.0.1:18093 npm run deploy -- --rollback
```

El Compose alternativo debe declarar únicamente el servicio web de ensayo con puerto loopback, imagen inicial y el mismo endurecimiento. HTTP solo se acepta al indicar un Compose alternativo. No hay push, PR ni merge implícitos.

## Recursos y trazabilidad

`npm run build` genera un ID SHA-256 truncado a 20 hex sobre fuentes web, scripts, package.json, lockfile y rama/commit/dirty. La fecha `builtAt` es informativa y no altera el ID. Todas las importaciones locales, HTML, CSS, iconos, manifest y registro del worker reciben automáticamente `?v=<id>`; el precache se genera de los archivos finales salvo `fonts/`. Las caras WOFF2 generadas desde dependencias Fontsource usan nombres con hash del contenido (sin query por release); el worker recibe una lista exacta aparte para cachearlas únicamente bajo demanda. El publicador coteja también esos archivos por HTTPS sin hacer que los clientes los precacheen. El hash del build incluye la metadata generada con SHA-256 de cada cara además del lockfile. `printer.js` permanece separado y legible para mantener la configuración y sus pruebas de transporte. No hace falta editar versiones manuales.

`version.json` publica rama, SHA, dirty, ID y fecha, sin contenido privado. La cabecera muestra rama, SHA corto y limpio/modificado/desconocido. Builds Docker directos sin argumentos identifican su procedencia como desconocida; el script pasa los metadatos Git explícitamente sin incluir `.git` en la imagen. El publicador exige árbol limpio para que la versión desplegada tenga un commit reproducible.

## Actualización de la PWA

**Buscar actualizaciones** consulta metadata con cache-buster y `no-store`, preparando el nuevo worker sin recargar. También comprueba al volver a una ventana tras al menos un minuto; no hay polling continuo. **Actualizar y recargar** exige confirmación explícita de la pérdida de nota, formato e imagen; cancelar conserva todo. Los controles se bloquean durante conexión, carga de imagen, impresión y movimientos. El worker pregunta a todas las ventanas, bloquea brevemente el inicio de operaciones mientras decide y rechaza ventanas ocupadas o que no respondan (2,5 s). Solo la pestaña que acepta recarga; las demás conservan su contenido y reciben un aviso.

No se persisten notas ni imágenes. Los caches estáticos anteriores se conservan deliberadamente para ventanas antiguas y se consultan solo por URL exacta; no se sustituye un módulo anterior por bytes nuevos. Pueden crecer con sucesivas versiones: borrar los datos del sitio únicamente cuando no haya contenido/trabajos pendientes. No se usa cache de peticiones arbitrarias ni se suben contenidos.

**Migración inicial:** la PWA anterior no conoce estos botones ni esta metadata. Hay que abrir con conexión y cerrar todas sus ventanas una vez para permitir la transición; el servidor no puede forzar de forma segura un worker obsoleto detrás del proxy. Cerrar o recargar pierde el contenido local: conservarlo antes. Instalación nativa Android e impresión física siguen requiriendo validación en el dispositivo; las pruebas usan GATT simulado, nunca la impresora real.
