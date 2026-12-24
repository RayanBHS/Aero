// =============================================
// AERO BROWSER — Audio Mini-Player, Tab Mute & Auto-PiP
// =============================================

let currentMediaTabId = null;
const pipTabs = new Set();

function attachMediaListenersToWebview(wv, tab) {
  wv.addEventListener('media-started-playing', () => {
    state.audibleTabs.add(tab.id);
    currentMediaTabId = tab.id;
    renderTabs();
    updateSidebarAudioPlayer();
  });
  wv.addEventListener('media-paused', () => {
    state.audibleTabs.delete(tab.id);
    if (currentMediaTabId === tab.id) {
      currentMediaTabId = [...state.audibleTabs][0] || null;
    }
    renderTabs();
    updateSidebarAudioPlayer();
  });
}

function toggleTabMute(tabId) {
  const wv = document.querySelector(`webview[data-id="${tabId}"]`);
  const nextMuted = !state.mutedTabs.has(tabId);
  if (nextMuted) state.mutedTabs.add(tabId);
  else state.mutedTabs.delete(tabId);
  if (wv) {
    try { wv.setAudioMuted(nextMuted); } catch {}
  }
  renderTabs();
  updateSidebarAudioPlayer();
}

function updateSidebarAudioPlayer() {
  const player = document.getElementById('audio-mini-player');
  const titleEl = document.getElementById('audio-player-title');
  const muteBtn = document.getElementById('audio-player-mute');
  if (!player || !titleEl) return;

  const targetId = (currentMediaTabId && state.audibleTabs.has(currentMediaTabId))
    ? currentMediaTabId
    : [...state.audibleTabs][0] || null;
  currentMediaTabId = targetId;

  const tab = targetId ? state.tabs.find(t => t.id === targetId) : null;
  if (!tab) {
    player.classList.add('hidden');
    return;
  }

  titleEl.textContent = tab.title;
  const muted = state.mutedTabs.has(tab.id);
  if (muteBtn) {
    muteBtn.title = muted ? 'Réactiver le son' : 'Couper le son';
    muteBtn.classList.toggle('muted', muted);
  }
  player.classList.remove('hidden');
}

function handleAutoPipOnSwitch(outgoingTabId, incomingTabId) {
  if (state.settings.autoPipEnabled === false) return;

  if (incomingTabId && pipTabs.has(incomingTabId)) {
    pipTabs.delete(incomingTabId);
    const inWv = document.querySelector(`webview[data-id="${incomingTabId}"]`);
    if (inWv) {
      try {
        window.api.invoke('toggle-pip', { id: inWv.getWebContentsId(), enable: false }).catch(() => {});
      } catch {}
    }
  }

  if (outgoingTabId && state.audibleTabs.has(outgoingTabId)) {
    const stillVisible = activePanes().some(p => state.activeTabId[p] === outgoingTabId);
    if (!stillVisible) {
      const outWv = document.querySelector(`webview[data-id="${outgoingTabId}"]`);
      if (outWv) {
        try {
          window.api.invoke('toggle-pip', { id: outWv.getWebContentsId(), enable: true }).then(ok => {
            if (ok) pipTabs.add(outgoingTabId);
          }).catch(() => {});
        } catch {}
      }
    }
  }
}

function setupSidebarAudioPlayer() {
  document.getElementById('audio-player-jump')?.addEventListener('click', () => {
    if (!currentMediaTabId) return;
    const tab = state.tabs.find(t => t.id === currentMediaTabId);
    if (!tab) return;
    if (!tab.favorite && tab.space !== state.activeSpace) switchSpace(tab.space);
    selectTab(tab.id, getFocusedPanel());
  });
  document.getElementById('audio-player-mute')?.addEventListener('click', e => {
    e.stopPropagation();
    if (currentMediaTabId) toggleTabMute(currentMediaTabId);
  });
  document.getElementById('audio-player-pip')?.addEventListener('click', e => {
    e.stopPropagation();
    if (!currentMediaTabId) return;
    const wv = document.querySelector(`webview[data-id="${currentMediaTabId}"]`);
    if (wv) {
      try {
        window.api.invoke('toggle-pip', { id: wv.getWebContentsId(), enable: true }).catch(() => {});
      } catch {}
    }
  });
}
