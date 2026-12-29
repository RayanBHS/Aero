// =============================================
// AERO BROWSER — Daily-Driver Features Module
// (Extensions toolbar, top-bar folders, reader mode,
//  translate, per-site shield controls, autofill,
//  default browser, full backup & HTML5 fullscreen)
// =============================================

let dailyFeaturesWired = false;
let readerFontSize = 17;
let readerTheme = 'dark';
let lastSiteInfoOrigin = '';

const AUTOFILL_FIELD_MAP = [
  ['autofill-name', 'fullName'],
  ['autofill-email', 'email'],
  ['autofill-phone', 'phone'],
  ['autofill-address', 'address'],
  ['autofill-city', 'city'],
  ['autofill-postal', 'postalCode'],
  ['autofill-country', 'country']
];

function getActiveGuestInfo() {
  const panel = typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left';
  const tab = state.tabs.find(t => t.id === state.activeTabId[panel]) || null;
  const wv = typeof getActiveWebview === 'function' ? getActiveWebview(panel) : null;
  let guestId = null;
  if (wv) {
    try { guestId = wv.getWebContentsId(); } catch {}
  }
  return { panel, tab, wv, guestId };
}

// =============================================
// 1. EXTENSION TOOLBAR ICONS, URL MATCHING & POPUPS
// =============================================
let installedExtensionsCache = [];

function isGlobalExtPattern(pattern) {
  const p = String(pattern || '').trim().toLowerCase();
  if (!p) return false;
  if (p === '<all_urls>') return true;
  const m = p.match(/^(\*|https?):\/\/([^/]+)\//);
  return Boolean(m && m[2] === '*');
}

function matchChromeUrlPattern(pattern, parsedUrl) {
  const p = String(pattern || '').trim();
  if (!p || !parsedUrl) return false;
  if (p === '<all_urls>') return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
  const m = p.match(/^(\*|https?):\/\/([^/]+)(\/.*)$/i);
  if (!m) return false;
  const scheme = m[1].toLowerCase();
  const hostPat = m[2].toLowerCase();
  const pathPat = m[3];
  const urlScheme = parsedUrl.protocol.slice(0, -1).toLowerCase();
  if (scheme !== '*' && scheme !== urlScheme) return false;
  if (scheme === '*' && urlScheme !== 'http' && urlScheme !== 'https') return false;
  const host = parsedUrl.hostname.toLowerCase();
  if (hostPat !== '*') {
    if (hostPat.startsWith('*.')) {
      const domain = hostPat.slice(2);
      if (!domain || (host !== domain && !host.endsWith('.' + domain))) return false;
    } else if (host !== hostPat) {
      return false;
    }
  }
  const targetPath = (parsedUrl.pathname || '/') + (parsedUrl.search || '');
  const escaped = pathPat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped + '$', 'i').test(targetPath);
}

function getExtensionsForUrl(rawUrl) {
  if (!Array.isArray(installedExtensionsCache) || !installedExtensionsCache.length) return [];
  if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) return [];
  let parsed;
  try { parsed = new URL(rawUrl); } catch { return []; }
  const specificMatches = [];
  const globalMatches = [];
  for (const ext of installedExtensionsCache) {
    if (!ext || !Array.isArray(ext.matches) || !ext.matches.length) continue;
    const specificPats = ext.matches.filter(p => !isGlobalExtPattern(p));
    if (specificPats.length) {
      if (specificPats.some(p => matchChromeUrlPattern(p, parsed))) specificMatches.push(ext);
    } else if (ext.matches.some(p => isGlobalExtPattern(p) && matchChromeUrlPattern(p, parsed))) {
      globalMatches.push(ext);
    }
  }
  return [...specificMatches, ...globalMatches];
}

async function openExtensionSurface(ext, { x, y, mode = 'popup' } = {}) {
  if (!ext || !window.api?.invoke) return;
  const payload = { extId: ext.id, mode: mode === 'options' ? 'options' : 'popup' };
  if (Number.isFinite(x)) payload.x = Math.round(x);
  if (Number.isFinite(y)) payload.y = Math.round(y);
  const res = await window.api.invoke('open-extension-popup', payload).catch(() => null);
  if (res && res.reason === 'no-popup') {
    if (typeof openSettingsModal === 'function') openSettingsModal('advanced');
    if (typeof showToast === 'function') showToast(`${ext.name} n’a pas de popup intégrée`);
  }
}

async function refreshExtensionToolbar() {
  if (!window.api?.invoke) return;
  let list = [];
  try {
    const res = await window.api.invoke('list-extensions');
    if (Array.isArray(res)) list = res;
  } catch {}
  installedExtensionsCache = list;
}

// =============================================
// 2. TOP-BAR PINNED FOLDERS POPOVER
// =============================================
function syncTopFoldersButton() {
  const btn = document.getElementById('top-folders-btn');
  if (!btn) return;
  const hasFolders = Array.isArray(state.folders) && state.folders.some(f => f.space === state.activeSpace);
  const hasPinnedInFolder = Array.isArray(state.tabs) && state.tabs.some(t => t.space === state.activeSpace && !t.favorite && t.pinned);
  btn.classList.toggle('hidden', !(hasFolders || hasPinnedInFolder));
}

function renderTopFoldersPopover(rootFolderId = null) {
  const panel = document.getElementById('top-folders-popover');
  const titleEl = panel?.querySelector('.popover-title');
  const body = document.getElementById('top-folders-list');
  if (!body) return;
  body.innerHTML = '';

  const spaceFolders = (state.folders || []).filter(f => f.space === state.activeSpace);
  const spacePinned = (state.tabs || []).filter(t => t.space === state.activeSpace && !t.favorite && t.pinned);
  const targetFolder = rootFolderId ? spaceFolders.find(f => f.id === rootFolderId) : null;

  if (titleEl) {
    titleEl.textContent = targetFolder ? (targetFolder.name || 'Dossier') : 'Dossiers épinglés';
  }

  if (!targetFolder && !spaceFolders.length && !spacePinned.length) {
    body.innerHTML = '<div class="popover-empty">Aucun dossier ou onglet épinglé dans cet espace</div>';
    return;
  }

  const visited = new Set();
  const folderSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const chevSvg = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

  const appendTabRow = (tab, depth) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'top-folder-tab-row';
    row.dataset.depth = String(Math.min(depth, 5));
    row.classList.toggle('is-active', state.activeTabId[getFocusedPanel()] === tab.id);

    const fav = document.createElement('span');
    fav.className = 'top-folder-fav';
    if (tab.favicon) {
      const img = document.createElement('img');
      img.src = tab.favicon;
      img.alt = '';
      fav.appendChild(img);
    } else if (typeof defaultFavSVG === 'function') {
      fav.innerHTML = defaultFavSVG(tab);
    }
    const txt = document.createElement('span');
    txt.className = 'top-folder-label';
    txt.textContent = tab.title || tab.url;

    row.append(fav, txt);
    row.addEventListener('click', () => {
      selectTab(tab.id);
      closeAllPopovers();
    });
    row.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      closeAllPopovers();
      if (typeof showContextMenu === 'function') showContextMenu(e, tab.id);
    });
    body.appendChild(row);
  };

  const appendFolderNode = (folder, depth) => {
    if (visited.has(folder.id)) return;
    visited.add(folder.id);

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'top-folder-row';
    row.dataset.depth = String(Math.min(depth, 5));
    const chev = document.createElement('span');
    chev.className = `top-folder-chev${folder.collapsed ? ' is-collapsed' : ''}`;
    chev.innerHTML = chevSvg;
    const ico = document.createElement('span');
    ico.className = 'top-folder-ico';
    ico.innerHTML = folderSvg;
    const lbl = document.createElement('span');
    lbl.className = 'top-folder-label';
    lbl.textContent = folder.name || 'Dossier';
    row.append(chev, ico, lbl);
    row.addEventListener('click', e => {
      e.stopPropagation();
      folder.collapsed = !folder.collapsed;
      if (typeof saveFolders === 'function') saveFolders();
      renderTopFoldersPopover(targetFolder ? targetFolder.id : null);
    });
    row.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      closeAllPopovers();
      if (typeof showContextMenu === 'function') showContextMenu(e, null, folder.id);
    });
    body.appendChild(row);

    if (folder.collapsed) return;
    const children = spaceFolders.filter(f => f.parentId === folder.id);
    for (const child of children) appendFolderNode(child, depth + 1);
    const tabsHere = spacePinned.filter(t => t.folderId === folder.id);
    for (const t of tabsHere) appendTabRow(t, depth + 1);
  };

  if (targetFolder) {
    const children = spaceFolders.filter(f => f.parentId === targetFolder.id);
    const tabsHere = spacePinned.filter(t => t.folderId === targetFolder.id);
    if (!children.length && !tabsHere.length) {
      body.innerHTML = '<div class="popover-empty">Dossier vide</div>';
      return;
    }
    for (const child of children) appendFolderNode(child, 0);
    for (const t of tabsHere) appendTabRow(t, 0);
    return;
  }

  const roots = spaceFolders.filter(f => !f.parentId || !spaceFolders.some(p => p.id === f.parentId));
  for (const r of roots) appendFolderNode(r, 0);
  const rootPinned = spacePinned.filter(t => !t.folderId || !spaceFolders.some(f => f.id === t.folderId));
  for (const t of rootPinned) appendTabRow(t, 0);
}

// =============================================
// 3. READER MODE & 1-CLICK TRANSLATE
// =============================================
function applyReaderAppearance() {
  const ov = document.getElementById('reader-mode-overlay');
  if (!ov) return;
  ov.dataset.readerTheme = readerTheme;
  const article = document.getElementById('reader-article-content');
  if (article) article.style.setProperty('--reader-size', `${readerFontSize}px`);
  ov.querySelectorAll('.reader-theme-pill').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.readerTheme === readerTheme);
  });
}

function closeReaderMode() {
  const ov = document.getElementById('reader-mode-overlay');
  if (ov) ov.classList.add('hidden');
}

async function openReaderMode(explicitGuestId = null) {
  const { tab, guestId } = getActiveGuestInfo();
  const targetId = Number.isSafeInteger(explicitGuestId) ? explicitGuestId : guestId;
  if (!targetId || (tab && !/^https?:\/\//i.test(tab.url || ''))) {
    if (typeof showToast === 'function') showToast('Le mode lecture nécessite une page web');
    return;
  }
  const ov = document.getElementById('reader-mode-overlay');
  const content = document.getElementById('reader-article-content');
  const titleEl = document.getElementById('reader-title-bar');
  if (!ov || !content) return;

  content.innerHTML = '<p class="reader-loading">Extraction de l’article…</p>';
  if (titleEl) titleEl.textContent = 'Mode lecture';
  ov.classList.remove('hidden');
  applyReaderAppearance();

  const data = await window.api.invoke('query-reader-article', targetId).catch(() => null);
  if (!data || !Array.isArray(data.blocks) || data.blocks.length === 0) {
    content.innerHTML = '<p class="reader-loading">Aucun contenu d’article détecté sur cette page.</p>';
    return;
  }

  content.innerHTML = '';
  if (titleEl) titleEl.textContent = data.siteName || 'Mode lecture';

  const metaWrap = document.createElement('header');
  metaWrap.className = 'reader-header';
  if (data.siteName) {
    const site = document.createElement('div');
    site.className = 'reader-site';
    site.textContent = data.siteName;
    metaWrap.appendChild(site);
  }
  if (data.title) {
    const h1 = document.createElement('h1');
    h1.className = 'reader-h1';
    h1.textContent = data.title;
    metaWrap.appendChild(h1);
  }
  if (data.byline) {
    const by = document.createElement('div');
    by.className = 'reader-byline';
    by.textContent = data.byline;
    metaWrap.appendChild(by);
  }
  content.appendChild(metaWrap);

  for (const b of data.blocks) {
    if (!b || !b.type) continue;
    if (b.type === 'img' && b.src && /^https?:\/\//i.test(b.src)) {
      const fig = document.createElement('figure');
      fig.className = 'reader-figure';
      const img = document.createElement('img');
      img.src = b.src;
      img.alt = b.alt || '';
      img.loading = 'lazy';
      fig.appendChild(img);
      content.appendChild(fig);
    } else if (['h2', 'h3', 'p', 'blockquote', 'li'].includes(b.type) && b.text) {
      const el = document.createElement(b.type === 'li' ? 'p' : b.type);
      el.className = `reader-block reader-block--${b.type}`;
      el.textContent = b.type === 'li' ? `• ${b.text}` : b.text;
      content.appendChild(el);
    }
  }
  const scrollWrap = document.getElementById('reader-scroll-body');
  if (scrollWrap) scrollWrap.scrollTop = 0;
}

const tabTranslateState = new Map();
let translateReqSeq = 0;

const TRANSLATE_LANG_NAMES = {
  fr: 'Français',
  en: 'Anglais',
  es: 'Espagnol',
  de: 'Allemand',
  it: 'Italien',
  pt: 'Portugais',
  nl: 'Néerlandais',
  ar: 'Arabe',
  ru: 'Russe',
  ja: 'Japonais',
  ko: 'Coréen',
  'zh-CN': 'Chinois',
  'zh-TW': 'Chinois',
  zh: 'Chinois',
  pl: 'Polonais',
  tr: 'Turc',
  sv: 'Suédois',
  da: 'Danois',
  fi: 'Finnois',
  no: 'Norvégien',
  cs: 'Tchèque',
  el: 'Grec',
  he: 'Hébreu',
  hi: 'Hindi',
  id: 'Indonésien',
  uk: 'Ukrainien',
  vi: 'Vietnamien'
};

function getTranslateLangLabel(code) {
  const raw = String(code || '').trim();
  if (!raw) return '';
  if (TRANSLATE_LANG_NAMES[raw]) return TRANSLATE_LANG_NAMES[raw];
  const base = raw.split('-')[0].toLowerCase();
  return TRANSLATE_LANG_NAMES[base] || raw.toUpperCase();
}

function getPreferredTranslateLang() {
  const pref = state.settings?.translateTargetLang;
  return (typeof pref === 'string' && TRANSLATE_LANG_NAMES[pref]) ? pref : 'fr';
}

function getActiveTabTranslateState() {
  const { tab } = getActiveGuestInfo();
  if (!tab) return { tab: null, st: null };
  return { tab, st: tabTranslateState.get(tab.id) || null };
}

function formatTranslateStatusText(st) {
  if (!st) return '';
  if (st.busy) return st.mode === 'selection' ? 'Traduction de la sélection…' : 'Traduction en cours…';
  if (st.error) return st.error;
  const targetLabel = getTranslateLangLabel(st.targetLang);
  const srcRaw = String(st.detectedLang || '').trim();
  const srcBase = srcRaw.split('-')[0].toLowerCase();
  const tgtBase = String(st.targetLang || '').split('-')[0].toLowerCase();
  if (st.mode === 'selection') {
    if (srcRaw && srcBase !== tgtBase) return `${getTranslateLangLabel(srcRaw)} → ${targetLabel}`;
    return `Traduction (${targetLabel})`;
  }
  if (!st.showingTranslated) return 'Page originale affichée';
  if (srcRaw && srcBase !== tgtBase) return `${getTranslateLangLabel(srcRaw)} → ${targetLabel}`;
  return `Traduit en ${targetLabel}`;
}

function syncTranslateBarForActiveTab() {
  const bar = document.getElementById('translate-bar');
  const statusEl = document.getElementById('translate-status');
  const langSel = document.getElementById('translate-lang-select');
  const toggleBtn = document.getElementById('translate-toggle-btn');
  const selBox = document.getElementById('translate-selection-box');
  const selText = document.getElementById('translate-selection-text');
  const omniboxBtn = document.getElementById('omnibox-translate-btn');

  const { tab, st } = getActiveTabTranslateState();
  if (omniboxBtn) {
    const showIcon = Boolean(tab && st && st.mode === 'page' && (st.translatedCount > 0 || st.showingTranslated || st.busy));
    omniboxBtn.classList.toggle('hidden', !showIcon);
    omniboxBtn.classList.toggle('is-active', Boolean(st && st.showingTranslated && !st.busy));
  }

  if (!bar) return;
  if (!tab || !st || !st.barOpen) {
    bar.classList.add('hidden');
    bar.classList.remove('is-busy');
    return;
  }

  bar.classList.remove('hidden');
  bar.classList.toggle('is-busy', Boolean(st.busy));
  if (statusEl) statusEl.textContent = formatTranslateStatusText(st);
  if (langSel) {
    const val = st.targetLang || getPreferredTranslateLang();
    if (langSel.value !== val) langSel.value = val;
    langSel.disabled = Boolean(st.busy);
  }
  if (toggleBtn) {
    if (st.mode === 'selection') {
      toggleBtn.classList.toggle('hidden', !st.error);
      toggleBtn.textContent = 'Réessayer';
      toggleBtn.disabled = Boolean(st.busy);
    } else if (st.error) {
      toggleBtn.classList.remove('hidden');
      toggleBtn.textContent = 'Réessayer';
      toggleBtn.disabled = Boolean(st.busy);
    } else {
      toggleBtn.classList.remove('hidden');
      toggleBtn.textContent = st.showingTranslated ? 'Original' : 'Traduit';
      toggleBtn.disabled = Boolean(st.busy);
    }
  }
  if (selBox && selText) {
    const showSel = st.mode === 'selection' && !st.busy && !st.error && Boolean(st.selectionResult);
    selBox.classList.toggle('hidden', !showSel);
    selText.textContent = showSel ? st.selectionResult : '';
  }
}

function clearTabTranslationState(tabId) {
  if (!tabId) return;
  if (tabTranslateState.delete(tabId)) {
    syncTranslateBarForActiveTab();
  }
}

function isTabTranslated(tabId) {
  return Boolean(tabId && tabTranslateState.get(tabId)?.showingTranslated);
}

async function translateCurrentPage(explicitTargetLang = null, explicitGuestId = null) {
  const { tab, guestId } = getActiveGuestInfo();
  const targetGuestId = Number.isSafeInteger(explicitGuestId) ? explicitGuestId : guestId;
  if (!tab || !/^https?:\/\//i.test(tab.url || '') || !targetGuestId) {
    if (typeof showToast === 'function') showToast('Aucune page web à traduire');
    return;
  }
  const targetLang = (typeof explicitTargetLang === 'string' && TRANSLATE_LANG_NAMES[explicitTargetLang])
    ? explicitTargetLang
    : getPreferredTranslateLang();
  const reqId = ++translateReqSeq;

  const prev = tabTranslateState.get(tab.id) || {};
  tabTranslateState.set(tab.id, {
    ...prev,
    barOpen: true,
    mode: 'page',
    showingTranslated: Boolean(prev.showingTranslated),
    busy: true,
    targetLang,
    error: '',
    guestId: targetGuestId,
    reqId
  });
  syncTranslateBarForActiveTab();

  let res;
  try {
    res = await window.api.invoke('translate-guest-page', { guestId: targetGuestId, targetLang });
  } catch {
    res = { ok: false, error: 'Traduction impossible (hors-ligne)' };
  }

  const current = tabTranslateState.get(tab.id);
  if (!current || current.reqId !== reqId) return;

  if (!res || !res.ok) {
    tabTranslateState.set(tab.id, {
      ...current,
      barOpen: true,
      busy: false,
      error: res?.error || 'Traduction impossible (hors-ligne)',
      targetLang
    });
    syncTranslateBarForActiveTab();
    return;
  }

  tabTranslateState.set(tab.id, {
    ...current,
    barOpen: true,
    mode: 'page',
    busy: false,
    showingTranslated: true,
    translatedCount: Number(res.translatedCount) || 0,
    detectedLang: res.detectedLang || '',
    targetLang: res.targetLang || targetLang,
    error: '',
    guestId: targetGuestId
  });
  syncTranslateBarForActiveTab();
}

async function toggleCurrentPageTranslation() {
  const { tab, guestId, st } = (() => {
    const info = getActiveGuestInfo();
    return { ...info, st: info.tab ? tabTranslateState.get(info.tab.id) : null };
  })();
  if (!tab || !st) return;

  if (st.error) {
    if (st.mode === 'selection' && st.selectionText) {
      translateSelectedText(st.selectionText, st.targetLang);
    } else {
      translateCurrentPage(st.targetLang, st.guestId || guestId);
    }
    return;
  }
  if (st.mode !== 'page') return;

  const targetGuestId = guestId || st.guestId;
  if (!targetGuestId) return;
  const nextMode = st.showingTranslated ? 'original' : 'translated';
  const res = await window.api.invoke('restore-guest-translation', { guestId: targetGuestId, mode: nextMode }).catch(() => null);
  if (res && res.ok) {
    tabTranslateState.set(tab.id, { ...st, showingTranslated: nextMode === 'translated', error: '' });
    syncTranslateBarForActiveTab();
  }
}

async function translateSelectedText(rawText, explicitTargetLang = null) {
  const snippet = String(rawText || '').trim().slice(0, 4000);
  if (!snippet) return;
  const { tab } = getActiveGuestInfo();
  if (!tab) return;

  const targetLang = (typeof explicitTargetLang === 'string' && TRANSLATE_LANG_NAMES[explicitTargetLang])
    ? explicitTargetLang
    : getPreferredTranslateLang();
  const reqId = ++translateReqSeq;

  const prev = tabTranslateState.get(tab.id) || {};
  tabTranslateState.set(tab.id, {
    ...prev,
    barOpen: true,
    mode: 'selection',
    busy: true,
    targetLang,
    error: '',
    selectionText: snippet,
    selectionResult: '',
    reqId
  });
  syncTranslateBarForActiveTab();

  let res;
  try {
    res = await window.api.invoke('translate-text', { text: snippet, targetLang });
  } catch {
    res = { ok: false, error: 'Traduction impossible (hors-ligne)' };
  }

  const current = tabTranslateState.get(tab.id);
  if (!current || current.reqId !== reqId) return;

  if (!res || !res.ok) {
    tabTranslateState.set(tab.id, {
      ...current,
      barOpen: true,
      mode: 'selection',
      busy: false,
      error: res?.error || 'Traduction impossible (hors-ligne)',
      selectionResult: ''
    });
  } else {
    tabTranslateState.set(tab.id, {
      ...current,
      barOpen: true,
      mode: 'selection',
      busy: false,
      error: '',
      detectedLang: res.detectedLang || '',
      targetLang: res.targetLang || targetLang,
      selectionResult: res.text || ''
    });
  }
  syncTranslateBarForActiveTab();
}

function printActiveGuestPage(explicitGuestId = null) {
  const { tab, guestId } = getActiveGuestInfo();
  if (tab && typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) {
    if (typeof showToast === 'function') showToast('Utilisez le bouton Imprimer intégré à cette application');
    return;
  }
  const targetId = Number.isSafeInteger(explicitGuestId) ? explicitGuestId : guestId;
  if (!targetId) return;
  window.api.invoke('print-guest-page', targetId).catch(() => {});
}

// =============================================
// 4. PER-SITE CONTROLS IN SHIELD POPOVER
// =============================================
async function refreshShieldSiteInfo() {
  const section = document.getElementById('shield-site-section');
  if (!section || !window.api?.invoke) return;
  const { tab, wv } = getActiveGuestInfo();
  if (!tab || !/^https?:\/\//i.test(tab.url || '')) {
    section.classList.add('hidden');
    return;
  }
  const partition = typeof partitionForTab === 'function' ? partitionForTab(tab) : '';
  const info = await window.api.invoke('get-site-info', { url: tab.url, partition }).catch(() => null);
  if (!info) {
    section.classList.add('hidden');
    return;
  }
  lastSiteInfoOrigin = info.origin;
  section.classList.remove('hidden');

  const hostEl = document.getElementById('shield-site-host');
  const secBadge = document.getElementById('shield-site-secure');
  const permList = document.getElementById('shield-site-perms');
  if (hostEl) hostEl.textContent = info.host;
  if (secBadge) {
    secBadge.textContent = info.secure ? 'HTTPS' : 'Non sécurisé';
    secBadge.classList.toggle('is-insecure', !info.secure);
  }
  if (permList) {
    permList.innerHTML = '';
    if (!info.permissions || !info.permissions.length) {
      const empty = document.createElement('div');
      empty.className = 'shield-perm-empty';
      empty.textContent = 'Aucune permission spéciale accordée à ce site.';
      permList.appendChild(empty);
    } else {
      for (const p of info.permissions) {
        const row = document.createElement('div');
        row.className = 'shield-perm-row';
        const lbl = document.createElement('span');
        lbl.textContent = `${p.label} (${p.scope === 'always' ? 'Toujours' : 'Session'})`;
        const rev = document.createElement('button');
        rev.type = 'button';
        rev.className = 'shield-perm-revoke';
        rev.textContent = 'Révoquer';
        rev.addEventListener('click', async () => {
          await window.api.invoke('revoke-site-permission', { origin: info.origin, permission: p.permission }).catch(() => {});
          if (typeof showToast === 'function') showToast(`Permission « ${p.label} » révoquée`);
          refreshShieldSiteInfo();
        });
        row.append(lbl, rev);
        permList.appendChild(row);
      }
    }
  }
  const clearBtn = document.getElementById('shield-clear-site-btn');
  if (clearBtn) {
    clearBtn.onclick = async () => {
      const res = await window.api.invoke('clear-site-cookies', { url: tab.url, partition }).catch(() => null);
      if (res?.ok) {
        if (wv) { try { wv.reload(); } catch {} }
        if (typeof showToast === 'function') showToast(`Cookies et données effacés pour ${info.host}`);
        closeAllPopovers();
      }
    };
  }
}

// =============================================
// 5. AUTOFILL PROFILE
// =============================================
function hasAutofillProfileData() {
  const p = state.settings.autofillProfile;
  if (!p || typeof p !== 'object') return false;
  return AUTOFILL_FIELD_MAP.some(([, k]) => typeof p[k] === 'string' && p[k].trim().length > 0);
}

function syncAutofillSettingsUI() {
  const p = state.settings.autofillProfile || {};
  for (const [elId, key] of AUTOFILL_FIELD_MAP) {
    const el = document.getElementById(elId);
    if (el) el.value = typeof p[key] === 'string' ? p[key] : '';
  }
}

async function fillActivePageAutofill(explicitGuestId = null) {
  const p = state.settings.autofillProfile || {};
  if (!hasAutofillProfileData()) {
    if (typeof showToast === 'function') showToast('Configurez vos coordonnées dans Paramètres → Mots de passe');
    if (typeof openSettingsModal === 'function') openSettingsModal('passwords');
    return;
  }
  const { guestId } = getActiveGuestInfo();
  const targetId = Number.isSafeInteger(explicitGuestId) ? explicitGuestId : guestId;
  if (!targetId) return;
  const res = await window.api.invoke('fill-guest-autofill', { guestId: targetId, profile: p }).catch(() => null);
  if (res?.filled > 0) {
    if (typeof showToast === 'function') showToast(`${res.filled} champ${res.filled > 1 ? 's' : ''} rempli${res.filled > 1 ? 's' : ''}`);
  } else if (typeof showToast === 'function') {
    showToast('Aucun champ compatible trouvé sur cette page');
  }
}

// =============================================
// 6. FULL BACKUP, DEFAULT BROWSER & EXT INSTALL
// =============================================
async function exportAeroFullBackup() {
  const res = await window.api.invoke('export-aero-backup', {
    spaces: SPACES,
    folders: state.folders,
    tabs: state.tabs.filter(t => !t.private),
    settings: state.settings,
    boosts: state.boosts,
    notes: state.notes
  }).catch(err => ({ ok: false, error: err?.message }));
  if (res?.canceled) return;
  if (res?.ok) {
    if (typeof showToast === 'function') showToast('Sauvegarde Aero exportée');
  } else if (typeof showToast === 'function') {
    showToast(res?.error || 'Erreur lors de l’export');
  }
}

async function importAeroFullBackup() {
  const res = await window.api.invoke('import-aero-backup').catch(err => ({ ok: false, error: err?.message }));
  if (res?.canceled) return;
  if (!res?.ok || !res.data) {
    if (typeof showToast === 'function') showToast(res?.error || 'Sauvegarde invalide');
    return;
  }
  const ok = typeof showAeroConfirm === 'function'
    ? await showAeroConfirm({
        title: 'Restaurer cette sauvegarde ?',
        message: `${res.data.spaces.length} espace(s), ${res.data.folders.length} dossier(s) et ${res.data.tabs.length} onglet(s) remplaceront la session actuelle.`,
        confirmLabel: 'Restaurer',
        danger: false
      })
    : true;
  if (!ok) return;

  if (Array.isArray(res.data.spaces) && res.data.spaces.length) {
    SPACES.length = 0;
    SPACES.push(...res.data.spaces);
    saveSpaces();
  }
  if (Array.isArray(res.data.folders)) { state.folders = res.data.folders; saveFolders(); }
  if (Array.isArray(res.data.tabs)) { state.tabs = res.data.tabs; saveTabs(); }
  if (res.data.settings && typeof res.data.settings === 'object') {
    state.settings = { ...state.settings, ...res.data.settings };
    saveSettings();
  }
  if (Array.isArray(res.data.boosts)) { state.boosts = res.data.boosts; saveBoosts(); }
  if (Array.isArray(res.data.notes)) { state.notes = res.data.notes; saveNotes(); }
  state.activeSpace = Math.min(state.activeSpace, Math.max(0, SPACES.length - 1));
  if (typeof renderSpaceDots === 'function') renderSpaceDots();
  if (typeof renderTabs === 'function') renderTabs();
  if (typeof syncAutofillSettingsUI === 'function') syncAutofillSettingsUI();
  if (typeof showToast === 'function') showToast('Sauvegarde Aero restaurée');
}

async function exportBookmarksHtml() {
  if (!window.api?.invoke) return;
  const res = await window.api.invoke('export-bookmarks-html', {
    spaces: SPACES,
    folders: state.folders,
    tabs: state.tabs
  }).catch(() => ({ ok: false }));
  if (res?.canceled) return;
  if (res?.ok) {
    if (typeof showToast === 'function') showToast('Favoris exportés en HTML');
  } else {
    if (typeof showToast === 'function') showToast(res?.error || 'Impossible d’exporter les favoris');
  }
}

async function refreshDefaultBrowserUI() {
  const lbl = document.getElementById('default-browser-status');
  const btn = document.getElementById('btn-set-default-browser');
  if (!lbl || !window.api?.invoke) return;
  const st = await window.api.invoke('get-default-browser-status').catch(() => ({ isDefault: false }));
  if (st?.isDefault) {
    lbl.textContent = 'Aero est déjà votre navigateur par défaut.';
    if (btn) btn.textContent = 'Gérer';
  } else {
    lbl.textContent = 'Ouvrir les liens HTTP/HTTPS, HTML et PDF avec Aero.';
    if (btn) btn.textContent = 'Définir par défaut';
  }
}

// =============================================
// 7. BOOTSTRAP
// =============================================
function initDailyFeatures() {
  if (dailyFeaturesWired) return;
  dailyFeaturesWired = true;

  // HTML5 Fullscreen listener
  window.api?.receive?.('guest-fullscreen', payload => {
    document.body.classList.toggle('is-html-fullscreen', Boolean(payload?.active));
  });
  window.api?.receive?.('extensions-updated', () => {
    refreshExtensionToolbar();
    if (typeof renderExtensionsList === 'function') renderExtensionsList();
  });

  // Top-bar folders button
  document.getElementById('top-folders-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    renderTopFoldersPopover(null);
    if (typeof togglePopover === 'function') {
      togglePopover('top-folders-popover', e.currentTarget, { anchorKey: 'all-folders' });
    }
  });

  // Reader mode controls
  document.getElementById('reader-close-btn')?.addEventListener('click', closeReaderMode);
  document.getElementById('reader-font-dec')?.addEventListener('click', () => {
    readerFontSize = Math.max(13, readerFontSize - 1);
    applyReaderAppearance();
  });
  document.getElementById('reader-font-inc')?.addEventListener('click', () => {
    readerFontSize = Math.min(26, readerFontSize + 1);
    applyReaderAppearance();
  });
  document.querySelectorAll('.reader-theme-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      readerTheme = btn.dataset.readerTheme || 'dark';
      applyReaderAppearance();
    });
  });

  // In-page Translator bar controls
  document.getElementById('omnibox-translate-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    const { tab, st } = getActiveTabTranslateState();
    if (!tab || !st) return;
    tabTranslateState.set(tab.id, { ...st, barOpen: !st.barOpen });
    syncTranslateBarForActiveTab();
  });
  document.getElementById('translate-lang-select')?.addEventListener('change', e => {
    const lang = e.target.value;
    if (!TRANSLATE_LANG_NAMES[lang]) return;
    state.settings.translateTargetLang = lang;
    if (typeof saveSettings === 'function') saveSettings();
    const { tab, st } = getActiveTabTranslateState();
    if (!tab || !st) return;
    if (st.mode === 'selection' && st.selectionText) {
      translateSelectedText(st.selectionText, lang);
    } else {
      translateCurrentPage(lang, st.guestId);
    }
  });
  document.getElementById('translate-toggle-btn')?.addEventListener('click', () => {
    toggleCurrentPageTranslation();
  });
  document.getElementById('translate-copy-btn')?.addEventListener('click', () => {
    const { st } = getActiveTabTranslateState();
    if (!st?.selectionResult) return;
    window.api?.invoke?.('page-context-command', { action: 'copy-text', text: st.selectionResult }).catch(() => {});
    if (typeof showToast === 'function') showToast('Traduction copiée');
  });
  document.getElementById('translate-close-btn')?.addEventListener('click', () => {
    const { tab, st } = getActiveTabTranslateState();
    if (!tab || !st) return;
    tabTranslateState.set(tab.id, { ...st, barOpen: false });
    syncTranslateBarForActiveTab();
  });

  // Autofill settings inputs
  syncAutofillSettingsUI();
  for (const [elId, key] of AUTOFILL_FIELD_MAP) {
    const el = document.getElementById(elId);
    if (!el) continue;
    el.addEventListener('change', () => {
      const next = { ...(state.settings.autofillProfile || {}) };
      const val = el.value.trim().slice(0, 160);
      if (val) next[key] = val;
      else delete next[key];
      state.settings.autofillProfile = next;
      saveSettings();
    });
  }

  // Default browser & Backup buttons
  document.getElementById('btn-set-default-browser')?.addEventListener('click', async () => {
    await window.api.invoke('set-default-browser').catch(() => {});
    setTimeout(refreshDefaultBrowserUI, 800);
  });
  document.getElementById('btn-export-aero-backup')?.addEventListener('click', exportAeroFullBackup);
  document.getElementById('btn-export-bookmarks-html')?.addEventListener('click', exportBookmarksHtml);
  document.getElementById('btn-import-aero-backup')?.addEventListener('click', importAeroFullBackup);
  refreshDefaultBrowserUI();

  // Extension CRX & Chrome Web Store installers
  document.getElementById('btn-install-ext-crx')?.addEventListener('click', async () => {
    const res = await window.api.invoke('install-extension-crx').catch(err => ({ error: err?.message }));
    if (!res || res.canceled) return;
    if (res.error) {
      if (typeof showToast === 'function') showToast(res.error);
      return;
    }
    if (res.path) {
      const list = Array.isArray(state.settings.extensions) ? state.settings.extensions : [];
      if (!list.includes(res.path)) {
        state.settings.extensions = [...list, res.path];
        saveSettings();
      }
    }
    if (typeof renderExtensionsList === 'function') renderExtensionsList();
    refreshExtensionToolbar();
    if (typeof showToast === 'function') showToast(`Extension installée : ${res.name}`);
  });

  const wsInput = document.getElementById('input-ext-webstore');
  const wsBtn = document.getElementById('btn-install-ext-webstore');
  const runWsInstall = async () => {
    const val = (wsInput?.value || '').trim();
    if (!val) return;
    if (wsBtn) { wsBtn.disabled = true; wsBtn.textContent = 'Installation…'; }
    try {
      const res = await window.api.invoke('install-extension-webstore', val).catch(err => ({ error: err?.message }));
      if (!res || res.error) {
        if (typeof showToast === 'function') showToast(res?.error || 'Impossible d’installer cette extension');
      } else {
        if (res.path) {
          const list = Array.isArray(state.settings.extensions) ? state.settings.extensions : [];
          if (!list.includes(res.path)) {
            state.settings.extensions = [...list, res.path];
            saveSettings();
          }
        }
        if (wsInput) wsInput.value = '';
        if (typeof renderExtensionsList === 'function') renderExtensionsList();
        refreshExtensionToolbar();
        if (typeof showToast === 'function') showToast(`Extension installée : ${res.name}`);
      }
    } finally {
      if (wsBtn) { wsBtn.disabled = false; wsBtn.textContent = 'Installer'; }
    }
  };
  wsBtn?.addEventListener('click', runWsInstall);
  wsInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); runWsInstall(); }
  });

  syncTopFoldersButton();
  refreshExtensionToolbar();
}
