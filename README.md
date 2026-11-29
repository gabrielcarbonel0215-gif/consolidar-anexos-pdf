# Documentos PDF — Rotulador de Anexos y Unir PDF

Aplicación web estática (HTML, CSS y JavaScript puro, sin paso de compilación) con pantalla de inicio estilo Polaroid y dos herramientas 100 % locales en el navegador mediante `pdf-lib` y `pdf.js`. Ningún archivo se envía a servidores externos.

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

## Estructura del proyecto

- `index.html` — Pantalla inicial Polaroid, espacios de trabajo y carga vía CDN de `pdf-lib` y `pdf.js`.
- `styles.css` — Estilos minimalistas estilo iOS/Apple.
- `app.js` — Navegación, utilidades PDF compartidas y herramienta **Anexos PDF**.
- `merge.js` — Lógica completa de **Unir PDF** (miniaturas, modal multipágina, rangos, rotación y unión).
- `README.md` — Documentación del proyecto.
