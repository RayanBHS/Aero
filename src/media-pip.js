// =============================================
// AERO BROWSER — Media Controller, Tab Mute & Floating PiP
// =============================================

let currentMediaTabId = null;
let activePipTabId = null;
const pipTabs = new Set();
const mediaSessions = new Map();
const dismissedMediaTabs = new Set();
let mediaPollTimer = null;
let lastMediaPollAt = 0;
let mediaExpiryTimer = null;
const MEDIA_PAUSE_EXPIRE_MS = 30000;

let lastPipMetaKey = '';
let pipEventsBound = false;

const MEDIA_ICON_PLAY = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
const MEDIA_ICON_PAUSE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/></svg>';
const MEDIA_ICON_VOL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
const MEDIA_ICON_MUTED = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
const MEDIA_ICON_NOTE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
const MEDIA_ICON_PREV = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="19 20 9 12 19 4 19 20"/><rect x="5" y="5" width="2.2" height="14" rx="1"/></svg>';
const MEDIA_ICON_NEXT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"/><rect x="16.8" y="5" width="2.2" height="14" rx="1"/></svg>';
const MEDIA_ICON_PIP = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="7" rx="1"/></svg>';
const MEDIA_ICON_CLOSE = '<svg width="10" height="10" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

function cleanMediaTitle(raw) {
  return String(raw || '')
    .replace(/^\(\d+\)\s+/, '')
    .replace(/\s+[-–—|]\s*(YouTube|Spotify|SoundCloud|Twitch|Deezer|Apple Music)$/i, '')
    .trim();
}

function getWebviewForTab(tabId) {
  return tabId ? document.querySelector(`webview[data-id="${tabId}"]`) : null;
}

function getGuestIdForTab(tabId) {
  const wv = getWebviewForTab(tabId);
  if (!wv) return null;
  try {
    const id = wv.getWebContentsId();
    return Number.isSafeInteger(id) ? id : null;
  } catch {
    return null;
  }
}

function getTabHostname(tab) {
  try {
    return new URL(tab?.url || '').hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function upsertMediaSession(tab, patch = {}) {
  if (!tab) return null;
  const now = Date.now();
  const prev = mediaSessions.get(tab.id) || {
    playing: false,
    title: cleanMediaTitle(tab.title) || 'Média',
    artist: getTabHostname(tab),
    artwork: tab.favicon || '',
    currentTime: 0,
    duration: 0,
    hasVideo: false,
    muted: state.mutedTabs.has(tab.id),
    pausedAt: now,
    updatedAt: now
  };
  const next = {
    ...prev,
    ...patch,
    updatedAt: now
  };
  if (next.playing) {
    next.pausedAt = null;
  } else if (!Object.prototype.hasOwnProperty.call(patch, 'pausedAt')) {
    next.pausedAt = Number.isFinite(prev.pausedAt) ? prev.pausedAt : now;
  }
  if (!next.title) next.title = cleanMediaTitle(tab.title) || 'Média';
  if (!next.artist) next.artist = getTabHostname(tab);
  if (!next.artwork && tab.favicon) next.artwork = tab.favicon;
  mediaSessions.set(tab.id, next);
  return next;
}

function pruneExpiredPausedMedia(now = Date.now()) {
  let removed = false;
  for (const id of [...mediaSessions.keys()]) {
    if (!state.tabs.some(t => t.id === id)) {
      mediaSessions.delete(id);
      state.audibleTabs.delete(id);
      removed = true;
    }
  }
  if (mediaSessions.size <= 1) {
    if (removed) {
      currentMediaTabId = pickActiveMediaTabId();
      updateSidebarAudioPlayer();
      ensureMediaPolling();
    }
    return removed;
  }

  const expiredPaused = [];
  for (const [id, info] of mediaSessions.entries()) {
    const isPlaying = Boolean(info.playing || state.audibleTabs.has(id));
    if (isPlaying || activePipTabId === id) continue;
    if (Number.isFinite(info.pausedAt) && now - info.pausedAt >= MEDIA_PAUSE_EXPIRE_MS) {
      expiredPaused.push({ id, pausedAt: info.pausedAt });
    }
  }
  expiredPaused.sort((a, b) => a.pausedAt - b.pausedAt);

  for (const entry of expiredPaused) {
    // Always keep at least the last remaining audio session
    if (mediaSessions.size <= 1) break;
    mediaSessions.delete(entry.id);
    removed = true;
  }

  if (removed) {
    currentMediaTabId = pickActiveMediaTabId();
    updateSidebarAudioPlayer();
    ensureMediaPolling();
    ensureMediaExpiryTimer();
  }
  return removed;
}

function ensureMediaExpiryTimer() {
  const hasPausedMulti = mediaSessions.size > 1 && [...mediaSessions.entries()].some(([id, info]) =>
    !info.playing && !state.audibleTabs.has(id) && activePipTabId !== id
  );
  if (hasPausedMulti && !mediaExpiryTimer) {
    mediaExpiryTimer = setInterval(() => {
      pruneExpiredPausedMedia();
    }, 1000);
  } else if (!hasPausedMulti && mediaExpiryTimer) {
    clearInterval(mediaExpiryTimer);
    mediaExpiryTimer = null;
  }
}

function getOrderedMediaEntries() {
  const entries = [];
  for (const [id, info] of mediaSessions.entries()) {
    const tab = state.tabs.find(t => t.id === id);
    if (tab) entries.push({ tab, session: info });
  }
  entries.sort((a, b) => {
    const aPlay = (a.session.playing || state.audibleTabs.has(a.tab.id)) ? 1 : 0;
    const bPlay = (b.session.playing || state.audibleTabs.has(b.tab.id)) ? 1 : 0;
    if (aPlay !== bPlay) return bPlay - aPlay;
    return (b.session.updatedAt || 0) - (a.session.updatedAt || 0);
  });
  return entries;
}

function pickActiveMediaTabId() {
  if (currentMediaTabId && state.audibleTabs.has(currentMediaTabId) && state.tabs.some(t => t.id === currentMediaTabId)) {
    return currentMediaTabId;
  }
  for (const id of state.audibleTabs) {
    if (state.tabs.some(t => t.id === id)) return id;
  }
  if (currentMediaTabId && mediaSessions.has(currentMediaTabId) && state.tabs.some(t => t.id === currentMediaTabId)) {
    return currentMediaTabId;
  }
  let bestId = null;
  let bestAt = -1;
  for (const [id, info] of mediaSessions.entries()) {
    if (!state.tabs.some(t => t.id === id)) continue;
    if ((info.updatedAt || 0) >= bestAt) {
      bestAt = info.updatedAt || 0;
      bestId = id;
    }
  }
  return bestId;
}

function isMediaUiVisible() {
  if (document.getElementById('media-manager-panel')?.classList.contains('show')) return true;
  if (document.getElementById('top-media-panel')?.classList.contains('show')) return true;
  const isTopTabs = Boolean(document.getElementById('app-shell')?.classList.contains('tabs-top'));
  if (!isTopTabs && !document.getElementById('sidebar')?.classList.contains('collapsed')) {
    const card = document.getElementById('audio-mini-player');
    if (card && !card.classList.contains('hidden')) return true;
  }
  return false;
}

function ensureMediaPolling() {
  const hasPlaying = state.audibleTabs.size > 0;
  if (hasPlaying && !mediaPollTimer) {
    mediaPollTimer = setInterval(() => {
      if (state.audibleTabs.size === 0) {
        clearInterval(mediaPollTimer);
        mediaPollTimer = null;
        return;
      }
      if (document.hidden) return;
      const now = Date.now();
      const minGap = isMediaUiVisible() ? 900 : 4000;
      if (now - lastMediaPollAt < minGap) return;
      lastMediaPollAt = now;
      const mgrOpen = document.getElementById('media-manager-panel')?.classList.contains('show');
      if (mgrOpen) {
        for (const id of state.audibleTabs) refreshMediaState(id);
      } else if (currentMediaTabId) {
        refreshMediaState(currentMediaTabId);
      }
    }, 1000);
  } else if (!hasPlaying && mediaPollTimer) {
    clearInterval(mediaPollTimer);
    mediaPollTimer = null;
  }
}

async function refreshMediaState(tabId) {
  if (!tabId || dismissedMediaTabs.has(tabId)) return null;
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return null;
  const guestId = getGuestIdForTab(tabId);
  if (!Number.isSafeInteger(guestId)) return null;
  try {
    const info = await window.api.invoke('get-media-state', guestId);
    if (dismissedMediaTabs.has(tabId)) return null;
    if (!info || !state.tabs.some(t => t.id === tabId)) return null;
    if (!info.hasMedia && !state.audibleTabs.has(tabId)) return null;
    upsertMediaSession(tab, {
      playing: Boolean(info.playing || state.audibleTabs.has(tabId)),
      title: info.title || cleanMediaTitle(tab.title),
      artist: info.artist || getTabHostname(tab),
      artwork: info.artwork || tab.favicon || '',
      currentTime: info.currentTime || 0,
      duration: info.duration || 0,
      hasVideo: Boolean(info.hasVideo),
      muted: Boolean(info.muted || state.mutedTabs.has(tabId))
    });
    updateSidebarAudioPlayer();
    return info;
  } catch {
    return null;
  }
}

function attachMediaListenersToWebview(wv, tab) {
  wv.addEventListener('media-started-playing', () => {
    dismissedMediaTabs.delete(tab.id);
    state.audibleTabs.add(tab.id);
    currentMediaTabId = tab.id;
    upsertMediaSession(tab, { playing: true, title: cleanMediaTitle(tab.title) });
    renderTabs();
    updateSidebarAudioPlayer();
    refreshMediaState(tab.id);
    ensureMediaPolling();
    ensureMediaExpiryTimer();
  });
  wv.addEventListener('media-paused', () => {
    state.audibleTabs.delete(tab.id);
    if (dismissedMediaTabs.has(tab.id)) {
      renderTabs();
      ensureMediaPolling();
      return;
    }
    upsertMediaSession(tab, { playing: false, pausedAt: Date.now() });
    // Keep currentMediaTabId & controller visible so the user can resume playback
    if (state.audibleTabs.size > 0 && currentMediaTabId === tab.id) {
      currentMediaTabId = [...state.audibleTabs][0];
    }
    renderTabs();
    updateSidebarAudioPlayer();
    refreshMediaState(tab.id);
    ensureMediaPolling();
    ensureMediaExpiryTimer();
  });
}

function toggleTabMute(tabId) {
  const wv = getWebviewForTab(tabId);
  const nextMuted = !state.mutedTabs.has(tabId);
  if (nextMuted) state.mutedTabs.add(tabId);
  else state.mutedTabs.delete(tabId);
  if (wv) {
    try { wv.setAudioMuted(nextMuted); } catch {}
  }
  const tab = state.tabs.find(t => t.id === tabId);
  if (tab && mediaSessions.has(tabId)) upsertMediaSession(tab, { muted: nextMuted });
  renderTabs();
  updateSidebarAudioPlayer();
}

function renderArtworkInto(el, artwork, fallbackFav) {
  if (!el) return;
  const src = artwork || fallbackFav || '';
  if (!src) {
    if (el.dataset.src !== '') {
      el.dataset.src = '';
      el.innerHTML = MEDIA_ICON_NOTE;
    }
    return;
  }
  if (el.dataset.src === src && el.querySelector('img')) return;
  el.dataset.src = src;
  el.innerHTML = '';
  const img = document.createElement('img');
  img.alt = '';
  img.src = src;
  img.onerror = () => {
    el.dataset.src = '';
    el.innerHTML = MEDIA_ICON_NOTE;
  };
  el.appendChild(img);
}

function syncMediaCardDOM(prefix, tab, session) {
  const titleEl = document.getElementById(`${prefix}-title`);
  const artistEl = document.getElementById(`${prefix}-artist`);
  const artEl = document.getElementById(`${prefix}-art`);
  const playBtn = document.getElementById(`${prefix}-play`);
  const muteBtn = document.getElementById(`${prefix}-mute`);
  const pipBtn = document.getElementById(`${prefix}-pip`);
  const progEl = document.getElementById(`${prefix}-progress`);
  const fillEl = document.getElementById(`${prefix}-progress-fill`);

  const title = session?.title || cleanMediaTitle(tab.title) || 'Lecture en cours';
  const artist = session?.artist || getTabHostname(tab);
  const playing = Boolean(session?.playing || state.audibleTabs.has(tab.id));
  const muted = state.mutedTabs.has(tab.id);
  const isPip = activePipTabId === tab.id;
  const pct = (session?.duration > 0 && Number.isFinite(session.currentTime))
    ? Math.max(0, Math.min(100, (session.currentTime / session.duration) * 100))
    : 0;

  if (titleEl) titleEl.textContent = title;
  if (artistEl) artistEl.textContent = artist;
  renderArtworkInto(artEl, session?.artwork, tab.favicon);

  if (playBtn) {
    playBtn.innerHTML = playing ? MEDIA_ICON_PAUSE : MEDIA_ICON_PLAY;
    playBtn.title = playing ? 'Mettre en pause' : 'Reprendre la lecture';
    playBtn.setAttribute('aria-label', playing ? 'Mettre en pause' : 'Reprendre la lecture');
  }
  if (muteBtn) {
    muteBtn.innerHTML = muted ? MEDIA_ICON_MUTED : MEDIA_ICON_VOL;
    muteBtn.title = muted ? 'Réactiver le son' : 'Couper le son';
    muteBtn.classList.toggle('muted', muted);
  }
  if (pipBtn) {
    const canPip = Boolean(isPip || session?.hasVideo === true);
    pipBtn.disabled = !canPip;
    pipBtn.classList.toggle('is-disabled', !canPip);
    pipBtn.classList.toggle('is-active', isPip);
    pipBtn.title = isPip
      ? 'Quitter le Picture-in-Picture'
      : (canPip ? 'Picture-in-Picture' : 'Aucune vidéo disponible');
  }
  if (progEl) {
    progEl.setAttribute('aria-valuenow', String(Math.round(pct)));
    progEl.classList.toggle('is-indeterminate', !(session?.duration > 0));
  }
  if (fillEl) {
    fillEl.style.width = `${pct.toFixed(1)}%`;
  }
}

function renderMediaManagerPanel() {
  const panel = document.getElementById('media-manager-panel');
  const listEl = document.getElementById('media-manager-list');
  const countEl = document.getElementById('media-manager-count');
  const pauseAllBtn = document.getElementById('media-manager-pause-all');
  if (!panel || !listEl) return;

  const entries = getOrderedMediaEntries();
  if (countEl) countEl.textContent = String(entries.length);
  if (pauseAllBtn) pauseAllBtn.classList.toggle('hidden', state.audibleTabs.size === 0);

  if (!entries.length) {
    panel.classList.remove('show');
    listEl.innerHTML = '';
    return;
  }

  listEl.innerHTML = '';
  for (const { tab, session } of entries) {
    const playing = Boolean(session?.playing || state.audibleTabs.has(tab.id));
    const muted = state.mutedTabs.has(tab.id);
    const isPip = activePipTabId === tab.id;
    const pct = (session?.duration > 0 && Number.isFinite(session.currentTime))
      ? Math.max(0, Math.min(100, (session.currentTime / session.duration) * 100))
      : 0;

    const card = document.createElement('div');
    card.className = `media-mgr-item${playing ? ' is-playing' : ' is-paused'}`;
    card.dataset.tabId = tab.id;

    const head = document.createElement('div');
    head.className = 'media-card-head';

    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'media-card-jump';
    jump.title = 'Aller à cet onglet';
    jump.addEventListener('click', () => {
      currentMediaTabId = tab.id;
      if (typeof closeAllPopovers === 'function') closeAllPopovers();
      jumpToMediaTab(tab.id);
    });

    const art = document.createElement('span');
    art.className = 'media-card-art';
    renderArtworkInto(art, session?.artwork, tab.favicon);
    jump.appendChild(art);

    const meta = document.createElement('span');
    meta.className = 'media-card-meta';
    const titleEl = document.createElement('span');
    titleEl.className = 'media-card-title';
    titleEl.textContent = session?.title || cleanMediaTitle(tab.title) || 'Média';
    const artistEl = document.createElement('span');
    artistEl.className = 'media-card-artist';
    artistEl.textContent = session?.artist || getTabHostname(tab);
    meta.appendChild(titleEl);
    meta.appendChild(artistEl);
    jump.appendChild(meta);

    if (playing) {
      const dot = document.createElement('span');
      dot.className = 'media-mgr-status-dot';
      dot.title = 'En lecture';
      jump.appendChild(dot);
    }
    head.appendChild(jump);

    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'media-card-dismiss';
    dismiss.title = 'Fermer ce lecteur';
    dismiss.setAttribute('aria-label', 'Fermer ce lecteur');
    dismiss.innerHTML = MEDIA_ICON_CLOSE;
    dismiss.addEventListener('click', e => {
      e.stopPropagation();
      dismissMediaSession(tab.id);
    });
    head.appendChild(dismiss);
    card.appendChild(head);

    const prog = document.createElement('div');
    prog.className = 'media-progress';
    prog.setAttribute('role', 'slider');
    prog.setAttribute('aria-valuemin', '0');
    prog.setAttribute('aria-valuemax', '100');
    prog.setAttribute('aria-valuenow', String(Math.round(pct)));
    const fill = document.createElement('div');
    fill.className = 'media-progress-fill';
    fill.style.width = `${pct.toFixed(1)}%`;
    prog.appendChild(fill);
    prog.addEventListener('click', e => {
      e.stopPropagation();
      const rect = prog.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      sendMediaControl(tab.id, 'seek', ratio);
    });
    card.appendChild(prog);

    const controls = document.createElement('div');
    controls.className = 'media-card-controls';

    const makeCtrl = (html, title, cls, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `media-ctrl-btn${cls ? ' ' + cls : ''}`;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.innerHTML = html;
      b.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };

    controls.appendChild(makeCtrl(
      muted ? MEDIA_ICON_MUTED : MEDIA_ICON_VOL,
      muted ? 'Réactiver le son' : 'Couper le son',
      muted ? 'muted' : '',
      () => toggleTabMute(tab.id)
    ));

    const transport = document.createElement('div');
    transport.className = 'media-card-transport';
    transport.appendChild(makeCtrl(MEDIA_ICON_PREV, 'Précédent / -10 s', '', () => sendMediaControl(tab.id, 'prev')));
    transport.appendChild(makeCtrl(
      playing ? MEDIA_ICON_PAUSE : MEDIA_ICON_PLAY,
      playing ? 'Mettre en pause' : 'Reprendre la lecture',
      'is-play',
      () => sendMediaControl(tab.id, 'toggle-play')
    ));
    transport.appendChild(makeCtrl(MEDIA_ICON_NEXT, 'Suivant / +10 s', '', () => sendMediaControl(tab.id, 'next')));
    controls.appendChild(transport);

    const canPip = Boolean(isPip || session?.hasVideo === true);
    const pipCtrl = makeCtrl(
      MEDIA_ICON_PIP,
      isPip ? 'Quitter le Picture-in-Picture' : (canPip ? 'Picture-in-Picture' : 'Aucune vidéo disponible'),
      `${isPip ? 'is-active' : ''}${!canPip ? ' is-disabled' : ''}`.trim(),
      () => {
        if (activePipTabId === tab.id) exitPip();
        else enterPipForTab(tab.id);
      }
    );
    pipCtrl.disabled = !canPip;
    controls.appendChild(pipCtrl);

    card.appendChild(controls);
    listEl.appendChild(card);
  }
}

function updateSidebarAudioPlayer() {
  const player = document.getElementById('audio-mini-player');
  const topBtn = document.getElementById('top-media-btn');
  const topCard = document.getElementById('top-media-card');
  const topPanel = document.getElementById('top-media-panel');
  const mgrPanel = document.getElementById('media-manager-panel');

  const targetId = pickActiveMediaTabId();
  currentMediaTabId = targetId;
  const tab = targetId ? state.tabs.find(t => t.id === targetId) : null;

  if (!tab) {
    player?.classList.add('hidden');
    topBtn?.classList.add('hidden');
    topBtn?.classList.remove('is-playing');
    topPanel?.classList.remove('show');
    mgrPanel?.classList.remove('show');
    ensureMediaExpiryTimer();
    return;
  }

  const session = mediaSessions.get(tab.id) || upsertMediaSession(tab);
  const playing = Boolean(session?.playing || state.audibleTabs.has(tab.id));
  const totalSessions = mediaSessions.size;
  const showMultiBtn = totalSessions > 1;

  for (const [btnId, countId] of [
    ['audio-player-all-btn', 'audio-player-all-count'],
    ['top-media-all-btn', 'top-media-all-count']
  ]) {
    const b = document.getElementById(btnId);
    const c = document.getElementById(countId);
    if (b) b.classList.toggle('hidden', !showMultiBtn);
    if (c) c.textContent = String(totalSessions);
  }

  if (player) {
    player.classList.toggle('is-paused', !playing);
    player.classList.remove('hidden');
    syncMediaCardDOM('audio-player', tab, session);
  }
  if (topCard) {
    topCard.classList.toggle('is-paused', !playing);
    syncMediaCardDOM('top-media', tab, session);
  }
  if (topBtn) {
    topBtn.classList.remove('hidden');
    topBtn.classList.toggle('is-playing', playing);
    topBtn.title = showMultiBtn
      ? `Gestionnaire audio (${totalSessions})`
      : (playing ? `En lecture : ${session?.title || tab.title}` : `En pause : ${session?.title || tab.title}`);
  }
  if (mgrPanel?.classList.contains('show')) {
    renderMediaManagerPanel();
  }
  ensureMediaExpiryTimer();

  // Sync OS PiP window metadata & placeholder if active
  if (activePipTabId) {
    const pipTab = state.tabs.find(t => t.id === activePipTabId);
    const pipSession = pipTab ? (mediaSessions.get(activePipTabId) || upsertMediaSession(pipTab)) : null;
    const pipTitleStr = String(pipTab ? (pipSession?.title || cleanMediaTitle(pipTab.title) || 'Picture-in-Picture') : 'Picture-in-Picture').slice(0, 200);
    const pipPlaying = Boolean(pipTab && (pipSession?.playing || state.audibleTabs.has(activePipTabId)));
    const pipMuted = state.mutedTabs.has(activePipTabId);
    const placeholderTitle = document.getElementById('aero-pip-placeholder-title');
    if (placeholderTitle) placeholderTitle.textContent = pipTitleStr;
    const metaKey = JSON.stringify({ title: pipTitleStr, playing: pipPlaying, muted: pipMuted });
    if (metaKey !== lastPipMetaKey) {
      lastPipMetaKey = metaKey;
      window.api.send('sync-pip-meta', { title: pipTitleStr, playing: pipPlaying, muted: pipMuted });
    }
    syncPipPlaceholder();
  }
}

async function sendMediaControl(tabId, action, value = undefined, opts = {}) {
  if (!tabId) return { ok: false };
  const guestId = getGuestIdForTab(tabId);
  if (!Number.isSafeInteger(guestId)) return { ok: false };
  const payload = { id: guestId, action };
  if (value !== undefined) payload.value = value;
  try {
    const res = await window.api.invoke('media-control', payload);
    const silent = opts.silent === true || dismissedMediaTabs.has(tabId);
    if (action === 'toggle-play' && res?.ok && !silent) {
      const tab = state.tabs.find(t => t.id === tabId);
      if (tab) {
        if (res.playing) state.audibleTabs.add(tabId);
        else state.audibleTabs.delete(tabId);
        upsertMediaSession(tab, { playing: Boolean(res.playing) });
        renderTabs();
        updateSidebarAudioPlayer();
        ensureMediaPolling();
      }
    }
    if (!silent) setTimeout(() => refreshMediaState(tabId), 120);
    return res || { ok: false };
  } catch {
    return { ok: false };
  }
}

function applyPipCaptureAspect(aspect) {
  const safe = Math.max(0.45, Math.min(2.6, Number(aspect) || (16 / 9)));
  const longEdge = 960;
  const w = safe >= 1 ? longEdge : Math.round(longEdge * safe);
  const h = safe >= 1 ? Math.round(longEdge / safe) : longEdge;
  const root = document.documentElement;
  root.style.setProperty('--pip-capture-w', `${w}px`);
  root.style.setProperty('--pip-capture-h', `${h}px`);
}

function syncPipPlaceholder() {
  const el = document.getElementById('aero-pip-placeholder');
  if (!el) return;
  const show = Boolean(activePipTabId && activePanes().some(p => state.activeTabId[p] === activePipTabId));
  el.classList.toggle('hidden', !show);
  if (show) {
    const pipTab = state.tabs.find(t => t.id === activePipTabId);
    const pipSession = pipTab ? mediaSessions.get(activePipTabId) : null;
    const titleEl = document.getElementById('aero-pip-placeholder-title');
    if (titleEl && pipTab) {
      titleEl.textContent = pipSession?.title || cleanMediaTitle(pipTab.title) || 'Fenêtre vidéo active au-dessus du bureau';
    }
  }
}

async function enterPipForTab(tabId) {
  if (!tabId) return false;
  if (activePipTabId === tabId) return true;
  if (mediaSessions.get(tabId)?.hasVideo === false) {
    if (typeof showToast === 'function') showToast('Aucune vidéo détectée pour le Picture-in-Picture');
    return false;
  }
  if (activePipTabId && activePipTabId !== tabId) {
    await exitPip();
  }
  const wv = getWebviewForTab(tabId);
  const guestId = getGuestIdForTab(tabId);
  if (!wv || !Number.isSafeInteger(guestId)) return false;

  const tab = state.tabs.find(t => t.id === tabId);
  const session = tab ? (mediaSessions.get(tabId) || upsertMediaSession(tab)) : null;
  const title = String(tab ? (session?.title || cleanMediaTitle(tab.title) || 'Picture-in-Picture') : 'Picture-in-Picture').slice(0, 200);
  const playing = Boolean(session?.playing || state.audibleTabs.has(tabId));
  const muted = state.mutedTabs.has(tabId);

  try {
    const ok = await window.api.invoke('toggle-pip', { id: guestId, enable: true, title, playing, muted });
    if (!ok) {
      if (typeof showToast === 'function') showToast('Aucune vidéo détectée pour le Picture-in-Picture');
      return false;
    }
  } catch {
    return false;
  }

  activePipTabId = tabId;
  pipTabs.add(tabId);
  lastPipMetaKey = JSON.stringify({ title, playing, muted });
  applyPipCaptureAspect(16 / 9);
  wv.classList.remove('offscreen-tab');
  wv.classList.add('is-pip-webview');
  wv.inert = true;
  syncPipPlaceholder();
  updateSidebarAudioPlayer();
  return true;
}

async function exitPip(opts = {}) {
  const prevId = activePipTabId;
  activePipTabId = null;
  lastPipMetaKey = '';
  pipTabs.clear();
  syncPipPlaceholder();

  if (!prevId) return true;
  const wv = getWebviewForTab(prevId);
  const guestId = getGuestIdForTab(prevId);
  if (!opts.skipMainInvoke && Number.isSafeInteger(guestId)) {
    try {
      await window.api.invoke('toggle-pip', { id: guestId, enable: false });
    } catch {}
  }
  if (wv) {
    wv.classList.remove('is-pip-webview');
    const isVisible = activePanes().some(p => state.activeTabId[p] === prevId);
    if (isVisible) {
      wv.classList.remove('offscreen-tab');
      wv.inert = false;
    } else {
      wv.classList.add('offscreen-tab');
      wv.inert = true;
    }
  }
  updateSidebarAudioPlayer();
  return true;
}

function cleanupMediaForTab(tabId) {
  if (!tabId) return;
  if (activePipTabId === tabId) exitPip();
  dismissedMediaTabs.delete(tabId);
  mediaSessions.delete(tabId);
  state.audibleTabs.delete(tabId);
  pipTabs.delete(tabId);
  if (currentMediaTabId === tabId) {
    currentMediaTabId = pickActiveMediaTabId();
  }
  updateSidebarAudioPlayer();
  ensureMediaPolling();
}

function dismissMediaSession(tabId) {
  if (!tabId) return;
  dismissedMediaTabs.add(tabId);
  if (activePipTabId === tabId) exitPip();
  if (state.audibleTabs.has(tabId)) {
    sendMediaControl(tabId, 'toggle-play', undefined, { silent: true }).catch(() => {});
  }
  state.audibleTabs.delete(tabId);
  mediaSessions.delete(tabId);
  if (currentMediaTabId === tabId) {
    currentMediaTabId = pickActiveMediaTabId();
  }
  renderTabs();
  updateSidebarAudioPlayer();
  ensureMediaPolling();
  ensureMediaExpiryTimer();
}

function dismissMediaController() {
  dismissMediaSession(currentMediaTabId);
}

function pauseAllMediaSessions() {
  for (const id of [...state.audibleTabs]) {
    sendMediaControl(id, 'toggle-play').catch(() => {});
    const tab = state.tabs.find(t => t.id === id);
    state.audibleTabs.delete(id);
    if (tab) upsertMediaSession(tab, { playing: false, pausedAt: Date.now() });
  }
  renderTabs();
  updateSidebarAudioPlayer();
  ensureMediaPolling();
  ensureMediaExpiryTimer();
}

function handleAutoPipOnSwitch(outgoingTabId, incomingTabId) {
  if (incomingTabId && activePipTabId === incomingTabId) {
    exitPip();
    return;
  }
  if (state.settings.autoPipEnabled === false) return;
  if (outgoingTabId && state.audibleTabs.has(outgoingTabId)) {
    const stillVisible = activePanes().some(p => state.activeTabId[p] === outgoingTabId);
    if (!stillVisible) {
      const info = mediaSessions.get(outgoingTabId);
      if (info && info.hasVideo === false) return;
      enterPipForTab(outgoingTabId);
    }
  }
}

function jumpToMediaTab(tabId) {
  if (!tabId) return;
  const tab = state.tabs.find(t => t.id === tabId);
  if (!tab) return;
  if (activePipTabId === tabId) exitPip();
  if (!tab.favorite && tab.space !== state.activeSpace) switchSpace(tab.space);
  selectTab(tab.id);
}

function bindMediaCardActions(prefix) {
  document.getElementById(`${prefix}-jump`)?.addEventListener('click', () => {
    if (currentMediaTabId) {
      if (typeof closeAllPopovers === 'function') closeAllPopovers();
      jumpToMediaTab(currentMediaTabId);
    }
  });
  document.getElementById(`${prefix}-dismiss`)?.addEventListener('click', e => {
    e.stopPropagation();
    dismissMediaController();
  });
  document.getElementById(`${prefix}-mute`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (currentMediaTabId) toggleTabMute(currentMediaTabId);
  });
  document.getElementById(`${prefix}-play`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (currentMediaTabId) sendMediaControl(currentMediaTabId, 'toggle-play');
  });
  document.getElementById(`${prefix}-prev`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (currentMediaTabId) sendMediaControl(currentMediaTabId, 'prev');
  });
  document.getElementById(`${prefix}-next`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (currentMediaTabId) sendMediaControl(currentMediaTabId, 'next');
  });
  document.getElementById(`${prefix}-pip`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (!currentMediaTabId) return;
    if (activePipTabId === currentMediaTabId) exitPip();
    else enterPipForTab(currentMediaTabId);
  });
  document.getElementById(`${prefix}-progress`)?.addEventListener('click', e => {
    e.stopPropagation();
    if (!currentMediaTabId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    sendMediaControl(currentMediaTabId, 'seek', ratio);
  });
}

function setupPipChromeInteractions() {
  document.getElementById('aero-pip-return')?.addEventListener('click', e => {
    e.stopPropagation();
    const id = activePipTabId;
    exitPip();
    if (id) jumpToMediaTab(id);
  });
  document.getElementById('aero-pip-close')?.addEventListener('click', e => {
    e.stopPropagation();
    exitPip();
  });

  if (!pipEventsBound && window.api && typeof window.api.receive === 'function') {
    pipEventsBound = true;
    window.api.receive('pip-event', ev => {
      if (!ev || typeof ev !== 'object') return;
      if (ev.type === 'aspect') {
        applyPipCaptureAspect(ev.aspect);
      } else if (ev.type === 'closed') {
        if (activePipTabId) exitPip({ skipMainInvoke: true });
      } else if (ev.type === 'return') {
        const id = activePipTabId;
        exitPip({ skipMainInvoke: true });
        if (id) jumpToMediaTab(id);
      } else if (ev.type === 'toggle-play' || ev.type === 'prev' || ev.type === 'next') {
        if (activePipTabId) sendMediaControl(activePipTabId, ev.type);
      } else if (ev.type === 'mute') {
        if (activePipTabId) toggleTabMute(activePipTabId);
      }
    });
  }
}

function setupSidebarAudioPlayer() {
  bindMediaCardActions('audio-player');
  bindMediaCardActions('top-media');

  const openManager = e => {
    e.stopPropagation();
    renderMediaManagerPanel();
    if (typeof togglePopover === 'function') togglePopover('media-manager-panel');
  };
  document.getElementById('audio-player-all-btn')?.addEventListener('click', openManager);
  document.getElementById('top-media-all-btn')?.addEventListener('click', openManager);
  document.getElementById('media-manager-close')?.addEventListener('click', () => {
    if (typeof closeAllPopovers === 'function') closeAllPopovers();
  });
  document.getElementById('media-manager-pause-all')?.addEventListener('click', e => {
    e.stopPropagation();
    pauseAllMediaSessions();
  });

  document.getElementById('top-media-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (mediaSessions.size > 1) {
      renderMediaManagerPanel();
      if (typeof togglePopover === 'function') togglePopover('media-manager-panel');
    } else if (typeof togglePopover === 'function') {
      togglePopover('top-media-panel');
    }
  });
  setupPipChromeInteractions();
}
