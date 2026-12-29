// =============================================
// AERO BROWSER — Command Bar Overlay (Ctrl+T / Ctrl+L)
// =============================================

let selectedIndex = 0;
let filteredItems = [];
let editingAddress = false;

const ENGINE_LABELS = {
  google: 'Google',
  duckduckgo: 'DuckDuckGo',
  bing: 'Bing',
  qwant: 'Qwant'
};

let cmdPreconnectTimer = null;
const MAX_CMD_RESULTS = 9;
const searchSuggestCache = new Map();
const MAX_SUGGEST_CACHE = 80;
let searchSuggestTimer = null;
let searchSuggestSeq = 0;

function getCachedSearchSuggestions(query, engine) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const key = `${engine || 'google'}\0${q}`;
  return searchSuggestCache.has(key) ? searchSuggestCache.get(key) : null;
}

function setCachedSearchSuggestions(query, engine, items) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(items)) return;
  const key = `${engine || 'google'}\0${q}`;
  if (searchSuggestCache.has(key)) searchSuggestCache.delete(key);
  searchSuggestCache.set(key, items);
  while (searchSuggestCache.size > MAX_SUGGEST_CACHE) {
    const oldest = searchSuggestCache.keys().next().value;
    searchSuggestCache.delete(oldest);
  }
}

function requestLiveSearchSuggestions(query, engine, onReady) {
  const q = String(query || '').trim();
  const eng = engine || 'google';
  if (q.length < 2 || !window.api?.invoke) return;
  const cached = getCachedSearchSuggestions(q, eng);
  if (cached !== null) {
    onReady(cached);
    return;
  }
  if (searchSuggestTimer) clearTimeout(searchSuggestTimer);
  const mySeq = ++searchSuggestSeq;
  searchSuggestTimer = setTimeout(async () => {
    searchSuggestTimer = null;
    try {
      const list = await window.api.invoke('search-suggestions', { query: q, engine: eng });
      const cleanList = Array.isArray(list) ? list.filter(s => typeof s === 'string' && s.trim()) : [];
      setCachedSearchSuggestions(q, eng, cleanList);
      if (mySeq === searchSuggestSeq) onReady(cleanList);
    } catch {}
  }, 110);
}
const COMMAND_BAR_ACTIONS = [
  { type: 'action', title: 'Nouvel onglet épinglé', action: 'new-pinned' },
  { type: 'action', title: 'Nouvel onglet privé (Ctrl+Maj+N)', action: 'new-private' },
  { type: 'action', title: 'Nouvelle fenêtre (Ctrl+N)', action: 'new-window' },
  { type: 'action', title: 'Mode lecture', action: 'reader-mode' },
  { type: 'action', title: 'Traduire cette page', action: 'translate-page' },
  { type: 'action', title: 'Imprimer la page (Ctrl+P)', action: 'print-page' },
  { type: 'action', title: 'Remplir mes coordonnées', action: 'autofill-profile' },
  { type: 'action', title: 'Exporter une sauvegarde Aero', action: 'export-backup' },
  { type: 'action', title: 'Ouvrir un fichier local… (Ctrl+O)', action: 'open-local-file' },
  { type: 'action', title: 'Nouveau dossier épinglé', action: 'new-folder' },
  { type: 'action', title: 'Nouvelle Note Aero', action: 'new-note' },
  { type: 'action', title: 'Nouvel Easel (Tableau blanc)', action: 'new-easel' },
  { type: 'action', title: 'Capturer une zone (Ctrl+Maj+S)', action: 'capture' },
  { type: 'action', title: 'Capturer toute la page (PNG)', action: 'capture-full-page' },
  { type: 'action', title: 'Partager par QR Code', action: 'share-qr' },
  { type: 'action', title: 'Ouvrir Aero IA (Ctrl+Maj+A)', action: 'open-ai' },
  { type: 'action', title: 'Résumer cette page avec Aero IA', action: 'ai-summarize' },
  { type: 'action', title: 'Configurer Aero IA (Clé API)', action: 'ai-settings' },
  { type: 'action', title: 'Gestionnaire de mots de passe', action: 'passwords' },
  { type: 'action', title: 'Personnaliser ce site (Aero Boost)', action: 'boost' },
  { type: 'action', title: 'Ranger les onglets (Tidy Tabs)', action: 'tidy-tabs' },
  { type: 'action', title: 'Ouvrir Little Aero (Ctrl+Alt+N)', action: 'little-arc' },
  { type: 'action', title: 'Restaurer l’onglet fermé (Ctrl+Maj+T)', action: 'restore-tab' },
  { type: 'action', title: 'Vider l\'historique', action: 'clear-history' },
  { type: 'action', title: 'Paramètres', action: 'settings' }
];

function syncCommandSearchChrome(rawVal) {
  const badge = document.getElementById('engine-badge');
  if (!badge) return;
  const trimmed = String(rawVal || '').trim();
  const hideEngine = Boolean(trimmed && isInputUrl(trimmed));
  badge.classList.toggle('hidden', hideEngine);
}

function openCommandBar(editAddress = false) {
  const ov = document.getElementById('command-bar-overlay');
  const inp = document.getElementById('command-input');
  if (!ov || !inp) return;
  editingAddress = editAddress === true;
  const current = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  const initialValue = editingAddress && current ? (current.url || '') : '';
  inp.value = initialValue;
  ov.classList.add('show');
  inp.focus({ preventScroll: true });
  try { inp.setSelectionRange(0, inp.value.length, 'backward'); } catch { inp.select(); }
  inp.scrollLeft = 0;
  requestAnimationFrame(() => {
    if (document.activeElement === inp && inp.selectionStart === 0 && inp.selectionEnd === inp.value.length) {
      inp.scrollLeft = 0;
    }
  });
  const badge = document.getElementById('engine-badge');
  if (badge) {
    renderEngineBadge(badge, state.settings.searchEngine || 'google');
  }
  const trimmed = initialValue.trim();
  syncCommandSearchChrome(trimmed);
  if (typeof preconnectSearchEngine === 'function') preconnectSearchEngine();
  renderSuggestions(trimmed);
}

function closeCommandBar() {
  const ov = document.getElementById('command-bar-overlay');
  if (ov) ov.classList.remove('show');
  editingAddress = false;
}

function handleCommandBarInput(e) {
  const q = e.target.value.trim();
  syncCommandSearchChrome(q);
  renderSuggestions(q);
}

function renderSuggestions(q, liveSuggestions = null) {
  const container = document.getElementById('command-results');
  if (!container) return;
  const prevSelected = selectedIndex;
  selectedIndex = 0;
  filteredItems = [];

  if (!q) {
    for (let i = 0; i < state.tabs.length && filteredItems.length < MAX_CMD_RESULTS; i++) {
      const t = state.tabs[i];
      filteredItems.push({ type: 'tab', title: t.title, url: t.url, tabId: t.id, space: t.space, tabObj: t });
    }
    for (let i = 0; i < COMMAND_BAR_ACTIONS.length && filteredItems.length < MAX_CMD_RESULTS; i++) {
      filteredItems.push(COMMAND_BAR_ACTIONS[i]);
    }
    for (let i = 0; i < state.history.length && filteredItems.length < MAX_CMD_RESULTS; i++) {
      const h = state.history[i];
      filteredItems.push({ type: 'history', title: h.title, url: h.url, favicon: h.favicon || null });
    }
  } else {
    const needle = q.toLowerCase();
    const matches = s => typeof s === 'string' && s.toLowerCase().includes(needle);
    const se = state.settings.searchEngine || 'google';
    const seName = ENGINE_LABELS[se] || se;
    let seUrl = 'https://www.google.com/search?q=';
    if (se === 'duckduckgo') seUrl = 'https://duckduckgo.com/?q=';
    else if (se === 'bing') seUrl = 'https://www.bing.com/search?q=';
    else if (se === 'qwant') seUrl = 'https://www.qwant.com/?q=';

    const current = editingAddress ? state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]) : null;

    const aeroMatches = (typeof matchAerologieApps === 'function')
      ? matchAerologieApps(q).map(app => ({
          type: 'aerologie',
          appId: app.id,
          title: `${app.name} (${app.addressLabel})`,
          url: app.url,
          iconSvg: app.iconSvg
        }))
      : [];

    for (const item of aeroMatches) {
      if (filteredItems.length >= MAX_CMD_RESULTS) break;
      filteredItems.push(item);
    }

    const currentTabObj = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
    const canSuggestLive = q.length >= 2 &&
      !isInputUrl(q) &&
      !/^aero[.:]/i.test(q) &&
      state.settings.searchSuggestionsEnabled !== false &&
      !currentTabObj?.private;

    let formattedUrl = '';
    if (isInputUrl(q)) {
      formattedUrl = formatUrl(q);
      const isFile = formattedUrl.startsWith('file://');
      const isAeroExact = typeof resolveAerologieAddress === 'function' && Boolean(resolveAerologieAddress(q));
      if (!isAeroExact && filteredItems.length < MAX_CMD_RESULTS) {
        filteredItems.push({
          type: isFile ? 'file' : 'url',
          title: isFile ? `Ouvrir le fichier "${q}"` : (current ? `Aller à "${q}"` : `Ouvrir le lien "${q}"`),
          url: formattedUrl,
          query: q
        });
      }
    } else {
      if (filteredItems.length < MAX_CMD_RESULTS) {
        filteredItems.push({ type: se, title: `Rechercher "${q}" sur ${seName}`, url: seUrl + encodeURIComponent(q), query: q });
      }
      if (filteredItems.length < MAX_CMD_RESULTS && typeof isAiUnlocked === 'function' && isAiUnlocked()) {
        filteredItems.push({ type: 'ai', title: `Demander à Aero IA : « ${q} »`, query: q });
      }
      if (canSuggestLive) {
        const activeLive = liveSuggestions !== null ? liveSuggestions : getCachedSearchSuggestions(q, se);
        if (Array.isArray(activeLive) && activeLive.length) {
          for (let i = 0; i < Math.min(4, activeLive.length) && filteredItems.length < MAX_CMD_RESULTS; i++) {
            const sText = activeLive[i];
            filteredItems.push({
              type: 'suggest',
              title: sText,
              url: seUrl + encodeURIComponent(sText),
              query: sText
            });
          }
        } else if (liveSuggestions === null) {
          requestLiveSearchSuggestions(q, se, list => {
            const ov = document.getElementById('command-bar-overlay');
            const inp = document.getElementById('command-input');
            if (!ov?.classList.contains('show') || !inp || inp.value.trim() !== q) return;
            renderSuggestions(q, list);
          });
        }
      }
    }

    const openUrls = new Set();
    for (let i = 0; i < state.tabs.length; i++) {
      const t = state.tabs[i];
      if (t.url) openUrls.add(t.url);
      if (filteredItems.length >= MAX_CMD_RESULTS) continue;
      if (formattedUrl && current && t.id === current.id && t.url === formattedUrl) continue;
      if (matches(t.title) || matches(t.url)) {
        filteredItems.push({ type: 'tab', title: t.title, url: t.url, tabId: t.id, space: t.space, tabObj: t });
      }
    }
    for (let i = 0; i < COMMAND_BAR_ACTIONS.length && filteredItems.length < MAX_CMD_RESULTS; i++) {
      const a = COMMAND_BAR_ACTIONS[i];
      if (matches(a.title)) filteredItems.push(a);
    }
    for (let i = 0; i < state.history.length && filteredItems.length < MAX_CMD_RESULTS; i++) {
      const h = state.history[i];
      if (!openUrls.has(h.url) && (matches(h.title) || matches(h.url))) {
        filteredItems.push({ type: 'history', title: h.title, url: h.url, favicon: h.favicon || null });
      }
    }
  }

  if (liveSuggestions !== null && prevSelected > 0 && prevSelected < filteredItems.length) {
    selectedIndex = prevSelected;
  }

  // Resolve favicons ONLY for the ≤ 9 visible results
  const frag = document.createDocumentFragment();
  filteredItems.forEach((item, i) => {
    if (item.type === 'tab' && item.tabObj) {
      item.icon = typeof getCachedFaviconForUrl === 'function'
        ? getCachedFaviconForUrl(item.url, item.tabObj.favicon)
        : item.tabObj.favicon;
    } else if (item.type === 'history') {
      item.icon = typeof getCachedFaviconForUrl === 'function'
        ? getCachedFaviconForUrl(item.url, item.favicon)
        : (item.favicon || null);
    }

    const el = document.createElement('div');
    el.className = `result-item ${i === selectedIndex ? 'selected' : ''}`;

    const icon = document.createElement('div');
    icon.className = 'result-icon';
    if (item.type === 'aerologie' && item.iconSvg) {
      icon.innerHTML = item.iconSvg;
    } else if (item.type === 'tab') {
      if (item.tabObj?.private) {
        icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
      } else if (item.tabObj && isNewTabUrl(item.tabObj.url)) {
        icon.innerHTML = defaultFavSVG(item.tabObj);
      } else if (typeof renderSiteFaviconInto === 'function' && item.url && !item.url.startsWith('file://')) {
        renderSiteFaviconInto(icon, item.url, { favicon: item.icon, fallbackHtml: defaultFavSVG(item.tabObj) });
      } else if (item.url?.startsWith('file://')) {
        icon.innerHTML = getSuggestionSVG('file');
      } else {
        icon.innerHTML = defaultFavSVG(item.tabObj);
      }
    } else if (item.type === 'history') {
      if (item.url?.startsWith('file://')) {
        icon.innerHTML = getSuggestionSVG('file');
      } else if (typeof renderSiteFaviconInto === 'function') {
        renderSiteFaviconInto(icon, item.url, { favicon: item.icon, fallbackHtml: getSuggestionSVG('history') });
      } else if (item.icon) {
        const image = new Image();
        image.src = item.icon;
        image.onerror = () => { icon.innerHTML = getSuggestionSVG('history'); };
        icon.append(image);
      } else {
        icon.innerHTML = getSuggestionSVG('history');
      }
    } else if (item.icon) {
      const image = new Image();
      image.src = item.icon;
      image.onerror = () => { icon.innerHTML = getSuggestionSVG(item.type); };
      icon.append(image);
    } else {
      icon.innerHTML = getSuggestionSVG(item.type);
    }
    el.appendChild(icon);

    const text = document.createElement('div');
    text.className = 'result-text';
    text.textContent = item.title;
    el.appendChild(text);

    const badge = document.createElement('div');
    badge.className = 'result-type';
    badge.textContent = item.type === 'tab' ? (SPACES[item.space]?.name || '') : ({history: 'Historique', action: 'Commande', url: 'Lien', file: 'Fichier', ai: 'Aero IA', aerologie: 'Aérologie', suggest: 'Suggestion'}[item.type] || item.type);
    el.appendChild(badge);

    el.addEventListener('click', () => execSuggestion(item));
    frag.appendChild(el);
  });
  container.replaceChildren(frag);

  if (cmdPreconnectTimer) { clearTimeout(cmdPreconnectTimer); cmdPreconnectTimer = null; }
  const topItem = filteredItems[0];
  if (topItem && typeof topItem.url === 'string' && /^https?:\/\//i.test(topItem.url) &&
      ['url', 'history', 'google', 'duckduckgo', 'bing', 'qwant'].includes(topItem.type)) {
    const preUrl = topItem.url;
    cmdPreconnectTimer = setTimeout(() => {
      cmdPreconnectTimer = null;
      if (typeof preconnectUrl === 'function') preconnectUrl(preUrl);
    }, 140);
  }
}

function handleCommandBarKeydown(e) {
  const items = document.querySelectorAll('.result-item');
  if (e.key === 'ArrowDown') { e.preventDefault(); if (!items.length) return; items[selectedIndex].classList.remove('selected'); selectedIndex = (selectedIndex + 1) % items.length; items[selectedIndex].classList.add('selected'); items[selectedIndex].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; items[selectedIndex].classList.remove('selected'); selectedIndex = (selectedIndex - 1 + items.length) % items.length; items[selectedIndex].classList.add('selected'); items[selectedIndex].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') {
    e.preventDefault();
    if (filteredItems[selectedIndex]) execSuggestion(filteredItems[selectedIndex]);
    else {
      const v = e.target.value.trim();
      if (v) {
        const panel = getFocusedPanel();
        const currentId = state.activeTabId[panel];
        const currentTab = currentId ? state.tabs.find(t => t.id === currentId) : null;
        if (!isInputUrl(v) && !currentTab?.private && typeof recordSearchQuery === 'function') {
          recordSearchQuery(v, false);
        }
        if (editingAddress && currentId) {
          navigateTab(currentId, v, panel);
        } else {
          const t = createNewTab(v, false, state.activeSpace);
          selectTab(t.id);
        }
        closeCommandBar();
      }
    }
  }
  else if (e.key === 'Escape') {
    e.preventDefault();
    if (typeof closeModePickerPopup === 'function' && closeModePickerPopup()) return;
    closeCommandBar();
  }
}

function execSuggestion(item) {
  const panel = getFocusedPanel();
  const currentId = state.activeTabId[panel];
  if (item.type === 'aerologie' && item.appId && typeof openAerologieApp === 'function') {
    closeCommandBar();
    openAerologieApp(item.appId, { newTab: !editingAddress });
    return;
  }
  if (item.type === 'ai' && item.query) {
    closeCommandBar();
    if (typeof openAiSidebar === 'function') openAiSidebar({ focusInput: false });
    if (typeof sendAiChatMessage === 'function') sendAiChatMessage({ prompt: item.query, mode: 'chat' });
    return;
  }
  if (item.type === 'tab') {
    if (!state.tabs.find(t => t.id === item.tabId)?.favorite && item.space !== state.activeSpace) switchSpace(item.space);
    selectTab(item.tabId);
  } else if (item.type === 'action') {
    closeCommandBar();
    if (item.action === 'new-pinned') { const t = createNewTab('https://www.google.com', true, state.activeSpace, 'Google', false); selectTab(t.id); }
    else if (item.action === 'new-private') { const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true }); selectTab(t.id); }
    else if (item.action === 'new-window') { window.api.send('open-new-window', {}); }
    else if (item.action === 'reader-mode') { if (typeof openReaderMode === 'function') openReaderMode(); }
    else if (item.action === 'translate-page') { if (typeof translateCurrentPage === 'function') translateCurrentPage(); }
    else if (item.action === 'print-page') { if (typeof printActiveGuestPage === 'function') printActiveGuestPage(); }
    else if (item.action === 'autofill-profile') { if (typeof fillActivePageAutofill === 'function') fillActivePageAutofill(); }
    else if (item.action === 'export-backup') { if (typeof exportAeroFullBackup === 'function') exportAeroFullBackup(); }
    else if (item.action === 'open-local-file') { if (typeof openLocalFileDialog === 'function') openLocalFileDialog(); }
    else if (item.action === 'new-folder') { const f = createFolder('Nouveau dossier', state.activeSpace); openRenameModal('folder', f.id, f.name); }
    else if (item.action === 'new-note') { createStudioItem('note'); openStudio('note'); }
    else if (item.action === 'new-easel') { createStudioItem('easel'); openStudio('easel'); }
    else if (item.action === 'capture') { startRegionCapture(); }
    else if (item.action === 'capture-full-page') { if (typeof captureFullActivePage === 'function') captureFullActivePage(); }
    else if (item.action === 'share-qr') { if (typeof openQrModalForActiveTab === 'function') openQrModalForActiveTab(); }
    else if (item.action === 'open-ai') { if (typeof openAiSidebar === 'function') openAiSidebar(); }
    else if (item.action === 'ai-summarize') { if (typeof runAiActionOnPage === 'function') runAiActionOnPage('summarize'); }
    else if (item.action === 'ai-settings') { if (typeof openSettingsModal === 'function') openSettingsModal('ai'); }
    else if (item.action === 'passwords') { if (typeof openPasswordsModal === 'function') openPasswordsModal(); }
    else if (item.action === 'boost') { openBoostPanel(); }
    else if (item.action === 'tidy-tabs') { tidyOpenTabs(); }
    else if (item.action === 'little-arc') { window.api.send('open-little-arc'); }
    else if (item.action === 'restore-tab') { restoreClosedTab(); }
    else if (item.action === 'clear-history') {
      showAeroConfirm({
        title: 'Effacer l’historique ?',
        message: 'Tout votre historique de navigation et de recherche sera supprimé.',
        confirmLabel: 'Effacer',
        danger: true
      }).then(ok => {
        if (!ok) return;
        state.history = [];
        saveHistory();
        if (typeof clearSearchHistory === 'function') clearSearchHistory();
        showToast('Historique effacé');
      });
    }
    else if (item.action === 'settings') { if (typeof openSettingsModal === 'function') openSettingsModal(); else { document.getElementById('settings-modal').classList.add('show'); renderExtensionsList(); } }
    return;
  } else if (editingAddress && currentId) {
    const currentTab = state.tabs.find(t => t.id === currentId);
    if (item.query && item.type !== 'url' && item.type !== 'file' && !currentTab?.private && typeof recordSearchQuery === 'function') {
      recordSearchQuery(item.query, false);
    }
    navigateTab(currentId, item.url, panel);
  } else {
    if (item.query && item.type !== 'url' && item.type !== 'file' && typeof recordSearchQuery === 'function') {
      recordSearchQuery(item.query, false);
    }
    const t = createNewTab(item.url, false, state.activeSpace, item.query || item.title);
    selectTab(t.id);
  }
  closeCommandBar();
}

function getSuggestionSVG(type) {
  if (type === 'ai') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"/><path d="M5 17l.6 1.4L7 19l-1.4.6L5 21l-.6-1.4L3 19l1.4-.6L5 17z"/></svg>';
  if (type === 'google' || type === 'duckduckgo' || type === 'bing' || type === 'qwant' || type === 'suggest') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  if (type === 'history') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  if (type === 'file') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  if (type === 'url') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 5.18 15 1.65 1.65 0 0 0 4.6 14H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 9 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
}

function getSearchEngineLogoSVG(engine, size = 16) {
  const s = Math.max(12, Math.min(24, Number(size) || 16));
  if (engine === 'google') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29A7.12 7.12 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.92.46 3.74 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>`;
  }
  if (engine === 'duckduckgo') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#DE5833"/><path fill="#fff" d="M12.3 5.2c-2.5 0-4.2 1.7-4.2 4.1 0 1.2.4 2.2 1 3l.3 6.2c0 .6.5 1 1.1 1h4.1c.6 0 1-.4 1-1v-4.2c.6-.7 1.2-1.8 1.2-3.1 0-3.4-1.8-6-4.5-6z"/><ellipse cx="10.9" cy="9.2" rx=".75" ry=".9" fill="#2A3B4C"/><ellipse cx="13.8" cy="9.2" rx=".75" ry=".9" fill="#2A3B4C"/><path fill="#F5B841" d="M12.2 11.1c-1.1 0-2 .4-2 .9 0 .5 1 .9 2.3.9 1.6 0 3.2-.4 3.4-.9.1-.5-1.1-.8-2.3-.8-.5 0-.9-.1-1.4-.1z"/><path fill="#65BC46" d="M9.7 15.3l2.3 1.1 2.3-1.1-.5 2.4-1.8-.9-1.8.9z"/></svg>`;
  }
  if (engine === 'bing') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="aero-bing-g1" x1="4" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#30C5E8"/><stop offset="100%" stop-color="#0D6ECA"/></linearGradient></defs><path fill="url(#aero-bing-g1)" d="M5.5 2.5l4.2 1.5v13.2l6-3.5-2.9-1.4-1.8-4.5 9 3.2v4.6l-10.3 6-4.2-2.4V2.5z"/></svg>`;
  }
  if (engine === 'qwant') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="aero-qwant-g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FF5570"/><stop offset="48%" stop-color="#FFB940"/><stop offset="100%" stop-color="#5C62FF"/></linearGradient></defs><circle cx="11.5" cy="11.2" r="7.2" fill="none" stroke="url(#aero-qwant-g)" stroke-width="3.6"/><path d="M16.2 16l4.1 4.1" stroke="#45C4F9" stroke-width="3.4" stroke-linecap="round"/></svg>`;
  }
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
}

function renderEngineBadge(el, engine, { compact = false } = {}) {
  if (!el) return;
  const labelText = ENGINE_LABELS[engine] || engine;
  if (compact) {
    el.innerHTML = `${getSearchEngineLogoSVG(engine, 16)}<svg class="ntp-engine-caret" width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="2.5 4.5 6 8 9.5 4.5"/></svg>`;
    el.title = `Moteur : ${labelText}`;
    el.setAttribute('aria-label', `Changer de moteur de recherche (${labelText})`);
    return;
  }
  el.innerHTML = `${getSearchEngineLogoSVG(engine, 14)}<span></span>`;
  el.querySelector('span').textContent = labelText;
}

function openEnginePicker(anchorEl = null) {
  if (typeof openModePickerPopup !== 'function') return;
  const current = state.settings.searchEngine || 'google';
  openModePickerPopup({
    title: 'Moteur de recherche',
    anchorEl,
    currentValue: current,
    items: [
      { value: 'google', label: 'Google', iconSvg: getSearchEngineLogoSVG('google', 16) },
      { value: 'duckduckgo', label: 'DuckDuckGo', iconSvg: getSearchEngineLogoSVG('duckduckgo', 16) },
      { value: 'bing', label: 'Bing', iconSvg: getSearchEngineLogoSVG('bing', 16) },
      { value: 'qwant', label: 'Qwant', iconSvg: getSearchEngineLogoSVG('qwant', 16) }
    ],
    onSelect: engine => {
      state.settings.searchEngine = engine;
      const seSelect = document.getElementById('setting-search-engine');
      if (seSelect) seSelect.value = engine;
      if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
      saveSettings();
      const badge = document.getElementById('engine-badge');
      if (badge) renderEngineBadge(badge, engine);
      if (typeof syncNewTabEngineLabel === 'function') syncNewTabEngineLabel();
      const ntpInp = document.getElementById('ntp-input');
      if (typeof ntpState !== 'undefined' && ntpState.historyOpen && ntpInp) {
        renderNtpHistory(ntpInp.value);
      }
      const inp = document.getElementById('command-input');
      if (inp) {
        renderSuggestions(inp.value.trim());
        inp.focus();
      }
      showToast(`Moteur de recherche : ${ENGINE_LABELS[engine] || engine}`);
    }
  });
}
