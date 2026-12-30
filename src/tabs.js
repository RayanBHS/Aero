// =============================================
// AERO BROWSER — Tabs Lifecycle, Folders & Multi-Split
// =============================================

function activePanes() {
  if (!state.splitActive) return ['left'];
  return PANES.slice(0, Math.max(2, Math.min(4, state.paneCount || 2)));
}

function getFocusedPanel() {
  if (!state.splitActive) return 'left';
  const panes = activePanes();
  if (panes.includes(state.focusedPanel)) return state.focusedPanel;
  return panes.find(p => state.activeTabId[p]) || 'left';
}

function setFocusedPanel(panel) {
  const panes = activePanes();
  state.focusedPanel = state.splitActive && panes.includes(panel) ? panel : 'left';
  for (const side of PANES) {
    document.getElementById(side + '-panel')?.classList.toggle('active', state.focusedPanel === side);
  }
  document.querySelectorAll('.split-tab-half, .top-split-half').forEach(half => {
    half.classList.toggle('active', half.dataset.pane === state.focusedPanel);
  });
  const activeTab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  updateOmnibox(activeTab || null);
  updateNavState();
  if (typeof updateZoomBadge === 'function') updateZoomBadge(activeTab);
  if (typeof syncDevToolsToFocusedTab === 'function') syncDevToolsToFocusedTab();
}

function isDarkSurfaceColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return ((r * 299 + g * 587 + b * 114) / 1000) < 150;
}

function applyPaneHeaderSurface(side, hexColor) {
  const header = document.getElementById(`${side}-panel-header`);
  if (!header) return;
  const hex = /^#[0-9a-f]{6}$/i.test(hexColor || '')
    ? hexColor.toLowerCase()
    : (state.activeTabId[side] ? '#ffffff' : '#fafafa');
  header.style.setProperty('--pane-hdr-bg', hex);
  const dark = isDarkSurfaceColor(hex);
  header.classList.toggle('is-dark-surface', dark);
  header.classList.toggle('is-light-surface', !dark);
}

function requestPaneTopColor(side, force = false) {
  if (!state.splitActive) return;
  const wv = getActiveWebview(side);
  if (!wv) return;
  try {
    window.api.send('request-guest-top-color', { id: wv.getWebContentsId(), force });
  } catch {}
}

const recentClientPreconnects = new Map();
function preconnectUrl(url, partition = '') {
  if (!window.api?.send || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
  let origin = '';
  try { origin = new URL(url).origin; } catch { return; }
  if (!origin) return;
  const key = `${partition || ''}|${origin}`;
  const now = Date.now();
  if (now - (recentClientPreconnects.get(key) || 0) < 10000) return;
  if (recentClientPreconnects.size >= 128) {
    const oldest = recentClientPreconnects.keys().next().value;
    if (oldest !== undefined) recentClientPreconnects.delete(oldest);
  }
  recentClientPreconnects.set(key, now);
  try { window.api.send('preconnect-url', { url: origin + '/', partition: partition || '' }); } catch {}
}

function preconnectSearchEngine() {
  const se = state.settings.searchEngine || 'google';
  const origin = se === 'duckduckgo' ? 'https://duckduckgo.com'
    : se === 'bing' ? 'https://www.bing.com'
    : se === 'qwant' ? 'https://www.qwant.com'
    : 'https://www.google.com';
  preconnectUrl(origin, '');
}

function updatePaneHeader(side) {
  const domainEl = document.getElementById(`${side}-panel-domain`);
  const sepEl = document.getElementById(`${side}-panel-sep`);
  const titleEl = document.getElementById(`${side}-panel-title`);
  const pillEl = document.querySelector(`.panel-url-pill[data-pane="${side}"]`);
  const tab = state.tabs.find(t => t.id === state.activeTabId[side]) || null;
  const defaultLabel = side === 'left' ? 'Nouvel onglet' : side === 'right' ? 'Vue partagée' : side === 'pane3' ? 'Volet 3' : 'Volet 4';

  if (titleEl && domainEl && sepEl && pillEl) {
    let handledHttp = false;
    if (tab && tab.url) {
      try {
        const u = new URL(tab.url);
        if (typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) {
          const app = getAerologieAppByUrl(tab.url);
          domainEl.textContent = 'L’Aérologie';
          pillEl.classList.remove('no-domain');
          sepEl.classList.remove('hidden');
          titleEl.textContent = app ? app.name : (tab.title || defaultLabel);
          handledHttp = true;
        } else if (u.protocol === 'file:') {
          const info = formatLocalFileDisplay(tab.url);
          const rawTitle = (tab.title && tab.title !== 'Nouvel onglet') ? tab.title.trim() : '';
          domainEl.textContent = (tab.private ? 'Privé · ' : '') + 'Fichier local';
          pillEl.classList.remove('no-domain');
          sepEl.classList.remove('hidden');
          titleEl.textContent = rawTitle || info.fileName;
          handledHttp = true;
        } else if (u.protocol === 'http:' || u.protocol === 'https:') {
          const host = u.hostname.replace(/^www\./i, '');
          const domainText = (tab.private ? 'Privé · ' : '') + host;
          const rawTitle = (tab.title && tab.title !== 'Nouvel onglet') ? tab.title.trim() : '';
          let subText = '';
          if (rawTitle && rawTitle.toLowerCase() !== host.toLowerCase() && rawTitle.toLowerCase() !== u.hostname.toLowerCase()) {
            subText = rawTitle;
          } else if (u.pathname && u.pathname !== '/') {
            try { subText = decodeURIComponent(u.pathname.replace(/^\//, '')); }
            catch { subText = u.pathname.replace(/^\//, ''); }
          }
          domainEl.textContent = domainText;
          pillEl.classList.remove('no-domain');
          sepEl.classList.toggle('hidden', !subText);
          titleEl.textContent = subText;
          handledHttp = true;
        }
      } catch {}
    }
    if (!handledHttp) {
      domainEl.textContent = '';
      sepEl.classList.add('hidden');
      pillEl.classList.add('no-domain');
      titleEl.textContent = tab ? ((tab.private ? 'Privé · ' : '') + (tab.title || 'Nouvel onglet')) : defaultLabel;
    }
  }

  applyPaneHeaderSurface(side, tab?.topColor || (tab ? '#ffffff' : '#fafafa'));

  const wv = tab ? getActiveWebview(side) : null;
  const backBtn = document.querySelector(`.panel-nav-btn[data-pane="${side}"][data-nav="back"]`);
  const fwdBtn = document.querySelector(`.panel-nav-btn[data-pane="${side}"][data-nav="forward"]`);
  const reloadBtn = document.querySelector(`.panel-nav-btn[data-pane="${side}"][data-nav="reload"]`);
  let canBack = false;
  let canFwd = false;
  if (wv) {
    try { canBack = wv.canGoBack(); canFwd = wv.canGoForward(); } catch {}
  }
  if (backBtn) backBtn.disabled = !canBack;
  if (fwdBtn) fwdBtn.disabled = !canFwd;
  if (reloadBtn) reloadBtn.disabled = !wv;
}

function navigateTab(tabId, url, panel = getFocusedPanel()) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;
  const wasNewTab = isNewTabUrl(tab.url);
  const nextUrl = formatUrl(url);
  if (typeof isLocalPdfFileUrl === 'function' && isLocalPdfFileUrl(nextUrl) && typeof openPdfInAerologie === 'function') {
    const filePath = fileUrlToLocalPdfPath(nextUrl);
    if (filePath) {
      const name = filePath.split(/[\\/]/).pop() || 'Document.pdf';
      openPdfInAerologie({ filePath, name, replaceTabId: tabId, panel });
      return;
    }
  }
  tab.url = nextUrl;
  tab.lastAccessed = Date.now();
  tab.sleeping = false;
  if (typeof isAerologieUrl === 'function' && isAerologieUrl(nextUrl)) {
    const app = getAerologieAppByUrl(nextUrl);
    if (app) tab.title = app.name;
    tab.favicon = null;
    const oldWv = document.querySelector(`webview[data-id="${tab.id}"]`);
    if (oldWv) { oldWv.className = 'offscreen-tab'; oldWv.inert = true; }
    const targetSide = PANES.find(s => state.activeTabId[s] === tab.id) || panel;
    cancelPaneTransition(targetSide, { immediate: true });
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) updateOmnibox(tab);
    updatePaneHeader(targetSide);
    if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
    if (typeof syncNewTabPage === 'function') syncNewTabPage();
    if (!tab.private) saveTabs();
    return;
  }
  const wv = document.querySelector(`webview[data-id="${tab.id}"]`);
  if (wv) {
    if (wasNewTab && !isNewTabUrl(nextUrl)) {
      wv._aeroReady = false;
      wv._aeroLoading = true;
      wv._aeroIgnoreInitialBlank = true;
      const targetSide = PANES.find(s => state.activeTabId[s] === tab.id) || panel;
      beginPaneTransition(targetSide, null, wv, tab, { holdNtp: true });
    } else if (isNewTabUrl(nextUrl)) {
      wv._aeroIgnoreInitialBlank = false;
    }
    if (nextUrl.startsWith('file://')) {
      try {
        const gid = wv.getWebContentsId();
        window.api.invoke('navigate-guest-local', { id: gid, url: nextUrl }).catch(() => {
          try { wv.loadURL(nextUrl).catch(() => {}); } catch {}
        });
      } catch {
        wv.setAttribute('src', nextUrl);
      }
    } else {
      try {
        wv.loadURL(nextUrl).catch(() => {});
      } catch {
        wv.setAttribute('src', nextUrl);
      }
    }
  } else {
    selectTab(tab.id, panel);
  }
  updateTabDOM(tab);
  if (state.activeTabId[getFocusedPanel()] === tab.id) {
    updateOmnibox(tab);
  }
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
  saveTabs();
}

function resetToPinnedUrl(tabId) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab || !tab.pinnedUrl || tab.url === tab.pinnedUrl) return;
  navigateTab(tab.id, tab.pinnedUrl, getFocusedPanel());
  showToast('Adresse épinglée restaurée');
}

function createNewTab(url, pinned = false, space = state.activeSpace, title = 'Nouvel onglet', favorite = false, options = {}) {
  const id = 'tab_' + Math.random().toString(36).substr(2, 9);
  const formatted = formatUrl(url);
  const isPrivate = options.private === true;
  const isLocalFile = formatted.startsWith('file://');
  const aeroApp = (typeof isAerologieUrl === 'function' && isAerologieUrl(formatted)) ? getAerologieAppByUrl(formatted) : null;
  const initialTitle = isPrivate && title === 'Nouvel onglet'
    ? 'Onglet privé'
    : (aeroApp && title === 'Nouvel onglet'
        ? aeroApp.name
        : (isLocalFile && title === 'Nouvel onglet' ? (formatLocalFileDisplay(formatted).fileName || 'Fichier local') : title));
  const tab = {
    id,
    url: formatted,
    title: initialTitle,
    favicon: null,
    pinned: isPrivate ? false : pinned,
    favorite: isPrivate ? false : favorite,
    private: isPrivate,
    pinnedUrl: (!isPrivate && (pinned || favorite)) ? formatted : undefined,
    folderId: (!isPrivate && pinned && options.folderId) ? options.folderId : undefined,
    space,
    active: false,
    sleeping: false,
    createdTime: Date.now(),
    lastAccessed: Date.now()
  };
  state.tabs.push(tab);
  if (!isPrivate && /^https?:\/\//i.test(formatted)) {
    preconnectUrl(formatted, partitionForTab(tab));
  }
  const isTopTabs = Boolean(document.getElementById('app-shell')?.classList.contains('tabs-top'));
  if (tab.favorite || tab.folderId || isTopTabs) renderTabs();
  else if (space === state.activeSpace) {
    const list = document.getElementById(tab.pinned ? 'pinned-tabs-list' : 'today-tabs-list');
    if (list) list.append(createTabListItem(tab));
  }
  if (!isPrivate && options.skipSave !== true) saveTabs();
  return tab;
}

function createFolder(name = 'Nouveau dossier', space = state.activeSpace, parentId = null) {
  const folder = {
    id: 'fld_' + Math.random().toString(36).substr(2, 8),
    name: name.trim() || 'Dossier',
    space,
    collapsed: false
  };
  if (typeof parentId === 'string' && parentId) folder.parentId = parentId;
  state.folders.push(folder);
  renderTabs();
  saveFolders();
  return folder;
}

function countFolderTreeTabs(folderId, spaceFolders, spacePinnedTabs, visited = new Set()) {
  if (!folderId || visited.has(folderId)) return 0;
  visited.add(folderId);
  let total = 0;
  for (const t of spacePinnedTabs) {
    if (t.folderId === folderId) total++;
  }
  for (const f of spaceFolders) {
    if (f.parentId === folderId) {
      total += countFolderTreeTabs(f.id, spaceFolders, spacePinnedTabs, visited);
    }
  }
  return total;
}

function partitionForTab(tab) {
  if (tab.private) return 'aero-private-session';
  const space = SPACES[tab.space];
  return space?.profile || '';
}

const webviewByTabId = new Map();
const tabIdByGuestId = new Map();

function unregisterWebviewIndex(tabId, wv = null) {
  const target = wv || webviewByTabId.get(tabId);
  if (target && Number.isSafeInteger(target._aeroGuestId)) {
    if (tabIdByGuestId.get(target._aeroGuestId) === tabId) {
      tabIdByGuestId.delete(target._aeroGuestId);
    }
  }
  if (!wv || webviewByTabId.get(tabId) === target) {
    webviewByTabId.delete(tabId);
  }
}

function findTabByGuestId(guestId) {
  if (!Number.isSafeInteger(guestId)) return null;
  const indexedTabId = tabIdByGuestId.get(guestId);
  if (indexedTabId) {
    const wv = webviewByTabId.get(indexedTabId);
    if (wv && wv.isConnected) {
      return state.tabs.find(t => t.id === indexedTabId) || null;
    }
    tabIdByGuestId.delete(guestId);
    if (wv && !wv.isConnected) webviewByTabId.delete(indexedTabId);
  }
  for (const w of document.querySelectorAll('webview:not(.aerologie-webview)')) {
    if (w.id === 'peek-webview' || w.id === 'devtools-webview' || w.classList.contains('aero-spare-webview')) continue;
    try {
      const wid = w.getWebContentsId();
      if (Number.isSafeInteger(wid) && w.dataset.id) {
        w._aeroGuestId = wid;
        tabIdByGuestId.set(wid, w.dataset.id);
        webviewByTabId.set(w.dataset.id, w);
        if (wid === guestId) {
          return state.tabs.find(t => t.id === w.dataset.id) || null;
        }
      }
    } catch {}
  }
  return null;
}

let spareWebview = null;
let spareWebviewTimer = null;

function scheduleSpareWebviewWarmup(delayMs = 600) {
  if (spareWebviewTimer) clearTimeout(spareWebviewTimer);
  spareWebviewTimer = setTimeout(() => {
    spareWebviewTimer = null;
    if (spareWebview && spareWebview.isConnected) return;
    const host = document.getElementById('left-panel');
    if (!host) return;
    const limit = Math.max(2, Number(state.settings.liveTabLimit) || 12);
    const liveCount = document.querySelectorAll('webview:not(.aero-spare-webview):not(.aerologie-webview):not(#peek-webview):not(#devtools-webview)').length;
    if (liveCount >= limit) return;
    const wv = document.createElement('webview');
    wv.className = 'offscreen-tab aero-spare-webview';
    wv.setAttribute('allowpopups', '');
    wv.inert = true;
    wv._aeroSpareReady = false;
    wv.addEventListener('dom-ready', () => {
      if (wv === spareWebview) wv._aeroSpareReady = true;
    }, { once: true });
    wv.setAttribute('src', 'about:blank');
    spareWebview = wv;
    host.appendChild(wv);
  }, delayMs);
}

function createWebviewElement(tab, panel) {
  const partition = partitionForTab(tab);
  const canUseSpare = !tab.private && !partition && !isNewTabUrl(tab.url) &&
    /^https?:\/\//i.test(tab.url) && spareWebview && spareWebview.isConnected && spareWebview._aeroSpareReady;
  if (canUseSpare) {
    const wv = spareWebview;
    spareWebview = null;
    wv.classList.remove('aero-spare-webview');
    wv.classList.toggle('is-keep-active-webview', Boolean(tab.keepActive));
    wv.dataset.id = tab.id;
    wv._aeroReady = false;
    wv._aeroLoading = true;
    wv._aeroIgnoreInitialBlank = true;
    applyUserAgentToWebview(wv);
    setupWebviewListeners(wv, tab);
    wv.addEventListener('focus', () => {
      if (!wv.classList.contains('offscreen-tab')) {
        const parentId = wv.parentElement?.id || 'left-panel';
        const side = parentId.replace('-panel', '');
        setFocusedPanel(PANES.includes(side) ? side : 'left');
      }
    });
    const parent = document.getElementById(panel + '-panel');
    if (parent && wv.parentElement !== parent) parent.appendChild(wv);
    webviewByTabId.set(tab.id, wv);
    try {
      wv.loadURL(tab.url).catch(() => {});
    } catch {
      wv.setAttribute('src', tab.url);
    }
    if (new URLSearchParams(location.search).get('secondary') !== '1') {
      scheduleSpareWebviewWarmup(1200);
    }
    return wv;
  }

  const wv = document.createElement('webview');
  wv.dataset.id = tab.id;
  wv.classList.toggle('is-keep-active-webview', Boolean(tab.keepActive));
  wv.setAttribute('allowpopups', '');
  wv._aeroReady = tab.url === 'about:blank';
  wv._aeroLoading = !wv._aeroReady;
  if (partition) wv.setAttribute('partition', partition);
  applyUserAgentToWebview(wv);
  setupWebviewListeners(wv, tab);
  wv.addEventListener('focus', () => {
    if (!wv.classList.contains('offscreen-tab')) {
      const parentId = wv.parentElement?.id || 'left-panel';
      const side = parentId.replace('-panel', '');
      setFocusedPanel(PANES.includes(side) ? side : 'left');
    }
  });
  wv.setAttribute('src', tab.url);
  webviewByTabId.set(tab.id, wv);
  document.getElementById(panel + '-panel').appendChild(wv);
  return wv;
}

function setupWebviewListeners(wv, tab) {
  wv.addEventListener('page-title-updated', e => {
    if (!isNewTabUrl(tab.url)) notifyWebviewPainted(tab.id);
    if (tab.title === e.title) return;
    tab.title = e.title;
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) updateOmnibox(tab);
    for (const side of PANES) {
      if (state.activeTabId[side] === tab.id) updatePaneHeader(side);
    }
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('page-favicon-updated', e => {
    if (e.favicons && e.favicons.length) {
      if (e.favicons.some(u => typeof u === 'string' && /^(?:chrome-extension|blob):/i.test(u))) {
        // Let page-events.js resolve extension/blob icons and push a data:image/* via guest-favicon
        return;
      }
      const safeFavs = e.favicons.filter(isSafeFaviconUrl);
      if (!safeFavs.length) return;
      if (isTabSessionIsolated(tab)) {
        const inlineOnly = safeFavs.filter(u => /^data:image\//i.test(u));
        if (!inlineOnly.length) return;
        safeFavs.length = 0;
        safeFavs.push(...inlineOnly);
      }
      safeFavs.sort((a, b) => scoreFaviconURL(b) - scoreFaviconURL(a));
      const favicon = safeFavs[0];
      let curOrigin = '';
      try { curOrigin = new URL(tab.url).origin; } catch {}
      // Keep an already-resolved data:image/ icon from the Main process for the same origin
      if (tab._faviconResolvedOrigin && tab._faviconResolvedOrigin === curOrigin &&
          typeof tab.favicon === 'string' && tab.favicon.startsWith('data:image/') &&
          !favicon.startsWith('data:image/')) {
        return;
      }
      applyTabFavicon(tab, favicon, { resolved: false });
    }
  });
  wv.addEventListener('did-navigate', e => {
    if (typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) return;
    if (e.url === 'about:blank' && wv._aeroIgnoreInitialBlank) return;
    if (e.url && e.url !== 'about:blank') {
      wv._aeroIgnoreInitialBlank = false;
      notifyWebviewPainted(tab.id);
    }
    let prevOrigin = '';
    let nextOrigin = '';
    try { if (/^https?:\/\//i.test(tab.url || '')) prevOrigin = new URL(tab.url).origin; } catch {}
    try { if (/^https?:\/\//i.test(e.url || '')) nextOrigin = new URL(e.url).origin; } catch {}
    if (prevOrigin && nextOrigin && prevOrigin !== nextOrigin) {
      tab.favicon = null;
      tab._faviconResolvedOrigin = '';
    }
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url) || /^file:\/\//i.test(e.url)) {
      tab.url = e.url;
      addToHistory(tab.title, tab.url, tab.private, tab.favicon);
    }
    if (typeof clearTabTranslationState === 'function') clearTabTranslationState(tab.id);
    tab.lastAccessed = Date.now();
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) { updateNavState(); updateOmnibox(tab); }
    if (typeof syncNewTabPage === 'function') syncNewTabPage();
    for (const side of PANES) {
      if (state.activeTabId[side] === tab.id) { updatePaneHeader(side); requestPaneTopColor(side, true); }
    }
    if (typeof applySavedZoomToWebview === 'function') applySavedZoomToWebview(wv, tab.url);
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('did-navigate-in-page', e => {
    if (typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) return;
    if (!e.isMainFrame) return;
    if (e.url === 'about:blank' && wv._aeroIgnoreInitialBlank) return;
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url) || /^file:\/\//i.test(e.url)) {
      tab.url = e.url;
    }
    tab.lastAccessed = Date.now();
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) { updateNavState(); updateOmnibox(tab); }
    for (const side of PANES) {
      if (state.activeTabId[side] === tab.id) { updatePaneHeader(side); requestPaneTopColor(side, true); }
    }
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('did-start-loading', () => {
    wv._aeroLoading = true;
  });
  wv.addEventListener('dom-ready', () => {
    wv._aeroReady = true;
    try {
      const gid = wv.getWebContentsId();
      if (Number.isSafeInteger(gid)) {
        wv._aeroGuestId = gid;
        tabIdByGuestId.set(gid, tab.id);
        webviewByTabId.set(tab.id, wv);
      }
    } catch {}
    notifyWebviewPainted(tab.id);
    if (typeof applyBoostToWebview === 'function') applyBoostToWebview(wv, tab.url);
    if (typeof applySavedZoomToWebview === 'function') applySavedZoomToWebview(wv, tab.url);
    if (state.settings.fiveSecPreviewEnabled !== false && typeof installHoverPreviewInWebview === 'function' && !isNewTabUrl(tab.url)) {
      setTimeout(() => { if (wv.isConnected) installHoverPreviewInWebview(wv); }, 350);
    }
    if (tab.keepActive && typeof syncTabKeepActiveToWebview === 'function') syncTabKeepActiveToWebview(tab, wv);
    if (state.splitActive) {
      for (const side of activePanes()) {
        if (state.activeTabId[side] === tab.id) requestPaneTopColor(side, true);
      }
    }
  });
  wv.addEventListener('did-finish-load', () => {
    wv._aeroReady = true;
    wv._aeroLoading = false;
    notifyWebviewPainted(tab.id);
    if (typeof checkAutoTranslateForTab === 'function') checkAutoTranslateForTab(tab, wv);
  });
  wv.addEventListener('did-fail-load', e => {
    if (e.isMainFrame !== false) {
      wv._aeroReady = true;
      wv._aeroLoading = false;
      notifyWebviewPainted(tab.id);
    }
  });
  wv.addEventListener('did-stop-loading', () => {
    wv._aeroReady = true;
    wv._aeroLoading = false;
    notifyWebviewPainted(tab.id);
    if (state.activeTabId[getFocusedPanel()] === tab.id) updateNavState();
    for (const side of PANES) {
      if (state.activeTabId[side] === tab.id) { updatePaneHeader(side); requestPaneTopColor(side, true); }
    }
  });
  wv.addEventListener('did-change-theme-color', e => {
    if (!tab.topColor && /^#[0-9a-f]{6}$/i.test(e.themeColor || '')) {
      tab.topColor = e.themeColor.toLowerCase();
      if (state.splitActive) {
        for (const side of activePanes()) {
          if (state.activeTabId[side] === tab.id) applyPaneHeaderSurface(side, tab.topColor);
        }
      }
    }
    if (state.splitActive) {
      for (const side of activePanes()) {
        if (state.activeTabId[side] === tab.id) requestPaneTopColor(side, true);
      }
    }
  });
  if (typeof attachMediaListenersToWebview === 'function') {
    attachMediaListenersToWebview(wv, tab);
  }
  wv.addEventListener('found-in-page', e => {
    if (typeof onFoundInPageResult === 'function') onFoundInPageResult(tab.id, e.result);
  });
}

function updateOmnibox(tab) {
  const textEl = document.getElementById('omnibox-text');
  const favEl = document.getElementById('omnibox-favicon');
  const topTextEl = document.getElementById('top-omnibox-text');
  const topFavEl = document.getElementById('top-omnibox-favicon');
  const globeSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  const fileSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const searchSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  if (tab && !isNewTabUrl(tab.url)) {
    let display = tab.url;
    let isLocal = false;
    const aeroApp = (typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) ? getAerologieAppByUrl(tab.url) : null;
    if (aeroApp) {
      display = (tab.private ? 'Privé · ' : '') + aeroApp.addressLabel;
    } else {
      try {
        const u = new URL(tab.url);
        if (u.protocol === 'file:') {
          isLocal = true;
          display = (tab.private ? 'Privé · ' : '') + formatLocalFileDisplay(tab.url).pathText;
        } else {
          display = (tab.private ? 'Privé · ' : '') + u.hostname + (u.pathname === '/' ? '' : u.pathname);
        }
      } catch {}
    }

    if (textEl) textEl.innerText = display;
    if (topTextEl) {
      topTextEl.textContent = display;
      topTextEl.classList.remove('is-empty');
    }

    const fallbackSvg = aeroApp ? aeroApp.iconSvg : (isLocal ? fileSvg : globeSvg);
    for (const el of [favEl, topFavEl]) {
      if (!el) continue;
      if (tab.favicon) {
        const img = new Image(); img.src = tab.favicon;
        img.onerror = () => { el.innerHTML = fallbackSvg; };
        el.replaceChildren(img);
      } else {
        el.innerHTML = fallbackSvg;
      }
    }
  } else {
    if (textEl) textEl.innerText = 'Rechercher ou saisir une URL...';
    if (topTextEl) {
      topTextEl.textContent = 'Rechercher ou saisir une URL...';
      topTextEl.classList.add('is-empty');
    }
    if (favEl) favEl.innerHTML = searchSvg;
    if (topFavEl) topFavEl.innerHTML = searchSvg;
  }
  if (typeof syncOmniboxPasswordButton === 'function') syncOmniboxPasswordButton();
}

function findSplitGroupById(groupId) {
  if (!groupId || !Array.isArray(state.splitGroups)) return null;
  return state.splitGroups.find(g => g.id === groupId) || null;
}

function findSplitGroupForTab(tabId) {
  if (!tabId || !Array.isArray(state.splitGroups)) return null;
  return state.splitGroups.find(g => Array.isArray(g.tabIds) && g.tabIds.includes(tabId)) || null;
}

function getActiveSplitGroup() {
  if (!state.splitActive || !state.activeSplitGroupId) return null;
  return findSplitGroupById(state.activeSplitGroupId);
}

function syncActiveSplitGroupMetrics() {
  const g = getActiveSplitGroup();
  if (!g) return;
  g.layout = normalizeSplitLayout(state.paneCount, state.splitLayout);
  g.ratio = state.splitRatio;
  g.rowRatio = state.splitRowRatio;
}

function pruneSplitGroups() {
  if (!Array.isArray(state.splitGroups)) {
    state.splitGroups = [];
    return;
  }
  const byId = new Map(state.tabs.map(t => [t.id, t]));
  const next = [];
  for (const g of state.splitGroups) {
    if (!g || !Array.isArray(g.tabIds)) continue;
    const seen = new Set();
    const valid = g.tabIds.filter(tid => {
      if (seen.has(tid)) return false;
      const t = byId.get(tid);
      if (!t || t.favorite || t.folderId || t.space !== g.space) return false;
      seen.add(tid);
      return true;
    });
    if (valid.length >= 2) {
      g.tabIds = valid.slice(0, 4);
      g.layout = normalizeSplitLayout(g.tabIds.length, g.layout);
      next.push(g);
    } else if (state.activeSplitGroupId === g.id) {
      state.activeSplitGroupId = null;
    }
  }
  state.splitGroups = next;
}

function detachTabFromSplitGroups(tabId, keepGroupId = null) {
  if (!tabId || !Array.isArray(state.splitGroups)) return;
  for (const g of [...state.splitGroups]) {
    if (g.id === keepGroupId || !Array.isArray(g.tabIds)) continue;
    if (!g.tabIds.includes(tabId)) continue;
    g.tabIds = g.tabIds.filter(id => id !== tabId);
    if (g.tabIds.length < 2) {
      state.splitGroups = state.splitGroups.filter(item => item.id !== g.id);
      if (state.activeSplitGroupId === g.id) state.activeSplitGroupId = null;
    } else {
      g.layout = normalizeSplitLayout(g.tabIds.length, g.layout);
    }
  }
}

function hideSplitViewport() {
  syncActiveSplitGroupMetrics();
  if (typeof activePipTabId !== 'undefined' && activePipTabId && ['right', 'pane3', 'pane4'].some(s => state.activeTabId[s] === activePipTabId)) {
    if (typeof exitPip === 'function') exitPip();
  }
  state.splitActive = false;
  state.activeSplitGroupId = null;
  for (const side of ['right', 'pane3', 'pane4']) {
    const old = state.tabs.find(t => t.id === state.activeTabId[side]);
    if (old) old.lastAccessed = Date.now();
    state.activeTabId[side] = null;
    clearViewport(side);
  }
  syncSplitLayoutDOM();
  if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
}

function activateSplitGroup(groupId, focusTabId = null) {
  pruneSplitGroups();
  const group = findSplitGroupById(groupId);
  if (!group || group.tabIds.length < 2) return false;
  if (group.space !== state.activeSpace && SPACES[group.space]) {
    switchSpace(group.space);
  }

  if (typeof peekSourceTabId !== 'undefined' && peekSourceTabId && !group.tabIds.includes(peekSourceTabId)) {
    if (typeof closePeek === 'function') closePeek();
  }

  state.splitActive = true;
  state.activeSplitGroupId = group.id;
  state.paneCount = Math.max(2, Math.min(4, group.tabIds.length));
  state.splitLayout = normalizeSplitLayout(state.paneCount, group.layout);
  state.splitOrientation = state.splitLayout === 'rows-2' ? 'vertical' : 'horizontal';
  state.splitRatio = group.ratio || 50;
  state.splitRowRatio = group.rowRatio || 50;

  const outgoingViews = {};
  for (const p of PANES) {
    const oldId = state.activeTabId[p];
    outgoingViews[p] = oldId ? document.querySelector(`webview[data-id="${oldId}"]`) : null;
  }

  for (let i = 0; i < PANES.length; i++) {
    state.activeTabId[PANES[i]] = i < group.tabIds.length ? group.tabIds[i] : null;
  }

  const panes = activePanes();
  const focusIdx = focusTabId ? group.tabIds.indexOf(focusTabId) : 0;
  const focusSide = focusIdx >= 0 && panes[focusIdx] ? panes[focusIdx] : 'left';
  state.focusedPanel = focusSide;

  const visible = new Set(panes.map(p => state.activeTabId[p]).filter(Boolean));
  for (const view of document.querySelectorAll('webview:not(.offscreen-tab):not(.aerologie-webview)')) {
    if (!visible.has(view.dataset.id) && !view.classList.contains('is-pip-webview')) {
      view.classList.add('offscreen-tab');
      view.inert = true;
      const old = state.tabs.find(t => t.id === view.dataset.id);
      if (old) old.lastAccessed = Date.now();
    }
  }

  syncSplitLayoutDOM();

  for (const side of PANES) {
    if (!panes.includes(side)) {
      clearViewport(side);
      continue;
    }
    const current = state.tabs.find(t => t.id === state.activeTabId[side]);
    if (!current) {
      clearViewport(side);
      continue;
    }
    current.lastAccessed = Date.now();
    current.sleeping = false;
    const parent = document.getElementById(side + '-panel');
    if (!parent) continue;
    if (typeof isAerologieUrl === 'function' && isAerologieUrl(current.url)) {
      cancelPaneTransition(side, { immediate: true });
      parent.querySelectorAll('webview:not(.aero-spare-webview):not(.aerologie-webview)').forEach(w => { w.classList.add('offscreen-tab'); w.inert = true; });
      parent.querySelector('.panel-placeholder')?.classList.add('hidden');
      const row = document.querySelector('#sidebar [data-id="' + current.id + '"]');
      if (row && !row.classList.contains('split-tab-half')) row.classList.add('active');
      row?.classList.remove('sleeping');
      updatePaneHeader(side);
      continue;
    }
    const view = getActiveWebview(side) || createWebviewElement(current, side);
    if (view.parentElement !== parent) parent.appendChild(view);
    view.classList.remove('offscreen-tab', 'is-transition-hold');
    view.inert = false;
    parent.querySelector('.panel-placeholder')?.classList.add('hidden');
    if (outgoingViews[side] && outgoingViews[side] !== view) {
      beginPaneTransition(side, outgoingViews[side], view, current);
    }
    updatePaneHeader(side);
  }

  const focusedTabId = state.activeTabId[focusSide];
  if (focusedTabId && state.activeTabBySpace) state.activeTabBySpace[state.activeSpace] = focusedTabId;
  state.tabs.forEach(t => { if (t.space === state.activeSpace) t.active = t.id === focusedTabId; });
  saveTabs();
  renderTabs();
  setFocusedPanel(focusSide);
  if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
  if (typeof syncPipPlaceholder === 'function') syncPipPlaceholder();
  if (typeof syncTranslateBarForActiveTab === 'function') syncTranslateBarForActiveTab();
  return true;
}

function dissolveActiveSplitGroup(keepTabId = null) {
  const gid = state.activeSplitGroupId;
  if (gid) {
    state.splitGroups = state.splitGroups.filter(g => g.id !== gid);
  }
  const fallback = keepTabId || state.activeTabId.left;
  hideSplitViewport();
  state.paneCount = 2;
  state.splitLayout = 'cols-2';
  state.splitOrientation = 'horizontal';
  state.splitRatio = 50;
  state.splitRowRatio = 50;
  if (fallback) selectTab(fallback, 'left');
  else renderTabs();
}

function selectTab(tabId, panel = null, opts = {}) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;

  const explicitPane = opts.replaceInSplit === true || (state.splitActive && panel && panel !== 'left');
  const wasSplitActive = state.splitActive;
  const tabMovedSpace = Boolean(tab.favorite && tab.space !== state.activeSpace);

  if (typeof peekSourceTabId !== 'undefined' && peekSourceTabId && peekSourceTabId !== tabId) {
    if (typeof closePeek === 'function') closePeek();
  }

  if (!explicitPane) {
    // 1. Already visible inside the active split view -> just focus its pane
    if (state.splitActive) {
      const existingSide = activePanes().find(p => state.activeTabId[p] === tabId);
      if (existingSide) {
        tab.lastAccessed = Date.now();
        if (state.activeTabBySpace) state.activeTabBySpace[state.activeSpace] = tabId;
        state.tabs.forEach(t => { if (t.space === state.activeSpace) t.active = t.id === tabId; });
        setFocusedPanel(existingSide);
        if (!tab.private) saveTabs();
        return;
      }
    }
    // 2. Belongs to a saved split group -> restore that entire split group cleanly
    const grp = findSplitGroupForTab(tabId);
    if (grp) {
      activateSplitGroup(grp.id, tabId);
      return;
    }
    // 3. Plain tab or favorite -> hide active split viewport (keeping split groups intact!) and display alone
    if (state.splitActive) {
      hideSplitViewport();
    }
    panel = 'left';
  }

  if (!PANES.includes(panel)) panel = 'left';

  const outgoingId = state.activeTabId[panel];
  const outgoingTab = (outgoingId && outgoingId !== tabId)
    ? state.tabs.find(t => t.id === outgoingId)
    : null;
  const switchNow = Date.now();
  if (outgoingTab) {
    outgoingTab.lastAccessed = Math.max(outgoingTab.lastAccessed || 0, switchNow);
  }

  let swappedPane = null;
  if (state.splitActive) {
    const existingSide = activePanes().find(p => p !== panel && state.activeTabId[p] === tabId);
    if (existingSide) {
      state.activeTabId[existingSide] = state.activeTabId[panel];
      swappedPane = existingSide;
    } else {
      detachTabFromSplitGroups(tabId, state.activeSplitGroupId);
    }
  }
  if (tab.favorite) {
    tab.space = state.activeSpace;
  }
  state.tabs.forEach(t => { if (t.space === state.activeSpace) t.active = t.id === tabId; });
  tab.lastAccessed = Math.max(Date.now(), outgoingTab ? (outgoingTab.lastAccessed || 0) + 1 : 0);
  tab.sleeping = false;
  state.activeTabId[panel] = tabId;
  if (state.activeTabBySpace) state.activeTabBySpace[state.activeSpace] = tabId;
  state.focusedPanel = state.splitActive && activePanes().includes(panel) ? panel : 'left';
  if (state.splitActive) {
    const panes = activePanes();
    const ids = panes.map(p => state.activeTabId[p]).filter(Boolean);
    const activeGroup = getActiveSplitGroup();
    if (activeGroup) {
      activeGroup.tabIds = ids;
      activeGroup.layout = normalizeSplitLayout(panes.length, state.splitLayout);
      activeGroup.ratio = state.splitRatio;
      activeGroup.rowRatio = state.splitRowRatio;
    } else if (ids.length >= 2) {
      const canPersist = ids.every(id => {
        const t = state.tabs.find(item => item.id === id);
        return t && !t.favorite && !t.folderId && t.space === state.activeSpace;
      });
      if (canPersist) {
        const newGroup = {
          id: 'spg_' + Math.random().toString(36).slice(2, 9),
          space: state.activeSpace,
          layout: normalizeSplitLayout(panes.length, state.splitLayout),
          ratio: state.splitRatio,
          rowRatio: state.splitRowRatio,
          tabIds: ids
        };
        state.splitGroups.push(newGroup);
        state.activeSplitGroupId = newGroup.id;
      }
    }
  }
  if (!tab.private) saveTabs();

  const isTopTabs = Boolean(document.getElementById('app-shell')?.classList.contains('tabs-top'));
  const canFastSelectDOM = !state.splitActive && !wasSplitActive && !tabMovedSpace &&
    Boolean(document.querySelector('#sidebar [data-id="' + tabId + '"], #favorites-grid [data-id="' + tabId + '"]')) &&
    (!isTopTabs || Boolean(document.querySelector('#top-tabs-strip [data-id="' + tabId + '"], #top-favorites-row [data-id="' + tabId + '"]')));
  if (canFastSelectDOM) syncActiveTabSelectionDOM();
  else renderTabs();

  const panes = activePanes();
  if (swappedPane) {
    cancelPaneTransition(panel, { immediate: true });
    cancelPaneTransition(swappedPane, { immediate: true });
  }
  const outgoingView = (!swappedPane && outgoingId && outgoingId !== tabId)
    ? document.querySelector(`webview[data-id="${outgoingId}"]`)
    : null;
  const wasHoldingNtp = !document.getElementById('aero-ntp')?.classList.contains('hidden');
  if (outgoingId && outgoingId !== tabId && typeof handleAutoPipOnSwitch === 'function') {
    handleAutoPipOnSwitch(outgoingId, tabId);
  }
  const visible = new Set(panes.map(p => state.activeTabId[p]).filter(Boolean));
  for (const view of document.querySelectorAll('webview:not(.offscreen-tab):not(.aerologie-webview)')) {
    if (!visible.has(view.dataset.id) && !view.classList.contains('is-pip-webview')) {
      view.classList.add('offscreen-tab');
      view.inert = true;
      const old = state.tabs.find(t => t.id === view.dataset.id);
      if (old && old.id !== outgoingId) old.lastAccessed = Math.min(Date.now(), tab.lastAccessed - 1);
    }
  }
  for (const side of panes) {
    const current = state.tabs.find(t => t.id === state.activeTabId[side]);
    if (!current) {
      if (state.splitActive) clearViewport(side);
      continue;
    }
    const parent = document.getElementById(side + '-panel');
    if (!parent) continue;
    if (typeof isAerologieUrl === 'function' && isAerologieUrl(current.url)) {
      cancelPaneTransition(side, { immediate: true });
      parent.querySelectorAll('webview:not(.aero-spare-webview):not(.aerologie-webview)').forEach(w => { w.className = 'offscreen-tab'; w.inert = true; });
      parent.querySelector('.panel-placeholder')?.classList.add('hidden');
      const row = document.querySelector('#sidebar [data-id="' + current.id + '"]');
      if (row && !row.classList.contains('split-tab-half')) row.classList.add('active');
      row?.classList.remove('sleeping');
      updatePaneHeader(side);
      continue;
    }
    const view = getActiveWebview(side) || createWebviewElement(current, side);
    if (view.parentElement !== parent) parent.appendChild(view);
    view.classList.remove('offscreen-tab', 'is-transition-hold');
    view.inert = false;
    parent.querySelector('.panel-placeholder')?.classList.add('hidden');
    if (side === panel && !swappedPane && (outgoingView || wasHoldingNtp)) {
      beginPaneTransition(side, outgoingView, view, current, {
        holdNtp: wasHoldingNtp && !isNewTabUrl(current.url)
      });
    }
    if (current._pendingAutoTranslateCheck && view._aeroReady && typeof checkAutoTranslateForTab === 'function') {
      current._pendingAutoTranslateCheck = false;
      checkAutoTranslateForTab(current, view);
    }
    const row = document.querySelector('#sidebar [data-id="' + current.id + '"]');
    if (row && !row.classList.contains('split-tab-half')) row.classList.add('active');
    row?.classList.remove('sleeping');
    updatePaneHeader(side);
  }

  setFocusedPanel(state.focusedPanel);
  if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
  if (typeof syncPipPlaceholder === 'function') syncPipPlaceholder();
  if (typeof syncTranslateBarForActiveTab === 'function') syncTranslateBarForActiveTab();
}

function teardownTabRuntime(tabId) {
  if (!tabId) return;
  state.audibleTabs.delete(tabId);
  state.mutedTabs.delete(tabId);
  if (typeof destroyAerologieSurface === 'function') destroyAerologieSurface(tabId);
  if (typeof cleanupMediaForTab === 'function') cleanupMediaForTab(tabId);
  if (typeof clearTabTranslationState === 'function') clearTabTranslationState(tabId);
  if (typeof tabHoverState !== 'undefined' && tabHoverState.tabId === tabId) hideTabHoverCard(true);
  for (const [trSide, tr] of paneTransitions.entries()) {
    if (tr.targetTabId === tabId || tr.outgoingView?.dataset?.id === tabId) {
      cancelPaneTransition(trSide, { immediate: true });
    }
  }
  if (typeof peekSourceTabId !== 'undefined' && peekSourceTabId === tabId) {
    if (typeof closePeek === 'function') closePeek();
  }
  if (typeof devtoolsState !== 'undefined' && devtoolsState.open && devtoolsState.tabId === tabId && typeof closeDevToolsDrawer === 'function') {
    closeDevToolsDrawer();
  }
  const wv = webviewByTabId.get(tabId) || document.querySelector(`webview[data-id="${tabId}"]`);
  if (wv) {
    if (typeof cleanupPasswordDraftForTab === 'function') cleanupPasswordDraftForTab(tabId, wv);
    unregisterWebviewIndex(tabId, wv);
    wv.remove();
  }
}

function deleteSpaceAtIndex(deletedIdx) {
  if (SPACES.length <= 1 || !Number.isInteger(deletedIdx) || deletedIdx < 0 || deletedIdx >= SPACES.length) {
    return false;
  }
  const spaceTabs = state.tabs.filter(t => !t.favorite && t.space === deletedIdx);
  const deletedIds = new Set(spaceTabs.map(t => t.id));
  for (const t of spaceTabs) {
    teardownTabRuntime(t.id);
  }

  const hitsActiveSplit = state.splitActive && (
    state.activeSpace === deletedIdx ||
    activePanes().some(p => deletedIds.has(state.activeTabId[p]))
  );
  if (hitsActiveSplit) {
    state.splitActive = false;
    state.activeSplitGroupId = null;
    for (const p of PANES) {
      if (deletedIds.has(state.activeTabId[p]) || p !== 'left') {
        state.activeTabId[p] = null;
      }
    }
    if (typeof syncSplitLayoutDOM === 'function') syncSplitLayoutDOM();
  } else {
    for (const p of PANES) {
      if (deletedIds.has(state.activeTabId[p])) state.activeTabId[p] = null;
    }
  }

  state.tabs = state.tabs.filter(t => t.favorite || t.space !== deletedIdx);
  state.folders = state.folders.filter(f => f.space !== deletedIdx);

  if (Array.isArray(state.splitGroups)) {
    const nextGroups = [];
    for (const g of state.splitGroups) {
      if (!g || g.space === deletedIdx || !Array.isArray(g.tabIds)) continue;
      const filteredIds = g.tabIds.filter(tid => !deletedIds.has(tid));
      if (filteredIds.length < 2) continue;
      g.tabIds = filteredIds;
      if (g.anchorTabId && deletedIds.has(g.anchorTabId)) g.anchorTabId = filteredIds[0];
      if (g.space > deletedIdx) g.space--;
      nextGroups.push(g);
    }
    state.splitGroups = nextGroups;
    if (state.activeSplitGroupId && !state.splitGroups.some(g => g.id === state.activeSplitGroupId)) {
      state.activeSplitGroupId = null;
    }
  }

  state.tabs.forEach(t => {
    if (t.space === deletedIdx) t.space = 0;
    else if (t.space > deletedIdx) t.space--;
  });
  state.folders.forEach(f => {
    if (f.space > deletedIdx) f.space--;
  });

  SPACES.splice(deletedIdx, 1);
  if (typeof reindexActiveTabBySpaceOnDelete === 'function') reindexActiveTabBySpaceOnDelete(deletedIdx);
  if (state.activeTabBySpace) {
    for (const k of Object.keys(state.activeTabBySpace)) {
      if (deletedIds.has(state.activeTabBySpace[k])) delete state.activeTabBySpace[k];
    }
  }

  let nextSpace;
  if (state.activeSpace === deletedIdx) nextSpace = deletedIdx > 0 ? deletedIdx - 1 : 0;
  else if (state.activeSpace > deletedIdx) nextSpace = state.activeSpace - 1;
  else nextSpace = Math.min(state.activeSpace, SPACES.length - 1);

  state.activeSpace = -1;
  saveSpaces();
  saveFolders();
  saveTabs();
  renderSpaceDots();
  switchSpace(nextSpace);
  return true;
}

function closeTab(tabId) {
  const idx = state.tabs.findIndex(t => t.id === tabId);
  if (idx === -1) return;
  const closed = state.tabs[idx];
  if (!closed.private && closed.url && closed.url !== 'about:blank') {
    state.closedTabs.push({
      url: closed.url,
      title: closed.title,
      pinned: closed.pinned,
      favorite: closed.favorite,
      pinnedUrl: closed.pinnedUrl,
      folderId: closed.folderId,
      space: closed.space
    });
    if (state.closedTabs.length > 25) state.closedTabs.shift();
  }
  const openSide = state.splitActive ? activePanes().find(p => state.activeTabId[p] === tabId) : null;
  if (openSide) {
    closePanel(openSide);
  } else {
    detachTabFromSplitGroups(tabId);
  }
  teardownTabRuntime(tabId);
  const removeIdx = state.tabs.findIndex(t => t.id === tabId);
  if (removeIdx !== -1) state.tabs.splice(removeIdx, 1);
  if (state.activeTabBySpace) {
    for (const k of Object.keys(state.activeTabBySpace)) {
      if (state.activeTabBySpace[k] === tabId) delete state.activeTabBySpace[k];
    }
  }
  document.querySelector('#sidebar [data-id="' + tabId + '"]')?.remove();
  renderTabs();

  if (state.activeTabId.left === tabId) {
    state.activeTabId.left = null;
    const liveIds = new Set([...document.querySelectorAll('webview:not(.aerologie-webview)')].map(w => w.dataset.id));
    const spaceTabs = state.tabs.filter(t => t.space === state.activeSpace);
    const newestSpaceTs = spaceTabs.reduce((max, t) => Math.max(max, t.lastAccessed || 0), 0);
    const recentFavs = state.tabs.filter(t => t.favorite && t.space !== state.activeSpace && (t.lastAccessed || 0) > newestSpaceTs);
    const rem = [...spaceTabs, ...recentFavs].sort((a, b) => {
      const diff = (b.lastAccessed || 0) - (a.lastAccessed || 0);
      if (diff !== 0) return diff;
      const aLive = liveIds.has(a.id) ? 1 : 0;
      const bLive = liveIds.has(b.id) ? 1 : 0;
      return bLive - aLive;
    });
    if (rem.length) selectTab(rem[0].id);
    else { clearViewport('left'); updateNavState(); }
  }
  for (const side of ['right', 'pane3', 'pane4']) {
    if (state.activeTabId[side] === tabId) {
      state.activeTabId[side] = null;
      clearViewport(side);
    }
  }
  if (typeof onDevToolsTargetTabClosed === 'function') onDevToolsTargetTabClosed(tabId);
  if (typeof updateSidebarAudioPlayer === 'function') updateSidebarAudioPlayer();
  saveTabs();
}

function closeTabsBatch(tabIds) {
  const raw = Array.isArray(tabIds) ? tabIds : [];
  const validSet = new Set(state.tabs.map(t => t.id));
  const uniqueIds = [...new Set(raw.filter(id => validSet.has(id)))];
  if (uniqueIds.length === 0) return;
  if (uniqueIds.length === 1) {
    closeTab(uniqueIds[0]);
    return;
  }
  const idSet = new Set(uniqueIds);

  for (const tid of uniqueIds) {
    const closed = state.tabs.find(t => t.id === tid);
    if (closed && !closed.private && closed.url && closed.url !== 'about:blank') {
      state.closedTabs.push({
        url: closed.url,
        title: closed.title,
        pinned: closed.pinned,
        favorite: closed.favorite,
        pinnedUrl: closed.pinnedUrl,
        folderId: closed.folderId,
        space: closed.space
      });
      if (state.closedTabs.length > 25) state.closedTabs.shift();
    }
  }

  if (Array.isArray(state.splitGroups)) {
    const nextGroups = [];
    for (const g of state.splitGroups) {
      if (!g || !Array.isArray(g.tabIds)) continue;
      const filtered = g.tabIds.filter(tid => !idSet.has(tid));
      if (filtered.length < 2) continue;
      g.tabIds = filtered;
      if (g.anchorTabId && idSet.has(g.anchorTabId)) g.anchorTabId = filtered[0];
      nextGroups.push(g);
    }
    state.splitGroups = nextGroups;
    if (state.activeSplitGroupId && !state.splitGroups.some(g => g.id === state.activeSplitGroupId)) {
      state.activeSplitGroupId = null;
    }
  }

  const prevLeftClosed = idSet.has(state.activeTabId.left);
  if (state.splitActive) {
    const panes = activePanes();
    const survivors = panes.map(p => state.activeTabId[p]).filter(id => id && !idSet.has(id));
    if (survivors.length < 2) {
      state.splitActive = false;
      state.activeSplitGroupId = null;
      state.paneCount = 2;
      state.splitLayout = 'cols-2';
      state.activeTabId.left = survivors[0] || null;
      for (const side of ['right', 'pane3', 'pane4']) {
        state.activeTabId[side] = null;
        clearViewport(side);
      }
      if (typeof syncSplitLayoutDOM === 'function') syncSplitLayoutDOM();
    } else if (panes.some(p => idSet.has(state.activeTabId[p]))) {
      if (typeof applySplitState === 'function') applySplitState(survivors);
    }
  } else {
    for (const side of ['right', 'pane3', 'pane4']) {
      if (state.activeTabId[side] && idSet.has(state.activeTabId[side])) {
        state.activeTabId[side] = null;
        clearViewport(side);
      }
    }
  }

  for (const tid of uniqueIds) {
    teardownTabRuntime(tid);
    document.querySelector('#sidebar [data-id="' + tid + '"]')?.remove();
    if (typeof onDevToolsTargetTabClosed === 'function') onDevToolsTargetTabClosed(tid);
  }

  state.tabs = state.tabs.filter(t => !idSet.has(t.id));
  if (state.activeTabBySpace) {
    for (const k of Object.keys(state.activeTabBySpace)) {
      if (idSet.has(state.activeTabBySpace[k])) delete state.activeTabBySpace[k];
    }
  }

  renderTabs();

  if (prevLeftClosed || !state.activeTabId.left) {
    if (state.activeTabId.left && !idSet.has(state.activeTabId.left)) {
      selectTab(state.activeTabId.left);
    } else {
      state.activeTabId.left = null;
      const liveIds = new Set([...document.querySelectorAll('webview:not(.aerologie-webview)')].map(w => w.dataset.id));
      const spaceTabs = state.tabs.filter(t => t.space === state.activeSpace);
      const newestSpaceTs = spaceTabs.reduce((max, t) => Math.max(max, t.lastAccessed || 0), 0);
      const recentFavs = state.tabs.filter(t => t.favorite && t.space !== state.activeSpace && (t.lastAccessed || 0) > newestSpaceTs);
      const rem = [...spaceTabs, ...recentFavs].sort((a, b) => {
        const diff = (b.lastAccessed || 0) - (a.lastAccessed || 0);
        if (diff !== 0) return diff;
        const aLive = liveIds.has(a.id) ? 1 : 0;
        const bLive = liveIds.has(b.id) ? 1 : 0;
        return bLive - aLive;
      });
      if (rem.length) selectTab(rem[0].id);
      else { clearViewport('left'); updateNavState(); }
    }
  }

  if (typeof updateSidebarAudioPlayer === 'function') updateSidebarAudioPlayer();
  saveTabs();
}

function detachTabToNewWindow(tabId, screenPoint = null) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return false;
  const payload = {};
  if (tab.url && (/^https?:\/\//i.test(tab.url) || /^aero:[a-z0-9_-]{1,40}$/i.test(tab.url))) {
    payload.url = tab.url;
  }
  if (tab.private) payload.private = true;
  if (screenPoint && Number.isFinite(screenPoint.x) && Number.isFinite(screenPoint.y)) {
    payload.x = Math.round(screenPoint.x);
    payload.y = Math.round(screenPoint.y);
  }
  if (window.api?.send) window.api.send('open-new-window', payload);
  if (!tab.favorite && !tab.pinned) {
    closeTab(tabId);
    if (typeof showToast === 'function') showToast('Onglet détaché dans une nouvelle fenêtre');
  } else {
    if (typeof showToast === 'function') showToast('Ouvert dans une nouvelle fenêtre');
  }
  return true;
}

function restoreClosedTab() {
  const entry = state.closedTabs.pop();
  if (!entry) return showToast('Aucun onglet récemment fermé');
  const targetSpace = SPACES[entry.space] ? entry.space : state.activeSpace;
  if (targetSpace !== state.activeSpace) switchSpace(targetSpace);
  const tab = createNewTab(entry.url, entry.pinned, targetSpace, entry.title, entry.favorite, { folderId: entry.folderId });
  if (entry.pinnedUrl) tab.pinnedUrl = entry.pinnedUrl;
  renderTabs();
  selectTab(tab.id);
  showToast(`Onglet restauré : ${tab.title}`);
}

function syncActiveTabSelectionDOM() {
  const visibleIds = new Set(activePanes().map(p => state.activeTabId[p]).filter(Boolean));
  document.querySelectorAll('#favorites-grid .fav-item[data-id], #sidebar .tab-item[data-id]:not(.split-tab-item), #top-tabs-strip .top-tab-item[data-id]:not(.top-tab-split)').forEach(el => {
    const isAct = visibleIds.has(el.dataset.id);
    el.classList.toggle('active', isAct);
    if (isAct) el.classList.remove('sleeping');
  });
  if (typeof syncPeekTabBadge === 'function') syncPeekTabBadge();
}

function clearViewport(panel) {
  cancelPaneTransition(panel, { immediate: true });
  const ph = document.querySelector(`#${panel}-panel .panel-placeholder`);
  if (ph) ph.classList.toggle('hidden', panel === 'left');
  document.querySelectorAll(`#${panel}-panel webview:not(.aero-spare-webview):not(.aerologie-webview)`).forEach(w => {
    w.classList.add('offscreen-tab');
    w.inert = true;
  });
  updatePaneHeader(panel);
  if (panel === 'left') updateOmnibox(null);
  if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
  if (typeof syncPipPlaceholder === 'function') syncPipPlaceholder();
  if (typeof syncTranslateBarForActiveTab === 'function') syncTranslateBarForActiveTab();
}

function renderTabs() {
  pruneSplitGroups();
  const favGrid = document.getElementById('favorites-grid');
  const pinnedList = document.getElementById('pinned-tabs-list');
  const todayList = document.getElementById('today-tabs-list');
  if (favGrid) favGrid.innerHTML = '';
  if (pinnedList) pinnedList.innerHTML = '';
  if (todayList) todayList.innerHTML = '';

  const visibleIds = new Set(activePanes().map(p => state.activeTabId[p]).filter(Boolean));

  // Global favorites grid
  state.tabs.forEach(tab => {
    if (tab.favorite && favGrid) {
      const fav = document.createElement('div');
      const drifted = tab.pinnedUrl && tab.url !== tab.pinnedUrl;
      fav.className = `fav-item ${visibleIds.has(tab.id) ? 'active' : ''} ${drifted ? 'drifted' : ''}`;
      fav.setAttribute('data-id', tab.id);
      fav.setAttribute('aria-label', drifted ? `${tab.title} (Modifié)` : tab.title);
      fav.tabIndex = 0;
      fav.setAttribute('role', 'button');

      if (tab.favicon) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = tab.favicon;
        img.onerror = () => {
          fav.innerHTML = defaultFavSVG(tab);
          requestFallbackFaviconForTab(tab, { force: true });
        };
        fav.appendChild(img);
      } else {
        fav.innerHTML = defaultFavSVG(tab);
        requestFallbackFaviconForTab(tab);
      }
      fav.addEventListener('mouseenter', () => {
        if (!tab.private && /^https?:\/\//i.test(tab.url)) preconnectUrl(tab.url, partitionForTab(tab));
      });
      fav.addEventListener('click', () => selectTab(tab.id));
      fav.addEventListener('auxclick', e => {
        if (e.button === 1) { e.preventDefault(); e.stopPropagation(); closeTab(tab.id); }
      });
      fav.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); showContextMenu(e, tab.id); });
      favGrid.appendChild(fav);
    }
  });

  // Map every persistent split group in the active space (both active and inactive!)
  const spaceFolders = state.folders.filter(f => f.space === state.activeSpace);
  const groupByTabId = new Map();
  const groupEntriesById = new Map();
  for (const g of state.splitGroups) {
    if (g.space !== state.activeSpace) continue;
    const entries = g.tabIds
      .map((tid, idx) => ({ pane: PANES[idx], tab: state.tabs.find(t => t.id === tid) }))
      .filter(e => e.pane && e.tab && !e.tab.favorite && !e.tab.folderId && e.tab.space === state.activeSpace);
    if (entries.length < 2) continue;
    groupEntriesById.set(g.id, { group: g, entries });
    for (const e of entries) groupByTabId.set(e.tab.id, g.id);
  }

  // Fallback for an active split whose tabs include a favorite (non-persisted pill)
  const fallbackActiveEntries = (state.splitActive && !state.activeSplitGroupId)
    ? activePanes()
        .map(pane => ({ pane, tab: state.tabs.find(t => t.id === state.activeTabId[pane]) }))
        .filter(e => e.tab)
    : [];
  const fallbackMerge = fallbackActiveEntries.length >= 2 &&
    new Set(fallbackActiveEntries.map(e => e.tab.id)).size === fallbackActiveEntries.length &&
    fallbackActiveEntries.every(e => !e.tab.favorite && !e.tab.folderId && e.tab.space === state.activeSpace);
  const fallbackIds = fallbackMerge ? new Set(fallbackActiveEntries.map(e => e.tab.id)) : new Set();

  const rendered = new Set();

  // Render Pinned Folders & Nested Subfolders for activeSpace
  if (pinnedList) {
    const spacePinnedTabs = state.tabs.filter(t => !t.favorite && t.pinned && t.space === state.activeSpace);
    const folderById = new Map(spaceFolders.map(f => [f.id, f]));
    const visitedFolders = new Set();

    const renderFolderGroup = (folder, depth = 0) => {
      if (!folder || visitedFolders.has(folder.id) || depth > 10) return null;
      visitedFolders.add(folder.id);

      const childFolders = spaceFolders.filter(cf => cf.parentId === folder.id && !visitedFolders.has(cf.id));
      const folderTabs = spacePinnedTabs.filter(t => t.folderId === folder.id);
      const totalTabs = countFolderTreeTabs(folder.id, spaceFolders, spacePinnedTabs);

      const group = document.createElement('div');
      group.className = `folder-group ${folder.collapsed ? 'collapsed' : ''}${depth > 0 ? ' is-subfolder' : ''}`;
      group.dataset.depth = String(Math.min(6, depth));

      const header = document.createElement('div');
      header.className = 'folder-header';
      header.dataset.folderId = folder.id;
      header.tabIndex = 0;
      header.setAttribute('role', 'button');

      const chevron = document.createElement('span');
      chevron.className = 'folder-chevron';
      chevron.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
      header.appendChild(chevron);

      const icon = document.createElement('span');
      icon.className = 'folder-icon';
      icon.innerHTML = depth > 0
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'
        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
      header.appendChild(icon);

      const name = document.createElement('span');
      name.className = 'folder-name';
      name.textContent = folder.name;
      header.appendChild(name);

      const count = document.createElement('span');
      count.className = 'folder-count';
      count.textContent = String(totalTabs);
      header.appendChild(count);

      header.addEventListener('click', () => {
        folder.collapsed = !folder.collapsed;
        group.classList.toggle('collapsed', folder.collapsed);
        saveFolders();
      });
      header.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        showContextMenu(e, null, folder.id);
      });

      const body = document.createElement('div');
      body.className = 'folder-items';
      for (const cf of childFolders) {
        const subEl = renderFolderGroup(cf, depth + 1);
        if (subEl) body.appendChild(subEl);
      }
      for (const tab of folderTabs) {
        body.appendChild(createTabListItem(tab));
        rendered.add(tab.id);
      }

      group.appendChild(header);
      group.appendChild(body);
      return group;
    };

    const rootFolders = spaceFolders.filter(f => !f.parentId || !folderById.has(f.parentId) || f.parentId === f.id);
    for (const folder of rootFolders) {
      const el = renderFolderGroup(folder, 0);
      if (el) pinnedList.appendChild(el);
    }
    // Render any folders trapped in an unlikely parent cycle as roots so nothing disappears
    for (const folder of spaceFolders) {
      if (!visitedFolders.has(folder.id)) {
        const el = renderFolderGroup(folder, 0);
        if (el) pinnedList.appendChild(el);
      }
    }
  }

  const renderedGroups = new Set();
  for (const tab of state.tabs) {
    if (tab.favorite || tab.space !== state.activeSpace || rendered.has(tab.id)) continue;
    if (tab.folderId && spaceFolders.some(f => f.id === tab.folderId)) continue;
    const gid = groupByTabId.get(tab.id);
    if (gid && groupEntriesById.has(gid)) {
      const { group: g, entries } = groupEntriesById.get(gid);
      const anchorId = (g.anchorTabId && entries.some(e => e.tab.id === g.anchorTabId))
        ? g.anchorTabId
        : entries[0].tab.id;
      if (tab.id !== anchorId) continue;
      const isActiveGroup = state.splitActive && state.activeSplitGroupId === g.id;
      const targetList = tab.pinned ? pinnedList : todayList;
      if (targetList) targetList.append(createSplitTabListItem(entries, isActiveGroup, g.id));
      entries.forEach(e => rendered.add(e.tab.id));
      renderedGroups.add(g.id);
    } else if (fallbackMerge && fallbackIds.has(tab.id)) {
      const targetList = fallbackActiveEntries[0].tab.pinned ? pinnedList : todayList;
      if (targetList) targetList.append(createSplitTabListItem(fallbackActiveEntries, true, null));
      fallbackActiveEntries.forEach(e => rendered.add(e.tab.id));
    } else {
      const targetList = tab.pinned ? pinnedList : todayList;
      if (targetList) targetList.append(createTabListItem(tab));
      rendered.add(tab.id);
    }
  }
  for (const [gid, { group: g, entries }] of groupEntriesById.entries()) {
    if (renderedGroups.has(gid)) continue;
    const isActiveGroup = state.splitActive && state.activeSplitGroupId === g.id;
    const targetList = entries[0].tab.pinned ? pinnedList : todayList;
    if (targetList) targetList.append(createSplitTabListItem(entries, isActiveGroup, g.id));
    entries.forEach(e => rendered.add(e.tab.id));
  }
  if (document.getElementById('app-shell')?.classList.contains('tabs-top')) {
    renderTopTabs(visibleIds, groupByTabId, groupEntriesById, fallbackMerge, fallbackIds, fallbackActiveEntries);
  }
  if (typeof syncPeekTabBadge === 'function') syncPeekTabBadge();
}

function createTopTabFavEl(tab) {
  const fav = document.createElement('span');
  fav.className = 'top-tab-fav';
  if (tab.private) {
    fav.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab.favicon) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = tab.favicon;
    img.onerror = () => {
      fav.innerHTML = defaultFavSVG(tab);
      requestFallbackFaviconForTab(tab, { force: true });
    };
    fav.appendChild(img);
  } else {
    fav.innerHTML = defaultFavSVG(tab);
    requestFallbackFaviconForTab(tab);
  }
  return fav;
}

function createTopTabItem(tab, isFavorite, visibleIds) {
  const el = document.createElement('div');
  const drifted = isFavorite && tab.pinnedUrl && tab.url !== tab.pinnedUrl;
  el.className = `top-tab-item ${isFavorite ? 'is-fav' : ''} ${visibleIds.has(tab.id) ? 'active' : ''} ${tab.sleeping ? 'sleeping' : ''} ${drifted ? 'drifted' : ''}`;
  el.dataset.id = tab.id;
  el.tabIndex = 0;
  el.setAttribute('role', 'tab');
  el.setAttribute('aria-label', drifted ? `${tab.title} (Modifié)` : (tab.title || 'Nouvel onglet'));

  el.appendChild(createTopTabFavEl(tab));

  if (!isFavorite) {
    const title = document.createElement('span');
    title.className = 'top-tab-title';
    title.textContent = tab.title || 'Nouvel onglet';
    el.appendChild(title);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'top-tab-close';
    close.title = 'Fermer cet onglet';
    close.setAttribute('aria-label', 'Fermer cet onglet');
    close.innerHTML = '<svg width="8" height="8" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    close.addEventListener('click', e => { e.stopPropagation(); closeTab(tab.id); });
    el.appendChild(close);
  }

  el.addEventListener('mouseenter', () => {
    if (tab.sleeping && !tab.private && /^https?:\/\//i.test(tab.url)) preconnectUrl(tab.url, partitionForTab(tab));
  });
  el.addEventListener('click', () => selectTab(tab.id));
  el.addEventListener('auxclick', e => {
    if (e.button === 1) { e.preventDefault(); e.stopPropagation(); closeTab(tab.id); }
  });
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); showContextMenu(e, tab.id); });
  return el;
}

function createTopSplitTabItem(entries, isGroupActive, groupId) {
  const el = document.createElement('div');
  el.className = `top-tab-item top-tab-split${isGroupActive ? ' active' : ''}`;
  if (groupId) el.dataset.splitGroupId = groupId;
  const focused = getFocusedPanel();

  entries.forEach(({ pane, tab }, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.className = 'top-split-sep';
      el.appendChild(sep);
    }
    const half = document.createElement('div');
    half.className = `top-split-half ${isGroupActive && focused === pane ? 'active' : ''}`;
    half.dataset.id = tab.id;
    half.dataset.pane = pane;
    half.tabIndex = 0;
    half.setAttribute('role', 'button');
    half.setAttribute('aria-label', tab.title || 'Onglet');
    half.appendChild(createTopTabFavEl(tab));

    const title = document.createElement('span');
    title.className = 'top-tab-title';
    title.textContent = tab.title || 'Onglet';
    half.appendChild(title);

    half.addEventListener('click', e => {
      e.stopPropagation();
      if (groupId) activateSplitGroup(groupId, tab.id);
      else selectTab(tab.id, pane, { replaceInSplit: true });
    });
    half.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      showContextMenu(e, tab.id);
    });
    el.appendChild(half);
  });

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'top-tab-close';
  close.title = 'Fermer les onglets partagés';
  close.setAttribute('aria-label', 'Fermer les onglets partagés');
  close.innerHTML = '<svg width="8" height="8" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  close.addEventListener('click', e => {
    e.stopPropagation();
    const ids = entries.map(item => item.tab.id);
    closeTabsBatch(ids);
  });
  el.appendChild(close);
  return el;
}

function folderHasVisibleTab(folderId, visibleIds, spaceFolders, spaceTabs, seen = new Set()) {
  if (!folderId || seen.has(folderId)) return false;
  seen.add(folderId);
  if (spaceTabs.some(t => t.pinned && t.folderId === folderId && visibleIds.has(t.id))) return true;
  const children = spaceFolders.filter(f => f.parentId === folderId);
  return children.some(child => folderHasVisibleTab(child.id, visibleIds, spaceFolders, spaceTabs, seen));
}

function createTopFolderPill(folder, visibleIds, spaceFolders, spaceTabs) {
  const el = document.createElement('button');
  el.type = 'button';
  const hasActive = folderHasVisibleTab(folder.id, visibleIds, spaceFolders, spaceTabs);
  el.className = `top-folder-pill${hasActive ? ' active' : ''}`;
  el.dataset.folderId = folder.id;
  el.title = folder.name || 'Dossier';
  el.setAttribute('aria-label', `Dossier ${folder.name || 'Dossier'}`);

  const ico = document.createElement('span');
  ico.className = 'top-folder-pill-ico';
  ico.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';

  const title = document.createElement('span');
  title.className = 'top-folder-pill-title';
  title.textContent = folder.name || 'Dossier';

  const chev = document.createElement('span');
  chev.className = 'top-folder-pill-chev';
  chev.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

  el.append(ico, title, chev);
  el.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof renderTopFoldersPopover === 'function') renderTopFoldersPopover(folder.id);
    if (typeof togglePopover === 'function') {
      togglePopover('top-folders-popover', el, { anchorKey: `folder:${folder.id}` });
    }
  });
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof closeAllPopovers === 'function') closeAllPopovers();
    showContextMenu(e, null, folder.id);
  });
  return el;
}

function renderTopTabs(visibleIds, groupByTabId, groupEntriesById, fallbackMerge, fallbackIds, fallbackActiveEntries) {
  const strip = document.getElementById('top-tabs-strip');
  if (!strip) return;
  strip.innerHTML = '';

  const favTabs = state.tabs.filter(t => t.favorite);
  for (const tab of favTabs) {
    strip.appendChild(createTopTabItem(tab, true, visibleIds));
  }

  const spaceTabs = state.tabs.filter(t => !t.favorite && t.space === state.activeSpace);
  const spaceFolders = (state.folders || []).filter(f => f.space === state.activeSpace);
  const folderIdSet = new Set(spaceFolders.map(f => f.id));
  const rootFolders = spaceFolders.filter(f => !f.parentId || !folderIdSet.has(f.parentId));
  const topLevelTabs = spaceTabs.filter(t => !(t.pinned && t.folderId && folderIdSet.has(t.folderId)));

  if (favTabs.length && (rootFolders.length || topLevelTabs.length)) {
    const sep = document.createElement('div');
    sep.className = 'top-tab-fav-sep';
    strip.appendChild(sep);
  }

  for (const folder of rootFolders) {
    strip.appendChild(createTopFolderPill(folder, visibleIds, spaceFolders, spaceTabs));
  }

  if (rootFolders.length && topLevelTabs.length) {
    const sep = document.createElement('div');
    sep.className = 'top-tab-fav-sep';
    strip.appendChild(sep);
  }

  const orderedSpaceTabs = [
    ...topLevelTabs.filter(t => t.pinned),
    ...topLevelTabs.filter(t => !t.pinned)
  ];
  const renderedTop = new Set();
  const renderedTopGroups = new Set();
  for (const tab of orderedSpaceTabs) {
    if (renderedTop.has(tab.id)) continue;
    const gid = groupByTabId?.get(tab.id);
    if (gid && groupEntriesById?.has(gid)) {
      const { group: g, entries } = groupEntriesById.get(gid);
      const anchorId = (g.anchorTabId && entries.some(e => e.tab.id === g.anchorTabId))
        ? g.anchorTabId
        : entries[0].tab.id;
      if (tab.id !== anchorId) continue;
      const isActiveGroup = state.splitActive && state.activeSplitGroupId === g.id;
      strip.appendChild(createTopSplitTabItem(entries, isActiveGroup, g.id));
      entries.forEach(e => renderedTop.add(e.tab.id));
      renderedTopGroups.add(g.id);
    } else if (fallbackMerge && fallbackIds?.has(tab.id)) {
      strip.appendChild(createTopSplitTabItem(fallbackActiveEntries, true, null));
      fallbackActiveEntries.forEach(e => renderedTop.add(e.tab.id));
    } else {
      strip.appendChild(createTopTabItem(tab, false, visibleIds));
      renderedTop.add(tab.id);
    }
  }
  if (groupEntriesById) {
    for (const [gid, { group: g, entries }] of groupEntriesById.entries()) {
      if (renderedTopGroups.has(gid)) continue;
      const isActiveGroup = state.splitActive && state.activeSplitGroupId === g.id;
      strip.appendChild(createTopSplitTabItem(entries, isActiveGroup, g.id));
      entries.forEach(e => renderedTop.add(e.tab.id));
    }
  }
  if (typeof syncTopFoldersButton === 'function') syncTopFoldersButton();
}

function syncTabKeepActiveToWebview(tab, wv = null) {
  if (!tab) return;
  const view = wv || webviewByTabId.get(tab.id) || document.querySelector(`webview[data-id="${tab.id}"]`);
  if (!view) return;
  view.classList.toggle('is-keep-active-webview', Boolean(tab.keepActive));
  try {
    const gid = view.getWebContentsId();
    if (!Number.isSafeInteger(gid)) return;
    window.api.invoke('set-tab-keep-active', { id: gid, enabled: Boolean(tab.keepActive) }).catch(() => {});
  } catch {}
}

function toggleTabKeepActive(tabId) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;
  if (tab.keepActive) {
    delete tab.keepActive;
    syncTabKeepActiveToWebview(tab);
    showToast('Maintien au premier plan désactivé');
  } else {
    tab.keepActive = true;
    tab.sleeping = false;
    tab.lastAccessed = Date.now();
    let wv = webviewByTabId.get(tab.id) || document.querySelector(`webview[data-id="${tab.id}"]`);
    if (!wv && !(typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) && tab.url && tab.url !== 'about:blank') {
      const host = document.getElementById('left-panel');
      if (host) {
        wv = createWebviewElement(tab, 'left');
        wv.classList.add('offscreen-tab', 'is-keep-active-webview');
        wv.inert = true;
      }
    }
    if (wv) syncTabKeepActiveToWebview(tab, wv);
    showToast('Onglet maintenu actif au premier plan');
  }
  if (typeof renderTabs === 'function') renderTabs();
  else updateTabDOM(tab);
  if (!tab.private) saveTabs();
}

function createTabListItem(tab) {
  const isVisible = activePanes().some(p => state.activeTabId[p] === tab.id);
  const el = document.createElement('div');
  el.className = `tab-item ${isVisible ? 'active' : ''} ${tab.sleeping ? 'sleeping' : ''} ${tab.private ? 'private-tab' : ''} ${tab.keepActive ? 'is-keep-active' : ''}`;
  el.setAttribute('data-id', tab.id);
  el.tabIndex = 0;
  el.setAttribute('aria-label', tab.title || 'Nouvel onglet');

  const fav = document.createElement('div');
  fav.className = 'tab-fav';
  if (tab.private) {
    fav.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab.favicon) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = tab.favicon;
    img.onerror = () => {
      fav.innerHTML = defaultFavSVG(tab);
      requestFallbackFaviconForTab(tab, { force: true });
    };
    fav.appendChild(img);
  } else {
    fav.innerHTML = defaultFavSVG(tab);
    requestFallbackFaviconForTab(tab);
  }
  el.appendChild(fav);

  const title = document.createElement('div');
  title.className = 'tab-title';
  title.innerText = tab.title;
  el.appendChild(title);

  // Pinned URL reset badge if drifted
  if (tab.pinned && tab.pinnedUrl && tab.url !== tab.pinnedUrl) {
    const resetBtn = document.createElement('button');
    resetBtn.className = 'tab-inline-btn tab-reset-btn';
    resetBtn.title = 'Revenir à l’adresse épinglée';
    resetBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';
    resetBtn.addEventListener('click', e => {
      e.stopPropagation();
      resetToPinnedUrl(tab.id);
    });
    el.appendChild(resetBtn);
  }

  // Keep-active (foreground spoof) indicator
  if (tab.keepActive) {
    const kaBtn = document.createElement('button');
    kaBtn.type = 'button';
    kaBtn.className = 'tab-inline-btn tab-keep-active-btn';
    kaBtn.title = 'Maintenu actif en arrière-plan (cliquer pour désactiver)';
    kaBtn.setAttribute('aria-label', 'Maintenu actif en arrière-plan');
    kaBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    kaBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleTabKeepActive(tab.id);
    });
    el.appendChild(kaBtn);
  }

  // Audio / Mute indicator
  if (state.audibleTabs.has(tab.id) || state.mutedTabs.has(tab.id)) {
    const muted = state.mutedTabs.has(tab.id);
    const audioBtn = document.createElement('button');
    audioBtn.className = `tab-inline-btn tab-audio-btn ${muted ? 'muted' : ''}`;
    audioBtn.title = muted ? 'Réactiver le son' : 'Couper le son de cet onglet';
    audioBtn.innerHTML = muted
      ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
      : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
    audioBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof toggleTabMute === 'function') toggleTabMute(tab.id);
    });
    el.appendChild(audioBtn);
  }

  const close = document.createElement('button');
  close.title = 'Fermer cet onglet';
  close.className = 'tab-close-btn';
  close.innerHTML = '<svg width="8" height="8" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  close.addEventListener('click', e => { e.stopPropagation(); closeTab(tab.id); });
  el.appendChild(close);

  el.addEventListener('mouseenter', () => {
    if (tab.sleeping && !tab.private && /^https?:\/\//i.test(tab.url)) preconnectUrl(tab.url, partitionForTab(tab));
  });
  el.addEventListener('click', () => selectTab(tab.id));
  el.addEventListener('auxclick', e => {
    if (e.button === 1) { e.preventDefault(); e.stopPropagation(); closeTab(tab.id); }
  });
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); showContextMenu(e, tab.id); });
  return el;
}

function createSplitTabListItem(entries, isGroupActive = true, groupId = null) {
  // Supports 2, 3, or 4 panes seamlessly; preserves .left-half and .right-half classes on first two
  const normalized = Array.isArray(entries) ? entries : [
    { pane: 'left', tab: entries },
    { pane: 'right', tab: arguments[1] }
  ];
  const el = document.createElement('div');
  el.className = `tab-item split-tab-item${isGroupActive ? ' active' : ''}`;
  if (groupId) el.dataset.splitGroupId = groupId;
  if (normalized[0]) el.setAttribute('data-left-id', normalized[0].tab.id);
  if (normalized[1]) el.setAttribute('data-right-id', normalized[1].tab.id);

  const focused = getFocusedPanel();

  normalized.forEach(({ pane, tab }, idx) => {
    if (idx > 0) {
      const sep = document.createElement('div');
      sep.className = 'split-tab-separator';
      el.appendChild(sep);
    }
    const legacySide = idx === 0 ? 'left-half' : idx === normalized.length - 1 ? 'right-half' : 'mid-half';
    const half = document.createElement('div');
    half.className = `split-tab-half ${legacySide} ${pane}-half ${isGroupActive && focused === pane ? 'active' : ''} ${tab.sleeping ? 'sleeping' : ''}`;
    half.setAttribute('data-id', tab.id);
    half.dataset.pane = pane;
    half.tabIndex = 0;
    half.setAttribute('role', 'button');
    half.setAttribute('aria-label', tab.title || 'Onglet');

    const fav = document.createElement('div');
    fav.className = 'tab-fav';
    if (tab.favicon) {
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.onerror = () => { fav.innerHTML = defaultFavSVG(tab); };
      fav.appendChild(img);
    } else {
      fav.innerHTML = defaultFavSVG(tab);
    }
    half.appendChild(fav);

    const title = document.createElement('div');
    title.className = 'tab-title';
    title.innerText = tab.title;
    half.appendChild(title);

    half.addEventListener('click', e => {
      e.stopPropagation();
      if (groupId) activateSplitGroup(groupId, tab.id);
      else selectTab(tab.id, pane, { replaceInSplit: true });
    });
    half.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      showContextMenu(e, tab.id);
    });
    el.appendChild(half);
  });

  const close = document.createElement('button');
  close.title = 'Fermer les onglets partagés';
  close.className = 'tab-close-btn';
  close.innerHTML = '<svg width="8" height="8" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  close.addEventListener('click', e => {
    e.stopPropagation();
    const ids = normalized.map(item => item.tab.id);
    closeTabsBatch(ids);
  });
  el.appendChild(close);

  return el;
}

function updateTabDOM(tab) {
  document.querySelectorAll(`.tab-item[data-id="${tab.id}"], .split-tab-half[data-id="${tab.id}"], .top-tab-item[data-id="${tab.id}"], .top-split-half[data-id="${tab.id}"]`).forEach(el => {
    el.setAttribute('aria-label', tab.title || 'Nouvel onglet');
    const t = el.querySelector('.tab-title, .top-tab-title');
    if (t) t.innerText = tab.title;
    const f = el.querySelector('.tab-fav, .top-tab-fav');
    if (!tab.private && f) {
      if (tab.favicon && f.firstElementChild?.src !== tab.favicon) {
        f.innerHTML = '';
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = tab.favicon;
        img.onerror = () => { f.innerHTML = defaultFavSVG(tab); };
        f.appendChild(img);
      } else if (!tab.favicon) {
        const wantsAero = isNewTabUrl(tab.url);
        const wantsApp = typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url);
        const hasAero = !!f.querySelector('.aero-mark');
        const hasApp = !!f.querySelector('.aero-app-fav');
        const hasDirectImg = f.firstElementChild?.tagName === 'IMG';
        if (hasDirectImg || wantsAero !== hasAero || wantsApp !== hasApp) {
          f.innerHTML = defaultFavSVG(tab);
        }
      }
    }
    if (el.classList.contains('is-fav')) {
      const drifted = tab.pinnedUrl && tab.url !== tab.pinnedUrl;
      el.classList.toggle('drifted', !!drifted);
    }
    if (el.classList.contains('tab-item') && !el.classList.contains('split-tab-item') && tab.pinned) {
      const existingReset = el.querySelector('.tab-reset-btn');
      const drifted = tab.pinnedUrl && tab.url !== tab.pinnedUrl;
      if (drifted && !existingReset) renderTabs();
      else if (!drifted && existingReset) existingReset.remove();
    }
  });

  const favEl = document.querySelector(`.fav-item[data-id="${tab.id}"]`);
  if (favEl) {
    const drifted = tab.pinnedUrl && tab.url !== tab.pinnedUrl;
    favEl.classList.toggle('drifted', !!drifted);
    favEl.setAttribute('aria-label', tab.title || 'Favori');
    if (tab.favicon && favEl.firstElementChild?.src !== tab.favicon) {
      favEl.innerHTML = '';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = tab.favicon;
      img.onerror = () => { favEl.innerHTML = defaultFavSVG(tab); };
      favEl.appendChild(img);
    } else if (!tab.favicon) {
      const wantsAero = !tab.private && isNewTabUrl(tab.url);
      const wantsApp = !tab.private && typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url);
      const hasAero = !!favEl.querySelector('.aero-mark');
      const hasApp = !!favEl.querySelector('.aero-app-fav');
      const hasDirectImg = favEl.firstElementChild?.tagName === 'IMG';
      if (hasDirectImg || wantsAero !== hasAero || wantsApp !== hasApp) {
        favEl.innerHTML = defaultFavSVG(tab);
      }
    }
  }
  if (typeof syncPeekTabBadge === 'function') syncPeekTabBadge();
  if (typeof tabHoverState !== 'undefined' && tabHoverState.open && tabHoverState.tabId === tab.id && tabHoverState.anchorEl?.isConnected) {
    renderTabHoverCardContent(tab);
  }
}

function updateNavState() {
  const wv = getActiveWebview(getFocusedPanel());
  const back = document.getElementById('back-btn');
  const fwd = document.getElementById('forward-btn');
  const topBack = document.getElementById('top-back-btn');
  const topFwd = document.getElementById('top-forward-btn');
  const topReload = document.getElementById('top-reload-btn');
  let canBack = false;
  let canFwd = false;
  if (wv) {
    try { canBack = wv.canGoBack(); canFwd = wv.canGoForward(); }
    catch { canBack = false; canFwd = false; }
  }
  if (back) back.disabled = !canBack;
  if (fwd) fwd.disabled = !canFwd;
  if (topBack) topBack.disabled = !canBack;
  if (topFwd) topFwd.disabled = !canFwd;
  if (topReload) topReload.disabled = !wv;
  if (state.splitActive) {
    for (const side of activePanes()) updatePaneHeader(side);
  }
}

function getActiveWebview(panel = 'left') {
  const id = state.activeTabId[panel];
  if (!id) return null;
  const cached = webviewByTabId.get(id);
  if (cached && cached.isConnected) return cached;
  if (cached && !cached.isConnected) unregisterWebviewIndex(id, cached);
  const found = document.querySelector(`webview[data-id="${id}"]`);
  if (found) webviewByTabId.set(id, found);
  return found;
}

function isSafeFaviconUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  if (/^https:\/\//i.test(url)) return true;
  return url.length <= 98304 && /^data:image\/(?:png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon|svg\+xml)(?:;[a-z0-9=._+-]+)*(?:;base64,[a-z0-9+/=\s]+|,[^\x00-\x1f]+)$/i.test(url);
}

function scoreFaviconURL(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.startsWith('data:image/')) return 40;
  if (/\.svg(\?|#|$)/.test(lower)) return 30;
  if (/\.png(\?|#|$)/.test(lower)) return 24;
  if (/\.webp(\?|#|$)/.test(lower)) return 18;
  if (/\.jpe?g(\?|#|$)/.test(lower)) return 10;
  return 5;
}

const resolvedOriginFavicons = new Map();
const pendingOriginFaviconRequests = new Map();
const backfilledOrigins = new Map();
const backfilledExactUrls = new Map();

function setBoundedRendererMap(map, key, value, max = 256) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function getUrlOriginKey(rawUrl) {
  if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) return '';
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.origin.toLowerCase();
  } catch {
    return '';
  }
}

function backfillHistoryFavicon(origin, exactUrl, favicon) {
  if (!isSafeFaviconUrl(favicon) || !Array.isArray(state.history) || !state.history.length) return false;
  if (origin && backfilledOrigins.get(origin) === favicon && (!exactUrl || backfilledExactUrls.get(exactUrl) === favicon)) {
    return false;
  }
  let changed = false;
  for (const h of state.history) {
    if (!h) continue;
    if (exactUrl && h.url === exactUrl && h.favicon !== favicon) {
      h.favicon = favicon;
      changed = true;
    } else if (origin && !isSafeFaviconUrl(h.favicon) && getUrlOriginKey(h.url) === origin) {
      h.favicon = favicon;
      changed = true;
    }
  }
  if (origin) setBoundedRendererMap(backfilledOrigins, origin, favicon, 256);
  if (exactUrl) setBoundedRendererMap(backfilledExactUrls, exactUrl, favicon, 512);
  return changed;
}

function getCachedFaviconForUrl(url, explicitFavicon = null) {
  if (isSafeFaviconUrl(explicitFavicon)) return explicitFavicon;
  const origin = getUrlOriginKey(url);
  if (!origin) return null;
  const cached = resolvedOriginFavicons.get(origin);
  if (isSafeFaviconUrl(cached)) return cached;
  if (Array.isArray(state.tabs)) {
    const matchTab = state.tabs.find(t => !t.private && isSafeFaviconUrl(t.favicon) && getUrlOriginKey(t.url) === origin);
    if (matchTab) {
      setBoundedRendererMap(resolvedOriginFavicons, origin, matchTab.favicon, 256);
      return matchTab.favicon;
    }
  }
  if (Array.isArray(state.history)) {
    const limit = Math.min(state.history.length, 50);
    for (let i = 0; i < limit; i++) {
      const h = state.history[i];
      if (h && isSafeFaviconUrl(h.favicon) && getUrlOriginKey(h.url) === origin) {
        setBoundedRendererMap(resolvedOriginFavicons, origin, h.favicon, 256);
        return h.favicon;
      }
    }
  }
  return null;
}

function resolveFaviconForUrlAsync(url) {
  const origin = getUrlOriginKey(url);
  if (!origin || !window.api || typeof window.api.invoke !== 'function') return Promise.resolve(null);
  let host = '';
  try { host = new URL(url).hostname.toLowerCase(); } catch { return Promise.resolve(null); }
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return Promise.resolve(null);
  const existing = resolvedOriginFavicons.get(origin);
  if (isSafeFaviconUrl(existing)) return Promise.resolve(existing);
  if (pendingOriginFaviconRequests.has(origin)) return pendingOriginFaviconRequests.get(origin);
  const req = Promise.resolve(window.api.invoke('resolve-site-favicon', url))
    .then(dataUrl => {
      if (dataUrl && isSafeFaviconUrl(dataUrl)) {
        setBoundedRendererMap(resolvedOriginFavicons, origin, dataUrl, 256);
        backfillHistoryFavicon(origin, url, dataUrl);
        return dataUrl;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => { pendingOriginFaviconRequests.delete(origin); });
  pendingOriginFaviconRequests.set(origin, req);
  return req;
}

function renderSiteFaviconInto(container, url, { favicon = null, fallbackHtml = '' } = {}) {
  if (!container) return;
  const mountImg = (imgSrc, allowFallbackResolve) => {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.onerror = () => {
      container.innerHTML = fallbackHtml;
      if (allowFallbackResolve && getUrlOriginKey(url)) {
        resolveFaviconForUrlAsync(url).then(resolved => {
          if (resolved && resolved !== imgSrc && container.isConnected) {
            mountImg(resolved, false);
          }
        });
      }
    };
    img.src = imgSrc;
    container.replaceChildren(img);
  };
  const src = getCachedFaviconForUrl(url, favicon);
  if (src) {
    mountImg(src, true);
    return;
  }
  container.innerHTML = fallbackHtml;
  if (getUrlOriginKey(url)) {
    resolveFaviconForUrlAsync(url).then(resolved => {
      if (resolved && container.isConnected) {
        mountImg(resolved, false);
      }
    });
  }
}

function isTabSessionIsolated(tab) {
  if (!tab) return false;
  if (tab.private) return true;
  const sp = (typeof SPACES !== 'undefined' && Array.isArray(SPACES) && Number.isInteger(tab.space))
    ? SPACES[tab.space]
    : null;
  return Boolean(sp && sp.profile);
}

function applyTabFavicon(tab, favicon, { resolved = false } = {}) {
  if (!tab || !isSafeFaviconUrl(favicon)) return;
  if (isTabSessionIsolated(tab) && !/^data:image\//i.test(favicon)) return;
  const origin = getUrlOriginKey(tab.url);
  if (resolved && origin) {
    tab._faviconResolvedOrigin = origin;
  }
  if (!isTabSessionIsolated(tab) && origin) {
    setBoundedRendererMap(resolvedOriginFavicons, origin, favicon, 256);
    backfillHistoryFavicon(origin, tab.url, favicon);
  }
  if (tab.favicon === favicon) return;
  tab.favicon = favicon;
  updateTabDOM(tab);
  if (state.activeTabId[getFocusedPanel()] === tab.id) updateOmnibox(tab);
  for (const side of PANES) {
    if (state.activeTabId[side] === tab.id) updatePaneHeader(side);
  }
  if (!tab.private) saveTabs();
}

const FALLBACK_FAVICON_CONCURRENCY = 3;
const fallbackFaviconByOrigin = new Map(); // origin -> dataUrl | '__fail__'
const fallbackFaviconWaiters = new Map(); // origin -> Array<{ tab, reqUrl }>
const fallbackFaviconQueue = [];
let fallbackFaviconActive = 0;
let fallbackFaviconPumpTimer = null;

function pumpFallbackFaviconQueue() {
  if (fallbackFaviconPumpTimer) {
    clearTimeout(fallbackFaviconPumpTimer);
    fallbackFaviconPumpTimer = null;
  }
  while (fallbackFaviconActive < FALLBACK_FAVICON_CONCURRENCY && fallbackFaviconQueue.length) {
    const job = fallbackFaviconQueue.shift();
    if (!job) continue;
    const { origin, reqUrl } = job;
    fallbackFaviconActive++;
    window.api.invoke('resolve-site-favicon', reqUrl)
      .then(dataUrl => {
        const valid = Boolean(dataUrl && isSafeFaviconUrl(dataUrl));
        setBoundedRendererMap(fallbackFaviconByOrigin, origin, valid ? dataUrl : '__fail__', 256);
        const waiters = fallbackFaviconWaiters.get(origin) || [];
        fallbackFaviconWaiters.delete(origin);
        if (valid) {
          for (const w of waiters) {
            if (w.tab && w.tab.url === w.reqUrl) {
              applyTabFavicon(w.tab, dataUrl, { resolved: true });
            }
          }
        }
      })
      .catch(() => {
        setBoundedRendererMap(fallbackFaviconByOrigin, origin, '__fail__', 256);
        fallbackFaviconWaiters.delete(origin);
      })
      .finally(() => {
        fallbackFaviconActive = Math.max(0, fallbackFaviconActive - 1);
        if (fallbackFaviconQueue.length) pumpFallbackFaviconQueue();
      });
  }
}

function requestFallbackFaviconForTab(tab, { force = false } = {}) {
  if (!tab || isTabSessionIsolated(tab) || !tab.url || !/^https?:\/\//i.test(tab.url)) return;
  if (!window.api || typeof window.api.invoke !== 'function') return;
  let host = '';
  let origin = '';
  try {
    const parsed = new URL(tab.url);
    host = parsed.hostname.toLowerCase();
    origin = parsed.origin.toLowerCase();
  } catch { return; }
  if (!host || !origin || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return;
  if (!force && tab.favicon && isSafeFaviconUrl(tab.favicon)) return;

  const reqUrl = tab.url;
  if (!force && fallbackFaviconByOrigin.has(origin)) {
    const cached = fallbackFaviconByOrigin.get(origin);
    if (cached && cached !== '__fail__' && tab.url === reqUrl) {
      applyTabFavicon(tab, cached, { resolved: true });
    }
    return;
  }
  if (force) fallbackFaviconByOrigin.delete(origin);

  const waiters = fallbackFaviconWaiters.get(origin);
  if (waiters) {
    if (!waiters.some(w => w.tab === tab && w.reqUrl === reqUrl)) {
      waiters.push({ tab, reqUrl });
    }
    return;
  }

  fallbackFaviconWaiters.set(origin, [{ tab, reqUrl }]);
  fallbackFaviconQueue.push({ origin, reqUrl });
  if (!fallbackFaviconPumpTimer && fallbackFaviconActive < FALLBACK_FAVICON_CONCURRENCY) {
    fallbackFaviconPumpTimer = setTimeout(pumpFallbackFaviconQueue, 220);
  }
}

let faviconReceiverBound = false;
function setupFaviconReceiver() {
  if (faviconReceiverBound || !window.api?.receive) return;
  faviconReceiverBound = true;
  window.api.receive('guest-favicon', payload => {
    if (!payload || !Number.isSafeInteger(payload.id) || !isSafeFaviconUrl(payload.favicon)) return;
    if (typeof setPeekResolvedFavicon === 'function' && setPeekResolvedFavicon(payload.id, payload.favicon)) return;
    const tab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(payload.id) : null;
    if (!tab) return;
    applyTabFavicon(tab, payload.favicon, { resolved: true });
  });
}

function defaultFavSVG(tab = null) {
  if (tab && typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) {
    const app = getAerologieAppByUrl(tab.url);
    if (app) return `<span class="aero-app-fav" aria-hidden="true">${app.iconSvg}</span>`;
  }
  if (tab && !tab.private && isNewTabUrl(tab.url)) {
    return '<span class="aero-mark aero-mark--tab" aria-hidden="true"><img class="aero-mark__dark" src="assets/aero-logo-white.png" alt="" draggable="false"><img class="aero-mark__light" src="assets/aero-logo.png" alt="" draggable="false"></span>';
  }
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
}

// =============================================
// MULTI-PANE & RESIZABLE SPLIT VIEW
// =============================================
let splitColorWatchTimer = null;
let lastNotifiedSplitActive = false;

function syncSplitColorWatcher() {
  if (splitColorWatchTimer) {
    clearInterval(splitColorWatchTimer);
    splitColorWatchTimer = null;
  }
}

function normalizeSplitLayout(count = state.paneCount, layout = state.splitLayout) {
  if (count <= 2) {
    if (layout === 'rows-2' || state.splitOrientation === 'vertical') return 'rows-2';
    return 'cols-2';
  }
  if (count === 3) {
    if (['left-main', 'right-main', 'top-main', 'bottom-main', 'cols-3', 'rows-3'].includes(layout)) return layout;
    return 'left-main';
  }
  if (['grid-4', 'cols-4'].includes(layout)) return layout;
  return 'grid-4';
}

function findCandidateSplitTabId(excludeIds = []) {
  const used = new Set(excludeIds.filter(Boolean));
  const inSpace = state.tabs.filter(t => t.space === state.activeSpace && !used.has(t.id));
  const pool = inSpace.filter(t => !t.favorite && !t.folderId);
  const candidates = pool.length
    ? pool
    : (inSpace.filter(t => !t.favorite).length ? inSpace.filter(t => !t.favorite) : inSpace);
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const sleepDiff = (a.sleeping ? 1 : 0) - (b.sleeping ? 1 : 0);
    if (sleepDiff !== 0) return sleepDiff;
    return (b.lastAccessed || 0) - (a.lastAccessed || 0);
  });
  return candidates[0].id;
}

function syncSplitLayoutDOM() {
  const container = document.getElementById('split-container');
  if (!container) return;
  const count = state.splitActive ? Math.max(2, Math.min(4, state.paneCount || 2)) : 1;
  const layout = state.splitActive ? normalizeSplitLayout(count, state.splitLayout) : 'cols-2';
  if (state.splitActive) {
    state.splitLayout = layout;
    state.splitOrientation = layout === 'rows-2' ? 'vertical' : 'horizontal';
    container.dataset.layout = layout;
  } else {
    delete container.dataset.layout;
  }
  const colPct = Math.max(22, Math.min(78, Math.round(state.splitRatio || 50)));
  const rowPct = Math.max(22, Math.min(78, Math.round(state.splitRowRatio || 50)));
  container.classList.toggle('split-active', state.splitActive);
  container.style.setProperty('--split-ratio', `${colPct}%`);
  container.style.setProperty('--split-col', `${colPct}%`);
  container.style.setProperty('--split-row', `${rowPct}%`);

  const showColResizer = state.splitActive && ['cols-2', 'left-main', 'right-main', 'top-main', 'bottom-main', 'grid-4'].includes(layout);
  const showRowResizer = state.splitActive && ['rows-2', 'left-main', 'right-main', 'top-main', 'bottom-main', 'grid-4'].includes(layout);
  document.getElementById('split-resizer')?.classList.toggle('hidden', !showColResizer);
  document.getElementById('split-resizer-row')?.classList.toggle('hidden', !showRowResizer);

  document.getElementById('left-panel-header')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('right-panel')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('right-panel-header')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('pane3-panel')?.classList.toggle('hidden', !(state.splitActive && count >= 3));
  document.getElementById('pane3-panel-header')?.classList.toggle('hidden', !(state.splitActive && count >= 3));
  document.getElementById('pane4-panel')?.classList.toggle('hidden', !(state.splitActive && count >= 4));
  document.getElementById('pane4-panel-header')?.classList.toggle('hidden', !(state.splitActive && count >= 4));

  document.getElementById('omnibox')?.classList.toggle('hidden', state.splitActive);
  document.getElementById('top-omnibox')?.classList.toggle('hidden', state.splitActive);
  const toolbar = document.getElementById('split-toolbar');
  if (toolbar) {
    toolbar.classList.toggle('hidden', !state.splitActive);
    document.getElementById('split-add-pane-btn')?.classList.toggle('hidden', count >= 4);
  }
  const topToolbar = document.getElementById('top-split-controls');
  if (topToolbar) {
    topToolbar.classList.toggle('hidden', !state.splitActive);
    document.getElementById('top-split-add-pane-btn')?.classList.toggle('hidden', count >= 4);
  }
  if (state.splitActive !== lastNotifiedSplitActive) {
    lastNotifiedSplitActive = state.splitActive;
    try { window.api.send('set-split-active', { active: state.splitActive }); } catch {}
  }
  syncSplitColorWatcher();
  if (state.splitActive) {
    for (const side of PANES.slice(0, count)) {
      updatePaneHeader(side);
      requestPaneTopColor(side, false);
    }
  }
}

function applySplitConfiguration(nextLayout, paneTabIds, focusSide = 'left', options = {}) {
  const count = Math.max(2, Math.min(4, paneTabIds.length));
  const layout = normalizeSplitLayout(count, nextLayout);
  const deduped = [];
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    const id = paneTabIds[i] || null;
    if (id && !seen.has(id) && state.tabs.some(t => t.id === id)) {
      deduped.push(id);
      seen.add(id);
    } else {
      deduped.push(null);
    }
  }

  state.splitActive = true;
  state.paneCount = count;
  state.splitLayout = layout;
  state.splitOrientation = layout === 'rows-2' ? 'vertical' : 'horizontal';
  for (let i = 0; i < PANES.length; i++) {
    state.activeTabId[PANES[i]] = i < count ? deduped[i] : null;
  }

  const nonNullIds = deduped.filter(Boolean);
  for (const tid of nonNullIds) {
    detachTabFromSplitGroups(tid, state.activeSplitGroupId);
  }
  const canPersistGroup = nonNullIds.length >= 2 && nonNullIds.every(id => {
    const t = state.tabs.find(item => item.id === id);
    return t && !t.favorite && !t.folderId && t.space === state.activeSpace;
  });
  let group = getActiveSplitGroup();
  const preferredAnchor = (options.anchorTabId && nonNullIds.includes(options.anchorTabId))
    ? options.anchorTabId
    : ((group && group.anchorTabId && nonNullIds.includes(group.anchorTabId)) ? group.anchorTabId : (nonNullIds[0] || null));
  if (canPersistGroup) {
    if (group && group.space === state.activeSpace) {
      group.layout = layout;
      group.ratio = state.splitRatio;
      group.rowRatio = state.splitRowRatio;
      group.tabIds = nonNullIds;
      group.anchorTabId = preferredAnchor;
    } else {
      group = {
        id: 'spg_' + Math.random().toString(36).slice(2, 9),
        space: state.activeSpace,
        layout,
        ratio: state.splitRatio,
        rowRatio: state.splitRowRatio,
        tabIds: nonNullIds,
        anchorTabId: preferredAnchor
      };
      state.splitGroups.push(group);
      state.activeSplitGroupId = group.id;
    }
  } else if (group) {
    state.splitGroups = state.splitGroups.filter(g => g.id !== group.id);
    state.activeSplitGroupId = null;
  }

  const panes = activePanes();
  const visible = new Set(panes.map(p => state.activeTabId[p]).filter(Boolean));
  for (const view of document.querySelectorAll('webview:not(.offscreen-tab):not(.aerologie-webview)')) {
    if (!visible.has(view.dataset.id) && !view.classList.contains('is-pip-webview')) {
      view.classList.add('offscreen-tab');
      view.inert = true;
      const old = state.tabs.find(t => t.id === view.dataset.id);
      if (old) old.lastAccessed = Date.now();
    }
  }

  syncSplitLayoutDOM();

  for (const side of PANES) {
    if (!panes.includes(side)) {
      clearViewport(side);
      continue;
    }
    const current = state.tabs.find(t => t.id === state.activeTabId[side]);
    if (!current) {
      clearViewport(side);
      continue;
    }
    current.lastAccessed = Date.now();
    current.sleeping = false;
    const parent = document.getElementById(side + '-panel');
    if (!parent) continue;
    if (typeof isAerologieUrl === 'function' && isAerologieUrl(current.url)) {
      cancelPaneTransition(side, { immediate: true });
      parent.querySelectorAll('webview:not(.aero-spare-webview):not(.aerologie-webview)').forEach(w => { w.classList.add('offscreen-tab'); w.inert = true; });
      parent.querySelector('.panel-placeholder')?.classList.add('hidden');
      const row = document.querySelector('#sidebar [data-id="' + current.id + '"]');
      if (row && !row.classList.contains('split-tab-half')) row.classList.add('active');
      row?.classList.remove('sleeping');
      updatePaneHeader(side);
      continue;
    }
    const view = getActiveWebview(side) || createWebviewElement(current, side);
    if (view.parentElement !== parent) parent.appendChild(view);
    view.classList.remove('offscreen-tab', 'is-transition-hold');
    view.inert = false;
    parent.querySelector('.panel-placeholder')?.classList.add('hidden');
    updatePaneHeader(side);
  }

  saveTabs();
  renderTabs();
  setFocusedPanel(panes.includes(focusSide) ? focusSide : 'left');
  if (typeof syncAerologiePanes === 'function') syncAerologiePanes();
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
  if (typeof syncPipPlaceholder === 'function') syncPipPlaceholder();
  if (typeof syncTranslateBarForActiveTab === 'function') syncTranslateBarForActiveTab();
}

function dropTabIntoSplit(tabId, targetPane, dir) {
  if (!tabId) return;
  if (!state.splitActive) {
    const cur = state.activeTabId.left;
    const other = tabId === cur ? findCandidateSplitTabId([tabId]) : cur;
    const opts = { anchorTabId: cur || tabId };
    if (dir === 'left') return applySplitConfiguration('cols-2', [tabId, other], 'left', opts);
    if (dir === 'right') return applySplitConfiguration('cols-2', [other, tabId], 'right', opts);
    if (dir === 'top') return applySplitConfiguration('rows-2', [tabId, other], 'left', opts);
    if (dir === 'bottom') return applySplitConfiguration('rows-2', [other, tabId], 'right', opts);
    return applySplitConfiguration('cols-2', [other, tabId], 'right', opts);
  }

  if (dir === 'replace') {
    if (PANES.includes(targetPane)) selectTab(tabId, targetPane, { replaceInSplit: true });
    return;
  }

  const panes = activePanes();
  const currentIds = panes.map(p => state.activeTabId[p]);
  if (currentIds.includes(tabId) || panes.length >= 4) {
    const dest = PANES.includes(targetPane) ? targetPane : 'right';
    selectTab(tabId, dest, { replaceInSplit: true });
    return;
  }

  const layout = normalizeSplitLayout(panes.length, state.splitLayout);
  if (panes.length === 2) {
    const [id0, id1] = currentIds;
    if (targetPane === 'outer') {
      if (dir === 'left') return applySplitConfiguration('cols-3', [tabId, id0, id1], 'left');
      if (dir === 'right') return applySplitConfiguration('cols-3', [id0, id1, tabId], 'pane3');
      if (dir === 'top') return applySplitConfiguration('top-main', [tabId, id0, id1], 'left');
      return applySplitConfiguration('bottom-main', [id0, id1, tabId], 'pane3');
    }
    if (layout === 'rows-2') {
      if (targetPane === 'left') {
        if (dir === 'top') return applySplitConfiguration('rows-3', [tabId, id0, id1], 'left');
        if (dir === 'bottom') return applySplitConfiguration('rows-3', [id0, tabId, id1], 'right');
        if (dir === 'left') return applySplitConfiguration('bottom-main', [tabId, id0, id1], 'left');
        return applySplitConfiguration('bottom-main', [id0, tabId, id1], 'right');
      }
      if (dir === 'top') return applySplitConfiguration('rows-3', [id0, tabId, id1], 'right');
      if (dir === 'bottom') return applySplitConfiguration('rows-3', [id0, id1, tabId], 'pane3');
      if (dir === 'left') return applySplitConfiguration('top-main', [id0, tabId, id1], 'right');
      return applySplitConfiguration('top-main', [id0, id1, tabId], 'pane3');
    }
    // cols-2
    if (targetPane === 'left') {
      if (dir === 'left') return applySplitConfiguration('cols-3', [tabId, id0, id1], 'left');
      if (dir === 'right') return applySplitConfiguration('cols-3', [id0, tabId, id1], 'right');
      if (dir === 'top') return applySplitConfiguration('right-main', [tabId, id1, id0], 'left');
      return applySplitConfiguration('right-main', [id0, id1, tabId], 'pane3');
    }
    if (dir === 'left') return applySplitConfiguration('cols-3', [id0, tabId, id1], 'right');
    if (dir === 'right') return applySplitConfiguration('cols-3', [id0, id1, tabId], 'pane3');
    if (dir === 'top') return applySplitConfiguration('left-main', [id0, tabId, id1], 'right');
    return applySplitConfiguration('left-main', [id0, id1, tabId], 'pane3');
  }

  // 3 -> 4 panes
  const [id0, id1, id2] = currentIds;
  if (layout === 'cols-3' && (dir === 'left' || dir === 'right')) {
    const idx = targetPane === 'outer'
      ? (dir === 'left' ? 0 : 3)
      : Math.max(0, panes.indexOf(targetPane)) + (dir === 'right' ? 1 : 0);
    const next = [...currentIds];
    next.splice(idx, 0, tabId);
    return applySplitConfiguration('cols-4', next, PANES[idx] || 'pane4');
  }
  if (layout === 'left-main' && targetPane === 'left') {
    if (dir === 'top') return applySplitConfiguration('grid-4', [tabId, id1, id0, id2], 'left');
    if (dir === 'bottom') return applySplitConfiguration('grid-4', [id0, id1, tabId, id2], 'pane3');
    if (dir === 'left') return applySplitConfiguration('grid-4', [tabId, id0, id1, id2], 'left');
    return applySplitConfiguration('grid-4', [id0, tabId, id1, id2], 'right');
  }
  if (layout === 'right-main' && targetPane === 'right') {
    if (dir === 'top') return applySplitConfiguration('grid-4', [id0, tabId, id2, id1], 'right');
    if (dir === 'bottom') return applySplitConfiguration('grid-4', [id0, id1, id2, tabId], 'pane4');
    return applySplitConfiguration('grid-4', [id0, id1, id2, tabId], 'pane4');
  }
  if (layout === 'top-main' && targetPane === 'left') {
    if (dir === 'left') return applySplitConfiguration('grid-4', [tabId, id0, id1, id2], 'left');
    return applySplitConfiguration('grid-4', [id0, tabId, id1, id2], 'right');
  }
  if (layout === 'bottom-main' && targetPane === 'pane3') {
    if (dir === 'left') return applySplitConfiguration('grid-4', [id0, id1, tabId, id2], 'pane3');
    return applySplitConfiguration('grid-4', [id0, id1, id2, tabId], 'pane4');
  }
  return applySplitConfiguration('grid-4', [id0, id1, id2, tabId], 'pane4');
}

function setSplitVisible(visible) {
  if (!visible) {
    if (state.activeSplitGroupId) {
      state.splitGroups = state.splitGroups.filter(g => g.id !== state.activeSplitGroupId);
    }
    state.paneCount = 2;
    state.splitLayout = 'cols-2';
    state.splitOrientation = 'horizontal';
    state.splitRatio = 50;
    state.splitRowRatio = 50;
    hideSplitViewport();
    setFocusedPanel('left');
    renderTabs();
  } else {
    state.splitActive = true;
    state.splitLayout = normalizeSplitLayout(state.paneCount, state.splitLayout);
    syncSplitLayoutDOM();
  }
}

function toggleSplitView() {
  if (state.splitActive) return setSplitVisible(false);
  const otherId = findCandidateSplitTabId([state.activeTabId.left]);
  if (!otherId || !state.activeTabId.left) return showToast('Ouvrez deux onglets pour partager la vue.');
  applySplitConfiguration('cols-2', [state.activeTabId.left, otherId], 'right', { anchorTabId: state.activeTabId.left });
}

function populateMiniSlotIcon(slotEl, tab) {
  slotEl.innerHTML = '';
  if (!tab) {
    slotEl.classList.add('is-empty');
    slotEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
    return;
  }
  slotEl.classList.remove('is-empty');
  if (tab.favicon) {
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.onerror = () => { slotEl.innerHTML = defaultFavSVG(tab); };
    img.src = tab.favicon;
    slotEl.appendChild(img);
  } else {
    slotEl.innerHTML = defaultFavSVG(tab);
  }
}

function resolvePreviewPaneIds(targetCount) {
  const ids = activePanes().map(p => state.activeTabId[p]);
  while (ids.length > targetCount) ids.pop();
  while (ids.length < targetCount) {
    const nextId = findCandidateSplitTabId(ids);
    ids.push(nextId || null);
  }
  return ids;
}

function buildInteractiveSplitDiagram(mode, targetCount, previewIds, onSwap) {
  const grid = document.createElement('div');
  grid.className = 'split-mini-grid';
  grid.dataset.layout = mode;

  for (let i = 0; i < targetCount; i++) {
    const tabId = previewIds[i] || null;
    const tab = tabId ? state.tabs.find(t => t.id === tabId) : null;
    const slot = document.createElement('div');
    slot.className = `split-mini-slot slot-${i}${i === 0 ? ' is-primary' : ''}`;
    slot.dataset.slotIdx = String(i);
    if (tabId) slot.dataset.tabId = tabId;
    slot.title = tab ? (tab.title || tab.url || `Volet ${i + 1}`) : 'Nouvel onglet';
    populateMiniSlotIcon(slot, tab);

    slot.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const fromIdx = i;
      let dragging = false;
      let ghost = null;
      let dropSlot = null;
      const card = grid.closest('.mode-picker-item');

      const updateDropTarget = (x, y) => {
        const el = document.elementFromPoint(x, y)?.closest?.('.split-mini-slot');
        const nextDrop = el && grid.contains(el) && el !== slot ? el : null;
        if (nextDrop !== dropSlot) {
          dropSlot?.classList.remove('is-drop-target');
          dropSlot = nextDrop;
          dropSlot?.classList.add('is-drop-target');
        }
      };

      const onMove = ev => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) >= 5) {
          dragging = true;
          slot.classList.add('is-dragging');
          ghost = document.createElement('div');
          ghost.className = 'split-slot-ghost';
          populateMiniSlotIcon(ghost, tab);
          document.body.appendChild(ghost);
        }
        if (dragging && ghost) {
          ghost.style.transform = `translate3d(${Math.round(ev.clientX - 14)}px, ${Math.round(ev.clientY - 14)}px, 0)`;
          updateDropTarget(ev.clientX, ev.clientY);
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
        slot.classList.remove('is-dragging');
        dropSlot?.classList.remove('is-drop-target');
        ghost?.remove();
        ghost = null;
      };

      const markJustDragged = () => {
        if (!card) return;
        card.dataset.justDragged = '1';
        setTimeout(() => { delete card.dataset.justDragged; }, 80);
      };

      const onUp = ev => {
        const finalDrop = dropSlot || (() => {
          const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.split-mini-slot');
          return el && grid.contains(el) && el !== slot ? el : null;
        })();
        const wasDragging = dragging;
        cleanup();
        if (!wasDragging) return;
        markJustDragged();
        if (finalDrop) {
          const toIdx = Number(finalDrop.dataset.slotIdx);
          if (Number.isInteger(toIdx) && toIdx !== fromIdx && typeof onSwap === 'function') {
            onSwap(mode, targetCount, fromIdx, toIdx);
          }
        }
      };

      const onCancel = () => {
        const wasDragging = dragging;
        cleanup();
        if (wasDragging) markJustDragged();
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
    });

    grid.appendChild(slot);
  }

  return grid;
}

function openSplitModePopup(anchorEl = null) {
  if (!state.splitActive || typeof openModePickerPopup !== 'function') return;
  const currentValue = normalizeSplitLayout(state.paneCount, state.splitLayout);
  const ensureCount = targetCount => {
    const ids = activePanes().map(p => state.activeTabId[p]);
    while (ids.length > targetCount) ids.pop();
    while (ids.length < targetCount) {
      let nextId = findCandidateSplitTabId(ids);
      if (!nextId) nextId = createNewTab('https://www.google.com', false, state.activeSpace, 'Google').id;
      ids.push(nextId);
    }
    return ids;
  };
  const handleSwap = (mode, targetCount, fromIdx, toIdx) => {
    const nextIds = ensureCount(targetCount);
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= nextIds.length || toIdx >= nextIds.length) return;
    const tmp = nextIds[fromIdx];
    nextIds[fromIdx] = nextIds[toIdx];
    nextIds[toIdx] = tmp;
    applySplitConfiguration(mode, nextIds, PANES[toIdx] || getFocusedPanel());
    openSplitModePopup(anchorEl);
  };
  const layouts = [
    { value: 'cols-2',      label: 'Côte à côte', count: 2 },
    { value: 'rows-2',      label: 'Haut / Bas',  count: 2 },
    { value: 'left-main',   label: 'Gauche + 2',  count: 3 },
    { value: 'right-main',  label: '2 + Droite',  count: 3 },
    { value: 'top-main',    label: 'Haut + 2',    count: 3 },
    { value: 'bottom-main', label: '2 + Bas',     count: 3 },
    { value: 'cols-3',      label: '3 colonnes',  count: 3 },
    { value: 'grid-4',      label: 'Grille 2×2',  count: 4 }
  ];
  openModePickerPopup({
    title: 'Disposition de la vue partagée',
    subtitle: 'Glissez une icône sur une autre pour échanger',
    layout: 'grid',
    anchorEl,
    currentValue,
    items: [
      ...layouts.map(l => ({
        value: l.value,
        label: l.label,
        customEl: buildInteractiveSplitDiagram(l.value, l.count, resolvePreviewPaneIds(l.count), handleSwap)
      })),
      { value: 'close', label: 'Quitter la vue partagée', danger: true, fullWidth: true }
    ],
    onSelect: mode => {
      if (mode === 'close') return setSplitVisible(false);
      const targetCount = mode === 'grid-4' ? 4 : ['left-main', 'right-main', 'top-main', 'bottom-main', 'cols-3'].includes(mode) ? 3 : 2;
      const nextIds = ensureCount(targetCount);
      applySplitConfiguration(mode, nextIds, getFocusedPanel());
    }
  });
}

function addSplitPane() {
  if (!state.splitActive) return toggleSplitView();
  if (state.paneCount >= 4) return showToast('Maximum de 4 volets atteint');
  const currentIds = activePanes().map(p => state.activeTabId[p]);
  let candidateId = findCandidateSplitTabId(currentIds);
  if (!candidateId) {
    candidateId = createNewTab('https://www.google.com', false, state.activeSpace, 'Google').id;
  }
  const nextCount = currentIds.length + 1;
  const nextLayout = nextCount === 3 ? 'left-main' : 'grid-4';
  applySplitConfiguration(nextLayout, [...currentIds, candidateId], PANES[nextCount - 1]);
}

function closePanel(panel) {
  if (!state.splitActive) return;
  const panes = activePanes();
  if (panes.length <= 2) {
    const keep = state.activeTabId[panel === 'left' ? 'right' : 'left'];
    dissolveActiveSplitGroup(keep);
    return;
  }
  const remainingIds = panes.filter(p => p !== panel).map(p => state.activeTabId[p]);
  const nextCount = Math.max(2, panes.length - 1);
  const nextLayout = nextCount === 2
    ? (state.splitLayout === 'rows-3' ? 'rows-2' : 'cols-2')
    : (state.splitLayout === 'cols-4' ? 'cols-3' : 'left-main');
  applySplitConfiguration(nextLayout, remainingIds.slice(0, nextCount), 'left');
}

function setupSplitResizer() {
  const container = document.getElementById('split-container');
  const colResizer = document.getElementById('split-resizer');
  const rowResizer = document.getElementById('split-resizer-row');
  if (!container) return;

  function bindResizer(el, axis) {
    if (!el) return;
    let dragging = null;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !state.splitActive) return;
      try { el.setPointerCapture(e.pointerId); } catch {}
      dragging = e.pointerId;
      el.classList.add('dragging');
      document.body.classList.add('resizing-sidebar');
    });
    el.addEventListener('pointermove', e => {
      if (dragging !== e.pointerId) return;
      const rect = container.getBoundingClientRect();
      if (axis === 'x') {
        const raw = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const pct = Math.max(22, Math.min(78, Math.round(raw)));
        state.splitRatio = pct;
        container.style.setProperty('--split-col', `${pct}%`);
        container.style.setProperty('--split-ratio', `${pct}%`);
      } else {
        const raw = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        const pct = Math.max(22, Math.min(78, Math.round(raw)));
        state.splitRowRatio = pct;
        container.style.setProperty('--split-row', `${pct}%`);
      }
      syncActiveSplitGroupMetrics();
    });
    const stop = () => {
      if (dragging === null) return;
      try { if (el.hasPointerCapture(dragging)) el.releasePointerCapture(dragging); } catch {}
      dragging = null;
      el.classList.remove('dragging');
      document.body.classList.remove('resizing-sidebar');
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('lostpointercapture', stop);
    el.addEventListener('dblclick', () => {
      if (axis === 'x') {
        state.splitRatio = 50;
        container.style.setProperty('--split-col', '50%');
        container.style.setProperty('--split-ratio', '50%');
      } else {
        state.splitRowRatio = 50;
        container.style.setProperty('--split-row', '50%');
      }
      syncActiveSplitGroupMetrics();
    });
  }

  bindResizer(colResizer, 'x');
  bindResizer(rowResizer, 'y');
}

// =============================================
// CTRL+TAB MRU SWITCHER
// =============================================
let switcherOpen = false;
let switcherIdx = 0;
let switcherTabs = [];

function cycleRecentTabs(reverse = false) {
  const overlay = document.getElementById('tab-switcher-overlay');
  const list = document.getElementById('tab-switcher-list');
  if (!overlay || !list) return;

  if (!switcherOpen) {
    switcherTabs = [...state.tabs]
      .filter(t => t.space === state.activeSpace || t.favorite)
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))
      .slice(0, 6);
    if (switcherTabs.length < 2) return;
    switcherOpen = true;
    switcherIdx = 1;
    overlay.classList.add('show');
  } else {
    switcherIdx = (switcherIdx + (reverse ? -1 : 1) + switcherTabs.length) % switcherTabs.length;
  }

  list.innerHTML = '';
  switcherTabs.forEach((tab, i) => {
    const card = document.createElement('div');
    card.className = `switcher-card ${i === switcherIdx ? 'selected' : ''}`;
    const icon = document.createElement('div');
    icon.className = 'switcher-card-icon';
    if (tab.favicon) {
      const img = new Image();
      img.src = tab.favicon;
      icon.appendChild(img);
    } else {
      icon.innerHTML = defaultFavSVG(tab);
    }
    const label = document.createElement('div');
    label.className = 'switcher-card-title';
    label.textContent = tab.title;
    card.appendChild(icon);
    card.appendChild(label);
    card.addEventListener('click', () => {
      switcherIdx = i;
      commitRecentTabSwitch();
    });
    list.appendChild(card);
  });
}

function commitRecentTabSwitch() {
  if (!switcherOpen) return;
  const overlay = document.getElementById('tab-switcher-overlay');
  if (overlay) overlay.classList.remove('show');
  const chosen = switcherTabs[switcherIdx];
  switcherOpen = false;
  switcherTabs = [];
  if (chosen) selectTab(chosen.id);
}

function cancelRecentTabSwitch() {
  if (!switcherOpen) return;
  switcherOpen = false;
  switcherTabs = [];
  document.getElementById('tab-switcher-overlay')?.classList.remove('show');
}

// =============================================
// INTERACTIVE TAB HOVER CARD
// =============================================
const TAB_HOVER_SELECTOR = '.fav-item[data-id], .tab-item[data-id]:not(.split-tab-item), .split-tab-half[data-id], .top-tab-item[data-id], .top-split-half[data-id]';
const tabHoverState = {
  showTimer: null,
  hideTimer: null,
  closeTimer: null,
  tabId: null,
  anchorEl: null,
  open: false,
  wired: false
};

function formatHoverUrl(rawUrl) {
  if (!rawUrl || rawUrl === 'about:blank') return 'Nouvel onglet';
  if (typeof isAerologieUrl === 'function' && isAerologieUrl(rawUrl)) {
    const app = getAerologieAppByUrl(rawUrl);
    return app ? app.addressLabel : rawUrl;
  }
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'file:') {
      return formatLocalFileDisplay(rawUrl).pathText;
    }
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      const path = (u.pathname === '/' && !u.search) ? '' : `${u.pathname}${u.search}`;
      return `${u.hostname.replace(/^www\./i, '')}${path}`.replace(/\/$/, '');
    }
    return rawUrl;
  } catch {
    return rawUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }
}

function buildTabHoverActions(tab) {
  const actions = [];
  const drifted = (tab.favorite || tab.pinned) && tab.pinnedUrl && tab.url !== tab.pinnedUrl;
  if (drifted) {
    actions.push({
      id: 'reset',
      label: 'Réinitialiser l’URL',
      cls: 'is-primary',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
      run: () => resetToPinnedUrl(tab.id)
    });
  }

  const isAudible = state.audibleTabs.has(tab.id);
  const isMuted = state.mutedTabs.has(tab.id);
  if (isAudible || isMuted) {
    actions.push({
      id: 'mute',
      label: isMuted ? 'Réactiver le son' : 'Couper le son',
      icon: isMuted
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
      run: () => { if (typeof toggleTabMute === 'function') toggleTabMute(tab.id); }
    });
  }

  const inActiveSplit = state.splitActive && activePanes().some(p => state.activeTabId[p] === tab.id);
  if (state.tabs.length >= 2 && !inActiveSplit) {
    actions.push({
      id: 'split',
      label: 'Vue partagée',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>',
      run: () => {
        if (!state.splitActive) dropTabIntoSplit(tab.id, 'right', 'right');
        else selectTab(tab.id, 'right', { replaceInSplit: true });
      }
    });
  }

  if (tab.url && tab.url !== 'about:blank') {
    actions.push({
      id: 'copy',
      label: 'Copier le lien',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
      run: () => {
        const notify = () => { if (typeof showToast === 'function') showToast('Lien copié'); };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(tab.url).then(notify).catch(() => {});
        }
      }
    });
  }

  if (tab.favorite) {
    actions.push({
      id: 'pin',
      label: 'Retirer favori',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/></svg>',
      run: () => moveTab(tab.id, null, 'today')
    });
  } else if (tab.pinned) {
    actions.push({
      id: 'pin',
      label: 'Désépingler',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M12 17v5"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h12"/><path d="M15 9.34V6h1a2 2 0 0 0 0-4H7.89"/></svg>',
      run: () => moveTab(tab.id, null, 'today')
    });
  } else if (!tab.private) {
    actions.push({
      id: 'pin',
      label: 'Épingler',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
      run: () => moveTab(tab.id, null, 'pinned')
    });
  }

  if (!(typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url))) {
    actions.push({
      id: 'keep-active',
      label: tab.keepActive ? 'Arrêter maintien' : 'Garder actif',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
      run: () => toggleTabKeepActive(tab.id)
    });
  }

  actions.push({
    id: 'duplicate',
    label: 'Dupliquer',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/></svg>',
    run: () => {
      const dup = createNewTab(tab.url, false, tab.space, tab.title, false, { private: tab.private });
      selectTab(dup.id);
    }
  });

  actions.push({
    id: 'close',
    label: 'Fermer',
    cls: 'is-danger',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    run: () => closeTab(tab.id)
  });

  return actions;
}

function renderTabHoverCardContent(tab) {
  const favEl = document.getElementById('tab-hover-fav');
  const titleEl = document.getElementById('tab-hover-title');
  const urlEl = document.getElementById('tab-hover-url');
  const badgesEl = document.getElementById('tab-hover-badges');
  const actionsEl = document.getElementById('tab-hover-actions');
  if (!favEl || !titleEl || !urlEl || !badgesEl || !actionsEl) return;

  favEl.innerHTML = '';
  if (tab.private) {
    favEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab.favicon) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = tab.favicon;
    img.alt = '';
    img.onerror = () => { favEl.innerHTML = defaultFavSVG(tab); };
    favEl.appendChild(img);
  } else {
    favEl.innerHTML = defaultFavSVG(tab);
  }

  titleEl.textContent = tab.title || 'Nouvel onglet';
  urlEl.textContent = formatHoverUrl(tab.url);

  const badges = [];
  if ((tab.favorite || tab.pinned) && tab.pinnedUrl && tab.url !== tab.pinnedUrl) {
    badges.push({ text: 'Modifié', cls: 'is-drifted' });
  }
  if (state.mutedTabs.has(tab.id)) {
    badges.push({ text: 'Muet', cls: 'is-audio' });
  } else if (state.audibleTabs.has(tab.id)) {
    badges.push({ text: 'Audio', cls: 'is-audio' });
  }
  if (tab.sleeping) badges.push({ text: 'En veille', cls: '' });
  if (tab.keepActive) badges.push({ text: 'Premier plan', cls: 'is-keep-active' });
  if (tab.private) badges.push({ text: 'Privé', cls: 'is-private' });

  badgesEl.innerHTML = '';
  if (badges.length) {
    badgesEl.classList.remove('hidden');
    for (const b of badges) {
      const chip = document.createElement('span');
      chip.className = `tab-hover-badge${b.cls ? ' ' + b.cls : ''}`;
      chip.textContent = b.text;
      badgesEl.appendChild(chip);
    }
  } else {
    badgesEl.classList.add('hidden');
  }

  const actions = buildTabHoverActions(tab);
  const normalActions = actions.filter(a => a.cls !== 'is-primary');
  const needsSpan = normalActions.length % 2 === 1;
  actionsEl.innerHTML = '';
  actions.forEach(act => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isLastNormal = needsSpan && act === normalActions[normalActions.length - 1];
    btn.className = `tab-hover-act${act.cls ? ' ' + act.cls : ''}${isLastNormal ? ' is-span-2' : ''}`;
    btn.dataset.hoverAction = act.id;
    btn.innerHTML = `${act.icon}<span></span>`;
    btn.querySelector('span').textContent = act.label;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      hideTabHoverCard(true);
      act.run();
    });
    actionsEl.appendChild(btn);
  });
}

function positionTabHoverCard(card, anchorEl) {
  const rect = anchorEl.getBoundingClientRect();
  const cardW = card.offsetWidth || 268;
  const cardH = card.offsetHeight || 160;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const gap = 5;
  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  let left;
  if (anchorEl.matches('.fav-item, .top-tab-item, .top-split-half')) {
    left = clamp(rect.left + rect.width / 2 - cardW / 2, margin, vw - cardW - margin);
  } else {
    const onRight = document.getElementById('app-shell')?.classList.contains('sidebar-right');
    left = onRight
      ? clamp(rect.right - cardW, margin, vw - cardW - margin)
      : clamp(rect.left, margin, vw - cardW - margin);
  }

  let top = rect.bottom + gap;
  if (top + cardH > vh - margin) {
    top = Math.max(margin, rect.top - cardH - gap);
  }

  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function showTabHoverCard(tabId, anchorEl) {
  const card = document.getElementById('tab-hover-card');
  if (!card || !tabId || !anchorEl || !anchorEl.isConnected) return;
  if (state.draggedTabId || document.body.classList.contains('fluid-dragging')) return;
  if (document.querySelector('.modal-overlay.show, #context-menu.show, #page-context-menu.show, .popover-panel.show')) return;
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;

  clearTimeout(tabHoverState.showTimer);
  clearTimeout(tabHoverState.hideTimer);
  clearTimeout(tabHoverState.closeTimer);

  tabHoverState.tabId = tabId;
  tabHoverState.anchorEl = anchorEl;
  tabHoverState.open = true;

  renderTabHoverCardContent(tab);
  card.classList.remove('hidden');
  positionTabHoverCard(card, anchorEl);
  void card.offsetWidth;
  card.classList.add('show');
}

function hideTabHoverCard(immediate = false) {
  const card = document.getElementById('tab-hover-card');
  clearTimeout(tabHoverState.showTimer);
  clearTimeout(tabHoverState.hideTimer);
  clearTimeout(tabHoverState.closeTimer);
  tabHoverState.showTimer = null;
  tabHoverState.hideTimer = null;
  tabHoverState.tabId = null;
  tabHoverState.anchorEl = null;
  tabHoverState.open = false;
  if (!card) return;
  card.classList.remove('show');
  if (immediate) {
    card.classList.add('hidden');
  } else {
    tabHoverState.closeTimer = setTimeout(() => {
      if (!tabHoverState.open) card.classList.add('hidden');
    }, 150);
  }
}

function setupTabHoverCard() {
  if (tabHoverState.wired) return;
  tabHoverState.wired = true;

  const scheduleHide = () => {
    clearTimeout(tabHoverState.showTimer);
    clearTimeout(tabHoverState.hideTimer);
    tabHoverState.hideTimer = setTimeout(() => hideTabHoverCard(false), 180);
  };

  document.addEventListener('pointerover', e => {
    const card = document.getElementById('tab-hover-card');
    if (card && card.contains(e.target)) {
      clearTimeout(tabHoverState.hideTimer);
      clearTimeout(tabHoverState.showTimer);
      return;
    }
    const target = e.target.closest?.(TAB_HOVER_SELECTOR);
    if (!target || e.target.closest?.('button')) return;
    clearTimeout(tabHoverState.hideTimer);
    const id = target.dataset.id;
    if (!id) return;
    if (tabHoverState.open && tabHoverState.tabId === id) return;
    clearTimeout(tabHoverState.showTimer);
    const delay = tabHoverState.open ? 110 : 520;
    tabHoverState.showTimer = setTimeout(() => showTabHoverCard(id, target), delay);
  });

  document.addEventListener('pointerout', e => {
    const card = document.getElementById('tab-hover-card');
    const fromCard = card && card.contains(e.target);
    const fromTab = e.target.closest?.(TAB_HOVER_SELECTOR);
    if (!fromCard && !fromTab) return;
    const next = e.relatedTarget;
    if (next && ((card && card.contains(next)) || (fromTab && fromTab.contains(next)))) return;
    scheduleHide();
  });

  document.addEventListener('pointerdown', e => {
    const card = document.getElementById('tab-hover-card');
    if (card && card.contains(e.target)) return;
    hideTabHoverCard(true);
  }, true);

  document.addEventListener('dragstart', () => hideTabHoverCard(true), true);
  document.addEventListener('contextmenu', () => hideTabHoverCard(true), true);
  window.addEventListener('blur', () => hideTabHoverCard(true));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && tabHoverState.open) hideTabHoverCard(true);
  });
  document.addEventListener('scroll', e => {
    if (!tabHoverState.open) return;
    if (e.target?.id === 'tabs-scroll-area' || e.target?.id === 'top-tabs-scroll') {
      hideTabHoverCard(true);
    }
  }, true);
}

// =============================================
// NEW TAB PAGE (3-Color Space Halo + Search History)
// =============================================
const ntpState = {
  wired: false,
  boundTabId: null,
  historyOpen: false,
  items: [],
  selectedIndex: -1
};

function isNewTabUrl(url) {
  return !url || url === 'about:blank';
}

function hideNtpHistory() {
  ntpState.historyOpen = false;
  ntpState.selectedIndex = -1;
  document.getElementById('ntp-history-panel')?.classList.add('hidden');
}

function syncNewTabEngineLabel() {
  const btn = document.getElementById('ntp-engine-btn');
  if (!btn) return;
  const se = state.settings.searchEngine || 'google';
  if (typeof renderEngineBadge === 'function') {
    renderEngineBadge(btn, se, { compact: true });
    return;
  }
  const labels = (typeof ENGINE_LABELS !== 'undefined' && ENGINE_LABELS) || {
    google: 'Google', duckduckgo: 'DuckDuckGo', bing: 'Bing', qwant: 'Qwant'
  };
  btn.textContent = labels[se] || se;
}

function syncNtpHasValue() {
  const form = document.getElementById('ntp-search-form');
  const inp = document.getElementById('ntp-input');
  if (!form || !inp) return;
  form.classList.toggle('has-value', inp.value.trim().length > 0);
}

function resetNtpScroll() {
  const sc = document.getElementById('ntp-scroll');
  if (!sc) return;
  try { sc.scrollTo({ top: 0, behavior: 'instant' }); } catch { sc.scrollTop = 0; }
}

function syncNewTabPage() {
  const ntp = document.getElementById('aero-ntp');
  if (!ntp) return;
  const panel = getFocusedPanel();
  const panelEl = document.getElementById(panel + '-panel');
  const tab = state.tabs.find(t => t.id === state.activeTabId[panel]) || null;
  const shouldShow = panelEl && ((!tab && panel === 'left') || (tab && isNewTabUrl(tab.url)));

  if (!shouldShow) {
    const activeTr = paneTransitions.get(panel);
    if (activeTr?.holdNtp && ntp.classList.contains('is-transition-hold')) {
      return;
    }
    ntp.classList.add('hidden');
    ntp.classList.remove('is-transition-hold');
    hideNtpHistory();
    resetNtpScroll();
    ntpState.boundTabId = null;
    return;
  }

  if (ntp.parentElement !== panelEl) {
    panelEl.appendChild(ntp);
  }
  panelEl.querySelector('.panel-placeholder')?.classList.add('hidden');
  ntp.classList.remove('hidden');
  if (typeof renderNtpAerologieShelf === 'function') renderNtpAerologieShelf();

  syncNewTabEngineLabel();

  const privPill = document.getElementById('ntp-private-pill');
  if (privPill) privPill.classList.toggle('hidden', !tab?.private);

  const nextId = tab ? tab.id : '__empty__';
  if (ntpState.boundTabId !== nextId) {
    ntpState.boundTabId = nextId;
    resetNtpScroll();
    const inp = document.getElementById('ntp-input');
    if (inp) inp.value = '';
    syncNtpHasValue();
    hideNtpHistory();
  }
}

function openNewTabPage(options = {}) {
  if (typeof closeCommandBar === 'function') closeCommandBar();
  if (typeof closeAllPopovers === 'function') closeAllPopovers();
  if (typeof hideContextMenu === 'function') hideContextMenu();
  if (typeof hideTabHoverCard === 'function') hideTabHoverCard(true);

  const title = options.private ? 'Onglet privé' : 'Nouvel onglet';
  const tab = createNewTab('about:blank', false, state.activeSpace, title, false, options);
  selectTab(tab.id);
  resetNtpScroll();
  hideNtpHistory();

  const inp = document.getElementById('ntp-input');
  if (inp) {
    inp.value = '';
    syncNtpHasValue();
    requestAnimationFrame(() => inp.focus({ preventScroll: true }));
  }
  return tab;
}

function activateNtpEntry(entry) {
  if (!entry) return;
  if (entry.kind === 'aerologie' && entry.appId && typeof openAerologieApp === 'function') {
    hideNtpHistory();
    const inp = document.getElementById('ntp-input');
    if (inp) { inp.value = ''; syncNtpHasValue(); }
    openAerologieApp(entry.appId);
    return;
  }
  if (entry.kind === 'tab' && entry.tabId) {
    const target = state.tabs.find(t => t.id === entry.tabId);
    if (target) {
      if (!target.favorite && target.space !== state.activeSpace) switchSpace(target.space);
      selectTab(target.id);
      hideNtpHistory();
      return;
    }
  }
  submitNtpValue(entry.value, { isUrl: entry.isUrl });
}

function submitNtpValue(rawValue, { isUrl = false } = {}) {
  const value = String(rawValue || '').trim();
  if (!value) return;
  const panel = getFocusedPanel();
  const activeTab = state.tabs.find(t => t.id === state.activeTabId[panel]) || null;
  const isPrivate = Boolean(activeTab?.private);

  if (!isUrl && !isInputUrl(value) && !isPrivate && typeof recordSearchQuery === 'function') {
    recordSearchQuery(value, false);
  }

  hideNtpHistory();
  const inp = document.getElementById('ntp-input');
  if (inp) { inp.value = ''; syncNtpHasValue(); }

  if (activeTab && isNewTabUrl(activeTab.url)) {
    navigateTab(activeTab.id, value, panel);
  } else {
    const t = createNewTab(value, false, state.activeSpace, 'Nouvel onglet', false, { private: isPrivate });
    selectTab(t.id, panel);
  }
}

function renderNtpHistory(rawQuery = '', liveSuggestions = null) {
  const panel = document.getElementById('ntp-history-panel');
  if (!panel) return;
  const q = String(rawQuery || '').trim();
  const needle = q.toLowerCase();
  const searchHist = Array.isArray(state.searchHistory) ? state.searchHistory : [];
  const siteHist = Array.isArray(state.history) ? state.history : [];
  const se = state.settings.searchEngine || 'google';
  const labels = (typeof ENGINE_LABELS !== 'undefined' && ENGINE_LABELS) || {
    google: 'Google', duckduckgo: 'DuckDuckGo', bing: 'Bing', qwant: 'Qwant'
  };
  const seName = labels[se] || se;

  const iconSearch = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  const iconClock = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  const iconGlobe = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  const iconFile = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const iconPrivate = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const iconX = '<svg width="10" height="10" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  panel.innerHTML = '';
  ntpState.items = [];
  ntpState.selectedIndex = -1;

  const appendRow = (entry, iconSvg) => {
    const idx = ntpState.items.length;
    ntpState.items.push(entry);
    const row = document.createElement('div');
    row.className = 'ntp-history-item';
    row.setAttribute('role', 'option');
    row.dataset.idx = String(idx);
    row.dataset.kind = entry.kind;

    const ic = document.createElement('span');
    ic.className = 'ntp-history-icon';
    if (entry.kind === 'tab' && entry.tab) {
      if (entry.tab.private) {
        ic.innerHTML = iconPrivate;
      } else if (isNewTabUrl(entry.tab.url)) {
        ic.innerHTML = defaultFavSVG(entry.tab);
      } else if (entry.tab.url?.startsWith('file://')) {
        ic.innerHTML = iconFile;
      } else {
        renderSiteFaviconInto(ic, entry.tab.url, { favicon: entry.tab.favicon, fallbackHtml: iconGlobe });
      }
    } else if (entry.kind === 'site' && entry.value && !entry.value.startsWith('file://')) {
      renderSiteFaviconInto(ic, entry.value, { favicon: entry.favicon || null, fallbackHtml: iconGlobe });
    } else {
      ic.innerHTML = iconSvg;
    }
    row.appendChild(ic);

    const txt = document.createElement('span');
    txt.className = 'ntp-history-text';
    txt.textContent = entry.label;
    row.appendChild(txt);

    if (entry.meta) {
      const meta = document.createElement('span');
      meta.className = 'ntp-history-meta';
      meta.textContent = entry.meta;
      row.appendChild(meta);
    }

    if (entry.removable) {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'ntp-history-remove';
      rm.title = 'Supprimer';
      rm.setAttribute('aria-label', 'Supprimer de l’historique de recherche');
      rm.innerHTML = iconX;
      rm.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof removeSearchHistoryItem === 'function') removeSearchHistoryItem(entry.value);
        renderNtpHistory(document.getElementById('ntp-input')?.value || '');
        document.getElementById('ntp-input')?.focus();
      });
      row.appendChild(rm);
    }

    row.addEventListener('mousedown', e => {
      if (e.target.closest('.ntp-history-remove')) return;
      e.preventDefault();
    });
    row.addEventListener('click', e => {
      if (e.target.closest('.ntp-history-remove')) return;
      activateNtpEntry(entry);
    });
    panel.appendChild(row);
  };

  if (!q) {
    const head = document.createElement('div');
    head.className = 'ntp-history-head';
    const lbl = document.createElement('span');
    lbl.className = 'ntp-history-label';
    lbl.textContent = 'Recherches récentes';
    head.appendChild(lbl);
    if (searchHist.length) {
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'ntp-history-clear';
      clr.textContent = 'Effacer';
      clr.addEventListener('mousedown', e => e.preventDefault());
      clr.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof clearSearchHistory === 'function') clearSearchHistory();
        renderNtpHistory('');
      });
      head.appendChild(clr);
    }
    panel.appendChild(head);

    if (searchHist.length) {
      for (const item of searchHist.slice(0, 10)) {
        appendRow({
          kind: 'search-history',
          label: item.query,
          value: item.query,
          isUrl: false,
          meta: typeof formatTimeAgo === 'function' ? formatTimeAgo(item.timestamp) : '',
          removable: true
        }, iconClock);
      }
    } else {
      const empty = document.createElement('div');
      empty.className = 'ntp-history-empty';
      empty.textContent = 'Aucune recherche récente pour le moment.';
      panel.appendChild(empty);
    }

    if (siteHist.length && searchHist.length < 4) {
      const siteHead = document.createElement('div');
      siteHead.className = 'ntp-history-head';
      const siteLbl = document.createElement('span');
      siteLbl.className = 'ntp-history-label';
      siteLbl.textContent = 'Récemment visités';
      siteHead.appendChild(siteLbl);
      panel.appendChild(siteHead);
      for (const h of siteHist.slice(0, 4)) {
        appendRow({
          kind: 'site',
          label: h.title || h.url,
          value: h.url,
          isUrl: true,
          favicon: h.favicon || null,
          meta: 'Site',
          removable: false
        }, h.url?.startsWith('file://') ? iconFile : iconGlobe);
      }
    }
  } else {
    const matchedApps = (typeof matchAerologieApps === 'function') ? matchAerologieApps(q) : [];
    const exactAeroApp = (typeof resolveAerologieAddress === 'function') ? resolveAerologieAddress(q) : null;
    for (const app of matchedApps) {
      appendRow({
        kind: 'aerologie',
        appId: app.id,
        label: `${app.name} — ${app.addressLabel}`,
        value: app.url,
        isUrl: true,
        meta: 'Aérologie',
        removable: false
      }, app.iconSvg);
    }

    const isUrl = isInputUrl(q);
    const formatted = isUrl ? formatUrl(q) : '';
    const isFile = isUrl && formatted.startsWith('file://');
    if (!exactAeroApp) {
      appendRow({
        kind: isFile ? 'file' : (isUrl ? 'url' : 'search'),
        label: isFile ? `Ouvrir « ${q} »` : (isUrl ? `Aller à ${q}` : `Rechercher « ${q} » sur ${seName}`),
        value: q,
        isUrl,
        meta: isFile ? 'Fichier' : (isUrl ? 'Lien' : seName),
        removable: false
      }, isFile ? iconFile : (isUrl ? iconGlobe : iconSearch));
    }

    const matchedTabs = state.tabs
      .filter(t => !isNewTabUrl(t.url) && ((t.title || '').toLowerCase().includes(needle) || (t.url || '').toLowerCase().includes(needle)))
      .slice(0, 3);
    const matchedTabUrls = new Set(matchedTabs.map(t => t.url));
    for (const t of matchedTabs) {
      appendRow({
        kind: 'tab',
        tabId: t.id,
        tab: t,
        label: t.title || t.url,
        value: t.url,
        isUrl: true,
        meta: SPACES[t.space]?.name || 'Onglet',
        removable: false
      }, iconGlobe);
    }

    const matchedSearches = searchHist
      .filter(it => it.query.toLowerCase().includes(needle) && it.query.toLowerCase() !== needle)
      .slice(0, 6);
    const seenSearchNorm = new Set([needle, ...matchedSearches.map(s => s.query.toLowerCase())]);
    if (!isUrl && !exactAeroApp && q.length >= 2 && state.settings.searchSuggestionsEnabled !== false && typeof requestLiveSearchSuggestions === 'function') {
      const liveList = liveSuggestions !== null
        ? liveSuggestions
        : (typeof getCachedSearchSuggestions === 'function' ? getCachedSearchSuggestions(q, se) : null);
      if (Array.isArray(liveList) && liveList.length) {
        let added = 0;
        for (const sText of liveList) {
          if (added >= 4) break;
          const norm = sText.toLowerCase();
          if (seenSearchNorm.has(norm)) continue;
          seenSearchNorm.add(norm);
          added++;
          appendRow({
            kind: 'search',
            label: sText,
            value: sText,
            isUrl: false,
            meta: 'Suggestion',
            removable: false
          }, iconSearch);
        }
      } else if (liveSuggestions === null) {
        requestLiveSearchSuggestions(q, se, list => {
          const inp = document.getElementById('ntp-input');
          if (!inp || inp.value.trim() !== q) return;
          if (!ntpState.historyOpen || document.getElementById('ntp-history-panel')?.classList.contains('hidden')) return;
          renderNtpHistory(q, list);
        });
      }
    }
    for (const item of matchedSearches) {
      appendRow({
        kind: 'search-history',
        label: item.query,
        value: item.query,
        isUrl: false,
        meta: 'Recherche',
        removable: true
      }, iconClock);
    }

    const matchedSites = siteHist
      .filter(h => !matchedTabUrls.has(h.url) && ((h.title || '').toLowerCase().includes(needle) || (h.url || '').toLowerCase().includes(needle)))
      .slice(0, 4);
    for (const h of matchedSites) {
      appendRow({
        kind: 'site',
        label: h.title || h.url,
        value: h.url,
        isUrl: true,
        favicon: h.favicon || null,
        meta: 'Historique',
        removable: false
      }, h.url?.startsWith('file://') ? iconFile : iconGlobe);
    }
  }

  panel.classList.remove('hidden');
  ntpState.historyOpen = true;
}

function updateNtpSelection(nextIdx) {
  const panel = document.getElementById('ntp-history-panel');
  if (!panel || !ntpState.items.length) return;
  const rows = panel.querySelectorAll('.ntp-history-item');
  rows.forEach(r => r.classList.remove('selected'));
  const clamped = ((nextIdx % rows.length) + rows.length) % rows.length;
  ntpState.selectedIndex = clamped;
  rows[clamped]?.classList.add('selected');
  rows[clamped]?.scrollIntoView({ block: 'nearest' });
}

function setupNewTabPage() {
  if (ntpState.wired) return;
  ntpState.wired = true;

  const inp = document.getElementById('ntp-input');
  const form = document.getElementById('ntp-search-form');
  const engineBtn = document.getElementById('ntp-engine-btn');
  if (!inp || !form) return;

  let ntpPreconnectTimer = null;
  inp.addEventListener('focus', () => {
    preconnectSearchEngine();
  });
  inp.addEventListener('click', () => {
    renderNtpHistory(inp.value);
  });
  inp.addEventListener('input', () => {
    syncNtpHasValue();
    renderNtpHistory(inp.value);
    if (ntpPreconnectTimer) { clearTimeout(ntpPreconnectTimer); ntpPreconnectTimer = null; }
    const rawVal = inp.value.trim();
    if (rawVal) {
      ntpPreconnectTimer = setTimeout(() => {
        ntpPreconnectTimer = null;
        const parsed = typeof parseAddress === 'function' ? parseAddress(rawVal) : null;
        if (parsed && /^https?:\/\//i.test(parsed)) {
          preconnectUrl(parsed, '');
        } else {
          const top = ntpState.items[0];
          if (top && typeof top.value === 'string' && /^https?:\/\//i.test(top.value)) {
            preconnectUrl(top.value, '');
          }
        }
      }, 140);
    }
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!ntpState.historyOpen) {
        renderNtpHistory(inp.value);
        updateNtpSelection(0);
      } else {
        updateNtpSelection(ntpState.selectedIndex + 1);
      }
    } else if (e.key === 'ArrowUp') {
      if (!ntpState.historyOpen) return;
      e.preventDefault();
      updateNtpSelection(ntpState.selectedIndex - 1);
    } else if (e.key === 'Escape') {
      if (ntpState.historyOpen) {
        e.preventDefault();
        e.stopPropagation();
        hideNtpHistory();
      }
    } else if (e.key === 'Enter' && ntpState.historyOpen && ntpState.selectedIndex >= 0 && ntpState.items[ntpState.selectedIndex]) {
      e.preventDefault();
      activateNtpEntry(ntpState.items[ntpState.selectedIndex]);
    }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    submitNtpValue(inp.value);
  });

  if (engineBtn) {
    engineBtn.addEventListener('click', e => {
      e.stopPropagation();
      hideNtpHistory();
      if (typeof openEnginePicker === 'function') openEnginePicker(form || engineBtn);
    });
  }

  document.addEventListener('pointerdown', e => {
    if (!ntpState.historyOpen) return;
    if (e.target.closest('#ntp-search-wrap') || e.target.closest('#mode-picker-overlay')) return;
    hideNtpHistory();
  });

  document.getElementById('ntp-aerologie-cue')?.addEventListener('click', () => {
    document.getElementById('ntp-aerologie-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  if (typeof renderNtpAerologieShelf === 'function') renderNtpAerologieShelf();

  syncNewTabEngineLabel();
  if (new URLSearchParams(location.search).get('secondary') !== '1') {
    scheduleSpareWebviewWarmup(1800);
  }
}

// =============================================
// SMOOTH PANE TRANSITION MANAGER (Zero Black Flash)
// =============================================
const paneTransitions = new Map();
const PANE_HOLD_SLOW_MS = 420;
const PANE_HOLD_MAX_MS = 1200;

function ensurePaneLoadingVeil(panelEl) {
  if (!panelEl) return null;
  let veil = panelEl.querySelector('.pane-loading-veil');
  if (!veil) {
    veil = document.createElement('div');
    veil.className = 'pane-loading-veil hidden';
    veil.setAttribute('aria-hidden', 'true');
    panelEl.appendChild(veil);
  }
  return veil;
}

function clearTransitionTimers(tr) {
  if (!tr) return;
  clearTimeout(tr.readyTimer);
  clearTimeout(tr.slowTimer);
  clearTimeout(tr.maxTimer);
  clearTimeout(tr.fadeTimer);
}

function releaseHeldElements(tr) {
  if (!tr) return;
  if (tr.outgoingView && tr.outgoingView.classList) {
    tr.outgoingView.classList.remove('is-transition-hold');
  }
  if (tr.holdNtp) {
    const ntp = document.getElementById('aero-ntp');
    if (ntp) {
      ntp.classList.remove('is-transition-hold');
      const panelTab = state.tabs.find(t => t.id === state.activeTabId[tr.side]) || null;
      if (panelTab && !isNewTabUrl(panelTab.url)) {
        ntp.classList.add('hidden');
        hideNtpHistory();
        ntpState.boundTabId = null;
      }
    }
    tr.holdNtp = false;
  }
}

function cancelPaneTransition(side, { immediate = true } = {}) {
  const tr = paneTransitions.get(side);
  const panelEl = document.getElementById(side + '-panel');
  const veil = panelEl?.querySelector('.pane-loading-veil');
  if (tr) {
    clearTransitionTimers(tr);
    releaseHeldElements(tr);
    paneTransitions.delete(side);
  }
  if (veil) {
    veil.classList.remove('show');
    if (immediate) veil.classList.add('hidden');
  }
}

function finishPaneTransition(side) {
  const tr = paneTransitions.get(side);
  if (!tr) return;
  clearTransitionTimers(tr);
  paneTransitions.delete(side);

  const panelEl = document.getElementById(side + '-panel');
  const veil = panelEl?.querySelector('.pane-loading-veil');
  let released = false;
  let fallbackTimer = null;
  const release = () => {
    if (released) return;
    released = true;
    clearTimeout(fallbackTimer);
    releaseHeldElements(tr);
    if (veil && !veil.classList.contains('hidden')) {
      veil.classList.remove('show');
      setTimeout(() => {
        if (!paneTransitions.has(side) && !veil.classList.contains('show')) {
          veil.classList.add('hidden');
        }
      }, 145);
    }
  };
  requestAnimationFrame(release);
  fallbackTimer = setTimeout(release, 32);
}

function beginPaneTransition(side, outgoingView, incomingView, incomingTab, { holdNtp = false } = {}) {
  cancelPaneTransition(side, { immediate: true });
  if (!incomingTab || isNewTabUrl(incomingTab.url)) return;
  if (!incomingView) return;
  // Already-ready warm webviews are painted in memory: switch immediately (0ms),
  // even if a background XHR/iframe toggled _aeroLoading or we came from NTP.
  if (incomingView._aeroReady) {
    return;
  }
  const panelEl = document.getElementById(side + '-panel');
  if (!panelEl) return;

  const hasValidOutgoing = Boolean(
    outgoingView &&
    outgoingView !== incomingView &&
    outgoingView.isConnected &&
    !outgoingView.classList.contains('is-pip-webview')
  );
  if (!holdNtp && !hasValidOutgoing) return;

  const tr = {
    side,
    targetTabId: incomingTab.id,
    outgoingView: hasValidOutgoing ? outgoingView : null,
    holdNtp: Boolean(holdNtp),
    slowShown: false,
    slowTimer: null,
    maxTimer: null,
    fadeTimer: null
  };

  if (tr.holdNtp) {
    const ntp = document.getElementById('aero-ntp');
    if (ntp) {
      if (ntp.parentElement !== panelEl) panelEl.appendChild(ntp);
      ntp.classList.remove('hidden');
      ntp.classList.add('is-transition-hold');
      hideNtpHistory();
    } else {
      tr.holdNtp = false;
    }
  } else if (tr.outgoingView) {
    if (tr.outgoingView.parentElement !== panelEl) panelEl.appendChild(tr.outgoingView);
    tr.outgoingView.classList.add('offscreen-tab', 'is-transition-hold');
    tr.outgoingView.inert = true;
  }

  paneTransitions.set(side, tr);

  tr.slowTimer = setTimeout(() => {
    const currentTr = paneTransitions.get(side);
    if (!currentTr || currentTr !== tr) return;
    currentTr.slowShown = true;
    const veil = ensurePaneLoadingVeil(panelEl);
    if (veil) {
      veil.classList.remove('hidden');
      void veil.offsetWidth;
      veil.classList.add('show');
    }
    releaseHeldElements(currentTr);
  }, PANE_HOLD_SLOW_MS);
  tr.maxTimer = setTimeout(() => finishPaneTransition(side), PANE_HOLD_MAX_MS);
}

function notifyWebviewPainted(tabId) {
  for (const [side, tr] of paneTransitions.entries()) {
    if (tr.targetTabId === tabId) {
      requestAnimationFrame(() => finishPaneTransition(side));
    }
  }
}
