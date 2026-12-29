// =============================================
// AERO BROWSER — UI & System Utilities
// =============================================

// --- LUMINANCE & AUTO-CONTRAST (WCAG) ---
function getRelativeLuminance(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(String(hex || ''))) return 0;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const sR = r <= 0.03928 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
  const sG = g <= 0.03928 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4);
  const sB = b <= 0.03928 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4);
  return 0.2126 * sR + 0.7152 * sG + 0.0722 * sB;
}

function isDarkBackground(hex) {
  return getRelativeLuminance(hex) < 0.35;
}

function applySidebarTheme(bgHex) {
  const root = document.documentElement;
  root.style.setProperty('--sidebar-bg', bgHex);
  const dark = isDarkBackground(bgHex);
  root.classList.toggle('theme-light', !dark);
  if (typeof syncAerologieThemeToViews === 'function') syncAerologieThemeToViews();
  root.style.setProperty('--content-bg', dark ? '#000000' : '#ffffff');

  if (dark) {
    root.style.setProperty('--sb-text', '#ececf4');
    root.style.setProperty('--sb-text-muted', 'rgba(255,255,255,0.72)');
    root.style.setProperty('--sb-text-dim', 'rgba(255,255,255,0.48)');
    root.style.setProperty('--sb-border', 'rgba(255,255,255,0.08)');
    root.style.setProperty('--sb-divider', 'rgba(255,255,255,0.14)');
    root.style.setProperty('--sb-hover', 'rgba(255,255,255,0.08)');
    root.style.setProperty('--sb-active', 'rgba(255,255,255,0.16)');
    root.style.setProperty('--sb-input', 'rgba(0,0,0,0.2)');
    root.style.setProperty('--sb-overlay', 'rgba(255,255,255,0.07)');

    root.style.setProperty('--popup-bg', '#272a36');
    root.style.setProperty('--popup-surface', 'rgba(255,255,255,0.065)');
    root.style.setProperty('--popup-hover', 'rgba(255,255,255,0.08)');
    root.style.setProperty('--popup-selected', 'rgba(255,255,255,0.12)');
    root.style.setProperty('--popup-text', '#f2f3f8');
    root.style.setProperty('--popup-text-muted', 'rgba(255,255,255,0.62)');
    root.style.setProperty('--popup-text-dim', 'rgba(255,255,255,0.40)');
    root.style.setProperty('--popup-pill', 'rgba(255,255,255,0.09)');
    root.style.setProperty('--popup-shadow', '0 28px 70px rgba(6,8,16,0.48)');
  } else {
    root.style.setProperty('--sb-text', '#1a1a1a');
    root.style.setProperty('--sb-text-muted', 'rgba(0,0,0,0.6)');
    root.style.setProperty('--sb-text-dim', 'rgba(0,0,0,0.45)');
    root.style.setProperty('--sb-border', 'rgba(0,0,0,0.09)');
    root.style.setProperty('--sb-divider', 'rgba(0,0,0,0.13)');
    root.style.setProperty('--sb-hover', 'rgba(0,0,0,0.06)');
    root.style.setProperty('--sb-active', 'rgba(0,0,0,0.1)');
    root.style.setProperty('--sb-input', 'rgba(0,0,0,0.06)');
    root.style.setProperty('--sb-overlay', 'rgba(0,0,0,0.04)');

    root.style.setProperty('--popup-bg', '#f6f5f0');
    root.style.setProperty('--popup-surface', 'rgba(18,20,28,0.05)');
    root.style.setProperty('--popup-hover', 'rgba(18,20,28,0.06)');
    root.style.setProperty('--popup-selected', 'rgba(18,20,28,0.095)');
    root.style.setProperty('--popup-text', '#181a24');
    root.style.setProperty('--popup-text-muted', 'rgba(24,26,36,0.62)');
    root.style.setProperty('--popup-text-dim', 'rgba(24,26,36,0.44)');
    root.style.setProperty('--popup-pill', 'rgba(24,26,36,0.07)');
    root.style.setProperty('--popup-shadow', '0 24px 60px rgba(18,20,28,0.18)');
  }
}

function hexToHsl(hex) {
  const clean = String(hex || '#6366f1').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return { h: 239, s: 84, l: 67 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d) + (g < b ? 6 : 0); break;
      case g: h = ((b - r) / d) + 2; break;
      case b: h = ((r - g) / d) + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h, s, l) {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function computeSpaceHaloPalette(hex) {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const { h, s, l } = hexToHsl(hex);
  const c1 = hslToHex(h, clamp(s, 58, 86), clamp(l, 48, 62));
  const c2 = hslToHex(h + 34, clamp(s * 0.94, 52, 82), clamp(l + 4, 50, 66));
  const c3 = hslToHex(h - 38, clamp(s * 0.92, 50, 80), clamp(l + 6, 52, 68));
  return [c1, c2, c3];
}

function applySpaceColor(spaceIndex) {
  const space = SPACES[spaceIndex];
  if (!space) return;
  const root = document.documentElement;
  root.style.setProperty('--space-color', space.color);
  root.style.setProperty('--space-color-rgb', space.rgb);
  const [c1, c2, c3] = computeSpaceHaloPalette(space.color);
  root.style.setProperty('--ntp-halo-1', c1);
  root.style.setProperty('--ntp-halo-2', c2);
  root.style.setProperty('--ntp-halo-3', c3);
  window.api.send('set-space-color', { color: space.color });
}

// --- TOAST NOTIFICATIONS (Animelink borderless capsules + deduplication) ---
function scheduleToastDismiss(toast) {
  if (toast._hideTimer) clearTimeout(toast._hideTimer);
  if (toast._removeTimer) clearTimeout(toast._removeTimer);
  toast.classList.remove('is-leaving');
  toast._hideTimer = setTimeout(() => {
    toast.classList.add('is-leaving');
    toast._removeTimer = setTimeout(() => toast.remove(), 220);
  }, 3200);
}

function showToast(msg, kind) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const message = String(msg ?? '').trim();
  if (!message) return;

  const isError = kind === 'error' || (kind !== 'success' && /(erreur|impossible|échec|introuvable|aucun|ne peut pas|maximum|ouvrez deux|invalide|refusé)/i.test(message));

  const existing = [...container.querySelectorAll('.toast')].find(el => el.dataset.msg === message);
  if (existing) {
    existing.classList.toggle('toast--error', isError);
    existing.classList.toggle('toast--success', !isError);
    existing.classList.remove('is-leaving');
    scheduleToastDismiss(existing);
    return existing;
  }

  const toast = document.createElement('div');
  toast.className = `toast ${isError ? 'toast--error' : 'toast--success'}`;
  toast.dataset.msg = message;
  toast.setAttribute('role', isError ? 'alert' : 'status');

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.innerHTML = isError
    ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
    : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  toast.appendChild(icon);

  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;
  toast.appendChild(text);

  container.appendChild(toast);
  while (container.children.length > 4) {
    const oldest = container.firstElementChild;
    if (oldest._hideTimer) clearTimeout(oldest._hideTimer);
    if (oldest._removeTimer) clearTimeout(oldest._removeTimer);
    oldest.remove();
  }
  scheduleToastDismiss(toast);
  return toast;
}

// --- USER AGENT ---
function applyUserAgentToWebview(wv) {
  const ua = state.settings.userAgent || 'default';
  if (ua === 'chrome') {
    wv.setAttribute('useragent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
  } else if (ua === 'firefox') {
    wv.setAttribute('useragent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0');
  } else if (ua === 'safari') {
    wv.setAttribute('useragent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15');
  } else if (ua === 'iphone') {
    wv.setAttribute('useragent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  } else if (ua === 'googlebot') {
    wv.setAttribute('useragent', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
  } else {
    wv.removeAttribute('useragent');
  }
}

// --- URL & HISTORY HELPERS ---
function parseLocalFileAddress(value) {
  let s = String(value || '').trim();
  if (!s || /[\x00-\x1f]/.test(s)) return null;
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1).trim();
  }
  if (!s || /[\x00-\x1f]/.test(s)) return null;
  try {
    if (/^file:\/\//i.test(s)) {
      const url = new URL(s.replace(/\\/g, '/'));
      if (url.protocol !== 'file:' || url.username || url.password) return null;
      const host = url.hostname.toLowerCase();
      if (host !== '' && host !== 'localhost') return null;
      return url.href;
    }
    if (/^[a-zA-Z]:[\\/]/.test(s)) {
      const drive = s.slice(0, 2);
      const rest = s.slice(2).replace(/\\/g, '/').replace(/^\/+/, '');
      const encoded = rest ? rest.split('/').filter(Boolean).map(encodeURIComponent).join('/') : '';
      const url = new URL(`file:///${drive}/${encoded}`);
      return url.protocol === 'file:' ? url.href : null;
    }
    if (/^\/[^/\s]/.test(s) && (s.indexOf('/', 1) !== -1 || /\.[a-z0-9]{1,8}$/i.test(s))) {
      const encoded = s.replace(/^\/+/, '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
      const url = new URL(`file:///${encoded}`);
      return url.protocol === 'file:' ? url.href : null;
    }
  } catch { return null; }
  return null;
}

function formatLocalFileDisplay(fileUrl) {
  try {
    const u = new URL(fileUrl);
    if (u.protocol !== 'file:') return { pathText: fileUrl, fileName: fileUrl };
    let decoded;
    try { decoded = decodeURIComponent(u.pathname); } catch { decoded = u.pathname; }
    if (/^\/[a-zA-Z]:/.test(decoded)) decoded = decoded.slice(1);
    const segments = decoded.split('/').filter(Boolean);
    const fileName = segments.length ? segments[segments.length - 1] : decoded;
    return { pathText: decoded, fileName: fileName || 'Fichier local' };
  } catch {
    return { pathText: fileUrl, fileName: 'Fichier local' };
  }
}

function parseAddress(value) {
  if (typeof value !== 'string') return null;
  const local = parseLocalFileAddress(value);
  if (local) return local;
  const input = value.trim();
  if (!input || /\s/.test(input)) return null;
  if (typeof resolveAerologieAddress === 'function') {
    const appUrl = resolveAerologieAddress(input);
    if (appUrl) return appUrl;
  }
  if (input.toLowerCase() === 'about:blank') return 'about:blank';
  try {
    const explicit = /^https?:\/\//i.test(input);
    const url = new URL(explicit ? input : 'https://' + input);
    if (url.username || url.password) return null;
    if (!explicit) {
      if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) url.protocol = 'http:';
      else if (!url.hostname.includes('.')) return null;
    }
    return url.href;
  } catch { return null; }
}

function isInputUrl(value) { return !!parseAddress(value); }

function formatUrl(val) {
  let url = val.trim();
  const address = parseAddress(url);
  if (address) return address;
  {
    const se = state.settings.searchEngine || 'google';
    let seUrl = 'https://www.google.com/search?q=';
    if (se === 'duckduckgo') seUrl = 'https://duckduckgo.com/?q=';
    else if (se === 'bing') seUrl = 'https://www.bing.com/search?q=';
    else if (se === 'qwant') seUrl = 'https://www.qwant.com/?q=';
    url = seUrl + encodeURIComponent(url);
  }
  return url;
}

function extractSearchQueryFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const isGoogle = /(^|\.)google\.[a-z.]+$/.test(host) && u.pathname.startsWith('/search');
    const isDdg = host === 'duckduckgo.com';
    const isBing = host === 'bing.com' && u.pathname.startsWith('/search');
    const isQwant = host === 'qwant.com';
    if (!isGoogle && !isDdg && !isBing && !isQwant) return '';
    return (u.searchParams.get('q') || '').trim().slice(0, 240);
  } catch {
    return '';
  }
}

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem('aero_search_history');
    if (!raw) { state.searchHistory = []; return; }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) { state.searchHistory = []; return; }
    state.searchHistory = parsed
      .filter(it => it && typeof it.query === 'string' && it.query.trim())
      .slice(0, 30)
      .map(it => ({
        query: it.query.trim().slice(0, 240),
        engine: typeof it.engine === 'string' ? it.engine : 'google',
        timestamp: Number.isFinite(it.timestamp) ? it.timestamp : Date.now()
      }));
  } catch {
    state.searchHistory = [];
  }
}

function saveSearchHistory() {
  try {
    localStorage.setItem('aero_search_history', JSON.stringify((state.searchHistory || []).slice(0, 30)));
  } catch {}
}

function recordSearchQuery(rawQuery, isPrivate = false) {
  if (isPrivate) return;
  const query = String(rawQuery || '').trim().slice(0, 240);
  if (!query) return;
  if (!Array.isArray(state.searchHistory)) state.searchHistory = [];
  const lower = query.toLowerCase();
  state.searchHistory = state.searchHistory.filter(it => it.query.toLowerCase() !== lower);
  state.searchHistory.unshift({
    query,
    engine: state.settings.searchEngine || 'google',
    timestamp: Date.now()
  });
  if (state.searchHistory.length > 30) state.searchHistory.length = 30;
  saveSearchHistory();
}

function removeSearchHistoryItem(query) {
  const lower = String(query || '').trim().toLowerCase();
  if (!Array.isArray(state.searchHistory)) return;
  state.searchHistory = state.searchHistory.filter(it => it.query.toLowerCase() !== lower);
  saveSearchHistory();
}

function clearSearchHistory() {
  state.searchHistory = [];
  saveSearchHistory();
}

function addToHistory(title, url, isPrivate = false, favicon = null) {
  if (isPrivate || !url || url.startsWith('about:') || url.startsWith('aero:')) return;
  const q = extractSearchQueryFromUrl(url);
  if (q) recordSearchQuery(q, false);
  const prev = state.history.find(h => h.url === url);
  const candidateFav = favicon || prev?.favicon || null;
  const bestFav = typeof getCachedFaviconForUrl === 'function'
    ? getCachedFaviconForUrl(url, candidateFav)
    : candidateFav;
  state.history = state.history.filter(h => h.url !== url);
  const entry = { title: title || url, url, timestamp: Date.now() };
  if (bestFav && (typeof isSafeFaviconUrl !== 'function' || isSafeFaviconUrl(bestFav))) {
    entry.favicon = bestFav;
  }
  state.history.unshift(entry);
  if (state.history.length > 500) state.history.length = 500;
  saveHistory();
}

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'maintenant';
  if (minutes < 60) return minutes + 'min';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h';
  const days = Math.floor(hours / 24);
  return days + 'j';
}

function formatBytes(bytes, decimals = 1) {
  if (bytes === 0) return '0 Octets';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Octets', 'KO', 'MO', 'GO', 'TO'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// --- BACKGROUND ROUTINES ---
function startBackgroundRoutines() {
  setInterval(runMaintenance, 30000);
}

let maintaining = false;
async function runMaintenance() {
  if (maintaining) return;
  maintaining = true;
  try {
    const now = Date.now();
    const settings = state.settings;
    const visibleIds = new Set(Object.values(state.activeTabId).filter(Boolean));
    const visible = tab => visibleIds.has(tab.id);
    const ordinary = tab => !tab.pinned && !tab.favorite && !tab.private && !tab.keepActive;
    const views = new Map([...document.querySelectorAll('webview')].map(view => [view.dataset.id, view]));
    const suspendMin = Number.isFinite(settings.suspendTimeMinutes) && settings.suspendTimeMinutes > 0
      ? settings.suspendTimeMinutes
      : 15;
    const live = state.tabs.filter(t => ordinary(t) && views.has(t.id)).sort((a,b) => b.lastAccessed - a.lastAccessed);
    const excess = new Set(settings.liveTabLimit > 0 ? live.slice(settings.liveTabLimit) : []);
    function action(tab) {
      if (!ordinary(tab) || visible(tab)) return;
      const idle = now - tab.lastAccessed;
      if (settings.archiveEnabled && settings.archiveTimeHours > 0 && idle > settings.archiveTimeHours * 3600000) return 'archive';
      if (settings.tabSuspendEnabled && views.has(tab.id) &&
          (idle >= suspendMin * 60000 || (excess.has(tab) && idle >= 120000))) return 'sleep';
    }
    const candidates = state.tabs.filter(action);
    let changed = false;
    const archived = new Set();
    for (let i = 0; i < candidates.length; i += 16) {
      const batch = candidates.slice(i, i + 16);
      const ids = new Map();
      for (const tab of batch) {
        try {
          const view = views.get(tab.id);
          if (view) ids.set(tab, view.getWebContentsId());
        } catch { /* Still attaching. */ }
      }
      const allowed = ids.size ? await window.api.invoke('sleepable-pages', [...ids.values()]) : [];
      for (const tab of batch) {
        const next = action(tab);
        if (!next || !state.tabs.includes(tab)) continue;
        const view = views.get(tab.id);
        if (view) {
          if (!allowed?.includes(ids.get(tab)) || !view.isConnected || !view.classList.contains('offscreen-tab')) continue;
          if (typeof unregisterWebviewIndex === 'function') unregisterWebviewIndex(tab.id, view);
          view.remove();
        }
        if (next === 'archive') archived.add(tab);
        else {
          tab.sleeping = true;
          document.querySelector('#sidebar [data-id="' + tab.id + '"]')?.classList.add('sleeping');
        }
        changed = true;
      }
    }
    if (archived.size) {
      state.tabs = state.tabs.filter(t => !archived.has(t));
      renderTabs();
    }
    if (changed) saveTabs();
  } finally { maintaining = false; }
}

// --- AERO IN-APP CONFIRM DIALOG (replaces native Windows confirm()) ---
let aeroConfirmCleanup = null;
function showAeroConfirm({ title = 'Confirmer', message = '', confirmLabel = 'Confirmer', cancelLabel = 'Annuler', danger = false } = {}) {
  const modal = document.getElementById('aero-confirm-modal');
  const titleEl = document.getElementById('aero-confirm-title');
  const msgEl = document.getElementById('aero-confirm-message');
  const iconEl = document.getElementById('aero-confirm-icon');
  const okBtn = document.getElementById('aero-confirm-ok');
  const cancelBtn = document.getElementById('aero-confirm-cancel');
  if (!modal || !titleEl || !msgEl || !okBtn || !cancelBtn) {
    return Promise.resolve(false);
  }
  if (typeof aeroConfirmCleanup === 'function') {
    aeroConfirmCleanup(false);
  }
  titleEl.textContent = title;
  msgEl.textContent = message;
  okBtn.textContent = confirmLabel;
  cancelBtn.textContent = cancelLabel;
  iconEl?.classList.toggle('is-danger', Boolean(danger));
  okBtn.classList.toggle('is-danger', Boolean(danger));
  modal.classList.add('show');

  return new Promise(resolve => {
    let settled = false;
    const settle = result => {
      if (settled) return;
      settled = true;
      aeroConfirmCleanup = null;
      modal.classList.remove('show');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKeydown, true);
      resolve(Boolean(result));
    };
    const onOk = () => settle(true);
    const onCancel = () => settle(false);
    const onBackdrop = e => { if (e.target === modal) settle(false); };
    const onKeydown = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        settle(false);
      } else if (e.key === 'Enter' && document.activeElement !== cancelBtn) {
        e.preventDefault();
        e.stopPropagation();
        settle(true);
      }
    };
    aeroConfirmCleanup = settle;
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKeydown, true);
    requestAnimationFrame(() => (danger ? cancelBtn : okBtn).focus());
  });
}
