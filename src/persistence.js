// =============================================
// AERO BROWSER — IPC Persistence Manager
// =============================================

async function loadUserData() {
  try {
    const s = await window.api.invoke('load-settings');
    if (s) {
      state.settings = { ...state.settings, ...s };
      if (typeof state.settings.adBlockerEnabled === 'undefined') {
        state.settings.adBlockerEnabled = true;
      }
      if (!state.settings.siteZoom || typeof state.settings.siteZoom !== 'object') {
        state.settings.siteZoom = {};
      }
      if (![0, 12, 24, 168].includes(state.settings.archiveTimeHours)) {
        state.settings.archiveTimeHours = 0;
      }
      document.getElementById('setting-sidebar-color').value = state.settings.sidebarColor;
      document.getElementById('setting-tab-suspend').checked = state.settings.tabSuspendEnabled;
      document.getElementById('setting-suspend-time').value = state.settings.suspendTimeMinutes;
      document.getElementById('setting-archive-toggle').checked = state.settings.archiveEnabled;
      document.getElementById('setting-archive-time').value = String(state.settings.archiveTimeHours);

      const st = document.getElementById('shield-toggle-input');
      if (st) st.checked = state.settings.adBlockerEnabled;
      updateShieldStatusUI(state.settings.adBlockerEnabled);

      const align = state.settings.sidebarAlignment || 'left';
      document.getElementById('setting-sidebar-alignment').value = align;
      document.getElementById('app-shell').classList.toggle('sidebar-right', align === 'right');

      const blur = state.settings.blurIntensity || '16px';
      document.getElementById('setting-blur-intensity').value = blur;
      document.documentElement.style.setProperty('--sidebar-blur', blur);

      document.getElementById('setting-search-engine').value = state.settings.searchEngine || 'google';
      document.getElementById('setting-adblock-level').value = state.settings.adBlockerLevel || 'standard';
      document.getElementById('setting-user-agent').value = state.settings.userAgent || 'default';
      document.getElementById('setting-hardware-acceleration').checked = state.settings.hardwareAcceleration !== false;

      // Arc features toggles
      const setCheck = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val; };
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
      setCheck('setting-peek-enabled', state.settings.peekEnabled !== false);
      setCheck('setting-auto-pip', state.settings.autoPipEnabled !== false);
      setCheck('setting-tidy-downloads', state.settings.tidyDownloadsEnabled !== false);
      setCheck('setting-5s-preview', state.settings.fiveSecPreviewEnabled !== false);
      setVal('setting-ai-endpoint', state.settings.aiEndpoint);
      setVal('setting-ai-model', state.settings.aiModel || 'gpt-4o-mini');
      setVal('setting-ai-key', state.settings.aiApiKey);
      setCheck('setting-auto-update', state.settings.autoUpdateEnabled !== false);
      setVal('setting-update-repo', state.settings.updateRepo || 'RayanBHS/Aero');
    }

    const [h, sp, fld, bst, nts, tb] = await Promise.all([
      window.api.invoke('load-history').catch(() => []),
      window.api.invoke('load-spaces').catch(() => null),
      window.api.invoke('load-folders').catch(() => []),
      window.api.invoke('load-boosts').catch(() => []),
      window.api.invoke('load-notes').catch(() => []),
      window.api.invoke('load-tabs').catch(() => [])
    ]);

    if (h) state.history = h;
    if (sp && sp.length) {
      const defaultSpaceBgs = ['#44415a', '#21342e', '#1f2f3f', '#462f35', '#252734'];
      SPACES.length = 0;
      sp.forEach((space, idx) => {
        const bgFallback = idx === 0
          ? (state.settings.sidebarColor || '#44415a')
          : defaultSpaceBgs[idx % defaultSpaceBgs.length];
        SPACES.push({ ...space, bgColor: space.bgColor || bgFallback });
      });
    }
    if (Array.isArray(fld)) state.folders = fld;
    if (Array.isArray(bst)) state.boosts = bst;
    if (Array.isArray(nts)) state.notes = nts;

    if (tb && tb.length) {
      state.tabs = tb;
      state.tabs.forEach(tab => {
        if (typeof tab.favorite === 'undefined') {
          if (tab.pinned) {
            tab.favorite = true;
            tab.pinned = false;
          } else {
            tab.favorite = false;
          }
        }
        if ((tab.pinned || tab.favorite) && !tab.pinnedUrl) {
          tab.pinnedUrl = tab.url;
        }
      });
    }

    const ls = localStorage.getItem('aero_stats');
    if (ls) state.stats = JSON.parse(ls);
  } catch (e) { console.error('Load error:', e); }
}

// Bound both the burst rate and the delay. Always send the latest snapshot.
const pendingSaves = new Map();
function scheduleSave(channel, read) {
  if (pendingSaves.has(channel)) return;
  const timer = setTimeout(() => {
    pendingSaves.delete(channel);
    window.api.send(channel, read());
  }, 180);
  pendingSaves.set(channel, {timer, read});
}
function flushSaves() {
  for (const [channel, {timer, read}] of pendingSaves) {
    clearTimeout(timer);
    window.api.send(channel, read());
  }
  pendingSaves.clear();
}
window.addEventListener('beforeunload', flushSaves);
function saveSettings() { scheduleSave('save-settings', () => state.settings); }
function saveHistory()  { scheduleSave('save-history', () => state.history); }
function saveTabs()     { scheduleSave('save-tabs', () => state.tabs.filter(t => !t.private)); }
function saveSpaces()   { scheduleSave('save-spaces', () => SPACES); }
function saveFolders()  { scheduleSave('save-folders', () => state.folders); }
function saveBoosts()   { scheduleSave('save-boosts', () => state.boosts); }
function saveNotes()    { scheduleSave('save-notes', () => state.notes); }

function createDefaultTabs() {
  createNewTab('https://www.google.com', false, 0, 'Google', true);
  createNewTab('https://www.wikipedia.org', true, 0, 'Wikipedia', false);
  createNewTab('https://github.com', false, 1, 'GitHub', true);
  createNewTab('https://news.ycombinator.com', false, 1, 'Hacker News', false);
  createNewTab('https://developer.mozilla.org', true, 2, 'MDN', false);
  createNewTab('https://stackoverflow.com', false, 2, 'Stack Overflow', false);
  const first = state.tabs.find(t => t.space === 0);
  if (first) selectTab(first.id, 'left');
  saveTabs();
}
