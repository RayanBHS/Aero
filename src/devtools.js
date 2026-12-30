// =============================================
// AERO BROWSER — Embedded DevTools Drawer (F12, WebContentsView)
// =============================================

const devtoolsState = {
  open: false,
  tabId: null,
  pageId: null,
  dock: 'right',
  width: 430,
  height: 300
};

let devtoolsBoundsRaf = null;
let devtoolsResizeObserver = null;
let devtoolsMutationObserver = null;
let devtoolsObserversActive = false;

function startDevToolsObservers() {
  if (devtoolsObserversActive) return;
  const frame = document.getElementById('webview-frame');
  const body = document.getElementById('devtools-body');
  if (!frame) return;
  devtoolsObserversActive = true;
  if (typeof ResizeObserver === 'function') {
    devtoolsResizeObserver = new ResizeObserver(syncDevToolsBounds);
    if (body) devtoolsResizeObserver.observe(body);
    devtoolsResizeObserver.observe(frame);
  }
  window.addEventListener('resize', syncDevToolsBounds);
  if (typeof MutationObserver === 'function') {
    devtoolsMutationObserver = new MutationObserver(syncDevToolsBounds);
    for (const sel of DEVTOOLS_OBSERVED_SELECTORS) {
      document.querySelectorAll(sel).forEach(el => {
        devtoolsMutationObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
      });
    }
  }
}

function stopDevToolsObservers() {
  if (devtoolsResizeObserver) {
    devtoolsResizeObserver.disconnect();
    devtoolsResizeObserver = null;
  }
  if (devtoolsMutationObserver) {
    devtoolsMutationObserver.disconnect();
    devtoolsMutationObserver = null;
  }
  window.removeEventListener('resize', syncDevToolsBounds);
  devtoolsObserversActive = false;
}

const DEVTOOLS_BLOCKING_SELECTORS = [
  '#settings-modal.show',
  '#command-bar-overlay.show',
  '#peek-overlay.show',
  '#studio-overlay.show',
  '#rename-modal.show',
  '#emoji-picker-modal.show',
  '#tab-switcher-overlay.show',
  '#mode-picker-overlay.show',
  '#qr-modal.show',
  '#clear-data-modal.show',
  '#aero-confirm-modal.show',
  '#reader-mode-overlay:not(.hidden)',
  '#aero-drop-overlay:not(.hidden)',
  '#password-prompt:not(.hidden)',
  '#permission-prompt:not(.hidden)',
  '#pdf-download-prompt:not(.hidden)',
  '.popover-panel.show',
  '#boost-panel.show',
  '#context-menu.show',
  '#page-context-menu.show',
  '#capture-overlay.show'
];

const DEVTOOLS_OBSERVED_SELECTORS = [
  '#settings-modal',
  '#command-bar-overlay',
  '#peek-overlay',
  '#studio-overlay',
  '#rename-modal',
  '#emoji-picker-modal',
  '#tab-switcher-overlay',
  '#mode-picker-overlay',
  '#qr-modal',
  '#clear-data-modal',
  '#aero-confirm-modal',
  '#reader-mode-overlay',
  '#aero-drop-overlay',
  '#password-prompt',
  '#permission-prompt',
  '#pdf-download-prompt',
  '#boost-panel',
  '#context-menu',
  '#page-context-menu',
  '#capture-overlay',
  '.popover-panel'
];

function getHostLabelForTab(tab) {
  if (!tab?.url) return '';
  try {
    const u = new URL(tab.url);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.hostname.replace(/^www\./i, '') : 'Page locale';
  } catch {
    return '';
  }
}

function getWebviewForTabId(tabId) {
  if (!tabId) return null;
  return document.querySelector(`webview[data-id="${tabId}"]`);
}

function isDevToolsWebviewId(guestId) {
  return guestId === -1;
}

function isOverlayBlockingDevTools() {
  const body = document.getElementById('devtools-body');
  if (!body) return true;
  const br = body.getBoundingClientRect();
  if (br.width < 2 || br.height < 2) return true;
  for (const sel of DEVTOOLS_BLOCKING_SELECTORS) {
    const els = document.querySelectorAll(sel);
    for (const el of els) {
      if (!el || el.classList.contains('hidden')) continue;
      if ([
        '#settings-modal.show',
        '#command-bar-overlay.show',
        '#peek-overlay.show',
        '#studio-overlay.show',
        '#rename-modal.show',
        '#emoji-picker-modal.show',
        '#tab-switcher-overlay.show',
        '#mode-picker-overlay.show',
        '#qr-modal.show',
        '#clear-data-modal.show',
        '#aero-confirm-modal.show',
        '#reader-mode-overlay:not(.hidden)',
        '#aero-drop-overlay:not(.hidden)'
      ].includes(sel)) {
        return true;
      }
      const r = el.getBoundingClientRect();
      const overlaps = r.width > 0 && r.height > 0 &&
        r.left < br.right && r.right > br.left &&
        r.top < br.bottom && r.bottom > br.top;
      if (overlaps) return true;
    }
  }
  return false;
}

function computeDevToolsBounds() {
  const body = document.getElementById('devtools-body');
  if (!body) return { x: 0, y: 0, width: 0, height: 0, visible: false };
  const r = body.getBoundingClientRect();
  const visible = !isOverlayBlockingDevTools();
  return {
    x: Math.max(0, Math.round(r.left)),
    y: Math.max(0, Math.round(r.top)),
    width: Math.max(0, Math.round(r.width)),
    height: Math.max(0, Math.round(r.height)),
    visible
  };
}

function syncDevToolsBounds() {
  if (!devtoolsState.open) return;
  if (devtoolsBoundsRaf) return;
  devtoolsBoundsRaf = requestAnimationFrame(() => {
    devtoolsBoundsRaf = null;
    if (!devtoolsState.open) return;
    window.api.send('update-devtools-bounds', computeDevToolsBounds());
  });
}

function applyDevToolsDockUI() {
  const frame = document.getElementById('webview-frame');
  const dockBtn = document.getElementById('devtools-dock-btn');
  if (!frame) return;
  frame.classList.toggle('devtools-bottom', devtoolsState.dock === 'bottom');
  if (dockBtn) {
    dockBtn.title = devtoolsState.dock === 'bottom' ? 'Ancrer à droite' : 'Ancrer en bas';
    dockBtn.innerHTML = devtoolsState.dock === 'bottom'
      ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>'
      : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="15" x2="21" y2="15"/></svg>';
  }
}

function openDevToolsForTab(tabId = null, opts = {}) {
  const targetId = tabId || state.activeTabId[getFocusedPanel()];
  const tab = state.tabs.find(t => t.id === targetId);
  const targetWv = getWebviewForTabId(targetId);
  if (!tab || !targetWv) {
    showToast('Ouvrez un onglet pour utiliser les outils développeur');
    return;
  }

  if (devtoolsState.open && devtoolsState.tabId === targetId && !opts.inspectPoint && !opts.forceReattach) {
    closeDevTools();
    return;
  }

  const drawer = document.getElementById('devtools-drawer');
  const resizer = document.getElementById('devtools-resizer');
  const hostEl = document.getElementById('devtools-host');
  if (!drawer) return;

  let pageId = null;
  try { pageId = targetWv.getWebContentsId(); } catch {}
  if (!pageId) {
    showToast('Impossible d’ouvrir les outils développeur sur cet onglet');
    return;
  }

  devtoolsState.open = true;
  devtoolsState.tabId = targetId;
  devtoolsState.pageId = pageId;
  startDevToolsObservers();

  if (hostEl) hostEl.textContent = getHostLabelForTab(tab);
  applyDevToolsDockUI();

  drawer.classList.remove('hidden');
  resizer?.classList.remove('hidden');

  requestAnimationFrame(() => {
    if (!devtoolsState.open || devtoolsState.tabId !== targetId) return;
    const b = computeDevToolsBounds();
    const payload = {
      pageId,
      dark: !document.documentElement.classList.contains('theme-light'),
      bounds: { x: b.x, y: b.y, width: Math.max(1, b.width), height: Math.max(1, b.height) }
    };
    if (opts.inspectPoint && Number.isFinite(opts.inspectPoint.x) && Number.isFinite(opts.inspectPoint.y)) {
      payload.inspectX = opts.inspectPoint.x;
      payload.inspectY = opts.inspectPoint.y;
    }
    window.api.invoke('attach-devtools', payload).then(() => {
      if (devtoolsState.open && !b.visible) syncDevToolsBounds();
    }).catch(() => {});
  });
}

function toggleDevTools(tabId = null) {
  const targetId = tabId || state.activeTabId[getFocusedPanel()];
  if (devtoolsState.open && devtoolsState.tabId === targetId) {
    closeDevTools();
  } else {
    openDevToolsForTab(targetId);
  }
}

function closeDevTools() {
  const drawer = document.getElementById('devtools-drawer');
  const resizer = document.getElementById('devtools-resizer');
  const oldPageId = devtoolsState.pageId;
  devtoolsState.open = false;
  devtoolsState.tabId = null;
  devtoolsState.pageId = null;
  if (devtoolsBoundsRaf) {
    cancelAnimationFrame(devtoolsBoundsRaf);
    devtoolsBoundsRaf = null;
  }
  stopDevToolsObservers();
  drawer?.classList.add('hidden');
  resizer?.classList.add('hidden');
  window.api.invoke('detach-devtools', oldPageId ?? undefined).catch(() => {});
}

function toggleDevToolsDock() {
  devtoolsState.dock = devtoolsState.dock === 'bottom' ? 'right' : 'bottom';
  applyDevToolsDockUI();
  syncDevToolsBounds();
}

function detachDevToolsWindow() {
  const pageId = devtoolsState.pageId;
  closeDevTools();
  if (pageId) {
    window.api.invoke('open-detached-devtools', pageId).catch(() => {});
  }
}

function onDevToolsTargetTabClosed(tabId) {
  if (devtoolsState.open && devtoolsState.tabId === tabId) {
    closeDevTools();
  }
}

function syncDevToolsToFocusedTab() {
  if (!devtoolsState.open) return;
  const focusedTabId = state.activeTabId[getFocusedPanel()];
  if (!focusedTabId) return closeDevTools();
  if (focusedTabId !== devtoolsState.tabId) {
    openDevToolsForTab(focusedTabId, { forceReattach: true });
  }
}

function setupDevTools() {
  document.getElementById('devtools-close-btn')?.addEventListener('click', closeDevTools);
  document.getElementById('devtools-dock-btn')?.addEventListener('click', toggleDevToolsDock);
  document.getElementById('devtools-detach-btn')?.addEventListener('click', detachDevToolsWindow);

  const resizer = document.getElementById('devtools-resizer');
  const frame = document.getElementById('webview-frame');
  if (!resizer || !frame) return;

  let dragging = null;
  resizer.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !devtoolsState.open) return;
    try { resizer.setPointerCapture(e.pointerId); } catch {}
    dragging = e.pointerId;
    resizer.classList.add('dragging');
    document.body.classList.add('resizing-sidebar');
  });
  resizer.addEventListener('pointermove', e => {
    if (dragging !== e.pointerId) return;
    const rect = frame.getBoundingClientRect();
    if (devtoolsState.dock === 'bottom') {
      const nextH = Math.max(180, Math.min(Math.round(rect.height * 0.65), Math.round(rect.bottom - e.clientY)));
      devtoolsState.height = nextH;
      frame.style.setProperty('--devtools-height', `${nextH}px`);
    } else {
      const nextW = Math.max(280, Math.min(Math.round(rect.width * 0.65), Math.round(rect.right - e.clientX)));
      devtoolsState.width = nextW;
      frame.style.setProperty('--devtools-width', `${nextW}px`);
    }
    syncDevToolsBounds();
  });
  const stop = () => {
    if (dragging === null) return;
    try { if (resizer.hasPointerCapture(dragging)) resizer.releasePointerCapture(dragging); } catch {}
    dragging = null;
    resizer.classList.remove('dragging');
    document.body.classList.remove('resizing-sidebar');
    syncDevToolsBounds();
  };
  resizer.addEventListener('pointerup', stop);
  resizer.addEventListener('lostpointercapture', stop);
  resizer.addEventListener('dblclick', () => {
    devtoolsState.width = 430;
    devtoolsState.height = 300;
    frame.style.setProperty('--devtools-width', '430px');
    frame.style.setProperty('--devtools-height', '300px');
    syncDevToolsBounds();
  });
}
