(() => {
  'use strict';

  /**
   * Motor de fuentes con carga diferida bajo demanda (lazy-load + caché en memoria),
   * integración con @pdf-lib/fontkit, registro automático en document.fonts (FontFace)
   * para paridad exacta Canvas/PDF y mapeador inteligente de fuentes internas de PDF.
   */

  const VARIANT_META = {
    regular: { suffix: '400-normal', weight: '400', style: 'normal' },
    bold: { suffix: '700-normal', weight: '700', style: 'normal' },
    italic: { suffix: '400-italic', weight: '400', style: 'italic' },
    boldItalic: { suffix: '700-italic', weight: '700', style: 'italic' },
  };

  const CATALOG = [
    // --- SANS-SERIF ---
    {
      id: 'liberation-sans',
      pkg: 'arimo',
      label: 'Arial / Liberation Sans',
      category: 'sans',
      cssName: 'PdfFontLiberationSans',
      fallbackStack: 'Arial, Helvetica, sans-serif',
    },
    {
      id: 'carlito',
      pkg: 'carlito',
      label: 'Calibri / Carlito',
      category: 'sans',
      cssName: 'PdfFontCarlito',
      fallbackStack: 'Calibri, Arial, sans-serif',
    },
    {
      id: 'inter',
      pkg: 'inter',
      label: 'Inter',
      category: 'sans',
      cssName: 'PdfFontInter',
      fallbackStack: 'Inter, Arial, sans-serif',
    },
    {
      id: 'roboto',
      pkg: 'roboto',
      label: 'Roboto',
      category: 'sans',
      cssName: 'PdfFontRoboto',
      fallbackStack: 'Roboto, Arial, sans-serif',
    },
    {
      id: 'open-sans',
      pkg: 'open-sans',
      label: 'Open Sans',
      category: 'sans',
      cssName: 'PdfFontOpenSans',
      fallbackStack: '"Open Sans", Arial, sans-serif',
    },
    {
      id: 'lato',
      pkg: 'lato',
      label: 'Lato',
      category: 'sans',
      cssName: 'PdfFontLato',
      fallbackStack: 'Lato, Arial, sans-serif',
    },
    {
      id: 'dejavu-sans',
      pkg: 'dejavu-sans',
      label: 'DejaVu / Verdana',
      category: 'sans',
      cssName: 'PdfFontDejaVuSans',
      fallbackStack: 'Verdana, Tahoma, "DejaVu Sans", sans-serif',
    },
    {
      id: 'montserrat',
      pkg: 'montserrat',
      label: 'Montserrat',
      category: 'sans',
      cssName: 'PdfFontMontserrat',
      fallbackStack: 'Montserrat, Arial, sans-serif',
    },
    {
      id: 'noto-sans',
      pkg: 'noto-sans',
      label: 'Noto Sans',
      category: 'sans',
      cssName: 'PdfFontNotoSans',
      fallbackStack: '"Noto Sans", Arial, sans-serif',
    },

    // --- SERIF ---
    {
      id: 'liberation-serif',
      pkg: 'tinos',
      label: 'Times / Liberation Serif',
      category: 'serif',
      cssName: 'PdfFontLiberationSerif',
      fallbackStack: '"Times New Roman", Times, serif',
    },
    {
      id: 'caladea',
      pkg: 'caladea',
      label: 'Cambria / Caladea',
      category: 'serif',
      cssName: 'PdfFontCaladea',
      fallbackStack: 'Cambria, Georgia, "Times New Roman", serif',
    },
    {
      id: 'eb-garamond',
      pkg: 'eb-garamond',
      label: 'EB Garamond',
      category: 'serif',
      cssName: 'PdfFontEBGaramond',
      fallbackStack: '"EB Garamond", Garamond, Georgia, serif',
    },
    {
      id: 'gelasio',
      pkg: 'gelasio',
      label: 'Georgia / Gelasio',
      category: 'serif',
      cssName: 'PdfFontGelasio',
      fallbackStack: 'Georgia, "Times New Roman", serif',
    },
    {
      id: 'merriweather',
      pkg: 'merriweather',
      label: 'Merriweather',
      category: 'serif',
      cssName: 'PdfFontMerriweather',
      fallbackStack: 'Merriweather, Georgia, serif',
    },
    {
      id: 'noto-serif',
      pkg: 'noto-serif',
      label: 'Noto Serif',
      category: 'serif',
      cssName: 'PdfFontNotoSerif',
      fallbackStack: '"Noto Serif", Georgia, serif',
    },

    // --- MONOSPACE ---
    {
      id: 'liberation-mono',
      pkg: 'cousine',
      label: 'Courier / Liberation Mono',
      category: 'mono',
      cssName: 'PdfFontLiberationMono',
      fallbackStack: '"Courier New", Courier, monospace',
    },
    {
      id: 'roboto-mono',
      pkg: 'roboto-mono',
      label: 'Roboto Mono',
      category: 'mono',
      cssName: 'PdfFontRobotoMono',
      fallbackStack: '"Roboto Mono", "Courier New", monospace',
    },
  ];

  const FAMILY_MAP = new Map(CATALOG.map((f) => [f.id, f]));

  const LEGACY_ALIASES = {
    helvetica: 'liberation-sans',
    arial: 'liberation-sans',
    calibri: 'carlito',
    times: 'liberation-serif',
    cambria: 'caladea',
    georgia: 'gelasio',
    courier: 'liberation-mono',
  };

  // Orden importa: reglas más específicas primero (ej. roboto mono antes que roboto)
  const PDF_NAME_RULES = [
    { re: /robotomono|consolas|monaco|menlo|lucidaconsole|firacode|jetbrains|sourcecodepro|inconsolata/i, id: 'roboto-mono' },
    { re: /couriernew|courier|liberationmono|cousine|nimbusmono/i, id: 'liberation-mono' },
    { re: /calibri|carlito/i, id: 'carlito' },
    { re: /interui|inter(?!face)/i, id: 'inter' },
    { re: /roboto/i, id: 'roboto' },
    { re: /opensans/i, id: 'open-sans' },
    { re: /lato/i, id: 'lato' },
    { re: /dejavusans|verdana|tahoma|segoeui|trebuchet|lucidasans|bitstreamverasans/i, id: 'dejavu-sans' },
    { re: /montserrat|gotham|proximanova|avenir|futur|nunito/i, id: 'montserrat' },
    { re: /notosans/i, id: 'noto-sans' },
    { re: /arial|liberationsans|arimo|helvetica|helveticaneue|nimbussans|swiss|aptos|aptossans/i, id: 'liberation-sans' },
    { re: /cambria|caladea/i, id: 'caladea' },
    { re: /ebgaramond|garamond|palatino|bookantiqua|baskerville|caslon|minion/i, id: 'eb-garamond' },
    { re: /gelasio|georgia|charter|bitstreamveraserif/i, id: 'gelasio' },
    { re: /merriweather|lora|playfair|ptserif|sourceserif/i, id: 'merriweather' },
    { re: /notoserif/i, id: 'noto-serif' },
    { re: /timesnewroman|timesroman|\btimes\b|liberationserif|tinos|nimbusroman|thorndale/i, id: 'liberation-serif' },
  ];

  const bytesCache = new Map(); // `${id}|${vKey}` -> Promise<Uint8Array>
  const fontFaceCache = new Map(); // `${id}|${vKey}` -> Promise<string> (cssName)
  const metricsFontCache = new Map(); // `${id}|${vKey}` -> Promise<PDFFont>
  let metricsDocPromise = null;
  const docFontCaches = new WeakMap(); // PDFDocument -> Map<key, Promise<PDFFont>>

  function resolveFamilyId(idOrAlias) {
    if (!idOrAlias) return 'liberation-sans';
    const low = String(idOrAlias).trim().toLowerCase();
    if (FAMILY_MAP.has(low)) return low;
    if (LEGACY_ALIASES[low]) return LEGACY_ALIASES[low];
    return 'liberation-sans';
  }

  function getFamilyInfo(idOrAlias) {
    return FAMILY_MAP.get(resolveFamilyId(idOrAlias));
  }

  function getVariantKey(bold, italic) {
    if (bold && italic) return 'boldItalic';
    if (bold) return 'bold';
    if (italic) return 'italic';
    return 'regular';
  }

  function decodeBase64ToUint8Array(b64) {
    const clean = b64.replace(/\s+/g, '');
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function isValidFontBytes(bytes) {
    if (!bytes || bytes.byteLength < 12) return false;
    const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (tag === 'wOFF' || tag === 'OTTO' || tag === 'true' || tag === 'typ1') return true;
    // TTF sfnt 0x00010000
    return bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00;
  }

  let localManifestPromise = null;

  function getLocalFontManifest() {
    if (!localManifestPromise) {
      localManifestPromise = fetch('./fonts/manifest.json')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => (data && Array.isArray(data.localFiles) ? new Set(data.localFiles) : null))
        .catch(() => null);
    }
    return localManifestPromise;
  }

  async function fetchVariantBytes(fontId, variantKey) {
    const fam = getFamilyInfo(fontId);
    const meta = VARIANT_META[variantKey] || VARIANT_META.regular;
    const variantFileKey = `${fam.id}-${variantKey}`;
    const localUrl = `./fonts/${variantFileKey}.woff.b64`;
    const cdnUrl = `https://cdn.jsdelivr.net/npm/@fontsource/${fam.pkg}/files/${fam.pkg}-latin-${meta.suffix}.woff`;

    // 1. Cargar desde ./fonts/ local si el manifiesto confirma disponibilidad (evita 404 en despliegues híbridos CDN)
    const manifest = await getLocalFontManifest();
    if (!manifest || manifest.has(variantFileKey)) {
      try {
        const res = await fetch(localUrl);
        if (res.ok) {
          const text = await res.text();
          const bytes = decodeBase64ToUint8Array(text);
          if (isValidFontBytes(bytes)) return bytes;
        }
      } catch {
        // Continuar con respaldo CDN
      }
    }

    // 2. Respaldo CDN verificado con CORS (*)
    const cdnRes = await fetch(cdnUrl);
    if (!cdnRes.ok) {
      throw new Error(`No se pudo cargar la fuente ${fam.label} (${variantKey}).`);
    }
    const cdnBytes = new Uint8Array(await cdnRes.arrayBuffer());
    if (!isValidFontBytes(cdnBytes)) {
      throw new Error(`Archivo de fuente inválido para ${fam.label}.`);
    }
    return cdnBytes;
  }

  function loadFontBytes(fontId, bold = false, italic = false) {
    const id = resolveFamilyId(fontId);
    const vKey = getVariantKey(bold, italic);
    const cacheKey = `${id}|${vKey}`;
    if (!bytesCache.has(cacheKey)) {
      const p = fetchVariantBytes(id, vKey).catch((err) => {
        bytesCache.delete(cacheKey);
        throw err;
      });
      bytesCache.set(cacheKey, p);
    }
    return bytesCache.get(cacheKey);
  }

  function ensureCanvasFont(fontId, bold = false, italic = false) {
    const fam = getFamilyInfo(fontId);
    const vKey = getVariantKey(bold, italic);
    const cacheKey = `${fam.id}|${vKey}`;
    if (fontFaceCache.has(cacheKey)) return fontFaceCache.get(cacheKey);

    const p = (async () => {
      try {
        const bytes = await loadFontBytes(fam.id, bold, italic);
        const meta = VARIANT_META[vKey];
        if (typeof FontFace === 'function' && document.fonts) {
          const face = new FontFace(fam.cssName, bytes.slice().buffer, {
            weight: meta.weight,
            style: meta.style,
          });
          const loaded = await face.load();
          document.fonts.add(loaded);
        }
      } catch {
        // Degradar silenciosamente al stack CSS de respaldo si el navegador bloquea FontFace
      }
      return fam.cssName;
    })();

    fontFaceCache.set(cacheKey, p);
    return p;
  }

  function getCanvasFontCss(fontId, bold = false, italic = false, sizePx = 12) {
    const fam = getFamilyInfo(fontId);
    const style = italic ? 'italic' : 'normal';
    const weight = bold ? '700' : '400';
    return `${style} ${weight} ${sizePx}px "${fam.cssName}", ${fam.fallbackStack}`;
  }

  function getCanvasFontStack(fontId) {
    const fam = getFamilyInfo(fontId);
    return `"${fam.cssName}", ${fam.fallbackStack}`;
  }

  function ensureFontkit(pdfDoc) {
    if (window.fontkit && typeof pdfDoc?.registerFontkit === 'function') {
      pdfDoc.registerFontkit(window.fontkit);
      return true;
    }
    return false;
  }

  function getStandardFallbackEnum(category, bold, italic) {
    const SF = window.PDFLib.StandardFonts;
    if (category === 'serif') {
      if (bold && italic) return SF.TimesRomanBoldItalic;
      if (bold) return SF.TimesRomanBold;
      if (italic) return SF.TimesRomanItalic;
      return SF.TimesRoman;
    }
    if (category === 'mono') {
      if (bold && italic) return SF.CourierBoldOblique;
      if (bold) return SF.CourierBold;
      if (italic) return SF.CourierOblique;
      return SF.Courier;
    }
    if (bold && italic) return SF.HelveticaBoldOblique;
    if (bold) return SF.HelveticaBold;
    if (italic) return SF.HelveticaOblique;
    return SF.Helvetica;
  }

  async function embedFontIntoDoc(pdfDoc, fontId, bold = false, italic = false) {
    const fam = getFamilyInfo(fontId);
    const vKey = getVariantKey(bold, italic);
    const cacheKey = `${fam.id}|${vKey}`;
    let perDoc = docFontCaches.get(pdfDoc);
    if (!perDoc) {
      perDoc = new Map();
      docFontCaches.set(pdfDoc, perDoc);
    }
    if (perDoc.has(cacheKey)) return perDoc.get(cacheKey);

    const p = (async () => {
      try {
        if (ensureFontkit(pdfDoc)) {
          const bytes = await loadFontBytes(fam.id, bold, italic);
          return await pdfDoc.embedFont(bytes, { subset: true });
        }
      } catch (err) {
        console.warn('[FontEngine] Fallback estándar para', fam.id, vKey, err);
      }
      return await pdfDoc.embedFont(getStandardFallbackEnum(fam.category, bold, italic));
    })();

    perDoc.set(cacheKey, p);
    return p;
  }

  async function getMetricsFont(fontId, bold = false, italic = false) {
    const fam = getFamilyInfo(fontId);
    const vKey = getVariantKey(bold, italic);
    const cacheKey = `${fam.id}|${vKey}`;
    if (metricsFontCache.has(cacheKey)) return metricsFontCache.get(cacheKey);

    const p = (async () => {
      if (!metricsDocPromise) {
        metricsDocPromise = window.PDFLib.PDFDocument.create();
      }
      const doc = await metricsDocPromise;
      await ensureCanvasFont(fam.id, bold, italic);
      return await embedFontIntoDoc(doc, fam.id, bold, italic);
    })();

    metricsFontCache.set(cacheKey, p);
    return p;
  }

  /**
   * Extrae descriptores binarios reales de fontObj.data con fontkit cuando pdf.js expone el buffer.
   */
  function inspectFontBinaryMeta(fontObj) {
    if (!fontObj?.data || !window.fontkit?.create) return null;
    try {
      const buf = fontObj.data instanceof Uint8Array ? fontObj.data : new Uint8Array(fontObj.data);
      if (buf.byteLength < 32) return null;
      const fk = window.fontkit.create(buf);
      const weightClass = Number(fk['OS/2']?.usWeightClass) || 0;
      const fsSel = Number(fk['OS/2']?.fsSelection) || 0;
      const macStyle = Number(fk.head?.macStyle) || 0;
      const names = [fk.postscriptName, fk.fullName, fk.familyName, fk.subfamilyName].filter(Boolean).join(' ');
      return {
        names,
        isBold: weightClass >= 600 || Boolean(fsSel & 32) || Boolean(macStyle & 1),
        isRegular: weightClass > 0 && weightClass <= 450 && !(fsSel & 32) && !(macStyle & 1),
        isItalic: Boolean(fsSel & 1) || Boolean(macStyle & 2) || Number(fk.italicAngle || 0) !== 0,
      };
    } catch {
      return null;
    }
  }

  /**
   * Mapea el nombre interno de una fuente PDF (p. ej. BCDEEE+Calibri-BoldItalic,
   * TimesNewRomanPS-BoldMT, ArialMT) al catálogo local + metadatos profundos de commonObjs.
   */
  function classifyPdfFont(rawName, fontObj, styleObj, matrix) {
    const binMeta = inspectFontBinaryMeta(fontObj);
    const sysCss = fontObj?.systemFontInfo?.css || '';
    const cssFam = fontObj?.cssFontInfo?.fontFamily || '';
    const cssWeight = Number(fontObj?.cssFontInfo?.weight) || 0;
    const cssStyle = String(fontObj?.cssFontInfo?.style || '').toLowerCase();

    const candidate = [fontObj?.name, binMeta?.names, cssFam, sysCss, rawName].find((s) => s && !/^g_d\d+_f\d+$/i.test(String(s).trim())) || fontObj?.name || rawName || '';
    const clean = String(candidate).replace(/^[A-Z]{6}\+/, '').replace(/^\/+/, '').trim();
    const descriptorBlob = [clean, binMeta?.names || '', cssFam, sysCss, fontObj?.loadedName || ''].join(' ');
    const low = clean.toLowerCase();

    const boldRe = /(bold|black|heavy|extrabold|ultrabold|demibold|semibold|demi|[-_,]bd\b|\bbd\b|[-_,]b\b|[-_,](600|700|800|900)\b|bolditalic|boldoblique)/i;
    const regRe = /(regular|normal|book|roman|light|thin|[-_,]rg\b|[-_,](300|400)\b)/i;
    const explicitBold =
      Boolean(fontObj?.bold || fontObj?.black) ||
      Boolean(binMeta?.isBold) ||
      cssWeight >= 600 ||
      boldRe.test(descriptorBlob);
    const explicitRegular =
      !explicitBold && (Boolean(binMeta?.isRegular) || (cssWeight > 0 && cssWeight <= 450) || regRe.test(clean));
    const bold = explicitBold;

    let hasSkew = false;
    if (Array.isArray(matrix) && matrix.length >= 4) {
      const baseLen = Math.hypot(matrix[0], matrix[1]);
      const ascLen = Math.hypot(matrix[2], matrix[3]);
      if (baseLen > 0.001 && ascLen > 0.001) {
        const dot = (matrix[0] * matrix[2] + matrix[1] * matrix[3]) / (baseLen * ascLen);
        hasSkew = Math.abs(dot) > 0.05;
      }
    }

    const italic =
      Boolean(fontObj?.italic) ||
      Boolean(binMeta?.isItalic) ||
      cssStyle.includes('italic') ||
      cssStyle.includes('oblique') ||
      hasSkew ||
      /(italic|oblique|slant|cursiv|[-_,]it\b|\bit\b|[-_,]i\b|boldit|boldob|obli)/i.test(descriptorBlob);

    // Normalizar solo caracteres alfanuméricos para buscar regla de familia exacta
    const familyToken = clean
      .replace(/,.*$/, '')
      .replace(/(PSMT|MT|PS|Std|Pro|LT|WGL4|Cyr|CE)$/i, '')
      .replace(
        /[-_]?(BoldItalic|BoldOblique|SemiBoldItalic|MediumItalic|Regular|Normal|Roman|Bold|Italic|Oblique|SemiBold|DemiBold|Medium|Light|Black|Heavy|Thin|ExtraBold)+$/gi,
        ''
      )
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();

    let fontFamily = null;
    let exactMatch = false;
    for (const rule of PDF_NAME_RULES) {
      if (rule.re.test(familyToken) || rule.re.test(descriptorBlob.toLowerCase())) {
        fontFamily = rule.id;
        exactMatch = true;
        break;
      }
    }

    // Fallback inteligente según categoría (Monospace / Serif / Sans-serif)
    if (!fontFamily) {
      if (
        fontObj?.isMonospace ||
        styleObj?.fontFamily === 'monospace' ||
        /(mono|code|typewriter|fixed|console|terminal)/i.test(descriptorBlob)
      ) {
        fontFamily = 'liberation-mono';
      } else if (
        fontObj?.isSerifFont ||
        styleObj?.fontFamily === 'serif' ||
        /(serif|roman|antiqua|body|book|school|century|didot|bodoni|cambria|garamond|georgia)/i.test(descriptorBlob)
      ) {
        fontFamily = 'liberation-serif';
      } else {
        fontFamily = 'liberation-sans';
      }
    }

    const famInfo = getFamilyInfo(fontFamily);
    let detectedFontName = clean
      .replace(/,.*$/, '')
      .replace(/(PSMT|MT|PS)$/i, '')
      .replace(
        /[-_]?(BoldItalic|BoldOblique|SemiBoldItalic|MediumItalic|Regular|Bold|Italic|Oblique|Medium|SemiBold|DemiBold)+$/gi,
        ''
      )
      .replace(/(PSMT|MT|PS)$/i, '')
      .replace(/[-_](Roman|Normal)$/i, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .trim();

    if (!detectedFontName || /^g d\d+/i.test(detectedFontName) || /^g_d\d+_f\d+/i.test(detectedFontName)) {
      detectedFontName = famInfo.label;
    }

    return {
      fontFamily,
      bold,
      italic,
      explicitBold,
      explicitRegular,
      exactMatch,
      detectedFontName,
      rawFontName: clean,
      category: famInfo.category,
    };
  }

  const FALLBACK_CHAR_MAP = {
    '№': 'N.°',
    '✓': 'v',
    '✕': 'x',
    '×': 'x',
    '—': '-',
    '–': '-',
    '•': '-',
  };

  function sanitizeTextForFont(text, pdfFont) {
    const raw = String(text ?? '');
    if (!pdfFont) return raw;
    try {
      pdfFont.encodeText(raw);
      return raw;
    } catch {
      let out = '';
      for (const ch of raw) {
        if (ch === '\n' || ch === '\r') {
          out += ch;
          continue;
        }
        try {
          pdfFont.encodeText(ch);
          out += ch;
        } catch {
          const rep = FALLBACK_CHAR_MAP[ch];
          if (rep) {
            try {
              pdfFont.encodeText(rep);
              out += rep;
              continue;
            } catch {
              // Ignorar si ni el reemplazo existe
            }
          }
        }
      }
      return out;
    }
  }

  window.__PdfFontEngine = {
    CATALOG,
    resolveFamilyId,
    getFamilyInfo,
    loadFontBytes,
    ensureCanvasFont,
    getCanvasFontCss,
    getCanvasFontStack,
    ensureFontkit,
    embedFontIntoDoc,
    getMetricsFont,
    classifyPdfFont,
    sanitizeTextForFont,
  };
})();
