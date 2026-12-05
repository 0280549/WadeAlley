# Storytelling Game · generador de historias web

Visual novel para practicar *storytelling* en inglés. El **Creador** arma la historia escena por escena; el **Jugador** la abre con un enlace, decide entre dos opciones por escena, llega a un final y descarga un **GIF** de su recorrido. Es una página estática: no hay base de datos ni cuentas.

## Cómo abrirla

- **Rápido:** doble clic en `index.html`. Todo funciona (jugar, crear, GIF), pero los enlaces que compartas solo abrirán en tu computadora.
- **Para compartir con alumnos:** sube la carpeta a un hosting estático (GitHub Pages, Netlify, etc.) y crea/comparte las historias desde esa dirección.

## Pantallas (según el Figma "Prueba00")

| Figma | Ruta | Qué hace |
|---|---|---|
| INICIO | `#/` | Logo UP, título, botones **Play** y **Create** |
| MENU | `#/play` | Tarjetas de historias con botón PLAY (ejemplos + tus historias), abrir un enlace |
| MENU_CREADOR | `#/create` | Tus historias: nueva, editar, jugar, compartir, borrar, importar desde enlace, copiar un ejemplo |
| MENU (editor) | `#/edit/<id>` | Título, escenario, personaje, expresión, texto, props, dos decisiones o final, mapa, lista de escenas, revisión, **Guardar cambios / Descartar**, Probar, Compartir enlace |
| PARTIDA1 | `#/s/<datos>` | Escena con diálogo, botón **Answers** → panel "What do you do?" con las 2 opciones; al final, pantalla "The End" + GIF |

## Archivos

- `index.html`, `style.css`, `app.js`: la app.
- `catalog.js`: catálogo fijo de personajes, expresiones, escenarios y props (no viaja en la URL).
- `examples.js`: historias de ejemplo del menú Play.
- `gif.js`: codificador GIF (basado en el `generador.js` original).
- `assets/`: imágenes recortadas de las hojas de personaje (cabeza por expresión + cuerpo) y fondos.
- `assets-data.js`: las mismas imágenes incrustadas, para que el GIF funcione aunque abras el archivo con doble clic. **Si cambias o agregas imágenes**, corre `python tools/build_assets.py`.
- `historia.schema.json` / `historia.ejemplo.json`: formato de la historia (lo que va comprimido en el enlace).
- `legacy/`: el generador de GIF original, sin cambios.

## Agregar un personaje, expresión o escenario

1. Guarda las imágenes en `assets/characters/<id>_body.webp` (cuerpo) y `assets/characters/<id>_<expresion>.webp` (cabezas), o `assets/backgrounds/<id>.webp`.
2. Agrégalo en `catalog.js`.
3. Corre `python tools/build_assets.py`.

## Cómo viaja la historia

JSON con claves cortas (`bg`, `ch`, `ex`, `tx`) → comprimido con deflate (CompressionStream del navegador) → base64url → `index.html#/s/<datos>`. Una historia de 5 escenas ocupa unos 400–600 caracteres.
