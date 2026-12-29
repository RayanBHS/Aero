// =============================================
// AERO BROWSER — Bootstrap Point (Renderer Engine)
// =============================================

document.addEventListener('DOMContentLoaded', async () => {
  // Load persist data
  await loadUserData();

  if (state.settings && typeof state.settings.activeSpace !== 'undefined') {
    state.activeSpace = SPACES[state.settings.activeSpace] ? state.settings.activeSpace : 0;
  }

  // Bind initial DOM items
  renderSpaceDots();
  const initialBg = SPACES[state.activeSpace]?.bgColor || state.settings.sidebarColor || '#44415a';
  const sidebarColorInput = document.getElementById('setting-sidebar-color');
  if (sidebarColorInput) sidebarColorInput.value = initialBg;
  applySidebarTheme(initialBg);
  applySpaceColor(state.activeSpace);
  updateGroupHeaderTitle();
  initEventListeners();
  setupDragAndDrop();
  if (typeof initDailyFeatures === 'function') initDailyFeatures();

  const urlParams = new URLSearchParams(location.search);
  const isSecondaryWin = urlParams.get('secondary') === '1';
  const secondaryInitUrl = urlParams.get('url') || '';
  const secondaryPrivate = urlParams.get('private') === '1';

  // Populate first time tabs if none exist, or render active space tabs
  if (isSecondaryWin) {
    renderTabs();
    const isValidInit = Boolean(secondaryInitUrl && (/^https?:\/\//i.test(secondaryInitUrl) || /^aero:[a-z0-9_-]{1,40}$/i.test(secondaryInitUrl)));
    const target = isValidInit ? secondaryInitUrl : 'about:blank';
    const t = createNewTab(target, false, state.activeSpace, target === 'about:blank' ? 'Nouvel onglet' : secondaryInitUrl, false, { private: secondaryPrivate, skipSave: true });
    selectTab(t.id, 'left');
  } else if (state.tabs.length === 0) {
    createDefaultTabs();
  } else {
    const startupMode = state.settings.startupBehavior || 'ntp';
    if (startupMode === 'clean') {
      state.tabs = state.tabs.filter(t => t.favorite || t.pinned);
      saveTabs();
    }
    state.tabs.forEach(t => {
      t.sleeping = true;
      if (startupMode !== 'restore') t.active = false;
    });
    renderTabs();
    const spaceTabs = state.tabs.filter(t => t.space === state.activeSpace);
    if (startupMode === 'restore' && spaceTabs.length) {
      const active = spaceTabs
        .filter(t => t.active)
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0]
        || [...spaceTabs].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      selectTab(active.id, 'left');
    } else {
      clearViewport('left');
      updateNavState();
      if (typeof syncNewTabPage === 'function') syncNewTabPage();
      const ntpInp = document.getElementById('ntp-input');
      if (ntpInp) requestAnimationFrame(() => ntpInp.focus());
    }
  }

  // Wait briefly for initial webview to begin painting (capped at 280ms) before revealing window
  const initialTab = state.tabs.find(t => t.id === state.activeTabId.left) || null;
  const initialWv = (initialTab && typeof isNewTabUrl === 'function' && !isNewTabUrl(initialTab.url))
    ? (typeof getActiveWebview === 'function' ? getActiveWebview('left') : null)
    : null;
  if (initialWv) {
    await new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(cap);
        initialWv.removeEventListener('dom-ready', finish);
        initialWv.removeEventListener('did-finish-load', finish);
        initialWv.removeEventListener('did-fail-load', finish);
        resolve();
      };
      const cap = setTimeout(finish, 120);
      initialWv.addEventListener('dom-ready', finish, { once: true });
      initialWv.addEventListener('did-finish-load', finish, { once: true });
      initialWv.addEventListener('did-fail-load', finish, { once: true });
    });
  }
  requestAnimationFrame(() => window.api.send('renderer-ready'));

  // Background garbage collection & suspend loops
  startBackgroundRoutines();

  // Load non-critical data in parallel without blocking startup reveal or initial tab paint
  setTimeout(() => {
    const tasks = [];
    if (typeof loadDeferredUserData === 'function') tasks.push(loadDeferredUserData());
    tasks.push(
      window.api.invoke('get-initial-stats')
        .then(mainStats => {
          if (mainStats && mainStats.blockedCount > state.stats.blockedCount) {
            state.stats.blockedCount = mainStats.blockedCount;
            state.stats.timeSavedSeconds = Math.round(state.stats.blockedCount * 0.05);
          }
        })
        .catch(() => {})
    );
    tasks.push(
      window.api.invoke('load-downloads')
        .then(dls => {
          if (dls) state.downloads = dls;
        })
        .catch(e => console.error('Failed to load downloads:', e))
    );
    Promise.allSettled(tasks);
  }, isSecondaryWin ? 450 : 120);
});
