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
  if (panes.includes(state.focusedPanel) && state.activeTabId[state.focusedPanel]) {
    return state.focusedPanel;
  }
  return panes.find(p => state.activeTabId[p]) || 'left';
}

function setFocusedPanel(panel) {
  const panes = activePanes();
  state.focusedPanel = state.splitActive && panes.includes(panel) && state.activeTabId[panel] ? panel : 'left';
  for (const side of PANES) {
    document.getElementById(side + '-panel')?.classList.toggle('active', state.focusedPanel === side);
  }
  document.querySelectorAll('.split-tab-half').forEach(half => {
    half.classList.toggle('active', half.dataset.pane === state.focusedPanel);
  });
  const activeTab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  updateOmnibox(activeTab || null);
  updateNavState();
  if (typeof updateZoomBadge === 'function') updateZoomBadge(activeTab);
}

function navigateTab(tabId, url, panel = getFocusedPanel()) {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;
  const nextUrl = formatUrl(url);
  tab.url = nextUrl;
  tab.lastAccessed = Date.now();
  tab.sleeping = false;
  const wv = document.querySelector(`webview[data-id="${tab.id}"]`);
  if (wv) {
    try {
      wv.loadURL(nextUrl).catch(() => {});
    } catch {
      wv.setAttribute('src', nextUrl);
    }
  } else {
    selectTab(tab.id, panel);
  }
  updateTabDOM(tab);
  if (state.activeTabId[getFocusedPanel()] === tab.id) {
    updateOmnibox(tab);
  }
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
  const tab = {
    id,
    url: formatted,
    title: isPrivate && title === 'Nouvel onglet' ? 'Onglet privé' : title,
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
  if (tab.favorite || tab.folderId) renderTabs();
  else if (space === state.activeSpace) {
    const list = document.getElementById(tab.pinned ? 'pinned-tabs-list' : 'today-tabs-list');
    if (list) list.append(createTabListItem(tab));
  }
  if (!isPrivate) saveTabs();
  return tab;
}

function createFolder(name = 'Nouveau dossier', space = state.activeSpace) {
  const folder = {
    id: 'fld_' + Math.random().toString(36).substr(2, 8),
    name: name.trim() || 'Dossier',
    space,
    collapsed: false
  };
  state.folders.push(folder);
  renderTabs();
  saveFolders();
  return folder;
}

function partitionForTab(tab) {
  if (tab.private) return 'aero-private-session';
  const space = SPACES[tab.space];
  return space?.profile || '';
}

function createWebviewElement(tab, panel) {
  const wv = document.createElement('webview');
  wv.dataset.id = tab.id;
  wv.setAttribute('allowpopups', '');
  const partition = partitionForTab(tab);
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
  document.getElementById(panel + '-panel').appendChild(wv);
  return wv;
}

function setupWebviewListeners(wv, tab) {
  wv.addEventListener('page-title-updated', e => {
    if (tab.title === e.title) return;
    tab.title = e.title;
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) updateOmnibox(tab);
    for (const side of PANES) {
      if (state.activeTabId[side] === tab.id) {
        const el = document.getElementById(side + '-panel-title');
        if (el) el.innerText = e.title;
      }
    }
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('page-favicon-updated', e => {
    if (e.favicons && e.favicons.length) {
      const favicon = e.favicons.find(url => /^https?:\/\//i.test(url)) || null;
      if (tab.favicon === favicon) return;
      tab.favicon = favicon;
      updateTabDOM(tab);
      if (state.activeTabId[getFocusedPanel()] === tab.id) updateOmnibox(tab);
      if (!tab.private) saveTabs();
    }
  });
  wv.addEventListener('did-navigate', e => {
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url)) {
      tab.url = e.url;
      addToHistory(tab.title, tab.url, tab.private);
    }
    tab.lastAccessed = Date.now();
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) { updateNavState(); updateOmnibox(tab); }
    if (typeof applySavedZoomToWebview === 'function') applySavedZoomToWebview(wv, tab.url);
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('did-navigate-in-page', e => {
    if (!e.isMainFrame) return;
    if (e.url === 'about:blank' || /^https?:\/\//i.test(e.url)) {
      tab.url = e.url;
    }
    tab.lastAccessed = Date.now();
    updateTabDOM(tab);
    if (state.activeTabId[getFocusedPanel()] === tab.id) { updateNavState(); updateOmnibox(tab); }
    if (!tab.private) saveTabs();
  });
  wv.addEventListener('dom-ready', () => {
    if (typeof applyBoostToWebview === 'function') applyBoostToWebview(wv, tab.url);
    if (typeof applySavedZoomToWebview === 'function') applySavedZoomToWebview(wv, tab.url);
    if (typeof installHoverPreviewInWebview === 'function') installHoverPreviewInWebview(wv);
  });
  wv.addEventListener('did-stop-loading', () => {
    if (state.activeTabId[getFocusedPanel()] === tab.id) updateNavState();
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
  if (!textEl || !favEl) return;
  if (tab) {
    try {
      const u = new URL(tab.url);
      textEl.innerText = (tab.private ? 'Privé · ' : '') + u.hostname + (u.pathname === '/' ? '' : u.pathname);
    } catch { textEl.innerText = tab.url; }

    if (tab.favicon) {
      const img = new Image(); img.src = tab.favicon; favEl.replaceChildren(img);
    } else {
      favEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
    }
  } else {
    textEl.innerText = 'Rechercher ou saisir une URL...';
    favEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  }
}

function selectTab(tabId, panel = 'left') {
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;
  if (!PANES.includes(panel)) panel = 'left';

  const outgoingId = state.activeTabId[panel];
  if (outgoingId && outgoingId !== tabId && typeof handleAutoPipOnSwitch === 'function') {
    handleAutoPipOnSwitch(outgoingId, tabId);
  }

  const prevSnapshot = PANES.map(p => state.activeTabId[p]).join(',');
  if (state.splitActive) {
    const existingSide = activePanes().find(p => p !== panel && state.activeTabId[p] === tabId);
    if (existingSide) {
      state.activeTabId[existingSide] = state.activeTabId[panel];
    }
  }
  if (tab.favorite) {
    tab.space = state.activeSpace;
  }
  state.tabs.forEach(t => { if (t.space === state.activeSpace) t.active = t.id === tabId; });
  tab.lastAccessed = Date.now();
  tab.sleeping = false;
  state.activeTabId[panel] = tabId;
  state.focusedPanel = state.splitActive && activePanes().includes(panel) ? panel : 'left';
  if (!tab.private) saveTabs();

  const nextSnapshot = PANES.map(p => state.activeTabId[p]).join(',');
  const pairChanged = state.splitActive && prevSnapshot !== nextSnapshot;
  if (pairChanged) {
    renderTabs();
  }

  const panes = activePanes();
  const visible = new Set(panes.map(p => state.activeTabId[p]).filter(Boolean));
  for (const view of document.querySelectorAll('webview:not(.offscreen-tab)')) {
    if (!visible.has(view.dataset.id)) {
      view.classList.add('offscreen-tab');
      const old = state.tabs.find(t => t.id === view.dataset.id);
      if (old) old.lastAccessed = Date.now();
    }
  }
  if (!pairChanged) {
    document.querySelectorAll('.tab-item.active:not(.split-tab-item), .fav-item.active').forEach(el => {
      if (!visible.has(el.dataset.id)) el.classList.remove('active');
    });
  }
  for (const side of panes) {
    const current = state.tabs.find(t => t.id === state.activeTabId[side]);
    if (!current) {
      if (state.splitActive) clearViewport(side);
      continue;
    }
    const parent = document.getElementById(side + '-panel');
    if (!parent) continue;
    const view = getActiveWebview(side) || createWebviewElement(current, side);
    if (view.parentElement !== parent) parent.appendChild(view);
    view.classList.remove('offscreen-tab');
    parent.querySelector('.panel-placeholder')?.classList.add('hidden');
    const row = document.querySelector('#sidebar [data-id="' + current.id + '"]');
    if (row && !row.classList.contains('split-tab-half')) row.classList.add('active');
    row?.classList.remove('sleeping');
    const titleEl = document.getElementById(side + '-panel-title');
    if (titleEl) titleEl.textContent = current.title;
  }

  setFocusedPanel(state.focusedPanel);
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
  state.audibleTabs.delete(tabId);
  state.mutedTabs.delete(tabId);

  const openSide = state.splitActive ? activePanes().find(p => state.activeTabId[p] === tabId) : null;
  if (openSide) {
    closePanel(openSide);
  }
  const removeIdx = state.tabs.findIndex(t => t.id === tabId);
  if (removeIdx !== -1) state.tabs.splice(removeIdx, 1);
  document.querySelector('#sidebar [data-id="' + tabId + '"]')?.remove();
  const wv = document.querySelector(`webview[data-id="${tabId}"]`);
  if (wv) wv.remove();

  if (state.activeTabId.left === tabId) {
    state.activeTabId.left = null;
    const rem = state.tabs.filter(t => t.space === state.activeSpace);
    if (rem.length) selectTab(rem[rem.length - 1].id, 'left');
    else { clearViewport('left'); updateNavState(); }
  }
  for (const side of ['right', 'pane3', 'pane4']) {
    if (state.activeTabId[side] === tabId) {
      state.activeTabId[side] = null;
      clearViewport(side);
    }
  }
  if (typeof updateSidebarAudioPlayer === 'function') updateSidebarAudioPlayer();
  saveTabs();
}

function restoreClosedTab() {
  const entry = state.closedTabs.pop();
  if (!entry) return showToast('Aucun onglet récemment fermé');
  const targetSpace = SPACES[entry.space] ? entry.space : state.activeSpace;
  if (targetSpace !== state.activeSpace) switchSpace(targetSpace);
  const tab = createNewTab(entry.url, entry.pinned, targetSpace, entry.title, entry.favorite, { folderId: entry.folderId });
  if (entry.pinnedUrl) tab.pinnedUrl = entry.pinnedUrl;
  renderTabs();
  selectTab(tab.id, getFocusedPanel());
  showToast(`Onglet restauré : ${tab.title}`);
}

function clearViewport(panel) {
  const ph = document.querySelector(`#${panel}-panel .panel-placeholder`);
  if (ph) ph.classList.remove('hidden');
  document.querySelectorAll(`#${panel}-panel webview`).forEach(w => w.className = 'offscreen-tab');
  if (panel === 'left') updateOmnibox(null);
}

function renderTabs() {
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
      fav.title = drifted ? `${tab.title} (Modifié — clic droit pour réinitialiser)` : tab.title;
      fav.tabIndex = 0;
      fav.setAttribute('role', 'button');

      if (tab.favicon) {
        const img = document.createElement('img');
        img.src = tab.favicon;
        img.onerror = () => { fav.innerHTML = defaultFavSVG(); };
        fav.appendChild(img);
      } else fav.innerHTML = defaultFavSVG();
      fav.addEventListener('click', () => selectTab(tab.id, getFocusedPanel()));
      fav.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); showContextMenu(e, tab.id); });
      favGrid.appendChild(fav);
    }
  });

  // Active split tabs that can be merged as a single multi-segment pill
  const splitEntries = state.splitActive
    ? activePanes()
        .map(pane => ({ pane, tab: state.tabs.find(t => t.id === state.activeTabId[pane]) }))
        .filter(e => e.tab)
    : [];
  const uniqueSplitIds = new Set(splitEntries.map(e => e.tab.id));
  const mergeSplit = splitEntries.length >= 2 &&
    uniqueSplitIds.size === splitEntries.length &&
    splitEntries.every(e => !e.tab.favorite && !e.tab.folderId && e.tab.space === state.activeSpace);

  const rendered = new Set();

  // Render Pinned Folders for activeSpace
  const spaceFolders = state.folders.filter(f => f.space === state.activeSpace);
  if (pinnedList) {
    for (const folder of spaceFolders) {
      const folderTabs = state.tabs.filter(t => !t.favorite && t.pinned && t.space === state.activeSpace && t.folderId === folder.id);
      const group = document.createElement('div');
      group.className = `folder-group ${folder.collapsed ? 'collapsed' : ''}`;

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
      icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
      header.appendChild(icon);

      const name = document.createElement('span');
      name.className = 'folder-name';
      name.textContent = folder.name;
      header.appendChild(name);

      const count = document.createElement('span');
      count.className = 'folder-count';
      count.textContent = String(folderTabs.length);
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
      for (const tab of folderTabs) {
        body.appendChild(createTabListItem(tab));
        rendered.add(tab.id);
      }

      group.appendChild(header);
      group.appendChild(body);
      pinnedList.appendChild(group);
    }
  }

  for (const tab of state.tabs) {
    if (tab.favorite || tab.space !== state.activeSpace || rendered.has(tab.id)) continue;
    if (tab.folderId && spaceFolders.some(f => f.id === tab.folderId)) continue;
    if (mergeSplit && uniqueSplitIds.has(tab.id)) {
      const targetList = splitEntries[0].tab.pinned ? pinnedList : todayList;
      if (targetList) targetList.append(createSplitTabListItem(splitEntries));
      splitEntries.forEach(e => rendered.add(e.tab.id));
    } else {
      const targetList = tab.pinned ? pinnedList : todayList;
      if (targetList) targetList.append(createTabListItem(tab));
      rendered.add(tab.id);
    }
  }
}

function createTabListItem(tab) {
  const isVisible = activePanes().some(p => state.activeTabId[p] === tab.id);
  const el = document.createElement('div');
  el.className = `tab-item ${isVisible ? 'active' : ''} ${tab.sleeping ? 'sleeping' : ''} ${tab.private ? 'private-tab' : ''}`;
  el.setAttribute('data-id', tab.id);
  el.tabIndex = 0;
  el.title = tab.title;

  const fav = document.createElement('div');
  fav.className = 'tab-fav';
  if (tab.private) {
    fav.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab.favicon) {
    const img = document.createElement('img');
    img.src = tab.favicon;
    img.onerror = () => { fav.innerHTML = defaultFavSVG(); };
    fav.appendChild(img);
  } else fav.innerHTML = defaultFavSVG();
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

  el.addEventListener('click', () => selectTab(tab.id, getFocusedPanel()));
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); showContextMenu(e, tab.id); });
  return el;
}

function createSplitTabListItem(entries) {
  // Supports 2, 3, or 4 panes seamlessly; preserves .left-half and .right-half classes on first two
  const normalized = Array.isArray(entries) ? entries : [
    { pane: 'left', tab: entries },
    { pane: 'right', tab: arguments[1] }
  ];
  const el = document.createElement('div');
  el.className = 'tab-item active split-tab-item';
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
    half.className = `split-tab-half ${legacySide} ${pane}-half ${focused === pane ? 'active' : ''} ${tab.sleeping ? 'sleeping' : ''}`;
    half.setAttribute('data-id', tab.id);
    half.dataset.pane = pane;
    half.tabIndex = 0;
    half.setAttribute('role', 'button');
    half.title = tab.title;

    const fav = document.createElement('div');
    fav.className = 'tab-fav';
    if (tab.favicon) {
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.onerror = () => { fav.innerHTML = defaultFavSVG(); };
      fav.appendChild(img);
    } else {
      fav.innerHTML = defaultFavSVG();
    }
    half.appendChild(fav);

    const title = document.createElement('div');
    title.className = 'tab-title';
    title.innerText = tab.title;
    half.appendChild(title);

    half.addEventListener('click', e => {
      e.stopPropagation();
      selectTab(tab.id, pane);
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
    for (const id of ids) closeTab(id);
  });
  el.appendChild(close);

  return el;
}

function updateTabDOM(tab) {
  document.querySelectorAll(`.tab-item[data-id="${tab.id}"], .split-tab-half[data-id="${tab.id}"]`).forEach(el => {
    el.title = tab.title;
    const t = el.querySelector('.tab-title');
    if (t) t.innerText = tab.title;
    const f = el.querySelector('.tab-fav');
    if (!tab.private && f && tab.favicon && f.firstElementChild?.src !== tab.favicon) {
      f.innerHTML = '';
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.onerror = () => { f.innerHTML = defaultFavSVG(); };
      f.appendChild(img);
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
    favEl.title = tab.title;
    if (tab.favicon && favEl.firstElementChild?.src !== tab.favicon) {
      favEl.innerHTML = '';
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.onerror = () => { favEl.innerHTML = defaultFavSVG(); };
      favEl.appendChild(img);
    }
  }
}

function updateNavState() {
  const wv = getActiveWebview(getFocusedPanel());
  const back = document.getElementById('back-btn');
  const fwd = document.getElementById('forward-btn');
  if (wv && back && fwd) {
    try { back.disabled = !wv.canGoBack(); fwd.disabled = !wv.canGoForward(); }
    catch { back.disabled = true; fwd.disabled = true; }
  } else { if (back && fwd) { back.disabled = true; fwd.disabled = true; } }
}

function getActiveWebview(panel = 'left') {
  const id = state.activeTabId[panel];
  return id ? document.querySelector(`webview[data-id="${id}"]`) : null;
}

function defaultFavSVG() {
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
}

// =============================================
// MULTI-PANE & RESIZABLE SPLIT VIEW
// =============================================
function syncSplitLayoutDOM() {
  const container = document.getElementById('split-container');
  if (!container) return;
  const count = state.splitActive ? Math.max(2, Math.min(4, state.paneCount || 2)) : 1;
  container.classList.toggle('split-active', state.splitActive);
  container.classList.toggle('split-vertical', state.splitActive && count === 2 && state.splitOrientation === 'vertical');
  container.classList.toggle('split-grid', state.splitActive && count > 2);
  container.style.setProperty('--split-ratio', `${state.splitRatio}%`);

  document.getElementById('left-panel-header')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('right-panel')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('right-panel-header')?.classList.toggle('hidden', !state.splitActive);
  document.getElementById('split-resizer')?.classList.toggle('hidden', !(state.splitActive && count === 2));
  document.getElementById('pane3-panel')?.classList.toggle('hidden', !(state.splitActive && count >= 3));
  document.getElementById('pane3-panel-header')?.classList.toggle('hidden', !(state.splitActive && count >= 3));
  document.getElementById('pane4-panel')?.classList.toggle('hidden', !(state.splitActive && count >= 4));
  document.getElementById('pane4-panel-header')?.classList.toggle('hidden', !(state.splitActive && count >= 4));
  document.getElementById('split-toolbar')?.classList.toggle('hidden', !state.splitActive);
}

function setSplitVisible(visible) {
  state.splitActive = visible;
  if (!visible) {
    state.paneCount = 2;
    state.splitRatio = 50;
    for (const side of ['right', 'pane3', 'pane4']) {
      const old = state.tabs.find(t => t.id === state.activeTabId[side]);
      if (old) old.lastAccessed = Date.now();
      state.activeTabId[side] = null;
      clearViewport(side);
    }
    syncSplitLayoutDOM();
    setFocusedPanel('left');
    renderTabs();
  } else {
    syncSplitLayoutDOM();
  }
}

function toggleSplitView() {
  if (state.splitActive) return setSplitVisible(false);
  const other = state.tabs.find(t => !t.favorite && !t.folderId && t.space === state.activeSpace && t.id !== state.activeTabId.left) ||
    state.tabs.find(t => !t.favorite && t.space === state.activeSpace && t.id !== state.activeTabId.left) ||
    state.tabs.find(t => t.space === state.activeSpace && t.id !== state.activeTabId.left);
  if (!other || !state.activeTabId.left) return showToast('Ouvrez deux onglets pour partager la vue.');
  state.paneCount = 2;
  setSplitVisible(true);
  selectTab(other.id, 'right');
}

function toggleSplitOrientation() {
  if (!state.splitActive) return;
  if (state.paneCount > 2) return showToast('Grille 2×2 active pour 3–4 volets');
  state.splitOrientation = state.splitOrientation === 'vertical' ? 'horizontal' : 'vertical';
  syncSplitLayoutDOM();
}

function openSplitModePopup(anchorEl = null) {
  if (!state.splitActive || typeof openModePickerPopup !== 'function') return;
  const currentValue = state.paneCount >= 4
    ? 'grid-4'
    : state.paneCount === 3
      ? 'grid-3'
      : state.splitOrientation === 'vertical'
        ? 'vertical-2'
        : 'horizontal-2';
  openModePickerPopup({
    title: 'Disposition de la vue partagée',
    anchorEl,
    currentValue,
    items: [
      { value: 'horizontal-2', label: 'Côte à côte', desc: '2 volets gauche et droite' },
      { value: 'vertical-2', label: 'Haut et bas', desc: '2 volets superposés' },
      { value: 'grid-3', label: 'Grille 3 volets', desc: 'Disposition à 3 onglets' },
      { value: 'grid-4', label: 'Grille 4 volets', desc: 'Grille complète 2×2' },
      { value: 'close', label: 'Quitter la vue partagée', desc: 'Revenir à un seul onglet', danger: true }
    ],
    onSelect: mode => {
      if (mode === 'close') {
        setSplitVisible(false);
        return;
      }
      if (mode === 'horizontal-2' || mode === 'vertical-2') {
        while (state.paneCount > 2) closePanel(PANES[state.paneCount - 1]);
        state.splitOrientation = mode === 'vertical-2' ? 'vertical' : 'horizontal';
        syncSplitLayoutDOM();
        return;
      }
      const targetCount = mode === 'grid-4' ? 4 : 3;
      while (state.paneCount > targetCount) closePanel(PANES[state.paneCount - 1]);
      while (state.paneCount < targetCount) addSplitPane();
      syncSplitLayoutDOM();
    }
  });
}

function addSplitPane() {
  if (!state.splitActive) return toggleSplitView();
  if (state.paneCount >= 4) return showToast('Maximum de 4 volets atteint');
  const used = new Set(activePanes().map(p => state.activeTabId[p]).filter(Boolean));
  let candidate = state.tabs.find(t => !t.favorite && !t.folderId && t.space === state.activeSpace && !used.has(t.id)) ||
    state.tabs.find(t => !t.favorite && t.space === state.activeSpace && !used.has(t.id)) ||
    state.tabs.find(t => t.space === state.activeSpace && !used.has(t.id));
  if (!candidate) {
    candidate = createNewTab('https://www.google.com', false, state.activeSpace, 'Google');
  }
  state.paneCount++;
  const nextSide = PANES[state.paneCount - 1];
  syncSplitLayoutDOM();
  selectTab(candidate.id, nextSide);
}

function closePanel(panel) {
  if (!state.splitActive) return;
  const panes = activePanes();
  if (panes.length <= 2) {
    const keep = state.activeTabId[panel === 'left' ? 'right' : 'left'];
    setSplitVisible(false);
    if (keep) selectTab(keep, 'left');
    return;
  }
  // Shift remaining panes down from 4->3 or 3->2
  const remainingIds = panes.filter(p => p !== panel).map(p => state.activeTabId[p]).filter(Boolean);
  const removedSide = PANES[panes.length - 1];
  state.activeTabId[removedSide] = null;
  clearViewport(removedSide);
  state.paneCount = Math.max(2, panes.length - 1);
  syncSplitLayoutDOM();
  remainingIds.forEach((id, i) => { state.activeTabId[PANES[i]] = id; });
  renderTabs();
  if (remainingIds[0]) selectTab(remainingIds[0], 'left');
  if (remainingIds[1]) selectTab(remainingIds[1], 'right');
  if (remainingIds[2]) selectTab(remainingIds[2], 'pane3');
}

function setupSplitResizer() {
  const resizer = document.getElementById('split-resizer');
  const container = document.getElementById('split-container');
  if (!resizer || !container) return;
  let dragging = null;

  resizer.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !state.splitActive) return;
    resizer.setPointerCapture(e.pointerId);
    dragging = e.pointerId;
    document.body.classList.add('resizing-sidebar');
  });
  resizer.addEventListener('pointermove', e => {
    if (dragging !== e.pointerId) return;
    const rect = container.getBoundingClientRect();
    const raw = state.splitOrientation === 'vertical'
      ? ((e.clientY - rect.top) / rect.height) * 100
      : ((e.clientX - rect.left) / rect.width) * 100;
    state.splitRatio = Math.max(22, Math.min(78, Math.round(raw)));
    container.style.setProperty('--split-ratio', `${state.splitRatio}%`);
  });
  const stop = () => {
    if (dragging === null) return;
    if (resizer.hasPointerCapture(dragging)) resizer.releasePointerCapture(dragging);
    dragging = null;
    document.body.classList.remove('resizing-sidebar');
  };
  resizer.addEventListener('pointerup', stop);
  resizer.addEventListener('lostpointercapture', stop);
  resizer.addEventListener('dblclick', () => {
    state.splitRatio = 50;
    container.style.setProperty('--split-ratio', '50%');
  });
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
      icon.innerHTML = defaultFavSVG();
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
  if (chosen) selectTab(chosen.id, getFocusedPanel());
}

function cancelRecentTabSwitch() {
  if (!switcherOpen) return;
  switcherOpen = false;
  switcherTabs = [];
  document.getElementById('tab-switcher-overlay')?.classList.remove('show');
}
