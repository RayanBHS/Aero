const { app, BrowserWindow, Menu, clipboard, ipcMain: nativeIPC, session, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');

// Performance Switches (Read settings synchronously on startup to toggle Hardware Acceleration)
let hardwareAcceleration = true;
let initialSettings = null;
try {
  const userDataPathTemp = app.getPath('userData');
  const settingsPathTemp = path.join(userDataPathTemp, 'aero-settings.json');
  if (fs.existsSync(settingsPathTemp)) {
    initialSettings = JSON.parse(fs.readFileSync(settingsPathTemp, 'utf8'));
    if (initialSettings && typeof initialSettings.hardwareAcceleration !== 'undefined') {
      hardwareAcceleration = initialSettings.hardwareAcceleration;
    }
  }
} catch (e) {}

if (hardwareAcceleration) {
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-oop-rasterization');
  app.commandLine.appendSwitch('enable-zero-copy');
} else {
  app.disableHardwareAcceleration();
}
app.commandLine.appendSwitch('enable-fast-unload');

let mainWindow;
let littleArcWindow = null;
const security = require('./security');
const ipcMain = security.guard(nativeIPC, () => mainWindow?.webContents);
const guests = new Set();
const configuredSessions = new WeakSet();
const sessionRevokers = [];
const activity = require('./tab-activity');

let blockedCount = 0;
let blockPatterns = new Set();
let adBlockerEnabled = initialSettings?.adBlockerEnabled !== false;
let adBlockerLevel = initialSettings?.adBlockerLevel || 'standard';
let tidyDownloadsEnabled = initialSettings?.tidyDownloadsEnabled === true;
let aiConfig = {
  endpoint: initialSettings?.aiEndpoint || '',
  model: initialSettings?.aiModel || '',
  apiKey: initialSettings?.aiApiKey || ''
};
const DEFAULT_UPDATE_REPO = 'RayanBHS/Aero';
let autoUpdateEnabled = initialSettings?.autoUpdateEnabled !== false;
let updateRepo = typeof initialSettings?.updateRepo === 'string' && initialSettings.updateRepo
  ? initialSettings.updateRepo
  : DEFAULT_UPDATE_REPO;
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch {}
let currentSpaceRgb = '99,102,241';

const OVERLAY_SCROLLBAR_SCRIPT = `(() => {
  const rgb = globalThis.__aeroSpaceRgb || '99,102,241';
  if (globalThis.__aeroUpdateScrollbarColor) {
    globalThis.__aeroUpdateScrollbarColor(rgb);
    return;
  }
  const host = document.createElement('div');
  host.setAttribute('data-aero-scrollbar', '');
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(\`
    :host {
      all: initial !important;
      position: fixed !important;
      top: 2px !important;
      right: 1.5px !important;
      bottom: 2px !important;
      width: 8px !important;
      z-index: 2147483647 !important;
      pointer-events: none !important;
      display: block !important;
    }
    .thumb {
      position: absolute;
      top: 0;
      right: 0;
      width: 2px;
      border-radius: 999px;
      opacity: 0;
      pointer-events: none;
      cursor: pointer;
      transition: opacity .18s ease, width .12s ease;
      will-change: transform, height, opacity;
    }
    .thumb::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: -5px;
      right: -2px;
    }
    .thumb.visible {
      opacity: 0.78;
      pointer-events: auto;
    }
    .thumb.wide, .thumb:hover {
      width: 3.5px;
      opacity: 0.95;
    }
  \`);
  shadow.adoptedStyleSheets = [sheet];
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  shadow.appendChild(thumb);

  function mount() {
    if (document.documentElement && !host.isConnected) {
      document.documentElement.appendChild(host);
    }
  }
  mount();

  let hideTimer = null;
  let dragging = null;
  let nearEdge = false;

  function applyColor(nextRgb) {
    thumb.style.backgroundColor = 'rgba(' + nextRgb + ', 0.9)';
    thumb.style.boxShadow = 'none';
  }
  applyColor(rgb);
  globalThis.__aeroUpdateScrollbarColor = applyColor;

  function metrics() {
    const el = document.scrollingElement || document.documentElement;
    if (!el) return null;
    const viewH = window.innerHeight;
    const scrollH = Math.max(el.scrollHeight, document.body?.scrollHeight || 0);
    if (scrollH <= viewH + 2 || document.fullscreenElement) return null;
    const trackH = Math.max(40, viewH - 6);
    const thumbH = Math.max(30, Math.round((viewH / scrollH) * trackH));
    const maxScroll = scrollH - viewH;
    const maxTop = trackH - thumbH;
    const top = maxScroll > 0 ? Math.min(maxTop, Math.max(0, (el.scrollTop / maxScroll) * maxTop)) : 0;
    return { el, scrollH, viewH, trackH, thumbH, maxScroll, maxTop, top };
  }

  function sync(reveal = false) {
    mount();
    const m = metrics();
    if (!m) {
      thumb.classList.remove('visible', 'wide');
      return;
    }
    thumb.style.height = m.thumbH + 'px';
    thumb.style.transform = 'translateY(' + m.top.toFixed(1) + 'px)';
    if (reveal || nearEdge || dragging) {
      thumb.classList.add('visible');
      clearTimeout(hideTimer);
      if (!nearEdge && !dragging) {
        hideTimer = setTimeout(() => {
          if (!nearEdge && !dragging) thumb.classList.remove('visible');
        }, 850);
      }
    }
  }

  window.addEventListener('scroll', () => sync(true), { passive: true, capture: true });
  window.addEventListener('resize', () => sync(false), { passive: true });

  window.addEventListener('mousemove', e => {
    if (dragging) {
      const m = metrics();
      if (!m || m.maxTop <= 0) return;
      const ratio = (dragging.startTop + (e.clientY - dragging.startY)) / m.maxTop;
      m.el.scrollTop = Math.max(0, Math.min(m.maxScroll, ratio * m.maxScroll));
      sync(true);
      return;
    }
    const edge = e.clientX >= window.innerWidth - 10;
    if (edge !== nearEdge) {
      nearEdge = edge;
      thumb.classList.toggle('wide', edge);
      if (edge) sync(true);
      else {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          if (!nearEdge && !dragging) thumb.classList.remove('visible');
        }, 500);
      }
    }
  }, { passive: true });

  thumb.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const m = metrics();
    if (!m) return;
    dragging = { startY: e.clientY, startTop: m.top };
    thumb.classList.add('visible', 'wide');
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = null;
    if (!nearEdge) {
      thumb.classList.remove('wide');
      hideTimer = setTimeout(() => {
        if (!nearEdge && !dragging) thumb.classList.remove('visible');
      }, 650);
    }
  }, { passive: true });

  new MutationObserver(() => { if (!host.isConnected) mount(); }).observe(document.documentElement, { childList: true });
  sync(false);
})()`;

async function applyGuestOverlayScrollbar(page) {
  if (!page || page.isDestroyed()) return;
  const rgb = currentSpaceRgb;
  const css = `
    html, body { scrollbar-width: none !important; }
    html::-webkit-scrollbar, body::-webkit-scrollbar {
      width: 0px !important; height: 0px !important; display: none !important; background: transparent !important;
    }
    *:not(html):not(body)::-webkit-scrollbar {
      width: 2px !important; height: 2px !important; background: transparent !important;
    }
    *:not(html):not(body)::-webkit-scrollbar-button {
      display: none !important; width: 0 !important; height: 0 !important;
    }
    *:not(html):not(body)::-webkit-scrollbar-track,
    *:not(html):not(body)::-webkit-scrollbar-corner {
      background: transparent !important;
    }
    *:not(html):not(body)::-webkit-scrollbar-thumb {
      background: rgba(${rgb}, 0.65) !important; border-radius: 999px !important;
    }
    *:not(html):not(body)::-webkit-scrollbar-thumb:hover {
      background: rgb(${rgb}) !important;
    }
  `;
  try {
    if (page._scrollbarCssKey) {
      await page.removeInsertedCSS(page._scrollbarCssKey, { cssOrigin: 'user' }).catch(() => {});
    }
    page._scrollbarCssKey = await page.insertCSS(css, { cssOrigin: 'user' });
    await page.executeJavaScriptInIsolatedWorld(1004, [
      { code: `globalThis.__aeroSpaceRgb = ${JSON.stringify(rgb)};` },
      { code: OVERLAY_SCROLLBAR_SCRIPT }
    ]);
  } catch {}
}

ipcMain.on('set-space-color', (_event, { color }) => {
  const parts = color.slice(1).match(/../g);
  if (!parts) return;
  currentSpaceRgb = parts.map(p => parseInt(p, 16)).join(',');
  for (const page of guests) {
    if (!page.isDestroyed()) applyGuestOverlayScrollbar(page);
  }
});

const STRICT_PATTERNS = [
  'cookiebot.com', 'onetrust.com', 'consensu.org', 'cookiecontrol.com',
  'trustarc.com', 'optanon.com', 'cookieconsent.com', 'usercentrics.eu',
  'quantcast.mgr.consensu.org', 'civiccomputing.com', 'cookie-script.com',
  'facebook.net', 'connect.facebook.net', 'platform.twitter.com',
  'linkedin.com/count', 'platform.linkedin.com', 'sharethis.com', 'addthis.com'
];

const userDataPath = app.getPath('userData');
const historyPath = path.join(userDataPath, 'aero-history.json');
const settingsPath = path.join(userDataPath, 'aero-settings.json');
const blocklistPath = path.join(userDataPath, 'aero-blocklist.json');
const tabsPath = path.join(userDataPath, 'aero-tabs.json');
const spacesPath = path.join(userDataPath, 'aero-spaces.json');
const foldersPath = path.join(userDataPath, 'aero-folders.json');
const boostsPath = path.join(userDataPath, 'aero-boosts.json');
const notesPath = path.join(userDataPath, 'aero-notes.json');
const downloadsPath = path.join(userDataPath, 'aero-downloads.json');

if (!fs.existsSync(userDataPath)) {
  fs.mkdirSync(userDataPath, { recursive: true });
}

ipcMain.handle('sleepable-pages', async (_, ids) => {
  const candidates = [...guests].filter(page => !page.isDestroyed() && ids.includes(page.id));
  const results = await Promise.all(candidates.map(async page => {
    const id = page.id;
    return await activity.canSleep(page) ? id : null;
  }));
  return results.filter(Number.isInteger);
});

function clearPermissions() {
  for (const fn of sessionRevokers) fn();
  for (const page of guests) if (!page.isDestroyed()) page.reload();
}
ipcMain.handle('reset-permissions', () => { clearPermissions(); return true; });

// =============================================
// NATIVE ADBLOCKER (session.webRequest based)
// =============================================
const BUILT_IN_PATTERNS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'google-analytics.com', 'googletagmanager.com', 'googletagservices.com',
  'facebook.net', 'connect.facebook.net',
  'ads.yahoo.com', 'analytics.yahoo.com',
  'amazon-adsystem.com',
  'adnxs.com', 'adsrvr.org', 'adform.net', 'adcolony.com',
  'serving-sys.com', 'smaato.net', 'smartadserver.com',
  'taboola.com', 'outbrain.com', 'mgid.com', 'revcontent.com',
  'criteo.com', 'criteo.net',
  'pubmatic.com', 'openx.net', 'rubiconproject.com',
  'moatads.com', 'doubleverify.com', 'adzerk.net',
  'hotjar.com', 'clarity.ms', 'fullstory.com', 'mouseflow.com',
  'mixpanel.com', 'segment.com', 'amplitude.com',
  'chartbeat.com', 'parsely.com', 'newrelic.com',
  'scorecardresearch.com', 'quantserve.com', 'comscore.com',
  'zedo.com', 'mediamath.com', 'mathtag.com',
  'demdex.net', 'omtrdc.net', 'everesttech.net',
  'exelator.com', 'bluekai.com', 'addthis.com',
  'sharethis.com', 'tiqcdn.com', 'truste.com',
  'cookiebot.com', 'onetrust.com', 'consensu.org',
  'bidswitch.net', 'casalemedia.com', 'contextweb.com',
  'yieldmanager.com',
  'popads.net', 'popcash.net', 'propellerads.com',
  'trafficjunky.com', 'exoclick.com', 'juicyads.com'
];

// Serialize writes per file so rapid moves cannot overwrite a newer layout.
const writes = new Map();
function saveSnapshot(file, data) {
  const json = JSON.stringify(data);
  const pending = (writes.get(file) || Promise.resolve()).then(async () => {
    const temp = file + '.' + process.pid + '.tmp';
    await fs.promises.writeFile(temp, json);
    await fs.promises.rename(temp, file);
  }).catch(err => console.error('Save failed', err)).finally(() => {
    if (writes.get(file) === pending) writes.delete(file);
  });
  writes.set(file, pending);
}
app.on('before-quit', event => {
  if (!writes.size) return;
  event.preventDefault();
  Promise.all([...writes.values()]).then(() => app.quit());
});

function loadBlocklist() {
  BUILT_IN_PATTERNS.forEach(p => blockPatterns.add(p));
  try {
    if (fs.existsSync(blocklistPath)) {
      const data = JSON.parse(fs.readFileSync(blocklistPath, 'utf8'));
      if (Array.isArray(data)) {
        data.forEach(p => blockPatterns.add(p));
      }
      console.log(`Loaded ${blockPatterns.size} block patterns from cache`);
    }
  } catch (err) {
    console.error('Failed to load cached blocklist:', err);
  }
}

function downloadExtendedBlocklist() {
  const url = 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts';
  const req = https.get(url, { timeout: 10000 }, (res) => {
    res.on('error', err => console.error('Blocklist request failed:', err.message));
    if (res.statusCode !== 200) { res.resume(); return; }
    const domains = new Set();
    let carry = '';
    let bytes = 0;
    function parseLine(line) {
      if (!line.startsWith('0.0.0.0 ') || line.includes('localhost')) return;
      const domain = line.split(/\s+/, 2)[1];
      if (domain && domain.length <= 253 && /^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(domain)) {
        domains.add(domain.toLowerCase());
      }
    }
    res.setEncoding('utf8');
    res.on('data', chunk => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 32 * 1024 * 1024) return res.destroy();
      const lines = (carry + chunk).split('\n');
      carry = lines.pop();
      if (carry.length > 65536) return res.destroy();
      for (const line of lines) parseLine(line);
    });
    res.on('end', () => {
      if (!res.complete) return;
      parseLine(carry);
      if (!domains.size) return;
      saveSnapshot(blocklistPath, [...domains]);
      for (const domain of BUILT_IN_PATTERNS) domains.add(domain);
      blockPatterns = domains;
    });
  });

  req.on('error', err => console.error('Failed to download blocklist:', err));
  req.on('timeout', () => { req.destroy(); console.error('Blocklist download timed out'); });
}

const strictDomains = new Set(STRICT_PATTERNS);
function isBlocked(url) {
  try {
    const {hostname, pathname} = new URL(url);
    const strict = adBlockerLevel === 'strict';
    let host = hostname.replace(/\.$/, '');
    while (host) {
      if (blockPatterns.has(host) || (strict && strictDomains.has(host))) return true;
      if (host === 'facebook.com' && /^\/tr(?:\/|$)/.test(pathname)) return true;
      if (host === 'yimg.com' && pathname.startsWith('/a/')) return true;
      if (strict && host === 'linkedin.com' && /^\/count(?:\/|$)/.test(pathname)) return true;
      const dot = host.indexOf('.');
      if (dot === -1) break;
      host = host.slice(dot + 1);
    }
  } catch { /* Non-URL requests do not match a domain. */ }
  return false;
}

let statsTimer;
function attachAdBlockerToSession(ses) {
  ses.webRequest.onBeforeRequest((details, callback) => {
    const active = adBlockerEnabled && adBlockerLevel !== 'disabled';
    if (active && isBlocked(details.url)) {
      blockedCount++;
      if (!statsTimer) statsTimer = setTimeout(() => {
        statsTimer = null;
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ad-blocked', {count:blockedCount});
      }, 500);
      callback({ cancel: true });
    } else {
      callback({});
    }
  });
}

// =============================================
// DOWNLOADS TRACKER & TIDY DOWNLOADS
// =============================================
let downloads = [];
const activeDownloads = new Map();

function tidyFilename(name) {
  const ext = path.extname(name);
  let stem = path.basename(name, ext);
  stem = stem
    .replace(/^[0-9a-f]{8,36}[-_]+/i, '')
    .replace(/[-_]+(final|copy|copie|\d{10,14})$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stem.length >= 3) {
    stem = stem.charAt(0).toUpperCase() + stem.slice(1);
    return security.safeFilename(stem + ext);
  }
  return security.safeFilename(name);
}

function attachDownloadTrackerToSession(ses) {
  ses.on('will-download', (event, item, webContents) => {
    if (!guests.has(webContents)) return event.preventDefault();
    activity.download(webContents, item);
    const rawName = item.getFilename();
    const filename = tidyDownloadsEnabled ? tidyFilename(rawName) : security.safeFilename(rawName);
    item.setSaveDialogOptions({defaultPath: path.join(app.getPath('downloads'), filename)});

    const downloadId = 'dl_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const downloadState = {
      id: downloadId,
      filename: filename,
      savePath: '',
      totalBytes: item.getTotalBytes(),
      receivedBytes: 0,
      paused: false,
      state: 'progressing',
      startTime: Date.now()
    };
    downloads.unshift(downloadState);
    activeDownloads.set(downloadId, item);
    sendDownloadUpdate(downloadState);

    let lastUpdate = 0;
    item.on('updated', (event, state) => {
      const paused = item.isPaused();
      if (state === 'progressing' && paused === downloadState.paused && Date.now() - lastUpdate < 250) return;
      lastUpdate = Date.now();
      downloadState.paused = paused;
      if (state === 'interrupted') {
        downloadState.state = 'interrupted';
      } else if (state === 'progressing') {
        downloadState.state = 'progressing';
        downloadState.receivedBytes = item.getReceivedBytes();
        downloadState.totalBytes = item.getTotalBytes();
      }
      sendDownloadUpdate(downloadState);
    });

    item.once('done', (event, state) => {
      downloadState.paused = false;
      downloadState.state = state;
      downloadState.savePath = item.getSavePath();
      if (downloadState.savePath) downloadState.filename = path.basename(downloadState.savePath);
      downloadState.receivedBytes = item.getReceivedBytes();
      activeDownloads.delete(downloadId);
      sendDownloadUpdate(downloadState);
      saveDownloadsToDisk();
    });
  });
}

function configureGuestSession(ses) {
  if (!ses || configuredSessions.has(ses)) return;
  configuredSessions.add(ses);
  const revoke = require('./permissions')(ses, page => guests.has(page), async (site, label) => {
    const {response} = await dialog.showMessageBox(mainWindow, {
      type: 'question', title: 'Autorisation du site', message: site, detail: label + ' — autoriser pour cette session ?',
      buttons: ['Refuser', 'Autoriser'], defaultId: 0, cancelId: 0
    });
    return response === 1;
  });
  sessionRevokers.push(revoke);
  attachAdBlockerToSession(ses);
  attachDownloadTrackerToSession(ses);
}

function loadDownloadsHistory() {
  try {
    if (fs.existsSync(downloadsPath)) {
      const saved = JSON.parse(fs.readFileSync(downloadsPath, 'utf8'));
      if (Array.isArray(saved)) downloads = saved.filter(d => d && security.id(d.id) &&
        typeof d.filename === 'string' && typeof d.savePath === 'string' &&
        ['progressing','completed','cancelled','interrupted'].includes(d.state));
      downloads.forEach(dl => {
        if (dl.state === 'progressing') dl.state = 'interrupted';
      });
    }
  } catch (err) {
    console.error('Failed to load downloads list:', err);
  }
}

// =============================================
// RICH PAGE CONTEXT MENU
// =============================================
function showGuestContextMenu(page, params) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const sendAction = (action, payload = {}) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('context-action', { action, guestId: page.id, ...payload });
    }
  };
  const items = [];

  if (params.linkURL && security.webURL(params.linkURL)) {
    items.push(
      { label: 'Aperçu rapide (Peek)', click: () => sendAction('peek-url', { url: params.linkURL }) },
      { label: 'Ouvrir dans un nouvel onglet', click: () => sendAction('open-tab', { url: params.linkURL }) },
      { label: 'Ouvrir en vue partagée', click: () => sendAction('split-url', { url: params.linkURL }) },
      { label: 'Ouvrir dans un onglet privé', click: () => sendAction('private-url', { url: params.linkURL }) },
      { label: 'Résumé 5 secondes (Aero Max)', click: () => sendAction('preview-5s', { url: params.linkURL, x: params.x, y: params.y }) },
      { label: 'Copier l’adresse du lien', click: () => clipboard.writeText(params.linkURL) },
      { type: 'separator' }
    );
  }

  if (params.mediaType === 'image' && params.srcURL && security.webURL(params.srcURL)) {
    items.push(
      { label: 'Ouvrir l’image dans un nouvel onglet', click: () => sendAction('open-tab', { url: params.srcURL }) },
      { label: 'Enregistrer l’image sous…', click: () => { if (!page.isDestroyed()) page.downloadURL(params.srcURL); } },
      { label: 'Copier l’adresse de l’image', click: () => clipboard.writeText(params.srcURL) },
      { type: 'separator' }
    );
  }

  if (params.isEditable) {
    items.push(
      { label: 'Couper', role: 'cut', enabled: params.editFlags.canCut },
      { label: 'Copier', role: 'copy', enabled: params.editFlags.canCopy },
      { label: 'Coller', role: 'paste', enabled: params.editFlags.canPaste },
      { label: 'Tout sélectionner', role: 'selectAll', enabled: params.editFlags.canSelectAll },
      { type: 'separator' }
    );
  } else if (params.selectionText && params.selectionText.trim()) {
    const snippet = params.selectionText.trim();
    const short = snippet.length > 28 ? snippet.slice(0, 28) + '…' : snippet;
    items.push(
      { label: 'Copier', role: 'copy' },
      { label: `Rechercher « ${short} »`, click: () => sendAction('search-selection', { query: snippet }) },
      { label: 'Envoyer vers une Note Aero', click: () => sendAction('selection-to-note', { text: snippet, url: page.getURL() }) },
      { type: 'separator' }
    );
  }

  items.push(
    { label: 'Précédent', enabled: page.navigationHistory ? page.navigationHistory.canGoBack() : page.canGoBack(), click: () => !page.isDestroyed() && page.goBack() },
    { label: 'Suivant', enabled: page.navigationHistory ? page.navigationHistory.canGoForward() : page.canGoForward(), click: () => !page.isDestroyed() && page.goForward() },
    { label: 'Actualiser', click: () => !page.isDestroyed() && page.reload() },
    { type: 'separator' },
    { label: 'Rechercher / Demander à la page (Ctrl+F)', click: () => sendAction('open-find') },
    { label: 'Capturer une zone vers Easel… (Ctrl+Shift+S)', click: () => sendAction('capture-region') },
    { label: 'Personnaliser ce site (Boost)…', click: () => sendAction('open-boost') },
    { type: 'separator' },
    { label: 'Inspecter l’élément', click: () => !page.isDestroyed() && page.inspectElement(params.x, params.y) }
  );

  Menu.buildFromTemplate(items).popup({ window: mainWindow });
}

// =============================================
// WINDOWS (MAIN & LITTLE ARC)
// =============================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 850,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    show: false,
    backgroundColor: '#1a1a2e',
    webPreferences: {
      sandbox: true,
      webSecurity: true,
      partition: 'persist:aero-interface',
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  const host = mainWindow.webContents;
  host.session.setPermissionRequestHandler((_page, _name, reply) => reply(false));
  host.session.setPermissionCheckHandler(() => false);
  host.session.on('will-download', event => event.preventDefault());
  require('./page-events')(host, guests, {
    onGuestSession: configureGuestSession,
    onContextMenu: showGuestContextMenu,
    getParentWindow: () => mainWindow,
    onGuestAttach: page => {
      page.on('dom-ready', () => applyGuestOverlayScrollbar(page));
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('app-command', (_e, cmd) => {
    if ((cmd === 'browser-backward' || cmd === 'browser-forward') && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mouse-nav-command', cmd === 'browser-backward' ? 'back' : 'forward');
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    const cliUrl = process.argv.slice(1).find(arg => /^https?:\/\//i.test(arg) && security.webURL(arg));
    if (cliUrl) createLittleArcWindow(cliUrl);
    if (app.isPackaged) {
      setTimeout(() => { if (autoUpdateEnabled) checkForBrowserUpdates(false); }, 4500);
      setInterval(() => { if (autoUpdateEnabled) checkForBrowserUpdates(false); }, 4 * 3600 * 1000);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (littleArcWindow && !littleArcWindow.isDestroyed()) littleArcWindow.close();
  });
}

function createLittleArcWindow(targetUrl = 'https://www.google.com') {
  if (!security.webURL(targetUrl)) return;
  if (littleArcWindow && !littleArcWindow.isDestroyed()) {
    littleArcWindow.loadURL(targetUrl).catch(() => {});
    littleArcWindow.focus();
    return;
  }
  littleArcWindow = new BrowserWindow({
    width: 760,
    height: 580,
    minWidth: 420,
    minHeight: 360,
    title: 'Little Aero',
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });
  const ses = littleArcWindow.webContents.session;
  configureGuestSession(ses);
  littleArcWindow.webContents.setWindowOpenHandler(({url}) => {
    if (security.webURL(url) && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('open-tab', url);
      mainWindow.focus();
    }
    return { action: 'deny' };
  });
  const menu = Menu.buildFromTemplate([
    {
      label: 'Ouvrir dans Aero Browser',
      accelerator: 'CmdOrCtrl+O',
      click: () => {
        const current = littleArcWindow?.webContents.getURL();
        if (current && security.webURL(current) && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('open-tab', current);
          mainWindow.focus();
          littleArcWindow.close();
        }
      }
    }
  ]);
  littleArcWindow.setMenu(menu);
  littleArcWindow.loadURL(targetUrl).catch(() => {});
  littleArcWindow.on('closed', () => { littleArcWindow = null; });
}

ipcMain.on('open-little-arc', (_event, url) => {
  createLittleArcWindow(url || 'https://www.google.com');
});

// =============================================
// IPC HANDLERS
// =============================================
ipcMain.on('minimize-window', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('maximize-window', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});
ipcMain.on('close-window', () => { if (mainWindow) mainWindow.close(); });

ipcMain.on('save-history', (_event, data) => saveSnapshot(historyPath, data));
ipcMain.handle('load-history', async () => {
  try {
    if (fs.existsSync(historyPath)) {
      const data = await fs.promises.readFile(historyPath, 'utf8');
      return security.clean('history', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load history:', err); }
  return [];
});

ipcMain.on('save-settings', (_event, data) => {
  if (data) {
    if (typeof data.adBlockerEnabled !== 'undefined') adBlockerEnabled = data.adBlockerEnabled;
    if (typeof data.adBlockerLevel !== 'undefined') adBlockerLevel = data.adBlockerLevel;
    if (typeof data.tidyDownloadsEnabled !== 'undefined') tidyDownloadsEnabled = data.tidyDownloadsEnabled;
    if (typeof data.aiEndpoint !== 'undefined') aiConfig.endpoint = data.aiEndpoint;
    if (typeof data.aiModel !== 'undefined') aiConfig.model = data.aiModel;
    if (typeof data.aiApiKey !== 'undefined') aiConfig.apiKey = data.aiApiKey;
    if (typeof data.autoUpdateEnabled !== 'undefined') {
      autoUpdateEnabled = data.autoUpdateEnabled;
      if (autoUpdater) autoUpdater.autoDownload = autoUpdateEnabled;
    }
    if (typeof data.updateRepo === 'string') updateRepo = data.updateRepo;
  }
  saveSnapshot(settingsPath, data);
});

ipcMain.handle('load-settings', async () => {
  try {
    if (fs.existsSync(settingsPath)) {
      const data = await fs.promises.readFile(settingsPath, 'utf8');
      const settings = security.clean('settings', JSON.parse(data));
      if (settings) {
        if (typeof settings.adBlockerEnabled !== 'undefined') adBlockerEnabled = settings.adBlockerEnabled;
        if (typeof settings.adBlockerLevel !== 'undefined') adBlockerLevel = settings.adBlockerLevel;
        if (typeof settings.tidyDownloadsEnabled !== 'undefined') tidyDownloadsEnabled = settings.tidyDownloadsEnabled;
        if (typeof settings.aiEndpoint !== 'undefined') aiConfig.endpoint = settings.aiEndpoint;
        if (typeof settings.aiModel !== 'undefined') aiConfig.model = settings.aiModel;
        if (typeof settings.aiApiKey !== 'undefined') aiConfig.apiKey = settings.aiApiKey;
        if (typeof settings.autoUpdateEnabled !== 'undefined') {
          autoUpdateEnabled = settings.autoUpdateEnabled;
          if (autoUpdater) autoUpdater.autoDownload = autoUpdateEnabled;
        }
        if (typeof settings.updateRepo === 'string') updateRepo = settings.updateRepo;
      }
      return settings;
    }
  } catch (err) { console.error('Failed to load settings:', err); }
  return null;
});

ipcMain.handle('clear-browsing-data', async () => {
  try {
    await session.defaultSession.clearCache();
    await session.defaultSession.clearStorageData();
    clearPermissions();
    return true;
  } catch (err) {
    console.error('Failed to clear browsing data:', err);
    return false;
  }
});

ipcMain.handle('get-initial-stats', () => ({ blockedCount, blocklistSize: blockPatterns.size }));

function sendDownloadUpdate(dlState) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('download-update', dlState);
  }
}
function saveDownloadsToDisk() { saveSnapshot(downloadsPath, downloads); }

ipcMain.on('cancel-download', (_event, id) => { const item = activeDownloads.get(id); if (item) item.cancel(); });
ipcMain.on('pause-download', (_event, id) => { const item = activeDownloads.get(id); if (item) item.pause(); });
ipcMain.on('resume-download', (_event, id) => { const item = activeDownloads.get(id); if (item) item.resume(); });

function completedFile(id) {
  const entry = downloads.find(item => item.id === id && item.state === 'completed');
  if (!entry || !entry.savePath || !path.win32.isAbsolute(entry.savePath) ||
      entry.savePath.replace(/^[a-z]:/i, '').includes(':') ||
      path.basename(entry.savePath) !== entry.filename) return;
  try {
    if (fs.lstatSync(entry.savePath).isFile()) return entry.savePath;
  } catch { /* File has moved or was removed. */ }
}

ipcMain.on('open-download', (_event, id) => {
  const file = completedFile(id);
  if (!file) return;
  if (!/\.(png|jpe?g|gif|webp|pdf|txt|mp3|mp4|wav)$/i.test(file)) return shell.showItemInFolder(file);
  shell.openPath(file).catch(err => console.error('Failed to open file:', err));
});

ipcMain.on('show-download-in-folder', (_event, id) => {
  const file = completedFile(id);
  if (file) shell.showItemInFolder(file);
});

ipcMain.handle('load-downloads', () => downloads);

// Tabs, Spaces, Folders, Boosts, Notes IPC handlers
ipcMain.on('save-tabs', (_event, data) => saveSnapshot(tabsPath, data));
ipcMain.handle('load-tabs', async () => {
  try {
    if (fs.existsSync(tabsPath)) {
      const data = await fs.promises.readFile(tabsPath, 'utf8');
      return security.clean('tabs', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load tabs:', err); }
  return [];
});

ipcMain.on('save-spaces', (_event, data) => saveSnapshot(spacesPath, data));
ipcMain.handle('load-spaces', async () => {
  try {
    if (fs.existsSync(spacesPath)) {
      const data = await fs.promises.readFile(spacesPath, 'utf8');
      return security.clean('spaces', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load spaces:', err); }
  return null;
});

ipcMain.on('save-folders', (_event, data) => saveSnapshot(foldersPath, data));
ipcMain.handle('load-folders', async () => {
  try {
    if (fs.existsSync(foldersPath)) {
      const data = await fs.promises.readFile(foldersPath, 'utf8');
      return security.clean('folders', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load folders:', err); }
  return [];
});

ipcMain.on('save-boosts', (_event, data) => saveSnapshot(boostsPath, data));
ipcMain.handle('load-boosts', async () => {
  try {
    if (fs.existsSync(boostsPath)) {
      const data = await fs.promises.readFile(boostsPath, 'utf8');
      return security.clean('boosts', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load boosts:', err); }
  return [];
});

ipcMain.on('save-notes', (_event, data) => saveSnapshot(notesPath, data));
ipcMain.handle('load-notes', async () => {
  try {
    if (fs.existsSync(notesPath)) {
      const data = await fs.promises.readFile(notesPath, 'utf8');
      return security.clean('notes', JSON.parse(data), true);
    }
  } catch (err) { console.error('Failed to load notes:', err); }
  return [];
});

// =============================================
// GUEST HELPERS (CAPTURE, PIP, BOOSTS, ZOOM, AI)
// =============================================
function findGuest(id) {
  for (const page of guests) {
    if (!page.isDestroyed() && page.id === id) return page;
  }
  return null;
}

ipcMain.handle('capture-rect', async (_event, rect) => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    const image = await mainWindow.webContents.capturePage({
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    });
    clipboard.writeImage(image);
    return image.toDataURL();
  } catch {
    return null;
  }
});

ipcMain.handle('set-guest-zoom', (_event, { id, factor }) => {
  const page = findGuest(id);
  if (!page) return false;
  page.setZoomFactor(factor);
  return true;
});

ipcMain.handle('query-page-text', async (_event, id) => {
  const page = findGuest(id);
  if (!page) return '';
  try {
    const text = await page.executeJavaScriptInIsolatedWorld(1002, [{
      code: `(() => (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40000))()`
    }]);
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
});

ipcMain.handle('toggle-pip', async (_event, { id, enable }) => {
  const page = findGuest(id);
  if (!page) return false;
  try {
    return await page.executeJavaScriptInIsolatedWorld(1002, [{
      code: enable
        ? `(() => {
             const v = [...document.querySelectorAll('video')].find(el => !el.paused && !el.ended && el.readyState >= 2);
             if (!v || document.pictureInPictureElement) return false;
             return v.requestPictureInPicture().then(() => true).catch(() => false);
           })()`
        : `(() => {
             if (!document.pictureInPictureElement) return false;
             return document.exitPictureInPicture().then(() => true).catch(() => false);
           })()`
    }], true);
  } catch {
    return false;
  }
});

ipcMain.handle('apply-boost-js', async (_event, { id, code }) => {
  const page = findGuest(id);
  if (!page || !code.trim()) return false;
  try {
    await page.executeJavaScriptInIsolatedWorld(1003, [{ code }]);
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('start-zap', async (_event, id) => {
  const page = findGuest(id);
  if (!page) return null;
  try {
    return await page.executeJavaScriptInIsolatedWorld(1002, [{
      code: `new Promise(resolve => {
        const box = document.createElement('div');
        Object.assign(box.style, {
          position: 'fixed', pointerEvents: 'none', zIndex: '2147483647',
          border: '2px solid #ef4444', background: 'rgba(239,68,68,0.18)',
          borderRadius: '6px', transition: 'all .06s'
        });
        document.documentElement.appendChild(box);
        let target = null;
        function selectorFor(el) {
          if (el.id && /^[a-zA-Z][\\w-]*$/.test(el.id)) return '#' + el.id;
          const parts = [];
          let cur = el;
          while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 4) {
            let s = cur.tagName.toLowerCase();
            if (cur.classList.length) {
              const cls = [...cur.classList].filter(c => /^[a-zA-Z][\\w-]*$/.test(c)).slice(0, 2);
              if (cls.length) s += '.' + cls.join('.');
            }
            parts.unshift(s);
            cur = cur.parentElement;
          }
          return parts.join(' > ');
        }
        function onMove(e) {
          target = e.target;
          const r = target.getBoundingClientRect();
          Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        function cleanup(res) {
          window.removeEventListener('mousemove', onMove, true);
          window.removeEventListener('click', onClick, true);
          window.removeEventListener('keydown', onKey, true);
          box.remove();
          resolve(res);
        }
        function onClick(e) {
          e.preventDefault();
          e.stopPropagation();
          if (target && target !== document.body && target !== document.documentElement) {
            const sel = selectorFor(target);
            target.style.setProperty('display', 'none', 'important');
            cleanup(sel);
          } else cleanup(null);
        }
        function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); cleanup(null); } }
        window.addEventListener('mousemove', onMove, true);
        window.addEventListener('click', onClick, true);
        window.addEventListener('keydown', onKey, true);
      })`
    }], true);
  } catch {
    return null;
  }
});

// 5-Second Preview lightweight HTML metadata extractor
ipcMain.handle('preview-url', (_event, targetUrl) => {
  return new Promise(resolve => {
    try {
      const parsed = new URL(targetUrl);
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.get(targetUrl, {
        timeout: 4000,
        headers: { 'User-Agent': 'Mozilla/5.0 AeroBrowser/1.0', 'Accept': 'text/html' }
      }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          try {
            const redir = new URL(res.headers.location, targetUrl).href;
            if (security.webURL(redir)) {
              resolve({ title: parsed.hostname, summary: `Redirige vers ${redir}` });
              return;
            }
          } catch {}
        }
        if (res.statusCode !== 200) {
          res.resume();
          resolve({ title: parsed.hostname, summary: `Page disponible (${res.statusCode})` });
          return;
        }
        let html = '';
        res.setEncoding('utf8');
        res.on('data', chunk => {
          html += chunk;
          if (html.length > 160000) res.destroy();
        });
        const finish = () => {
          const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
          const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const descMatch = html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:description|og:description)["']/i);
          const pMatch = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
            .map(m => decode(m[1].replace(/<[^>]+>/g, ' ')))
            .filter(t => t.length > 45)
            .slice(0, 2);
          resolve({
            title: titleMatch ? decode(titleMatch[1].replace(/<[^>]+>/g, '')).slice(0, 140) : parsed.hostname,
            summary: (descMatch ? decode(descMatch[1]) : pMatch.join(' ')).slice(0, 360) || 'Aucun résumé disponible sur cette page.'
          });
        };
        res.on('end', finish);
        res.on('close', finish);
      });
      req.on('error', () => resolve({ title: 'Aperçu indisponible', summary: 'Impossible de joindre ce lien pour le moment.' }));
      req.on('timeout', () => { req.destroy(); resolve({ title: 'Aperçu expiré', summary: 'Le serveur met trop de temps à répondre.' }); });
    } catch {
      resolve({ title: 'Aperçu', summary: 'Adresse non prise en charge.' });
    }
  });
});

// Optional OpenAI-compatible / Ollama endpoint call for Arc Max
ipcMain.handle('ask-ai', (_event, { prompt, context }) => {
  if (!aiConfig.endpoint || !security.webURL(aiConfig.endpoint)) {
    return Promise.resolve({ offline: true });
  }
  return new Promise(resolve => {
    try {
      const parsed = new URL(aiConfig.endpoint);
      const client = parsed.protocol === 'https:' ? https : http;
      const body = JSON.stringify({
        model: aiConfig.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'Tu es Aero Max intégré au navigateur Aero. Réponds de façon concise et directe en français à partir du contenu de la page fourni.' },
          { role: 'user', content: `Contenu:\n${context.slice(0, 16000)}\n\nQuestion: ${prompt}` }
        ],
        max_tokens: 350
      });
      const headers = {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      };
      if (aiConfig.apiKey) headers['Authorization'] = `Bearer ${aiConfig.apiKey}`;
      const req = client.request(parsed, { method: 'POST', headers, timeout: 12000 }, res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', c => { if (raw.length < 256000) raw += c; });
        res.on('end', () => {
          try {
            const json = JSON.parse(raw);
            const answer = json.choices?.[0]?.message?.content || json.message?.content || json.response;
            if (typeof answer === 'string' && answer.trim()) resolve({ answer: answer.trim() });
            else resolve({ offline: true });
          } catch { resolve({ offline: true }); }
        });
      });
      req.on('error', () => resolve({ offline: true }));
      req.on('timeout', () => { req.destroy(); resolve({ offline: true }); });
      req.write(body);
      req.end();
    } catch {
      resolve({ offline: true });
    }
  });
});

// Chrome Extensions Support
const extStore = () => session.defaultSession.extensions || session.defaultSession;
ipcMain.handle('list-extensions', () => {
  try {
    const all = extStore().getAllExtensions();
    return (Array.isArray(all) ? all : Object.values(all || {})).map(ext => ({
      id: ext.id,
      name: ext.name,
      version: ext.version,
      path: ext.path
    }));
  } catch {
    return [];
  }
});

ipcMain.handle('load-extension', async () => {
  if (!mainWindow) return null;
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Sélectionner un dossier d’extension Chrome (contenant manifest.json)',
    properties: ['openDirectory']
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const dir = res.filePaths[0];
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) return { error: 'manifest.json introuvable' };
  try {
    const ext = await extStore().loadExtension(dir, { allowFileAccess: false });
    return { id: ext.id, name: ext.name, version: ext.version, path: ext.path };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('remove-extension', (_event, extId) => {
  try {
    extStore().removeExtension(extId);
    return true;
  } catch {
    return false;
  }
});

// =============================================
// AUTO-UPDATER (GitHub Releases via electron-updater)
// =============================================
const updateState = {
  appVersion: app.getVersion(),
  electronVersion: process.versions.electron,
  chromeVersion: process.versions.chrome,
  isPackaged: app.isPackaged,
  status: 'idle',
  availableVersion: null,
  latestElectron: null,
  progress: 0,
  message: ''
};

function broadcastUpdateState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', { ...updateState });
  }
}

function compareSemver(a, b) {
  const parse = s => String(s || '').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 6000, headers: { 'User-Agent': 'Aero-Browser' } }, res => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { if (raw.length < 512000) raw += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (err) { reject(err); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

function applyUpdaterFeed() {
  const targetRepo = updateRepo || DEFAULT_UPDATE_REPO;
  if (!autoUpdater || !targetRepo || !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(targetRepo)) return;
  const [owner, repo] = targetRepo.split('/');
  try {
    autoUpdater.setFeedURL({ provider: 'github', owner, repo });
  } catch {}
}

if (autoUpdater) {
  autoUpdater.logger = null;
  autoUpdater.autoDownload = autoUpdateEnabled;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    updateState.status = 'checking';
    updateState.message = '';
    broadcastUpdateState();
  });
  autoUpdater.on('update-available', info => {
    updateState.status = 'available';
    updateState.availableVersion = info?.version || null;
    updateState.progress = 0;
    updateState.message = '';
    broadcastUpdateState();
  });
  autoUpdater.on('update-not-available', () => {
    updateState.status = 'up-to-date';
    updateState.availableVersion = null;
    updateState.progress = 0;
    updateState.message = '';
    broadcastUpdateState();
  });
  autoUpdater.on('download-progress', progressObj => {
    updateState.status = 'downloading';
    updateState.progress = Math.max(0, Math.min(100, Math.round(progressObj?.percent || 0)));
    broadcastUpdateState();
  });
  autoUpdater.on('update-downloaded', info => {
    updateState.status = 'downloaded';
    updateState.availableVersion = info?.version || updateState.availableVersion;
    updateState.progress = 100;
    updateState.message = '';
    broadcastUpdateState();
  });
  autoUpdater.on('error', err => {
    updateState.status = 'error';
    updateState.message = err?.message || 'Erreur de mise à jour';
    broadcastUpdateState();
  });
}

async function checkForBrowserUpdates(manual = false) {
  if (app.isPackaged && autoUpdater) {
    try {
      autoUpdater.autoDownload = autoUpdateEnabled || manual;
      applyUpdaterFeed();
      await autoUpdater.checkForUpdates();
    } catch (err) {
      updateState.status = 'error';
      updateState.message = err?.message || 'Serveur de mise à jour injoignable';
      broadcastUpdateState();
    }
    return { ...updateState };
  }

  // Dev mode: only triggered manually, queries official npm registry (+ optional GitHub repo)
  updateState.status = 'checking';
  updateState.message = '';
  broadcastUpdateState();
  try {
    const npmData = await fetchJson('https://registry.npmjs.org/electron/latest');
    if (npmData && typeof npmData.version === 'string') {
      updateState.latestElectron = npmData.version;
    }
    let ghNewer = false;
    const targetRepo = updateRepo || DEFAULT_UPDATE_REPO;
    if (targetRepo && /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(targetRepo)) {
      const gh = await fetchJson(`https://api.github.com/repos/${targetRepo}/releases/latest`).catch(() => null);
      if (gh && typeof gh.tag_name === 'string') {
        const tagVer = gh.tag_name.replace(/^v/i, '');
        if (compareSemver(tagVer, updateState.appVersion) > 0) {
          updateState.availableVersion = tagVer;
          ghNewer = true;
        }
      }
    }
    const electronNewer = updateState.latestElectron && compareSemver(updateState.latestElectron, updateState.electronVersion) > 0;
    updateState.status = (ghNewer || electronNewer) ? 'available' : 'up-to-date';
  } catch {
    updateState.status = 'error';
    updateState.message = 'Serveur de mise à jour injoignable';
  }
  broadcastUpdateState();
  return { ...updateState };
}

ipcMain.handle('get-update-info', () => ({ ...updateState }));
ipcMain.handle('check-for-updates', () => checkForBrowserUpdates(true));
ipcMain.handle('install-update', () => {
  if (app.isPackaged && autoUpdater && updateState.status === 'downloaded') {
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return { installing: true };
  }
  return { installing: false };
});

// =============================================
// APP LIFECYCLE
// =============================================
app.whenReady().then(async () => {
  loadBlocklist();
  loadDownloadsHistory();
  configureGuestSession(session.defaultSession);
  console.log(`AdBlocker active with ${blockPatterns.size} patterns (Level: ${adBlockerLevel})`);
  downloadExtendedBlocklist();

  if (Array.isArray(initialSettings?.extensions)) {
    for (const dir of initialSettings.extensions) {
      if (typeof dir === 'string' && fs.existsSync(path.join(dir, 'manifest.json'))) {
        try { await extStore().loadExtension(dir, { allowFileAccess: false }); } catch {}
      }
    }
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
