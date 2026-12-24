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

const tabURL = value => value === 'about:blank' || webURL(value);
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

const options = {
  sidebarColor: color, sidebarWidth: n => Number.isFinite(n) && n >= 100 && n <= 2000,
  sidebarAlignment: oneOf('left','right'), blurIntensity: oneOf('0px','8px','16px','28px'),
  dynamicBorderEnabled: flag, hardwareAcceleration: flag, activeSpace: index,
  tabSuspendEnabled: flag, liveTabLimit: oneOf(0,6,10,20,40), suspendTimeMinutes: oneOf(5,10,30,60),
  archiveEnabled: flag, archiveTimeHours: oneOf(0,12,24,168),
  adBlockerEnabled: flag, adBlockerLevel: oneOf('disabled','strict','standard'),
  searchEngine: oneOf('google','duckduckgo','bing','qwant'),
  userAgent: oneOf('default','chrome','firefox','safari','iphone','googlebot'),
  peekEnabled: flag, autoPipEnabled: flag, tidyDownloadsEnabled: flag, fiveSecPreviewEnabled: flag,
  aiEndpoint: v => v === '' || webURL(v),
  aiModel: v => text(v, 128) && !/[\x00-\x1f]/.test(v),
  aiApiKey: v => text(v, 512) && !/[\x00-\x1f]/.test(v),
  autoUpdateEnabled: flag,
  updateRepo: v => v === '' || (text(v, 140) && /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(v)),
  siteZoom: siteZoomMap,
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
  if (card.type === 'capture' && text(card.src, 2 * 1024 * 1024) && /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(card.src)) {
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
    return { id: item.id, name: item.name, space: item.space, collapsed: item.collapsed === true };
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
    return {
      id: item.id,
      kind: item.kind,
      title: item.title,
      content: text(item.content, 131072) ? item.content : '',
      items: cards,
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now()
    };
  }
  const validURL = type === 'tabs' ? tabURL(item.url) : webURL(item.url);
  if (!validURL || typeof item.title !== 'string') return null;
  const entry = {title:item.title.slice(0, 2048), url:item.url};
  if (type === 'history') return Number.isFinite(item.timestamp) ? {...entry, timestamp:item.timestamp} : null;
  if (!id(item.id) || !index(item.space)) return null;
  if (item.private === true) return null;
  const tab = {...entry, id:item.id, space:item.space, favicon:webURL(item.favicon) ? item.favicon : null};
  for (const key of ['pinned','favorite','active','sleeping']) {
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

function trusted(event, host) {
  return !!host && !host.isDestroyed() && event.sender === host &&
    event.senderFrame === host.mainFrame && event.senderFrame?.url === shellURL;
}

function guard(ipc, getHost) {
  function protect(channel, fn) {
    return (event, data) => {
      if (!trusted(event, getHost())) return;
      if (channel === 'sleepable-pages') {
        if (!Array.isArray(data) || data.length > 32 || !data.every(Number.isSafeInteger)) return;
      } else if (channel.startsWith('save-')) {
        data = clean(channel.slice(5), data);
        if (!data) return;
      } else if (channel.endsWith('-download') || channel === 'show-download-in-folder') {
        if (!id(data)) return;
      } else if (channel === 'capture-rect') {
        if (!record(data) || !['x','y','width','height'].every(k => Number.isFinite(data[k]) && data[k] >= 0 && data[k] <= 10000) ||
            data.width < 2 || data.height < 2) return;
      } else if (channel === 'preview-url') {
        if (!webURL(data)) return;
      } else if (channel === 'ask-ai') {
        if (!record(data) || !text(data.prompt, 8000) || !text(data.context, 80000)) return;
      } else if (channel === 'query-page-text' || channel === 'start-zap') {
        if (!Number.isSafeInteger(data)) return;
      } else if (channel === 'toggle-pip') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !flag(data.enable)) return;
      } else if (channel === 'apply-boost-js') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !text(data.code, 32768)) return;
      } else if (channel === 'set-guest-zoom') {
        if (!record(data) || !Number.isSafeInteger(data.id) || !Number.isFinite(data.factor) || data.factor < 0.25 || data.factor > 5) return;
      } else if (channel === 'remove-extension') {
        if (!text(data, 128) || !data) return;
      } else if (channel === 'open-little-arc') {
        if (data !== undefined && !webURL(data)) return;
      } else if (channel === 'set-space-color') {
        if (!record(data) || !color(data.color)) return;
      } else if (data !== undefined) return;
      return fn(event, data);
    };
  }
  return {
    on: (name, fn) => ipc.on(name, protect(name, fn)),
    handle: (name, fn) => ipc.handle(name, protect(name, fn))
  };
}

function safeFilename(name) {
  const base = path.win32.basename(name).replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[ .]+$/,'');
  if (!base || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base)) return 'telechargement';
  return base;
}

module.exports = {webURL, guard, trusted, clean, safeFilename, id, shellURL, allowedPartition};
