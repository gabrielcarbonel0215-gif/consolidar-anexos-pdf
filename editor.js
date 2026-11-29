(() => {
  'use strict';

  const shared = window.__PdfShared;
  const fontEngine = window.__PdfFontEngine;
  if (!shared || !fontEngine) return;

  const STROKE_PRESETS = [
    '#1C1C1E',
    '#2563EB',
    '#DC2626',
    '#16A34A',
    '#D97706',
    '#FACC15',
  ];

  const SIGN_FONT_STYLES = {
    elegant: 'italic 42px Georgia, "Times New Roman", serif',
    classic: '600 italic 38px "Times New Roman", Times, serif',
    modern: '600 36px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '600 32px "Courier New", Courier, monospace',
  };

  const MAX_SAMPLE_CACHE = 6;
  const MAX_THUMB_CACHE = 60;

  const editorState = {
    sources: new Map(), // sourceId -> { id, name, pdfBytes, pdfJsDoc }
    pages: [], // { id, type: 'pdf'|'blank', sourceId, srcPageIndex, baseBox, baseRotation, extraRotation, items }
    activePageId: null,
    selectedItemId: null,
    activeTool: 'select', // 'select'|'edit-text'|'text'|'sign'|'image'|'whiteout'|'annotate'|'shape'|'link'
    toolDefaults: {
      fontFamily: 'liberation-sans',
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      align: 'left',
      letterSpacing: 0,
      lineHeightMult: 1.25,
      fontSize: 12,
      textColor: '#1C1C1E',
      opaqueBg: false,
      bgMode: 'none',
      bgColor: '#FFFFFF',
      annotateMode: 'highlight', // 'highlight'|'underline'|'strike'|'ink'|'ink-highlight'
      annotateColor: '#FACC15',
      inkColor: '#1C1C1E',
      inkWidth: 2.5,
      shapeMode: 'rect', // 'rect'|'ellipse'|'line'|'arrow'|'check'|'cross'
      shapeColor: '#DC2626',
      shapeFillColor: '#FFFFFF',
      shapeFillEnabled: false,
      shapeWidth: 2,
      opacity: 1,
      linkType: 'url',
      linkTarget: 'https://ejemplo.com',
    },
    savedSignatures: [], // { id, dataUrl, width, height }
    pendingSignatureId: null,
    pendingStampData: null,
    zoomMode: 'fit',
    zoomScale: 1,
    cachedPageRender: null,
    textRunsCache: new Map(), // key -> [{ x, y, w, h, fontSize, text, ... }]
    pageVectorCache: new Map(), // key -> { horizLines, vertLines, textOps, allTextColors }
    sampleCanvasCache: new Map(), // LRU key -> { canvas, ctx, scale, visualW, visualH }
    thumbCache: new Map(), // LRU key -> { canvas, cssW, cssH }
    imageCache: new Map(), // dataUrl -> HTMLImageElement
    thumbObserver: null,
    historyStack: [],
    redoStack: [],
    searchMatches: [],
    activeMatchIndex: -1,
    editingTextId: null,
    dragAction: null,
    renderSeq: 0,
    isExporting: false,
    signTab: 'draw',
    signColor: '#1C1C1E',
    signStyle: 'elegant',
    signHasDrawn: false,
    signUploadDataUrl: null,
  };

  const els = {
    thumbsPanel: document.getElementById('editor-thumbs-panel'),
    pageCount: document.getElementById('editor-page-count'),
    addBlankBtn: document.getElementById('editor-add-blank-btn'),
    thumbsList: document.getElementById('editor-thumbs-list'),
    thumbsEmpty: document.getElementById('editor-thumbs-empty'),

    docMeta: document.getElementById('editor-doc-meta'),
    undoBtn: document.getElementById('editor-undo-btn'),
    redoBtn: document.getElementById('editor-redo-btn'),
    toolButtons: Array.from(document.querySelectorAll('.editor-tool-btn[data-tool]')),
    fileInput: document.getElementById('editor-file-input'),
    imageInput: document.getElementById('editor-image-input'),
    searchToggleBtn: document.getElementById('editor-search-toggle-btn'),
    addFileBtn: document.getElementById('editor-add-file-btn'),
    clearDocBtn: document.getElementById('editor-clear-doc-btn'),
    zoomOutBtn: document.getElementById('editor-zoom-out-btn'),
    zoomFitBtn: document.getElementById('editor-zoom-fit-btn'),
    zoomInBtn: document.getElementById('editor-zoom-in-btn'),

    stage: document.getElementById('editor-stage'),
    errorBanner: document.getElementById('editor-error-banner'),
    errorText: document.getElementById('editor-error-text'),
    dismissErrorBtn: document.getElementById('editor-dismiss-error-btn'),
    empty: document.getElementById('editor-empty'),
    emptyUploadBtn: document.getElementById('editor-empty-upload-btn'),
    startBlankBtn: document.getElementById('editor-start-blank-btn'),
    canvasShell: document.getElementById('editor-canvas-shell'),
    pageIndicator: document.getElementById('editor-page-indicator'),
    pageRotLeftBtn: document.getElementById('editor-page-rot-left'),
    pageRotRightBtn: document.getElementById('editor-page-rot-right'),
    pageInsertBlankBtn: document.getElementById('editor-page-insert-blank'),
    pageDupBtn: document.getElementById('editor-page-dup'),
    pageDelBtn: document.getElementById('editor-page-del'),
    canvasWrap: document.getElementById('editor-canvas-wrap'),
    sheet: document.getElementById('editor-sheet'),
    pdfCanvas: document.getElementById('editor-pdf-canvas'),
    overlayCanvas: document.getElementById('editor-overlay-canvas'),
    interactionLayer: document.getElementById('editor-interaction-layer'),
    inlineTextarea: document.getElementById('editor-inline-textarea'),

    searchPanel: document.getElementById('editor-search-panel'),
    searchCloseBtn: document.getElementById('editor-search-close-btn'),
    findInput: document.getElementById('editor-find-input'),
    replaceInput: document.getElementById('editor-replace-input'),
    searchCaseInput: document.getElementById('editor-search-case'),
    searchCount: document.getElementById('editor-search-count'),
    searchPrevBtn: document.getElementById('editor-search-prev'),
    searchNextBtn: document.getElementById('editor-search-next'),
    replaceOneBtn: document.getElementById('editor-replace-one-btn'),
    replaceAllBtn: document.getElementById('editor-replace-all-btn'),

    inspector: document.getElementById('editor-inspector'),
    exportSummary: document.getElementById('editor-export-summary'),
    outputFilename: document.getElementById('editor-output-filename'),
    downloadBtn: document.getElementById('editor-download-btn'),
    footerNote: document.getElementById('editor-footer-note'),

    signModal: document.getElementById('editor-sign-modal'),
    signCloseBtn: document.getElementById('editor-sign-close-btn'),
    signCancelBtn: document.getElementById('editor-sign-cancel-btn'),
    signSaveBtn: document.getElementById('editor-sign-save-btn'),
    signTabButtons: Array.from(document.querySelectorAll('[data-sign-tab]')),
    signPaneDraw: document.getElementById('sign-pane-draw'),
    signPaneType: document.getElementById('sign-pane-type'),
    signPaneUpload: document.getElementById('sign-pane-upload'),
    signPadCanvas: document.getElementById('sign-pad-canvas'),
    signColorDots: Array.from(document.querySelectorAll('.sign-color-dot[data-sign-color]')),
    signClearBtn: document.getElementById('sign-pad-clear-btn'),
    signTypeInput: document.getElementById('sign-type-input'),
    signStyleButtons: Array.from(document.querySelectorAll('[data-sign-style]')),
    signTypePreview: document.getElementById('sign-type-preview'),
    signUploadInput: document.getElementById('sign-upload-input'),
    signUploadBtn: document.getElementById('sign-upload-btn'),
    signUploadPreview: document.getElementById('sign-upload-preview'),
  };

  function showError(msg) {
    els.errorText.textContent = msg;
    els.errorBanner.hidden = false;
  }

  function clearError() {
    els.errorBanner.hidden = true;
    els.errorText.textContent = '';
  }

  function lruSet(map, key, val, maxEntries) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    while (map.size > maxEntries) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
  }

  function lruGet(map, key) {
    if (!map.has(key)) return undefined;
    const val = map.get(key);
    map.delete(key);
    map.set(key, val);
    return val;
  }

  function getActivePage() {
    if (!editorState.activePageId) return null;
    return editorState.pages.find((p) => p.id === editorState.activePageId) || null;
  }

  function getActivePageIndex() {
    const p = getActivePage();
    return p ? editorState.pages.indexOf(p) : -1;
  }

  function getSelectedItem() {
    const page = getActivePage();
    if (!page || !editorState.selectedItemId) return null;
    return page.items.find((it) => it.id === editorState.selectedItemId) || null;
  }

  function getPageVisualDims(page) {
    const totalRot = shared.normalizeRotation((page.baseRotation || 0) + (page.extraRotation || 0));
    const isQuarter = totalRot === 90 || totalRot === 270;
    return {
      width: isQuarter ? page.baseBox.height : page.baseBox.width,
      height: isQuarter ? page.baseBox.width : page.baseBox.height,
      totalRot,
    };
  }

  function pushHistorySnapshot() {
    const snapshot = JSON.stringify({
      pages: editorState.pages,
      activePageId: editorState.activePageId,
      selectedItemId: editorState.selectedItemId,
    });
    if (editorState.historyStack[editorState.historyStack.length - 1] === snapshot) return;
    editorState.historyStack.push(snapshot);
    if (editorState.historyStack.length > 50) editorState.historyStack.shift();
    editorState.redoStack = [];
    syncUndoRedoButtons();
  }

  function applySnapshot(snapshotStr) {
    const parsed = JSON.parse(snapshotStr);
    editorState.pages = parsed.pages || [];
    editorState.activePageId = parsed.activePageId || (editorState.pages[0]?.id ?? null);
    editorState.selectedItemId = parsed.selectedItemId || null;
    editorState.cachedPageRender = null;
    editorState.editingTextId = null;
    els.inlineTextarea.hidden = true;
    renderEditorAll();
  }

  function undo() {
    if (editorState.historyStack.length <= 1) return;
    const current = editorState.historyStack.pop();
    editorState.redoStack.push(current);
    applySnapshot(editorState.historyStack[editorState.historyStack.length - 1]);
    syncUndoRedoButtons();
  }

  function redo() {
    if (!editorState.redoStack.length) return;
    const next = editorState.redoStack.pop();
    editorState.historyStack.push(next);
    applySnapshot(next);
    syncUndoRedoButtons();
  }

  function syncUndoRedoButtons() {
    els.undoBtn.disabled = editorState.historyStack.length <= 1;
    els.redoBtn.disabled = editorState.redoStack.length === 0;
  }

  function syncZoomReadout() {
    if (!editorState.pages.length || !getActivePage()) {
      els.zoomFitBtn.textContent = 'Ajustar';
      els.zoomFitBtn.title = 'Ajustar al lienzo';
      return;
    }
    const pct = Math.round(editorState.zoomScale * 100);
    els.zoomFitBtn.textContent = editorState.zoomMode === 'fit' ? `Ajustar (${pct}%)` : `${pct}%`;
    els.zoomFitBtn.title = 'Clic para ajustar página completa al lienzo';
  }

  function wrapTextLines(text, maxWidthPt, fontSize, font) {
    const safe = fontEngine.sanitizeTextForFont(text ?? '', font);
    const paragraphs = safe.split('\n');
    const lines = [];
    const usableW = Math.max(20, maxWidthPt);

    for (const para of paragraphs) {
      if (para === '') {
        lines.push('');
        continue;
      }
      const words = para.split(' ');
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (!current || font.widthOfTextAtSize(candidate, fontSize) <= usableW) {
          current = candidate;
        } else {
          lines.push(current);
          current = word;
        }
      }
      lines.push(current);
    }
    return lines;
  }

  function rgbToHex(r, g, b) {
    const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clamp255(r), clamp255(g), clamp255(b)]
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    );
  }

  function toRgb255(c) {
    if (Array.isArray(c)) return c;
    const [r, g, b] = shared.hexToRgbTuple(c);
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function colorDistance(c1, c2) {
    const [r1, g1, b1] = toRgb255(c1);
    const [r2, g2, b2] = toRgb255(c2);
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  }

  function isDarkHex(hex) {
    const [r, g, b] = toRgb255(hex || '#FFFFFF');
    return 0.299 * r + 0.587 * g + 0.114 * b < 135;
  }

  function medianOfSorted(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
  }

  function medianRgb(pixels) {
    if (!pixels.length) return [255, 255, 255];
    return [
      medianOfSorted(pixels.map((p) => p[0])),
      medianOfSorted(pixels.map((p) => p[1])),
      medianOfSorted(pixels.map((p) => p[2])),
    ];
  }

  function measureTrackedTextWidth(text, fontSize, font, letterSpacing = 0) {
    if (!text) return 0;
    const baseW = font.widthOfTextAtSize(text, fontSize);
    if (!letterSpacing || Math.abs(letterSpacing) < 0.04 || text.length <= 1) return baseW;
    return Math.max(0, baseW + (text.length - 1) * letterSpacing);
  }

  function getTextCoverageBox(item, pad, lineCoords, boxH) {
    if (item.textAngle && item.textAngle !== 0 && item.origCover) {
      const dx = item.x - (item.origBoxX ?? item.x);
      const dy = item.y - (item.origBoxY ?? item.y);
      return {
        x: Math.max(0, item.origCover.x + dx),
        y: Math.max(0, item.origCover.y + dy),
        w: item.origCover.w,
        h: item.origCover.h,
      };
    }
    if (item.fromDetectedRun && lineCoords.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      for (const lc of lineCoords) {
        if (lc.lineW <= 0) continue;
        minX = Math.min(minX, lc.lineX);
        maxX = Math.max(maxX, lc.lineX + lc.lineW);
      }
      if (!Number.isFinite(minX)) {
        minX = item.x;
        maxX = item.x + Math.min(item.w, 24);
      }
      const lineMult = item.lineHeightMult || 1.25;
      const tightH =
        lineCoords.length === 1
          ? item.fontSize * 1.05 + (item.underline ? Math.max(1.5, item.fontSize * 0.18) : 1.0)
          : boxH + (item.underline ? Math.max(2, item.fontSize * 0.22) : Math.max(1.2, item.fontSize * (lineMult - 1.15)));
      const cur = {
        x: Math.max(0, minX - 1.5),
        y: Math.max(0, item.y - 0.5),
        w: Math.max(12, maxX - minX + 3),
        h: tightH,
      };
      if (item.origCover) {
        const oc = item.origCover;
        const nearOrigin = Math.hypot(cur.x - oc.x, cur.y - oc.y) <= Math.max(80, item.w * 1.2);
        if (nearOrigin) {
          const x0 = Math.min(oc.x, cur.x);
          const y0 = Math.min(oc.y, cur.y);
          const x1 = Math.max(oc.x + oc.w, cur.x + cur.w);
          const y1 = Math.max(oc.y + oc.h, cur.y + cur.h);
          return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        }
      }
      return cur;
    }
    return { x: item.x, y: item.y, w: item.w, h: boxH };
  }

  async function getCleanPageSampleCanvas(page) {
    const dims = getPageVisualDims(page);
    const key = `${page.sourceId || 'blank'}|${page.srcPageIndex}|${dims.totalRot}`;
    const existing = lruGet(editorState.sampleCanvasCache, key);
    if (existing) return existing;

    const scale = 2;
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(dims.width * scale));
    cv.height = Math.max(2, Math.round(dims.height * scale));
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cv.width, cv.height);

    if (page.type === 'pdf') {
      const src = editorState.sources.get(page.sourceId);
      if (src) {
        const pdfPage = await src.pdfJsDoc.getPage(page.srcPageIndex + 1);
        const vp = pdfPage.getViewport({ scale, rotation: dims.totalRot });
        await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
      }
    }
    const entry = { canvas: cv, ctx, scale, visualW: dims.width, visualH: dims.height };
    lruSet(editorState.sampleCanvasCache, key, entry, MAX_SAMPLE_CACHE);
    return entry;
  }

  function applyMatrix2D(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  /**
   * Analiza el OperatorList vectorial de pdf.js respetando el estado gráfico (CTM, colores,
   * trazos/rectángulos de subrayado y tachado, separadores verticales y posición de showText).
   */
  function parsePageVectorContext(opList, viewportTransform) {
    const OPS = window.pdfjsLib?.OPS;
    const Util = window.pdfjsLib?.Util;
    if (!OPS || !Util || !opList?.fnArray) {
      return { horizLines: [], vertLines: [], textOps: [], allTextColors: [] };
    }

    const toNormRgbHex = (args) => {
      if (!args || args.length === 0) return null;
      if (typeof args[0] === 'string' && args[0].startsWith('#')) {
        return args[0].slice(0, 7).toUpperCase();
      }
      const arr = args.length === 1 && (Array.isArray(args[0]) || ArrayBuffer.isView(args[0])) ? args[0] : args;
      if (arr.length < 3) return null;
      const maxV = Math.max(arr[0], arr[1], arr[2]);
      const mult = maxV <= 1.001 ? 255 : 1;
      return rgbToHex(arr[0] * mult, arr[1] * mult, arr[2] * mult);
    };

    const parseColorOp = (fn, args) => {
      if (fn === OPS.setFillRGBColor || fn === OPS.setStrokeRGBColor) {
        return toNormRgbHex(args);
      }
      if ((fn === OPS.setFillGray || fn === OPS.setStrokeGray) && args?.length >= 1) {
        const g = args[0] <= 1.001 ? args[0] * 255 : args[0];
        return rgbToHex(g, g, g);
      }
      if ((fn === OPS.setFillCMYKColor || fn === OPS.setStrokeCMYKColor) && args?.length >= 4) {
        const [c, m, y, k] = args;
        return rgbToHex(255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k));
      }
      return null;
    };

    const horizLines = [];
    const vertLines = [];
    const textOps = [];
    const colorsSet = new Set();

    const stateStack = [];
    let ctm = (viewportTransform || [1, 0, 0, 1, 0, 0]).slice();
    let fillHex = '#000000';
    let strokeHex = '#000000';
    let lineWidth = 1;
    let tm = [1, 0, 0, 1, 0, 0];
    let lineX = 0;
    let lineY = 0;
    let leading = 0;

    let pendingSegs = [];
    let pendingRects = [];
    let pathPts = [];

    const walkSubPathOps = (subOps, coords) => {
      if (!Array.isArray(subOps) && !ArrayBuffer.isView(subOps)) return;
      let cx = 0;
      let cy = 0;
      let sx = 0;
      let sy = 0;
      let j = 0;
      for (let k = 0; k < subOps.length; k += 1) {
        const op = subOps[k] | 0;
        if (op === OPS.moveTo) {
          cx = coords[j++];
          cy = coords[j++];
          sx = cx;
          sy = cy;
          pathPts.push([cx, cy]);
        } else if (op === OPS.lineTo) {
          const nx = coords[j++];
          const ny = coords[j++];
          pendingSegs.push([cx, cy, nx, ny]);
          cx = nx;
          cy = ny;
          pathPts.push([cx, cy]);
        } else if (op === OPS.curveTo) {
          j += 4;
          cx = coords[j++];
          cy = coords[j++];
          pathPts.push([cx, cy]);
        } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
          j += 2;
          cx = coords[j++];
          cy = coords[j++];
          pathPts.push([cx, cy]);
        } else if (op === OPS.closePath) {
          if (Math.hypot(cx - sx, cy - sy) > 0.05) {
            pendingSegs.push([cx, cy, sx, sy]);
          }
          cx = sx;
          cy = sy;
        } else if (op === OPS.rectangle) {
          const rx = coords[j++];
          const ry = coords[j++];
          const rw = coords[j++];
          const rh = coords[j++];
          pendingRects.push([rx, ry, rw, rh]);
        }
      }
    };

    const flushPaintedPath = (doStroke, doFill) => {
      const ctmScale = Math.max(0.1, (Math.hypot(ctm[0], ctm[1]) + Math.hypot(ctm[2], ctm[3])) / 2);
      const effLW = lineWidth * ctmScale;

      const recordTransformedSeg = (p1, p2, thick, hex) => {
        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        if (Math.abs(dy) <= 1.2 && Math.abs(dx) >= 4 && thick <= 4.2) {
          horizLines.push({
            x1: Math.min(p1[0], p2[0]),
            x2: Math.max(p1[0], p2[0]),
            y: (p1[1] + p2[1]) / 2,
            thickness: thick,
            colorHex: hex,
          });
        } else if (Math.abs(dx) <= 1.2 && Math.abs(dy) >= 8 && thick <= 4.2) {
          vertLines.push({
            x: (p1[0] + p2[0]) / 2,
            y1: Math.min(p1[1], p2[1]),
            y2: Math.max(p1[1], p2[1]),
            thickness: thick,
            colorHex: hex,
          });
        }
      };

      if (doStroke) {
        for (const [x1, y1, x2, y2] of pendingSegs) {
          recordTransformedSeg(applyMatrix2D(ctm, x1, y1), applyMatrix2D(ctm, x2, y2), effLW, strokeHex);
        }
        for (const [rx, ry, rw, rh] of pendingRects) {
          const a = applyMatrix2D(ctm, rx, ry);
          const b = applyMatrix2D(ctm, rx + rw, ry);
          const c = applyMatrix2D(ctm, rx + rw, ry + rh);
          const d = applyMatrix2D(ctm, rx, ry + rh);
          recordTransformedSeg(a, b, effLW, strokeHex);
          recordTransformedSeg(b, c, effLW, strokeHex);
          recordTransformedSeg(c, d, effLW, strokeHex);
          recordTransformedSeg(d, a, effLW, strokeHex);
        }
      }

      if (doFill) {
        for (const [rx, ry, rw, rh] of pendingRects) {
          const pts = [
            applyMatrix2D(ctm, rx, ry),
            applyMatrix2D(ctm, rx + rw, ry),
            applyMatrix2D(ctm, rx + rw, ry + rh),
            applyMatrix2D(ctm, rx, ry + rh),
          ];
          const minX = Math.min(...pts.map((p) => p[0]));
          const maxX = Math.max(...pts.map((p) => p[0]));
          const minY = Math.min(...pts.map((p) => p[1]));
          const maxY = Math.max(...pts.map((p) => p[1]));
          const w = maxX - minX;
          const h = maxY - minY;
          if (w >= 4 && h > 0 && h <= 3.6) {
            horizLines.push({ x1: minX, x2: maxX, y: (minY + maxY) / 2, thickness: h, colorHex: fillHex });
          } else if (h >= 8 && w > 0 && w <= 3.6) {
            vertLines.push({ x: (minX + maxX) / 2, y1: minY, y2: maxY, thickness: w, colorHex: fillHex });
          }
        }
        if (pathPts.length >= 3 && pathPts.length <= 6 && pendingRects.length === 0) {
          const tPts = pathPts.map(([px, py]) => applyMatrix2D(ctm, px, py));
          const minX = Math.min(...tPts.map((p) => p[0]));
          const maxX = Math.max(...tPts.map((p) => p[0]));
          const minY = Math.min(...tPts.map((p) => p[1]));
          const maxY = Math.max(...tPts.map((p) => p[1]));
          const w = maxX - minX;
          const h = maxY - minY;
          if (w >= 4 && h > 0 && h <= 3.6) {
            horizLines.push({ x1: minX, x2: maxX, y: (minY + maxY) / 2, thickness: h, colorHex: fillHex });
          }
        }
      }

      pendingSegs = [];
      pendingRects = [];
      pathPts = [];
    };

    for (let i = 0; i < opList.fnArray.length; i += 1) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        stateStack.push({ ctm: ctm.slice(), fillHex, strokeHex, lineWidth, tm: tm.slice(), lineX, lineY, leading });
      } else if (fn === OPS.restore) {
        if (stateStack.length) {
          const prev = stateStack.pop();
          ctm = prev.ctm;
          fillHex = prev.fillHex;
          strokeHex = prev.strokeHex;
          lineWidth = prev.lineWidth;
          tm = prev.tm;
          lineX = prev.lineX;
          lineY = prev.lineY;
          leading = prev.leading;
        }
      } else if (fn === OPS.transform && args?.length >= 6) {
        ctm = Util.transform(ctm, args);
      } else if (fn === OPS.paintFormXObjectBegin) {
        stateStack.push({ ctm: ctm.slice(), fillHex, strokeHex, lineWidth, tm: tm.slice(), lineX, lineY, leading });
        if (args && Array.isArray(args[0]) && args[0].length === 6) {
          ctm = Util.transform(ctm, args[0]);
        }
      } else if (fn === OPS.paintFormXObjectEnd) {
        if (stateStack.length) {
          const prev = stateStack.pop();
          ctm = prev.ctm;
          fillHex = prev.fillHex;
          strokeHex = prev.strokeHex;
          lineWidth = prev.lineWidth;
          tm = prev.tm;
          lineX = prev.lineX;
          lineY = prev.lineY;
          leading = prev.leading;
        }
      } else if (fn === OPS.setLineWidth && args?.length >= 1) {
        lineWidth = Number(args[0]) || 1;
      } else if (fn === OPS.setFillRGBColor || fn === OPS.setFillGray || fn === OPS.setFillCMYKColor) {
        const hex = parseColorOp(fn, args);
        if (hex) fillHex = hex;
      } else if (fn === OPS.setStrokeRGBColor || fn === OPS.setStrokeGray || fn === OPS.setStrokeCMYKColor) {
        const hex = parseColorOp(fn, args);
        if (hex) strokeHex = hex;
      } else if (fn === OPS.constructPath && args?.length >= 2) {
        walkSubPathOps(args[0], args[1]);
      } else if (fn === OPS.moveTo && args?.length >= 2) {
        walkSubPathOps([OPS.moveTo], args);
      } else if (fn === OPS.lineTo && args?.length >= 2) {
        walkSubPathOps([OPS.lineTo], args);
      } else if (fn === OPS.rectangle && args?.length >= 4) {
        walkSubPathOps([OPS.rectangle], args);
      } else if (
        fn === OPS.stroke ||
        fn === OPS.closeStroke ||
        fn === OPS.fill ||
        fn === OPS.eoFill ||
        fn === OPS.fillStroke ||
        fn === OPS.eoFillStroke ||
        fn === OPS.closeFillStroke ||
        fn === OPS.closeEOFillStroke
      ) {
        const doStroke =
          fn === OPS.stroke ||
          fn === OPS.closeStroke ||
          fn === OPS.fillStroke ||
          fn === OPS.eoFillStroke ||
          fn === OPS.closeFillStroke ||
          fn === OPS.closeEOFillStroke;
        const doFill = fn !== OPS.stroke && fn !== OPS.closeStroke;
        flushPaintedPath(doStroke, doFill);
      } else if (fn === OPS.endPath) {
        pendingSegs = [];
        pendingRects = [];
        pathPts = [];
      } else if (fn === OPS.beginText) {
        tm = [1, 0, 0, 1, 0, 0];
        lineX = 0;
        lineY = 0;
      } else if (fn === OPS.setTextMatrix && args?.length >= 6) {
        tm = args.slice(0, 6);
        lineX = 0;
        lineY = 0;
      } else if (fn === OPS.moveText && args?.length >= 2) {
        lineX += Number(args[0]) || 0;
        lineY += Number(args[1]) || 0;
      } else if (fn === OPS.setLeading && args?.length >= 1) {
        leading = -(Number(args[0]) || 0);
      } else if (fn === OPS.setLeadingMoveText && args?.length >= 2) {
        leading = Number(args[1]) || 0;
        lineX += Number(args[0]) || 0;
        lineY += Number(args[1]) || 0;
      } else if (fn === OPS.nextLine) {
        lineY += leading;
      } else if (
        fn === OPS.showText ||
        fn === OPS.showSpacedText ||
        fn === OPS.nextLineShowText ||
        fn === OPS.nextLineSetSpacingShowText
      ) {
        if (fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText) {
          lineY += leading;
        }
        const rawPt = applyMatrix2D(tm, lineX, lineY);
        const visPt = applyMatrix2D(ctm, rawPt[0], rawPt[1]);
        colorsSet.add(fillHex);
        textOps.push({ x: visPt[0], y: visPt[1], fillHex });
      }
    }

    return {
      horizLines,
      vertLines,
      textOps,
      allTextColors: Array.from(colorsSet),
    };
  }

  async function extractPageVectorContext(page) {
    if (page.type !== 'pdf') return { horizLines: [], vertLines: [], textOps: [], allTextColors: [] };
    const dims = getPageVisualDims(page);
    const cacheKey = `${page.sourceId}|${page.srcPageIndex}|${dims.totalRot}`;
    if (editorState.pageVectorCache.has(cacheKey)) {
      return editorState.pageVectorCache.get(cacheKey);
    }
    const src = editorState.sources.get(page.sourceId);
    if (!src) return { horizLines: [], vertLines: [], textOps: [], allTextColors: [] };
    const pdfPage = await src.pdfJsDoc.getPage(page.srcPageIndex + 1);
    const vp = pdfPage.getViewport({ scale: 1, rotation: dims.totalRot });
    let ctxData = { horizLines: [], vertLines: [], textOps: [], allTextColors: [] };
    try {
      const opList = await pdfPage.getOperatorList();
      ctxData = parsePageVectorContext(opList, vp.transform);
    } catch {
      // Ignorar si la página no expone OperatorList
    }
    editorState.pageVectorCache.set(cacheKey, ctxData);
    return ctxData;
  }

  function hasVerticalBarrierBetween(vertLines, xLeft, xRight, yMid) {
    for (const vl of vertLines) {
      if (vl.x > xLeft && vl.x < xRight && yMid >= vl.y1 - 2 && yMid <= vl.y2 + 2) {
        return true;
      }
    }
    return false;
  }

  function findNearestTextOpColor(vecCtx, x, baselineY, fontSize) {
    if (!vecCtx?.textOps?.length) return null;
    const tol = Math.max(18, fontSize * 1.8);
    let best = null;
    let bestScore = Infinity;
    for (const op of vecCtx.textOps) {
      const dy = Math.abs(op.y - baselineY);
      if (dy > tol * 0.65) continue;
      const dx = Math.abs(op.x - x);
      const score = dy * 2.5 + dx;
      if (dx <= Math.max(40, fontSize * 4) && score < bestScore) {
        bestScore = score;
        best = op.fillHex;
      }
    }
    return best;
  }

  async function extractPageTextRuns(page) {
    if (page.type !== 'pdf') return [];
    const dims = getPageVisualDims(page);
    const totalRot = dims.totalRot;
    const cacheKey = `${page.sourceId}|${page.srcPageIndex}|${totalRot}`;
    if (editorState.textRunsCache.has(cacheKey)) {
      return editorState.textRunsCache.get(cacheKey);
    }
    const src = editorState.sources.get(page.sourceId);
    if (!src) return [];
    const pdfPage = await src.pdfJsDoc.getPage(page.srcPageIndex + 1);
    const vp = pdfPage.getViewport({ scale: 1, rotation: totalRot });

    // Resolver commonObjs (fuentes) y contexto vectorial exacto de la página
    const vecCtx = await extractPageVectorContext(page);
    const content = await pdfPage.getTextContent();
    const styles = content.styles || {};

    const raw = [];
    for (const item of content.items) {
      if (!item.str || !item.str.trim()) continue;
      const m = window.pdfjsLib.Util.transform(vp.transform, item.transform);
      const glyphScaleX = Math.hypot(m[0], m[1]) || 1;
      const glyphScaleY = Math.hypot(m[2], m[3]) || glyphScaleX;
      const fontSize = Math.max(6, glyphScaleX || glyphScaleY || item.height || 11);
      const roundedFs = Number((Math.round(fontSize * 2) / 2).toFixed(1));
      const advW = Math.max(8, item.width || roundedFs * item.str.length * 0.55);

      const rawDeg = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
      const normDeg = ((rawDeg % 360) + 360) % 360;
      const textAngle = (Math.round(normDeg / 90) * 90) % 360;

      const ux = m[0] / glyphScaleX;
      const uy = m[1] / glyphScaleX;
      const ax = m[2] / glyphScaleY;
      const ay = m[3] / glyphScaleY;

      let boxX = m[4];
      let boxY = m[5] - roundedFs * 0.96;
      let boxW = advW;
      let boxH = roundedFs * 1.24;

      if (textAngle !== 0) {
        const corners = [
          [m[4] - ax * roundedFs * 0.24, m[5] - ay * roundedFs * 0.24],
          [m[4] + ux * advW - ax * roundedFs * 0.24, m[5] + uy * advW - ay * roundedFs * 0.24],
          [m[4] + ax * roundedFs * 0.96, m[5] + ay * roundedFs * 0.96],
          [m[4] + ux * advW + ax * roundedFs * 0.96, m[5] + uy * advW + ay * roundedFs * 0.96],
        ];
        const xs = corners.map((c) => c[0]);
        const ys = corners.map((c) => c[1]);
        boxX = Math.min(...xs);
        boxY = Math.min(...ys);
        boxW = Math.max(8, Math.max(...xs) - boxX);
        boxH = Math.max(8, Math.max(...ys) - boxY);
      }

      let fontObj = null;
      if (item.fontName && pdfPage.commonObjs) {
        try {
          if (pdfPage.commonObjs.has(item.fontName)) {
            fontObj = pdfPage.commonObjs.get(item.fontName);
          }
        } catch {
          fontObj = null;
        }
      }
      const fontInfo = fontEngine.classifyPdfFont(item.fontName, fontObj, styles[item.fontName], m);
      const vectorColor = findNearestTextOpColor(vecCtx, m[4], m[5], roundedFs);

      raw.push({
        x: boxX,
        y: boxY,
        w: boxW,
        h: boxH,
        advW,
        anchorX: m[4],
        anchorY: m[5],
        baselineY: m[5],
        textAngle,
        fontSize: roundedFs,
        fontName: item.fontName || '',
        fontInfo,
        vectorColor,
        text: item.str,
      });
    }

    // Reconstrucción inteligente de líneas: misma orientación, línea base, fuente/tamaño/color compatibles y sin barreras de columna
    raw.sort((a, b) => {
      if (a.textAngle !== b.textAngle) return a.textAngle - b.textAngle;
      if (a.textAngle === 0) {
        return Math.abs(a.baselineY - b.baselineY) < 3 ? a.x - b.x : a.baselineY - b.baselineY;
      }
      return a.y - b.y || a.x - b.x;
    });
    const merged = [];
    for (const seg of raw) {
      const prev = merged[merged.length - 1];
      const sameAngle = prev && prev.textAngle === seg.textAngle && seg.textAngle === 0;
      const sameFont =
        prev &&
        (prev.fontName === seg.fontName ||
          (prev.fontInfo.fontFamily === seg.fontInfo.fontFamily &&
            prev.fontInfo.bold === seg.fontInfo.bold &&
            prev.fontInfo.italic === seg.fontInfo.italic));
      const sameColor =
        !prev?.vectorColor ||
        !seg.vectorColor ||
        colorDistance(prev.vectorColor, seg.vectorColor) <= 22;
      const gap = prev ? seg.x - (prev.x + prev.w) : Infinity;
      const maxFs = prev ? Math.max(prev.fontSize, seg.fontSize) : seg.fontSize;
      const hasBarrier =
        prev && sameAngle && gap > 0
          ? hasVerticalBarrierBetween(vecCtx.vertLines, prev.x + prev.w - 1, seg.x + 1, seg.baselineY - maxFs * 0.35)
          : false;

      if (
        prev &&
        sameAngle &&
        sameFont &&
        sameColor &&
        !hasBarrier &&
        Math.abs(prev.fontSize - seg.fontSize) <= 0.6 &&
        Math.abs(prev.baselineY - seg.baselineY) <= maxFs * 0.35 &&
        gap <= maxFs * 1.18 &&
        seg.x >= prev.x - 4
      ) {
        const needSpace = gap > prev.fontSize * 0.18 && !prev.text.endsWith(' ') && !seg.text.startsWith(' ');
        prev.text = `${prev.text}${needSpace ? ' ' : ''}${seg.text}`;
        const right = Math.max(prev.x + prev.w, seg.x + seg.w);
        prev.x = Math.min(prev.x, seg.x);
        prev.w = right - prev.x;
        prev.advW = prev.w;
        prev.y = Math.min(prev.y, seg.y);
        prev.h = Math.max(prev.h, seg.h);
      } else {
        merged.push({ ...seg });
      }
    }

    const horizRuns = merged.filter((r) => r.textAngle === 0);
    if (horizRuns.length > 0) {
      const minLeft = Math.min(...horizRuns.map((r) => r.x));
      const maxRight = Math.max(...horizRuns.map((r) => r.x + r.w));
      horizRuns.forEach((r) => {
        if (r.w < dims.width * 0.72) {
          if (Math.abs(r.x + r.w / 2 - dims.width / 2) <= 10 && r.x > minLeft + 20) {
            r.align = 'center';
          } else if (Math.abs(r.x + r.w - maxRight) <= 8 && r.x > dims.width * 0.52) {
            r.align = 'right';
          } else {
            r.align = 'left';
          }
        } else {
          r.align = 'left';
        }
      });
    }

    editorState.textRunsCache.set(cacheKey, merged);
    return merged;
  }

  function buildCoonsPatchDataUrl(coverBox, imgData, canvasW, canvasH, scale) {
    const x0 = Math.max(0, Math.round(coverBox.x * scale));
    const y0 = Math.max(0, Math.round(coverBox.y * scale));
    const x1 = Math.min(canvasW - 1, Math.round((coverBox.x + coverBox.w) * scale));
    const y1 = Math.min(canvasH - 1, Math.round((coverBox.y + coverBox.h) * scale));
    const pw = Math.max(2, x1 - x0 + 1);
    const ph = Math.max(2, y1 - y0 + 1);

    const readPx = (px, py) => {
      const cx = Math.max(0, Math.min(canvasW - 1, px));
      const cy = Math.max(0, Math.min(canvasH - 1, py));
      const idx = (cy * canvasW + cx) * 4;
      return [imgData[idx], imgData[idx + 1], imgData[idx + 2]];
    };

    const sampleCleanStrip = (coords) => {
      const raw = coords.map(([cx, cy]) => readPx(cx, cy));
      const med = medianRgb(raw);
      return raw.map((p) => (colorDistance(p, med) > 45 ? med : p));
    };

    const topCoords = Array.from({ length: pw }, (_, i) => [x0 + i, Math.max(0, y0 - 2)]);
    const botCoords = Array.from({ length: pw }, (_, i) => [x0 + i, Math.min(canvasH - 1, y1 + 2)]);
    const leftCoords = Array.from({ length: ph }, (_, j) => [Math.max(0, x0 - 2), y0 + j]);
    const rightCoords = Array.from({ length: ph }, (_, j) => [Math.min(canvasW - 1, x1 + 2), y0 + j]);

    const topEdge = sampleCleanStrip(topCoords);
    const botEdge = sampleCleanStrip(botCoords);
    const leftEdge = sampleCleanStrip(leftCoords);
    const rightEdge = sampleCleanStrip(rightCoords);

    const TL = topEdge[0];
    const TR = topEdge[pw - 1];
    const BL = botEdge[0];
    const BR = botEdge[pw - 1];

    const patchCv = document.createElement('canvas');
    patchCv.width = pw;
    patchCv.height = ph;
    const pCtx = patchCv.getContext('2d');
    const out = pCtx.createImageData(pw, ph);
    const d = out.data;

    for (let j = 0; j < ph; j += 1) {
      const v = ph > 1 ? j / (ph - 1) : 0;
      const lv = leftEdge[j];
      const rv = rightEdge[j];
      for (let i = 0; i < pw; i += 1) {
        const u = pw > 1 ? i / (pw - 1) : 0;
        const tu = topEdge[i];
        const bu = botEdge[i];
        const off = (j * pw + i) * 4;
        for (let ch = 0; ch < 3; ch += 1) {
          const vert = tu[ch] * (1 - v) + bu[ch] * v;
          const horiz = lv[ch] * (1 - u) + rv[ch] * u;
          const bilerp =
            TL[ch] * (1 - u) * (1 - v) +
            TR[ch] * u * (1 - v) +
            BL[ch] * (1 - u) * v +
            BR[ch] * u * v;
          d[off + ch] = Math.max(0, Math.min(255, Math.round(vert + horiz - bilerp)));
        }
        d[off + 3] = 255;
      }
    }
    pCtx.putImageData(out, 0, 0);
    return { dataUrl: patchCv.toDataURL('image/png'), data: d, pw, ph };
  }

  /**
   * Muestrea el anillo perimetral de una caja (pt) desde el canvas limpio de la página
   * para obtener el color dominante del fondo y determinar si es sólido o degradado.
   */
  async function samplePerimeterBackground(page, box) {
    const dims = getPageVisualDims(page);
    const sample = await getCleanPageSampleCanvas(page);
    const s = sample.scale;
    const cw = sample.canvas.width;
    const ch = sample.canvas.height;
    const imgData = sample.ctx.getImageData(0, 0, cw, ch).data;

    const readPx = (px, py) => {
      const cx = Math.max(0, Math.min(cw - 1, Math.round(px)));
      const cy = Math.max(0, Math.min(ch - 1, Math.round(py)));
      const i = (cy * cw + cx) * 4;
      return [imgData[i], imgData[i + 1], imgData[i + 2]];
    };

    const rx = Math.max(0, box.x);
    const ry = Math.max(0, box.y);
    const rw = Math.min(dims.width - rx, Math.max(6, box.w));
    const rh = Math.min(dims.height - ry, Math.max(6, box.h));

    const topPixels = [];
    const botPixels = [];
    const leftPixels = [];
    const rightPixels = [];

    const xStart = Math.round(Math.max(0, (rx - 2) * s));
    const xEnd = Math.round(Math.min(cw - 1, (rx + rw + 2) * s));
    const stepX = Math.max(1, Math.floor((xEnd - xStart) / 48));

    for (let px = xStart; px <= xEnd; px += stepX) {
      for (const dy of [-3.5, -2.2, -1.3]) {
        const py = Math.round((ry + dy) * s);
        if (py >= 0 && py < ch) topPixels.push(readPx(px, py));
      }
      for (const dy of [1.5, 2.5, 3.8]) {
        const py = Math.round((ry + rh + dy) * s);
        if (py >= 0 && py < ch) botPixels.push(readPx(px, py));
      }
    }

    const yStart = Math.round(Math.max(0, ry * s));
    const yEnd = Math.round(Math.min(ch - 1, (ry + rh) * s));
    const stepY = Math.max(1, Math.floor((yEnd - yStart) / 14));
    for (let py = yStart; py <= yEnd; py += stepY) {
      for (const dx of [-4, -2.5, -1.5]) {
        const px = Math.round((rx + dx) * s);
        if (px >= 0 && px < cw) leftPixels.push(readPx(px, py));
      }
      for (const dx of [1.5, 2.5, 4]) {
        const px = Math.round((rx + rw + dx) * s);
        if (px >= 0 && px < cw) rightPixels.push(readPx(px, py));
      }
    }

    const ringAll = [...topPixels, ...botPixels, ...leftPixels, ...rightPixels];
    let bgRgb = [255, 255, 255];
    if (ringAll.length > 0) {
      const buckets = new Map();
      for (const p of ringAll) {
        const k = `${Math.round(p[0] / 12) * 12},${Math.round(p[1] / 12) * 12},${Math.round(p[2] / 12) * 12}`;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      let bestKey = '';
      let bestCount = -1;
      for (const [k, cnt] of buckets.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          bestKey = k;
        }
      }
      const center = bestKey.split(',').map(Number);
      const cluster = ringAll.filter((p) => colorDistance(p, center) <= 22);
      bgRgb = medianRgb(cluster.length ? cluster : ringAll);
    }

    const cleanEdgeMedian = (arr) => {
      if (arr.length < 4) return null;
      const med = medianRgb(arr);
      const filtered = arr.filter((p) => colorDistance(p, med) <= 45);
      return medianRgb(filtered.length >= 3 ? filtered : arr);
    };
    const edgeMeds = [topPixels, botPixels, leftPixels, rightPixels].map(cleanEdgeMedian).filter(Boolean);
    let maxEdgeDiff = 0;
    for (let i = 0; i < edgeMeds.length; i += 1) {
      for (let j = i + 1; j < edgeMeds.length; j += 1) {
        maxEdgeDiff = Math.max(maxEdgeDiff, colorDistance(edgeMeds[i], edgeMeds[j]));
      }
    }

    return {
      bgRgb,
      bgColor: rgbToHex(bgRgb[0], bgRgb[1], bgRgb[2]),
      maxEdgeDiff,
      sample,
      imgData,
      readPx,
      dims,
    };
  }

  function detectHorizontalDecoration(vecCtx, readPx, localBgAt, textRgb, sampleScale, canvasW, canvasH, run, kind) {
    const isStrike = kind === 'strike';
    const yMin = isStrike ? run.baselineY - run.fontSize * 0.56 : run.baselineY + run.fontSize * 0.03;
    const yMax = isStrike ? run.baselineY - run.fontSize * 0.12 : run.baselineY + run.fontSize * 0.38;

    // 1. Inspección vectorial exacta en OperatorList
    if (vecCtx?.horizLines?.length) {
      for (const ln of vecCtx.horizLines) {
        if (ln.y < yMin || ln.y > yMax) continue;
        if (ln.thickness > Math.max(3, run.fontSize * 0.25)) continue;
        // Evitar confundir bordes anchos de tabla completa con subrayado del texto
        const overlapLeft = Math.max(ln.x1, run.x - 4);
        const overlapRight = Math.min(ln.x2, run.x + run.w + 4);
        const overlapW = overlapRight - overlapLeft;
        const lineW = ln.x2 - ln.x1;
        if (overlapW >= run.w * 0.52 && lineW <= Math.max(run.w * 2.1, run.w + 36)) {
          return true;
        }
      }
    }

    // 2. Respaldo por análisis de píxeles del lienzo limpio (útil si vino de XObject o imagen)
    const ix0 = Math.round(Math.max(0, run.x * sampleScale));
    const ix1 = Math.round(Math.min(canvasW - 1, (run.x + run.w) * sampleScale));
    if (ix1 - ix0 < 6) return false;
    const uyStart = Math.round(Math.max(0, Math.min(canvasH - 1, yMin * sampleScale)));
    const uyEnd = Math.round(Math.max(0, Math.min(canvasH - 1, yMax * sampleScale)));
    const uxStep = Math.max(1, Math.floor((ix1 - ix0) / 48));

    for (let py = uyStart; py <= uyEnd; py += 1) {
      let totalCols = 0;
      let hitCols = 0;
      for (let px = ix0; px <= ix1; px += uxStep) {
        totalCols += 1;
        const pix = readPx(px, py);
        if (colorDistance(pix, textRgb) <= 72 && colorDistance(pix, localBgAt(px, py)) >= 28) {
          hitCols += 1;
        }
      }
      if (totalCols >= 5 && hitCols / totalCols >= 0.72) {
        return true;
      }
    }
    return false;
  }

  async function analyzeRunAesthetics(page, run) {
    const vecCtx = await extractPageVectorContext(page);
    const bgInfo = await samplePerimeterBackground(page, run);
    const { bgRgb, bgColor, maxEdgeDiff, sample, imgData, readPx, dims } = bgInfo;
    const s = sample.scale;
    const cw = sample.canvas.width;
    const ch = sample.canvas.height;

    const rx = Math.max(0, run.x);
    const ry = Math.max(0, run.y);
    const rw = Math.min(dims.width - rx, Math.max(6, run.w));
    const rh = Math.min(dims.height - ry, Math.max(6, run.h));

    let bgMode = maxEdgeDiff > 14 ? 'patch' : 'solid';
    let bgPatchInfo = null;
    const baseCover = {
      x: Math.max(0, run.x - 1.5),
      y: Math.max(0, run.y - 1.0),
      w: Math.min(dims.width - Math.max(0, run.x - 1.5), run.w + 3.0),
      h: Math.min(dims.height - Math.max(0, run.y - 1.0), run.h + 2.0),
    };
    if (bgMode === 'patch') {
      bgPatchInfo = buildCoonsPatchDataUrl(baseCover, imgData, cw, ch, s);
    }

    const localBgAt = (px, py) => {
      if (bgPatchInfo) {
        const bx = Math.round(px - baseCover.x * s);
        const by = Math.round(py - baseCover.y * s);
        if (bx >= 0 && bx < bgPatchInfo.pw && by >= 0 && by < bgPatchInfo.ph) {
          const i = (by * bgPatchInfo.pw + bx) * 4;
          return [bgPatchInfo.data[i], bgPatchInfo.data[i + 1], bgPatchInfo.data[i + 2]];
        }
      }
      return bgRgb;
    };

    // 2. Detectar color exacto de texto (operador vectorial espacial + respaldo por muestreo de píxeles)
    const ix0 = Math.round(rx * s);
    const ix1 = Math.round(Math.min(cw - 1, (rx + rw) * s));
    const iy0 = Math.round(ry * s);
    const iy1 = Math.round(Math.min(ch - 1, (ry + rh) * s));
    const inkSamples = [];
    let maxInkDist = 0;
    const sx = Math.max(1, Math.floor((ix1 - ix0) / 80));
    for (let py = iy0; py <= iy1; py += 1) {
      for (let px = ix0; px <= ix1; px += sx) {
        const pix = readPx(px, py);
        const dist = colorDistance(pix, localBgAt(px, py));
        if (dist > 18) {
          inkSamples.push({ pix, dist });
          if (dist > maxInkDist) maxInkDist = dist;
        }
      }
    }

    let textRgb = isDarkHex(bgColor) ? [255, 255, 255] : [28, 28, 30];
    if (inkSamples.length > 0) {
      let core = inkSamples.filter((o) => o.dist >= Math.max(24, maxInkDist * 0.72)).map((o) => o.pix);
      if (core.length < 4) {
        core = inkSamples.filter((o) => o.dist >= Math.max(18, maxInkDist * 0.55)).map((o) => o.pix);
      }
      if (core.length > 0) {
        textRgb = medianRgb(core);
      }
    }

    let textColor = rgbToHex(textRgb[0], textRgb[1], textRgb[2]);
    if (textRgb[0] < 18 && textRgb[1] < 18 && textRgb[2] < 18) textColor = '#000000';
    else if (textRgb[0] > 245 && textRgb[1] > 245 && textRgb[2] > 245) textColor = '#FFFFFF';

    // Priorizar color vectorial espacial exacto del showText correspondiente (evita antialiasing gris en fuentes finas)
    if (run.vectorColor && colorDistance(run.vectorColor, bgRgb) > 16) {
      if (inkSamples.length < 4 || colorDistance(run.vectorColor, textRgb) <= 55) {
        textColor = run.vectorColor;
        textRgb = toRgb255(run.vectorColor);
      }
    } else {
      let bestOpHex = null;
      let bestOpDist = 32;
      for (const opHex of vecCtx.allTextColors) {
        const dToText = colorDistance(opHex, textRgb);
        const dToBg = colorDistance(opHex, bgRgb);
        if (dToText < bestOpDist && dToBg > 16) {
          bestOpDist = dToText;
          bestOpHex = opHex;
        }
      }
      if (bestOpHex) {
        textColor = bestOpHex;
        textRgb = toRgb255(bestOpHex);
      }
    }

    // 3. Detectar subrayado y tachado (vectorial + píxeles)
    const underline = detectHorizontalDecoration(vecCtx, readPx, localBgAt, textRgb, s, cw, ch, run, 'underline');
    const strikethrough = detectHorizontalDecoration(vecCtx, readPx, localBgAt, textRgb, s, cw, ch, run, 'strike');

    // 4. Contexto aledaño vertical y horizontal (para no pisar líneas arriba/abajo ni columnas vecinas)
    const tAngle = run.textAngle || 0;
    const allRuns = await extractPageTextRuns(page);
    const sameAngleRuns = allRuns.filter((o) => o !== run && (o.textAngle || 0) === tAngle);

    let aboveSib = null;
    let belowSib = null;
    let finalCover;

    if (tAngle === 0) {
      const horizOverlap = (o) => o.x < run.x + run.w + 4 && o.x + o.w > run.x - 4;
      aboveSib = sameAngleRuns
        .filter((o) => horizOverlap(o) && o.baselineY < run.baselineY - run.fontSize * 0.45)
        .sort((a, b) => b.baselineY - a.baselineY)[0];
      belowSib = sameAngleRuns
        .filter((o) => horizOverlap(o) && o.y > run.y + run.fontSize * 0.45)
        .sort((a, b) => a.y - b.y)[0];

      let coverTop = Math.max(0, run.y - 0.6);
      if (aboveSib) {
        const aboveSafeFloor = aboveSib.baselineY + aboveSib.fontSize * 0.16;
        if (aboveSafeFloor < run.baselineY - run.fontSize * 0.55) {
          coverTop = Math.max(coverTop, aboveSafeFloor);
        }
      }
      let coverBot = underline
        ? Math.max(run.y + run.h + 0.6, run.baselineY + run.fontSize * 0.28)
        : run.y + run.h + 0.6;
      if (belowSib) {
        const belowSafeCeil = belowSib.y - 0.35;
        if (belowSafeCeil > run.baselineY + (underline ? run.fontSize * 0.16 : 0.8)) {
          coverBot = Math.min(coverBot, belowSafeCeil);
        }
      }
      coverBot = Math.min(dims.height, Math.max(coverTop + run.fontSize * 0.95, coverBot));

      finalCover = {
        x: Math.max(0, run.x - 2),
        y: coverTop,
        w: Math.min(dims.width - Math.max(0, run.x - 2), run.w + (underline ? 8 : 5)),
        h: Math.max(4, coverBot - coverTop),
      };
    } else {
      finalCover = {
        x: Math.max(0, run.x - 1.5),
        y: Math.max(0, run.y - 1.5),
        w: Math.min(dims.width - Math.max(0, run.x - 1.5), run.w + 3),
        h: Math.min(dims.height - Math.max(0, run.y - 1.5), run.h + 3),
      };
    }

    if (bgMode === 'patch') {
      bgPatchInfo = buildCoonsPatchDataUrl(finalCover, imgData, cw, ch, s);
    }

    // 5. Fuente real en FontEngine + calibración de línea base y tracking/ancho horizontal
    const fi = run.fontInfo || { fontFamily: 'liberation-sans', bold: false, italic: false, exactMatch: false, detectedFontName: 'Arial / Liberation Sans' };
    const famId = fontEngine.resolveFamilyId(fi.fontFamily);
    const metricsFont = await fontEngine.getMetricsFont(famId, fi.bold, fi.italic);
    const safeText = fontEngine.sanitizeTextForFont(run.text || '', metricsFont);
    const runAdvW = run.advW || run.w;

    let letterSpacing = 0;
    if (safeText.length >= 3) {
      const naturalW = metricsFont.widthOfTextAtSize(safeText, run.fontSize);
      const perChar = (runAdvW - naturalW) / (safeText.length - 1);
      if (perChar >= 0.35 && perChar <= run.fontSize * 0.58) {
        letterSpacing = Number(perChar.toFixed(2));
      } else if (!fi.exactMatch && naturalW > runAdvW * 1.05 && perChar >= -run.fontSize * 0.08) {
        // Ajuste fino negativo cuando se mapea una fuente condensada desconocida
        letterSpacing = Number(Math.max(-0.55, perChar).toFixed(2));
      }
    }

    const asc = metricsFont.heightAtSize(run.fontSize, { descender: false });
    let alignedY = Math.max(0, run.baselineY - asc);
    let align = run.align || 'left';
    let itemW = Math.max(run.w + 24, 90);
    let itemX = run.x;
    let itemH = Math.max(run.h + 4, run.fontSize * 1.25 + 4);

    if (tAngle === 0) {
      const sameRowRuns = sameAngleRuns.filter(
        (o) => Math.abs(o.baselineY - run.baselineY) <= run.fontSize * 0.6
      );
      const leftSib = sameRowRuns
        .filter((o) => o.x + o.w <= run.x + 2)
        .sort((a, b) => (b.x + b.w) - (a.x + a.w))[0];
      const rightSib = sameRowRuns
        .filter((o) => o.x >= run.x + run.w - 2)
        .sort((a, b) => a.x - b.x)[0];

      let leftBound = leftSib ? leftSib.x + leftSib.w + 10 : 24;
      let rightBound = rightSib ? rightSib.x - 10 : dims.width - 24;
      for (const vl of vecCtx.vertLines) {
        if (run.baselineY >= vl.y1 - 2 && run.baselineY <= vl.y2 + 2) {
          if (vl.x <= run.x + 1 && vl.x + 4 > leftBound) leftBound = vl.x + 4;
          if (vl.x >= run.x + run.w - 1 && vl.x - 4 < rightBound) rightBound = vl.x - 4;
        }
      }

      if (align === 'center') {
        const midX = run.x + run.w / 2;
        const halfSpan = Math.max((run.w + 48) / 2, Math.min(midX - leftBound, rightBound - midX));
        itemW = Math.min(dims.width - 16, Math.max(120, halfSpan * 2));
        itemX = Math.max(0, Math.min(dims.width - itemW, midX - itemW / 2));
      } else if (align === 'right') {
        const rightEdge = run.x + run.w;
        itemW = Math.min(dims.width - 16, Math.max(run.w + 36, rightEdge - leftBound));
        itemX = Math.max(0, rightEdge - itemW);
      } else {
        itemW = Math.max(run.w + 24, Math.min(dims.width - itemX - 8, rightBound - itemX));
      }
    } else {
      align = 'left';
      alignedY = run.y;
      itemX = run.x;
      itemW = Math.max(run.w, 16);
      itemH = Math.max(run.h, 16);
    }

    // Estimar interlineado hacia la línea inferior si existe en la misma columna
    let lineHeightMult = 1.25;
    if (belowSib && Math.abs(belowSib.fontSize - run.fontSize) <= 1.5) {
      const ratio = (belowSib.baselineY - run.baselineY) / run.fontSize;
      if (ratio >= 1.0 && ratio <= 2.2) {
        lineHeightMult = Number(ratio.toFixed(2));
      }
    }

    const famLabel = fontEngine.getFamilyInfo(famId).label;
    return {
      x: itemX,
      y: alignedY,
      w: itemW,
      h: itemH,
      textAngle: tAngle,
      advW: runAdvW,
      origAnchorX: run.anchorX ?? run.x,
      origAnchorY: run.anchorY ?? run.baselineY,
      origBoxX: itemX,
      origBoxY: alignedY,
      fontFamily: famId,
      bold: fi.bold,
      italic: fi.italic,
      underline,
      strikethrough,
      align,
      letterSpacing,
      lineHeightMult,
      fontSize: run.fontSize,
      color: textColor,
      opaqueBg: true,
      bgMode,
      bgColor,
      bgPatchDataUrl: bgPatchInfo ? bgPatchInfo.dataUrl : null,
      origCover: finalCover,
      detectedFontName: fi.detectedFontName,
      mappedFontLabel: famLabel,
      rawFontName: fi.rawFontName,
      detectedStyle: {
        fontFamily: famId,
        bold: fi.bold,
        italic: fi.italic,
        underline,
        strikethrough,
        align,
        letterSpacing,
        lineHeightMult,
        fontSize: run.fontSize,
        color: textColor,
        opaqueBg: true,
        bgMode,
        bgColor,
        bgPatchDataUrl: bgPatchInfo ? bgPatchInfo.dataUrl : null,
        detectedFontName: fi.detectedFontName,
        mappedFontLabel: famLabel,
      },
    };
  }

  /**
   * Busca el bloque de texto vecino más cercano al punto (pt.x, pt.y) para heredar
   * automáticamente fuente, tamaño, color, estilos e interlineado al añadir texto nuevo.
   */
  async function findNearestNeighborStyle(page, pt) {
    const runs = await extractPageTextRuns(page);
    if (!runs.length) return null;

    let bestRun = null;
    let bestScore = Infinity;

    for (const r of runs) {
      const rCx = Math.max(r.x, Math.min(r.x + r.w, pt.x));
      const rCy = r.y + r.h / 2;
      const dx = Math.abs(pt.x - rCx);
      const dy = Math.abs(pt.y - rCy);
      // Priorizar vecinos en la misma fila horizontal o inmediatamente arriba/abajo en la columna
      const sameRowBonus = dy <= r.fontSize * 1.2 ? 0.55 : 1.0;
      const dist = Math.hypot(dx, dy * 1.15) * sameRowBonus;
      if (dist < bestScore) {
        bestScore = dist;
        bestRun = r;
      }
    }

    if (!bestRun || bestScore > 260) return null;
    return await analyzeRunAesthetics(page, bestRun);
  }

  function loadImageCached(dataUrl) {
    if (editorState.imageCache.has(dataUrl)) {
      return Promise.resolve(editorState.imageCache.get(dataUrl));
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        editorState.imageCache.set(dataUrl, img);
        resolve(img);
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function createBlankPageEntry() {
    return {
      id: shared.generateId(),
      type: 'blank',
      sourceId: null,
      srcPageIndex: 0,
      baseBox: { x: 0, y: 0, width: shared.A4_WIDTH_PT, height: shared.A4_HEIGHT_PT },
      baseRotation: 0,
      extraRotation: 0,
      items: [],
    };
  }

  function resetDocumentWithBlank() {
    clearError();
    const blank = createBlankPageEntry();
    editorState.pages = [blank];
    editorState.activePageId = blank.id;
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    editorState.historyStack = [];
    editorState.redoStack = [];
    pushHistorySnapshot();
    renderEditorAll();
  }

  function cleanupOrphanSources() {
    const usedIds = new Set(editorState.pages.map((p) => p.sourceId).filter(Boolean));
    for (const [sid, src] of editorState.sources.entries()) {
      if (!usedIds.has(sid)) {
        try {
          src.pdfJsDoc?.destroy?.().catch(() => {});
        } catch {
          // Ignorar errores de limpieza de worker
        }
        editorState.sources.delete(sid);
      }
    }
  }

  function clearDocument() {
    commitInlineTextIfAny();
    clearError();
    editorState.sources.forEach((src) => {
      try {
        src.pdfJsDoc?.destroy?.().catch(() => {});
      } catch {
        // Ignorar errores de limpieza de worker
      }
    });
    editorState.sources.clear();
    editorState.pages = [];
    editorState.activePageId = null;
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    editorState.textRunsCache.clear();
    editorState.pageVectorCache.clear();
    editorState.sampleCanvasCache.clear();
    editorState.thumbCache.clear();
    editorState.searchMatches = [];
    editorState.activeMatchIndex = -1;
    editorState.historyStack = [];
    editorState.redoStack = [];
    editorState.editingTextId = null;
    els.inlineTextarea.hidden = true;
    els.searchPanel.hidden = true;
    els.findInput.value = '';
    els.replaceInput.value = '';
    els.searchCount.textContent = '0 / 0';
    els.outputFilename.value = 'Documento_Editado.pdf';
    els.footerNote.textContent = 'Todas las ediciones se exportan localmente sin pérdida vectorial.';
    renderEditorAll();
  }

  async function importFilesToEditor(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    clearError();
    const hadPages = editorState.pages.length > 0;
    const errors = [];
    const newPages = [];
    let firstFileName = '';

    for (const file of files) {
      try {
        const lower = file.name.toLowerCase();
        const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
        const isImg =
          file.type === 'image/jpeg' ||
          file.type === 'image/png' ||
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg') ||
          lower.endsWith('.png');
        if (!isPdf && !isImg) {
          throw new Error(`Formato no compatible en "${file.name}". Usa PDF, JPG o PNG.`);
        }
        const pdfBytes = isImg
          ? await shared.convertImageFileToPdfBytes(file)
          : new Uint8Array(await file.arrayBuffer());
        let pdfDoc;
        try {
          pdfDoc = await window.PDFLib.PDFDocument.load(pdfBytes);
        } catch (loadErr) {
          const msg = String(loadErr?.message || loadErr || '').toLowerCase();
          if (msg.includes('encrypt') || msg.includes('password') || loadErr?.name === 'EncryptedPDFError') {
            throw new Error(`"${file.name}" está protegido con contraseña o encriptado y no puede editarse sin desbloquearlo primero.`);
          }
          throw new Error(`No se pudo abrir "${file.name}" (archivo dañado o inválido).`);
        }

        let pdfJsDoc;
        try {
          pdfJsDoc = await shared.openPdfJsDocument(pdfBytes);
        } catch (jsErr) {
          if (jsErr?.name === 'PasswordException') {
            throw new Error(`"${file.name}" solicita contraseña para abrirse.`);
          }
          throw jsErr;
        }

        const sourceId = shared.generateId();
        editorState.sources.set(sourceId, { id: sourceId, name: file.name, pdfBytes, pdfJsDoc });
        if (!firstFileName) firstFileName = file.name;

        const count = pdfDoc.getPageCount();
        for (let i = 0; i < count; i += 1) {
          const p = pdfDoc.getPage(i);
          newPages.push({
            id: shared.generateId(),
            type: 'pdf',
            sourceId,
            srcPageIndex: i,
            baseBox: shared.getEffectivePageBox(p),
            baseRotation: shared.normalizeRotation(p.getRotation().angle),
            extraRotation: 0,
            items: [],
          });
        }
      } catch (err) {
        errors.push(err.message || `Error al abrir "${file.name}".`);
      }
    }

    if (newPages.length > 0) {
      editorState.pages.push(...newPages);
      if (!editorState.activePageId) {
        editorState.activePageId = newPages[0].id;
        editorState.zoomMode = 'fit';
      }
      if (!hadPages && firstFileName) {
        const stem = firstFileName.replace(/\.[^.]+$/, '');
        els.outputFilename.value = `${stem}_Editado.pdf`;
      }
      editorState.cachedPageRender = null;
      pushHistorySnapshot();
      renderEditorAll();
      if (!els.searchPanel.hidden && els.findInput.value.trim()) {
        runSearch();
      }
    }

    if (errors.length > 0) showError(errors.join(' '));
  }

  function selectPage(pageId) {
    commitInlineTextIfAny();
    const target = editorState.pages.find((p) => p.id === pageId);
    if (!target) return;
    editorState.activePageId = target.id;
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    renderEditorAll();
  }

  function rotatePoint90(px, py, oldW, oldH, clockwise) {
    return clockwise
      ? { x: oldH - py, y: px }
      : { x: py, y: oldW - px };
  }

  function rotateItemWithPage(item, oldW, oldH, clockwise) {
    if (item.kind === 'ink') {
      item.points = item.points.map((pt) => rotatePoint90(pt.x, pt.y, oldW, oldH, clockwise));
      return;
    }
    if (item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow')) {
      const p1 = rotatePoint90(item.x1, item.y1, oldW, oldH, clockwise);
      const p2 = rotatePoint90(item.x2, item.y2, oldW, oldH, clockwise);
      item.x1 = p1.x;
      item.y1 = p1.y;
      item.x2 = p2.x;
      item.y2 = p2.y;
      return;
    }
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    const rc = rotatePoint90(cx, cy, oldW, oldH, clockwise);
    const swap = item.kind !== 'text';
    const nw = swap ? item.h : item.w;
    const nh = swap ? item.w : item.h;
    item.w = nw;
    item.h = nh;
    item.x = rc.x - nw / 2;
    item.y = rc.y - nh / 2;
    if (item.origCover) {
      const oc = item.origCover;
      const ocCenter = rotatePoint90(oc.x + oc.w / 2, oc.y + oc.h / 2, oldW, oldH, clockwise);
      const ocW = oc.h;
      const ocH = oc.w;
      item.origCover = {
        x: ocCenter.x - ocW / 2,
        y: ocCenter.y - ocH / 2,
        w: ocW,
        h: ocH,
      };
      if (item.bgMode === 'patch') {
        item.bgPatchDataUrl = null;
        item.bgMode = 'solid';
      }
    }
  }

  function rotatePageBy(pageId, deltaDeg) {
    const page = editorState.pages.find((p) => p.id === pageId);
    if (!page) return;
    commitInlineTextIfAny();
    const dims = getPageVisualDims(page);
    const clockwise = deltaDeg > 0;
    page.items.forEach((it) => rotateItemWithPage(it, dims.width, dims.height, clockwise));
    page.extraRotation = shared.normalizeRotation(page.extraRotation + deltaDeg);
    editorState.cachedPageRender = null;
    pushHistorySnapshot();
    renderEditorAll();
  }

  function insertBlankPageAfter(pageId) {
    commitInlineTextIfAny();
    const idx = pageId ? editorState.pages.findIndex((p) => p.id === pageId) : editorState.pages.length - 1;
    const blank = createBlankPageEntry();
    editorState.pages.splice(idx + 1, 0, blank);
    editorState.activePageId = blank.id;
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    pushHistorySnapshot();
    renderEditorAll();
  }

  function duplicatePage(pageId) {
    commitInlineTextIfAny();
    const idx = editorState.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
    const copy = JSON.parse(JSON.stringify(editorState.pages[idx]));
    copy.id = shared.generateId();
    copy.items = copy.items.map((it) => ({ ...it, id: shared.generateId() }));
    editorState.pages.splice(idx + 1, 0, copy);
    editorState.activePageId = copy.id;
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    pushHistorySnapshot();
    renderEditorAll();
  }

  function deletePage(pageId) {
    commitInlineTextIfAny();
    const idx = editorState.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
    editorState.pages.splice(idx, 1);
    cleanupOrphanSources();
    if (editorState.activePageId === pageId) {
      const next = editorState.pages[idx] || editorState.pages[idx - 1] || null;
      editorState.activePageId = next ? next.id : null;
    }
    editorState.selectedItemId = null;
    editorState.cachedPageRender = null;
    pushHistorySnapshot();
    renderEditorAll();
  }

  function movePageBy(pageId, delta) {
    const idx = editorState.pages.findIndex((p) => p.id === pageId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= editorState.pages.length) return;
    const [moved] = editorState.pages.splice(idx, 1);
    editorState.pages.splice(target, 0, moved);
    pushHistorySnapshot();
    renderEditorAll();
  }

  function selectTool(tool) {
    commitInlineTextIfAny();
    editorState.activeTool = tool;
    els.toolButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tool === tool);
    });
    if (tool === 'sign' && editorState.savedSignatures.length === 0) {
      openSignatureModal();
    }
    updateInteractionCursor();
    renderInteractionHandles();
    renderInspector();
  }

  function updateInteractionCursor() {
    const t = editorState.activeTool;
    let cursor = 'default';
    if (t === 'text' || t === 'edit-text') cursor = 'text';
    else if (t !== 'select') cursor = 'crosshair';
    els.interactionLayer.dataset.cursor = cursor;
    els.interactionLayer.dataset.showTextHints = t === 'edit-text' ? 'true' : 'false';
  }

  async function renderThumbForPage(page, canvas) {
    const dims = getPageVisualDims(page);
    const key = `${page.id}|${page.sourceId || 'blank'}|${page.srcPageIndex}|${dims.totalRot}`;
    let cached = lruGet(editorState.thumbCache, key);
    if (!cached) {
      const scale = Math.min(118 / dims.width, 150 / dims.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(dims.width * scale * dpr));
      off.height = Math.max(1, Math.round(dims.height * scale * dpr));
      const ctx = off.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (page.type === 'pdf') {
        const src = editorState.sources.get(page.sourceId);
        if (src) {
          const pdfPage = await src.pdfJsDoc.getPage(page.srcPageIndex + 1);
          const vp = pdfPage.getViewport({ scale, rotation: dims.totalRot });
          await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dims.width * scale, dims.height * scale);
      }
      cached = { canvas: off, cssW: dims.width * scale, cssH: dims.height * scale };
      lruSet(editorState.thumbCache, key, cached, MAX_THUMB_CACHE);
    }
    canvas.width = cached.canvas.width;
    canvas.height = cached.canvas.height;
    canvas.style.width = `${cached.cssW}px`;
    canvas.style.height = `${cached.cssH}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(cached.canvas, 0, 0);
  }

  function syncDocumentSummary() {
    const page = getActivePage();
    const hasPages = editorState.pages.length > 0 && page;
    if (!hasPages) {
      els.docMeta.textContent = 'Sin documento';
      els.exportSummary.textContent = '0 páginas · 0 ediciones';
      syncZoomReadout();
      return;
    }
    const idx = getActivePageIndex();
    const totalEdits = editorState.pages.reduce((sum, p) => sum + p.items.length, 0);
    els.docMeta.textContent = `${editorState.pages.length} ${editorState.pages.length === 1 ? 'pág.' : 'págs.'}`;
    els.pageIndicator.textContent = `Página ${idx + 1} de ${editorState.pages.length}`;
    els.exportSummary.textContent = `${editorState.pages.length} ${editorState.pages.length === 1 ? 'página' : 'págs.'} · ${totalEdits} ${totalEdits === 1 ? 'edición' : 'ediciones'}`;
    els.pageDelBtn.disabled = editorState.pages.length <= 1;
    syncZoomReadout();
  }

  function renderThumbsPanel() {
    const total = editorState.pages.length;
    els.pageCount.textContent = String(total);
    syncDocumentSummary();
    if (editorState.thumbObserver) {
      editorState.thumbObserver.disconnect();
      editorState.thumbObserver = null;
    }
    els.thumbsList.innerHTML = '';
    if (total === 0) {
      els.thumbsList.appendChild(els.thumbsEmpty);
      return;
    }

    const useLazyObserver = total > 20 && typeof IntersectionObserver === 'function';
    if (useLazyObserver) {
      editorState.thumbObserver = new IntersectionObserver(
        (entries) => {
          for (const ent of entries) {
            if (!ent.isIntersecting) continue;
            const li = ent.target;
            const pid = li.dataset.pageId;
            const pg = editorState.pages.find((p) => p.id === pid);
            const cv = li.querySelector('canvas');
            if (pg && cv && !cv.dataset.rendered) {
              cv.dataset.rendered = '1';
              renderThumbForPage(pg, cv).catch(() => {});
            }
            editorState.thumbObserver?.unobserve(li);
          }
        },
        { root: els.thumbsList, rootMargin: '160px' }
      );
    }

    editorState.pages.forEach((page, idx) => {
      const li = document.createElement('li');
      li.className = `editor-thumb-item${page.id === editorState.activePageId ? ' is-active' : ''}`;
      li.dataset.pageId = page.id;
      li.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        selectPage(page.id);
      });

      const box = document.createElement('div');
      box.className = 'editor-thumb-canvas-box';
      const canvas = document.createElement('canvas');
      box.appendChild(canvas);
      if (useLazyObserver) {
        editorState.thumbObserver.observe(li);
      } else {
        renderThumbForPage(page, canvas).catch(() => {});
      }

      const footer = document.createElement('div');
      footer.className = 'editor-thumb-footer';
      const label = document.createElement('span');
      label.textContent = page.items.length ? `${idx + 1} (${page.items.length})` : String(idx + 1);

      const actions = document.createElement('div');
      actions.className = 'editor-thumb-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = 'Subir página';
      upBtn.disabled = idx === 0;
      upBtn.textContent = '↑';
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePageBy(page.id, -1);
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.title = 'Bajar página';
      downBtn.disabled = idx === total - 1;
      downBtn.textContent = '↓';
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePageBy(page.id, 1);
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      footer.appendChild(label);
      footer.appendChild(actions);

      li.appendChild(box);
      li.appendChild(footer);
      els.thumbsList.appendChild(li);
    });
  }

  async function renderActivePdfPage() {
    const page = getActivePage();
    const hasPages = editorState.pages.length > 0 && page;
    els.empty.hidden = Boolean(hasPages);
    els.canvasShell.hidden = !hasPages;
    els.clearDocBtn.hidden = !hasPages;
    els.searchToggleBtn.disabled = !hasPages;
    els.zoomOutBtn.disabled = !hasPages;
    els.zoomFitBtn.disabled = !hasPages;
    els.zoomInBtn.disabled = !hasPages;
    els.downloadBtn.disabled = !hasPages || editorState.isExporting;
    syncDocumentSummary();

    if (!hasPages) {
      return;
    }

    const mySeq = ++editorState.renderSeq;
    const dims = getPageVisualDims(page);

    let cssScale = editorState.zoomScale;
    if (editorState.zoomMode === 'fit') {
      const availW = Math.max(260, els.canvasWrap.clientWidth - 56);
      const availH = Math.max(260, els.canvasWrap.clientHeight - 40);
      cssScale = Math.min(availW / dims.width, availH / dims.height, 2.0);
      editorState.zoomScale = cssScale;
    }
    syncZoomReadout();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cacheKey = `${page.id}|${dims.totalRot}|${cssScale.toFixed(4)}|${dpr}`;

    if (!editorState.cachedPageRender || editorState.cachedPageRender.key !== cacheKey) {
      const widthCss = dims.width * cssScale;
      const heightCss = dims.height * cssScale;
      const pxW = Math.max(1, Math.round(widthCss * dpr));
      const pxH = Math.max(1, Math.round(heightCss * dpr));
      const off = document.createElement('canvas');
      off.width = pxW;
      off.height = pxH;
      const offCtx = off.getContext('2d');
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (page.type === 'pdf') {
        const src = editorState.sources.get(page.sourceId);
        const pdfPage = await src.pdfJsDoc.getPage(page.srcPageIndex + 1);
        const vp = pdfPage.getViewport({ scale: cssScale, rotation: dims.totalRot });
        await pdfPage.render({ canvasContext: offCtx, viewport: vp }).promise;
      } else {
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, widthCss, heightCss);
      }

      if (mySeq !== editorState.renderSeq) return;
      editorState.cachedPageRender = {
        key: cacheKey,
        canvas: off,
        widthCss,
        heightCss,
        pixelWidth: pxW,
        pixelHeight: pxH,
        visualW: dims.width,
        visualH: dims.height,
        scale: cssScale,
        dpr,
      };
    }

    const cached = editorState.cachedPageRender;
    els.sheet.style.width = `${cached.widthCss}px`;
    els.sheet.style.height = `${cached.heightCss}px`;

    els.pdfCanvas.width = cached.pixelWidth;
    els.pdfCanvas.height = cached.pixelHeight;
    els.pdfCanvas.style.width = `${cached.widthCss}px`;
    els.pdfCanvas.style.height = `${cached.heightCss}px`;
    const pCtx = els.pdfCanvas.getContext('2d');
    pCtx.setTransform(1, 0, 0, 1, 0, 0);
    pCtx.drawImage(cached.canvas, 0, 0);

    els.overlayCanvas.width = cached.pixelWidth;
    els.overlayCanvas.height = cached.pixelHeight;
    els.overlayCanvas.style.width = `${cached.widthCss}px`;
    els.overlayCanvas.style.height = `${cached.heightCss}px`;

    await renderOverlayCanvas();
    await renderInteractionHandles();
  }

  function getArrowHeadPoints(x1, y1, x2, y2, headLen) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const spread = Math.PI / 7;
    return {
      leftX: x2 - headLen * Math.cos(angle - spread),
      leftY: y2 - headLen * Math.sin(angle - spread),
      rightX: x2 - headLen * Math.cos(angle + spread),
      rightY: y2 - headLen * Math.sin(angle + spread),
    };
  }

  async function drawItemOnCanvas(ctx, item) {
    if (item.kind === 'whiteout') {
      ctx.save();
      ctx.globalAlpha = item.opacity ?? 1;
      ctx.fillStyle = item.color || '#FFFFFF';
      ctx.fillRect(item.x, item.y, item.w, item.h);
      if (item.borderWidth > 0) {
        ctx.strokeStyle = item.borderColor || '#E5E7EB';
        ctx.lineWidth = item.borderWidth;
        ctx.strokeRect(item.x, item.y, item.w, item.h);
      }
      ctx.restore();
      return;
    }

    if (item.kind === 'annotate') {
      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.fillStyle = item.color;
      if (item.subkind === 'highlight') {
        ctx.globalAlpha = item.opacity ?? 0.35;
        ctx.fillRect(item.x, item.y, item.w, item.h);
      } else if (item.subkind === 'underline') {
        ctx.globalAlpha = item.opacity ?? 0.9;
        ctx.lineWidth = item.strokeWidth || 1.8;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y + item.h);
        ctx.lineTo(item.x + item.w, item.y + item.h);
        ctx.stroke();
      } else if (item.subkind === 'strike') {
        ctx.globalAlpha = item.opacity ?? 0.9;
        ctx.lineWidth = item.strokeWidth || 1.8;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y + item.h / 2);
        ctx.lineTo(item.x + item.w, item.y + item.h / 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (item.kind === 'ink') {
      if (!item.points || item.points.length < 2) return;
      ctx.save();
      ctx.globalAlpha = item.opacity ?? (item.highlight ? 0.38 : 1);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.strokeWidth || 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i += 1) {
        ctx.lineTo(item.points[i].x, item.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (item.kind === 'shape') {
      ctx.save();
      ctx.globalAlpha = item.opacity ?? 1;
      ctx.strokeStyle = item.color || '#DC2626';
      ctx.lineWidth = item.strokeWidth || 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (item.subkind === 'rect') {
        if (item.fillEnabled) {
          ctx.fillStyle = item.fillColor || '#FFFFFF';
          ctx.fillRect(item.x, item.y, item.w, item.h);
        }
        ctx.strokeRect(item.x, item.y, item.w, item.h);
      } else if (item.subkind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(
          item.x + item.w / 2,
          item.y + item.h / 2,
          Math.max(1, item.w / 2),
          Math.max(1, item.h / 2),
          0,
          0,
          Math.PI * 2
        );
        if (item.fillEnabled) {
          ctx.fillStyle = item.fillColor || '#FFFFFF';
          ctx.fill();
        }
        ctx.stroke();
      } else if (item.subkind === 'line' || item.subkind === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);
        ctx.stroke();
        if (item.subkind === 'arrow') {
          const head = getArrowHeadPoints(item.x1, item.y1, item.x2, item.y2, Math.max(8, (item.strokeWidth || 2) * 4));
          ctx.beginPath();
          ctx.moveTo(head.leftX, head.leftY);
          ctx.lineTo(item.x2, item.y2);
          ctx.lineTo(head.rightX, head.rightY);
          ctx.stroke();
        }
      } else if (item.subkind === 'check') {
        ctx.beginPath();
        ctx.moveTo(item.x + item.w * 0.16, item.y + item.h * 0.54);
        ctx.lineTo(item.x + item.w * 0.42, item.y + item.h * 0.8);
        ctx.lineTo(item.x + item.w * 0.84, item.y + item.h * 0.22);
        ctx.stroke();
      } else if (item.subkind === 'cross') {
        ctx.beginPath();
        ctx.moveTo(item.x + item.w * 0.2, item.y + item.h * 0.2);
        ctx.lineTo(item.x + item.w * 0.8, item.y + item.h * 0.8);
        ctx.moveTo(item.x + item.w * 0.8, item.y + item.h * 0.2);
        ctx.lineTo(item.x + item.w * 0.2, item.y + item.h * 0.8);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (item.kind === 'image') {
      try {
        const img = await loadImageCached(item.dataUrl);
        ctx.save();
        ctx.globalAlpha = item.opacity ?? 1;
        ctx.drawImage(img, item.x, item.y, item.w, item.h);
        ctx.restore();
      } catch {
        // Ignorar imagen fallida en vista previa
      }
      return;
    }

    if (item.kind === 'link') {
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
      ctx.fillRect(item.x, item.y, item.w, item.h);
      ctx.strokeRect(item.x, item.y, item.w, item.h);
      ctx.restore();
      return;
    }

    if (item.kind === 'text') {
      const famId = fontEngine.resolveFamilyId(item.fontFamily);
      const font = await fontEngine.getMetricsFont(famId, item.bold, item.italic);
      const pad = item.fromDetectedRun ? 0 : 2;
      const isRotatedText = Boolean(item.textAngle && item.textAngle !== 0);
      const wrapSpan = isRotatedText ? Math.max(item.advW || 100, item.w, item.h) : Math.max(20, item.w - pad * 2);
      const innerW = wrapSpan;
      const lines = wrapTextLines(item.text, innerW, item.fontSize, font);
      const asc = font.heightAtSize(item.fontSize, { descender: false });
      const lineMult = item.lineHeightMult || 1.25;
      const lineH = item.fontSize * lineMult;
      const neededH = isRotatedText ? item.h : Math.max(item.h, pad * 2 + lines.length * lineH);
      item.h = neededH;

      const ls = item.letterSpacing || 0;
      const align = isRotatedText ? 'left' : (item.align || 'left');
      const lineCoords = lines.map((line) => {
        const lineW = measureTrackedTextWidth(line, item.fontSize, font, ls);
        let lineX = isRotatedText ? 0 : item.x + pad;
        if (!isRotatedText) {
          if (align === 'center') lineX = item.x + pad + Math.max(0, (innerW - lineW) / 2);
          else if (align === 'right') lineX = item.x + pad + Math.max(0, innerW - lineW);
        }
        return { line, lineX, lineW };
      });

      ctx.save();
      ctx.globalAlpha = item.opacity ?? 1;
      const hasBg = item.opaqueBg && item.bgMode !== 'none';
      if (hasBg) {
        const cover = getTextCoverageBox(item, pad, lineCoords, neededH);
        let drewPatch = false;
        if (item.bgMode === 'patch' && item.bgPatchDataUrl) {
          try {
            const patchImg = await loadImageCached(item.bgPatchDataUrl);
            ctx.drawImage(patchImg, cover.x, cover.y, cover.w, cover.h);
            drewPatch = true;
          } catch {
            drewPatch = false;
          }
        }
        if (!drewPatch) {
          ctx.fillStyle = item.bgColor || '#FFFFFF';
          ctx.fillRect(cover.x, cover.y, cover.w, cover.h);
        }
      }

      if (editorState.editingTextId !== item.id) {
        ctx.font = fontEngine.getCanvasFontCss(famId, item.bold, item.italic, item.fontSize);
        ctx.fillStyle = item.color || '#1C1C1E';
        ctx.strokeStyle = item.color || '#1C1C1E';
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';

        if (isRotatedText) {
          const dx = item.x - (item.origBoxX ?? item.x);
          const dy = item.y - (item.origBoxY ?? item.y);
          const ax = (item.origAnchorX ?? item.x) + dx;
          const ay = (item.origAnchorY ?? item.y) + dy;
          ctx.translate(ax, ay);
          ctx.rotate((item.textAngle * Math.PI) / 180);
        }

        lineCoords.forEach(({ line, lineX, lineW }, idx) => {
          const baselineY = isRotatedText ? idx * lineH : item.y + pad + asc + idx * lineH;
          if (line) {
            if (Math.abs(ls) >= 0.04) {
              let cursorX = lineX;
              for (const ch of line) {
                ctx.fillText(ch, cursorX, baselineY);
                cursorX += font.widthOfTextAtSize(ch, item.fontSize) + ls;
              }
            } else {
              ctx.fillText(line, lineX, baselineY);
            }
          }
          if (item.underline && line.trim()) {
            const uy = baselineY + Math.max(1.1, item.fontSize * 0.12);
            ctx.lineWidth = Math.max(0.8, item.fontSize * 0.07);
            ctx.beginPath();
            ctx.moveTo(lineX, uy);
            ctx.lineTo(lineX + lineW, uy);
            ctx.stroke();
          }
          if (item.strikethrough && line.trim()) {
            const sy = baselineY - asc * 0.34;
            ctx.lineWidth = Math.max(0.8, item.fontSize * 0.07);
            ctx.beginPath();
            ctx.moveTo(lineX, sy);
            ctx.lineTo(lineX + lineW, sy);
            ctx.stroke();
          }
        });
      }
      ctx.restore();
    }
  }

  async function renderOverlayCanvas() {
    const page = getActivePage();
    const cached = editorState.cachedPageRender;
    if (!page || !cached) return;

    const ctx = els.overlayCanvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, els.overlayCanvas.width, els.overlayCanvas.height);

    ctx.save();
    ctx.scale(cached.dpr * cached.scale, cached.dpr * cached.scale);
    for (const item of page.items) {
      await drawItemOnCanvas(ctx, item);
    }
    ctx.restore();
  }

  function getItemBounds(item) {
    if (item.kind === 'ink') {
      if (!item.points?.length) return { x: 0, y: 0, w: 0, h: 0 };
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of item.points) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
      const pad = (item.strokeWidth || 2.5) / 2 + 2;
      return { x: minX - pad, y: minY - pad, w: Math.max(8, maxX - minX + pad * 2), h: Math.max(8, maxY - minY + pad * 2) };
    }
    if (item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow')) {
      const minX = Math.min(item.x1, item.x2);
      const minY = Math.min(item.y1, item.y2);
      return { x: minX - 4, y: minY - 4, w: Math.abs(item.x2 - item.x1) + 8, h: Math.abs(item.y2 - item.y1) + 8 };
    }
    return { x: item.x, y: item.y, w: item.w, h: item.h };
  }

  async function renderInteractionHandles() {
    const page = getActivePage();
    const cached = editorState.cachedPageRender;
    els.interactionLayer.innerHTML = '';
    if (!page || !cached) return;

    const scale = cached.scale;
    const runs = await extractPageTextRuns(page);
    const activeMatch = editorState.searchMatches[editorState.activeMatchIndex] || null;

    if (editorState.activeTool === 'edit-text' || editorState.searchMatches.length > 0) {
      for (const run of runs) {
        const div = document.createElement('div');
        const isMatch = editorState.searchMatches.some(
          (m) => m.pageId === page.id && Math.abs(m.x - run.x) < 1 && Math.abs(m.y - run.y) < 1
        );
        div.className = `editor-text-hit${isMatch ? ' is-search-match' : ''}`;
        if (activeMatch && activeMatch.pageId === page.id && Math.abs(activeMatch.x - run.x) < 1 && Math.abs(activeMatch.y - run.y) < 1) {
          div.style.boxShadow = '0 0 0 2px #1C1C1E';
        }
        div.style.left = `${run.x * scale}px`;
        div.style.top = `${run.y * scale}px`;
        div.style.width = `${run.w * scale}px`;
        div.style.height = `${run.h * scale}px`;
        els.interactionLayer.appendChild(div);
      }
    }

    const sel = getSelectedItem();
    if (!sel || editorState.editingTextId === sel.id) return;

    if (sel.kind === 'shape' && (sel.subkind === 'line' || sel.subkind === 'arrow')) {
      const h1 = document.createElement('div');
      h1.className = 'editor-line-handle';
      h1.dataset.handle = 'start';
      h1.style.left = `${sel.x1 * scale}px`;
      h1.style.top = `${sel.y1 * scale}px`;

      const h2 = document.createElement('div');
      h2.className = 'editor-line-handle';
      h2.dataset.handle = 'end';
      h2.style.left = `${sel.x2 * scale}px`;
      h2.style.top = `${sel.y2 * scale}px`;

      els.interactionLayer.appendChild(h1);
      els.interactionLayer.appendChild(h2);
      return;
    }

    const b = getItemBounds(sel);
    const box = document.createElement('div');
    box.className = 'editor-select-box';
    box.style.left = `${b.x * scale}px`;
    box.style.top = `${b.y * scale}px`;
    box.style.width = `${b.w * scale}px`;
    box.style.height = `${b.h * scale}px`;

    if (sel.kind !== 'ink') {
      for (const dir of ['nw', 'ne', 'sw', 'se']) {
        const h = document.createElement('div');
        h.className = 'editor-handle';
        h.dataset.handle = dir;
        box.appendChild(h);
      }
    }
    els.interactionLayer.appendChild(box);
  }

  async function startInlineTextEdit(item) {
    const cached = editorState.cachedPageRender;
    if (!item || !cached) return;
    const famId = fontEngine.resolveFamilyId(item.fontFamily);
    await fontEngine.ensureCanvasFont(famId, item.bold, item.italic);

    editorState.editingTextId = item.id;
    editorState.selectedItemId = item.id;

    const ta = els.inlineTextarea;
    const scale = cached.scale;
    const stack = fontEngine.getCanvasFontStack(famId);
    const bg = item.opaqueBg ? item.bgColor || '#FFFFFF' : 'rgba(255, 255, 255, 0.94)';
    const darkBg = item.opaqueBg && isDarkHex(bg);
    const deco = [];
    if (item.underline) deco.push('underline');
    if (item.strikethrough) deco.push('line-through');

    ta.value = item.text;
    ta.style.left = `${item.x * scale}px`;
    ta.style.top = `${item.y * scale}px`;
    ta.style.width = `${Math.max(80, item.w * scale)}px`;
    ta.style.minHeight = `${Math.max(24, item.h * scale)}px`;
    ta.style.padding = item.fromDetectedRun ? '0px 2px' : '2px 3px';
    ta.style.fontFamily = stack;
    ta.style.fontSize = `${item.fontSize * scale}px`;
    ta.style.lineHeight = String(item.lineHeightMult || 1.25);
    ta.style.fontWeight = item.bold ? '700' : '400';
    ta.style.fontStyle = item.italic ? 'italic' : 'normal';
    ta.style.textAlign = item.align || 'left';
    ta.style.textDecoration = deco.length ? deco.join(' ') : 'none';
    ta.style.letterSpacing = item.letterSpacing ? `${(item.letterSpacing * scale).toFixed(2)}px` : 'normal';
    ta.style.color = item.color || '#1C1C1E';
    ta.style.background = bg;
    ta.style.borderColor = darkBg ? '#FFFFFF' : '#1C1C1E';
    ta.hidden = false;

    renderOverlayCanvas();
    renderInteractionHandles();
    renderInspector();
    ta.focus();
    ta.select();
  }

  function commitInlineTextIfAny() {
    if (!editorState.editingTextId) return;
    const page = getActivePage();
    const item = page?.items.find((x) => x.id === editorState.editingTextId);
    const val = els.inlineTextarea.value;
    editorState.editingTextId = null;
    els.inlineTextarea.hidden = true;

    if (item && page) {
      if (!val.trim()) {
        page.items = page.items.filter((x) => x.id !== item.id);
        editorState.selectedItemId = null;
      } else {
        item.text = val;
      }
      pushHistorySnapshot();
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
    }
  }

  function canvasCoordsFromEvent(e) {
    const rect = els.interactionLayer.getBoundingClientRect();
    const scale = editorState.cachedPageRender?.scale || 1;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    return {
      x: Math.max(0, Math.min(editorState.cachedPageRender.visualW, x)),
      y: Math.max(0, Math.min(editorState.cachedPageRender.visualH, y)),
    };
  }

  function hitTestPageItem(page, pt) {
    for (let i = page.items.length - 1; i >= 0; i -= 1) {
      const it = page.items[i];
      if (it.kind === 'shape' && (it.subkind === 'line' || it.subkind === 'arrow')) {
        const minX = Math.min(it.x1, it.x2) - 6;
        const maxX = Math.max(it.x1, it.x2) + 6;
        const minY = Math.min(it.y1, it.y2) - 6;
        const maxY = Math.max(it.y1, it.y2) + 6;
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) return it;
      } else {
        const b = getItemBounds(it);
        if (pt.x >= b.x - 4 && pt.x <= b.x + b.w + 4 && pt.y >= b.y - 4 && pt.y <= b.y + b.h + 4) {
          return it;
        }
      }
    }
    return null;
  }

  function makeBoxFromPoints(p1, p2, minSize = 10) {
    const x = Math.min(p1.x, p2.x);
    const y = Math.min(p1.y, p2.y);
    const w = Math.max(minSize, Math.abs(p2.x - p1.x));
    const h = Math.max(minSize, Math.abs(p2.y - p1.y));
    return { x, y, w, h };
  }

  async function editDetectedRunAtPoint(page, pt) {
    const existingText = page.items.find(
      (it) => it.kind === 'text' && pt.x >= it.x && pt.x <= it.x + it.w && pt.y >= it.y && pt.y <= it.y + it.h
    );
    if (existingText) {
      await startInlineTextEdit(existingText);
      return true;
    }

    const runs = await extractPageTextRuns(page);
    const hitRun = runs.find(
      (r) => pt.x >= r.x - 2 && pt.x <= r.x + r.w + 4 && pt.y >= r.y - 2 && pt.y <= r.y + r.h + 2
    );
    if (!hitRun) return false;

    const aes = await analyzeRunAesthetics(page, hitRun);
    const newItem = {
      id: shared.generateId(),
      kind: 'text',
      fromDetectedRun: true,
      ...aes,
      text: hitRun.text,
      opacity: 1,
    };
    page.items.push(newItem);
    await startInlineTextEdit(newItem);
    return true;
  }

  async function onInteractionPointerDown(e) {
    if (e.button !== 0) return;
    const page = getActivePage();
    if (!page || !editorState.cachedPageRender) return;

    if (editorState.editingTextId) {
      commitInlineTextIfAny();
    }

    const handleEl = e.target.closest('[data-handle]');
    const pt = canvasCoordsFromEvent(e);

    if (handleEl && editorState.selectedItemId) {
      const sel = getSelectedItem();
      if (sel) {
        editorState.dragAction = {
          mode: 'resize',
          handle: handleEl.dataset.handle,
          itemId: sel.id,
          startPt: pt,
          orig: JSON.parse(JSON.stringify(sel)),
        };
        els.interactionLayer.setPointerCapture(e.pointerId);
        return;
      }
    }

    const tool = editorState.activeTool;

    if (tool === 'select') {
      const hit = hitTestPageItem(page, pt);
      editorState.selectedItemId = hit ? hit.id : null;
      renderInteractionHandles();
      renderInspector();
      if (hit) {
        editorState.dragAction = {
          mode: 'move',
          itemId: hit.id,
          startPt: pt,
          orig: JSON.parse(JSON.stringify(hit)),
          moved: false,
        };
        els.interactionLayer.setPointerCapture(e.pointerId);
      }
      return;
    }

    if (tool === 'edit-text') {
      await editDetectedRunAtPoint(page, pt);
      return;
    }

    if (tool === 'text') {
      const existingText = page.items.find(
        (it) => it.kind === 'text' && pt.x >= it.x && pt.x <= it.x + it.w && pt.y >= it.y && pt.y <= it.y + it.h
      );
      if (existingText) {
        await startInlineTextEdit(existingText);
        return;
      }

      const d = editorState.toolDefaults;
      const neighbor = page.type === 'pdf' ? await findNearestNeighborStyle(page, pt) : null;
      const fontFamily = neighbor ? neighbor.fontFamily : fontEngine.resolveFamilyId(d.fontFamily);
      const fontSize = neighbor ? neighbor.fontSize : d.fontSize;
      const bold = neighbor ? neighbor.bold : d.bold;
      const italic = neighbor ? neighbor.italic : d.italic;
      const underline = neighbor ? neighbor.underline : d.underline;
      const strikethrough = neighbor ? Boolean(neighbor.strikethrough) : d.strikethrough;
      const textColor = neighbor ? neighbor.color : d.textColor;
      const lineHeightMult = neighbor ? neighbor.lineHeightMult : d.lineHeightMult;
      const letterSpacing = neighbor && neighbor.letterSpacing > 0 ? neighbor.letterSpacing : d.letterSpacing;
      const bgInfo = await samplePerimeterBackground(page, { x: pt.x, y: Math.max(0, pt.y - fontSize), w: 90, h: fontSize * 1.4 });

      const newItem = {
        id: shared.generateId(),
        kind: 'text',
        fromDetectedRun: false,
        x: pt.x,
        y: Math.max(0, pt.y - fontSize * 0.72),
        w: Math.min(240, Math.max(110, editorState.cachedPageRender.visualW - pt.x - 16)),
        h: Math.max(22, fontSize * lineHeightMult + 4),
        text: 'Texto nuevo',
        fontFamily,
        bold,
        italic,
        underline,
        strikethrough,
        align: d.align,
        letterSpacing,
        lineHeightMult,
        fontSize,
        color: textColor,
        opaqueBg: d.opaqueBg,
        bgMode: d.opaqueBg ? 'solid' : 'none',
        bgColor: bgInfo ? bgInfo.bgColor : d.bgColor,
        inheritedNeighbor: Boolean(neighbor),
        opacity: d.opacity ?? 1,
      };
      page.items.push(newItem);
      await startInlineTextEdit(newItem);
      return;
    }

    if (tool === 'sign') {
      const sig =
        editorState.savedSignatures.find((s) => s.id === editorState.pendingSignatureId) ||
        editorState.savedSignatures[editorState.savedSignatures.length - 1];
      if (!sig) {
        openSignatureModal();
        return;
      }
      const w = Math.min(160, Math.max(80, sig.width * 0.4));
      const h = w * (sig.height / sig.width);
      const placed = {
        id: shared.generateId(),
        kind: 'image',
        isSignature: true,
        x: Math.max(0, pt.x - w / 2),
        y: Math.max(0, pt.y - h / 2),
        w,
        h,
        dataUrl: sig.dataUrl,
        mime: 'image/png',
        opacity: 1,
      };
      page.items.push(placed);
      editorState.selectedItemId = placed.id;
      pushHistorySnapshot();
      selectTool('select');
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
      return;
    }

    if (tool === 'image' && editorState.pendingStampData) {
      const st = editorState.pendingStampData;
      const w = 135;
      const h = w * (st.height / st.width);
      const placed = {
        id: shared.generateId(),
        kind: 'image',
        isSignature: false,
        x: Math.max(0, pt.x - w / 2),
        y: Math.max(0, pt.y - h / 2),
        w,
        h,
        dataUrl: st.dataUrl,
        mime: 'image/png',
        opacity: 1,
      };
      editorState.pendingStampData = null;
      page.items.push(placed);
      editorState.selectedItemId = placed.id;
      pushHistorySnapshot();
      selectTool('select');
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
      return;
    }

    if (tool === 'annotate' && (editorState.toolDefaults.annotateMode === 'ink' || editorState.toolDefaults.annotateMode === 'ink-highlight')) {
      const isHi = editorState.toolDefaults.annotateMode === 'ink-highlight';
      const inkItem = {
        id: shared.generateId(),
        kind: 'ink',
        points: [{ x: pt.x, y: pt.y }],
        color: isHi ? editorState.toolDefaults.annotateColor : editorState.toolDefaults.inkColor,
        strokeWidth: isHi ? 12 : editorState.toolDefaults.inkWidth,
        opacity: isHi ? 0.36 : 1,
        highlight: isHi,
      };
      page.items.push(inkItem);
      editorState.dragAction = { mode: 'ink', itemId: inkItem.id };
      els.interactionLayer.setPointerCapture(e.pointerId);
      renderOverlayCanvas();
      return;
    }

    if (tool === 'shape' && (editorState.toolDefaults.shapeMode === 'check' || editorState.toolDefaults.shapeMode === 'cross')) {
      const size = 20;
      const sym = {
        id: shared.generateId(),
        kind: 'shape',
        subkind: editorState.toolDefaults.shapeMode,
        x: pt.x - size / 2,
        y: pt.y - size / 2,
        w: size,
        h: size,
        color: editorState.toolDefaults.shapeColor,
        strokeWidth: Math.max(2, editorState.toolDefaults.shapeWidth),
        opacity: 1,
      };
      page.items.push(sym);
      editorState.selectedItemId = sym.id;
      pushHistorySnapshot();
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
      return;
    }

    // Herramientas de arrastre de caja / línea: whiteout, annotate box, shape, link
    let draft = null;
    const d = editorState.toolDefaults;
    if (tool === 'whiteout') {
      draft = { id: shared.generateId(), kind: 'whiteout', x: pt.x, y: pt.y, w: 4, h: 4, color: '#FFFFFF', autoSampled: true, borderColor: '#FFFFFF', borderWidth: 0, opacity: 1 };
    } else if (tool === 'annotate') {
      draft = { id: shared.generateId(), kind: 'annotate', subkind: d.annotateMode, x: pt.x, y: pt.y, w: 4, h: 12, color: d.annotateColor, strokeWidth: 2, opacity: d.annotateMode === 'highlight' ? 0.35 : 0.9 };
    } else if (tool === 'shape') {
      if (d.shapeMode === 'line' || d.shapeMode === 'arrow') {
        draft = { id: shared.generateId(), kind: 'shape', subkind: d.shapeMode, x1: pt.x, y1: pt.y, x2: pt.x + 2, y2: pt.y, color: d.shapeColor, strokeWidth: d.shapeWidth, opacity: 1 };
      } else {
        draft = { id: shared.generateId(), kind: 'shape', subkind: d.shapeMode, x: pt.x, y: pt.y, w: 4, h: 4, color: d.shapeColor, fillColor: d.shapeFillColor, fillEnabled: d.shapeFillEnabled, strokeWidth: d.shapeWidth, opacity: 1 };
      }
    } else if (tool === 'link') {
      draft = { id: shared.generateId(), kind: 'link', x: pt.x, y: pt.y, w: 4, h: 4, linkType: d.linkType, target: d.linkTarget };
    }

    if (draft) {
      page.items.push(draft);
      editorState.dragAction = { mode: 'draw-box', itemId: draft.id, startPt: pt };
      els.interactionLayer.setPointerCapture(e.pointerId);
      renderOverlayCanvas();
    }
  }

  function onInteractionPointerMove(e) {
    const act = editorState.dragAction;
    if (!act) return;
    const page = getActivePage();
    const item = page?.items.find((x) => x.id === act.itemId);
    if (!item) return;
    const pt = canvasCoordsFromEvent(e);

    if (act.mode === 'move') {
      const dx = pt.x - act.startPt.x;
      const dy = pt.y - act.startPt.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) act.moved = true;
      if (item.kind === 'ink') {
        item.points = act.orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      } else if (item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow')) {
        item.x1 = act.orig.x1 + dx;
        item.y1 = act.orig.y1 + dy;
        item.x2 = act.orig.x2 + dx;
        item.y2 = act.orig.y2 + dy;
      } else {
        item.x = act.orig.x + dx;
        item.y = act.orig.y + dy;
      }
    } else if (act.mode === 'resize') {
      if (item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow')) {
        if (act.handle === 'start') {
          item.x1 = pt.x;
          item.y1 = pt.y;
        } else {
          item.x2 = pt.x;
          item.y2 = pt.y;
        }
      } else {
        const o = act.orig;
        let x1 = o.x;
        let y1 = o.y;
        let x2 = o.x + o.w;
        let y2 = o.y + o.h;
        if (act.handle.includes('w')) x1 = Math.min(x2 - 12, pt.x);
        if (act.handle.includes('e')) x2 = Math.max(x1 + 12, pt.x);
        if (act.handle.includes('n')) y1 = Math.min(y2 - 10, pt.y);
        if (act.handle.includes('s')) y2 = Math.max(y1 + 10, pt.y);
        item.x = x1;
        item.y = y1;
        item.w = x2 - x1;
        item.h = y2 - y1;
      }
    } else if (act.mode === 'ink') {
      const last = item.points[item.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
        item.points.push({ x: pt.x, y: pt.y });
      }
    } else if (act.mode === 'draw-box') {
      if (item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow')) {
        item.x2 = pt.x;
        item.y2 = pt.y;
      } else {
        const box = makeBoxFromPoints(act.startPt, pt, 8);
        item.x = box.x;
        item.y = box.y;
        item.w = box.w;
        item.h = box.h;
      }
    }

    renderOverlayCanvas();
    renderInteractionHandles();
  }

  async function onInteractionPointerUp() {
    const act = editorState.dragAction;
    if (!act) return;
    editorState.dragAction = null;

    const page = getActivePage();
    const item = page?.items.find((x) => x.id === act.itemId);
    if (!page || !item) return;

    if (act.mode === 'draw-box') {
      const isLine = item.kind === 'shape' && (item.subkind === 'line' || item.subkind === 'arrow');
      if (isLine && Math.hypot(item.x2 - item.x1, item.y2 - item.y1) < 6) {
        item.x2 = item.x1 + 90;
        item.y2 = item.y1;
      } else if (!isLine && item.w <= 10 && item.h <= 10) {
        item.w = item.kind === 'link' ? 120 : 110;
        item.h = item.kind === 'annotate' ? 16 : 32;
      }

      // Muestreo automático del color de fondo real al terminar de trazar Blanquear
      if (item.kind === 'whiteout' && item.autoSampled) {
        try {
          const bg = await samplePerimeterBackground(page, item);
          item.color = bg.bgColor;
        } catch {
          // Mantener #FFFFFF si falla muestreo
        }
      }

      editorState.selectedItemId = item.id;
      if (item.kind === 'link' || item.kind === 'whiteout') {
        selectTool('select');
      }
    } else if (act.mode === 'ink') {
      if (item.points.length < 2) {
        item.points.push({ x: item.points[0].x + 2, y: item.points[0].y + 1 });
      }
      editorState.selectedItemId = item.id;
    }

    if (act.mode !== 'move' || act.moved) {
      pushHistorySnapshot();
    }
    renderOverlayCanvas();
    renderInteractionHandles();
    renderInspector();
    renderThumbsPanel();
  }

  function buildSwatchRow(activeColor, onPick) {
    const wrap = document.createElement('div');
    wrap.className = 'editor-swatches';

    for (const hex of STROKE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `editor-swatch-btn${hex.toLowerCase() === (activeColor || '').toLowerCase() ? ' is-active' : ''}`;
      btn.style.backgroundColor = hex;
      btn.setAttribute('aria-label', `Color ${hex}`);
      btn.addEventListener('click', () => onPick(hex));
      wrap.appendChild(btn);
    }

    const custom = document.createElement('label');
    custom.className = 'color-dot-wrap';
    custom.title = 'Elegir color personalizado';
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = activeColor || '#FFFFFF';
    inp.addEventListener('input', () => onPick(inp.value.toUpperCase()));
    const sw = document.createElement('span');
    sw.className = 'color-swatch';
    sw.style.backgroundColor = activeColor || '#FFFFFF';
    const lbl = document.createElement('span');
    lbl.className = 'color-label';
    lbl.textContent = 'Otro';
    custom.appendChild(inp);
    custom.appendChild(sw);
    custom.appendChild(lbl);
    wrap.appendChild(custom);

    return wrap;
  }

  function buildPills(options, activeValue, onSelect) {
    const grid = document.createElement('div');
    grid.className = 'inspector-pill-grid';
    options.forEach(([val, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `inspector-pill-btn${val === activeValue ? ' is-active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => onSelect(val));
      grid.appendChild(b);
    });
    return grid;
  }

  function buildStepper(labelText, valText, onMinus, onPlus) {
    const field = document.createElement('div');
    field.className = 'field';
    const lbl = document.createElement('span');
    lbl.textContent = labelText;
    const st = document.createElement('div');
    st.className = 'stepper';
    const m = document.createElement('button');
    m.type = 'button';
    m.className = 'stepper-btn';
    m.textContent = '−';
    m.addEventListener('click', onMinus);
    const v = document.createElement('span');
    v.className = 'stepper-val';
    v.textContent = valText;
    const p = document.createElement('button');
    p.type = 'button';
    p.className = 'stepper-btn';
    p.textContent = '+';
    p.addEventListener('click', onPlus);
    st.appendChild(m);
    st.appendChild(v);
    st.appendChild(p);
    field.appendChild(lbl);
    field.appendChild(st);
    return field;
  }

  function buildSwitch(labelText, checked, onChange) {
    const row = document.createElement('label');
    row.className = 'switch-row switch-row-compact';
    const txt = document.createElement('span');
    txt.className = 'switch-text';
    txt.textContent = labelText;
    const wrap = document.createElement('span');
    wrap.className = 'ios-switch';
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = checked;
    inp.addEventListener('change', () => onChange(inp.checked));
    const tr = document.createElement('span');
    tr.className = 'ios-switch-track';
    wrap.appendChild(inp);
    wrap.appendChild(tr);
    row.appendChild(txt);
    row.appendChild(wrap);
    return row;
  }

  function buildFontFamilySelect(activeFamilyId, onChange) {
    const sel = document.createElement('select');
    sel.className = 'inspector-select';
    sel.setAttribute('aria-label', 'Tipografía');

    const groups = [
      ['sans', 'Sans-serif'],
      ['serif', 'Serif'],
      ['mono', 'Monoespacio'],
    ];
    const resolved = fontEngine.resolveFamilyId(activeFamilyId);

    for (const [cat, groupLabel] of groups) {
      const og = document.createElement('optgroup');
      og.label = groupLabel;
      for (const fam of fontEngine.CATALOG) {
        if (fam.category !== cat) continue;
        const opt = document.createElement('option');
        opt.value = fam.id;
        opt.textContent = fam.label;
        if (fam.id === resolved) opt.selected = true;
        og.appendChild(opt);
      }
      sel.appendChild(og);
    }

    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  function renderInspector() {
    els.inspector.innerHTML = '';
    const page = getActivePage();
    if (!page) {
      els.inspector.innerHTML =
        '<div class="editor-inspector-empty">Carga un PDF o abre una página en blanco para editar texto, firmar, dibujar o anotar.</div>';
      return;
    }

    const sel = getSelectedItem();
    const d = editorState.toolDefaults;
    const mode = sel ? sel.kind : editorState.activeTool;

    const refresh = (saveHistory = true) => {
      if (saveHistory) pushHistorySnapshot();
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
    };

    if (mode === 'select' && !sel) {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = `<div class="settings-header"><span class="section-label">Herramienta de selección</span></div>
        <p class="footer-note" style="text-align:left;margin:0">Haz clic sobre cualquier elemento para moverlo o cambiar su tamaño, o haz <b>doble clic</b> sobre cualquier texto del PDF para editarlo directamente.</p>`;
      els.inspector.appendChild(sec);
    }

    if (mode === 'edit-text' && !sel) {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = `<div class="settings-header"><span class="section-label">Editar texto existente</span></div>
        <p class="footer-note" style="text-align:left;margin:0">Haz clic sobre cualquiera de los textos detectados en la hoja para reemplazarlo conservando su tipografía, tamaño, color, subrayado y fondo originales.</p>`;
      els.inspector.appendChild(sec);
    }

    if (mode === 'text') {
      const target = sel || d;
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      const head = document.createElement('div');
      head.className = 'settings-header';
      head.innerHTML = `<span class="section-label">${sel ? 'Texto seleccionado' : 'Añadir texto nuevo'}</span>`;
      sec.appendChild(head);

      if (sel && sel.detectedStyle) {
        const ds = sel.detectedStyle;
        const metaBox = document.createElement('div');
        metaBox.className = 'editor-detected-meta';
        const tags = [ds.detectedFontName];
        if (ds.mappedFontLabel && ds.mappedFontLabel !== ds.detectedFontName) {
          tags[0] = `${ds.detectedFontName} → ${ds.mappedFontLabel}`;
        }
        if (ds.bold) tags.push('Negrita');
        if (ds.italic) tags.push('Cursiva');
        if (ds.underline) tags.push('Subrayado');
        if (ds.strikethrough) tags.push('Tachado');
        tags.push(`${ds.fontSize} pt`);
        const infoTop = document.createElement('span');
        infoTop.textContent = `Detectado: ${tags.join(' · ')}`;

        const infoRow = document.createElement('div');
        infoRow.className = 'editor-detected-row';
        const colorSpec = document.createElement('span');
        const bgDesc =
          ds.bgMode === 'patch'
            ? 'fondo degradado / textura'
            : `<span class="editor-bg-chip" style="background:${ds.bgColor}"></span>${ds.bgColor}`;
        colorSpec.innerHTML = `<span class="editor-bg-chip" style="background:${ds.color}"></span>${ds.color} sobre ${bgDesc}`;

        const resetFmtBtn = document.createElement('button');
        resetFmtBtn.type = 'button';
        resetFmtBtn.className = 'text-btn';
        resetFmtBtn.textContent = 'Restaurar';
        resetFmtBtn.title = 'Restaurar formato original detectado';
        resetFmtBtn.addEventListener('click', () => {
          sel.fontFamily = ds.fontFamily;
          sel.bold = ds.bold;
          sel.italic = ds.italic;
          sel.underline = ds.underline;
          sel.strikethrough = ds.strikethrough;
          sel.align = ds.align;
          sel.letterSpacing = ds.letterSpacing;
          sel.lineHeightMult = ds.lineHeightMult || 1.25;
          sel.fontSize = ds.fontSize;
          sel.color = ds.color;
          sel.opaqueBg = ds.opaqueBg;
          sel.bgMode = ds.bgMode;
          sel.bgColor = ds.bgColor;
          sel.bgPatchDataUrl = ds.bgPatchDataUrl;
          refresh(true);
        });
        infoRow.appendChild(colorSpec);
        infoRow.appendChild(resetFmtBtn);
        metaBox.appendChild(infoTop);
        metaBox.appendChild(infoRow);
        sec.appendChild(metaBox);
      }

      if (sel) {
        const ta = document.createElement('textarea');
        ta.className = 'inspector-textarea';
        ta.value = sel.text;
        ta.addEventListener('input', () => {
          sel.text = ta.value;
          renderOverlayCanvas();
        });
        ta.addEventListener('change', () => pushHistorySnapshot());
        sec.appendChild(ta);
      }

      const famField = document.createElement('div');
      famField.className = 'field';
      famField.innerHTML = '<span>Tipografía</span>';
      famField.appendChild(
        buildFontFamilySelect(target.fontFamily, (v) => {
          target.fontFamily = v;
          refresh(Boolean(sel));
        })
      );
      sec.appendChild(famField);

      const styleField = document.createElement('div');
      styleField.className = 'field';
      styleField.innerHTML = '<span>Estilo</span>';
      const styleRow = document.createElement('div');
      styleRow.className = 'inspector-row-2';

      const makeToggle = (lbl, active, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `inspector-pill-btn${active ? ' is-active' : ''}`;
        b.textContent = lbl;
        b.addEventListener('click', onClick);
        return b;
      };

      styleRow.appendChild(makeToggle('Negrita', target.bold, () => { target.bold = !target.bold; refresh(Boolean(sel)); }));
      styleRow.appendChild(makeToggle('Cursiva', target.italic, () => { target.italic = !target.italic; refresh(Boolean(sel)); }));
      styleRow.appendChild(makeToggle('Subrayado', target.underline, () => { target.underline = !target.underline; refresh(Boolean(sel)); }));
      styleRow.appendChild(makeToggle('Tachado', target.strikethrough, () => { target.strikethrough = !target.strikethrough; refresh(Boolean(sel)); }));
      styleField.appendChild(styleRow);
      sec.appendChild(styleField);

      const alignField = document.createElement('div');
      alignField.className = 'field';
      alignField.innerHTML = '<span>Alineación</span>';
      alignField.appendChild(
        buildPills(
          [
            ['left', 'Izq.'],
            ['center', 'Centro'],
            ['right', 'Der.'],
          ],
          target.align || 'left',
          (v) => {
            target.align = v;
            refresh(Boolean(sel));
          }
        )
      );
      sec.appendChild(alignField);

      const metricsRow1 = document.createElement('div');
      metricsRow1.className = 'inspector-row-2';
      metricsRow1.appendChild(
        buildStepper(
          'Tamaño',
          `${target.fontSize} pt`,
          () => {
            target.fontSize = Number(Math.max(6, target.fontSize - 0.5).toFixed(1));
            refresh(Boolean(sel));
          },
          () => {
            target.fontSize = Number(Math.min(72, target.fontSize + 0.5).toFixed(1));
            refresh(Boolean(sel));
          }
        )
      );
      const curTrack = Number((target.letterSpacing || 0).toFixed(1));
      metricsRow1.appendChild(
        buildStepper(
          'Espaciado',
          `${curTrack} pt`,
          () => {
            target.letterSpacing = Number(Math.max(-1, curTrack - 0.2).toFixed(1));
            refresh(Boolean(sel));
          },
          () => {
            target.letterSpacing = Number(Math.min(10, curTrack + 0.2).toFixed(1));
            refresh(Boolean(sel));
          }
        )
      );
      sec.appendChild(metricsRow1);

      const metricsRow2 = document.createElement('div');
      metricsRow2.className = 'inspector-row-2';
      const curLh = Number((target.lineHeightMult || 1.25).toFixed(2));
      metricsRow2.appendChild(
        buildStepper(
          'Interlineado',
          `${curLh}×`,
          () => {
            target.lineHeightMult = Number(Math.max(0.95, curLh - 0.05).toFixed(2));
            refresh(Boolean(sel));
          },
          () => {
            target.lineHeightMult = Number(Math.min(2.2, curLh + 0.05).toFixed(2));
            refresh(Boolean(sel));
          }
        )
      );
      const curOp = Math.round((target.opacity ?? 1) * 100);
      metricsRow2.appendChild(
        buildStepper(
          'Opacidad',
          `${curOp}%`,
          () => {
            target.opacity = Number(Math.max(0.1, (curOp - 10) / 100).toFixed(2));
            refresh(Boolean(sel));
          },
          () => {
            target.opacity = Number(Math.min(1, (curOp + 10) / 100).toFixed(2));
            refresh(Boolean(sel));
          }
        )
      );
      sec.appendChild(metricsRow2);

      const cField = document.createElement('div');
      cField.className = 'field';
      cField.innerHTML = '<span>Color de texto</span>';
      cField.appendChild(
        buildSwatchRow(sel ? sel.color : d.textColor, (hex) => {
          if (sel) sel.color = hex;
          else d.textColor = hex;
          refresh(Boolean(sel));
        })
      );
      sec.appendChild(cField);

      if (sel) {
        const bgModeField = document.createElement('div');
        bgModeField.className = 'field';
        bgModeField.innerHTML = '<span>Fondo detrás del texto</span>';
        const curBgMode = !sel.opaqueBg || sel.bgMode === 'none' ? 'none' : sel.bgMode === 'patch' && sel.bgPatchDataUrl ? 'patch' : 'solid';
        const bgOpts = sel.bgPatchDataUrl
          ? [
              ['patch', 'Parche'],
              ['solid', 'Sólido'],
              ['none', 'Sin fondo'],
            ]
          : [
              ['solid', 'Sólido'],
              ['none', 'Sin fondo'],
            ];
        bgModeField.appendChild(
          buildPills(bgOpts, curBgMode, (v) => {
            sel.opaqueBg = v !== 'none';
            sel.bgMode = v;
            refresh(true);
          })
        );
        sec.appendChild(bgModeField);

        if (sel.opaqueBg && sel.bgMode !== 'none' && sel.bgMode !== 'patch') {
          const bgCField = document.createElement('div');
          bgCField.className = 'field';
          bgCField.innerHTML = '<span>Color de fondo</span>';
          bgCField.appendChild(
            buildSwatchRow(sel.bgColor || '#FFFFFF', (hex) => {
              sel.bgColor = hex;
              sel.bgMode = 'solid';
              refresh(true);
            })
          );
          sec.appendChild(bgCField);
        }
      } else {
        sec.appendChild(
          buildSwitch('Cubrir texto detrás (fondo)', target.opaqueBg, (checked) => {
            target.opaqueBg = checked;
            target.bgMode = checked ? 'solid' : 'none';
            refresh(false);
          })
        );
      }

      els.inspector.appendChild(sec);
    }

    if (mode === 'annotate' || mode === 'ink') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = '<div class="settings-header"><span class="section-label">Anotar y dibujar</span></div>';

      if (!sel) {
        sec.appendChild(
          buildPills(
            [
              ['highlight', 'Resaltar'],
              ['underline', 'Subrayar'],
              ['strike', 'Tachar'],
              ['ink', 'Lápiz'],
              ['ink-highlight', 'Marcador'],
            ],
            d.annotateMode,
            (v) => {
              d.annotateMode = v;
              renderInspector();
            }
          )
        );
      }

      const activeColor = sel
        ? sel.color
        : d.annotateMode === 'ink'
        ? d.inkColor
        : d.annotateColor;
      const cField = document.createElement('div');
      cField.className = 'field';
      cField.innerHTML = '<span>Color</span>';
      cField.appendChild(
        buildSwatchRow(activeColor, (hex) => {
          if (sel) sel.color = hex;
          else if (d.annotateMode === 'ink') d.inkColor = hex;
          else d.annotateColor = hex;
          refresh(Boolean(sel));
        })
      );
      sec.appendChild(cField);

      if ((sel && (sel.kind === 'ink' || sel.subkind !== 'highlight')) || (!sel && d.annotateMode !== 'highlight')) {
        const currentW = sel ? sel.strokeWidth : d.inkWidth;
        sec.appendChild(
          buildStepper(
            'Grosor exacto',
            `${currentW} pt`,
            () => {
              const nv = Math.max(1, Number((currentW - 0.5).toFixed(1)));
              if (sel) sel.strokeWidth = nv;
              else d.inkWidth = nv;
              refresh(Boolean(sel));
            },
            () => {
              const nv = Math.min(20, Number((currentW + 0.5).toFixed(1)));
              if (sel) sel.strokeWidth = nv;
              else d.inkWidth = nv;
              refresh(Boolean(sel));
            }
          )
        );
      }

      els.inspector.appendChild(sec);
    }

    if (mode === 'shape') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = `<div class="settings-header"><span class="section-label">${sel ? 'Forma seleccionada' : 'Formas y símbolos'}</span></div>`;

      if (!sel) {
        sec.appendChild(
          buildPills(
            [
              ['rect', 'Rectángulo'],
              ['ellipse', 'Elipse'],
              ['line', 'Línea'],
              ['arrow', 'Flecha'],
              ['check', '✓ Marca'],
              ['cross', '✕ Cruz'],
            ],
            d.shapeMode,
            (v) => {
              d.shapeMode = v;
              renderInspector();
            }
          )
        );
      }

      const cField = document.createElement('div');
      cField.className = 'field';
      cField.innerHTML = '<span>Color de trazo</span>';
      cField.appendChild(
        buildSwatchRow(sel ? sel.color : d.shapeColor, (hex) => {
          if (sel) sel.color = hex;
          else d.shapeColor = hex;
          refresh(Boolean(sel));
        })
      );
      sec.appendChild(cField);

      const curW = sel ? sel.strokeWidth : d.shapeWidth;
      sec.appendChild(
        buildStepper(
          'Grosor de borde',
          `${curW} pt`,
          () => {
            const nv = Math.max(1, Number((curW - 0.5).toFixed(1)));
            if (sel) sel.strokeWidth = nv;
            else d.shapeWidth = nv;
            refresh(Boolean(sel));
          },
          () => {
            const nv = Math.min(16, Number((curW + 0.5).toFixed(1)));
            if (sel) sel.strokeWidth = nv;
            else d.shapeWidth = nv;
            refresh(Boolean(sel));
          }
        )
      );

      const sub = sel ? sel.subkind : d.shapeMode;
      if (sub === 'rect' || sub === 'ellipse') {
        sec.appendChild(
          buildSwitch('Rellenar interior', Boolean(sel ? sel.fillEnabled : d.shapeFillEnabled), (val) => {
            if (sel) sel.fillEnabled = val;
            else d.shapeFillEnabled = val;
            refresh(Boolean(sel));
          })
        );
        if ((sel && sel.fillEnabled) || (!sel && d.shapeFillEnabled)) {
          const fillField = document.createElement('div');
          fillField.className = 'field';
          fillField.innerHTML = '<span>Color de relleno</span>';
          fillField.appendChild(
            buildSwatchRow(sel ? sel.fillColor || '#FFFFFF' : d.shapeFillColor, (hex) => {
              if (sel) sel.fillColor = hex;
              else d.shapeFillColor = hex;
              refresh(Boolean(sel));
            })
          );
          sec.appendChild(fillField);
        }
      }

      els.inspector.appendChild(sec);
    }

    if (mode === 'whiteout') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = `<div class="settings-header"><span class="section-label">Blanquear o cubrir zona</span></div>
        <p class="footer-note" style="text-align:left;margin:0">Arrastra sobre el área a cubrir. Se muestrea automáticamente el color real del fondo de la hoja (puedes ajustarlo abajo).</p>`;
      if (sel) {
        const cField = document.createElement('div');
        cField.className = 'field';
        cField.innerHTML = '<span>Color de cobertura</span>';
        cField.appendChild(
          buildSwatchRow(sel.color || '#FFFFFF', (hex) => {
            sel.color = hex;
            sel.autoSampled = false;
            refresh(true);
          })
        );
        sec.appendChild(cField);
      }
      els.inspector.appendChild(sec);
    }

    if (mode === 'sign') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = '<div class="settings-header"><span class="section-label">Firmar documento</span></div>';

      const newBtn = document.createElement('button');
      newBtn.type = 'button';
      newBtn.className = 'btn-secondary';
      newBtn.textContent = '+ Nueva firma (dibujar / escribir)';
      newBtn.addEventListener('click', openSignatureModal);
      sec.appendChild(newBtn);

      if (editorState.savedSignatures.length > 0) {
        const hint = document.createElement('span');
        hint.className = 'meta-mono';
        hint.textContent = 'Haz clic en la página para colocar la firma activa:';
        sec.appendChild(hint);

        editorState.savedSignatures.forEach((sig) => {
          const row = document.createElement('div');
          row.className = 'editor-sign-saved-row';
          const img = document.createElement('img');
          img.src = sig.dataUrl;
          img.alt = 'Firma guardada';
          img.className = 'editor-sign-thumb';
          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = 'toolbar-btn merge-action-btn';
          useBtn.textContent = editorState.pendingSignatureId === sig.id ? 'Activa' : 'Usar';
          useBtn.addEventListener('click', () => {
            editorState.pendingSignatureId = sig.id;
            renderInspector();
          });
          row.appendChild(img);
          row.appendChild(useBtn);
          sec.appendChild(row);
        });
      }
      els.inspector.appendChild(sec);
    }

    if (mode === 'image') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = '<div class="settings-header"><span class="section-label">Imágenes y sellos</span></div>';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn-secondary';
      upBtn.textContent = 'Subir imagen (JPG / PNG)';
      upBtn.addEventListener('click', () => els.imageInput.click());
      sec.appendChild(upBtn);

      const stampLbl = document.createElement('span');
      stampLbl.className = 'section-label';
      stampLbl.textContent = 'Sellos rápidos';
      sec.appendChild(stampLbl);

      sec.appendChild(
        buildPills(
          [
            ['APROBADO', 'APROBADO'],
            ['BORRADOR', 'BORRADOR'],
            ['REVISADO', 'REVISADO'],
          ],
          '',
          (txt) => insertQuickStamp(txt)
        )
      );

      const customField = document.createElement('div');
      customField.className = 'field';
      customField.innerHTML = '<label for="custom-stamp-input">Sello personalizado (con fecha)</label>';
      const inp = document.createElement('input');
      inp.id = 'custom-stamp-input';
      inp.className = 'input';
      inp.type = 'text';
      inp.placeholder = 'Ej. RECIBIDO';
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'btn-secondary';
      goBtn.textContent = 'Insertar sello con fecha';
      goBtn.addEventListener('click', () => {
        const val = inp.value.trim() || 'APROBADO';
        const today = new Date().toLocaleDateString('es-ES');
        insertQuickStamp(val, today);
      });
      customField.appendChild(inp);
      customField.appendChild(goBtn);
      sec.appendChild(customField);

      els.inspector.appendChild(sec);
    }

    if (mode === 'link') {
      const sec = document.createElement('section');
      sec.className = 'inspector-section';
      sec.innerHTML = `<div class="settings-header"><span class="section-label">${sel ? 'Enlace seleccionado' : 'Enlace en PDF'}</span></div>`;

      sec.appendChild(
        buildPills(
          [
            ['url', 'URL web'],
            ['email', 'Correo'],
            ['page', 'Página'],
          ],
          sel ? sel.linkType : d.linkType,
          (v) => {
            if (sel) sel.linkType = v;
            else d.linkType = v;
            if ((sel ? sel.linkType : d.linkType) === 'page') {
              if (sel) sel.target = '1';
              else d.linkTarget = '1';
            }
            refresh(Boolean(sel));
          }
        )
      );

      const f = document.createElement('div');
      f.className = 'field';
      const lType = sel ? sel.linkType : d.linkType;
      f.innerHTML = `<label>${lType === 'page' ? 'Número de página destino' : lType === 'email' ? 'Dirección de correo' : 'URL destino'}</label>`;
      const inp = document.createElement('input');
      inp.className = 'input input-mono';
      inp.type = 'text';
      inp.value = sel ? sel.target : d.linkTarget;
      inp.addEventListener('input', () => {
        if (sel) sel.target = inp.value;
        else d.linkTarget = inp.value;
      });
      inp.addEventListener('change', () => {
        if (sel) pushHistorySnapshot();
      });
      f.appendChild(inp);
      sec.appendChild(f);
      els.inspector.appendChild(sec);
    }

    if (sel) {
      const actSec = document.createElement('section');
      actSec.className = 'inspector-section';
      actSec.innerHTML = '<div class="settings-header"><span class="section-label">Elemento seleccionado</span></div>';

      const row = document.createElement('div');
      row.className = 'inspector-row-2';

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'btn-secondary';
      dupBtn.textContent = 'Duplicar';
      dupBtn.addEventListener('click', () => {
        const clone = JSON.parse(JSON.stringify(sel));
        clone.id = shared.generateId();
        if (clone.kind === 'ink') {
          clone.points = clone.points.map((p) => ({ x: p.x + 14, y: p.y + 14 }));
        } else if (clone.kind === 'shape' && (clone.subkind === 'line' || clone.subkind === 'arrow')) {
          clone.x1 += 14;
          clone.y1 += 14;
          clone.x2 += 14;
          clone.y2 += 14;
        } else {
          clone.x += 14;
          clone.y += 14;
        }
        page.items.push(clone);
        editorState.selectedItemId = clone.id;
        refresh(true);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-secondary is-danger-text';
      delBtn.textContent = 'Eliminar';
      delBtn.addEventListener('click', () => {
        page.items = page.items.filter((x) => x.id !== sel.id);
        editorState.selectedItemId = null;
        refresh(true);
      });

      row.appendChild(dupBtn);
      row.appendChild(delBtn);
      actSec.appendChild(row);
      els.inspector.appendChild(actSec);
    }
  }

  function insertQuickStamp(text, subtitle = '') {
    const page = getActivePage();
    if (!page) return;
    const c = document.createElement('canvas');
    c.width = 420;
    c.height = subtitle ? 140 : 104;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = '#1C1C1E';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = '#1C1C1E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 42px "Courier New", Courier, monospace';
    ctx.fillText(text.toUpperCase().slice(0, 18), c.width / 2, subtitle ? 52 : c.height / 2 + 2);
    if (subtitle) {
      ctx.font = '600 22px "Courier New", Courier, monospace';
      ctx.fillText(subtitle, c.width / 2, 102);
    }
    const dataUrl = c.toDataURL('image/png');
    const dims = getPageVisualDims(page);
    const w = 132;
    const h = w * (c.height / c.width);
    const stampItem = {
      id: shared.generateId(),
      kind: 'image',
      isSignature: false,
      x: Math.max(20, (dims.width - w) / 2),
      y: Math.max(20, (dims.height - h) / 2),
      w,
      h,
      dataUrl,
      mime: 'image/png',
      opacity: 0.92,
    };
    page.items.push(stampItem);
    editorState.selectedItemId = stampItem.id;
    pushHistorySnapshot();
    selectTool('select');
    renderOverlayCanvas();
    renderInteractionHandles();
    renderInspector();
    renderThumbsPanel();
    return stampItem;
  }

  async function handleImageOverlayFile(file) {
    if (!file || !getActivePage()) return;
    const page = getActivePage();
    const reader = new FileReader();
    const dataUrl = await new Promise((res, rej) => {
      reader.onload = () => res(reader.result);
      reader.onerror = rej;
      reader.readAsDataURL(file);
    });
    const img = await loadImageCached(dataUrl);
    const dims = getPageVisualDims(page);
    const maxW = dims.width * 0.45;
    const scale = Math.min(1, maxW / img.width);
    const w = Math.max(36, img.width * scale);
    const h = Math.max(36, img.height * scale);

    let exportMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    let exportUrl = dataUrl;
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      const cv = document.createElement('canvas');
      cv.width = img.width;
      cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      exportUrl = cv.toDataURL('image/png');
      exportMime = 'image/png';
    }

    const item = {
      id: shared.generateId(),
      kind: 'image',
      isSignature: false,
      x: Math.max(20, (dims.width - w) / 2),
      y: Math.max(20, (dims.height - h) / 2),
      w,
      h,
      dataUrl: exportUrl,
      mime: exportMime,
      opacity: 1,
    };
    page.items.push(item);
    editorState.selectedItemId = item.id;
    pushHistorySnapshot();
    selectTool('select');
    renderOverlayCanvas();
    renderInteractionHandles();
    renderInspector();
    renderThumbsPanel();
  }

  // =========================================================
  // MODAL DE FIRMA (DIBUJAR / ESCRIBIR / IMAGEN)
  // =========================================================
  function openSignatureModal() {
    els.signModal.hidden = false;
    switchSignTab('draw');
    clearSignPad();
    renderTypeSignPreview();
  }

  function closeSignatureModal() {
    els.signModal.hidden = true;
  }

  function switchSignTab(tab) {
    editorState.signTab = tab;
    els.signTabButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.signTab === tab));
    els.signPaneDraw.hidden = tab !== 'draw';
    els.signPaneType.hidden = tab !== 'type';
    els.signPaneUpload.hidden = tab !== 'upload';
  }

  function clearSignPad() {
    const ctx = els.signPadCanvas.getContext('2d');
    ctx.clearRect(0, 0, els.signPadCanvas.width, els.signPadCanvas.height);
    editorState.signHasDrawn = false;
  }

  function renderTypeSignPreview() {
    const canvas = els.signTypePreview;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const txt = (els.signTypeInput.value || 'Tu Firma').trim();
    ctx.fillStyle = editorState.signColor;
    ctx.font = SIGN_FONT_STYLES[editorState.signStyle] || SIGN_FONT_STYLES.elegant;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, canvas.width / 2, canvas.height / 2);
  }

  function trimCanvasToPng(sourceCanvas) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const ctx = sourceCanvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const pad = 10;
    const x0 = Math.max(0, minX - pad);
    const y0 = Math.max(0, minY - pad);
    const outW = Math.min(w - x0, maxX - minX + 1 + pad * 2);
    const outH = Math.min(h - y0, maxY - minY + 1 + pad * 2);
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    out.getContext('2d').drawImage(sourceCanvas, x0, y0, outW, outH, 0, 0, outW, outH);
    return { dataUrl: out.toDataURL('image/png'), width: outW, height: outH };
  }

  function saveSignatureFromModal() {
    let trimmed = null;
    if (editorState.signTab === 'draw') {
      if (!editorState.signHasDrawn) return;
      trimmed = trimCanvasToPng(els.signPadCanvas);
    } else if (editorState.signTab === 'type') {
      if (!els.signTypeInput.value.trim()) return;
      renderTypeSignPreview();
      trimmed = trimCanvasToPng(els.signTypePreview);
    } else if (editorState.signTab === 'upload' && editorState.signUploadDataUrl) {
      trimmed = trimCanvasToPng(els.signUploadPreview);
    }
    if (!trimmed) return;

    const sig = { id: shared.generateId(), ...trimmed };
    editorState.savedSignatures.push(sig);
    editorState.pendingSignatureId = sig.id;
    closeSignatureModal();

    const page = getActivePage();
    if (page) {
      const dims = getPageVisualDims(page);
      const w = Math.min(165, Math.max(90, sig.width * 0.42));
      const h = w * (sig.height / sig.width);
      const item = {
        id: shared.generateId(),
        kind: 'image',
        isSignature: true,
        x: Math.max(20, (dims.width - w) / 2),
        y: Math.max(20, dims.height * 0.68),
        w,
        h,
        dataUrl: sig.dataUrl,
        mime: 'image/png',
        opacity: 1,
      };
      page.items.push(item);
      editorState.selectedItemId = item.id;
      pushHistorySnapshot();
      selectTool('select');
      renderOverlayCanvas();
      renderInteractionHandles();
      renderInspector();
      renderThumbsPanel();
    }
  }

  // =========================================================
  // BUSCAR Y REEMPLAZAR
  // =========================================================
  async function runSearch() {
    const rawQ = els.findInput.value;
    const matchCase = els.searchCaseInput.checked;
    editorState.searchMatches = [];
    editorState.activeMatchIndex = -1;

    if (!rawQ) {
      els.searchCount.textContent = '0 / 0';
      els.searchPrevBtn.disabled = true;
      els.searchNextBtn.disabled = true;
      els.replaceOneBtn.disabled = true;
      els.replaceAllBtn.disabled = true;
      renderInteractionHandles();
      return;
    }

    const q = matchCase ? rawQ : rawQ.toLowerCase();
    for (const page of editorState.pages) {
      const runs = await extractPageTextRuns(page);
      for (const run of runs) {
        const hay = matchCase ? run.text : run.text.toLowerCase();
        if (hay.includes(q)) {
          editorState.searchMatches.push({ pageId: page.id, ...run });
        }
      }
    }

    const total = editorState.searchMatches.length;
    if (total > 0) {
      editorState.activeMatchIndex = 0;
      els.searchCount.textContent = `1 / ${total}`;
      if (editorState.searchMatches[0].pageId !== editorState.activePageId) {
        selectPage(editorState.searchMatches[0].pageId);
      } else {
        renderInteractionHandles();
      }
    } else {
      els.searchCount.textContent = '0 / 0';
      renderInteractionHandles();
    }

    els.searchPrevBtn.disabled = total < 2;
    els.searchNextBtn.disabled = total < 2;
    els.replaceOneBtn.disabled = total === 0;
    els.replaceAllBtn.disabled = total === 0;
  }

  function stepSearch(delta) {
    const total = editorState.searchMatches.length;
    if (!total) return;
    editorState.activeMatchIndex = (editorState.activeMatchIndex + delta + total) % total;
    els.searchCount.textContent = `${editorState.activeMatchIndex + 1} / ${total}`;
    const m = editorState.searchMatches[editorState.activeMatchIndex];
    if (m.pageId !== editorState.activePageId) {
      selectPage(m.pageId);
    } else {
      renderInteractionHandles();
    }
  }

  async function applySearchReplacement(match, findStr, replaceStr, matchCase) {
    const page = editorState.pages.find((p) => p.id === match.pageId);
    if (!page) return;
    const re = new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
    const updatedText = match.text.replace(re, replaceStr);
    const aes = await analyzeRunAesthetics(page, match);
    page.items.push({
      id: shared.generateId(),
      kind: 'text',
      fromDetectedRun: true,
      ...aes,
      text: updatedText,
      opacity: 1,
    });
  }

  async function replaceCurrentMatch() {
    const m = editorState.searchMatches[editorState.activeMatchIndex];
    const findStr = els.findInput.value;
    if (!m || !findStr) return;
    editorState.searchMatches.splice(editorState.activeMatchIndex, 1);
    if (editorState.activeMatchIndex >= editorState.searchMatches.length) {
      editorState.activeMatchIndex = editorState.searchMatches.length - 1;
    }
    const total = editorState.searchMatches.length;
    els.searchCount.textContent = total ? `${editorState.activeMatchIndex + 1} / ${total}` : '0 / 0';
    els.replaceOneBtn.disabled = total === 0;
    els.replaceAllBtn.disabled = total === 0;
    await applySearchReplacement(m, findStr, els.replaceInput.value, els.searchCaseInput.checked);
    pushHistorySnapshot();
    renderOverlayCanvas();
    renderInteractionHandles();
    renderThumbsPanel();
  }

  async function replaceAllMatches() {
    const findStr = els.findInput.value;
    if (!editorState.searchMatches.length || !findStr) return;
    const rep = els.replaceInput.value;
    const mc = els.searchCaseInput.checked;
    const pending = editorState.searchMatches.slice();
    editorState.searchMatches = [];
    editorState.activeMatchIndex = -1;
    els.searchCount.textContent = '0 / 0';
    els.replaceOneBtn.disabled = true;
    els.replaceAllBtn.disabled = true;
    for (const m of pending) {
      await applySearchReplacement(m, findStr, rep, mc);
    }
    pushHistorySnapshot();
    renderOverlayCanvas();
    renderInteractionHandles();
    renderThumbsPanel();
  }

  // =========================================================
  // EXPORTACIÓN EXACTA CON PDF-LIB + @PDF-LIB/FONTKIT
  // =========================================================
  async function dataUrlToBytes(dataUrl) {
    const res = await fetch(dataUrl);
    return new Uint8Array(await res.arrayBuffer());
  }

  async function stampItemOnPdfPage(outDoc, pdfPage, pageBox, totalRot, visualW, visualH, item, imageCache, pendingLinks) {
    const { rgb, degrees } = window.PDFLib;
    const toColor = (hex) => {
      const [r, g, b] = shared.hexToRgbTuple(hex);
      return rgb(r, g, b);
    };

    if (item.kind === 'whiteout') {
      const pt = shared.visualToPdfPoint(item.x, visualH - (item.y + item.h), pageBox, totalRot);
      pdfPage.drawRectangle({
        x: pt.x,
        y: pt.y,
        width: item.w,
        height: item.h,
        color: toColor(item.color || '#FFFFFF'),
        opacity: item.opacity ?? 1,
        rotate: degrees(pt.rotateDeg),
      });
      return;
    }

    if (item.kind === 'annotate') {
      const c = toColor(item.color);
      if (item.subkind === 'highlight') {
        const pt = shared.visualToPdfPoint(item.x, visualH - (item.y + item.h), pageBox, totalRot);
        pdfPage.drawRectangle({
          x: pt.x,
          y: pt.y,
          width: item.w,
          height: item.h,
          color: c,
          opacity: item.opacity ?? 0.35,
          rotate: degrees(pt.rotateDeg),
        });
      } else {
        const yVis = item.subkind === 'underline' ? item.y + item.h : item.y + item.h / 2;
        const p1 = shared.visualToPdfPoint(item.x, visualH - yVis, pageBox, totalRot);
        const p2 = shared.visualToPdfPoint(item.x + item.w, visualH - yVis, pageBox, totalRot);
        pdfPage.drawLine({
          start: { x: p1.x, y: p1.y },
          end: { x: p2.x, y: p2.y },
          thickness: item.strokeWidth || 1.8,
          color: c,
          opacity: item.opacity ?? 0.9,
        });
      }
      return;
    }

    if (item.kind === 'ink') {
      if (!item.points || item.points.length < 2) return;
      const c = toColor(item.color);
      const op = item.opacity ?? (item.highlight ? 0.36 : 1);
      const thick = item.strokeWidth || 2.5;
      for (let i = 1; i < item.points.length; i += 1) {
        const p1 = shared.visualToPdfPoint(item.points[i - 1].x, visualH - item.points[i - 1].y, pageBox, totalRot);
        const p2 = shared.visualToPdfPoint(item.points[i].x, visualH - item.points[i].y, pageBox, totalRot);
        pdfPage.drawLine({
          start: { x: p1.x, y: p1.y },
          end: { x: p2.x, y: p2.y },
          thickness: thick,
          color: c,
          opacity: op,
          lineCap: window.PDFLib.LineCapStyle.Round,
        });
      }
      return;
    }

    if (item.kind === 'shape') {
      const c = toColor(item.color || '#DC2626');
      const op = item.opacity ?? 1;
      const sw = item.strokeWidth || 2;
      if (item.subkind === 'rect') {
        const pt = shared.visualToPdfPoint(item.x, visualH - (item.y + item.h), pageBox, totalRot);
        pdfPage.drawRectangle({
          x: pt.x,
          y: pt.y,
          width: item.w,
          height: item.h,
          borderColor: c,
          borderWidth: sw,
          borderOpacity: op,
          color: item.fillEnabled ? toColor(item.fillColor || '#FFFFFF') : undefined,
          opacity: item.fillEnabled ? op : undefined,
          rotate: degrees(pt.rotateDeg),
        });
      } else if (item.subkind === 'ellipse') {
        const pt = shared.visualToPdfPoint(item.x + item.w / 2, visualH - (item.y + item.h / 2), pageBox, totalRot);
        pdfPage.drawEllipse({
          x: pt.x,
          y: pt.y,
          xScale: Math.max(1, item.w / 2),
          yScale: Math.max(1, item.h / 2),
          borderColor: c,
          borderWidth: sw,
          borderOpacity: op,
          color: item.fillEnabled ? toColor(item.fillColor || '#FFFFFF') : undefined,
          opacity: item.fillEnabled ? op : undefined,
          rotate: degrees(pt.rotateDeg),
        });
      } else if (item.subkind === 'line' || item.subkind === 'arrow') {
        const p1 = shared.visualToPdfPoint(item.x1, visualH - item.y1, pageBox, totalRot);
        const p2 = shared.visualToPdfPoint(item.x2, visualH - item.y2, pageBox, totalRot);
        pdfPage.drawLine({ start: { x: p1.x, y: p1.y }, end: { x: p2.x, y: p2.y }, thickness: sw, color: c, opacity: op });
        if (item.subkind === 'arrow') {
          const head = getArrowHeadPoints(item.x1, item.y1, item.x2, item.y2, Math.max(8, sw * 4));
          const hl = shared.visualToPdfPoint(head.leftX, visualH - head.leftY, pageBox, totalRot);
          const hr = shared.visualToPdfPoint(head.rightX, visualH - head.rightY, pageBox, totalRot);
          pdfPage.drawLine({ start: { x: hl.x, y: hl.y }, end: { x: p2.x, y: p2.y }, thickness: sw, color: c, opacity: op });
          pdfPage.drawLine({ start: { x: hr.x, y: hr.y }, end: { x: p2.x, y: p2.y }, thickness: sw, color: c, opacity: op });
        }
      } else if (item.subkind === 'check') {
        const pts = [
          [item.x + item.w * 0.16, item.y + item.h * 0.54],
          [item.x + item.w * 0.42, item.y + item.h * 0.8],
          [item.x + item.w * 0.84, item.y + item.h * 0.22],
        ].map(([vx, vy]) => shared.visualToPdfPoint(vx, visualH - vy, pageBox, totalRot));
        pdfPage.drawLine({ start: { x: pts[0].x, y: pts[0].y }, end: { x: pts[1].x, y: pts[1].y }, thickness: sw, color: c, opacity: op });
        pdfPage.drawLine({ start: { x: pts[1].x, y: pts[1].y }, end: { x: pts[2].x, y: pts[2].y }, thickness: sw, color: c, opacity: op });
      } else if (item.subkind === 'cross') {
        const a1 = shared.visualToPdfPoint(item.x + item.w * 0.2, visualH - (item.y + item.h * 0.2), pageBox, totalRot);
        const a2 = shared.visualToPdfPoint(item.x + item.w * 0.8, visualH - (item.y + item.h * 0.8), pageBox, totalRot);
        const b1 = shared.visualToPdfPoint(item.x + item.w * 0.8, visualH - (item.y + item.h * 0.2), pageBox, totalRot);
        const b2 = shared.visualToPdfPoint(item.x + item.w * 0.2, visualH - (item.y + item.h * 0.8), pageBox, totalRot);
        pdfPage.drawLine({ start: { x: a1.x, y: a1.y }, end: { x: a2.x, y: a2.y }, thickness: sw, color: c, opacity: op });
        pdfPage.drawLine({ start: { x: b1.x, y: b1.y }, end: { x: b2.x, y: b2.y }, thickness: sw, color: c, opacity: op });
      }
      return;
    }

    if (item.kind === 'image') {
      let embedded = imageCache.get(item.dataUrl);
      if (!embedded) {
        const bytes = await dataUrlToBytes(item.dataUrl);
        embedded = item.mime === 'image/jpeg' ? await outDoc.embedJpg(bytes) : await outDoc.embedPng(bytes);
        imageCache.set(item.dataUrl, embedded);
      }
      const pt = shared.visualToPdfPoint(item.x, visualH - (item.y + item.h), pageBox, totalRot);
      pdfPage.drawImage(embedded, {
        x: pt.x,
        y: pt.y,
        width: item.w,
        height: item.h,
        opacity: item.opacity ?? 1,
        rotate: degrees(pt.rotateDeg),
      });
      return;
    }

    if (item.kind === 'link') {
      const c1 = shared.visualToPdfPoint(item.x, visualH - (item.y + item.h), pageBox, totalRot);
      const c2 = shared.visualToPdfPoint(item.x + item.w, visualH - item.y, pageBox, totalRot);
      pendingLinks.push({
        pdfPage,
        rect: [Math.min(c1.x, c2.x), Math.min(c1.y, c2.y), Math.max(c1.x, c2.x), Math.max(c1.y, c2.y)],
        linkType: item.linkType,
        target: item.target,
      });
      return;
    }

    if (item.kind === 'text') {
      const famId = fontEngine.resolveFamilyId(item.fontFamily);
      const font = await fontEngine.embedFontIntoDoc(outDoc, famId, item.bold, item.italic);
      const pad = item.fromDetectedRun ? 0 : 2;
      const tAngle = item.textAngle || 0;
      const isRotatedText = tAngle !== 0;
      const innerW = isRotatedText ? Math.max(item.advW || 100, item.w, item.h) : Math.max(20, item.w - pad * 2);
      const lines = wrapTextLines(item.text, innerW, item.fontSize, font);
      const asc = font.heightAtSize(item.fontSize, { descender: false });
      const lineMult = item.lineHeightMult || 1.25;
      const lineH = item.fontSize * lineMult;
      const boxH = isRotatedText ? item.h : Math.max(item.h, pad * 2 + lines.length * lineH);
      const ls = item.letterSpacing || 0;
      const align = isRotatedText ? 'left' : (item.align || 'left');
      const itemOpacity = item.opacity ?? 1;

      const lineCoords = lines.map((line) => {
        const lineW = measureTrackedTextWidth(line, item.fontSize, font, ls);
        let lineX = isRotatedText ? 0 : item.x + pad;
        if (!isRotatedText) {
          if (align === 'center') lineX = item.x + pad + Math.max(0, (innerW - lineW) / 2);
          else if (align === 'right') lineX = item.x + pad + Math.max(0, innerW - lineW);
        }
        return { line, lineX, lineW };
      });

      const hasBg = item.opaqueBg && item.bgMode !== 'none';
      if (hasBg) {
        const cover = getTextCoverageBox(item, pad, lineCoords, boxH);
        const bgPt = shared.visualToPdfPoint(cover.x, visualH - (cover.y + cover.h), pageBox, totalRot);
        let drewPatch = false;
        if (item.bgMode === 'patch' && item.bgPatchDataUrl) {
          try {
            let patchEmb = imageCache.get(item.bgPatchDataUrl);
            if (!patchEmb) {
              const pBytes = await dataUrlToBytes(item.bgPatchDataUrl);
              patchEmb = await outDoc.embedPng(pBytes);
              imageCache.set(item.bgPatchDataUrl, patchEmb);
            }
            pdfPage.drawImage(patchEmb, {
              x: bgPt.x,
              y: bgPt.y,
              width: cover.w,
              height: cover.h,
              opacity: itemOpacity,
              rotate: degrees(bgPt.rotateDeg),
            });
            drewPatch = true;
          } catch {
            drewPatch = false;
          }
        }
        if (!drewPatch) {
          pdfPage.drawRectangle({
            x: bgPt.x,
            y: bgPt.y,
            width: cover.w,
            height: cover.h,
            color: toColor(item.bgColor || '#FFFFFF'),
            opacity: itemOpacity,
            rotate: degrees(bgPt.rotateDeg),
          });
        }
      }

      const txtColor = toColor(item.color || '#1C1C1E');
      const decoThick = Math.max(0.8, item.fontSize * 0.07);
      const dxAnchor = isRotatedText ? item.x - (item.origBoxX ?? item.x) : 0;
      const dyAnchor = isRotatedText ? item.y - (item.origBoxY ?? item.y) : 0;
      const axBase = isRotatedText ? (item.origAnchorX ?? item.x) + dxAnchor : 0;
      const ayBase = isRotatedText ? (item.origAnchorY ?? item.y) + dyAnchor : 0;
      const rad = (tAngle * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);

      lineCoords.forEach(({ line, lineX, lineW }, idx) => {
        if (!line) return;
        const visOriginX = isRotatedText ? axBase - sinR * (idx * lineH) : lineX;
        const visOriginY = isRotatedText ? ayBase + cosR * (idx * lineH) : item.y + pad + asc + idx * lineH;

        if (Math.abs(ls) >= 0.04) {
          let adv = 0;
          for (const ch of line) {
            const cxVis = visOriginX + cosR * adv;
            const cyVis = visOriginY + sinR * adv;
            const pt = shared.visualToPdfPoint(cxVis, visualH - cyVis, pageBox, totalRot);
            pdfPage.drawText(ch, {
              x: pt.x,
              y: pt.y,
              size: item.fontSize,
              font,
              color: txtColor,
              opacity: itemOpacity,
              rotate: degrees((pt.rotateDeg - tAngle + 360) % 360),
            });
            adv += font.widthOfTextAtSize(ch, item.fontSize) + ls;
          }
        } else {
          const pt = shared.visualToPdfPoint(visOriginX, visualH - visOriginY, pageBox, totalRot);
          pdfPage.drawText(line, {
            x: pt.x,
            y: pt.y,
            size: item.fontSize,
            font,
            color: txtColor,
            opacity: itemOpacity,
            rotate: degrees((pt.rotateDeg - tAngle + 360) % 360),
          });
        }

        if (item.underline && line.trim()) {
          const uOff = Math.max(1.1, item.fontSize * 0.12);
          const ux1 = visOriginX - sinR * uOff;
          const uy1 = visOriginY + cosR * uOff;
          const u1 = shared.visualToPdfPoint(ux1, visualH - uy1, pageBox, totalRot);
          const u2 = shared.visualToPdfPoint(ux1 + cosR * lineW, visualH - (uy1 + sinR * lineW), pageBox, totalRot);
          pdfPage.drawLine({
            start: { x: u1.x, y: u1.y },
            end: { x: u2.x, y: u2.y },
            thickness: decoThick,
            color: txtColor,
            opacity: itemOpacity,
          });
        }
        if (item.strikethrough && line.trim()) {
          const sOff = -asc * 0.34;
          const sx1 = visOriginX - sinR * sOff;
          const sy1 = visOriginY + cosR * sOff;
          const s1 = shared.visualToPdfPoint(sx1, visualH - sy1, pageBox, totalRot);
          const s2 = shared.visualToPdfPoint(sx1 + cosR * lineW, visualH - (sy1 + sinR * lineW), pageBox, totalRot);
          pdfPage.drawLine({
            start: { x: s1.x, y: s1.y },
            end: { x: s2.x, y: s2.y },
            thickness: decoThick,
            color: txtColor,
            opacity: itemOpacity,
          });
        }
      });
    }
  }

  async function buildEditedPdfBytes() {
    commitInlineTextIfAny();
    const outDoc = await window.PDFLib.PDFDocument.create();
    fontEngine.ensureFontkit(outDoc);

    const loadedSources = new Map();
    const imageCache = new Map();
    const pendingLinks = [];

    for (const page of editorState.pages) {
      let pdfPage;
      if (page.type === 'pdf') {
        let srcDoc = loadedSources.get(page.sourceId);
        if (!srcDoc) {
          const src = editorState.sources.get(page.sourceId);
          srcDoc = await window.PDFLib.PDFDocument.load(src.pdfBytes);
          loadedSources.set(page.sourceId, srcDoc);
        }
        const [copied] = await outDoc.copyPages(srcDoc, [page.srcPageIndex]);
        pdfPage = copied;
        outDoc.addPage(pdfPage);
      } else {
        pdfPage = outDoc.addPage([page.baseBox.width, page.baseBox.height]);
      }

      const { width: visualW, height: visualH, totalRot } = getPageVisualDims(page);
      pdfPage.setRotation(window.PDFLib.degrees(totalRot));
      const box = shared.getEffectivePageBox(pdfPage);

      for (const item of page.items) {
        await stampItemOnPdfPage(outDoc, pdfPage, box, totalRot, visualW, visualH, item, imageCache, pendingLinks);
      }
    }

    const { PDFName, PDFString } = window.PDFLib;
    const outPages = outDoc.getPages();
    for (const lk of pendingLinks) {
      if (lk.linkType === 'page') {
        const num = Math.max(1, Math.min(outPages.length, parseInt(lk.target, 10) || 1));
        const targetPage = outPages[num - 1];
        const annot = outDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: lk.rect,
          Border: [0, 0, 0],
          Dest: [targetPage.ref, PDFName.of('Fit')],
        });
        lk.pdfPage.node.addAnnot(outDoc.context.register(annot));
      } else {
        let uri = String(lk.target || 'https://ejemplo.com').trim();
        if (lk.linkType === 'email' && !uri.startsWith('mailto:')) uri = `mailto:${uri}`;
        const annot = outDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: lk.rect,
          Border: [0, 0, 0],
          A: { Type: 'Action', S: 'URI', URI: PDFString.of(uri) },
        });
        lk.pdfPage.node.addAnnot(outDoc.context.register(annot));
      }
    }

    return await outDoc.save();
  }

  async function downloadEditedPdf() {
    if (!editorState.pages.length || editorState.isExporting) return;
    clearError();
    editorState.isExporting = true;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = 'Exportando PDF...';

    try {
      const pdfBytes = await buildEditedPdfBytes();
      let filename = (els.outputFilename.value || '').trim() || 'Documento_Editado.pdf';
      if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);

      els.footerNote.textContent = `Descargado: ${filename}`;
    } catch (err) {
      showError(`No se pudo exportar el PDF editado: ${err.message || 'error inesperado.'}`);
    } finally {
      editorState.isExporting = false;
      els.downloadBtn.textContent = 'Descargar PDF editado';
      els.downloadBtn.disabled = editorState.pages.length === 0;
    }
  }

  function renderEditorAll() {
    renderThumbsPanel();
    renderActivePdfPage();
    renderInspector();
    syncUndoRedoButtons();
  }

  function bindEditorEvents() {
    els.fileInput.addEventListener('change', (e) => {
      importFilesToEditor(e.target.files);
      e.target.value = '';
    });

    els.imageInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handleImageOverlayFile(e.target.files[0]);
      e.target.value = '';
    });

    els.emptyUploadBtn.addEventListener('click', () => els.fileInput.click());
    els.addFileBtn.addEventListener('click', () => els.fileInput.click());
    els.clearDocBtn.addEventListener('click', clearDocument);
    els.startBlankBtn.addEventListener('click', resetDocumentWithBlank);
    els.addBlankBtn.addEventListener('click', () => insertBlankPageAfter(editorState.activePageId));
    els.dismissErrorBtn.addEventListener('click', clearError);

    els.undoBtn.addEventListener('click', undo);
    els.redoBtn.addEventListener('click', redo);

    els.toolButtons.forEach((btn) => {
      btn.addEventListener('click', () => selectTool(btn.dataset.tool));
    });

    els.pageRotLeftBtn.addEventListener('click', () => editorState.activePageId && rotatePageBy(editorState.activePageId, -90));
    els.pageRotRightBtn.addEventListener('click', () => editorState.activePageId && rotatePageBy(editorState.activePageId, 90));
    els.pageInsertBlankBtn.addEventListener('click', () => insertBlankPageAfter(editorState.activePageId));
    els.pageDupBtn.addEventListener('click', () => editorState.activePageId && duplicatePage(editorState.activePageId));
    els.pageDelBtn.addEventListener('click', () => editorState.activePageId && deletePage(editorState.activePageId));

    els.zoomOutBtn.addEventListener('click', () => {
      if (!getActivePage()) return;
      editorState.zoomMode = 'manual';
      editorState.zoomScale = Math.max(0.25, Number((editorState.zoomScale / 1.2).toFixed(3)));
      editorState.cachedPageRender = null;
      renderActivePdfPage();
    });

    els.zoomInBtn.addEventListener('click', () => {
      if (!getActivePage()) return;
      editorState.zoomMode = 'manual';
      editorState.zoomScale = Math.min(3.0, Number((editorState.zoomScale * 1.2).toFixed(3)));
      editorState.cachedPageRender = null;
      renderActivePdfPage();
    });

    els.zoomFitBtn.addEventListener('click', () => {
      if (!getActivePage()) return;
      editorState.zoomMode = 'fit';
      editorState.cachedPageRender = null;
      renderActivePdfPage();
    });

    els.interactionLayer.addEventListener('pointerdown', onInteractionPointerDown);
    els.interactionLayer.addEventListener('pointermove', onInteractionPointerMove);
    els.interactionLayer.addEventListener('pointerup', onInteractionPointerUp);
    els.interactionLayer.addEventListener('pointercancel', onInteractionPointerUp);
    els.interactionLayer.addEventListener('dblclick', async (e) => {
      const page = getActivePage();
      if (!page || !editorState.cachedPageRender) return;
      const pt = canvasCoordsFromEvent(e);
      const hit = hitTestPageItem(page, pt);
      if (hit && hit.kind === 'text') {
        await startInlineTextEdit(hit);
        return;
      }
      if (editorState.activeTool === 'select' || editorState.activeTool === 'edit-text') {
        await editDetectedRunAtPoint(page, pt);
      }
    });

    els.inlineTextarea.addEventListener('blur', commitInlineTextIfAny);
    els.inlineTextarea.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') commitInlineTextIfAny();
    });

    // Buscar y reemplazar
    els.searchToggleBtn.addEventListener('click', () => {
      els.searchPanel.hidden = !els.searchPanel.hidden;
      if (!els.searchPanel.hidden) els.findInput.focus();
    });
    els.searchCloseBtn.addEventListener('click', () => {
      els.searchPanel.hidden = true;
      editorState.searchMatches = [];
      editorState.activeMatchIndex = -1;
      renderInteractionHandles();
    });
    els.findInput.addEventListener('input', runSearch);
    els.searchCaseInput.addEventListener('change', runSearch);
    els.searchPrevBtn.addEventListener('click', () => stepSearch(-1));
    els.searchNextBtn.addEventListener('click', () => stepSearch(1));
    els.replaceOneBtn.addEventListener('click', replaceCurrentMatch);
    els.replaceAllBtn.addEventListener('click', replaceAllMatches);

    // Drag & drop archivos en el lienzo
    els.stage.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      els.stage.classList.add('is-dragover');
    });
    els.stage.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && els.stage.contains(e.relatedTarget)) return;
      els.stage.classList.remove('is-dragover');
    });
    els.stage.addEventListener('drop', (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      els.stage.classList.remove('is-dragover');
      importFilesToEditor(e.dataTransfer.files);
    });

    // Modal de firma
    els.signCloseBtn.addEventListener('click', closeSignatureModal);
    els.signCancelBtn.addEventListener('click', closeSignatureModal);
    els.signSaveBtn.addEventListener('click', saveSignatureFromModal);
    els.signModal.addEventListener('click', (e) => {
      if (e.target === els.signModal) closeSignatureModal();
    });

    els.signTabButtons.forEach((b) => {
      b.addEventListener('click', () => switchSignTab(b.dataset.signTab));
    });
    els.signColorDots.forEach((dot) => {
      dot.addEventListener('click', () => {
        editorState.signColor = dot.dataset.signColor;
        els.signColorDots.forEach((d) => d.classList.toggle('is-active', d === dot));
        renderTypeSignPreview();
      });
    });
    els.signClearBtn.addEventListener('click', clearSignPad);
    els.signTypeInput.addEventListener('input', renderTypeSignPreview);
    els.signStyleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        editorState.signStyle = btn.dataset.signStyle;
        els.signStyleButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        renderTypeSignPreview();
      });
    });

    let signing = false;
    let lastPt = null;
    const padCoords = (ev) => {
      const r = els.signPadCanvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - r.left) / r.width) * els.signPadCanvas.width,
        y: ((ev.clientY - r.top) / r.height) * els.signPadCanvas.height,
      };
    };
    els.signPadCanvas.addEventListener('pointerdown', (ev) => {
      signing = true;
      lastPt = padCoords(ev);
      editorState.signHasDrawn = true;
      els.signPadCanvas.setPointerCapture(ev.pointerId);
    });
    els.signPadCanvas.addEventListener('pointermove', (ev) => {
      if (!signing || !lastPt) return;
      const pt = padCoords(ev);
      const ctx = els.signPadCanvas.getContext('2d');
      ctx.strokeStyle = editorState.signColor;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPt = pt;
    });
    ['pointerup', 'pointercancel'].forEach((evt) => {
      els.signPadCanvas.addEventListener(evt, () => {
        signing = false;
        lastPt = null;
      });
    });

    els.signUploadBtn.addEventListener('click', () => els.signUploadInput.click());
    els.signUploadInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = async () => {
        const img = await loadImageCached(r.result);
        const cv = els.signUploadPreview;
        const ctx = cv.getContext('2d');
        ctx.clearRect(0, 0, cv.width, cv.height);
        const s = Math.min((cv.width - 20) / img.width, (cv.height - 20) / img.height);
        const w = img.width * s;
        const h = img.height * s;
        ctx.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
        editorState.signUploadDataUrl = r.result;
      };
      r.readAsDataURL(file);
      e.target.value = '';
    });

    // Atajos de teclado dentro del editor
    window.addEventListener('keydown', (e) => {
      const editorEl = document.getElementById('editor-workspace');
      if (!editorEl || editorEl.hidden) return;
      const inField = e.target.closest('input, textarea, select');

      if (e.key === 'Escape') {
        if (!els.signModal.hidden) closeSignatureModal();
        else if (editorState.editingTextId) commitInlineTextIfAny();
        else if (editorState.activeTool !== 'select') selectTool('select');
        else if (editorState.selectedItemId) {
          editorState.selectedItemId = null;
          renderInteractionHandles();
          renderInspector();
        }
        return;
      }
      if (inField) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && editorState.selectedItemId) {
        e.preventDefault();
        const page = getActivePage();
        if (page) {
          page.items = page.items.filter((x) => x.id !== editorState.selectedItemId);
          editorState.selectedItemId = null;
          pushHistorySnapshot();
          renderOverlayCanvas();
          renderInteractionHandles();
          renderInspector();
          renderThumbsPanel();
        }
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      const editorEl = document.getElementById('editor-workspace');
      if (!editorEl || editorEl.hidden || editorState.zoomMode !== 'fit' || !getActivePage()) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        editorState.cachedPageRender = null;
        renderActivePdfPage();
      }, 120);
    });

    els.downloadBtn.addEventListener('click', downloadEditedPdf);
  }

  window.__EditorPdfApp = {
    onEnterScreen() {
      if (getActivePage()) {
        editorState.cachedPageRender = null;
        renderActivePdfPage();
      }
    },
    getState: () => editorState,
    clearDocument,
    analyzeRunAesthetics,
    findNearestNeighborStyle,
    samplePerimeterBackground,
    selectTool,
    openSignatureModal,
    insertQuickStamp,
    extractPageTextRuns,
    buildEditedPdfBytes,
    undo,
    redo,
  };

  bindEditorEvents();
  updateInteractionCursor();
  renderEditorAll();
})();
