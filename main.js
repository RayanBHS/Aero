const { app, BrowserWindow, WebContentsView, webContents, Menu, clipboard, ipcMain: nativeIPC, session, shell, dialog, safeStorage, screen, nativeImage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('node:url');
const fs = require('fs');
const os = require('os');
const http = require('http');
const https = require('https');
const dns = require('node:dns');
const net = require('node:net');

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

if (hardwareAcceleration && process.platform !== 'win32') {
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-oop-rasterization');
  app.commandLine.appendSwitch('enable-zero-copy');
} else if (!hardwareAcceleration) {
  app.disableHardwareAcceleration();
}
app.commandLine.appendSwitch('enable-fast-unload');
app.commandLine.appendSwitch('enable-quic');
app.commandLine.appendSwitch('enable-parallel-downloading');
if (typeof app.userAgentFallback === 'string' && app.userAgentFallback) {
  app.userAgentFallback = app.userAgentFallback
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*Aero\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

let mainWindow;
let littleArcWindow = null;
let updateCheckInterval = null;
let onMainWindowRendererReady = null;
let pipWindow = null;
let pipOwnerWindow = null;
let activePipGuestId = null;
let pipLastBounds = null;
let pipDestroyingGuest = null;
let pipDestroyingListener = null;
const pipHTMLPath = path.join(__dirname, 'src', 'pip.html');
const pipHTMLUrl = pathToFileURL(pipHTMLPath).href;
const security = require('./security');
if (initialSettings && typeof initialSettings === 'object') {
  initialSettings = security.clean('settings', initialSettings) || {};
}
const aiService = require('./ai-service');
const winHello = require('./win-hello');
const attachPageEvents = require('./page-events');
const aerologieShortcuts = require('./aerologie-shortcuts');
const appIconPath = path.join(__dirname, 'assets', 'aero-icon.png');
const pwaWindows = new Map();
const embeddedAerologieGuests = new Map(); // WebContents -> { appId, win }
const pwaHTMLPath = path.join(__dirname, 'src', 'pwa.html');
const pwaHTMLUrl = pathToFileURL(pwaHTMLPath).href;
const browserWindows = new Set();
const secondaryWindowContents = new Set();
const sessionPermissionControllers = new Map();
let activeExtPopupWin = null;
const ipcMain = security.guard(nativeIPC, () => mainWindow?.webContents, sender => secondaryWindowContents.has(sender));
const guests = new Set();
const configuredHostSessions = new WeakSet();
const configuredSessions = new WeakSet();
const activity = require('./tab-activity');
const browserImporter = require('./browser-importer');
const extensionInstaller = require('./extension-installer');

let blockedCount = 0;
let blockPatterns = new Set();
let adBlockerEnabled = initialSettings?.adBlockerEnabled !== false;
let adBlockerLevel = initialSettings?.adBlockerLevel || 'standard';
let httpsOnlyEnabled = initialSettings?.httpsOnlyEnabled === true;
let adBlockWhitelist = new Set(
  Array.isArray(initialSettings?.adBlockWhitelist)
    ? initialSettings.adBlockWhitelist.map(h => String(h || '').trim().toLowerCase().replace(/^www\./, '')).filter(Boolean)
    : []
);
if (typeof attachPageEvents.setCustomShortcuts === 'function') {
  attachPageEvents.setCustomShortcuts(initialSettings?.customShortcuts || {});
}

function normalizeWhitelistHost(raw) {
  let h = String(raw || '').trim().toLowerCase();
  try {
    if (/^https?:\/\//i.test(h)) h = new URL(h).hostname.toLowerCase();
  } catch {}
  return h.replace(/^www\./, '').replace(/\.+$/, '');
}

function isHostWhitelisted(rawUrlOrHost) {
  if (!adBlockWhitelist.size) return false;
  let host = normalizeWhitelistHost(rawUrlOrHost);
  while (host) {
    if (adBlockWhitelist.has(host)) return true;
    const dot = host.indexOf('.');
    if (dot === -1) break;
    host = host.slice(dot + 1);
  }
  return false;
}
let tidyDownloadsEnabled = initialSettings?.tidyDownloadsEnabled === true;
let customDownloadDir = (typeof initialSettings?.downloadDir === 'string' && initialSettings.downloadDir && path.win32.isAbsolute(initialSettings.downloadDir))
  ? initialSettings.downloadDir
  : '';
let aiConfig = {
  provider: initialSettings?.aiProvider || (initialSettings?.aiEndpoint ? 'custom' : 'gemini'),
  endpoint: initialSettings?.aiEndpoint || '',
  model: initialSettings?.aiModel || '',
  apiKey: initialSettings?.aiApiKey || ''
};
const DEFAULT_UPDATE_REPO = 'RayanBHS/Aero';
let autoUpdateEnabled = initialSettings?.autoUpdateEnabled !== false;
let passwordWinHelloEnabled = initialSettings?.passwordWinHelloEnabled !== false;
let passwordWinHelloAutofill = initialSettings?.passwordWinHelloAutofill === true;
let spellCheckEnabled = initialSettings?.spellCheckEnabled !== false;
let spellCheckLanguages = typeof initialSettings?.spellCheckLanguages === 'string' && initialSettings.spellCheckLanguages
  ? initialSettings.spellCheckLanguages
  : 'fr,en-US';
const searchSuggestions = require('./search-suggestions');
const pageTranslator = require('./page-translator');
const weatherService = require('./weather-service');
const VAULT_UNLOCK_TTL_MS = 2 * 60 * 1000;
let vaultUnlockedUntil = 0;
let cachedWinHelloAvailable = null;
let updateRepo = typeof initialSettings?.updateRepo === 'string' && initialSettings.updateRepo
  ? initialSettings.updateRepo
  : DEFAULT_UPDATE_REPO;
let autoUpdater = null;
let autoUpdaterInitialized = false;
let splitModeActive = false;
let currentSpaceRgb = '99,102,241';

async function applyGuestOverlayScrollbar(page) {
  if (!page || page.isDestroyed() || page._isAeroDevTools) return;
  try {
    const curUrl = page.getURL() || '';
    if (!curUrl || curUrl === 'about:blank') return;
  } catch { return; }
  const rgb = currentSpaceRgb;
  const css = `
    html, body {
      scrollbar-width: thin !important;
      scrollbar-color: rgba(${rgb}, 0.55) transparent !important;
    }
    *::-webkit-scrollbar {
      width: 5px !important; height: 5px !important; background: transparent !important;
    }
    *::-webkit-scrollbar-button {
      display: none !important; width: 0 !important; height: 0 !important;
    }
    *::-webkit-scrollbar-track,
    *::-webkit-scrollbar-corner {
      background: transparent !important;
    }
    *::-webkit-scrollbar-thumb {
      background: rgba(${rgb}, 0.52) !important; border-radius: 999px !important;
    }
    *::-webkit-scrollbar-thumb:hover {
      background: rgba(${rgb}, 0.92) !important;
    }
  `;
  try {
    if (page._scrollbarCssKey) {
      await page.removeInsertedCSS(page._scrollbarCssKey, { cssOrigin: 'user' }).catch(() => {});
    }
    page._scrollbarCssKey = await page.insertCSS(css, { cssOrigin: 'user' });
  } catch {}
}

ipcMain.on('set-space-color', (_event, { color }) => {
  const parts = color.slice(1).match(/../g);
  if (!parts) return;
  const nextRgb = parts.map(p => parseInt(p, 16)).join(',');
  if (nextRgb === currentSpaceRgb) return;
  currentSpaceRgb = nextRgb;
  for (const page of guests) {
    if (!page.isDestroyed()) applyGuestOverlayScrollbar(page);
  }
});

ipcMain.on('set-split-active', (_event, { active }) => {
  splitModeActive = Boolean(active);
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
const passwordsPath = path.join(userDataPath, 'aero-passwords.enc');
const aiKeyPath = path.join(userDataPath, 'aero-ai-key.bin');
const permissionsPath = path.join(userDataPath, 'aero-permissions.json');

if (!fs.existsSync(userDataPath)) {
  fs.mkdirSync(userDataPath, { recursive: true });
}

async function isSafeStorageAvailable() {
  if (!safeStorage) return false;
  try {
    if (typeof safeStorage.isAsyncEncryptionAvailable === 'function') {
      return Boolean(await safeStorage.isAsyncEncryptionAvailable());
    }
    return Boolean(safeStorage.isEncryptionAvailable?.());
  } catch {
    return false;
  }
}

async function safeStorageEncrypt(plainText) {
  if (typeof safeStorage.encryptStringAsync === 'function') {
    return await safeStorage.encryptStringAsync(plainText);
  }
  return safeStorage.encryptString(plainText);
}

async function safeStorageDecrypt(buf) {
  if (typeof safeStorage.decryptStringAsync === 'function') {
    const out = await safeStorage.decryptStringAsync(buf);
    if (typeof out === 'string') return { text: out, shouldReEncrypt: false };
    return {
      text: typeof out?.result === 'string' ? out.result : '',
      shouldReEncrypt: Boolean(out?.shouldReEncrypt)
    };
  }
  return { text: safeStorage.decryptString(buf), shouldReEncrypt: false };
}

let aiKeyHydrated = false;
let aiKeyHydratePromise = null;

async function readStoredAiKey() {
  try {
    if (!fs.existsSync(aiKeyPath)) return '';
    const buf = fs.readFileSync(aiKeyPath);
    if (!buf.length) return '';
    const asText = buf.toString('utf8');
    if (asText.startsWith('plain:')) {
      return Buffer.from(asText.slice(6), 'base64').toString('utf8').trim();
    }
    if (await isSafeStorageAvailable()) {
      const { text, shouldReEncrypt } = await safeStorageDecrypt(buf);
      const trimmed = text.trim();
      if (shouldReEncrypt && trimmed) {
        writeStoredAiKey(trimmed).catch(() => {});
      }
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

async function writeStoredAiKey(rawKey) {
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!key) {
    try { if (fs.existsSync(aiKeyPath)) fs.unlinkSync(aiKeyPath); } catch {}
    return true;
  }
  try {
    const dir = path.dirname(aiKeyPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (await isSafeStorageAvailable()) {
      const enc = await safeStorageEncrypt(key);
      fs.writeFileSync(aiKeyPath, enc);
      return true;
    }
    if (fs.existsSync(aiKeyPath)) {
      const existing = fs.readFileSync(aiKeyPath, 'utf8');
      if (existing && !existing.startsWith('plain:')) return false;
    }
    fs.writeFileSync(aiKeyPath, `plain:${Buffer.from(key, 'utf8').toString('base64')}`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

async function isAiKeyEncrypted() {
  try {
    if (!fs.existsSync(aiKeyPath)) return await isSafeStorageAvailable();
    return !fs.readFileSync(aiKeyPath, 'utf8').startsWith('plain:');
  } catch {
    return false;
  }
}

// Electron's safeStorage async encryption is only available after app.whenReady().
// Defer hydration until ready so encrypted aero-ai-key.bin is always decrypted on restart.
async function ensureAiKeyHydrated() {
  if (aiKeyHydrated) return;
  if (!app.isReady()) return;
  if (aiKeyHydratePromise) return await aiKeyHydratePromise;
  aiKeyHydratePromise = (async () => {
    try {
      const storedKey = await readStoredAiKey();
      if (storedKey) {
        aiConfig.apiKey = storedKey;
      } else if (aiConfig.apiKey) {
        await writeStoredAiKey(aiConfig.apiKey);
        try {
          if (initialSettings && Object.prototype.hasOwnProperty.call(initialSettings, 'aiApiKey')) {
            const sanitized = { ...initialSettings };
            delete sanitized.aiApiKey;
            fs.writeFileSync(settingsPath, JSON.stringify(sanitized), 'utf8');
          }
        } catch {}
      }
      aiKeyHydrated = true;
    } finally {
      aiKeyHydratePromise = null;
    }
  })();
  return await aiKeyHydratePromise;
}

async function getAiStatusPayload() {
  await ensureAiKeyHydrated();
  const resolved = aiService.resolveConfig(aiConfig);
  return {
    configured: resolved.configured,
    hasKey: Boolean(resolved.apiKey),
    keyHint: aiService.maskApiKey(resolved.apiKey),
    provider: resolved.provider,
    model: resolved.model,
    endpoint: resolved.endpoint,
    requiresKey: resolved.requiresKey,
    encrypted: await isAiKeyEncrypted()
  };
}

const keepActiveGuests = new Set();

function buildKeepActiveScript(enabled) {
  const flag = enabled ? 'true' : 'false';
  return `(() => {
    try {
      const next = ${flag};
      Object.defineProperty(window, '__aeroKeepActive', {
        value: next,
        writable: true,
        configurable: true,
        enumerable: false
      });
      if (!window.__aeroKeepActiveInstalled) {
        Object.defineProperty(window, '__aeroKeepActiveInstalled', {
          value: true,
          configurable: true,
          enumerable: false
        });
        const hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
        const visDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
        const webkitHiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'webkitHidden');
        const webkitVisDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'webkitVisibilityState');
        const origHasFocus = Document.prototype.hasFocus;

        if (hiddenDesc && typeof hiddenDesc.get === 'function' && hiddenDesc.configurable !== false) {
          Object.defineProperty(Document.prototype, 'hidden', {
            configurable: true,
            get() { return window.__aeroKeepActive ? false : hiddenDesc.get.call(this); }
          });
        }
        if (visDesc && typeof visDesc.get === 'function' && visDesc.configurable !== false) {
          Object.defineProperty(Document.prototype, 'visibilityState', {
            configurable: true,
            get() { return window.__aeroKeepActive ? 'visible' : visDesc.get.call(this); }
          });
        }
        if (webkitHiddenDesc && typeof webkitHiddenDesc.get === 'function' && webkitHiddenDesc.configurable !== false) {
          Object.defineProperty(Document.prototype, 'webkitHidden', {
            configurable: true,
            get() { return window.__aeroKeepActive ? false : webkitHiddenDesc.get.call(this); }
          });
        }
        if (webkitVisDesc && typeof webkitVisDesc.get === 'function' && webkitVisDesc.configurable !== false) {
          Object.defineProperty(Document.prototype, 'webkitVisibilityState', {
            configurable: true,
            get() { return window.__aeroKeepActive ? 'visible' : webkitVisDesc.get.call(this); }
          });
        }
        if (typeof origHasFocus === 'function') {
          Document.prototype.hasFocus = function hasFocus() {
            return window.__aeroKeepActive ? true : origHasFocus.call(this);
          };
        }

        const blockEvent = e => {
          if (window.__aeroKeepActive) e.stopImmediatePropagation();
        };
        const blockWindowBlur = e => {
          if (window.__aeroKeepActive && (e.target === window || e.target === document)) {
            e.stopImmediatePropagation();
          }
        };
        for (const type of ['visibilitychange', 'webkitvisibilitychange', 'pagehide', 'freeze']) {
          window.addEventListener(type, blockEvent, true);
          document.addEventListener(type, blockEvent, true);
        }
        for (const type of ['blur', 'focusout']) {
          window.addEventListener(type, blockWindowBlur, true);
        }
      }
      if (next) {
        try {
          window.dispatchEvent(new Event('focus'));
          document.dispatchEvent(new Event('visibilitychange'));
        } catch {}
      }
      return true;
    } catch {
      return false;
    }
  })()`;
}

async function applyKeepActiveToGuest(page, enabled) {
  if (!page || page.isDestroyed()) return false;
  const active = Boolean(enabled);
  if (active) keepActiveGuests.add(page.id);
  else keepActiveGuests.delete(page.id);

  try { page.setBackgroundThrottling(!active); } catch {}

  if (!page._aeroKeepActiveBound) {
    page._aeroKeepActiveBound = true;
    const reapply = () => {
      if (page.isDestroyed() || !keepActiveGuests.has(page.id)) return;
      try { page.setBackgroundThrottling(false); } catch {}
      page.executeJavaScript(buildKeepActiveScript(true), false).catch(() => {});
    };
    page.on('dom-ready', reapply);
    page.on('did-finish-load', reapply);
    page.once('destroyed', () => keepActiveGuests.delete(page.id));
  }

  try {
    const url = page.getURL() || '';
    if (url && !/^devtools:/i.test(url)) {
      await page.executeJavaScript(buildKeepActiveScript(active), false).catch(() => {});
    }
  } catch {}
  return true;
}

ipcMain.handle('set-tab-keep-active', async (_event, { id: guestId, enabled }) => {
  const page = [...guests].find(p => !p.isDestroyed() && p.id === guestId);
  if (!page) return { ok: false, error: 'guest-not-found' };
  const ok = await applyKeepActiveToGuest(page, enabled);
  return { ok, enabled: Boolean(enabled) };
});

ipcMain.handle('sleepable-pages', async (_, ids) => {
  const candidates = [...guests].filter(page => !page.isDestroyed() && ids.includes(page.id) && !keepActiveGuests.has(page.id));
  const results = await Promise.all(candidates.map(async page => {
    const id = page.id;
    return await activity.canSleep(page) ? id : null;
  }));
  return results.filter(Number.isInteger);
});

const SENSITIVE_PERMS = new Set(['media', 'geolocation', 'notifications', 'clipboard-read']);
let persistentPermissions = new Set();
let persistentPermissionsLoaded = false;
const pendingPermissionRequests = new Map();

function isValidPermissionKey(key) {
  if (typeof key !== 'string' || key.length > 320) return false;
  const idx = key.indexOf(' ');
  if (idx <= 0) return false;
  const site = key.slice(0, idx);
  const perm = key.slice(idx + 1);
  if (!SENSITIVE_PERMS.has(perm)) return false;
  try {
    const u = new URL(site);
    return u.protocol === 'https:' && u.origin === site;
  } catch { return false; }
}

function loadPersistentPermissions() {
  if (persistentPermissionsLoaded) return persistentPermissions;
  persistentPermissionsLoaded = true;
  try {
    if (!fs.existsSync(permissionsPath)) return persistentPermissions;
    const raw = JSON.parse(fs.readFileSync(permissionsPath, 'utf8'));
    if (Array.isArray(raw)) {
      persistentPermissions = new Set(raw.filter(isValidPermissionKey).slice(0, 500));
    }
  } catch {}
  return persistentPermissions;
}

function savePersistentPermissions() {
  try {
    saveSnapshot(permissionsPath, [...persistentPermissions].slice(0, 500));
  } catch {}
}

const permissionStore = {
  has: key => loadPersistentPermissions().has(key),
  values: () => loadPersistentPermissions().values(),
  add: key => {
    if (!isValidPermissionKey(key)) return;
    const set = loadPersistentPermissions();
    if (set.size >= 500 && !set.has(key)) {
      const first = set.values().next().value;
      if (first) set.delete(first);
    }
    set.add(key);
    savePersistentPermissions();
  },
  delete: key => {
    const set = loadPersistentPermissions();
    const removed = set.delete(key);
    if (removed) savePersistentPermissions();
    return removed;
  },
  clear: () => {
    persistentPermissions = new Set();
    persistentPermissionsLoaded = true;
    savePersistentPermissions();
  }
};

function resolveAllPendingPermissions(decision = 'deny') {
  for (const [reqId, pending] of pendingPermissionRequests.entries()) {
    clearTimeout(pending.timer);
    pendingPermissionRequests.delete(reqId);
    try { pending.resolve(decision); } catch {}
  }
}

ipcMain.on('permission-response', (_event, { reqId, decision }) => {
  const pending = pendingPermissionRequests.get(reqId);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingPermissionRequests.delete(reqId);
  pending.resolve(decision);
});

function resolveSenderWindow(event) {
  const sender = event?.sender;
  if (sender && !sender.isDestroyed?.()) {
    try {
      const win = BrowserWindow.fromWebContents(sender);
      if (win && !win.isDestroyed()) return win;
    } catch {}
  }
  return (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : null;
}

function resolveGuestOwnerWindow(guestWc) {
  if (guestWc && !guestWc.isDestroyed?.()) {
    try {
      const emb = embeddedAerologieGuests.get(guestWc);
      if (emb?.win && !emb.win.isDestroyed()) return emb.win;
    } catch {}
    try {
      const host = guestWc.hostWebContents;
      if (host && !host.isDestroyed?.()) {
        const win = BrowserWindow.fromWebContents(host);
        if (win && !win.isDestroyed()) return win;
      }
    } catch {}
    try {
      const win = BrowserWindow.fromWebContents(guestWc);
      if (win && !win.isDestroyed()) return win;
    } catch {}
  }
  return (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : null;
}

function cleanupEphemeralSessionIfUnused(ses, closingPage) {
  if (!ses || ses === session.defaultSession) return;
  try {
    if (typeof ses.isPersistent === 'function' && ses.isPersistent()) return;
  } catch { return; }
  for (const g of guests) {
    if (g !== closingPage && !g.isDestroyed()) {
      try { if (g.session === ses) return; } catch {}
    }
  }
  trackedGuestSessions.delete(ses);
  sessionPermissionControllers.delete(ses);
  try { ses.clearStorageData?.().catch?.(() => {}); } catch {}
  try { ses.clearCache?.().catch?.(() => {}); } catch {}
}

function askInAppPermission(site, label, permission, page = null) {
  const ownerWin = resolveGuestOwnerWindow(page);
  if (!ownerWin) return Promise.resolve('deny');
  let host = site;
  try { host = new URL(site).hostname.replace(/^www\./i, ''); } catch {}
  const reqId = 'perm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pendingPermissionRequests.delete(reqId);
      resolve('deny');
    }, 60000);
    pendingPermissionRequests.set(reqId, { resolve, timer });
    try {
      ownerWin.webContents.send('permission-request', { reqId, origin: site, host, permission, label });
    } catch {
      clearTimeout(timer);
      pendingPermissionRequests.delete(reqId);
      resolve('deny');
    }
  });
}

function clearPermissions() {
  permissionStore.clear();
  for (const ctrl of sessionPermissionControllers.values()) ctrl();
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

const BLOCKLIST_TTL_MS = 24 * 60 * 60 * 1000;
let blocklistDownloadTimer = null;

async function loadBlocklistAsync() {
  BUILT_IN_PATTERNS.forEach(p => blockPatterns.add(p));
  try {
    const stat = await fs.promises.stat(blocklistPath);
    const raw = await fs.promises.readFile(blocklistPath, 'utf8');
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      const next = new Set(blockPatterns);
      for (let i = 0; i < data.length; i++) next.add(data[i]);
      blockPatterns = next;
      clearHostBlockCache();
    }
    console.log(`Loaded ${blockPatterns.size} block patterns from cache`);
    if (Date.now() - stat.mtimeMs >= BLOCKLIST_TTL_MS) {
      blocklistDownloadTimer = setTimeout(() => {
        blocklistDownloadTimer = null;
        downloadExtendedBlocklist();
      }, 10000);
      if (typeof blocklistDownloadTimer.unref === 'function') blocklistDownloadTimer.unref();
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to load cached blocklist:', err);
    }
    downloadExtendedBlocklist();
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
      clearHostBlockCache();
    });
  });

  req.on('error', err => console.error('Failed to download blocklist:', err));
  req.on('timeout', () => { req.destroy(); console.error('Blocklist download timed out'); });
}

const strictDomains = new Set(STRICT_PATTERNS);
const hostBlockCache = new Map();
const HOST_BLOCK_CACHE_MAX = 2048;
const trackedGuestSessions = new Set();

function clearHostBlockCache() {
  hostBlockCache.clear();
}

function isPathSensitiveHost(host) {
  return host === 'facebook.com' || host.endsWith('.facebook.com') ||
    host === 'yimg.com' || host.endsWith('.yimg.com') ||
    host === 'linkedin.com' || host.endsWith('.linkedin.com');
}

function isBlocked(url) {
  if (typeof url !== 'string' || url.length < 10) return false;
  if ((url.charCodeAt(0) | 32) !== 104) return false;
  let schemeEnd = -1;
  if (url.slice(0, 7).toLowerCase() === 'http://') schemeEnd = 7;
  else if (url.slice(0, 8).toLowerCase() === 'https://') schemeEnd = 8;
  else return false;

  const len = url.length;
  let authEnd = len;
  const slash = url.indexOf('/', schemeEnd);
  if (slash !== -1 && slash < authEnd) authEnd = slash;
  const qMark = url.indexOf('?', schemeEnd);
  if (qMark !== -1 && qMark < authEnd) authEnd = qMark;
  const hash = url.indexOf('#', schemeEnd);
  if (hash !== -1 && hash < authEnd) authEnd = hash;

  const authority = url.slice(schemeEnd, authEnd);
  let host;
  let pathname = '';
  if (authority.indexOf('@') !== -1 || authority.indexOf('[') !== -1) {
    try {
      const parsed = new URL(url);
      host = parsed.hostname;
      pathname = parsed.pathname;
    } catch {
      return false;
    }
  } else {
    const colon = authority.indexOf(':');
    host = (colon !== -1 ? authority.slice(0, colon) : authority).toLowerCase();
    if (slash !== -1) {
      let pathEnd = len;
      if (qMark !== -1 && qMark < pathEnd) pathEnd = qMark;
      if (hash !== -1 && hash < pathEnd) pathEnd = hash;
      pathname = url.slice(slash, pathEnd);
    }
  }
  while (host.endsWith('.')) host = host.slice(0, -1);
  if (!host) return false;

  const cacheable = !isPathSensitiveHost(host);
  if (cacheable) {
    const cached = hostBlockCache.get(host);
    if (cached !== undefined) return cached;
  }

  const origHost = host;
  const strict = adBlockerLevel === 'strict';
  let blocked = false;
  while (host) {
    if (blockPatterns.has(host) || (strict && strictDomains.has(host))) { blocked = true; break; }
    if (host === 'facebook.com' && pathname && /^\/tr(?:\/|$)/.test(pathname)) { blocked = true; break; }
    if (host === 'yimg.com' && pathname && pathname.startsWith('/a/')) { blocked = true; break; }
    if (strict && host === 'linkedin.com' && pathname && /^\/count(?:\/|$)/.test(pathname)) { blocked = true; break; }
    const dot = host.indexOf('.');
    if (dot === -1) break;
    host = host.slice(dot + 1);
  }
  if (cacheable) {
    if (hostBlockCache.size >= HOST_BLOCK_CACHE_MAX) {
      const oldest = hostBlockCache.keys().next().value;
      if (oldest !== undefined) hostBlockCache.delete(oldest);
    }
    hostBlockCache.set(origHost, blocked);
  }
  return blocked;
}

let statsTimer;
function syncAdBlockerForSession(ses) {
  if (!ses || !ses.webRequest) return;
  const blockActive = adBlockerEnabled && adBlockerLevel !== 'disabled';
  if (!blockActive && !httpsOnlyEnabled) {
    ses.webRequest.onBeforeRequest(null);
    return;
  }
  const filter = blockActive
    ? {
        urls: ['http://*/*', 'https://*/*'],
        types: httpsOnlyEnabled
          ? ['mainFrame', 'subFrame', 'script', 'image', 'xhr', 'ping']
          : ['subFrame', 'script', 'image', 'xhr', 'ping']
      }
    : {
        urls: ['http://*/*'],
        types: ['mainFrame']
      };
  ses.webRequest.onBeforeRequest(filter, (details, callback) => {
    if (blockActive && details.resourceType !== 'mainFrame' && isBlocked(details.url)) {
      let whitelisted = false;
      if (adBlockWhitelist.size > 0) {
        let pageUrl = '';
        if (Number.isSafeInteger(details.webContentsId)) {
          try {
            const wc = webContents.fromId(details.webContentsId);
            if (wc && !wc.isDestroyed()) pageUrl = wc.getURL() || '';
          } catch {}
        }
        whitelisted = isHostWhitelisted(pageUrl || details.referrer || details.url);
      }
      if (!whitelisted) {
        blockedCount++;
        if (!statsTimer) statsTimer = setTimeout(() => {
          statsTimer = null;
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ad-blocked', {count:blockedCount});
        }, 500);
        callback({ cancel: true });
        return;
      }
    }
    if (httpsOnlyEnabled && details.resourceType === 'mainFrame') {
      const upgraded = security.upgradeHttpToHttps(details.url);
      if (upgraded) {
        callback({ redirectURL: upgraded });
        return;
      }
    }
    callback({});
  });
}

function syncAdBlockerAllSessions() {
  for (const ses of trackedGuestSessions) {
    syncAdBlockerForSession(ses);
  }
}

// =============================================
// DOWNLOADS TRACKER & TIDY DOWNLOADS
// =============================================
let downloads = [];
const activeDownloads = new Map();
const pendingPdfDownloads = new Map();

const MIME_EXT_MAP = {
  'application/pdf': '.pdf',
  'application/x-pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
  'application/x-rar-compressed': '.rar',
  'application/x-7z-compressed': '.7z',
  'application/json': '.json',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'text/html': '.html',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/x-msdownload': '.exe'
};

const GENERIC_STEMS = /^(file|download|telechargement|unnamed|untitled|index|get|attachment|blob|document|pdf)$/i;

function getDownloadDir() {
  if (customDownloadDir && path.win32.isAbsolute(customDownloadDir)) {
    try {
      if (fs.existsSync(customDownloadDir) && fs.statSync(customDownloadDir).isDirectory()) {
        return customDownloadDir;
      }
    } catch {}
  }
  return app.getPath('downloads');
}

function resolveUniqueSavePath(dir, rawFilename) {
  const safeName = security.safeFilename(rawFilename);
  const ext = path.extname(safeName);
  const stem = path.basename(safeName, ext) || 'telechargement';
  let candidate = path.join(dir, `${stem}${ext}`);
  let n = 1;
  while (fs.existsSync(candidate) && n < 1000) {
    candidate = path.join(dir, `${stem} (${n})${ext}`);
    n++;
  }
  return candidate;
}

function isGenericFilename(name) {
  if (!name || typeof name !== 'string') return true;
  const trimmed = name.trim();
  if (!trimmed) return true;
  const ext = path.extname(trimmed);
  const stem = path.basename(trimmed, ext).trim();
  return !stem || GENERIC_STEMS.test(stem);
}

function inferExtFromMime(mime) {
  const key = String(mime || '').split(';')[0].trim().toLowerCase();
  return MIME_EXT_MAP[key] || '';
}

function extractFilenameFromUrlChain(urlChain) {
  if (!Array.isArray(urlChain)) return '';
  for (let i = urlChain.length - 1; i >= 0; i--) {
    const rawUrl = urlChain[i];
    if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) continue;
    try {
      const u = new URL(rawUrl);
      const qName = u.searchParams.get('filename') || u.searchParams.get('file') || u.searchParams.get('name');
      if (qName && !isGenericFilename(qName)) {
        const cleanQ = security.safeFilename(qName);
        if (!isGenericFilename(cleanQ)) return cleanQ;
      }
      const parts = u.pathname.split('/').filter(Boolean);
      for (let j = parts.length - 1; j >= 0; j--) {
        let seg = parts[j];
        try { seg = decodeURIComponent(seg); } catch {}
        if (!seg || isGenericFilename(seg)) continue;
        if (/\.[a-z0-9]{2,6}$/i.test(seg) || seg.length >= 4) {
          const cleanSeg = security.safeFilename(seg);
          if (!isGenericFilename(cleanSeg)) return cleanSeg;
        }
      }
    } catch {}
  }
  return '';
}

function resolveDownloadFilename(item) {
  const rawName = String(item.getFilename() || '').trim();
  const mime = String(item.getMimeType() || '').trim();
  let chosen = rawName;
  if (isGenericFilename(chosen)) {
    const fromUrl = extractFilenameFromUrlChain(typeof item.getURLChain === 'function' ? item.getURLChain() : [item.getURL?.()]);
    if (fromUrl) chosen = fromUrl;
  }
  if (!chosen || chosen === 'telechargement') {
    chosen = /^application\/(?:x-)?pdf\b/i.test(mime) ? 'Document.pdf' : 'telechargement';
  }
  const hasExt = Boolean(path.extname(chosen));
  if (!hasExt) {
    const inferred = inferExtFromMime(mime);
    if (inferred) chosen += inferred;
  }
  const finalName = tidyDownloadsEnabled ? tidyFilename(chosen) : security.safeFilename(chosen);
  if (isGenericFilename(finalName) && !isGenericFilename(chosen)) {
    return security.safeFilename(chosen);
  }
  return finalName;
}

function tidyFilename(name) {
  const ext = path.extname(name);
  let stem = path.basename(name, ext);
  stem = stem
    .replace(/^[0-9a-f]{8,36}[-_]+/i, '')
    .replace(/[-_]+(final|copy|copie|\d{10,14})$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stem.length >= 3 && !GENERIC_STEMS.test(stem)) {
    stem = stem.charAt(0).toUpperCase() + stem.slice(1);
    return security.safeFilename(stem + ext);
  }
  return security.safeFilename(name);
}

function moveFileSafe(src, dest) {
  try {
    fs.renameSync(src, dest);
  } catch {
    fs.copyFileSync(src, dest);
    try { fs.unlinkSync(src); } catch {}
  }
}

function attachDownloadTracking(item, downloadState, downloadId, { onCompleteOverride } = {}) {
  let lastUpdate = 0;
  item.on('updated', (_ev, state) => {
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

  item.once('done', (_ev, state) => {
    downloadState.paused = false;
    downloadState.state = state;
    downloadState.receivedBytes = item.getReceivedBytes();
    if (typeof onCompleteOverride === 'function') {
      onCompleteOverride(state);
    } else {
      downloadState.savePath = item.getSavePath();
      if (downloadState.savePath) downloadState.filename = path.basename(downloadState.savePath);
    }
    activeDownloads.delete(downloadId);
    sendDownloadUpdate(downloadState);
    saveDownloadsToDisk();
  });
}

function attachDownloadTrackerToSession(ses) {
  ses.on('will-download', (event, item, webContents) => {
    if (!guests.has(webContents)) return event.preventDefault();
    activity.download(webContents, item);
    const filename = resolveDownloadFilename(item);
    const mime = String(item.getMimeType() || '').trim();
    const isPdf = /^application\/(?:x-)?pdf\b/i.test(mime) || /\.pdf$/i.test(filename);

    const ownerWin = isPdf ? resolveGuestOwnerWindow(webContents) : null;
    if (isPdf && ownerWin) {
      const promptId = 'pdfdl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const pdfName = /\.pdf$/i.test(filename) ? filename : `${filename}.pdf`;
      const tempPath = path.join(os.tmpdir(), `aero-pdf-pending-${promptId}.pdf`);
      item.setSavePath(tempPath);
      try { item.pause(); } catch {}

      let host = '';
      try { host = new URL(item.getURL()).hostname || ''; } catch {}

      const entry = {
        promptId,
        item,
        webContents,
        ownerWin,
        tempPath,
        filename: pdfName,
        url: item.getURL(),
        totalBytes: item.getTotalBytes(),
        decided: false,
        doneState: null,
        expireTimer: null
      };
      entry.expireTimer = setTimeout(() => {
        if (entry.decided) return;
        entry.decided = true;
        pendingPdfDownloads.delete(promptId);
        if (!entry.doneState) {
          try { item.cancel(); } catch {}
        }
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
      }, 2 * 60 * 1000);
      pendingPdfDownloads.set(promptId, entry);

      item.once('done', (_ev, st) => {
        entry.doneState = st;
        if (!entry.decided && st !== 'completed') {
          if (entry.expireTimer) clearTimeout(entry.expireTimer);
          pendingPdfDownloads.delete(promptId);
          try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
        }
      });

      ownerWin.webContents.send('pdf-download-prompt', {
        promptId,
        filename: pdfName,
        host,
        totalBytes: entry.totalBytes
      });
      return;
    }

    const saveDir = getDownloadDir();
    const savePath = resolveUniqueSavePath(saveDir, filename);
    const finalName = path.basename(savePath);
    item.setSavePath(savePath);

    const downloadId = 'dl_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const downloadState = {
      id: downloadId,
      filename: finalName,
      savePath,
      totalBytes: item.getTotalBytes(),
      receivedBytes: 0,
      paused: false,
      state: 'progressing',
      startTime: Date.now()
    };
    downloads.unshift(downloadState);
    activeDownloads.set(downloadId, item);
    sendDownloadUpdate(downloadState);
    attachDownloadTracking(item, downloadState, downloadId);
  });
}

const recentPdfIntercepts = new Map();

function extractPdfFilename(urlStr, contentDisposition) {
  let name = '';
  const cd = typeof contentDisposition === 'string' ? contentDisposition : '';
  if (cd) {
    const mStar = cd.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\r\n]+)/i);
    if (mStar) {
      try { name = decodeURIComponent(mStar[1].trim().replace(/^["']|["']$/g, '')); } catch { name = mStar[1].trim(); }
    } else {
      const mPlain = cd.match(/filename\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i);
      if (mPlain) name = (mPlain[1] || mPlain[2] || '').trim();
    }
  }
  if (!name) {
    try {
      const u = new URL(urlStr);
      const base = path.posix.basename(decodeURIComponent(u.pathname || ''));
      if (base && base !== '/') name = base;
    } catch {}
  }
  if (!name) name = 'Document.pdf';
  name = security.safeFilename(name);
  if (!/\.pdf$/i.test(name)) name = `${name}.pdf`;
  return name;
}

function getHeaderValue(headers, targetLower) {
  if (!headers || typeof headers !== 'object') return '';
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === targetLower) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

function hasPdfMagicBytes(buf) {
  if (!buf || buf.byteLength < 5) return false;
  const view = Buffer.isBuffer(buf)
    ? buf.subarray(0, Math.min(buf.byteLength, 1024))
    : new Uint8Array(buf, 0, Math.min(buf.byteLength, 1024));
  for (let i = 0; i <= view.length - 5; i++) {
    if (view[i] === 0x25 && view[i + 1] === 0x50 && view[i + 2] === 0x44 && view[i + 3] === 0x46 && view[i + 4] === 0x2d) {
      return true;
    }
  }
  return false;
}

function attachPdfInterceptorToSession(ses) {
  ses.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] }, (details, callback) => {
    try {
      if (
        details.resourceType === 'mainFrame' &&
        details.method === 'GET' &&
        details.statusCode >= 200 &&
        details.statusCode < 300 &&
        Number.isSafeInteger(details.webContentsId)
      ) {
        const guest = findGuestById(details.webContentsId);
        if (guest && guests.has(guest)) {
          const contentType = getHeaderValue(details.responseHeaders, 'content-type').trim();
          const contentDisp = getHeaderValue(details.responseHeaders, 'content-disposition').trim();
          const isAttachment = /^attachment\b/i.test(contentDisp);
          const isPdfType = /^application\/(?:x-)?pdf\b/i.test(contentType);
          const isOctetPdf = /^application\/octet-stream\b/i.test(contentType) && /\.pdf(?:$|[?#])/i.test(details.url);
          if (!isAttachment && (isPdfType || isOctetPdf)) {
            const key = `${details.webContentsId}|${details.url}`;
            const now = Date.now();
            const last = recentPdfIntercepts.get(key) || 0;
            if (now - last > 1500) {
              recentPdfIntercepts.set(key, now);
              if (recentPdfIntercepts.size > 64) {
                for (const [k, ts] of recentPdfIntercepts.entries()) {
                  if (now - ts > 5000) recentPdfIntercepts.delete(k);
                }
              }
              const filename = extractPdfFilename(details.url, contentDisp);
              callback({ cancel: true });
              const fetcher = typeof ses.fetch === 'function' ? ses.fetch.bind(ses) : null;
              if (fetcher) {
                fetcher(details.url, { method: 'GET', credentials: 'include' })
                  .then(async res => {
                    if (!res.ok) return;
                    const buf = await security.readResponseBytesWithLimit(res, PDF_MAX_BYTES);
                    if (!buf || buf.byteLength <= 4) return;
                    if (!hasPdfMagicBytes(buf)) return;
                    const ownerWin = resolveGuestOwnerWindow(guest);
                    if (ownerWin) {
                      ownerWin.webContents.send('open-pdf-data', {
                        guestId: details.webContentsId,
                        url: details.url,
                        name: filename,
                        bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
                      });
                    }
                  })
                  .catch(() => {});
              }
              return;
            }
          }
        }
      }
    } catch {}
    callback({ cancel: false });
  });
}

function resolveSpellCheckerLanguages(ses, langCsv) {
  const requested = String(langCsv || 'fr,en-US')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  let avail = [];
  try {
    avail = Array.isArray(ses?.availableSpellCheckerLanguages) ? ses.availableSpellCheckerLanguages : [];
  } catch {
    avail = [];
  }
  if (!avail.length) return requested;
  const resolved = [];
  const seen = new Set();
  for (const code of requested) {
    const exact = avail.find(a => a.toLowerCase() === code.toLowerCase());
    const prefix = code.split('-')[0].toLowerCase();
    const match = exact || avail.find(a => a.toLowerCase() === prefix) || avail.find(a => a.toLowerCase().startsWith(prefix + '-'));
    if (match && !seen.has(match)) {
      seen.add(match);
      resolved.push(match);
    }
  }
  return resolved.length ? resolved : requested;
}

function syncSpellCheckerToSession(ses) {
  if (!ses) return;
  try {
    if (typeof ses.setSpellCheckerEnabled === 'function') {
      ses.setSpellCheckerEnabled(Boolean(spellCheckEnabled));
    }
    if (spellCheckEnabled && typeof ses.setSpellCheckerLanguages === 'function') {
      const langs = resolveSpellCheckerLanguages(ses, spellCheckLanguages);
      if (langs.length) ses.setSpellCheckerLanguages(langs);
    }
  } catch {}
}

function syncSpellCheckerAllSessions() {
  for (const ses of trackedGuestSessions) syncSpellCheckerToSession(ses);
  if (mainWindow && !mainWindow.isDestroyed()) syncSpellCheckerToSession(mainWindow.webContents.session);
  for (const wc of secondaryWindowContents) {
    if (wc && !wc.isDestroyed()) syncSpellCheckerToSession(wc.session);
  }
}

function configureHostSession(ses) {
  if (!ses || configuredHostSessions.has(ses)) return;
  configuredHostSessions.add(ses);
  ses.setPermissionRequestHandler((_page, _name, reply) => reply(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', event => event.preventDefault());
}

function configureGuestSession(ses) {
  if (!ses || configuredSessions.has(ses)) return;
  configuredSessions.add(ses);
  const revoke = require('./permissions')(ses, page => guests.has(page), askInAppPermission, permissionStore);
  sessionPermissionControllers.set(ses, revoke);
  syncSpellCheckerToSession(ses);
  trackedGuestSessions.add(ses);
  syncAdBlockerForSession(ses);
  attachDownloadTrackerToSession(ses);
  attachPdfInterceptorToSession(ses);
}

let downloadsReadyPromise = Promise.resolve();
async function loadDownloadsHistoryAsync() {
  try {
    const raw = await fs.promises.readFile(downloadsPath, 'utf8');
    const saved = JSON.parse(raw);
    if (Array.isArray(saved)) {
      const loaded = saved.filter(d => d && security.id(d.id) &&
        typeof d.filename === 'string' && typeof d.savePath === 'string' &&
        ['progressing','completed','cancelled','interrupted'].includes(d.state));
      loaded.forEach(dl => {
        if (dl.state === 'progressing') dl.state = 'interrupted';
      });
      if (downloads.length) {
        const existingIds = new Set(downloads.map(d => d.id));
        downloads.push(...loaded.filter(d => !existingIds.has(d.id)));
      } else {
        downloads = loaded;
      }
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to load downloads list:', err);
    }
  }
}

// =============================================
// RICH IN-APP PAGE CONTEXT MENU (Aero D.A.)
// =============================================
function showGuestContextMenu(page, params, ownerWin = mainWindow) {
  const targetWin = (ownerWin && !ownerWin.isDestroyed()) ? ownerWin : mainWindow;
  if (!targetWin || targetWin.isDestroyed() || !page || page.isDestroyed()) return;
  let winX = Math.round(params.x || 0);
  let winY = Math.round(params.y || 0);
  try {
    const cursor = screen.getCursorScreenPoint();
    const bounds = targetWin.getContentBounds();
    winX = Math.round(cursor.x - bounds.x);
    winY = Math.round(cursor.y - bounds.y);
  } catch {}

  const rawSrc = typeof params.srcURL === 'string' ? params.srcURL : '';
  const srcIsWeb = Boolean(rawSrc && security.webURL(rawSrc));
  const srcIsDataImg = Boolean(rawSrc && rawSrc.length <= 20000000 && /^data:image\/[a-z0-9.+-]+;base64,/i.test(rawSrc));
  const rawLink = typeof params.linkURL === 'string' ? params.linkURL : '';
  const linkURL = (rawLink && security.webURL(rawLink)) ? rawLink : '';
  const mediaType = params.mediaType || 'none';

  const payload = {
    guestId: page.id,
    winX,
    winY,
    x: Number.isFinite(params.x) ? Math.max(0, Math.round(params.x)) : 0,
    y: Number.isFinite(params.y) ? Math.max(0, Math.round(params.y)) : 0,
    pageURL: (() => { try { return page.getURL() || ''; } catch { return ''; } })(),
    linkURL,
    mediaType,
    srcURL: (srcIsWeb || srcIsDataImg) ? rawSrc : '',
    srcIsWeb,
    isEditable: Boolean(params.isEditable),
    misspelledWord: typeof params.misspelledWord === 'string' ? params.misspelledWord.slice(0, 128) : '',
    dictionarySuggestions: Array.isArray(params.dictionarySuggestions)
      ? params.dictionarySuggestions.slice(0, 5).map(s => String(s).slice(0, 128))
      : [],
    editFlags: {
      canCut: Boolean(params.editFlags?.canCut),
      canCopy: Boolean(params.editFlags?.canCopy),
      canPaste: Boolean(params.editFlags?.canPaste),
      canSelectAll: Boolean(params.editFlags?.canSelectAll)
    },
    selectionText: typeof params.selectionText === 'string' ? params.selectionText.trim().slice(0, 4000) : '',
    canGoBack: Boolean(page.navigationHistory ? page.navigationHistory.canGoBack() : page.canGoBack()),
    canGoForward: Boolean(page.navigationHistory ? page.navigationHistory.canGoForward() : page.canGoForward())
  };

  try {
    targetWin.webContents.send('page-context-menu', payload);
  } catch {}
}

function handleWillPreventUnload(ownerWin, event) {
  const win = (ownerWin && !ownerWin.isDestroyed()) ? ownerWin : mainWindow;
  if (!win || win.isDestroyed()) return;
  try {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Rester sur la page', 'Quitter la page'],
      defaultId: 0,
      cancelId: 0,
      title: 'Quitter cette page ?',
      message: 'Des modifications non enregistrées risquent d’être perdues.'
    });
    if (choice === 1) {
      event.preventDefault();
    }
  } catch {}
}

// =============================================
// WINDOWS (MAIN & LITTLE ARC)
// =============================================
function createWindow() {
  const initialBg = (initialSettings?.sidebarColor && /^#[\da-f]{6}$/i.test(initialSettings.sidebarColor))
    ? initialSettings.sidebarColor
    : '#44415a';
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 850,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    show: false,
    icon: appIconPath,
    backgroundColor: initialBg,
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

  let readyToShow = false;
  let rendererReady = false;
  let windowShown = false;
  let showFallbackTimer = null;
  const revealMainWindow = () => {
    if (windowShown || !mainWindow || mainWindow.isDestroyed()) return;
    windowShown = true;
    if (showFallbackTimer) {
      clearTimeout(showFallbackTimer);
      showFallbackTimer = null;
    }
    mainWindow.show();
  };
  onMainWindowRendererReady = () => {
    rendererReady = true;
    if (readyToShow) revealMainWindow();
  };

  const host = mainWindow.webContents;
  configureHostSession(host.session);
  attachPageEvents(host, guests, {
    onGuestSession: configureGuestSession,
    onContextMenu: (page, params) => showGuestContextMenu(page, params, mainWindow),
    onFullscreenChange: active => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setFullScreen(Boolean(active));
    },
    onWillPreventUnload: (_page, event) => handleWillPreventUnload(mainWindow, event),
    getParentWindow: () => mainWindow,
    isPasswordAlreadySaved,
    isSplitActive: () => splitModeActive,
    onEmbeddedAerologieAttach: (page, appId) => {
      embeddedAerologieGuests.set(page, { appId, win: mainWindow });
      page.once('destroyed', () => embeddedAerologieGuests.delete(page));
    },
    onGuestAttach: page => {
      const guestSes = page.session;
      let sbTimer = null;
      page.on('dom-ready', () => {
        if (page.isDestroyed() || page._isAeroDevTools) return;
        try { if ((page.getURL() || '') === 'about:blank') return; } catch { return; }
        if (sbTimer) clearTimeout(sbTimer);
        sbTimer = setTimeout(() => {
          sbTimer = null;
          if (!page.isDestroyed()) applyGuestOverlayScrollbar(page);
        }, 220);
      });
      page.once('destroyed', () => {
        if (sbTimer) { clearTimeout(sbTimer); sbTimer = null; }
        cleanupEphemeralSessionIfUnused(guestSes, page);
      });
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  syncSpellCheckerToSession(mainWindow.webContents.session);

  mainWindow.on('app-command', (_e, cmd) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (cmd === 'browser-backward') mainWindow.webContents.send('mouse-nav-command', 'back');
    else if (cmd === 'browser-forward') mainWindow.webContents.send('mouse-nav-command', 'forward');
    else if (cmd === 'browser-refresh') mainWindow.webContents.send('mouse-nav-command', 'reload');
  });

  mainWindow.on('system-context-menu', event => {
    event.preventDefault();
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getContentBounds();
    const x = Math.max(0, Math.round(cursor.x - bounds.x));
    const y = Math.max(0, Math.round(cursor.y - bounds.y));
    mainWindow.webContents.send('chrome-context-menu', { x, y });
  });

  mainWindow.once('ready-to-show', () => {
    readyToShow = true;
    if (rendererReady) revealMainWindow();
    else showFallbackTimer = setTimeout(revealMainWindow, 400);
    const cliUrl = process.argv.slice(1).find(arg => /^https?:\/\//i.test(arg) && security.webURL(arg));
    if (cliUrl) createLittleArcWindow(cliUrl);
    const cliFileUrl = resolveCliLocalFile(process.argv);
    if (cliFileUrl) {
      const sendCliFile = () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('open-tab', cliFileUrl);
        }
      };
      if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', sendCliFile);
      else sendCliFile();
    }
    if (app.isPackaged) {
      setTimeout(() => { if (autoUpdateEnabled) checkForBrowserUpdates(false); }, 4500);
      if (!updateCheckInterval) {
        updateCheckInterval = setInterval(() => { if (autoUpdateEnabled) checkForBrowserUpdates(false); }, 4 * 3600 * 1000);
      }
    }
  });

  browserWindows.add(mainWindow);
  mainWindow.on('closed', () => {
    browserWindows.delete(mainWindow);
    if (showFallbackTimer) {
      clearTimeout(showFallbackTimer);
      showFallbackTimer = null;
    }
    onMainWindowRendererReady = null;
    resolveAllPendingPermissions('deny');
    for (const [, entry] of pendingPdfDownloads) {
      entry.decided = true;
      if (entry.expireTimer) clearTimeout(entry.expireTimer);
      if (!entry.doneState) {
        try { entry.item.cancel(); } catch {}
      }
      try { if (fs.existsSync(entry.tempPath)) fs.unlinkSync(entry.tempPath); } catch {}
    }
    pendingPdfDownloads.clear();
    destroyDevToolsView();
    closePipWindow({ notifyRenderer: false, clearGuestCss: false });
    mainWindow = null;
    if (littleArcWindow && !littleArcWindow.isDestroyed()) littleArcWindow.close();
  });
}

function createSecondaryBrowserWindow(options = {}) {
  const opts = typeof options === 'string' ? { url: options } : (options && typeof options === 'object' ? options : {});
  const initialUrl = typeof opts.url === 'string' ? opts.url : '';
  if (initialUrl && security.webURL(initialUrl)) {
    preconnectOrigin(session.defaultSession, initialUrl);
  }
  const initialBg = (initialSettings?.sidebarColor && /^#[\da-f]{6}$/i.test(initialSettings.sidebarColor))
    ? initialSettings.sidebarColor
    : '#44415a';
  const width = 1220;
  const height = 800;
  let winX;
  let winY;
  if (Number.isFinite(opts.x) && Number.isFinite(opts.y)) {
    try {
      const disp = screen.getDisplayNearestPoint({ x: Math.round(opts.x), y: Math.round(opts.y) }).workArea;
      winX = Math.max(disp.x, Math.min(disp.x + Math.max(0, disp.width - width), Math.round(opts.x - width / 2)));
      winY = Math.max(disp.y, Math.min(disp.y + Math.max(0, disp.height - height), Math.round(opts.y - 28)));
    } catch {}
  }
  const winOpts = {
    width,
    height,
    minWidth: 720,
    minHeight: 500,
    frame: false,
    show: false,
    icon: appIconPath,
    backgroundColor: initialBg,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      partition: 'persist:aero-interface',
      webviewTag: true,
      preload: path.join(__dirname, 'preload.js')
    }
  };
  if (Number.isFinite(winX) && Number.isFinite(winY)) {
    winOpts.x = winX;
    winOpts.y = winY;
  }
  const win = new BrowserWindow(winOpts);
  browserWindows.add(win);
  const host = win.webContents;
  secondaryWindowContents.add(host);
  configureHostSession(host.session);
  syncSpellCheckerToSession(host.session);
  attachPageEvents(host, guests, {
    onGuestSession: configureGuestSession,
    onContextMenu: (page, params) => showGuestContextMenu(page, params, win),
    onFullscreenChange: active => {
      if (!win.isDestroyed()) win.setFullScreen(Boolean(active));
    },
    onWillPreventUnload: (_page, event) => handleWillPreventUnload(win, event),
    getParentWindow: () => win,
    isPasswordAlreadySaved,
    isSplitActive: () => false,
    onEmbeddedAerologieAttach: (page, appId) => {
      embeddedAerologieGuests.set(page, { appId, win });
      page.once('destroyed', () => embeddedAerologieGuests.delete(page));
    },
    onGuestAttach: page => {
      const guestSes = page.session;
      let sbTimer = null;
      page.on('dom-ready', () => {
        if (page.isDestroyed() || page._isAeroDevTools) return;
        try { if ((page.getURL() || '') === 'about:blank') return; } catch { return; }
        if (sbTimer) clearTimeout(sbTimer);
        sbTimer = setTimeout(() => {
          sbTimer = null;
          if (!page.isDestroyed()) applyGuestOverlayScrollbar(page);
        }, 220);
      });
      page.once('destroyed', () => {
        if (sbTimer) { clearTimeout(sbTimer); sbTimer = null; }
        cleanupEphemeralSessionIfUnused(guestSes, page);
      });
    }
  });
  win.on('system-context-menu', event => {
    event.preventDefault();
    if (win.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getContentBounds();
    win.webContents.send('chrome-context-menu', {
      x: Math.max(0, Math.round(cursor.x - bounds.x)),
      y: Math.max(0, Math.round(cursor.y - bounds.y))
    });
  });
  win.on('app-command', (_e, cmd) => {
    if (win.isDestroyed()) return;
    if (cmd === 'browser-backward') win.webContents.send('mouse-nav-command', 'back');
    else if (cmd === 'browser-forward') win.webContents.send('mouse-nav-command', 'forward');
    else if (cmd === 'browser-refresh') win.webContents.send('mouse-nav-command', 'reload');
  });
  const query = { secondary: '1' };
  if (initialUrl && (security.webURL(initialUrl) || /^aero:[a-z0-9_-]{1,40}$/i.test(initialUrl))) query.url = initialUrl;
  if (opts.private === true) query.private = '1';
  win.loadFile(path.join(__dirname, 'index.html'), { query });
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show();
  });
  win.on('closed', () => {
    browserWindows.delete(win);
    secondaryWindowContents.delete(host);
    if (devtoolsOwnerWindow === win) destroyDevToolsView();
    if (pipOwnerWindow === win) closePipWindow({ notifyRenderer: false, clearGuestCss: false });
    for (const [promptId, entry] of pendingPdfDownloads) {
      if (entry.ownerWin === win) {
        entry.decided = true;
        if (entry.expireTimer) clearTimeout(entry.expireTimer);
        pendingPdfDownloads.delete(promptId);
        if (!entry.doneState) {
          try { entry.item.cancel(); } catch {}
        }
        try { if (fs.existsSync(entry.tempPath)) fs.unlinkSync(entry.tempPath); } catch {}
      }
    }
  });
  return win;
}

ipcMain.on('open-new-window', (_event, payload) => {
  createSecondaryBrowserWindow(payload || {});
});
ipcMain.handle('search-suggestions', (_event, data) => {
  return searchSuggestions.fetchSearchSuggestions(data.query, data.engine);
});

ipcMain.on('renderer-ready', () => {
  if (typeof onMainWindowRendererReady === 'function') onMainWindowRendererReady();
});

function resolveCliLocalFile(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  const shellFile = path.join(__dirname, 'index.html').toLowerCase();
  for (const raw of args) {
    if (!raw || raw.startsWith('-')) continue;
    if (security.fileURL(raw)) return raw;
    try {
      const resolved = path.resolve(raw);
      if (resolved.toLowerCase() === shellFile) continue;
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        const href = pathToFileURL(resolved).href;
        if (security.fileURL(href)) return href;
      }
    } catch {}
  }
  return null;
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
    icon: appIconPath,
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
  const laWc = littleArcWindow.webContents;
  guests.add(laWc);
  laWc.once('destroyed', () => {
    guests.delete(laWc);
    cleanupEphemeralSessionIfUnused(ses, laWc);
  });
  laWc.on('will-navigate', (ev, navUrl) => {
    if (!security.webURL(navUrl)) ev.preventDefault();
  });
  laWc.on('will-redirect', (ev, navUrl) => {
    if (!security.webURL(navUrl)) ev.preventDefault();
  });
  laWc.setWindowOpenHandler(({url}) => {
    if (security.webURL(url) && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('open-tab', url);
      mainWindow.focus();
    }
    return { action: 'deny' };
  });
  littleArcWindow.on('app-command', (_e, cmd) => {
    if (!littleArcWindow || littleArcWindow.isDestroyed()) return;
    const wc = littleArcWindow.webContents;
    try {
      if (cmd === 'browser-backward') {
        if (wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack()) wc.goBack();
      } else if (cmd === 'browser-forward') {
        if (wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward()) wc.goForward();
      } else if (cmd === 'browser-refresh') {
        wc.reload();
      }
    } catch {}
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
ipcMain.on('minimize-window', event => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (win && !win.isDestroyed()) win.minimize();
});
ipcMain.on('maximize-window', event => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (win && !win.isDestroyed()) {
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  }
});
ipcMain.on('close-window', event => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (win && !win.isDestroyed()) win.close();
});

const jsonDataCache = {
  settings: undefined,
  spaces: undefined,
  folders: undefined,
  tabs: undefined,
  history: undefined,
  boosts: undefined,
  notes: undefined
};

function compactHistoryEntries(list) {
  if (!Array.isArray(list)) return { list: [], compacted: false };
  let compacted = false;
  const out = list.map(h => {
    if (h && typeof h.favicon === 'string' && h.favicon.startsWith('data:')) {
      compacted = true;
      return { title: h.title, url: h.url, timestamp: h.timestamp };
    }
    return h;
  });
  return { list: compacted ? out : list, compacted };
}

ipcMain.on('save-history', (_event, data) => {
  const { list } = compactHistoryEntries(data);
  jsonDataCache.history = list;
  saveSnapshot(historyPath, list);
});
ipcMain.handle('load-history', async () => {
  if (jsonDataCache.history !== undefined) return jsonDataCache.history;
  try {
    if (fs.existsSync(historyPath)) {
      const data = await fs.promises.readFile(historyPath, 'utf8');
      const cleaned = security.clean('history', JSON.parse(data), true) || [];
      const { list, compacted } = compactHistoryEntries(cleaned);
      if (compacted) saveSnapshot(historyPath, list);
      jsonDataCache.history = list;
      return list;
    }
    jsonDataCache.history = [];
  } catch (err) { console.error('Failed to load history:', err); }
  return [];
});

const startupPreload = {
  settingsConsumed: false,
  spaces: null,
  folders: null,
  tabs: null
};

function preloadStartupData() {
  startupPreload.spaces = fs.promises.readFile(spacesPath, 'utf8').catch(() => null);
  startupPreload.folders = fs.promises.readFile(foldersPath, 'utf8').catch(() => null);
  startupPreload.tabs = fs.promises.readFile(tabsPath, 'utf8').catch(() => null);
}

ipcMain.on('save-settings', (_event, data) => {
  startupPreload.settingsConsumed = true;
  if (data) {
    const prevAdEnabled = adBlockerEnabled;
    const prevAdLevel = adBlockerLevel;
    const prevHttpsOnly = httpsOnlyEnabled;
    if (typeof data.adBlockerEnabled !== 'undefined') adBlockerEnabled = data.adBlockerEnabled;
    if (typeof data.adBlockerLevel !== 'undefined') adBlockerLevel = data.adBlockerLevel;
    if (typeof data.httpsOnlyEnabled === 'boolean') httpsOnlyEnabled = data.httpsOnlyEnabled;
    if (Array.isArray(data.adBlockWhitelist)) {
      adBlockWhitelist = new Set(data.adBlockWhitelist.map(normalizeWhitelistHost).filter(Boolean));
    }
    if (data.customShortcuts && typeof attachPageEvents.setCustomShortcuts === 'function') {
      attachPageEvents.setCustomShortcuts(data.customShortcuts);
    }
    if (adBlockerLevel !== prevAdLevel) clearHostBlockCache();
    if (adBlockerEnabled !== prevAdEnabled || adBlockerLevel !== prevAdLevel || httpsOnlyEnabled !== prevHttpsOnly) syncAdBlockerAllSessions();
    if (typeof data.tidyDownloadsEnabled !== 'undefined') tidyDownloadsEnabled = data.tidyDownloadsEnabled;
    if (typeof data.downloadDir === 'string') {
      customDownloadDir = (data.downloadDir && path.win32.isAbsolute(data.downloadDir)) ? data.downloadDir : '';
    }
    const prevAiProvider = aiConfig.provider;
    const prevAiEndpoint = String(aiConfig.endpoint || '').trim();
    const nextAiProvider = typeof data.aiProvider === 'string' ? data.aiProvider : prevAiProvider;
    const nextAiEndpoint = typeof data.aiEndpoint === 'string' ? data.aiEndpoint.trim() : prevAiEndpoint;
    const hasNewAiKey = typeof data.aiApiKey === 'string' && Boolean(data.aiApiKey.trim());
    if (!hasNewAiKey && ((nextAiEndpoint && nextAiEndpoint !== prevAiEndpoint) || (nextAiProvider === 'custom' && prevAiProvider !== 'custom'))) {
      aiConfig.apiKey = '';
      writeStoredAiKey('').catch(() => {});
    }
    if (typeof data.aiProvider === 'string') aiConfig.provider = data.aiProvider;
    if (typeof data.aiEndpoint !== 'undefined') aiConfig.endpoint = data.aiEndpoint;
    if (typeof data.aiModel !== 'undefined') aiConfig.model = data.aiModel;
    if (hasNewAiKey) {
      aiConfig.apiKey = data.aiApiKey.trim();
      writeStoredAiKey(aiConfig.apiKey).catch(() => {});
    }
    if (typeof data.autoUpdateEnabled !== 'undefined') {
      autoUpdateEnabled = data.autoUpdateEnabled;
      if (autoUpdater) autoUpdater.autoDownload = autoUpdateEnabled;
    }
    if (typeof data.updateRepo === 'string') updateRepo = data.updateRepo;
    if (typeof data.passwordWinHelloEnabled === 'boolean') {
      const tryingToDisable = passwordWinHelloEnabled === true && data.passwordWinHelloEnabled === false;
      const helloActive = cachedWinHelloAvailable === true;
      if (tryingToDisable && helloActive && !isVaultUnlocked()) {
        // Require vault unlock before disabling Windows Hello protection
        data.passwordWinHelloEnabled = true;
      } else {
        passwordWinHelloEnabled = data.passwordWinHelloEnabled;
        if (!passwordWinHelloEnabled) vaultUnlockedUntil = 0;
      }
    }
    if (typeof data.passwordWinHelloAutofill === 'boolean') {
      passwordWinHelloAutofill = data.passwordWinHelloAutofill;
    }
    const prevSpellOn = spellCheckEnabled;
    const prevSpellLangs = spellCheckLanguages;
    if (typeof data.spellCheckEnabled === 'boolean') spellCheckEnabled = data.spellCheckEnabled;
    if (typeof data.spellCheckLanguages === 'string' && data.spellCheckLanguages) spellCheckLanguages = data.spellCheckLanguages;
    if (spellCheckEnabled !== prevSpellOn || spellCheckLanguages !== prevSpellLangs) syncSpellCheckerAllSessions();
  }
  const cleanSettings = data && typeof data === 'object' ? { ...data } : data;
  if (cleanSettings && Object.prototype.hasOwnProperty.call(cleanSettings, 'aiApiKey')) {
    delete cleanSettings.aiApiKey;
  }
  jsonDataCache.settings = cleanSettings;
  saveSnapshot(settingsPath, cleanSettings);
});

function applyLoadedSettings(settings) {
  if (!settings) return;
  const prevAdEnabled = adBlockerEnabled;
  const prevAdLevel = adBlockerLevel;
  const prevHttpsOnly = httpsOnlyEnabled;
  if (typeof settings.adBlockerEnabled !== 'undefined') adBlockerEnabled = settings.adBlockerEnabled;
  if (typeof settings.adBlockerLevel !== 'undefined') adBlockerLevel = settings.adBlockerLevel;
  if (typeof settings.httpsOnlyEnabled === 'boolean') httpsOnlyEnabled = settings.httpsOnlyEnabled;
  if (Array.isArray(settings.adBlockWhitelist)) {
    adBlockWhitelist = new Set(settings.adBlockWhitelist.map(normalizeWhitelistHost).filter(Boolean));
  }
  if (settings.customShortcuts && typeof attachPageEvents.setCustomShortcuts === 'function') {
    attachPageEvents.setCustomShortcuts(settings.customShortcuts);
  }
  if (adBlockerLevel !== prevAdLevel) clearHostBlockCache();
  if (adBlockerEnabled !== prevAdEnabled || adBlockerLevel !== prevAdLevel || httpsOnlyEnabled !== prevHttpsOnly) syncAdBlockerAllSessions();
  if (typeof settings.tidyDownloadsEnabled !== 'undefined') tidyDownloadsEnabled = settings.tidyDownloadsEnabled;
  if (typeof settings.downloadDir === 'string') {
    customDownloadDir = (settings.downloadDir && path.win32.isAbsolute(settings.downloadDir)) ? settings.downloadDir : '';
  }
  if (typeof settings.aiProvider === 'string') aiConfig.provider = settings.aiProvider;
  if (typeof settings.aiEndpoint !== 'undefined') aiConfig.endpoint = settings.aiEndpoint;
  if (typeof settings.aiModel !== 'undefined') aiConfig.model = settings.aiModel;
  if (typeof settings.aiApiKey === 'string' && settings.aiApiKey.trim() && !aiConfig.apiKey) {
    aiConfig.apiKey = settings.aiApiKey.trim();
    writeStoredAiKey(aiConfig.apiKey).catch(() => {});
  }
  delete settings.aiApiKey;
  if (typeof settings.autoUpdateEnabled !== 'undefined') {
    autoUpdateEnabled = settings.autoUpdateEnabled;
    if (autoUpdater) autoUpdater.autoDownload = autoUpdateEnabled;
  }
  if (typeof settings.updateRepo === 'string') updateRepo = settings.updateRepo;
  if (typeof settings.passwordWinHelloEnabled === 'boolean') {
    passwordWinHelloEnabled = settings.passwordWinHelloEnabled;
  }
  if (typeof settings.passwordWinHelloAutofill === 'boolean') {
    passwordWinHelloAutofill = settings.passwordWinHelloAutofill;
  }
  const prevSpellOn = spellCheckEnabled;
  const prevSpellLangs = spellCheckLanguages;
  if (typeof settings.spellCheckEnabled === 'boolean') spellCheckEnabled = settings.spellCheckEnabled;
  if (typeof settings.spellCheckLanguages === 'string' && settings.spellCheckLanguages) spellCheckLanguages = settings.spellCheckLanguages;
  if (spellCheckEnabled !== prevSpellOn || spellCheckLanguages !== prevSpellLangs) syncSpellCheckerAllSessions();
}

async function loadSettingsData() {
  await ensureAiKeyHydrated();
  if (jsonDataCache.settings !== undefined) {
    return jsonDataCache.settings;
  }
  try {
    if (!startupPreload.settingsConsumed && initialSettings !== null) {
      startupPreload.settingsConsumed = true;
      const settings = security.clean('settings', initialSettings);
      applyLoadedSettings(settings);
      jsonDataCache.settings = settings;
      return settings;
    }
    startupPreload.settingsConsumed = true;
    const data = await fs.promises.readFile(settingsPath, 'utf8');
    const settings = security.clean('settings', JSON.parse(data));
    applyLoadedSettings(settings);
    jsonDataCache.settings = settings;
    return settings;
  } catch (err) {
    if (err && err.code === 'ENOENT') jsonDataCache.settings = null;
    else if (err) console.error('Failed to load settings:', err);
  }
  return null;
}

ipcMain.handle('load-settings', () => loadSettingsData());

ipcMain.handle('clear-browsing-data', async (_event, opts) => {
  const clearCache = !opts || opts.cache !== false;
  const clearCookies = !opts || opts.cookies !== false;
  const clearPerms = !opts || opts.permissions === true;
  try {
    const sessions = new Set([session.defaultSession, ...trackedGuestSessions]);
    for (const ses of sessions) {
      if (!ses) continue;
      if (clearCache && typeof ses.clearCache === 'function') {
        await ses.clearCache().catch(() => {});
      }
      if (clearCookies && typeof ses.clearStorageData === 'function') {
        await ses.clearStorageData({
          storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'caches']
        }).catch(() => {});
      }
    }
    if (clearPerms) clearPermissions();
    return true;
  } catch (err) {
    console.error('Failed to clear browsing data:', err);
    return false;
  }
});

ipcMain.handle('get-initial-stats', () => ({ blockedCount, blocklistSize: blockPatterns.size }));

function sendDownloadUpdate(dlState) {
  for (const w of browserWindows) {
    if (w && !w.isDestroyed()) {
      try { w.webContents.send('download-update', dlState); } catch {}
    }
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

ipcMain.handle('load-downloads', async () => {
  await downloadsReadyPromise;
  return downloads;
});

ipcMain.handle('get-download-dir', () => ({
  path: getDownloadDir(),
  defaultPath: app.getPath('downloads'),
  isCustom: Boolean(customDownloadDir && path.win32.isAbsolute(customDownloadDir))
}));

ipcMain.handle('pick-download-dir', async event => {
  const opts = {
    title: 'Choisir le dossier de téléchargement',
    defaultPath: getDownloadDir(),
    properties: ['openDirectory', 'createDirectory']
  };
  const win = resolveSenderWindow(event);
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
  return { canceled: false, path: res.filePaths[0] };
});

ipcMain.handle('delete-download-file', async (_event, id) => {
  const file = completedFile(id);
  if (file) {
    try { await fs.promises.unlink(file); } catch (err) {
      if (err && err.code !== 'ENOENT') return { ok: false, error: 'unlink-failed' };
    }
  }
  downloads = downloads.filter(item => item.id !== id);
  saveDownloadsToDisk();
  return { ok: true, id, deletedFile: Boolean(file) };
});

ipcMain.handle('remove-download-entry', (_event, id) => {
  downloads = downloads.filter(item => item.id !== id);
  saveDownloadsToDisk();
  return { ok: true, id };
});

ipcMain.handle('clear-downloads', () => {
  downloads = downloads.filter(item => item.state === 'progressing');
  saveDownloadsToDisk();
  return { ok: true, list: downloads };
});

ipcMain.on('pdf-download-decision', (event, data) => {
  const { promptId, action } = data;
  const entry = pendingPdfDownloads.get(promptId);
  if (!entry || entry.decided) return;
  entry.decided = true;
  if (entry.expireTimer) {
    clearTimeout(entry.expireTimer);
    entry.expireTimer = null;
  }
  pendingPdfDownloads.delete(promptId);

  const { item, tempPath, filename, url, webContents } = entry;
  const cleanupTemp = () => {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
  };

  if (action === 'cancel') {
    try { item.cancel(); } catch {}
    cleanupTemp();
    return;
  }

  if (action === 'view') {
    const finishView = async st => {
      try {
        if (st === 'completed' && fs.existsSync(tempPath)) {
          const buf = await fs.promises.readFile(tempPath);
          if (buf.byteLength > 4 && buf.byteLength <= PDF_MAX_BYTES && hasPdfMagicBytes(buf)) {
            const ownerWin = (entry.ownerWin && !entry.ownerWin.isDestroyed()) ? entry.ownerWin : resolveSenderWindow(event);
            if (ownerWin) {
              ownerWin.webContents.send('open-pdf-data', {
                guestId: webContents && !webContents.isDestroyed() ? webContents.id : 0,
                url,
                name: filename,
                bytes: new Uint8Array(buf)
              });
            }
          }
        }
      } catch {}
      cleanupTemp();
    };
    if (entry.doneState) finishView(entry.doneState);
    else {
      item.once('done', (_ev, st) => finishView(st));
      try { item.resume(); } catch {}
    }
    return;
  }

  // action === 'download'
  const destPath = resolveUniqueSavePath(getDownloadDir(), filename);
  const finalName = path.basename(destPath);
  const downloadId = 'dl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const downloadState = {
    id: downloadId,
    filename: finalName,
    savePath: destPath,
    totalBytes: entry.totalBytes,
    receivedBytes: item.getReceivedBytes?.() || 0,
    paused: false,
    state: 'progressing',
    startTime: Date.now()
  };
  downloads.unshift(downloadState);
  activeDownloads.set(downloadId, item);
  sendDownloadUpdate(downloadState);

  const finalizeMove = st => {
    if (st === 'completed' && fs.existsSync(tempPath)) {
      try {
        moveFileSafe(tempPath, destPath);
        downloadState.savePath = destPath;
        downloadState.filename = finalName;
      } catch {
        downloadState.state = 'interrupted';
        cleanupTemp();
      }
    } else {
      cleanupTemp();
    }
  };

  if (entry.doneState) {
    downloadState.state = entry.doneState;
    downloadState.receivedBytes = item.getReceivedBytes?.() || 0;
    finalizeMove(entry.doneState);
    activeDownloads.delete(downloadId);
    sendDownloadUpdate(downloadState);
    saveDownloadsToDisk();
  } else {
    attachDownloadTracking(item, downloadState, downloadId, { onCompleteOverride: finalizeMove });
    try { item.resume(); } catch {}
  }
});

async function savePdfBytesToDownloads(data) {
  let rawName = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Document.pdf';
  rawName = security.safeFilename(rawName);
  if (!/\.pdf$/i.test(rawName)) rawName = `${rawName}.pdf`;
  const destPath = resolveUniqueSavePath(getDownloadDir(), rawName);
  const finalName = path.basename(destPath);
  await fs.promises.writeFile(destPath, Buffer.from(data.bytes));
  const downloadId = 'dl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const entry = {
    id: downloadId,
    filename: finalName,
    savePath: destPath,
    totalBytes: data.bytes.byteLength,
    receivedBytes: data.bytes.byteLength,
    paused: false,
    state: 'completed',
    startTime: Date.now()
  };
  downloads.unshift(entry);
  saveDownloadsToDisk();
  sendDownloadUpdate(entry);
  return { ok: true, path: destPath, name: finalName };
}

// Tabs, Spaces, Folders, Boosts, Notes IPC handlers
ipcMain.on('save-tabs', (_event, data) => {
  startupPreload.tabs = null;
  jsonDataCache.tabs = data;
  saveSnapshot(tabsPath, data);
});
ipcMain.on('save-spaces', (_event, data) => {
  startupPreload.spaces = null;
  jsonDataCache.spaces = data;
  saveSnapshot(spacesPath, data);
});
ipcMain.on('save-folders', (_event, data) => {
  startupPreload.folders = null;
  jsonDataCache.folders = data;
  saveSnapshot(foldersPath, data);
});
async function loadTabsData() {
  if (jsonDataCache.tabs !== undefined) return jsonDataCache.tabs;
  try {
    const preloaded = startupPreload.tabs;
    startupPreload.tabs = null;
    const data = preloaded ? await preloaded : await fs.promises.readFile(tabsPath, 'utf8');
    if (data) {
      const cleaned = security.clean('tabs', JSON.parse(data), true);
      jsonDataCache.tabs = cleaned;
      return cleaned;
    }
    jsonDataCache.tabs = [];
  } catch (err) {
    if (err && err.code === 'ENOENT') jsonDataCache.tabs = [];
    else if (err) console.error('Failed to load tabs:', err);
  }
  return [];
}

async function loadSpacesData() {
  if (jsonDataCache.spaces !== undefined) return jsonDataCache.spaces;
  try {
    const preloaded = startupPreload.spaces;
    startupPreload.spaces = null;
    const data = preloaded ? await preloaded : await fs.promises.readFile(spacesPath, 'utf8');
    if (data) {
      const cleaned = security.clean('spaces', JSON.parse(data), true);
      jsonDataCache.spaces = cleaned;
      return cleaned;
    }
    jsonDataCache.spaces = null;
  } catch (err) {
    if (err && err.code === 'ENOENT') jsonDataCache.spaces = null;
    else if (err) console.error('Failed to load spaces:', err);
  }
  return null;
}

async function loadFoldersData() {
  if (jsonDataCache.folders !== undefined) return jsonDataCache.folders;
  try {
    const preloaded = startupPreload.folders;
    startupPreload.folders = null;
    const data = preloaded ? await preloaded : await fs.promises.readFile(foldersPath, 'utf8');
    if (data) {
      const cleaned = security.clean('folders', JSON.parse(data), true);
      jsonDataCache.folders = cleaned;
      return cleaned;
    }
    jsonDataCache.folders = [];
  } catch (err) {
    if (err && err.code === 'ENOENT') jsonDataCache.folders = [];
    else if (err) console.error('Failed to load folders:', err);
  }
  return [];
}

ipcMain.handle('load-tabs', () => loadTabsData());
ipcMain.handle('load-spaces', () => loadSpacesData());
ipcMain.handle('load-folders', () => loadFoldersData());
ipcMain.handle('load-startup-bundle', async () => {
  const [settings, spaces, folders, tabs] = await Promise.all([
    loadSettingsData(),
    loadSpacesData(),
    loadFoldersData(),
    loadTabsData()
  ]);
  return { settings, spaces, folders, tabs };
});

ipcMain.on('save-boosts', (_event, data) => {
  jsonDataCache.boosts = data;
  saveSnapshot(boostsPath, data);
});
ipcMain.handle('load-boosts', async () => {
  if (jsonDataCache.boosts !== undefined) return jsonDataCache.boosts;
  try {
    if (fs.existsSync(boostsPath)) {
      const data = await fs.promises.readFile(boostsPath, 'utf8');
      const cleaned = security.clean('boosts', JSON.parse(data), true);
      jsonDataCache.boosts = cleaned;
      return cleaned;
    }
    jsonDataCache.boosts = [];
  } catch (err) { console.error('Failed to load boosts:', err); }
  return [];
});

const senderNoteBases = new WeakMap();

function recordSenderNoteBase(wc, list) {
  if (!wc || wc.isDestroyed?.() || !Array.isArray(list)) return;
  const map = new Map();
  for (const n of list) {
    if (n && typeof n.id === 'string') {
      map.set(n.id, Number.isFinite(n.updatedAt) ? n.updatedAt : 0);
    }
  }
  senderNoteBases.set(wc, map);
}

function broadcastNotesToPwaViews(payload, excludeSender = null) {
  const notesWin = pwaWindows.get('notes');
  if (notesWin && !notesWin.isDestroyed() && notesWin.webContents !== excludeSender) {
    recordSenderNoteBase(notesWin.webContents, payload);
    try { notesWin.webContents.send('pwa-notes-synced', payload); } catch {}
  }
  for (const [wc, rec] of embeddedAerologieGuests.entries()) {
    if (!wc || wc.isDestroyed() || wc === excludeSender || rec.appId !== 'notes') continue;
    recordSenderNoteBase(wc, payload);
    try { wc.send('pwa-notes-synced', payload); } catch {}
  }
}

function commitAndBroadcastNotes(senderWc, rawData) {
  const incoming = security.clean('notes', rawData);
  if (!incoming) return;
  if (!Array.isArray(jsonDataCache.notes)) jsonDataCache.notes = [];
  const merged = security.mergeNotes(jsonDataCache.notes, incoming, senderNoteBases.get(senderWc));
  jsonDataCache.notes = merged;
  saveSnapshot(notesPath, merged);
  recordSenderNoteBase(senderWc, merged);

  for (const w of browserWindows) {
    if (!w || w.isDestroyed() || w.webContents === senderWc) continue;
    recordSenderNoteBase(w.webContents, merged);
    try { w.webContents.send('notes-synced', merged); } catch {}
  }
  broadcastNotesToPwaViews(merged, senderWc);

  if (senderWc && !senderWc.isDestroyed?.() && JSON.stringify(merged) !== JSON.stringify(incoming)) {
    const isPwaSender = embeddedAerologieGuests.has(senderWc) || pwaWindows.get('notes')?.webContents === senderWc;
    try { senderWc.send(isPwaSender ? 'pwa-notes-synced' : 'notes-synced', merged); } catch {}
  }
}

ipcMain.on('save-notes', (event, data) => {
  commitAndBroadcastNotes(event.sender, data);
});
ipcMain.handle('load-notes', async event => {
  if (jsonDataCache.notes !== undefined) {
    recordSenderNoteBase(event.sender, jsonDataCache.notes);
    return jsonDataCache.notes;
  }
  try {
    if (fs.existsSync(notesPath)) {
      const data = await fs.promises.readFile(notesPath, 'utf8');
      const cleaned = security.clean('notes', JSON.parse(data), true) || [];
      jsonDataCache.notes = cleaned;
      recordSenderNoteBase(event.sender, cleaned);
      return cleaned;
    }
    jsonDataCache.notes = [];
    recordSenderNoteBase(event.sender, []);
  } catch (err) { console.error('Failed to load notes:', err); }
  return [];
});

// =============================================
// ENCRYPTED PASSWORD VAULT (safeStorage OS key)
// =============================================
let passwordVault = [];
let passwordVaultLoaded = false;
let passwordVaultCorruptOrLocked = false;
let passwordVaultLoadPromise = null;

function normalizeVaultHost(raw) {
  return String(raw || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
}

const SHARED_HOST_SUFFIXES = new Set([
  'github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev',
  'herokuapp.com', 'onrender.com', 'web.app', 'firebaseapp.com',
  'appspot.com', 'azurewebsites.net', 'cloudfront.net', 's3.amazonaws.com',
  'workers.dev', 'fly.dev', 'railway.app', 'up.railway.app', 'supabase.co',
  'replit.app', 'glitch.me', 'pythonanywhere.com', 'deno.dev'
]);
const TWO_PART_TLDS = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'com.au', 'com.br', 'co.jp', 'co.kr',
  'com.cn', 'com.mx', 'com.tr', 'co.in', 'com.ar', 'co.za',
  'gouv.fr', 'asso.fr', 'edu.fr', 'tm.fr',
  'co.nz', 'com.sg', 'com.hk', 'co.id', 'com.tw', 'com.my',
  'org.au', 'net.au', 'co.il', 'com.ua'
]);

function isPublicOrSharedSuffix(h) {
  if (!h) return true;
  if (SHARED_HOST_SUFFIXES.has(h) || TWO_PART_TLDS.has(h)) return true;
  return h !== 'localhost' && !h.includes('.');
}

function registrableDomain(rawHost) {
  const h = normalizeVaultHost(rawHost);
  if (!h || h === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return h;
  const parts = h.split('.').filter(Boolean);
  if (parts.length < 2) return h;
  const last2 = parts.slice(-2).join('.');
  if (SHARED_HOST_SUFFIXES.has(last2)) {
    return parts.length >= 3 ? parts.slice(-3).join('.') : h;
  }
  if (TWO_PART_TLDS.has(last2)) {
    return parts.length >= 3 ? parts.slice(-3).join('.') : h;
  }
  return last2;
}

function hostMatchesEntry(pageUrl, entryHost, entryUrl = '') {
  try {
    const u = new URL(pageUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const pHost = normalizeVaultHost(u.hostname);
    const eHost = normalizeVaultHost(entryHost);
    if (!pHost || !eHost) return false;
    // Prevent HTTPS -> HTTP downgrade autofill except for localhost or explicitly HTTP entries
    if (u.protocol === 'http:' && pHost !== 'localhost' && pHost !== '127.0.0.1' && !/^http:\/\//i.test(entryUrl || '')) {
      return false;
    }
    if (pHost === eHost) return true;
    const pIsIp = /^\d+\.\d+\.\d+\.\d+$/.test(pHost);
    const eIsIp = /^\d+\.\d+\.\d+\.\d+$/.test(eHost);
    if (pIsIp || eIsIp) return false;
    if (isPublicOrSharedSuffix(eHost) || isPublicOrSharedSuffix(pHost)) return false;
    const pParts = pHost.split('.').filter(Boolean);
    const eParts = eHost.split('.').filter(Boolean);
    if (pParts.length >= 2 && eParts.length >= 2) {
      const pReg = registrableDomain(pHost);
      const eReg = registrableDomain(eHost);
      if (pReg && eReg && pReg === eReg) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function loadPasswordVault() {
  if (passwordVaultLoaded) return passwordVault;
  if (passwordVaultLoadPromise) return await passwordVaultLoadPromise;
  passwordVaultLoadPromise = (async () => {
    let needsReEncrypt = false;
    try {
      if (!fs.existsSync(passwordsPath)) {
        passwordVault = [];
        passwordVaultCorruptOrLocked = false;
        passwordVaultLoaded = true;
        return passwordVault;
      }
      const raw = JSON.parse(fs.readFileSync(passwordsPath, 'utf8'));
      let jsonStr = '';
      if (raw && raw.encrypted === true) {
        if (typeof raw.data !== 'string' || !(await isSafeStorageAvailable())) {
          passwordVaultCorruptOrLocked = true;
          console.error('Encrypted password vault cannot be unlocked: OS safeStorage unavailable');
          return [];
        }
        const dec = await safeStorageDecrypt(Buffer.from(raw.data, 'base64'));
        jsonStr = dec.text;
        needsReEncrypt = dec.shouldReEncrypt;
      } else if (raw && typeof raw.data === 'string') {
        jsonStr = Buffer.from(raw.data, 'base64').toString('utf8');
      } else {
        passwordVault = [];
        passwordVaultCorruptOrLocked = false;
        passwordVaultLoaded = true;
        return passwordVault;
      }
      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed)) {
        passwordVault = [];
        passwordVaultCorruptOrLocked = true;
        return passwordVault;
      }
      passwordVault = parsed.filter(item =>
        item && typeof item === 'object' &&
        security.id(item.id) &&
        typeof item.host === 'string' && item.host.length > 0 &&
        typeof item.username === 'string' &&
        typeof item.password === 'string' && item.password.length > 0
      ).map(item => ({
        id: item.id,
        host: normalizeVaultHost(item.host),
        url: typeof item.url === 'string' && security.webURL(item.url) ? item.url : '',
        username: item.username.slice(0, 320),
        password: item.password.slice(0, 1024),
        note: typeof item.note === 'string' ? item.note.slice(0, 500) : '',
        updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now()
      }));
      passwordVaultCorruptOrLocked = false;
      passwordVaultLoaded = true;
      if (needsReEncrypt) {
        savePasswordVault().catch(() => {});
      }
    } catch (err) {
      console.error('Failed to load password vault (preserving file):', err);
      passwordVaultCorruptOrLocked = true;
      return [];
    } finally {
      passwordVaultLoadPromise = null;
    }
    return passwordVault;
  })();
  return await passwordVaultLoadPromise;
}

async function savePasswordVault() {
  if (passwordVaultCorruptOrLocked) {
    console.error('Refusing to overwrite locked/corrupt password vault');
    return false;
  }
  try {
    const json = JSON.stringify(passwordVault);
    let payload;
    if (await isSafeStorageAvailable()) {
      const enc = await safeStorageEncrypt(json);
      payload = { encrypted: true, data: enc.toString('base64') };
    } else {
      if (fs.existsSync(passwordsPath)) {
        try {
          const existing = JSON.parse(fs.readFileSync(passwordsPath, 'utf8'));
          if (existing && existing.encrypted === true) {
            console.error('Refusing plaintext downgrade of encrypted password vault');
            return false;
          }
        } catch {
          return false;
        }
      }
      payload = { encrypted: false, data: Buffer.from(json, 'utf8').toString('base64') };
    }
    saveSnapshot(passwordsPath, payload);
    return true;
  } catch (err) {
    console.error('Failed to save password vault:', err);
    return false;
  }
}

function isVaultUnlocked() {
  return Date.now() < vaultUnlockedUntil;
}

function serializeVaultForRenderer(vault) {
  const helloActive = cachedWinHelloAvailable === true || (cachedWinHelloAvailable === null && process.platform === 'win32');
  const locked = Boolean(passwordWinHelloEnabled && helloActive && !isVaultUnlocked());
  return vault.map(item => (locked ? { ...item, password: '', locked: true } : { ...item, locked: false }));
}

function isPasswordAlreadySaved({ host = '', url = '', username = '', password = '' } = {}) {
  if (!password) return false;
  if (!passwordVaultLoaded) loadPasswordVault().catch(() => {});
  const vault = passwordVault;
  const pageRef = (url && security.webURL(url)) ? url : (host ? `https://${normalizeVaultHost(host)}` : '');
  if (!pageRef) return false;
  const cleanUser = String(username || '').trim().toLowerCase();
  return vault.some(item => {
    if (item.password !== password) return false;
    if (!hostMatchesEntry(pageRef, item.host)) return false;
    const itemUser = String(item.username || '').trim().toLowerCase();
    return !cleanUser || !itemUser || itemUser === cleanUser;
  });
}

async function ensureVaultUnlocked(reason) {
  if (!passwordWinHelloEnabled) {
    return { ok: true, status: 'Bypassed', unlockedUntil: 0 };
  }
  const avail = await winHello.checkWindowsHelloAvailability();
  cachedWinHelloAvailable = avail.available;
  if (!avail.available) {
    if (avail.transientError === true) {
      return { ok: false, status: avail.status, unlockedUntil: 0 };
    }
    return { ok: true, status: avail.status, unavailable: true, unlockedUntil: 0 };
  }
  if (isVaultUnlocked()) {
    vaultUnlockedUntil = Date.now() + VAULT_UNLOCK_TTL_MS;
    return { ok: true, status: 'Verified', unlockedUntil: vaultUnlockedUntil };
  }
  const res = await winHello.verifyWindowsHello(reason);
  if (res.verified) {
    vaultUnlockedUntil = Date.now() + VAULT_UNLOCK_TTL_MS;
    return { ok: true, status: 'Verified', unlockedUntil: vaultUnlockedUntil };
  }
  return { ok: false, status: res.status || 'Canceled', unlockedUntil: 0 };
}

ipcMain.handle('get-win-hello-status', async () => {
  const avail = await winHello.checkWindowsHelloAvailability();
  cachedWinHelloAvailable = avail.available;
  return {
    available: avail.available,
    status: avail.status,
    enabled: passwordWinHelloEnabled,
    autofillProtected: passwordWinHelloAutofill,
    unlocked: isVaultUnlocked(),
    unlockedUntil: vaultUnlockedUntil
  };
});

ipcMain.handle('unlock-password-vault', async (_event, reason) => {
  const auth = await ensureVaultUnlocked(reason || 'Déverrouiller le coffre-fort Aero');
  if (!auth.ok) return { ok: false, status: auth.status };
  return {
    ok: true,
    status: auth.status,
    unavailable: Boolean(auth.unavailable),
    unlockedUntil: auth.unlockedUntil,
    list: serializeVaultForRenderer(await loadPasswordVault())
  };
});

ipcMain.handle('reveal-password', async (_event, { id: entryId, reason }) => {
  const vault = await loadPasswordVault();
  const entry = vault.find(item => item.id === entryId);
  if (!entry) return { ok: false, status: 'NotFound' };
  const auth = await ensureVaultUnlocked(reason || `Afficher le mot de passe pour ${entry.host}`);
  if (!auth.ok) return { ok: false, status: auth.status };
  return { ok: true, status: auth.status, password: entry.password, unlockedUntil: auth.unlockedUntil };
});

ipcMain.handle('lock-password-vault', () => {
  vaultUnlockedUntil = 0;
  return { ok: true };
});

ipcMain.handle('load-passwords', async () => {
  return serializeVaultForRenderer(await loadPasswordVault());
});

ipcMain.handle('save-password', async (_event, input) => {
  const vault = await loadPasswordVault();
  if (passwordVaultCorruptOrLocked) return { ok: false, error: 'vault-unavailable', list: [] };
  const host = normalizeVaultHost(input.host);
  const username = String(input.username || '').trim().slice(0, 320);
  const password = String(input.password || '').slice(0, 1024);
  const url = input.url && security.webURL(input.url) ? input.url : '';
  const note = String(input.note || '').slice(0, 500);
  const now = Date.now();

  let entry = null;
  if (input.id) {
    entry = vault.find(item => item.id === input.id) || null;
  }
  if (!entry) {
    entry = vault.find(item => item.host === host && item.username === username) || null;
  }
  if (entry) {
    entry.host = host;
    entry.url = url || entry.url;
    entry.username = username;
    entry.password = password;
    entry.note = note;
    entry.updatedAt = now;
  } else {
    entry = {
      id: 'pwd_' + Math.random().toString(36).slice(2, 10) + now.toString(36).slice(-4),
      host,
      url,
      username,
      password,
      note,
      updatedAt: now
    };
    vault.unshift(entry);
  }
  await savePasswordVault();
  return { entry: serializeVaultForRenderer([entry])[0], list: serializeVaultForRenderer(vault) };
});

ipcMain.handle('delete-password', async (_event, entryId) => {
  const vault = await loadPasswordVault();
  if (passwordVaultCorruptOrLocked) return { ok: false, error: 'vault-unavailable', list: [] };
  passwordVault = vault.filter(item => item.id !== entryId);
  await savePasswordVault();
  return { ok: true, list: serializeVaultForRenderer(passwordVault) };
});

ipcMain.handle('fill-guest-password', async (_event, { guestId, id: entryId }) => {
  const vault = await loadPasswordVault();
  const entry = vault.find(item => item.id === entryId);
  if (!entry) return { ok: false, reason: 'not-found' };
  const page = findGuest(guestId);
  if (!page) return { ok: false, reason: 'no-guest' };
  if (!hostMatchesEntry(page.getURL(), entry.host, entry.url)) {
    return { ok: false, reason: 'origin-mismatch' };
  }
  if (passwordWinHelloEnabled && passwordWinHelloAutofill) {
    const auth = await ensureVaultUnlocked(`Remplir le mot de passe pour ${entry.host}`);
    if (!auth.ok) return { ok: false, reason: 'win-hello-denied', status: auth.status };
  }
  if (page.isDestroyed() || !hostMatchesEntry(page.getURL(), entry.host, entry.url)) {
    return { ok: false, reason: 'origin-mismatch' };
  }
  try {
    const code = `(() => {
      const username = ${JSON.stringify(entry.username)};
      const password = ${JSON.stringify(entry.password)};
      const queryAllDeep = (root, selector, out = []) => {
        if (!root || typeof root.querySelectorAll !== 'function') return out;
        try {
          const list = root.querySelectorAll(selector);
          for (let i = 0; i < list.length; i++) out.push(list[i]);
        } catch {}
        try {
          const all = root.querySelectorAll('*');
          for (let i = 0; i < all.length; i++) {
            if (all[i].shadowRoot) queryAllDeep(all[i].shadowRoot, selector, out);
          }
        } catch {}
        return out;
      };
      const isVisible = el => {
        if (!el || el.disabled || el.readOnly) return false;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
      };
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      const fill = (el, val) => {
        if (!el || val === undefined || val === null) return false;
        if (setter) setter.call(el, val);
        else el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };
      const pwInputs = queryAllDeep(document, 'input[type="password"], input[data-aero-was-pwd="1"]').filter(isVisible);
      const pwEl = pwInputs[0] || null;
      const pickUserInput = (scope, refPw) => {
        const candidates = queryAllDeep(scope, 'input[type="email"], input[type="tel"], input[type="text"], input:not([type]), input[autocomplete*="username" i], input[autocomplete*="email" i]')
          .filter(el => isVisible(el) && el.type !== 'password' && el.dataset?.aeroWasPwd !== '1');
        return candidates.find(el => {
          const hint = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.autocomplete || '') + ' ' + (el.placeholder || '')).toLowerCase();
          return el.type === 'email' || /(user|email|mail|login|ident|account|compte|pseudo|phone|tel|handle)/.test(hint);
        }) || (refPw ? candidates.filter(el => (el.compareDocumentPosition(refPw) & Node.DOCUMENT_POSITION_FOLLOWING)).pop() : null) || (refPw ? candidates[0] : null);
      };
      let userFilled = false;
      if (username) {
        const scope = pwEl ? (pwEl.form || pwEl.closest?.('form, dialog, [role="dialog"], section, main') || document) : document;
        const preferred = pickUserInput(scope, pwEl);
        if (preferred) userFilled = fill(preferred, username);
      }
      const pwFilled = pwEl ? fill(pwEl, password) : false;
      return { username: userFilled, password: pwFilled };
    })()`;
    let filled = await page.executeJavaScriptInIsolatedWorld(1006, [{ code }]);
    if (!filled?.password && !filled?.username && page.mainFrame?.framesInSubtree) {
      let mainOrigin = '';
      try { mainOrigin = new URL(page.getURL()).origin; } catch {}
      for (const frame of page.mainFrame.framesInSubtree) {
        if (!frame || frame === page.mainFrame) continue;
        const fUrl = frame.url || '';
        if (!security.webURL(fUrl) || !hostMatchesEntry(fUrl, entry.host, entry.url)) continue;
        let sameOrigin = false;
        try { sameOrigin = Boolean(mainOrigin && new URL(fUrl).origin === mainOrigin); } catch {}
        try {
          let subRes = null;
          if (typeof frame.executeJavaScriptInIsolatedWorld === 'function') {
            subRes = await frame.executeJavaScriptInIsolatedWorld(1006, [{ code }]);
          } else if (sameOrigin) {
            subRes = await frame.executeJavaScript(code);
          } else {
            continue;
          }
          if (subRes?.password || subRes?.username) {
            filled = subRes;
            break;
          }
        } catch {}
      }
    }
    return { ok: Boolean(filled?.password || filled?.username), filled };
  } catch {
    return { ok: false, reason: 'exec-failed' };
  }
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

ipcMain.handle('capture-rect', async (event, rect) => {
  const win = resolveSenderWindow(event);
  if (!win) return null;
  try {
    const image = await win.webContents.capturePage({
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    });
    if (!image || image.isEmpty()) return null;
    clipboard.writeImage(image);
    // Keep full-res in clipboard; downscale Easel preview only if needed to fit the 2 MB storage limit
    let preview = image;
    const size = image.getSize();
    if (size.width > 1200) {
      preview = image.resize({ width: 1200, quality: 'good' });
    }
    let dataUrl = preview.toDataURL();
    if (dataUrl.length > 1800000 && preview.getSize().width > 800) {
      preview = image.resize({ width: 800, quality: 'good' });
      dataUrl = preview.toDataURL();
    }
    return dataUrl;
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

ipcMain.on('request-guest-top-color', (_event, payload) => {
  if (!splitModeActive) return;
  const id = typeof payload === 'object' ? payload?.id : payload;
  const force = typeof payload === 'object' ? payload?.force !== false : true;
  const page = findGuest(id);
  if (page && typeof page._aeroTriggerTopColor === 'function') {
    page._aeroTriggerTopColor({ immediate: true, trailing: false, force });
  }
});

const recentPreconnects = new Map();
function searchEngineOriginFor(engine) {
  if (engine === 'duckduckgo') return 'https://duckduckgo.com';
  if (engine === 'bing') return 'https://www.bing.com';
  if (engine === 'qwant') return 'https://www.qwant.com';
  return 'https://www.google.com';
}
function preconnectOrigin(ses, rawUrl) {
  if (!ses || typeof ses.preconnect !== 'function' || !security.webURL(rawUrl)) return;
  let origin = '';
  try { origin = new URL(rawUrl).origin; } catch { return; }
  if (!origin) return;
  const key = `${ses.storagePath || 'default'}|${origin}`;
  const now = Date.now();
  const prev = recentPreconnects.get(key) || 0;
  if (now - prev < 15000) return;
  if (recentPreconnects.size >= 128) {
    const oldest = recentPreconnects.keys().next().value;
    if (oldest !== undefined) recentPreconnects.delete(oldest);
  }
  recentPreconnects.set(key, now);
  try { ses.preconnect({ url: origin, numSockets: 2 }); } catch {}
}
ipcMain.on('preconnect-url', (_event, payload) => {
  if (!payload || !security.webURL(payload.url)) return;
  try {
    const ses = payload.partition ? session.fromPartition(payload.partition) : session.defaultSession;
    preconnectOrigin(ses, payload.url);
  } catch {}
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

const PIP_EXIT_CODE = `(() => {
  try { if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {}); } catch {}
  document.getElementById('aero-pip-style')?.remove();
  document.documentElement.classList.remove('aero-pip-mode');
  document.querySelectorAll('[data-aero-pip-video],[data-aero-pip-ancestor]').forEach(el => {
    el.removeAttribute('data-aero-pip-video');
    el.removeAttribute('data-aero-pip-ancestor');
  });
  window.dispatchEvent(new Event('resize'));
  return true;
})()`;

const PIP_ENTER_CODE = `(() => {
  try { if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {}); } catch {}
  const queryAllDeep = (root, selector, out = []) => {
    if (!root || typeof root.querySelectorAll !== 'function') return out;
    try {
      const list = root.querySelectorAll(selector);
      for (let i = 0; i < list.length; i++) out.push(list[i]);
    } catch {}
    try {
      const all = root.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        if (all[i].shadowRoot) queryAllDeep(all[i].shadowRoot, selector, out);
      }
    } catch {}
    return out;
  };
  const isRealVisibleVideo = v => {
    if (!v || v.readyState < 1) return false;
    if ((v.videoWidth || 0) < 64 || (v.videoHeight || 0) < 48) return false;
    const r = v.getBoundingClientRect();
    if (r.width < 60 || r.height < 40) return false;
    const cs = getComputedStyle(v);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
  };
  const realVideos = queryAllDeep(document, 'video').filter(isRealVisibleVideo);
  if (!realVideos.length) return false;
  const playing = realVideos.filter(v => !v.paused && !v.ended && v.readyState >= 2);
  const ranked = (playing.length ? playing : realVideos).sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return (rb.width * rb.height) - (ra.width * ra.height);
  });
  const target = ranked[0];
  if (!target) return false;

  document.querySelectorAll('[data-aero-pip-video],[data-aero-pip-ancestor]').forEach(el => {
    el.removeAttribute('data-aero-pip-video');
    el.removeAttribute('data-aero-pip-ancestor');
  });
  target.setAttribute('data-aero-pip-video', '1');
  let cur = target.parentElement;
  while (cur && cur !== document.documentElement) {
    cur.setAttribute('data-aero-pip-ancestor', '1');
    cur = cur.parentElement;
  }
  let styleEl = document.getElementById('aero-pip-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'aero-pip-style';
    styleEl.textContent = [
      'html.aero-pip-mode, html.aero-pip-mode body { margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; overflow: hidden !important; background: #000 !important; }',
      'html.aero-pip-mode body * { visibility: hidden !important; }',
      'html.aero-pip-mode [data-aero-pip-ancestor="1"] { visibility: hidden !important; transform: none !important; filter: none !important; perspective: none !important; contain: none !important; overflow: visible !important; background: transparent !important; clip-path: none !important; mask: none !important; }',
      'html.aero-pip-mode [data-aero-pip-video="1"] { position: fixed !important; inset: 0 !important; left: 0 !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; object-fit: contain !important; background: #000 !important; z-index: 2147483647 !important; visibility: visible !important; opacity: 1 !important; transform: none !important; pointer-events: auto !important; }'
    ].join('\\n');
    (document.head || document.documentElement).appendChild(styleEl);
  }
  document.documentElement.classList.add('aero-pip-mode');
  const aspect = (target.videoWidth > 0 && target.videoHeight > 0) ? (target.videoWidth / target.videoHeight) : (16 / 9);
  return { ok: true, aspect };
})()`;

function isPipPageUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  const a = rawUrl.split(/[?#]/)[0];
  const b = pipHTMLUrl.split(/[?#]/)[0];
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function detachPipGuestListener() {
  if (pipDestroyingGuest && pipDestroyingListener) {
    try {
      if (!pipDestroyingGuest.isDestroyed()) {
        pipDestroyingGuest.removeListener('destroyed', pipDestroyingListener);
      }
    } catch {}
  }
  pipDestroyingGuest = null;
  pipDestroyingListener = null;
}

async function exitGuestPipCss(guestId) {
  const page = findGuest(guestId);
  if (!page) return;
  await page.executeJavaScriptInIsolatedWorld(1002, [{ code: PIP_EXIT_CODE }], true).catch(() => {});
  if (page.mainFrame?.framesInSubtree) {
    for (const frame of page.mainFrame.framesInSubtree) {
      if (!frame || frame === page.mainFrame || !security.webURL(frame.url || '')) continue;
      await frame.executeJavaScript(PIP_EXIT_CODE).catch(() => {});
    }
  }
}

function closePipWindow({ notifyRenderer = false, clearGuestCss = false } = {}) {
  const win = pipWindow;
  if (win && !win.isDestroyed()) {
    try {
      const b = win.getBounds();
      if (b && b.width >= 200 && b.height >= 100) {
        pipLastBounds = { x: b.x, y: b.y, width: b.width };
      }
    } catch {}
  }
  detachPipGuestListener();
  const prevGuestId = activePipGuestId;
  activePipGuestId = null;
  pipWindow = null;
  if (win && !win.isDestroyed()) {
    try { win.destroy(); } catch {}
  }
  if (clearGuestCss && prevGuestId) {
    exitGuestPipCss(prevGuestId).catch(() => {});
  }
  const prevOwner = pipOwnerWindow;
  pipOwnerWindow = null;
  if (notifyRenderer) {
    const targetWin = (prevOwner && !prevOwner.isDestroyed()) ? prevOwner : mainWindow;
    if (targetWin && !targetWin.isDestroyed()) {
      targetWin.webContents.send('pip-event', { type: 'closed', guestId: prevGuestId });
    }
  }
}

async function openOrUpdatePipWindow(guestId, aspect, meta = {}, ownerWin = null) {
  const safeAspect = Math.max(0.45, Math.min(2.6, Number(aspect) || (16 / 9)));
  const w = Math.max(260, Math.min(720, Math.round(pipLastBounds?.width || 400)));
  const h = Math.max(140, Math.round(w / safeAspect));
  const resolvedOwner = (ownerWin && !ownerWin.isDestroyed()) ? ownerWin : ((mainWindow && !mainWindow.isDestroyed()) ? mainWindow : null);
  pipOwnerWindow = resolvedOwner;

  const refBounds = resolvedOwner
    ? resolvedOwner.getBounds()
    : screen.getPrimaryDisplay().workArea;
  const display = screen.getDisplayMatching(refBounds) || screen.getPrimaryDisplay();
  const area = display.workArea;
  let x = area.x + area.width - w - 21;
  let y = area.y + area.height - h - 21;
  if (pipLastBounds && Number.isFinite(pipLastBounds.x) && Number.isFinite(pipLastBounds.y)) {
    const savedDisplay = screen.getDisplayNearestPoint({ x: pipLastBounds.x, y: pipLastBounds.y });
    const sArea = savedDisplay ? savedDisplay.workArea : area;
    x = Math.max(sArea.x + 8, Math.min(sArea.x + sArea.width - w - 8, Math.round(pipLastBounds.x)));
    y = Math.max(sArea.y + 8, Math.min(sArea.y + sArea.height - h - 8, Math.round(pipLastBounds.y)));
  }

  activePipGuestId = guestId;
  detachPipGuestListener();
  const guest = findGuest(guestId);
  if (guest) {
    const onGuestDestroyed = () => {
      if (activePipGuestId === guestId) {
        closePipWindow({ notifyRenderer: true, clearGuestCss: false });
      }
    };
    pipDestroyingGuest = guest;
    pipDestroyingListener = onGuestDestroyed;
    guest.once('destroyed', onGuestDestroyed);
  }

  if (!pipWindow || pipWindow.isDestroyed()) {
    pipWindow = new BrowserWindow({
      x,
      y,
      width: w,
      height: h,
      minWidth: 240,
      minHeight: 135,
      maxWidth: 960,
      maxHeight: 960,
      frame: false,
      resizable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: true,
      roundedCorners: true,
      backgroundColor: '#000000',
      show: false,
      icon: appIconPath,
      title: 'Aero Picture-in-Picture',
      webPreferences: {
        preload: path.join(__dirname, 'src', 'pip-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        partition: 'aero-pip-ui'
      }
    });
    const curWin = pipWindow;
    curWin.setAlwaysOnTop(true, 'screen-saver');
    curWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    curWin.setAspectRatio(safeAspect);
    curWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    curWin.webContents.on('will-navigate', (ev, url) => {
      if (!isPipPageUrl(url)) ev.preventDefault();
    });
    curWin.webContents.session.setDisplayMediaRequestHandler((req, cb) => {
      try {
        if (!pipWindow || pipWindow.isDestroyed() || !isPipPageUrl(req?.frame?.url || '')) {
          cb({});
          return;
        }
        const target = activePipGuestId ? findGuest(activePipGuestId) : null;
        if (target && !target.isDestroyed() && target.mainFrame) {
          cb({ video: target.mainFrame });
          return;
        }
      } catch {}
      cb({});
    });
    const saveBounds = () => {
      if (!curWin || curWin.isDestroyed()) return;
      try {
        const b = curWin.getBounds();
        if (b && b.width >= 200 && b.height >= 100) {
          pipLastBounds = { x: b.x, y: b.y, width: b.width };
        }
      } catch {}
    };
    curWin.on('moved', saveBounds);
    curWin.on('resized', saveBounds);
    curWin.on('closed', () => {
      if (pipWindow === curWin) pipWindow = null;
      if (activePipGuestId !== null) {
        const prev = activePipGuestId;
        detachPipGuestListener();
        activePipGuestId = null;
        exitGuestPipCss(prev).catch(() => {});
        const targetWin = (pipOwnerWindow && !pipOwnerWindow.isDestroyed()) ? pipOwnerWindow : mainWindow;
        pipOwnerWindow = null;
        if (targetWin && !targetWin.isDestroyed()) {
          targetWin.webContents.send('pip-event', { type: 'closed', guestId: prev });
        }
      }
    });
    await curWin.loadFile(pipHTMLPath);
  } else {
    pipWindow.setAspectRatio(safeAspect);
    pipWindow.setAlwaysOnTop(true, 'screen-saver');
    pipWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  if (pipWindow && !pipWindow.isDestroyed()) {
    pipWindow.webContents.send('pip-attach', {
      guestId,
      title: typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : 'Picture-in-Picture',
      playing: meta.playing !== false,
      muted: Boolean(meta.muted),
      aspect: safeAspect
    });
    pipWindow.showInactive();
  }
}

ipcMain.handle('toggle-pip', async (event, { id, enable, title, playing, muted }) => {
  const ownerWin = resolveSenderWindow(event);
  const page = findGuest(id);
  if (!page) {
    if (!enable && activePipGuestId === id) closePipWindow({ notifyRenderer: false, clearGuestCss: false });
    return false;
  }
  try {
    if (!enable) {
      await exitGuestPipCss(id);
      if (activePipGuestId === id) closePipWindow({ notifyRenderer: false, clearGuestCss: false });
      return true;
    }
    const mainRes = await page.executeJavaScriptInIsolatedWorld(1002, [{ code: PIP_ENTER_CODE }], true).catch(() => false);
    if (mainRes && mainRes.ok) {
      await openOrUpdatePipWindow(id, mainRes.aspect, { title, playing, muted }, ownerWin);
      if (ownerWin && !ownerWin.isDestroyed()) {
        ownerWin.webContents.send('pip-event', { type: 'aspect', aspect: mainRes.aspect });
      }
      return true;
    }
    if (page.mainFrame?.framesInSubtree) {
      for (const frame of page.mainFrame.framesInSubtree) {
        if (!frame || frame === page.mainFrame || !security.webURL(frame.url || '')) continue;
        const subRes = await frame.executeJavaScript(PIP_ENTER_CODE).catch(() => false);
        if (!subRes || !subRes.ok) continue;
        const isolateIframeCode = `(() => {
          const targetUrl = ${JSON.stringify(frame.url)};
          let targetOriginPath = '';
          try { const u = new URL(targetUrl); targetOriginPath = u.origin + u.pathname; } catch {}
          const iframes = [...document.querySelectorAll('iframe')].filter(el => {
            const r = el.getBoundingClientRect();
            if (r.width < 60 || r.height < 40) return false;
            const cs = getComputedStyle(el);
            return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
          });
          const match = iframes.find(el => {
            try {
              const resolved = new URL(el.getAttribute('src') || el.src || '', document.baseURI);
              if (resolved.href === targetUrl) return true;
              return targetOriginPath && (resolved.origin + resolved.pathname) === targetOriginPath;
            } catch { return false; }
          });
          if (!match) return false;
          document.querySelectorAll('[data-aero-pip-video],[data-aero-pip-ancestor]').forEach(el => {
            el.removeAttribute('data-aero-pip-video');
            el.removeAttribute('data-aero-pip-ancestor');
          });
          match.setAttribute('data-aero-pip-video', '1');
          let cur = match.parentElement;
          while (cur && cur !== document.documentElement) {
            cur.setAttribute('data-aero-pip-ancestor', '1');
            cur = cur.parentElement;
          }
          let styleEl = document.getElementById('aero-pip-style');
          if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'aero-pip-style';
            styleEl.textContent = [
              'html.aero-pip-mode, html.aero-pip-mode body { margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; overflow: hidden !important; background: #000 !important; }',
              'html.aero-pip-mode body * { visibility: hidden !important; }',
              'html.aero-pip-mode [data-aero-pip-ancestor="1"] { visibility: hidden !important; transform: none !important; filter: none !important; perspective: none !important; contain: none !important; overflow: visible !important; background: transparent !important; clip-path: none !important; mask: none !important; }',
              'html.aero-pip-mode [data-aero-pip-video="1"] { position: fixed !important; inset: 0 !important; left: 0 !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; border: none !important; background: #000 !important; z-index: 2147483647 !important; visibility: visible !important; opacity: 1 !important; transform: none !important; pointer-events: auto !important; }'
            ].join('\\n');
            (document.head || document.documentElement).appendChild(styleEl);
          }
          document.documentElement.classList.add('aero-pip-mode');
          return true;
        })()`;
        const hostOk = await page.executeJavaScriptInIsolatedWorld(1002, [{ code: isolateIframeCode }], true).catch(() => false);
        if (hostOk) {
          await openOrUpdatePipWindow(id, subRes.aspect, { title, playing, muted }, ownerWin);
          if (ownerWin && !ownerWin.isDestroyed()) {
            ownerWin.webContents.send('pip-event', { type: 'aspect', aspect: subRes.aspect });
          }
          return true;
        }
        await frame.executeJavaScript(PIP_EXIT_CODE).catch(() => {});
      }
    }
    return false;
  } catch {
    return false;
  }
});

ipcMain.on('sync-pip-meta', (_event, data) => {
  if (pipWindow && !pipWindow.isDestroyed()) {
    pipWindow.webContents.send('pip-meta', data);
  }
});

nativeIPC.on('pip-action', (event, action) => {
  if (!pipWindow || pipWindow.isDestroyed()) return;
  if (event.sender !== pipWindow.webContents || event.senderFrame !== pipWindow.webContents.mainFrame) return;
  if (!['toggle-play', 'prev', 'next', 'mute', 'return', 'close'].includes(action)) return;
  if (action === 'close') {
    closePipWindow({ notifyRenderer: true, clearGuestCss: true });
    return;
  }
  if (action === 'return') {
    const gid = activePipGuestId;
    const targetWin = (pipOwnerWindow && !pipOwnerWindow.isDestroyed()) ? pipOwnerWindow : mainWindow;
    closePipWindow({ notifyRenderer: false, clearGuestCss: true });
    if (targetWin && !targetWin.isDestroyed()) {
      if (targetWin.isMinimized()) targetWin.restore();
      targetWin.show();
      targetWin.focus();
      targetWin.webContents.send('pip-event', { type: 'return', guestId: gid });
    }
    return;
  }
  const targetWin = (pipOwnerWindow && !pipOwnerWindow.isDestroyed()) ? pipOwnerWindow : mainWindow;
  if (targetWin && !targetWin.isDestroyed()) {
    targetWin.webContents.send('pip-event', { type: action });
  }
});

ipcMain.handle('get-media-state', async (_event, id) => {
  const page = findGuest(id);
  if (!page) return null;
  const code = `(() => {
    const queryAllDeep = (root, selector, out = []) => {
      if (!root || typeof root.querySelectorAll !== 'function') return out;
      try {
        const list = root.querySelectorAll(selector);
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      } catch {}
      try {
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
          if (all[i].shadowRoot) queryAllDeep(all[i].shadowRoot, selector, out);
        }
      } catch {}
      return out;
    };
    const videos = queryAllDeep(document, 'video');
    const audios = queryAllDeep(document, 'audio');
    const all = [...videos, ...audios];
    const playing = all.filter(el => !el.paused && !el.ended && el.readyState >= 1);
    const rankedVideos = [...videos].sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });
    const el = playing.find(e => e.tagName === 'VIDEO') || playing[0] || rankedVideos.find(v => v.readyState >= 1 || v.currentSrc) || audios.find(a => a.readyState >= 1 || a.currentSrc) || rankedVideos[0] || audios[0] || null;
    const ms = navigator.mediaSession?.metadata || null;
    const cleanTitle = raw => String(raw || '').replace(/^\\(\\d+\\)\\s+/, '').replace(/\\s+[-–—|]\\s*(YouTube|Spotify|SoundCloud|Twitch|Deezer|Apple Music)$/i, '').trim();
    const ytTitle = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, h1.ytd-watch-metadata')?.textContent?.trim() || '';
    const ytArtist = document.querySelector('#owner ytd-channel-name a, ytd-video-owner-renderer #channel-name a')?.textContent?.trim() || '';
    const title = (ms?.title || '').trim() || ytTitle || cleanTitle(document.title);
    const artist = (ms?.artist || '').trim() || ytArtist || location.hostname.replace(/^www\\./i, '');
    let artwork = '';
    if (ms?.artwork && ms.artwork.length) {
      const sortedArt = [...ms.artwork].sort((a, b) => {
        const sa = parseInt((a.sizes || '0').split('x')[0], 10) || 0;
        const sb = parseInt((b.sizes || '0').split('x')[0], 10) || 0;
        return sb - sa;
      });
      const pick = sortedArt.find(a => a?.src && (/^https?:\\/\\//i.test(a.src) || /^data:image\\//i.test(a.src)));
      if (pick) artwork = pick.src;
    }
    if (!artwork && /youtube\\.com$/i.test(location.hostname.replace(/^www\\./i, ''))) {
      try {
        const vid = new URL(location.href).searchParams.get('v');
        if (vid && /^[a-zA-Z0-9_-]{8,16}$/.test(vid)) artwork = 'https://i.ytimg.com/vi/' + vid + '/mqdefault.jpg';
      } catch {}
    }
    const isRealVisibleVideo = v => {
      if (!v || v.readyState < 1) return false;
      if ((v.videoWidth || 0) < 64 || (v.videoHeight || 0) < 48) return false;
      const r = v.getBoundingClientRect();
      if (r.width < 60 || r.height < 40) return false;
      const cs = getComputedStyle(v);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
    };
    const duration = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const currentTime = el && Number.isFinite(el.currentTime) && el.currentTime >= 0 ? el.currentTime : 0;
    return {
      hasMedia: Boolean(el),
      hasVideo: Boolean(videos.some(isRealVisibleVideo)),
      playing: Boolean(el && !el.paused && !el.ended),
      paused: Boolean(!el || el.paused || el.ended),
      muted: Boolean(el && el.muted),
      currentTime,
      duration,
      title,
      artist,
      artwork,
      isPip: document.documentElement.classList.contains('aero-pip-mode')
    };
  })()`;
  try {
    const res = await page.executeJavaScriptInIsolatedWorld(1002, [{ code }]);
    if (!res || typeof res !== 'object') return null;
    let artwork = security.faviconURL(res.artwork) ? res.artwork : '';
    if (artwork && /^https?:\/\//i.test(artwork)) {
      let resolvedArt = null;
      try {
        if (typeof attachPageEvents.fetchImageInSession === 'function') {
          resolvedArt = await attachPageEvents.fetchImageInSession(page.session, artwork, page.getURL());
        }
      } catch {}
      artwork = (resolvedArt && /^data:image\//i.test(resolvedArt)) ? resolvedArt : '';
    }
    return {
      hasMedia: Boolean(res.hasMedia),
      hasVideo: Boolean(res.hasVideo),
      playing: Boolean(res.playing),
      paused: Boolean(res.paused),
      muted: Boolean(res.muted),
      currentTime: Number.isFinite(res.currentTime) ? res.currentTime : 0,
      duration: Number.isFinite(res.duration) ? res.duration : 0,
      title: typeof res.title === 'string' ? res.title.slice(0, 240) : '',
      artist: typeof res.artist === 'string' ? res.artist.slice(0, 120) : '',
      artwork,
      isPip: Boolean(res.isPip)
    };
  } catch {
    return null;
  }
});

ipcMain.handle('media-control', async (_event, { id, action, value }) => {
  const page = findGuest(id);
  if (!page) return { ok: false };
  const safeVal = Number.isFinite(value) ? value : 0;
  const code = `(() => {
    const action = ${JSON.stringify(action)};
    const value = ${JSON.stringify(safeVal)};
    const queryAllDeep = (root, selector, out = []) => {
      if (!root || typeof root.querySelectorAll !== 'function') return out;
      try {
        const list = root.querySelectorAll(selector);
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      } catch {}
      try {
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
          if (all[i].shadowRoot) queryAllDeep(all[i].shadowRoot, selector, out);
        }
      } catch {}
      return out;
    };
    const isClickable = el => {
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const tryClick = selectors => {
      for (const sel of selectors) {
        const el = queryAllDeep(document, sel).find(isClickable);
        if (el) { el.click(); return true; }
      }
      return false;
    };
    const videos = queryAllDeep(document, 'video');
    const audios = queryAllDeep(document, 'audio');
    const all = [...videos, ...audios];
    const playing = all.filter(el => !el.paused && !el.ended);
    const rankedVideos = [...videos].sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });
    const el = playing[0] || rankedVideos.find(v => v.readyState >= 1 || v.currentSrc) || audios.find(a => a.readyState >= 1 || a.currentSrc) || rankedVideos[0] || audios[0] || null;
    if (action === 'toggle-play') {
      if (!el) return { ok: false };
      if (el.paused || el.ended) {
        el.play().catch(() => {});
        return { ok: true, playing: true };
      }
      el.pause();
      return { ok: true, playing: false };
    }
    if (action === 'prev') {
      if (tryClick(['.ytp-prev-button', '[data-testid="control-button-skip-back"]', '.skipControl__previous', 'button[aria-label*="Previous" i]', 'button[aria-label*="Précédent" i]'])) {
        return { ok: true };
      }
      if (el && Number.isFinite(el.currentTime)) {
        el.currentTime = Math.max(0, el.currentTime - 10);
        return { ok: true };
      }
      return { ok: false };
    }
    if (action === 'next') {
      if (tryClick(['.ytp-next-button', '[data-testid="control-button-skip-forward"]', '.skipControl__next', 'button[aria-label*="Next" i]', 'button[aria-label*="Suivant" i]'])) {
        return { ok: true };
      }
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.min(el.duration, el.currentTime + 10);
        return { ok: true };
      }
      return { ok: false };
    }
    if (action === 'seek') {
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.max(0, Math.min(el.duration, value * el.duration));
        return { ok: true };
      }
      return { ok: false };
    }
    return { ok: false };
  })()`;
  try {
    const res = await page.executeJavaScriptInIsolatedWorld(1002, [{ code }], true);
    if (res?.ok) return res;
    if (page.mainFrame?.framesInSubtree) {
      for (const frame of page.mainFrame.framesInSubtree) {
        if (!frame || frame === page.mainFrame || !security.webURL(frame.url || '')) continue;
        const subRes = await frame.executeJavaScript(code, true).catch(() => null);
        if (subRes?.ok) return subRes;
      }
    }
    return res || { ok: false };
  } catch {
    return { ok: false };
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

// 5-Second Preview lightweight HTML metadata extractor (with SSRF guard)
const isBlockedPrivateIpOrHost = security.isBlockedPrivateIpOrHost;

async function isPublicPreviewTarget(urlStr) {
  let parsed;
  try { parsed = new URL(urlStr); } catch { return false; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname;
  if (isBlockedPrivateIpOrHost(host)) return false;
  if (net.isIP(host.replace(/^\[|\]$/g, ''))) return true;
  try {
    const addrs = await dns.promises.lookup(host, { all: true });
    if (!addrs.length) return false;
    return addrs.every(a => !isBlockedPrivateIpOrHost(a.address));
  } catch {
    return false;
  }
}

ipcMain.handle('preview-url', async (_event, targetUrl) => {
  if (!(await isPublicPreviewTarget(targetUrl))) {
    return { title: 'Aperçu bloqué', summary: 'Les adresses locales ou privées ne sont pas autorisées.' };
  }
  return new Promise(resolve => {
    let settled = false;
    const done = payload => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };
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
              done({ title: parsed.hostname, summary: `Redirige vers ${redir}` });
              return;
            }
          } catch {}
        }
        if (res.statusCode !== 200) {
          res.resume();
          done({ title: parsed.hostname, summary: `Page disponible (${res.statusCode})` });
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
          done({
            title: titleMatch ? decode(titleMatch[1].replace(/<[^>]+>/g, '')).slice(0, 140) : parsed.hostname,
            summary: (descMatch ? decode(descMatch[1]) : pMatch.join(' ')).slice(0, 360) || 'Aucun résumé disponible sur cette page.'
          });
        };
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', () => done({ title: 'Aperçu indisponible', summary: 'Impossible de joindre ce lien pour le moment.' }));
      });
      req.on('error', () => done({ title: 'Aperçu indisponible', summary: 'Impossible de joindre ce lien pour le moment.' }));
      req.on('timeout', () => { req.destroy(); done({ title: 'Aperçu expiré', summary: 'Le serveur met trop de temps à répondre.' }); });
    } catch {
      done({ title: 'Aperçu', summary: 'Adresse non prise en charge.' });
    }
  });
});

// Multi-provider Aero IA handlers (encrypted API key stored via safeStorage)
ipcMain.handle('get-ai-status', async () => await getAiStatusPayload());

ipcMain.handle('save-ai-key', async (_event, { apiKey }) => {
  const cleanKey = String(apiKey || '').trim();
  const saved = await writeStoredAiKey(cleanKey);
  if (saved) {
    aiConfig.apiKey = cleanKey;
    aiKeyHydrated = true;
  }
  return { ok: saved, ...(await getAiStatusPayload()) };
});

ipcMain.handle('test-ai-connection', async (_event, overrides) => {
  await ensureAiKeyHydrated();
  const sameProvider = !overrides?.provider || overrides.provider === aiConfig.provider;
  const sameEndpoint = typeof overrides?.endpoint !== 'string' ||
    overrides.endpoint.trim() === String(aiConfig.endpoint || '').trim();
  const explicitKey = (typeof overrides?.apiKey === 'string' && overrides.apiKey.trim())
    ? overrides.apiKey.trim()
    : '';
  const merged = {
    provider: overrides?.provider || aiConfig.provider,
    endpoint: typeof overrides?.endpoint === 'string' ? overrides.endpoint : aiConfig.endpoint,
    model: typeof overrides?.model === 'string' ? overrides.model : aiConfig.model,
    apiKey: explicitKey || ((sameProvider && sameEndpoint) ? aiConfig.apiKey : '')
  };
  return await aiService.testConnection(merged);
});

ipcMain.handle('ask-ai', async (_event, payload) => {
  await ensureAiKeyHydrated();
  return await aiService.chat(aiConfig, payload);
});

ipcMain.handle('ai-tidy-tabs', async (_event, { tabs }) => {
  await ensureAiKeyHydrated();
  const resolved = aiService.resolveConfig(aiConfig);
  if (!resolved.configured) return { offline: true };
  const tabLines = tabs.map(t => `- id="${t.id}" | domaine="${t.host}" | titre="${t.title}"`).join('\n');
  const res = await aiService.chat(aiConfig, {
    mode: 'tidy-tabs',
    prompt: 'Regroupe ces onglets par thème et renvoie uniquement le JSON demandé.',
    context: tabLines,
    maxTokens: 700
  });
  if (!res?.ok || !res.answer) return { offline: true, error: res?.error };
  try {
    const cleaned = res.answer.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const json = JSON.parse(cleaned);
    const validIds = new Set(tabs.map(t => t.id));
    const seen = new Set();
    const order = [];
    const categories = [];
    if (Array.isArray(json?.groups)) {
      for (const g of json.groups) {
        if (!g || !Array.isArray(g.tabIds)) continue;
        const cat = typeof g.category === 'string' && g.category.trim() ? g.category.trim().slice(0, 32) : 'Web';
        const picked = [];
        for (const tid of g.tabIds) {
          if (typeof tid === 'string' && validIds.has(tid) && !seen.has(tid)) {
            seen.add(tid);
            order.push(tid);
            picked.push(tid);
          }
        }
        if (picked.length) categories.push(cat);
      }
    }
    if (!order.length) return { offline: true };
    for (const t of tabs) {
      if (!seen.has(t.id)) order.push(t.id);
    }
    return { ok: true, order, categories };
  } catch {
    return { offline: true };
  }
});

// Chrome Extensions Support
const extStore = () => session.defaultSession.extensions || session.defaultSession;

function pickExtensionIconRelPath(manifest) {
  if (!manifest || typeof manifest !== 'object') return null;
  const pickFromMap = map => {
    if (!map || typeof map !== 'object') return null;
    const entries = Object.entries(map)
      .filter(([, p]) => typeof p === 'string' && p.trim())
      .map(([k, p]) => ({ size: parseInt(k, 10) || 0, rel: p.trim() }));
    if (!entries.length) return null;
    entries.sort((a, b) => {
      const score = sz => {
        if (sz === 32 || sz === 48 || sz === 64) return 100 - Math.abs(sz - 48);
        if (sz > 64) return 50 - Math.min(sz, 512) / 20;
        return sz;
      };
      return score(b.size) - score(a.size);
    });
    return entries[0].rel;
  };
  const fromIcons = pickFromMap(manifest.icons);
  if (fromIcons) return fromIcons;
  const actionIcon = manifest.action?.default_icon ?? manifest.browser_action?.default_icon;
  if (typeof actionIcon === 'string' && actionIcon.trim()) return actionIcon.trim();
  return pickFromMap(actionIcon);
}

function readExtensionIconDataUrl(extPath) {
  if (!extPath || typeof extPath !== 'string') return null;
  try {
    const manifestPath = path.join(extPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return null;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const rel = pickExtensionIconRelPath(manifest);
    if (!rel) return null;
    const baseResolved = path.resolve(extPath);
    const fullResolved = path.resolve(baseResolved, rel.replace(/^[/\\]+/, ''));
    const relCheck = path.relative(baseResolved, fullResolved);
    if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) return null;
    if (!fs.existsSync(fullResolved)) return null;
    const buf = fs.readFileSync(fullResolved);
    if (!buf.length || buf.length > 262144) return null;
    const lower = fullResolved.toLowerCase();
    if (lower.endsWith('.svg')) {
      const dataUrl = `data:image/svg+xml;base64,${buf.toString('base64')}`;
      return security.faviconURL(dataUrl) ? dataUrl : null;
    }
    if (nativeImage && typeof nativeImage.createFromBuffer === 'function') {
      const img = nativeImage.createFromBuffer(buf);
      if (!img.isEmpty()) {
        const sz = img.getSize();
        const out = (sz.width > 64 || sz.height > 64)
          ? img.resize({ width: 32, height: 32, quality: 'good' })
          : img;
        const dataUrl = out.toDataURL();
        return security.faviconURL(dataUrl) ? dataUrl : null;
      }
    }
    if (lower.endsWith('.png') && buf.length <= 65536) {
      const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
      return security.faviconURL(dataUrl) ? dataUrl : null;
    }
    return null;
  } catch {
    return null;
  }
}

ipcMain.handle('resolve-site-favicon', async (_event, targetUrl) => {
  try {
    if (!security.webURL(targetUrl)) return null;
    if (security.isBlockedPrivateIpOrHost(new URL(targetUrl).hostname)) return null;
    if (typeof attachPageEvents.resolveFaviconForUrl !== 'function') return null;
    return await attachPageEvents.resolveFaviconForUrl(session.defaultSession, targetUrl);
  } catch {
    return null;
  }
});

const extensionMetaCache = new Map();

function getExtensionMeta(ext) {
  const cacheKey = `${ext?.id || ''}|${ext?.path || ''}`;
  const cached = extensionMetaCache.get(cacheKey);
  if (cached) return cached;
  let popupPath = '';
  let optionsPath = '';
  const matchSet = new Set();
  const addMatch = p => {
    if (typeof p === 'string') {
      const trimmed = p.trim();
      if (trimmed && matchSet.size < 64 && (trimmed === '<all_urls>' || trimmed.includes('://'))) {
        matchSet.add(trimmed);
      }
    }
  };
  try {
    const manifestPath = path.join(ext.path, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const rawPopup = m.action?.default_popup || m.browser_action?.default_popup || '';
      if (typeof rawPopup === 'string' && rawPopup.trim()) popupPath = rawPopup.trim();
      const rawOpt = m.options_ui?.page || m.options_page || '';
      if (typeof rawOpt === 'string' && rawOpt.trim()) optionsPath = rawOpt.trim();
      if (Array.isArray(m.content_scripts)) {
        for (const cs of m.content_scripts) {
          if (Array.isArray(cs?.matches)) cs.matches.forEach(addMatch);
        }
      }
      if (Array.isArray(m.host_permissions)) m.host_permissions.forEach(addMatch);
      if (Array.isArray(m.optional_host_permissions)) m.optional_host_permissions.forEach(addMatch);
      if (Array.isArray(m.permissions)) m.permissions.forEach(addMatch);
      if (Array.isArray(m.web_accessible_resources)) {
        for (const war of m.web_accessible_resources) {
          if (war && typeof war === 'object' && Array.isArray(war.matches)) war.matches.forEach(addMatch);
        }
      }
    }
  } catch {}
  const meta = {
    id: ext.id,
    name: ext.name,
    version: ext.version,
    path: ext.path,
    icon: readExtensionIconDataUrl(ext.path),
    popupPath,
    optionsPath,
    matches: [...matchSet]
  };
  extensionMetaCache.set(cacheKey, meta);
  return meta;
}

function broadcastExtensionsUpdated() {
  extensionMetaCache.clear();
  for (const w of browserWindows) {
    if (w && !w.isDestroyed()) {
      try { w.webContents.send('extensions-updated'); } catch {}
    }
  }
}

ipcMain.handle('list-extensions', () => {
  try {
    const all = extStore().getAllExtensions();
    return (Array.isArray(all) ? all : Object.values(all || {})).map(getExtensionMeta);
  } catch {
    return [];
  }
});

ipcMain.handle('load-extension', async event => {
  const win = resolveSenderWindow(event);
  if (!win) return null;
  const res = await dialog.showOpenDialog(win, {
    title: 'Sélectionner un dossier d’extension Chrome (contenant manifest.json)',
    properties: ['openDirectory']
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const dir = res.filePaths[0];
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) return { error: 'manifest.json introuvable' };
  try {
    const ext = await extStore().loadExtension(dir, { allowFileAccess: false });
    broadcastExtensionsUpdated();
    return getExtensionMeta(ext);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('remove-extension', (_event, extId) => {
  try {
    extStore().removeExtension(extId);
    broadcastExtensionsUpdated();
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('open-extension-popup', async (event, { extId, x, y, mode }) => {
  if (activeExtPopupWin && !activeExtPopupWin.isDestroyed()) {
    activeExtPopupWin.close();
    activeExtPopupWin = null;
  }
  try {
    const all = extStore().getAllExtensions();
    const list = Array.isArray(all) ? all : Object.values(all || {});
    const ext = list.find(e => e && typeof e.id === 'string' && e.id.toLowerCase() === extId.toLowerCase());
    if (!ext) return { ok: false, error: 'Extension introuvable' };
    const meta = getExtensionMeta(ext);
    const rawRel = mode === 'options'
      ? (meta.optionsPath || meta.popupPath || '')
      : (meta.popupPath || meta.optionsPath || '');
    const rel = rawRel.replace(/^[/\\]+/, '');
    if (!rel) return { ok: false, reason: 'no-popup' };
    const baseResolved = path.resolve(ext.path);
    const fullResolved = path.resolve(baseResolved, rel);
    const relCheck = path.relative(baseResolved, fullResolved);
    if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck) || !fs.existsSync(fullResolved)) {
      return { ok: false, reason: 'no-popup' };
    }
    const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const width = 380;
    const height = 520;
    const bounds = ownerWin && !ownerWin.isDestroyed() ? ownerWin.getContentBounds() : { x: 100, y: 100, width: 1200, height: 800 };
    const anchorX = Number.isFinite(x) ? Math.round(bounds.x + x - width + 32) : Math.round(bounds.x + bounds.width - width - 24);
    const anchorY = Number.isFinite(y) ? Math.round(bounds.y + y + 6) : Math.round(bounds.y + 54);
    const disp = screen.getDisplayNearestPoint({ x: anchorX, y: anchorY }).workArea;
    const wx = Math.max(disp.x + 8, Math.min(disp.x + disp.width - width - 8, anchorX));
    const wy = Math.max(disp.y + 8, Math.min(disp.y + disp.height - height - 8, anchorY));
    const pop = new BrowserWindow({
      width,
      height,
      x: wx,
      y: wy,
      frame: false,
      resizable: true,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      parent: ownerWin && !ownerWin.isDestroyed() ? ownerWin : undefined,
      backgroundColor: '#1b1d26',
      webPreferences: {
        session: session.defaultSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    });
    activeExtPopupWin = pop;
    const extOriginPrefix = `chrome-extension://${ext.id}/`;
    pop.webContents.setWindowOpenHandler(({ url }) => {
      if (security.webURL(url) && ownerWin && !ownerWin.isDestroyed()) {
        ownerWin.webContents.send('open-tab', url);
      }
      return { action: 'deny' };
    });
    pop.webContents.on('will-navigate', (ev, url) => {
      if (!String(url || '').startsWith(extOriginPrefix)) ev.preventDefault();
    });
    pop.webContents.on('will-redirect', (ev, url) => {
      if (!String(url || '').startsWith(extOriginPrefix)) ev.preventDefault();
    });
    pop.webContents.on('before-input-event', (ev, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') {
        ev.preventDefault();
        if (!pop.isDestroyed()) pop.close();
      }
    });
    pop.on('blur', () => {
      if (!pop.isDestroyed()) pop.close();
    });
    pop.on('closed', () => {
      if (activeExtPopupWin === pop) activeExtPopupWin = null;
    });
    const posixRel = relCheck.split(path.sep).map(encodeURIComponent).join('/');
    await pop.loadURL(`chrome-extension://${ext.id}/${posixRel}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('install-extension-crx', async event => {
  const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const res = await dialog.showOpenDialog(ownerWin, {
    title: 'Installer une extension Chrome (.crx ou .zip)',
    properties: ['openFile'],
    filters: [{ name: 'Extension Chrome', extensions: ['crx', 'zip'] }]
  });
  if (res.canceled || !res.filePaths[0]) return { canceled: true };
  try {
    const stat = await fs.promises.stat(res.filePaths[0]);
    if (!stat.isFile() || stat.size <= 0 || stat.size > 40 * 1024 * 1024) {
      return { ok: false, error: 'Archive d’extension invalide ou trop volumineuse (> 40 Mo)' };
    }
    const rawBuf = await fs.promises.readFile(res.filePaths[0]);
    const zipBuf = extensionInstaller.stripCrxHeader(rawBuf);
    const destRoot = path.join(userDataPath, 'aero-extensions', `crx-${Date.now()}`);
    const extDir = await extensionInstaller.extractZipSafe(zipBuf, destRoot);
    const ext = await extStore().loadExtension(extDir, { allowFileAccess: false });
    broadcastExtensionsUpdated();
    return getExtensionMeta(ext);
  } catch (err) {
    return { error: err.message || 'Installation échouée' };
  }
});

ipcMain.handle('install-extension-webstore', async (_event, input) => {
  const extId = extensionInstaller.parseChromeWebStoreId(input);
  if (!extId) return { error: 'URL ou ID Chrome Web Store invalide' };
  try {
    const crxBuf = await extensionInstaller.downloadWebStoreCrx(extId, process.versions.chrome);
    const zipBuf = extensionInstaller.stripCrxHeader(crxBuf);
    const destRoot = path.join(userDataPath, 'aero-extensions', extId);
    const extDir = await extensionInstaller.extractZipSafe(zipBuf, destRoot);
    const ext = await extStore().loadExtension(extDir, { allowFileAccess: false });
    broadcastExtensionsUpdated();
    return getExtensionMeta(ext);
  } catch (err) {
    return { error: err.message || 'Téléchargement impossible' };
  }
});

ipcMain.handle('print-guest-page', async (_event, guestId) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { ok: false, error: 'Onglet introuvable' };
  try {
    page.print({ silent: false, printBackground: true }, () => {});
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('get-default-browser-status', () => {
  try {
    return { isDefault: Boolean(app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https')) };
  } catch {
    return { isDefault: false };
  }
});

ipcMain.handle('set-default-browser', async () => {
  try {
    app.setAsDefaultProtocolClient('http');
    app.setAsDefaultProtocolClient('https');
    try { await shell.openExternal('ms-settings:defaultapps'); } catch {}
    return {
      ok: true,
      isDefault: Boolean(app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https'))
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('get-site-info', (_event, { url, partition }) => {
  let u;
  try { u = new URL(url); } catch { return null; }
  const origin = u.origin;
  const host = u.hostname;
  const secure = u.protocol === 'https:';
  const ses = partition ? session.fromPartition(partition) : session.defaultSession;
  const ctrl = sessionPermissionControllers.get(ses) || sessionPermissionControllers.get(session.defaultSession);
  const perms = ctrl && typeof ctrl.listForOrigin === 'function' ? ctrl.listForOrigin(origin) : [];
  return { origin, host, secure, permissions: perms };
});

ipcMain.handle('revoke-site-permission', (_event, { origin, permission }) => {
  let removed = false;
  for (const ctrl of sessionPermissionControllers.values()) {
    if (typeof ctrl.revokeForOrigin === 'function' && ctrl.revokeForOrigin(origin, permission)) {
      removed = true;
    }
  }
  return { ok: true, removed };
});

ipcMain.handle('clear-site-cookies', async (_event, { url, partition }) => {
  try {
    const origin = new URL(url).origin;
    const ses = partition ? session.fromPartition(partition) : session.defaultSession;
    await ses.clearStorageData({
      origin,
      storages: ['cookies', 'localstorage', 'caches', 'indexdb', 'serviceworkers']
    });
    return { ok: true, origin };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('query-reader-article', async (_event, guestId) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return null;
  const script = `(() => {
    const title = (document.querySelector('article h1, main h1, h1')?.innerText || document.title || '').trim().slice(0, 300);
    const siteName = (document.querySelector('meta[property="og:site_name"]')?.content || location.hostname.replace(/^www\\./i, '')).trim().slice(0, 120);
    const byline = (document.querySelector('meta[name="author"], [rel="author"], .byline, .author')?.content || document.querySelector('[rel="author"], .byline, .author')?.innerText || '').trim().slice(0, 160);
    const root = document.querySelector('article') || document.querySelector('[role="main"]') || document.querySelector('main') || document.body;
    const skipSel = 'nav, header, footer, aside, script, style, noscript, svg, form, [role="navigation"], [role="banner"], [role="contentinfo"], .sidebar, .comments, .ad, .ads';
    const blocks = [];
    const nodes = root.querySelectorAll('h2, h3, p, blockquote, li, img');
    for (const el of nodes) {
      if (blocks.length >= 300) break;
      if (el.closest(skipSel)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'img') {
        const src = el.currentSrc || el.getAttribute('src') || '';
        const w = el.naturalWidth || el.clientWidth || 0;
        if (/^https?:\\/\\//i.test(src) && w >= 200) {
          blocks.push({ type: 'img', src: src.slice(0, 2000), alt: (el.alt || '').trim().slice(0, 200) });
        }
        continue;
      }
      const txt = (el.innerText || '').replace(/\\s+/g, ' ').trim();
      if (!txt) continue;
      if (tag === 'p' && txt.length < 25) continue;
      blocks.push({ type: tag, text: txt.slice(0, 4000) });
    }
    return { title, siteName, byline, url: location.href, blocks };
  })()`;
  try {
    return await page.executeJavaScriptInIsolatedWorld(1009, [{ code: script }]);
  } catch {
    return null;
  }
});

ipcMain.handle('translate-guest-page', async (_event, { guestId, targetLang }) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { ok: false, error: 'Page introuvable' };
  const safeTarget = pageTranslator.normalizeTargetLang(targetLang);

  const extractScript = `(() => {
    if (!document.body) return { uniqueStrings: [], titleStrIdx: -1 };
    const st = window.__aeroTranslateState || {
      originals: new Map(),
      translated: new Map(),
      nodes: [],
      origTitle: null,
      translatedTitle: null,
      active: false,
      targetLang: '',
      detectedLang: ''
    };
    window.__aeroTranslateState = st;
    if (st.origTitle === null) st.origTitle = document.title || '';

    const skipTags = new Set([
      'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
      'CODE', 'PRE', 'KBD', 'SAMP', 'SVG', 'MATH', 'CANVAS', 'IFRAME', 'TEMPLATE'
    ]);
    const hasLetter = /\\p{L}/u;
    const uniqueStrings = [];
    const stringIndex = new Map();
    const getStrIdx = s => {
      if (stringIndex.has(s)) return stringIndex.get(s);
      if (uniqueStrings.length >= 450) return -1;
      const idx = uniqueStrings.length;
      uniqueStrings.push(s);
      stringIndex.set(s, idx);
      return idx;
    };

    const recorded = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (recorded.length >= 600) break;
      const parent = node.parentElement;
      if (!parent) continue;
      if (skipTags.has(parent.tagName)) continue;
      if (parent.closest('script, style, noscript, textarea, input, select, option, code, pre, kbd, samp, svg, math, canvas, iframe, template, [contenteditable="true"], [translate="no"], .notranslate')) continue;
      const raw = st.originals.has(node) ? st.originals.get(node) : (node.nodeValue || '');
      const m = raw.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/);
      if (!m) continue;
      const lead = m[1];
      const core = m[2];
      const trail = m[3];
      if (core.length < 2 || !hasLetter.test(core)) continue;
      const normalized = core.replace(/\\s+/g, ' ').slice(0, 2000);
      const strIdx = getStrIdx(normalized);
      if (strIdx < 0) continue;
      if (!st.originals.has(node)) st.originals.set(node, raw);
      recorded.push({ node, lead, trail, strIdx });
    }

    let titleStrIdx = -1;
    const origTitleTrim = (st.origTitle || '').replace(/\\s+/g, ' ').trim().slice(0, 300);
    if (origTitleTrim.length >= 2 && hasLetter.test(origTitleTrim)) {
      titleStrIdx = getStrIdx(origTitleTrim);
    }

    st.nodes = recorded;
    st.titleStrIdx = titleStrIdx;
    return { uniqueStrings, titleStrIdx };
  })()`;

  let extracted;
  try {
    extracted = await page.executeJavaScriptInIsolatedWorld(1011, [{ code: extractScript }]);
  } catch {
    return { ok: false, error: 'Page protégée ou inaccessible' };
  }

  const uniqueStrings = Array.isArray(extracted?.uniqueStrings) ? extracted.uniqueStrings : [];
  if (!uniqueStrings.length) {
    return { ok: true, translatedCount: 0, detectedLang: '', targetLang: safeTarget };
  }

  const trRes = await pageTranslator.translateTexts(uniqueStrings, safeTarget);
  if (!trRes.ok) {
    return { ok: false, error: trRes.error || 'Traduction indisponible', targetLang: safeTarget };
  }

  const payloadJson = JSON.stringify({
    translations: trRes.translations,
    targetLang: trRes.targetLang,
    detectedLang: trRes.detectedLang
  });
  const applyScript = `(() => {
    const st = window.__aeroTranslateState;
    if (!st || !Array.isArray(st.nodes)) return { translatedCount: 0 };
    const data = ${payloadJson};
    const list = data.translations || [];
    let count = 0;
    st.translated = new Map();
    for (const entry of st.nodes) {
      if (!entry?.node || !entry.node.isConnected) continue;
      const tr = list[entry.strIdx];
      if (typeof tr !== 'string' || !tr) continue;
      const nextVal = entry.lead + tr + entry.trail;
      entry.node.nodeValue = nextVal;
      st.translated.set(entry.node, nextVal);
      count++;
    }
    if (Number.isInteger(st.titleStrIdx) && st.titleStrIdx >= 0 && typeof list[st.titleStrIdx] === 'string' && list[st.titleStrIdx]) {
      st.translatedTitle = list[st.titleStrIdx];
      document.title = st.translatedTitle;
    }
    st.active = true;
    st.targetLang = data.targetLang || '';
    st.detectedLang = data.detectedLang || '';
    return { translatedCount: count };
  })()`;

  try {
    const applied = await page.executeJavaScriptInIsolatedWorld(1011, [{ code: applyScript }]);
    return {
      ok: true,
      translatedCount: Number(applied?.translatedCount) || 0,
      detectedLang: trRes.detectedLang || '',
      targetLang: trRes.targetLang
    };
  } catch {
    return { ok: false, error: 'Impossible d’appliquer la traduction', targetLang: safeTarget };
  }
});

ipcMain.handle('restore-guest-translation', async (_event, { guestId, mode }) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { ok: false, active: false, restoredCount: 0 };
  const restoreOriginal = mode === 'original';
  const script = `(() => {
    const st = window.__aeroTranslateState;
    if (!st) return { ok: true, active: false, restoredCount: 0 };
    const toOriginal = ${restoreOriginal ? 'true' : 'false'};
    const map = toOriginal ? st.originals : st.translated;
    let count = 0;
    if (map && typeof map.forEach === 'function') {
      map.forEach((val, node) => {
        if (node && node.isConnected && typeof val === 'string') {
          node.nodeValue = val;
          count++;
        }
      });
    }
    if (toOriginal && st.origTitle !== null) {
      document.title = st.origTitle;
    } else if (!toOriginal && st.translatedTitle !== null) {
      document.title = st.translatedTitle;
    }
    st.active = !toOriginal;
    return { ok: true, active: st.active, restoredCount: count };
  })()`;
  try {
    return await page.executeJavaScriptInIsolatedWorld(1011, [{ code: script }]);
  } catch {
    return { ok: false, active: false, restoredCount: 0 };
  }
});

ipcMain.handle('translate-text', async (_event, { text, targetLang }) => {
  return pageTranslator.translateTextSnippet(text, targetLang);
});

ipcMain.handle('detect-guest-language', async (_event, guestId) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { lang: '' };
  const script = `(() => {
    const supported = new Set(['fr','en','es','de','it','pt','nl','ar','ru','ja','ko','zh-CN']);
    const norm = raw => {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/^zh(?:-(?:cn|hans|sg))?$/i.test(s)) return 'zh-CN';
      const base = s.split(/[-_]/)[0].toLowerCase();
      return supported.has(base) ? base : '';
    };
    const htmlLang = norm(document.documentElement?.getAttribute('lang'));
    if (htmlLang) return htmlLang;
    const metaLang = norm(document.querySelector('meta[http-equiv="content-language" i]')?.getAttribute('content'));
    if (metaLang) return metaLang;
    const sample = ((document.title || '') + ' ' + ((document.body?.innerText || '').slice(0, 700))).trim();
    if (sample.length < 30) return '';
    const letters = (sample.match(/\\p{L}/gu) || []).length;
    if (letters < 15) return '';
    if (((sample.match(/[\\uac00-\\ud7af]/g) || []).length / letters) > 0.2) return 'ko';
    if (((sample.match(/[\\u3040-\\u30ff]/g) || []).length / letters) > 0.12) return 'ja';
    if (((sample.match(/[\\u4e00-\\u9fff]/g) || []).length / letters) > 0.25) return 'zh-CN';
    if (((sample.match(/[\\u0400-\\u04ff]/g) || []).length / letters) > 0.25) return 'ru';
    if (((sample.match(/[\\u0600-\\u06ff]/g) || []).length / letters) > 0.25) return 'ar';
    const tokens = sample.toLowerCase().split(/[^a-zà-öø-ÿ]+/).filter(Boolean);
    const dicts = {
      fr: ['le','la','les','des','une','est','dans','pour','avec','sur','pas','plus','vous','nous','qui','que'],
      en: ['the','and','for','that','with','you','this','from','have','are','not','but','your','about','will'],
      es: ['el','la','los','las','una','que','para','con','por','como','pero','más','sus','sobre','este'],
      de: ['der','die','das','und','ist','den','von','mit','für','auf','nicht','eine','auch','sich','wie'],
      it: ['il','la','che','per','con','una','sono','del','alla','più','come','questo','anche','degli'],
      pt: ['que','para','com','uma','não','dos','por','mais','como','das','você','sobre','isso','entre'],
      nl: ['het','een','van','dat','met','zijn','voor','niet','door','maar','ook','over','wordt']
    };
    let bestLang = '';
    let bestScore = 2;
    for (const [lang, words] of Object.entries(dicts)) {
      const set = new Set(words);
      let score = 0;
      for (const tok of tokens) if (set.has(tok)) score++;
      if (score > bestScore) { bestScore = score; bestLang = lang; }
    }
    return bestLang;
  })()`;
  try {
    const lang = await page.executeJavaScriptInIsolatedWorld(1011, [{ code: script }]);
    return { lang: typeof lang === 'string' ? lang : '' };
  } catch {
    return { lang: '' };
  }
});

ipcMain.handle('capture-full-page', async (event, guestId) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { ok: false, error: 'Page introuvable' };
  const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  let hostLabel = 'page';
  try {
    const u = new URL(page.getURL() || '');
    hostLabel = (u.hostname || 'page').replace(/^www\./i, '').replace(/[^a-z0-9.-]/gi, '_').slice(0, 60) || 'page';
  } catch {}
  const dateStr = new Date().toISOString().slice(0, 10);

  let attachedByUs = false;
  try {
    if (!page.debugger.isAttached()) {
      page.debugger.attach('1.3');
      attachedByUs = true;
    }
    const metrics = await page.debugger.sendCommand('Page.getLayoutMetrics');
    const sizeObj = metrics?.cssContentSize || metrics?.contentSize || {};
    const width = Math.min(4000, Math.max(320, Math.ceil(Number(sizeObj.width) || 1280)));
    const height = Math.min(16000, Math.max(200, Math.ceil(Number(sizeObj.height) || 900)));
    const shot = await page.debugger.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      fromSurface: true,
      clip: { x: 0, y: 0, width, height, scale: 1 }
    });
    if (!shot || typeof shot.data !== 'string' || !shot.data) {
      return { ok: false, error: 'Capture vide' };
    }
    const buf = Buffer.from(shot.data, 'base64');
    try {
      const img = nativeImage.createFromBuffer(buf);
      if (!img.isEmpty()) clipboard.writeImage(img);
    } catch {}

    const saveRes = await dialog.showSaveDialog(ownerWin, {
      title: 'Enregistrer la capture complète',
      defaultPath: `aero-capture-${hostLabel}-${dateStr}.png`,
      filters: [{ name: 'Image PNG', extensions: ['png'] }]
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: true, canceled: true, copied: true };
    }
    await fs.promises.writeFile(saveRes.filePath, buf);
    return { ok: true, filePath: saveRes.filePath, copied: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Capture complète impossible' };
  } finally {
    if (attachedByUs) {
      try { if (!page.isDestroyed() && page.debugger.isAttached()) page.debugger.detach(); } catch {}
    }
  }
});

ipcMain.handle('fill-guest-autofill', async (_event, { guestId, profile }) => {
  const page = findGuestById(guestId);
  if (!page || page.isDestroyed()) return { ok: false, filled: 0 };
  const script = `(() => {
    const p = ${JSON.stringify(profile)};
    const rules = [
      { key: 'fullName', ac: ['name'], re: /\\b(full.?name|nom.?complet|your.?name|name)\\b/i },
      { key: 'email', ac: ['email'], re: /\\b(e.?mail|courriel|mail)\\b/i, type: 'email' },
      { key: 'phone', ac: ['tel', 'tel-national'], re: /\\b(phone|tel|telephone|téléphone|mobile|cell)\\b/i, type: 'tel' },
      { key: 'address', ac: ['street-address', 'address-line1'], re: /\\b(address|adresse|street|rue)\\b/i },
      { key: 'city', ac: ['address-level2'], re: /\\b(city|ville|town)\\b/i },
      { key: 'postalCode', ac: ['postal-code'], re: /\\b(postal|zip|code.?postal|cp)\\b/i },
      { key: 'country', ac: ['country-name', 'country'], re: /\\b(country|pays)\\b/i }
    ];
    const setVal = (el, val) => {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, val);
      else el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    let filled = 0;
    const fields = document.querySelectorAll('input:not([type="password"]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly])');
    for (const el of fields) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
      const hay = [el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('aria-label')].filter(Boolean).join(' ');
      const type = (el.type || '').toLowerCase();
      for (const r of rules) {
        const val = p[r.key];
        if (!val) continue;
        if ((r.type && type === r.type) || r.ac.includes(ac) || r.re.test(hay)) {
          setVal(el, val);
          filled++;
          break;
        }
      }
    }
    return filled;
  })()`;
  try {
    const filled = await page.executeJavaScriptInIsolatedWorld(1010, [{ code: script }]);
    return { ok: true, filled: Number(filled) || 0 };
  } catch {
    return { ok: false, filled: 0 };
  }
});

ipcMain.handle('export-aero-backup', async (event, payload) => {
  const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const dateStr = new Date().toISOString().slice(0, 10);
  const res = await dialog.showSaveDialog(ownerWin, {
    title: 'Exporter une sauvegarde complète Aero',
    defaultPath: `aero-backup-${dateStr}.json`,
    filters: [{ name: 'Sauvegarde Aero (JSON)', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  try {
    const cleanSettings = security.clean('settings', payload.settings || {}) || {};
    delete cleanSettings.aiApiKey;
    const backup = {
      format: 'aero-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      spaces: security.clean('spaces', payload.spaces || [], true) || [],
      folders: security.clean('folders', payload.folders || [], true) || [],
      tabs: security.clean('tabs', payload.tabs || [], true) || [],
      settings: cleanSettings,
      boosts: security.clean('boosts', payload.boosts || [], true) || [],
      notes: security.clean('notes', payload.notes || [], true) || []
    };
    await fs.promises.writeFile(res.filePath, JSON.stringify(backup, null, 2), 'utf8');
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('export-bookmarks-html', async (event, payload) => {
  const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const dateStr = new Date().toISOString().slice(0, 10);
  const res = await dialog.showSaveDialog(ownerWin, {
    title: 'Exporter les favoris Aero en HTML',
    defaultPath: `aero-favoris-${dateStr}.html`,
    filters: [{ name: 'Favoris HTML (*.html)', extensions: ['html'] }]
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  try {
    const html = browserImporter.buildBookmarksHtml({
      spaces: security.clean('spaces', payload.spaces || [], true) || [],
      folders: security.clean('folders', payload.folders || [], true) || [],
      tabs: security.clean('tabs', payload.tabs || [], true) || []
    });
    await fs.promises.writeFile(res.filePath, html, 'utf8');
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('import-aero-backup', async event => {
  const ownerWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const res = await dialog.showOpenDialog(ownerWin, {
    title: 'Restaurer une sauvegarde Aero',
    properties: ['openFile'],
    filters: [{ name: 'Sauvegarde Aero (JSON)', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths[0]) return { canceled: true };
  try {
    const raw = await fs.promises.readFile(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.format !== 'aero-backup') {
      return { ok: false, error: 'Ce fichier n’est pas une sauvegarde Aero valide' };
    }
    const data = {
      spaces: security.clean('spaces', parsed.spaces || [], true) || [],
      folders: security.clean('folders', parsed.folders || [], true) || [],
      tabs: security.clean('tabs', parsed.tabs || [], true) || [],
      settings: security.clean('settings', parsed.settings || {}) || {},
      boosts: security.clean('boosts', parsed.boosts || [], true) || [],
      notes: security.clean('notes', parsed.notes || [], true) || []
    };
    for (const k of ['aiApiKey', 'aiProvider', 'aiEndpoint', 'updateRepo', 'extensions', 'downloadDir', 'passwordWinHelloEnabled', 'passwordWinHelloAutofill']) {
      delete data.settings[k];
    }
    data.boosts = data.boosts.map(b => (b && typeof b === 'object' ? { ...b, js: '' } : b));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message || 'Lecture impossible' };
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
  errorKind: '',
  message: ''
};
let lastAppliedFeedRepo = null;

function classifyUpdateError(err) {
  const raw = String(err?.message || err || '').trim();
  const code = String(err?.code || '').trim();
  const combined = `${code} ${raw}`;
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_|timeout/i.test(combined)) {
    return { kind: 'offline', message: 'Serveur de mise à jour injoignable (hors-ligne)' };
  }
  if (/\b404\b|Not Found/i.test(combined)) {
    return { kind: 'not-found', message: 'Fichier de mise à jour introuvable sur GitHub (HTTP 404)' };
  }
  if (/sha512|checksum|integrity|blockmap/i.test(combined)) {
    return { kind: 'integrity', message: 'Vérification d’intégrité échouée' };
  }
  return {
    kind: 'error',
    message: raw ? `Erreur de mise à jour : ${raw.slice(0, 140)}` : 'Erreur de mise à jour'
  };
}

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
  const targetRepo = (app.isPackaged && process.env.AERO_ALLOW_CUSTOM_UPDATE_REPO !== '1')
    ? DEFAULT_UPDATE_REPO
    : (updateRepo || DEFAULT_UPDATE_REPO);
  if (!autoUpdater || !targetRepo || !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(targetRepo)) return;
  const shouldSet = targetRepo !== DEFAULT_UPDATE_REPO
    ? lastAppliedFeedRepo !== targetRepo
    : (lastAppliedFeedRepo !== null && lastAppliedFeedRepo !== targetRepo);
  if (!shouldSet) return;
  const [owner, repo] = targetRepo.split('/');
  try {
    autoUpdater.setFeedURL({ provider: 'github', owner, repo });
    lastAppliedFeedRepo = targetRepo;
  } catch {}
}

function getAutoUpdater() {
  if (!autoUpdater) {
    try { ({ autoUpdater } = require('electron-updater')); } catch { return null; }
  }
  if (!autoUpdaterInitialized && autoUpdater) {
    autoUpdaterInitialized = true;
    autoUpdater.logger = null;
    autoUpdater.autoDownload = autoUpdateEnabled;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      updateState.status = 'checking';
      updateState.errorKind = '';
      updateState.message = '';
      broadcastUpdateState();
    });
    autoUpdater.on('update-available', info => {
      updateState.status = 'available';
      updateState.availableVersion = info?.version || null;
      updateState.progress = 0;
      updateState.errorKind = '';
      updateState.message = '';
      broadcastUpdateState();
    });
    autoUpdater.on('update-not-available', () => {
      updateState.status = 'up-to-date';
      updateState.availableVersion = null;
      updateState.progress = 0;
      updateState.errorKind = '';
      updateState.message = '';
      broadcastUpdateState();
    });
    autoUpdater.on('download-progress', progressObj => {
      updateState.status = 'downloading';
      updateState.progress = Math.max(0, Math.min(100, Math.round(progressObj?.percent || 0)));
      updateState.errorKind = '';
      broadcastUpdateState();
    });
    autoUpdater.on('update-downloaded', info => {
      updateState.status = 'downloaded';
      updateState.availableVersion = info?.version || updateState.availableVersion;
      updateState.progress = 100;
      updateState.errorKind = '';
      updateState.message = '';
      broadcastUpdateState();
    });
    autoUpdater.on('error', err => {
      const classified = classifyUpdateError(err);
      updateState.status = 'error';
      updateState.errorKind = classified.kind;
      updateState.message = classified.message;
      broadcastUpdateState();
    });
  }
  return autoUpdater;
}

async function checkForBrowserUpdates(manual = false) {
  if (updateState.status === 'checking' || updateState.status === 'downloading' || updateState.status === 'downloaded') {
    return { ...updateState };
  }
  if (app.isPackaged) {
    const updater = getAutoUpdater();
    if (!updater) return { ...updateState };
    if (manual && updateState.status === 'available' && updateState.availableVersion) {
      updateState.status = 'downloading';
      updateState.progress = 0;
      updateState.errorKind = '';
      updateState.message = '';
      broadcastUpdateState();
      updater.downloadUpdate().catch(() => {});
      return { ...updateState };
    }
    try {
      updater.autoDownload = autoUpdateEnabled || manual;
      applyUpdaterFeed();
      const result = await updater.checkForUpdates();
      if (result && result.downloadPromise) {
        result.downloadPromise.catch(() => {});
        if (updateState.status === 'available') {
          updateState.status = 'downloading';
          updateState.progress = 0;
          broadcastUpdateState();
        }
      }
    } catch (err) {
      const classified = classifyUpdateError(err);
      updateState.status = 'error';
      updateState.errorKind = classified.kind;
      updateState.message = classified.message;
      broadcastUpdateState();
    }
    return { ...updateState };
  }

  // Dev mode: only triggered manually, queries official npm registry (+ optional GitHub repo)
  updateState.status = 'checking';
  updateState.errorKind = '';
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
  } catch (err) {
    const classified = classifyUpdateError(err);
    updateState.status = 'error';
    updateState.errorKind = classified.kind;
    updateState.message = classified.message;
  }
  broadcastUpdateState();
  return { ...updateState };
}

ipcMain.handle('get-update-info', () => ({ ...updateState }));
ipcMain.handle('check-for-updates', () => checkForBrowserUpdates(true));
ipcMain.handle('install-update', async () => {
  const updater = app.isPackaged ? getAutoUpdater() : null;
  if (updater && updateState.status === 'downloaded') {
    if (writes.size) {
      await Promise.all([...writes.values()]).catch(() => {});
    }
    setImmediate(() => updater.quitAndInstall(false, true));
    return { installing: true };
  }
  return { installing: false };
});

// =============================================
// EMBEDDED DEVTOOLS (F12 — Native WebContentsView + Simple Aero Theme)
// =============================================
let devtoolsView = null;
let devtoolsOwnerWindow = null;
let devtoolsTargetPage = null;

function findGuestById(id) {
  for (const g of guests) {
    if (!g.isDestroyed() && g.id === id) return g;
  }
  return null;
}

function destroyDevToolsView() {
  if (devtoolsTargetPage && !devtoolsTargetPage.isDestroyed()) {
    try { devtoolsTargetPage.closeDevTools(); } catch {}
  }
  devtoolsTargetPage = null;
  const ownerWin = (devtoolsOwnerWindow && !devtoolsOwnerWindow.isDestroyed()) ? devtoolsOwnerWindow : mainWindow;
  devtoolsOwnerWindow = null;
  if (devtoolsView) {
    try {
      if (ownerWin && !ownerWin.isDestroyed()) {
        ownerWin.contentView.removeChildView(devtoolsView);
      }
    } catch {}
    try {
      if (devtoolsView.webContents && !devtoolsView.webContents.isDestroyed()) {
        devtoolsView.webContents.close();
      }
    } catch {}
    devtoolsView = null;
  }
}

function buildDevToolsPalette(dark) {
  return dark
    ? {
        base: '#222530',
        surface: '#272a36',
        surface2: '#2d303f',
        surface3: '#343848',
        divider: 'rgba(255,255,255,0.07)',
        text: '#e8eaf2',
        muted: '#9ca3b5',
        accent: '#6c72ff',
        glassBg: 'rgba(39, 42, 54, 0.78)',
        glassBorder: 'rgba(255, 255, 255, 0.10)',
        glassShadow: '0 6px 20px rgba(0, 0, 0, 0.30)',
        pillHover: 'rgba(255, 255, 255, 0.08)',
        pillActive: 'rgba(108, 114, 255, 0.24)'
      }
    : {
        base: '#f6f6f9',
        surface: '#ffffff',
        surface2: '#efeef3',
        surface3: '#e7e5ee',
        divider: 'rgba(18,20,28,0.09)',
        text: '#1f2230',
        muted: '#5f6578',
        accent: '#545ae8',
        glassBg: 'rgba(255, 255, 255, 0.84)',
        glassBorder: 'rgba(18, 20, 28, 0.09)',
        glassShadow: '0 6px 18px rgba(18, 20, 28, 0.12)',
        pillHover: 'rgba(18, 20, 28, 0.06)',
        pillActive: 'rgba(84, 90, 232, 0.15)'
      };
}

function buildSimpleDevToolsCSS(dark) {
  const palette = buildDevToolsPalette(dark);
  return `
    :root, .-theme-with-dark-background {
      --sys-color-cdt-base-container: ${palette.base} !important;
      --sys-color-surface: ${palette.surface} !important;
      --sys-color-surface1: ${palette.surface} !important;
      --sys-color-surface2: ${palette.surface2} !important;
      --sys-color-surface3: ${palette.surface3} !important;
      --sys-color-divider: ${palette.divider} !important;
      --sys-color-on-surface: ${palette.text} !important;
      --sys-color-on-surface-subtle: ${palette.muted} !important;
      --sys-color-primary: ${palette.accent} !important;
    }
    body, .root-view {
      background: ${palette.base} !important;
    }
    /* Floating right toolbar pill (slotted into .main-tabbed-pane header) */
    .main-tabbed-pane > [slot="right"],
    .main-tabbed-pane > .tabbed-pane-right-toolbar {
      pointer-events: auto !important;
      height: 32px !important;
      min-height: 32px !important;
      padding: 0 6px !important;
      border-radius: 999px !important;
      background: ${palette.glassBg} !important;
      backdrop-filter: blur(14px) saturate(140%) !important;
      -webkit-backdrop-filter: blur(14px) saturate(140%) !important;
      border: 1px solid ${palette.glassBorder} !important;
      box-shadow: ${palette.glassShadow} !important;
      display: inline-flex !important;
      align-items: center !important;
      flex-shrink: 0 !important;
    }
    .main-tabbed-pane > [slot="left"],
    .main-tabbed-pane > .tabbed-pane-left-toolbar {
      pointer-events: auto !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      display: inline-flex !important;
      align-items: center !important;
      flex-shrink: 0 !important;
    }
    .main-tabbed-pane > .tabbed-pane-left-toolbar:empty,
    .main-tabbed-pane > .tabbed-pane-right-toolbar:empty {
      display: none !important;
    }
    /* Top breathing margin so code starts cleanly under floating bubbles and scrolls behind them to y=0 */
    .elements-wrap {
      padding-top: 48px !important;
      box-sizing: border-box !important;
    }
    .panel.console,
    .panel.network,
    .panel.sources,
    .panel.resources,
    .panel.timeline,
    .panel.heap_profiler {
      padding-top: 46px !important;
      box-sizing: border-box !important;
    }
    /* Hide noisy promos / infobars / extra chrome for a simpler F12 view */
    .infobar,
    .infobar-container,
    .panel-whats-new,
    [aria-label*="What's New" i],
    [aria-label*="Nouveautés" i],
    .tabbed-pane-right-toolbar .toolbar-button[aria-label*="Customize and control" i],
    .tabbed-pane-right-toolbar .toolbar-button[aria-label*="Close" i],
    .tabbed-pane-right-toolbar .toolbar-button[aria-label*="Fermer" i] {
      display: none !important;
    }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-thumb { background: ${palette.divider}; border-radius: 999px; }
    ::-webkit-scrollbar-track { background: transparent; }
  `;
}

function buildMainTabbedPaneShadowCSS(dark) {
  const palette = buildDevToolsPalette(dark);
  return `
    .tabbed-pane-shadow {
      position: relative !important;
    }
    .tabbed-pane-header {
      position: absolute !important;
      top: 8px !important;
      left: 8px !important;
      right: 8px !important;
      height: 34px !important;
      min-height: 34px !important;
      z-index: 80 !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      pointer-events: none !important;
      display: flex !important;
      align-items: center !important;
      gap: 6px !important;
      overflow: visible !important;
      padding: 0 !important;
      flex: none !important;
    }
    .tabbed-pane-header > devtools-toolbar.tabbed-pane-left-toolbar {
      pointer-events: auto !important;
      height: 32px !important;
      min-height: 32px !important;
      min-width: 32px !important;
      width: auto !important;
      padding: 0 4px !important;
      border-radius: 999px !important;
      background: ${palette.glassBg} !important;
      backdrop-filter: blur(14px) saturate(140%) !important;
      -webkit-backdrop-filter: blur(14px) saturate(140%) !important;
      border: 1px solid ${palette.glassBorder} !important;
      box-shadow: ${palette.glassShadow} !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;
      --sys-color-divider: transparent !important;
    }
    .tabbed-pane-header > devtools-toolbar.tabbed-pane-left-toolbar:empty {
      display: none !important;
    }
    .tabbed-pane-header > slot.tabbed-pane-left-toolbar,
    .tabbed-pane-header > slot.tabbed-pane-right-toolbar {
      display: contents !important;
    }
    .tabbed-pane-header > devtools-toolbar.tabbed-pane-right-toolbar,
    .tabbed-pane-header > div.tabbed-pane-right-toolbar {
      pointer-events: auto !important;
      height: 32px !important;
      min-height: 32px !important;
      padding: 0 6px !important;
      border-radius: 999px !important;
      background: ${palette.glassBg} !important;
      backdrop-filter: blur(14px) saturate(140%) !important;
      -webkit-backdrop-filter: blur(14px) saturate(140%) !important;
      border: 1px solid ${palette.glassBorder} !important;
      box-shadow: ${palette.glassShadow} !important;
      display: inline-flex !important;
      align-items: center !important;
      flex-shrink: 0 !important;
    }
    .tabbed-pane-header-contents {
      pointer-events: auto !important;
      flex: 1 1 auto !important;
      min-width: 0 !important;
      height: 32px !important;
      border-radius: 999px !important;
      padding: 0 5px !important;
      margin: 0 !important;
      background: ${palette.glassBg} !important;
      backdrop-filter: blur(14px) saturate(140%) !important;
      -webkit-backdrop-filter: blur(14px) saturate(140%) !important;
      border: 1px solid ${palette.glassBorder} !important;
      box-shadow: ${palette.glassShadow} !important;
      display: flex !important;
      align-items: center !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      scrollbar-width: none !important;
    }
    .tabbed-pane-header-contents::-webkit-scrollbar {
      display: none !important;
    }
    .tabbed-pane-header-tabs {
      display: flex !important;
      align-items: center !important;
      height: 32px !important;
      gap: 2px !important;
      padding: 0 !important;
      flex: 0 0 auto !important;
    }
    .tabbed-pane-header-tab {
      flex: 0 0 auto !important;
      width: auto !important;
      min-width: auto !important;
      max-width: none !important;
      height: 24px !important;
      line-height: 24px !important;
      border-radius: 999px !important;
      padding: 0 9px !important;
      margin: 0 !important;
      border: none !important;
      font-size: 11.5px !important;
      white-space: nowrap !important;
      background: transparent !important;
      color: ${palette.muted} !important;
      transition: background 120ms ease, color 120ms ease !important;
    }
    .tabbed-pane-header-tab:hover {
      background: ${palette.pillHover} !important;
      color: ${palette.text} !important;
    }
    .tabbed-pane-header-tab.selected {
      background: ${palette.pillActive} !important;
      color: ${palette.text} !important;
      font-weight: 600 !important;
    }
    .tabbed-pane-header-tab-title {
      font-weight: 500 !important;
    }
    .tabbed-pane-header-tab.selected .tabbed-pane-header-tab-title {
      font-weight: 600 !important;
    }
    .tabbed-pane-tab-slider {
      display: none !important;
    }
    .tabbed-pane-header-tabs-drop-down-container {
      height: 24px !important;
      border-radius: 999px !important;
      margin-left: 2px !important;
      display: inline-flex !important;
      align-items: center !important;
    }
    .tabbed-pane-content {
      position: relative !important;
      flex: 1 1 auto !important;
      height: 100% !important;
      min-height: 0 !important;
    }
    ::slotted([slot="right"]),
    ::slotted(.tabbed-pane-right-toolbar) {
      pointer-events: auto !important;
      height: 32px !important;
      min-height: 32px !important;
      padding: 0 6px !important;
      border-radius: 999px !important;
      background: ${palette.glassBg} !important;
      backdrop-filter: blur(14px) saturate(140%) !important;
      -webkit-backdrop-filter: blur(14px) saturate(140%) !important;
      border: 1px solid ${palette.glassBorder} !important;
      box-shadow: ${palette.glassShadow} !important;
      display: inline-flex !important;
      align-items: center !important;
      flex-shrink: 0 !important;
    }
    ::slotted(.tabbed-pane-left-toolbar) {
      pointer-events: auto !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      display: inline-flex !important;
      align-items: center !important;
      flex-shrink: 0 !important;
    }
  `;
}

function applyDevToolsAppearance(dtWc, dark) {
  if (!dtWc || dtWc.isDestroyed()) return;
  const themeVal = dark ? '"dark"' : '"default"';
  const shadowCss = buildMainTabbedPaneShadowCSS(dark);
  dtWc.executeJavaScript(`(() => {
    try {
      localStorage.setItem('uiTheme', ${JSON.stringify(themeVal)});
      localStorage.setItem('language', '"fr"');
      if (document.documentElement) {
        document.documentElement.classList.toggle('-theme-with-dark-background', ${JSON.stringify(dark)});
      }
      const hideInfobars = () => {
        const visit = root => {
          if (!root) return;
          for (const b of root.querySelectorAll('.infobar, .infobar-container, [role="status"]')) {
            if (/available in|disponible en|What's New/i.test(b.textContent || '')) {
              b.style.setProperty('display', 'none', 'important');
              const host = b.getRootNode()?.host;
              if (host?.parentElement?.classList?.contains('flex-none')) {
                host.style.setProperty('display', 'none', 'important');
              }
            }
          }
          for (const el of root.querySelectorAll('.flex-none')) {
            if (el.shadowRoot) visit(el.shadowRoot);
          }
        };
        visit(document);
      };
      const injectFloatingStyle = () => {
        const mainTp = document.querySelector('.main-tabbed-pane');
        const sr = mainTp?.shadowRoot;
        if (!sr) return false;
        let st = sr.getElementById('aero-dt-floating-style');
        if (!st) {
          st = document.createElement('style');
          st.id = 'aero-dt-floating-style';
          sr.appendChild(st);
        }
        st.textContent = ${JSON.stringify(shadowCss)};
        const leftTb = sr.querySelector('devtools-toolbar.tabbed-pane-left-toolbar');
        if (leftTb && leftTb.shadowRoot && !leftTb.shadowRoot.getElementById('aero-dt-left-clean')) {
          const ls = document.createElement('style');
          ls.id = 'aero-dt-left-clean';
          ls.textContent = '.toolbar-divider, .toolbar-item.toolbar-divider { display: none !important; } .toolbar-shadow { border: none !important; }';
          leftTb.shadowRoot.appendChild(ls);
        }
        return true;
      };
      hideInfobars();
      injectFloatingStyle();
      let tries = 0;
      const timer = setInterval(() => {
        hideInfobars();
        const ok = injectFloatingStyle();
        if (ok && tries > 4) clearInterval(timer);
        if (++tries > 25) clearInterval(timer);
      }, 120);
      if (globalThis.__aeroDtMoTimer) { clearTimeout(globalThis.__aeroDtMoTimer); globalThis.__aeroDtMoTimer = null; }
      if (globalThis.__aeroDtMoStopTimer) { clearTimeout(globalThis.__aeroDtMoStopTimer); globalThis.__aeroDtMoStopTimer = null; }
      if (globalThis.__aeroDtMo) { globalThis.__aeroDtMo.disconnect(); globalThis.__aeroDtMo = null; }
      let moStyled = false;
      if (document.body) {
        globalThis.__aeroDtMo = new MutationObserver(() => {
          if (globalThis.__aeroDtMoTimer) return;
          globalThis.__aeroDtMoTimer = setTimeout(() => {
            globalThis.__aeroDtMoTimer = null;
            hideInfobars();
            if (injectFloatingStyle()) moStyled = true;
          }, 220);
        });
        globalThis.__aeroDtMo.observe(document.body, { childList: true });
        globalThis.__aeroDtMoStopTimer = setTimeout(() => {
          if (globalThis.__aeroDtMoTimer) { clearTimeout(globalThis.__aeroDtMoTimer); globalThis.__aeroDtMoTimer = null; }
          if (moStyled) hideInfobars();
          else injectFloatingStyle();
          if (globalThis.__aeroDtMo) { globalThis.__aeroDtMo.disconnect(); globalThis.__aeroDtMo = null; }
          globalThis.__aeroDtMoStopTimer = null;
        }, 6000);
      }
    } catch {}
  })()`).catch(() => {});
  dtWc.insertCSS(buildSimpleDevToolsCSS(dark)).catch(() => {});
}

function applyDevToolsBounds(bounds, visible = true) {
  if (!devtoolsView || !devtoolsView.webContents || devtoolsView.webContents.isDestroyed()) return;
  if (typeof devtoolsView.setVisible === 'function') {
    devtoolsView.setVisible(visible !== false);
  }
  if (visible === false) {
    if (typeof devtoolsView.setVisible !== 'function') {
      devtoolsView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    }
    return;
  }
  devtoolsView.setBounds({
    x: Math.max(0, Math.round(bounds.x)),
    y: Math.max(0, Math.round(bounds.y)),
    width: Math.max(1, Math.round(bounds.width)),
    height: Math.max(1, Math.round(bounds.height))
  });
}

ipcMain.handle('attach-devtools', async (event, data) => {
  const pageWc = findGuestById(data.pageId);
  const ownerWin = resolveSenderWindow(event);
  if (!pageWc || !ownerWin) return { ok: false };
  destroyDevToolsView();
  try {
    devtoolsView = new WebContentsView({
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    const dtWc = devtoolsView.webContents;
    dtWc._isAeroDevTools = true;
    dtWc._aeroDark = data.dark;
    devtoolsOwnerWindow = ownerWin;

    ownerWin.contentView.addChildView(devtoolsView);
    applyDevToolsBounds(data.bounds, true);

    dtWc.on('before-input-event', (ev, input) => {
      if (input.type !== 'keyDown') return;
      const isF12 = input.key === 'F12' && !input.control && !input.alt && !input.meta;
      const isCSI = input.control && input.shift && !input.alt && !input.meta && input.key.toLowerCase() === 'i';
      if ((isF12 || isCSI) && ownerWin && !ownerWin.isDestroyed()) {
        ev.preventDefault();
        if (!input.isAutoRepeat) {
          ownerWin.webContents.send('page-shortcut', { key: 'devtools', id: -1 });
        }
      }
    });

    const onLoad = () => applyDevToolsAppearance(dtWc, dtWc._aeroDark !== false);
    dtWc.on('dom-ready', onLoad);
    dtWc.on('did-finish-load', onLoad);

    devtoolsTargetPage = pageWc;
    pageWc.setDevToolsWebContents(dtWc);
    pageWc.openDevTools({ mode: 'detach' });
    applyDevToolsAppearance(dtWc, data.dark);

    if (Number.isFinite(data.inspectX) && Number.isFinite(data.inspectY)) {
      const ix = Math.round(data.inspectX);
      const iy = Math.round(data.inspectY);
      const inspectNow = () => {
        if (!pageWc.isDestroyed()) {
          try { pageWc.inspectElement(ix, iy); } catch {}
        }
      };
      pageWc.once('devtools-opened', () => setTimeout(inspectNow, 150));
      setTimeout(inspectNow, 450);
    }
    return { ok: true };
  } catch (err) {
    console.error('Failed to attach DevTools:', err);
    destroyDevToolsView();
    return { ok: false };
  }
});

ipcMain.on('update-devtools-bounds', (_event, data) => {
  applyDevToolsBounds(data, data.visible !== false);
});

ipcMain.handle('detach-devtools', () => {
  destroyDevToolsView();
  return { ok: true };
});

ipcMain.handle('open-detached-devtools', (_event, pageId) => {
  const pageWc = findGuestById(pageId);
  destroyDevToolsView();
  if (!pageWc) return { ok: false };
  try {
    pageWc.openDevTools({ mode: 'detach' });
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('page-context-command', (_event, data) => {
  if (!data || typeof data.action !== 'string') return { ok: false };
  if (data.action === 'copy-text') {
    clipboard.writeText(data.text);
    return { ok: true };
  }
  const page = findGuestById(data.guestId);
  if (!page || page.isDestroyed()) return { ok: false };
  try {
    switch (data.action) {
      case 'copy-image':
        page.copyImageAt(Math.round(data.x), Math.round(data.y));
        return { ok: true };
      case 'download-image':
        page.downloadURL(data.url);
        return { ok: true };
      case 'cut':
        page.cut();
        return { ok: true };
      case 'copy':
        page.copy();
        return { ok: true };
      case 'paste':
        page.paste();
        return { ok: true };
      case 'select-all':
        page.selectAll();
        return { ok: true };
      case 'back':
        if (page.navigationHistory ? page.navigationHistory.canGoBack() : page.canGoBack()) page.goBack();
        return { ok: true };
      case 'forward':
        if (page.navigationHistory ? page.navigationHistory.canGoForward() : page.canGoForward()) page.goForward();
        return { ok: true };
      case 'reload':
        page.reload();
        return { ok: true };
      case 'replace-misspelling':
        if (typeof page.replaceMisspelling === 'function') page.replaceMisspelling(data.text);
        return { ok: true };
      case 'add-to-dictionary':
        page.session?.addWordToSpellCheckerDictionary?.(data.text);
        return { ok: true };
      default:
        return { ok: false };
    }
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('open-local-file-dialog', async event => {
  try {
    const opts = {
      title: 'Ouvrir un fichier local',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Fichiers web et documents', extensions: ['html', 'htm', 'xhtml', 'svg', 'pdf', 'txt', 'md', 'json', 'xml', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'webm', 'mp3', 'wav', 'ogg'] },
        { name: 'Tous les fichiers', extensions: ['*'] }
      ]
    };
    const win = resolveSenderWindow(event);
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths.length) return [];
    return res.filePaths
      .map(p => ({ url: pathToFileURL(p).href, title: path.basename(p), path: p }))
      .filter(item => security.fileURL(item.url));
  } catch (err) {
    console.error('Failed to open local file dialog:', err);
    return [];
  }
});

ipcMain.handle('navigate-guest-local', async (_event, data) => {
  const page = findGuestById(data.id);
  if (!page) return { ok: false };
  page._aeroAllowedFileUrl = data.url;
  try {
    await page.loadURL(data.url);
    return { ok: true };
  } catch (err) {
    if (page._aeroAllowedFileUrl === data.url) page._aeroAllowedFileUrl = null;
    console.error('Failed to load local file:', err);
    return { ok: false };
  }
});

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  try {
    const href = pathToFileURL(path.resolve(filePath)).href;
    if (!security.fileURL(href)) return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      const sendOpen = () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-tab', href);
      };
      if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', sendOpen);
      else sendOpen();
    }
  } catch {}
});

// =============================================
// L’AÉROLOGIE — WINDOWS SHORTCUTS & STANDALONE PWA WINDOWS
// =============================================
function getShortcutDirs() {
  return {
    appDataDir: app.getPath('appData'),
    desktopDir: app.getPath('desktop'),
    iconsDir: path.join(userDataPath, 'aero-app-icons'),
    fallbackIcoPath: path.join(__dirname, 'assets', 'aero-icon.ico')
  };
}

function isPwaPageUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  const a = rawUrl.split(/[?#]/)[0];
  const b = pwaHTMLUrl.split(/[?#]/)[0];
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

const BUILTIN_AERO_APP_IDS = new Set(['calculatrice', 'notes', 'pdf', 'chrono', 'images', 'meteo']);

function parseTrustedEmbeddedAerologieUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'file:') return null;
    const base = pwaHTMLUrl.split(/[?#]/)[0];
    const target = `${u.protocol}//${u.host}${u.pathname}`;
    const samePath = process.platform === 'win32'
      ? target.toLowerCase() === base.toLowerCase()
      : target === base;
    if (!samePath) return null;
    if (u.searchParams.get('embedded') !== '1') return null;
    const appId = String(u.searchParams.get('app') || '').trim().toLowerCase();
    if (!BUILTIN_AERO_APP_IDS.has(appId)) return null;
    return { appId };
  } catch {
    return null;
  }
}

function resolvePwaSender(event) {
  for (const [appId, win] of pwaWindows.entries()) {
    if (!win || win.isDestroyed()) continue;
    if (event.sender === win.webContents &&
        event.senderFrame === win.webContents.mainFrame &&
        isPwaPageUrl(event.senderFrame?.url || '')) {
      return { appId, win, embedded: false };
    }
  }
  const emb = embeddedAerologieGuests.get(event.sender);
  if (emb && event.sender && !event.sender.isDestroyed() &&
      event.senderFrame === event.sender.mainFrame) {
    const parsed = parseTrustedEmbeddedAerologieUrl(event.senderFrame?.url || '');
    if (parsed && parsed.appId === emb.appId) {
      return {
        appId: emb.appId,
        win: (emb.win && !emb.win.isDestroyed()) ? emb.win : mainWindow,
        embedded: true
      };
    }
  }
  return null;
}

function createAerologieAppWindow(appId, { iconPng = undefined } = {}) {
  const meta = aerologieShortcuts.getAppMeta(appId);
  if (!meta) return { ok: false, error: 'invalid-app' };

  const existing = pwaWindows.get(meta.id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return { ok: true, focused: true };
  }

  const dirs = getShortcutDirs();
  const icoPath = aerologieShortcuts.writeAppIco(meta.id, iconPng, {
    iconsDir: dirs.iconsDir,
    nativeImage,
    fallbackIcoPath: dirs.fallbackIcoPath
  });

  const win = new BrowserWindow({
    width: meta.width,
    height: meta.height,
    minWidth: meta.minWidth,
    minHeight: meta.minHeight,
    frame: false,
    show: false,
    backgroundColor: '#000000',
    title: meta.name,
    icon: icoPath || appIconPath,
    webPreferences: {
      preload: path.join(__dirname, 'src', 'pwa-preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      backgroundThrottling: meta.id !== 'chrono',
      webviewTag: meta.kind === 'web',
      partition: 'persist:aero-interface'
    }
  });

  if (process.platform === 'win32' && typeof win.setAppDetails === 'function') {
    const relaunchArgs = aerologieShortcuts.buildRelaunchArgs(meta.id, {
      isPackaged: app.isPackaged,
      repoDir: __dirname
    });
    try {
      win.setAppDetails({
        appId: meta.aumid,
        appIconPath: icoPath || dirs.fallbackIcoPath,
        relaunchCommand: `"${process.execPath}" ${relaunchArgs}`,
        relaunchDisplayName: meta.shortcutName
      });
    } catch {}
  }

  const wc = win.webContents;
  configureHostSession(wc.session);
  if (meta.kind === 'web') {
    attachPageEvents(wc, guests, {
      onGuestSession: configureGuestSession,
      getParentWindow: () => win,
      isPasswordAlreadySaved,
      isSplitActive: () => false,
      onGuestAttach: page => {
        page.on('dom-ready', () => applyGuestOverlayScrollbar(page));
      }
    });
  } else {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (ev, url) => {
      if (!isPwaPageUrl(url)) ev.preventDefault();
    });
  }

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show();
  });

  pwaWindows.set(meta.id, win);
  win.on('closed', () => {
    if (pwaWindows.get(meta.id) === win) pwaWindows.delete(meta.id);
  });

  win.loadFile(pwaHTMLPath, { query: { app: meta.id } }).catch(() => {});
  return { ok: true, focused: false };
}

let aerologieShortcutsCache = null;
let aerologieShortcutsCacheAt = 0;
const AEROLOGIE_SHORTCUTS_CACHE_TTL_MS = 30000;

ipcMain.handle('get-aerologie-shortcuts', () => {
  const now = Date.now();
  if (aerologieShortcutsCache && now - aerologieShortcutsCacheAt < AEROLOGIE_SHORTCUTS_CACHE_TTL_MS) {
    return aerologieShortcutsCache;
  }
  aerologieShortcutsCache = aerologieShortcuts.getAllShortcutStatuses(getShortcutDirs());
  aerologieShortcutsCacheAt = now;
  return aerologieShortcutsCache;
});

ipcMain.handle('set-aerologie-shortcut', (_event, { appId, location, enabled, iconPng }) => {
  aerologieShortcutsCache = null;
  aerologieShortcutsCacheAt = 0;
  if (process.platform !== 'win32') {
    return { ok: false, unsupported: true };
  }
  const dirs = getShortcutDirs();
  return aerologieShortcuts.setShortcut({
    appId,
    location,
    enabled,
    iconPngDataUrl: iconPng,
    appDataDir: dirs.appDataDir,
    desktopDir: dirs.desktopDir,
    iconsDir: dirs.iconsDir,
    fallbackIcoPath: dirs.fallbackIcoPath,
    execPath: process.execPath,
    isPackaged: app.isPackaged,
    repoDir: __dirname,
    nativeImage,
    writeShortcutLink: shell.writeShortcutLink.bind(shell)
  });
});

ipcMain.handle('launch-aerologie-window', (_event, { appId, iconPng }) => {
  return createAerologieAppWindow(appId, { iconPng });
});

nativeIPC.on('pwa-window-action', (event, action) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.embedded || !['minimize', 'maximize', 'close', 'open-in-aero'].includes(action)) return;
  const { appId, win } = ctx;
  if (action === 'minimize') {
    win.minimize();
  } else if (action === 'maximize') {
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  } else if (action === 'close') {
    win.close();
  } else if (action === 'open-in-aero') {
    const sendOpen = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('open-aerologie-app', { appId });
      }
    };
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      preloadStartupData();
      mainWindow.webContents.once('did-finish-load', () => setTimeout(sendOpen, 80));
    } else if (mainWindow.webContents.isLoading()) {
      mainWindow.webContents.once('did-finish-load', sendOpen);
    } else {
      sendOpen();
    }
    win.close();
  }
});

nativeIPC.handle('pwa-load-notes', async event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'notes') return [];
  if (jsonDataCache.notes !== undefined) {
    recordSenderNoteBase(event.sender, jsonDataCache.notes || []);
    return jsonDataCache.notes || [];
  }
  try {
    if (fs.existsSync(notesPath)) {
      const data = await fs.promises.readFile(notesPath, 'utf8');
      const cleaned = security.clean('notes', JSON.parse(data), true) || [];
      jsonDataCache.notes = cleaned;
      recordSenderNoteBase(event.sender, cleaned);
      return cleaned;
    }
    jsonDataCache.notes = [];
    recordSenderNoteBase(event.sender, []);
  } catch (err) {
    console.error('Failed to load notes for PWA:', err);
  }
  return [];
});

nativeIPC.on('pwa-save-notes', (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'notes') return;
  commitAndBroadcastNotes(event.sender, data);
});

// =============================================
// L’AÉROLOGIE — LECTEUR PDF (Local File Read, Dialog & Print)
// =============================================
const PDF_MAX_BYTES = 150 * 1024 * 1024;
const PDF_PRINT_MAX_BYTES = 50 * 1024 * 1024;
const UNC_OR_DEVICE_PATH_RE = /^(?:\\\\|\/\/|\\\?\\|\\\\\.\\)/;
const authorizedPdfPaths = new Set();

function normPdfAuthKey(filePath) {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function authorizeLocalPdfPath(filePath) {
  if (!isValidLocalPdfPath(filePath)) return;
  authorizedPdfPaths.add(normPdfAuthKey(filePath));
}

function isValidLocalPdfPath(filePath) {
  return (
    typeof filePath === 'string' &&
    filePath.length > 0 &&
    filePath.length <= 1024 &&
    !/[\x00-\x1f]/.test(filePath) &&
    !UNC_OR_DEVICE_PATH_RE.test(filePath) &&
    /\.pdf$/i.test(filePath)
  );
}

async function readLocalPdfFile(filePath) {
  if (!isValidLocalPdfPath(filePath)) return { ok: false, error: 'invalid-path' };
  try {
    const resolved = path.resolve(filePath);
    const stat = await fs.promises.stat(resolved);
    if (!stat.isFile()) return { ok: false, error: 'not-a-file' };
    if (stat.size <= 0) return { ok: false, error: 'empty-file' };
    if (stat.size > PDF_MAX_BYTES) return { ok: false, error: 'file-too-large' };
    const buf = await fs.promises.readFile(resolved);
    authorizeLocalPdfPath(resolved);
    return {
      ok: true,
      path: resolved,
      name: path.basename(resolved),
      size: stat.size,
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    };
  } catch (err) {
    return { ok: false, error: err?.code === 'ENOENT' ? 'not-found' : 'read-failed' };
  }
}

async function openPdfDialogForWindow(win) {
  try {
    const opts = {
      title: 'Ouvrir un document PDF',
      properties: ['openFile'],
      filters: [{ name: 'Documents PDF', extensions: ['pdf'] }]
    };
    const res = (win && !win.isDestroyed())
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths.length) {
      return { ok: false, canceled: true };
    }
    return await readLocalPdfFile(res.filePaths[0]);
  } catch {
    return { ok: false, error: 'dialog-failed' };
  }
}

async function getPrintersForWindow(win) {
  try {
    const target = (win && !win.isDestroyed()) ? win.webContents : null;
    if (!target || typeof target.getPrintersAsync !== 'function') return [];
    const list = await target.getPrintersAsync();
    if (!Array.isArray(list)) return [];
    return list.map(p => ({
      name: String(p.name || ''),
      displayName: String(p.displayName || p.name || 'Imprimante'),
      isDefault: Boolean(p.isDefault)
    })).filter(p => p.name);
  } catch {
    return [];
  }
}

async function printPdfDocument(payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'invalid-payload' };

  // Fast, freeze-free direct silent print from rendered PNG pages (Aero OLED print modal)
  if (Array.isArray(payload.pages) && payload.pages.length > 0 && payload.pages.length <= 120) {
    let tempHtml = '';
    try {
      const safePages = payload.pages.filter(p => typeof p === 'string' && /^data:image\/png;base64,[a-z0-9+/=\s]+$/i.test(p));
      if (!safePages.length) return { ok: false, error: 'no-pages' };
      const landscape = Boolean(payload.landscape);
      const imgsHtml = safePages.map((src, i) =>
        `<div class="pg${i === safePages.length - 1 ? ' last' : ''}"><img src="${src}" alt=""></div>`
      ).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${landscape ? 'landscape' : 'portrait'};margin:0}html,body{margin:0;padding:0;background:#fff}.pg{width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;page-break-after:always;break-after:page;overflow:hidden}.pg.last{page-break-after:auto;break-after:auto}img{max-width:100%;max-height:100%;object-fit:contain;display:block}</style></head><body>${imgsHtml}</body></html>`;
      tempHtml = path.join(os.tmpdir(), `aero-pdf-print-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`);
      await fs.promises.writeFile(tempHtml, html, 'utf8');

      return await new Promise(resolve => {
        let cleaned = false;
        const printWin = new BrowserWindow({
          show: false,
          webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            plugins: false
          }
        });
        const allowedPrintUrl = pathToFileURL(tempHtml).href;
        printWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        printWin.webContents.on('will-navigate', (ev, u) => { if (u !== allowedPrintUrl) ev.preventDefault(); });
        printWin.webContents.on('will-redirect', (ev, u) => { if (u !== allowedPrintUrl) ev.preventDefault(); });
        const cleanup = (result) => {
          if (cleaned) return;
          cleaned = true;
          try { if (!printWin.isDestroyed()) printWin.close(); } catch {}
          if (tempHtml) fs.promises.unlink(tempHtml).catch(() => {});
          resolve(result);
        };
        const timer = setTimeout(() => cleanup({ ok: false, error: 'timeout' }), 45000);
        printWin.webContents.once('did-fail-load', () => {
          clearTimeout(timer);
          cleanup({ ok: false, error: 'load-failed' });
        });
        printWin.webContents.once('did-finish-load', () => {
          setTimeout(() => {
            if (printWin.isDestroyed()) {
              clearTimeout(timer);
              return cleanup({ ok: false, error: 'closed' });
            }
            const printOpts = {
              silent: true,
              printBackground: true,
              color: payload.color !== false,
              landscape,
              copies: Number.isSafeInteger(payload.copies) ? Math.max(1, Math.min(99, payload.copies)) : 1
            };
            if (typeof payload.deviceName === 'string' && payload.deviceName.trim()) {
              printOpts.deviceName = payload.deviceName.trim();
            }
            printWin.webContents.print(printOpts, (success, failureReason) => {
              clearTimeout(timer);
              cleanup(success ? { ok: true } : { ok: false, error: failureReason || 'canceled' });
            });
          }, 150);
        });
        printWin.loadURL(pathToFileURL(tempHtml).href).catch(() => {
          clearTimeout(timer);
          cleanup({ ok: false, error: 'load-failed' });
        });
      });
    } catch {
      if (tempHtml) fs.promises.unlink(tempHtml).catch(() => {});
      return { ok: false, error: 'print-failed' };
    }
  }

  let targetPath = '';
  let tempPath = '';
  try {
    if (isValidLocalPdfPath(payload.filePath)) {
      const resolved = path.resolve(payload.filePath);
      const stat = await fs.promises.stat(resolved);
      if (stat.isFile()) targetPath = resolved;
    }
    if (!targetPath && payload.bytes instanceof Uint8Array && payload.bytes.byteLength > 0 && payload.bytes.byteLength <= PDF_PRINT_MAX_BYTES) {
      tempPath = path.join(os.tmpdir(), `aero-pdf-print-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
      await fs.promises.writeFile(tempPath, Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength));
      targetPath = tempPath;
    }
    if (!targetPath) return { ok: false, error: 'no-source' };

    return await new Promise(resolve => {
      let cleaned = false;
      const printWin = new BrowserWindow({
        show: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          plugins: true
        }
      });
      const allowedPrintPdfUrl = pathToFileURL(targetPath).href;
      printWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      printWin.webContents.on('will-navigate', (ev, u) => { if (u !== allowedPrintPdfUrl) ev.preventDefault(); });
      printWin.webContents.on('will-redirect', (ev, u) => { if (u !== allowedPrintPdfUrl) ev.preventDefault(); });
      const cleanup = (result) => {
        if (cleaned) return;
        cleaned = true;
        try { if (!printWin.isDestroyed()) printWin.close(); } catch {}
        if (tempPath) {
          fs.promises.unlink(tempPath).catch(() => {});
        }
        resolve(result);
      };
      const timer = setTimeout(() => cleanup({ ok: false, error: 'timeout' }), 30000);
      printWin.webContents.once('did-fail-load', () => {
        clearTimeout(timer);
        cleanup({ ok: false, error: 'load-failed' });
      });
      printWin.webContents.once('did-finish-load', () => {
        setTimeout(() => {
          if (printWin.isDestroyed()) {
            clearTimeout(timer);
            return cleanup({ ok: false, error: 'closed' });
          }
          printWin.webContents.print({}, (success, failureReason) => {
            clearTimeout(timer);
            cleanup(success ? { ok: true } : { ok: false, error: failureReason || 'canceled' });
          });
        }, 350);
      });
      printWin.loadURL(pathToFileURL(targetPath).href).catch(() => {
        clearTimeout(timer);
        cleanup({ ok: false, error: 'load-failed' });
      });
    });
  } catch {
    if (tempPath) fs.promises.unlink(tempPath).catch(() => {});
    return { ok: false, error: 'print-failed' };
  }
}

ipcMain.handle('pdf-open-dialog', event => openPdfDialogForWindow(resolveSenderWindow(event)));
ipcMain.handle('pdf-read-file', (_event, data) => readLocalPdfFile(data.filePath));
ipcMain.handle('pdf-get-printers', event => getPrintersForWindow(resolveSenderWindow(event)));
ipcMain.handle('pdf-print-file', (_event, data) => printPdfDocument(data));
ipcMain.handle('pdf-save-file', (event, data) => savePdfFileForWindow(resolveSenderWindow(event), data));
ipcMain.handle('pdf-download-file', async (_event, data) => {
  try { return await savePdfBytesToDownloads(data); }
  catch (err) { return { ok: false, error: err?.message || 'write-failed' }; }
});
ipcMain.handle('pdf-pick-merge-files', event => pickMergePdfsForWindow(resolveSenderWindow(event)));
ipcMain.handle('pdf-pick-image-file', event => pickImageForPdfWindow(resolveSenderWindow(event)));

// =============================================
// BROWSER DATA IMPORTER (Arc, Dia, Chrome, Edge, Brave, Firefox, Zen, HTML, CSV)
// =============================================
const detectedImportSources = new Map();
const pickedImportFiles = new Map();
const browserIconCache = new Map();

async function resolveBrowserIconsBatch(sources = []) {
  const icons = new Array(sources.length).fill('');
  const pendingExe = [];

  for (let i = 0; i < sources.length; i++) {
    const ip = sources[i]?._internalPaths || {};
    const iconPath = ip.iconPath || '';
    const exePath = ip.exePath || '';
    if (iconPath) {
      const key = `png:${iconPath.toLowerCase()}`;
      if (browserIconCache.has(key)) {
        icons[i] = browserIconCache.get(key);
      } else {
        let dataUrl = '';
        try {
          if (fs.existsSync(iconPath)) {
            let img = nativeImage.createFromPath(iconPath);
            if (!img.isEmpty()) {
              const sz = img.getSize();
              if (sz.width > 64 || sz.height > 64) img = img.resize({ width: 64, height: 64, quality: 'best' });
              dataUrl = img.toDataURL();
            }
          }
        } catch {}
        browserIconCache.set(key, dataUrl);
        icons[i] = dataUrl;
      }
    } else if (exePath) {
      const key = `exe:${exePath.toLowerCase()}`;
      if (browserIconCache.has(key)) {
        icons[i] = browserIconCache.get(key);
      } else {
        pendingExe.push({ idx: i, exePath, key });
      }
    }
  }

  if (pendingExe.length) {
    const extracted = await browserImporter.extractWindowsExeIcons(pendingExe.map(p => p.exePath));
    for (const item of pendingExe) {
      let dataUrl = extracted.get(item.exePath.toLowerCase()) || '';
      if (!dataUrl && fs.existsSync(item.exePath)) {
        try {
          const img = await app.getFileIcon(item.exePath, { size: 'normal' });
          if (img && !img.isEmpty()) dataUrl = img.toDataURL();
        } catch {}
      }
      browserIconCache.set(item.key, dataUrl);
      icons[item.idx] = dataUrl;
    }
  }

  return icons;
}

function sanitizeImportSourceSummary(src, iconDataUrl = '') {
  return {
    id: src.id,
    browserId: src.browserId,
    browserName: src.browserName,
    profileName: src.profileName,
    kind: src.kind,
    diaEncryptedNotice: Boolean(src.diaEncryptedNotice),
    iconDataUrl: typeof iconDataUrl === 'string' && /^data:image\//i.test(iconDataUrl) ? iconDataUrl : '',
    capabilities: { ...src.capabilities }
  };
}

function buildImportPreviewResponse(extra, bundle) {
  return {
    ok: true,
    ...extra,
    diaEncryptedNotice: Boolean(bundle.diaEncryptedNotice),
    stats: bundle.stats,
    spaceList: bundle.spaceList || []
  };
}

ipcMain.handle('import-detect-browsers', async () => {
  detectedImportSources.clear();
  try {
    const list = await browserImporter.detectInstalledBrowsers();
    for (const src of list) detectedImportSources.set(src.id, src);
    const icons = await resolveBrowserIconsBatch(list);
    return {
      ok: true,
      sources: list.map((src, i) => sanitizeImportSourceSummary(src, icons[i]))
    };
  } catch (e) {
    return { ok: false, error: 'detect-failed', sources: [] };
  }
});

ipcMain.handle('import-preview-source', async (_event, data) => {
  const src = detectedImportSources.get(data.sourceId);
  if (!src) return { ok: false, error: 'unknown-source' };
  try {
    const bundle = await browserImporter.loadSourceBundle(src, {
      security,
      rootFoldersAsSpaces: Boolean(data.rootFoldersAsSpaces),
      includeHistory: true,
      passwordMode: 'count'
    });
    return buildImportPreviewResponse({
      sourceId: src.id,
      browserId: src.browserId,
      browserName: src.browserName,
      profileName: src.profileName,
      kind: src.kind,
      format: src.kind,
      formatLabel: src.kind === 'arc' ? 'Arc · StorableSidebar.json' : (src.kind === 'dia' ? 'Dia' : src.browserName)
    }, bundle);
  } catch {
    return { ok: false, error: 'preview-failed' };
  }
});

ipcMain.handle('import-pick-file', async (event, data) => {
  try {
    const opts = {
      title: 'Importer un fichier de navigateur',
      properties: ['openFile'],
      filters: [
        { name: 'Fichiers pris en charge', extensions: ['json', 'html', 'htm', 'csv'] },
        { name: 'Favoris Chromium (sans extension)', extensions: ['*'] }
      ]
    };
    const win = resolveSenderWindow(event);
    const res = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const filePath = res.filePaths[0];
    const parsed = browserImporter.parseImportedFile(filePath, {
      security,
      rootFoldersAsSpaces: Boolean(data && data.rootFoldersAsSpaces)
    });
    if (!parsed) return { ok: false, error: 'unsupported-file' };
    const fileToken = 'impfile_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    pickedImportFiles.set(fileToken, { filePath, fileName: parsed.fileName, format: parsed.format });
    while (pickedImportFiles.size > 8) {
      const oldest = pickedImportFiles.keys().next().value;
      pickedImportFiles.delete(oldest);
    }
    return buildImportPreviewResponse({
      fileToken,
      fileName: parsed.fileName,
      format: parsed.format,
      formatLabel: parsed.formatLabel,
      kind: parsed.format === 'arc-json' ? 'arc' : (parsed.format === 'passwords-csv' ? 'csv' : 'file')
    }, parsed);
  } catch {
    return { ok: false, error: 'pick-failed' };
  }
});

ipcMain.handle('import-execute', async (_event, data) => {
  const opts = data.options || {};
  let bundle = null;

  if (data.sourceId) {
    const src = detectedImportSources.get(data.sourceId);
    if (!src) return { ok: false, error: 'unknown-source' };
    bundle = await browserImporter.loadSourceBundle(src, {
      security,
      rootFoldersAsSpaces: Boolean(opts.rootFoldersAsSpaces),
      includeHistory: opts.history !== false,
      passwordMode: opts.passwords ? 'decrypt' : 'none'
    });
  } else if (data.fileToken) {
    const rec = pickedImportFiles.get(data.fileToken);
    if (!rec) return { ok: false, error: 'unknown-file' };
    bundle = browserImporter.parseImportedFile(rec.filePath, {
      security,
      rootFoldersAsSpaces: Boolean(opts.rootFoldersAsSpaces)
    });
  }

  if (!bundle) return { ok: false, error: 'load-failed' };

  // Save imported passwords directly in main process (safeStorage encrypted vault)
  let passwordsImported = 0;
  if (opts.passwords && Array.isArray(bundle.passwords) && bundle.passwords.length) {
    const vault = await loadPasswordVault();
    const now = Date.now();
    for (const item of bundle.passwords) {
      const host = normalizeVaultHost(item.host);
      if (!host || !item.password) continue;
      const username = String(item.username || '').trim().slice(0, 320);
      const exists = vault.find(v => v.host === host && v.username === username);
      if (exists) continue;
      vault.unshift({
        id: 'pwd_' + Math.random().toString(36).slice(2, 10) + now.toString(36).slice(-4),
        host,
        url: item.url && security.webURL(item.url) ? item.url : '',
        username,
        password: String(item.password).slice(0, 1024),
        note: String(item.note || '').slice(0, 500),
        updatedAt: now
      });
      passwordsImported++;
    }
    if (passwordsImported > 0) await savePasswordVault();
  }

  const outSpaces = opts.spaces !== false ? bundle.spaces : [];
  const outFolders = opts.folders !== false ? bundle.folders : [];
  const outFavorites = opts.favorites !== false ? bundle.favorites : [];
  const outPinnedTabs = opts.folders !== false ? bundle.pinnedTabs : [];
  const outOpenTabs = opts.openTabs === true ? bundle.openTabs : [];
  const outHistory = opts.history !== false ? bundle.history : [];

  return {
    ok: true,
    payload: {
      spaces: outSpaces,
      folders: outFolders,
      favorites: outFavorites,
      pinnedTabs: outPinnedTabs,
      openTabs: outOpenTabs,
      history: outHistory
    },
    stats: {
      spaces: outSpaces.length,
      folders: outFolders.length,
      subfolders: outFolders.filter(f => Boolean(f.parentTempId)).length,
      favorites: outFavorites.length,
      pinnedTabs: outPinnedTabs.length,
      openTabs: outOpenTabs.length,
      history: outHistory.length,
      passwords: passwordsImported
    }
  };
});

const PDF_IMG_MAX_BYTES = 25 * 1024 * 1024;
const PDF_IMG_MIMES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

async function savePdfFileForWindow(win, payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'invalid-payload' };
  if (!(payload.bytes instanceof Uint8Array) || payload.bytes.byteLength <= 0 || payload.bytes.byteLength > PDF_MAX_BYTES) {
    return { ok: false, error: 'invalid-bytes' };
  }
  try {
    let targetPath = '';
    if (!payload.saveAs && isValidLocalPdfPath(payload.filePath)) {
      const candidate = path.resolve(payload.filePath);
      const parentDir = path.dirname(candidate);
      if (authorizedPdfPaths.has(normPdfAuthKey(candidate)) && fs.existsSync(parentDir)) {
        targetPath = candidate;
      }
    }
    if (!targetPath) {
      const rawName = typeof payload.defaultName === 'string' && payload.defaultName.trim()
        ? security.safeFilename(payload.defaultName.trim())
        : 'document.pdf';
      const defaultName = /\.pdf$/i.test(rawName) ? rawName : `${rawName}.pdf`;
      const opts = {
        title: 'Enregistrer le PDF',
        defaultPath: defaultName,
        filters: [{ name: 'Documents PDF', extensions: ['pdf'] }]
      };
      const res = (win && !win.isDestroyed())
        ? await dialog.showSaveDialog(win, opts)
        : await dialog.showSaveDialog(opts);
      if (res.canceled || !res.filePath) return { ok: false, canceled: true };
      targetPath = /\.pdf$/i.test(res.filePath) ? res.filePath : `${res.filePath}.pdf`;
    }
    const resolved = path.resolve(targetPath);
    const outBuf = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
    await fs.promises.writeFile(resolved, outBuf);
    authorizeLocalPdfPath(resolved);
    return { ok: true, path: resolved, name: path.basename(resolved), size: outBuf.length };
  } catch {
    return { ok: false, error: 'save-failed' };
  }
}

async function pickMergePdfsForWindow(win) {
  try {
    const opts = {
      title: 'Fusionner des fichiers PDF',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Documents PDF', extensions: ['pdf'] }]
    };
    const res = (win && !win.isDestroyed())
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths.length) {
      return { ok: false, canceled: true };
    }
    const files = [];
    let totalBytes = 0;
    for (const p of res.filePaths) {
      const loaded = await readLocalPdfFile(p);
      if (loaded && loaded.ok && loaded.bytes) {
        totalBytes += loaded.bytes.byteLength;
        if (totalBytes > PDF_MAX_BYTES) return { ok: false, error: 'total-too-large' };
        files.push(loaded);
      }
    }
    if (!files.length) return { ok: false, error: 'no-valid-files' };
    return { ok: true, files };
  } catch {
    return { ok: false, error: 'dialog-failed' };
  }
}

async function pickImageForPdfWindow(win) {
  try {
    const opts = {
      title: 'Insérer une image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    };
    const res = (win && !win.isDestroyed())
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths.length) {
      return { ok: false, canceled: true };
    }
    const resolved = path.resolve(res.filePaths[0]);
    const ext = path.extname(resolved).toLowerCase();
    const mime = PDF_IMG_MIMES[ext];
    if (!mime) return { ok: false, error: 'unsupported-type' };
    const stat = await fs.promises.stat(resolved);
    if (!stat.isFile() || stat.size <= 0 || stat.size > PDF_IMG_MAX_BYTES) {
      return { ok: false, error: 'invalid-size' };
    }
    const buf = await fs.promises.readFile(resolved);
    return {
      ok: true,
      name: path.basename(resolved),
      mime,
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    };
  } catch {
    return { ok: false, error: 'dialog-failed' };
  }
}

nativeIPC.handle('pwa-pdf-open-dialog', async event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  return openPdfDialogForWindow(ctx.win);
});

nativeIPC.handle('pwa-pdf-read-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  if (!data || typeof data !== 'object' || !isValidLocalPdfPath(data.filePath)) {
    return { ok: false, error: 'invalid-path' };
  }
  return readLocalPdfFile(data.filePath);
});

nativeIPC.handle('pwa-pdf-get-printers', async event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return [];
  return getPrintersForWindow(ctx.win);
});

nativeIPC.handle('pwa-pdf-print-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  if (!data || typeof data !== 'object') return { ok: false, error: 'invalid-payload' };
  const hasPath = isValidLocalPdfPath(data.filePath);
  const hasBytes = data.bytes instanceof Uint8Array && data.bytes.byteLength > 0 && data.bytes.byteLength <= PDF_PRINT_MAX_BYTES;
  const hasPages = Array.isArray(data.pages) && data.pages.length >= 1 && data.pages.length <= 120 &&
    data.pages.every(p => typeof p === 'string' && p.length <= 15 * 1024 * 1024 && /^data:image\/png;base64,[a-z0-9+/=\s]+$/i.test(p));
  if (!hasPath && !hasBytes && !hasPages) return { ok: false, error: 'invalid-payload' };
  return printPdfDocument(data);
});

nativeIPC.handle('pwa-pdf-save-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  if (!data || typeof data !== 'object' || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > PDF_MAX_BYTES) {
    return { ok: false, error: 'invalid-payload' };
  }
  if (data.filePath !== undefined && data.filePath !== '' && !isValidLocalPdfPath(data.filePath)) {
    return { ok: false, error: 'invalid-path' };
  }
  return savePdfFileForWindow(ctx.win, data);
});

nativeIPC.handle('pwa-pdf-download-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  if (!data || typeof data !== 'object' || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > PDF_MAX_BYTES) {
    return { ok: false, error: 'invalid-payload' };
  }
  try { return await savePdfBytesToDownloads(data); }
  catch (err) { return { ok: false, error: err?.message || 'write-failed' }; }
});

nativeIPC.handle('pwa-pdf-pick-merge-files', async event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  return pickMergePdfsForWindow(ctx.win);
});

nativeIPC.handle('pwa-pdf-pick-image-file', async event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'pdf') return { ok: false, error: 'unauthorized' };
  return pickImageForPdfWindow(ctx.win);
});

const IMAGE_SAVE_MAX_BYTES = 100 * 1024 * 1024;
const IMAGE_CLIPBOARD_MAX_BYTES = 50 * 1024 * 1024;
const IMAGE_ALLOWED_EXTS = new Set(['webp', 'jpg', 'jpeg', 'png', 'ico']);

function normalizeImageExt(rawExt, rawName = '') {
  const extCand = String(rawExt || '').trim().toLowerCase().replace(/^\./, '');
  if (IMAGE_ALLOWED_EXTS.has(extCand)) return extCand === 'jpeg' ? 'jpg' : extCand;
  const m = String(rawName || '').match(/\.([a-z0-9]+)$/i);
  if (m) {
    const fromName = m[1].toLowerCase();
    if (IMAGE_ALLOWED_EXTS.has(fromName)) return fromName === 'jpeg' ? 'jpg' : fromName;
  }
  return 'png';
}

function imageFilterForExt(ext) {
  const map = {
    webp: { name: 'Image WebP', extensions: ['webp'] },
    jpg: { name: 'Image JPEG', extensions: ['jpg', 'jpeg'] },
    png: { name: 'Image PNG', extensions: ['png'] },
    ico: { name: 'Icône ICO', extensions: ['ico'] }
  };
  return map[ext] ? [map[ext]] : [{ name: 'Images', extensions: ['webp', 'jpg', 'jpeg', 'png', 'ico'] }];
}

async function saveImageFileForWindow(win, payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'invalid-payload' };
  if (!(payload.bytes instanceof Uint8Array) || payload.bytes.byteLength <= 0 || payload.bytes.byteLength > IMAGE_SAVE_MAX_BYTES) {
    return { ok: false, error: 'invalid-bytes' };
  }
  try {
    const ext = normalizeImageExt(payload.ext, payload.defaultName);
    let rawName = typeof payload.defaultName === 'string' && payload.defaultName.trim()
      ? security.safeFilename(payload.defaultName.trim())
      : `image.${ext}`;
    if (!/\.(webp|jpe?g|png|ico)$/i.test(rawName)) rawName = `${rawName}.${ext}`;

    const dlDir = getDownloadDir();
    let targetPath = '';
    if (payload.saveAs === false) {
      targetPath = resolveUniqueSavePath(dlDir, rawName);
    } else {
      const opts = {
        title: 'Exporter l’image',
        defaultPath: path.join(dlDir, rawName),
        filters: imageFilterForExt(ext)
      };
      const res = (win && !win.isDestroyed())
        ? await dialog.showSaveDialog(win, opts)
        : await dialog.showSaveDialog(opts);
      if (res.canceled || !res.filePath) return { ok: false, canceled: true };
      targetPath = /\.(webp|jpe?g|png|ico)$/i.test(res.filePath) ? res.filePath : `${res.filePath}.${ext}`;
    }

    const resolved = path.resolve(targetPath);
    const outBuf = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
    await fs.promises.writeFile(resolved, outBuf);
    const finalName = path.basename(resolved);
    const entry = {
      id: 'dl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      filename: finalName,
      savePath: resolved,
      totalBytes: outBuf.byteLength,
      receivedBytes: outBuf.byteLength,
      paused: false,
      state: 'completed',
      startTime: Date.now()
    };
    downloads.unshift(entry);
    saveDownloadsToDisk();
    sendDownloadUpdate(entry);
    return { ok: true, path: resolved, name: finalName };
  } catch (err) {
    return { ok: false, error: err?.message || 'write-failed' };
  }
}

function copyImageBytesToClipboard(payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'invalid-payload' };
  if (!(payload.bytes instanceof Uint8Array) || payload.bytes.byteLength <= 0 || payload.bytes.byteLength > IMAGE_CLIPBOARD_MAX_BYTES) {
    return { ok: false, error: 'invalid-bytes' };
  }
  try {
    const buf = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
    const img = nativeImage.createFromBuffer(buf);
    if (!img || img.isEmpty()) return { ok: false, error: 'invalid-image' };
    clipboard.writeImage(img);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'clipboard-failed' };
  }
}

const IMAGE_FILE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|ico|avif|jfif)$/i;
const IMAGE_MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  avif: 'image/avif'
};

function isValidLocalImagePath(filePath) {
  return (
    typeof filePath === 'string' &&
    filePath.length > 0 &&
    filePath.length <= 1024 &&
    !/[\x00-\x1f]/.test(filePath) &&
    !UNC_OR_DEVICE_PATH_RE.test(filePath) &&
    IMAGE_FILE_EXT_RE.test(filePath)
  );
}

async function readLocalImageFile(filePath) {
  if (!isValidLocalImagePath(filePath)) return { ok: false, error: 'invalid-path' };
  try {
    const resolved = path.resolve(filePath);
    const stat = await fs.promises.stat(resolved);
    if (!stat.isFile()) return { ok: false, error: 'not-a-file' };
    if (stat.size <= 0) return { ok: false, error: 'empty-file' };
    if (stat.size > IMAGE_SAVE_MAX_BYTES) return { ok: false, error: 'file-too-large' };
    const buf = await fs.promises.readFile(resolved);
    const ext = (path.extname(resolved).replace(/^\./, '') || 'png').toLowerCase();
    return {
      ok: true,
      path: resolved,
      name: path.basename(resolved),
      size: stat.size,
      mime: IMAGE_MIME_BY_EXT[ext] || 'image/png',
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    };
  } catch (err) {
    return { ok: false, error: err?.code === 'ENOENT' ? 'not-found' : 'read-failed' };
  }
}

function readImageFromClipboard() {
  try {
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) return { ok: false, empty: true };
    const buf = img.toPNG();
    if (!buf || !buf.byteLength) return { ok: false, empty: true };
    return {
      ok: true,
      name: 'Presse-papiers.png',
      size: buf.byteLength,
      mime: 'image/png',
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'clipboard-failed' };
  }
}

ipcMain.handle('image-save-file', (event, data) => saveImageFileForWindow(resolveSenderWindow(event), data));
ipcMain.handle('image-copy-clipboard', (_event, data) => copyImageBytesToClipboard(data));
ipcMain.handle('image-read-file', (_event, data) => readLocalImageFile(data?.filePath));
ipcMain.handle('image-read-clipboard', () => readImageFromClipboard());

nativeIPC.handle('pwa-image-save-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'images') return { ok: false, error: 'unauthorized' };
  if (!data || typeof data !== 'object' || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength <= 0 || data.bytes.byteLength > IMAGE_SAVE_MAX_BYTES) {
    return { ok: false, error: 'invalid-bytes' };
  }
  if (data.defaultName !== undefined && (typeof data.defaultName !== 'string' || data.defaultName.length > 255 || /[\x00-\x1f]/.test(data.defaultName))) {
    return { ok: false, error: 'invalid-name' };
  }
  if (data.ext !== undefined && !IMAGE_ALLOWED_EXTS.has(String(data.ext).toLowerCase())) {
    return { ok: false, error: 'invalid-ext' };
  }
  if (data.saveAs !== undefined && typeof data.saveAs !== 'boolean') {
    return { ok: false, error: 'invalid-save-as' };
  }
  return saveImageFileForWindow(ctx.win, data);
});

nativeIPC.handle('pwa-image-copy-clipboard', (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'images') return { ok: false, error: 'unauthorized' };
  return copyImageBytesToClipboard(data);
});

nativeIPC.handle('pwa-image-read-file', async (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'images') return { ok: false, error: 'unauthorized' };
  return readLocalImageFile(data?.filePath);
});

nativeIPC.handle('pwa-image-read-clipboard', event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'images') return { ok: false, error: 'unauthorized' };
  return readImageFromClipboard();
});

ipcMain.handle('weather-search', (_event, { query }) => weatherService.searchCities(query));
ipcMain.handle('weather-forecast', (_event, { lat, lon }) => weatherService.fetchForecast(lat, lon));
ipcMain.handle('weather-locate', () => weatherService.locateCurrentCity());

nativeIPC.handle('pwa-weather-search', (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'meteo') return { ok: false, error: 'unauthorized', results: [] };
  const q = typeof data?.query === 'string' ? data.query.trim() : '';
  if (q.length < 2 || q.length > 120) return { ok: true, results: [] };
  return weatherService.searchCities(q);
});

nativeIPC.handle('pwa-weather-forecast', (event, data) => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'meteo') return { ok: false, error: 'unauthorized' };
  const lat = Number(data?.lat);
  const lon = Number(data?.lon);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return { ok: false, error: 'Coordonnées invalides' };
  }
  return weatherService.fetchForecast(lat, lon);
});

nativeIPC.handle('pwa-weather-locate', event => {
  const ctx = resolvePwaSender(event);
  if (!ctx || ctx.appId !== 'meteo') return { ok: false, error: 'unauthorized' };
  return weatherService.locateCurrentCity();
});

// =============================================
// APP LIFECYCLE
// =============================================
const isTempProfile = userDataPath.toLowerCase().startsWith(app.getPath('temp').toLowerCase());
const gotSingleLock = isTempProfile ? true : app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  if (!isTempProfile) {
    app.on('second-instance', (_event, argv) => {
      const cliApp = aerologieShortcuts.parseCliAerologieApp(argv);
      if (cliApp) {
        createAerologieAppWindow(cliApp.id);
        return;
      }
      const cliUrl = argv.slice(1).find(arg => /^https?:\/\//i.test(arg) && security.webURL(arg));
      const cliFileUrl = resolveCliLocalFile(argv);
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
        preloadStartupData();
      } else {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
      const targetUrl = cliFileUrl || cliUrl || '';
      if (targetUrl && mainWindow && !mainWindow.isDestroyed()) {
        const sendTarget = () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('open-tab', targetUrl);
          }
        };
        if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', sendTarget);
        else sendTarget();
      }
    });
  }

  app.whenReady().then(() => {
    ensureAiKeyHydrated().catch(() => {});
    loadPasswordVault().catch(() => {});
    BUILT_IN_PATTERNS.forEach(p => blockPatterns.add(p));
    configureGuestSession(session.defaultSession);
    preconnectOrigin(session.defaultSession, searchEngineOriginFor(initialSettings?.searchEngine));
    const cliAeroApp = aerologieShortcuts.parseCliAerologieApp(process.argv);
    if (cliAeroApp) {
      createAerologieAppWindow(cliAeroApp.id);
    } else {
      createWindow();
      preloadStartupData();
    }
    loadBlocklistAsync();
    downloadsReadyPromise = loadDownloadsHistoryAsync();
    console.log(`AdBlocker active with ${blockPatterns.size} patterns (Level: ${adBlockerLevel})`);

    if (!cliAeroApp && Array.isArray(initialSettings?.extensions) && initialSettings.extensions.length) {
      Promise.allSettled(
        initialSettings.extensions
          .filter(dir =>
            typeof dir === 'string' &&
            !UNC_OR_DEVICE_PATH_RE.test(dir) &&
            path.isAbsolute(dir) &&
            fs.existsSync(path.join(dir, 'manifest.json'))
          )
          .map(dir => extStore().loadExtension(dir, { allowFileAccess: false }))
      ).catch(() => {});
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
