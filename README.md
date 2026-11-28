# MXW01 Web — v1

Aplicación personal para imprimir texto con una MXW01 desde Chrome Android mediante Web Bluetooth. Editor con tres tamaños y alineaciones, ajuste de líneas, previsualización monocroma y avance de papel. El texto se procesa exclusivamente en el navegador y no se conserva al cerrar la pestaña. Sin imágenes, cuentas, backend de impresión ni historial.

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

Máximo 5000 caracteres y 4096 filas, sin reintentos automáticos. Ante error o falta de confirmación se desconecta: comprobar papel antes de repetir para evitar duplicados parciales. Mantener abierta la página durante el trabajo. La fuente sans-serif depende del dispositivo, pero vista previa y envío usan el mismo raster. Emojis y glifos no disponibles pueden no reproducirse. La interfaz es adaptable a PC; Bluetooth Windows/Linux queda fuera de la validación v1.

V2 pendiente de definir: imágenes y posibles mejoras, sin compromiso de alcance.
