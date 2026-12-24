// =============================================
// AERO BROWSER — Popover Panels Renderers
// =============================================

function togglePopover(id) {
  const panel = document.getElementById(id);
  if (!panel) return;
  const isOpen = panel.classList.contains('show');
  closeAllPopovers();
  if (!isOpen) panel.classList.add('show');
}

function closeAllPopovers() {
  document.querySelectorAll('.popover-panel').forEach(p => p.classList.remove('show'));
}

function renderHistoryPanel() {
  const list = document.getElementById('history-list');
  if (!list) return;
  list.innerHTML = '';

  if (state.history.length === 0) {
    list.innerHTML = '<div class="popover-empty">Aucun historique</div>';
    return;
  }

  state.history.slice(0, 30).forEach(h => {
    const el = document.createElement('div');
    el.className = 'history-item';

    const icon = document.createElement('div');
    icon.className = 'history-item-icon';
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
    el.appendChild(icon);

    const text = document.createElement('div');
    text.className = 'history-item-text';
    text.innerText = h.title || h.url;
    el.appendChild(text);

    const time = document.createElement('div');
    time.className = 'history-item-time';
    time.innerText = formatTimeAgo(h.timestamp);
    el.appendChild(time);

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
      folderBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
      folderBtn.addEventListener('click', e => {
        e.stopPropagation();
        window.api.send('show-download-in-folder', dl.id);
      });
      actions.appendChild(folderBtn);
    } else if (dl.state === 'cancelled') {
      status.innerText = 'Annulé';
    } else if (dl.state === 'interrupted') {
      status.innerText = 'Échoué';
    }

    info.appendChild(status);
    el.appendChild(info);
    el.appendChild(actions);
    list.appendChild(el);
  });
}
