// =============================================
// AERO BROWSER — Global Event Listeners Bindings
// =============================================

async function renderExtensionsList() {
  const container = document.getElementById('extensions-list');
  if (!container) return;
  const exts = await window.api.invoke('list-extensions').catch(() => []);
  container.innerHTML = '';
  if (!exts || !exts.length) {
    const empty = document.createElement('div');
    empty.className = 'extensions-empty';
    empty.textContent = 'Aucune extension installée pour le moment.';
    container.appendChild(empty);
    return;
  }
  exts.forEach(ext => {
    const row = document.createElement('div');
    row.className = 'extension-item';
    const meta = document.createElement('div');
    meta.className = 'extension-meta';
    const label = document.createElement('span');
    label.className = 'extension-name';
    label.textContent = ext.name;
    const ver = document.createElement('span');
    ver.className = 'extension-version';
    ver.textContent = `v${ext.version}`;
    meta.appendChild(label);
    meta.appendChild(ver);
    const btn = document.createElement('button');
    btn.className = 'prefs-btn prefs-btn-sm';
    btn.textContent = 'Retirer';
    btn.addEventListener('click', async () => {
      await window.api.invoke('remove-extension', ext.id).catch(() => {});
      state.settings.extensions = (state.settings.extensions || []).filter(p => p !== ext.path);
      saveSettings();
      renderExtensionsList();
    });
    row.appendChild(meta);
    row.appendChild(btn);
    container.appendChild(row);
  });
}

function initEventListeners() {
  // Window controls
  document.getElementById('btn-close').addEventListener('click', () => { flushSaves(); window.api.send('close-window'); });
  document.getElementById('btn-maximize').addEventListener('click', () => window.api.send('maximize-window'));
  document.getElementById('btn-minimize').addEventListener('click', () => window.api.send('minimize-window'));

  // Navigation
  document.getElementById('back-btn').addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.goBack(); });
  document.getElementById('forward-btn').addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.goForward(); });
  document.getElementById('reload-btn').addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.reload(); });

  // Sidebar
  document.getElementById('collapse-sidebar-btn').addEventListener('click', toggleSidebar);
  document.getElementById('expand-sidebar-btn').addEventListener('click', toggleSidebar);

  // Omnibox, Zoom Badge & New Tab
  document.getElementById('omnibox').addEventListener('click', e => {
    if (e.target.closest('#omnibox-boost-btn') || e.target.closest('#omnibox-zoom-badge')) return;
    openCommandBar(true);
  });
  document.getElementById('omnibox-zoom-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    adjustZoom('zoom-reset');
  });
  document.getElementById('new-tab-btn').addEventListener('click', () => openCommandBar(false));

  // Split View panels & toolbar
  document.getElementById('split-toggle-btn').addEventListener('click', toggleSplitView);
  document.getElementById('split-orientation-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof openSplitModePopup === 'function') openSplitModePopup(e.currentTarget);
  });
  document.getElementById('space-profile-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof openSpaceProfileModal === 'function') openSpaceProfileModal(state.activeSpace, { anchorEl: e.currentTarget });
  });
  document.getElementById('split-add-pane-btn')?.addEventListener('click', addSplitPane);
  for (const side of PANES) {
    document.getElementById(`${side}-panel-close`)?.addEventListener('click', () => closePanel(side));
    document.getElementById(`${side}-panel`)?.addEventListener('pointerdown', e => {
      if (state.splitActive && !e.target.closest('.panel-close-btn')) setFocusedPanel(side);
    }, true);
  }
  setupSplitResizer();

  // Feature modules init
  setupFindBar();
  setupPeek();
  setupSidebarAudioPlayer();
  setupBoostPanel();
  setupStudioAndCapture();
  setupArcMax();

  // Settings modal
  const modal = document.getElementById('settings-modal');
  document.getElementById('settings-btn').addEventListener('click', () => {
    if (typeof openSettingsModal === 'function') openSettingsModal();
    else { modal.classList.add('show'); renderExtensionsList(); }
  });
  document.getElementById('close-settings-btn').addEventListener('click', () => modal.classList.remove('show'));
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('show'); });
  if (typeof setupSettingsUI === 'function') setupSettingsUI();

  // Settings inputs
  document.getElementById('setting-sidebar-color').addEventListener('input', e => {
    const nextBg = e.target.value;
    const space = SPACES[state.activeSpace];
    if (space) {
      space.bgColor = nextBg;
      saveSpaces();
      const rowBgInput = document.querySelector(`.settings-space-row.is-current .space-bg-dot-input`);
      if (rowBgInput && rowBgInput.value.toLowerCase() !== nextBg.toLowerCase()) {
        rowBgInput.value = nextBg;
      }
    }
    state.settings.sidebarColor = nextBg;
    applySidebarTheme(nextBg);
    saveSettings();
  });
  const limit = document.getElementById('setting-live-limit');
  limit.value = state.settings.liveTabLimit;
  limit.disabled = !state.settings.tabSuspendEnabled;
  limit.addEventListener('change', () => {
    state.settings.liveTabLimit = Number(limit.value);
    saveSettings();
  });
  document.getElementById('setting-tab-suspend').addEventListener('change', e => {
    limit.disabled = !e.target.checked;
    state.settings.tabSuspendEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-suspend-time').addEventListener('change', e => {
    state.settings.suspendTimeMinutes = parseInt(e.target.value); saveSettings();
  });
  document.getElementById('setting-archive-toggle').addEventListener('change', e => {
    state.settings.archiveEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-archive-time').addEventListener('change', e => {
    const val = parseInt(e.target.value, 10);
    state.settings.archiveTimeHours = Number.isNaN(val) ? 0 : val;
    saveSettings();
  });

  // Arc & Arc Max Settings
  document.getElementById('setting-peek-enabled')?.addEventListener('change', e => {
    state.settings.peekEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-auto-pip')?.addEventListener('change', e => {
    state.settings.autoPipEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-tidy-downloads')?.addEventListener('change', e => {
    state.settings.tidyDownloadsEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-5s-preview')?.addEventListener('change', e => {
    state.settings.fiveSecPreviewEnabled = e.target.checked; saveSettings();
  });
  document.getElementById('setting-ai-endpoint')?.addEventListener('change', e => {
    const val = e.target.value.trim();
    state.settings.aiEndpoint = (!val || isInputUrl(val)) ? (val ? formatUrl(val) : '') : '';
    e.target.value = state.settings.aiEndpoint;
    saveSettings();
  });
  document.getElementById('setting-ai-model')?.addEventListener('change', e => {
    state.settings.aiModel = e.target.value.trim(); saveSettings();
  });
  document.getElementById('setting-ai-key')?.addEventListener('change', e => {
    state.settings.aiApiKey = e.target.value.trim(); saveSettings();
  });
  document.getElementById('setting-auto-update')?.addEventListener('change', e => {
    state.settings.autoUpdateEnabled = e.target.checked;
    saveSettings();
  });
  document.getElementById('setting-update-repo')?.addEventListener('change', e => {
    let val = e.target.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
    if (val && !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(val)) {
      showToast('Format attendu : owner/repo');
      e.target.value = state.settings.updateRepo || '';
      return;
    }
    state.settings.updateRepo = val;
    e.target.value = val;
    if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
    saveSettings();
  });
  document.getElementById('btn-check-updates')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-check-updates');
    if (btn) btn.disabled = true;
    try {
      const info = await window.api.invoke('check-for-updates');
      if (info && typeof applyUpdateInfoToUI === 'function') applyUpdateInfoToUI(info);
      if (info?.status === 'available') {
        const label = info.availableVersion ? `v${info.availableVersion}` : `Electron ${info.latestElectron}`;
        showToast(`Mise à jour disponible : ${label}`);
      } else if (info?.status === 'downloaded') {
        showToast(`Mise à jour v${info.availableVersion || ''} prête à installer`);
      } else if (info?.status === 'up-to-date') {
        showToast('Aero et Electron sont à jour');
      } else if (info?.status === 'error') {
        showToast(info.message || 'Serveur de mise à jour injoignable');
      }
    } catch {
      showToast('Serveur de mise à jour injoignable');
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById('btn-install-update')?.addEventListener('click', () => {
    window.api.invoke('install-update').catch(() => {});
  });
  let notifiedDownloadedVersion = null;
  window.api.receive('update-status', info => {
    if (!info) return;
    if (typeof applyUpdateInfoToUI === 'function') applyUpdateInfoToUI(info);
    if (info.status === 'downloaded' && info.availableVersion && notifiedDownloadedVersion !== info.availableVersion) {
      notifiedDownloadedVersion = info.availableVersion;
      showToast(`Aero v${info.availableVersion} téléchargée — redémarrez pour appliquer`);
    }
  });
  window.api.invoke('get-update-info').then(info => {
    if (info && typeof applyUpdateInfoToUI === 'function') applyUpdateInfoToUI(info);
  }).catch(() => {});

  document.getElementById('btn-load-extension')?.addEventListener('click', async () => {
    const res = await window.api.invoke('load-extension').catch(() => null);
    if (!res) return;
    if (res.error) return showToast(`Erreur extension : ${res.error}`);
    state.settings.extensions = [...new Set([...(state.settings.extensions || []), res.path])];
    saveSettings();
    renderExtensionsList();
    showToast(`Extension chargée : ${res.name}`);
  });

  const stBtn = document.getElementById('shield-toggle-input');
  if (stBtn) stBtn.addEventListener('change', e => {
    state.settings.adBlockerEnabled = e.target.checked;
    state.settings.adBlockerLevel = e.target.checked ? 'standard' : 'disabled';
    const lvlInput = document.getElementById('setting-adblock-level');
    if (lvlInput) lvlInput.value = state.settings.adBlockerLevel;
    updateShieldStatusUI(e.target.checked);
    saveSettings();
  });
  document.querySelectorAll('#shield-mode-pills .shield-mode-pill').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const lvlInput = document.getElementById('setting-adblock-level');
      if (!lvlInput) return;
      lvlInput.value = btn.dataset.level;
      lvlInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  document.getElementById('setting-search-engine').addEventListener('change', e => {
    state.settings.searchEngine = e.target.value;
    saveSettings();
    showToast('Moteur de recherche mis à jour');
  });

  document.getElementById('setting-sidebar-alignment').addEventListener('change', e => {
    state.settings.sidebarAlignment = e.target.value;
    document.getElementById('app-shell').classList.toggle('sidebar-right', e.target.value === 'right');
    saveSettings();
  });

  document.getElementById('setting-blur-intensity').addEventListener('change', e => {
    state.settings.blurIntensity = e.target.value;
    document.documentElement.style.setProperty('--sidebar-blur', e.target.value);
    saveSettings();
  });

  document.getElementById('setting-adblock-level').addEventListener('change', e => {
    state.settings.adBlockerLevel = e.target.value;
    state.settings.adBlockerEnabled = e.target.value !== 'disabled';
    const st = document.getElementById('shield-toggle-input');
    if (st) st.checked = state.settings.adBlockerEnabled;
    updateShieldStatusUI(state.settings.adBlockerEnabled);
    saveSettings();
    showToast(`Niveau Aero Shield : ${e.target.value.toUpperCase()}`);
  });

  document.getElementById('setting-hardware-acceleration').addEventListener('change', e => {
    state.settings.hardwareAcceleration = e.target.checked;
    saveSettings();
    showToast('Redémarrez Aero pour appliquer ce réglage.');
  });

  document.getElementById('setting-user-agent').addEventListener('change', e => {
    state.settings.userAgent = e.target.value;
    saveSettings();
    const visible = new Set(activePanes().map(p => state.activeTabId[p]).filter(Boolean));
    document.querySelectorAll('webview').forEach(wv => {
      applyUserAgentToWebview(wv);
      if (visible.has(wv.getAttribute('data-id'))) wv.reload();
    });
    showToast('Agent utilisateur mis à jour');
  });

  document.getElementById('reset-permissions').addEventListener('click', async () => {
    if (!confirm('Réinitialiser les autorisations et recharger les pages ? Les modifications non enregistrées peuvent être perdues.')) return;
    const ok = await window.api.invoke('reset-permissions').catch(() => false);
    showToast(ok ? 'Autorisations réinitialisées' : 'Réinitialisation impossible');
  });

  document.getElementById('btn-clear-cache').addEventListener('click', async () => {
    const btn = document.getElementById('btn-clear-cache');
    if (!confirm('Effacer les cookies, le cache et le stockage des sites ? Les pages seront rechargées et vous pourrez être déconnecté.')) return;
    btn.disabled = true;
    btn.innerText = 'Nettoyage...';
    const success = await window.api.invoke('clear-browsing-data').catch(() => false);
    btn.disabled = false;
    btn.innerText = 'Effacer les données';
    showToast(success ? 'Cache & stockage de session effacés !' : 'Échec du nettoyage');
  });

  // Command bar inputs
  const cmdOverlay = document.getElementById('command-bar-overlay');
  const cmdInput = document.getElementById('command-input');
  if (cmdOverlay) cmdOverlay.addEventListener('click', e => { if (e.target === cmdOverlay) closeCommandBar(); });
  if (cmdInput) {
    cmdInput.addEventListener('keydown', handleCommandBarKeydown);
    cmdInput.addEventListener('input', handleCommandBarInput);
  }
  document.getElementById('engine-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof openEnginePicker === 'function') openEnginePicker(e.currentTarget);
  });

  // Open tab / Peek from guest window.open or target="_blank"
  window.api.receive('open-tab', (url, meta) => {
    if (meta?.sourceId && typeof isPeekWebviewSource === 'function' && isPeekWebviewSource(meta.sourceId)) {
      openPeek(url, peekCurrentPartition);
      return;
    }
    if (meta?.sourceId && shouldOpenInPeek(meta.sourceId, url, meta.disposition)) {
      const sourceTab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(meta.sourceId) : null;
      const partition = sourceTab ? partitionForTab(sourceTab) : null;
      openPeek(url, partition);
      return;
    }
    selectTab(createNewTab(url).id, getFocusedPanel());
  });

  // Native Web Page Context Menu actions
  window.api.receive('context-action', payload => {
    if (!payload) return;
    const { action, url, query, text, x, y } = payload;
    if (action === 'peek-url' && url) openPeek(url);
    else if (action === 'open-tab' && url) selectTab(createNewTab(url).id, getFocusedPanel());
    else if (action === 'split-url' && url) {
      const t = createNewTab(url);
      if (!state.splitActive) { state.paneCount = 2; setSplitVisible(true); }
      selectTab(t.id, 'right');
    } else if (action === 'private-url' && url) {
      const t = createNewTab(url, false, state.activeSpace, 'Onglet privé', false, { private: true });
      selectTab(t.id, getFocusedPanel());
    } else if (action === 'preview-5s' && url) showFiveSecPreview(url, x || 260, y || 120);
    else if (action === 'search-selection' && query) {
      const t = createNewTab(formatUrl(query), false, state.activeSpace, query);
      selectTab(t.id, getFocusedPanel());
    } else if (action === 'selection-to-note' && text) appendSelectionToNote(text, url);
    else if (action === 'open-find') openFindBar();
    else if (action === 'capture-region') startRegionCapture();
    else if (action === 'open-boost') openBoostPanel();
  });

  // Shortcuts forwarded from inside <webview>
  window.api.receive('page-shortcut', ({key, id}) => {
    const focusGuestPane = () => {
      const view = [...document.querySelectorAll('webview:not(.offscreen-tab)')].find(w => {
        try { return w.getWebContentsId() === id; } catch { return false; }
      });
      if (view) {
        const side = (view.parentElement?.id || 'left-panel').replace('-panel', '');
        setFocusedPanel(PANES.includes(side) ? side : 'left');
      }
      return view;
    };

    if (key === 'escape') {
      closePeek();
      closeFindBar();
      closeBoostPanel();
      hideFiveSecPreview();
      cancelRecentTabSwitch();
      return;
    }
    if (key === 't' || key === 'l') {
      if (key === 'l') focusGuestPane();
      openCommandBar(key === 'l');
    } else if (key === 's') toggleSidebar();
    else if (key === 'f') { focusGuestPane(); openFindBar(); }
    else if (key === 'tab') cycleRecentTabs(false);
    else if (key === 'restore-tab') restoreClosedTab();
    else if (key === 'private-tab') {
      const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true });
      selectTab(t.id, getFocusedPanel());
    } else if (key === 'capture') startRegionCapture();
    else if (key === 'little-arc') window.api.send('open-little-arc');
    else if (['zoom-in', 'zoom-out', 'zoom-reset'].includes(key)) {
      focusGuestPane();
      adjustZoom(key);
    } else if (key === 'w') {
      const view = focusGuestPane();
      if (view) closeTab(view.dataset.id);
    } else if (key === 'arrowleft' || key === 'arrowright') {
      switchSpace((state.activeSpace + (key === 'arrowleft' ? -1 : 1) + SPACES.length) % SPACES.length);
    }
  });

  // Global shortcuts on shell UI
  window.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.matches('.tab-item:not(.split-tab-item), .split-tab-half, .fav-item, .folder-header, #omnibox')) {
      e.preventDefault();
      e.target.click();
      return;
    }
    if (e.key === 'Escape') {
      if (typeof closeModePickerPopup === 'function' && closeModePickerPopup()) return;
      document.getElementById('capture-overlay')?.classList.remove('show');
      hideFiveSecPreview();
      cancelRecentTabSwitch();
      if (closePeek()) return;
      if (closeStudio()) return;
      if (closeFindBar()) return;
      closeBoostPanel();
      hideContextMenu();
      closeAllPopovers();
      modal.classList.remove('show');
      closeRenameModal();
      if (typeof closeEmojiModal === 'function') closeEmojiModal();
      return;
    }
    if (e.ctrlKey && e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 't') { e.preventDefault(); restoreClosedTab(); return; }
      if (k === 'n') {
        e.preventDefault();
        const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true });
        selectTab(t.id, getFocusedPanel());
        return;
      }
      if (k === 's') { e.preventDefault(); startRegionCapture(); return; }
    }
    if (e.ctrlKey && e.altKey && !e.shiftKey) {
      if (e.key === 'ArrowLeft')  { e.preventDefault(); switchSpace((state.activeSpace - 1 + SPACES.length) % SPACES.length); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); switchSpace((state.activeSpace + 1) % SPACES.length); return; }
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); window.api.send('open-little-arc'); return; }
    }
    if (e.ctrlKey && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'l') { e.preventDefault(); openCommandBar(true); return; }
      if (k === 't') { e.preventDefault(); openCommandBar(false); return; }
      if (k === 's') { e.preventDefault(); toggleSidebar(); return; }
      if (k === 'f') { e.preventDefault(); openFindBar(); return; }
      if (e.key === 'Tab') { e.preventDefault(); cycleRecentTabs(false); return; }
      if (k === 'w') {
        e.preventDefault();
        const activeId = state.activeTabId[getFocusedPanel()];
        if (activeId) closeTab(activeId);
        return;
      }
      if (['+', '=', '-', '0'].includes(e.key)) {
        e.preventDefault();
        adjustZoom(e.key === '0' ? 'zoom-reset' : e.key === '-' ? 'zoom-out' : 'zoom-in');
      }
    }
  });

  window.addEventListener('keyup', e => {
    if (e.key === 'Control') commitRecentTabSwitch();
  });

  // AdBlocker stats
  window.api.receive('ad-blocked', data => {
    state.stats.blockedCount = data.count;
    state.stats.timeSavedSeconds = Math.round(data.count * 0.05);
    localStorage.setItem('aero_stats', JSON.stringify(state.stats));
    if (document.getElementById('shield-panel').classList.contains('show')) updateShieldPanel();
  });

  // Downloads update listener
  window.api.receive('download-update', dlState => {
    const idx = state.downloads.findIndex(d => d.id === dlState.id);
    if (idx !== -1) state.downloads[idx] = dlState;
    else state.downloads.unshift(dlState);
    if (document.getElementById('downloads-panel').classList.contains('show')) renderDownloadsPanel();
  });

  // Footer buttons — Popover panels
  document.getElementById('downloads-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('downloads-panel'); renderDownloadsPanel(); });
  document.getElementById('history-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('history-panel'); renderHistoryPanel(); });
  document.getElementById('shield-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('shield-panel'); updateShieldPanel(); });

  document.querySelectorAll('.popover-close').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.close;
      if (id) document.getElementById(id).classList.remove('show');
    });
  });

  document.getElementById('clear-history-btn').addEventListener('click', () => {
    if (!confirm('Effacer tout l’historique ?')) return;
    state.history = [];
    saveHistory();
    renderHistoryPanel();
  });

  document.getElementById('add-space-btn').addEventListener('click', () => {
    const colors = ['#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#14b8a6', '#e11d48'];
    const bgColors = ['#44415a', '#21342e', '#1f2f3f', '#462f35', '#252734', '#2b2438', '#1d3338'];
    const newColor = colors[SPACES.length % colors.length];
    const newBgColor = bgColors[SPACES.length % bgColors.length];
    const r = parseInt(newColor.slice(1,3),16);
    const g = parseInt(newColor.slice(3,5),16);
    const b = parseInt(newColor.slice(5,7),16);
    const newIndex = SPACES.length;
    SPACES.push({ name: 'Espace ' + (newIndex + 1), color: newColor, rgb: r+','+g+','+b, bgColor: newBgColor });
    saveSpaces();
    renderSpaceDots();
    switchSpace(newIndex);
    document.querySelector('.space-dot-btn.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.popover-panel') && !e.target.closest('.footer-icon-btn')) {
      closeAllPopovers();
    }
    if (!e.target.closest('#five-sec-preview')) {
      hideFiveSecPreview();
    }
  });

  setupSidebarResize();
  setupSidebarSpaceNavigation();

  const sidebar = document.getElementById('sidebar');
  if (sidebar) {
    sidebar.addEventListener('contextmenu', e => {
      e.preventDefault();
      showContextMenu(e, null);
    });
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.context-menu')) hideContextMenu();
  });

  document.querySelectorAll('.ctx-item').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      handleContextAction(btn.dataset.action);
      hideContextMenu();
    });
  });

  // Rename modal buttons
  const closeRenameBtn = document.getElementById('close-rename-btn');
  const renameCancelBtn = document.getElementById('rename-cancel-btn');
  const renameConfirmBtn = document.getElementById('rename-confirm-btn');
  const renameModal = document.getElementById('rename-modal');
  const renameInput = document.getElementById('rename-input');

  if (closeRenameBtn) closeRenameBtn.addEventListener('click', closeRenameModal);
  if (renameCancelBtn) renameCancelBtn.addEventListener('click', closeRenameModal);
  if (renameConfirmBtn) renameConfirmBtn.addEventListener('click', confirmRename);
  if (renameModal) renameModal.addEventListener('click', e => { if (e.target === renameModal) closeRenameModal(); });
  if (renameInput) renameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmRename(); }
    if (e.key === 'Escape') { e.preventDefault(); closeRenameModal(); }
  });
  if (typeof initEmojiPickerModal === 'function') initEmojiPickerModal();
}

// --- SIDEBAR TOGGLE ---
function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('collapsed', state.sidebarCollapsed);
  sidebar.inert = state.sidebarCollapsed;
  closeAllPopovers();
  hideContextMenu();
}

// --- SPACE SWITCHING & HEADER ---
function renderSpaceDots() {
  const spacesRow = document.querySelector('.spaces-row');
  if (!spacesRow) return;
  spacesRow.innerHTML = '';

  SPACES.forEach((space, idx) => {
    const dot = document.createElement('button');
    dot.className = `space-dot-btn ${idx === state.activeSpace ? 'active' : ''}`;
    dot.dataset.space = idx;
    dot.title = space.name;

    const inner = document.createElement('span');
    inner.className = 'space-dot';
    if (space.icon) {
      inner.classList.add('has-icon');
      inner.textContent = space.icon;
    } else {
      inner.style.background = space.color;
    }
    dot.appendChild(inner);
    dot.addEventListener('click', () => switchSpace(idx));
    dot.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      switchSpace(idx);
      showContextMenu(e, null);
    });
    spacesRow.appendChild(dot);
  });
}

function switchSpace(idx) {
  if (idx === state.activeSpace) return;
  if (state.splitActive) setSplitVisible(false);
  const previous = state.tabs.find(t => t.id === state.activeTabId.left);
  if (previous) previous.lastAccessed = Date.now();
  state.activeTabId.left = null;
  state.activeSpace = idx;
  if (!state.settings) state.settings = {};
  state.settings.activeSpace = idx;
  saveSettings();

  document.querySelectorAll('.space-dot-btn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.space) === idx);
  });
  const spaceBg = SPACES[idx]?.bgColor || state.settings.sidebarColor || '#44415a';
  const bgInput = document.getElementById('setting-sidebar-color');
  if (bgInput) bgInput.value = spaceBg;
  applySidebarTheme(spaceBg);
  applySpaceColor(idx);
  if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
  if (typeof renderSettingsSpacesList === 'function' && document.getElementById('settings-modal')?.classList.contains('show')) {
    renderSettingsSpacesList();
  }
  updateGroupHeaderTitle();
  renderTabs();
  const spaceTabs = state.tabs.filter(t => !t.favorite && t.space === idx);
  if (spaceTabs.length) {
    const last = spaceTabs.find(t => t.active) || spaceTabs[0];
    selectTab(last.id, 'left');
  } else { clearViewport('left'); updateNavState(); }
}

function updateGroupHeaderTitle() {
  const groupTitle = document.getElementById('group-title');
  const profBadge = document.getElementById('space-profile-badge');
  const space = SPACES[state.activeSpace];
  if (groupTitle && space) {
    groupTitle.textContent = (space.icon ? space.icon + ' ' : '') + space.name;
  }
  if (profBadge) {
    const prof = space?.profile ? PROFILES.find(p => p.id === space.profile) : null;
    if (prof && prof.id) {
      profBadge.textContent = prof.label;
      profBadge.classList.remove('hidden');
    } else {
      profBadge.classList.add('hidden');
    }
  }
}

function setupSidebarResize() {
  const sidebar = document.getElementById('sidebar');
  const handle = document.getElementById('sidebar-resizer');
  const direction = () => state.settings.sidebarAlignment === 'right' ? -1 : 1;
  let start;
  function apply(width = state.settings.sidebarWidth) {
    const max = Math.min(480, Math.floor(window.innerWidth * .38));
    const value = Math.max(212, Math.min(max, Math.round(width || window.innerWidth * .2)));
    document.documentElement.style.setProperty('--sidebar-width', value + 'px');
    handle.setAttribute('aria-valuemin', 212);
    handle.setAttribute('aria-valuemax', max);
    handle.setAttribute('aria-valuenow', value);
    return value;
  }
  function finish(cancel = false) {
    if (!start) return;
    const {pointer, value} = start;
    start = null;
    if (!cancel && value) { state.settings.sidebarWidth = value; saveSettings(); }
    apply();
    sidebar.classList.remove('resizing');
    document.body.classList.remove('resizing-sidebar');
    if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
  }
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    try { handle.setPointerCapture(e.pointerId); } catch {}
    start = {pointer: e.pointerId, x: e.clientX, width: sidebar.offsetWidth};
    sidebar.classList.add('resizing');
    document.body.classList.add('resizing-sidebar');
  });
  window.addEventListener('pointermove', e => {
    if (!start || start.pointer !== e.pointerId) return;
    if (!(e.buttons & 1)) return finish();
    start.value = apply(start.width + direction() * (e.clientX - start.x));
  });
  window.addEventListener('pointerup', e => {
    if (start?.pointer === e.pointerId) finish();
  });
  window.addEventListener('pointercancel', () => finish(true));
  handle.addEventListener('dblclick', () => {
    delete state.settings.sidebarWidth;
    apply();
    saveSettings();
  });
  handle.addEventListener('keydown', e => {
    if (e.key === 'Escape') finish(true);
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    state.settings.sidebarWidth = apply(Number(handle.getAttribute('aria-valuenow')) + direction() * (e.key === 'ArrowLeft' ? -10 : 10));
    saveSettings();
  });
  new ResizeObserver(() => { if (!start) apply(); }).observe(document.body);
  apply();
}

function stepActiveSpace(delta) {
  if (!delta || SPACES.length <= 1 || document.body.classList.contains('moving-tab')) return false;
  const step = delta > 0 ? 1 : -1;
  const nextIdx = (state.activeSpace + step + SPACES.length) % SPACES.length;
  switchSpace(nextIdx);
  document.querySelector('.space-dot-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

function setupSidebarSpaceNavigation() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  let pointerInSidebar = false;
  let lastSidebarMouseNavAt = 0;

  sidebar.addEventListener('pointerenter', () => { pointerInSidebar = true; });
  sidebar.addEventListener('pointermove', () => { pointerInSidebar = true; });
  sidebar.addEventListener('pointerleave', () => { pointerInSidebar = false; });

  // Mouse side buttons (Back = 3, Forward = 4) over sidebar switch spaces
  sidebar.addEventListener('mousedown', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
      lastSidebarMouseNavAt = performance.now();
      stepActiveSpace(e.button === 3 ? -1 : 1);
    }
  });
  sidebar.addEventListener('mouseup', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
  sidebar.addEventListener('auxclick', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  // Windows WM_APPCOMMAND fallback when driver sends app-command instead of MouseEvent button 3/4
  window.api.receive('mouse-nav-command', dir => {
    if (!pointerInSidebar || state.sidebarCollapsed) return;
    if (performance.now() - lastSidebarMouseNavAt <= 120) return;
    lastSidebarMouseNavAt = performance.now();
    stepActiveSpace(dir === 'back' ? -1 : 1);
  });

  // Touchpad 2-finger horizontal swipe with inertia lock (1 gesture = 1 space step)
  let swipeAccX = 0;
  let swipeLockedDir = 0;
  let swipeLastPeak = 0;
  let swipeLockedAt = 0;
  let swipeResetTimer = null;

  sidebar.addEventListener('wheel', e => {
    if (e.ctrlKey || SPACES.length <= 1 || document.body.classList.contains('moving-tab')) return;
    const dx = e.deltaX !== 0 ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    const dy = e.deltaX !== 0 ? e.deltaY : 0;
    if (Math.abs(dx) <= 0.5 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;

    e.preventDefault();
    clearTimeout(swipeResetTimer);
    swipeResetTimer = setTimeout(() => {
      swipeAccX = 0;
      swipeLockedDir = 0;
      swipeLastPeak = 0;
      swipeLockedAt = 0;
    }, 160);

    const dir = dx > 0 ? 1 : -1;
    const now = performance.now();

    if (swipeLockedDir !== 0) {
      const reversed = dir !== swipeLockedDir && Math.abs(dx) >= 3;
      const freshImpulse = now - swipeLockedAt > 220 && Math.abs(dx) > Math.max(12, swipeLastPeak * 1.7);
      if (reversed || freshImpulse) {
        swipeLockedDir = 0;
        swipeAccX = 0;
        swipeLastPeak = 0;
      } else {
        swipeLastPeak = Math.min(swipeLastPeak, Math.abs(dx));
        return;
      }
    }

    if (swipeAccX !== 0 && Math.sign(swipeAccX) !== dir) swipeAccX = 0;
    swipeAccX += dx;
    if (Math.abs(swipeAccX) >= 38) {
      swipeLockedDir = dir;
      swipeLastPeak = Math.abs(dx);
      swipeLockedAt = now;
      swipeAccX = 0;
      stepActiveSpace(dir);
    }
  }, { passive: false });
}
