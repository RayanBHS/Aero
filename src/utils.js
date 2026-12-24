// =============================================
// AERO BROWSER — UI & System Utilities
// =============================================

// --- LUMINANCE & AUTO-CONTRAST (WCAG) ---
function getRelativeLuminance(hex) {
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

function applySpaceColor(spaceIndex) {
  const space = SPACES[spaceIndex];
  if (!space) return;
  const root = document.documentElement;
  root.style.setProperty('--space-color', space.color);
  root.style.setProperty('--space-color-rgb', space.rgb);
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
function parseAddress(value) {
  const input = value.trim();
  if (!input || /\s/.test(input)) return null;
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

function addToHistory(title, url, isPrivate = false) {
  if (isPrivate || !url || url.startsWith('about:')) return;
  state.history = state.history.filter(h => h.url !== url);
  state.history.unshift({ title: title || url, url, timestamp: Date.now() });
  if (state.history.length > 200) state.history.pop();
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
    const ordinary = tab => !tab.pinned && !tab.favorite && !tab.private;
    const views = new Map([...document.querySelectorAll('webview')].map(view => [view.dataset.id, view]));
    const live = state.tabs.filter(t => ordinary(t) && views.has(t.id)).sort((a,b) => b.lastAccessed - a.lastAccessed);
    const excess = new Set(settings.liveTabLimit ? live.slice(settings.liveTabLimit) : []);
    function action(tab) {
      if (!ordinary(tab) || visible(tab)) return;
      const idle = now - tab.lastAccessed;
      if (settings.archiveEnabled && settings.archiveTimeHours > 0 && idle > settings.archiveTimeHours * 3600000) return 'archive';
      if (settings.tabSuspendEnabled && views.has(tab.id) &&
          (idle >= settings.suspendTimeMinutes * 60000 || (excess.has(tab) && idle >= 120000))) return 'sleep';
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
