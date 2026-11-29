(() => {
  'use strict';

  const shared = window.__PdfShared;
  if (!shared) return;

  const mergeState = {
    items: [], // { id, name, sizeBytes, pageCount, pdfBytes, pdfJsDoc, rotationDeg, selectedPages }
    sortAsc: true,
    dragSourceId: null,
    modalItemId: null,
    modalObserver: null,
    thumbCache: new Map(), // LRU key -> dataCanvas
    isMerging: false,
  };

  const MAX_MERGE_THUMB_CACHE = 80;

  const els = {
    stage: document.getElementById('merge-stage'),
    empty: document.getElementById('merge-empty'),
    grid: document.getElementById('merge-grid'),
    fileInput: document.getElementById('merge-file-input'),
    emptyUploadBtn: document.getElementById('merge-empty-upload-btn'),
    addBtn: document.getElementById('merge-add-btn'),
    sortBtn: document.getElementById('merge-sort-btn'),
    sortLabel: document.getElementById('merge-sort-label'),
    reverseBtn: document.getElementById('merge-reverse-btn'),
    clearBtn: document.getElementById('merge-clear-btn'),
    topCount: document.getElementById('merge-top-count'),

    errorBanner: document.getElementById('merge-error-banner'),
    errorText: document.getElementById('merge-error-text'),
    dismissErrorBtn: document.getElementById('merge-dismiss-error-btn'),

    summary: document.getElementById('merge-summary'),
    summaryList: document.getElementById('merge-summary-list'),
    a4Input: document.getElementById('merge-a4-input'),
    pageNumsInput: document.getElementById('merge-pagenums-input'),
    outputFilename: document.getElementById('merge-output-filename'),
    downloadBtn: document.getElementById('merge-download-btn'),
    footerNote: document.getElementById('merge-footer-note'),

    modal: document.getElementById('merge-modal'),
    modalTitle: document.getElementById('merge-modal-title'),
    modalMeta: document.getElementById('merge-modal-meta'),
    modalRotateBtn: document.getElementById('merge-modal-rotate-btn'),
    modalCloseBtn: document.getElementById('merge-modal-close-btn'),
    modalRangeInput: document.getElementById('merge-modal-range-input'),
    modalAllBtn: document.getElementById('merge-modal-all-btn'),
    modalRangeHint: document.getElementById('merge-modal-range-hint'),
    modalPagesGrid: document.getElementById('merge-modal-pages-grid'),
    modalSelectedInfo: document.getElementById('merge-modal-selected-info'),
    modalDoneBtn: document.getElementById('merge-modal-done-btn'),
  };

  function showError(msg) {
    els.errorText.textContent = msg;
    els.errorBanner.hidden = false;
  }

  function clearError() {
    els.errorBanner.hidden = true;
    els.errorText.textContent = '';
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatSelectedPagesCompact(pages, total) {
    if (!pages || pages.length === total) {
      return total === 1 ? '1 pág.' : `${total} págs.`;
    }
    return `${pages.length}/${total} págs.`;
  }

  function pagesToRangeString(pages, total) {
    if (!pages || pages.length === total) return `1-${total}`;
    const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
    const parts = [];
    let start = sorted[0];
    let prev = sorted[0];
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i] === prev + 1) {
        prev = sorted[i];
      } else {
        parts.push(start === prev ? String(start) : `${start}-${prev}`);
        start = sorted[i];
        prev = sorted[i];
      }
    }
    if (start !== undefined) {
      parts.push(start === prev ? String(start) : `${start}-${prev}`);
    }
    return parts.join(', ');
  }

  function parsePageRangeInput(raw, maxPages) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
      return Array.from({ length: maxPages }, (_, i) => i + 1);
    }
    const result = new Set();
    const tokens = trimmed.split(',').map((t) => t.trim()).filter(Boolean);
    for (const token of tokens) {
      const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
      if (rangeMatch) {
        const a = Math.max(1, Math.min(maxPages, parseInt(rangeMatch[1], 10)));
        const b = Math.max(1, Math.min(maxPages, parseInt(rangeMatch[2], 10)));
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let p = lo; p <= hi; p += 1) result.add(p);
      } else if (/^\d+$/.test(token)) {
        const p = parseInt(token, 10);
        if (p >= 1 && p <= maxPages) result.add(p);
      }
    }
    return Array.from(result).sort((a, b) => a - b);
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

  async function parseMergeFile(file) {
    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const isImage =
      file.type === 'image/jpeg' ||
      file.type === 'image/png' ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');

    if (!isPdf && !isImage) {
      throw new Error(`Formato no compatible en "${file.name}". Usa PDF, JPG o PNG.`);
    }

    const pdfBytes = isImage
      ? await shared.convertImageFileToPdfBytes(file)
      : new Uint8Array(await file.arrayBuffer());

    let pdfDoc;
    try {
      pdfDoc = await window.PDFLib.PDFDocument.load(pdfBytes);
    } catch {
      throw new Error(
        `No se pudo abrir "${file.name}". Verifica que no esté dañado ni protegido con contraseña.`
      );
    }

    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      throw new Error(`"${file.name}" no contiene páginas.`);
    }

    const pdfJsDoc = await shared.openPdfJsDocument(pdfBytes);

    return {
      id: shared.generateId(),
      name: file.name,
      sizeBytes: file.size || pdfBytes.byteLength,
      pageCount,
      pdfBytes,
      pdfJsDoc,
      rotationDeg: 0,
      selectedPages: Array.from({ length: pageCount }, (_, i) => i + 1),
    };
  }

  async function handleMergeFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    clearError();
    const errors = [];
    const added = [];

    for (const file of files) {
      try {
        added.push(await parseMergeFile(file));
      } catch (err) {
        errors.push(err.message || `Error al cargar "${file.name}".`);
      }
    }

    if (added.length > 0) {
      mergeState.items.push(...added);
      renderMergeAll();
    }

    if (errors.length > 0) {
      showError(errors.join(' '));
    }
  }

  async function renderThumbnailIntoCanvas(item, pageNumber, targetCanvas, maxDim = 220) {
    const cacheKey = `${item.id}|${pageNumber}|${item.rotationDeg}|${maxDim}`;
    let cached = mergeState.thumbCache.get(cacheKey);
    if (cached) {
      mergeState.thumbCache.delete(cacheKey);
      mergeState.thumbCache.set(cacheKey, cached);
    }

    if (!cached) {
      const page = await item.pdfJsDoc.getPage(pageNumber);
      const totalRot = shared.normalizeRotation(page.rotate + item.rotationDeg);
      const baseVp = page.getViewport({ scale: 1, rotation: totalRot });
      const scale = Math.min(maxDim / baseVp.width, maxDim / baseVp.height, 1.5);
      const vp = page.getViewport({ scale, rotation: totalRot });

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(vp.width * dpr));
      off.height = Math.max(1, Math.round(vp.height * dpr));
      const ctx = off.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      cached = {
        canvas: off,
        cssW: vp.width,
        cssH: vp.height,
      };
      mergeState.thumbCache.set(cacheKey, cached);
      while (mergeState.thumbCache.size > MAX_MERGE_THUMB_CACHE) {
        const oldestKey = mergeState.thumbCache.keys().next().value;
        mergeState.thumbCache.delete(oldestKey);
      }
    }

    targetCanvas.width = cached.canvas.width;
    targetCanvas.height = cached.canvas.height;
    targetCanvas.style.width = `${cached.cssW}px`;
    targetCanvas.style.height = `${cached.cssH}px`;
    const tCtx = targetCanvas.getContext('2d');
    tCtx.setTransform(1, 0, 0, 1, 0, 0);
    tCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    tCtx.drawImage(cached.canvas, 0, 0);
  }

  function reorderItems(sourceId, targetId, insertAfter) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIdx = mergeState.items.findIndex((x) => x.id === sourceId);
    if (fromIdx < 0) return;
    const [moved] = mergeState.items.splice(fromIdx, 1);
    let toIdx = mergeState.items.findIndex((x) => x.id === targetId);
    if (toIdx < 0) {
      mergeState.items.push(moved);
    } else {
      if (insertAfter) toIdx += 1;
      mergeState.items.splice(toIdx, 0, moved);
    }
    renderMergeAll();
  }

  function rotateItem(id) {
    const item = mergeState.items.find((x) => x.id === id);
    if (!item) return;
    item.rotationDeg = (item.rotationDeg + 90) % 360;
    for (const key of Array.from(mergeState.thumbCache.keys())) {
      if (key.startsWith(`${id}|`)) mergeState.thumbCache.delete(key);
    }
    renderMergeAll();
    if (mergeState.modalItemId === id) {
      renderModalPages(item);
    }
  }

  function removeItem(id) {
    const idx = mergeState.items.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const [removed] = mergeState.items.splice(idx, 1);
    if (removed.pdfJsDoc && typeof removed.pdfJsDoc.destroy === 'function') {
      removed.pdfJsDoc.destroy();
    }
    for (const key of Array.from(mergeState.thumbCache.keys())) {
      if (key.startsWith(`${id}|`)) mergeState.thumbCache.delete(key);
    }
    renderMergeAll();
  }

  function clearAllItems() {
    for (const item of mergeState.items) {
      if (item.pdfJsDoc && typeof item.pdfJsDoc.destroy === 'function') {
        item.pdfJsDoc.destroy();
      }
    }
    mergeState.items = [];
    mergeState.thumbCache.clear();
    clearError();
    renderMergeAll();
  }

  function getTotalSelectedPages() {
    return mergeState.items.reduce((sum, item) => sum + item.selectedPages.length, 0);
  }

  function renderMergeSummary() {
    const fileCount = mergeState.items.length;
    const totalPages = getTotalSelectedPages();
    const fileWord = fileCount === 1 ? 'archivo' : 'archivos';
    const pageWord = totalPages === 1 ? 'página final' : 'páginas finales';

    els.topCount.textContent = `${fileCount} ${fileWord}`;
    els.summary.textContent = `${fileCount} ${fileWord} · ${totalPages} ${pageWord}`;

    els.sortBtn.disabled = fileCount < 2;
    els.reverseBtn.disabled = fileCount < 2;
    els.clearBtn.hidden = fileCount === 0;
    els.downloadBtn.disabled = fileCount === 0 || totalPages === 0 || mergeState.isMerging;

    els.summaryList.innerHTML = '';
    if (fileCount === 0) {
      const li = document.createElement('li');
      li.className = 'merge-summary-empty';
      li.textContent = 'Agrega archivos para previsualizar el orden y total de páginas.';
      els.summaryList.appendChild(li);
      return;
    }

    const nameTotals = new Map();
    for (const it of mergeState.items) {
      nameTotals.set(it.name, (nameTotals.get(it.name) || 0) + 1);
    }
    const nameSeen = new Map();

    let cursor = 1;
    mergeState.items.forEach((item, idx) => {
      const count = item.selectedPages.length;
      const start = cursor;
      const end = cursor + count - 1;
      cursor = end + 1;

      const seenCount = (nameSeen.get(item.name) || 0) + 1;
      nameSeen.set(item.name, seenCount);
      const isDup = (nameTotals.get(item.name) || 0) > 1;
      const displayName = isDup ? `${item.name} (#${seenCount})` : item.name;

      const li = document.createElement('li');
      li.className = 'merge-summary-row';

      const left = document.createElement('div');
      left.className = 'merge-summary-left';

      const num = document.createElement('span');
      num.className = 'merge-summary-num';
      num.textContent = `${idx + 1}.`;

      const name = document.createElement('span');
      name.className = 'merge-summary-name';
      name.textContent = displayName;
      name.title = `${displayName} · ${formatBytes(item.sizeBytes)}`;

      left.appendChild(num);
      left.appendChild(name);

      const range = document.createElement('span');
      range.className = 'merge-summary-range';
      range.textContent = count > 0 ? shared.formatPageRange(start, end) : '0 págs.';

      li.appendChild(left);
      li.appendChild(range);
      els.summaryList.appendChild(li);
    });
  }

  function renderMergeGrid() {
    const hasItems = mergeState.items.length > 0;
    els.empty.hidden = hasItems;
    els.grid.hidden = !hasItems;
    els.grid.innerHTML = '';

    if (!hasItems) return;

    mergeState.items.forEach((item, index) => {
      const card = document.createElement('article');
      card.className = 'merge-card';
      card.dataset.id = item.id;
      card.draggable = true;

      card.addEventListener('dragstart', (e) => {
        if (e.target.closest('button')) {
          e.preventDefault();
          return;
        }
        mergeState.dragSourceId = item.id;
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.id);
        }
      });

      card.addEventListener('dragend', () => {
        mergeState.dragSourceId = null;
        card.classList.remove('is-dragging');
        els.grid
          .querySelectorAll('.is-drop-before, .is-drop-after')
          .forEach((el) => el.classList.remove('is-drop-before', 'is-drop-after'));
      });

      card.addEventListener('dragover', (e) => {
        if (!mergeState.dragSourceId || mergeState.dragSourceId === item.id) return;
        e.preventDefault();
        const rect = card.getBoundingClientRect();
        const after = e.clientX > rect.left + rect.width / 2;
        card.classList.toggle('is-drop-after', after);
        card.classList.toggle('is-drop-before', !after);
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('is-drop-before', 'is-drop-after');
      });

      card.addEventListener('drop', (e) => {
        if (!mergeState.dragSourceId || mergeState.dragSourceId === item.id) return;
        e.preventDefault();
        const rect = card.getBoundingClientRect();
        const after = e.clientX > rect.left + rect.width / 2;
        card.classList.remove('is-drop-before', 'is-drop-after');
        reorderItems(mergeState.dragSourceId, item.id, after);
      });

      // Barra superior de la tarjeta
      const top = document.createElement('div');
      top.className = 'merge-card-top';

      const idxLabel = document.createElement('span');
      idxLabel.className = 'merge-card-index';
      idxLabel.textContent = `#${index + 1}${item.rotationDeg ? ` · ${item.rotationDeg}°` : ''}`;
      top.appendChild(idxLabel);

      const actions = document.createElement('div');
      actions.className = 'merge-card-actions';

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'icon-btn';
      zoomBtn.title = 'Vista previa y selección de páginas';
      zoomBtn.setAttribute('aria-label', `Ver páginas de ${item.name}`);
      zoomBtn.appendChild(
        createIconSvg([
          'M6.25 10.5a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Z',
          'M9.4 9.4L12.25 12.25',
        ])
      );
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal(item.id);
      });

      const rotateBtn = document.createElement('button');
      rotateBtn.type = 'button';
      rotateBtn.className = 'icon-btn';
      rotateBtn.title = 'Girar 90°';
      rotateBtn.setAttribute('aria-label', `Girar ${item.name}`);
      rotateBtn.appendChild(
        createIconSvg([
          'M11.5 6.5A4.5 4.5 0 1 1 10.2 3.3',
          'M10.5 1.75V4.25H8',
        ])
      );
      rotateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        rotateItem(item.id);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn is-danger';
      delBtn.title = 'Quitar';
      delBtn.setAttribute('aria-label', `Quitar ${item.name}`);
      delBtn.appendChild(createIconSvg(['M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5']));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeItem(item.id);
      });

      actions.appendChild(zoomBtn);
      actions.appendChild(rotateBtn);
      actions.appendChild(delBtn);
      top.appendChild(actions);

      // Miniatura real
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'merge-thumb-wrap';
      thumbWrap.title = 'Haz clic para inspeccionar o elegir páginas';
      thumbWrap.addEventListener('click', () => openModal(item.id));

      const canvas = document.createElement('canvas');
      canvas.className = 'merge-thumb-canvas';
      thumbWrap.appendChild(canvas);

      const previewPageNum = item.selectedPages[0] || 1;
      renderThumbnailIntoCanvas(item, previewPageNum, canvas, 200).catch(() => {});

      // Metadatos siempre visibles
      const meta = document.createElement('div');
      meta.className = 'merge-card-meta';

      const nameEl = document.createElement('p');
      nameEl.className = 'merge-card-name';
      nameEl.textContent = item.name;
      nameEl.title = item.name;

      const subRow = document.createElement('div');
      subRow.className = 'merge-card-sub';

      const infoEl = document.createElement('span');
      infoEl.className = 'merge-card-info';
      infoEl.textContent = `${formatSelectedPagesCompact(item.selectedPages, item.pageCount)} · ${formatBytes(item.sizeBytes)}`;

      const pagesBtn = document.createElement('button');
      pagesBtn.type = 'button';
      const isFiltered = item.selectedPages.length < item.pageCount;
      pagesBtn.className = `merge-card-pages-btn${isFiltered ? ' is-filtered' : ''}`;
      pagesBtn.textContent = isFiltered ? pagesToRangeString(item.selectedPages, item.pageCount) : 'Páginas';
      pagesBtn.title = 'Elegir rango de páginas a incluir';
      pagesBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal(item.id);
      });

      subRow.appendChild(infoEl);
      subRow.appendChild(pagesBtn);
      meta.appendChild(nameEl);
      meta.appendChild(subRow);

      card.appendChild(top);
      card.appendChild(thumbWrap);
      card.appendChild(meta);
      els.grid.appendChild(card);
    });
  }

  function renderMergeAll() {
    renderMergeGrid();
    renderMergeSummary();
  }

  function updateModalMeta(item) {
    els.modalTitle.textContent = item.name;
    els.modalMeta.textContent = `${item.pageCount} ${item.pageCount === 1 ? 'página' : 'páginas'}${
      item.rotationDeg ? ` · ${item.rotationDeg}°` : ''
    }`;
    els.modalSelectedInfo.textContent = `${item.selectedPages.length} de ${item.pageCount} seleccionadas`;
    els.modalRangeInput.value = pagesToRangeString(item.selectedPages, item.pageCount);
    if (els.modalRangeHint) {
      els.modalRangeHint.hidden = true;
      els.modalRangeHint.textContent = '';
    }
  }

  function syncModalTileClasses(item) {
    const selectedSet = new Set(item.selectedPages);
    els.modalPagesGrid.querySelectorAll('.modal-page-tile').forEach((tile) => {
      const p = Number(tile.dataset.page);
      tile.classList.toggle('is-selected', selectedSet.has(p));
    });
    els.modalSelectedInfo.textContent = `${item.selectedPages.length} de ${item.pageCount} seleccionadas`;
  }

  function renderModalPages(item) {
    if (mergeState.modalObserver) {
      mergeState.modalObserver.disconnect();
      mergeState.modalObserver = null;
    }
    updateModalMeta(item);
    els.modalPagesGrid.innerHTML = '';
    const selectedSet = new Set(item.selectedPages);

    const useLazy = typeof IntersectionObserver === 'function';
    if (useLazy) {
      mergeState.modalObserver = new IntersectionObserver(
        (entries) => {
          for (const ent of entries) {
            if (!ent.isIntersecting) continue;
            const tile = ent.target;
            const pNum = Number(tile.dataset.page);
            const canvas = tile.querySelector('canvas');
            if (pNum && canvas && !canvas.dataset.rendered) {
              canvas.dataset.rendered = '1';
              renderThumbnailIntoCanvas(item, pNum, canvas, 180).catch(() => {});
            }
            mergeState.modalObserver?.unobserve(tile);
          }
        },
        { root: els.modalPagesGrid, rootMargin: '220px' }
      );
    }

    for (let p = 1; p <= item.pageCount; p += 1) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `modal-page-tile${selectedSet.has(p) ? ' is-selected' : ''}`;
      tile.dataset.page = String(p);

      const canvasWrap = document.createElement('div');
      canvasWrap.className = 'modal-page-canvas-wrap';
      const canvas = document.createElement('canvas');
      canvasWrap.appendChild(canvas);

      const numLabel = document.createElement('span');
      numLabel.className = 'modal-page-num';
      numLabel.textContent = `Pág. ${p}`;

      tile.appendChild(canvasWrap);
      tile.appendChild(numLabel);

      tile.addEventListener('click', () => {
        const currentSet = new Set(item.selectedPages);
        if (currentSet.has(p)) {
          if (currentSet.size <= 1) return; // Mantener al menos 1 página
          currentSet.delete(p);
        } else {
          currentSet.add(p);
        }
        item.selectedPages = Array.from(currentSet).sort((a, b) => a - b);
        updateModalMeta(item);
        syncModalTileClasses(item);
        renderMergeAll();
      });

      els.modalPagesGrid.appendChild(tile);
      if (useLazy) {
        mergeState.modalObserver.observe(tile);
      } else {
        renderThumbnailIntoCanvas(item, p, canvas, 180).catch(() => {});
      }
    }
  }

  function openModal(itemId) {
    const item = mergeState.items.find((x) => x.id === itemId);
    if (!item) return;
    mergeState.modalItemId = item.id;
    els.modal.hidden = false;
    renderModalPages(item);
  }

  function closeModal() {
    if (mergeState.modalObserver) {
      mergeState.modalObserver.disconnect();
      mergeState.modalObserver = null;
    }
    if (els.modalRangeHint) {
      els.modalRangeHint.hidden = true;
      els.modalRangeHint.textContent = '';
    }
    mergeState.modalItemId = null;
    els.modal.hidden = true;
    els.modalPagesGrid.innerHTML = '';
  }

  async function buildMergedPdfBytes() {
    const mergedDoc = await window.PDFLib.PDFDocument.create();
    const normalizeA4 = Boolean(els.a4Input.checked);
    const addPageNumbers = Boolean(els.pageNumsInput.checked);

    for (const item of mergeState.items) {
      if (!item.selectedPages.length) continue;
      const srcDoc = await window.PDFLib.PDFDocument.load(item.pdfBytes);
      const zeroIndices = item.selectedPages.map((p) => p - 1);

      if (!normalizeA4) {
        const copiedPages = await mergedDoc.copyPages(srcDoc, zeroIndices);
        copiedPages.forEach((page) => {
          mergedDoc.addPage(page);
          if (item.rotationDeg !== 0) {
            const origRot = shared.normalizeRotation(page.getRotation().angle);
            page.setRotation(window.PDFLib.degrees((origRot + item.rotationDeg) % 360));
          }
        });
      } else {
        for (const pageIdx of zeroIndices) {
          const srcPage = srcDoc.getPage(pageIdx);
          const box = shared.getEffectivePageBox(srcPage);
          const totalRot = shared.normalizeRotation(
            srcPage.getRotation().angle + item.rotationDeg
          );

          const embedded = await mergedDoc.embedPage(srcPage, {
            left: box.x,
            bottom: box.y,
            right: box.x + box.width,
            top: box.y + box.height,
          });

          const a4Page = mergedDoc.addPage([shared.A4_WIDTH_PT, shared.A4_HEIGHT_PT]);
          const isQuarter = totalRot === 90 || totalRot === 270;
          const visW = isQuarter ? box.height : box.width;
          const visH = isQuarter ? box.width : box.height;
          const scale = Math.min(shared.A4_WIDTH_PT / visW, shared.A4_HEIGHT_PT / visH);

          const drawVisW = visW * scale;
          const drawVisH = visH * scale;
          const u = (shared.A4_WIDTH_PT - drawVisW) / 2;
          const v = (shared.A4_HEIGHT_PT - drawVisH) / 2;

          let drawX = u;
          let drawY = v;
          let rotDeg = 0;

          if (totalRot === 90) {
            drawX = u;
            drawY = v + drawVisH;
            rotDeg = -90;
          } else if (totalRot === 180) {
            drawX = u + drawVisW;
            drawY = v + drawVisH;
            rotDeg = 180;
          } else if (totalRot === 270) {
            drawX = u + drawVisW;
            drawY = v;
            rotDeg = 90;
          }

          a4Page.drawPage(embedded, {
            x: drawX,
            y: drawY,
            xScale: scale,
            yScale: scale,
            rotate: window.PDFLib.degrees(rotDeg),
          });
        }
      }
    }

    if (addPageNumbers) {
      const font = await mergedDoc.embedFont(window.PDFLib.StandardFonts.Helvetica);
      const pages = mergedDoc.getPages();
      const total = pages.length;
      const fontSize = 9.5;
      const color = window.PDFLib.rgb(0.28, 0.28, 0.3);

      pages.forEach((page, i) => {
        const text = `${i + 1} / ${total}`;
        const box = shared.getEffectivePageBox(page);
        const rot = shared.normalizeRotation(page.getRotation().angle);
        const visW = rot === 90 || rot === 270 ? box.height : box.width;
        const textW = font.widthOfTextAtSize(text, fontSize);
        const u = Math.max(0, (visW - textW) / 2);
        const v = 16;
        const pt = shared.visualToPdfPoint(u, v, box, rot);

        page.drawText(text, {
          x: pt.x,
          y: pt.y,
          size: fontSize,
          font,
          color,
          rotate: window.PDFLib.degrees(pt.rotateDeg),
        });
      });
    }

    return await mergedDoc.save();
  }

  async function downloadMergedPdf() {
    if (!mergeState.items.length || getTotalSelectedPages() === 0 || mergeState.isMerging) return;

    clearError();
    mergeState.isMerging = true;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = 'Uniendo PDF...';

    try {
      await new Promise((r) => window.requestAnimationFrame(r));
      const pdfBytes = await buildMergedPdfBytes();
      const raw = (els.outputFilename.value || '').trim() || 'Documento_Unido.pdf';
      const stem = raw.replace(/\.pdf$/i, '').trim() || 'Documento_Unido';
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

      els.footerNote.textContent = `Descargado: ${filename}`;
    } catch (err) {
      showError(`No se pudo unir el PDF: ${err.message || 'error inesperado.'}`);
    } finally {
      mergeState.isMerging = false;
      els.downloadBtn.textContent = 'Unir PDF';
      els.downloadBtn.disabled = mergeState.items.length === 0 || getTotalSelectedPages() === 0;
    }
  }

  function bindMergeEvents() {
    els.fileInput.addEventListener('change', (e) => {
      handleMergeFiles(e.target.files);
      e.target.value = '';
    });

    els.emptyUploadBtn.addEventListener('click', () => els.fileInput.click());
    els.addBtn.addEventListener('click', () => els.fileInput.click());
    els.dismissErrorBtn.addEventListener('click', clearError);
    els.clearBtn.addEventListener('click', clearAllItems);

    els.sortBtn.addEventListener('click', () => {
      if (mergeState.items.length < 2) return;
      const dir = mergeState.sortAsc ? 1 : -1;
      mergeState.items.sort(
        (a, b) => dir * a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
      );
      mergeState.sortAsc = !mergeState.sortAsc;
      els.sortLabel.textContent = mergeState.sortAsc ? 'A → Z' : 'Z → A';
      renderMergeAll();
    });

    els.reverseBtn.addEventListener('click', () => {
      if (mergeState.items.length < 2) return;
      mergeState.items.reverse();
      renderMergeAll();
    });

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
      handleMergeFiles(e.dataTransfer.files);
    });

    els.modalCloseBtn.addEventListener('click', closeModal);
    els.modalDoneBtn.addEventListener('click', closeModal);
    els.modal.addEventListener('click', (e) => {
      if (e.target === els.modal) closeModal();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.modal.hidden) {
        closeModal();
      }
    });

    els.modalRotateBtn.addEventListener('click', () => {
      if (mergeState.modalItemId) rotateItem(mergeState.modalItemId);
    });

    els.modalRangeInput.addEventListener('input', () => {
      const item = mergeState.items.find((x) => x.id === mergeState.modalItemId);
      if (!item) return;
      const rawVal = els.modalRangeInput.value.trim();
      const parsed = parsePageRangeInput(rawVal, item.pageCount);
      if (parsed.length > 0) {
        item.selectedPages = parsed;
        if (els.modalRangeHint) {
          els.modalRangeHint.hidden = true;
          els.modalRangeHint.textContent = '';
        }
        syncModalTileClasses(item);
        renderMergeAll();
      } else if (els.modalRangeHint) {
        if (rawVal) {
          els.modalRangeHint.textContent = `Rango válido: 1–${item.pageCount}`;
          els.modalRangeHint.hidden = false;
        } else {
          els.modalRangeHint.hidden = true;
          els.modalRangeHint.textContent = '';
        }
      }
    });

    els.modalAllBtn.addEventListener('click', () => {
      const item = mergeState.items.find((x) => x.id === mergeState.modalItemId);
      if (!item) return;
      item.selectedPages = Array.from({ length: item.pageCount }, (_, i) => i + 1);
      updateModalMeta(item);
      syncModalTileClasses(item);
      renderMergeAll();
    });

    els.downloadBtn.addEventListener('click', downloadMergedPdf);
  }

  window.__MergePdfApp = {
    buildMergedPdfBytes,
    parsePageRangeInput,
    pagesToRangeString,
    rotateItem,
    handleMergeFiles,
    getState: () => mergeState,
  };

  bindMergeEvents();
  renderMergeAll();
})();
