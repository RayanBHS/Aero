// =============================================
// AERO BROWSER — Réglages (Sidebar gauche · D.A. Animelink sans bordures)
// =============================================

let activeSettingsPane = 'general';

function hexToRgbString(hex) {
  const clean = String(hex || '#6366f1').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return '99,102,241';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function buildPillSelectors() {
  document.querySelectorAll('#settings-modal .selecteur-pilule[data-pills-for]').forEach(container => {
    const selectId = container.dataset.pillsFor;
    const select = document.getElementById(selectId);
    if (!select) return;
    container.innerHTML = '';
    [...select.options].forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'selecteur-pilule__choix';
      btn.dataset.value = opt.value;
      btn.textContent = opt.textContent;
      btn.addEventListener('click', () => {
        if (select.disabled || select.value === opt.value) return;
        select.value = opt.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        syncSettingsVisualControls();
      });
      container.appendChild(btn);
    });
    select.addEventListener('change', syncSettingsVisualControls);
  });
}

function syncThemeColorPreviewUI() {
  const activeSpace = SPACES[state.activeSpace];
  const currentHex = (activeSpace?.bgColor || state.settings.sidebarColor || '#44415a').toLowerCase();
  const hexLabel = document.getElementById('setting-sidebar-hex');
  if (hexLabel) hexLabel.textContent = currentHex.toUpperCase();
  const themeHint = document.getElementById('setting-theme-space-hint');
  if (themeHint) {
    themeHint.textContent = activeSpace
      ? `Couleur propre à l’espace « ${activeSpace.name} »`
      : 'Le contraste du texte s’ajuste de lui-même';
  }
  document.querySelectorAll('#settings-modal .theme-swatch-btn[data-color]').forEach(btn => {
    const active = btn.dataset.color.toLowerCase() === currentHex;
    btn.classList.toggle('est-choisie', active);
    btn.classList.toggle('active', active);
  });
}

function syncSettingsVisualControls() {
  // 1. Sync capsule pill selectors (.selecteur-pilule) with hidden <select> elements
  document.querySelectorAll('#settings-modal .selecteur-pilule[data-pills-for]').forEach(container => {
    const select = document.getElementById(container.dataset.pillsFor);
    if (!select) return;
    container.classList.toggle('is-disabled', select.disabled);
    container.querySelectorAll('.selecteur-pilule__choix').forEach(btn => {
      const active = btn.dataset.value === select.value;
      btn.classList.toggle('is-actif', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.disabled = select.disabled;
    });
  });

  // 2. Sidebar frame color swatches & live hex readout (per active space)
  syncThemeColorPreviewUI();

  // 3. Aero Shield live summary line
  const shieldSummary = document.getElementById('settings-shield-summary');
  if (shieldSummary) {
    const level = state.settings.adBlockerEnabled === false ? 'disabled' : (state.settings.adBlockerLevel || 'standard');
    const count = state.stats?.blockedCount || 0;
    if (level === 'disabled') {
      shieldSummary.textContent = 'Filtrage désactivé sur tous les sites';
    } else if (level === 'strict') {
      shieldSummary.textContent = `Publicités, traqueurs et témoins bloqués · ${count} bloqué${count > 1 ? 's' : ''}`;
    } else {
      shieldSummary.textContent = `Publicités et traqueurs bloqués · ${count} bloqué${count > 1 ? 's' : ''}`;
    }
  }

  // 4. Dependent rows dimming (Tab Sleep & Auto-Archive)
  const suspendOn = Boolean(document.getElementById('setting-tab-suspend')?.checked);
  document.getElementById('setting-suspend-time')?.toggleAttribute('disabled', !suspendOn);
  document.getElementById('setting-live-limit')?.toggleAttribute('disabled', !suspendOn);
  document.getElementById('row-suspend-time')?.classList.toggle('est-estompee', !suspendOn);
  document.getElementById('row-live-limit')?.classList.toggle('est-estompee', !suspendOn);

  const archiveOn = Boolean(document.getElementById('setting-archive-toggle')?.checked);
  document.getElementById('setting-archive-time')?.toggleAttribute('disabled', !archiveOn);
  document.getElementById('row-archive-time')?.classList.toggle('est-estompee', !archiveOn);

  const spellOn = Boolean(document.getElementById('setting-spellcheck')?.checked);
  document.getElementById('setting-spellcheck-langs')?.toggleAttribute('disabled', !spellOn);
  document.getElementById('row-spellcheck-langs')?.classList.toggle('est-estompee', !spellOn);

  // 5. AI status & GitHub updater repo badge
  if (typeof syncAiSettingsUI === 'function') syncAiSettingsUI();
  if (typeof syncDownloadsAutoPopupUI === 'function') syncDownloadsAutoPopupUI();
  if (typeof refreshDownloadDirUI === 'function') refreshDownloadDirUI();
  const repoBadge = document.getElementById('settings-repo-badge');
  if (repoBadge) repoBadge.textContent = state.settings.updateRepo || 'RayanBHS/Aero';
  if (typeof updatePasswordsCountUI === 'function') updatePasswordsCountUI();
  if (typeof renderShieldWhitelistSettings === 'function') renderShieldWhitelistSettings();
  if (typeof renderShortcutsSettings === 'function') renderShortcutsSettings();
}

function refreshDownloadDirUI() {
  const el = document.getElementById('settings-download-dir-val');
  const resetBtn = document.getElementById('btn-reset-download-dir');
  if (!el || !window.api?.invoke) return;
  window.api.invoke('get-download-dir').then(info => {
    if (!info || !info.path) return;
    el.textContent = info.path;
    el.title = info.path;
    if (resetBtn) resetBtn.classList.toggle('hidden', !info.isCustom);
  }).catch(() => {});
}

let latestUpdateInfo = null;

function applyUpdateInfoToUI(info) {
  if (!info) return;
  latestUpdateInfo = info;
  const verEl = document.getElementById('settings-engine-versions');
  if (verEl && info.appVersion && info.electronVersion) {
    const chromeMajor = String(info.chromeVersion || '').split('.')[0];
    verEl.textContent = `Aero v${info.appVersion} · Electron ${info.electronVersion}${chromeMajor ? ` · Chromium ${chromeMajor}` : ''}`;
  }
  const railFoot = document.getElementById('settings-rail-version') || document.querySelector('.reglages-rail__pied');
  if (railFoot && info.appVersion && info.electronVersion) {
    railFoot.textContent = `Aero v${info.appVersion} · Electron ${info.electronVersion}`;
  }
  const badge = document.getElementById('settings-update-badge');
  const installBtn = document.getElementById('btn-install-update');
  const checkBtn = document.getElementById('btn-check-updates');
  if (badge) {
    if (info.status === 'checking') badge.textContent = 'Recherche…';
    else if (info.status === 'downloading') badge.textContent = `Téléchargement ${info.progress || 0}%`;
    else if (info.status === 'downloaded') badge.textContent = `v${info.availableVersion || '?'} prête`;
    else if (info.status === 'available') {
      if (info.availableVersion) badge.textContent = `v${info.availableVersion} dispo`;
      else if (info.latestElectron) badge.textContent = `Electron ${info.latestElectron} dispo`;
      else badge.textContent = 'Mise à jour dispo';
    } else if (info.status === 'error') {
      if (info.errorKind === 'offline') badge.textContent = 'Hors-ligne';
      else if (info.errorKind === 'not-found') badge.textContent = 'Fichier 404';
      else if (info.errorKind === 'integrity') badge.textContent = 'Intégrité';
      else badge.textContent = 'Erreur MàJ';
    } else badge.textContent = 'À jour';
    badge.title = info.message || '';
  }
  if (installBtn) installBtn.classList.toggle('hidden', info.status !== 'downloaded');
  if (checkBtn) checkBtn.disabled = info.status === 'checking' || info.status === 'downloading';

  const hasUpdate = info.status === 'available' || info.status === 'downloading' || info.status === 'downloaded';
  const isReady = info.status === 'downloaded';
  const isDownloading = info.status === 'downloading';
  const pct = Math.max(0, Math.min(100, Math.round(info.progress || 0)));
  const verLabel = info.availableVersion ? `v${info.availableVersion}` : (info.latestElectron ? `Electron ${info.latestElectron}` : '');
  const tip = isReady
    ? `Mise à jour ${verLabel ? `${verLabel} ` : ''}prête — cliquer pour redémarrer`
    : isDownloading
      ? `Téléchargement de la mise à jour (${pct}%)`
      : `Mise à jour disponible${verLabel ? ` (${verLabel})` : ''} — cliquer pour installer`;

  const syncChromeUpdateBtn = (id, labelText) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.toggle('hidden', !hasUpdate);
    btn.classList.toggle('is-ready', isReady);
    btn.classList.toggle('is-downloading', isDownloading);
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
    const lbl = btn.querySelector('.chrome-update-label');
    if (lbl && hasUpdate) lbl.textContent = labelText;
  };

  syncChromeUpdateBtn(
    'sidebar-update-btn',
    isDownloading ? `${pct}%` : 'MàJ'
  );
  syncChromeUpdateBtn(
    'top-update-btn',
    isReady
      ? 'Mettre à jour'
      : isDownloading
        ? `MàJ ${pct}%`
        : (info.availableVersion ? `MàJ v${info.availableVersion}` : 'Mise à jour')
  );

  // Sync Settings progress bar
  const settingsProg = document.getElementById('settings-update-progress');
  const settingsFill = document.getElementById('settings-update-progress-fill');
  if (settingsProg) settingsProg.classList.toggle('hidden', !isDownloading);
  if (settingsFill) settingsFill.style.width = `${isDownloading ? Math.max(4, pct) : 0}%`;

  // Sync dedicated Update Popover
  const popVer = document.getElementById('update-pop-version');
  const popStatus = document.getElementById('update-pop-status');
  const popProg = document.getElementById('update-pop-progress');
  const popFill = document.getElementById('update-pop-progress-fill');
  const popAction = document.getElementById('update-pop-action');
  const popLater = document.getElementById('update-pop-later');

  if (popVer) {
    if (info.appVersion && info.availableVersion) {
      popVer.textContent = `v${info.appVersion} → v${info.availableVersion}`;
    } else if (info.availableVersion) {
      popVer.textContent = `v${info.availableVersion}`;
    } else if (info.latestElectron) {
      popVer.textContent = `Electron ${info.latestElectron}`;
    } else if (info.appVersion) {
      popVer.textContent = `v${info.appVersion}`;
    } else {
      popVer.textContent = '';
    }
  }
  if (popStatus) {
    if (isReady) {
      popStatus.textContent = 'Prête à être installée. Aero redémarrera pour appliquer la mise à jour.';
    } else if (isDownloading) {
      popStatus.textContent = `Téléchargement en cours… ${pct}%`;
    } else if (info.status === 'available') {
      popStatus.textContent = info.isPackaged
        ? 'Une nouvelle version d’Aero Browser est prête à être téléchargée.'
        : 'Une nouvelle version est disponible sur GitHub Releases.';
    } else if (info.status === 'checking') {
      popStatus.textContent = 'Vérification des mises à jour…';
    } else if (info.status === 'error') {
      popStatus.textContent = info.message || 'Serveur de mise à jour injoignable.';
    } else {
      popStatus.textContent = 'Aero Browser est à jour.';
    }
  }
  if (popProg) popProg.classList.toggle('hidden', !(isDownloading || isReady));
  if (popFill) popFill.style.width = `${isReady ? 100 : (isDownloading ? Math.max(4, pct) : 0)}%`;
  if (popAction) {
    popAction.disabled = isDownloading || info.status === 'checking';
    if (isReady) popAction.textContent = 'Installer et redémarrer';
    else if (isDownloading) popAction.textContent = `Téléchargement ${pct}%`;
    else if (info.status === 'available' && info.isPackaged) popAction.textContent = 'Télécharger';
    else if (info.status === 'available') popAction.textContent = 'Voir les détails';
    else if (info.status === 'error') popAction.textContent = 'Réessayer';
    else popAction.textContent = 'Paramètres';
  }
  if (popLater) {
    popLater.textContent = isReady ? 'Plus tard' : 'Fermer';
  }
}

function renderSettingsSpacesList() {
  const container = document.getElementById('settings-spaces-list');
  if (!container) return;
  container.innerHTML = '';

  SPACES.forEach((space, idx) => {
    const row = document.createElement('div');
    row.className = `settings-space-row ${idx === state.activeSpace ? 'is-current' : ''}`;

    const emojiBtn = document.createElement('button');
    emojiBtn.type = 'button';
    emojiBtn.className = 'space-emoji-btn';
    emojiBtn.title = 'Choisir un smiley pour cet espace';
    if (space.icon) {
      emojiBtn.textContent = space.icon;
    } else {
      const dot = document.createElement('span');
      dot.className = 'space-emoji-fallback-dot';
      dot.style.background = space.color || '#6366f1';
      emojiBtn.appendChild(dot);
    }
    emojiBtn.addEventListener('click', () => {
      if (typeof openEmojiModal === 'function') openEmojiModal(idx);
    });
    row.appendChild(emojiBtn);

    const bgInput = document.createElement('input');
    bgInput.type = 'color';
    bgInput.className = 'space-bg-dot-input';
    bgInput.value = space.bgColor || state.settings.sidebarColor || '#44415a';
    bgInput.title = 'Couleur du cadre de cet espace';
    bgInput.setAttribute('aria-label', `Couleur du cadre de ${space.name}`);
    bgInput.addEventListener('input', e => {
      space.bgColor = e.target.value;
      if (idx === state.activeSpace) {
        const mainBg = document.getElementById('setting-sidebar-color');
        if (mainBg) mainBg.value = space.bgColor;
        state.settings.sidebarColor = space.bgColor;
        applySidebarTheme(space.bgColor);
        saveSettings();
        syncThemeColorPreviewUI();
      }
      saveSpaces();
    });
    row.appendChild(bgInput);

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.className = 'space-color-dot-input';
    colorInput.value = space.color || '#6366f1';
    colorInput.title = 'Couleur d’accent de l’espace';
    colorInput.setAttribute('aria-label', `Couleur d’accent de ${space.name}`);
    let spaceColorRaf = 0;
    colorInput.addEventListener('input', e => {
      space.color = e.target.value;
      space.rgb = hexToRgbString(space.color);
      const fallbackDot = emojiBtn.querySelector('.space-emoji-fallback-dot');
      if (fallbackDot) fallbackDot.style.background = space.color;
      if (idx === state.activeSpace && !spaceColorRaf) {
        spaceColorRaf = requestAnimationFrame(() => {
          spaceColorRaf = 0;
          applySpaceColor(idx);
        });
      }
      saveSpaces();
    });
    colorInput.addEventListener('change', () => {
      renderSpaceDots();
      if (idx === state.activeSpace) applySpaceColor(idx);
    });
    row.appendChild(colorInput);

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'space-inline-name';
    nameInput.value = space.name;
    nameInput.maxLength = 40;
    nameInput.spellcheck = false;
    nameInput.setAttribute('aria-label', 'Nom de l’espace');
    nameInput.addEventListener('change', () => {
      const next = nameInput.value.trim();
      if (!next) {
        nameInput.value = space.name;
        return;
      }
      space.name = next;
      renderSpaceDots();
      if (idx === state.activeSpace) updateGroupHeaderTitle();
      saveSpaces();
    });
    row.appendChild(nameInput);

    const currentProf = PROFILES.find(p => p.id === (space.profile || '')) || PROFILES[0];
    const profBtn = document.createElement('button');
    profBtn.type = 'button';
    profBtn.className = 'espace-profil-select espace-profil-btn';
    profBtn.title = 'Choisir le profil de session';
    const profLabel = document.createElement('span');
    profLabel.textContent = currentProf.label;
    profBtn.appendChild(profLabel);
    const chevron = document.createElement('span');
    chevron.className = 'espace-profil-chevron';
    chevron.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    profBtn.appendChild(chevron);
    profBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof openSpaceProfileModal === 'function') openSpaceProfileModal(idx, { anchorEl: profBtn });
    });
    row.appendChild(profBtn);

    if (SPACES.length > 1) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'space-inline-delete';
      delBtn.title = 'Supprimer cet espace';
      delBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      delBtn.addEventListener('click', async () => {
        const ok = await showAeroConfirm({
          title: `Supprimer l’espace « ${space.name} » ?`,
          message: 'Ses onglets seront fermés. Vos favoris seront conservés.',
          confirmLabel: 'Supprimer',
          danger: true
        });
        if (!ok) return;
        state.tabs.filter(t => !t.favorite && t.space === idx).forEach(t => {
          document.querySelector(`webview[data-id="${t.id}"]`)?.remove();
        });
        state.tabs = state.tabs.filter(t => t.favorite || t.space !== idx);
        state.folders = state.folders.filter(f => f.space !== idx);
        state.tabs.forEach(t => {
          if (t.space === idx) t.space = 0;
          else if (t.space > idx) t.space--;
        });
        state.folders.forEach(f => {
          if (f.space > idx) f.space--;
        });
        SPACES.splice(idx, 1);
        if (typeof reindexActiveTabBySpaceOnDelete === 'function') reindexActiveTabBySpaceOnDelete(idx);
        const nextActive = Math.min(state.activeSpace, SPACES.length - 1);
        state.activeSpace = -1;
        saveSpaces();
        saveFolders();
        saveTabs();
        renderSpaceDots();
        switchSpace(nextActive);
        renderSettingsSpacesList();
      });
      row.appendChild(delBtn);
    }

    container.appendChild(row);
  });
}

function switchSettingsPane(paneId) {
  activeSettingsPane = paneId;
  const searchInput = document.getElementById('settings-search-input');
  if (searchInput && searchInput.value) {
    searchInput.value = '';
    filterSettingsQuery('');
  }
  document.querySelectorAll('#settings-modal .prefs-nav-btn[data-pane]').forEach(btn => {
    const active = btn.dataset.pane === paneId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('#settings-modal .prefs-pane[data-pane]').forEach(pane => {
    pane.classList.toggle('active', pane.dataset.pane === paneId);
  });
  const scrollWrap = document.getElementById('prefs-content-scroll');
  if (scrollWrap) scrollWrap.scrollTop = 0;
  if (paneId === 'passwords') {
    if (typeof loadPasswords === 'function' && typeof renderPasswordsList === 'function') {
      loadPasswords().then(() => renderPasswordsList());
    }
  } else {
    if (typeof resetPasswordsSessionState === 'function') resetPasswordsSessionState();
    if (paneId === 'ai' && typeof refreshAiStatus === 'function') refreshAiStatus();
    if (paneId === 'import' && typeof initBrowserImporterUI === 'function') initBrowserImporterUI();
  }
}

function filterSettingsQuery(rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  const root = document.getElementById('settings-modal');
  const emptyState = document.getElementById('prefs-search-empty');
  if (!root) return;

  root.classList.toggle('is-filtering', Boolean(query));
  if (!query) {
    root.querySelectorAll('.setting-item, .reglages-section, .prefs-pane').forEach(el => {
      el.classList.remove('filter-hidden');
    });
    if (emptyState) emptyState.classList.add('hidden');
    root.querySelectorAll('.prefs-pane[data-pane]').forEach(pane => {
      pane.classList.toggle('active', pane.dataset.pane === activeSettingsPane);
    });
    return;
  }

  let totalMatches = 0;
  root.querySelectorAll('.prefs-pane[data-pane]').forEach(pane => {
    let paneMatches = 0;
    pane.querySelectorAll('.reglages-section').forEach(sec => {
      let secMatches = 0;
      sec.querySelectorAll('.setting-item').forEach(item => {
        const hit = item.textContent.toLowerCase().includes(query);
        item.classList.toggle('filter-hidden', !hit);
        if (hit) secMatches++;
      });
      sec.classList.toggle('filter-hidden', secMatches === 0);
      paneMatches += secMatches;
    });
    pane.classList.toggle('active', paneMatches > 0);
    pane.classList.toggle('filter-hidden', paneMatches === 0);
    totalMatches += paneMatches;
  });

  if (emptyState) emptyState.classList.toggle('hidden', totalMatches > 0);
}

function openSettingsModal(pane = null) {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  modal.classList.add('show');
  switchSettingsPane(pane || activeSettingsPane || 'general');
  syncSettingsVisualControls();
  renderSettingsSpacesList();
  if (typeof renderExtensionsList === 'function') renderExtensionsList();
  window.api.invoke('get-update-info').then(info => {
    if (info) applyUpdateInfoToUI(info);
  }).catch(() => {});
}

function setupSettingsUI() {
  buildPillSelectors();

  // Left Sidebar categories
  document.querySelectorAll('#settings-modal .prefs-nav-btn[data-pane]').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsPane(btn.dataset.pane));
  });

  // Search filter
  document.getElementById('settings-search-input')?.addEventListener('input', e => {
    filterSettingsQuery(e.target.value);
  });

  // Theme swatches -> drive #setting-sidebar-color
  const colorInput = document.getElementById('setting-sidebar-color');
  document.querySelectorAll('#settings-modal .theme-swatch-btn[data-color]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!colorInput) return;
      colorInput.value = btn.dataset.color;
      colorInput.dispatchEvent(new Event('input', { bubbles: true }));
      syncSettingsVisualControls();
    });
  });
  colorInput?.addEventListener('input', syncThemeColorPreviewUI);

  // Sync toggles with dependent rows
  ['setting-tab-suspend', 'setting-archive-toggle', 'shield-toggle-input'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', syncSettingsVisualControls);
  });

  // Add Space button
  document.getElementById('settings-add-space-btn')?.addEventListener('click', () => {
    document.getElementById('add-space-btn')?.click();
    renderSettingsSpacesList();
  });

  // Quick shortcut from General -> Import pane
  document.getElementById('btn-open-import-pane')?.addEventListener('click', () => {
    switchSettingsPane('import');
  });

  syncSettingsVisualControls();
}
