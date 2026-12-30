const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {webURL, fileURL, faviconURL, allowedPartition, isBlockedPrivateIpOrHost, readResponseBytesWithLimit} = require('./security');
const PWA_HTML_URL = pathToFileURL(path.join(__dirname, 'src', 'pwa.html')).href;
const PWA_PRELOAD_PATH = path.join(__dirname, 'src', 'pwa-preload.js');
const BUILTIN_AERO_APPS = new Set(['calculatrice', 'notes', 'pdf', 'chrono', 'images', 'meteo']);

function parseTrustedEmbeddedAerologieUrl(rawSrc) {
  if (typeof rawSrc !== 'string' || !rawSrc) return null;
  try {
    const u = new URL(rawSrc);
    if (u.protocol !== 'file:') return null;
    const base = PWA_HTML_URL.split(/[?#]/)[0];
    const target = `${u.protocol}//${u.host}${u.pathname}`;
    const samePath = process.platform === 'win32'
      ? target.toLowerCase() === base.toLowerCase()
      : target === base;
    if (!samePath) return null;
    if (u.searchParams.get('embedded') !== '1') return null;
    const appId = String(u.searchParams.get('app') || '').trim().toLowerCase();
    if (!BUILTIN_AERO_APPS.has(appId)) return null;
    return { appId };
  } catch {
    return null;
  }
}
let nativeImage = null;
try { ({ nativeImage } = require('electron')); } catch {}
const allowedWeb = url => url === 'about:blank' || webURL(url);
const allowedAttach = url => allowedWeb(url) || fileURL(url);
const allowed = allowedWeb;

const TOP_COLOR_WORLD_ID = 1005;
const TOP_COLOR_THROTTLE_MS = 250;
const TOP_COLOR_CAPTURE_THROTTLE_MS = 600;
const PASSWORD_OBSERVER_WORLD_ID = 1006;
const FAVICON_WORLD_ID = 1007;

let customShortcutsMap = {};

function normalizeComboString(raw) {
  if (typeof raw !== 'string') return '';
  const parts = raw.split('+').map(p => p.trim()).filter(Boolean);
  if (!parts.length) return '';
  let ctrl = false, shift = false, alt = false, meta = false, key = '';
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === 'ctrl' || low === 'control') ctrl = true;
    else if (low === 'shift' || low === 'maj') shift = true;
    else if (low === 'alt') alt = true;
    else if (low === 'meta' || low === 'cmd' || low === 'win') meta = true;
    else key = low;
  }
  if (!key) return '';
  const out = [];
  if (ctrl) out.push('ctrl');
  if (shift) out.push('shift');
  if (alt) out.push('alt');
  if (meta) out.push('meta');
  out.push(key);
  return out.join('+');
}

function setCustomShortcuts(map) {
  const next = {};
  if (map && typeof map === 'object') {
    for (const [actionId, combo] of Object.entries(map)) {
      if (!/^[a-z0-9-]{2,40}$/.test(actionId)) continue;
      const norm = normalizeComboString(combo);
      if (norm) next[norm] = actionId;
    }
  }
  customShortcutsMap = next;
}

function matchCustomShortcut(input) {
  if (!input || !Object.keys(customShortcutsMap).length) return '';
  const parts = [];
  if (input.control) parts.push('ctrl');
  if (input.shift) parts.push('shift');
  if (input.alt) parts.push('alt');
  if (input.meta) parts.push('meta');
  const k = String(input.key || '').toLowerCase();
  if (!k || ['control', 'shift', 'alt', 'meta'].includes(k)) return '';
  parts.push(k);
  return customShortcutsMap[parts.join('+')] || '';
}

const FAVICON_DOM_PROBE_SCRIPT = `(() => {
  const scoreLink = el => {
    const rel = (el.getAttribute('rel') || '').toLowerCase();
    const rawHref = (el.getAttribute('href') || '').trim();
    const href = rawHref.toLowerCase();
    const sizes = (el.getAttribute('sizes') || '').toLowerCase();
    let score = 0;
    if (rel.includes('apple-touch-icon')) score += 40;
    else if (rel.includes('mask-icon')) score += 10;
    else if (rel.includes('icon')) score += 80;
    if (rel.includes('alternate')) score -= 5;
    if (href.startsWith('chrome-extension://')) score += 90;
    else if (href.startsWith('blob:')) score += 70;
    else if (href.startsWith('data:image/')) score += 35;
    else if (/\\.svg(\\?|#|$)/.test(href)) score += 22;
    else if (/\\.png(\\?|#|$)/.test(href)) score += 18;
    else if (/\\.webp(\\?|#|$)/.test(href)) score += 14;
    else if (/\\.ico(\\?|#|$)/.test(href)) score += 5;
    const m = sizes.match(/(\\d+)x(\\d+)/);
    if (m) {
      const sz = parseInt(m[1], 10);
      if (sz >= 32 && sz <= 192) score += 10;
      else if (sz >= 16) score += 4;
    }
    return score;
  };
  const links = [...document.querySelectorAll('link[rel~="icon" i], link[rel="apple-touch-icon" i], link[rel="apple-touch-icon-precomposed" i], link[rel="mask-icon" i]')];
  const scored = links.map((el, idx) => ({ el, idx, score: scoreLink(el) }));
  scored.sort((a, b) => (b.score - a.score) || (b.idx - a.idx));
  const out = [];
  const seen = new Set();
  for (const item of scored) {
    const raw = (item.el.getAttribute('href') || '').trim();
    if (!raw) continue;
    try {
      const resolved = new URL(raw, document.baseURI).href;
      if ((/^https?:\\/\\//i.test(resolved) || /^data:image\\//i.test(resolved) || /^chrome-extension:\\/\\//i.test(resolved) || /^blob:/i.test(resolved)) && !seen.has(resolved)) {
        seen.add(resolved);
        out.push(resolved);
      }
    } catch {}
  }
  if (/^https?:\\/\\//i.test(location.origin)) {
    const rootIco = location.origin + '/favicon.ico';
    if (!seen.has(rootIco)) out.push(rootIco);
  }
  return out.slice(0, 8);
})()`;

const FAVICON_CACHE_MAX = 300;
const FAVICON_CACHE_TTL_MS = 15 * 60 * 1000;
const FAVICON_FAIL_MAX = 400;
const FAVICON_FAIL_TTL_MS = 2 * 60 * 1000;
const FAVICON_MAX_CONCURRENT = 4;
const faviconCache = new Map();
const faviconFailCache = new Map();
const faviconInFlight = new Map();
const faviconSessionIds = new WeakMap();
let nextFaviconSessionId = 1;
let activeFaviconFetches = 0;
const faviconFetchWaiters = [];

function getFaviconSessionId(ses) {
  if (!ses || (typeof ses !== 'object' && typeof ses !== 'function')) return '0';
  let id = faviconSessionIds.get(ses);
  if (!id) {
    id = String(nextFaviconSessionId++);
    faviconSessionIds.set(ses, id);
  }
  return id;
}

function acquireFaviconFetchSlot() {
  if (activeFaviconFetches < FAVICON_MAX_CONCURRENT) {
    activeFaviconFetches++;
    return Promise.resolve();
  }
  return new Promise(resolve => faviconFetchWaiters.push(resolve));
}

function releaseFaviconFetchSlot() {
  if (faviconFetchWaiters.length) {
    const next = faviconFetchWaiters.shift();
    next();
  } else {
    activeFaviconFetches = Math.max(0, activeFaviconFetches - 1);
  }
}

function setBoundedMap(map, key, val, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > max) {
    const first = map.keys().next().value;
    map.delete(first);
  }
}

function isSupportedFaviconCandidate(u) {
  if (typeof u !== 'string' || !u) return false;
  return webURL(u) ||
    /^data:image\//i.test(u) ||
    /^chrome-extension:\/\/[a-z0-9]{16,64}\/.+/i.test(u) ||
    /^blob:https?:\/\//i.test(u);
}

function scoreFaviconCandidate(url) {
  const lower = String(url || '').toLowerCase();
  let score = 0;
  if (lower.startsWith('chrome-extension://')) score += 90;
  else if (lower.startsWith('blob:')) score += 70;
  else if (lower.startsWith('data:image/')) score += 40;
  else if (/\.svg(\?|#|$)/.test(lower)) score += 30;
  else if (/\.png(\?|#|$)/.test(lower)) score += 24;
  else if (/\.webp(\?|#|$)/.test(lower)) score += 18;
  else if (/\.jpe?g(\?|#|$)/.test(lower)) score += 10;
  else if (/\.ico(\?|#|$)/.test(lower)) score += 5;
  return score;
}

function detectImageMime(buf, contentTypeHeader = '') {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00) return 'image/x-icon';
  if (buf[0] === 0x42 && buf[1] === 0x4D) return 'image/png';
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').replace(/^\uFEFF/, '').trim().toLowerCase();
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) return null;
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'image/svg+xml';
  if (/svg\+xml/i.test(contentTypeHeader || '') && head.includes('<svg')) return 'image/svg+xml';
  return null;
}

function extractPngFromIco(buf) {
  if (!buf || buf.length < 22) return null;
  if (buf[0] !== 0x00 || buf[1] !== 0x00 || buf[2] !== 0x01 || buf[3] !== 0x00) return null;
  const count = buf.readUInt16LE(4);
  if (!count || count > 64) return null;
  let best = null;
  let bestScore = -1;
  for (let i = 0; i < count; i++) {
    const base = 6 + i * 16;
    if (base + 16 > buf.length) break;
    const w = buf[base] === 0 ? 256 : buf[base];
    const h = buf[base + 1] === 0 ? 256 : buf[base + 1];
    const size = buf.readUInt32LE(base + 8);
    const offset = buf.readUInt32LE(base + 12);
    if (size < 8 || offset < 6 || offset + size > buf.length) continue;
    const slice = buf.subarray(offset, offset + size);
    if (slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4E && slice[3] === 0x47) {
      const dim = Math.max(w, h);
      const score = (dim >= 32 && dim <= 64) ? (1000 - Math.abs(dim - 48)) : (dim > 64 ? 500 - dim : dim);
      if (score > bestScore) {
        bestScore = score;
        best = slice;
      }
    }
  }
  return best;
}

function encodeFaviconDataUrl(buf, mime) {
  if (!buf || !buf.length || !mime) return null;
  if (mime === 'image/svg+xml') {
    if (buf.length > 65536) return null;
    return 'data:image/svg+xml;base64,' + buf.toString('base64');
  }
  if (nativeImage && typeof nativeImage.createFromBuffer === 'function') {
    try {
      let img = nativeImage.createFromBuffer(buf);
      if (img.isEmpty() && mime === 'image/x-icon') {
        const pngFrame = extractPngFromIco(buf);
        if (pngFrame) img = nativeImage.createFromBuffer(pngFrame);
      }
      if (!img.isEmpty()) {
        const size = img.getSize();
        const resizeTo = maxDim => (size.width >= size.height
          ? { width: maxDim, quality: 'good' }
          : { height: maxDim, quality: 'good' });
        let finalImg = (size.width > 32 || size.height > 32)
          ? img.resize(resizeTo(32))
          : img;
        const dataUrl = finalImg.toDataURL();
        if (dataUrl.length <= 65536 && faviconURL(dataUrl)) return dataUrl;
      }
    } catch {}
  }
  if (mime === 'image/x-icon') {
    const pngFrame = extractPngFromIco(buf);
    if (pngFrame && pngFrame.length <= 65536) {
      return `data:image/png;base64,${pngFrame.toString('base64')}`;
    }
  }
  if (buf.length <= 65536 && /^image\/(?:png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon)$/i.test(mime)) {
    return `data:${mime};base64,${buf.toString('base64')}`;
  }
  return null;
}

function isPublicHttpsUrl(rawUrl) {
  if (!webURL(rawUrl)) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.localhost')) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':')) return false;
    return h.includes('.');
  } catch { return false; }
}

function getGoogleFallbackFaviconUrls(targetUrl) {
  if (!isPublicHttpsUrl(targetUrl)) return [];
  try {
    const u = new URL(targetUrl);
    const out = [];
    if (u.hostname.toLowerCase() === 'docs.google.com' && u.pathname && u.pathname !== '/') {
      out.push(`https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(u.origin + u.pathname.split('/').slice(0, 3).join('/'))}&sz=64`);
    }
    out.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`);
    return out;
  } catch { return []; }
}

function isPersistentFaviconSession(ses) {
  try {
    return Boolean(ses && typeof ses.isPersistent === 'function' && ses.isPersistent());
  } catch { return false; }
}

function getFaviconPartitionKey(ses) {
  try {
    return ses?.storagePath || 'default';
  } catch { return 'default'; }
}

function readExtensionResourceFavicon(ses, extUrl) {
  if (!ses || typeof extUrl !== 'string') return null;
  let u;
  try { u = new URL(extUrl); } catch { return null; }
  if (u.protocol !== 'chrome-extension:' || !/^[a-z0-9]{16,64}$/i.test(u.hostname)) return null;
  let all = [];
  try {
    const raw = ses.extensions?.getAllExtensions?.() || ses.getAllExtensions?.() || [];
    all = Array.isArray(raw) ? raw : Object.values(raw || {});
  } catch { return null; }
  const targetId = u.hostname.toLowerCase();
  const ext = all.find(e => e && typeof e.id === 'string' && e.id.toLowerCase() === targetId && typeof e.path === 'string' && e.path);
  if (!ext) return null;
  let relPath = '';
  try { relPath = decodeURIComponent(u.pathname || ''); } catch { return null; }
  relPath = relPath.replace(/^[/\\]+/, '');
  if (!relPath || relPath.includes('\0')) return null;
  const baseResolved = path.resolve(ext.path);
  const fullResolved = path.resolve(baseResolved, relPath);
  const relCheck = path.relative(baseResolved, fullResolved);
  if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) return null;
  try {
    if (!fs.existsSync(fullResolved)) return null;
    const st = fs.statSync(fullResolved);
    if (!st.isFile() || st.size <= 0 || st.size > 524288) return null;
    const buf = fs.readFileSync(fullResolved);
    if (!buf.length || buf.length > 524288) return null;
    const mime = detectImageMime(buf, fullResolved.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : '');
    const dataUrl = encodeFaviconDataUrl(buf, mime);
    return (dataUrl && faviconURL(dataUrl)) ? dataUrl : null;
  } catch {
    return null;
  }
}

async function fetchFaviconFromGuestPage(page, candidateUrl) {
  if (!page || (typeof page.isDestroyed === 'function' && page.isDestroyed())) return null;
  if (typeof page.executeJavaScriptInIsolatedWorld !== 'function') return null;
  const script = `(async () => {
    const url = ${JSON.stringify(candidateUrl)};
    const blobToDataUrl = blob => new Promise(resolve => {
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      } catch { resolve(null); }
    });
    if (/^(?:blob|chrome-extension):/i.test(url)) {
      try {
        const res = await fetch(url);
        if (res && res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 0 && blob.size <= 524288) {
            const dataUrl = await blobToDataUrl(blob);
            if (dataUrl && /^data:image\\//i.test(dataUrl)) return dataUrl;
          }
        }
      } catch {}
    }
    return await new Promise(resolve => {
      let done = false;
      const finish = val => { if (!done) { done = true; clearTimeout(t); resolve(val); } };
      const t = setTimeout(() => finish(null), 2000);
      try {
        const img = new Image();
        img.onload = () => {
          try {
            const w = img.naturalWidth || img.width || 64;
            const h = img.naturalHeight || img.height || 64;
            if (!w || !h) { finish(null); return; }
            const scale = Math.min(1, 64 / Math.max(w, h));
            const tw = Math.max(1, Math.round(w * scale));
            const th = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = tw;
            canvas.height = th;
            const ctx = canvas.getContext('2d');
            if (!ctx) { finish(null); return; }
            ctx.drawImage(img, 0, 0, tw, th);
            finish(canvas.toDataURL('image/png'));
          } catch { finish(null); }
        };
        img.onerror = () => finish(null);
        img.src = url;
      } catch { finish(null); }
    });
  })()`;
  try {
    const raw = await page.executeJavaScriptInIsolatedWorld(FAVICON_WORLD_ID, [{ code: script }]);
    if (typeof raw === 'string' && raw.startsWith('data:image/')) {
      return normalizeInlineFavicon(raw);
    }
  } catch {}
  return null;
}

async function fetchFaviconCandidate(ses, candidate, refererUrl, page = null) {
  if (/^data:image\//i.test(candidate)) {
    const norm = normalizeInlineFavicon(candidate);
    if (norm) return norm;
    return await fetchFaviconFromGuestPage(page, candidate);
  }
  if (/^chrome-extension:\/\//i.test(candidate)) {
    const canCache = isPersistentFaviconSession(ses);
    const cacheKey = canCache ? `${getFaviconPartitionKey(ses)}|${candidate}` : '';
    const now = Date.now();
    if (canCache) {
      const hit = faviconCache.get(cacheKey);
      if (hit && now - hit.at < FAVICON_CACHE_TTL_MS) return hit.dataUrl;
    }
    let dataUrl = readExtensionResourceFavicon(ses, candidate);
    if (!dataUrl) dataUrl = await fetchFaviconFromGuestPage(page, candidate);
    if (dataUrl && faviconURL(dataUrl)) {
      if (canCache) {
        faviconFailCache.delete(cacheKey);
        setBoundedMap(faviconCache, cacheKey, { dataUrl, at: Date.now() }, FAVICON_CACHE_MAX);
      }
      return dataUrl;
    }
    return null;
  }
  if (/^blob:/i.test(candidate)) {
    return await fetchFaviconFromGuestPage(page, candidate);
  }
  if (!webURL(candidate)) return null;
  try {
    const candUrl = new URL(candidate);
    if (isBlockedPrivateIpOrHost(candUrl.hostname)) {
      let sameOriginLocal = false;
      if (refererUrl && webURL(refererUrl)) {
        try { sameOriginLocal = new URL(refererUrl).origin === candUrl.origin; } catch {}
      }
      if (!sameOriginLocal) return null;
    }
  } catch {
    return null;
  }
  const canCache = isPersistentFaviconSession(ses);
  const cacheKey = canCache ? `${getFaviconPartitionKey(ses)}|${candidate}` : '';
  const now = Date.now();
  if (canCache) {
    const hit = faviconCache.get(cacheKey);
    if (hit && now - hit.at < FAVICON_CACHE_TTL_MS) return hit.dataUrl;
    const failAt = faviconFailCache.get(cacheKey);
    if (failAt && now - failAt < FAVICON_FAIL_TTL_MS) return null;
  }
  if (!ses || typeof ses.fetch !== 'function') return null;
  const inFlightKey = `${getFaviconSessionId(ses)}|${candidate}`;
  const existing = faviconInFlight.get(inFlightKey);
  if (existing) return existing;

  const task = (async () => {
    await acquireFaviconFetchSlot();
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), 4500);
    try {
      const headers = {
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      };
      let sameOriginRef = false;
      if (refererUrl && webURL(refererUrl)) {
        try {
          const candOrigin = new URL(candidate).origin;
          const refOrigin = new URL(refererUrl).origin;
          if (candOrigin === refOrigin) {
            headers.Referer = refOrigin + '/';
            sameOriginRef = true;
          }
        } catch {}
      }
      const fetchOpts = { headers, signal: ctrl.signal };
      if (!sameOriginRef) fetchOpts.referrerPolicy = 'no-referrer';
      const res = await ses.fetch(candidate, fetchOpts);
      if (!res || !res.ok) {
        if (canCache) setBoundedMap(faviconFailCache, cacheKey, Date.now(), FAVICON_FAIL_MAX);
        return null;
      }
      const buf = await readResponseBytesWithLimit(res, 524288);
      if (!buf || !buf.length || buf.length > 524288) {
        if (canCache) setBoundedMap(faviconFailCache, cacheKey, Date.now(), FAVICON_FAIL_MAX);
        return null;
      }
      const ct = res.headers?.get?.('content-type') || '';
      const mime = detectImageMime(buf, ct);
      const dataUrl = encodeFaviconDataUrl(buf, mime);
      if (!dataUrl || !faviconURL(dataUrl)) {
        if (canCache) setBoundedMap(faviconFailCache, cacheKey, Date.now(), FAVICON_FAIL_MAX);
        return null;
      }
      if (canCache) {
        faviconFailCache.delete(cacheKey);
        setBoundedMap(faviconCache, cacheKey, { dataUrl, at: Date.now() }, FAVICON_CACHE_MAX);
      }
      return dataUrl;
    } catch {
      if (canCache) setBoundedMap(faviconFailCache, cacheKey, Date.now(), FAVICON_FAIL_MAX);
      return null;
    } finally {
      clearTimeout(timeoutId);
      releaseFaviconFetchSlot();
    }
  })();

  faviconInFlight.set(inFlightKey, task);
  try {
    return await task;
  } finally {
    if (faviconInFlight.get(inFlightKey) === task) faviconInFlight.delete(inFlightKey);
  }
}

async function resolveFaviconForUrl(ses, targetUrl, extraCandidates = []) {
  if (!ses || !webURL(targetUrl)) return null;
  let origin = '';
  try { origin = new URL(targetUrl).origin; } catch { return null; }
  const candidates = [];
  const seen = new Set();
  const add = u => {
    if (typeof u !== 'string' || !u || seen.has(u) || candidates.length >= 12) return;
    if (webURL(u) || /^data:image\//i.test(u)) {
      seen.add(u);
      candidates.push(u);
    }
  };
  for (const u of extraCandidates) add(u);
  add(origin + '/favicon.ico');
  if (isPersistentFaviconSession(ses)) {
    for (const u of getGoogleFallbackFaviconUrls(targetUrl)) add(u);
  }
  for (const candidate of candidates) {
    const dataUrl = await fetchFaviconCandidate(ses, candidate, targetUrl);
    if (dataUrl) return dataUrl;
  }
  return null;
}

function normalizeInlineFavicon(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 1048576 || !/^data:image\//i.test(raw)) return null;
  const m = raw.match(/^data:(image\/[a-z0-9.+-]+)((?:;[a-z0-9=._+-]+)*),(.*)$/is);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const params = m[2] || '';
  const isBase64 = /;base64(?:;|$)/i.test(params);
  const body = m[3] || '';
  if (mime === 'image/svg+xml') {
    try {
      let buf;
      if (isBase64) {
        buf = Buffer.from(body.replace(/\s+/g, ''), 'base64');
      } else {
        let decoded = body;
        try { decoded = decodeURIComponent(body); } catch {}
        buf = Buffer.from(decoded, 'utf8');
      }
      if (detectImageMime(buf, 'image/svg+xml') !== 'image/svg+xml') return null;
      const out = encodeFaviconDataUrl(buf, 'image/svg+xml');
      return (out && faviconURL(out)) ? out : null;
    } catch {
      return null;
    }
  }
  if (/^image\/(?:png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon|ico|bmp)$/.test(mime)) {
    if (!isBase64) return null;
    try {
      const buf = Buffer.from(body.replace(/\s+/g, ''), 'base64');
      if (!buf.length || buf.length > 786432) return null;
      const fallbackMime = mime === 'image/jpg' ? 'image/jpeg' : (mime === 'image/ico' ? 'image/x-icon' : mime);
      const detected = detectImageMime(buf, fallbackMime);
      const out = encodeFaviconDataUrl(buf, detected || fallbackMime);
      return (out && faviconURL(out)) ? out : null;
    } catch {
      return null;
    }
  }
  return null;
}

function attachFaviconResolver(page, host) {
  let lastOrigin = '';
  let lastSentFavicon = '';
  let lastResolvedCandidateUrl = '';
  let pendingHasFresh = false;
  let pendingFavicons = [];
  let prevEventFavicons = new Set();
  let timer = null;
  let followupTimer = null;
  let resolveGen = 0;

  const clearTimers = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (followupTimer) { clearTimeout(followupTimer); followupTimer = null; }
  };

  const resolveNow = async ({ isFollowup = false } = {}) => {
    if (page.isDestroyed() || page._isAeroDevTools) return;
    const curUrl = page.getURL() || '';
    if (curUrl.startsWith('devtools://') || !webURL(curUrl)) return;
    let origin = '';
    try { origin = new URL(curUrl).origin; } catch { return; }
    if (origin !== lastOrigin) {
      if (lastOrigin) prevEventFavicons = new Set();
      lastOrigin = origin;
      lastSentFavicon = '';
      lastResolvedCandidateUrl = '';
    }
    const gen = ++resolveGen;
    pendingHasFresh = false;

    const candidates = [];
    const seen = new Set();
    const addCandidate = u => {
      if (typeof u !== 'string' || !u || seen.has(u) || candidates.length >= 12) return;
      if (isSupportedFaviconCandidate(u)) {
        seen.add(u);
        candidates.push(u);
      }
    };

    for (const u of pendingFavicons) addCandidate(u);

    let domLinks = [];
    try {
      const probed = await page.executeJavaScriptInIsolatedWorld(FAVICON_WORLD_ID, [{ code: FAVICON_DOM_PROBE_SCRIPT }]);
      if (Array.isArray(probed)) {
        domLinks = probed;
        for (const u of probed) addCandidate(u);
      }
    } catch {}

    if (isFollowup && lastSentFavicon) {
      const topDom = domLinks[0] || '';
      const isSpecialOverride = /^(?:chrome-extension|blob):/i.test(topDom) && topDom !== lastResolvedCandidateUrl;
      if (!isSpecialOverride && (!topDom || topDom === lastResolvedCandidateUrl)) {
        return;
      }
    }

    addCandidate(origin + '/favicon.ico');
    if (isPersistentFaviconSession(page.session)) {
      for (const u of getGoogleFallbackFaviconUrls(curUrl)) addCandidate(u);
    }

    for (const candidate of candidates) {
      if (gen !== resolveGen || page.isDestroyed()) return;
      const dataUrl = await fetchFaviconCandidate(page.session, candidate, curUrl, page);
      if (gen !== resolveGen || page.isDestroyed()) return;
      let nowOrigin = '';
      try { nowOrigin = new URL(page.getURL() || '').origin; } catch {}
      if (nowOrigin !== origin) return;
      if (dataUrl) {
        lastResolvedCandidateUrl = candidate;
        if (dataUrl !== lastSentFavicon && typeof host.send === 'function' && !(typeof host.isDestroyed === 'function' && host.isDestroyed())) {
          lastSentFavicon = dataUrl;
          try {
            host.send('guest-favicon', { id: page.id, url: curUrl, favicon: dataUrl });
          } catch {}
        }
        return;
      }
    }
  };

  const scheduleResolve = (delayMs = 80, opts = {}) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      resolveNow(opts).catch(() => {});
    }, delayMs);
  };

  page.on('page-favicon-updated', (_ev, favicons) => {
    if (Array.isArray(favicons) && favicons.length) {
      const fresh = [];
      for (const u of favicons) {
        if (typeof u === 'string' && u && !fresh.includes(u)) fresh.push(u);
      }
      if (!fresh.length) return;
      if (prevEventFavicons.size > 0) {
        const newlyAdded = fresh.filter(u => !prevEventFavicons.has(u));
        const existing = fresh.filter(u => prevEventFavicons.has(u));
        newlyAdded.sort((a, b) => scoreFaviconCandidate(b) - scoreFaviconCandidate(a));
        existing.sort((a, b) => scoreFaviconCandidate(b) - scoreFaviconCandidate(a));
        pendingFavicons = [...newlyAdded, ...existing].slice(0, 10);
        pendingHasFresh = newlyAdded.length > 0;
      } else {
        fresh.sort((a, b) => scoreFaviconCandidate(b) - scoreFaviconCandidate(a));
        pendingFavicons = fresh.slice(0, 10);
        pendingHasFresh = true;
      }
      prevEventFavicons = new Set(fresh);
      scheduleResolve(50);
    }
  });
  page.on('did-navigate', (_ev, url) => {
    try {
      const nextOrigin = webURL(url || '') ? new URL(url).origin : '';
      if (nextOrigin !== lastOrigin) {
        lastOrigin = nextOrigin;
        lastSentFavicon = '';
        lastResolvedCandidateUrl = '';
        pendingHasFresh = false;
        pendingFavicons = [];
        prevEventFavicons = new Set();
        clearTimers();
      }
    } catch {
      lastOrigin = '';
      lastSentFavicon = '';
      lastResolvedCandidateUrl = '';
      pendingHasFresh = false;
      pendingFavicons = [];
      prevEventFavicons = new Set();
      clearTimers();
    }
  });
  page.on('did-finish-load', () => {
    if (!lastSentFavicon || pendingHasFresh) {
      scheduleResolve(120);
    }
    if (followupTimer) clearTimeout(followupTimer);
    followupTimer = setTimeout(() => {
      followupTimer = null;
      if (!page.isDestroyed()) resolveNow({ isFollowup: true }).catch(() => {});
    }, 1000);
  });
  page.on('did-navigate-in-page', (_ev, _url, isMainFrame) => {
    if (isMainFrame) scheduleResolve(150);
  });
  page.once('destroyed', () => {
    resolveGen++;
    clearTimers();
  });
}

const PASSWORD_SYNC_SCRIPT = `(() => {
  const STORE_KEY = Symbol.for('__aeroPwdState');
  const store = globalThis[STORE_KEY] || (globalThis[STORE_KEY] = {
    installed: false,
    draft: null,
    lastUser: '',
    focusSeq: 0,
    focusedField: '',
    lastShadowScanAt: 0,
    shadowRoots: []
  });

  function getShadowRoots() {
    const now = Date.now();
    if (store.lastShadowScanAt && now - store.lastShadowScanAt < 2000) {
      return store.shadowRoots;
    }
    const roots = [];
    const seen = new Set();
    const visit = root => {
      if (!root || typeof root.getElementsByTagName !== 'function') return;
      let all = [];
      try { all = root.getElementsByTagName('*'); } catch {}
      for (let i = 0; i < all.length; i++) {
        const sr = all[i].shadowRoot;
        if (sr && !seen.has(sr)) {
          seen.add(sr);
          roots.push(sr);
          visit(sr);
        }
      }
    };
    visit(document);
    store.shadowRoots = roots;
    store.lastShadowScanAt = now;
    return roots;
  }

  function queryAllDeep(root, selector, out = []) {
    if (!root) return out;
    if (typeof root.querySelectorAll === 'function') {
      try {
        const list = root.querySelectorAll(selector);
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      } catch {}
    }
    if (root === document) {
      const srs = getShadowRoots();
      for (let i = 0; i < srs.length; i++) {
        try {
          const list = srs[i].querySelectorAll(selector);
          for (let j = 0; j < list.length; j++) out.push(list[j]);
        } catch {}
      }
    } else if (typeof root.querySelectorAll === 'function') {
      let all = [];
      try { all = root.querySelectorAll('*'); } catch {}
      for (let i = 0; i < all.length; i++) {
        const sr = all[i].shadowRoot;
        if (sr) queryAllDeep(sr, selector, out);
      }
    }
    return out;
  }

  function isVisible(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.01;
  }

  function isPasswordInput(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    if (el.type === 'password') {
      if (el.dataset) el.dataset.aeroWasPwd = '1';
      return true;
    }
    if (el.dataset?.aeroWasPwd === '1') return true;
    const ac = (el.autocomplete || '').toLowerCase();
    return ac.includes('current-password') || ac.includes('new-password');
  }

  function getHint(el) {
    return (
      (el.name || '') + ' ' +
      (el.id || '') + ' ' +
      (el.autocomplete || '') + ' ' +
      (el.placeholder || '') + ' ' +
      (el.getAttribute?.('aria-label') || '')
    ).toLowerCase();
  }

  function isUsernameCandidate(el) {
    if (!el || el.tagName !== 'INPUT' || el.disabled) return false;
    if (isPasswordInput(el)) return false;
    const type = (el.type || 'text').toLowerCase();
    if (!['email', 'tel', 'text', ''].includes(type)) return false;
    const hint = getHint(el);
    if (/(one-time-code|otp|totp|2fa|mfa|captcha|search|recherche)/.test(hint)) return false;
    return true;
  }

  function isLoginEmailInput(el) {
    if (!isUsernameCandidate(el)) return false;
    const type = (el.type || '').toLowerCase();
    const looksLikeLogin = type === 'email' || /(user|email|mail|login|ident|account|compte|pseudo|phone|tel|handle)/.test(getHint(el));
    if (!looksLikeLogin) return false;
    return isVisible(el);
  }

  function getAllPasswordInputs() {
    const raw = queryAllDeep(document, 'input');
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      if (isPasswordInput(raw[i])) out.push(raw[i]);
    }
    return out;
  }

  function findUsernameFor(pwEl) {
    const scopes = [];
    if (pwEl?.form) scopes.push(pwEl.form);
    const container = pwEl?.closest?.('form, dialog, [role="dialog"], section, main');
    if (container && !scopes.includes(container)) scopes.push(container);
    scopes.push(document);

    for (const scope of scopes) {
      const inputs = queryAllDeep(scope, 'input[type="email"], input[type="tel"], input[type="text"], input:not([type]), input[autocomplete*="username" i], input[autocomplete*="email" i]')
        .filter(isUsernameCandidate);
      const preferred = inputs.find(el => {
        if (!el.value || !String(el.value).trim()) return false;
        const type = (el.type || '').toLowerCase();
        return type === 'email' || /(user|email|mail|login|ident|account|compte|pseudo|phone|tel|handle)/.test(getHint(el));
      });
      if (preferred) return String(preferred.value).trim();

      const preceding = pwEl
        ? inputs.filter(el => el.value && String(el.value).trim() && (el.compareDocumentPosition(pwEl) & Node.DOCUMENT_POSITION_FOLLOWING)).pop()
        : null;
      if (preceding) return String(preceding.value).trim();
    }
    return store.lastUser || '';
  }

  function updateDraftFrom(pwEl, { submitted = false, submitAttempted = false } = {}) {
    if (!pwEl || !pwEl.value) return;
    const now = Date.now();
    const user = findUsernameFor(pwEl);
    if (user) store.lastUser = user;
    const prev = store.draft;
    const samePw = prev && prev.password === String(pwEl.value);
    store.draft = {
      username: user || (samePw ? prev.username : '') || store.lastUser || '',
      password: String(pwEl.value),
      submitted: Boolean(submitted || (samePw && prev.submitted)),
      submitAttemptedAt: submitAttempted ? now : (samePw ? (prev.submitAttemptedAt || 0) : 0),
      updatedAt: now
    };
  }

  function isToggleButton(el) {
    if (!el) return false;
    const meta = (
      (el.getAttribute?.('aria-label') || '') + ' ' +
      (el.getAttribute?.('title') || '') + ' ' +
      (el.getAttribute?.('name') || '') + ' ' +
      (el.id || '') + ' ' +
      (typeof el.className === 'string' ? el.className : '')
    ).toLowerCase();
    return /(show|hide|reveal|toggle|afficher|masquer|eye|visib)/.test(meta);
  }

  if (!store.installed) {
    store.installed = true;
    const onFieldEdit = e => {
      const target = e.composedPath ? e.composedPath()[0] : e.target;
      if (!target || target.tagName !== 'INPUT') return;
      if (isPasswordInput(target)) {
        if (target.value) {
          updateDraftFrom(target, { submitted: false });
        } else if (store.draft && !store.draft.submitted) {
          store.draft = null;
        }
      } else if (isUsernameCandidate(target)) {
        const val = String(target.value || '').trim();
        if (val) {
          const hint = getHint(target);
          if ((target.type || '').toLowerCase() === 'email' || /(user|email|mail|login|ident|account|compte|pseudo|phone|tel|handle)/.test(hint) || !store.lastUser) {
            store.lastUser = val;
          }
          if (store.draft && !store.draft.username) {
            store.draft.username = store.lastUser;
            store.draft.updatedAt = Date.now();
          }
        }
      }
    };
    document.addEventListener('input', onFieldEdit, true);
    document.addEventListener('change', onFieldEdit, true);

    const onFieldFocus = e => {
      const target = e.composedPath ? e.composedPath()[0] : e.target;
      if (!target || target.tagName !== 'INPUT') return;
      if (isPasswordInput(target)) {
        store.focusSeq = (store.focusSeq || 0) + 1;
        store.focusedField = 'password';
      } else if (isLoginEmailInput(target)) {
        store.focusSeq = (store.focusSeq || 0) + 1;
        store.focusedField = 'username';
      }
    };
    document.addEventListener('focusin', onFieldFocus, true);
    document.addEventListener('mousedown', onFieldFocus, true);

    document.addEventListener('submit', e => {
      const form = e.composedPath ? e.composedPath()[0] : e.target;
      const inForm = form ? queryAllDeep(form, 'input').filter(el => isPasswordInput(el) && el.value) : [];
      const filled = inForm[0] || getAllPasswordInputs().find(el => el.value);
      if (filled) updateDraftFrom(filled, { submitted: true, submitAttempted: true });
    }, true);

    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const target = e.composedPath ? e.composedPath()[0] : e.target;
      if (isPasswordInput(target) && target.value) {
        updateDraftFrom(target, { submitted: true, submitAttempted: true });
        return;
      }
      const scope = target?.form || document;
      const filled = queryAllDeep(scope, 'input').find(el => isPasswordInput(el) && el.value) ||
        getAllPasswordInputs().find(el => el.value);
      if (filled) updateDraftFrom(filled, { submitted: true, submitAttempted: true });
    }, true);

    document.addEventListener('click', e => {
      const path = e.composedPath ? e.composedPath() : [e.target];
      const actionEl = path.find(node =>
        node && node.nodeType === 1 &&
        node.matches && node.matches('button, input[type="submit"], input[type="button"], [role="button"], a')
      );
      if (!actionEl || isToggleButton(actionEl)) return;
      const filled = getAllPasswordInputs().find(el => el.value);
      if (!filled) return;
      const tag = (actionEl.tagName || '').toLowerCase();
      const type = (actionEl.getAttribute?.('type') || '').toLowerCase();
      const isExplicitSubmit =
        (tag === 'input' && type === 'submit') ||
        (tag === 'button' && (type === 'submit' || (type === '' && Boolean(filled.form && actionEl.form === filled.form))));
      updateDraftFrom(filled, { submitted: isExplicitSubmit, submitAttempted: true });
    }, true);
  }

  const allInputs = queryAllDeep(document, 'input');
  const pwInputs = allInputs.filter(isPasswordInput);
  const hasVisiblePw = pwInputs.some(isVisible);
  const hasLoginEmail = allInputs.some(isLoginEmailInput);
  const filledPw = pwInputs.find(el => el.value && isVisible(el)) || pwInputs.find(el => el.value);

  if (filledPw && filledPw.value) {
    updateDraftFrom(filledPw, { submitted: false });
  } else if (store.draft && !store.draft.submitted && !store.draft.submitAttemptedAt) {
    if (hasVisiblePw && pwInputs.every(el => !el.value)) {
      store.draft = null;
    }
  }

  const draft = store.draft;
  const liveUser = draft?.username || store.lastUser || '';
  return {
    hasVisiblePw,
    hasLoginEmail,
    hasFilledPw: Boolean(filledPw && filledPw.value),
    username: liveUser,
    password: draft?.password || '',
    submitted: Boolean(draft?.submitted),
    submitAttemptedAt: draft?.submitAttemptedAt || 0,
    focusSeq: store.focusSeq || 0,
    focusedField: store.focusedField || ''
  };
})()`;

const PASSWORD_CLEAR_SCRIPT = `(() => {
  const store = globalThis[Symbol.for('__aeroPwdState')];
  if (store) store.draft = null;
  return true;
})()`;

function attachPasswordObserver(wc, host, getGuestId = () => wc.id, hooks = {}) {
  const isSavedCredential = cred =>
    typeof hooks.isPasswordAlreadySaved === 'function' && Boolean(hooks.isPasswordAlreadySaved(cred));
  const pwdTracker = {
    draft: null,
    lastUserByHost: new Map(),
    detectedKey: '',
    lastFocusSeq: 0,
    lastEmittedKey: '',
    lastEmittedAt: 0,
    lastDraftSig: '',
    pageHasLoginForm: false,
    lastLoadEventAt: 0,
    syncTimer: null,
    followupTimers: [],
    loadFollowupTimers: []
  };

  const clearLoadFollowups = () => {
    while (pwdTracker.loadFollowupTimers.length) {
      clearTimeout(pwdTracker.loadFollowupTimers.pop());
    }
  };

  const clearTimers = () => {
    if (pwdTracker.syncTimer) {
      clearTimeout(pwdTracker.syncTimer);
      pwdTracker.syncTimer = null;
    }
    while (pwdTracker.followupTimers.length) {
      clearTimeout(pwdTracker.followupTimers.pop());
    }
    clearLoadFollowups();
  };

  const canSend = () =>
    !wc.isDestroyed() &&
    typeof host.send === 'function' &&
    !(typeof host.isDestroyed === 'function' && host.isDestroyed());

  const execAcrossFrames = async code => {
    const results = [];
    if (wc.isDestroyed()) return results;
    try {
      const mainRes = await wc.executeJavaScriptInIsolatedWorld(PASSWORD_OBSERVER_WORLD_ID, [{ code }]);
      if (mainRes) results.push(mainRes);
    } catch {}
    try {
      let mainOrigin = '';
      try { mainOrigin = new URL(wc.getURL() || '').origin; } catch {}
      const subtree = wc.mainFrame?.framesInSubtree || [];
      const subFrames = [];
      for (const frame of subtree) {
        if (!frame || frame === wc.mainFrame) continue;
        if (subFrames.length >= 5) break;
        const fUrl = frame.url || '';
        if (!webURL(fUrl)) continue;
        if (mainOrigin) {
          try { if (new URL(fUrl).origin !== mainOrigin) continue; } catch { continue; }
        } else {
          continue;
        }
        subFrames.push(frame);
      }
      if (subFrames.length) {
        const subResults = await Promise.all(
          subFrames.map(frame => {
            if (typeof frame.executeJavaScriptInIsolatedWorld === 'function') {
              return frame.executeJavaScriptInIsolatedWorld(PASSWORD_OBSERVER_WORLD_ID, [{ code }]).catch(() => null);
            }
            return frame.executeJavaScript(code).catch(() => null);
          })
        );
        for (const r of subResults) {
          if (r) results.push(r);
        }
      }
    } catch {}
    return results;
  };

  const sendDraftState = stateObj => {
    if (!canSend()) return;
    const guestId = getGuestId();
    const sig = `${guestId}|${stateObj.host || ''}|${stateObj.hasVisiblePw ? 1 : 0}|${stateObj.hasLoginEmail ? 1 : 0}|${stateObj.hasDraft ? 1 : 0}|${stateObj.username || ''}|${stateObj.password ? stateObj.password.length : 0}`;
    if (sig === pwdTracker.lastDraftSig) return;
    pwdTracker.lastDraftSig = sig;
    try {
      host.send('password-draft-state', { id: guestId, ...stateObj });
    } catch {}
  };

  const emitSubmittedDraft = draft => {
    if (!draft || !draft.password) return false;
    if (Date.now() - (draft.updatedAt || 0) > 120000) {
      pwdTracker.draft = null;
      return false;
    }
    const key = `${draft.host}\0${draft.username || ''}\0${draft.password}`;
    const now = Date.now();
    if (key === pwdTracker.lastEmittedKey && now - pwdTracker.lastEmittedAt < 8000) {
      pwdTracker.draft = null;
      return false;
    }
    pwdTracker.lastEmittedKey = key;
    pwdTracker.lastEmittedAt = now;
    const snapshot = {
      host: draft.host,
      url: draft.url || '',
      username: draft.username || '',
      password: draft.password
    };
    pwdTracker.draft = null;
    execAcrossFrames(PASSWORD_CLEAR_SCRIPT).catch(() => {});
    sendDraftState({
      host: snapshot.host,
      url: snapshot.url,
      hasVisiblePw: false,
      hasLoginEmail: false,
      hasDraft: false,
      username: '',
      password: ''
    });
    if (isSavedCredential(snapshot)) {
      return false;
    }
    if (canSend()) {
      try {
        host.send('password-form-submitted', {
          id: getGuestId(),
          host: snapshot.host,
          url: snapshot.url,
          username: snapshot.username,
          password: snapshot.password
        });
      } catch {}
    }
    return true;
  };

  const syncPasswordState = async ({ fromSubmitAction = false } = {}) => {
    if (wc.isDestroyed() || wc._isAeroDevTools) return;
    const curUrl = wc.getURL() || '';
    if (curUrl.startsWith('devtools://') || !webURL(curUrl)) return;
    let hostName = '';
    try { hostName = new URL(curUrl).hostname.toLowerCase().replace(/^www\./, ''); } catch { return; }

    const rawResults = await execAcrossFrames(PASSWORD_SYNC_SCRIPT);
    if (!rawResults.length || wc.isDestroyed()) return;

    const merged = {
      hasVisiblePw: false,
      hasLoginEmail: rawResults.some(r => Boolean(r?.hasLoginEmail)),
      hasFilledPw: false,
      username: '',
      password: '',
      submitted: false,
      submitAttemptedAt: 0,
      focusSeq: rawResults.reduce((acc, r) => acc + (r?.focusSeq || 0), 0),
      focusedField: rawResults.some(r => r?.focusedField === 'password')
        ? 'password'
        : (rawResults.some(r => r?.focusedField === 'username') ? 'username' : '')
    };
    const pwRes = rawResults.find(r => r && r.password);
    if (pwRes) {
      merged.hasVisiblePw = rawResults.some(r => Boolean(r?.hasVisiblePw));
      merged.hasFilledPw = Boolean(pwRes.hasFilledPw);
      merged.username = pwRes.username || rawResults.find(r => r?.username)?.username || '';
      merged.password = pwRes.password;
      merged.submitted = Boolean(pwRes.submitted);
      merged.submitAttemptedAt = pwRes.submitAttemptedAt || 0;
    } else {
      merged.hasVisiblePw = rawResults.some(r => Boolean(r?.hasVisiblePw));
      merged.hasFilledPw = rawResults.some(r => Boolean(r?.hasFilledPw));
      merged.username = rawResults.find(r => r?.username)?.username || '';
      merged.submitted = rawResults.some(r => Boolean(r?.submitted));
      merged.submitAttemptedAt = Math.max(0, ...rawResults.map(r => r?.submitAttemptedAt || 0));
    }

    if (merged.username) {
      pwdTracker.lastUserByHost.set(hostName, merged.username);
    }
    pwdTracker.pageHasLoginForm = Boolean(merged.hasVisiblePw || merged.hasLoginEmail || merged.password || pwdTracker.draft?.password);

    if (merged.password) {
      const prev = pwdTracker.draft;
      const sameDraft = prev && prev.host === hostName && prev.password === merged.password;
      const username = merged.username || (sameDraft ? prev.username : '') || pwdTracker.lastUserByHost.get(hostName) || '';
      if (isSavedCredential({ host: hostName, url: curUrl, username, password: merged.password })) {
        pwdTracker.draft = null;
        sendDraftState({
          host: hostName,
          url: curUrl,
          hasVisiblePw: merged.hasVisiblePw,
          hasLoginEmail: merged.hasLoginEmail,
          hasDraft: false,
          username: '',
          password: ''
        });
      } else {
        pwdTracker.draft = {
          host: hostName,
          url: curUrl,
          username,
          password: merged.password,
          submitted: Boolean(merged.submitted || (sameDraft && prev.submitted)),
          submitAttemptedAt: Math.max(merged.submitAttemptedAt || 0, sameDraft ? (prev.submitAttemptedAt || 0) : 0),
          updatedAt: Date.now()
        };
        sendDraftState({
          host: hostName,
          url: curUrl,
          hasVisiblePw: merged.hasVisiblePw,
          hasLoginEmail: merged.hasLoginEmail,
          hasDraft: true,
          username: pwdTracker.draft.username,
          password: pwdTracker.draft.password
        });
      }
    } else if (pwdTracker.draft && pwdTracker.draft.host === hostName) {
      if (pwdTracker.draft.submitted || pwdTracker.draft.submitAttemptedAt > 0 || fromSubmitAction || !merged.hasVisiblePw) {
        emitSubmittedDraft(pwdTracker.draft);
        return;
      } else if (!merged.hasFilledPw && merged.hasVisiblePw) {
        pwdTracker.draft = null;
        sendDraftState({
          host: hostName,
          url: curUrl,
          hasVisiblePw: true,
          hasLoginEmail: merged.hasLoginEmail,
          hasDraft: false,
          username: '',
          password: ''
        });
      }
    } else {
      sendDraftState({
        host: hostName,
        url: curUrl,
        hasVisiblePw: merged.hasVisiblePw,
        hasLoginEmail: merged.hasLoginEmail,
        hasDraft: false,
        username: '',
        password: ''
      });
    }

    if (pwdTracker.draft?.password && (
      merged.submitted ||
      pwdTracker.draft.submitted ||
      (!merged.hasVisiblePw && !merged.hasFilledPw && (pwdTracker.draft.submitAttemptedAt > 0 || fromSubmitAction))
    )) {
      emitSubmittedDraft(pwdTracker.draft);
      return;
    }

    const focusChanged = merged.focusSeq > pwdTracker.lastFocusSeq;
    if (focusChanged) pwdTracker.lastFocusSeq = merged.focusSeq;

    if (merged.hasVisiblePw && !merged.hasFilledPw) {
      const detKey = `${hostName}|${curUrl}`;
      if (detKey !== pwdTracker.detectedKey && canSend()) {
        pwdTracker.detectedKey = detKey;
        try {
          host.send('password-form-detected', {
            id: getGuestId(),
            host: hostName,
            reason: 'load',
            hasVisiblePw: true,
            hasLoginEmail: merged.hasLoginEmail,
            focusedField: merged.focusedField
          });
        } catch {}
      }
    }
    if (focusChanged && !merged.hasFilledPw && canSend() && (
      merged.focusedField === 'password' ||
      (merged.focusedField === 'username' && (merged.hasVisiblePw || merged.hasLoginEmail))
    )) {
      try {
        host.send('password-form-detected', {
          id: getGuestId(),
          host: hostName,
          reason: 'focus',
          hasVisiblePw: merged.hasVisiblePw,
          hasLoginEmail: merged.hasLoginEmail,
          focusedField: merged.focusedField
        });
      } catch {}
    }
  };

  const scheduleSync = (delayMs = 100, opts = {}) => {
    if (pwdTracker.syncTimer) clearTimeout(pwdTracker.syncTimer);
    pwdTracker.syncTimer = setTimeout(() => {
      pwdTracker.syncTimer = null;
      syncPasswordState(opts).catch(() => {});
    }, delayMs);
  };

  const scheduleSubmitFollowups = () => {
    while (pwdTracker.followupTimers.length) {
      clearTimeout(pwdTracker.followupTimers.pop());
    }
    for (const delay of [120, 700, 1800]) {
      pwdTracker.followupTimers.push(setTimeout(() => {
        syncPasswordState({ fromSubmitAction: true }).catch(() => {});
      }, delay));
    }
  };

  const onLoadEvent = (fromStop = false) => {
    const now = Date.now();
    if (fromStop && now - (pwdTracker.lastLoadEventAt || 0) < 200) {
      return;
    }
    pwdTracker.lastLoadEventAt = now;
    scheduleSync(80);
    clearLoadFollowups();
    pwdTracker.loadFollowupTimers.push(setTimeout(() => {
      syncPasswordState().catch(() => {});
    }, 1000));
  };

  wc.on('dom-ready', () => onLoadEvent(false));
  wc.on('did-frame-finish-load', (_event, isMainFrame) => {
    if (isMainFrame === false && !pwdTracker.pageHasLoginForm && !pwdTracker.draft) return;
    onLoadEvent(false);
  });
  wc.on('did-stop-loading', () => onLoadEvent(true));
  wc.on('did-navigate-in-page', (_event, url) => {
    if (pwdTracker.draft?.password && url && url !== pwdTracker.draft.url) {
      for (const delay of [120, 600]) {
        pwdTracker.followupTimers.push(setTimeout(() => {
          syncPasswordState({ fromSubmitAction: true }).catch(() => {});
        }, delay));
      }
    } else {
      scheduleSync(100);
    }
  });
  wc.on('will-navigate', event => {
    if (event.isMainFrame !== false) {
      if (pwdTracker.draft?.password) emitSubmittedDraft(pwdTracker.draft);
      pwdTracker.detectedKey = '';
      pwdTracker.lastFocusSeq = 0;
      pwdTracker.pageHasLoginForm = false;
    }
  });
  wc.on('did-start-navigation', event => {
    if (event.isMainFrame !== false && !event.isInPlace) {
      if (pwdTracker.draft?.password) emitSubmittedDraft(pwdTracker.draft);
      pwdTracker.detectedKey = '';
      pwdTracker.lastFocusSeq = 0;
      pwdTracker.pageHasLoginForm = false;
    }
  });
  wc.on('did-navigate', event => {
    if (event.isMainFrame !== false) {
      pwdTracker.detectedKey = '';
      pwdTracker.lastFocusSeq = 0;
      pwdTracker.pageHasLoginForm = false;
    }
  });
  wc.on('input-event', (_event, inputEvent) => {
    if (!inputEvent) return;
    const isActive = Boolean(pwdTracker.draft?.password || pwdTracker.pageHasLoginForm);
    if (!isActive) return;
    if (inputEvent.type === 'mouseDown') {
      scheduleSync(60);
    } else if (inputEvent.type === 'mouseUp' || ((inputEvent.type === 'rawKeyDown' || inputEvent.type === 'keyDown') && (inputEvent.keyCode === 'Enter' || inputEvent.keyCode === 'Return'))) {
      scheduleSubmitFollowups();
    } else if (inputEvent.type === 'keyUp') {
      scheduleSync(140);
    }
  });
  wc.once('destroyed', () => {
    clearTimers();
    pwdTracker.draft = null;
  });
}

const TOP_COLOR_PROBE_SCRIPT = `(() => {
  function parseColor(str) {
    if (!str || str === 'transparent') return null;
    const m = str.match(/rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,/\\s]+([\\d.]+))?\\s*\\)/i);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), Number.isNaN(a) ? 1 : Math.max(0, Math.min(1, a))];
  }
  function blendOver(fg, bg) {
    const a = fg[3];
    const inv = 1 - a;
    const outA = a + bg[3] * inv;
    if (outA <= 0) return [0, 0, 0, 0];
    return [
      (fg[0] * a + bg[0] * bg[3] * inv) / outA,
      (fg[1] * a + bg[1] * bg[3] * inv) / outA,
      (fg[2] * a + bg[2] * bg[3] * inv) / outA,
      outA
    ];
  }
  function dist(c1, c2) {
    return Math.abs(c1[0] - c2[0]) + Math.abs(c1[1] - c2[1]) + Math.abs(c1[2] - c2[2]);
  }
  const w = window.innerWidth || 0;
  if (w <= 0) return { r: 255, g: 255, b: 255, needsPixelCapture: false };

  const root = document.documentElement;
  const body = document.body;
  const rootCs = root ? getComputedStyle(root) : null;
  const bodyCs = body ? getComputedStyle(body) : null;
  const rootFilter = rootCs?.filter || 'none';
  const bodyFilter = bodyCs?.filter || 'none';
  const hasFilter = (rootFilter !== 'none') || (bodyFilter !== 'none');
  const hasInvert = /invert\\(/i.test(rootFilter) || /invert\\(/i.test(bodyFilter);
  const scheme = (rootCs?.colorScheme || '') + ' ' + (bodyCs?.colorScheme || '');
  const fallbackBg = /dark/i.test(scheme) && !/light/i.test(scheme) ? [18, 18, 18, 1] : [255, 255, 255, 1];

  let needsPixelCapture = hasFilter;
  const xs = [Math.round(w * 0.2), Math.round(w * 0.5), Math.round(w * 0.8)];
  const samples = xs.map(x => {
    const stack = document.elementsFromPoint ? document.elementsFromPoint(x, 3) : [];
    const layers = [];
    for (const el of stack) {
      if (el.hasAttribute && el.hasAttribute('data-aero-scrollbar')) continue;
      if (el === root || el === body) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.02) continue;
      const rect = el.getBoundingClientRect();
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && rect.top <= 6 && rect.height >= 16) {
        needsPixelCapture = true;
      }
      if ((el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'CANVAS' || el.tagName === 'PICTURE') &&
          rect.top <= 6 && rect.height >= 16 && rect.width >= 40) {
        needsPixelCapture = true;
      }
      const c = parseColor(cs.backgroundColor);
      if (c && c[3] > 0.01) {
        const effAlpha = c[3] * Math.max(0, Math.min(1, parseFloat(cs.opacity || '1')));
        layers.push([c[0], c[1], c[2], effAlpha]);
        if (effAlpha >= 0.99) break;
      }
    }
    const lastOpaque = layers.length && layers[layers.length - 1][3] >= 0.99;
    if (!lastOpaque) {
      if (bodyCs) {
        const bc = parseColor(bodyCs.backgroundColor);
        if (bc && bc[3] > 0.01) layers.push(bc);
      }
      if (rootCs) {
        const rc = parseColor(rootCs.backgroundColor);
        if (rc && rc[3] > 0.01) layers.push(rc);
      }
      layers.push(fallbackBg);
    }
    let acc = layers[layers.length - 1] || fallbackBg;
    for (let i = layers.length - 2; i >= 0; i--) {
      acc = blendOver(layers[i], acc);
    }
    return acc;
  });

  const [s0, s1, s2] = samples;
  let picked = s1;
  if (dist(s0, s2) < dist(s0, s1) && dist(s0, s2) < dist(s1, s2)) {
    picked = s0;
  }
  let r = Math.round(Math.max(0, Math.min(255, picked[0])));
  let g = Math.round(Math.max(0, Math.min(255, picked[1])));
  let b = Math.round(Math.max(0, Math.min(255, picked[2])));
  if (hasInvert && !needsPixelCapture) {
    r = 255 - r;
    g = 255 - g;
    b = 255 - b;
  }
  return { r, g, b, needsPixelCapture };
})()`;

function rgbToHex(r, g, b) {
  const clamp = n => Math.max(0, Math.min(255, Math.round(n || 0))).toString(16).padStart(2, '0');
  return '#' + clamp(r) + clamp(g) + clamp(b);
}

async function sampleGuestTopColor(page, host, tracker, force = false) {
  if (!page || page.isDestroyed() || !host || typeof host.send !== 'function') return;
  if (typeof host.isDestroyed === 'function' && host.isDestroyed()) return;

  let r = 255;
  let g = 255;
  let b = 255;
  let needsPixelCapture = false;

  try {
    if (typeof page.executeJavaScriptInIsolatedWorld === 'function') {
      const probe = await page.executeJavaScriptInIsolatedWorld(TOP_COLOR_WORLD_ID, [{ code: TOP_COLOR_PROBE_SCRIPT }]).catch(() => null);
      if (probe && typeof probe.r === 'number' && typeof probe.g === 'number' && typeof probe.b === 'number') {
        r = probe.r;
        g = probe.g;
        b = probe.b;
        needsPixelCapture = Boolean(probe.needsPixelCapture);
      }
    }
  } catch {}

  const nowCapture = Date.now();
  const canPixelCapture = needsPixelCapture &&
    typeof page.capturePage === 'function' &&
    (force || nowCapture - (tracker.lastCaptureAt || 0) >= TOP_COLOR_CAPTURE_THROTTLE_MS);
  if (canPixelCapture) {
    tracker.lastCaptureAt = nowCapture;
    try {
      const img = await page.capturePage({ x: 0, y: 1, width: 240, height: 2 }).catch(() => null);
      if (img && typeof img.toBitmap === 'function' && typeof img.getSize === 'function') {
        const size = img.getSize();
        const buf = img.toBitmap();
        if (size.width > 0 && size.height > 0 && buf && buf.length >= size.width * 4) {
          const row = Math.min(size.height - 1, Math.floor(size.height / 2));
          const fracs = [0.15, 0.32, 0.5, 0.68, 0.85];
          const pts = [];
          for (const f of fracs) {
            const px = Math.min(size.width - 1, Math.max(0, Math.floor(size.width * f)));
            const off = (row * size.width + px) * 4;
            const alpha = buf[off + 3];
            if (alpha > 200) {
              pts.push([buf[off + 2], buf[off + 1], buf[off]]);
            }
          }
          if (pts.length >= 3) {
            let best = pts[0];
            let bestScore = Infinity;
            for (const c of pts) {
              let sum = 0;
              for (const o of pts) {
                sum += Math.abs(c[0] - o[0]) + Math.abs(c[1] - o[1]) + Math.abs(c[2] - o[2]);
              }
              if (sum < bestScore) {
                bestScore = sum;
                best = c;
              }
            }
            [r, g, b] = best;
          }
        }
      }
    } catch {}
  }

  if (page.isDestroyed() || (typeof host.isDestroyed === 'function' && host.isDestroyed())) return;
  const hex = rgbToHex(r, g, b);
  if (force || hex !== tracker.lastHex) {
    tracker.lastHex = hex;
    try {
      host.send('guest-top-color', { id: page.id, color: hex });
    } catch {}
  }
}

function attachBrowserShortcutForwarding(page, host) {
  page.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const rawKey = input.key;
    const key = rawKey.toLowerCase();

    if (!input.isAutoRepeat) {
      const customAction = matchCustomShortcut(input);
      if (customAction) {
        event.preventDefault();
        host.send('page-shortcut', { key: 'custom:' + customAction, id: page.id });
        return;
      }
    }

    if (rawKey === 'Escape' && !input.control && !input.alt && !input.meta) {
      if (!input.isAutoRepeat) host.send('page-shortcut', { key: 'escape', id: page.id });
      return;
    }

    if (!input.control && !input.alt && !input.meta && !input.isAutoRepeat) {
      if (rawKey === 'BrowserBack') { event.preventDefault(); host.send('mouse-nav-command', 'back'); return; }
      if (rawKey === 'BrowserForward') { event.preventDefault(); host.send('mouse-nav-command', 'forward'); return; }
      if (rawKey === 'BrowserRefresh') { event.preventDefault(); host.send('mouse-nav-command', 'reload'); return; }
    }

    if (rawKey === 'F12' && !input.control && !input.alt && !input.meta) {
      event.preventDefault();
      if (!input.isAutoRepeat) host.send('page-shortcut', { key: 'devtools', id: page.id });
      return;
    }

    if (rawKey === 'F5' && !input.control && !input.alt && !input.meta) {
      event.preventDefault();
      if (!input.isAutoRepeat) host.send('page-shortcut', { key: input.shift ? 'hard-reload' : 'reload', id: page.id });
      return;
    }

    if (input.alt && !input.control && !input.meta && !input.shift) {
      if (key === 'arrowleft' || key === 'arrowright') {
        event.preventDefault();
        if (!input.isAutoRepeat) host.send('page-shortcut', { key: key === 'arrowleft' ? 'nav-back' : 'nav-forward', id: page.id });
      }
      return;
    }

    if (!input.control || input.meta) return;

    if (input.shift && !input.alt) {
      const shiftMap = { t: 'restore-tab', n: 'private-tab', s: 'capture', i: 'devtools', a: 'ai-sidebar', r: 'hard-reload', tab: 'prev-tab' };
      if (shiftMap[key]) {
        event.preventDefault();
        if (!input.isAutoRepeat) host.send('page-shortcut', { key: shiftMap[key], id: page.id });
      }
      return;
    }

    if (input.alt && !input.shift) {
      if (['arrowleft', 'arrowright', 'n'].includes(key)) {
        event.preventDefault();
        if (!input.isAutoRepeat) host.send('page-shortcut', { key: key === 'n' ? 'little-arc' : key, id: page.id });
      }
      return;
    }

    if (!input.shift && !input.alt) {
      if (['t', 'l', 'w', 's', 'f', 'o', 'r', 'p', 'h', 'j', 'd', 'n', 'tab'].includes(key)) {
        event.preventDefault();
        if (!input.isAutoRepeat) host.send('page-shortcut', { key, id: page.id });
        return;
      }
      if (/^[1-9]$/.test(rawKey)) {
        event.preventDefault();
        if (!input.isAutoRepeat) host.send('page-shortcut', { key: 'tab-index-' + rawKey, id: page.id });
        return;
      }
      if (['+', '=', '-', '0'].includes(rawKey)) {
        event.preventDefault();
        const zoomAction = rawKey === '0' ? 'zoom-reset' : rawKey === '-' ? 'zoom-out' : 'zoom-in';
        host.send('page-shortcut', { key: zoomAction, id: page.id });
      }
    }
  });
  page.on('before-mouse-event', (_event, mouse) => {
    if (mouse && mouse.type === 'mouseUp' && (mouse.button === 'back' || mouse.button === 'forward')) {
      host.send('mouse-nav-command', mouse.button);
    }
  });
}

// Page keyboard events do not bubble out of Electron guest views.
module.exports = function attachPageEvents(host, guests = new Set(), hooks = {}) {
  if (typeof host.setMaxListeners === 'function') host.setMaxListeners(0);
  const pendingEmbeddedApps = [];
  host.on('will-navigate', event => event.preventDefault());
  host.on('will-redirect', event => event.preventDefault());
  host.on('will-attach-webview', (event, prefs, params) => {
    const embeddedApp = parseTrustedEmbeddedAerologieUrl(params.src);
    if (embeddedApp) {
      if (params.partition !== 'persist:aero-interface' || params.preload || params.webpreferences ||
          params.nodeintegration || params.disablewebsecurity) {
        event.preventDefault();
        return;
      }
      delete prefs.preload;
      delete prefs.preloadURL;
      Object.assign(prefs, {
        preload: PWA_PRELOAD_PATH,
        nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
        contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
        webviewTag: false, plugins: false, experimentalFeatures: false
      });
      pendingEmbeddedApps.push(embeddedApp.appId);
      return;
    }
    if (!allowedAttach(params.src) || !allowedPartition(params.partition) || params.preload || params.webpreferences ||
        params.nodeintegration || params.disablewebsecurity) {
      event.preventDefault();
      return;
    }
    delete prefs.preload;
    delete prefs.preloadURL;
    Object.assign(prefs, {
      nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
      webviewTag: false, plugins: false, experimentalFeatures: false
    });
  });
  host.setWindowOpenHandler(() => ({action: 'deny'}));
  host.on('did-attach-webview', (_, page) => {
    const urlEmbedded = parseTrustedEmbeddedAerologieUrl(typeof page.getURL === 'function' ? page.getURL() : '');
    const sameAsHostSession = Boolean(page.session && host.session && page.session === host.session);
    if (urlEmbedded || (pendingEmbeddedApps.length > 0 && sameAsHostSession)) {
      const appId = urlEmbedded?.appId || pendingEmbeddedApps.shift() || '';
      if (urlEmbedded && pendingEmbeddedApps.length > 0) {
        const idx = pendingEmbeddedApps.indexOf(appId);
        if (idx >= 0) pendingEmbeddedApps.splice(idx, 1);
      }
      page._isAeroEmbeddedApp = true;
      if (appId === 'chrono' && typeof page.setBackgroundThrottling === 'function') {
        try { page.setBackgroundThrottling(false); } catch {}
      }
      page.on('will-navigate', (ev, url) => {
        if (!parseTrustedEmbeddedAerologieUrl(url)) ev.preventDefault();
      });
      page.on('will-redirect', (ev, url) => {
        if (!parseTrustedEmbeddedAerologieUrl(url)) ev.preventDefault();
      });
      page.setWindowOpenHandler(() => ({ action: 'deny' }));
      attachBrowserShortcutForwarding(page, host);
      if (typeof hooks.onEmbeddedAerologieAttach === 'function') {
        hooks.onEmbeddedAerologieAttach(page, appId);
      }
      return;
    }
    if (page._aeroPageEventsAttached) return;
    page._aeroPageEventsAttached = true;
    guests.add(page);
    if (hooks.onGuestSession && page.session) hooks.onGuestSession(page.session);
    if (hooks.onGuestAttach) hooks.onGuestAttach(page);
    require('./tab-activity').track(page);
    const isSplitActive = () => (typeof hooks.isSplitActive === 'function' ? hooks.isSplitActive() : true);
    const topColorTracker = {
      lastHex: '',
      lastRunAt: 0,
      lastCaptureAt: 0,
      inFlight: false,
      queued: false,
      queuedForce: false,
      throttleTimer: null,
      trailingTimer: null
    };
    const clearTopColorTimers = () => {
      if (topColorTracker.throttleTimer) {
        clearTimeout(topColorTracker.throttleTimer);
        topColorTracker.throttleTimer = null;
      }
      if (topColorTracker.trailingTimer) {
        clearTimeout(topColorTracker.trailingTimer);
        topColorTracker.trailingTimer = null;
      }
    };
    const runTopColorSample = (force = false) => {
      if (page.isDestroyed() || page._isAeroDevTools || (page.getURL() || '').startsWith('devtools://')) return;
      if (topColorTracker.inFlight) {
        topColorTracker.queued = true;
        topColorTracker.queuedForce = topColorTracker.queuedForce || force;
        return;
      }
      topColorTracker.inFlight = true;
      topColorTracker.lastRunAt = Date.now();
      sampleGuestTopColor(page, host, topColorTracker, force)
        .catch(() => {})
        .finally(() => {
          topColorTracker.inFlight = false;
          if (topColorTracker.queued && !page.isDestroyed()) {
            const nextForce = topColorTracker.queuedForce;
            topColorTracker.queued = false;
            topColorTracker.queuedForce = false;
            runTopColorSample(nextForce);
          }
        });
    };
    const scheduleTopColorSample = (opts = {}) => {
      if (page.isDestroyed()) return;
      const immediate = opts.immediate !== false;
      const trailing = opts.trailing === true;
      const force = opts.force === true;
      const elapsed = Date.now() - topColorTracker.lastRunAt;
      if (immediate && elapsed >= TOP_COLOR_THROTTLE_MS) {
        runTopColorSample(force);
      } else {
        if (!topColorTracker.throttleTimer) {
          const delay = Math.max(0, TOP_COLOR_THROTTLE_MS - elapsed);
          topColorTracker.throttleTimer = setTimeout(() => {
            topColorTracker.throttleTimer = null;
            runTopColorSample(force);
          }, delay);
        }
      }
      if (trailing) {
        if (topColorTracker.trailingTimer) clearTimeout(topColorTracker.trailingTimer);
        topColorTracker.trailingTimer = setTimeout(() => {
          topColorTracker.trailingTimer = null;
          runTopColorSample(false);
        }, 260);
      }
    };
    page._aeroTriggerTopColor = scheduleTopColorSample;
    for (const ev of ['dom-ready', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'did-change-theme-color']) {
      page.on(ev, () => {
        if (!isSplitActive()) return;
        scheduleTopColorSample({ immediate: true, trailing: ev === 'did-stop-loading', force: true });
      });
    }
    page.once('destroyed', () => {
      clearTopColorTimers();
      guests.delete(page);
    });
    const allowNavigate = event => {
      if (event.isMainFrame === false) return;
      const target = event.url || '';
      if (page._isAeroDevTools && target.startsWith('devtools://')) return;
      if (allowedWeb(target)) return;
      if (fileURL(target)) {
        if (page._aeroAllowedFileUrl && page._aeroAllowedFileUrl === target) {
          page._aeroAllowedFileUrl = null;
          return;
        }
        const current = (typeof page.getURL === 'function' ? page.getURL() : '') || '';
        if (!current || current === 'about:blank' || fileURL(current)) return;
      }
      event.preventDefault();
    };
    const allowRedirect = event => {
      if (event.isMainFrame === false) return;
      const target = event.url || '';
      if (page._isAeroDevTools && target.startsWith('devtools://')) return;
      if (!allowedWeb(target)) event.preventDefault();
    };
    attachPasswordObserver(page, host, () => page.id, hooks);
    attachFaviconResolver(page, host);
    page.on('will-navigate', allowNavigate);
    page.on('will-redirect', allowRedirect);
    const hasPopupDims = features => /\b(width|height)=/i.test(features || '');
    const transientFrames = new Set();

    page.setWindowOpenHandler(details => {
      const targetUrl = details.url || '';
      const isSized = hasPopupDims(details.features);
      const isBlank = targetUrl === '' || targetUrl === 'about:blank';

      // Cas A: Popup dimensionnée OAuth / SSO / paiement (conserve window.opener)
      if (isSized && (isBlank || allowed(targetUrl))) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 540,
            height: 680,
            autoHideMenuBar: true,
            parent: hooks.getParentWindow ? hooks.getParentWindow() : undefined,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false
            }
          }
        };
      }

      // Cas B: Ouverture SPA asynchrone via about:blank sans dimensions
      if (isBlank && !isSized) {
        transientFrames.add(details.frameName || '__blank__');
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            show: false,
            width: 900,
            height: 680,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false
            }
          }
        };
      }

      // Cas C: Lien target="_blank" ou window.open('https://...', '_blank') direct
      const currentUrl = (typeof page.getURL === 'function' ? page.getURL() : '') || '';
      if (webURL(targetUrl) || (fileURL(targetUrl) && fileURL(currentUrl))) {
        host.send('open-tab', targetUrl, {
          sourceId: page.id,
          disposition: details.disposition,
          features: details.features || ''
        });
      }
      return {action: 'deny'};
    });

    page.on('did-create-window', (childWin, details) => {
      const childWc = childWin.webContents;
      const key = details.frameName || '__blank__';
      const isTransient = !childWin.isVisible() && !hasPopupDims(details.features) &&
        (transientFrames.has(key) || !details.url || details.url === 'about:blank');
      transientFrames.delete(key);

      if (hooks.onGuestSession && childWc.session) hooks.onGuestSession(childWc.session);

      if (isTransient) {
        let settled = false;
        const timer = setTimeout(() => {
          if (!childWin.isDestroyed()) childWin.destroy();
        }, 8000);
        childWc.once('destroyed', () => clearTimeout(timer));

        const interceptFirstNav = (event, navUrl) => {
          const nextUrl = navUrl || event.url || '';
          if (!nextUrl || nextUrl === 'about:blank') return;
          if (!webURL(nextUrl)) {
            event.preventDefault();
            return;
          }
          if (settled) { event.preventDefault(); return; }
          settled = true;
          event.preventDefault();
          clearTimeout(timer);
          host.send('open-tab', nextUrl, {
            sourceId: page.id,
            disposition: details.disposition || 'foreground-tab'
          });
          if (!childWin.isDestroyed()) childWin.destroy();
        };
        childWc.on('will-navigate', interceptFirstNav);
        childWc.on('will-redirect', interceptFirstNav);
        childWc.setWindowOpenHandler(sub => {
          if (webURL(sub.url)) {
            host.send('open-tab', sub.url, { sourceId: page.id, disposition: sub.disposition });
          }
          return {action: 'deny'};
        });
        return;
      }

      // Cas A: Popup OAuth / SSO visible — restreindre aux URL autorisées
      const childRestrict = event => {
        if (event.isMainFrame !== false && !allowed(event.url)) event.preventDefault();
      };
      childWc.on('will-navigate', childRestrict);
      childWc.on('will-redirect', childRestrict);
      attachPasswordObserver(childWc, host, () => page.id, hooks);
      childWc.setWindowOpenHandler(sub => {
        if (webURL(sub.url)) {
          host.send('open-tab', sub.url, { sourceId: page.id, disposition: sub.disposition });
        }
        return {action: 'deny'};
      });
    });
    page.on('context-menu', (_event, params) => {
      if (hooks.onContextMenu) hooks.onContextMenu(page, params);
    });
    page.on('enter-html-full-screen', () => {
      try { host.send('guest-fullscreen', { id: page.id, active: true }); } catch {}
      if (typeof hooks.onFullscreenChange === 'function') hooks.onFullscreenChange(true);
    });
    page.on('leave-html-full-screen', () => {
      try { host.send('guest-fullscreen', { id: page.id, active: false }); } catch {}
      if (typeof hooks.onFullscreenChange === 'function') hooks.onFullscreenChange(false);
    });
    page.on('will-prevent-unload', event => {
      if (typeof hooks.onWillPreventUnload === 'function') hooks.onWillPreventUnload(page, event);
    });
    attachBrowserShortcutForwarding(page, host);
  });
};
async function fetchImageInSession(ses, imageUrl, refererUrl = '') {
  if (!ses || !webURL(imageUrl)) return null;
  return await fetchFaviconCandidate(ses, imageUrl, refererUrl, null);
}

module.exports.resolveFaviconForUrl = resolveFaviconForUrl;
module.exports.fetchImageInSession = fetchImageInSession;
module.exports.setCustomShortcuts = setCustomShortcuts;
module.exports.parseTrustedEmbeddedAerologieUrl = parseTrustedEmbeddedAerologieUrl;
module.exports.PWA_PRELOAD_PATH = PWA_PRELOAD_PATH;
