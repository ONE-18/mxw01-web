# Versión estable en GitHub Pages

El workflow `.github/workflows/pages.yml` compila y publica únicamente `dist/` cuando se actualiza `master`. También admite ejecución manual desde Actions, pero rechaza otras ramas. No ejecuta baterías Node ni Chromium, ni utiliza Docker para publicar. No sustituye al despliegue privado de lxc-dev.

## Activación

1. Revisar y fusionar el workflow en `master`.
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. La cuenta necesita permiso para configurar Pages.
3. En **Actions → Deploy master to GitHub Pages → Run workflow**, seleccionar `master` si hace falta iniciar la primera publicación. Los siguientes pushes/merges a `master` publican automáticamente.
4. Abrir la URL que aparece en el environment `github-pages`. Sin dominio personalizado, la esperada es `https://one-18.github.io/mxw01-web/`.

El build de Pages usa **Node 24**. Las acciones JavaScript de checkout, setup, configuración y publicación, incluida la subida de artefactos interna del composite, usan runtime Node 24. No se fuerza el runtime mediante variables de compatibilidad; las acciones de Pages están actualizadas a versiones nativas compatibles. El Docker de desarrollo mantiene su versión independiente.

Solo el job de publicación dispone de `pages: write` e `id-token: write`; no hay PAT ni secretos adicionales. Las acciones están fijadas a commits oficiales y no se conservan credenciales en el checkout. Las publicaciones se serializan para no interrumpir una publicación en curso.

## Alcance y comprobaciones

- La web será pública, no estará limitada a LAN/VPN. El contenido de las notas e imágenes sigue procesándose localmente por la aplicación.
- Se publica la versión de `master`, no cambios locales ni ramas aún sin fusionar.
- Publicar `dist/`, nunca `web/` o el repositorio completo. Las rutas de recursos y la PWA son relativas para funcionar bajo `/mxw01-web/`.
- No se ejecutan contenedores en GitHub Pages ni se aplican los headers de nginx del despliegue Docker.
- Abrir una vez la nueva URL antes de instalar su PWA; es otro origen y otra instalación, independiente de la URL privada. Validar Compartir e impresión desde Android real después de publicar.

Crear este archivo y el workflow no habilita Pages ni publica el sitio por sí solo.
