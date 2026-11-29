# Consolidar Anexos PDF

Aplicación web estática (HTML, CSS y JavaScript puro, sin paso de compilación) para rotular la primera página de múltiples anexos en PDF o imagen y consolidarlos en un único documento con índice de rangos de páginas.

Todo el procesamiento ocurre 100 % en el navegador del usuario mediante `pdf-lib` y `pdf.js`; ningún archivo se envía a servidores externos.

## Funcionalidades principales

- **Carga local y múltiple**: Arrastrar y soltar o seleccionar archivos PDF e imágenes (`JPG`, `PNG`), convirtiendo imágenes automáticamente a páginas PDF proporcionales.
- **Orden y gestión**: Reordenamiento mediante arrastrar y soltar o botones subir/bajar, eliminación individual y recálculo automático de rótulos y rangos de páginas.
- **Rotulado automático en la primera página**:
  - Asigna `Anexo 1.A`, `Anexo 1.B`, etc. únicamente en la primera página de cada documento adjuntado.
  - Prefijo base editable, secuencia alfabética (`A, B, C...`) o numérica (`1, 2, 3...`) y edición manual por archivo para sobrescribir un rótulo puntual.
  - Selección rápida de esquina (cuatro esquinas; por defecto superior derecha), ajuste de margen mediante botones direccionales (`Arriba`, `Abajo`, `Izquierda`, `Derecha`), tamaño de tipografía con controles paso a paso, color y fondo blanco con borde fino.
- **Vista previa en tiempo real**: Renderizado en `<canvas>` de la primera página del anexo activo (con navegación entre anexos y páginas) coincidiendo en escala, rotación interna (`/Rotate`) y coordenadas con la exportación de `pdf-lib`.
- **Índice y consolidación**: Tabla en tiempo real con rótulo, nombre de archivo y rango exacto (`Págs. 1 - 3`, `Pág. 4`, etc.), botón para copiar el índice en texto plano y descarga del PDF consolidado con nombre editable (`Anexos_Consolidado.pdf`).

## Estructura del proyecto

- `index.html` — Estructura del espacio de trabajo de tres áreas y carga vía CDN de `pdf-lib` y `pdf.js`.
- `styles.css` — Estilos minimalistas y utilitarios.
- `app.js` — Lógica de gestión de anexos, vista previa en `<canvas>`, transformación de coordenadas con rotación interna y consolidación PDF.
- `README.md` — Documentación del proyecto.

## Uso local

Al ser una aplicación estática sin paso de build, puedes abrir `index.html` directamente en un navegador moderno o servir la carpeta con cualquier servidor HTTP estático:

```bash
python -m http.server 8000
```

Luego abre `http://localhost:8000` en el navegador.
