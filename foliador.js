(() => {
  'use strict';

  const shared = window.__PdfShared;
  if (!shared) return;

  const MAX_LUM_CACHE = 80;
  const DEFAULT_SEED = 20261106;

  // =========================================================================
  // 1. PLANTILLAS DE TRAZOS MANUSCRITOS (0-9) Y FÍSICA DE BOLÍGRAFO
  // =========================================================================
  const DIGIT_TEMPLATES = {
    0: [
      [[[0.58, 0.14], [0.26, 0.18], [0.14, 0.52], [0.28, 0.86], [0.62, 0.90], [0.84, 0.56], [0.72, 0.20], [0.50, 0.12]]],
      [[[0.52, 0.12], [0.20, 0.26], [0.15, 0.60], [0.38, 0.91], [0.72, 0.84], [0.85, 0.48], [0.64, 0.14], [0.48, 0.14]]],
    ],
    1: [
      [[[0.14, 0.44], [0.36, 0.25], [0.56, 0.08]], [[0.56, 0.08], [0.57, 0.38], [0.59, 0.70], [0.62, 0.91], [0.66, 0.89]]],
      [[[0.18, 0.40], [0.38, 0.22], [0.58, 0.09]], [[0.58, 0.09], [0.56, 0.42], [0.58, 0.74], [0.60, 0.92], [0.64, 0.90]]],
    ],
    2: [
      [[[0.18, 0.28], [0.38, 0.10], [0.68, 0.14], [0.78, 0.34], [0.52, 0.62], [0.20, 0.86], [0.16, 0.90], [0.48, 0.88], [0.84, 0.89]]],
      [[[0.22, 0.25], [0.44, 0.09], [0.72, 0.16], [0.76, 0.38], [0.45, 0.66], [0.18, 0.88], [0.52, 0.89], [0.86, 0.87]]],
    ],
    3: [
      [[[0.15, 0.20], [0.38, 0.10], [0.64, 0.14], [0.56, 0.32], [0.32, 0.45], [0.58, 0.52], [0.84, 0.68], [0.66, 0.88], [0.28, 0.92], [0.10, 0.84], [0.14, 0.76]]],
      [[[0.18, 0.18], [0.42, 0.09], [0.68, 0.16], [0.54, 0.34], [0.30, 0.46], [0.62, 0.54], [0.86, 0.70], [0.62, 0.90], [0.24, 0.91], [0.12, 0.82]]],
    ],
    4: [
      [[[0.32, 0.12], [0.22, 0.36], [0.14, 0.58], [0.48, 0.57], [0.84, 0.55]], [[0.64, 0.10], [0.62, 0.48], [0.60, 0.92]]],
      [[[0.35, 0.14], [0.20, 0.42], [0.16, 0.60], [0.52, 0.58], [0.82, 0.56]], [[0.62, 0.12], [0.60, 0.52], [0.59, 0.93]]],
    ],
    5: [
      [[[0.66, 0.22], [0.62, 0.10], [0.34, 0.12], [0.12, 0.26], [0.22, 0.48], [0.28, 0.54], [0.20, 0.52], [0.48, 0.48], [0.76, 0.62], [0.74, 0.80], [0.42, 0.91], [0.16, 0.86], [0.18, 0.76], [0.26, 0.75]]],
      [[[0.68, 0.24], [0.64, 0.14], [0.30, 0.16], [0.14, 0.30], [0.22, 0.46], [0.52, 0.45], [0.78, 0.62], [0.80, 0.82], [0.52, 0.94], [0.24, 0.88], [0.22, 0.80]]],
      [[[0.24, 0.16], [0.20, 0.46], [0.48, 0.44], [0.78, 0.58], [0.74, 0.82], [0.44, 0.92], [0.18, 0.86], [0.20, 0.78]], [[0.24, 0.16], [0.48, 0.14], [0.72, 0.12]]],
    ],
    6: [
      [[[0.76, 0.20], [0.64, 0.09], [0.38, 0.14], [0.16, 0.38], [0.12, 0.68], [0.28, 0.90], [0.62, 0.90], [0.82, 0.76], [0.74, 0.64], [0.42, 0.65], [0.16, 0.70]]],
      [[[0.74, 0.18], [0.58, 0.08], [0.32, 0.18], [0.14, 0.44], [0.15, 0.74], [0.36, 0.92], [0.68, 0.88], [0.80, 0.72], [0.66, 0.62], [0.36, 0.65], [0.17, 0.72]]],
    ],
    7: [
      [[[0.14, 0.18], [0.48, 0.15], [0.82, 0.12]], [[0.82, 0.12], [0.62, 0.48], [0.42, 0.91]]],
      [[[0.16, 0.16], [0.50, 0.14], [0.80, 0.13]], [[0.80, 0.13], [0.58, 0.52], [0.38, 0.92]]],
    ],
    8: [
      [[[0.66, 0.16], [0.42, 0.10], [0.20, 0.22], [0.26, 0.40], [0.56, 0.52], [0.82, 0.68], [0.72, 0.88], [0.38, 0.92], [0.16, 0.78], [0.28, 0.58], [0.58, 0.38], [0.68, 0.18]]],
      [[[0.62, 0.14], [0.36, 0.11], [0.18, 0.25], [0.30, 0.44], [0.64, 0.56], [0.80, 0.74], [0.64, 0.91], [0.32, 0.90], [0.18, 0.72], [0.36, 0.52], [0.64, 0.32], [0.64, 0.15]]],
    ],
    9: [
      [[[0.76, 0.26], [0.62, 0.12], [0.32, 0.14], [0.16, 0.30], [0.28, 0.46], [0.58, 0.44], [0.76, 0.28]], [[0.76, 0.28], [0.72, 0.56], [0.64, 0.88], [0.56, 0.92]]],
      [[[0.74, 0.24], [0.56, 0.10], [0.26, 0.16], [0.18, 0.34], [0.36, 0.48], [0.66, 0.40], [0.75, 0.26]], [[0.75, 0.26], [0.68, 0.60], [0.58, 0.91]]],
    ],
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function catmullRomSpline(pts, numPoints = 180) {
    if (pts.length < 2) return pts;
    if (pts.length === 2) {
      const out = [];
      for (let i = 0; i < numPoints; i += 1) {
        const t = i / (numPoints - 1);
        out.push([
          pts[0][0] * (1 - t) + pts[1][0] * t,
          pts[0][1] * (1 - t) + pts[1][1] * t,
        ]);
      }
      return out;
    }
    const p0 = [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
    const pn = [
      2 * pts[pts.length - 1][0] - pts[pts.length - 2][0],
      2 * pts[pts.length - 1][1] - pts[pts.length - 2][1],
    ];
    const ext = [p0, ...pts, pn];
    const out = [];
    const segs = pts.length - 1;
    const ptsPerSeg = Math.max(16, Math.floor(numPoints / segs));
    for (let i = 0; i < segs; i += 1) {
      const P0 = ext[i];
      const P1 = ext[i + 1];
      const P2 = ext[i + 2];
      const P3 = ext[i + 3];
      for (let j = 0; j < ptsPerSeg; j += 1) {
        const t = j / ptsPerSeg;
        const t2 = t * t;
        const t3 = t2 * t;
        const x =
          0.5 *
          (2 * P1[0] +
            (-P0[0] + P2[0]) * t +
            (2 * P0[0] - 5 * P1[0] + 4 * P2[0] - P3[0]) * t2 +
            (-P0[0] + 3 * P1[0] - 3 * P2[0] + P3[0]) * t3);
        const y =
          0.5 *
          (2 * P1[1] +
            (-P0[1] + P2[1]) * t +
            (2 * P0[1] - 5 * P1[1] + 4 * P2[1] - P3[1]) * t2 +
            (-P0[1] + 3 * P1[1] - 3 * P2[1] + P3[1]) * t3);
        out.push([x, y]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function getInkPalette(colorMode) {
    if (colorMode === 'royal') {
      return { rBase: 35, gBase: 65, bBase: 185, rDark: 12, gDark: 28, bDark: 125 };
    }
    if (colorMode === 'black') {
      return { rBase: 55, gBase: 55, bBase: 60, rDark: 15, gDark: 15, bDark: 18 };
    }
    // BIC índigo calibrado
    return { rBase: 82, gBase: 76, bBase: 164, rDark: 22, gDark: 18, bDark: 106 };
  }

  function renderBallpointCanvas(numStr, seedOffset = 1, colorMode = 'indigo', globalSeed = DEFAULT_SEED) {
    const cleanStr = String(numStr).replace(/[^0-9]/g, '') || '1';
    const rng = mulberry32(globalSeed + seedOffset * 1009);
    const digitW = 86;
    const digitH = 128;
    const stepX = 74;
    const pad = 28;
    const nDigits = cleanStr.length;
    const canvasW = pad * 2 + digitW + (nDigits - 1) * stepX;
    const canvasH = pad * 2 + digitH;

    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = canvasW;
    rawCanvas.height = canvasH;
    const rawCtx = rawCanvas.getContext('2d');
    const imgData = rawCtx.createImageData(canvasW, canvasH);
    const data = imgData.data;
    const inkMap = new Float32Array(canvasW * canvasH);

    for (let idx = 0; idx < nDigits; idx += 1) {
      const ch = cleanStr[idx];
      const variants = DIGIT_TEMPLATES[ch] || DIGIT_TEMPLATES['0'];
      let vIdx = Math.floor(rng() * variants.length);
      if (nDigits >= 2 && idx > 0 && cleanStr[idx] === cleanStr[idx - 1]) {
        vIdx = idx % variants.length;
      }
      const strokes = variants[vIdx];
      const scaleX = 0.93 + rng() * 0.14;
      const scaleY = 0.93 + rng() * 0.14;
      const angleRad = (((rng() - 0.5) * 7.2) * Math.PI) / 180;
      const cosA = Math.cos(angleRad);
      const sinA = Math.sin(angleRad);
      const dxBase = pad + idx * (stepX + (rng() - 0.4) * 8);
      const dyBase = pad + (rng() - 0.45) * 10;

      const cache = {};
      for (const stroke of strokes) {
        const jittered = [];
        for (const [px, py] of stroke) {
          const key = `${px.toFixed(3)}_${py.toFixed(3)}`;
          if (!cache[key]) {
            const jx = px + (rng() - 0.5) * 0.032;
            const jy = py + (rng() - 0.5) * 0.032;
            const cx = (jx - 0.5) * scaleX;
            const cy = (jy - 0.5) * scaleY;
            const rx = cx * cosA - cy * sinA + 0.5;
            const ry = cx * sinA + cy * cosA + 0.5;
            cache[key] = [dxBase + rx * digitW, dyBase + ry * digitH];
          }
          jittered.push(cache[key]);
        }

        const curve = catmullRomSpline(jittered, 210);
        const nPts = curve.length;
        for (let iPt = 0; iPt < nPts; iPt += 1) {
          const [cx, cy] = curve[iPt];
          const tNorm = iPt / Math.max(1, nPts - 1);
          let pressure = 0.9 + 0.12 * Math.sin(tNorm * Math.PI * 3.5 + seedOffset);
          if (tNorm < 0.05) pressure = 0.62 + 0.38 * (tNorm / 0.05);
          else if (tNorm > 0.93) pressure = 0.55 + 0.45 * ((1 - tNorm) / 0.07);

          const radius = 2.85 * (0.86 + 0.2 * pressure);
          const extraPool =
            (tNorm > 0.03 && tNorm < 0.08) || (tNorm > 0.91 && tNorm < 0.96) ? 1.2 : 1.0;

          const ix0 = Math.max(0, Math.floor(cx - radius - 1));
          const ix1 = Math.min(canvasW - 1, Math.ceil(cx + radius + 1));
          const iy0 = Math.max(0, Math.floor(cy - radius - 1));
          const iy1 = Math.min(canvasH - 1, Math.ceil(cy + radius + 1));

          for (let yy = iy0; yy <= iy1; yy += 1) {
            for (let xx = ix0; xx <= ix1; xx += 1) {
              const dist = Math.hypot(xx - cx, yy - cy);
              if (dist <= radius) {
                const falloff = Math.max(0, 1 - Math.pow(dist / radius, 2.2));
                const val = falloff * pressure * extraPool;
                const cell = yy * canvasW + xx;
                if (val > inkMap[cell]) {
                  inkMap[cell] = Math.min(1.35, val + 0.16 * inkMap[cell]);
                }
              }
            }
          }
        }
      }
    }

    const pal = getInkPalette(colorMode);
    for (let i = 0; i < inkMap.length; i += 1) {
      const raw = inkMap[i] * (0.93 + rng() * 0.14);
      if (raw > 0.04) {
        const d = Math.min(1, raw / 1.15);
        const pIdx = i * 4;
        data[pIdx] = Math.round(pal.rBase - (pal.rBase - pal.rDark) * Math.pow(d, 1.1));
        data[pIdx + 1] = Math.round(pal.gBase - (pal.gBase - pal.gDark) * Math.pow(d, 1.1));
        data[pIdx + 2] = Math.round(pal.bBase - (pal.bBase - pal.bDark) * Math.pow(d, 1.2));
        data[pIdx + 3] = Math.min(254, Math.round(d * 252));
      }
    }
    rawCtx.putImageData(imgData, 0, 0);

    // Suavizado ligero equivalente a GaussianBlur(0.4px) del script Python
    const smoothCanvas = document.createElement('canvas');
    smoothCanvas.width = canvasW;
    smoothCanvas.height = canvasH;
    const smoothCtx = smoothCanvas.getContext('2d');
    if ('filter' in smoothCtx) {
      smoothCtx.filter = 'blur(0.4px)';
    }
    smoothCtx.drawImage(rawCanvas, 0, 0);
    if ('filter' in smoothCtx) {
      smoothCtx.filter = 'none';
    }
    return smoothCanvas;
  }

  async function canvasToPngBytes(canvas) {
    if (typeof canvas.toBlob === 'function') {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        return new Uint8Array(await blob.arrayBuffer());
      }
    }
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] || '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  // =========================================================================
  // 2. ESTADO Y REFERENCIAS DOM DEL MÓDULO
  // =========================================================================
  const foliarState = {
    items: [], // { id, name, sizeBytes, pageCount, pdfBytes, pdfJsDoc, annexLabel }
    currentPage: 1, // 1..totalPages
    zoomMode: 'fit', // 'fit' | 'manual'
    zoomScale: 1,
    globalSeed: DEFAULT_SEED,
    direction: 'reverse', // 'reverse' | 'normal'
    position: 'bottom-right', // 'bottom-right' | 'bottom-center' | 'top-right'
    colorMode: 'indigo', // 'indigo' | 'royal' | 'black'
    fontSize: 30,
    startNum: 1,
    reversePrint: true,
    smartDetect: true,
    whiteBacking: true,
    normalizeLandscapeA4: false,
    sampleNum: '55',
    isProcessing: false,
    dragSourceId: null,
    renderSeq: 0,
    zoomRenderTimer: null,
    cachedPageBase: null,
    lumStripCache: new Map(),
  };

  const els = {
    dropzone: document.getElementById('foliar-dropzone'),
    fileInput: document.getElementById('foliar-file-input'),
    emptyUploadBtn: document.getElementById('foliar-empty-upload-btn'),
    errorBanner: document.getElementById('foliar-error-banner'),
    errorText: document.getElementById('foliar-error-text'),
    dismissErrorBtn: document.getElementById('foliar-dismiss-error-btn'),
    fileCount: document.getElementById('foliar-file-count'),
    clearBtn: document.getElementById('foliar-clear-btn'),
    fileList: document.getElementById('foliar-file-list'),
    listEmpty: document.getElementById('foliar-list-empty'),

    previewFilename: document.getElementById('foliar-preview-filename'),
    previewMeta: document.getElementById('foliar-preview-meta'),
    prevPageBtn: document.getElementById('foliar-prev-page-btn'),
    nextPageBtn: document.getElementById('foliar-next-page-btn'),
    pagePositionLabel: document.getElementById('foliar-page-position-label'),
    zoomOutBtn: document.getElementById('foliar-zoom-out-btn'),
    zoomFitBtn: document.getElementById('foliar-zoom-fit-btn'),
    zoomInBtn: document.getElementById('foliar-zoom-in-btn'),
    activeFolioLabel: document.getElementById('foliar-active-folio-label'),

    canvasArea: document.getElementById('foliar-canvas-area'),
    emptyState: document.getElementById('foliar-empty-state'),
    pageFrame: document.getElementById('foliar-page-frame'),
    previewCanvas: document.getElementById('foliar-preview-canvas'),

    sampleNumInput: document.getElementById('foliar-sample-num'),
    randomizeBtn: document.getElementById('foliar-randomize-btn'),
    sampleStrokeCanvas: document.getElementById('foliar-sample-stroke'),
    sampleGridCanvas: document.getElementById('foliar-sample-grid'),

    miniNumInput: document.getElementById('foliar-mini-num'),
    miniRandomizeBtn: document.getElementById('foliar-mini-randomize-btn'),
    miniCanvas: document.getElementById('foliar-mini-canvas'),

    summary: document.getElementById('foliar-summary'),
    dirButtons: Array.from(document.querySelectorAll('[data-foliar-dir]')),
    posButtons: Array.from(document.querySelectorAll('[data-foliar-pos]')),
    inkButtons: Array.from(document.querySelectorAll('[data-foliar-ink]')),
    sizeInput: document.getElementById('foliar-size-input'),
    startInput: document.getElementById('foliar-start-input'),
    reversePrintInput: document.getElementById('foliar-reverse-print-input'),
    smartPosInput: document.getElementById('foliar-smart-pos-input'),
    whiteBgInput: document.getElementById('foliar-white-bg-input'),
    normalizeA4Input: document.getElementById('foliar-normalize-a4-input'),
    outputFilename: document.getElementById('foliar-output-filename'),
    downloadBtn: document.getElementById('foliar-download-btn'),
    footerNote: document.getElementById('foliar-footer-note'),
  };

  function showError(msg) {
    els.errorText.textContent = msg;
    els.errorBanner.hidden = false;
  }

  function clearError() {
    els.errorBanner.hidden = true;
    els.errorText.textContent = '';
  }

  function getTotalPages() {
    return foliarState.items.reduce((sum, item) => sum + item.pageCount, 0);
  }

  function getPageDescriptors() {
    const total = getTotalPages();
    const list = [];
    let globalIdx = 0;
    for (const item of foliarState.items) {
      for (let localIdx = 0; localIdx < item.pageCount; localIdx += 1) {
        const folioNum =
          foliarState.direction === 'reverse'
            ? foliarState.startNum + total - 1 - globalIdx
            : foliarState.startNum + globalIdx;
        list.push({
          globalIdx,
          seedOffset: globalIdx + 1,
          item,
          localIdx,
          folioNum,
          folioStr: String(folioNum),
          annexLabel: localIdx === 0 && item.annexLabel.trim() ? item.annexLabel.trim().toUpperCase() : '',
        });
        globalIdx += 1;
      }
    }
    return list;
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
      p.setAttribute('stroke-width', '1.45');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p);
    }
    return svg;
  }

  // =========================================================================
  // 3. MUESTRAS EN VIVO DE TRAZO A BOLÍGRAFO
  // =========================================================================
  function renderSampleCanvases() {
    const numStr = String(foliarState.sampleNum || '').replace(/[^0-9]/g, '') || '55';
    const { colorMode, globalSeed } = foliarState;

    // 1. Vista grande en estado vacío
    if (els.sampleStrokeCanvas) {
      const c1 = els.sampleStrokeCanvas;
      const ctx1 = c1.getContext('2d');
      ctx1.clearRect(0, 0, c1.width, c1.height);
      const rendered = renderBallpointCanvas(numStr, 1, colorMode, globalSeed);
      const scale = Math.min((c1.width - 28) / rendered.width, (c1.height - 20) / rendered.height);
      const dw = rendered.width * scale;
      const dh = rendered.height * scale;
      ctx1.drawImage(rendered, (c1.width - dw) / 2, (c1.height - dh) / 2, dw, dh);
    }

    // 2. Muestrario 0-9 en estado vacío
    if (els.sampleGridCanvas) {
      const c2 = els.sampleGridCanvas;
      const ctx2 = c2.getContext('2d');
      ctx2.clearRect(0, 0, c2.width, c2.height);
      const demoNums = ['55', '31', '6', '44', '21', '19', '8', '1'];
      demoNums.forEach((n, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const img = renderBallpointCanvas(n, idx + 10, colorMode, globalSeed);
        const s = 0.34;
        const dw = img.width * s;
        const dh = img.height * s;
        const x = 14 + col * 86 + (74 - dw) / 2;
        const y = 8 + row * 64 + (56 - dh) / 2;
        ctx2.drawImage(img, x, y, dw, dh);
      });
    }

    // 3. Tarjeta compacta siempre visible en panel derecho
    if (els.miniCanvas) {
      const c3 = els.miniCanvas;
      const ctx3 = c3.getContext('2d');
      ctx3.clearRect(0, 0, c3.width, c3.height);
      const rendered = renderBallpointCanvas(numStr, 1, colorMode, globalSeed);
      const scale = Math.min((c3.width - 20) / rendered.width, (c3.height - 10) / rendered.height);
      const dw = rendered.width * scale;
      const dh = rendered.height * scale;
      ctx3.drawImage(rendered, (c3.width - dw) / 2, (c3.height - dh) / 2, dw, dh);
    }
  }

  function randomizeStrokeSeed() {
    foliarState.globalSeed = Math.floor(Math.random() * 100000000);
    renderSampleCanvases();
    redrawFolioOverlayOrPreview();
  }

  // =========================================================================
  // 4. DETECCIÓN INTELIGENTE DE ESPACIO LIBRE + LAYOUT GEOMÉTRICO
  // =========================================================================
  function getLumCacheKey(itemId, localIdx, landscapeToPortrait) {
    return `${itemId}:${localIdx}:${landscapeToPortrait ? 1 : 0}`;
  }

  function cacheLumEntry(key, val) {
    if (foliarState.lumStripCache.has(key)) {
      foliarState.lumStripCache.delete(key);
    } else if (foliarState.lumStripCache.size >= MAX_LUM_CACHE) {
      const oldestKey = foliarState.lumStripCache.keys().next().value;
      if (oldestKey !== undefined) foliarState.lumStripCache.delete(oldestKey);
    }
    foliarState.lumStripCache.set(key, val);
  }

  /**
   * Renderiza una página con pdf.js a 72 DPI (1 px = 1 pt) y extrae luminancia
   * de la franja inferior/superior para evitar superponer el folio a textos o sellos.
   */
  async function getPageLuminanceMap(item, localIdx, rotateLandscapeA4) {
    const pdfJsPage = await item.pdfJsDoc.getPage(localIdx + 1);
    const vp1 = pdfJsPage.getViewport({ scale: 1 });
    const natW = vp1.width;
    const natH = vp1.height;
    const isRotatedLandscape = Boolean(rotateLandscapeA4 && natW > natH);
    const cacheKey = getLumCacheKey(item.id, localIdx, isRotatedLandscape);

    if (foliarState.lumStripCache.has(cacheKey)) {
      const existing = foliarState.lumStripCache.get(cacheKey);
      cacheLumEntry(cacheKey, existing);
      return existing;
    }

    const visW = isRotatedLandscape ? shared.A4_WIDTH_PT : natW;
    const visH = isRotatedLandscape ? shared.A4_HEIGHT_PT : natH;
    const wPx = Math.max(1, Math.round(visW));
    const hPx = Math.max(1, Math.round(visH));

    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(natW));
    off.height = Math.max(1, Math.round(natH));
    const offCtx = off.getContext('2d', { willReadFrequently: true });
    offCtx.fillStyle = '#ffffff';
    offCtx.fillRect(0, 0, off.width, off.height);
    await pdfJsPage.render({ canvasContext: offCtx, viewport: vp1 }).promise;

    let finalCanvas = off;
    if (isRotatedLandscape) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = wPx;
      finalCanvas.height = hPx;
      const fCtx = finalCanvas.getContext('2d', { willReadFrequently: true });
      fCtx.fillStyle = '#ffffff';
      fCtx.fillRect(0, 0, wPx, hPx);

      const geom = getLandscapeA4DrawGeometry(natW, natH);
      const vTop = visH - (geom.v + geom.drawVisH);

      fCtx.save();
      fCtx.translate(geom.u, vTop + geom.drawVisH);
      fCtx.rotate(-Math.PI / 2);
      fCtx.drawImage(off, 0, 0, geom.drawVisH, geom.drawVisW);
      fCtx.restore();
    }

    const fCtx = finalCanvas.getContext('2d', { willReadFrequently: true });
    const rgba = fCtx.getImageData(0, 0, wPx, hPx).data;
    const stripH = Math.min(145, hPx);

    // bottomLum: filas desde yCss = hPx - stripH hasta hPx - 1
    // topLum: filas desde yCss = 0 hasta stripH - 1
    const bottomLum = new Uint8Array(wPx * stripH);
    const bottomStartY = hPx - stripH;
    for (let row = 0; row < stripH; row += 1) {
      const srcY = bottomStartY + row;
      const srcRowOff = srcY * wPx;
      const dstRowOff = row * wPx;
      for (let x = 0; x < wPx; x += 1) {
        const p = (srcRowOff + x) * 4;
        bottomLum[dstRowOff + x] = Math.round(
          0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]
        );
      }
    }

    const topLum = new Uint8Array(wPx * stripH);
    for (let row = 0; row < stripH; row += 1) {
      const srcRowOff = row * wPx;
      for (let x = 0; x < wPx; x += 1) {
        const p = (srcRowOff + x) * 4;
        topLum[srcRowOff + x] = Math.round(
          0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]
        );
      }
    }

    const entry = { wPx, hPx, stripH, bottomStartY, bottomLum, topLum };
    cacheLumEntry(cacheKey, entry);
    return entry;
  }

  /**
   * Calcula posición visual exacta (u, v, dispW, dispH) desde esquina inferior izquierda visual
   * en puntos PDF, determinística para (globalSeed, seedOffset).
   */
  function computeFolioPlacement(visW, visH, canvasW, canvasH, seedOffset, lumMap) {
    const rng = mulberry32(foliarState.globalSeed + 777 + seedOffset * 131);
    const targetSize = shared.clampNumber(foliarState.fontSize, 16, 54, 30);
    const dispH = targetSize * 1.65 * (0.95 + rng() * 0.1);
    const dispW = dispH * (canvasW / Math.max(1, canvasH));

    let baseU = visW - dispW - 42 + (rng() - 0.5) * 14;
    let baseV = 18 + (rng() - 0.5) * 8;

    if (foliarState.position === 'bottom-center') {
      baseU = (visW - dispW) / 2 + (rng() - 0.5) * 18;
      baseV = 18 + (rng() - 0.5) * 8;
    } else if (foliarState.position === 'top-right') {
      baseU = visW - dispW - 42 + (rng() - 0.5) * 14;
      baseV = visH - dispH - 22 + (rng() - 0.5) * 8;
    }

    const clampU = (val) => Math.max(6, Math.min(Math.max(6, visW - dispW - 6), val));
    const clampV = (val) => Math.max(6, Math.min(Math.max(6, visH - dispH - 6), val));
    baseU = clampU(baseU);
    baseV = clampV(baseV);

    if (!foliarState.smartDetect || !lumMap) {
      return { u: baseU, v: baseV, dispW, dispH };
    }

    const { wPx, hPx, stripH, bottomStartY, bottomLum, topLum } = lumMap;
    const isTop = foliarState.position === 'top-right';
    const isCenter = foliarState.position === 'bottom-center';

    const duCandidates = isCenter
      ? [0, -16, 16, -34, 34, -56, 56]
      : [0, -14, 12, -28, -46, -68, -90];
    const dvCandidates = isTop
      ? [0, -6, 6, -14, -24, -34, -44]
      : [0, 6, -6, 14, 24, 34, 44];

    let bestScore = Infinity;
    let bestPos = { u: baseU, v: baseV };

    for (const dv of dvCandidates) {
      for (const du of duCandidates) {
        const candU = baseU + du;
        const candV = baseV + dv;

        // Límites por zona para no invadir el borde opuesto
        if (candU < 8 || candU + dispW > visW - 8) continue;
        if (!isCenter && candU < visW * 0.48) continue;
        if (candV < 6 || candV + dispH > visH - 6) continue;
        if (!isTop && candV + dispH > stripH - 4) continue;
        if (isTop && candV < visH - stripH + 4) continue;

        // Zona central de tinta de los dígitos (misma proporción que el respaldo)
        const inkU0 = candU + dispW * 0.12;
        const inkU1 = candU + dispW * 0.88;
        const yTopCss = hPx - (candV + dispH * 0.88);
        const yBotCss = hPx - (candV + dispH * 0.12);

        const ix0 = Math.max(0, Math.floor(inkU0));
        const ix1 = Math.min(wPx, Math.ceil(inkU1));

        let darkCount = 0;
        if (!isTop) {
          const r0 = Math.max(0, Math.floor(yTopCss - bottomStartY));
          const r1 = Math.min(stripH, Math.ceil(yBotCss - bottomStartY));
          if (r1 <= r0 || ix1 <= ix0) continue;
          for (let r = r0; r < r1; r += 1) {
            const off = r * wPx;
            for (let x = ix0; x < ix1; x += 1) {
              if (bottomLum[off + x] < 195) darkCount += 1;
            }
          }
        } else {
          const r0 = Math.max(0, Math.floor(yTopCss));
          const r1 = Math.min(stripH, Math.ceil(yBotCss));
          if (r1 <= r0 || ix1 <= ix0) continue;
          for (let r = r0; r < r1; r += 1) {
            const off = r * wPx;
            for (let x = ix0; x < ix1; x += 1) {
              if (topLum[off + x] < 195) darkCount += 1;
            }
          }
        }

        const score = darkCount * 12 + Math.abs(du) * 0.18 + Math.abs(dv) * 0.25;
        if (score < bestScore) {
          bestScore = score;
          bestPos = { u: candU, v: candV };
          if (darkCount === 0 && Math.abs(du) <= 16 && Math.abs(dv) <= 6) {
            return { u: bestPos.u, v: bestPos.v, dispW, dispH };
          }
        }
      }
    }

    return { u: bestPos.u, v: bestPos.v, dispW, dispH };
  }

  function getLandscapeA4DrawGeometry(natW, natH) {
    const visW = shared.A4_WIDTH_PT;
    const visH = shared.A4_HEIGHT_PT;
    const padSide = 24;
    const padTop = 22;
    const padBottom = 74;
    const availW = visW - padSide * 2;
    const availH = visH - padTop - padBottom;
    // Al rotar 90° antihorario, natH pasa a ser ancho y natW alto
    const scale = Math.min(availW / natH, availH / natW);
    const drawVisW = natH * scale;
    const drawVisH = natW * scale;
    const u = (visW - drawVisW) / 2;
    const v = padBottom + (availH - drawVisH) / 2;
    return { visW, visH, scale, drawVisW, drawVisH, u, v };
  }

  // =========================================================================
  // 5. VISTA PREVIA EN CANVAS DE PÁGINA REAL
  // =========================================================================
  function getPreviewScale(visW, visH) {
    if (foliarState.zoomMode === 'manual') {
      return foliarState.zoomScale;
    }
    const padX = 56;
    const padY = 56;
    const availW = Math.max(220, els.canvasArea.clientWidth - padX);
    const availH = Math.max(220, els.canvasArea.clientHeight - padY);
    const fit = Math.min(availW / visW, availH / visH, 2.2);
    return Math.max(0.2, Number(fit.toFixed(4)));
  }

  function syncFoliarZoomLabel() {
    if (!els.zoomFitBtn) return;
    if (!foliarState.items.length) {
      els.zoomFitBtn.textContent = 'Ajustar';
      return;
    }
    const pct = Math.round(foliarState.zoomScale * 100);
    els.zoomFitBtn.textContent =
      foliarState.zoomMode === 'fit' ? `Ajustar (${pct}%)` : `${pct}%`;
  }

  function drawOverlayOnPreviewCanvas(ctx, scale, dpr, visW, visH, desc, lumMap) {
    const ballCanvas = renderBallpointCanvas(
      desc.folioStr,
      desc.seedOffset,
      foliarState.colorMode,
      foliarState.globalSeed
    );
    const placement = computeFolioPlacement(
      visW,
      visH,
      ballCanvas.width,
      ballCanvas.height,
      desc.seedOffset,
      lumMap
    );

    ctx.save();
    ctx.scale(dpr * scale, dpr * scale);

    // Rótulo de anexo en pág. 1 si se especificó para ese archivo
    if (desc.annexLabel) {
      ctx.font = '700 14px Helvetica, Arial, sans-serif';
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const measuredW = ctx.measureText(desc.annexLabel).width;
      const labelU = Math.min(visW * 0.62, Math.max(24, visW - measuredW - 24));
      const labelYCss = 55;
      ctx.fillText(desc.annexLabel, labelU, labelYCss);
    }

    // Respaldo claro opcional bajo los dígitos
    const boxTopCss = visH - (placement.v + placement.dispH);
    if (foliarState.whiteBacking) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fillRect(
        placement.u + placement.dispW * 0.12,
        boxTopCss + placement.dispH * 0.12,
        placement.dispW * 0.76,
        placement.dispH * 0.76
      );
      ctx.restore();
    }

    ctx.drawImage(
      ballCanvas,
      placement.u,
      boxTopCss,
      placement.dispW,
      placement.dispH
    );

    ctx.restore();
  }

  async function renderFoliarPreview() {
    const descriptors = getPageDescriptors();
    if (!descriptors.length) {
      els.emptyState.hidden = false;
      els.pageFrame.hidden = true;
      foliarState.cachedPageBase = null;
      syncFoliarToolbar();
      return;
    }

    if (foliarState.currentPage < 1) foliarState.currentPage = 1;
    if (foliarState.currentPage > descriptors.length) {
      foliarState.currentPage = descriptors.length;
    }

    const desc = descriptors[foliarState.currentPage - 1];
    els.emptyState.hidden = true;
    els.pageFrame.hidden = false;

    const seq = ++foliarState.renderSeq;
    try {
      const pdfJsPage = await desc.item.pdfJsDoc.getPage(desc.localIdx + 1);
      if (seq !== foliarState.renderSeq) return;

      const vp1 = pdfJsPage.getViewport({ scale: 1 });
      const natW = vp1.width;
      const natH = vp1.height;
      const rotateLandscape = Boolean(foliarState.normalizeLandscapeA4 && natW > natH);
      const visW = rotateLandscape ? shared.A4_WIDTH_PT : natW;
      const visH = rotateLandscape ? shared.A4_HEIGHT_PT : natH;

      const scale = getPreviewScale(visW, visH);
      foliarState.zoomScale = scale;
      syncFoliarZoomLabel();

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(1, Math.round(visW * scale));
      const cssH = Math.max(1, Math.round(visH * scale));
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = pxW;
      baseCanvas.height = pxH;
      const baseCtx = baseCanvas.getContext('2d');
      baseCtx.fillStyle = '#ffffff';
      baseCtx.fillRect(0, 0, pxW, pxH);

      if (!rotateLandscape) {
        const vp = pdfJsPage.getViewport({ scale: scale * dpr });
        await pdfJsPage.render({ canvasContext: baseCtx, viewport: vp }).promise;
      } else {
        const geom = getLandscapeA4DrawGeometry(natW, natH);
        const natScale = geom.scale * scale * dpr;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = Math.max(1, Math.round(natW * natScale));
        srcCanvas.height = Math.max(1, Math.round(natH * natScale));
        const srcCtx = srcCanvas.getContext('2d');
        srcCtx.fillStyle = '#ffffff';
        srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
        await pdfJsPage.render({
          canvasContext: srcCtx,
          viewport: pdfJsPage.getViewport({ scale: natScale }),
        }).promise;

        baseCtx.save();
        baseCtx.scale(scale * dpr, scale * dpr);
        const vTop = visH - (geom.v + geom.drawVisH);
        baseCtx.translate(geom.u, vTop + geom.drawVisH);
        baseCtx.rotate(-Math.PI / 2);
        baseCtx.drawImage(srcCanvas, 0, 0, geom.drawVisH, geom.drawVisW);
        baseCtx.restore();
      }

      if (seq !== foliarState.renderSeq) return;

      let lumMap = null;
      if (foliarState.smartDetect) {
        lumMap = await getPageLuminanceMap(desc.item, desc.localIdx, foliarState.normalizeLandscapeA4);
        if (seq !== foliarState.renderSeq) return;
      }

      foliarState.cachedPageBase = {
        descKey: `${desc.item.id}:${desc.localIdx}:${rotateLandscape ? 1 : 0}`,
        visW,
        visH,
        scale,
        dpr,
        cssW,
        cssH,
        baseCanvas,
        lumMap,
      };

      els.previewCanvas.width = pxW;
      els.previewCanvas.height = pxH;
      els.previewCanvas.style.width = `${cssW}px`;
      els.previewCanvas.style.height = `${cssH}px`;

      const outCtx = els.previewCanvas.getContext('2d');
      outCtx.drawImage(baseCanvas, 0, 0);
      drawOverlayOnPreviewCanvas(outCtx, scale, dpr, visW, visH, desc, lumMap);
      syncFoliarToolbar(visW, visH);
    } catch (err) {
      if (seq === foliarState.renderSeq) {
        showError(`No se pudo previsualizar la página: ${err.message || 'error inesperado.'}`);
      }
    }
  }

  async function redrawFolioOverlayOrPreview() {
    const descriptors = getPageDescriptors();
    if (!descriptors.length) {
      syncFoliarToolbar();
      return;
    }
    const desc = descriptors[Math.min(descriptors.length - 1, Math.max(0, foliarState.currentPage - 1))];
    const cached = foliarState.cachedPageBase;
    const expectedPrefix = `${desc.item.id}:${desc.localIdx}:`;

    if (!cached || !cached.descKey.startsWith(expectedPrefix)) {
      await renderFoliarPreview();
      return;
    }

    if (foliarState.smartDetect && !cached.lumMap) {
      cached.lumMap = await getPageLuminanceMap(
        desc.item,
        desc.localIdx,
        foliarState.normalizeLandscapeA4
      );
    }

    const outCtx = els.previewCanvas.getContext('2d');
    outCtx.clearRect(0, 0, els.previewCanvas.width, els.previewCanvas.height);
    outCtx.drawImage(cached.baseCanvas, 0, 0);
    drawOverlayOnPreviewCanvas(
      outCtx,
      cached.scale,
      cached.dpr,
      cached.visW,
      cached.visH,
      desc,
      foliarState.smartDetect ? cached.lumMap : null
    );
    syncFoliarToolbar(cached.visW, cached.visH);
  }

  // =========================================================================
  // 6. LISTA DE DOCUMENTOS, SINCRONIZACIÓN DE UI Y DRAG-AND-DROP
  // =========================================================================
  function syncFoliarToolbar(visW = null, visH = null) {
    const descriptors = getPageDescriptors();
    const total = descriptors.length;

    if (!total) {
      els.previewFilename.textContent = 'Ningún documento seleccionado';
      els.previewMeta.hidden = true;
      els.prevPageBtn.disabled = true;
      els.nextPageBtn.disabled = true;
      els.pagePositionLabel.textContent = 'Pág. —';
      els.zoomOutBtn.disabled = true;
      els.zoomFitBtn.disabled = true;
      els.zoomInBtn.disabled = true;
      els.activeFolioLabel.textContent = '—';
      syncFoliarZoomLabel();
      return;
    }

    const pIdx = Math.min(total - 1, Math.max(0, foliarState.currentPage - 1));
    const desc = descriptors[pIdx];
    els.previewFilename.textContent = desc.item.name;
    if (visW && visH) {
      els.previewMeta.textContent = `${Math.round(visW)} × ${Math.round(visH)} pt`;
      els.previewMeta.hidden = false;
    } else {
      els.previewMeta.textContent = `Pág. ${desc.localIdx + 1}/${desc.item.pageCount} del archivo`;
      els.previewMeta.hidden = false;
    }

    els.prevPageBtn.disabled = foliarState.currentPage <= 1;
    els.nextPageBtn.disabled = foliarState.currentPage >= total;
    els.pagePositionLabel.textContent = `Pág. ${foliarState.currentPage} / ${total}`;
    els.zoomOutBtn.disabled = false;
    els.zoomFitBtn.disabled = false;
    els.zoomInBtn.disabled = false;
    els.activeFolioLabel.textContent = `N° ${desc.folioStr}`;
    syncFoliarZoomLabel();
  }

  function syncFoliarSummaryAndButtons() {
    const count = foliarState.items.length;
    const totalPages = getTotalPages();

    els.fileCount.textContent = String(count);
    els.clearBtn.hidden = count === 0;
    els.downloadBtn.disabled = count === 0 || totalPages === 0 || foliarState.isProcessing;

    if (!totalPages) {
      els.summary.textContent = '0 archivos · 0 páginas';
    } else {
      const endFolio = foliarState.startNum + totalPages - 1;
      const rangeStr =
        foliarState.direction === 'reverse'
          ? `Folios ${endFolio} → ${foliarState.startNum}`
          : `Folios ${foliarState.startNum} → ${endFolio}`;
      els.summary.textContent = `${count} archivo${count === 1 ? '' : 's'} · ${totalPages} pág${totalPages === 1 ? '' : 's'}. · ${rangeStr}`;
    }
  }

  function syncSettingsButtons() {
    els.dirButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.foliarDir === foliarState.direction);
    });
    els.posButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.foliarPos === foliarState.position);
    });
    els.inkButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.foliarInk === foliarState.colorMode);
    });
  }

  function moveItem(index, delta) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= foliarState.items.length) return;
    const [removed] = foliarState.items.splice(index, 1);
    foliarState.items.splice(nextIdx, 0, removed);
    renderFileList();
    syncFoliarSummaryAndButtons();
    renderFoliarPreview();
  }

  function removeItem(id) {
    const idx = foliarState.items.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const [removed] = foliarState.items.splice(idx, 1);
    try {
      removed.pdfJsDoc?.destroy?.();
    } catch {
      // ignore
    }
    for (const k of Array.from(foliarState.lumStripCache.keys())) {
      if (k.startsWith(`${id}:`)) foliarState.lumStripCache.delete(k);
    }
    const total = getTotalPages();
    if (foliarState.currentPage > total) {
      foliarState.currentPage = Math.max(1, total);
    }
    renderFileList();
    syncFoliarSummaryAndButtons();
    renderFoliarPreview();
  }

  function clearAllItems() {
    foliarState.items.forEach((item) => {
      try {
        item.pdfJsDoc?.destroy?.();
      } catch {
        // ignore
      }
    });
    foliarState.items = [];
    foliarState.currentPage = 1;
    foliarState.cachedPageBase = null;
    foliarState.lumStripCache.clear();
    clearError();
    els.footerNote.textContent = 'Variación orgánica dígito a dígito · 100 % local.';
    renderFileList();
    syncFoliarSummaryAndButtons();
    renderFoliarPreview();
  }

  function getGlobalStartPageForItem(targetIdx) {
    let cursor = 1;
    for (let i = 0; i < targetIdx; i += 1) {
      cursor += foliarState.items[i].pageCount;
    }
    return cursor;
  }

  function renderFileList() {
    els.fileList.innerHTML = '';
    if (!foliarState.items.length) {
      els.fileList.appendChild(els.listEmpty);
      els.listEmpty.hidden = false;
      return;
    }

    const activeDesc = getPageDescriptors()[foliarState.currentPage - 1];
    const activeItemId = activeDesc ? activeDesc.item.id : null;

    foliarState.items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = `annex-item${item.id === activeItemId ? ' is-active' : ''}`;
      li.draggable = true;
      li.dataset.id = item.id;

      const info = document.createElement('div');
      info.className = 'annex-info';

      const topRow = document.createElement('div');
      topRow.className = 'annex-top-row';

      const metaSpan = document.createElement('span');
      metaSpan.className = 'annex-pages-meta';
      metaSpan.textContent = `${index + 1}. ${item.pageCount} pág${item.pageCount === 1 ? '' : 's'}.`;
      topRow.appendChild(metaSpan);

      const fileP = document.createElement('p');
      fileP.className = 'annex-filename';
      fileP.title = item.name;
      fileP.textContent = item.name;

      const annexRow = document.createElement('div');
      annexRow.className = 'foliar-file-row';
      const annexInp = document.createElement('input');
      annexInp.type = 'text';
      annexInp.className = 'foliar-annex-input';
      annexInp.placeholder = 'Rótulo (ej. ANEXO 1-A)';
      annexInp.value = item.annexLabel;
      annexInp.setAttribute('aria-label', `Rótulo opcional para ${item.name}`);
      annexInp.addEventListener('click', (e) => e.stopPropagation());
      annexInp.addEventListener('input', (e) => {
        item.annexLabel = e.target.value;
        redrawFolioOverlayOrPreview();
      });
      annexRow.appendChild(annexInp);

      info.appendChild(topRow);
      info.appendChild(fileP);
      info.appendChild(annexRow);

      const actions = document.createElement('div');
      actions.className = 'annex-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = 'Subir';
      upBtn.setAttribute('aria-label', `Subir ${item.name}`);
      upBtn.disabled = index === 0;
      upBtn.appendChild(createIconSvg(['M7 10.5V3.5M7 3.5L4 6.5M7 3.5L10 6.5']));
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveItem(index, -1);
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.title = 'Bajar';
      downBtn.setAttribute('aria-label', `Bajar ${item.name}`);
      downBtn.disabled = index === foliarState.items.length - 1;
      downBtn.appendChild(createIconSvg(['M7 3.5V10.5M7 10.5L4 7.5M7 10.5L10 7.5']));
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveItem(index, 1);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn is-danger';
      delBtn.title = 'Quitar documento';
      delBtn.setAttribute('aria-label', `Quitar ${item.name}`);
      delBtn.appendChild(createIconSvg(['M4 4L10 10M10 4L4 10']));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeItem(item.id);
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(delBtn);

      li.appendChild(info);
      li.appendChild(actions);

      li.addEventListener('click', () => {
        foliarState.currentPage = getGlobalStartPageForItem(index);
        foliarState.cachedPageBase = null;
        renderFileList();
        renderFoliarPreview();
      });

      li.addEventListener('dragstart', (e) => {
        foliarState.dragSourceId = item.id;
        li.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.id);
        }
      });

      li.addEventListener('dragend', () => {
        foliarState.dragSourceId = null;
        li.classList.remove('is-dragging');
        els.fileList.querySelectorAll('.annex-item').forEach((n) => {
          n.classList.remove('is-drop-before', 'is-drop-after');
        });
      });

      li.addEventListener('dragover', (e) => {
        if (!foliarState.dragSourceId || foliarState.dragSourceId === item.id) return;
        e.preventDefault();
        const rect = li.getBoundingClientRect();
        const before = e.clientY < rect.top + rect.height / 2;
        li.classList.toggle('is-drop-before', before);
        li.classList.toggle('is-drop-after', !before);
      });

      li.addEventListener('dragleave', () => {
        li.classList.remove('is-drop-before', 'is-drop-after');
      });

      li.addEventListener('drop', (e) => {
        e.preventDefault();
        li.classList.remove('is-drop-before', 'is-drop-after');
        if (!foliarState.dragSourceId || foliarState.dragSourceId === item.id) return;
        const fromIdx = foliarState.items.findIndex((x) => x.id === foliarState.dragSourceId);
        let toIdx = foliarState.items.findIndex((x) => x.id === item.id);
        if (fromIdx === -1 || toIdx === -1) return;
        const rect = li.getBoundingClientRect();
        const after = e.clientY >= rect.top + rect.height / 2;
        if (after) toIdx += 1;
        const [moved] = foliarState.items.splice(fromIdx, 1);
        if (fromIdx < toIdx) toIdx -= 1;
        foliarState.items.splice(toIdx, 0, moved);
        renderFileList();
        syncFoliarSummaryAndButtons();
        renderFoliarPreview();
      });

      els.fileList.appendChild(li);
    });
  }

  async function handleFoliarFiles(fileList) {
    clearError();
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const hadNone = foliarState.items.length === 0;
    const unsupported = [];
    const failed = [];

    for (const file of files) {
      const lower = (file.name || '').toLowerCase();
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isImage =
        file.type === 'image/jpeg' ||
        file.type === 'image/png' ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.png');

      if (!isPdf && !isImage) {
        unsupported.push(file.name);
        continue;
      }

      try {
        const pdfBytes = isImage
          ? await shared.convertImageFileToPdfBytes(file)
          : new Uint8Array(await file.arrayBuffer());

        const pdfDoc = await window.PDFLib.PDFDocument.load(pdfBytes, {
          ignoreEncryption: true,
        });
        const pageCount = pdfDoc.getPageCount();
        if (pageCount < 1) {
          failed.push(`${file.name} (sin páginas)`);
          continue;
        }
        const pdfJsDoc = await shared.openPdfJsDocument(pdfBytes);

        foliarState.items.push({
          id: shared.generateId(),
          name: file.name,
          sizeBytes: file.size || pdfBytes.length,
          pageCount,
          pdfBytes,
          pdfJsDoc,
          annexLabel: '',
        });
      } catch (err) {
        failed.push(`${file.name} (${err?.message || 'error al abrir'})`);
      }
    }

    if (unsupported.length || failed.length) {
      const msgs = [];
      if (unsupported.length) msgs.push(`Formato no compatible: ${unsupported.join(', ')}.`);
      if (failed.length) msgs.push(`No se pudieron abrir: ${failed.join(', ')}.`);
      showError(msgs.join(' '));
    }

    if (hadNone && foliarState.items.length === 1) {
      const stem = foliarState.items[0].name.replace(/\.(pdf|jpe?g|png)$/i, '').trim() || 'Expediente';
      els.outputFilename.value = `${stem}_Foliado.pdf`;
    }

    renderFileList();
    syncFoliarSummaryAndButtons();
    await renderFoliarPreview();
  }

  // =========================================================================
  // 7. CONSTRUCCIÓN DE PDF FOLIADO Y DESCARGA
  // =========================================================================
  async function buildFoliatedPdfBytes(onProgress = null) {
    const descriptors = getPageDescriptors();
    if (!descriptors.length) {
      throw new Error('No hay páginas cargadas para foliar.');
    }

    const outDoc = await window.PDFLib.PDFDocument.create();
    const helveticaBold = await outDoc.embedFont(window.PDFLib.StandardFonts.HelveticaBold);

    // 1. Ensamblar páginas (rotando horizontales a A4 vertical si se habilitó)
    const loadedCache = new Map();
    for (const item of foliarState.items) {
      const srcDoc = await window.PDFLib.PDFDocument.load(item.pdfBytes, {
        ignoreEncryption: true,
      });
      loadedCache.set(item.id, srcDoc);
    }

    const assembledPages = [];
    for (let i = 0; i < descriptors.length; i += 1) {
      const desc = descriptors[i];
      const srcDoc = loadedCache.get(desc.item.id);
      const srcPage = srcDoc.getPage(desc.localIdx);
      const box = shared.getEffectivePageBox(srcPage);
      const origRot = shared.normalizeRotation(srcPage.getRotation().angle);
      const isQuarter = origRot === 90 || origRot === 270;
      const natW = isQuarter ? box.height : box.width;
      const natH = isQuarter ? box.width : box.height;

      let outPage;
      if (foliarState.normalizeLandscapeA4 && natW > natH) {
        const embedded = await outDoc.embedPage(srcPage, {
          left: box.x,
          bottom: box.y,
          right: box.x + box.width,
          top: box.y + box.height,
        });
        const geom = getLandscapeA4DrawGeometry(natW, natH);
        outPage = outDoc.addPage([geom.visW, geom.visH]);
        // Rotar 90° antihorario adicional (+270° horario) sobre su orientación visual nativa
        const totalRot = shared.normalizeRotation(origRot + 270);
        let drawX = geom.u;
        let drawY = geom.v;
        let rotDeg = 0;

        if (totalRot === 90) {
          drawX = geom.u;
          drawY = geom.v + geom.drawVisH;
          rotDeg = -90;
        } else if (totalRot === 180) {
          drawX = geom.u + geom.drawVisW;
          drawY = geom.v + geom.drawVisH;
          rotDeg = 180;
        } else if (totalRot === 270) {
          drawX = geom.u + geom.drawVisW;
          drawY = geom.v;
          rotDeg = 90;
        }

        outPage.drawPage(embedded, {
          x: drawX,
          y: drawY,
          xScale: geom.scale,
          yScale: geom.scale,
          rotate: window.PDFLib.degrees(rotDeg),
        });
      } else {
        const [copied] = await outDoc.copyPages(srcDoc, [desc.localIdx]);
        outPage = outDoc.addPage(copied);
      }

      assembledPages.push(outPage);
    }

    // 2. Estampar rótulos opcionales y folios manuscritos
    for (let i = 0; i < descriptors.length; i += 1) {
      if (typeof onProgress === 'function') {
        onProgress(i + 1, descriptors.length);
      }
      if (i % 5 === 4) {
        await new Promise((r) => window.requestAnimationFrame(r));
      }

      const desc = descriptors[i];
      const page = assembledPages[i];
      const pageBox = shared.getEffectivePageBox(page);
      const rot = shared.normalizeRotation(page.getRotation().angle);
      const isQuarter = rot === 90 || rot === 270;
      const visW = isQuarter ? pageBox.height : pageBox.width;
      const visH = isQuarter ? pageBox.width : pageBox.height;

      if (desc.annexLabel) {
        const safeLabel = shared.sanitizeWinAnsiText(desc.annexLabel, helveticaBold);
        if (safeLabel) {
          const textW = helveticaBold.widthOfTextAtSize(safeLabel, 14);
          const uLabel = Math.min(visW * 0.62, Math.max(24, visW - textW - 24));
          const vLabel = Math.max(12, visH - 55);
          const lblPt = shared.visualToPdfPoint(uLabel, vLabel, pageBox, rot);
          page.drawText(safeLabel, {
            x: lblPt.x,
            y: lblPt.y,
            size: 14,
            font: helveticaBold,
            color: window.PDFLib.rgb(0, 0, 0),
            rotate: window.PDFLib.degrees(lblPt.rotateDeg),
          });
        }
      }

      const ballCanvas = renderBallpointCanvas(
        desc.folioStr,
        desc.seedOffset,
        foliarState.colorMode,
        foliarState.globalSeed
      );
      let lumMap = null;
      if (foliarState.smartDetect) {
        lumMap = await getPageLuminanceMap(
          desc.item,
          desc.localIdx,
          foliarState.normalizeLandscapeA4
        );
      }

      const placement = computeFolioPlacement(
        visW,
        visH,
        ballCanvas.width,
        ballCanvas.height,
        desc.seedOffset,
        lumMap
      );

      if (foliarState.whiteBacking) {
        const bgPt = shared.visualToPdfPoint(
          placement.u + placement.dispW * 0.12,
          placement.v + placement.dispH * 0.12,
          pageBox,
          rot
        );
        page.drawRectangle({
          x: bgPt.x,
          y: bgPt.y,
          width: placement.dispW * 0.76,
          height: placement.dispH * 0.76,
          color: window.PDFLib.rgb(1, 1, 1),
          opacity: 0.88,
          rotate: window.PDFLib.degrees(bgPt.rotateDeg),
        });
      }

      const pngBytes = await canvasToPngBytes(ballCanvas);
      const pngImg = await outDoc.embedPng(pngBytes);
      const imgPt = shared.visualToPdfPoint(placement.u, placement.v, pageBox, rot);
      page.drawImage(pngImg, {
        x: imgPt.x,
        y: imgPt.y,
        width: placement.dispW,
        height: placement.dispH,
        rotate: window.PDFLib.degrees(imgPt.rotateDeg),
      });
    }

    // 3. Invertir orden de salida para impresora boca arriba si está activado
    let finalDoc = outDoc;
    if (foliarState.reversePrint && descriptors.length > 1) {
      finalDoc = await window.PDFLib.PDFDocument.create();
      const revIndices = [];
      for (let i = descriptors.length - 1; i >= 0; i -= 1) revIndices.push(i);
      const revPages = await finalDoc.copyPages(outDoc, revIndices);
      revPages.forEach((p) => finalDoc.addPage(p));
    }

    return await finalDoc.save();
  }

  async function downloadFoliatedPdf() {
    const total = getTotalPages();
    if (!total || foliarState.isProcessing) return;

    clearError();
    foliarState.isProcessing = true;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = 'Generando folios...';

    try {
      await new Promise((r) => window.requestAnimationFrame(r));
      const pdfBytes = await buildFoliatedPdfBytes((curr, max) => {
        els.downloadBtn.textContent = `Foliando ${curr} de ${max}...`;
      });

      const raw = (els.outputFilename.value || '').trim() || 'Expediente_Foliado.pdf';
      const stem = raw.replace(/\.pdf$/i, '').trim() || 'Expediente_Foliado';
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

      els.footerNote.textContent = `Descargado: ${filename} (${total} págs.)`;
    } catch (err) {
      showError(`No se pudo generar el PDF foliado: ${err.message || 'error inesperado.'}`);
    } finally {
      foliarState.isProcessing = false;
      els.downloadBtn.textContent = 'Generar y descargar PDF foliado';
      syncFoliarSummaryAndButtons();
    }
  }

  // =========================================================================
  // 8. EVENTOS E INICIALIZACIÓN
  // =========================================================================
  function bindDropTarget(target) {
    if (!target) return;
    target.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      target.classList.add('is-dragover');
    });
    target.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && target.contains(e.relatedTarget)) return;
      target.classList.remove('is-dragover');
    });
    target.addEventListener('drop', (e) => {
      target.classList.remove('is-dragover');
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      handleFoliarFiles(e.dataTransfer.files);
    });
  }

  function bindEvents() {
    els.fileInput.addEventListener('change', (e) => {
      handleFoliarFiles(e.target.files);
      e.target.value = '';
    });

    els.emptyUploadBtn.addEventListener('click', () => els.fileInput.click());
    els.dismissErrorBtn.addEventListener('click', clearError);
    els.clearBtn.addEventListener('click', clearAllItems);

    bindDropTarget(els.dropzone);
    bindDropTarget(els.canvasArea);

    const handleSampleNumInput = (sourceInput, mirrorInput) => {
      foliarState.sampleNum = sourceInput.value;
      if (mirrorInput && mirrorInput.value !== sourceInput.value) {
        mirrorInput.value = sourceInput.value;
      }
      renderSampleCanvases();
    };

    els.sampleNumInput.addEventListener('input', () => {
      handleSampleNumInput(els.sampleNumInput, els.miniNumInput);
    });
    els.miniNumInput.addEventListener('input', () => {
      handleSampleNumInput(els.miniNumInput, els.sampleNumInput);
    });

    els.randomizeBtn.addEventListener('click', randomizeStrokeSeed);
    els.miniRandomizeBtn.addEventListener('click', randomizeStrokeSeed);

    els.dirButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        foliarState.direction = btn.dataset.foliarDir || 'reverse';
        syncSettingsButtons();
        syncFoliarSummaryAndButtons();
        redrawFolioOverlayOrPreview();
      });
    });

    els.posButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        foliarState.position = btn.dataset.foliarPos || 'bottom-right';
        syncSettingsButtons();
        redrawFolioOverlayOrPreview();
      });
    });

    els.inkButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        foliarState.colorMode = btn.dataset.foliarInk || 'indigo';
        syncSettingsButtons();
        renderSampleCanvases();
        redrawFolioOverlayOrPreview();
      });
    });

    els.sizeInput.addEventListener('input', () => {
      foliarState.fontSize = shared.clampNumber(els.sizeInput.value, 16, 54, 30);
      redrawFolioOverlayOrPreview();
    });

    els.startInput.addEventListener('input', () => {
      foliarState.startNum = Math.max(1, Math.min(99999, parseInt(els.startInput.value, 10) || 1));
      syncFoliarSummaryAndButtons();
      redrawFolioOverlayOrPreview();
    });

    els.reversePrintInput.addEventListener('change', () => {
      foliarState.reversePrint = Boolean(els.reversePrintInput.checked);
    });

    els.smartPosInput.addEventListener('change', () => {
      foliarState.smartDetect = Boolean(els.smartPosInput.checked);
      redrawFolioOverlayOrPreview();
    });

    els.whiteBgInput.addEventListener('change', () => {
      foliarState.whiteBacking = Boolean(els.whiteBgInput.checked);
      redrawFolioOverlayOrPreview();
    });

    els.normalizeA4Input.addEventListener('change', () => {
      foliarState.normalizeLandscapeA4 = Boolean(els.normalizeA4Input.checked);
      foliarState.cachedPageBase = null;
      renderFoliarPreview();
    });

    els.prevPageBtn.addEventListener('click', () => {
      if (foliarState.currentPage > 1) {
        foliarState.currentPage -= 1;
        foliarState.cachedPageBase = null;
        renderFileList();
        renderFoliarPreview();
      }
    });

    els.nextPageBtn.addEventListener('click', () => {
      const total = getTotalPages();
      if (foliarState.currentPage < total) {
        foliarState.currentPage += 1;
        foliarState.cachedPageBase = null;
        renderFileList();
        renderFoliarPreview();
      }
    });

    els.zoomOutBtn.addEventListener('click', () => {
      if (!getTotalPages()) return;
      foliarState.zoomMode = 'manual';
      foliarState.zoomScale = Math.max(0.25, Number((foliarState.zoomScale / 1.2).toFixed(3)));
      foliarState.cachedPageBase = null;
      renderFoliarPreview();
    });

    els.zoomInBtn.addEventListener('click', () => {
      if (!getTotalPages()) return;
      foliarState.zoomMode = 'manual';
      foliarState.zoomScale = Math.min(3.0, Number((foliarState.zoomScale * 1.2).toFixed(3)));
      foliarState.cachedPageBase = null;
      renderFoliarPreview();
    });

    els.zoomFitBtn.addEventListener('click', () => {
      if (!getTotalPages()) return;
      foliarState.zoomMode = 'fit';
      foliarState.cachedPageBase = null;
      renderFoliarPreview();
    });

    els.canvasArea.addEventListener(
      'wheel',
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || !getTotalPages()) return;
        e.preventDefault();
        const delta = Math.max(-180, Math.min(180, e.deltaY));
        const factor = Math.exp(-delta * 0.0026);
        const nextScale = Math.max(0.25, Math.min(3.0, Number((foliarState.zoomScale * factor).toFixed(4))));
        foliarState.zoomMode = 'manual';
        foliarState.zoomScale = nextScale;
        syncFoliarZoomLabel();
        if (foliarState.cachedPageBase) {
          els.previewCanvas.style.width = `${foliarState.cachedPageBase.visW * nextScale}px`;
          els.previewCanvas.style.height = `${foliarState.cachedPageBase.visH * nextScale}px`;
        }
        window.clearTimeout(foliarState.zoomRenderTimer);
        foliarState.zoomRenderTimer = window.setTimeout(() => {
          foliarState.zoomRenderTimer = null;
          foliarState.cachedPageBase = null;
          renderFoliarPreview();
        }, 95);
      },
      { passive: false }
    );

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (foliarState.zoomMode !== 'fit' || !getTotalPages()) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        foliarState.cachedPageBase = null;
        renderFoliarPreview();
      }, 120);
    });

    els.downloadBtn.addEventListener('click', downloadFoliatedPdf);
  }

  window.__FoliadorPdfApp = {
    handleFoliarFiles,
    buildFoliatedPdfBytes,
    renderBallpointCanvas,
    randomizeStrokeSeed,
    onEnterScreen: () => {
      renderSampleCanvases();
      if (getTotalPages()) {
        foliarState.cachedPageBase = null;
        renderFoliarPreview();
      }
    },
    getState: () => foliarState,
  };

  syncSettingsButtons();
  syncFoliarSummaryAndButtons();
  syncFoliarToolbar();
  renderSampleCanvases();
  bindEvents();
})();
