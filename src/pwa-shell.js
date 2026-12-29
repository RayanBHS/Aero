// =============================================
// AERO BROWSER — Standalone & Embedded Aérologie App Bootstrap
// Lazy-loads ONLY the scripts required by the requested appId.
// =============================================

let pwaNotesSaveTimer = null;

function flushPwaNotesSave() {
  if (pwaNotesSaveTimer) {
    clearTimeout(pwaNotesSaveTimer);
    pwaNotesSaveTimer = null;
    try { window.pwaApi?.saveNotes(state.notes); } catch {}
  }
}

function saveNotes() {
  if (pwaNotesSaveTimer) clearTimeout(pwaNotesSaveTimer);
  pwaNotesSaveTimer = setTimeout(() => {
    pwaNotesSaveTimer = null;
    try { window.pwaApi?.saveNotes(state.notes); } catch {}
  }, 180);
}

window.addEventListener('beforeunload', flushPwaNotesSave);

const APP_SCRIPTS = {
  calculatrice: ['calc-engine.js', 'aerologie-apps.js'],
  notes: ['liquid-glass.js', 'easels-notes.js', 'aerologie-notes.js'],
  pdf: ['pdf-editor.js', 'pdf-reader.js'],
  chrono: ['liquid-glass.js', 'aerologie-trio.js'],
  images: ['liquid-glass.js', 'aerologie-trio.js'],
  meteo: ['liquid-glass.js', 'meteo-globe.js', 'aerologie-trio.js']
};

const loadedScripts = new Set();
function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onload = () => { loadedScripts.add(src); resolve(); };
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(s);
  });
}

function applyHostedTheme(info) {
  if (!info || typeof info !== 'object') return;
  if (typeof info.light === 'boolean') {
    document.documentElement.classList.toggle('theme-light', info.light);
  }
  if (typeof info.sidebarBg === 'string' && info.sidebarBg) {
    document.documentElement.style.setProperty('--sidebar-bg', info.sidebarBg);
  }
  if (typeof info.accent === 'string' && info.accent) {
    document.documentElement.style.setProperty('--accent', info.accent);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const rawAppId = String(params.get('app') || '').trim().toLowerCase();
  const isEmbedded = params.get('embedded') === '1';

  if (isEmbedded) {
    document.body.classList.add('is-embedded');
  }
  const initTheme = params.get('theme');
  if (initTheme === 'light' || initTheme === 'dark') {
    document.documentElement.classList.toggle('theme-light', initTheme === 'light');
  }
  const initSb = params.get('sb');
  if (initSb && /^#[0-9a-f]{3,8}$/i.test(initSb)) {
    document.documentElement.style.setProperty('--sidebar-bg', initSb);
  }

  let pendingPdfPayload = null;
  let activePdfSurface = null;

  if (isEmbedded && window.pwaApi?.onHostMessage) {
    window.pwaApi.onHostMessage('aerologie-visibility', visible => {
      const hidden = !visible;
      window.__aeroAppHidden = hidden;
      window.dispatchEvent(new CustomEvent('aero-visibility-change', { detail: { visible: Boolean(visible) } }));
    });
    window.pwaApi.onHostMessage('aerologie-theme', info => {
      applyHostedTheme(info);
    });
    window.pwaApi.onHostMessage('aerologie-open-pdf', payload => {
      if (!payload) return;
      if (activePdfSurface && typeof activePdfSurface._aeroPdfLoadSource === 'function') {
        activePdfSurface._aeroPdfLoadSource(payload);
      } else {
        pendingPdfPayload = payload;
      }
    });
  }

  // Forward toast messages to host browser shell in embedded mode when available
  if (isEmbedded && typeof window.showToast !== 'function') {
    window.showToast = msg => {
      try { window.pwaApi?.notifyHost?.('aerologie-toast', String(msg || '')); } catch {}
    };
  }

  const app = (typeof getAerologieAppById === 'function') ? getAerologieAppById(rawAppId) : null;
  if (!app) {
    document.title = 'Aero App';
    return;
  }

  const displayName = app.tileLabel || app.name;
  document.title = displayName;
  const titleEl = document.getElementById('pwa-title');
  const iconEl = document.getElementById('pwa-icon');
  if (titleEl) titleEl.textContent = displayName;
  if (iconEl) iconEl.innerHTML = app.iconSvg || '';

  if (!isEmbedded) {
    document.getElementById('pwa-btn-open-aero')?.addEventListener('click', () => {
      flushPwaNotesSave();
      window.pwaApi?.windowAction('open-in-aero');
    });
    document.getElementById('pwa-btn-min')?.addEventListener('click', () => window.pwaApi?.windowAction('minimize'));
    document.getElementById('pwa-btn-max')?.addEventListener('click', () => window.pwaApi?.windowAction('maximize'));
    document.getElementById('pwa-btn-close')?.addEventListener('click', () => {
      flushPwaNotesSave();
      window.pwaApi?.windowAction('close');
    });
  }

  const body = document.getElementById('pwa-body');
  if (!body) return;

  const scripts = APP_SCRIPTS[app.id] || [];
  for (const src of scripts) {
    try { await loadScriptOnce(src); } catch (err) { console.error(err); }
  }

  const notifyReady = () => {
    if (isEmbedded) {
      try { window.pwaApi?.notifyHost?.('aerologie-ready', { appId: app.id }); } catch {}
    }
  };

  let activeCleanup = null;
  const runCleanup = () => {
    if (typeof activeCleanup === 'function') {
      const fn = activeCleanup;
      activeCleanup = null;
      try { fn(); } catch {}
    }
  };
  window.addEventListener('pagehide', runCleanup);
  window.addEventListener('beforeunload', runCleanup);

  if (app.id === 'calculatrice') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = 'pwa_calculatrice';
    surface.dataset.appId = 'calculatrice';
    body.appendChild(surface);
    if (typeof mountCalculatorSurface === 'function') {
      const c = mountCalculatorSurface(surface, { id: 'pwa_calculatrice', url: app.url, title: app.name });
      if (typeof c === 'function') activeCleanup = c;
    }
    notifyReady();
    return;
  }

  if (app.id === 'notes') {
    try {
      const loaded = await window.pwaApi?.loadNotes();
      if (Array.isArray(loaded)) state.notes = loaded;
    } catch {}
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = 'pwa_notes';
    surface.dataset.appId = 'notes';
    body.appendChild(surface);
    if (typeof mountNotesSurface === 'function') {
      const c = mountNotesSurface(surface, { id: 'pwa_notes', url: app.url, title: app.name });
      if (typeof c === 'function') activeCleanup = c;
    }
    window.pwaApi?.onNotesSynced?.(notes => {
      if (!Array.isArray(notes)) return;
      state.notes = notes;
      if (typeof refreshAerologieNotesSurfaces === 'function') {
        refreshAerologieNotesSurfaces();
      }
    });
    notifyReady();
    return;
  }

  if (app.id === 'pdf') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = 'pwa_pdf';
    surface.dataset.appId = 'pdf';
    body.appendChild(surface);
    activePdfSurface = surface;
    if (typeof mountPdfSurface === 'function') {
      const c = mountPdfSurface(surface, { id: 'pwa_pdf', url: app.url, title: app.name });
      if (typeof c === 'function') activeCleanup = c;
    }
    if (pendingPdfPayload && typeof surface._aeroPdfLoadSource === 'function') {
      const q = pendingPdfPayload;
      pendingPdfPayload = null;
      surface._aeroPdfLoadSource(q);
    }
    notifyReady();
    return;
  }

  if (app.id === 'chrono' || app.id === 'images' || app.id === 'meteo') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = `pwa_${app.id}`;
    surface.dataset.appId = app.id;
    body.appendChild(surface);
    const tabStub = { id: `pwa_${app.id}`, url: app.url, title: app.name };
    let c = null;
    if (app.id === 'chrono' && typeof mountChronoSurface === 'function') c = mountChronoSurface(surface, tabStub);
    else if (app.id === 'images' && typeof mountImagesSurface === 'function') c = mountImagesSurface(surface, tabStub);
    else if (app.id === 'meteo' && typeof mountMeteoSurface === 'function') c = mountMeteoSurface(surface, tabStub);
    if (typeof c === 'function') activeCleanup = c;
    notifyReady();
    return;
  }

  if (app.kind === 'web') {
    const wv = document.createElement('webview');
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('src', app.url);
    body.appendChild(wv);
  }
});
