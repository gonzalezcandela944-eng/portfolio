# Guía para editar este sitio

Portfolio de Candela Gonzalez. Cada cambio que llega a `main` se publica solo en https://candelagonzalez.vercel.app en menos de un minuto.

## Dónde se edita cada cosa

- Textos del inicio, servicios y contacto: `index.html`
- Trabajos (nombre, descripción, imágenes): `src/works.js`
- Textos legales: `privacidad.html` y `terminos.html`. Si cambian, actualizar la fecha en la página y `VERSION` en `src/notice.js`, para que el aviso se vuelva a mostrar.
- Colores, tipografía y tamaños: `src/style.css`
- Imágenes y videos: `public/`

## Qué se genera solo (no editar a mano)

`tools/site.js` arma en cada publicación la grilla de trabajos, la página `/trabajos`, las etiquetas para Google y redes, los datos estructurados, `robots.txt`, `sitemap.xml` y `llms.txt`. Todo sale de `index.html` y `src/works.js`.

Si se compra un dominio propio, cambiar `SITE` en `tools/site.js`.

## Reglas

- Un solo `h1` por página; después `h2` y `h3`, sin saltear niveles.
- Toda imagen lleva `alt` y va comprimida en `.webp`.
- `vercel.json` bloquea los servicios externos por seguridad. Para sumar uno (Google Analytics, un video de YouTube, un píxel) hay que habilitarlo en `Content-Security-Policy` y contarlo en `privacidad.html`. Si usa cookies de medición o publicidad, también hay que corregir el aviso de `src/notice.js`, que hoy dice que no hay cookies, y pedir permiso antes de cargarlo.
- No subir contraseñas ni claves: el repositorio es público.
- Antes de publicar, `npm run build` tiene que terminar sin errores.
