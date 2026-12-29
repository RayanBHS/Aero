// =============================================
// AERO BROWSER — IPC Persistence Manager
// =============================================

async function loadUserData() {
  try {
    let s = null, sp = null, fld = [], tb = [];
    const bundle = await window.api.invoke('load-startup-bundle').catch(() => null);
    if (bundle && typeof bundle === 'object' && ('settings' in bundle || 'tabs' in bundle)) {
      s = bundle.settings;
      sp = bundle.spaces;
      fld = Array.isArray(bundle.folders) ? bundle.folders : [];
      tb = Array.isArray(bundle.tabs) ? bundle.tabs : [];
    } else {
      [s, sp, fld, tb] = await Promise.all([
        window.api.invoke('load-settings').catch(() => null),
        window.api.invoke('load-spaces').catch(() => null),
        window.api.invoke('load-folders').catch(() => []),
        window.api.invoke('load-tabs').catch(() => [])
      ]);
    }
    if (s) {
      state.settings = { ...state.settings, ...s };
      if (typeof state.settings.adBlockerEnabled === 'undefined') {
        state.settings.adBlockerEnabled = true;
      }
      if (!state.settings.siteZoom || typeof state.settings.siteZoom !== 'object') {
        state.settings.siteZoom = {};
      }
      if (![0, 1, 12, 24, 168].includes(state.settings.archiveTimeHours)) {
        state.settings.archiveTimeHours = 0;
      }
      if (![5, 15, 30, 60, 120].includes(state.settings.suspendTimeMinutes)) {
        state.settings.suspendTimeMinutes = 15;
      }
      if (![0, 5, 10, 15, 25].includes(state.settings.liveTabLimit)) {
        const legacyMap = { 6: 5, 20: 15, 40: 25 };
        state.settings.liveTabLimit = legacyMap[state.settings.liveTabLimit] ?? 10;
      }
      document.getElementById('setting-sidebar-color').value = state.settings.sidebarColor;
      document.getElementById('setting-tab-suspend').checked = state.settings.tabSuspendEnabled;
      document.getElementById('setting-suspend-time').value = String(state.settings.suspendTimeMinutes);
      document.getElementById('setting-live-limit').value = String(state.settings.liveTabLimit);
      document.getElementById('setting-archive-toggle').checked = state.settings.archiveEnabled;
      document.getElementById('setting-archive-time').value = String(state.settings.archiveTimeHours);

      const st = document.getElementById('shield-toggle-input');
      if (st) st.checked = state.settings.adBlockerEnabled;
      updateShieldStatusUI(state.settings.adBlockerEnabled);

      const align = state.settings.sidebarAlignment || 'left';
      document.getElementById('setting-sidebar-alignment').value = align;
      if (typeof applySidebarAlignment === 'function') applySidebarAlignment(align);
      else {
        const shell = document.getElementById('app-shell');
        shell?.classList.toggle('sidebar-right', align === 'right');
        shell?.classList.toggle('tabs-top', align === 'top');
      }

      const blur = state.settings.blurIntensity || '16px';
      document.getElementById('setting-blur-intensity').value = blur;
      document.documentElement.style.setProperty('--sidebar-blur', blur);

      document.getElementById('setting-search-engine').value = state.settings.searchEngine || 'google';
      if (!['ntp', 'clean', 'restore'].includes(state.settings.startupBehavior)) {
        state.settings.startupBehavior = 'ntp';
      }
      const startupSel = document.getElementById('setting-startup-behavior');
      if (startupSel) startupSel.value = state.settings.startupBehavior;
      document.getElementById('setting-adblock-level').value = state.settings.adBlockerLevel || 'standard';
      document.getElementById('setting-user-agent').value = state.settings.userAgent || 'default';
      document.getElementById('setting-hardware-acceleration').checked = state.settings.hardwareAcceleration !== false;

      // Arc features toggles
      const setCheck = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val; };
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
      setCheck('setting-search-suggestions', state.settings.searchSuggestionsEnabled !== false);
      setCheck('setting-spellcheck', state.settings.spellCheckEnabled !== false);
      setVal('setting-spellcheck-langs', state.settings.spellCheckLanguages || 'fr,en-US');
      setCheck('setting-https-only', state.settings.httpsOnlyEnabled === true);
      setCheck('setting-peek-enabled', state.settings.peekEnabled !== false);
      setCheck('setting-auto-pip', state.settings.autoPipEnabled !== false);
      setCheck('setting-tidy-downloads', state.settings.tidyDownloadsEnabled !== false);
      setCheck('setting-download-auto-popup', state.settings.downloadAutoOpenPopup !== false);
      setCheck('setting-5s-preview', state.settings.fiveSecPreviewEnabled !== false);
      setCheck('setting-passwords-enabled', state.settings.passwordsEnabled !== false);
      setCheck('setting-password-win-hello', state.settings.passwordWinHelloEnabled !== false);
      setCheck('setting-password-win-hello-autofill', state.settings.passwordWinHelloAutofill === true);
      setVal('setting-ai-provider', state.settings.aiProvider || (state.settings.aiEndpoint ? 'custom' : 'gemini'));
      setVal('setting-ai-endpoint', state.settings.aiEndpoint);
      setVal('setting-ai-model', state.settings.aiModel || 'gemini-2.5-flash');
      setVal('setting-ai-key', '');
      setCheck('setting-ai-sidebar', state.settings.aiSidebarEnabled !== false);
      setCheck('setting-ai-ask-page', state.settings.aiAskPageEnabled !== false);
      setCheck('setting-ai-tidy-tabs', state.settings.aiTidyTabsEnabled !== false);
      setCheck('setting-ai-preview', state.settings.aiPreviewEnabled !== false);
      setCheck('setting-ai-selection', state.settings.aiSelectionActionsEnabled !== false);
      if (typeof refreshAiStatus === 'function') refreshAiStatus();
      setCheck('setting-auto-update', state.settings.autoUpdateEnabled !== false);
      setVal('setting-update-repo', state.settings.updateRepo || 'RayanBHS/Aero');
    }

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
    if (typeof loadSearchHistory === 'function') loadSearchHistory();
  } catch (e) { console.error('Load error:', e); }
}

async function loadDeferredUserData() {
  try {
    const [h, bst, nts, pwds] = await Promise.all([
      window.api.invoke('load-history').catch(() => []),
      window.api.invoke('load-boosts').catch(() => []),
      window.api.invoke('load-notes').catch(() => []),
      window.api.invoke('load-passwords').catch(() => [])
    ]);
    if (Array.isArray(h)) state.history = h;
    if (Array.isArray(bst)) {
      state.boosts = bst;
      if (bst.length && typeof applyBoostToWebview === 'function') {
        const wv = typeof getActiveWebview === 'function' ? getActiveWebview() : null;
        if (wv) {
          try { applyBoostToWebview(wv); } catch {}
        }
      }
    }
    if (Array.isArray(nts)) state.notes = nts;
    if (Array.isArray(pwds)) state.passwords = pwds;
    if (typeof updatePasswordsCountUI === 'function') updatePasswordsCountUI();
  } catch (e) { console.error('Deferred load error:', e); }
}

// Bound both the burst rate and the delay. Always send the latest snapshot.
const pendingSaves = new Map();
function scheduleSave(channel, read, delayMs = 250) {
  if (pendingSaves.has(channel)) return;
  const timer = setTimeout(() => {
    pendingSaves.delete(channel);
    window.api.send(channel, read());
  }, delayMs);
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
function saveSettings() { scheduleSave('save-settings', () => state.settings, 250); }
function saveHistory()  {
  scheduleSave('save-history', () => state.history.map(h =>
    (h && typeof h.favicon === 'string' && h.favicon.startsWith('data:'))
      ? { title: h.title, url: h.url, timestamp: h.timestamp }
      : h
  ), 1200);
}
const IS_SECONDARY_WINDOW = typeof location !== 'undefined' && new URLSearchParams(location.search).get('secondary') === '1';
function saveTabs()     { if (IS_SECONDARY_WINDOW) return; scheduleSave('save-tabs', () => state.tabs.filter(t => !t.private), 1200); }
function saveSpaces()   { scheduleSave('save-spaces', () => SPACES, 250); }
function saveFolders()  { scheduleSave('save-folders', () => state.folders, 250); }
function saveBoosts()   { scheduleSave('save-boosts', () => state.boosts, 250); }
function saveNotes()    { scheduleSave('save-notes', () => state.notes, 250); }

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
