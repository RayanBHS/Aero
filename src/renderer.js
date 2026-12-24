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

  // Populate first time tabs if none exist, or render active space tabs
  if (state.tabs.length === 0) {
    createDefaultTabs();
  } else {
    renderTabs();
    const spaceTabs = state.tabs.filter(t => t.space === state.activeSpace);
    if (spaceTabs.length) {
      const active = spaceTabs.find(t => t.active) || spaceTabs[0];
      selectTab(active.id, 'left');
    }
  }

  // Background garbage collection & suspend loops
  startBackgroundRoutines();

  // Load initial statistics from main process
  try {
    const mainStats = await window.api.invoke('get-initial-stats');
    if (mainStats && mainStats.blockedCount > state.stats.blockedCount) {
      state.stats.blockedCount = mainStats.blockedCount;
      state.stats.timeSavedSeconds = Math.round(state.stats.blockedCount * 0.05);
    }
  } catch(e) {}

  // Load initial downloads history
  try {
    const dls = await window.api.invoke('load-downloads');
    if (dls) {
      state.downloads = dls;

    }
  } catch (e) {
    console.error('Failed to load downloads:', e);
  }
});
