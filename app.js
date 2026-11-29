(() => {
  'use strict';

  const PDFJS_WORKER_SRC =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
  }

  const A4_WIDTH_PT = 595.28;
  const A4_HEIGHT_PT = 841.89;
  const DEFAULT_MARGIN_PT = 28;
  const MARGIN_STEP_PT = 6;

  const state = {
    items: [], // { id, name, pageCount, pdfBytes, pdfJsDoc, customLabel, firstPageMeta }
    activeId: null,
    currentPage: 1,
    zoomMode: 'fit', // 'fit' | 'manual'
    zoomScale: 1,
    config: {
      prefix: 'Anexo 1.',
      sequence: 'alpha', // 'alpha' | 'numeric'
      zone: 'top-right', // 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
      marginX: DEFAULT_MARGIN_PT,
      marginY: DEFAULT_MARGIN_PT,
      fontSize: 11,
      color: '#1C1C1E',
      bgEnabled: true,
    },
    renderSeq: 0,
    cachedPageRender: null,
    metricsFontPromise: null,
    dragSourceId: null,
    isConsolidating: false,
    copyIndexTimer: null,
    zoomRenderTimer: null,
  };

  // Referencias DOM
  const els = {
    launcherScreen: document.getElementById('launcher-screen'),
    workspace: document.getElementById('workspace'),
    mergeWorkspace: document.getElementById('merge-workspace'),
    editorWorkspace: document.getElementById('editor-workspace'),
    foliadorWorkspace: document.getElementById('foliador-workspace'),
    openAnexosBtn: document.getElementById('open-anexos-btn'),
    openUnirBtn: document.getElementById('open-unir-btn'),
    openEditorBtn: document.getElementById('open-editor-btn'),
    openFoliarBtn: document.getElementById('open-foliar-btn'),
    backToHomeBtn: document.getElementById('back-to-home-btn'),
    mergeBackBtn: document.getElementById('merge-back-btn'),
    editorBackBtn: document.getElementById('editor-back-btn'),
    foliarBackBtn: document.getElementById('foliar-back-btn'),

    dropzone: document.getElementById('dropzone'),
    fileInput: document.getElementById('file-input'),
    emptyUploadBtn: document.getElementById('empty-upload-btn'),
    errorBanner: document.getElementById('error-banner'),
    errorText: document.getElementById('error-text'),
    dismissErrorBtn: document.getElementById('dismiss-error-btn'),
    annexCount: document.getElementById('annex-count'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    annexList: document.getElementById('annex-list'),
    listEmpty: document.getElementById('list-empty'),
    activePageDims: document.getElementById('active-page-dims'),

    prefixInput: document.getElementById('prefix-input'),
    seqButtons: Array.from(document.querySelectorAll('.seg-btn[data-seq]')),
    cornerButtons: Array.from(document.querySelectorAll('.corner-btn[data-zone]')),
    dpadButtons: Array.from(document.querySelectorAll('.dpad-btn[data-dir]')),
    marginReadout: document.getElementById('margin-readout'),
    resetMarginBtn: document.getElementById('reset-margin-btn'),
    fontMinusBtn: document.getElementById('font-minus-btn'),
    fontPlusBtn: document.getElementById('font-plus-btn'),
    fontSizeReadout: document.getElementById('font-size-readout'),
    colorInput: document.getElementById('color-input'),
    colorSwatch: document.getElementById('color-swatch'),
    bgEnabledInput: document.getElementById('bg-enabled-input'),

    previewFilename: document.getElementById('preview-filename'),
    previewPageMeta: document.getElementById('preview-page-meta'),
    prevAnnexBtn: document.getElementById('prev-annex-btn'),
    nextAnnexBtn: document.getElementById('next-annex-btn'),
    annexPositionLabel: document.getElementById('annex-position-label'),
    prevPageBtn: document.getElementById('prev-page-btn'),
    nextPageBtn: document.getElementById('next-page-btn'),
    pagePositionLabel: document.getElementById('page-position-label'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    zoomFitBtn: document.getElementById('zoom-fit-btn'),
    zoomInBtn: document.getElementById('zoom-in-btn'),
    previewActiveLabel: document.getElementById('preview-active-label'),

    previewCanvasArea: document.getElementById('preview-canvas-area'),
    previewEmptyState: document.getElementById('preview-empty-state'),
    previewPageFrame: document.getElementById('preview-page-frame'),
    previewCanvas: document.getElementById('preview-canvas'),

    indexSummary: document.getElementById('index-summary'),
    indexTbody: document.getElementById('index-tbody'),
    outputFilenameInput: document.getElementById('output-filename-input'),
    copyIndexBtn: document.getElementById('copy-index-btn'),
    downloadBtn: document.getElementById('download-btn'),
  };

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `ax_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  }

  function showError(message) {
    els.errorText.textContent = message;
    els.errorBanner.hidden = false;
  }

  function clearError() {
    els.errorBanner.hidden = true;
    els.errorText.textContent = '';
  }

  function formatSequence(index, mode) {
    if (mode === 'numeric') {
      return String(index + 1);
    }
    let n = index;
    let result = '';
    while (n >= 0) {
      result = String.fromCharCode(65 + (n % 26)) + result;
      n = Math.floor(n / 26) - 1;
    }
    return result;
  }

  function getAutoLabel(index) {
    return `${state.config.prefix}${formatSequence(index, state.config.sequence)}`;
  }

  function getEffectiveLabel(item, index) {
    if (item.customLabel !== null && item.customLabel.trim() !== '') {
      return item.customLabel;
    }
    return getAutoLabel(index);
  }

  function formatPageRange(start, end) {
    return start === end ? `Pág. ${start}` : `Págs. ${start} - ${end}`;
  }

  function computeIndexRows() {
    let cursor = 1;
    return state.items.map((item, idx) => {
      const startPage = cursor;
      const endPage = cursor + item.pageCount - 1;
      cursor = endPage + 1;
      return {
        item,
        index: idx,
        label: getEffectiveLabel(item, idx),
        startPage,
        endPage,
        rangeText: formatPageRange(startPage, endPage),
      };
    });
  }

  function getTotalPages() {
    return state.items.reduce((sum, item) => sum + item.pageCount, 0);
  }

  function hexToRgbTuple(hex) {
    const clean = String(hex || '#1C1C1E').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [28 / 255, 28 / 255, 30 / 255];
    }
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [r, g, b];
  }

  async function getMetricsFont() {
    if (!state.metricsFontPromise) {
      state.metricsFontPromise = (async () => {
        const doc = await window.PDFLib.PDFDocument.create();
        return doc.embedFont(window.PDFLib.StandardFonts.CourierBold);
      })();
    }
    return state.metricsFontPromise;
  }

  /**
   * Filtra caracteres fuera de WinAnsi (Windows-1252) para evitar errores al
   * incrustar texto con fuentes estándar en pdf-lib y garantizar paridad con la vista previa.
   */
  function sanitizeWinAnsiText(text, font) {
    const raw = String(text ?? '');
    if (!font) return raw;
    try {
      font.encodeText(raw);
      return raw;
    } catch {
      const replacements = {
        '№': 'N.',
        '•': '-',
        '✓': 'v',
      };
      let out = '';
      for (const ch of raw) {
        const mapped = replacements[ch] ?? ch;
        try {
          font.encodeText(mapped);
          out += mapped;
        } catch {
          // Omitir glifos no representables en WinAnsi
        }
      }
      return out;
    }
  }

  /**
   * Calcula la caja visible de la página en coordenadas PDF crudas (sin rotar),
   * intersectando MediaBox y CropBox igual que la especificación PDF y pdf.js.
   */
  function getEffectivePageBox(page) {
    const mb = page.getMediaBox();
    const cb = page.getCropBox();
    const x0 = Math.max(mb.x, cb.x);
    const y0 = Math.max(mb.y, cb.y);
    const x1 = Math.min(mb.x + mb.width, cb.x + cb.width);
    const y1 = Math.min(mb.y + mb.height, cb.y + cb.height);
    if (x1 > x0 && y1 > y0) {
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    return mb;
  }

  function normalizeRotation(angle) {
    const n = Number(angle) || 0;
    return ((n % 360) + 360) % 360;
  }

  /**
   * Convierte un punto (u, v) en coordenadas visuales con origen en la esquina
   * inferior izquierda de la página ya rotada (+u derecha, +v arriba) al sistema
   * crudo de pdf-lib y devuelve el ángulo de rotación de objeto necesario.
   */
  function visualToPdfPoint(u, v, pageBox, rotationDeg) {
    const { x: x0, y: y0, width: W, height: H } = pageBox;
    const rot = normalizeRotation(rotationDeg);
    if (rot === 90) {
      return { x: x0 + W - v, y: y0 + u, rotateDeg: 90 };
    }
    if (rot === 180) {
      return { x: x0 + W - u, y: y0 + H - v, rotateDeg: 180 };
    }
    if (rot === 270) {
      return { x: x0 + v, y: y0 + H - u, rotateDeg: 270 };
    }
    return { x: x0 + u, y: y0 + v, rotateDeg: 0 };
  }

  /**
   * Calcula dimensiones visuales del sello y sus coordenadas (u, v) desde la esquina
   * inferior izquierda visual. Se usa de forma idéntica en Canvas y pdf-lib.
   */
  function computeStampLayout(labelText, pageBox, rotationDeg, config, font) {
    const safeText = sanitizeWinAnsiText(labelText, font);
    const fontSize = clampNumber(config.fontSize, 6, 36, 11);
    const marginX = clampNumber(config.marginX, 0, 450, DEFAULT_MARGIN_PT);
    const marginY = clampNumber(config.marginY, 0, 450, DEFAULT_MARGIN_PT);

    const rot = normalizeRotation(rotationDeg);
    const isQuarterTurn = rot === 90 || rot === 270;
    const visualW = isQuarterTurn ? pageBox.height : pageBox.width;
    const visualH = isQuarterTurn ? pageBox.width : pageBox.height;

    const padX = Math.max(5, Number((fontSize * 0.55).toFixed(2)));
    const padY = Math.max(3.5, Number((fontSize * 0.42).toFixed(2)));

    const textWidth = safeText ? font.widthOfTextAtSize(safeText, fontSize) : 0;
    const capHeight = font.heightAtSize(fontSize, { descender: false });
    const boxW = textWidth + padX * 2;
    const boxH = capHeight + padY * 2;

    let u = marginX;
    let v = visualH - marginY - boxH;

    switch (config.zone) {
      case 'top-left':
        u = marginX;
        v = visualH - marginY - boxH;
        break;
      case 'bottom-right':
        u = visualW - marginX - boxW;
        v = marginY;
        break;
      case 'bottom-left':
        u = marginX;
        v = marginY;
        break;
      case 'top-right':
      default:
        u = visualW - marginX - boxW;
        v = visualH - marginY - boxH;
        break;
    }

    const maxU = Math.max(0, visualW - boxW);
    const maxV = Math.max(0, visualH - boxH);
    u = Math.min(maxU, Math.max(0, u));
    v = Math.min(maxV, Math.max(0, v));

    return {
      safeText,
      fontSize,
      padX,
      padY,
      textWidth,
      capHeight,
      boxW,
      boxH,
      u,
      v,
      textU: u + padX,
      textV: v + padY,
      visualW,
      visualH,
    };
  }

  function drawStampOnCanvas(ctx, scale, dpr, layout, config) {
    if (!layout.safeText) return;

    ctx.save();
    ctx.scale(dpr * scale, dpr * scale);

    const boxTopLeftX = layout.u;
    const boxTopLeftY = layout.visualH - (layout.v + layout.boxH);

    if (config.bgEnabled) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(boxTopLeftX, boxTopLeftY, layout.boxW, layout.boxH);
      ctx.strokeStyle = config.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(boxTopLeftX, boxTopLeftY, layout.boxW, layout.boxH);
    }

    ctx.fillStyle = config.color;
    ctx.font = `700 ${layout.fontSize}px "Courier New", Courier, "Liberation Mono", monospace`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';

    const centerX = layout.u + layout.boxW / 2;
    const baselineY = layout.visualH - layout.textV;
    ctx.fillText(layout.safeText, centerX, baselineY);
    ctx.restore();
  }

  function drawStampOnPdfPage(page, pageBox, rotationDeg, layout, config, font) {
    if (!layout.safeText) return;

    const [r, g, b] = hexToRgbTuple(config.color);
    const pdfColor = window.PDFLib.rgb(r, g, b);

    if (config.bgEnabled) {
      const rectPt = visualToPdfPoint(layout.u, layout.v, pageBox, rotationDeg);
      page.drawRectangle({
        x: rectPt.x,
        y: rectPt.y,
        width: layout.boxW,
        height: layout.boxH,
        color: window.PDFLib.rgb(1, 1, 1),
        borderColor: pdfColor,
        borderWidth: 1,
        rotate: window.PDFLib.degrees(rectPt.rotateDeg),
      });
    }

    const textPt = visualToPdfPoint(layout.textU, layout.textV, pageBox, rotationDeg);
    page.drawText(layout.safeText, {
      x: textPt.x,
      y: textPt.y,
      size: layout.fontSize,
      font,
      color: pdfColor,
      rotate: window.PDFLib.degrees(textPt.rotateDeg),
    });
  }

  async function openPdfJsDocument(pdfBytes) {
    const copy = pdfBytes.slice();
    const useDisableWorker = window.location.protocol === 'file:';
    try {
      return await window.pdfjsLib.getDocument({
        data: copy,
        disableWorker: useDisableWorker,
      }).promise;
    } catch (err) {
      if (!useDisableWorker) {
        return await window.pdfjsLib.getDocument({
          data: pdfBytes.slice(),
          disableWorker: true,
        }).promise;
      }
      throw err;
    }
  }

  function getJpegExifOrientation(bytes) {
    if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        if (offset + 8 > view.byteLength) break;
        const exifHeader = view.getUint32(offset + 2, false);
        if (exifHeader !== 0x45786966) break;
        const tiffStart = offset + 8;
        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const dirStart = tiffStart + ifdOffset;
        if (dirStart + 2 > view.byteLength) break;
        const entries = view.getUint16(dirStart, littleEndian);
        for (let i = 0; i < entries; i += 1) {
          const entryOffset = dirStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          if (view.getUint16(entryOffset, littleEndian) === 0x0112) {
            return view.getUint16(entryOffset + 8, littleEndian);
          }
        }
        break;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        const size = view.getUint16(offset, false);
        offset += size;
      }
    }
    return 1;
  }

  async function normalizeImageToCanvasBytes(file, mimeType) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();

    const outType = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, 0.92));
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      type: outType,
    };
  }

  async function convertImageFileToPdfBytes(file) {
    const rawBuffer = new Uint8Array(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    const isPng = file.type === 'image/png' || lowerName.endsWith('.png');
    const mimeType = isPng ? 'image/png' : 'image/jpeg';

    const doc = await window.PDFLib.PDFDocument.create();
    let embeddedImage = null;

    const needsExifFix = !isPng && getJpegExifOrientation(rawBuffer) !== 1;
    if (!needsExifFix) {
      try {
        embeddedImage = isPng ? await doc.embedPng(rawBuffer) : await doc.embedJpg(rawBuffer);
      } catch {
        embeddedImage = null;
      }
    }

    if (!embeddedImage) {
      const normalized = await normalizeImageToCanvasBytes(file, mimeType);
      embeddedImage =
        normalized.type === 'image/png'
          ? await doc.embedPng(normalized.bytes)
          : await doc.embedJpg(normalized.bytes);
    }

    const scale = Math.min(A4_WIDTH_PT / embeddedImage.width, A4_HEIGHT_PT / embeddedImage.height);
    const pageW = Math.max(72, Number((embeddedImage.width * scale).toFixed(2)));
    const pageH = Math.max(72, Number((embeddedImage.height * scale).toFixed(2)));

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });

    return await doc.save();
  }

  async function parseAnnexFile(file) {
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type === 'image/jpeg' ||
      file.type === 'image/png' ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png');

    if (!isPdf && !isImage) {
      throw new Error(`Formato no compatible en "${file.name}". Usa archivos PDF, JPG o PNG.`);
    }

    const pdfBytes = isImage
      ? await convertImageFileToPdfBytes(file)
      : new Uint8Array(await file.arrayBuffer());

    let pdfDoc;
    try {
      pdfDoc = await window.PDFLib.PDFDocument.load(pdfBytes);
    } catch {
      throw new Error(
        `No se pudo leer "${file.name}". Verifica que no esté dañado ni protegido con contraseña.`
      );
    }

    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      throw new Error(`"${file.name}" no contiene páginas.`);
    }

    const firstPage = pdfDoc.getPage(0);
    const firstPageMeta = {
      box: getEffectivePageBox(firstPage),
      rotation: normalizeRotation(firstPage.getRotation().angle),
    };

    const pdfJsDoc = await openPdfJsDocument(pdfBytes);

    return {
      id: generateId(),
      name: file.name,
      pageCount,
      pdfBytes,
      pdfJsDoc,
      customLabel: null,
      firstPageMeta,
    };
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    clearError();
    const errors = [];
    const addedItems = [];

    for (const file of files) {
      try {
        const parsed = await parseAnnexFile(file);
        addedItems.push(parsed);
      } catch (err) {
        errors.push(err.message || `Error al procesar "${file.name}".`);
      }
    }

    if (addedItems.length > 0) {
      const hadItems = state.items.length > 0;
      state.items.push(...addedItems);
      if (!hadItems) {
        state.activeId = addedItems[0].id;
        state.currentPage = 1;
        state.zoomMode = 'fit';
      }
      renderAll();
    }

    if (errors.length > 0) {
      showError(errors.join(' '));
    }
  }

  function getActiveIndex() {
    if (!state.activeId) return -1;
    return state.items.findIndex((item) => item.id === state.activeId);
  }

  function getActiveItem() {
    const idx = getActiveIndex();
    return idx >= 0 ? state.items[idx] : null;
  }

  function selectAnnex(id) {
    const target = state.items.find((item) => item.id === id);
    if (!target) return;
    state.activeId = target.id;
    state.currentPage = 1;
    state.cachedPageRender = null;
    renderAll();
  }

  function moveAnnex(index, delta) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= state.items.length) return;
    const [moved] = state.items.splice(index, 1);
    state.items.splice(targetIndex, 0, moved);
    renderAll();
  }

  function reorderAnnexById(sourceId, targetId, insertAfter) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIdx = state.items.findIndex((item) => item.id === sourceId);
    if (fromIdx < 0) return;
    const [moved] = state.items.splice(fromIdx, 1);
    let toIdx = state.items.findIndex((item) => item.id === targetId);
    if (toIdx < 0) {
      state.items.push(moved);
    } else {
      if (insertAfter) toIdx += 1;
      state.items.splice(toIdx, 0, moved);
    }
    renderAll();
  }

  function removeAnnex(id) {
    const idx = state.items.findIndex((item) => item.id === id);
    if (idx < 0) return;
    const [removed] = state.items.splice(idx, 1);
    if (removed.pdfJsDoc && typeof removed.pdfJsDoc.destroy === 'function') {
      removed.pdfJsDoc.destroy();
    }
    if (state.activeId === id) {
      const nextItem = state.items[idx] || state.items[idx - 1] || null;
      state.activeId = nextItem ? nextItem.id : null;
      state.currentPage = 1;
      state.cachedPageRender = null;
    }
    renderAll();
  }

  function clearAllAnnexes() {
    for (const item of state.items) {
      if (item.pdfJsDoc && typeof item.pdfJsDoc.destroy === 'function') {
        item.pdfJsDoc.destroy();
      }
    }
    state.items = [];
    state.activeId = null;
    state.currentPage = 1;
    state.cachedPageRender = null;
    clearError();
    renderAll();
  }

  function createIconSvg(paths) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'icon-14');
    svg.setAttribute('viewBox', '0 0 14 14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '1.5');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p);
    }
    return svg;
  }

  function renderAnnexList() {
    els.annexCount.textContent = String(state.items.length);
    els.clearAllBtn.hidden = state.items.length === 0;
    els.annexList.innerHTML = '';

    if (state.items.length === 0) {
      els.annexList.appendChild(els.listEmpty);
      return;
    }

    const total = state.items.length;

    state.items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = `annex-item${item.id === state.activeId ? ' is-active' : ''}`;
      li.dataset.id = item.id;
      li.draggable = true;

      li.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        if (state.activeId !== item.id) {
          selectAnnex(item.id);
        }
      });

      li.addEventListener('dragstart', (e) => {
        if (e.target.closest('input, button')) {
          e.preventDefault();
          return;
        }
        state.dragSourceId = item.id;
        li.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.id);
        }
      });

      li.addEventListener('dragend', () => {
        state.dragSourceId = null;
        li.classList.remove('is-dragging');
        els.annexList
          .querySelectorAll('.is-drop-before, .is-drop-after')
          .forEach((el) => el.classList.remove('is-drop-before', 'is-drop-after'));
      });

      li.addEventListener('dragover', (e) => {
        if (!state.dragSourceId || state.dragSourceId === item.id) return;
        e.preventDefault();
        const rect = li.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        li.classList.toggle('is-drop-after', after);
        li.classList.toggle('is-drop-before', !after);
      });

      li.addEventListener('dragleave', () => {
        li.classList.remove('is-drop-before', 'is-drop-after');
      });

      li.addEventListener('drop', (e) => {
        if (!state.dragSourceId || state.dragSourceId === item.id) return;
        e.preventDefault();
        const rect = li.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        li.classList.remove('is-drop-before', 'is-drop-after');
        reorderAnnexById(state.dragSourceId, item.id, after);
      });

      const info = document.createElement('div');
      info.className = 'annex-info';

      const topRow = document.createElement('div');
      topRow.className = 'annex-top-row';

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = `annex-label-input${item.customLabel !== null ? ' is-overridden' : ''}`;
      labelInput.value = getEffectiveLabel(item, index);
      labelInput.setAttribute('aria-label', `Rótulo para ${item.name}`);
      labelInput.title = 'Haz clic para sobrescribir manualmente este rótulo';
      labelInput.spellcheck = false;

      labelInput.addEventListener('focus', () => {
        if (state.activeId !== item.id) {
          selectAnnex(item.id);
        }
      });

      topRow.appendChild(labelInput);

      const pageMeta = document.createElement('span');
      pageMeta.className = 'annex-pages-meta';
      pageMeta.textContent = item.pageCount === 1 ? '1 pág.' : `${item.pageCount} págs.`;
      topRow.appendChild(pageMeta);

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'annex-reset-btn';
      resetBtn.textContent = 'Auto';
      resetBtn.title = 'Restablecer rótulo automático';
      resetBtn.hidden = item.customLabel === null;
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        item.customLabel = null;
        renderAll();
      });
      topRow.appendChild(resetBtn);

      labelInput.addEventListener('input', () => {
        const autoLabel = getAutoLabel(state.items.indexOf(item));
        const val = labelInput.value;
        item.customLabel = val === autoLabel || val === '' ? null : val;
        labelInput.classList.toggle('is-overridden', item.customLabel !== null);
        resetBtn.hidden = item.customLabel === null;
        renderIndexTable();
        updateToolbarInfo();
        redrawPreviewStampOnly();
      });

      labelInput.addEventListener('blur', () => {
        const currentIdx = state.items.indexOf(item);
        if (currentIdx < 0) return;
        if (item.customLabel === null || item.customLabel.trim() === '') {
          item.customLabel = null;
          labelInput.value = getAutoLabel(currentIdx);
          labelInput.classList.remove('is-overridden');
          resetBtn.hidden = true;
          renderIndexTable();
          updateToolbarInfo();
          redrawPreviewStampOnly();
        }
      });

      const fileNameEl = document.createElement('p');
      fileNameEl.className = 'annex-filename';
      fileNameEl.textContent = item.name;
      fileNameEl.title = item.name;

      info.appendChild(topRow);
      info.appendChild(fileNameEl);

      const actions = document.createElement('div');
      actions.className = 'annex-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = 'Subir';
      upBtn.setAttribute('aria-label', `Subir ${item.name}`);
      upBtn.disabled = index === 0;
      upBtn.appendChild(createIconSvg(['M7 11V3M7 3L3.75 6.25M7 3L10.25 6.25']));
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveAnnex(index, -1);
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.title = 'Bajar';
      downBtn.setAttribute('aria-label', `Bajar ${item.name}`);
      downBtn.disabled = index === total - 1;
      downBtn.appendChild(createIconSvg(['M7 3V11M7 11L3.75 7.75M7 11L10.25 7.75']));
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveAnnex(index, 1);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn is-danger';
      delBtn.title = 'Eliminar';
      delBtn.setAttribute('aria-label', `Eliminar ${item.name}`);
      delBtn.appendChild(createIconSvg(['M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5']));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeAnnex(item.id);
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(delBtn);

      li.appendChild(info);
      li.appendChild(actions);
      els.annexList.appendChild(li);
    });
  }

  function renderIndexTable() {
    const rows = computeIndexRows();
    const totalPages = getTotalPages();
    const annexWord = rows.length === 1 ? 'anexo' : 'anexos';
    const pageWord = totalPages === 1 ? 'página total' : 'páginas totales';
    els.indexSummary.textContent = `${rows.length} ${annexWord} · ${totalPages} ${pageWord}`;

    els.copyIndexBtn.disabled = rows.length === 0;
    els.downloadBtn.disabled = rows.length === 0 || state.isConsolidating;

    els.indexTbody.innerHTML = '';

    if (rows.length === 0) {
      const tr = document.createElement('tr');
      tr.className = 'index-empty-row';
      const td = document.createElement('td');
      td.colSpan = 3;
      td.textContent = 'Agrega anexos para calcular los rangos de páginas.';
      tr.appendChild(td);
      els.indexTbody.appendChild(tr);
      return;
    }

    for (const row of rows) {
      const tr = document.createElement('tr');
      tr.className = `index-row${row.item.id === state.activeId ? ' is-active' : ''}`;
      tr.addEventListener('click', () => selectAnnex(row.item.id));

      const tdLabel = document.createElement('td');
      tdLabel.textContent = row.label;
      tdLabel.title = row.label;

      const tdDoc = document.createElement('td');
      tdDoc.className = 'cell-doc';
      tdDoc.textContent = row.item.name;
      tdDoc.title = row.item.name;

      const tdPages = document.createElement('td');
      tdPages.className = 'cell-pages';
      tdPages.textContent = row.rangeText;

      tr.appendChild(tdLabel);
      tr.appendChild(tdDoc);
      tr.appendChild(tdPages);
      els.indexTbody.appendChild(tr);
    }
  }

  function updateToolbarInfo() {
    const activeIdx = getActiveIndex();
    const activeItem = activeIdx >= 0 ? state.items[activeIdx] : null;
    const total = state.items.length;

    if (!activeItem) {
      els.previewFilename.textContent = 'Ningún archivo seleccionado';
      els.previewPageMeta.hidden = true;
      els.previewPageMeta.textContent = '';
      els.annexPositionLabel.textContent = '0 / 0';
      els.pagePositionLabel.textContent = 'Pág. —';
      els.previewActiveLabel.textContent = '—';
      els.activePageDims.textContent = '—';
      els.prevAnnexBtn.disabled = true;
      els.nextAnnexBtn.disabled = true;
      els.prevPageBtn.disabled = true;
      els.nextPageBtn.disabled = true;
      els.zoomOutBtn.disabled = true;
      els.zoomFitBtn.disabled = true;
      els.zoomFitBtn.textContent = 'Ajustar';
      els.zoomInBtn.disabled = true;
      return;
    }

    const label = getEffectiveLabel(activeItem, activeIdx);
    els.previewFilename.textContent = activeItem.name;
    els.previewFilename.title = activeItem.name;

    if (state.currentPage === 1) {
      els.previewPageMeta.hidden = true;
      els.previewPageMeta.textContent = '';
    } else {
      els.previewPageMeta.hidden = false;
      els.previewPageMeta.textContent = 'Sin rótulo';
    }

    els.annexPositionLabel.textContent = `${activeIdx + 1} / ${total}`;
    els.pagePositionLabel.textContent = `Pág. ${state.currentPage} / ${activeItem.pageCount}`;
    els.previewActiveLabel.textContent = label;

    const { box, rotation } = activeItem.firstPageMeta;
    const rot = normalizeRotation(rotation);
    const visW = Math.round(rot === 90 || rot === 270 ? box.height : box.width);
    const visH = Math.round(rot === 90 || rot === 270 ? box.width : box.height);
    els.activePageDims.textContent =
      rot !== 0 ? `${visW}×${visH} pt (${rot}°)` : `${visW}×${visH} pt`;

    els.prevAnnexBtn.disabled = activeIdx <= 0;
    els.nextAnnexBtn.disabled = activeIdx >= total - 1;
    els.prevPageBtn.disabled = state.currentPage <= 1;
    els.nextPageBtn.disabled = state.currentPage >= activeItem.pageCount;
    els.zoomOutBtn.disabled = false;
    els.zoomFitBtn.disabled = false;
    els.zoomInBtn.disabled = false;
    syncAnexosZoomLabel();
  }

  function syncAnexosZoomLabel() {
    if (!getActiveItem()) {
      els.zoomFitBtn.textContent = 'Ajustar';
      return;
    }
    const pct = Math.round((state.zoomScale || 1) * 100);
    els.zoomFitBtn.textContent = state.zoomMode === 'fit' ? `Ajustar (${pct}%)` : `${pct}%`;
  }

  async function renderPreview() {
    const activeIdx = getActiveIndex();
    const activeItem = activeIdx >= 0 ? state.items[activeIdx] : null;

    if (!activeItem) {
      els.previewCanvasArea.classList.add('is-empty');
      els.previewEmptyState.hidden = false;
      els.previewPageFrame.hidden = true;
      return;
    }

    els.previewCanvasArea.classList.remove('is-empty');
    els.previewEmptyState.hidden = true;
    els.previewPageFrame.hidden = false;

    const mySeq = ++state.renderSeq;
    const pageNum = Math.min(Math.max(1, state.currentPage), activeItem.pageCount);
    state.currentPage = pageNum;

    const page = await activeItem.pdfJsDoc.getPage(pageNum);
    if (mySeq !== state.renderSeq) return;

    const unscaledViewport = page.getViewport({ scale: 1 });
    const visualW = unscaledViewport.width;
    const visualH = unscaledViewport.height;

    let cssScale = state.zoomScale;
    if (state.zoomMode === 'fit') {
      const availW = Math.max(240, els.previewCanvasArea.clientWidth - 54);
      const availH = Math.max(240, els.previewCanvasArea.clientHeight - 54);
      cssScale = Math.min(availW / visualW, availH / visualH, 2.0);
      state.zoomScale = cssScale;
    }
    syncAnexosZoomLabel();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderKey = `${activeItem.id}|${pageNum}|${cssScale.toFixed(4)}|${dpr}`;

    if (!state.cachedPageRender || state.cachedPageRender.key !== renderKey) {
      const viewport = page.getViewport({ scale: cssScale });
      const offscreen = document.createElement('canvas');
      offscreen.width = Math.max(1, Math.round(viewport.width * dpr));
      offscreen.height = Math.max(1, Math.round(viewport.height * dpr));

      const offCtx = offscreen.getContext('2d');
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      await page.render({
        canvasContext: offCtx,
        viewport,
      }).promise;

      if (mySeq !== state.renderSeq) return;

      state.cachedPageRender = {
        key: renderKey,
        canvas: offscreen,
        widthCss: viewport.width,
        heightCss: viewport.height,
        pixelWidth: offscreen.width,
        pixelHeight: offscreen.height,
        visualW,
        visualH,
        scale: cssScale,
        dpr,
      };
    }

    await compositePreviewCanvas();
  }

  async function compositePreviewCanvas() {
    const activeIdx = getActiveIndex();
    const activeItem = activeIdx >= 0 ? state.items[activeIdx] : null;
    const cached = state.cachedPageRender;
    if (!activeItem || !cached) return;

    const canvas = els.previewCanvas;
    canvas.width = cached.pixelWidth;
    canvas.height = cached.pixelHeight;
    canvas.style.width = `${cached.widthCss}px`;
    canvas.style.height = `${cached.heightCss}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(cached.canvas, 0, 0);

    if (state.currentPage === 1) {
      const font = await getMetricsFont();
      const label = getEffectiveLabel(activeItem, activeIdx);
      const layout = computeStampLayout(
        label,
        activeItem.firstPageMeta.box,
        activeItem.firstPageMeta.rotation,
        state.config,
        font
      );
      drawStampOnCanvas(ctx, cached.scale, cached.dpr, layout, state.config);
    }
  }

  function redrawPreviewStampOnly() {
    if (state.cachedPageRender && state.currentPage === 1) {
      compositePreviewCanvas();
    }
  }

  function syncSettingsUI() {
    els.seqButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.seq === state.config.sequence);
    });
    els.cornerButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.zone === state.config.zone);
    });

    const mx = Math.round(state.config.marginX);
    const my = Math.round(state.config.marginY);
    els.marginReadout.textContent = `${mx} · ${my}`;
    els.resetMarginBtn.hidden = mx === DEFAULT_MARGIN_PT && my === DEFAULT_MARGIN_PT;

    els.fontSizeReadout.textContent = `${state.config.fontSize} pt`;
    els.fontMinusBtn.disabled = state.config.fontSize <= 6;
    els.fontPlusBtn.disabled = state.config.fontSize >= 36;

    els.colorSwatch.style.backgroundColor = state.config.color;
  }

  function getActiveMaxMargins() {
    const activeItem = getActiveItem();
    if (!activeItem) return { maxX: 400, maxY: 400 };
    const { box, rotation } = activeItem.firstPageMeta;
    const rot = normalizeRotation(rotation);
    const visW = rot === 90 || rot === 270 ? box.height : box.width;
    const visH = rot === 90 || rot === 270 ? box.width : box.height;
    return {
      maxX: Math.max(0, Math.floor(visW - 40)),
      maxY: Math.max(0, Math.floor(visH - 20)),
    };
  }

  function nudgeMargin(dir, step = MARGIN_STEP_PT) {
    const isRight = state.config.zone.endsWith('right');
    const isTop = state.config.zone.startsWith('top');
    const { maxX, maxY } = getActiveMaxMargins();

    let nextX = state.config.marginX;
    let nextY = state.config.marginY;

    if (dir === 'up') nextY += isTop ? -step : step;
    if (dir === 'down') nextY += isTop ? step : -step;
    if (dir === 'left') nextX += isRight ? step : -step;
    if (dir === 'right') nextX += isRight ? -step : step;

    state.config.marginX = clampNumber(nextX, 0, maxX, DEFAULT_MARGIN_PT);
    state.config.marginY = clampNumber(nextY, 0, maxY, DEFAULT_MARGIN_PT);

    syncSettingsUI();
    redrawPreviewStampOnly();
  }

  function renderAll() {
    renderAnnexList();
    renderIndexTable();
    updateToolbarInfo();
    syncSettingsUI();
    renderPreview();
  }

  async function copyIndexToClipboard() {
    const rows = computeIndexRows();
    if (!rows.length) return;

    const text = rows
      .map((row) => `${row.label} — ${row.item.name} (${row.rangeText})`)
      .join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }

    window.clearTimeout(state.copyIndexTimer);
    els.copyIndexBtn.textContent = 'Índice copiado';
    state.copyIndexTimer = window.setTimeout(() => {
      state.copyIndexTimer = null;
      els.copyIndexBtn.textContent = 'Copiar índice';
    }, 1800);
  }

  async function buildConsolidatedPdfBytes() {
    const mergedDoc = await window.PDFLib.PDFDocument.create();
    const courierBold = await mergedDoc.embedFont(window.PDFLib.StandardFonts.CourierBold);

    for (let idx = 0; idx < state.items.length; idx += 1) {
      const item = state.items[idx];
      const srcDoc = await window.PDFLib.PDFDocument.load(item.pdfBytes);
      const copiedPages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());

      copiedPages.forEach((page, pageOffset) => {
        mergedDoc.addPage(page);
        if (pageOffset === 0) {
          const label = getEffectiveLabel(item, idx);
          const pageBox = getEffectivePageBox(page);
          const rotation = normalizeRotation(page.getRotation().angle);
          const layout = computeStampLayout(label, pageBox, rotation, state.config, courierBold);
          drawStampOnPdfPage(page, pageBox, rotation, layout, state.config, courierBold);
        }
      });
    }

    return await mergedDoc.save();
  }

  async function downloadConsolidatedPdf() {
    if (!state.items.length || state.isConsolidating) return;

    clearError();
    state.isConsolidating = true;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = 'Generando PDF...';

    try {
      await new Promise((r) => window.requestAnimationFrame(r));
      const pdfBytes = await buildConsolidatedPdfBytes();
      const raw = (els.outputFilenameInput.value || '').trim() || 'Anexos_Consolidado.pdf';
      const stem = raw.replace(/\.pdf$/i, '').trim() || 'Anexos_Consolidado';
      const filename = `${stem}.pdf`;

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      showError(`No se pudo generar el PDF consolidado: ${err.message || 'error inesperado.'}`);
    } finally {
      state.isConsolidating = false;
      els.downloadBtn.textContent = 'Descargar consolidado';
      els.downloadBtn.disabled = state.items.length === 0;
    }
  }

  function setupFileDrop(element) {
    element.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      element.classList.add('is-dragover');
    });

    element.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && element.contains(e.relatedTarget)) return;
      element.classList.remove('is-dragover');
    });

    element.addEventListener('drop', (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      element.classList.remove('is-dragover');
      handleFiles(e.dataTransfer.files);
    });
  }

  function bindDpadButton(btn) {
    const dir = btn.dataset.dir;
    let holdTimer = null;
    let repeatTimer = null;

    const clearTimers = () => {
      if (holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (repeatTimer) {
        window.clearInterval(repeatTimer);
        repeatTimer = null;
      }
    };

    btn.addEventListener('click', (e) => {
      const step = e.shiftKey ? MARGIN_STEP_PT * 2 : MARGIN_STEP_PT;
      nudgeMargin(dir, step);
    });

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      clearTimers();
      holdTimer = window.setTimeout(() => {
        repeatTimer = window.setInterval(() => nudgeMargin(dir, MARGIN_STEP_PT), 75);
      }, 360);
    });

    ['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => {
      btn.addEventListener(evt, clearTimers);
    });
  }

  function showScreen(screenName, updateHistory = true) {
    const isAnexos = screenName === 'anexos';
    const isUnir = screenName === 'unir';
    const isEditor = screenName === 'editor';
    const isFoliar = screenName === 'foliar';
    const isHome = !isAnexos && !isUnir && !isEditor && !isFoliar;

    els.launcherScreen.hidden = !isHome;
    els.workspace.hidden = !isAnexos;
    if (els.mergeWorkspace) {
      els.mergeWorkspace.hidden = !isUnir;
    }
    if (els.editorWorkspace) {
      els.editorWorkspace.hidden = !isEditor;
    }
    if (els.foliadorWorkspace) {
      els.foliadorWorkspace.hidden = !isFoliar;
    }

    if (updateHistory) {
      let targetUrl = window.location.pathname + window.location.search;
      if (isAnexos) targetUrl = '#anexos';
      else if (isUnir) targetUrl = '#unir';
      else if (isEditor) targetUrl = '#editar';
      else if (isFoliar) targetUrl = '#foliar';

      if (window.history && typeof window.history.pushState === 'function') {
        window.history.pushState({ screen: screenName }, '', targetUrl);
      } else {
        window.location.hash = isAnexos
          ? '#anexos'
          : isUnir
            ? '#unir'
            : isEditor
              ? '#editar'
              : isFoliar
                ? '#foliar'
                : '';
      }
    }

    if (isAnexos && getActiveItem()) {
      window.requestAnimationFrame(() => {
        state.cachedPageRender = null;
        renderPreview();
      });
    }
    if (isEditor && window.__EditorPdfApp && typeof window.__EditorPdfApp.onEnterScreen === 'function') {
      window.requestAnimationFrame(() => window.__EditorPdfApp.onEnterScreen());
    }
    if (isFoliar && window.__FoliadorPdfApp && typeof window.__FoliadorPdfApp.onEnterScreen === 'function') {
      window.requestAnimationFrame(() => window.__FoliadorPdfApp.onEnterScreen());
    }
  }

  function getScreenFromHash() {
    if (window.location.hash === '#anexos') return 'anexos';
    if (window.location.hash === '#unir') return 'unir';
    if (window.location.hash === '#editar') return 'editor';
    if (window.location.hash === '#foliar') return 'foliar';
    return 'home';
  }

  function bindEvents() {
    els.openAnexosBtn.addEventListener('click', () => showScreen('anexos', true));
    if (els.openUnirBtn) {
      els.openUnirBtn.addEventListener('click', () => showScreen('unir', true));
    }
    if (els.openEditorBtn) {
      els.openEditorBtn.addEventListener('click', () => showScreen('editor', true));
    }
    if (els.openFoliarBtn) {
      els.openFoliarBtn.addEventListener('click', () => showScreen('foliar', true));
    }
    els.backToHomeBtn.addEventListener('click', () => showScreen('home', true));
    if (els.mergeBackBtn) {
      els.mergeBackBtn.addEventListener('click', () => showScreen('home', true));
    }
    if (els.editorBackBtn) {
      els.editorBackBtn.addEventListener('click', () => {
        if (window.__EditorPdfApp && !window.__EditorPdfApp.confirmLeaveIfDirty()) return;
        showScreen('home', true);
      });
    }
    if (els.foliarBackBtn) {
      els.foliarBackBtn.addEventListener('click', () => showScreen('home', true));
    }

    window.addEventListener('popstate', () => {
      const nextScreen = getScreenFromHash();
      const editorVisible = els.editorWorkspace && !els.editorWorkspace.hidden;
      if (editorVisible && nextScreen !== 'editor' && window.__EditorPdfApp && !window.__EditorPdfApp.confirmLeaveIfDirty()) {
        if (window.history && typeof window.history.pushState === 'function') {
          window.history.pushState({ screen: 'editor' }, '', '#editar');
        }
        return;
      }
      showScreen(nextScreen, false);
    });

    const polaroids = [
      els.openAnexosBtn,
      els.openUnirBtn,
      els.openEditorBtn,
      els.openFoliarBtn,
    ].filter(Boolean);
    const clearPolaroidDrag = () => polaroids.forEach((p) => p.classList.remove('is-dragover'));

    els.launcherScreen.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      clearPolaroidDrag();
      const card = e.target.closest('button.polaroid-card');
      if (card) card.classList.add('is-dragover');
    });

    els.launcherScreen.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && els.launcherScreen.contains(e.relatedTarget)) return;
      clearPolaroidDrag();
    });

    els.launcherScreen.addEventListener('drop', (e) => {
      clearPolaroidDrag();
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      if (e.target.closest('#savialex-ext-link')) return;
      const files = e.dataTransfer.files;
      if (e.target.closest('#open-unir-btn')) {
        showScreen('unir', true);
        window.__MergePdfApp?.handleMergeFiles?.(files);
        return;
      }
      if (e.target.closest('#open-editor-btn')) {
        showScreen('editor', true);
        window.__EditorPdfApp?.importFiles?.(files);
        return;
      }
      if (e.target.closest('#open-foliar-btn')) {
        showScreen('foliar', true);
        window.__FoliadorPdfApp?.handleFoliarFiles?.(files);
        return;
      }
      showScreen('anexos', true);
      handleFiles(files);
    });

    els.fileInput.addEventListener('change', (e) => {
      handleFiles(e.target.files);
      e.target.value = '';
    });

    els.emptyUploadBtn.addEventListener('click', () => els.fileInput.click());
    els.dismissErrorBtn.addEventListener('click', clearError);
    els.clearAllBtn.addEventListener('click', clearAllAnnexes);

    setupFileDrop(els.dropzone);
    setupFileDrop(els.previewCanvasArea);

    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('drop', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });

    els.prefixInput.addEventListener('input', () => {
      state.config.prefix = els.prefixInput.value;
      renderAnnexList();
      renderIndexTable();
      updateToolbarInfo();
      redrawPreviewStampOnly();
    });

    els.seqButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.config.sequence = btn.dataset.seq;
        syncSettingsUI();
        renderAnnexList();
        renderIndexTable();
        updateToolbarInfo();
        redrawPreviewStampOnly();
      });
    });

    els.cornerButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.config.zone = btn.dataset.zone;
        syncSettingsUI();
        redrawPreviewStampOnly();
      });
    });

    els.dpadButtons.forEach(bindDpadButton);

    els.resetMarginBtn.addEventListener('click', () => {
      state.config.marginX = DEFAULT_MARGIN_PT;
      state.config.marginY = DEFAULT_MARGIN_PT;
      syncSettingsUI();
      redrawPreviewStampOnly();
    });

    els.fontMinusBtn.addEventListener('click', () => {
      state.config.fontSize = clampNumber(state.config.fontSize - 1, 6, 36, 11);
      syncSettingsUI();
      redrawPreviewStampOnly();
    });

    els.fontPlusBtn.addEventListener('click', () => {
      state.config.fontSize = clampNumber(state.config.fontSize + 1, 6, 36, 11);
      syncSettingsUI();
      redrawPreviewStampOnly();
    });

    els.colorInput.addEventListener('input', () => {
      state.config.color = els.colorInput.value || '#1C1C1E';
      syncSettingsUI();
      redrawPreviewStampOnly();
    });

    els.bgEnabledInput.addEventListener('change', () => {
      state.config.bgEnabled = els.bgEnabledInput.checked;
      redrawPreviewStampOnly();
    });

    els.prevAnnexBtn.addEventListener('click', () => {
      const idx = getActiveIndex();
      if (idx > 0) selectAnnex(state.items[idx - 1].id);
    });

    els.nextAnnexBtn.addEventListener('click', () => {
      const idx = getActiveIndex();
      if (idx >= 0 && idx < state.items.length - 1) selectAnnex(state.items[idx + 1].id);
    });

    els.prevPageBtn.addEventListener('click', () => {
      if (state.currentPage > 1) {
        state.currentPage -= 1;
        state.cachedPageRender = null;
        updateToolbarInfo();
        renderPreview();
      }
    });

    els.nextPageBtn.addEventListener('click', () => {
      const item = getActiveItem();
      if (item && state.currentPage < item.pageCount) {
        state.currentPage += 1;
        state.cachedPageRender = null;
        updateToolbarInfo();
        renderPreview();
      }
    });

    els.zoomOutBtn.addEventListener('click', () => {
      if (!getActiveItem()) return;
      state.zoomMode = 'manual';
      state.zoomScale = Math.max(0.25, Number((state.zoomScale / 1.2).toFixed(3)));
      state.cachedPageRender = null;
      renderPreview();
    });

    els.zoomInBtn.addEventListener('click', () => {
      if (!getActiveItem()) return;
      state.zoomMode = 'manual';
      state.zoomScale = Math.min(3.0, Number((state.zoomScale * 1.2).toFixed(3)));
      state.cachedPageRender = null;
      renderPreview();
    });

    els.zoomFitBtn.addEventListener('click', () => {
      if (!getActiveItem()) return;
      state.zoomMode = 'fit';
      state.cachedPageRender = null;
      renderPreview();
    });

    els.previewCanvasArea.addEventListener(
      'wheel',
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || !getActiveItem()) return;
        e.preventDefault();
        const delta = Math.max(-180, Math.min(180, e.deltaY));
        const factor = Math.exp(-delta * 0.0026);
        const nextScale = Math.max(0.25, Math.min(3.0, Number((state.zoomScale * factor).toFixed(4))));
        state.zoomMode = 'manual';
        state.zoomScale = nextScale;
        syncAnexosZoomLabel();
        if (state.cachedPageRender) {
          const wCss = state.cachedPageRender.visualW * nextScale;
          const hCss = state.cachedPageRender.visualH * nextScale;
          els.previewCanvas.style.width = `${wCss}px`;
          els.previewCanvas.style.height = `${hCss}px`;
        }
        window.clearTimeout(state.zoomRenderTimer);
        state.zoomRenderTimer = window.setTimeout(() => {
          state.zoomRenderTimer = null;
          state.cachedPageRender = null;
          renderPreview();
        }, 95);
      },
      { passive: false }
    );

    els.copyIndexBtn.addEventListener('click', copyIndexToClipboard);
    els.downloadBtn.addEventListener('click', downloadConsolidatedPdf);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (state.zoomMode !== 'fit' || !getActiveItem()) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        state.cachedPageRender = null;
        renderPreview();
      }, 120);
    });
  }

  // Utilidades compartidas entre módulos (Anexos PDF, Unir PDF y Editar PDF)
  window.__PdfShared = {
    A4_WIDTH_PT,
    A4_HEIGHT_PT,
    generateId,
    clampNumber,
    formatPageRange,
    hexToRgbTuple,
    sanitizeWinAnsiText,
    getEffectivePageBox,
    normalizeRotation,
    visualToPdfPoint,
    openPdfJsDocument,
    convertImageFileToPdfBytes,
  };

  // Exponer utilidades para pruebas automatizadas
  window.__AnexoPdfApp = {
    computeStampLayout,
    visualToPdfPoint,
    getEffectivePageBox,
    normalizeRotation,
    buildConsolidatedPdfBytes,
    computeIndexRows,
    nudgeMargin,
    getState: () => state,
  };

  state.config.prefix = els.prefixInput.value;
  state.config.color = els.colorInput.value || '#1C1C1E';
  state.config.bgEnabled = els.bgEnabledInput.checked;
  syncSettingsUI();
  bindEvents();
  renderAll();
  showScreen(getScreenFromHash(), false);
})();
