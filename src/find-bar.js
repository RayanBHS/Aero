// =============================================
// AERO BROWSER — Find in Page (Ctrl+F), Ask on Page & Per-Site Zoom
// =============================================

const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
let lastFindQuery = '';

function openFindBar() {
  const bar = document.getElementById('find-bar');
  const input = document.getElementById('find-input');
  if (!bar || !input) return;
  bar.classList.add('show');
  input.focus();
  input.select();
  if (input.value.trim()) triggerFind(input.value.trim(), true, false);
}

function closeFindBar() {
  const bar = document.getElementById('find-bar');
  if (!bar || !bar.classList.contains('show')) return false;
  bar.classList.remove('show');
  const answerBox = document.getElementById('find-ai-answer');
  if (answerBox) {
    answerBox.classList.add('hidden');
    answerBox.textContent = '';
  }
  const wv = getActiveWebview(getFocusedPanel());
  if (wv) {
    try { wv.stopFindInPage('clearSelection'); } catch {}
  }
  lastFindQuery = '';
  return true;
}

function triggerFind(query, forward = true, findNext = false) {
  const countEl = document.getElementById('find-count');
  const wv = getActiveWebview(getFocusedPanel());
  if (!wv || !query) {
    if (countEl) countEl.textContent = '0 / 0';
    if (wv) { try { wv.stopFindInPage('clearSelection'); } catch {} }
    lastFindQuery = '';
    return;
  }
  try {
    const isNext = findNext && query === lastFindQuery;
    lastFindQuery = query;
    wv.findInPage(query, { forward, findNext: isNext });
  } catch {}
}

function onFoundInPageResult(tabId, result) {
  const activeId = state.activeTabId[getFocusedPanel()];
  if (tabId !== activeId || !result) return;
  const countEl = document.getElementById('find-count');
  if (countEl && typeof result.matches === 'number') {
    const ord = result.matches > 0 ? result.activeMatchOrdinal : 0;
    countEl.textContent = `${ord} / ${result.matches}`;
  }
}

async function askOnCurrentPage(question) {
  const answerBox = document.getElementById('find-ai-answer');
  const q = (question || document.getElementById('find-input')?.value || '').trim();
  if (!answerBox || !q) return;
  const wv = getActiveWebview(getFocusedPanel());
  if (!wv) {
    answerBox.textContent = 'Aucune page active à analyser.';
    answerBox.classList.remove('hidden');
    return;
  }
  answerBox.textContent = 'Analyse de la page en cours…';
  answerBox.classList.remove('hidden');
  try {
    const guestId = wv.getWebContentsId();
    const pageText = await window.api.invoke('query-page-text', guestId);
    const answer = typeof answerQuestionOnText === 'function'
      ? await answerQuestionOnText(q, pageText)
      : 'Module Aero Max indisponible.';
    answerBox.textContent = answer;
  } catch {
    answerBox.textContent = 'Impossible de lire le contenu de cette page.';
  }
}

function setupFindBar() {
  const input = document.getElementById('find-input');
  if (!input) return;
  input.addEventListener('input', () => {
    const val = input.value.trim();
    document.getElementById('find-ai-answer')?.classList.add('hidden');
    triggerFind(val, true, false);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeFindBar();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      if (e.ctrlKey || val.endsWith('?')) {
        askOnCurrentPage(val);
      } else {
        triggerFind(val, !e.shiftKey, true);
      }
    }
  });
  document.getElementById('find-prev-btn')?.addEventListener('click', () => {
    triggerFind(input.value.trim(), false, true);
  });
  document.getElementById('find-next-btn')?.addEventListener('click', () => {
    triggerFind(input.value.trim(), true, true);
  });
  document.getElementById('find-ask-btn')?.addEventListener('click', () => {
    askOnCurrentPage(input.value.trim());
  });
  document.getElementById('find-close-btn')?.addEventListener('click', closeFindBar);
}

// --- PER-SITE ZOOM ---
function hostForUrl(url) {
  try {
    const u = new URL(url);
    return /^https?:$/i.test(u.protocol) ? u.hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

function getZoomForUrl(url) {
  const host = hostForUrl(url);
  if (!host || !state.settings.siteZoom) return 1.0;
  const z = state.settings.siteZoom[host];
  return Number.isFinite(z) ? z : 1.0;
}

function applySavedZoomToWebview(wv, url) {
  if (!wv) return;
  const factor = getZoomForUrl(url);
  if (Math.abs(factor - 1.0) < 0.01 && !wv._customZoom) return;
  wv._customZoom = Math.abs(factor - 1.0) >= 0.01;
  try {
    const id = wv.getWebContentsId();
    window.api.invoke('set-guest-zoom', { id, factor }).catch(() => {});
  } catch {}
}

function updateZoomBadge(tab) {
  const factor = tab ? getZoomForUrl(tab.url) : 1.0;
  const isDefault = Math.abs(factor - 1.0) < 0.01;
  const label = `${Math.round(factor * 100)}%`;
  for (const id of ['omnibox-zoom-badge', 'top-omnibox-zoom-badge']) {
    const badge = document.getElementById(id);
    if (!badge) continue;
    badge.classList.toggle('hidden', isDefault);
    if (!isDefault) badge.textContent = label;
  }
}

function adjustZoom(action) {
  const panel = getFocusedPanel();
  const tab = state.tabs.find(t => t.id === state.activeTabId[panel]);
  const wv = getActiveWebview(panel);
  if (!tab || !wv) return;
  const host = hostForUrl(tab.url);
  let current = getZoomForUrl(tab.url);

  let next = 1.0;
  if (action === 'zoom-reset') {
    next = 1.0;
  } else {
    let idx = ZOOM_STEPS.findIndex(z => z >= current - 0.01);
    if (idx === -1) idx = ZOOM_STEPS.indexOf(1.0);
    idx = action === 'zoom-in' ? Math.min(ZOOM_STEPS.length - 1, idx + 1) : Math.max(0, idx - 1);
    next = ZOOM_STEPS[idx];
  }

  if (!state.settings.siteZoom) state.settings.siteZoom = {};
  if (host) {
    if (Math.abs(next - 1.0) < 0.01) delete state.settings.siteZoom[host];
    else state.settings.siteZoom[host] = next;
    saveSettings();
  }

  document.querySelectorAll('webview').forEach(view => {
    const t = state.tabs.find(item => item.id === view.dataset.id);
    if (t && (!host || hostForUrl(t.url) === host)) {
      view._customZoom = Math.abs(next - 1.0) >= 0.01;
      try {
        window.api.invoke('set-guest-zoom', { id: view.getWebContentsId(), factor: next }).catch(() => {});
      } catch {}
    }
  });

  updateZoomBadge(tab);
  showToast(`Zoom : ${Math.round(next * 100)}%`);
}
