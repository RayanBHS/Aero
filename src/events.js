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
    if (ext.icon && typeof ext.icon === 'string' && ext.icon.startsWith('data:image/')) {
      const iconImg = document.createElement('img');
      iconImg.className = 'extension-icon';
      iconImg.src = ext.icon;
      iconImg.alt = '';
      iconImg.draggable = false;
      meta.appendChild(iconImg);
    } else {
      const iconFallback = document.createElement('span');
      iconFallback.className = 'extension-icon';
      iconFallback.setAttribute('aria-hidden', 'true');
      iconFallback.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/></svg>';
      meta.appendChild(iconFallback);
    }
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
  if (typeof refreshExtensionToolbar === 'function') refreshExtensionToolbar();
}

async function openLocalFileDialog() {
  try {
    const files = await window.api.invoke('open-local-file-dialog');
    if (!Array.isArray(files) || !files.length) return;
    for (const f of files) {
      if (f && typeof f.path === 'string' && /\.pdf$/i.test(f.path) && typeof openPdfInAerologie === 'function') {
        openPdfInAerologie({ filePath: f.path, name: f.title || 'Document.pdf' });
      } else if (f && typeof f.url === 'string' && f.url.startsWith('file://')) {
        selectTab(createNewTab(f.url, false, state.activeSpace, f.title || 'Fichier local').id);
      }
    }
  } catch (err) {
    console.error('openLocalFileDialog error:', err);
    showToast('Impossible d’ouvrir le fichier local', 'error');
  }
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
  if (typeof setupTabHoverCard === 'function') setupTabHoverCard();
  if (typeof setupNewTabPage === 'function') setupNewTabPage();

  // Omnibox, Zoom Badge & New Tab
  document.getElementById('omnibox').addEventListener('click', e => {
    if (e.target.closest('#omnibox-boost-btn') || e.target.closest('#omnibox-ai-btn') || e.target.closest('#omnibox-zoom-badge')) return;
    openCommandBar(true);
  });
  document.getElementById('omnibox-zoom-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    adjustZoom('zoom-reset');
  });
  document.getElementById('new-tab-btn').addEventListener('click', () => openNewTabPage());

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
  document.getElementById('split-exit-btn')?.addEventListener('click', () => setSplitVisible(false));
  for (const side of PANES) {
    document.getElementById(`${side}-panel-close`)?.addEventListener('click', () => closePanel(side));
    document.getElementById(`${side}-panel`)?.addEventListener('pointerdown', e => {
      if (state.splitActive && !e.target.closest('.panel-close-btn')) setFocusedPanel(side);
    }, true);
  }
  document.querySelectorAll('.panel-nav-btn[data-pane][data-nav]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const side = btn.dataset.pane;
      const action = btn.dataset.nav;
      setFocusedPanel(side);
      const wv = getActiveWebview(side);
      if (!wv) return;
      try {
        if (action === 'back') wv.goBack();
        else if (action === 'forward') wv.goForward();
        else if (action === 'reload') wv.reload();
      } catch {}
    });
  });
  document.querySelectorAll('.panel-url-pill[data-pane]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      setFocusedPanel(btn.dataset.pane);
      openCommandBar(true);
    });
  });
  setupSplitResizer();

  // Feature modules init
  setupFindBar();
  setupPeek();
  setupSidebarAudioPlayer();
  setupBoostPanel();
  setupStudioAndCapture();
  setupArcMax();
  if (typeof setupAiAssistant === 'function') setupAiAssistant();
  if (typeof setupPasswordManager === 'function') setupPasswordManager();
  if (typeof setupDevTools === 'function') setupDevTools();
  if (typeof setupFaviconReceiver === 'function') setupFaviconReceiver();
  if (typeof setupPermissionPrompt === 'function') setupPermissionPrompt();
  if (typeof setupPdfDownloadPrompt === 'function') setupPdfDownloadPrompt();
  if (typeof syncDownloadsAutoPopupUI === 'function') syncDownloadsAutoPopupUI();

  // Settings modal
  const modal = document.getElementById('settings-modal');
  document.getElementById('settings-btn').addEventListener('click', () => {
    closeAllPopovers();
    if (typeof openSettingsModal === 'function') openSettingsModal();
    else { modal.classList.add('show'); renderExtensionsList(); }
  });
  document.getElementById('close-settings-btn').addEventListener('click', () => {
    modal.classList.remove('show');
    if (typeof resetPasswordsSessionState === 'function') resetPasswordsSessionState();
  });
  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.classList.remove('show');
      if (typeof resetPasswordsSessionState === 'function') resetPasswordsSessionState();
    }
  });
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
  document.getElementById('setting-download-auto-popup')?.addEventListener('change', e => {
    state.settings.downloadAutoOpenPopup = e.target.checked;
    if (typeof syncDownloadsAutoPopupUI === 'function') syncDownloadsAutoPopupUI();
    saveSettings();
  });
  document.getElementById('downloads-autopop-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    state.settings.downloadAutoOpenPopup = state.settings.downloadAutoOpenPopup === false;
    if (typeof syncDownloadsAutoPopupUI === 'function') syncDownloadsAutoPopupUI();
    saveSettings();
    showToast(state.settings.downloadAutoOpenPopup ? 'Popup de téléchargement activée' : 'Popup de téléchargement masquée');
  });
  document.getElementById('btn-pick-download-dir')?.addEventListener('click', async () => {
    const res = await window.api.invoke('pick-download-dir').catch(() => null);
    if (!res || res.canceled || !res.path) return;
    state.settings.downloadDir = res.path;
    saveSettings();
    if (typeof refreshDownloadDirUI === 'function') refreshDownloadDirUI();
    showToast(`Dossier de téléchargement mis à jour`);
  });
  document.getElementById('btn-reset-download-dir')?.addEventListener('click', () => {
    state.settings.downloadDir = '';
    saveSettings();
    if (typeof refreshDownloadDirUI === 'function') refreshDownloadDirUI();
    showToast('Dossier Téléchargements par défaut restauré');
  });
  document.getElementById('setting-5s-preview')?.addEventListener('change', e => {
    state.settings.fiveSecPreviewEnabled = e.target.checked; saveSettings();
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
      } else if (info?.status === 'downloading') {
        showToast(`Téléchargement de v${info.availableVersion || ''} en cours…`);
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
      const cur = typeof latestUpdateInfo !== 'undefined' ? latestUpdateInfo : null;
      if (btn) btn.disabled = Boolean(cur && (cur.status === 'checking' || cur.status === 'downloading'));
    }
  });
  document.getElementById('btn-install-update')?.addEventListener('click', () => {
    window.api.invoke('install-update').catch(() => {});
  });
  const openUpdatePopover = e => {
    e.stopPropagation();
    const btn = e.currentTarget;
    if (typeof togglePopover === 'function') {
      togglePopover('update-popover', btn, { anchorKey: btn?.id || 'update-popover' });
    }
  };
  document.getElementById('sidebar-update-btn')?.addEventListener('click', openUpdatePopover);
  document.getElementById('top-update-btn')?.addEventListener('click', openUpdatePopover);
  document.getElementById('update-pop-later')?.addEventListener('click', () => {
    if (typeof closeAllPopovers === 'function') closeAllPopovers();
  });
  document.getElementById('update-pop-action')?.addEventListener('click', () => {
    const info = typeof latestUpdateInfo !== 'undefined' ? latestUpdateInfo : null;
    if (info?.status === 'downloaded') {
      window.api.invoke('install-update').catch(() => {});
    } else if (info?.status === 'available' && info.isPackaged) {
      window.api.invoke('check-for-updates').catch(() => {});
    } else if (info?.status === 'error') {
      window.api.invoke('check-for-updates').catch(() => {});
    } else {
      if (typeof closeAllPopovers === 'function') closeAllPopovers();
      if (typeof openSettingsModal === 'function') openSettingsModal('advanced');
    }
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
  document.getElementById('setting-startup-behavior')?.addEventListener('change', e => {
    state.settings.startupBehavior = e.target.value;
    saveSettings();
    showToast('Comportement au démarrage mis à jour');
  });
  document.getElementById('setting-search-suggestions')?.addEventListener('change', e => {
    state.settings.searchSuggestionsEnabled = e.target.checked;
    saveSettings();
  });
  document.getElementById('setting-spellcheck')?.addEventListener('change', e => {
    state.settings.spellCheckEnabled = e.target.checked;
    if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
    saveSettings();
  });
  document.getElementById('setting-spellcheck-langs')?.addEventListener('change', e => {
    state.settings.spellCheckLanguages = e.target.value;
    saveSettings();
    showToast('Langues de correction mises à jour');
  });
  document.getElementById('setting-https-only')?.addEventListener('change', e => {
    state.settings.httpsOnlyEnabled = e.target.checked;
    saveSettings();
    showToast(e.target.checked ? 'Mode HTTPS uniquement activé' : 'Mode HTTPS uniquement désactivé');
  });

  document.getElementById('setting-sidebar-alignment').addEventListener('change', e => {
    state.settings.sidebarAlignment = e.target.value;
    applySidebarAlignment(e.target.value);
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
    const okConfirm = await showAeroConfirm({
      title: 'Réinitialiser les autorisations ?',
      message: 'Les autorisations des sites seront effacées et les pages rechargées. Les modifications non enregistrées peuvent être perdues.',
      confirmLabel: 'Réinitialiser',
      danger: true
    });
    if (!okConfirm) return;
    const ok = await window.api.invoke('reset-permissions').catch(() => false);
    showToast(ok ? 'Autorisations réinitialisées' : 'Réinitialisation impossible');
  });

  const clearModal = document.getElementById('clear-data-modal');
  let clearDataRange = 'all';
  document.querySelectorAll('#clear-range-pills .clear-range-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      clearDataRange = btn.dataset.clearRange || 'all';
      document.querySelectorAll('#clear-range-pills .clear-range-pill').forEach(b => {
        b.classList.toggle('is-active', b === btn);
      });
    });
  });
  document.getElementById('btn-clear-cache')?.addEventListener('click', () => {
    if (clearModal) clearModal.classList.add('show');
  });
  document.getElementById('clear-data-cancel')?.addEventListener('click', () => clearModal?.classList.remove('show'));
  clearModal?.addEventListener('click', e => { if (e.target === clearModal) clearModal.classList.remove('show'); });
  document.getElementById('clear-data-confirm')?.addEventListener('click', async () => {
    const cache = Boolean(document.getElementById('clear-opt-cache')?.checked);
    const cookies = Boolean(document.getElementById('clear-opt-cookies')?.checked);
    const history = Boolean(document.getElementById('clear-opt-history')?.checked);
    const permissions = Boolean(document.getElementById('clear-opt-permissions')?.checked);
    const confirmBtn = document.getElementById('clear-data-confirm');
    if (!cache && !cookies && !history && !permissions) {
      showToast('Sélectionnez au moins un élément à effacer');
      return;
    }
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Nettoyage…'; }
    let ok = true;
    if (cache || cookies || permissions) {
      ok = await window.api.invoke('clear-browsing-data', { range: clearDataRange, cache, cookies, permissions }).catch(() => false);
    }
    if (history) {
      const rangeMs = { '1h': 3600000, '24h': 86400000, '7d': 7 * 86400000 };
      const cutoff = rangeMs[clearDataRange] ? (Date.now() - rangeMs[clearDataRange]) : 0;
      if (cutoff > 0) {
        state.history = state.history.filter(h => (h.timestamp || 0) < cutoff);
      } else {
        state.history = [];
        if (typeof clearSearchHistory === 'function') clearSearchHistory();
      }
      if (typeof saveHistory === 'function') saveHistory();
      if (typeof renderHistoryPanel === 'function') renderHistoryPanel();
    }
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Effacer'; }
    clearModal?.classList.remove('show');
    showToast(ok ? 'Données sélectionnées effacées' : 'Échec du nettoyage');
  });

  // Command bar inputs
  const cmdOverlay = document.getElementById('command-bar-overlay');
  const cmdInput = document.getElementById('command-input');
  if (cmdOverlay) {
    let cmdBackdropDown = false;
    cmdOverlay.addEventListener('mousedown', e => {
      cmdBackdropDown = e.target === cmdOverlay;
    });
    cmdOverlay.addEventListener('click', e => {
      if (cmdBackdropDown && e.target === cmdOverlay) closeCommandBar();
      cmdBackdropDown = false;
    });
  }
  if (cmdInput) {
    cmdInput.addEventListener('keydown', handleCommandBarKeydown);
    cmdInput.addEventListener('input', handleCommandBarInput);
  }
  document.getElementById('engine-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof openEnginePicker === 'function') openEnginePicker(e.currentTarget);
  });

  // Open tab / Peek from guest window.open or target="_blank"
  window.api.receive('guest-top-color', payload => {
    if (!payload || typeof payload.id !== 'number' || !/^#[0-9a-f]{6}$/i.test(payload.color || '')) return;
    const tab = typeof findTabByGuestId === 'function'
      ? findTabByGuestId(payload.id)
      : (() => {
          const view = [...document.querySelectorAll('webview')].find(w => {
            if (w.id === 'peek-webview') return false;
            try { return w.getWebContentsId() === payload.id; } catch { return false; }
          });
          return view ? state.tabs.find(t => t.id === view.dataset.id) || null : null;
        })();
    if (!tab) return;
    tab.topColor = payload.color.toLowerCase();
    if (state.splitActive) {
      for (const side of activePanes()) {
        if (state.activeTabId[side] === tab.id) applyPaneHeaderSurface(side, tab.topColor);
      }
    }
  });

  window.api.receive('open-pdf-data', payload => {
    if (!payload || !payload.bytes || typeof openPdfInAerologie !== 'function') return;
    if (payload.guestId && typeof isPeekWebviewSource === 'function' && isPeekWebviewSource(payload.guestId)) {
      if (typeof closePeek === 'function') closePeek();
      openPdfInAerologie({ bytes: payload.bytes, name: payload.name || 'Document.pdf', newTab: true });
      return;
    }
    const sourceTab = (payload.guestId && typeof findSourceTabByGuestId === 'function')
      ? findSourceTabByGuestId(payload.guestId)
      : null;
    const sourceWv = sourceTab && typeof getWebviewForTab === 'function' ? getWebviewForTab(sourceTab.id) : null;
    let sourceWvUrl = '';
    try { sourceWvUrl = sourceWv?.getURL?.() || ''; } catch {}
    const shouldReplace = Boolean(
      sourceTab && (
        sourceTab.url === 'about:blank' ||
        sourceTab.url === payload.url ||
        /\.pdf(?:$|[?#])/i.test(sourceTab.url || '') ||
        sourceWvUrl === 'about:blank'
      )
    );
    openPdfInAerologie({
      bytes: payload.bytes,
      name: payload.name || 'Document.pdf',
      newTab: !shouldReplace,
      replaceTabId: shouldReplace ? sourceTab.id : null
    });
  });

  window.api.receive('open-tab', (url, meta) => {
    if (typeof isLocalPdfFileUrl === 'function' && isLocalPdfFileUrl(url) && typeof openPdfInAerologie === 'function') {
      const filePath = fileUrlToLocalPdfPath(url);
      if (filePath) {
        const name = filePath.split(/[\\/]/).pop() || 'Document.pdf';
        openPdfInAerologie({ filePath, name, newTab: true });
        return;
      }
    }
    if (meta?.sourceId && typeof isPeekWebviewSource === 'function' && isPeekWebviewSource(meta.sourceId)) {
      openPeek(url, { partition: peekCurrentPartition, sourceTabId: peekSourceTabId });
      return;
    }
    if (meta?.sourceId && shouldOpenInPeek(meta.sourceId, url, meta.disposition)) {
      const sourceTab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(meta.sourceId) : null;
      const partition = sourceTab ? partitionForTab(sourceTab) : null;
      openPeek(url, { partition, sourceTabId: sourceTab?.id || null });
      return;
    }
    selectTab(createNewTab(url).id);
  });

  // In-app / Web Page Context Menu actions
  window.dispatchPageContextAction = payload => {
    if (!payload) return;
    const { action, url, query, text, x, y } = payload;
    if (action === 'peek-url' && url) openPeek(url);
    else if (action === 'open-tab' && url) selectTab(createNewTab(url).id);
    else if (action === 'split-url' && url) {
      const t = createNewTab(url);
      if (!state.splitActive) dropTabIntoSplit(t.id, 'right', 'right');
      else selectTab(t.id, 'right', { replaceInSplit: true });
    } else if (action === 'private-url' && url) {
      const t = createNewTab(url, false, state.activeSpace, 'Onglet privé', false, { private: true });
      selectTab(t.id);
    } else if (action === 'preview-5s' && url) showFiveSecPreview(url, x || 260, y || 120);
    else if (action === 'search-selection' && query) {
      const t = createNewTab(formatUrl(query), false, state.activeSpace, query);
      selectTab(t.id);
    } else if (action === 'selection-to-note' && text) appendSelectionToNote(text, url);
    else if (action === 'open-ai-sidebar') { if (typeof openAiSidebar === 'function') openAiSidebar(); }
    else if (action === 'ai-summarize-page') { if (typeof runAiActionOnPage === 'function') runAiActionOnPage('summarize'); }
    else if (action === 'ai-selection-explain' && text) { if (typeof runAiActionOnSelection === 'function') runAiActionOnSelection('explain', text); }
    else if (action === 'ai-selection-summarize' && text) { if (typeof runAiActionOnSelection === 'function') runAiActionOnSelection('summarize', text); }
    else if (action === 'ai-selection-translate' && text) { if (typeof runAiActionOnSelection === 'function') runAiActionOnSelection('translate', text); }
    else if (action === 'ai-selection-rewrite' && text) { if (typeof runAiActionOnSelection === 'function') runAiActionOnSelection('rewrite', text); }
    else if (action === 'open-find') openFindBar();
    else if (action === 'reader-mode') { if (typeof openReaderMode === 'function') openReaderMode(payload.guestId); }
    else if (action === 'translate-page') { if (typeof translateCurrentPage === 'function') translateCurrentPage(null, payload.guestId); }
    else if (action === 'translate-selection' && text) { if (typeof translateSelectedText === 'function') translateSelectedText(text); }
    else if (action === 'print-page') { if (typeof printActiveGuestPage === 'function') printActiveGuestPage(payload.guestId); }
    else if (action === 'autofill-profile') { if (typeof fillActivePageAutofill === 'function') fillActivePageAutofill(payload.guestId); }
    else if (action === 'capture-region') startRegionCapture();
    else if (action === 'capture-full-page') { if (typeof captureFullActivePage === 'function') captureFullActivePage(payload.guestId); }
    else if (action === 'open-boost') openBoostPanel();
    else if (action === 'inspect-element') {
      const view = [...document.querySelectorAll('webview:not(.offscreen-tab)')].find(w => {
        if (w.id === 'devtools-webview' || w.id === 'peek-webview') return false;
        try { return w.getWebContentsId() === payload.guestId; } catch { return false; }
      });
      const targetTabId = view?.dataset.id || state.activeTabId[getFocusedPanel()];
      if (typeof openDevToolsForTab === 'function') {
        openDevToolsForTab(targetTabId, { inspectPoint: { x: payload.x, y: payload.y } });
      }
    }
  };
  window.api.receive('context-action', window.dispatchPageContextAction);
  window.api.receive('page-context-menu', payload => {
    if (typeof showPageContextMenu === 'function') showPageContextMenu(payload);
  });
  window.api.receive('chrome-context-menu', pt => {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
    if (document.querySelector('.modal-overlay.show, #command-bar-overlay.show')) return;
    if (typeof showContextMenu === 'function') showContextMenu({ clientX: pt.x, clientY: pt.y }, null);
  });
  window.api.receive('open-aerologie-app', payload => {
    if (payload?.appId && typeof openAerologieApp === 'function') {
      openAerologieApp(payload.appId, { newTab: false });
    }
  });
  window.api.receive('notes-synced', notes => {
    if (Array.isArray(notes)) {
      state.notes = notes;
      if (typeof refreshAerologieNotesSurfaces === 'function') refreshAerologieNotesSurfaces();
      if (document.getElementById('studio-overlay')?.classList.contains('show') && typeof renderStudio === 'function') {
        renderStudio();
      }
    }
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
      if (typeof hidePageContextMenu === 'function') hidePageContextMenu();
      closePeek();
      closeFindBar();
      closeBoostPanel();
      hideFiveSecPreview();
      cancelRecentTabSwitch();
      return;
    }
    if (key === 'devtools') {
      if (id === -1 || (typeof isDevToolsWebviewId === 'function' && isDevToolsWebviewId(id))) {
        closeDevTools();
      } else {
        const view = focusGuestPane();
        if (typeof toggleDevTools === 'function') toggleDevTools(view?.dataset.id || null);
      }
      return;
    }
    if (key.startsWith('custom:')) {
      if (typeof runShortcutAction === 'function') runShortcutAction(key.slice(7));
      return;
    }
    if (key === 't') {
      focusGuestPane();
      openCommandBar(false);
    } else if (key === 'l') {
      focusGuestPane();
      openCommandBar(true);
    } else if (key === 'o') openLocalFileDialog();
    else if (key === 's') toggleSidebar();
    else if (key === 'f') { focusGuestPane(); openFindBar(); }
    else if (key === 'tab') cycleRecentTabs(false);
    else if (key === 'prev-tab') cycleRecentTabs(true);
    else if (key === 'reload' || key === 'hard-reload') {
      const wv = focusGuestPane() || getActiveWebview();
      if (wv) { try { key === 'hard-reload' ? wv.reloadIgnoringCache() : wv.reload(); } catch {} }
    } else if (key === 'nav-back' || key === 'nav-forward') {
      const wv = focusGuestPane() || getActiveWebview();
      if (wv) { try { key === 'nav-back' ? wv.goBack() : wv.goForward(); } catch {} }
    } else if (key === 'print-page') {
      if (typeof printActiveGuestPage === 'function') printActiveGuestPage(id);
    } else if (key === 'history') {
      if (typeof renderHistoryPanel === 'function') renderHistoryPanel();
      if (typeof togglePopover === 'function') togglePopover('history-panel', 'left');
    } else if (key === 'downloads') {
      if (typeof renderDownloadsPanel === 'function') renderDownloadsPanel();
      if (typeof togglePopover === 'function') togglePopover('downloads-panel', 'left');
    } else if (key === 'toggle-pin') {
      const view = focusGuestPane();
      const targetId = view?.dataset.id || state.activeTabId[getFocusedPanel()];
      const t = state.tabs.find(it => it.id === targetId);
      if (t && !t.private) {
        t.pinned = !t.pinned;
        if (t.pinned) t.pinnedUrl = t.url;
        else { delete t.pinnedUrl; delete t.folderId; }
        renderTabs();
        saveTabs();
        showToast(t.pinned ? 'Onglet épinglé' : 'Onglet désépinglé');
      }
    } else if (key === 'new-window') {
      window.api.send('open-new-window', {});
    } else if (key.startsWith('tab-index-')) {
      const num = parseInt(key.slice(10), 10);
      const list = state.tabs.filter(t => t.favorite || t.space === state.activeSpace);
      const target = num === 9 ? list[list.length - 1] : list[num - 1];
      if (target) selectTab(target.id);
    } else if (key === 'restore-tab') restoreClosedTab();
    else if (key === 'private-tab') {
      const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true });
      selectTab(t.id);
    } else if (key === 'capture') startRegionCapture();
    else if (key === 'ai-sidebar') { if (typeof toggleAiSidebar === 'function') toggleAiSidebar(); }
    else if (key === 'little-arc') window.api.send('open-little-arc');
    else if (['zoom-in', 'zoom-out', 'zoom-reset'].includes(key)) {
      focusGuestPane();
      adjustZoom(key);
    } else if (key === 'w') {
      const view = focusGuestPane();
      if (view) closeTab(view.dataset.id);
    } else if (key === 'arrowleft' || key === 'arrowright') {
      const dir = key === 'arrowleft' ? -1 : 1;
      switchSpace((state.activeSpace + dir + SPACES.length) % SPACES.length, { dir });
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
      if (typeof isRecordingCustomShortcut === 'function' && isRecordingCustomShortcut()) return;
      if (typeof closeQrModal === 'function') closeQrModal();
      document.getElementById('clear-data-modal')?.classList.remove('show');
      if (typeof closeModePickerPopup === 'function' && closeModePickerPopup()) return;
      document.getElementById('capture-overlay')?.classList.remove('show');
      hideFiveSecPreview();
      cancelRecentTabSwitch();
      if (closePeek()) return;
      if (closeStudio()) return;
      if (closeFindBar()) return;
      closeBoostPanel();
      hideContextMenu();
      if (typeof hidePageContextMenu === 'function') hidePageContextMenu();
      closeAllPopovers();
      modal.classList.remove('show');
      closeRenameModal();
      if (typeof resetPasswordsSessionState === 'function') resetPasswordsSessionState();
      if (typeof hidePasswordPrompt === 'function') hidePasswordPrompt();
      if (typeof closeEmojiModal === 'function') closeEmojiModal();
      if (typeof closeReaderMode === 'function') closeReaderMode();
      return;
    }
    if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      const wv = getActiveWebview();
      if (wv) { try { e.shiftKey ? wv.reloadIgnoringCache() : wv.reload(); } catch {} }
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const wv = getActiveWebview();
        if (wv) { try { e.key === 'ArrowLeft' ? wv.goBack() : wv.goForward(); } catch {} }
        return;
      }
    }
    if (e.key === 'F12' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      if (typeof toggleDevTools === 'function') toggleDevTools();
      return;
    }
    if (!(typeof isRecordingCustomShortcut === 'function' && isRecordingCustomShortcut()) &&
        !(e.target && typeof e.target.matches === 'function' && e.target.matches('input, textarea, select, [contenteditable="true"]')) &&
        typeof matchShellCustomShortcut === 'function') {
      const customAct = matchShellCustomShortcut(e);
      if (customAct) {
        e.preventDefault();
        if (typeof runShortcutAction === 'function') runShortcutAction(customAct);
        return;
      }
    }
    if (e.ctrlKey && e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'i') { e.preventDefault(); if (typeof toggleDevTools === 'function') toggleDevTools(); return; }
      if (k === 'a') { e.preventDefault(); if (typeof toggleAiSidebar === 'function') toggleAiSidebar(); return; }
      if (k === 't') { e.preventDefault(); restoreClosedTab(); return; }
      if (k === 'n') {
        e.preventDefault();
        const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true });
        selectTab(t.id);
        return;
      }
      if (k === 's') { e.preventDefault(); startRegionCapture(); return; }
      if (k === 'r') {
        e.preventDefault();
        const wv = getActiveWebview();
        if (wv) { try { wv.reloadIgnoringCache(); } catch {} }
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); cycleRecentTabs(true); return; }
    }
    if (e.ctrlKey && e.altKey && !e.shiftKey) {
      if (e.key === 'ArrowLeft')  { e.preventDefault(); switchSpace((state.activeSpace - 1 + SPACES.length) % SPACES.length, { dir: -1 }); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); switchSpace((state.activeSpace + 1) % SPACES.length, { dir: 1 }); return; }
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); window.api.send('open-little-arc'); return; }
    }
    if (e.ctrlKey && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'l') { e.preventDefault(); openCommandBar(true); return; }
      if (k === 't') { e.preventDefault(); openCommandBar(false); return; }
      if (k === 'o') { e.preventDefault(); openLocalFileDialog(); return; }
      if (k === 's') { e.preventDefault(); toggleSidebar(); return; }
      if (k === 'f') { e.preventDefault(); openFindBar(); return; }
      if (k === 'r') {
        e.preventDefault();
        const wv = getActiveWebview();
        if (wv) { try { wv.reload(); } catch {} }
        return;
      }
      if (k === 'p') {
        e.preventDefault();
        if (typeof printActiveGuestPage === 'function') printActiveGuestPage();
        return;
      }
      if (k === 'h') {
        e.preventDefault();
        if (typeof renderHistoryPanel === 'function') renderHistoryPanel();
        if (typeof togglePopover === 'function') togglePopover('history-panel', 'left');
        return;
      }
      if (k === 'j') {
        e.preventDefault();
        if (typeof renderDownloadsPanel === 'function') renderDownloadsPanel();
        if (typeof togglePopover === 'function') togglePopover('downloads-panel', 'left');
        return;
      }
      if (k === 'd') {
        e.preventDefault();
        const t = state.tabs.find(it => it.id === state.activeTabId[getFocusedPanel()]);
        if (t && !t.private) {
          t.pinned = !t.pinned;
          if (t.pinned) t.pinnedUrl = t.url;
          else { delete t.pinnedUrl; delete t.folderId; }
          renderTabs();
          saveTabs();
          showToast(t.pinned ? 'Onglet épinglé' : 'Onglet désépinglé');
        }
        return;
      }
      if (k === 'n') {
        e.preventDefault();
        window.api.send('open-new-window', {});
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        const num = parseInt(e.key, 10);
        const list = state.tabs.filter(t => t.favorite || t.space === state.activeSpace);
        const target = num === 9 ? list[list.length - 1] : list[num - 1];
        if (target) selectTab(target.id);
        return;
      }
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

  // AdBlocker stats (debounced localStorage write, flushed on beforeunload)
  let statsPersistTimer = null;
  const flushStatsPersist = () => {
    if (statsPersistTimer) {
      clearTimeout(statsPersistTimer);
      statsPersistTimer = null;
    }
    try { localStorage.setItem('aero_stats', JSON.stringify(state.stats)); } catch {}
  };
  window.addEventListener('beforeunload', flushStatsPersist);
  window.api.receive('ad-blocked', data => {
    state.stats.blockedCount = data.count;
    state.stats.timeSavedSeconds = Math.round(data.count * 0.05);
    if (!statsPersistTimer) {
      statsPersistTimer = setTimeout(flushStatsPersist, 4000);
    }
    if (document.getElementById('shield-panel').classList.contains('show')) updateShieldPanel();
  });

  // Downloads update listener
  window.api.receive('download-update', dlState => {
    const idx = state.downloads.findIndex(d => d.id === dlState.id);
    const isNew = idx === -1;
    if (idx !== -1) state.downloads[idx] = dlState;
    else state.downloads.unshift(dlState);
    const panel = document.getElementById('downloads-panel');
    if (isNew && dlState.state === 'progressing' && state.settings.downloadAutoOpenPopup !== false && panel && !panel.classList.contains('show')) {
      if (typeof togglePopover === 'function') togglePopover('downloads-panel');
    }
    if (panel?.classList.contains('show')) renderDownloadsPanel();
  });

  // Sidebar footer buttons & Top-tabs unified menu — Popover panels
  document.getElementById('downloads-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('downloads-panel'); renderDownloadsPanel(); });
  document.getElementById('history-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('history-panel'); renderHistoryPanel(); });
  document.getElementById('shield-btn').addEventListener('click', e => { e.stopPropagation(); togglePopover('shield-panel'); updateShieldPanel(); });
  document.getElementById('menu-downloads-btn')?.addEventListener('click', e => { e.stopPropagation(); togglePopover('downloads-panel'); renderDownloadsPanel(); });
  document.getElementById('menu-history-btn')?.addEventListener('click', e => { e.stopPropagation(); togglePopover('history-panel'); renderHistoryPanel(); });
  document.getElementById('menu-notes-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    closeAllPopovers();
    if (typeof openStudio === 'function') openStudio();
  });
  document.getElementById('menu-shield-btn')?.addEventListener('click', e => { e.stopPropagation(); togglePopover('shield-panel'); updateShieldPanel(); });
  document.getElementById('menu-open-file-btn')?.addEventListener('click', () => {
    closeAllPopovers();
    openLocalFileDialog();
  });

  // OS local file & URL drag-and-drop with overlay
  let externalDragDepth = 0;
  const dropOverlay = document.getElementById('aero-drop-overlay');
  const isExternalDropEvent = e => {
    const dt = e.dataTransfer;
    if (!dt) return false;
    if (typeof dragState !== 'undefined' && dragState?.active) return false;
    const types = [...(dt.types || [])];
    return types.includes('Files') || types.includes('text/uri-list') || types.includes('text/plain');
  };
  const hideExternalDropOverlay = () => {
    externalDragDepth = 0;
    dropOverlay?.classList.add('hidden');
  };
  document.addEventListener('dragenter', e => {
    if (!isExternalDropEvent(e)) return;
    if (e.target?.closest?.('.aero-imgstudio')) {
      hideExternalDropOverlay();
      return;
    }
    externalDragDepth++;
    if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
      dropOverlay?.classList.remove('hidden');
    }
  });
  document.addEventListener('dragover', e => {
    if (!isExternalDropEvent(e)) return;
    if (e.target?.closest?.('.aero-imgstudio')) {
      hideExternalDropOverlay();
      return;
    }
    const types = [...(e.dataTransfer?.types || [])];
    if (types.includes('Files') || types.includes('text/uri-list')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      dropOverlay?.classList.remove('hidden');
    }
  });
  document.addEventListener('dragleave', () => {
    externalDragDepth = Math.max(0, externalDragDepth - 1);
    if (externalDragDepth === 0) dropOverlay?.classList.add('hidden');
  });
  document.addEventListener('dragend', hideExternalDropOverlay);
  document.addEventListener('drop', e => {
    hideExternalDropOverlay();
    if (e.defaultPrevented || e.target?.closest?.('.aero-imgstudio')) return;
    if (typeof dragState !== 'undefined' && dragState?.active) return;
    const files = e.dataTransfer?.files;
    if (files && files.length) {
      e.preventDefault();
      for (const file of files) {
        const filePath = window.api?.getPathForFile ? window.api.getPathForFile(file) : '';
        if (filePath && /\.pdf$/i.test(filePath) && typeof openPdfInAerologie === 'function') {
          openPdfInAerologie({ filePath, name: file.name || 'Document.pdf' });
          continue;
        }
        const fileUrl = filePath ? parseAddress(filePath) : null;
        if (fileUrl && fileUrl.startsWith('file://')) {
          selectTab(createNewTab(fileUrl, false, state.activeSpace, file.name || 'Fichier local').id);
        }
      }
      return;
    }
    const rawUri = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').trim();
    const firstUrl = rawUri.split(/\r?\n/).map(l => l.trim()).find(l => l && !l.startsWith('#') && /^https?:\/\//i.test(l));
    if (firstUrl) {
      e.preventDefault();
      selectTab(createNewTab(firstUrl, false, state.activeSpace, firstUrl).id);
    }
  });

  document.getElementById('menu-split-btn')?.addEventListener('click', () => {
    closeAllPopovers();
    toggleSplitView();
  });
  document.getElementById('menu-passwords-btn')?.addEventListener('click', () => {
    closeAllPopovers();
    if (typeof openSettingsModal === 'function') openSettingsModal('passwords');
    else modal.classList.add('show');
  });
  document.getElementById('menu-settings-btn')?.addEventListener('click', () => {
    closeAllPopovers();
    if (typeof openSettingsModal === 'function') openSettingsModal();
    else { modal.classList.add('show'); renderExtensionsList(); }
  });

  document.querySelectorAll('.popover-close').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.close;
      if (id) document.getElementById(id).classList.remove('show');
    });
  });

  document.getElementById('clear-history-btn').addEventListener('click', async () => {
    const ok = await showAeroConfirm({
      title: 'Effacer l’historique ?',
      message: 'Tout votre historique de navigation sera supprimé.',
      confirmLabel: 'Effacer',
      danger: true
    });
    if (!ok) return;
    state.history = [];
    saveHistory();
    renderHistoryPanel();
    showToast('Historique effacé');
  });

  document.getElementById('add-space-btn').addEventListener('click', createNewSpace);

  // Top Tabs Chrome bindings
  initTopChromeListeners();

  document.addEventListener('click', e => {
    if (!e.target.closest('.popover-panel') && !e.target.closest('.footer-icon-btn') && !e.target.closest('.top-action-btn') && !e.target.closest('.top-nav-btn')) {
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
    if (e.key === 'Escape') {
      if (typeof isRecordingCustomShortcut === 'function' && isRecordingCustomShortcut()) return;
      if (typeof closeQrModal === 'function') closeQrModal();
      document.getElementById('clear-data-modal')?.classList.remove('show'); e.preventDefault(); closeRenameModal(); }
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
  syncTopSpaceIndicator();
}

function createNewSpace() {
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
}

function applySidebarAlignment(align) {
  const normalized = ['left', 'right', 'top'].includes(align) ? align : 'left';
  const shell = document.getElementById('app-shell');
  if (!shell) return;
  shell.classList.toggle('sidebar-right', normalized === 'right');
  shell.classList.toggle('tabs-top', normalized === 'top');
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.inert = normalized === 'top' || state.sidebarCollapsed;
  closeAllPopovers();
  if (typeof closeBoostPanel === 'function') closeBoostPanel();
  syncTopSpaceIndicator();
  if (normalized === 'top') renderTabs();
  if (typeof syncDevToolsBounds === 'function') syncDevToolsBounds();
}

function syncToolsMenuState() {
  const badge = document.getElementById('tools-menu-shield-badge');
  if (badge) {
    const enabled = state.settings?.adBlockerEnabled !== false && state.settings?.adBlockerLevel !== 'disabled';
    badge.textContent = enabled ? 'Actif' : 'Coupé';
  }
}

function syncTopSpaceIndicator() {
  const dot = document.getElementById('top-space-dot');
  const btn = document.getElementById('top-spaces-btn');
  const space = SPACES[state.activeSpace];
  if (!dot || !space) return;
  if (space.icon) {
    dot.classList.add('has-icon');
    dot.textContent = space.icon;
    dot.style.background = '';
  } else {
    dot.classList.remove('has-icon');
    dot.textContent = '';
    dot.style.background = space.color || 'var(--space-color)';
  }
  if (btn) btn.title = `Espace : ${space.name}`;
}

function openTopSpacesPicker(anchorEl) {
  if (typeof openModePickerPopup !== 'function') return;
  const items = SPACES.map((sp, idx) => ({
    value: String(idx),
    label: (sp.icon ? sp.icon + ' ' : '') + sp.name,
    desc: idx === state.activeSpace ? 'Espace actif' : 'Basculer vers cet espace'
  }));
  items.push({ value: 'new-space', label: '+ Nouvel espace', desc: 'Créer un espace de travail indépendant' });
  items.push({ value: 'manage-spaces', label: 'Personnaliser les espaces…', desc: 'Ouvrir Apparence dans les Paramètres' });
  openModePickerPopup({
    title: 'Espaces',
    anchorEl,
    currentValue: String(state.activeSpace),
    items,
    onSelect: val => {
      if (val === 'new-space') return createNewSpace();
      if (val === 'manage-spaces') {
        if (typeof openSettingsModal === 'function') openSettingsModal('appearance');
        else document.getElementById('settings-modal')?.classList.add('show');
        return;
      }
      const idx = parseInt(val, 10);
      if (!Number.isNaN(idx) && SPACES[idx]) switchSpace(idx);
    }
  });
}

function openTopMaxPicker() {
  if (typeof toggleAiSidebar === 'function') toggleAiSidebar();
}

function initTopChromeListeners() {
  document.getElementById('top-btn-close')?.addEventListener('click', () => { flushSaves(); window.api.send('close-window'); });
  document.getElementById('top-btn-maximize')?.addEventListener('click', () => window.api.send('maximize-window'));
  document.getElementById('top-btn-minimize')?.addEventListener('click', () => window.api.send('minimize-window'));

  document.getElementById('top-back-btn')?.addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.goBack(); });
  document.getElementById('top-forward-btn')?.addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.goForward(); });
  document.getElementById('top-reload-btn')?.addEventListener('click', () => { const w = getActiveWebview(getFocusedPanel()); if (w) w.reload(); });
  document.getElementById('top-shield-btn')?.addEventListener('click', e => { e.stopPropagation(); togglePopover('shield-panel', 'left'); updateShieldPanel(); });

  document.getElementById('top-omnibox')?.addEventListener('click', e => {
    if (e.target.closest('#top-omnibox-zoom-badge')) return;
    openCommandBar(true);
  });
  document.getElementById('top-omnibox')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCommandBar(true); }
  });
  document.getElementById('top-omnibox-zoom-badge')?.addEventListener('click', e => {
    e.stopPropagation();
    adjustZoom('zoom-reset');
  });

  document.getElementById('top-new-tab-btn')?.addEventListener('click', () => openNewTabPage());
  document.getElementById('top-spaces-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    openTopSpacesPicker(e.currentTarget);
  });

  document.getElementById('top-split-orientation-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof openSplitModePopup === 'function') openSplitModePopup(e.currentTarget);
  });
  document.getElementById('top-split-add-pane-btn')?.addEventListener('click', addSplitPane);
  document.getElementById('top-split-exit-btn')?.addEventListener('click', () => setSplitVisible(false));

  document.getElementById('top-copy-btn')?.addEventListener('click', async () => {
    const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
    if (!tab?.url || tab.url === 'about:blank') return showToast('Aucune adresse à copier');
    try {
      await navigator.clipboard.writeText(tab.url);
      showToast('Adresse copiée');
    } catch {
      showToast('Copie impossible');
    }
  });
  document.getElementById('top-boost-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    const panel = document.getElementById('boost-panel');
    if (panel?.classList.contains('show')) closeBoostPanel();
    else if (typeof openBoostPanel === 'function') openBoostPanel(e.currentTarget);
  });
  document.getElementById('top-tools-menu-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    syncToolsMenuState();
    togglePopover('tools-menu-panel');
  });
  document.getElementById('top-max-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof toggleAiSidebar === 'function') toggleAiSidebar();
  });

  const strip = document.getElementById('top-tabs-strip');
  if (strip) {
    strip.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strip.scrollWidth > strip.clientWidth) {
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }

  const topChrome = document.getElementById('top-chrome');
  if (topChrome) {
    topChrome.addEventListener('pointerenter', () => { pointerInTopChrome = true; });
    topChrome.addEventListener('pointermove', () => { pointerInTopChrome = true; });
    topChrome.addEventListener('pointerleave', () => { pointerInTopChrome = false; });
    topChrome.addEventListener('mousedown', e => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
        lastMouseNavAt = performance.now();
        stepActiveSpace(e.button === 3 ? -1 : 1);
      }
    });
    topChrome.addEventListener('mouseup', e => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
        lastMouseNavAt = performance.now();
      }
    });
    topChrome.addEventListener('auxclick', e => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
    topChrome.addEventListener('contextmenu', e => {
      if (e.target.closest('.top-tab-item, .top-tab-split')) return;
      e.preventDefault();
      showContextMenu(e, null);
    });
  }
  const topNavRow = document.getElementById('top-nav-row');
  if (topNavRow) {
    topNavRow.addEventListener('contextmenu', e => {
      if (e.target.closest('input, textarea')) return;
      e.preventDefault();
      showContextMenu(e, null);
    });
  }
}

let spaceSlideCleanupTimer = null;

function reindexActiveTabBySpaceOnDelete(deletedIdx) {
  if (!state.activeTabBySpace || typeof state.activeTabBySpace !== 'object') return;
  const next = {};
  for (const [k, v] of Object.entries(state.activeTabBySpace)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx === deletedIdx) continue;
    next[idx > deletedIdx ? idx - 1 : idx] = v;
  }
  state.activeTabBySpace = next;
}

function switchSpace(idx, options = {}) {
  if (idx === state.activeSpace) return;
  const prevIdx = state.activeSpace;
  const dir = options.dir ? Math.sign(options.dir) : (idx > prevIdx ? 1 : -1);
  if (typeof closePeek === 'function') closePeek();
  if (state.splitActive) hideSplitViewport();

  const scrollArea = document.getElementById('tabs-scroll-area');
  const inner = document.getElementById('space-scroll-inner');
  clearTimeout(spaceSlideCleanupTimer);
  scrollArea?.querySelectorAll('.space-slide-ghost').forEach(el => el.remove());
  inner?.classList.remove('is-entering-next', 'is-entering-prev');

  let slideGhost = null;
  const shouldAnimate = Boolean(
    scrollArea &&
    inner &&
    !state.sidebarCollapsed &&
    !document.getElementById('app-shell')?.classList.contains('tabs-top')
  );
  if (shouldAnimate) {
    slideGhost = inner.cloneNode(true);
    slideGhost.removeAttribute('id');
    slideGhost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    slideGhost.className = 'space-slide-ghost';
    slideGhost.setAttribute('aria-hidden', 'true');
    slideGhost.style.top = `${-scrollArea.scrollTop}px`;
  }

  const previous = state.tabs.find(t => t.id === state.activeTabId.left);
  if (previous) previous.lastAccessed = Date.now();
  if (prevIdx >= 0 && state.activeTabId.left && state.activeTabBySpace) {
    state.activeTabBySpace[prevIdx] = state.activeTabId.left;
  }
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
  syncTopSpaceIndicator();
  if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();
  if (typeof renderSettingsSpacesList === 'function' && document.getElementById('settings-modal')?.classList.contains('show')) {
    renderSettingsSpacesList();
  }
  updateGroupHeaderTitle();
  renderTabs();

  if (slideGhost && scrollArea && inner) {
    scrollArea.scrollTop = 0;
    scrollArea.appendChild(slideGhost);
    void inner.offsetWidth;
    const clsIn = dir > 0 ? 'is-entering-next' : 'is-entering-prev';
    const clsOut = dir > 0 ? 'is-leaving-next' : 'is-leaving-prev';
    inner.classList.add(clsIn);
    slideGhost.classList.add(clsOut);
    spaceSlideCleanupTimer = setTimeout(() => {
      slideGhost?.remove();
      inner.classList.remove('is-entering-next', 'is-entering-prev');
      spaceSlideCleanupTimer = null;
    }, 280);
  }

  const rememberedId = state.activeTabBySpace?.[idx];
  const remembered = rememberedId
    ? state.tabs.find(t => t.id === rememberedId && (t.favorite || t.space === idx))
    : null;
  let target = remembered;
  if (!target && (state.settings.startupBehavior || 'ntp') === 'restore') {
    const activeInSpace = state.tabs
      .filter(t => t.space === idx && t.active)
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
    const firstRegular = state.tabs.find(t => !t.favorite && t.space === idx) || null;
    target = activeInSpace || firstRegular;
  }
  if (target) {
    selectTab(target.id, 'left');
  } else {
    clearViewport('left');
    updateNavState();
  }
  if (typeof syncNewTabPage === 'function') syncNewTabPage();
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
  switchSpace(nextIdx, { dir: step });
  document.querySelector('.space-dot-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

let pointerInSidebar = false;
let pointerInTopChrome = false;
let hoveredSplitPanel = 'left';
let lastMouseNavAt = 0;

function handleMouseNavCommand(dir) {
  const now = performance.now();
  if (now - lastMouseNavAt <= 150) return;
  lastMouseNavAt = now;

  if (dir === 'back' || dir === 'forward') {
    const align = state.settings?.sidebarAlignment || 'left';
    if (align === 'top' ? pointerInTopChrome : (pointerInSidebar && !state.sidebarCollapsed)) {
      stepActiveSpace(dir === 'back' ? -1 : 1);
      return;
    }
    const peek = document.getElementById('peek-overlay');
    if (peek && peek.classList.contains('show')) {
      const pwv = document.getElementById('peek-webview');
      if (pwv) {
        try {
          if (dir === 'back' && pwv.canGoBack()) pwv.goBack();
          else if (dir === 'forward' && pwv.canGoForward()) pwv.goForward();
        } catch {}
      }
      return;
    }
    const panel = state.splitMode ? hoveredSplitPanel : getFocusedPanel();
    const wv = getActiveWebview(panel) || getActiveWebview(getFocusedPanel());
    if (wv) {
      try {
        if (dir === 'back' && wv.canGoBack()) wv.goBack();
        else if (dir === 'forward' && wv.canGoForward()) wv.goForward();
      } catch {}
    }
    return;
  }

  if (dir === 'reload') {
    const peek = document.getElementById('peek-overlay');
    if (peek && peek.classList.contains('show')) {
      const pwv = document.getElementById('peek-webview');
      if (pwv) { try { pwv.reload(); } catch {} }
      return;
    }
    const panel = state.splitMode ? hoveredSplitPanel : getFocusedPanel();
    const wv = getActiveWebview(panel) || getActiveWebview(getFocusedPanel());
    if (wv) { try { wv.reload(); } catch {} }
  }
}

function setupSidebarSpaceNavigation() {
  const sidebar = document.getElementById('sidebar');
  const leftPanel = document.getElementById('left-panel');
  const rightPanel = document.getElementById('right-panel');
  if (leftPanel) {
    leftPanel.addEventListener('pointerenter', () => { hoveredSplitPanel = 'left'; });
    leftPanel.addEventListener('pointermove', () => { hoveredSplitPanel = 'left'; });
  }
  if (rightPanel) {
    rightPanel.addEventListener('pointerenter', () => { hoveredSplitPanel = 'right'; });
    rightPanel.addEventListener('pointermove', () => { hoveredSplitPanel = 'right'; });
  }

  // Global Mouse4/Mouse5 fallback outside sidebar / top-chrome (e.g. NTP, internal apps, modals)
  window.addEventListener('mousedown', e => {
    if (e.button === 3 || e.button === 4) {
      if (e.target.closest?.('#sidebar, #top-chrome')) return;
      e.preventDefault();
    }
  });
  window.addEventListener('mouseup', e => {
    if (e.button === 3 || e.button === 4) {
      if (e.target.closest?.('#sidebar, #top-chrome')) return;
      e.preventDefault();
      handleMouseNavCommand(e.button === 3 ? 'back' : 'forward');
    }
  });
  window.addEventListener('auxclick', e => {
    if (e.button === 3 || e.button === 4) {
      if (e.target.closest?.('#sidebar, #top-chrome')) return;
      e.preventDefault();
    }
  });

  // Windows WM_APPCOMMAND + guest BrowserBack/BrowserForward/before-mouse-event
  window.api.receive('mouse-nav-command', dir => {
    handleMouseNavCommand(dir);
  });

  if (!sidebar) return;

  sidebar.addEventListener('pointerenter', () => { pointerInSidebar = true; });
  sidebar.addEventListener('pointermove', () => { pointerInSidebar = true; });
  sidebar.addEventListener('pointerleave', () => { pointerInSidebar = false; });

  // Mouse side buttons (Back = 3, Forward = 4) over sidebar switch spaces
  sidebar.addEventListener('mousedown', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
      lastMouseNavAt = performance.now();
      stepActiveSpace(e.button === 3 ? -1 : 1);
    }
  });
  sidebar.addEventListener('mouseup', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
      lastMouseNavAt = performance.now();
    }
  });
  sidebar.addEventListener('auxclick', e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
    }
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
