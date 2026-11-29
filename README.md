# Documentos PDF — Anexos, Unir, Editar y Foliar PDF

Aplicación web estática (HTML, CSS y JavaScript puro, sin paso de compilación) con pantalla de inicio estilo Polaroid y cuatro herramientas 100 % locales en el navegador mediante `pdf-lib` y `pdf.js`. Ningún archivo se envía a servidores externos.

## Herramientas incluidas

### 1. Anexos PDF
- **Carga local y múltiple**: Arrastrar y soltar o seleccionar PDFs e imágenes (`JPG`, `PNG`).
- **Orden y gestión**: Reordenamiento por arrastre o botones subir/bajar, eliminación y recálculo automático de rótulos y rangos.
- **Rotulado en primera página**: Prefijo editable, secuencia alfabética o numérica, sobrescritura manual por archivo, selección rápida de esquina, ajuste de margen con botones direccionales (`Arriba`, `Abajo`, `Izquierda`, `Derecha`), tamaño de tipografía, color y fondo blanco con borde fino.
- **Vista previa exacta e índice**: Coincidencia en escala, rotación interna (`/Rotate`) y `CropBox` entre `<canvas>` y `pdf-lib`, copia del índice en texto plano y descarga de `Anexos_Consolidado.pdf`.

### 2. Unir PDF
- **Cuadrícula visual con miniaturas**: Previsualización de portada en `<canvas>` con tamaño y páginas siempre visibles.
- **Ordenamiento flexible**: Arrastrar y soltar tarjetas, orden alfabético `A → Z` / `Z → A` e inversión rápida de orden.
- **Rotación y selección de páginas**: Giro de `90°` por archivo y modal multipágina para inspeccionar todas las páginas, activar/desactivar páginas individuales o escribir rangos (`1-3, 5`).
- **Exportación avanzada 100 % local**: Nombre de archivo editable (`Documento_Unido.pdf`), opción para uniformar páginas heterogéneas a formato A4 y numeración automática al pie.

### 3. Editar PDF
- **Motor tipográfico Unicode con `@pdf-lib/fontkit` (`/fonts`)**: Biblioteca local de 17 familias en 4 variantes (`Regular`, `Bold`, `Italic`, `BoldItalic`, carga diferida con caché en memoria y respaldo CDN) con soporte completo para español (`á é í ó ú ü ñ Ñ ¿ ¡ ° § — “ ”`), equivalentes métricos (`Liberation Sans/Serif/Mono`, `Carlito`, `Caladea`, `DejaVu Sans`) y mapeador inteligente de nombres internos de fuentes PDF (`BCDEEE+Calibri-BoldItalic`, `TimesNewRomanPSMT`, `Arial-BoldMT`, etc.).
- **Separación clara entre `Editar texto` y `Añadir texto`**: Haz clic o doble clic sobre texto existente para editar líneas completas detectando fuente, tamaño, peso, cursiva, subrayado, tachado, rotación interna (`0°/90°/180°/270°`), color (`RGB`, `CMYK`, grises) y fondo (muestreo automático de perímetro o parche degradado/textura); o usa `Añadir texto` heredando automáticamente el estilo del bloque vecino.
- **Firmas, imágenes y sellos**: Modal multipestaña para **Dibujar** firma, **Escribir** firma tipográfica o **Subir imagen**, además de sellos rápidos (`APROBADO`, `BORRADOR`, `REVISADO` o personalizado con fecha).
- **Anotaciones, formas, blanqueado inteligente y enlaces**: `Resaltar`, `Subrayar`, `Tachar`, `Lápiz`, `Marcador`, `Rectángulo`, `Elipse`, `Línea`, `Flecha`, marcas `✓`/`✕`, `Blanquear` con muestreo automático del color de fondo real y enlaces reales (`/Link` a URL, correo o página).
- **Buscar y reemplazar + gestión de páginas**: Búsqueda en todas las páginas, reemplazo unitario o masivo respetando tipografía y fondo originales, `Deshacer`/`Rehacer` (`Ctrl+Z`/`Ctrl+Y`), control de `Escala/Zoom`, aviso claro en PDFs protegidos con contraseña, rotación `±90°`, insertar página en blanco, duplicar, reordenar y eliminar páginas.

### 4. Foliar PDF
- **Motor procedural de caligrafía a bolígrafo**: Trazos suavizados con splines Catmull-Rom, presión variable, micro-grano y múltiples variantes estructurales por dígito (`0–9`) para evitar clones en números repetidos (`55`, `44`, `33`, `11`).
- **Tinta y muestrario en vivo**: Selección entre tinta BIC Índigo, Azul Clásico y Negro Bolígrafo, con botón de variación de semilla y vista previa exacta página por página antes de exportar.
- **Foliación judicial e impresión**: Numeración inversa (`N → 1`) o normal (`1 → N`), folio base configurable, tamaño, rótulo de anexo por archivo, detección inteligente de espacio libre vía `pdf.js`, respaldo claro opcional, rotación de hojas horizontales a A4 vertical e inversión automática de salida para impresoras boca arriba.

## Estructura del proyecto

- `index.html` — Pantalla inicial Polaroid con las 4 tarjetas, espacios de trabajo y carga vía CDN de `pdf-lib`, `@pdf-lib/fontkit` y `pdf.js`.
- `styles.css` — Estilos minimalistas estilo iOS/Apple.
- `app.js` — Navegación, utilidades PDF compartidas y herramienta **Anexos PDF**.
- `merge.js` — Lógica completa de **Unir PDF**.
- `foliador.js` — Motor caligráfico a bolígrafo, detección de espacio libre y flujo de **Foliar PDF**.
- `font-engine.js` — Motor tipográfico lazy-load, registro CSS `FontFace`, mapeo de nombres internos de PDF e incrustación `@pdf-lib/fontkit`.
- `editor.js` — Lógica completa de **Editar PDF** e inspección vectorial (`OperatorList`, rotación, `CropBox`, subrayado/tachado y fondo real).
- `fonts/` — Catálogo (`catalog.json`) y 68 variantes de fuentes locales en Base64 WOFF listas para servir de forma estática sin CORS.
- `README.md` — Documentación del proyecto.
