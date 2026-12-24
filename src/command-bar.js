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

function openCommandBar(editAddress = false) {
  const ov = document.getElementById('command-bar-overlay');
  const inp = document.getElementById('command-input');
  if (!ov || !inp) return;
  editingAddress = editAddress === true;
  const current = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  inp.value = editingAddress && current ? current.url : '';
  ov.classList.add('show');
  inp.focus();
  inp.select();
  const badge = document.getElementById('engine-badge');
  if (badge) {
    const se = state.settings.searchEngine || 'google';
    badge.innerText = ENGINE_LABELS[se] || se;
  }
  renderSuggestions(inp.value);
}

function closeCommandBar() {
  const ov = document.getElementById('command-bar-overlay');
  if (ov) ov.classList.remove('show');
  editingAddress = false;
}

function handleCommandBarInput(e) { renderSuggestions(e.target.value.trim()); }

function renderSuggestions(q) {
  const container = document.getElementById('command-results');
  if (!container) return;
  container.innerHTML = '';
  selectedIndex = 0;
  filteredItems = [];

  const tabs = state.tabs.map(t => ({ type: 'tab', title: t.title, url: t.url, tabId: t.id, space: t.space, icon: t.favicon }));
  const hist = state.history.map(h => ({ type: 'history', title: h.title, url: h.url, icon: null }));
  const actions = [
    { type: 'action', title: 'Nouvel onglet épinglé', action: 'new-pinned' },
    { type: 'action', title: 'Nouvel onglet privé (Ctrl+Maj+N)', action: 'new-private' },
    { type: 'action', title: 'Nouveau dossier épinglé', action: 'new-folder' },
    { type: 'action', title: 'Nouvelle Note Aero', action: 'new-note' },
    { type: 'action', title: 'Nouvel Easel (Tableau blanc)', action: 'new-easel' },
    { type: 'action', title: 'Capturer une zone (Ctrl+Maj+S)', action: 'capture' },
    { type: 'action', title: 'Personnaliser ce site (Aero Boost)', action: 'boost' },
    { type: 'action', title: 'Ranger les onglets (Tidy Tabs)', action: 'tidy-tabs' },
    { type: 'action', title: 'Ouvrir Little Aero (Ctrl+Alt+N)', action: 'little-arc' },
    { type: 'action', title: 'Restaurer l’onglet fermé (Ctrl+Maj+T)', action: 'restore-tab' },
    { type: 'action', title: 'Vider l\'historique', action: 'clear-history' },
    { type: 'action', title: 'Paramètres', action: 'settings' }
  ];

  if (!q) {
    filteredItems = [...tabs, ...actions, ...hist].slice(0, 9);
  } else {
    const needle = q.toLowerCase();
    const m = s => s.toLowerCase().includes(needle);
    const openUrls = new Set(tabs.map(t => t.url));
    const mt = tabs.filter(t => m(t.title) || m(t.url));
    const ma = actions.filter(a => m(a.title));
    const mh = hist.filter(h => (m(h.title) || m(h.url)) && !openUrls.has(h.url));

    const se = state.settings.searchEngine || 'google';
    const seName = ENGINE_LABELS[se] || se;
    let seUrl = 'https://www.google.com/search?q=';
    if (se === 'duckduckgo') seUrl = 'https://duckduckgo.com/?q=';
    else if (se === 'bing') seUrl = 'https://www.bing.com/search?q=';
    else if (se === 'qwant') seUrl = 'https://www.qwant.com/?q=';

    const current = editingAddress ? state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]) : null;

    if (isInputUrl(q)) {
      const formatted = formatUrl(q);
      const matchingTabs = current ? mt.filter(t => !(t.tabId === current.id && t.url === formatted)) : mt;
      filteredItems = [
        { type: 'url', title: current ? `Aller à "${q}"` : `Ouvrir le lien "${q}"`, url: formatted, query: q },
        ...matchingTabs,
        ...ma,
        ...mh
      ];
    } else {
      filteredItems = [
        { type: se, title: `Rechercher "${q}" sur ${seName}`, url: seUrl + encodeURIComponent(q), query: q },
        ...mt,
        ...ma,
        ...mh
      ];
    }
  }

  filteredItems.forEach((item, i) => {
    const el = document.createElement('div');
    el.className = `result-item ${i === selectedIndex ? 'selected' : ''}`;

    const icon = document.createElement('div');
    icon.className = 'result-icon';
    if (item.icon) {
      const image = new Image();
      image.src = item.icon;
      image.onerror = () => { icon.innerHTML = getSuggestionSVG(item.type); };
      icon.append(image);
    }
    else icon.innerHTML = getSuggestionSVG(item.type);
    el.appendChild(icon);

    const text = document.createElement('div');
    text.className = 'result-text';
    text.innerText = item.title;
    el.appendChild(text);

    const badge = document.createElement('div');
    badge.className = 'result-type';
    badge.innerText = item.type === 'tab' ? SPACES[item.space]?.name : ({history: 'Historique', action: 'Commande', url: 'Lien'}[item.type] || item.type);
    el.appendChild(badge);

    el.addEventListener('click', () => execSuggestion(item));
    container.appendChild(el);
  });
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
        if (editingAddress && currentId) {
          navigateTab(currentId, v, panel);
        } else {
          const t = createNewTab(v, false, state.activeSpace);
          selectTab(t.id, panel);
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
  if (item.type === 'tab') {
    if (!state.tabs.find(t => t.id === item.tabId)?.favorite && item.space !== state.activeSpace) switchSpace(item.space);
    selectTab(item.tabId, getFocusedPanel());
  } else if (item.type === 'action') {
    closeCommandBar();
    if (item.action === 'new-pinned') { const t = createNewTab('https://www.google.com', true, state.activeSpace, 'Google', false); selectTab(t.id, panel); }
    else if (item.action === 'new-private') { const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true }); selectTab(t.id, panel); }
    else if (item.action === 'new-folder') { const f = createFolder('Nouveau dossier', state.activeSpace); openRenameModal('folder', f.id, f.name); }
    else if (item.action === 'new-note') { createStudioItem('note'); openStudio('note'); }
    else if (item.action === 'new-easel') { createStudioItem('easel'); openStudio('easel'); }
    else if (item.action === 'capture') { startRegionCapture(); }
    else if (item.action === 'boost') { openBoostPanel(); }
    else if (item.action === 'tidy-tabs') { tidyOpenTabs(); }
    else if (item.action === 'little-arc') { window.api.send('open-little-arc'); }
    else if (item.action === 'restore-tab') { restoreClosedTab(); }
    else if (item.action === 'clear-history' && confirm('Effacer tout l’historique ?')) { state.history = []; saveHistory(); }
    else if (item.action === 'settings') { if (typeof openSettingsModal === 'function') openSettingsModal(); else { document.getElementById('settings-modal').classList.add('show'); renderExtensionsList(); } }
    return;
  } else if (editingAddress && currentId) {
    navigateTab(currentId, item.url, panel);
  } else {
    const t = createNewTab(item.url, false, state.activeSpace, item.query || item.title);
    selectTab(t.id, panel);
  }
  closeCommandBar();
}

function getSuggestionSVG(type) {
  if (type === 'google' || type === 'duckduckgo' || type === 'bing' || type === 'qwant') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  if (type === 'history') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  if (type === 'url') return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 5.18 15 1.65 1.65 0 0 0 4.6 14H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 9 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
}

function openEnginePicker(anchorEl = null) {
  if (typeof openModePickerPopup !== 'function') return;
  const current = state.settings.searchEngine || 'google';
  openModePickerPopup({
    title: 'Moteur de recherche',
    anchorEl,
    currentValue: current,
    items: [
      { value: 'google', label: 'Google', desc: 'Résultats web complets' },
      { value: 'duckduckgo', label: 'DuckDuckGo', desc: 'Respectueux de la vie privée' },
      { value: 'bing', label: 'Bing', desc: 'Moteur Microsoft' },
      { value: 'qwant', label: 'Qwant', desc: 'Moteur européen privé' }
    ],
    onSelect: engine => {
      state.settings.searchEngine = engine;
      const seSelect = document.getElementById('setting-search-engine');
      if (seSelect) seSelect.value = engine;
      if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
      saveSettings();
      const badge = document.getElementById('engine-badge');
      if (badge) badge.textContent = ENGINE_LABELS[engine] || engine;
      const inp = document.getElementById('command-input');
      if (inp) {
        renderSuggestions(inp.value.trim());
        inp.focus();
      }
      showToast(`Moteur de recherche : ${ENGINE_LABELS[engine] || engine}`);
    }
  });
}
