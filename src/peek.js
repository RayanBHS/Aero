// =============================================
// AERO BROWSER — Aero Peek (Quick Modal Preview)
// =============================================

let peekCurrentUrl = '';
let peekCurrentPartition = '';

function isPeekWebviewSource(sourceWebContentsId) {
  if (!sourceWebContentsId) return false;
  const peekWv = document.getElementById('peek-webview');
  if (!peekWv) return false;
  try { return peekWv.getWebContentsId() === sourceWebContentsId; } catch { return false; }
}

function findSourceTabByGuestId(sourceWebContentsId) {
  if (!sourceWebContentsId) return null;
  const sourceView = [...document.querySelectorAll('webview')].find(w => {
    if (w.id === 'peek-webview') return false;
    try { return w.getWebContentsId() === sourceWebContentsId; } catch { return false; }
  });
  if (!sourceView) return null;
  return state.tabs.find(t => t.id === sourceView.dataset.id) || null;
}

function shouldOpenInPeek(sourceWebContentsId, targetUrl, disposition = '') {
  if (state.settings.peekEnabled === false || !sourceWebContentsId) return false;
  if (disposition === 'background-tab') return false;
  const sourceTab = findSourceTabByGuestId(sourceWebContentsId);
  if (!sourceTab) return false;
  if (disposition === 'new-window') return true;
  if (sourceTab.pinned || sourceTab.favorite) return true;
  try {
    return new URL(sourceTab.url).hostname !== new URL(targetUrl).hostname;
  } catch {
    return false;
  }
}

function updatePeekNavState() {
  const wv = document.getElementById('peek-webview');
  const backBtn = document.getElementById('peek-back-btn');
  const fwdBtn = document.getElementById('peek-forward-btn');
  if (!backBtn || !fwdBtn) return;
  if (!wv) {
    backBtn.disabled = true;
    fwdBtn.disabled = true;
    return;
  }
  try {
    backBtn.disabled = !wv.canGoBack();
    fwdBtn.disabled = !wv.canGoForward();
  } catch {
    backBtn.disabled = true;
    fwdBtn.disabled = true;
  }
}

function updatePeekAddress(url, titleText = null) {
  const titleEl = document.getElementById('peek-title');
  const domainEl = document.getElementById('peek-domain');
  const sepEl = document.getElementById('peek-sep');
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      if (domainEl) domainEl.textContent = u.hostname;
      if (sepEl) sepEl.classList.remove('hidden');
      if (titleEl && titleText !== null) titleEl.textContent = titleText || u.pathname || u.hostname;
      else if (titleEl && !titleEl.textContent) titleEl.textContent = u.pathname === '/' ? u.hostname : u.pathname;
      return;
    }
  } catch {}
  if (domainEl) domainEl.textContent = '';
  if (sepEl) sepEl.classList.add('hidden');
  if (titleEl) titleEl.textContent = titleText || url || 'Aperçu';
}

function openPeek(rawUrl, sourcePartition = null) {
  const url = parseAddress(rawUrl) || formatUrl(rawUrl);
  const overlay = document.getElementById('peek-overlay');
  const body = document.getElementById('peek-body');
  const titleEl = document.getElementById('peek-title');
  if (!overlay || !body) return;

  const existingWv = document.getElementById('peek-webview');
  const nextPartition = sourcePartition !== null ? sourcePartition : (SPACES[state.activeSpace]?.profile || '');

  // If already open with the same session partition, navigate smoothly inside Peek
  if (existingWv && overlay.classList.contains('show') && peekCurrentPartition === nextPartition) {
    peekCurrentUrl = url;
    updatePeekAddress(url, '');
    try { existingWv.loadURL(url).catch(() => {}); } catch { existingWv.setAttribute('src', url); }
    return;
  }

  closePeek();
  peekCurrentUrl = url;
  peekCurrentPartition = nextPartition;
  updatePeekAddress(url, '');

  const wv = document.createElement('webview');
  wv.id = 'peek-webview';
  wv.setAttribute('allowpopups', '');
  if (nextPartition) wv.setAttribute('partition', nextPartition);
  applyUserAgentToWebview(wv);

  wv.addEventListener('page-title-updated', e => {
    if (titleEl) titleEl.textContent = e.title;
  });
  wv.addEventListener('did-navigate', e => {
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url)) {
      peekCurrentUrl = e.url;
      updatePeekAddress(e.url);
    }
    updatePeekNavState();
  });
  wv.addEventListener('did-navigate-in-page', e => {
    if (!e.isMainFrame) return;
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url)) {
      peekCurrentUrl = e.url;
      updatePeekAddress(e.url);
    }
    updatePeekNavState();
  });
  wv.addEventListener('did-stop-loading', () => updatePeekNavState());
  wv.addEventListener('dom-ready', () => {
    try {
      const current = wv.getURL() || peekCurrentUrl;
      if (typeof applyBoostToWebview === 'function') applyBoostToWebview(wv, current);
      if (typeof applySavedZoomToWebview === 'function') applySavedZoomToWebview(wv, current);
    } catch {}
    updatePeekNavState();
  });

  wv.setAttribute('src', url);
  body.appendChild(wv);
  overlay.classList.add('show');
  updatePeekNavState();
}

function closePeek() {
  const overlay = document.getElementById('peek-overlay');
  if (!overlay || !overlay.classList.contains('show')) return false;
  overlay.classList.remove('show');
  document.getElementById('peek-webview')?.remove();
  peekCurrentUrl = '';
  peekCurrentPartition = '';
  updatePeekNavState();
  return true;
}

function setupPeek() {
  const overlay = document.getElementById('peek-overlay');
  if (!overlay) return;
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closePeek();
  });
  document.getElementById('peek-back-btn')?.addEventListener('click', () => {
    const wv = document.getElementById('peek-webview');
    if (wv) { try { wv.goBack(); } catch {} }
  });
  document.getElementById('peek-forward-btn')?.addEventListener('click', () => {
    const wv = document.getElementById('peek-webview');
    if (wv) { try { wv.goForward(); } catch {} }
  });
  document.getElementById('peek-reload-btn')?.addEventListener('click', () => {
    const wv = document.getElementById('peek-webview');
    if (wv) { try { wv.reload(); } catch {} }
  });
  document.getElementById('peek-close-btn')?.addEventListener('click', closePeek);
  document.getElementById('peek-expand-btn')?.addEventListener('click', () => {
    const wv = document.getElementById('peek-webview');
    let url = peekCurrentUrl;
    if (wv) { try { url = wv.getURL() || url; } catch {} }
    if (!url) return;
    const title = document.getElementById('peek-title')?.textContent || 'Nouvel onglet';
    closePeek();
    const tab = createNewTab(url, false, state.activeSpace, title);
    selectTab(tab.id, getFocusedPanel());
  });
  document.getElementById('peek-split-btn')?.addEventListener('click', () => {
    const wv = document.getElementById('peek-webview');
    let url = peekCurrentUrl;
    if (wv) { try { url = wv.getURL() || url; } catch {} }
    if (!url) return;
    const title = document.getElementById('peek-title')?.textContent || 'Nouvel onglet';
    closePeek();
    const tab = createNewTab(url, false, state.activeSpace, title);
    if (!state.splitActive) {
      state.paneCount = 2;
      setSplitVisible(true);
    }
    selectTab(tab.id, 'right');
  });
}
