// =============================================
// AERO BROWSER — Standalone PWA App Bootstrap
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

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const rawAppId = String(params.get('app') || '').trim().toLowerCase();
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

  const body = document.getElementById('pwa-body');
  if (!body) return;

  if (app.id === 'calculatrice') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = 'pwa_calculatrice';
    surface.dataset.appId = 'calculatrice';
    body.appendChild(surface);
    if (typeof mountCalculatorSurface === 'function') {
      mountCalculatorSurface(surface, { id: 'pwa_calculatrice', url: app.url, title: app.name });
    }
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
      mountNotesSurface(surface, { id: 'pwa_notes', url: app.url, title: app.name });
    }
    window.pwaApi?.onNotesSynced?.(notes => {
      if (!Array.isArray(notes)) return;
      state.notes = notes;
      if (typeof refreshAerologieNotesSurfaces === 'function') {
        refreshAerologieNotesSurfaces();
      }
    });
    return;
  }

  if (app.id === 'pdf') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = 'pwa_pdf';
    surface.dataset.appId = 'pdf';
    body.appendChild(surface);
    if (typeof mountPdfSurface === 'function') {
      mountPdfSurface(surface, { id: 'pwa_pdf', url: app.url, title: app.name });
    }
    return;
  }

  if (app.id === 'chrono' || app.id === 'images' || app.id === 'meteo') {
    const surface = document.createElement('div');
    surface.className = 'aerologie-surface';
    surface.dataset.tabId = `pwa_${app.id}`;
    surface.dataset.appId = app.id;
    body.appendChild(surface);
    const tabStub = { id: `pwa_${app.id}`, url: app.url, title: app.name };
    if (app.id === 'chrono' && typeof mountChronoSurface === 'function') mountChronoSurface(surface, tabStub);
    else if (app.id === 'images' && typeof mountImagesSurface === 'function') mountImagesSurface(surface, tabStub);
    else if (app.id === 'meteo' && typeof mountMeteoSurface === 'function') mountMeteoSurface(surface, tabStub);
    return;
  }

  if (app.kind === 'web') {
    const wv = document.createElement('webview');
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('src', app.url);
    body.appendChild(wv);
  }
});
