// =============================================
// AERO BROWSER — L’Aérologie · Lecteur & Éditeur PDF
// Mozilla PDF.js (reading) + pdf-lib (editing & export)
// Authentic Jamal « verre noir » OLED + borderless floating liquid glass
// =============================================

(function () {
  'use strict';

  const PDF_RECENT_KEY = 'aero_pdf_recent_v1';
  const PDF_SIG_KEY = 'aero_pdf_signatures_v1';
  const PDF_MAX_RECENTS = 8;
  const PDF_MAX_UNDO = 40;
  const PDF_ZOOM_STEPS = [0.5, 0.67, 0.75, 0.85, 1, 1.15, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const PDF_COLORS = ['#000000', '#ffffff', '#ef4444', '#2563eb', '#16a34a', '#facc15', '#f97316'];

  const pdfVendorBase = (() => {
    try {
      const src = document.currentScript && document.currentScript.src;
      if (src) return new URL('./vendor/pdfjs/', src).href;
    } catch {}
    try {
      return new URL('./src/vendor/pdfjs/', window.location.href).href;
    } catch {
      return './src/vendor/pdfjs/';
    }
  })();

  let pdfJsModulePromise = null;
  const pdfSurfaceControllers = new Map();
  const pendingPdfLoads = new Map();
  let uidCounter = 1;
  const nextUid = () => `pa_${Date.now().toString(36)}_${uidCounter++}`;

  async function ensurePdfJs() {
    if (!pdfJsModulePromise) {
      pdfJsModulePromise = (async () => {
        const mod = await import(`${pdfVendorBase}pdf.min.mjs`);
        if (mod && mod.GlobalWorkerOptions) {
          mod.GlobalWorkerOptions.workerSrc = `${pdfVendorBase}pdf.worker.min.mjs`;
        }
        return mod;
      })();
      pdfJsModulePromise.catch(() => { pdfJsModulePromise = null; });
    }
    return pdfJsModulePromise;
  }

  function getPdfBridge() {
    if (window.api && typeof window.api.invoke === 'function') {
      return {
        openDialog: () => window.api.invoke('pdf-open-dialog'),
        readFile: filePath => window.api.invoke('pdf-read-file', { filePath }),
        getPrinters: () => window.api.invoke('pdf-get-printers'),
        print: payload => window.api.invoke('pdf-print-file', payload),
        saveFile: payload => window.api.invoke('pdf-save-file', payload),
        downloadFile: payload => window.api.invoke('pdf-download-file', payload),
        pickMergePdfs: () => window.api.invoke('pdf-pick-merge-files'),
        pickImageFile: () => window.api.invoke('pdf-pick-image-file'),
        getPathForFile: file => {
          try { return typeof window.api.getPathForFile === 'function' ? (window.api.getPathForFile(file) || '') : ''; }
          catch { return ''; }
        }
      };
    }
    if (window.pwaApi) {
      return {
        openDialog: () => window.pwaApi.openPdfDialog(),
        readFile: filePath => window.pwaApi.readPdfFile(filePath),
        getPrinters: () => window.pwaApi.getPrinters(),
        print: payload => window.pwaApi.printPdf(payload),
        saveFile: payload => window.pwaApi.savePdfFile(payload),
        downloadFile: payload => window.pwaApi.downloadPdfFile(payload),
        pickMergePdfs: () => window.pwaApi.pickMergePdfs(),
        pickImageFile: () => window.pwaApi.pickImageFile(),
        getPathForFile: file => {
          try { return typeof window.pwaApi.getPathForFile === 'function' ? (window.pwaApi.getPathForFile(file) || '') : ''; }
          catch { return ''; }
        }
      };
    }
    return null;
  }

  const PDF_THUMB_MAX_LEN = 95000;

  function isValidThumb(thumb) {
    return typeof thumb === 'string' && /^data:image\/jpeg;base64,/i.test(thumb) && thumb.length < PDF_THUMB_MAX_LEN;
  }

  function loadPdfRecents() {
    try {
      const raw = localStorage.getItem(PDF_RECENT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(item => item && typeof item.path === 'string' && /\.pdf$/i.test(item.path) && typeof item.name === 'string')
        .map(item => {
          const validThumb = isValidThumb(item.thumb) ? item.thumb : '';
          return validThumb ? { ...item, thumb: validThumb } : { path: item.path, name: item.name, size: item.size, pages: item.pages, openedAt: item.openedAt };
        })
        .slice(0, PDF_MAX_RECENTS);
    } catch {
      return [];
    }
  }

  function savePdfRecents(list) {
    try { localStorage.setItem(PDF_RECENT_KEY, JSON.stringify(list.slice(0, PDF_MAX_RECENTS))); } catch {}
  }

  function recordPdfRecent({ path, name, size, pages, thumb }) {
    if (!path || !/\.pdf$/i.test(path)) return;
    const prev = loadPdfRecents();
    const existing = prev.find(r => r.path.toLowerCase() === path.toLowerCase());
    const validThumb = isValidThumb(thumb)
      ? thumb
      : (existing && existing.thumb ? existing.thumb : '');
    const recents = prev.filter(r => r.path.toLowerCase() !== path.toLowerCase());
    const entry = {
      path,
      name: name || path.split(/[\\/]/).pop() || 'Document.pdf',
      size: Number.isFinite(size) ? size : 0,
      pages: Number.isFinite(pages) ? pages : 0,
      openedAt: Date.now()
    };
    if (validThumb) entry.thumb = validThumb;
    recents.unshift(entry);
    savePdfRecents(recents);
  }

  function updatePdfRecentThumb(filePath, thumb) {
    if (!filePath || !isValidThumb(thumb)) return;
    const list = loadPdfRecents();
    let changed = false;
    const next = list.map(item => {
      if (item.path.toLowerCase() === String(filePath).toLowerCase()) {
        changed = true;
        return { ...item, thumb };
      }
      return item;
    });
    if (changed) savePdfRecents(next);
  }

  function getParentFolderLabel(fullPath) {
    if (!fullPath) return '';
    const parts = String(fullPath).split(/[\\/]/).filter(Boolean);
    if (parts.length < 2) return '';
    return parts[parts.length - 2];
  }

  function removePdfRecent(filePath) {
    savePdfRecents(loadPdfRecents().filter(r => r.path.toLowerCase() !== String(filePath || '').toLowerCase()));
  }

  function loadSavedSignatures() {
    try {
      const raw = localStorage.getItem(PDF_SIG_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(s => s && typeof s.dataUrl === 'string' && /^data:image\/png;base64,/i.test(s.dataUrl))
        .slice(0, 6);
    } catch {
      return [];
    }
  }

  function saveSavedSignatures(list) {
    try { localStorage.setItem(PDF_SIG_KEY, JSON.stringify(list.slice(0, 6))); } catch {}
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  }

  function shortenPdfPath(fullPath) {
    if (!fullPath) return '';
    const parts = fullPath.split(/[\\/]/).filter(Boolean);
    if (parts.length <= 2) return fullPath;
    return `…/${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
  }

  function cloneAnnotationsMap(map) {
    const out = {};
    for (const [k, list] of Object.entries(map || {})) {
      if (!Array.isArray(list)) continue;
      out[k] = list.map(item => ({
        ...item,
        strokes: Array.isArray(item.strokes) ? item.strokes.map(st => st.map(pt => ({ x: pt.x, y: pt.y }))) : undefined
      }));
    }
    return out;
  }

  function pdfToast(msg, kind = '') {
    if (typeof showToast === 'function') showToast(msg, kind);
  }

  function bytesToPngDataUrl(bytes, mime) {
    return new Promise((resolve, reject) => {
      const blob = new Blob([bytes], { type: mime || 'image/png' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          if (mime === 'image/png' || mime === 'image/jpeg') {
            const reader = new FileReader();
            reader.onload = () => {
              URL.revokeObjectURL(url);
              resolve({ dataUrl: String(reader.result), width: img.naturalWidth || 240, height: img.naturalHeight || 160 });
            };
            reader.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read failed')); };
            reader.readAsDataURL(blob);
          } else {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth || 240;
            c.height = img.naturalHeight || 160;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            resolve({ dataUrl: c.toDataURL('image/png'), width: c.width, height: c.height });
          }
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image decode failed')); };
      img.src = url;
    });
  }

  const ICONS = {
    rail: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
    search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
    open: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    print: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    undo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
    redo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
    saveAs: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
    select: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 9-6 1.5L9.5 20z"/></svg>',
    text: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 7V5h16v2"/><line x1="12" y1="5" x2="12" y2="19"/><line x1="9" y1="19" x2="15" y2="19"/></svg>',
    highlight: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l-6 6v3h3l6-6"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    draw: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
    shape: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="11" height="11" rx="2"/><circle cx="16.5" cy="16.5" r="4.5"/></svg>',
    signature: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3.5-5 5-9 6-9s-1 9 2 9 3.5-4 5-4 1 3 3 3c1 0 1.8-.5 2-1"/><line x1="3" y1="21" x2="21" y2="21"/></svg>',
    image: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
    tools: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    prev: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    next: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
    down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    minus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    rotate: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    spread: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h8a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H2z"/><path d="M22 5h-8a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h8z"/></svg>',
    close: '<svg width="13" height="13" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    pdfGlyph: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="aeroPdfBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff6b6b"/><stop offset="55%" stop-color="#ff8e53"/><stop offset="100%" stop-color="#a855f7"/></linearGradient><linearGradient id="aeroPdfSheet" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f4f4f8"/></linearGradient></defs><rect width="120" height="120" rx="30" fill="url(#aeroPdfBg)"/><path d="M36 22h31l19 19v51a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8z" fill="url(#aeroPdfSheet)"/><path d="M67 22v19h19" fill="rgba(255,255,255,0.68)"/><rect x="38" y="62" width="44" height="20" rx="6" fill="#0d0d12"/><text x="60" y="76" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="12" letter-spacing="0.6" fill="#ffffff">PDF</text></svg>',
    merge: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/></svg>',
    docPlus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>'
  };

  function makeIconBtn(html, title, cls = 'pdf-icon-btn') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = html;
    return b;
  }

  function buildLocalPdfSlider(options, initialIndex, onChoose, label) {
    const row = document.createElement('div');
    row.className = 'jam-selecteur pdf-theme-sel';
    row.setAttribute('role', 'tablist');
    if (label) row.setAttribute('aria-label', label);
    const lens = document.createElement('span');
    lens.className = 'jam-selecteur__lentille';
    lens.setAttribute('aria-hidden', 'true');
    row.appendChild(lens);
    options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jam-selecteur__choix';
      btn.dataset.val = opt.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(i === initialIndex));
      btn.textContent = opt.label;
      row.appendChild(btn);
    });
    let ctrl = null;
    if (typeof mountJamalSelector === 'function') {
      ctrl = mountJamalSelector(row, initialIndex, onChoose);
    } else {
      row.querySelectorAll('.jam-selecteur__choix').forEach((btn, i) => {
        btn.addEventListener('click', () => {
          row.querySelectorAll('.jam-selecteur__choix').forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
          onChoose(i);
        });
      });
    }
    return { row, ctrl };
  }

  function destroySliderCtrl(ctrl) {
    if (!ctrl) return;
    if (typeof ctrl.detruire === 'function') ctrl.detruire();
    else if (typeof ctrl.destroy === 'function') ctrl.destroy();
  }

  function mountPdfSurface(container, tab) {
    const bridge = getPdfBridge();
    const ac = new AbortController();
    const opts = { signal: ac.signal };

    // Document & Reader State
    let pdfjsLib = null;
    let pdfDoc = null;
    let currentFilePath = '';
    let currentFileName = '';
    let currentFileSize = 0;
    let currentRawBytes = null;
    let pageCount = 0;
    let currentPage = 1;
    let zoomMode = 'fit-width';
    let scale = 1.0;
    let rotation = 0;
    let spreadMode = false;
    let readingTheme = 'original';
    let railOpen = false;
    let railTab = 'pages';
    let searchOpen = false;
    let searchQuery = '';
    let searchMatches = [];
    let searchActiveIdx = -1;
    let renderToken = 0;
    let disposed = false;

    // Minimalist Studio Edit State
    let editMode = false;
    let activeTool = 'select'; // select | text | highlight | draw | shape | signature | image
    let activeShape = 'rect'; // rect | ellipse | arrow | line | redact
    let toolColor = '#000000';
    let toolHighlightColor = '#facc15';
    let toolStrokeWidth = 2.5;
    let toolFontSize = 16;
    let toolBold = false;
    let annotationsByPage = {}; // { [pageNum]: Array<Annotation> }
    let selectedAnnot = null; // { pageNum, id }
    let pendingSignatureDataUrl = null;
    let watermark = { text: '', opacity: 0.16, size: 54, color: '#6b7280' };
    let pageNumbers = { enabled: false, position: 'bottom-center', format: 'n-of-total' };
    let metadata = { title: '', author: '', subject: '' };
    let metadataDirty = false;
    let isDirty = false;
    let toolsPopoverOpen = false;
    let undoStack = [];
    let redoStack = [];
    let activeModalCleanup = null;
    let dragThumbFrom = null;
    let activeThumbDragCleanup = null;
    let suppressThumbClickUntil = 0;

    const basePageSizes = new Map();
    const pageEls = new Map(); // pageNum -> { wrapper, canvasWrap, canvas, textLayer, hlLayer, editLayer, overlaySvg, watermarkEl, pnEl, viewport, renderTask, renderedKey }
    const thumbEls = new Map();
    const pageTextCache = new Map();
    let pageObserver = null;
    let thumbObserver = null;
    let scrollTrackRaf = 0;
    let programmaticScrollUntil = 0;
    let dragCounter = 0;

    // =============================================
    // DOM SKELETON
    // =============================================
    const shell = document.createElement('div');
    shell.className = 'aero-pdf-shell';
    shell.dataset.readingTheme = readingTheme;
    shell.tabIndex = -1;
    shell.setAttribute('aria-label', 'Lecteur PDF Aero');

    const stage = document.createElement('div');
    stage.className = 'pdf-stage hidden';
    const pagesWrap = document.createElement('div');
    pagesWrap.className = 'pdf-pages-wrap';
    stage.appendChild(pagesWrap);

    // Floating liquid-glass top bar
    const topbar = document.createElement('header');
    topbar.className = 'pdf-topbar hidden';

    const topLeft = document.createElement('div');
    topLeft.className = 'pdf-topbar-group';
    const railBtn = makeIconBtn(ICONS.rail, 'Sommaire et miniatures');
    const titleWrap = document.createElement('span');
    titleWrap.className = 'pdf-doc-title-wrap';
    const titleEl = document.createElement('span');
    titleEl.className = 'pdf-doc-title';
    titleEl.textContent = 'Lecteur PDF';
    const dirtyDot = document.createElement('span');
    dirtyDot.className = 'pdf-dirty-dot hidden';
    dirtyDot.title = 'Modifications non enregistrées';
    titleWrap.append(titleEl, dirtyDot);

    const pagePill = document.createElement('div');
    pagePill.className = 'pdf-page-pill';
    const pageInput = document.createElement('input');
    pageInput.type = 'text';
    pageInput.inputMode = 'numeric';
    pageInput.className = 'pdf-page-input';
    pageInput.value = '1';
    pageInput.setAttribute('aria-label', 'Numéro de page');
    const pageTotalEl = document.createElement('span');
    pageTotalEl.className = 'pdf-page-total';
    pageTotalEl.textContent = '/ 1';
    pagePill.append(pageInput, pageTotalEl);
    topLeft.append(railBtn, titleWrap, pagePill);

    // Reading mode right controls (minimal!)
    const readControls = document.createElement('div');
    readControls.className = 'pdf-topbar-group pdf-topbar-right';
    const editToggleBtn = document.createElement('button');
    editToggleBtn.type = 'button';
    editToggleBtn.className = 'pdf-edit-toggle-btn';
    editToggleBtn.title = 'Modifier ce PDF (Ctrl+E)';
    editToggleBtn.innerHTML = `${ICONS.edit}<span>Modifier</span>`;
    const themeOptions = [
      { id: 'original', label: 'Clair' },
      { id: 'sepia', label: 'Sépia' },
      { id: 'oled', label: 'OLED' }
    ];
    const themeSlider = buildLocalPdfSlider(themeOptions, 0, idx => {
      readingTheme = themeOptions[idx]?.id || 'original';
      shell.dataset.readingTheme = readingTheme;
    }, 'Thème de lecture PDF');
    const searchToggleBtn = makeIconBtn(ICONS.search, 'Rechercher (Ctrl+F)');
    const downloadBtn = makeIconBtn(ICONS.download, 'Télécharger le PDF');
    downloadBtn.dataset.pdfAction = 'download';
    const printBtn = makeIconBtn(ICONS.print, 'Imprimer (Ctrl+P)');
    readControls.append(editToggleBtn, themeSlider.row, searchToggleBtn, downloadBtn, printBtn);

    // Edit mode right controls (clean, minimal!)
    const editControls = document.createElement('div');
    editControls.className = 'pdf-topbar-group pdf-topbar-right hidden';
    const undoBtn = makeIconBtn(ICONS.undo, 'Annuler (Ctrl+Z)');
    const redoBtn = makeIconBtn(ICONS.redo, 'Rétablir (Ctrl+Y)');
    const saveAsBtn = makeIconBtn(ICONS.saveAs, 'Enregistrer sous… (Ctrl+Maj+S)');
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'pdf-save-btn';
    saveBtn.title = 'Enregistrer le PDF (Ctrl+S)';
    saveBtn.textContent = 'Enregistrer';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'pdf-done-btn';
    doneBtn.title = 'Revenir au mode lecture';
    doneBtn.textContent = 'Terminer';
    editControls.append(undoBtn, redoBtn, saveAsBtn, saveBtn, doneBtn);

    topbar.append(topLeft, readControls, editControls);

    // Floating liquid-glass search bar
    const searchbar = document.createElement('div');
    searchbar.className = 'pdf-searchbar hidden';
    searchbar.setAttribute('role', 'search');
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'pdf-search-input';
    searchInput.placeholder = 'Rechercher dans le document…';
    searchInput.setAttribute('aria-label', 'Rechercher dans le PDF');
    const searchCount = document.createElement('span');
    searchCount.className = 'pdf-search-count';
    searchCount.textContent = '0 / 0';
    const searchPrevBtn = makeIconBtn(ICONS.up, 'Occurrence précédente', 'pdf-icon-btn pdf-icon-btn--sm');
    const searchNextBtn = makeIconBtn(ICONS.down, 'Occurrence suivante', 'pdf-icon-btn pdf-icon-btn--sm');
    const searchCloseBtn = makeIconBtn(ICONS.close, 'Fermer la recherche (Échap)', 'pdf-icon-btn pdf-icon-btn--sm');
    searchbar.append(searchInput, searchCount, searchPrevBtn, searchNextBtn, searchCloseBtn);

    // Collapsible floating liquid-glass left rail (Pages & Sommaire + Page Organizer in Edit Mode)
    const rail = document.createElement('aside');
    rail.className = 'pdf-rail hidden';
    rail.setAttribute('aria-label', 'Navigation du document');
    const railHead = document.createElement('div');
    railHead.className = 'pdf-rail-head';
    const railTabOptions = [
      { id: 'pages', label: 'Pages' },
      { id: 'outline', label: 'Sommaire' }
    ];
    const railSlider = buildLocalPdfSlider(railTabOptions, 0, idx => {
      railTab = railTabOptions[idx]?.id || 'pages';
      railThumbs.classList.toggle('hidden', railTab !== 'pages');
      railOutline.classList.toggle('hidden', railTab !== 'outline');
    }, 'Affichage du panneau');
    railHead.appendChild(railSlider.row);
    const railThumbs = document.createElement('div');
    railThumbs.className = 'pdf-rail-thumbs';
    const railOutline = document.createElement('div');
    railOutline.className = 'pdf-rail-outline hidden';
    const railFooter = document.createElement('div');
    railFooter.className = 'pdf-rail-footer hidden';
    const addBlankPageBtn = document.createElement('button');
    addBlankPageBtn.type = 'button';
    addBlankPageBtn.className = 'pdf-rail-foot-btn';
    addBlankPageBtn.textContent = '+ Page';
    const mergeRailBtn = document.createElement('button');
    mergeRailBtn.type = 'button';
    mergeRailBtn.className = 'pdf-rail-foot-btn';
    mergeRailBtn.textContent = '+ Fusionner';
    railFooter.append(addBlankPageBtn, mergeRailBtn);
    rail.append(railHead, railThumbs, railOutline, railFooter);

    // Reading mode floating bottom dock
    const bottomDock = document.createElement('div');
    bottomDock.className = 'pdf-bottom-dock hidden';
    const prevPageBtn = makeIconBtn(ICONS.prev, 'Page précédente');
    const nextPageBtn = makeIconBtn(ICONS.next, 'Page suivante');
    const dockSep1 = document.createElement('span');
    dockSep1.className = 'pdf-dock-sep';
    const zoomOutBtn = makeIconBtn(ICONS.minus, 'Zoom arrière (Ctrl+-)');
    const zoomResetBtn = document.createElement('button');
    zoomResetBtn.type = 'button';
    zoomResetBtn.className = 'pdf-zoom-btn';
    zoomResetBtn.setAttribute('aria-label', 'Changer le mode de zoom');
    zoomResetBtn.textContent = '100%';
    const zoomInBtn = makeIconBtn(ICONS.plus, 'Zoom avant (Ctrl++)');
    const dockSep2 = document.createElement('span');
    dockSep2.className = 'pdf-dock-sep';
    const rotateBtn = makeIconBtn(ICONS.rotate, 'Pivoter de 90°');
    const spreadBtn = makeIconBtn(ICONS.spread, 'Affichage double page');
    bottomDock.append(prevPageBtn, nextPageBtn, dockSep1, zoomOutBtn, zoomResetBtn, zoomInBtn, dockSep2, rotateBtn, spreadBtn);

    // Edit mode floating Studio Dock + contextual micro-pill + Tools popover
    const toolOptsPill = document.createElement('div');
    toolOptsPill.className = 'pdf-tool-opts hidden';

    const toolsPopover = document.createElement('div');
    toolsPopover.className = 'pdf-tools-popover hidden';
    toolsPopover.setAttribute('role', 'menu');

    const studioDock = document.createElement('div');
    studioDock.className = 'pdf-studio-dock hidden';
    const toolDefs = [
      { id: 'select', icon: ICONS.select, title: 'Sélectionner / Déplacer' },
      { id: 'text', icon: ICONS.text, title: 'Ajouter du texte' },
      { id: 'highlight', icon: ICONS.highlight, title: 'Surligner' },
      { id: 'draw', icon: ICONS.draw, title: 'Dessiner' },
      { id: 'shape', icon: ICONS.shape, title: 'Formes & masque' },
      { id: 'signature', icon: ICONS.signature, title: 'Signature' },
      { id: 'image', icon: ICONS.image, title: 'Insérer une image' },
      { id: 'tools', icon: ICONS.tools, title: 'Outils PDF' }
    ];
    const toolButtons = new Map();
    toolDefs.forEach(def => {
      if (def.id === 'tools') {
        const sep = document.createElement('span');
        sep.className = 'pdf-dock-sep';
        studioDock.appendChild(sep);
      }
      const btn = makeIconBtn(def.icon, def.title, 'pdf-icon-btn pdf-tool-btn');
      btn.dataset.tool = def.id;
      studioDock.appendChild(btn);
      toolButtons.set(def.id, btn);
    });

    // Empty / Landing state (Serious Jamal × Aero studio workspace)
    const emptyState = document.createElement('div');
    emptyState.className = 'pdf-empty';

    const emptyInner = document.createElement('div');
    emptyInner.className = 'pdf-empty-inner';

    const homeHeader = document.createElement('header');
    homeHeader.className = 'pdf-home-header';

    const homeHeading = document.createElement('div');
    homeHeading.className = 'pdf-home-heading';

    const homeMark = document.createElement('div');
    homeMark.className = 'pdf-home-mark';
    homeMark.setAttribute('aria-hidden', 'true');
    homeMark.innerHTML = '<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9 3h12.5L28 9.5V31a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="#f5f5f7"/><path d="M21.5 3v6.5H28" fill="#d9d9df"/><rect x="10.5" y="14" width="14" height="1.8" rx="0.9" fill="#0d0d10" opacity="0.22"/><rect x="10.5" y="18" width="10.5" height="1.8" rx="0.9" fill="#0d0d10" opacity="0.14"/><rect x="10.5" y="23" width="15" height="6.5" rx="2" fill="#c9362b"/><text x="18" y="27.9" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="4.8" letter-spacing="0.4" fill="#ffffff">PDF</text></svg>';

    const homeTitles = document.createElement('div');
    homeTitles.className = 'pdf-home-titles';
    const emptyTitle = document.createElement('h1');
    emptyTitle.className = 'pdf-empty-title';
    emptyTitle.textContent = 'Lecteur PDF';
    const emptySub = document.createElement('p');
    emptySub.className = 'pdf-empty-sub';
    emptySub.textContent = 'Lecture, annotation et édition de documents';
    homeTitles.append(emptyTitle, emptySub);
    homeHeading.append(homeMark, homeTitles);

    const makeToolbarBtn = (cls, iconHtml, labelTxt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cls;
      const ic = document.createElement('span');
      ic.className = 'pdf-btn-icon';
      ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = iconHtml;
      const lbl = document.createElement('span');
      lbl.textContent = labelTxt;
      btn.append(ic, lbl);
      return btn;
    };

    const homeToolbar = document.createElement('div');
    homeToolbar.className = 'pdf-home-toolbar';
    const emptyCta = makeToolbarBtn('pdf-primary-btn pdf-home-btn', ICONS.open, 'Ouvrir un PDF');
    const emptyBlankBtn = makeToolbarBtn('pdf-secondary-btn pdf-home-btn', ICONS.docPlus, 'Nouveau');
    const emptyMergeBtn = makeToolbarBtn('pdf-secondary-btn pdf-home-btn', ICONS.merge, 'Fusionner');
    homeToolbar.append(emptyCta, emptyBlankBtn, emptyMergeBtn);

    homeHeader.append(homeHeading, homeToolbar);

    const recentsSection = document.createElement('section');
    recentsSection.className = 'pdf-recents hidden';
    recentsSection.setAttribute('aria-label', 'Documents récents');
    const recentsHead = document.createElement('div');
    recentsHead.className = 'pdf-recents-head';
    const recentsTitleWrap = document.createElement('div');
    recentsTitleWrap.className = 'pdf-recents-title-wrap';
    const recentsLabel = document.createElement('span');
    recentsLabel.className = 'pdf-recents-label';
    recentsLabel.textContent = 'Documents récents';
    const recentsCount = document.createElement('span');
    recentsCount.className = 'pdf-recents-count';
    recentsCount.textContent = '0';
    recentsTitleWrap.append(recentsLabel, recentsCount);
    const recentsClearBtn = document.createElement('button');
    recentsClearBtn.type = 'button';
    recentsClearBtn.className = 'pdf-recents-clear hidden';
    recentsClearBtn.textContent = 'Tout effacer';
    recentsClearBtn.addEventListener('click', () => {
      savePdfRecents([]);
      renderRecents();
    });
    recentsHead.append(recentsTitleWrap, recentsClearBtn);
    const recentsList = document.createElement('div');
    recentsList.className = 'pdf-recents-grid';
    recentsSection.append(recentsHead, recentsList);

    const dropzone = document.createElement('div');
    dropzone.className = 'pdf-dropzone';
    dropzone.setAttribute('role', 'button');
    dropzone.tabIndex = 0;
    const dropzoneIcon = document.createElement('span');
    dropzoneIcon.className = 'pdf-dropzone-icon';
    dropzoneIcon.setAttribute('aria-hidden', 'true');
    dropzoneIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6"/><polyline points="9 15 12 12 15 15"/></svg>';
    const dropzoneText = document.createElement('div');
    dropzoneText.className = 'pdf-dropzone-text';
    const dropzoneTitle = document.createElement('span');
    dropzoneTitle.className = 'pdf-dropzone-title';
    dropzoneTitle.textContent = 'Déposez un fichier PDF ici';
    const dropzoneHint = document.createElement('span');
    dropzoneHint.className = 'pdf-dropzone-hint';
    dropzoneHint.textContent = 'ou cliquez pour parcourir vos fichiers';
    dropzoneText.append(dropzoneTitle, dropzoneHint);
    const dropzoneKbd = document.createElement('kbd');
    dropzoneKbd.className = 'pdf-kbd';
    dropzoneKbd.textContent = 'Ctrl+O';
    dropzone.append(dropzoneIcon, dropzoneText, dropzoneKbd);

    emptyInner.append(homeHeader, recentsSection, dropzone);
    emptyState.append(emptyInner);

    // Drag & Drop veil
    const dropVeil = document.createElement('div');
    dropVeil.className = 'pdf-drop-veil hidden';
    const dropVeilInner = document.createElement('div');
    dropVeilInner.className = 'pdf-drop-veil-inner';
    dropVeilInner.textContent = 'Déposez le fichier PDF pour l’ouvrir';
    dropVeil.appendChild(dropVeilInner);

    // Modal slot & right-click context menu
    const modalLayer = document.createElement('div');
    modalLayer.className = 'pdf-modal-backdrop hidden';

    const ctxMenu = document.createElement('div');
    ctxMenu.className = 'pdf-ctx-menu hidden';
    ctxMenu.setAttribute('role', 'menu');

    shell.append(stage, topbar, searchbar, rail, bottomDock, toolOptsPill, toolsPopover, studioDock, emptyState, dropVeil, modalLayer, ctxMenu);
    container.replaceChildren(shell);

    // =============================================
    // UNDO / REDO & DIRTY STATE
    // =============================================
    function setDirty(flag) {
      isDirty = Boolean(flag);
      dirtyDot.classList.toggle('hidden', !isDirty);
      saveBtn.classList.toggle('is-dirty', isDirty);
      undoBtn.disabled = undoStack.length === 0;
      redoBtn.disabled = redoStack.length === 0;
    }

    function snapshotState(includeBytes = false) {
      return {
        annotationsByPage: cloneAnnotationsMap(annotationsByPage),
        watermark: { ...watermark },
        pageNumbers: { ...pageNumbers },
        metadata: { ...metadata },
        rawBytes: includeBytes && currentRawBytes ? currentRawBytes.slice() : null
      };
    }

    function pushUndo(includeBytes = false) {
      undoStack.push(snapshotState(includeBytes));
      if (undoStack.length > PDF_MAX_UNDO) undoStack.shift();
      redoStack = [];
      setDirty(true);
    }

    async function applySnapshot(snap) {
      if (!snap) return;
      annotationsByPage = cloneAnnotationsMap(snap.annotationsByPage);
      watermark = { ...snap.watermark };
      pageNumbers = { ...snap.pageNumbers };
      metadata = { ...snap.metadata };
      selectedAnnot = null;
      if (snap.rawBytes) {
        await loadBytes(snap.rawBytes, currentFileName, currentFilePath, snap.rawBytes.byteLength, { preserveEdit: true });
      } else {
        for (const pn of pageEls.keys()) renderAnnotationsForPage(pn);
        renderAllOverlaysMeta();
      }
      renderToolOptions();
      setDirty(undoStack.length > 0 || hasPendingEdits());
    }

    function hasPendingEdits() {
      const hasAnns = Object.values(annotationsByPage).some(list => Array.isArray(list) && list.length > 0);
      return hasAnns || Boolean(watermark.text.trim()) || Boolean(pageNumbers.enabled) || metadataDirty;
    }

    async function undo() {
      if (!undoStack.length) return;
      const prev = undoStack.pop();
      redoStack.push(snapshotState(Boolean(prev.rawBytes)));
      await applySnapshot(prev);
    }

    async function redo() {
      if (!redoStack.length) return;
      const next = redoStack.pop();
      undoStack.push(snapshotState(Boolean(next.rawBytes)));
      await applySnapshot(next);
    }

    // =============================================
    // RECENTS UI
    // =============================================
    const recentThumbAttempted = new Set();

    function encodeCanvasToThumb(src) {
      try {
        if (!src || !src.width || !src.height) return '';
        const attempts = [
          { maxW: 360, quality: 0.80 },
          { maxW: 260, quality: 0.65 }
        ];
        for (const { maxW, quality } of attempts) {
          const targetW = Math.min(maxW, src.width);
          const targetH = Math.max(1, Math.round(src.height * (targetW / src.width)));
          const off = document.createElement('canvas');
          off.width = targetW;
          off.height = targetH;
          const ctx = off.getContext('2d');
          if (!ctx) return '';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(src, 0, 0, targetW, targetH);
          const url = off.toDataURL('image/jpeg', quality);
          if (isValidThumb(url)) return url;
        }
        return '';
      } catch {
        return '';
      }
    }

    function capturePageOneThumb() {
      return encodeCanvasToThumb(pageEls.get(1)?.canvas);
    }

    async function renderPdfPageOneToThumb(rawBytes) {
      let doc = null;
      try {
        if (!rawBytes) return '';
        const lib = await ensurePdfJs();
        if (!lib || disposed) return '';
        const copy = rawBytes instanceof Uint8Array
          ? rawBytes.slice()
          : new Uint8Array(rawBytes).slice();
        doc = await lib.getDocument({ data: copy, disableAutoFetch: true, disableStream: true }).promise;
        if (disposed || !doc.numPages) return '';
        const page = await doc.getPage(1);
        const rot = ((page.rotate || 0) % 360 + 360) % 360;
        const baseVp = page.getViewport({ scale: 1, rotation: rot });
        const targetW = 360;
        const vpScale = baseVp.width > 0 ? targetW / baseVp.width : 1;
        const vp = page.getViewport({ scale: vpScale, rotation: rot });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return '';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        return encodeCanvasToThumb(canvas);
      } catch {
        return '';
      } finally {
        if (doc) {
          try { await doc.destroy(); } catch {}
        }
      }
    }

    async function hydrateMissingRecentThumbs(pending) {
      if (!bridge || !pending.length || disposed) return;
      for (const { item, preview } of pending) {
        if (disposed) return;
        const key = item.path.toLowerCase();
        if (recentThumbAttempted.has(key)) continue;
        recentThumbAttempted.add(key);
        try {
          const res = await bridge.readFile(item.path);
          if (disposed || !res || !res.ok || !res.bytes) continue;
          const thumb = await renderPdfPageOneToThumb(res.bytes);
          if (disposed || !isValidThumb(thumb)) continue;
          updatePdfRecentThumb(item.path, thumb);
          if (preview.isConnected) {
            const sheet = document.createElement('div');
            sheet.className = 'pdf-recent-sheet has-thumb';
            const img = document.createElement('img');
            img.className = 'pdf-recent-thumb-img';
            img.alt = '';
            img.src = thumb;
            sheet.appendChild(img);
            preview.replaceChildren(sheet);
          }
        } catch {}
      }
    }

    function buildFallbackSheet() {
      const sheet = document.createElement('div');
      sheet.className = 'pdf-recent-sheet';
      const fold = document.createElement('span');
      fold.className = 'pdf-sheet-fold';
      const lines = document.createElement('div');
      lines.className = 'pdf-sheet-lines';
      for (let i = 0; i < 5; i++) {
        const ln = document.createElement('span');
        ln.className = `pdf-sheet-line pdf-sheet-line--${i + 1}`;
        lines.appendChild(ln);
      }
      const tag = document.createElement('span');
      tag.className = 'pdf-sheet-tag';
      tag.textContent = 'PDF';
      sheet.append(fold, lines, tag);
      return sheet;
    }

    function renderRecents() {
      const list = loadPdfRecents();
      recentsList.replaceChildren();
      const hasRecents = list.length > 0;
      dropzone.classList.toggle('is-compact', hasRecents);
      if (hasRecents) {
        dropzoneTitle.textContent = 'Déposez un fichier PDF n’importe où dans la fenêtre';
        dropzoneHint.textContent = '';
      } else {
        dropzoneTitle.textContent = 'Déposez un fichier PDF ici';
        dropzoneHint.textContent = 'ou cliquez pour parcourir vos fichiers';
      }
      if (!hasRecents) {
        recentsSection.classList.add('hidden');
        return;
      }
      recentsSection.classList.remove('hidden');
      recentsCount.textContent = String(list.length);
      recentsClearBtn.classList.toggle('hidden', list.length < 2);
      const pendingThumbs = [];
      for (const item of list) {
        const card = document.createElement('article');
        card.className = 'pdf-recent-card';

        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'pdf-recent-open';
        mainBtn.title = item.path;

        const preview = document.createElement('div');
        preview.className = 'pdf-recent-preview';
        if (item.thumb) {
          const sheet = document.createElement('div');
          sheet.className = 'pdf-recent-sheet has-thumb';
          const img = document.createElement('img');
          img.className = 'pdf-recent-thumb-img';
          img.alt = '';
          img.src = item.thumb;
          sheet.appendChild(img);
          preview.appendChild(sheet);
        } else {
          preview.appendChild(buildFallbackSheet());
          pendingThumbs.push({ item, preview });
        }

        const info = document.createElement('div');
        info.className = 'pdf-recent-info';
        const nameEl = document.createElement('span');
        nameEl.className = 'pdf-recent-name';
        nameEl.textContent = item.name;

        const metaEl = document.createElement('span');
        metaEl.className = 'pdf-recent-meta';
        const metaParts = [];
        if (item.pages > 0) metaParts.push(`${item.pages} p.`);
        if (item.size > 0) metaParts.push(formatBytes(item.size));
        metaEl.textContent = metaParts.join(' · ') || 'Document PDF';

        const folderEl = document.createElement('span');
        folderEl.className = 'pdf-recent-folder';
        folderEl.textContent = getParentFolderLabel(item.path) || shortenPdfPath(item.path);

        info.append(nameEl, metaEl, folderEl);
        mainBtn.append(preview, info);
        mainBtn.addEventListener('click', () => openFromPath(item.path));

        const rmBtn = makeIconBtn(ICONS.close, 'Retirer des récents', 'pdf-recent-rm');
        rmBtn.addEventListener('click', e => {
          e.stopPropagation();
          removePdfRecent(item.path);
          renderRecents();
        });
        card.append(mainBtn, rmBtn);
        recentsList.appendChild(card);
      }
      if (pendingThumbs.length) hydrateMissingRecentThumbs(pendingThumbs);
    }

    // =============================================
    // MODALS (Signature, Extract, Watermark, Page Numbers, Metadata)
    // =============================================
    function closeModal() {
      if (activeModalCleanup) {
        try { activeModalCleanup(); } catch {}
        activeModalCleanup = null;
      }
      modalLayer.classList.add('hidden');
      modalLayer.replaceChildren();
    }

    function openModal(title, buildBody, { wide = false } = {}) {
      closeModal();
      const card = document.createElement('div');
      card.className = `pdf-modal${wide ? ' is-wide' : ''}`;
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      const head = document.createElement('div');
      head.className = 'pdf-modal-head';
      const hTitle = document.createElement('h2');
      hTitle.className = 'pdf-modal-title';
      hTitle.textContent = title;
      const closeBtn = makeIconBtn(ICONS.close, 'Fermer', 'pdf-icon-btn pdf-icon-btn--sm');
      closeBtn.addEventListener('click', closeModal);
      head.append(hTitle, closeBtn);
      const body = document.createElement('div');
      body.className = 'pdf-modal-body';
      card.append(head, body);
      modalLayer.replaceChildren(card);
      modalLayer.classList.remove('hidden');

      const onBackdrop = e => { if (e.target === modalLayer) closeModal(); };
      const onEsc = e => { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } };
      modalLayer.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onEsc, true);
      const modalCleanups = [];
      const onCleanup = fn => { if (typeof fn === 'function') modalCleanups.push(fn); };
      activeModalCleanup = () => {
        modalLayer.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onEsc, true);
        while (modalCleanups.length) {
          try { modalCleanups.pop()(); } catch {}
        }
      };
      buildBody(body, onCleanup);
    }

    function openSignatureModal() {
      openModal('Signature', (body, onCleanup) => {
        let mode = 'draw';
        const tabs = buildLocalPdfSlider([
          { id: 'draw', label: 'Dessiner' },
          { id: 'type', label: 'Taper' }
        ], 0, idx => {
          mode = idx === 0 ? 'draw' : 'type';
          drawWrap.classList.toggle('hidden', mode !== 'draw');
          typeWrap.classList.toggle('hidden', mode !== 'type');
        }, 'Mode de signature');
        onCleanup(() => destroySliderCtrl(tabs.ctrl));
        body.appendChild(tabs.row);

        // Draw pad
        const drawWrap = document.createElement('div');
        drawWrap.className = 'pdf-sig-draw-wrap';
        const sigCanvas = document.createElement('canvas');
        sigCanvas.className = 'pdf-sig-canvas';
        sigCanvas.width = 920;
        sigCanvas.height = 300;
        const sctx = sigCanvas.getContext('2d');
        sctx.lineWidth = 5;
        sctx.lineCap = 'round';
        sctx.lineJoin = 'round';
        sctx.strokeStyle = '#000000';
        let drawing = false;
        let hasStroke = false;
        const pt = e => {
          const r = sigCanvas.getBoundingClientRect();
          return { x: (e.clientX - r.left) * (sigCanvas.width / r.width), y: (e.clientY - r.top) * (sigCanvas.height / r.height) };
        };
        sigCanvas.addEventListener('pointerdown', e => {
          drawing = true;
          hasStroke = true;
          sigCanvas.setPointerCapture(e.pointerId);
          const p = pt(e);
          sctx.beginPath();
          sctx.moveTo(p.x, p.y);
        });
        sigCanvas.addEventListener('pointermove', e => {
          if (!drawing) return;
          const p = pt(e);
          sctx.lineTo(p.x, p.y);
          sctx.stroke();
        });
        sigCanvas.addEventListener('pointerup', () => { drawing = false; });
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'pdf-secondary-btn';
        clearBtn.textContent = 'Effacer';
        clearBtn.addEventListener('click', () => { sctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height); hasStroke = false; });
        drawWrap.append(sigCanvas, clearBtn);

        // Type pad
        const typeWrap = document.createElement('div');
        typeWrap.className = 'pdf-sig-type-wrap hidden';
        const typeInput = document.createElement('input');
        typeInput.type = 'text';
        typeInput.className = 'pdf-modal-input pdf-sig-type-input';
        typeInput.placeholder = 'Votre nom ou signature…';
        typeWrap.appendChild(typeInput);

        body.append(drawWrap, typeWrap);

        // Saved signatures
        const saved = loadSavedSignatures();
        if (saved.length) {
          const svLabel = document.createElement('div');
          svLabel.className = 'pdf-modal-sub';
          svLabel.textContent = 'Signatures enregistrées';
          const svGrid = document.createElement('div');
          svGrid.className = 'pdf-sig-saved-grid';
          saved.forEach((sig, i) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'pdf-sig-saved-tile';
            const img = document.createElement('img');
            img.src = sig.dataUrl;
            img.alt = 'Signature';
            tile.appendChild(img);
            tile.addEventListener('click', () => {
              pendingSignatureDataUrl = sig.dataUrl;
              setActiveTool('signature');
              closeModal();
              pdfToast('Cliquez sur une page pour placer la signature');
            });
            const rm = document.createElement('span');
            rm.className = 'pdf-sig-saved-rm';
            rm.textContent = '×';
            rm.addEventListener('click', e => {
              e.stopPropagation();
              const next = loadSavedSignatures().filter(s => s && s.dataUrl !== sig.dataUrl);
              saveSavedSignatures(next);
              tile.remove();
            });
            tile.appendChild(rm);
            svGrid.appendChild(tile);
          });
          body.append(svLabel, svGrid);
        }

        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pdf-secondary-btn';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', closeModal);
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        applyBtn.textContent = 'Utiliser';
        applyBtn.addEventListener('click', () => {
          let dataUrl = '';
          if (mode === 'draw') {
            if (!hasStroke) { pdfToast('Dessinez d’abord votre signature', 'error'); return; }
            dataUrl = sigCanvas.toDataURL('image/png');
          } else {
            const val = typeInput.value.trim();
            if (!val) { pdfToast('Saisissez votre signature', 'error'); return; }
            const tc = document.createElement('canvas');
            tc.width = 760;
            tc.height = 200;
            const tctx = tc.getContext('2d');
            tctx.fillStyle = '#000000';
            tctx.font = 'italic 76px Georgia, "Times New Roman", serif';
            tctx.textBaseline = 'middle';
            tctx.fillText(val, 24, 104);
            dataUrl = tc.toDataURL('image/png');
          }
          const next = [{ dataUrl, createdAt: Date.now() }, ...loadSavedSignatures().filter(s => s.dataUrl !== dataUrl)];
          saveSavedSignatures(next);
          pendingSignatureDataUrl = dataUrl;
          setActiveTool('signature');
          closeModal();
          pdfToast('Cliquez sur une page pour placer la signature');
        });
        actions.append(cancelBtn, applyBtn);
        body.appendChild(actions);
      }, { wide: true });
    }

    function openExtractModal() {
      openModal('Extraire des pages', body => {
        const sub = document.createElement('p');
        sub.className = 'pdf-modal-sub';
        sub.textContent = `Saisissez les pages à extraire (1 à ${pageCount}), par ex. « 1-2, 4 ».`;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'pdf-modal-input';
        input.placeholder = `1-${pageCount}`;
        input.value = String(currentPage);
        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pdf-secondary-btn';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', closeModal);
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        okBtn.textContent = 'Exporter…';
        okBtn.addEventListener('click', async () => {
          const ed = window.AeroPdfEditor;
          if (!ed || !bridge || !currentRawBytes) return;
          const pages = ed.parsePageRange(input.value, pageCount);
          if (!pages.length) { pdfToast('Plage de pages invalide', 'error'); return; }
          try {
            const compiled = await ed.compileEditedPdf(currentRawBytes, { annotationsByPage, watermark, pageNumbers, metadata });
            const extracted = await ed.extractPdfPages(compiled, pages);
            const base = currentFileName.replace(/\.pdf$/i, '') || 'document';
            const res = await bridge.saveFile({ bytes: extracted, defaultName: `${base}-extrait.pdf`, saveAs: true });
            if (res?.ok) {
              closeModal();
              pdfToast(`${pages.length} page${pages.length > 1 ? 's' : ''} extraite${pages.length > 1 ? 's' : ''}`);
            }
          } catch {
            pdfToast('Impossible d’extraire les pages', 'error');
          }
        });
        actions.append(cancelBtn, okBtn);
        body.append(sub, input, actions);
        input.focus();
        input.select();
      });
    }

    function openWatermarkModal() {
      openModal('Filigrane', body => {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'pdf-modal-input';
        input.placeholder = 'Ex. CONFIDENTIEL, BROUILLON… (vide pour retirer)';
        input.value = watermark.text || '';

        const opRow = document.createElement('label');
        opRow.className = 'pdf-modal-row';
        const opLbl = document.createElement('span');
        opLbl.textContent = 'Opacité';
        const opRange = document.createElement('input');
        opRange.type = 'range';
        opRange.min = '0.06';
        opRange.max = '0.6';
        opRange.step = '0.02';
        opRange.value = String(watermark.opacity ?? 0.16);
        opRow.append(opLbl, opRange);

        const sizeRow = document.createElement('label');
        sizeRow.className = 'pdf-modal-row';
        const sizeLbl = document.createElement('span');
        sizeLbl.textContent = 'Taille';
        const sizeRange = document.createElement('input');
        sizeRange.type = 'range';
        sizeRange.min = '24';
        sizeRange.max = '110';
        sizeRange.step = '2';
        sizeRange.value = String(watermark.size ?? 54);
        sizeRow.append(sizeLbl, sizeRange);

        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'pdf-secondary-btn';
        clearBtn.textContent = 'Retirer';
        clearBtn.addEventListener('click', () => {
          pushUndo();
          watermark = { ...watermark, text: '' };
          renderAllOverlaysMeta();
          closeModal();
        });
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        okBtn.textContent = 'Appliquer';
        okBtn.addEventListener('click', () => {
          pushUndo();
          watermark = {
            ...watermark,
            text: input.value.trim(),
            opacity: parseFloat(opRange.value) || 0.16,
            size: parseFloat(sizeRange.value) || 54
          };
          renderAllOverlaysMeta();
          closeModal();
        });
        actions.append(clearBtn, okBtn);
        body.append(input, opRow, sizeRow, actions);
        input.focus();
      });
    }

    function openPageNumbersModal() {
      openModal('Numéros de page', (body, onCleanup) => {
        const enableRow = document.createElement('label');
        enableRow.className = 'pdf-modal-check';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(pageNumbers.enabled);
        const cbLbl = document.createElement('span');
        cbLbl.textContent = 'Afficher les numéros sur chaque page';
        enableRow.append(cb, cbLbl);

        let pos = pageNumbers.position || 'bottom-center';
        const posSlider = buildLocalPdfSlider([
          { id: 'bottom-center', label: 'Bas centre' },
          { id: 'bottom-right', label: 'Bas droite' },
          { id: 'top-right', label: 'Haut droite' }
        ], ['bottom-center', 'bottom-right', 'top-right'].indexOf(pos), i => {
          pos = ['bottom-center', 'bottom-right', 'top-right'][i];
        }, 'Position');
        onCleanup(() => destroySliderCtrl(posSlider.ctrl));

        let fmt = pageNumbers.format || 'n-of-total';
        const fmtSlider = buildLocalPdfSlider([
          { id: 'n-of-total', label: '1 / N' },
          { id: 'n', label: '1' }
        ], fmt === 'n' ? 1 : 0, i => {
          fmt = i === 1 ? 'n' : 'n-of-total';
        }, 'Format');
        onCleanup(() => destroySliderCtrl(fmtSlider.ctrl));

        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pdf-secondary-btn';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', closeModal);
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        okBtn.textContent = 'Appliquer';
        okBtn.addEventListener('click', () => {
          pushUndo();
          pageNumbers = { enabled: cb.checked, position: pos, format: fmt };
          renderAllOverlaysMeta();
          closeModal();
        });
        actions.append(cancelBtn, okBtn);
        body.append(enableRow, posSlider.row, fmtSlider.row, actions);
      });
    }

    function closePdfContextMenu() {
      ctxMenu.classList.add('hidden');
      ctxMenu.replaceChildren();
    }

    function showPdfContextMenu(clientX, clientY, items) {
      if (!Array.isArray(items) || !items.length) return;
      setToolsPopoverOpen(false);
      ctxMenu.replaceChildren();
      for (const it of items) {
        if (it.divider) {
          const d = document.createElement('div');
          d.className = 'pdf-pop-divider';
          ctxMenu.appendChild(d);
          continue;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pdf-pop-item${it.danger ? ' pdf-pop-item--danger' : ''}`;
        b.setAttribute('role', 'menuitem');
        b.disabled = Boolean(it.disabled);
        b.textContent = it.label;
        b.addEventListener('click', e => {
          e.stopPropagation();
          closePdfContextMenu();
          if (typeof it.fn === 'function') it.fn();
        });
        ctxMenu.appendChild(b);
      }
      ctxMenu.classList.remove('hidden');
      ctxMenu.style.left = '0px';
      ctxMenu.style.top = '0px';
      const mw = ctxMenu.offsetWidth || 220;
      const mh = ctxMenu.offsetHeight || 160;
      let px = clientX;
      let py = clientY;
      if (px + mw > window.innerWidth - 8) px = window.innerWidth - mw - 8;
      if (py + mh > window.innerHeight - 8) py = window.innerHeight - mh - 8;
      if (px < 8) px = 8;
      if (py < 8) py = 8;
      ctxMenu.style.left = `${Math.round(px)}px`;
      ctxMenu.style.top = `${Math.round(py)}px`;
    }

    function openPrintModal() {
      if (!pdfDoc) return;
      openModal('Imprimer', (body, onCleanup) => {
        const destField = document.createElement('label');
        destField.className = 'pdf-modal-field';
        const destLbl = document.createElement('span');
        destLbl.textContent = 'Destination';
        const destSelect = document.createElement('select');
        destSelect.className = 'pdf-modal-select';
        const savePdfOpt = document.createElement('option');
        savePdfOpt.value = '__save_pdf__';
        savePdfOpt.textContent = 'Enregistrer en PDF…';
        destSelect.appendChild(savePdfOpt);
        destField.append(destLbl, destSelect);

        // Fetch printers asynchronously so modal opens INSTANTLY
        if (bridge && typeof bridge.getPrinters === 'function') {
          bridge.getPrinters().then(list => {
            if (!Array.isArray(list) || !list.length || !destSelect.isConnected) return;
            destSelect.replaceChildren();
            let defaultVal = '';
            list.forEach(p => {
              const opt = document.createElement('option');
              opt.value = p.name;
              opt.textContent = p.isDefault ? `${p.displayName} (par défaut)` : p.displayName;
              if (p.isDefault) defaultVal = p.name;
              destSelect.appendChild(opt);
            });
            destSelect.appendChild(savePdfOpt);
            destSelect.value = defaultVal || list[0].name;
          }).catch(() => {});
        }

        // Pages selector
        let pagesMode = 'all';
        const pagesRow = document.createElement('div');
        pagesRow.className = 'pdf-modal-field';
        const pagesLbl = document.createElement('span');
        pagesLbl.textContent = 'Pages';
        const rangeInput = document.createElement('input');
        rangeInput.type = 'text';
        rangeInput.className = 'pdf-modal-input hidden';
        rangeInput.placeholder = `Ex. 1-${pageCount}`;
        rangeInput.value = String(currentPage);
        const pagesSlider = buildLocalPdfSlider([
          { id: 'all', label: 'Toutes' },
          { id: 'current', label: `Page ${currentPage}` },
          { id: 'range', label: 'Plage' }
        ], 0, i => {
          pagesMode = ['all', 'current', 'range'][i];
          rangeInput.classList.toggle('hidden', pagesMode !== 'range');
          if (pagesMode === 'range') rangeInput.focus();
        }, 'Pages à imprimer');
        onCleanup(() => destroySliderCtrl(pagesSlider.ctrl));
        pagesRow.append(pagesLbl, pagesSlider.row, rangeInput);

        // Orientation selector
        let landscape = false;
        const orientRow = document.createElement('div');
        orientRow.className = 'pdf-modal-field';
        const orientLbl = document.createElement('span');
        orientLbl.textContent = 'Orientation';
        const orientSlider = buildLocalPdfSlider([
          { id: 'portrait', label: 'Portrait' },
          { id: 'landscape', label: 'Paysage' }
        ], 0, i => { landscape = i === 1; }, 'Orientation');
        onCleanup(() => destroySliderCtrl(orientSlider.ctrl));
        orientRow.append(orientLbl, orientSlider.row);

        // Color & copies row
        const optsGrid = document.createElement('div');
        optsGrid.className = 'pdf-print-grid';
        let useColor = true;
        const colorSlider = buildLocalPdfSlider([
          { id: 'color', label: 'Couleur' },
          { id: 'bw', label: 'N&B' }
        ], 0, i => { useColor = i === 0; }, 'Couleur');
        onCleanup(() => destroySliderCtrl(colorSlider.ctrl));
        const copiesWrap = document.createElement('label');
        copiesWrap.className = 'pdf-copies-wrap';
        const copiesLbl = document.createElement('span');
        copiesLbl.textContent = 'Copies';
        const copiesInput = document.createElement('input');
        copiesInput.type = 'number';
        copiesInput.min = '1';
        copiesInput.max = '99';
        copiesInput.value = '1';
        copiesInput.className = 'pdf-modal-input pdf-copies-input';
        copiesWrap.append(copiesLbl, copiesInput);
        optsGrid.append(colorSlider.row, copiesWrap);

        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pdf-secondary-btn';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', closeModal);
        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        goBtn.textContent = 'Imprimer';

        let printing = false;
        goBtn.addEventListener('click', async () => {
          if (printing || !bridge || !pdfDoc) return;
          const ed = window.AeroPdfEditor;
          let targetPages = [];
          if (pagesMode === 'all') {
            targetPages = Array.from({ length: pageCount }, (_, i) => i + 1);
          } else if (pagesMode === 'current') {
            targetPages = [currentPage];
          } else {
            targetPages = ed ? ed.parsePageRange(rangeInput.value, pageCount) : [];
          }
          if (!targetPages.length) {
            pdfToast('Plage de pages invalide', 'error');
            return;
          }

          printing = true;
          goBtn.disabled = true;

          try {
            const dest = destSelect.value;
            if (dest === '__save_pdf__') {
              const compiled = hasPendingEdits() ? await compileCurrentBytes() : currentRawBytes.slice();
              const finalBytes = (targetPages.length === pageCount || !ed)
                ? compiled
                : await ed.extractPdfPages(compiled, targetPages);
              const base = currentFileName.replace(/\.pdf$/i, '') || 'document';
              const res = await bridge.saveFile({ bytes: finalBytes, defaultName: `${base}.pdf`, saveAs: true });
              if (res?.ok) { closeModal(); pdfToast('PDF enregistré'); }
              return;
            }

            // Render selected pages cleanly via PDF.js for instant, freeze-free silent print
            let printDoc = pdfDoc;
            let tempDoc = null;
            const renderedPages = [];
            try {
              if (hasPendingEdits() && ed && pdfjsLib) {
                goBtn.textContent = 'Préparation…';
                const compiled = await compileCurrentBytes();
                tempDoc = await pdfjsLib.getDocument({ data: compiled.slice(), isEvalSupported: false, useSystemFonts: true }).promise;
                printDoc = tempDoc;
              }
              for (let i = 0; i < targetPages.length; i++) {
                goBtn.textContent = `Rendu ${i + 1}/${targetPages.length}…`;
                const pn = targetPages[i];
                const pg = await printDoc.getPage(pn);
                const effectiveRot = ((pg.rotate || 0) + rotation) % 360;
                const baseVp = pg.getViewport({ scale: 1, rotation: effectiveRot });
                const printScale = Math.min(2.2, 1650 / Math.max(baseVp.width, baseVp.height));
                const vp = pg.getViewport({ scale: printScale, rotation: effectiveRot });
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.floor(vp.width));
                c.height = Math.max(1, Math.floor(vp.height));
                const ctx = c.getContext('2d', { alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, c.width, c.height);
                await pg.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
                renderedPages.push(c.toDataURL('image/png'));
              }
            } finally {
              if (tempDoc) { try { await tempDoc.destroy(); } catch {} }
            }

            goBtn.textContent = 'Envoi…';
            const copies = Math.max(1, Math.min(99, parseInt(copiesInput.value, 10) || 1));
            const res = await bridge.print({
              deviceName: dest,
              copies,
              color: useColor,
              landscape,
              pages: renderedPages
            });
            if (res?.ok) {
              closeModal();
              pdfToast('Impression lancée');
            } else {
              pdfToast('Impression impossible', 'error');
            }
          } catch (err) {
            console.error('PDF print failed:', err);
            pdfToast('Impression impossible', 'error');
          } finally {
            printing = false;
            goBtn.disabled = false;
            goBtn.textContent = 'Imprimer';
          }
        });

        actions.append(cancelBtn, goBtn);
        body.append(destField, pagesRow, orientRow, optsGrid, actions);
      });
    }

    function openMetadataModal() {
      openModal('Propriétés du PDF', body => {
        const mkField = (label, value) => {
          const wrap = document.createElement('label');
          wrap.className = 'pdf-modal-field';
          const sp = document.createElement('span');
          sp.textContent = label;
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'pdf-modal-input';
          inp.value = value || '';
          wrap.append(sp, inp);
          return { wrap, inp };
        };
        const fTitle = mkField('Titre', metadata.title);
        const fAuthor = mkField('Auteur', metadata.author);
        const fSubject = mkField('Sujet', metadata.subject);
        const actions = document.createElement('div');
        actions.className = 'pdf-modal-actions';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pdf-secondary-btn';
        cancelBtn.textContent = 'Annuler';
        cancelBtn.addEventListener('click', closeModal);
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'pdf-primary-btn pdf-primary-btn--sm';
        okBtn.textContent = 'Enregistrer';
        okBtn.addEventListener('click', () => {
          pushUndo();
          metadata = {
            title: fTitle.inp.value.trim(),
            author: fAuthor.inp.value.trim(),
            subject: fSubject.inp.value.trim()
          };
          metadataDirty = true;
          closeModal();
          pdfToast('Propriétés mises à jour');
        });
        actions.append(cancelBtn, okBtn);
        body.append(fTitle.wrap, fAuthor.wrap, fSubject.wrap, actions);
        fTitle.inp.focus();
      });
    }

    // =============================================
    // TOOLS POPOVER (minimalist menu from Studio Dock)
    // =============================================
    function setToolsPopoverOpen(open) {
      toolsPopoverOpen = Boolean(open && editMode && pdfDoc);
      toolsPopover.classList.toggle('hidden', !toolsPopoverOpen);
      toolButtons.get('tools')?.classList.toggle('is-active', toolsPopoverOpen);
      if (!toolsPopoverOpen) return;
      toolsPopover.replaceChildren();
      const items = [
        { label: 'Insérer une page vierge', fn: () => insertBlankPageAfter(currentPage) },
        { label: 'Fusionner un PDF…', fn: mergeFromDialog },
        { label: 'Extraire des pages…', fn: openExtractModal },
        { divider: true },
        { label: watermark.text ? 'Modifier le filigrane…' : 'Filigrane…', fn: openWatermarkModal },
        { label: pageNumbers.enabled ? 'Numéros de page (actif)…' : 'Numéros de page…', fn: openPageNumbersModal },
        { label: 'Propriétés du PDF…', fn: openMetadataModal }
      ];
      items.forEach(it => {
        if (it.divider) {
          const d = document.createElement('div');
          d.className = 'pdf-pop-divider';
          toolsPopover.appendChild(d);
          return;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pdf-pop-item';
        b.textContent = it.label;
        b.addEventListener('click', () => {
          setToolsPopoverOpen(false);
          it.fn();
        });
        toolsPopover.appendChild(b);
      });
    }

    // =============================================
    // EDIT MODE SWITCH & CONTEXTUAL MICRO-PILL
    // =============================================
    function setActiveTool(tool) {
      activeTool = tool;
      for (const [id, btn] of toolButtons.entries()) {
        if (id === 'tools') continue;
        btn.classList.toggle('is-active', id === tool);
      }
      shell.dataset.pdfTool = tool;
      if (tool !== 'select') selectedAnnot = null;
      renderToolOptions();
      for (const pn of pageEls.keys()) renderAnnotationsForPage(pn);
    }

    function renderToolOptions() {
      toolOptsPill.replaceChildren();
      if (!editMode || !pdfDoc) {
        toolOptsPill.classList.add('hidden');
        return;
      }

      const showColors = ['text', 'highlight', 'draw', 'shape'].includes(activeTool) && !(activeTool === 'shape' && activeShape === 'redact');
      const showShapes = activeTool === 'shape';
      const showTextOpts = activeTool === 'text';
      const showStrokeSizes = ['draw', 'shape'].includes(activeTool) && !(activeTool === 'shape' && activeShape === 'redact');
      const showDeleteSelected = activeTool === 'select' && Boolean(selectedAnnot);

      if (!showColors && !showShapes && !showTextOpts && !showStrokeSizes && !showDeleteSelected) {
        toolOptsPill.classList.add('hidden');
        return;
      }

      if (showShapes) {
        const shapes = [
          { id: 'rect', label: 'Rect' },
          { id: 'ellipse', label: 'Cercle' },
          { id: 'arrow', label: 'Flèche' },
          { id: 'line', label: 'Ligne' },
          { id: 'redact', label: 'Masque' }
        ];
        shapes.forEach(s => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `pdf-opt-pill${activeShape === s.id ? ' is-active' : ''}`;
          b.dataset.shape = s.id;
          b.textContent = s.label;
          b.addEventListener('click', () => { activeShape = s.id; renderToolOptions(); });
          toolOptsPill.appendChild(b);
        });
        const sep = document.createElement('span');
        sep.className = 'pdf-opt-sep';
        toolOptsPill.appendChild(sep);
      }

      if (showColors) {
        const curCol = activeTool === 'highlight' ? toolHighlightColor : toolColor;
        PDF_COLORS.forEach(hex => {
          const sw = document.createElement('button');
          sw.type = 'button';
          sw.className = `pdf-color-dot${curCol === hex ? ' is-active' : ''}`;
          sw.style.background = hex;
          sw.title = hex;
          sw.addEventListener('click', () => {
            if (activeTool === 'highlight') toolHighlightColor = hex;
            else toolColor = hex;
            renderToolOptions();
          });
          toolOptsPill.appendChild(sw);
        });
      }

      if (showTextOpts) {
        const sep = document.createElement('span');
        sep.className = 'pdf-opt-sep';
        toolOptsPill.appendChild(sep);
        [12, 16, 24].forEach(sz => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `pdf-opt-pill${toolFontSize === sz ? ' is-active' : ''}`;
          b.textContent = String(sz);
          b.addEventListener('click', () => { toolFontSize = sz; renderToolOptions(); });
          toolOptsPill.appendChild(b);
        });
        const boldBtn = document.createElement('button');
        boldBtn.type = 'button';
        boldBtn.className = `pdf-opt-pill pdf-opt-bold${toolBold ? ' is-active' : ''}`;
        boldBtn.textContent = 'G';
        boldBtn.title = 'Gras';
        boldBtn.addEventListener('click', () => { toolBold = !toolBold; renderToolOptions(); });
        toolOptsPill.appendChild(boldBtn);
      }

      if (showStrokeSizes) {
        const sep = document.createElement('span');
        sep.className = 'pdf-opt-sep';
        toolOptsPill.appendChild(sep);
        [{ l: 'F', v: 1.8 }, { l: 'M', v: 3 }, { l: 'E', v: 5.5 }].forEach(sz => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `pdf-opt-pill${Math.abs(toolStrokeWidth - sz.v) < 0.2 ? ' is-active' : ''}`;
          b.title = `Épaisseur ${sz.l}`;
          b.textContent = sz.l;
          b.addEventListener('click', () => { toolStrokeWidth = sz.v; renderToolOptions(); });
          toolOptsPill.appendChild(b);
        });
      }

      if (showDeleteSelected) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'pdf-opt-pill pdf-opt-danger';
        delBtn.textContent = 'Supprimer';
        delBtn.addEventListener('click', () => deleteSelectedAnnotation());
        toolOptsPill.appendChild(delBtn);
      }

      toolOptsPill.classList.remove('hidden');
    }

    function setEditMode(on) {
      if (!pdfDoc && on) return;
      editMode = Boolean(on);
      shell.classList.toggle('is-editing', editMode);
      readControls.classList.toggle('hidden', editMode);
      editControls.classList.toggle('hidden', !editMode);
      bottomDock.classList.toggle('hidden', editMode || !pdfDoc);
      studioDock.classList.toggle('hidden', !editMode || !pdfDoc);
      railFooter.classList.toggle('hidden', !editMode);
      if (editMode) {
        setSearchOpen(false);
        setRailOpen(true);
        setActiveTool(activeTool || 'select');
        buildThumbnails();
        for (let p = 1; p <= Math.min(pageCount, 8); p++) renderThumb(p);
      } else {
        setToolsPopoverOpen(false);
        toolOptsPill.classList.add('hidden');
        selectedAnnot = null;
        buildThumbnails();
        for (let p = 1; p <= Math.min(pageCount, 8); p++) renderThumb(p);
      }
      renderToolOptions();
      for (const pn of pageEls.keys()) renderAnnotationsForPage(pn);
      renderAllOverlaysMeta();
    }

    // =============================================
    // ANNOTATIONS MODEL & INTERACTIVE OVERLAY
    // =============================================
    function getPageAnnotations(pageNum) {
      if (!Array.isArray(annotationsByPage[pageNum])) annotationsByPage[pageNum] = [];
      return annotationsByPage[pageNum];
    }

    function deleteSelectedAnnotation() {
      if (!selectedAnnot) return;
      const list = getPageAnnotations(selectedAnnot.pageNum);
      const idx = list.findIndex(a => a.id === selectedAnnot.id);
      if (idx === -1) return;
      pushUndo();
      list.splice(idx, 1);
      const pn = selectedAnnot.pageNum;
      selectedAnnot = null;
      renderAnnotationsForPage(pn);
      renderToolOptions();
    }

    function pdfRectToCss(vp, x, y, w, h) {
      const p1 = vp.convertToViewportPoint(x, y);
      const p2 = vp.convertToViewportPoint(x + w, y + h);
      return {
        left: Math.min(p1[0], p2[0]),
        top: Math.min(p1[1], p2[1]),
        width: Math.max(4, Math.abs(p2[0] - p1[0])),
        height: Math.max(4, Math.abs(p2[1] - p1[1]))
      };
    }

    function cssRectToPdf(vp, left, top, width, height) {
      const p1 = vp.convertToPdfPoint(left, top);
      const p2 = vp.convertToPdfPoint(left + width, top + height);
      return {
        x: Math.min(p1[0], p2[0]),
        y: Math.min(p1[1], p2[1]),
        w: Math.max(4, Math.abs(p2[0] - p1[0])),
        h: Math.max(4, Math.abs(p2[1] - p1[1]))
      };
    }

    function renderAllOverlaysMeta() {
      for (const [pn, rec] of pageEls.entries()) {
        if (rec.watermarkEl) {
          if (watermark.text && watermark.text.trim()) {
            rec.watermarkEl.textContent = watermark.text.trim();
            rec.watermarkEl.style.opacity = String(watermark.opacity ?? 0.16);
            rec.watermarkEl.style.fontSize = `${Math.round((watermark.size || 54) * getEffectiveScale(pn))}px`;
            rec.watermarkEl.style.color = watermark.color || '#6b7280';
            rec.watermarkEl.classList.remove('hidden');
          } else {
            rec.watermarkEl.classList.add('hidden');
          }
        }
        if (rec.pnEl) {
          if (pageNumbers.enabled) {
            rec.pnEl.textContent = pageNumbers.format === 'n' ? `${pn}` : `${pn} / ${pageCount}`;
            rec.pnEl.dataset.pos = pageNumbers.position || 'bottom-center';
            rec.pnEl.classList.remove('hidden');
          } else {
            rec.pnEl.classList.add('hidden');
          }
        }
      }
    }

    function renderAnnotationsForPage(pageNum) {
      const rec = pageEls.get(pageNum);
      if (!rec || !rec.editLayer || !rec.viewport) return;
      const vp = rec.viewport;
      const layer = rec.editLayer;
      layer.replaceChildren();
      layer.classList.toggle('is-interactive', editMode);

      const list = annotationsByPage[pageNum] || [];
      for (const ann of list) {
        const isSel = editMode && selectedAnnot && selectedAnnot.pageNum === pageNum && selectedAnnot.id === ann.id;
        const box = document.createElement('div');
        box.className = `pdf-annot pdf-annot--${ann.type}${isSel ? ' is-selected' : ''}`;
        box.dataset.annotId = ann.id;

        if (ann.type === 'line' || ann.type === 'arrow') {
          const a = vp.convertToViewportPoint(ann.x1, ann.y1);
          const b = vp.convertToViewportPoint(ann.x2, ann.y2);
          const minX = Math.min(a[0], b[0]) - 8;
          const minY = Math.min(a[1], b[1]) - 8;
          const width = Math.max(18, Math.abs(b[0] - a[0]) + 16);
          const height = Math.max(18, Math.abs(b[1] - a[1]) + 16);
          box.style.left = `${minX}px`;
          box.style.top = `${minY}px`;
          box.style.width = `${width}px`;
          box.style.height = `${height}px`;
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', String(width));
          svg.setAttribute('height', String(height));
          const x1 = a[0] - minX, y1 = a[1] - minY, x2 = b[0] - minX, y2 = b[1] - minY;
          const sw = Math.max(1.5, (ann.strokeWidth || 2.2) * vp.scale);
          const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          ln.setAttribute('x1', x1); ln.setAttribute('y1', y1); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
          ln.setAttribute('stroke', ann.color || '#ef4444');
          ln.setAttribute('stroke-width', String(sw));
          ln.setAttribute('stroke-linecap', 'round');
          svg.appendChild(ln);
          if (ann.type === 'arrow') {
            const ang = Math.atan2(y2 - y1, x2 - x1);
            const hl = Math.max(10, sw * 4.2);
            const sp = Math.PI / 7;
            const head = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
            head.setAttribute('points', `${x2 - hl * Math.cos(ang - sp)},${y2 - hl * Math.sin(ang - sp)} ${x2},${y2} ${x2 - hl * Math.cos(ang + sp)},${y2 - hl * Math.sin(ang + sp)}`);
            head.setAttribute('fill', 'none');
            head.setAttribute('stroke', ann.color || '#ef4444');
            head.setAttribute('stroke-width', String(sw));
            head.setAttribute('stroke-linecap', 'round');
            head.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(head);
          }
          box.appendChild(svg);
        } else if (ann.type === 'draw') {
          const css = pdfRectToCss(vp, ann.x, ann.y, ann.w, ann.h);
          const pad = 6;
          box.style.left = `${css.left - pad}px`;
          box.style.top = `${css.top - pad}px`;
          box.style.width = `${css.width + pad * 2}px`;
          box.style.height = `${css.height + pad * 2}px`;
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', String(css.width + pad * 2));
          svg.setAttribute('height', String(css.height + pad * 2));
          const sw = Math.max(1.5, (ann.strokeWidth || 2.5) * vp.scale);
          (ann.strokes || []).forEach(pts => {
            if (!pts.length) return;
            const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const d = pts.map((pt, i) => {
              const vpPt = vp.convertToViewportPoint(pt.x, pt.y);
              return `${i === 0 ? 'M' : 'L'}${(vpPt[0] - (css.left - pad)).toFixed(1)},${(vpPt[1] - (css.top - pad)).toFixed(1)}`;
            }).join(' ');
            pathEl.setAttribute('d', d);
            pathEl.setAttribute('fill', 'none');
            pathEl.setAttribute('stroke', ann.color || '#000000');
            pathEl.setAttribute('stroke-width', String(sw));
            pathEl.setAttribute('stroke-linecap', 'round');
            pathEl.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(pathEl);
          });
          box.appendChild(svg);
        } else {
          const css = pdfRectToCss(vp, ann.x, ann.y, ann.w, ann.h);
          box.style.left = `${css.left}px`;
          box.style.top = `${css.top}px`;
          box.style.width = `${css.width}px`;
          box.style.height = `${css.height}px`;

          if (ann.type === 'highlight') {
            box.style.background = ann.color || '#facc15';
            box.style.opacity = '0.34';
          } else if (ann.type === 'redact') {
            box.style.background = '#000000';
          } else if (ann.type === 'rect') {
            box.style.border = `${Math.max(1.5, (ann.strokeWidth || 2) * vp.scale)}px solid ${ann.color || '#2563eb'}`;
            box.style.borderRadius = '2px';
          } else if (ann.type === 'ellipse') {
            box.style.border = `${Math.max(1.5, (ann.strokeWidth || 2) * vp.scale)}px solid ${ann.color || '#2563eb'}`;
            box.style.borderRadius = '50%';
          } else if (ann.type === 'text') {
            const textDiv = document.createElement('div');
            textDiv.className = 'pdf-annot-text-display';
            textDiv.textContent = ann.text || '';
            textDiv.style.color = ann.color || '#000000';
            textDiv.style.fontSize = `${Math.max(8, (ann.fontSize || 14) * vp.scale)}px`;
            textDiv.style.fontWeight = ann.bold ? '700' : '400';
            box.appendChild(textDiv);
          } else if (ann.type === 'image' || ann.type === 'signature') {
            const img = document.createElement('img');
            img.src = ann.dataUrl;
            img.alt = ann.type === 'signature' ? 'Signature' : 'Image';
            img.draggable = false;
            box.appendChild(img);
          }
        }

        // Interaction: Select, Drag & Resize when editMode + select tool
        if (editMode) {
          box.addEventListener('pointerdown', e => {
            if (activeTool !== 'select' && activeTool !== 'text') return;
            if (activeTool === 'text' && ann.type !== 'text') return;
            e.stopPropagation();
            selectedAnnot = { pageNum, id: ann.id };
            renderAnnotationsForPage(pageNum);
            renderToolOptions();

            if (e.target.classList?.contains('pdf-annot-resize')) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const orig = { x: ann.x, y: ann.y, w: ann.w, h: ann.h, x1: ann.x1, y1: ann.y1, x2: ann.x2, y2: ann.y2 };
            const origStrokes = ann.strokes ? ann.strokes.map(st => st.map(p => ({ ...p }))) : null;
            let moved = false;

            const onMove = me => {
              const dx = me.clientX - startX;
              const dy = me.clientY - startY;
              if (!moved && Math.hypot(dx, dy) < 3) return;
              if (!moved) { pushUndo(); moved = true; }
              const p0 = vp.convertToPdfPoint(0, 0);
              const p1 = vp.convertToPdfPoint(dx, dy);
              const pdx = p1[0] - p0[0];
              const pdy = p1[1] - p0[1];
              if (ann.type === 'line' || ann.type === 'arrow') {
                ann.x1 = orig.x1 + pdx; ann.y1 = orig.y1 + pdy;
                ann.x2 = orig.x2 + pdx; ann.y2 = orig.y2 + pdy;
              } else if (ann.type === 'draw' && origStrokes) {
                ann.x = orig.x + pdx; ann.y = orig.y + pdy;
                ann.strokes = origStrokes.map(st => st.map(p => ({ x: p.x + pdx, y: p.y + pdy })));
              } else {
                ann.x = orig.x + pdx; ann.y = orig.y + pdy;
              }
              renderAnnotationsForPage(pageNum);
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              window.removeEventListener('pointercancel', onUp);
            };
            window.addEventListener('pointermove', onMove, { signal: ac.signal });
            window.addEventListener('pointerup', onUp, { signal: ac.signal });
            window.addEventListener('pointercancel', onUp, { signal: ac.signal });
          });

          if (ann.type === 'text') {
            box.addEventListener('dblclick', e => {
              e.stopPropagation();
              startInlineTextEdit(pageNum, ann);
            });
          }

          if (isSel && !['line', 'arrow', 'draw'].includes(ann.type)) {
            const handle = document.createElement('span');
            handle.className = 'pdf-annot-resize';
            handle.addEventListener('pointerdown', e => {
              e.stopPropagation();
              pushUndo();
              const sx = e.clientX, sy = e.clientY;
              const oLeft = parseFloat(box.style.left) || 0;
              const oTop = parseFloat(box.style.top) || 0;
              const oW = parseFloat(box.style.width) || 40;
              const oH = parseFloat(box.style.height) || 20;
              const onMove = me => {
                const nw = Math.max(24, oW + (me.clientX - sx));
                const nh = Math.max(14, oH + (me.clientY - sy));
                const pdf = cssRectToPdf(vp, oLeft, oTop, nw, nh);
                ann.x = pdf.x; ann.y = pdf.y; ann.w = pdf.w; ann.h = pdf.h;
                renderAnnotationsForPage(pageNum);
              };
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
              };
              window.addEventListener('pointermove', onMove, { signal: ac.signal });
              window.addEventListener('pointerup', onUp, { signal: ac.signal });
              window.addEventListener('pointercancel', onUp, { signal: ac.signal });
            });
            box.appendChild(handle);
          }
        }

        layer.appendChild(box);
      }
    }

    function startInlineTextEdit(pageNum, existingAnn = null, pdfPoint = null) {
      const rec = pageEls.get(pageNum);
      if (!rec || !rec.viewport) return;
      const vp = rec.viewport;
      let left = 40, top = 40, width = 220;
      if (existingAnn) {
        const css = pdfRectToCss(vp, existingAnn.x, existingAnn.y, existingAnn.w, existingAnn.h);
        left = css.left; top = css.top; width = Math.max(140, css.width);
      } else if (pdfPoint) {
        const pt = vp.convertToViewportPoint(pdfPoint[0], pdfPoint[1]);
        left = pt[0]; top = pt[1];
      }

      const ta = document.createElement('textarea');
      ta.className = 'pdf-annot-text-input';
      ta.value = existingAnn ? (existingAnn.text || '') : '';
      ta.placeholder = 'Tapez votre texte…';
      ta.style.left = `${left}px`;
      ta.style.top = `${top}px`;
      ta.style.width = `${width}px`;
      ta.style.color = existingAnn ? (existingAnn.color || '#000000') : toolColor;
      ta.style.fontSize = `${Math.max(10, (existingAnn ? existingAnn.fontSize : toolFontSize) * vp.scale)}px`;
      ta.style.fontWeight = (existingAnn ? existingAnn.bold : toolBold) ? '700' : '400';
      rec.editLayer.appendChild(ta);
      ta.focus();
      ta.select();

      let committed = false;
      const commit = (cancel = false) => {
        if (committed) return;
        committed = true;
        const val = ta.value.trim();
        ta.remove();
        if (cancel) {
          renderAnnotationsForPage(pageNum);
          return;
        }
        if (existingAnn) {
          pushUndo();
          if (!val) {
            const list = getPageAnnotations(pageNum);
            const idx = list.findIndex(a => a.id === existingAnn.id);
            if (idx !== -1) list.splice(idx, 1);
            selectedAnnot = null;
          } else {
            existingAnn.text = val;
            existingAnn.h = Math.max(existingAnn.fontSize * 1.4, (val.split('\n').length) * existingAnn.fontSize * 1.28);
          }
        } else if (val) {
          pushUndo();
          const lineCount = Math.max(1, val.split('\n').length);
          const fSize = toolFontSize;
          const boxH = Math.max(fSize * 1.4, lineCount * fSize * 1.28);
          const pdf = cssRectToPdf(vp, left, top, width, boxH * vp.scale);
          const ann = {
            id: nextUid(),
            type: 'text',
            x: pdf.x,
            y: pdf.y,
            w: pdf.w,
            h: pdf.h,
            text: val,
            color: toolColor,
            fontSize: fSize,
            fontFamily: 'Helvetica',
            bold: toolBold
          };
          getPageAnnotations(pageNum).push(ann);
          selectedAnnot = { pageNum, id: ann.id };
          setActiveTool('select');
        }
        renderAnnotationsForPage(pageNum);
        renderToolOptions();
      };
      ta.addEventListener('blur', () => commit(false));
      ta.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); commit(true); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(false); }
      });
    }

    function bindEditLayerEvents(pageNum, rec) {
      rec.editLayer.addEventListener('pointerdown', e => {
        if (!editMode || !rec.viewport || e.target !== rec.editLayer) return;
        const vp = rec.viewport;
        const lr = rec.editLayer.getBoundingClientRect();
        const sx = e.clientX - lr.left;
        const sy = e.clientY - lr.top;

        if (activeTool === 'select') {
          if (selectedAnnot) {
            const prev = selectedAnnot.pageNum;
            selectedAnnot = null;
            renderAnnotationsForPage(prev);
            renderToolOptions();
          }
          return;
        }

        if (activeTool === 'text') {
          e.preventDefault();
          const pt = vp.convertToPdfPoint(sx, sy);
          startInlineTextEdit(pageNum, null, pt);
          return;
        }

        if (activeTool === 'signature') {
          if (!pendingSignatureDataUrl) {
            openSignatureModal();
            return;
          }
          e.preventDefault();
          pushUndo();
          const sigW = 160, sigH = 54;
          const pdf = cssRectToPdf(vp, sx - (sigW * vp.scale) / 2, sy - (sigH * vp.scale) / 2, sigW * vp.scale, sigH * vp.scale);
          const ann = {
            id: nextUid(),
            type: 'signature',
            x: pdf.x, y: pdf.y, w: pdf.w, h: pdf.h,
            dataUrl: pendingSignatureDataUrl
          };
          getPageAnnotations(pageNum).push(ann);
          selectedAnnot = { pageNum, id: ann.id };
          setActiveTool('select');
          renderAnnotationsForPage(pageNum);
          renderToolOptions();
          return;
        }

        if (activeTool === 'draw') {
          e.preventDefault();
          rec.editLayer.setPointerCapture(e.pointerId);
          const ptsPdf = [];
          const ptsCss = [];
          const previewPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          previewPath.setAttribute('fill', 'none');
          previewPath.setAttribute('stroke', toolColor);
          previewPath.setAttribute('stroke-width', String(Math.max(1.5, toolStrokeWidth * vp.scale)));
          previewPath.setAttribute('stroke-linecap', 'round');
          previewPath.setAttribute('stroke-linejoin', 'round');
          rec.overlaySvg.replaceChildren(previewPath);

          const addPt = (cx, cy) => {
            ptsCss.push({ x: cx, y: cy });
            const pp = vp.convertToPdfPoint(cx, cy);
            ptsPdf.push({ x: pp[0], y: pp[1] });
            previewPath.setAttribute('d', ptsCss.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
          };
          addPt(sx, sy);

          const onMove = me => {
            const r = rec.editLayer.getBoundingClientRect();
            addPt(me.clientX - r.left, me.clientY - r.top);
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            rec.overlaySvg.replaceChildren();
            if (ptsPdf.length >= 2) {
              let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
              for (const p of ptsPdf) {
                minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
                maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
              }
              pushUndo();
              getPageAnnotations(pageNum).push({
                id: nextUid(),
                type: 'draw',
                x: minX, y: minY, w: Math.max(4, maxX - minX), h: Math.max(4, maxY - minY),
                color: toolColor,
                strokeWidth: toolStrokeWidth,
                strokes: [ptsPdf]
              });
              renderAnnotationsForPage(pageNum);
            }
          };
          window.addEventListener('pointermove', onMove, { signal: ac.signal });
          window.addEventListener('pointerup', onUp, { signal: ac.signal });
          window.addEventListener('pointercancel', onUp, { signal: ac.signal });
          return;
        }

        if (activeTool === 'highlight' || activeTool === 'shape') {
          e.preventDefault();
          rec.editLayer.setPointerCapture(e.pointerId);
          const kind = activeTool === 'highlight' ? 'highlight' : activeShape;
          const color = activeTool === 'highlight' ? toolHighlightColor : (kind === 'redact' ? '#000000' : toolColor);
          const preview = document.createElement('div');
          preview.className = 'pdf-draw-preview';
          if (kind === 'highlight') { preview.style.background = color; preview.style.opacity = '0.34'; }
          else if (kind === 'redact') { preview.style.background = '#000000'; }
          else if (kind === 'rect' || kind === 'ellipse') {
            preview.style.border = `${Math.max(1.5, toolStrokeWidth * vp.scale)}px solid ${color}`;
            if (kind === 'ellipse') preview.style.borderRadius = '50%';
          }
          let curX = sx, curY = sy;
          const paint = () => {
            if (kind === 'line' || kind === 'arrow') {
              rec.overlaySvg.replaceChildren();
              const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
              ln.setAttribute('x1', sx); ln.setAttribute('y1', sy); ln.setAttribute('x2', curX); ln.setAttribute('y2', curY);
              ln.setAttribute('stroke', color);
              ln.setAttribute('stroke-width', String(Math.max(1.5, toolStrokeWidth * vp.scale)));
              rec.overlaySvg.appendChild(ln);
            } else {
              preview.style.left = `${Math.min(sx, curX)}px`;
              preview.style.top = `${Math.min(sy, curY)}px`;
              preview.style.width = `${Math.abs(curX - sx)}px`;
              preview.style.height = `${Math.abs(curY - sy)}px`;
            }
          };
          if (kind !== 'line' && kind !== 'arrow') rec.editLayer.appendChild(preview);
          paint();

          const onMove = me => {
            const r = rec.editLayer.getBoundingClientRect();
            curX = me.clientX - r.left;
            curY = me.clientY - r.top;
            paint();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            preview.remove();
            rec.overlaySvg.replaceChildren();
            if (Math.hypot(curX - sx, curY - sy) < 6) return;
            pushUndo();
            if (kind === 'line' || kind === 'arrow') {
              const p1 = vp.convertToPdfPoint(sx, sy);
              const p2 = vp.convertToPdfPoint(curX, curY);
              getPageAnnotations(pageNum).push({
                id: nextUid(),
                type: kind,
                x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1],
                color,
                strokeWidth: toolStrokeWidth
              });
            } else {
              const pdf = cssRectToPdf(vp, Math.min(sx, curX), Math.min(sy, curY), Math.abs(curX - sx), Math.abs(curY - sy));
              getPageAnnotations(pageNum).push({
                id: nextUid(),
                type: kind,
                x: pdf.x, y: pdf.y, w: pdf.w, h: pdf.h,
                color,
                strokeWidth: toolStrokeWidth
              });
            }
            renderAnnotationsForPage(pageNum);
          };
          window.addEventListener('pointermove', onMove, { signal: ac.signal });
          window.addEventListener('pointerup', onUp, { signal: ac.signal });
          window.addEventListener('pointercancel', onUp, { signal: ac.signal });
        }
      });
    }

    // =============================================
    // STRUCTURAL PAGE OPS (via AeroPdfEditor / pdf-lib)
    // =============================================
    async function runStructuralOp(fn, toastMsg) {
      const ed = window.AeroPdfEditor;
      if (!ed || !currentRawBytes) return false;
      try {
        // Bake pending annotations first so page indices never drift!
        let working = currentRawBytes;
        if (hasPendingEdits()) {
          working = await ed.compileEditedPdf(currentRawBytes, { annotationsByPage, watermark, pageNumbers, metadata });
        }
        pushUndo(true);
        const nextBytes = await fn(ed, working);
        annotationsByPage = {};
        watermark = { text: '', opacity: 0.16, size: 54, color: '#6b7280' };
        pageNumbers = { enabled: false, position: 'bottom-center', format: 'n-of-total' };
        selectedAnnot = null;
        await loadBytes(nextBytes, currentFileName, currentFilePath, nextBytes.byteLength, { preserveEdit: true });
        setDirty(true);
        if (toastMsg) pdfToast(toastMsg);
        return true;
      } catch (err) {
        console.error('PDF structural op failed:', err);
        pdfToast('Action impossible sur ce PDF', 'error');
        return false;
      }
    }

    const insertBlankPageAfter = afterPage => runStructuralOp((ed, b) => ed.insertBlankPdfPage(b, afterPage), 'Page vierge insérée');
    const rotateSinglePage = pn => runStructuralOp((ed, b) => ed.rotatePdfPage(b, pn, 90), `Page ${pn} pivotée`);
    const duplicateSinglePage = pn => runStructuralOp((ed, b) => ed.duplicatePdfPage(b, pn), `Page ${pn} dupliquée`);
    const deleteSinglePage = pn => {
      if (pageCount <= 1) { pdfToast('Impossible de supprimer la dernière page', 'error'); return Promise.resolve(false); }
      return runStructuralOp((ed, b) => ed.deletePdfPage(b, pn), `Page ${pn} supprimée`);
    };
    const reorderPagesOp = order => runStructuralOp((ed, b) => ed.reorderPdfPages(b, order), 'Ordre des pages mis à jour');

    async function mergeFromEmpty() {
      const ed = window.AeroPdfEditor;
      if (!bridge || !ed) return;
      const res = await bridge.pickMergePdfs();
      if (!res || res.canceled) return;
      if (!res.ok || !Array.isArray(res.files) || !res.files.length) {
        pdfToast('Aucun fichier PDF valide', 'error');
        return;
      }
      try {
        const [first, ...rest] = res.files;
        const merged = rest.length
          ? await ed.mergePdfDocuments(first.bytes, rest.map(f => f.bytes))
          : first.bytes;
        currentFilePath = '';
        await loadBytes(merged, 'Fusion.pdf', '', merged.byteLength);
        setEditMode(true);
        setDirty(true);
        pdfToast(`${res.files.length} PDF fusionné${res.files.length > 1 ? 's' : ''}`);
      } catch {
        pdfToast('Impossible de fusionner les fichiers', 'error');
      }
    }

    async function mergeFromDialog() {
      if (!bridge) return;
      const res = await bridge.pickMergePdfs();
      if (!res || res.canceled) return;
      if (!res.ok || !Array.isArray(res.files) || !res.files.length) {
        pdfToast('Aucun fichier PDF valide', 'error');
        return;
      }
      await runStructuralOp(
        (ed, b) => ed.mergePdfDocuments(b, res.files.map(f => f.bytes)),
        `${res.files.length} PDF fusionné${res.files.length > 1 ? 's' : ''}`
      );
    }

    async function insertImageFromDialog() {
      if (!bridge || !pdfDoc) return;
      const res = await bridge.pickImageFile();
      if (!res || res.canceled) return;
      if (!res.ok || !res.bytes) { pdfToast('Impossible d’ouvrir l’image', 'error'); return; }
      try {
        const { dataUrl, width, height } = await bytesToPngDataUrl(res.bytes, res.mime);
        const rec = pageEls.get(currentPage);
        const sz = basePageSizes.get(currentPage) || { width: 595, height: 842 };
        const maxW = Math.min(240, sz.width * 0.45);
        const ratio = width > 0 ? height / width : 0.7;
        const w = Math.max(40, maxW);
        const h = Math.max(30, w * ratio);
        pushUndo();
        const ann = {
          id: nextUid(),
          type: 'image',
          x: (sz.width - w) / 2,
          y: (sz.height - h) / 2,
          w,
          h,
          dataUrl
        };
        getPageAnnotations(currentPage).push(ann);
        selectedAnnot = { pageNum: currentPage, id: ann.id };
        setActiveTool('select');
        if (rec) renderAnnotationsForPage(currentPage);
        renderToolOptions();
      } catch {
        pdfToast('Image non prise en charge', 'error');
      }
    }

    async function compileCurrentBytes() {
      const ed = window.AeroPdfEditor;
      if (!ed || !currentRawBytes) return null;
      return ed.compileEditedPdf(currentRawBytes, { annotationsByPage, watermark, pageNumbers, metadata });
    }

    async function saveCurrentPdf({ saveAs = false } = {}) {
      if (!bridge || !pdfDoc || !currentRawBytes) return false;
      try {
        const bytes = await compileCurrentBytes();
        if (!bytes) return false;
        const res = await bridge.saveFile({
          bytes,
          filePath: saveAs ? '' : currentFilePath,
          defaultName: currentFileName || 'document.pdf',
          saveAs
        });
        if (!res || res.canceled) return false;
        if (!res.ok) { pdfToast('Impossible d’enregistrer le PDF', 'error'); return false; }

        currentFilePath = res.path || currentFilePath;
        currentFileName = res.name || currentFileName;
        annotationsByPage = {};
        watermark = { text: '', opacity: 0.16, size: 54, color: '#6b7280' };
        pageNumbers = { enabled: false, position: 'bottom-center', format: 'n-of-total' };
        undoStack = [];
        redoStack = [];
        selectedAnnot = null;
        await loadBytes(bytes, currentFileName, currentFilePath, res.size || bytes.byteLength, { preserveEdit: editMode });
        setDirty(false);
        pdfToast('PDF enregistré');
        return true;
      } catch (err) {
        console.error('PDF save failed:', err);
        pdfToast('Erreur lors de l’enregistrement', 'error');
        return false;
      }
    }

    async function createNewBlankPdf() {
      const ed = window.AeroPdfEditor;
      if (!ed) return false;
      try {
        const bytes = await ed.createBlankPdfBytes();
        currentFilePath = '';
        await loadBytes(bytes, 'Sans titre.pdf', '', bytes.byteLength);
        setEditMode(true);
        setActiveTool('text');
        setDirty(true);
        return true;
      } catch {
        pdfToast('Impossible de créer le PDF vierge', 'error');
        return false;
      }
    }

    // =============================================
    // SCALE, VIEWPORT, RENDERING & TEXT LAYER
    // =============================================
    function getEffectiveScale(pageNum = 1) {
      const sz = basePageSizes.get(pageNum) || basePageSizes.get(1) || { width: 612, height: 792 };
      const rotated = rotation % 180 !== 0;
      const pw = rotated ? sz.height : sz.width;
      const ph = rotated ? sz.width : sz.height;
      const availW = Math.max(240, stage.clientWidth - (railOpen && shell.clientWidth > 760 ? 256 : 0) - 48);
      const availH = Math.max(240, stage.clientHeight - 174);
      if (zoomMode === 'fit-width') {
        const targetW = spreadMode ? (availW - 21) / 2 : availW;
        return Math.max(0.25, Math.min(3.5, Math.min(targetW, 1080) / pw));
      }
      if (zoomMode === 'fit-page') {
        const targetW = spreadMode ? (availW - 21) / 2 : availW;
        return Math.max(0.25, Math.min(3.5, Math.min(targetW / pw, availH / ph)));
      }
      return Math.max(0.25, Math.min(3.5, scale));
    }

    function updateZoomLabel() {
      const pct = Math.round(getEffectiveScale(currentPage) * 100);
      zoomResetBtn.textContent = `${pct}%`;
    }

    function updatePageIndicator() {
      if (document.activeElement !== pageInput) pageInput.value = String(currentPage);
      pageTotalEl.textContent = `/ ${pageCount || 1}`;
      prevPageBtn.disabled = currentPage <= 1;
      nextPageBtn.disabled = currentPage >= pageCount;
      for (const [pn, rec] of thumbEls.entries()) rec.item.classList.toggle('is-active', pn === currentPage);
    }

    function cancelAllRenderTasks() {
      for (const rec of pageEls.values()) {
        if (rec.renderTask) {
          try { rec.renderTask.cancel(); } catch {}
          rec.renderTask = null;
        }
      }
    }

    function applyPageBoxSizes() {
      for (const [pn, rec] of pageEls.entries()) {
        const sz = basePageSizes.get(pn) || basePageSizes.get(1) || { width: 612, height: 792 };
        const s = getEffectiveScale(pn);
        const rotated = rotation % 180 !== 0;
        rec.wrapper.style.width = `${Math.round((rotated ? sz.height : sz.width) * s)}px`;
        rec.wrapper.style.height = `${Math.round((rotated ? sz.width : sz.height) * s)}px`;
      }
      pagesWrap.classList.toggle('is-spread', spreadMode);
      updateZoomLabel();
      renderAllOverlaysMeta();
    }

    function renderHighlightsForPage(pageNum) {
      const rec = pageEls.get(pageNum);
      if (!rec) return;
      rec.hlLayer.replaceChildren();
      if (!searchQuery || !searchMatches.length) return;
      for (let i = 0; i < searchMatches.length; i++) {
        const m = searchMatches[i];
        if (m.pageNum !== pageNum) continue;
        const span = rec.textLayer.querySelector(`.pdf-text-span[data-item-idx="${m.itemIdx}"]`);
        if (!span) continue;
        const box = document.createElement('span');
        box.className = `pdf-hl-mark${i === searchActiveIdx ? ' is-current' : ''}`;
        box.style.left = span.style.left;
        box.style.top = span.style.top;
        box.style.width = span.style.width || '40px';
        box.style.height = span.style.height || '14px';
        box.dataset.matchIdx = String(i);
        rec.hlLayer.appendChild(box);
      }
    }

    async function renderPage(pageNum, force = false) {
      if (disposed || !pdfDoc || !pdfjsLib) return;
      const rec = pageEls.get(pageNum);
      if (!rec) return;
      const token = renderToken;
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (disposed || token !== renderToken) return;
        const baseVp = page.getViewport({ scale: 1 });
        basePageSizes.set(pageNum, { width: baseVp.width, height: baseVp.height });

        const effScale = getEffectiveScale(pageNum);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const effectiveRot = ((page.rotate || 0) + rotation) % 360;
        const key = `${effScale.toFixed(3)}|${effectiveRot}|${dpr.toFixed(2)}`;
        if (!force && rec.renderedKey === key && !rec.renderTask) {
          renderHighlightsForPage(pageNum);
          renderAnnotationsForPage(pageNum);
          return;
        }

        if (rec.renderTask) {
          try { rec.renderTask.cancel(); } catch {}
          rec.renderTask = null;
        }

        const viewport = page.getViewport({ scale: effScale, rotation: effectiveRot });
        rec.viewport = viewport;
        const cssW = Math.round(viewport.width);
        const cssH = Math.round(viewport.height);
        rec.wrapper.style.width = `${cssW}px`;
        rec.wrapper.style.height = `${cssH}px`;

        const canvas = rec.canvas;
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        rec.overlaySvg.setAttribute('width', String(cssW));
        rec.overlaySvg.setAttribute('height', String(cssH));

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cssW, cssH);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        rec.renderTask = task;
        await task.promise;
        if (rec.renderTask === task) rec.renderTask = null;
        if (disposed || token !== renderToken) return;
        rec.renderedKey = key;

        const textContent = await page.getTextContent();
        if (disposed || token !== renderToken) return;
        const frag = document.createDocumentFragment();
        const cachedItems = [];
        const Util = pdfjsLib.Util;
        textContent.items.forEach((item, idx) => {
          const str = typeof item.str === 'string' ? item.str : '';
          if (!str) return;
          cachedItems.push({ str, idx });
          if (!Util || typeof Util.transform !== 'function') return;
          const tx = Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(item.height * effScale) || 12;
          const span = document.createElement('span');
          span.className = 'pdf-text-span';
          span.dataset.itemIdx = String(idx);
          span.textContent = str;
          span.style.left = `${tx[4].toFixed(1)}px`;
          span.style.top = `${(tx[5] - fontHeight * 0.88).toFixed(1)}px`;
          span.style.fontSize = `${fontHeight.toFixed(1)}px`;
          span.style.height = `${(fontHeight * 1.15).toFixed(1)}px`;
          if (Number.isFinite(item.width) && item.width > 0) span.style.width = `${(item.width * effScale).toFixed(1)}px`;
          frag.appendChild(span);
        });
        rec.textLayer.replaceChildren(frag);
        if (!pageTextCache.has(pageNum)) {
          pageTextCache.set(pageNum, { fullText: cachedItems.map(i => i.str).join(' '), items: cachedItems });
        }
        renderHighlightsForPage(pageNum);
        renderAnnotationsForPage(pageNum);
        renderAllOverlaysMeta();
      } catch (err) {
        if (err && err.name === 'RenderingCancelledException') return;
      }
    }

    async function renderThumb(pageNum) {
      if (disposed || !pdfDoc) return;
      const rec = thumbEls.get(pageNum);
      if (!rec || rec.rendered) return;
      rec.rendered = true;
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (disposed) return;
        const effectiveRot = ((page.rotate || 0) + rotation) % 360;
        const base = page.getViewport({ scale: 1, rotation: effectiveRot });
        const maxThumbW = 156;
        const maxThumbH = 220;
        const s = Math.min(maxThumbW / base.width, maxThumbH / base.height);
        const vp = page.getViewport({ scale: s, rotation: effectiveRot });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        rec.canvas.width = Math.max(1, Math.floor(vp.width * dpr));
        rec.canvas.height = Math.max(1, Math.floor(vp.height * dpr));
        rec.canvas.style.width = `${Math.round(vp.width)}px`;
        rec.canvas.style.height = `${Math.round(vp.height)}px`;
        const ctx = rec.canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, vp.width, vp.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: rec.canvas }).promise;
      } catch {}
    }

    function rerenderVisiblePages() {
      if (!pdfDoc) return;
      renderToken++;
      cancelAllRenderTasks();
      applyPageBoxSizes();
      const sRect = stage.getBoundingClientRect();
      for (const [pn, rec] of pageEls.entries()) {
        rec.renderedKey = '';
        const r = rec.wrapper.getBoundingClientRect();
        if (r.bottom >= sRect.top - 700 && r.top <= sRect.bottom + 700) {
          renderPage(pn, true);
        }
      }
    }

    function scrollToPage(pageNum, behavior = 'smooth') {
      const target = Math.max(1, Math.min(pageCount || 1, Math.round(pageNum)));
      currentPage = target;
      programmaticScrollUntil = behavior === 'smooth' ? Date.now() + 550 : 0;
      updatePageIndicator();
      const rec = pageEls.get(target);
      if (rec) {
        stage.scrollTo({ top: Math.max(0, rec.wrapper.offsetTop - 78), behavior });
        renderPage(target);
      }
    }

    function setupObservers() {
      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
      pageObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const pn = Number(entry.target.dataset.pageNum);
            if (pn > 0) renderPage(pn);
          }
        }
      }, { root: stage, rootMargin: '600px 0px' });
      for (const rec of pageEls.values()) pageObserver.observe(rec.wrapper);

      thumbObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const pn = Number(entry.target.dataset.pageNum);
            if (pn > 0) renderThumb(pn);
          }
        }
      }, { root: railThumbs, rootMargin: '200px 0px' });
      for (const rec of thumbEls.values()) thumbObserver.observe(rec.item);
    }

    function cancelActiveThumbDrag() {
      if (activeThumbDragCleanup) {
        try { activeThumbDragCleanup(); } catch {}
        activeThumbDragCleanup = null;
      }
    }

    function startThumbNumberEdit(p, lbl) {
      if (pageCount <= 1 || lbl.querySelector('.pdf-thumb-num-input')) return;
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.className = 'pdf-thumb-num-input';
      input.value = String(p);
      input.setAttribute('aria-label', `Nouvelle position pour la page ${p}`);
      const stop = e => e.stopPropagation();
      input.addEventListener('pointerdown', stop);
      input.addEventListener('click', stop);
      input.addEventListener('dblclick', stop);
      lbl.replaceChildren(input);
      input.focus();
      input.select();

      let done = false;
      const restore = () => {
        lbl.textContent = String(p);
      };
      const commit = async (cancel = false) => {
        if (done) return;
        done = true;
        if (cancel) {
          restore();
          return;
        }
        const raw = input.value.trim();
        const parsed = parseInt(raw, 10);
        if (!/^\d+$/.test(raw) || !Number.isFinite(parsed)) {
          restore();
          return;
        }
        const target = Math.max(1, Math.min(pageCount, parsed));
        if (target === p) {
          restore();
          return;
        }
        const order = Array.from({ length: pageCount }, (_, i) => i + 1);
        const [moved] = order.splice(p - 1, 1);
        order.splice(target - 1, 0, moved);
        if (!editMode) editMode = true;
        const ok = await reorderPagesOp(order);
        if (ok) {
          if (!shell.classList.contains('is-editing')) setEditMode(true);
          scrollToPage(target);
        } else {
          restore();
        }
      };

      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          commit(false);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          commit(true);
        }
      });
      input.addEventListener('blur', () => { commit(false); });
    }

    function startThumbPointerDrag(e, p, item, srcCanvas) {
      if (!editMode || pageCount <= 1 || e.button !== 0) return;
      if (e.target.closest('.pdf-thumb-actions, .pdf-thumb-label, .pdf-thumb-num-input')) return;
      cancelActiveThumbDrag();

      const startX = e.clientX;
      const startY = e.clientY;
      const startScrollTop = railThumbs.scrollTop;
      const startRect = item.getBoundingClientRect();
      const allItems = [...railThumbs.querySelectorAll('.pdf-thumb-item')];
      const fromIdx = allItems.indexOf(item);
      if (fromIdx < 0) return;

      const rowGap = parseFloat(getComputedStyle(railThumbs).rowGap) || 13;
      const naturalMetrics = allItems.map(el => {
        const r = el.getBoundingClientRect();
        return { el, top: r.top, height: r.height, midY: r.top + r.height / 2 };
      });
      const stepY = startRect.height + rowGap;

      let moved = false;
      let targetIdx = fromIdx;
      let lastClientX = startX;
      let lastClientY = startY;
      let ghost = null;
      let ghostBadge = null;
      let autoScrollRaf = 0;

      const buildGhost = () => {
        const g = document.createElement('div');
        g.className = 'pdf-thumb-ghost';
        g.style.left = `${Math.round(startRect.left)}px`;
        g.style.top = `${Math.round(startRect.top)}px`;
        g.style.width = `${Math.round(startRect.width)}px`;

        const gc = document.createElement('canvas');
        gc.className = 'pdf-thumb-canvas';
        const cw = Math.max(1, srcCanvas.width || 148);
        const ch = Math.max(1, srcCanvas.height || 192);
        gc.width = cw;
        gc.height = ch;
        gc.style.width = srcCanvas.style.width || `${Math.max(40, Math.round(startRect.width - 10))}px`;
        gc.style.height = srcCanvas.style.height || `${Math.max(40, Math.round(startRect.height - 28))}px`;
        const gctx = gc.getContext('2d');
        if (gctx) {
          gctx.fillStyle = '#fff';
          gctx.fillRect(0, 0, cw, ch);
          try { gctx.drawImage(srcCanvas, 0, 0); } catch {}
        }

        const badge = document.createElement('span');
        badge.className = 'pdf-thumb-label pdf-thumb-ghost-badge';
        badge.textContent = String(p);
        g.append(gc, badge);
        document.body.appendChild(g);
        ghost = g;
        ghostBadge = badge;
      };

      const applyShifts = () => {
        const scrollDelta = railThumbs.scrollTop - startScrollTop;
        const virtualY = lastClientY + scrollDelta;
        let nextTarget = fromIdx;
        if (virtualY < naturalMetrics[fromIdx].midY) {
          nextTarget = 0;
          for (let i = 0; i < fromIdx; i++) {
            if (virtualY >= naturalMetrics[i].midY) nextTarget = i + 1;
          }
        } else if (virtualY > naturalMetrics[fromIdx].midY) {
          nextTarget = fromIdx;
          for (let i = fromIdx + 1; i < naturalMetrics.length; i++) {
            if (virtualY >= naturalMetrics[i].midY) nextTarget = i;
          }
        }
        targetIdx = nextTarget;

        for (let i = 0; i < naturalMetrics.length; i++) {
          const el = naturalMetrics[i].el;
          if (i === fromIdx) {
            el.style.transform = '';
            continue;
          }
          if (targetIdx > fromIdx && i > fromIdx && i <= targetIdx) {
            el.style.transform = `translate3d(0, ${-stepY}px, 0)`;
          } else if (targetIdx < fromIdx && i >= targetIdx && i < fromIdx) {
            el.style.transform = `translate3d(0, ${stepY}px, 0)`;
          } else {
            el.style.transform = '';
          }
        }

        if (ghostBadge) {
          ghostBadge.textContent = targetIdx === fromIdx ? String(p) : `${p} → ${targetIdx + 1}`;
        }
      };

      const stepAutoScroll = () => {
        autoScrollRaf = 0;
        if (!moved) return;
        const r = railThumbs.getBoundingClientRect();
        const edge = 44;
        let delta = 0;
        if (lastClientY < r.top + edge) {
          delta = -Math.ceil(((r.top + edge - lastClientY) / edge) * 9);
        } else if (lastClientY > r.bottom - edge) {
          delta = Math.ceil(((lastClientY - (r.bottom - edge)) / edge) * 9);
        }
        if (delta !== 0) {
          const before = railThumbs.scrollTop;
          railThumbs.scrollTop += delta;
          if (railThumbs.scrollTop !== before) applyShifts();
          autoScrollRaf = requestAnimationFrame(stepAutoScroll);
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
        if (autoScrollRaf) { cancelAnimationFrame(autoScrollRaf); autoScrollRaf = 0; }
        if (ghost) { ghost.remove(); ghost = null; ghostBadge = null; }
        railThumbs.classList.remove('is-reordering-thumbs');
        item.classList.remove('is-dragging');
        for (const m of naturalMetrics) m.el.style.transform = '';
        dragThumbFrom = null;
        if (activeThumbDragCleanup === cleanup) activeThumbDragCleanup = null;
      };

      const onMove = me => {
        lastClientX = me.clientX;
        lastClientY = me.clientY;
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;
        if (!moved) {
          if (Math.hypot(dx, dy) < 5) return;
          moved = true;
          dragThumbFrom = p;
          railThumbs.classList.add('is-reordering-thumbs');
          item.classList.add('is-dragging');
          buildGhost();
        }
        me.preventDefault();
        if (ghost) {
          ghost.style.transform = `translate3d(${Math.round(dx)}px, ${Math.round(dy)}px, 0) scale(1.03)`;
        }
        applyShifts();
        if (!autoScrollRaf) autoScrollRaf = requestAnimationFrame(stepAutoScroll);
      };

      const finish = (cancelled) => {
        const didMove = moved;
        const destIdx = targetIdx;
        cleanup();
        if (didMove) {
          suppressThumbClickUntil = Date.now() + 250;
          if (!cancelled && destIdx !== fromIdx) {
            const order = Array.from({ length: pageCount }, (_, i) => i + 1);
            const [movedPage] = order.splice(fromIdx, 1);
            order.splice(destIdx, 0, movedPage);
            reorderPagesOp(order).then(ok => {
              if (ok) scrollToPage(destIdx + 1);
            });
          }
        }
      };

      const onUp = () => finish(false);
      const onCancel = () => finish(true);

      activeThumbDragCleanup = cleanup;
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
    }

    function buildThumbnails() {
      cancelActiveThumbDrag();
      railThumbs.replaceChildren();
      thumbEls.clear();
      for (let p = 1; p <= pageCount; p++) {
        const item = document.createElement('div');
        item.className = `pdf-thumb-item${p === currentPage ? ' is-active' : ''}`;
        item.dataset.pageNum = String(p);
        const c = document.createElement('canvas');
        c.className = 'pdf-thumb-canvas';
        const lbl = document.createElement('span');
        lbl.className = `pdf-thumb-label${pageCount > 1 ? ' is-editable' : ''}`;
        lbl.textContent = String(p);
        if (pageCount > 1) {
          lbl.title = 'Double-cliquer pour déplacer cette page';
          lbl.addEventListener('dblclick', e => {
            e.preventDefault();
            e.stopPropagation();
            startThumbNumberEdit(p, lbl);
          });
        }

        item.append(c, lbl);
        if (editMode) {
          const actions = document.createElement('div');
          actions.className = 'pdf-thumb-actions';
          const rotB = makeIconBtn(ICONS.rotate, `Pivoter page ${p}`, 'pdf-thumb-act');
          rotB.addEventListener('click', e => { e.stopPropagation(); rotateSinglePage(p); });
          const dupB = makeIconBtn(ICONS.copy, `Dupliquer page ${p}`, 'pdf-thumb-act');
          dupB.addEventListener('click', e => { e.stopPropagation(); duplicateSinglePage(p); });
          const delB = makeIconBtn(ICONS.trash, `Supprimer page ${p}`, 'pdf-thumb-act pdf-thumb-act--danger');
          delB.disabled = pageCount <= 1;
          delB.addEventListener('click', e => { e.stopPropagation(); deleteSinglePage(p); });
          actions.append(rotB, dupB, delB);
          item.appendChild(actions);

          item.addEventListener('pointerdown', e => startThumbPointerDrag(e, p, item, c));
        }

        item.addEventListener('click', e => {
          if (Date.now() < suppressThumbClickUntil) return;
          if (e.target.closest('.pdf-thumb-num-input')) return;
          scrollToPage(p);
        });
        item.addEventListener('contextmenu', e => {
          e.preventDefault();
          e.stopPropagation();
          showPdfContextMenu(e.clientX, e.clientY, [
            { label: `Aller à la page ${p}`, fn: () => scrollToPage(p) },
            { label: 'Déplacer vers un numéro…', disabled: pageCount <= 1, fn: () => startThumbNumberEdit(p, lbl) },
            { divider: true },
            { label: 'Pivoter de 90°', fn: () => rotateSinglePage(p) },
            { label: 'Dupliquer cette page', fn: () => duplicateSinglePage(p) },
            { label: 'Insérer une page vierge après', fn: () => insertBlankPageAfter(p) },
            { label: 'Extraire cette page…', fn: () => { currentPage = p; openExtractModal(); } },
            { divider: true },
            { label: 'Supprimer cette page', danger: true, disabled: pageCount <= 1, fn: () => deleteSinglePage(p) }
          ]);
        });
        railThumbs.appendChild(item);
        thumbEls.set(p, { item, canvas: c, rendered: false });
      }
      if (thumbObserver) {
        thumbObserver.disconnect();
        for (const rec of thumbEls.values()) thumbObserver.observe(rec.item);
      }
    }

    async function resolveOutlineDest(dest) {
      if (!pdfDoc || !dest) return null;
      try {
        const resolved = typeof dest === 'string' ? await pdfDoc.getDestination(dest) : dest;
        if (!Array.isArray(resolved) || !resolved.length) return null;
        return (await pdfDoc.getPageIndex(resolved[0])) + 1;
      } catch { return null; }
    }

    async function buildOutline() {
      railOutline.replaceChildren();
      if (!pdfDoc) return;
      try {
        const outline = await pdfDoc.getOutline();
        if (disposed) return;
        if (!Array.isArray(outline) || !outline.length) {
          const empty = document.createElement('div');
          empty.className = 'pdf-outline-empty';
          empty.textContent = 'Aucun sommaire dans ce document.';
          railOutline.appendChild(empty);
          return;
        }
        const renderNodes = (nodes, depth) => {
          for (const node of nodes) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pdf-outline-item';
            btn.style.paddingLeft = `${13 + Math.min(depth, 4) * 13}px`;
            btn.textContent = node.title || 'Section';
            btn.addEventListener('click', async () => {
              const targetPage = await resolveOutlineDest(node.dest);
              if (targetPage) scrollToPage(targetPage);
            });
            railOutline.appendChild(btn);
            if (Array.isArray(node.items) && node.items.length) renderNodes(node.items, depth + 1);
          }
        };
        renderNodes(outline, 0);
      } catch {
        const empty = document.createElement('div');
        empty.className = 'pdf-outline-empty';
        empty.textContent = 'Sommaire indisponible.';
        railOutline.appendChild(empty);
      }
    }

    // =============================================
    // SEARCH (Ctrl+F)
    // =============================================
    async function ensureAllPagesTextCached() {
      if (!pdfDoc) return;
      for (let p = 1; p <= pageCount; p++) {
        if (disposed) return;
        if (pageTextCache.has(p)) continue;
        try {
          const page = await pdfDoc.getPage(p);
          const tc = await page.getTextContent();
          const items = tc.items.map((it, idx) => ({ str: typeof it.str === 'string' ? it.str : '', idx })).filter(it => it.str);
          pageTextCache.set(p, { fullText: items.map(i => i.str).join(' '), items });
        } catch {}
      }
    }

    function updateSearchCounter() {
      if (!searchMatches.length) {
        searchCount.textContent = '0 / 0';
        searchPrevBtn.disabled = true;
        searchNextBtn.disabled = true;
      } else {
        searchCount.textContent = `${searchActiveIdx + 1} / ${searchMatches.length}`;
        searchPrevBtn.disabled = false;
        searchNextBtn.disabled = false;
      }
    }

    async function runSearch(query) {
      searchQuery = String(query || '').trim();
      searchMatches = [];
      searchActiveIdx = -1;
      for (const pn of pageEls.keys()) renderHighlightsForPage(pn);
      if (!searchQuery || !pdfDoc) { updateSearchCounter(); return; }
      await ensureAllPagesTextCached();
      if (disposed || searchInput.value.trim() !== searchQuery) return;
      const needle = searchQuery.toLowerCase();
      for (let p = 1; p <= pageCount; p++) {
        const cache = pageTextCache.get(p);
        if (!cache) continue;
        for (const it of cache.items) {
          const low = it.str.toLowerCase();
          let pos = 0;
          while ((pos = low.indexOf(needle, pos)) !== -1) {
            searchMatches.push({ pageNum: p, itemIdx: it.idx, start: pos, len: needle.length });
            pos += needle.length;
          }
        }
      }
      if (searchMatches.length) { searchActiveIdx = 0; goToSearchMatch(0); }
      updateSearchCounter();
    }

    function goToSearchMatch(index) {
      if (!searchMatches.length) return;
      const prevMatch = searchMatches[searchActiveIdx];
      searchActiveIdx = (index + searchMatches.length) % searchMatches.length;
      const match = searchMatches[searchActiveIdx];
      if (prevMatch && prevMatch.pageNum !== match.pageNum) renderHighlightsForPage(prevMatch.pageNum);
      scrollToPage(match.pageNum);
      renderHighlightsForPage(match.pageNum);
      updateSearchCounter();
    }

    function setSearchOpen(open) {
      searchOpen = Boolean(open && pdfDoc);
      searchbar.classList.toggle('hidden', !searchOpen);
      searchToggleBtn.classList.toggle('is-active', searchOpen);
      if (searchOpen) { searchInput.focus(); searchInput.select(); }
      else {
        searchQuery = ''; searchMatches = []; searchActiveIdx = -1;
        for (const pn of pageEls.keys()) renderHighlightsForPage(pn);
        updateSearchCounter();
      }
    }

    function setRailOpen(open) {
      railOpen = Boolean(open && pdfDoc);
      rail.classList.toggle('hidden', !railOpen);
      railBtn.classList.toggle('is-active', railOpen);
      shell.classList.toggle('has-rail', railOpen);
      if (railOpen) {
        for (let p = 1; p <= Math.min(pageCount, 8); p++) renderThumb(p);
      }
      if (zoomMode !== 'manual') requestAnimationFrame(() => rerenderVisiblePages());
    }

    // =============================================
    // DOCUMENT LOADING
    // =============================================
    async function loadBytes(bytesInput, name = 'Document.pdf', filePath = '', fileSize = 0, { preserveEdit = false } = {}) {
      if (disposed || !bytesInput) return false;
      try {
        const lib = await ensurePdfJs();
        if (disposed) return false;

        const srcView = bytesInput instanceof Uint8Array
          ? bytesInput
          : (bytesInput instanceof ArrayBuffer ? new Uint8Array(bytesInput) : new Uint8Array(bytesInput.buffer || bytesInput));
        const printCopy = srcView.slice();
        const workerCopy = srcView.slice();

        if (pdfDoc) {
          cancelAllRenderTasks();
          try { await pdfDoc.destroy(); } catch {}
          pdfDoc = null;
        }
        if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
        if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
        pageTextCache.clear();
        basePageSizes.clear();
        pageEls.clear();
        thumbEls.clear();
        pagesWrap.replaceChildren();
        searchQuery = ''; searchMatches = []; searchActiveIdx = -1;
        if (searchInput) searchInput.value = '';
        setSearchOpen(false);

        const doc = await lib.getDocument({ data: workerCopy, isEvalSupported: false, useSystemFonts: true }).promise;
        if (disposed) { try { await doc.destroy(); } catch {} return false; }

        pdfjsLib = lib;
        pdfDoc = doc;
        currentFilePath = filePath || '';
        currentFileName = name || (filePath ? filePath.split(/[\\/]/).pop() : 'Document.pdf');
        currentFileSize = fileSize || printCopy.byteLength;
        currentRawBytes = printCopy;
        pageCount = doc.numPages || 1;
        currentPage = Math.max(1, Math.min(pageCount, preserveEdit ? currentPage : 1));
        if (!preserveEdit) {
          rotation = 0;
          spreadMode = false;
          spreadBtn.classList.remove('is-active');
          zoomMode = 'fit-width';
          annotationsByPage = {};
          watermark = { text: '', opacity: 0.16, size: 54, color: '#6b7280' };
          pageNumbers = { enabled: false, position: 'bottom-center', format: 'n-of-total' };
          undoStack = [];
          redoStack = [];
          selectedAnnot = null;
          setDirty(false);
          if (window.AeroPdfEditor) {
            window.AeroPdfEditor.readPdfMetadata(printCopy).then(m => { if (!disposed && m) metadata = m; }).catch(() => {});
          }
        }

        try {
          const p1 = await doc.getPage(1);
          const vp1 = p1.getViewport({ scale: 1 });
          basePageSizes.set(1, { width: vp1.width, height: vp1.height });
        } catch {}

        emptyState.classList.add('hidden');
        stage.classList.remove('hidden');
        topbar.classList.remove('hidden');
        bottomDock.classList.toggle('hidden', preserveEdit && editMode);
        studioDock.classList.toggle('hidden', !(preserveEdit && editMode));
        if (!preserveEdit && editMode) setEditMode(false);
        titleEl.textContent = currentFileName;
        titleEl.title = currentFilePath || currentFileName;

        for (let p = 1; p <= pageCount; p++) {
          const wrapper = document.createElement('div');
          wrapper.className = 'pdf-page';
          wrapper.dataset.pageNum = String(p);

          const canvasWrap = document.createElement('div');
          canvasWrap.className = 'pdf-page-canvas-wrap';

          const canvas = document.createElement('canvas');
          canvas.className = 'pdf-page-canvas';

          const hlLayer = document.createElement('div');
          hlLayer.className = 'pdf-hl-layer';

          const textLayer = document.createElement('div');
          textLayer.className = 'pdf-text-layer';

          const watermarkEl = document.createElement('div');
          watermarkEl.className = 'pdf-watermark-preview hidden';

          const pnEl = document.createElement('div');
          pnEl.className = 'pdf-pn-preview hidden';

          const overlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          overlaySvg.classList.add('pdf-draw-svg');

          const editLayer = document.createElement('div');
          editLayer.className = 'pdf-edit-layer';

          canvasWrap.append(canvas, hlLayer, textLayer, watermarkEl, pnEl, overlaySvg, editLayer);
          wrapper.appendChild(canvasWrap);
          pagesWrap.appendChild(wrapper);

          const rec = { wrapper, canvasWrap, canvas, textLayer, hlLayer, editLayer, overlaySvg, watermarkEl, pnEl, viewport: null, renderTask: null, renderedKey: '' };
          pageEls.set(p, rec);
          bindEditLayerEvents(p, rec);
        }

        buildThumbnails();
        buildOutline();
        applyPageBoxSizes();
        updatePageIndicator();
        setupObservers();
        if (!preserveEdit) stage.scrollTop = 0;

        await renderPage(currentPage, true);
        if (currentPage === 1 && pageCount >= 2) renderPage(2, true);
        if (railOpen) {
          for (let p = 1; p <= Math.min(pageCount, 8); p++) renderThumb(p);
        }

        if (currentFilePath && !preserveEdit) {
          if (currentPage !== 1 && pageEls.has(1)) await renderPage(1, false);
          const thumb = capturePageOneThumb();
          recordPdfRecent({ path: currentFilePath, name: currentFileName, size: currentFileSize, pages: pageCount, thumb });
          renderRecents();
        }

        if (tab && typeof state !== 'undefined' && Array.isArray(state.tabs)) {
          const liveTab = state.tabs.find(t => t.id === tab.id);
          if (liveTab) {
            liveTab.title = currentFileName;
            if (typeof renderTabs === 'function') renderTabs();
          }
        }
        try { window.pwaApi?.notifyHost?.('aerologie-title', currentFileName); } catch {}
        try { shell.focus({ preventScroll: true }); } catch {}
        return true;
      } catch (err) {
        console.error('PDF load failed:', err);
        pdfToast('Impossible d’ouvrir ce fichier PDF', 'error');
        return false;
      }
    }

    async function openFromPath(filePath) {
      if (!bridge || !filePath) return false;
      const res = await bridge.readFile(filePath);
      if (!res || !res.ok || !res.bytes) {
        if (res?.error === 'not-found') {
          removePdfRecent(filePath);
          renderRecents();
          pdfToast('Fichier introuvable (retiré des récents)', 'error');
        } else pdfToast('Impossible de lire ce fichier PDF', 'error');
        return false;
      }
      return loadBytes(res.bytes, res.name, res.path, res.size);
    }

    async function openViaDialog() {
      if (!bridge) return;
      const res = await bridge.openDialog();
      if (!res || res.canceled) return;
      if (!res.ok || !res.bytes) { pdfToast('Impossible d’ouvrir ce fichier PDF', 'error'); return; }
      await loadBytes(res.bytes, res.name, res.path, res.size);
    }

    async function printCurrentPdf() {
      openPrintModal();
    }

    async function downloadCurrentPdf() {
      if (!bridge || !pdfDoc || !currentRawBytes || typeof bridge.downloadFile !== 'function') return;
      try {
        const bytes = await compileCurrentBytes();
        const res = await bridge.downloadFile({
          bytes,
          name: currentFileName || 'Document.pdf'
        });
        if (!res || !res.ok) {
          pdfToast('Impossible de télécharger le PDF', 'error');
          return;
        }
        pdfToast(`Téléchargé : ${res.name}`);
      } catch {
        pdfToast('Impossible de télécharger le PDF', 'error');
      }
    }

    function stepZoom(deltaDir) {
      if (!pdfDoc) return;
      const cur = getEffectiveScale(currentPage);
      let next = cur;
      if (deltaDir > 0) next = PDF_ZOOM_STEPS.find(s => s > cur + 0.02) || Math.min(3.5, cur + 0.25);
      else next = [...PDF_ZOOM_STEPS].reverse().find(s => s < cur - 0.02) || Math.max(0.25, cur - 0.25);
      zoomMode = 'manual';
      scale = next;
      rerenderVisiblePages();
    }

    function cycleZoomMode() {
      if (!pdfDoc) return;
      if (zoomMode === 'fit-width') { zoomMode = 'manual'; scale = 1.0; }
      else if (zoomMode === 'manual') zoomMode = 'fit-page';
      else zoomMode = 'fit-width';
      rerenderVisiblePages();
    }

    async function extractTextForAi() {
      if (!pdfDoc) return '';
      await ensureAllPagesTextCached();
      const chunks = [`Document PDF : ${currentFileName} (${pageCount} page${pageCount > 1 ? 's' : ''})`];
      const order = [];
      for (let p = currentPage; p <= pageCount; p++) order.push(p);
      for (let p = 1; p < currentPage; p++) order.push(p);
      let total = chunks[0].length;
      for (const p of order) {
        const text = (pageTextCache.get(p)?.fullText || '').trim();
        if (!text) continue;
        const block = `[Page ${p}]\n${text}`;
        if (total + block.length > 18000) {
          const remain = Math.max(0, 18000 - total);
          if (remain > 40) chunks.push(block.slice(0, remain));
          break;
        }
        chunks.push(block);
        total += block.length;
      }
      return chunks.join('\n\n');
    }

    // =============================================
    // EVENT BINDINGS
    // =============================================
    emptyCta.addEventListener('click', openViaDialog, opts);
    emptyBlankBtn.addEventListener('click', createNewBlankPdf, opts);
    emptyMergeBtn.addEventListener('click', mergeFromEmpty, opts);
    dropzone.addEventListener('click', openViaDialog, opts);
    dropzone.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openViaDialog();
      }
    }, opts);
    downloadBtn.addEventListener('click', downloadCurrentPdf, opts);
    printBtn.addEventListener('click', printCurrentPdf, opts);
    railBtn.addEventListener('click', () => setRailOpen(!railOpen), opts);
    searchToggleBtn.addEventListener('click', () => setSearchOpen(!searchOpen), opts);
    searchCloseBtn.addEventListener('click', () => setSearchOpen(false), opts);
    searchPrevBtn.addEventListener('click', () => goToSearchMatch(searchActiveIdx - 1), opts);
    searchNextBtn.addEventListener('click', () => goToSearchMatch(searchActiveIdx + 1), opts);
    searchInput.addEventListener('input', () => runSearch(searchInput.value), opts);
    searchInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); goToSearchMatch(searchActiveIdx + (e.shiftKey ? -1 : 1)); }
      else if (e.key === 'Escape') { e.preventDefault(); setSearchOpen(false); }
    }, opts);

    // Edit Mode bindings
    editToggleBtn.addEventListener('click', () => setEditMode(true), opts);
    doneBtn.addEventListener('click', () => setEditMode(false), opts);
    undoBtn.addEventListener('click', undo, opts);
    redoBtn.addEventListener('click', redo, opts);
    saveBtn.addEventListener('click', () => saveCurrentPdf({ saveAs: false }), opts);
    saveAsBtn.addEventListener('click', () => saveCurrentPdf({ saveAs: true }), opts);
    addBlankPageBtn.addEventListener('click', () => insertBlankPageAfter(currentPage), opts);
    mergeRailBtn.addEventListener('click', mergeFromDialog, opts);

    toolButtons.forEach((btn, id) => {
      btn.addEventListener('click', () => {
        if (id === 'tools') {
          setToolsPopoverOpen(!toolsPopoverOpen);
        } else if (id === 'image') {
          setToolsPopoverOpen(false);
          insertImageFromDialog();
        } else if (id === 'signature') {
          setToolsPopoverOpen(false);
          openSignatureModal();
        } else {
          setToolsPopoverOpen(false);
          setActiveTool(id);
        }
      }, opts);
    });

    shell.addEventListener('pointerdown', e => {
      if (toolsPopoverOpen && !toolsPopover.contains(e.target) && !toolButtons.get('tools')?.contains(e.target)) {
        setToolsPopoverOpen(false);
      }
      if (!ctxMenu.classList.contains('hidden') && !ctxMenu.contains(e.target)) {
        closePdfContextMenu();
      }
    }, opts);

    stage.addEventListener('scroll', closePdfContextMenu, opts);
    railThumbs.addEventListener('scroll', closePdfContextMenu, opts);

    shell.addEventListener('contextmenu', e => {
      if (!pdfDoc || e.target.closest('.pdf-thumb-item, .pdf-modal-backdrop, .pdf-ctx-menu, input, textarea, select')) return;
      e.preventDefault();
      e.stopPropagation();

      const selText = String(window.getSelection?.() || '').trim();
      const annotEl = e.target.closest('.pdf-annot');
      const pageEl = e.target.closest('.pdf-page');
      const targetPageNum = pageEl ? (Number(pageEl.dataset.pageNum) || currentPage) : currentPage;
      const items = [];

      if (selText) {
        items.push({
          label: 'Copier la sélection',
          fn: () => {
            navigator.clipboard?.writeText(selText).then(() => pdfToast('Texte copié')).catch(() => {});
          }
        });
        if (typeof openAiSidebar === 'function') {
          items.push({
            label: 'Demander à Aero IA',
            fn: () => {
              openAiSidebar({ focusInput: true });
              const inp = document.getElementById('ai-panel-input');
              if (inp) {
                inp.value = `Explique cet extrait :\n« ${selText.slice(0, 600)} »`;
                inp.dispatchEvent(new Event('input', { bubbles: true }));
              }
            }
          });
        }
        items.push({ divider: true });
      }

      if (editMode && annotEl) {
        const annId = annotEl.dataset.annotId;
        const list = getPageAnnotations(targetPageNum);
        const ann = list.find(a => a.id === annId);
        if (ann) {
          if (ann.type === 'text') {
            items.push({ label: 'Modifier le texte', fn: () => startInlineTextEdit(targetPageNum, ann) });
          }
          items.push({
            label: 'Dupliquer',
            fn: () => {
              pushUndo();
              const copy = { ...ann, id: nextUid(), x: (ann.x || 0) + 14, y: (ann.y || 0) - 14 };
              if (ann.type === 'line' || ann.type === 'arrow') {
                copy.x1 = ann.x1 + 14; copy.y1 = ann.y1 - 14;
                copy.x2 = ann.x2 + 14; copy.y2 = ann.y2 - 14;
              }
              if (Array.isArray(ann.strokes)) {
                copy.strokes = ann.strokes.map(st => st.map(pt => ({ x: pt.x + 14, y: pt.y - 14 })));
              }
              list.push(copy);
              selectedAnnot = { pageNum: targetPageNum, id: copy.id };
              renderAnnotationsForPage(targetPageNum);
              renderToolOptions();
            }
          });
          items.push({
            label: 'Supprimer',
            danger: true,
            fn: () => {
              selectedAnnot = { pageNum: targetPageNum, id: ann.id };
              deleteSelectedAnnotation();
            }
          });
          items.push({ divider: true });
        }
      }

      items.push({
        label: editMode ? 'Terminer l’édition' : 'Modifier ce PDF',
        fn: () => setEditMode(!editMode)
      });
      if (pageEl) {
        items.push({
          label: 'Ajouter du texte ici',
          fn: () => {
            const rec = pageEls.get(targetPageNum);
            if (!rec?.viewport) return;
            if (!editMode) setEditMode(true);
            const lr = rec.editLayer.getBoundingClientRect();
            const pt = rec.viewport.convertToPdfPoint(e.clientX - lr.left, e.clientY - lr.top);
            startInlineTextEdit(targetPageNum, null, pt);
          }
        });
      }
      if (!editMode) {
        items.push({ label: 'Rechercher (Ctrl+F)', fn: () => setSearchOpen(true) });
      }
      items.push({ divider: true });
      items.push({ label: `Pivoter la page ${targetPageNum} (90°)`, fn: () => rotateSinglePage(targetPageNum) });
      items.push({ label: 'Dupliquer cette page', fn: () => duplicateSinglePage(targetPageNum) });
      items.push({ label: 'Insérer une page vierge après', fn: () => insertBlankPageAfter(targetPageNum) });
      items.push({ label: 'Extraire cette page…', fn: () => { currentPage = targetPageNum; openExtractModal(); } });
      if (pageCount > 1) {
        items.push({ label: 'Supprimer cette page', danger: true, fn: () => deleteSinglePage(targetPageNum) });
      }
      items.push({ divider: true });
      items.push({ label: 'Zoom avant', fn: () => stepZoom(1) });
      items.push({ label: 'Zoom arrière', fn: () => stepZoom(-1) });
      items.push({ label: 'Ajuster à la largeur', fn: () => { zoomMode = 'fit-width'; rerenderVisiblePages(); } });
      items.push({ divider: true });
      items.push({ label: 'Enregistrer…', fn: () => saveCurrentPdf({ saveAs: false }) });
      items.push({ label: 'Imprimer…', fn: () => openPrintModal() });

      showPdfContextMenu(e.clientX, e.clientY, items);
    }, opts);

    prevPageBtn.addEventListener('click', () => scrollToPage(currentPage - 1), opts);
    nextPageBtn.addEventListener('click', () => scrollToPage(currentPage + 1), opts);
    zoomOutBtn.addEventListener('click', () => stepZoom(-1), opts);
    zoomInBtn.addEventListener('click', () => stepZoom(1), opts);
    zoomResetBtn.addEventListener('click', cycleZoomMode, opts);
    rotateBtn.addEventListener('click', () => {
      if (!pdfDoc) return;
      rotation = (rotation + 90) % 360;
      rerenderVisiblePages();
      thumbEls.forEach(t => { t.rendered = false; });
      if (railOpen) {
        for (let p = 1; p <= Math.min(pageCount, 8); p++) renderThumb(p);
        const start = Math.max(1, currentPage - 4);
        const end = Math.min(pageCount, currentPage + 6);
        for (let p = start; p <= end; p++) renderThumb(p);
      }
    }, opts);
    spreadBtn.addEventListener('click', () => {
      if (!pdfDoc) return;
      spreadMode = !spreadMode;
      spreadBtn.classList.toggle('is-active', spreadMode);
      rerenderVisiblePages();
    }, opts);

    pageInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const num = parseInt(pageInput.value, 10);
        if (Number.isFinite(num)) scrollToPage(num);
        pageInput.blur();
      } else if (e.key === 'Escape') { pageInput.value = String(currentPage); pageInput.blur(); }
    }, opts);
    pageInput.addEventListener('blur', () => { pageInput.value = String(currentPage); }, opts);

    stage.addEventListener('scroll', () => {
      if (scrollTrackRaf || !pdfDoc || Date.now() < programmaticScrollUntil) return;
      scrollTrackRaf = requestAnimationFrame(() => {
        scrollTrackRaf = 0;
        const midY = stage.scrollTop + stage.clientHeight * 0.38;
        let best = currentPage;
        let bestDist = Infinity;
        for (const [pn, rec] of pageEls.entries()) {
          const d = Math.abs(rec.wrapper.offsetTop + rec.wrapper.offsetHeight / 2 - midY);
          if (d < bestDist) { bestDist = d; best = pn; }
        }
        if (best !== currentPage) { currentPage = best; updatePageIndicator(); }
      });
    }, opts);

    stage.addEventListener('wheel', e => {
      programmaticScrollUntil = 0;
      if (!e.ctrlKey || !pdfDoc) return;
      e.preventDefault();
      stepZoom(e.deltaY < 0 ? 1 : -1);
    }, { signal: ac.signal, passive: false });

    function isActiveForegroundPdf() {
      if (disposed || !pdfDoc) return false;
      if (container.classList.contains('hidden') || shell.offsetParent === null) return false;
      if (!modalLayer.classList.contains('hidden')) return false;
      if (document.querySelector('.command-bar-overlay.show, .modal-overlay.show, .settings-overlay.show, .studio-overlay.show')) return false;
      if (typeof getFocusedPanel === 'function' && typeof state !== 'undefined' && tab?.id) {
        if (state.activeTabId[getFocusedPanel()] !== tab.id) return false;
      }
      return true;
    }

    window.addEventListener('keydown', e => {
      if (!isActiveForegroundPdf()) return;
      const target = e.target;
      const inInput = Boolean(target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      ));
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && key === 'f' && !editMode) {
        e.preventDefault(); e.stopPropagation(); setSearchOpen(true);
      } else if (mod && key === 'e') {
        e.preventDefault(); e.stopPropagation(); setEditMode(!editMode);
      } else if (mod && key === 's') {
        e.preventDefault(); e.stopPropagation(); saveCurrentPdf({ saveAs: e.shiftKey });
      } else if (mod && key === 'z' && editMode && !inInput) {
        e.preventDefault(); e.stopPropagation();
        if (e.shiftKey) redo(); else undo();
      } else if (mod && key === 'y' && editMode && !inInput) {
        e.preventDefault(); e.stopPropagation(); redo();
      } else if (mod && key === 'o') {
        e.preventDefault(); e.stopPropagation(); openViaDialog();
      } else if (mod && key === 'p') {
        e.preventDefault(); e.stopPropagation(); printCurrentPdf();
      } else if (mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault(); stepZoom(1);
      } else if (mod && e.key === '-') {
        e.preventDefault(); stepZoom(-1);
      } else if (mod && e.key === '0') {
        e.preventDefault(); zoomMode = 'fit-width'; rerenderVisiblePages();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && editMode && !inInput && selectedAnnot) {
        e.preventDefault(); deleteSelectedAnnotation();
      } else if (e.key === 'Escape' && !ctxMenu.classList.contains('hidden')) {
        e.preventDefault(); closePdfContextMenu();
      } else if (e.key === 'Escape' && toolsPopoverOpen) {
        e.preventDefault(); setToolsPopoverOpen(false);
      } else if (e.key === 'Escape' && searchOpen) {
        e.preventDefault(); setSearchOpen(false);
      } else if (!inInput && !mod && !e.altKey) {
        if (e.key === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          scrollToPage(e.shiftKey ? currentPage - 1 : currentPage + 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          programmaticScrollUntil = 0;
          stage.scrollBy({ top: 96, behavior: e.repeat ? 'auto' : 'smooth' });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          programmaticScrollUntil = 0;
          stage.scrollBy({ top: -96, behavior: e.repeat ? 'auto' : 'smooth' });
        } else if (e.key === 'PageDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          scrollToPage(currentPage + 1);
        } else if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          scrollToPage(currentPage - 1);
        } else if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          stage.scrollBy({ top: (e.shiftKey ? -1 : 1) * Math.round(stage.clientHeight * 0.85), behavior: 'smooth' });
        } else if (e.key === 'Home') {
          e.preventDefault();
          scrollToPage(1);
        } else if (e.key === 'End') {
          e.preventDefault();
          scrollToPage(pageCount);
        }
      }
    }, opts);

    // Drag & Drop PDF anywhere on the surface
    shell.addEventListener('dragenter', e => {
      const types = e.dataTransfer?.types;
      if (dragThumbFrom == null && types && [...types].includes('Files')) {
        e.preventDefault(); e.stopPropagation(); dragCounter++; dropVeil.classList.remove('hidden');
      }
    }, opts);
    shell.addEventListener('dragover', e => {
      const types = e.dataTransfer?.types;
      if (dragThumbFrom == null && types && [...types].includes('Files')) {
        e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy';
      }
    }, opts);
    shell.addEventListener('dragleave', () => {
      if (dragCounter > 0) dragCounter--;
      if (dragCounter === 0) dropVeil.classList.add('hidden');
    }, opts);
    shell.addEventListener('drop', async e => {
      if (dragThumbFrom != null) return;
      e.preventDefault(); e.stopPropagation(); dragCounter = 0; dropVeil.classList.add('hidden');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        pdfToast('Déposez un fichier au format .pdf', 'error');
        return;
      }
      const fp = bridge ? bridge.getPathForFile(file) : '';
      try {
        const buf = await file.arrayBuffer();
        await loadBytes(new Uint8Array(buf), file.name || 'Document.pdf', fp, file.size || buf.byteLength);
      } catch { if (fp) await openFromPath(fp); }
    }, opts);

    let resizeTimer = null;
    const ro = new ResizeObserver(() => {
      if (disposed || !pdfDoc || zoomMode === 'manual') return;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => rerenderVisiblePages(), 120);
    });
    ro.observe(stage);

    const controller = {
      loadSource: async src => {
        if (!src) return false;
        if (src.bytes) return loadBytes(src.bytes, src.name || 'Document.pdf', src.filePath || '', src.size || 0);
        if (src.filePath) return openFromPath(src.filePath);
        return false;
      },
      loadBytes: (bytes, name, filePath = '') => loadBytes(bytes, name, filePath),
      extractTextForAi,
      openSearch: () => setSearchOpen(true),
      getState: () => ({ fileName: currentFileName, filePath: currentFilePath, pageCount, currentPage, readingTheme, editMode, isDirty, searchMatches: searchMatches.length })
    };

    if (tab?.id) pdfSurfaceControllers.set(tab.id, controller);
    container._aeroPdfLoadSource = src => controller.loadSource(src);
    container._aeroPdfLoadBytes = (bytes, name) => loadBytes(bytes, name || 'Document.pdf');
    container._aeroPdfEditorApi = {
      setEditMode,
      addAnnotation: (pn, ann) => {
        const full = { id: nextUid(), ...ann };
        pushUndo();
        getPageAnnotations(pn).push(full);
        renderAnnotationsForPage(pn);
        return full.id;
      },
      setWatermark: wm => { pushUndo(); watermark = { ...watermark, ...wm }; renderAllOverlaysMeta(); },
      setPageNumbers: pnCfg => { pushUndo(); pageNumbers = { ...pageNumbers, ...pnCfg }; renderAllOverlaysMeta(); },
      compileBytes: compileCurrentBytes,
      insertBlankPage: after => insertBlankPageAfter(after),
      deletePage: pn => deleteSinglePage(pn),
      rotatePage: pn => rotateSinglePage(pn),
      reorderPages: order => reorderPagesOp(order),
      getState: () => ({ editMode, pageCount, isDirty, annotationsByPage: cloneAnnotationsMap(annotationsByPage), watermark: { ...watermark }, pageNumbers: { ...pageNumbers } })
    };

    renderRecents();

    if (tab?.id && pendingPdfLoads.has(tab.id)) {
      const queued = pendingPdfLoads.get(tab.id);
      pendingPdfLoads.delete(tab.id);
      controller.loadSource(queued);
    }

    return () => {
      disposed = true;
      closePdfContextMenu();
      cancelActiveThumbDrag();
      closeModal();
      ac.abort();
      ro.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      if (scrollTrackRaf) cancelAnimationFrame(scrollTrackRaf);
      if (pageObserver) pageObserver.disconnect();
      if (thumbObserver) thumbObserver.disconnect();
      cancelAllRenderTasks();
      if (pdfDoc) { try { pdfDoc.destroy(); } catch {} pdfDoc = null; }
      destroySliderCtrl(themeSlider.ctrl);
      destroySliderCtrl(railSlider.ctrl);
      if (tab?.id && pdfSurfaceControllers.get(tab.id) === controller) pdfSurfaceControllers.delete(tab.id);
      delete container._aeroPdfLoadBytes;
      delete container._aeroPdfEditorApi;
    };
  }

  window.mountPdfSurface = mountPdfSurface;

  window.isLocalPdfFileUrl = function (url) {
    return typeof url === 'string' && /^file:\/\/.+\.pdf(?:$|[?#])/i.test(url);
  };

  window.fileUrlToLocalPdfPath = function (url) {
    try {
      const u = new URL(url);
      if (u.protocol !== 'file:') return '';
      let p = decodeURIComponent(u.pathname || '');
      if (/^\/[a-z]:\//i.test(p)) p = p.slice(1);
      return p;
    } catch {
      return '';
    }
  };

  window.openPdfInAerologie = function ({ filePath = '', name = '', bytes = null, panel = null, newTab = true, replaceTabId = null } = {}) {
    if (!filePath && !bytes) return null;
    const targetPanel = panel || (typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left');
    const displayTitle = name || (filePath ? filePath.split(/[\\/]/).pop() : 'Document.pdf');
    const allTabs = (typeof state !== 'undefined' && Array.isArray(state.tabs)) ? state.tabs : [];
    const currentTab = allTabs.find(t => t.id === state.activeTabId[targetPanel]) || null;

    let tab = null;
    const explicitTarget = replaceTabId ? allTabs.find(t => t.id === replaceTabId) || null : null;
    const reuseCurrent = !newTab && currentTab && (
      (typeof isNewTabUrl === 'function' && isNewTabUrl(currentTab.url)) ||
      currentTab.url === 'aero:pdf'
    );
    if (explicitTarget && typeof navigateTab === 'function') {
      tab = explicitTarget;
      tab.title = displayTitle;
      if (tab.url !== 'aero:pdf') {
        navigateTab(tab.id, 'aero:pdf', targetPanel);
      }
      if (typeof selectTab === 'function') selectTab(tab.id, targetPanel);
    } else if (reuseCurrent && typeof navigateTab === 'function') {
      tab = currentTab;
      if (tab.url !== 'aero:pdf') navigateTab(tab.id, 'aero:pdf', targetPanel);
    } else if (typeof createNewTab === 'function' && typeof selectTab === 'function') {
      tab = createNewTab('aero:pdf', false, state.activeSpace, displayTitle);
      selectTab(tab.id, targetPanel);
    }
    if (!tab) return null;

    const existing = pdfSurfaceControllers.get(tab.id);
    if (existing) existing.loadSource({ filePath, name: displayTitle, bytes });
    else pendingPdfLoads.set(tab.id, { filePath, name: displayTitle, bytes });
    return tab;
  };

  window.getActivePdfTextForAi = async function (tabId) {
    const ctrl = pdfSurfaceControllers.get(tabId);
    if (!ctrl || typeof ctrl.extractTextForAi !== 'function') return '';
    return ctrl.extractTextForAi();
  };
})();
