// =============================================
// AERO BROWSER — Global State & Config
// =============================================

const PANES = ['left', 'right', 'pane3', 'pane4'];

const PROFILES = [
  { id: '', label: 'Profil par défaut' },
  { id: 'persist:aero-profile-work', label: 'Professionnel' },
  { id: 'persist:aero-profile-perso2', label: 'Personnel 2' },
  { id: 'persist:aero-profile-dev', label: 'Développement' }
];

let state = {
  tabs: [],
  folders: [],
  boosts: [],
  notes: [],
  closedTabs: [],
  audibleTabs: new Set(),
  mutedTabs: new Set(),
  activeTabId: { left: null, right: null, pane3: null, pane4: null },
  activeTabBySpace: {},
  focusedPanel: 'left',
  activeSpace: 0,
  sidebarCollapsed: false,
  splitActive: false,
  splitOrientation: 'horizontal', // 'horizontal' (side-by-side) | 'vertical' (top-bottom)
  splitLayout: 'cols-2', // 'cols-2' | 'rows-2' | 'left-main' | 'right-main' | 'top-main' | 'bottom-main' | 'cols-3' | 'rows-3' | 'grid-4' | 'cols-4'
  splitRatio: 50,
  splitRowRatio: 50,
  paneCount: 2,
  splitGroups: [],
  activeSplitGroupId: null,
  passwords: [],
  history: [],
  searchHistory: [],
  downloads: [],
  aiStatus: { configured: false, hasKey: false, keyHint: '', provider: 'gemini', model: 'gemini-2.5-flash', endpoint: '', encrypted: false },
  stats: { blockedCount: 0, timeSavedSeconds: 0 },
  settings: {
    sidebarColor: '#44415a',
    startupBehavior: 'ntp',
    dynamicBorderEnabled: true,
    tabSuspendEnabled: true,
    liveTabLimit: 10,
    suspendTimeMinutes: 15,
    archiveEnabled: true,
    archiveTimeHours: 0,
    peekEnabled: true,
    autoPipEnabled: true,
    tidyDownloadsEnabled: true,
    downloadDir: '',
    downloadAutoOpenPopup: true,
    searchSuggestionsEnabled: true,
    spellCheckEnabled: true,
    spellCheckLanguages: 'fr,en-US',
    httpsOnlyEnabled: false,
    adBlockWhitelist: [],
    translateTargetLang: 'fr',
    translateAutoDetectEnabled: true,
    translateAlwaysHosts: [],
    translateNeverHosts: [],
    customShortcuts: {},
    fiveSecPreviewEnabled: true,
    passwordsEnabled: true,
    passwordWinHelloEnabled: true,
    passwordWinHelloAutofill: false,
    aiProvider: 'gemini',
    aiEndpoint: '',
    aiModel: 'gemini-2.5-flash',
    aiApiKey: '',
    aiSidebarEnabled: true,
    aiAskPageEnabled: true,
    aiTidyTabsEnabled: true,
    aiPreviewEnabled: true,
    aiSelectionActionsEnabled: true,
    autoUpdateEnabled: true,
    updateRepo: 'RayanBHS/Aero',
    siteZoom: {},
    extensions: []
  }
};

const SPACES = [
  { name: 'Perso', color: '#6366f1', rgb: '99,102,241', bgColor: '#44415a' },
  { name: 'Pro',   color: '#10b981', rgb: '16,185,129', bgColor: '#21342e' },
  { name: 'Dev',   color: '#f59e0b', rgb: '245,158,11', bgColor: '#1f2f3f' }
];
