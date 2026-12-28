// =============================================
// AERO BROWSER — L’Aérologie · PDF Editor Engine (pdf-lib)
// Pure document creation, page manipulation, annotations,
// watermark, page numbers & metadata compiler (zero eval)
// =============================================

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.AeroPdfEditor = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  const pdfLibScriptUrl = (() => {
    if (!isBrowser) return '';
    try {
      const src = document.currentScript && document.currentScript.src;
      if (src) return new URL('./vendor/pdf-lib/pdf-lib.min.js', src).href;
    } catch {}
    try {
      return new URL('./src/vendor/pdf-lib/pdf-lib.min.js', window.location.href).href;
    } catch {
      return './src/vendor/pdf-lib/pdf-lib.min.js';
    }
  })();

  let pdfLibPromise = null;

  async function ensurePdfLib() {
    if (isBrowser && window.PDFLib && typeof window.PDFLib.PDFDocument === 'function') {
      return window.PDFLib;
    }
    if (!isBrowser && typeof require === 'function') {
      const path = require('node:path');
      return require(path.join(__dirname, 'vendor', 'pdf-lib', 'pdf-lib.min.js'));
    }
    if (!pdfLibPromise) {
      pdfLibPromise = new Promise((resolve, reject) => {
        if (window.PDFLib && typeof window.PDFLib.PDFDocument === 'function') {
          return resolve(window.PDFLib);
        }
        const existing = document.querySelector('script[data-aero-pdflib="1"]');
        if (existing) {
          existing.addEventListener('load', () => resolve(window.PDFLib), { once: true });
          existing.addEventListener('error', () => reject(new Error('pdf-lib load failed')), { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = pdfLibScriptUrl;
        s.async = true;
        s.dataset.aeroPdflib = '1';
        s.addEventListener('load', () => {
          if (window.PDFLib && typeof window.PDFLib.PDFDocument === 'function') {
            resolve(window.PDFLib);
          } else {
            reject(new Error('PDFLib global missing'));
          }
        }, { once: true });
        s.addEventListener('error', () => {
          pdfLibPromise = null;
          reject(new Error('pdf-lib script failed to load'));
        }, { once: true });
        document.head.appendChild(s);
      });
    }
    return pdfLibPromise;
  }

  function toUint8Array(input) {
    if (input instanceof Uint8Array) return input.slice();
    if (input instanceof ArrayBuffer) return new Uint8Array(input.slice(0));
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
    return new Uint8Array(0);
  }

  function parseHexRgb(hex, fallback = { r: 0, g: 0, b: 0 }) {
    if (typeof hex !== 'string') return fallback;
    const clean = hex.trim().replace(/^#/, '');
    if (/^[\da-f]{3}$/i.test(clean)) {
      return {
        r: parseInt(clean[0] + clean[0], 16) / 255,
        g: parseInt(clean[1] + clean[1], 16) / 255,
        b: parseInt(clean[2] + clean[2], 16) / 255
      };
    }
    if (/^[\da-f]{6}$/i.test(clean)) {
      return {
        r: parseInt(clean.slice(0, 2), 16) / 255,
        g: parseInt(clean.slice(2, 4), 16) / 255,
        b: parseInt(clean.slice(4, 6), 16) / 255
      };
    }
    return fallback;
  }

  // Keep WinAnsi-compatible characters (includes full French accents, €, «», –, —)
  // so pdf-lib StandardFonts never throw on emojis or rare Unicode glyphs.
  const WIN_ANSI_EXTRA = new Set([
    0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
    0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
    0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178
  ]);

  function sanitizeWinAnsi(raw) {
    const str = String(raw ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const code = str.codePointAt(i);
      if (code > 0xffff) {
        out += ' ';
        i++;
        continue;
      }
      if (code === 0x0a || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code)) {
        out += str[i];
      } else {
        out += ' ';
      }
    }
    return out;
  }

  function parsePageRange(rangeStr, maxPages) {
    const max = Math.max(0, Math.floor(Number(maxPages) || 0));
    if (!max || typeof rangeStr !== 'string') return [];
    const set = new Set();
    const parts = rangeStr.split(/[,;\s]+/).filter(Boolean);
    for (const part of parts) {
      const mRange = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (mRange) {
        let a = Math.max(1, Math.min(max, parseInt(mRange[1], 10)));
        let b = Math.max(1, Math.min(max, parseInt(mRange[2], 10)));
        if (a > b) { const tmp = a; a = b; b = tmp; }
        for (let p = a; p <= b; p++) set.add(p);
        continue;
      }
      const mSingle = part.match(/^(\d+)$/);
      if (mSingle) {
        const n = parseInt(mSingle[1], 10);
        if (n >= 1 && n <= max) set.add(n);
      }
    }
    return [...set].sort((a, b) => a - b);
  }

  function dataUrlToUint8Array(dataUrl) {
    if (typeof dataUrl !== 'string') return null;
    const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg));base64,([a-z0-9+/=\s]+)$/i);
    if (!m) return null;
    const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
    const b64 = m[2].replace(/\s+/g, '');
    let bytes;
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(b64, 'base64');
      bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice();
    } else {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    return { mime, bytes };
  }

  function rasterizeStrokesToPngBytes(strokes, bboxX, bboxY, bboxW, bboxH, color = '#000000', strokeWidth = 2.5) {
    if (!isBrowser || !Array.isArray(strokes) || !strokes.length) return null;
    try {
      const pad = Math.max(4, strokeWidth * 2);
      const w = Math.max(8, bboxW + pad * 2);
      const h = Math.max(8, bboxH + pad * 2);
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(2400, Math.max(16, Math.round(w * scale)));
      canvas.height = Math.min(2400, Math.max(16, Math.round(h * scale)));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.scale(canvas.width / w, canvas.height / h);
      ctx.strokeStyle = color || '#000000';
      ctx.lineWidth = Math.max(0.8, strokeWidth);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const toX = px => (px - bboxX) + pad;
      const toY = py => h - ((py - bboxY) + pad);

      for (const pts of strokes) {
        if (!Array.isArray(pts) || pts.length === 0) continue;
        if (pts.length === 1) {
          ctx.fillStyle = color || '#000000';
          ctx.beginPath();
          ctx.arc(toX(pts[0].x), toY(pts[0].y), Math.max(0.8, strokeWidth / 2), 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(toX(pts[0].x), toY(pts[0].y));
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (toX(pts[i].x) + toX(pts[i + 1].x)) / 2;
          const midY = (toY(pts[i].y) + toY(pts[i + 1].y)) / 2;
          ctx.quadraticCurveTo(toX(pts[i].x), toY(pts[i].y), midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(toX(last.x), toY(last.y));
        ctx.stroke();
      }
      const parsed = dataUrlToUint8Array(canvas.toDataURL('image/png'));
      return parsed ? { bytes: parsed.bytes, pad } : null;
    } catch {
      return null;
    }
  }

  function wrapParagraphs(font, text, fontSize, maxWidth) {
    const clean = sanitizeWinAnsi(text);
    const paragraphs = clean.split('\n');
    const lines = [];
    const safeMax = Math.max(fontSize * 1.5, maxWidth || 400);
    for (const para of paragraphs) {
      if (!para) {
        lines.push('');
        continue;
      }
      const words = para.split(/\s+/);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        let width = 0;
        try { width = font.widthOfTextAtSize(candidate, fontSize); } catch { width = candidate.length * fontSize * 0.55; }
        if (width <= safeMax || !current) {
          current = candidate;
        } else {
          lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  // =============================================
  // DOCUMENT CREATION & STRUCTURAL OPERATIONS
  // =============================================
  async function createBlankPdfBytes({ width = 595.28, height = 841.89 } = {}) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.create();
    doc.addPage([width, height]);
    doc.setProducer('Aero Browser — L’Aérologie');
    doc.setCreator('Aero Browser');
    return doc.save();
  }

  async function reorderPdfPages(rawBytes, newOrder1Based) {
    const { PDFDocument } = await ensurePdfLib();
    const src = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const count = src.getPageCount();
    const valid = Array.isArray(newOrder1Based)
      ? newOrder1Based.map(n => Math.round(n) - 1).filter(i => i >= 0 && i < count)
      : [];
    if (valid.length !== count) throw new Error('Invalid page order');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, valid);
    copied.forEach(p => out.addPage(p));
    copyBasicMeta(src, out);
    return out.save();
  }

  async function rotatePdfPage(rawBytes, pageNum1Based, deltaDeg = 90) {
    const { PDFDocument, degrees } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const idx = Math.round(pageNum1Based) - 1;
    if (idx < 0 || idx >= doc.getPageCount()) throw new Error('Invalid page index');
    const page = doc.getPage(idx);
    const cur = page.getRotation().angle || 0;
    const next = ((cur + deltaDeg) % 360 + 360) % 360;
    page.setRotation(degrees(next));
    return doc.save();
  }

  async function deletePdfPage(rawBytes, pageNum1Based) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    if (doc.getPageCount() <= 1) throw new Error('Cannot delete last page');
    const idx = Math.round(pageNum1Based) - 1;
    if (idx < 0 || idx >= doc.getPageCount()) throw new Error('Invalid page index');
    doc.removePage(idx);
    return doc.save();
  }

  async function duplicatePdfPage(rawBytes, pageNum1Based) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const idx = Math.round(pageNum1Based) - 1;
    if (idx < 0 || idx >= doc.getPageCount()) throw new Error('Invalid page index');
    const [copied] = await doc.copyPages(doc, [idx]);
    doc.insertPage(idx + 1, copied);
    return doc.save();
  }

  async function insertBlankPdfPage(rawBytes, afterPageNum1Based = null, { matchSize = true, width = 595.28, height = 841.89 } = {}) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const count = doc.getPageCount();
    const insertIdx = afterPageNum1Based == null
      ? count
      : Math.max(0, Math.min(count, Math.round(afterPageNum1Based)));
    let w = width;
    let h = height;
    if (matchSize && count > 0) {
      const refIdx = Math.max(0, Math.min(count - 1, insertIdx > 0 ? insertIdx - 1 : 0));
      const sz = doc.getPage(refIdx).getSize();
      w = sz.width;
      h = sz.height;
    }
    doc.insertPage(insertIdx, [w, h]);
    return doc.save();
  }

  async function mergePdfDocuments(baseBytes, extraBytesArray, { insertAfterPage = null } = {}) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(baseBytes), { ignoreEncryption: true });
    let insertIdx = insertAfterPage == null
      ? doc.getPageCount()
      : Math.max(0, Math.min(doc.getPageCount(), Math.round(insertAfterPage)));
    for (const extraRaw of (Array.isArray(extraBytesArray) ? extraBytesArray : [])) {
      const extraDoc = await PDFDocument.load(toUint8Array(extraRaw), { ignoreEncryption: true });
      const indices = extraDoc.getPageIndices();
      const copied = await doc.copyPages(extraDoc, indices);
      for (const page of copied) {
        doc.insertPage(insertIdx++, page);
      }
    }
    return doc.save();
  }

  async function extractPdfPages(rawBytes, pageNums1Based) {
    const { PDFDocument } = await ensurePdfLib();
    const src = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const count = src.getPageCount();
    const indices = [...new Set(
      (Array.isArray(pageNums1Based) ? pageNums1Based : [])
        .map(n => Math.round(n) - 1)
        .filter(i => i >= 0 && i < count)
    )];
    if (!indices.length) throw new Error('No pages selected');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach(p => out.addPage(p));
    copyBasicMeta(src, out);
    return out.save();
  }

  function copyBasicMeta(src, out) {
    try {
      if (src.getTitle()) out.setTitle(src.getTitle());
      if (src.getAuthor()) out.setAuthor(src.getAuthor());
      if (src.getSubject()) out.setSubject(src.getSubject());
      out.setProducer('Aero Browser — L’Aérologie');
    } catch {}
  }

  async function readPdfMetadata(rawBytes) {
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    return {
      title: doc.getTitle() || '',
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || ''
    };
  }

  // =============================================
  // FULL ANNOTATION + STAMP COMPILER
  // =============================================
  async function compileEditedPdf(rawBytes, { annotationsByPage = {}, watermark = null, pageNumbers = null, metadata = null } = {}) {
    const { PDFDocument, StandardFonts, rgb, degrees } = await ensurePdfLib();
    const doc = await PDFDocument.load(toUint8Array(rawBytes), { ignoreEncryption: true });
    const fontCache = new Map();

    const getFont = async (name = 'Helvetica', bold = false, italic = false) => {
      let key = StandardFonts.Helvetica;
      if (name === 'Times') {
        key = bold && italic ? StandardFonts.TimesRomanBoldItalic
          : bold ? StandardFonts.TimesRomanBold
            : italic ? StandardFonts.TimesRomanItalic
              : StandardFonts.TimesRoman;
      } else if (name === 'Courier') {
        key = bold && italic ? StandardFonts.CourierBoldOblique
          : bold ? StandardFonts.CourierBold
            : italic ? StandardFonts.CourierOblique
              : StandardFonts.Courier;
      } else {
        key = bold && italic ? StandardFonts.HelveticaBoldOblique
          : bold ? StandardFonts.HelveticaBold
            : italic ? StandardFonts.HelveticaOblique
              : StandardFonts.Helvetica;
      }
      if (!fontCache.has(key)) {
        fontCache.set(key, await doc.embedFont(key));
      }
      return fontCache.get(key);
    };

    const toColor = (hex, fallback = '#000000') => {
      const c = parseHexRgb(hex || fallback);
      return rgb(c.r, c.g, c.b);
    };

    const pageCount = doc.getPageCount();
    const safeMap = annotationsByPage && typeof annotationsByPage === 'object' ? annotationsByPage : {};

    for (let p = 1; p <= pageCount; p++) {
      const list = Array.isArray(safeMap[p]) ? safeMap[p] : (Array.isArray(safeMap[String(p)]) ? safeMap[String(p)] : []);
      if (!list.length) continue;
      const page = doc.getPage(p - 1);

      for (const ann of list) {
        if (!ann || typeof ann !== 'object') continue;
        const opacity = Number.isFinite(ann.opacity) ? Math.max(0.05, Math.min(1, ann.opacity)) : 1;

        if (ann.type === 'highlight') {
          page.drawRectangle({
            x: ann.x,
            y: ann.y,
            width: Math.max(1, ann.w),
            height: Math.max(1, ann.h),
            color: toColor(ann.color, '#facc15'),
            opacity: Number.isFinite(ann.opacity) ? ann.opacity : 0.34,
            borderWidth: 0
          });
        } else if (ann.type === 'redact') {
          page.drawRectangle({
            x: ann.x,
            y: ann.y,
            width: Math.max(1, ann.w),
            height: Math.max(1, ann.h),
            color: rgb(0, 0, 0),
            opacity: 1,
            borderWidth: 0
          });
        } else if (ann.type === 'rect') {
          const opts = {
            x: ann.x,
            y: ann.y,
            width: Math.max(1, ann.w),
            height: Math.max(1, ann.h),
            borderColor: toColor(ann.color, '#2563eb'),
            borderWidth: Number.isFinite(ann.strokeWidth) ? ann.strokeWidth : 2,
            borderOpacity: opacity
          };
          if (ann.fillColor) {
            opts.color = toColor(ann.fillColor);
            opts.opacity = Number.isFinite(ann.fillOpacity) ? ann.fillOpacity : 0.16;
          }
          page.drawRectangle(opts);
        } else if (ann.type === 'ellipse') {
          const rx = Math.max(1, ann.w / 2);
          const ry = Math.max(1, ann.h / 2);
          const opts = {
            x: ann.x + rx,
            y: ann.y + ry,
            xScale: rx,
            yScale: ry,
            borderColor: toColor(ann.color, '#2563eb'),
            borderWidth: Number.isFinite(ann.strokeWidth) ? ann.strokeWidth : 2,
            borderOpacity: opacity
          };
          if (ann.fillColor) {
            opts.color = toColor(ann.fillColor);
            opts.opacity = Number.isFinite(ann.fillOpacity) ? ann.fillOpacity : 0.16;
          }
          page.drawEllipse(opts);
        } else if (ann.type === 'line' || ann.type === 'arrow') {
          const x1 = Number.isFinite(ann.x1) ? ann.x1 : ann.x;
          const y1 = Number.isFinite(ann.y1) ? ann.y1 : ann.y;
          const x2 = Number.isFinite(ann.x2) ? ann.x2 : (ann.x + (ann.w || 0));
          const y2 = Number.isFinite(ann.y2) ? ann.y2 : (ann.y + (ann.h || 0));
          const sw = Number.isFinite(ann.strokeWidth) ? ann.strokeWidth : 2.2;
          const col = toColor(ann.color, '#ef4444');
          page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: sw, color: col, opacity });
          if (ann.type === 'arrow') {
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headLen = Math.max(9, sw * 4.5);
            const spread = Math.PI / 7;
            page.drawLine({
              start: { x: x2, y: y2 },
              end: { x: x2 - headLen * Math.cos(angle - spread), y: y2 - headLen * Math.sin(angle - spread) },
              thickness: sw,
              color: col,
              opacity
            });
            page.drawLine({
              start: { x: x2, y: y2 },
              end: { x: x2 - headLen * Math.cos(angle + spread), y: y2 - headLen * Math.sin(angle + spread) },
              thickness: sw,
              color: col,
              opacity
            });
          }
        } else if (ann.type === 'text') {
          const textVal = String(ann.text || '').trim();
          if (!textVal) continue;
          const fontSize = Math.max(6, Math.min(96, Number(ann.fontSize) || 14));
          const font = await getFont(ann.fontFamily || 'Helvetica', Boolean(ann.bold), Boolean(ann.italic));
          const maxW = Math.max(40, Number(ann.w) || 260);
          const lines = wrapParagraphs(font, textVal, fontSize, maxW);
          const lineH = fontSize * 1.24;
          const topY = ann.y + (Number(ann.h) || lines.length * lineH);
          const col = toColor(ann.color, '#000000');
          lines.forEach((line, idx) => {
            if (!line) return;
            page.drawText(line, {
              x: ann.x,
              y: topY - (idx + 0.85) * lineH,
              size: fontSize,
              font,
              color: col,
              opacity
            });
          });
        } else if (ann.type === 'draw') {
          const strokes = Array.isArray(ann.strokes) ? ann.strokes : [];
          if (!strokes.length) continue;
          const sw = Number.isFinite(ann.strokeWidth) ? ann.strokeWidth : 2.5;
          const rast = rasterizeStrokesToPngBytes(strokes, ann.x, ann.y, Math.max(4, ann.w), Math.max(4, ann.h), ann.color || '#000000', sw);
          if (rast && rast.bytes) {
            const img = await doc.embedPng(rast.bytes);
            page.drawImage(img, {
              x: ann.x - rast.pad,
              y: ann.y - rast.pad,
              width: Math.max(8, ann.w + rast.pad * 2),
              height: Math.max(8, ann.h + rast.pad * 2),
              opacity
            });
          } else {
            const col = toColor(ann.color, '#000000');
            for (const pts of strokes) {
              for (let i = 0; i < pts.length - 1; i++) {
                page.drawLine({
                  start: { x: pts[i].x, y: pts[i].y },
                  end: { x: pts[i + 1].x, y: pts[i + 1].y },
                  thickness: sw,
                  color: col,
                  opacity
                });
              }
            }
          }
        } else if (ann.type === 'image' || ann.type === 'signature') {
          const parsed = typeof ann.dataUrl === 'string' ? dataUrlToUint8Array(ann.dataUrl) : null;
          if (!parsed || !parsed.bytes.byteLength) continue;
          const embedded = parsed.mime === 'image/jpeg'
            ? await doc.embedJpg(parsed.bytes)
            : await doc.embedPng(parsed.bytes);
          page.drawImage(embedded, {
            x: ann.x,
            y: ann.y,
            width: Math.max(8, ann.w),
            height: Math.max(8, ann.h),
            opacity
          });
        }
      }
    }

    // Watermark across all pages
    if (watermark && typeof watermark.text === 'string' && watermark.text.trim()) {
      const wmText = sanitizeWinAnsi(watermark.text.trim());
      const wmFont = await getFont('Helvetica', true, false);
      const wmSize = Math.max(18, Math.min(120, Number(watermark.size) || 54));
      const wmOpacity = Number.isFinite(watermark.opacity) ? Math.max(0.05, Math.min(0.85, watermark.opacity)) : 0.16;
      const wmColor = toColor(watermark.color, '#6b7280');
      const wmWidth = wmFont.widthOfTextAtSize(wmText, wmSize);
      const rad = (42 * Math.PI) / 180;
      for (let p = 0; p < pageCount; p++) {
        const page = doc.getPage(p);
        const { width, height } = page.getSize();
        page.drawText(wmText, {
          x: width / 2 - (wmWidth * Math.cos(rad)) / 2 + (wmSize * Math.sin(rad)) / 3,
          y: height / 2 - (wmWidth * Math.sin(rad)) / 2 - (wmSize * Math.cos(rad)) / 3,
          size: wmSize,
          font: wmFont,
          color: wmColor,
          opacity: wmOpacity,
          rotate: degrees(42)
        });
      }
    }

    // Page numbers across all pages
    if (pageNumbers && pageNumbers.enabled) {
      const pnFont = await getFont('Helvetica', false, false);
      const pnSize = 10;
      const pnColor = toColor('#52525b');
      const pos = pageNumbers.position || 'bottom-center';
      const fmt = pageNumbers.format || 'n-of-total';
      for (let p = 0; p < pageCount; p++) {
        const page = doc.getPage(p);
        const { width, height } = page.getSize();
        const label = fmt === 'n' ? `${p + 1}` : `${p + 1} / ${pageCount}`;
        const tw = pnFont.widthOfTextAtSize(label, pnSize);
        let x = (width - tw) / 2;
        let y = 22;
        if (pos === 'bottom-right') {
          x = width - tw - 28;
          y = 22;
        } else if (pos === 'top-right') {
          x = width - tw - 28;
          y = height - 28;
        }
        page.drawText(label, { x, y, size: pnSize, font: pnFont, color: pnColor, opacity: 0.78 });
      }
    }

    // Metadata updates
    if (metadata && typeof metadata === 'object') {
      if (typeof metadata.title === 'string') doc.setTitle(sanitizeWinAnsi(metadata.title));
      if (typeof metadata.author === 'string') doc.setAuthor(sanitizeWinAnsi(metadata.author));
      if (typeof metadata.subject === 'string') doc.setSubject(sanitizeWinAnsi(metadata.subject));
      doc.setProducer('Aero Browser — L’Aérologie');
    }

    return doc.save();
  }

  return {
    ensurePdfLib,
    parseHexRgb,
    sanitizeWinAnsi,
    parsePageRange,
    dataUrlToUint8Array,
    createBlankPdfBytes,
    reorderPdfPages,
    rotatePdfPage,
    deletePdfPage,
    duplicatePdfPage,
    insertBlankPdfPage,
    mergePdfDocuments,
    extractPdfPages,
    readPdfMetadata,
    compileEditedPdf
  };
});
