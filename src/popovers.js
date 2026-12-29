// =============================================
// AERO BROWSER — Popover Panels Renderers
// =============================================

function ensurePopoverBackdropBound() {
  const backdrop = document.getElementById('popover-backdrop');
  if (!backdrop || backdrop.dataset.bound) return backdrop;
  backdrop.dataset.bound = 'true';
  backdrop.addEventListener('mousedown', () => closeAllPopovers());
  backdrop.addEventListener('click', () => closeAllPopovers());
  backdrop.addEventListener('contextmenu', e => {
    e.preventDefault();
    closeAllPopovers();
  });
  return backdrop;
}

function togglePopover(id, anchor = null, opts = {}) {
  const panel = document.getElementById(id);
  if (!panel) return;
  const isOpen = panel.classList.contains('show');
  const nextKey = opts && typeof opts.anchorKey === 'string' ? opts.anchorKey : '';
  const switchingAnchor = isOpen && nextKey && panel.dataset.anchorKey !== nextKey;
  closeAllPopovers();
  if (!isOpen || switchingAnchor) {
    if (nextKey) panel.dataset.anchorKey = nextKey;
    if (anchor instanceof Element) {
      const rect = anchor.getBoundingClientRect();
      panel.classList.remove('anchor-left');
      panel.classList.add('show');
      if (rect.width > 0 && rect.height > 0) {
        const panelWidth = panel.offsetWidth || 320;
        panel.style.top = `${Math.round(rect.bottom + 6)}px`;
        panel.style.bottom = 'auto';
        if (rect.left < window.innerWidth / 2) {
          const left = Math.max(12, Math.min(Math.round(rect.left), window.innerWidth - panelWidth - 12));
          panel.style.left = `${left}px`;
          panel.style.right = 'auto';
        } else if (rect.right - panelWidth < 12) {
          panel.style.left = '12px';
          panel.style.right = 'auto';
        } else {
          panel.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
          panel.style.left = 'auto';
        }
      }
    } else {
      panel.classList.toggle('anchor-left', anchor === 'left');
      panel.classList.add('show');
    }
    const backdrop = ensurePopoverBackdropBound();
    if (backdrop) backdrop.classList.add('show');
  }
}

function closeAllPopovers() {
  document.querySelectorAll('.popover-panel').forEach(p => {
    p.classList.remove('show', 'anchor-left');
    delete p.dataset.anchorKey;
    p.style.top = '';
    p.style.bottom = '';
    p.style.left = '';
    p.style.right = '';
  });
  const backdrop = document.getElementById('popover-backdrop');
  if (backdrop) backdrop.classList.remove('show');
}

let historyPanelMode = 'all';
let historySearchQuery = '';

function getHistoryDateLabel(ts) {
  if (!Number.isFinite(ts)) return 'Plus ancien';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 24 * 60 * 60 * 1000;
  const startWeek = startToday - 6 * 24 * 60 * 60 * 1000;
  if (ts >= startToday) return 'Aujourd’hui';
  if (ts >= startYesterday) return 'Hier';
  if (ts >= startWeek) return 'Cette semaine';
  return 'Plus ancien';
}

function bindHistoryPanelControls() {
  const tabAll = document.getElementById('history-tab-all');
  const tabClosed = document.getElementById('history-tab-closed');
  const searchInp = document.getElementById('history-search-input');

  if (tabAll && !tabAll.dataset.bound) {
    tabAll.dataset.bound = 'true';
    tabAll.addEventListener('click', () => {
      historyPanelMode = 'all';
      renderHistoryPanel();
    });
  }
  if (tabClosed && !tabClosed.dataset.bound) {
    tabClosed.dataset.bound = 'true';
    tabClosed.addEventListener('click', () => {
      historyPanelMode = 'closed';
      renderHistoryPanel();
    });
  }
  if (searchInp && !searchInp.dataset.bound) {
    searchInp.dataset.bound = 'true';
    searchInp.addEventListener('input', e => {
      historySearchQuery = e.target.value || '';
      renderHistoryPanel();
    });
  }
}

function makeHistoryIconEl(url, favicon) {
  const icon = document.createElement('div');
  icon.className = 'history-item-icon';
  const isFile = typeof url === 'string' && url.startsWith('file://');
  const fileSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const globeSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  if (isFile) {
    icon.innerHTML = fileSvg;
  } else if (typeof renderSiteFaviconInto === 'function') {
    renderSiteFaviconInto(icon, url, { favicon: favicon || null, fallbackHtml: globeSvg });
  } else {
    icon.innerHTML = globeSvg;
  }
  return icon;
}

function renderHistoryPanel() {
  bindHistoryPanelControls();
  const list = document.getElementById('history-list');
  if (!list) return;

  const tabAll = document.getElementById('history-tab-all');
  const tabClosed = document.getElementById('history-tab-closed');
  const searchInp = document.getElementById('history-search-input');
  const clearBtn = document.getElementById('clear-history-btn');
  if (tabAll) {
    const active = historyPanelMode === 'all';
    tabAll.classList.toggle('is-active', active);
    tabAll.setAttribute('aria-selected', String(active));
  }
  if (tabClosed) {
    const active = historyPanelMode === 'closed';
    tabClosed.classList.toggle('is-active', active);
    tabClosed.setAttribute('aria-selected', String(active));
  }
  if (searchInp && searchInp.value !== historySearchQuery) {
    searchInp.value = historySearchQuery;
  }
  if (clearBtn) {
    clearBtn.style.display = historyPanelMode === 'all' ? '' : 'none';
  }

  list.innerHTML = '';
  const needle = historySearchQuery.trim().toLowerCase();

  if (historyPanelMode === 'closed') {
    const closed = Array.isArray(state.closedTabs) ? state.closedTabs : [];
    const items = closed
      .map((entry, idx) => ({ entry, idx }))
      .reverse()
      .filter(({ entry }) => !needle || `${entry.title || ''} ${entry.url || ''}`.toLowerCase().includes(needle));
    if (!items.length) {
      list.innerHTML = `<div class="popover-empty">${needle ? 'Aucun résultat' : 'Aucun onglet récemment fermé'}</div>`;
      return;
    }
    for (const { entry, idx } of items) {
      const el = document.createElement('div');
      el.className = 'history-item';
      el.appendChild(makeHistoryIconEl(entry.url, entry.favicon));

      const text = document.createElement('div');
      text.className = 'history-item-text';
      text.innerText = entry.title || entry.url;
      el.appendChild(text);

      const badge = document.createElement('div');
      badge.className = 'history-item-time';
      badge.innerText = 'Rouvrir';
      el.appendChild(badge);

      el.addEventListener('click', () => {
        const targetSpace = Number.isInteger(entry.space) && entry.space >= 0 && entry.space < SPACES.length
          ? entry.space
          : state.activeSpace;
        const t = createNewTab(entry.url, Boolean(entry.pinned), targetSpace, entry.title, Boolean(entry.favorite));
        if (entry.pinnedUrl) t.pinnedUrl = entry.pinnedUrl;
        if (entry.folderId) t.folderId = entry.folderId;
        state.closedTabs.splice(idx, 1);
        selectTab(t.id, 'left');
        closeAllPopovers();
      });
      list.appendChild(el);
    }
    return;
  }

  const filtered = state.history.filter(h =>
    !needle || `${h.title || ''} ${h.url || ''}`.toLowerCase().includes(needle)
  );
  if (filtered.length === 0) {
    list.innerHTML = `<div class="popover-empty">${needle ? 'Aucun résultat' : 'Aucun historique'}</div>`;
    return;
  }

  let lastGroup = '';
  filtered.slice(0, 80).forEach(h => {
    const grp = getHistoryDateLabel(h.timestamp);
    if (grp !== lastGroup) {
      lastGroup = grp;
      const hdr = document.createElement('div');
      hdr.className = 'history-date-group';
      hdr.textContent = grp;
      list.appendChild(hdr);
    }

    const el = document.createElement('div');
    el.className = 'history-item';
    el.appendChild(makeHistoryIconEl(h.url, h.favicon));

    const text = document.createElement('div');
    text.className = 'history-item-text';
    text.innerText = h.title || h.url;
    el.appendChild(text);

    const time = document.createElement('div');
    time.className = 'history-item-time';
    time.innerText = formatTimeAgo(h.timestamp);
    el.appendChild(time);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-item-del';
    delBtn.title = 'Supprimer de l’historique';
    delBtn.setAttribute('aria-label', 'Supprimer de l’historique');
    delBtn.textContent = '×';
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      const idx = state.history.indexOf(h);
      if (idx !== -1) {
        state.history.splice(idx, 1);
        if (typeof saveHistory === 'function') saveHistory();
        renderHistoryPanel();
      }
    });
    el.appendChild(delBtn);

    el.addEventListener('click', () => {
      const t = createNewTab(h.url, false, state.activeSpace, h.title);
      selectTab(t.id, 'left');
      closeAllPopovers();
    });

    list.appendChild(el);
  });
}

function updateShieldPanel() {
  const bc = document.getElementById('shield-blocked-count');
  const ts = document.getElementById('shield-time-saved');
  const sd = document.getElementById('shield-domains');
  if (bc) bc.innerText = state.stats.blockedCount.toLocaleString();
  if (ts) {
    const s = state.stats.timeSavedSeconds;
    ts.innerText = s < 60 ? s + 's' : Math.round(s / 60) + 'min';
  }
  // Get blocklist count from main process
  window.api.invoke('get-initial-stats').then(data => {
    if (sd && data && data.blocklistSize) sd.innerText = data.blocklistSize.toLocaleString();
  }).catch(() => {});
  if (typeof refreshShieldSiteInfo === 'function') refreshShieldSiteInfo();
}

function updateShieldStatusUI(active) {
  const statusText = document.getElementById('shield-status-text');
  const container = document.getElementById('shield-status-container');
  const level = !active ? 'disabled' : (state.settings.adBlockerLevel || 'standard');
  document.querySelectorAll('#shield-mode-pills .shield-mode-pill').forEach(btn => {
    const isCurrent = btn.dataset.level === level;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', String(isCurrent));
  });
  if (!statusText || !container) return;
  if (active) {
    statusText.innerText = level === 'strict' ? 'Blocage strict activé' : 'Blocage standard activé';
    container.style.background = 'rgba(52,199,89,.12)';
    container.style.borderColor = 'transparent';
    container.style.color = '#34c759';
    container.querySelector('svg').style.stroke = '#34c759';
  } else {
    statusText.innerText = 'Blocage désactivé';
    container.style.background = 'rgba(255,69,58,.12)';
    container.style.borderColor = 'transparent';
    container.style.color = '#ff6b6b';
    container.querySelector('svg').style.stroke = '#ff6b6b';
  }
}

function renderDownloadsPanel() {
  const list = document.getElementById('downloads-list');
  if (!list) return;
  list.innerHTML = '';

  if (state.downloads.length === 0) {
    list.innerHTML = '<div class="popover-empty">Aucun téléchargement récent</div>';
    return;
  }

  state.downloads.slice(0, 15).forEach(dl => {
    const el = document.createElement('div');
    el.className = 'download-item';

    const icon = document.createElement('div');
    icon.className = 'download-item-icon';
    icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
    el.appendChild(icon);

    const info = document.createElement('div');
    info.className = 'download-item-info';

    const name = document.createElement('div');
    name.className = 'download-item-name';
    name.innerText = dl.filename;
    name.title = dl.filename;
    info.appendChild(name);

    const status = document.createElement('div');
    status.className = 'download-item-status';

    const actions = document.createElement('div');
    actions.className = 'download-actions';

    if (dl.state === 'progressing') {
      const progressContainer = document.createElement('div');
      progressContainer.className = 'download-progress-container';
      const progressBar = document.createElement('div');
      progressBar.className = 'download-progress-bar';
      const percent = dl.totalBytes > 0 ? Math.round((dl.receivedBytes / dl.totalBytes) * 100) : 0;
      progressBar.style.width = percent + '%';
      progressContainer.appendChild(progressBar);
      info.appendChild(progressContainer);

      const sizeStr = formatBytes(dl.receivedBytes) + ' sur ' + formatBytes(dl.totalBytes);
      status.innerText = dl.paused ? `En pause — ${sizeStr}` : `${percent}% — ${sizeStr}`;

      const pauseBtn = document.createElement('button');
      pauseBtn.className = 'download-action-btn';
      pauseBtn.title = dl.paused ? 'Reprendre' : 'Mettre en pause';
      pauseBtn.innerHTML = dl.paused
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>'
        : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/></svg>';
      pauseBtn.addEventListener('click', e => {
        e.stopPropagation();
        window.api.send(dl.paused ? 'resume-download' : 'pause-download', dl.id);
      });
      actions.appendChild(pauseBtn);

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'download-action-btn';
      cancelBtn.title = 'Annuler';
      cancelBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      cancelBtn.addEventListener('click', e => {
        e.stopPropagation();
        window.api.send('cancel-download', dl.id);
      });
      actions.appendChild(cancelBtn);
    } else if (dl.state === 'completed') {
      status.innerText = 'Terminé — ' + formatBytes(dl.receivedBytes);

      el.addEventListener('click', () => {
        window.api.send('open-download', dl.id);
      });
      el.style.cursor = 'pointer';

      const folderBtn = document.createElement('button');
      folderBtn.className = 'download-action-btn';
      folderBtn.title = 'Afficher dans le dossier';
      folderBtn.setAttribute('aria-label', 'Afficher dans le dossier');
      folderBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
      folderBtn.addEventListener('click', e => {
        e.stopPropagation();
        window.api.send('show-download-in-folder', dl.id);
      });
      actions.appendChild(folderBtn);

      const delFileBtn = document.createElement('button');
      delFileBtn.className = 'download-action-btn download-action-btn--danger';
      delFileBtn.dataset.dlAction = 'delete-file';
      delFileBtn.title = 'Supprimer le fichier téléchargé';
      delFileBtn.setAttribute('aria-label', 'Supprimer le fichier téléchargé');
      delFileBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
      delFileBtn.addEventListener('click', async e => {
        e.stopPropagation();
        const res = await window.api.invoke('delete-download-file', dl.id).catch(() => null);
        if (res?.ok) {
          state.downloads = state.downloads.filter(x => x.id !== dl.id);
          renderDownloadsPanel();
          if (typeof showToast === 'function') showToast(res.deletedFile ? 'Fichier supprimé' : 'Entrée supprimée');
        }
      });
      actions.appendChild(delFileBtn);

      const rmEntryBtn = document.createElement('button');
      rmEntryBtn.className = 'download-action-btn';
      rmEntryBtn.dataset.dlAction = 'remove-entry';
      rmEntryBtn.title = 'Retirer de la liste';
      rmEntryBtn.setAttribute('aria-label', 'Retirer de la liste');
      rmEntryBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      rmEntryBtn.addEventListener('click', async e => {
        e.stopPropagation();
        await window.api.invoke('remove-download-entry', dl.id).catch(() => null);
        state.downloads = state.downloads.filter(x => x.id !== dl.id);
        renderDownloadsPanel();
      });
      actions.appendChild(rmEntryBtn);
    } else if (dl.state === 'cancelled' || dl.state === 'interrupted') {
      status.innerText = dl.state === 'cancelled' ? 'Annulé' : 'Échoué';
      const rmEntryBtn = document.createElement('button');
      rmEntryBtn.className = 'download-action-btn';
      rmEntryBtn.dataset.dlAction = 'remove-entry';
      rmEntryBtn.title = 'Retirer de la liste';
      rmEntryBtn.setAttribute('aria-label', 'Retirer de la liste');
      rmEntryBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      rmEntryBtn.addEventListener('click', async e => {
        e.stopPropagation();
        await window.api.invoke('remove-download-entry', dl.id).catch(() => null);
        state.downloads = state.downloads.filter(x => x.id !== dl.id);
        renderDownloadsPanel();
      });
      actions.appendChild(rmEntryBtn);
    }

    info.appendChild(status);
    el.appendChild(info);
    el.appendChild(actions);
    list.appendChild(el);
  });
}

// =============================================
// IN-APP AERO PERMISSION PROMPT
// =============================================
let activePermissionReqId = null;
const PERM_ICONS = {
  media: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>',
  geolocation: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  notifications: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  'clipboard-read': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>'
};

function showPermissionPrompt({ reqId, host = '', permission = 'media', label = '' }) {
  const prompt = document.getElementById('permission-prompt');
  if (!prompt || !reqId) return;
  activePermissionReqId = reqId;
  const iconEl = document.getElementById('perm-prompt-icon');
  const hostEl = document.getElementById('perm-prompt-host');
  const labelEl = document.getElementById('perm-prompt-label');
  if (iconEl) iconEl.innerHTML = PERM_ICONS[permission] || PERM_ICONS.media;
  if (hostEl) hostEl.textContent = host || 'Ce site';
  if (labelEl) labelEl.textContent = label || permission;
  const pwdPrompt = document.getElementById('password-prompt');
  prompt.classList.toggle('is-stacked', Boolean(pwdPrompt && !pwdPrompt.classList.contains('hidden')));
  prompt.classList.remove('hidden');
}

function respondPermissionPrompt(decision = 'deny') {
  const prompt = document.getElementById('permission-prompt');
  const reqId = activePermissionReqId;
  activePermissionReqId = null;
  prompt?.classList.add('hidden');
  prompt?.classList.remove('is-stacked');
  if (reqId && window.api?.send) {
    window.api.send('permission-response', { reqId, decision });
  }
}

function setupPermissionPrompt() {
  document.getElementById('perm-prompt-close')?.addEventListener('click', () => respondPermissionPrompt('deny'));
  document.getElementById('perm-prompt-deny')?.addEventListener('click', () => respondPermissionPrompt('deny'));
  document.getElementById('perm-prompt-session')?.addEventListener('click', () => respondPermissionPrompt('session'));
  document.getElementById('perm-prompt-always')?.addEventListener('click', () => respondPermissionPrompt('always'));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activePermissionReqId) {
      respondPermissionPrompt('deny');
    }
  });
  window.api?.receive?.('permission-request', payload => {
    if (payload?.reqId) showPermissionPrompt(payload);
  });
}

function syncDownloadsAutoPopupUI() {
  const enabled = state.settings.downloadAutoOpenPopup !== false;
  const chk = document.getElementById('setting-download-auto-popup');
  if (chk) chk.checked = enabled;
  const btn = document.getElementById('downloads-autopop-btn');
  if (btn) {
    btn.classList.toggle('is-muted', !enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    btn.title = enabled
      ? 'Popup automatique activée (cliquer pour masquer)'
      : 'Popup automatique désactivée (cliquer pour activer)';
  }
}

// =============================================
// IN-APP AERO PDF DOWNLOAD CHOICE PROMPT
// =============================================
let activePdfDownloadPromptId = null;

function showPdfDownloadPrompt({ promptId, filename = 'Document.pdf', host = '', totalBytes = 0 } = {}) {
  const prompt = document.getElementById('pdf-download-prompt');
  if (!prompt || !promptId) return;
  activePdfDownloadPromptId = promptId;
  const nameEl = document.getElementById('pdf-dl-prompt-name');
  const metaEl = document.getElementById('pdf-dl-prompt-meta');
  if (nameEl) nameEl.textContent = filename;
  const parts = [];
  if (host) parts.push(host);
  if (totalBytes > 0 && typeof formatBytes === 'function') parts.push(formatBytes(totalBytes));
  if (metaEl) metaEl.textContent = parts.length ? parts.join(' · ') : 'Ouvrir dans le lecteur intégré ou enregistrer sur le PC';
  prompt.classList.remove('hidden');
}

function respondPdfDownloadPrompt(action = 'cancel') {
  const prompt = document.getElementById('pdf-download-prompt');
  const promptId = activePdfDownloadPromptId;
  activePdfDownloadPromptId = null;
  prompt?.classList.add('hidden');
  if (promptId && window.api?.send) {
    window.api.send('pdf-download-decision', { promptId, action });
  }
}

function setupPdfDownloadPrompt() {
  document.getElementById('pdf-dl-prompt-close')?.addEventListener('click', () => respondPdfDownloadPrompt('cancel'));
  document.getElementById('pdf-dl-prompt-save')?.addEventListener('click', () => respondPdfDownloadPrompt('download'));
  document.getElementById('pdf-dl-prompt-view')?.addEventListener('click', () => respondPdfDownloadPrompt('view'));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activePdfDownloadPromptId) {
      respondPdfDownloadPrompt('cancel');
    }
  });
  window.api?.receive?.('pdf-download-prompt', payload => {
    if (payload?.promptId) showPdfDownloadPrompt(payload);
  });
}
