// =============================================
// AERO BROWSER — Aero Peek (Quick Modal Preview)
// =============================================

let peekCurrentUrl = '';
let peekCurrentPartition = '';
let peekSourceTabId = null;
let peekFaviconUrl = null;

function peekFallbackIconSVG() {
  return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
}

function setPeekResolvedFavicon(guestId, favicon) {
  if (!Number.isSafeInteger(guestId) || !favicon || !isPeekWebviewSource(guestId)) return false;
  if (peekFaviconUrl !== favicon) {
    peekFaviconUrl = favicon;
    updatePeekHeaderFavicon();
    syncPeekTabBadge();
  }
  return true;
}

function updatePeekHeaderFavicon() {
  const el = document.getElementById('peek-favicon');
  if (!el) return;
  if (peekFaviconUrl) {
    const img = new Image();
    img.src = peekFaviconUrl;
    img.onerror = () => { el.innerHTML = peekFallbackIconSVG(); };
    el.replaceChildren(img);
  } else {
    el.innerHTML = peekFallbackIconSVG();
  }
}

function syncPeekTabBadge() {
  document.querySelectorAll('#sidebar .peek-fav-badge').forEach(el => el.remove());
  document.querySelectorAll('#sidebar .has-peek-badge').forEach(el => el.classList.remove('has-peek-badge'));

  const overlay = document.getElementById('peek-overlay');
  if (!peekSourceTabId || !overlay || !overlay.classList.contains('show')) return;

  const targets = document.querySelectorAll(
    `#sidebar .tab-item[data-id="${peekSourceTabId}"], #sidebar .split-tab-half[data-id="${peekSourceTabId}"], #sidebar .fav-item[data-id="${peekSourceTabId}"]`
  );
  targets.forEach(el => {
    el.classList.add('has-peek-badge');
    const badge = document.createElement('span');
    badge.className = 'peek-fav-badge';
    if (peekFaviconUrl) {
      const img = new Image();
      img.src = peekFaviconUrl;
      img.onerror = () => { badge.innerHTML = peekFallbackIconSVG(); };
      badge.appendChild(img);
    } else {
      badge.innerHTML = peekFallbackIconSVG();
    }
    const host = el.querySelector('.tab-fav') || el;
    host.appendChild(badge);
  });
}

function isPeekWebviewSource(sourceWebContentsId) {
  if (!sourceWebContentsId) return false;
  const peekWv = document.getElementById('peek-webview');
  if (!peekWv) return false;
  try { return peekWv.getWebContentsId() === sourceWebContentsId; } catch { return false; }
}

function findSourceTabByGuestId(sourceWebContentsId) {
  if (!sourceWebContentsId) return null;
  if (typeof findTabByGuestId === 'function') {
    return findTabByGuestId(sourceWebContentsId);
  }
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

function openPeek(rawUrl, opts = null) {
  const url = parseAddress(rawUrl) || formatUrl(rawUrl);
  const overlay = document.getElementById('peek-overlay');
  const body = document.getElementById('peek-body');
  const titleEl = document.getElementById('peek-title');
  if (!overlay || !body) return;

  const options = typeof opts === 'string' ? { partition: opts } : (opts || {});
  const existingWv = document.getElementById('peek-webview');
  const nextPartition = options.partition !== undefined && options.partition !== null
    ? options.partition
    : (SPACES[state.activeSpace]?.profile || '');
  const nextSourceTabId = options.sourceTabId || peekSourceTabId || state.activeTabId[getFocusedPanel()] || null;

  // If already open with the same session partition, navigate smoothly inside Peek
  if (existingWv && overlay.classList.contains('show') && peekCurrentPartition === nextPartition) {
    peekCurrentUrl = url;
    peekSourceTabId = nextSourceTabId;
    peekFaviconUrl = null;
    updatePeekAddress(url, '');
    updatePeekHeaderFavicon();
    syncPeekTabBadge();
    try { existingWv.loadURL(url).catch(() => {}); } catch { existingWv.setAttribute('src', url); }
    return;
  }

  closePeek();
  peekCurrentUrl = url;
  peekCurrentPartition = nextPartition;
  peekSourceTabId = nextSourceTabId;
  peekFaviconUrl = null;
  updatePeekAddress(url, '');
  updatePeekHeaderFavicon();

  const wv = document.createElement('webview');
  wv.id = 'peek-webview';
  wv.setAttribute('allowpopups', '');
  if (nextPartition) wv.setAttribute('partition', nextPartition);
  applyUserAgentToWebview(wv);

  wv.addEventListener('page-title-updated', e => {
    if (titleEl) titleEl.textContent = e.title;
  });
  wv.addEventListener('page-favicon-updated', e => {
    if (e.favicons && e.favicons.length) {
      const nextFav = e.favicons.find(u => {
        const ok = typeof isSafeFaviconUrl === 'function' ? isSafeFaviconUrl(u) : /^https:\/\//i.test(u);
        if (!ok) return false;
        if (peekCurrentPartition && !/^data:image\//i.test(u)) return false;
        return true;
      }) || null;
      if (nextFav && (!peekFaviconUrl || !peekFaviconUrl.startsWith('data:image/') || nextFav.startsWith('data:image/'))) {
        if (nextFav !== peekFaviconUrl) {
          peekFaviconUrl = nextFav;
          updatePeekHeaderFavicon();
          syncPeekTabBadge();
        }
      }
    }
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
  syncPeekTabBadge();
  updatePeekNavState();
}

function closePeek() {
  const overlay = document.getElementById('peek-overlay');
  if (!overlay || !overlay.classList.contains('show')) return false;
  overlay.classList.remove('show');
  document.getElementById('peek-webview')?.remove();
  peekCurrentUrl = '';
  peekCurrentPartition = '';
  peekSourceTabId = null;
  peekFaviconUrl = null;
  syncPeekTabBadge();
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
    selectTab(tab.id);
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
      dropTabIntoSplit(tab.id, 'right', 'right');
    } else {
      selectTab(tab.id, 'right', { replaceInSplit: true });
    }
  });
}
