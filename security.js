const net = require('node:net');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const shellURL = pathToFileURL(path.join(__dirname, 'index.html')).href;
const text = (value, max) => typeof value === 'string' && value.length <= max;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const index = value => Number.isSafeInteger(value) && value >= 0 && value < 10000;
const color = value => text(value, 7) && /^#[\da-f]{6}$/i.test(value);
const id = value => text(value, 128) && /^[a-z0-9_-]+$/i.test(value);
const flag = value => typeof value === 'boolean';
const oneOf = (...values) => value => values.includes(value);

function webURL(value) {
  if (!text(value, 65536) || !/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch { return false; }
}

function fileURL(value) {
  if (!text(value, 65536) || !/^file:\/\//i.test(value) || /[\x00-\x1f]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'file:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (host !== '' && host !== 'localhost') return false;
    const normalized = url.href.split(/[?#]/)[0];
    const shellBase = shellURL.split(/[?#]/)[0];
    if (process.platform === 'win32') {
      if (normalized.toLowerCase() === shellBase.toLowerCase()) return false;
    } else if (normalized === shellBase) {
      return false;
    }
    return true;
  } catch { return false; }
}

const aeroAppURL = value => text(value, 64) && /^aero:[a-z0-9-]+$/i.test(value);
const tabURL = value => value === 'about:blank' || aeroAppURL(value) || webURL(value) || fileURL(value);
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon|svg\+xml)(?:;[a-z0-9=._+-]+)*(?:;base64,[a-z0-9+/=\s]+|,[^\x00-\x1f]+)$/i;
const faviconURL = value => webURL(value) || (text(value, 98304) && DATA_IMAGE_RE.test(value));
const passwordHost = value => text(value, 253) && /^[a-z0-9.-]+$/i.test(value) && value.length >= 1;
const spaceIcon = value => text(value, 32) && !/[\x00-\x1f]/.test(value);
const allowedPartition = value =>
  value === undefined ||
  value === '' ||
  /^persist:aero-profile-[a-z0-9_-]{1,32}$/i.test(value) ||
  /^aero-private-[a-z0-9_-]{1,32}$/i.test(value);

const siteZoomMap = value =>
  record(value) &&
  Object.keys(value).length <= 2000 &&
  Object.entries(value).every(([host, factor]) =>
    text(host, 253) && Number.isFinite(factor) && factor >= 0.25 && factor <= 5);

const AUTOFILL_KEYS = ['fullName', 'email', 'phone', 'address', 'city', 'postalCode', 'country'];
const autofillProfileValidator = value =>
  record(value) &&
  Object.keys(value).length <= AUTOFILL_KEYS.length &&
  Object.entries(value).every(([k, v]) => AUTOFILL_KEYS.includes(k) && text(v, 160) && !/[\x00-\x1f]/.test(v));

const TRANSLATE_LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'ar', 'ru', 'ja', 'ko', 'zh-CN'];

const domainListValidator = (v, max = 200) =>
  Array.isArray(v) && v.length <= max && v.every(h => text(h, 253) && /^[a-z0-9.-]+$/i.test(h));

const customShortcutsValidator = v =>
  record(v) &&
  Object.keys(v).length <= 32 &&
  Object.entries(v).every(([k, combo]) =>
    /^[a-z0-9-]{2,40}$/.test(k) &&
    text(combo, 40) &&
    /^[A-Za-z0-9+_-]+$/.test(combo)
  );

const options = {
  sidebarColor: color, sidebarWidth: n => Number.isFinite(n) && n >= 100 && n <= 2000,
  sidebarAlignment: oneOf('left','right','top'), blurIntensity: oneOf('0px','8px','16px','28px'),
  startupBehavior: oneOf('ntp', 'clean', 'restore'),
  dynamicBorderEnabled: flag, hardwareAcceleration: flag, activeSpace: index,
  tabSuspendEnabled: flag, liveTabLimit: oneOf(0,3,5,6,10,15,20,25,40), suspendTimeMinutes: oneOf(5,10,15,30,60,120),
  archiveEnabled: flag, archiveTimeHours: oneOf(0,1,12,24,168),
  adBlockerEnabled: flag, adBlockerLevel: oneOf('disabled','strict','standard'),
  searchEngine: oneOf('google','duckduckgo','bing','qwant'),
  searchSuggestionsEnabled: flag,
  spellCheckEnabled: flag,
  spellCheckLanguages: oneOf('fr,en-US', 'fr', 'en-US', 'fr,en-US,es', 'fr,en-US,de'),
  userAgent: oneOf('default','chrome','firefox','safari','iphone','googlebot'),
  peekEnabled: flag, autoPipEnabled: flag, tidyDownloadsEnabled: flag, fiveSecPreviewEnabled: flag,
  downloadDir: v => v === '' || (text(v, 500) && !/[\x00-\x1f]/.test(v) && path.win32.isAbsolute(v)),
  downloadAutoOpenPopup: flag,
  passwordsEnabled: flag,
  passwordWinHelloEnabled: flag,
  passwordWinHelloAutofill: flag,
  aiProvider: oneOf('gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'ollama', 'lmstudio', 'custom'),
  aiEndpoint: v => v === '' || webURL(v),
  aiModel: v => text(v, 128) && !/[\x00-\x1f]/.test(v),
  aiApiKey: v => text(v, 512) && !/[\x00-\x1f]/.test(v),
  aiSidebarEnabled: flag,
  aiAskPageEnabled: flag,
  aiTidyTabsEnabled: flag,
  aiPreviewEnabled: flag,
  aiSelectionActionsEnabled: flag,
  autoUpdateEnabled: flag,
  updateRepo: v => v === '' || (text(v, 140) && /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(v)),
  httpsOnlyEnabled: flag,
  adBlockWhitelist: v => domainListValidator(v, 200),
  siteZoom: siteZoomMap,
  translateTargetLang: oneOf(...TRANSLATE_LANGS),
  translateAutoDetectEnabled: flag,
  translateAlwaysHosts: v => domainListValidator(v, 200),
  translateNeverHosts: v => domainListValidator(v, 200),
  customShortcuts: customShortcutsValidator,
  autofillProfile: autofillProfileValidator,
  extensions: v => Array.isArray(v) && v.length <= 64 && v.every(p => text(p, 1024))
};

function settings(data) {
  if (!record(data)) return null;
  return Object.fromEntries(Object.entries(data).filter(([k,v]) => Object.hasOwn(options,k) && options[k](v)));
}

function cleanEaselItem(card) {
  if (!record(card) || !id(card.id) || !['text', 'capture', 'link'].includes(card.type)) return null;
  const x = Number.isFinite(card.x) ? Math.max(0, Math.min(4000, Math.round(card.x))) : 24;
  const y = Number.isFinite(card.y) ? Math.max(0, Math.min(4000, Math.round(card.y))) : 24;
  const w = Number.isFinite(card.w) ? Math.max(120, Math.min(1600, Math.round(card.w))) : 260;
  const out = { id: card.id, type: card.type, x, y, w };
  if (text(card.text, 16384)) out.text = card.text;
  if (card.type === 'capture' && text(card.src, 2 * 1024 * 1024) && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(card.src)) {
    out.src = card.src;
  }
  if (card.url && webURL(card.url)) out.url = card.url;
  return out;
}

function cleanEntry(type, item) {
  if (!record(item)) return null;
  if (type === 'spaces') {
    if (!text(item.name, 256) || !color(item.color)) return null;
    const rgb = item.color.slice(1).match(/../g).map(part => parseInt(part,16)).join(',');
    const space = {name:item.name, color:item.color, rgb};
    if (item.icon !== undefined) {
      if (!spaceIcon(item.icon)) return null;
      if (item.icon) space.icon = item.icon;
    }
    if (item.bgColor !== undefined) {
      if (!color(item.bgColor)) return null;
      space.bgColor = item.bgColor;
    }
    if (item.profile !== undefined) {
      if (!text(item.profile, 64) || !allowedPartition(item.profile)) return null;
      if (item.profile) space.profile = item.profile;
    }
    return space;
  }
  if (type === 'folders') {
    if (!id(item.id) || !text(item.name, 128) || !index(item.space)) return null;
    const folder = { id: item.id, name: item.name, space: item.space, collapsed: item.collapsed === true };
    if (item.parentId !== undefined && item.parentId !== '') {
      if (id(item.parentId) && item.parentId !== item.id) folder.parentId = item.parentId;
    }
    return folder;
  }
  if (type === 'boosts') {
    if (!text(item.host, 253) || !/^[a-z0-9.-]+$/i.test(item.host)) return null;
    const zaps = Array.isArray(item.zaps)
      ? item.zaps.filter(s => text(s, 256) && !/[{}]/.test(s)).slice(0, 100)
      : [];
    return {
      host: item.host.toLowerCase(),
      css: text(item.css, 32768) ? item.css : '',
      js: text(item.js, 32768) ? item.js : '',
      font: text(item.font, 64) ? item.font : '',
      tint: item.tint && color(item.tint) ? item.tint : '',
      invert: item.invert === true,
      zaps
    };
  }
  if (type === 'notes') {
    if (!id(item.id) || !['note', 'easel'].includes(item.kind) || !text(item.title, 256)) return null;
    const cards = Array.isArray(item.items) ? item.items.slice(0, 200).map(cleanEaselItem).filter(Boolean) : [];
    const folderRaw = typeof item.folder === 'string' ? item.folder.trim() : '';
    const folder = folderRaw && text(folderRaw, 48) ? folderRaw : '';
    const tags = [];
    if (Array.isArray(item.tags)) {
      const seen = new Set();
      for (const raw of item.tags) {
        if (typeof raw !== 'string') continue;
        const norm = raw.trim().replace(/^#+/, '').toLowerCase();
        if (!norm || norm.length > 28 || /[\s\x00-\x1f]/.test(norm) || seen.has(norm)) continue;
        seen.add(norm);
        tags.push(norm);
        if (tags.length >= 12) break;
      }
    }
    const updatedAt = Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now();
    const createdAt = Number.isFinite(item.createdAt) ? item.createdAt : updatedAt;
    return {
      id: item.id,
      kind: item.kind,
      title: item.title,
      content: text(item.content, 131072) ? item.content : '',
      items: cards,
      pinned: item.pinned === true,
      folder,
      tags,
      createdAt,
      updatedAt
    };
  }
  const validURL = type === 'tabs' ? tabURL(item.url) : (type === 'history' ? (webURL(item.url) || fileURL(item.url)) : webURL(item.url));
  if (!validURL || typeof item.title !== 'string') return null;
  const entry = {title:item.title.slice(0, 2048), url:item.url};
  if (type === 'history') {
    if (!Number.isFinite(item.timestamp)) return null;
    return faviconURL(item.favicon)
      ? { ...entry, timestamp: item.timestamp, favicon: item.favicon }
      : { ...entry, timestamp: item.timestamp };
  }
  if (!id(item.id) || !index(item.space)) return null;
  if (item.private === true) return null;
  const tab = {...entry, id:item.id, space:item.space, favicon:faviconURL(item.favicon) ? item.favicon : null};
  for (const key of ['pinned','favorite','active','sleeping','keepActive']) {
    if (flag(item[key])) tab[key] = item[key];
  }
  if (item.pinnedUrl && tabURL(item.pinnedUrl)) tab.pinnedUrl = item.pinnedUrl;
  if (item.folderId && id(item.folderId)) tab.folderId = item.folderId;
  for (const key of ['lastAccessed','createdTime']) tab[key] = Number.isFinite(item[key]) ? item[key] : Date.now();
  return tab;
}

function clean(type, data, loading = false) {
  if (type === 'settings') return settings(data);
  if (!Array.isArray(data) || data.length > 10000) return null;
  const filtered = type === 'tabs' ? data.filter(item => !(record(item) && item.private === true)) : data;
  const entries = filtered.map(item => cleanEntry(type, item));
  if (!loading && entries.includes(null)) return null;
  return entries.filter(Boolean);
}

function trusted(event, host, isExtraHost = null) {
  if (!event || !event.sender || event.sender.isDestroyed?.()) return false;
  if (event.senderFrame !== event.sender.mainFrame) return false;
  const url = event.senderFrame?.url || '';
  const isShell = url === shellURL || (url.startsWith(shellURL) && (url[shellURL.length] === '?' || url[shellURL.length] === '#'));
  if (!isShell) return false;
  if (host && !host.isDestroyed() && event.sender === host) return true;
  if (typeof isExtraHost === 'function' && isExtraHost(event.sender)) return true;
  return false;
}

function guard(ipc, getHost, isExtraHost = null) {
  function protect(channel, fn) {
    return (event, data) => {
      if (!trusted(event, getHost(), isExtraHost)) return;
      if (channel === 'sleepable-pages') {
        if (!Array.isArray(data) || data.length > 32 || !data.every(Number.isSafeInteger)) return;
      } else if (channel === 'save-password') {
        if (!record(data) || !passwordHost(data.host) ||
            (data.id !== undefined && !id(data.id)) ||
            (data.url !== undefined && data.url !== '' && !webURL(data.url)) ||
            !text(data.username, 320) ||
            !text(data.password, 1024) || data.password.length < 1 ||
            (data.note !== undefined && !text(data.note, 500))) return;
      } else if (channel === 'save-ai-key') {
        if (!record(data) || !text(data.apiKey, 2048) || /[\x00-\x1f]/.test(data.apiKey)) return;
      } else if (channel.startsWith('save-')) {
        data = clean(channel.slice(5), data);
        if (!data) return;
      } else if (channel.endsWith('-download') || channel === 'show-download-in-folder' || channel === 'delete-download-file' || channel === 'remove-download-entry') {
        if (!id(data)) return;
      } else if (channel === 'clear-downloads' || channel === 'get-download-dir' || channel === 'pick-download-dir') {
        if (data !== undefined) return;
      } else if (channel === 'pdf-download-decision') {
        if (!record(data) || !id(data.promptId) || !oneOf('view', 'download', 'cancel')(data.action)) return;
      } else if (channel === 'capture-rect') {
        if (!record(data) || !['x','y','width','height'].every(k => Number.isFinite(data[k]) && data[k] >= 0 && data[k] <= 10000) ||
            data.width < 2 || data.height < 2) return;
      } else if (channel === 'preview-url') {
        if (!webURL(data)) return;
      } else if (channel === 'ask-ai') {
        if (!record(data) || !text(data.prompt, 8000) || !text(data.context, 80000)) return;
        if (data.mode !== undefined && !oneOf('ask', 'chat', 'summarize', 'keypoints', 'translate', 'explain', 'rewrite', 'preview', 'boost-css')(data.mode)) return;
        if (data.pageTitle !== undefined && !text(data.pageTitle, 512)) return;
        if (data.pageUrl !== undefined && data.pageUrl !== '' && !tabURL(data.pageUrl)) return;
        if (data.maxTokens !== undefined && (!Number.isSafeInteger(data.maxTokens) || data.maxTokens < 16 || data.maxTokens > 4096)) return;
        if (data.messages !== undefined) {
          if (!Array.isArray(data.messages) || data.messages.length > 24) return;
          if (!data.messages.every(m => record(m) && oneOf('user', 'assistant')(m.role) && text(m.content, 12000))) return;
        }
      } else if (channel === 'get-ai-status') {
        if (data !== undefined) return;
      } else if (channel === 'test-ai-connection') {
        if (data !== undefined) {
          if (!record(data)) return;
          if (data.provider !== undefined && !oneOf('gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'ollama', 'lmstudio', 'custom')(data.provider)) return;
          if (data.endpoint !== undefined && data.endpoint !== '' && !webURL(data.endpoint)) return;
          if (data.model !== undefined && (!text(data.model, 128) || /[\x00-\x1f]/.test(data.model))) return;
          if (data.apiKey !== undefined && (!text(data.apiKey, 2048) || /[\x00-\x1f]/.test(data.apiKey))) return;
        }
      } else if (channel === 'ai-tidy-tabs') {
        if (!record(data) || !Array.isArray(data.tabs) || data.tabs.length < 2 || data.tabs.length > 60) return;
        if (!data.tabs.every(t => record(t) && id(t.id) && text(t.title, 300) && text(t.host, 253))) return;
      } else if (channel === 'query-page-text' || channel === 'start-zap') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'toggle-pip') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !flag(data.enable) ||
            (data.title !== undefined && !text(data.title, 200)) ||
            (data.playing !== undefined && !flag(data.playing)) ||
            (data.muted !== undefined && !flag(data.muted))) return;
      } else if (channel === 'sync-pip-meta') {
        if (!record(data) || !text(data.title, 200) || !flag(data.playing) || !flag(data.muted)) return;
      } else if (channel === 'get-media-state') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'media-control') {
        if (!record(data) || !Number.isSafeInteger(data.id) ||
            !oneOf('toggle-play', 'prev', 'next', 'seek')(data.action) ||
            (data.value !== undefined && (!Number.isFinite(data.value) || data.value < 0 || data.value > 1))) return;
      } else if (channel === 'apply-boost-js') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !text(data.code, 32768)) return;
      } else if (channel === 'set-guest-zoom') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !Number.isFinite(data.factor) || data.factor < 0.25 || data.factor > 5) return;
      } else if (channel === 'set-tab-keep-active') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !flag(data.enabled)) return;
      } else if (channel === 'remove-extension') {
        if (!text(data, 128) || !data) return;
      } else if (channel === 'open-little-arc') {
        if (data !== undefined && !webURL(data)) return;
      } else if (channel === 'set-space-color') {
        if (!record(data) || !color(data.color)) return;
      } else if (channel === 'set-split-active') {
        if (!record(data) || !flag(data.active)) return;
      } else if (channel === 'request-guest-top-color') {
        if (!record(data) || !Number.isSafeInteger(data.id) || (data.force !== undefined && !flag(data.force))) return;
      } else if (channel === 'preconnect-url') {
        if (!record(data) || !webURL(data.url) || !allowedPartition(data.partition)) return;
      } else if (channel === 'delete-password') {
        if (!id(data)) return;
      } else if (channel === 'fill-guest-password') {
        if (!record(data) || !Number.isSafeInteger(data.guestId) || !id(data.id)) return;
      } else if (channel === 'attach-devtools') {
        if (!record(data) || !Number.isSafeInteger(data.pageId) || !flag(data.dark) ||
            !record(data.bounds) ||
            !['x','y','width','height'].every(k => Number.isFinite(data.bounds[k]) && data.bounds[k] >= 0 && data.bounds[k] <= 10000) ||
            (data.inspectX !== undefined && !Number.isFinite(data.inspectX)) ||
            (data.inspectY !== undefined && !Number.isFinite(data.inspectY))) return;
      } else if (channel === 'update-devtools-bounds') {
        if (!record(data) ||
            !['x','y','width','height'].every(k => Number.isFinite(data[k]) && data[k] >= 0 && data[k] <= 10000) ||
            (data.visible !== undefined && !flag(data.visible))) return;
      } else if (channel === 'detach-devtools') {
        if (data !== undefined && !Number.isSafeInteger(data)) return;
      } else if (channel === 'open-detached-devtools') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'permission-response') {
        if (!record(data) || !id(data.reqId) || !oneOf('deny', 'session', 'always')(data.decision)) return;
      } else if (channel === 'navigate-guest-local') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !fileURL(data.url)) return;
      } else if (channel === 'resolve-site-favicon') {
        if (!webURL(data)) return;
      } else if (channel === 'search-suggestions') {
        if (!record(data) || !text(data.query, 200) || !data.query.trim() || !oneOf('google', 'duckduckgo', 'bing', 'qwant')(data.engine)) return;
      } else if (channel === 'translate-guest-page') {
        if (!record(data) || !Number.isSafeInteger(data.guestId) || !oneOf(...TRANSLATE_LANGS)(data.targetLang)) return;
      } else if (channel === 'restore-guest-translation') {
        if (!record(data) || !Number.isSafeInteger(data.guestId) || !oneOf('original', 'translated')(data.mode)) return;
      } else if (channel === 'translate-text') {
        if (!record(data) || !text(data.text, 4000) || !data.text.trim() || !oneOf(...TRANSLATE_LANGS)(data.targetLang)) return;
      } else if (channel === 'detect-guest-language' || channel === 'capture-full-page') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'clear-browsing-data') {
        if (data !== undefined && data !== null) {
          if (!record(data)) return;
          if (data.range !== undefined && !oneOf('1h', '24h', '7d', 'all')(data.range)) return;
          for (const k of ['cache', 'cookies', 'permissions']) {
            if (data[k] !== undefined && !flag(data[k])) return;
          }
        }
      } else if (channel === 'reveal-password') {
        if (!record(data) || !id(data.id) || (data.reason !== undefined && !text(data.reason, 160))) return;
      } else if (channel === 'unlock-password-vault') {
        if (data !== undefined && !text(data, 160)) return;
      } else if (channel === 'page-context-command') {
        if (!record(data) || !oneOf('copy-image', 'download-image', 'copy-text', 'cut', 'copy', 'paste', 'select-all', 'back', 'forward', 'reload', 'replace-misspelling', 'add-to-dictionary')(data.action)) return;
        if (data.action === 'copy-text') {
          if (!text(data.text, 4096)) return;
        } else {
          if (!Number.isSafeInteger(data.guestId)) return;
          if (data.action === 'copy-image') {
            if (!Number.isFinite(data.x) || data.x < 0 || data.x > 20000 ||
                !Number.isFinite(data.y) || data.y < 0 || data.y > 20000) return;
          } else if (data.action === 'download-image') {
            const urlStr = typeof data.url === 'string' ? data.url : '';
            const isDataImg = urlStr.length <= 20000000 && /^data:image\/[a-z0-9.+-]+;base64,/i.test(urlStr);
            if (!webURL(urlStr) && !isDataImg) return;
          } else if (data.action === 'replace-misspelling' || data.action === 'add-to-dictionary') {
            if (!text(data.text, 128) || !data.text.trim()) return;
          }
        }
      } else if (channel === 'print-guest-page' || channel === 'query-reader-article') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'open-extension-popup') {
        if (!record(data) || !text(data.extId, 128) || !/^[a-z0-9]+$/i.test(data.extId)) return;
        if (data.x !== undefined && !Number.isFinite(data.x)) return;
        if (data.y !== undefined && !Number.isFinite(data.y)) return;
        if (data.mode !== undefined && !oneOf('popup', 'options')(data.mode)) return;
      } else if (channel === 'install-extension-crx' || channel === 'get-default-browser-status' || channel === 'set-default-browser' || channel === 'import-aero-backup') {
        if (data !== undefined && data !== null) return;
      } else if (channel === 'install-extension-webstore') {
        if (!text(data, 512) || !data.trim()) return;
      } else if (channel === 'open-new-window') {
        if (data !== undefined && data !== null) {
          if (!record(data)) return;
          if (data.url !== undefined && data.url !== '' && !webURL(data.url) && !/^aero:[a-z0-9_-]{1,40}$/i.test(String(data.url))) return;
          if (data.x !== undefined && (!Number.isFinite(data.x) || data.x < -10000 || data.x > 20000)) return;
          if (data.y !== undefined && (!Number.isFinite(data.y) || data.y < -10000 || data.y > 20000)) return;
          if (data.private !== undefined && typeof data.private !== 'boolean') return;
        }
      } else if (channel === 'get-site-info' || channel === 'clear-site-cookies') {
        if (!record(data) || !webURL(data.url) || !allowedPartition(data.partition)) return;
      } else if (channel === 'revoke-site-permission') {
        if (!record(data) || !webURL(data.origin) || !oneOf('media', 'geolocation', 'notifications', 'clipboard-read')(data.permission)) return;
      } else if (channel === 'fill-guest-autofill') {
        if (!record(data) || !Number.isSafeInteger(data.guestId) || !autofillProfileValidator(data.profile)) return;
      } else if (channel === 'export-aero-backup') {
        if (!record(data)) return;
      } else if (channel === 'export-bookmarks-html') {
        if (!record(data) || !Array.isArray(data.spaces) || !Array.isArray(data.folders) || !Array.isArray(data.tabs)) return;
      } else if (channel === 'get-aerologie-shortcuts') {
        if (data !== undefined) return;
      } else if (channel === 'set-aerologie-shortcut') {
        if (!record(data) || !oneOf('calculatrice', 'musique', 'notes', 'pdf', 'chrono', 'images', 'meteo')(data.appId) ||
            !oneOf('start-menu', 'desktop', 'both')(data.location) || !flag(data.enabled)) return;
        if (data.iconPng !== undefined && (!text(data.iconPng, 262144) || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(data.iconPng))) return;
      } else if (channel === 'launch-aerologie-window') {
        if (!record(data) || !oneOf('calculatrice', 'musique', 'notes', 'pdf', 'chrono', 'images', 'meteo')(data.appId)) return;
        if (data.iconPng !== undefined && (!text(data.iconPng, 262144) || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(data.iconPng))) return;
      } else if (channel === 'weather-search') {
        if (!record(data) || !text(data.query, 120) || data.query.trim().length < 2) return;
      } else if (channel === 'weather-forecast') {
        if (!record(data) || !Number.isFinite(data.lat) || data.lat < -90 || data.lat > 90 ||
            !Number.isFinite(data.lon) || data.lon < -180 || data.lon > 180) return;
      } else if (channel === 'weather-locate') {
        if (data !== undefined) return;
      } else if (channel === 'pdf-open-dialog') {
        if (data !== undefined) return;
      } else if (channel === 'pdf-read-file') {
        if (!record(data) || !text(data.filePath, 1024) || /[\x00-\x1f]/.test(data.filePath) || /^(?:\\\\|\/\/|\\\?\\|\\\\\.\\)/.test(data.filePath) || !/\.pdf$/i.test(data.filePath)) return;
      } else if (channel === 'pdf-get-printers') {
        if (data !== undefined) return;
      } else if (channel === 'pdf-print-file') {
        if (!record(data)) return;
        const hasPath = text(data.filePath, 1024) && !/[\x00-\x1f]/.test(data.filePath) && !/^(?:\\\\|\/\/|\\\?\\|\\\\\.\\)/.test(data.filePath) && /\.pdf$/i.test(data.filePath);
        const hasBytes = data.bytes instanceof Uint8Array && data.bytes.byteLength > 0 && data.bytes.byteLength <= 50 * 1024 * 1024;
        const hasPages = Array.isArray(data.pages) && data.pages.length >= 1 && data.pages.length <= 120 &&
          data.pages.every(p => text(p, 15 * 1024 * 1024) && /^data:image\/png;base64,[a-z0-9+/=\s]+$/i.test(p));
        if (!hasPath && !hasBytes && !hasPages) return;
        if (data.deviceName !== undefined && (!text(data.deviceName, 256) || /[\x00-\x1f]/.test(data.deviceName))) return;
        if (data.copies !== undefined && (!Number.isSafeInteger(data.copies) || data.copies < 1 || data.copies > 99)) return;
        if (data.color !== undefined && !flag(data.color)) return;
        if (data.landscape !== undefined && !flag(data.landscape)) return;
      } else if (channel === 'pdf-save-file') {
        if (!record(data) || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > 150 * 1024 * 1024) return;
        if (data.filePath !== undefined && data.filePath !== '' && (!text(data.filePath, 1024) || /[\x00-\x1f]/.test(data.filePath) || /^(?:\\\\|\/\/|\\\?\\|\\\\\.\\)/.test(data.filePath) || !/\.pdf$/i.test(data.filePath))) return;
        if (data.defaultName !== undefined && (!text(data.defaultName, 255) || /[\x00-\x1f]/.test(data.defaultName))) return;
        if (data.saveAs !== undefined && !flag(data.saveAs)) return;
      } else if (channel === 'pdf-download-file') {
        if (!record(data) || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > 150 * 1024 * 1024) return;
        if (data.name !== undefined && (!text(data.name, 255) || /[\x00-\x1f]/.test(data.name))) return;
      } else if (channel === 'image-save-file') {
        if (!record(data) || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > 100 * 1024 * 1024) return;
        if (data.defaultName !== undefined && (!text(data.defaultName, 255) || /[\x00-\x1f]/.test(data.defaultName))) return;
        if (data.ext !== undefined && !['webp', 'jpg', 'jpeg', 'png', 'ico'].includes(String(data.ext).toLowerCase())) return;
        if (data.saveAs !== undefined && !flag(data.saveAs)) return;
      } else if (channel === 'image-copy-clipboard') {
        if (!record(data) || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > 50 * 1024 * 1024) return;
      } else if (channel === 'image-read-file') {
        if (!record(data) || !text(data.filePath, 1024) || /[\x00-\x1f]/.test(data.filePath) || /^(?:\\\\|\/\/|\\\?\\|\\\\\.\\)/.test(data.filePath) || !/\.(png|jpe?g|webp|gif|bmp|svg|ico|avif|jfif)$/i.test(data.filePath)) return;
      } else if (channel === 'image-read-clipboard') {
        if (data !== undefined) return;
      } else if (channel === 'pdf-pick-merge-files' || channel === 'pdf-pick-image-file') {
        if (data !== undefined) return;
      } else if (channel === 'import-detect-browsers') {
        if (data !== undefined) return;
      } else if (channel === 'import-preview-source') {
        if (!record(data) || !id(data.sourceId)) return;
        if (data.rootFoldersAsSpaces !== undefined && !flag(data.rootFoldersAsSpaces)) return;
      } else if (channel === 'import-pick-file') {
        if (data !== undefined) {
          if (!record(data)) return;
          if (data.rootFoldersAsSpaces !== undefined && !flag(data.rootFoldersAsSpaces)) return;
        }
      } else if (channel === 'import-execute') {
        if (!record(data) || !record(data.options)) return;
        const hasSrc = typeof data.sourceId === 'string' && id(data.sourceId);
        const hasFile = typeof data.fileToken === 'string' && id(data.fileToken);
        if (!hasSrc && !hasFile) return;
        for (const key of ['spaces', 'favorites', 'folders', 'openTabs', 'history', 'passwords', 'mergeIntoCurrentSpace', 'rootFoldersAsSpaces']) {
          if (data.options[key] !== undefined && !flag(data.options[key])) return;
        }
        if (data.options.targetSpaceIndex !== undefined && !index(data.options.targetSpaceIndex)) return;
      } else if (data !== undefined) return;
      return fn(event, data);
    };
  }
  return {
    on: (name, fn) => ipc.on(name, protect(name, fn)),
    handle: (name, fn) => ipc.handle(name, protect(name, fn))
  };
}

function upgradeHttpToHttps(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('http://')) return null;
  let u;
  try { u = new URL(rawUrl); } catch { return null; }
  if (u.protocol !== 'http:') return null;
  const host = (u.hostname || '').toLowerCase();
  if (!host) return null;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return null;
  }
  u.protocol = 'https:';
  return u.toString();
}

function safeFilename(name) {
  const base = path.win32.basename(name).replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[ .]+$/,'');
  if (!base || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base)) return 'telechargement';
  return base;
}

function mergeNotes(existing, incoming, baseVersions) {
  const curList = Array.isArray(existing) ? existing : [];
  const incList = Array.isArray(incoming) ? incoming : [];
  if (!baseVersions || !(baseVersions instanceof Map)) {
    return incList.slice(0, 10000);
  }
  const existingById = new Map(curList.map(n => [n.id, n]));
  const merged = [];
  const seen = new Set();

  for (const inc of incList) {
    if (!inc || !id(inc.id) || seen.has(inc.id)) continue;
    const cur = existingById.get(inc.id);
    const baseTs = baseVersions.get(inc.id);
    const incTs = Number.isFinite(inc.updatedAt) ? inc.updatedAt : 0;
    if (!cur) {
      // If another window deleted this note while it remained unchanged here, keep the deletion.
      if (baseTs !== undefined && incTs <= baseTs) continue;
      seen.add(inc.id);
      merged.push(inc);
      continue;
    }
    const curTs = Number.isFinite(cur.updatedAt) ? cur.updatedAt : 0;
    seen.add(inc.id);
    if (curTs > incTs) {
      merged.push(cur);
    } else {
      merged.push(inc);
    }
  }

  for (const cur of curList) {
    if (!cur || !id(cur.id) || seen.has(cur.id)) continue;
    const baseTs = baseVersions.get(cur.id);
    const curTs = Number.isFinite(cur.updatedAt) ? cur.updatedAt : 0;
    // Preserve notes created by another window after sender's base, or edited more recently there.
    if (baseTs === undefined || curTs > baseTs) {
      seen.add(cur.id);
      merged.push(cur);
    }
  }

  return merged.slice(0, 10000);
}

function isBlockedPrivateIpOrHost(rawHost) {
  const h = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0') return true;
  if (h.startsWith('::ffff:')) {
    return isBlockedPrivateIpOrHost(h.slice(7));
  }
  const ipVer = net.isIP(h);
  if (ipVer === 4) {
    const parts = h.split('.').map(Number);
    if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (ipVer === 6) {
    if (h === '::1' || h === '::') return true;
    if (/^(?:fe80|fe[89ab]|fc|fd)/i.test(h)) return true;
    return false;
  }
  return false;
}

async function readResponseBytesWithLimit(res, maxBytes) {
  if (!res || !Number.isFinite(maxBytes) || maxBytes <= 0) return null;
  const clRaw = res.headers?.get?.('content-length');
  if (clRaw !== null && clRaw !== undefined && clRaw !== '') {
    const cl = Number(clRaw);
    if (Number.isFinite(cl) && cl > maxBytes) {
      try { res.body?.cancel?.().catch?.(() => {}); } catch {}
      return null;
    }
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(Buffer.isBuffer(value) ? value : Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      }
      return Buffer.concat(chunks, total);
    } catch {
      try { await reader.cancel().catch(() => {}); } catch {}
      return null;
    }
  }
  if (typeof res.arrayBuffer === 'function') {
    try {
      const ab = await res.arrayBuffer();
      if (!ab || ab.byteLength > maxBytes) return null;
      return Buffer.from(ab);
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeBoostCss(rawCss) {
  if (typeof rawCss !== 'string' || !rawCss) return '';
  let css = rawCss.replace(/^```(?:css)?\s*/i, '').replace(/\s*```$/i, '').trim();
  css = css.replace(/@import\b[^;]*(?:;|$)/gi, '');
  css = css.replace(/expression\s*\([^)]*\)/gi, 'none');
  css = css.replace(/-moz-binding\s*:[^;]*(?:;|$)/gi, '');
  css = css.replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (_m, _q, inner) => {
    const val = String(inner || '').trim();
    if (/^#[a-z0-9_-]+$/i.test(val)) return `url(${val})`;
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(val)) return `url("${val}")`;
    return 'none';
  });
  return css.trim();
}

module.exports = {webURL, fileURL, faviconURL, upgradeHttpToHttps, isBlockedPrivateIpOrHost, readResponseBytesWithLimit, sanitizeBoostCss, guard, trusted, clean, mergeNotes, safeFilename, id, shellURL, allowedPartition};
