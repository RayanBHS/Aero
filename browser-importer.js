// =============================================
// AERO BROWSER — Browser Data Importer Engine
// Arc (Spaces, colors, emojis, Favorites/Top Apps, nested Folders/Subfolders, Pinned & Open tabs, History)
// Dia (Profiles-as-Spaces, unencrypted Bookmarks JSON, SQLite History, encrypted store notice)
// Chromium (Chrome, Edge, Brave, Opera, Opera GX, Vivaldi) · Firefox · Zen · HTML · CSV
// =============================================

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

function execFileAsync(file, args, { input, timeout = 5000, maxBuffer = 4 * 1024 * 1024, windowsHide = true } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, { encoding: 'utf8', windowsHide, timeout, maxBuffer }, (err, stdout) => {
      if (err) reject(err);
      else resolve(typeof stdout === 'string' ? stdout : String(stdout || ''));
    });
    if (input !== undefined && child && child.stdin) {
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    }
  });
}

const POWERSHELL_EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const REG_EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');

const MAX_IMPORT_FILE_BYTES = 30 * 1024 * 1024;
const MAX_FOLDER_DEPTH = 12;
const DEFAULT_HISTORY_LIMIT = 1500;
const CHROME_EPOCH_OFFSET_MS = 11644473600000;

const FALLBACK_COLORS = [
  { color: '#6366f1', bgColor: '#24233b' },
  { color: '#10b981', bgColor: '#1e302a' },
  { color: '#f59e0b', bgColor: '#30271d' },
  { color: '#ec4899', bgColor: '#321f2b' },
  { color: '#3b82f6', bgColor: '#1e283b' },
  { color: '#8b5cf6', bgColor: '#272038' }
];

function opaqueId(prefix = 'src') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function toHexByte(n) {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

function rgbaObjToHex(obj) {
  if (!obj || typeof obj !== 'object') return '';
  if (!Number.isFinite(obj.red) || !Number.isFinite(obj.green) || !Number.isFinite(obj.blue)) return '';
  return `#${toHexByte(clamp01(obj.red) * 255)}${toHexByte(clamp01(obj.green) * 255)}${toHexByte(clamp01(obj.blue) * 255)}`;
}

function argbIntToHex(value) {
  if (!Number.isFinite(value)) return '';
  const u = value >>> 0;
  const r = (u >>> 16) & 0xff;
  const g = (u >>> 8) & 0xff;
  const b = u & 0xff;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function hexToRgbString(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex.slice(1) : '6366f1';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function darkenHex(hex, factor = 0.28) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#24233b';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lr = Math.max(18, Math.round(r * factor));
  const lg = Math.max(18, Math.round(g * factor));
  const lb = Math.max(22, Math.round(b * factor));
  return `#${toHexByte(lr)}${toHexByte(lg)}${toHexByte(lb)}`;
}

function cleanText(raw, maxLen = 200, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  const out = raw.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
  return out || fallback;
}

function cleanUrl(raw, security) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (security && typeof security.webURL === 'function') {
    return security.webURL(trimmed) ? trimmed : '';
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    if (u.username || u.password) return '';
    return trimmed;
  } catch {
    return '';
  }
}

function safeTitleFromUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return u.hostname.replace(/^www\./i, '') || urlStr.slice(0, 60);
  } catch {
    return 'Onglet';
  }
}

function parseArcPairs(raw) {
  const out = [];
  if (Array.isArray(raw)) {
    const isAlternating = raw.length >= 2 && typeof raw[0] === 'string' && raw[1] && typeof raw[1] === 'object' && !Array.isArray(raw[1]);
    if (isAlternating) {
      for (let i = 0; i < raw.length; i += 2) {
        const key = raw[i];
        const val = raw[i + 1];
        if (val && typeof val === 'object') out.push([typeof key === 'string' ? key : String(val.id || i), val]);
      }
    } else {
      for (let i = 0; i < raw.length; i++) {
        const val = raw[i];
        if (val && typeof val === 'object') out.push([typeof val.id === 'string' ? val.id : String(i), val]);
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v === 'object') out.push([k, v]);
    }
  }
  return out;
}

function extractArcProfileKey(profileObj) {
  if (!profileObj || typeof profileObj !== 'object') return 'default';
  if (profileObj.default) return 'default';
  if (profileObj.custom && typeof profileObj.custom === 'object') {
    const inner = profileObj.custom._0;
    if (typeof inner === 'string') return `custom:${inner}`;
    if (inner && typeof inner.directoryBasename === 'string') return `custom:${inner.directoryBasename}`;
  }
  if (typeof profileObj.custom === 'string') return `custom:${profileObj.custom}`;
  return 'default';
}

function extractArcContainerIds(space) {
  let pinnedContainerId = '';
  let unpinnedContainerId = '';
  const listA = Array.isArray(space.containerIDs) ? space.containerIDs : [];
  for (let i = 0; i < listA.length; i += 2) {
    const k = listA[i];
    const v = listA[i + 1];
    if (k === 'pinned' && typeof v === 'string') pinnedContainerId = v;
    else if (k === 'unpinned' && typeof v === 'string') unpinnedContainerId = v;
  }
  const listB = Array.isArray(space.newContainerIDs) ? space.newContainerIDs : [];
  for (let i = 0; i < listB.length; i += 2) {
    const k = listB[i];
    const v = listB[i + 1];
    if (typeof v !== 'string') continue;
    if (k && typeof k === 'object') {
      if (Object.hasOwn(k, 'pinned') && !pinnedContainerId) pinnedContainerId = v;
      if (Object.hasOwn(k, 'unpinned') && !unpinnedContainerId) unpinnedContainerId = v;
    } else if (k === 'pinned' && !pinnedContainerId) {
      pinnedContainerId = v;
    } else if (k === 'unpinned' && !unpinnedContainerId) {
      unpinnedContainerId = v;
    }
  }
  return { pinnedContainerId, unpinnedContainerId };
}

function computeStats(bundle) {
  const subfolderCount = bundle.folders.filter(f => Boolean(f.parentTempId)).length;
  return {
    spaces: bundle.spaces.length,
    favorites: bundle.favorites.length,
    folders: bundle.folders.length,
    subfolders: subfolderCount,
    pinnedTabs: bundle.pinnedTabs.length,
    openTabs: bundle.openTabs.length,
    history: bundle.history.length,
    passwords: bundle.passwords.length
  };
}

function summarizeSpaces(bundle) {
  return bundle.spaces.map((sp, idx) => {
    const spFolders = bundle.folders.filter(f => f.spaceIndex === idx);
    const spSubfolders = spFolders.filter(f => Boolean(f.parentTempId)).length;
    const spPinned = bundle.pinnedTabs.filter(t => t.spaceIndex === idx).length;
    const spFavs = bundle.favorites.filter(t => t.spaceIndex === idx).length;
    const spOpen = bundle.openTabs.filter(t => t.spaceIndex === idx).length;
    return {
      name: sp.name,
      icon: sp.icon || '',
      color: sp.color,
      bgColor: sp.bgColor,
      folders: spFolders.length,
      subfolders: spSubfolders,
      tabs: spPinned,
      favorites: spFavs,
      openTabs: spOpen
    };
  });
}

function emptyBundle() {
  return {
    spaces: [],
    folders: [],
    favorites: [],
    pinnedTabs: [],
    openTabs: [],
    history: [],
    passwords: []
  };
}

// =============================================
// 1. ARC — StorableSidebar.json
// =============================================
function parseArcSidebar(json, { security } = {}) {
  const bundle = emptyBundle();
  const containers = Array.isArray(json?.sidebar?.containers) ? json.sidebar.containers : [];
  const mainContainer = containers.find(c => c && (Array.isArray(c.spaces) || Array.isArray(c.items) || (c.spaces && typeof c.spaces === 'object'))) || null;
  if (!mainContainer) {
    return { ...bundle, stats: computeStats(bundle), spaceList: [] };
  }

  const rawSpaces = parseArcPairs(mainContainer.spaces);
  const rawItems = parseArcPairs(mainContainer.items);
  const itemsById = new Map();
  const childrenByParentId = new Map();

  for (const [key, item] of rawItems) {
    const itemId = typeof item.id === 'string' && item.id ? item.id : key;
    itemsById.set(itemId, item);
    if (typeof item.parentID === 'string' && item.parentID) {
      if (!childrenByParentId.has(item.parentID)) childrenByParentId.set(item.parentID, []);
      childrenByParentId.get(item.parentID).push(itemId);
    }
  }

  // Map profileKey -> topApps container ID
  const topAppsByProfile = new Map();
  const rawTopApps = Array.isArray(mainContainer.topAppsContainerIDs) ? mainContainer.topAppsContainerIDs : [];
  for (let i = 0; i < rawTopApps.length; i += 2) {
    const profKey = extractArcProfileKey(rawTopApps[i]);
    const cid = rawTopApps[i + 1];
    if (typeof cid === 'string' && cid) topAppsByProfile.set(profKey, cid);
  }

  const getChildIds = node => {
    if (!node) return [];
    const direct = Array.isArray(node.childrenIds) ? node.childrenIds.filter(x => typeof x === 'string') : [];
    const fallback = (typeof node.id === 'string' && childrenByParentId.get(node.id)) || [];
    if (!direct.length) return fallback;
    if (!fallback.length) return direct;
    const seen = new Set(direct);
    const merged = [...direct];
    for (const cid of fallback) {
      if (!seen.has(cid)) { seen.add(cid); merged.push(cid); }
    }
    return merged;
  };

  let tempFolderSeq = 1;
  const makeTempFolderId = () => `arcfld_${tempFolderSeq++}`;

  const collectTabNode = (node, targetList, spaceIndex, folderTempId = '') => {
    const tabData = node?.data?.tab;
    if (!tabData || typeof tabData !== 'object') return;
    const url = cleanUrl(tabData.savedURL || tabData.url || '', security);
    if (!url) return;
    const title = cleanText(node.title || tabData.savedTitle || '', 240, safeTitleFromUrl(url));
    const entry = { title, url, spaceIndex };
    if (folderTempId) entry.folderTempId = folderTempId;
    if (Number.isFinite(node.createdAt)) {
      // Apple Cocoa epoch (2001-01-01) -> Unix ms when plausible
      const ms = node.createdAt < 1e10 ? Math.round((node.createdAt + 978307200) * 1000) : Math.round(node.createdAt);
      if (ms > 946684800000 && ms < Date.now() + 86400000) entry.createdAt = ms;
    }
    targetList.push(entry);
  };

  const walkNode = (nodeId, spaceIndex, parentFolderTempId, targetList, visited, depth, allowFolders = true) => {
    if (!nodeId || visited.has(nodeId) || depth > MAX_FOLDER_DEPTH) return;
    const node = itemsById.get(nodeId);
    if (!node) return;
    visited.add(nodeId);

    if (node.data?.tab) {
      collectTabNode(node, targetList, spaceIndex, parentFolderTempId);
      return;
    }
    if (node.data?.splitView) {
      for (const cid of getChildIds(node)) {
        walkNode(cid, spaceIndex, parentFolderTempId, targetList, visited, depth + 1, allowFolders);
      }
      return;
    }
    if (node.data?.list && allowFolders) {
      const folderName = cleanText(node.title || '', 128, 'Dossier');
      const tempId = makeTempFolderId();
      const folderObj = { tempId, name: folderName, spaceIndex, collapsed: false };
      if (parentFolderTempId) folderObj.parentTempId = parentFolderTempId;
      bundle.folders.push(folderObj);
      for (const cid of getChildIds(node)) {
        walkNode(cid, spaceIndex, tempId, targetList, visited, depth + 1, true);
      }
      return;
    }
    if (node.data?.itemContainer || Array.isArray(node.childrenIds)) {
      for (const cid of getChildIds(node)) {
        walkNode(cid, spaceIndex, parentFolderTempId, targetList, visited, depth + 1, allowFolders);
      }
    }
  };

  // Emit each Arc space with colors, emojis, favorites, pinned folders/subfolders, and open tabs
  const emittedTopApps = new Set();
  rawSpaces.forEach(([, sp], idx) => {
    const fallback = FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
    const name = cleanText(sp.title || '', 128, `Espace ${idx + 1}`);
    const emoji = typeof sp.customInfo?.iconType?.emoji_v2 === 'string'
      ? cleanText(sp.customInfo.iconType.emoji_v2, 16)
      : '';
    const palette = sp.customInfo?.windowTheme?.primaryColorPalette || {};
    const midColor = rgbaObjToHex(palette.midTone) || rgbaObjToHex(palette.tintedLight) || fallback.color;
    const rawBg = rgbaObjToHex(palette.shadedDark)
      || rgbaObjToHex(palette.shaded)
      || rgbaObjToHex(sp.customInfo?.windowTheme?.background?.single?._0?.style?.color?._0?.blendedSingleColor?._0?.color);
    const bgColor = rawBg || darkenHex(midColor, 0.25);

    const spaceIndex = bundle.spaces.length;
    const spaceObj = {
      name,
      color: midColor,
      rgb: hexToRgbString(midColor),
      bgColor
    };
    if (emoji) spaceObj.icon = emoji;
    bundle.spaces.push(spaceObj);

    const { pinnedContainerId, unpinnedContainerId } = extractArcContainerIds(sp);
    const profileKey = extractArcProfileKey(sp.profile);
    const topAppsId = topAppsByProfile.get(profileKey) || (spaceIndex === 0 ? topAppsByProfile.get('default') : '');

    if (topAppsId && !emittedTopApps.has(`${profileKey}:${topAppsId}`)) {
      emittedTopApps.add(`${profileKey}:${topAppsId}`);
      const visitedFav = new Set();
      walkNode(topAppsId, spaceIndex, '', bundle.favorites, visitedFav, 0, false);
    }

    if (pinnedContainerId) {
      const visitedPinned = new Set();
      walkNode(pinnedContainerId, spaceIndex, '', bundle.pinnedTabs, visitedPinned, 0, true);
    }

    if (unpinnedContainerId) {
      const visitedOpen = new Set();
      walkNode(unpinnedContainerId, spaceIndex, '', bundle.openTabs, visitedOpen, 0, false);
    }
  });

  // Fallback if sidebar had no explicit spaces but had items
  if (!bundle.spaces.length && itemsById.size > 0) {
    bundle.spaces.push({ name: 'Arc', color: '#6366f1', rgb: '99,102,241', bgColor: '#24233b' });
    const visited = new Set();
    for (const [itemId, item] of itemsById) {
      if (!item.parentID || !itemsById.has(item.parentID)) {
        walkNode(itemId, 0, '', bundle.pinnedTabs, visited, 0, true);
      }
    }
  }

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: summarizeSpaces(bundle)
  };
}

// =============================================
// 2. CHROMIUM / DIA — Bookmarks JSON
// =============================================
function parseChromiumBookmarks(json, options = {}) {
  const {
    security,
    spaceName = 'Favoris importés',
    spaceColor = '#6366f1',
    spaceBgColor = '#24233b',
    spaceIcon = '',
    rootFoldersAsSpaces = false
  } = options;

  const bundle = emptyBundle();
  const roots = json?.roots && typeof json.roots === 'object' ? json.roots : null;
  if (!roots) return { ...bundle, stats: computeStats(bundle), spaceList: [] };

  let tempFolderSeq = 1;
  const makeTempFolderId = () => `chrfld_${tempFolderSeq++}`;

  const ensureDefaultSpace = () => {
    if (!bundle.spaces.length) {
      const sp = { name: cleanText(spaceName, 128, 'Favoris importés'), color: spaceColor, rgb: hexToRgbString(spaceColor), bgColor: spaceBgColor || darkenHex(spaceColor, 0.25) };
      if (spaceIcon) sp.icon = spaceIcon;
      bundle.spaces.push(sp);
    }
    return 0;
  };

  const walkChildren = (nodes, spaceIndex, parentFolderTempId, depth, isBookmarkBarRoot = false) => {
    if (!Array.isArray(nodes) || depth > MAX_FOLDER_DEPTH) return;
    let favCount = bundle.favorites.filter(f => f.spaceIndex === spaceIndex).length;
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'url') {
        const url = cleanUrl(node.url || '', security);
        if (!url) continue;
        const title = cleanText(node.name || '', 240, safeTitleFromUrl(url));
        if (isBookmarkBarRoot && !parentFolderTempId && favCount < 12) {
          bundle.favorites.push({ title, url, spaceIndex });
          favCount++;
        } else {
          const entry = { title, url, spaceIndex };
          if (parentFolderTempId) entry.folderTempId = parentFolderTempId;
          bundle.pinnedTabs.push(entry);
        }
      } else if (node.type === 'folder' || Array.isArray(node.children)) {
        const fname = cleanText(node.name || '', 128, 'Dossier');
        if (rootFoldersAsSpaces && depth === 0) {
          const idx = bundle.spaces.length;
          const pal = FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
          bundle.spaces.push({ name: fname, color: pal.color, rgb: hexToRgbString(pal.color), bgColor: pal.bgColor });
          walkChildren(node.children, idx, '', 1, true);
        } else {
          const tempId = makeTempFolderId();
          const folderObj = { tempId, name: fname, spaceIndex, collapsed: false };
          if (parentFolderTempId) folderObj.parentTempId = parentFolderTempId;
          bundle.folders.push(folderObj);
          walkChildren(node.children, spaceIndex, tempId, depth + 1, false);
        }
      }
    }
  };

  const barChildren = Array.isArray(roots.bookmark_bar?.children) ? roots.bookmark_bar.children : [];
  const otherChildren = Array.isArray(roots.other?.children) ? roots.other.children : [];
  const syncedChildren = Array.isArray(roots.synced?.children) ? roots.synced.children : [];

  const hasLooseBarUrls = barChildren.some(n => n && n.type === 'url');
  if (!rootFoldersAsSpaces || hasLooseBarUrls) {
    if (barChildren.length || otherChildren.length || syncedChildren.length) {
      ensureDefaultSpace();
    }
  }

  if (barChildren.length) {
    const baseIdx = bundle.spaces.length ? 0 : ensureDefaultSpace();
    walkChildren(barChildren, baseIdx, '', 0, true);
  }
  if (otherChildren.length) {
    if (rootFoldersAsSpaces) {
      walkChildren(otherChildren, 0, '', 0, false);
    } else {
      const baseIdx = ensureDefaultSpace();
      const tempId = makeTempFolderId();
      bundle.folders.push({ tempId, name: cleanText(roots.other?.name || '', 128, 'Autres favoris'), spaceIndex: baseIdx, collapsed: false });
      walkChildren(otherChildren, baseIdx, tempId, 1, false);
    }
  }
  if (syncedChildren.length) {
    const baseIdx = ensureDefaultSpace();
    const tempId = makeTempFolderId();
    bundle.folders.push({ tempId, name: cleanText(roots.synced?.name || '', 128, 'Favoris synchronisés'), spaceIndex: baseIdx, collapsed: false });
    walkChildren(syncedChildren, baseIdx, tempId, 1, false);
  }

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: summarizeSpaces(bundle)
  };
}

// =============================================
// 3. NETSCAPE HTML BOOKMARKS (Dia / Arc / All browsers)
// =============================================
function decodeHtmlEntities(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function extractTagAttr(attrs, name) {
  const lower = attrs.toLowerCase();
  const target = name.toLowerCase() + '=';
  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(target, pos);
    if (idx < 0) return '';
    if (idx > 0 && /[a-z0-9_-]/i.test(lower[idx - 1])) {
      pos = idx + 1;
      continue;
    }
    let valStart = idx + target.length;
    while (valStart < attrs.length && /\s/.test(attrs[valStart])) valStart++;
    const quote = attrs[valStart];
    if (quote === '"' || quote === "'") {
      const end = attrs.indexOf(quote, valStart + 1);
      return end >= 0 ? attrs.slice(valStart + 1, end) : attrs.slice(valStart + 1);
    }
    let end = valStart;
    while (end < attrs.length && !/[\s>]/.test(attrs[end])) end++;
    return attrs.slice(valStart, end);
  }
  return '';
}

function parseNetscapeBookmarksHtml(html, options = {}) {
  const {
    security,
    spaceName = 'Favoris importés',
    spaceColor = '#6366f1',
    spaceBgColor = '#24233b',
    rootFoldersAsSpaces = false
  } = options;

  const bundle = emptyBundle();
  if (typeof html !== 'string' || !html.trim()) {
    return { ...bundle, stats: computeStats(bundle), spaceList: [] };
  }

  let tempFolderSeq = 1;
  const makeTempFolderId = () => `htmfld_${tempFolderSeq++}`;

  const ensureDefaultSpace = () => {
    if (!bundle.spaces.length) {
      bundle.spaces.push({
        name: cleanText(spaceName, 128, 'Favoris importés'),
        color: spaceColor,
        rgb: hexToRgbString(spaceColor),
        bgColor: spaceBgColor || darkenHex(spaceColor, 0.25)
      });
    }
    return 0;
  };

  // Linear tag tokenizer (safe against catastrophic regex backtracking)
  const stack = []; // entries: { kind: 'space'|'folder', spaceIndex, folderTempId }
  let pendingHeading = null;
  let favCountBySpace = new Map();

  let i = 0;
  const len = html.length;
  const htmlLower = html.toLowerCase();
  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    const gt = html.indexOf('>', lt + 1);
    if (gt < 0) break;

    const rawTag = html.slice(lt + 1, gt).trim();
    i = gt + 1;
    if (!rawTag || rawTag.startsWith('!')) continue;

    const isClose = rawTag.startsWith('/');
    const body = isClose ? rawTag.slice(1).trim() : rawTag;
    const spIdx = body.search(/[\s/]/);
    const tagName = (spIdx >= 0 ? body.slice(0, spIdx) : body).toUpperCase();
    const attrs = spIdx >= 0 ? body.slice(spIdx + 1) : '';

    if (tagName === 'H3' && !isClose) {
      const closeIdx = htmlLower.indexOf('</h3>', i);
      const textContent = closeIdx >= 0 ? html.slice(i, closeIdx) : '';
      if (closeIdx >= 0) i = closeIdx + 5;
      const cleanName = cleanText(decodeHtmlEntities(textContent.replace(/<[^>]*>/g, '')), 128, 'Dossier');
      pendingHeading = { name: cleanName, attrs };
      continue;
    }

    if (tagName === 'DL' && !isClose) {
      if (pendingHeading) {
        const depth = stack.length;
        const isToolbarRoot = /\bPERSONAL_TOOLBAR_FOLDER\s*=\s*["']?true/i.test(pendingHeading.attrs);
        const isTopFolder = depth === 0
          || (depth === 1 && (stack[0].kind === 'root' || stack[0].isToolbarRoot))
          || (depth === 2 && stack[0].kind === 'root' && stack[1].isToolbarRoot);
        if (rootFoldersAsSpaces && !isToolbarRoot && isTopFolder) {
          const idx = bundle.spaces.length;
          const pal = FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
          bundle.spaces.push({ name: pendingHeading.name, color: pal.color, rgb: hexToRgbString(pal.color), bgColor: pal.bgColor });
          stack.push({ kind: 'space', spaceIndex: idx, folderTempId: '', isToolbarRoot: false });
        } else if (rootFoldersAsSpaces && isToolbarRoot) {
          stack.push({ kind: 'root', spaceIndex: -1, folderTempId: '', isToolbarRoot: true });
        } else {
          const parent = stack.length ? stack[stack.length - 1] : null;
          const spIndex = (parent && parent.spaceIndex >= 0) ? parent.spaceIndex : ensureDefaultSpace();
          const tempId = makeTempFolderId();
          const folderObj = { tempId, name: pendingHeading.name, spaceIndex: spIndex, collapsed: false };
          if (parent && parent.folderTempId) folderObj.parentTempId = parent.folderTempId;
          bundle.folders.push(folderObj);
          stack.push({ kind: 'folder', spaceIndex: spIndex, folderTempId: tempId, isToolbarRoot });
        }
        pendingHeading = null;
      } else {
        // Root <DL>
        const spIndex = stack.length ? stack[stack.length - 1].spaceIndex : (rootFoldersAsSpaces ? -1 : ensureDefaultSpace());
        stack.push({ kind: 'root', spaceIndex: spIndex, folderTempId: '', isToolbarRoot: false });
      }
      continue;
    }

    if (tagName === 'DL' && isClose) {
      pendingHeading = null;
      if (stack.length) stack.pop();
      continue;
    }

    if (tagName === 'A' && !isClose) {
      const hrefRaw = decodeHtmlEntities(extractTagAttr(attrs, 'href'));
      const url = cleanUrl(hrefRaw, security);
      const closeIdx = htmlLower.indexOf('</a>', i);
      const textContent = closeIdx >= 0 ? html.slice(i, closeIdx) : '';
      if (closeIdx >= 0) i = closeIdx + 4;
      if (!url) continue;

      const title = cleanText(decodeHtmlEntities(textContent.replace(/<[^>]*>/g, '')), 240, safeTitleFromUrl(url));
      const top = stack.length ? stack[stack.length - 1] : null;
      const spIndex = (top && top.spaceIndex >= 0) ? top.spaceIndex : ensureDefaultSpace();
      const folderTempId = top ? top.folderTempId : '';

      if (!folderTempId) {
        const curFavs = favCountBySpace.get(spIndex) || 0;
        if (curFavs < 12) {
          bundle.favorites.push({ title, url, spaceIndex: spIndex });
          favCountBySpace.set(spIndex, curFavs + 1);
          continue;
        }
      }
      const entry = { title, url, spaceIndex: spIndex };
      if (folderTempId) entry.folderTempId = folderTempId;
      bundle.pinnedTabs.push(entry);
    }
  }

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: summarizeSpaces(bundle)
  };
}

// =============================================
// 4. PASSWORDS CSV (RFC-4180)
// =============================================
function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (src[i + 1] === '\n') i++;
      row.push(field);
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some(c => c.length > 0)) rows.push(row);
  return rows;
}

function parsePasswordsCsv(text, { security } = {}) {
  const bundle = emptyBundle();
  const rows = parseCsvRows(text);
  if (rows.length < 2) return { ...bundle, stats: computeStats(bundle), spaceList: [] };

  const headers = rows[0].map(h => h.trim().toLowerCase());
  const findCol = aliases => headers.findIndex(h => aliases.includes(h));
  const urlCol = findCol(['url', 'origin', 'hostname', 'website', 'formactionorigin', 'login_uri']);
  const userCol = findCol(['username', 'login', 'email', 'user', 'login_username']);
  const passCol = findCol(['password', 'pass', 'login_password']);
  const nameCol = findCol(['name', 'title', 'note']);

  if (urlCol < 0 || passCol < 0) return { ...bundle, stats: computeStats(bundle), spaceList: [] };

  const seen = new Set();
  for (let i = 1; i < rows.length && bundle.passwords.length < 5000; i++) {
    const r = rows[i];
    const rawUrl = (r[urlCol] || '').trim();
    const password = (r[passCol] || '').slice(0, 1024);
    if (!rawUrl || !password) continue;

    let normalizedUrl = '';
    let host = '';
    const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const valid = cleanUrl(candidate, security);
    if (!valid) continue;
    try {
      const u = new URL(valid);
      host = u.hostname.replace(/^www\./i, '').toLowerCase().slice(0, 253);
      normalizedUrl = valid;
    } catch {
      continue;
    }
    if (!host || !/^[a-z0-9.-]+$/i.test(host)) continue;

    const username = userCol >= 0 ? String(r[userCol] || '').trim().slice(0, 320) : '';
    const note = nameCol >= 0 ? String(r[nameCol] || '').trim().slice(0, 500) : '';
    const dedupeKey = `${host}\0${username}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    bundle.passwords.push({ host, url: normalizedUrl, username, password, note });
  }

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: []
  };
}

// =============================================
// 5. SQLITE HELPERS (Read-only copy to temp dir)
// =============================================
function withSqliteCopy(dbPath, fn) {
  let tmpDir = '';
  let db = null;
  try {
    if (!dbPath || !fs.existsSync(dbPath)) return null;
    const { DatabaseSync } = require('node:sqlite');
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-imp-'));
    const base = path.basename(dbPath);
    const dst = path.join(tmpDir, base);
    fs.copyFileSync(dbPath, dst);
    for (const suffix of ['-wal', '-shm']) {
      const sideSrc = dbPath + suffix;
      if (fs.existsSync(sideSrc)) {
        try { fs.copyFileSync(sideSrc, dst + suffix); } catch {}
      }
    }
    db = new DatabaseSync(dst, { readOnly: true });
    return fn(db);
  } catch {
    return null;
  } finally {
    if (db) {
      try { db.close(); } catch {}
    }
    if (tmpDir) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  }
}

function readChromiumHistorySqlite(historyPath, { security, limit = DEFAULT_HISTORY_LIMIT } = {}) {
  const result = withSqliteCopy(historyPath, db => {
    const stmt = db.prepare("SELECT url, title, CAST(last_visit_time / 1000 AS INTEGER) AS last_visit_ms FROM urls WHERE url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT ?");
    const rows = stmt.all(Math.max(1, Math.min(5000, limit)));
    const out = [];
    const seen = new Set();
    for (const row of rows) {
      const url = cleanUrl(row.url || '', security);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const webkitMs = Number(row.last_visit_ms);
      const unixMs = Number.isFinite(webkitMs) && webkitMs > CHROME_EPOCH_OFFSET_MS
        ? Math.round(webkitMs - CHROME_EPOCH_OFFSET_MS)
        : Date.now();
      out.push({
        url,
        title: cleanText(row.title || '', 240, safeTitleFromUrl(url)),
        timestamp: unixMs
      });
    }
    return out;
  });
  return Array.isArray(result) ? result : [];
}

async function unwrapWindowsDpapiKeyAsync(dpapiBlob) {
  if (process.platform !== 'win32' || !dpapiBlob || !dpapiBlob.length) return null;
  try {
    const psScript = [
      'Add-Type -AssemblyName System.Security',
      '$b64 = [Console]::In.ReadToEnd().Trim()',
      'if (-not $b64) { exit 1 }',
      '$enc = [Convert]::FromBase64String($b64)',
      '$plain = [System.Security.Cryptography.ProtectedData]::Unprotect($enc, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
      '[Convert]::ToBase64String($plain)'
    ].join('\n');
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    const stdout = (await execFileAsync(POWERSHELL_EXE, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      input: Buffer.from(dpapiBlob).toString('base64'),
      timeout: 5000,
      maxBuffer: 1024 * 1024
    })).trim();
    if (!stdout) return null;
    const key = Buffer.from(stdout, 'base64');
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

function decryptChromiumPasswordValue(blob, masterKey) {
  if (!blob || !masterKey || masterKey.length !== 32) return '';
  try {
    const buf = Buffer.isBuffer(blob) ? blob : Buffer.from(blob);
    if (buf.length <= 31) return '';
    const prefix = buf.subarray(0, 3).toString('latin1');
    if (prefix !== 'v10' && prefix !== 'v11') return '';
    const nonce = buf.subarray(3, 15);
    const ciphertext = buf.subarray(15, buf.length - 16);
    const tag = buf.subarray(buf.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, nonce);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const text = plain.toString('utf8');
    plain.fill(0);
    return text;
  } catch {
    return '';
  }
}

function hasDpapiEncryptedKey(localStatePath) {
  const ls = readJsonSafe(localStatePath);
  const encB64 = ls?.os_crypt?.encrypted_key;
  if (typeof encB64 !== 'string' || !encB64) return false;
  try {
    const raw = Buffer.from(encB64, 'base64');
    return raw.length > 5 && raw.subarray(0, 5).toString('latin1') === 'DPAPI';
  } catch {
    return false;
  }
}

function readDpapiEncryptedKeyBlob(localStatePath) {
  const ls = readJsonSafe(localStatePath);
  const encB64 = ls?.os_crypt?.encrypted_key;
  if (typeof encB64 !== 'string' || !encB64) return null;
  try {
    const raw = Buffer.from(encB64, 'base64');
    if (!raw || raw.length <= 5 || raw.subarray(0, 5).toString('latin1') !== 'DPAPI') return null;
    return raw.subarray(5);
  } catch {
    return null;
  }
}

function loadChromiumMasterKey(localStatePath, unwrapKeyFn) {
  const blob = readDpapiEncryptedKeyBlob(localStatePath);
  if (!blob || typeof unwrapKeyFn !== 'function') return null;
  const key = unwrapKeyFn(blob);
  if (!key || key.length !== 32) return null;
  return Buffer.isBuffer(key) ? key : Buffer.from(key);
}

async function readChromiumPasswordsSqliteAsync(loginDataPaths, localStatePath, opts = {}) {
  if (opts.countOnly || typeof opts.unwrapKeyFn === 'function') {
    return readChromiumPasswordsSqlite(loginDataPaths, localStatePath, opts);
  }
  const blob = readDpapiEncryptedKeyBlob(localStatePath);
  if (!blob) return { passwords: [], count: 0 };
  const key = await unwrapWindowsDpapiKeyAsync(blob);
  if (!key) return { passwords: [], count: 0 };
  return readChromiumPasswordsSqlite(loginDataPaths, localStatePath, { ...opts, unwrapKeyFn: () => key });
}

function normalizeLoginUrlAndHost(rawUrl, security) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  const candidate = /^https?:\/\//i.test(s) ? s : '';
  if (!candidate) return null;
  const valid = cleanUrl(candidate, security);
  if (!valid) return null;
  try {
    const u = new URL(valid);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase().slice(0, 253);
    if (!host || !/^[a-z0-9.-]+$/i.test(host)) return null;
    return { url: valid, host };
  } catch {
    return null;
  }
}

function readChromiumPasswordsSqlite(loginDataPaths, localStatePath, { security, countOnly = false, unwrapKeyFn } = {}) {
  const paths = (Array.isArray(loginDataPaths) ? loginDataPaths : [loginDataPaths])
    .filter(p => typeof p === 'string' && p && fs.existsSync(p));
  if (!paths.length || !localStatePath) return { passwords: [], count: 0 };
  if (!hasDpapiEncryptedKey(localStatePath)) return { passwords: [], count: 0 };

  let masterKey = null;
  if (!countOnly) {
    masterKey = loadChromiumMasterKey(localStatePath, unwrapKeyFn);
    if (!masterKey) return { passwords: [], count: 0 };
  }

  const passwords = [];
  const seen = new Set();
  let count = 0;

  try {
    for (const dbPath of paths) {
      if (passwords.length >= 5000 || count >= 5000) break;
      withSqliteCopy(dbPath, db => {
        let rows = [];
        try {
          rows = db.prepare("SELECT COALESCE(NULLIF(origin_url, ''), signon_realm) AS url, username_value, password_value FROM logins WHERE blacklisted_by_user = 0").all();
        } catch {
          return;
        }
        for (const row of rows) {
          if (passwords.length >= 5000 || count >= 5000) break;
          const parsedUrl = normalizeLoginUrlAndHost(row.url, security);
          if (!parsedUrl) continue;
          const username = String(row.username_value || '').trim().slice(0, 320);
          const dedupeKey = `${parsedUrl.host}\0${username}`;
          if (seen.has(dedupeKey)) continue;

          const rawBlob = row.password_value;
          if (!rawBlob) continue;
          const blob = Buffer.isBuffer(rawBlob) ? rawBlob : Buffer.from(rawBlob);
          if (blob.length <= 31) continue;
          const prefix = blob.subarray(0, 3).toString('latin1');
          if (prefix !== 'v10' && prefix !== 'v11') continue;

          if (countOnly) {
            seen.add(dedupeKey);
            count++;
          } else {
            const password = decryptChromiumPasswordValue(blob, masterKey).slice(0, 1024);
            if (!password) continue;
            seen.add(dedupeKey);
            passwords.push({
              host: parsedUrl.host,
              url: parsedUrl.url,
              username,
              password,
              note: ''
            });
            count++;
          }
        }
      });
    }
  } finally {
    if (masterKey) masterKey.fill(0);
  }

  return { passwords, count };
}

function readFirefoxPlacesSqlite(placesPath, options = {}) {
  const {
    security,
    spaceName = 'Firefox',
    spaceColor = '#f97316',
    spaceBgColor = '#30221a',
    rootFoldersAsSpaces = false,
    limit = DEFAULT_HISTORY_LIMIT
  } = options;

  const bundle = emptyBundle();
  withSqliteCopy(placesPath, db => {
    // 1. History
    try {
      const histStmt = db.prepare("SELECT url, title, CAST(last_visit_date / 1000 AS INTEGER) AS last_visit_ms FROM moz_places WHERE url LIKE 'http%' AND last_visit_date IS NOT NULL ORDER BY last_visit_date DESC LIMIT ?");
      const rows = histStmt.all(Math.max(1, Math.min(5000, limit)));
      const seen = new Set();
      for (const row of rows) {
        const url = cleanUrl(row.url || '', security);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const ts = Number.isFinite(Number(row.last_visit_ms)) ? Math.round(Number(row.last_visit_ms)) : Date.now();
        bundle.history.push({ url, title: cleanText(row.title || '', 240, safeTitleFromUrl(url)), timestamp: ts });
      }
    } catch {}

    // 2. Bookmarks (full recursive folder/subfolder tree)
    try {
      const bmRows = db.prepare(`
        SELECT b.id, b.type, b.parent, b.position, b.title, b.guid, p.url
        FROM moz_bookmarks b
        LEFT JOIN moz_places p ON b.fk = p.id
        ORDER BY b.parent ASC, b.position ASC
      `).all();

      const byParent = new Map();
      const byGuid = new Map();
      for (const r of bmRows) {
        if (!byParent.has(r.parent)) byParent.set(r.parent, []);
        byParent.get(r.parent).push(r);
        if (r.guid) byGuid.set(r.guid, r);
      }

      const ensureDefaultSpace = () => {
        if (!bundle.spaces.length) {
          bundle.spaces.push({ name: cleanText(spaceName, 128, 'Firefox'), color: spaceColor, rgb: hexToRgbString(spaceColor), bgColor: spaceBgColor });
        }
        return 0;
      };

      let seq = 1;
      const makeTempId = () => `mozfld_${seq++}`;
      const visited = new Set();

      const walk = (parentDbId, spaceIndex, parentTempId, depth, isToolbarRoot) => {
        if (depth > MAX_FOLDER_DEPTH || visited.has(parentDbId)) return;
        visited.add(parentDbId);
        const kids = byParent.get(parentDbId) || [];
        let favCount = bundle.favorites.filter(f => f.spaceIndex === spaceIndex).length;

        for (const k of kids) {
          if (k.type === 1) {
            const url = cleanUrl(k.url || '', security);
            if (!url) continue;
            const title = cleanText(k.title || '', 240, safeTitleFromUrl(url));
            if (isToolbarRoot && !parentTempId && favCount < 12) {
              bundle.favorites.push({ title, url, spaceIndex });
              favCount++;
            } else {
              const entry = { title, url, spaceIndex };
              if (parentTempId) entry.folderTempId = parentTempId;
              bundle.pinnedTabs.push(entry);
            }
          } else if (k.type === 2) {
            const fname = cleanText(k.title || '', 128, 'Dossier');
            if (rootFoldersAsSpaces && depth === 0) {
              const idx = bundle.spaces.length;
              const pal = FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
              bundle.spaces.push({ name: fname, color: pal.color, rgb: hexToRgbString(pal.color), bgColor: pal.bgColor });
              walk(k.id, idx, '', 1, true);
            } else {
              const tempId = makeTempId();
              const folderObj = { tempId, name: fname, spaceIndex, collapsed: false };
              if (parentTempId) folderObj.parentTempId = parentTempId;
              bundle.folders.push(folderObj);
              walk(k.id, spaceIndex, tempId, depth + 1, false);
            }
          }
        }
      };

      const toolbar = byGuid.get('toolbar_____');
      const menu = byGuid.get('menu________');
      const unfiled = byGuid.get('unfiled_____');

      if (toolbar) {
        const idx = ensureDefaultSpace();
        walk(toolbar.id, idx, '', 0, true);
      }
      if (menu && (byParent.get(menu.id) || []).length) {
        const idx = ensureDefaultSpace();
        const tid = makeTempId();
        bundle.folders.push({ tempId: tid, name: 'Menu des marque-pages', spaceIndex: idx, collapsed: false });
        walk(menu.id, idx, tid, 1, false);
      }
      if (unfiled && (byParent.get(unfiled.id) || []).length) {
        const idx = ensureDefaultSpace();
        const tid = makeTempId();
        bundle.folders.push({ tempId: tid, name: 'Autres marque-pages', spaceIndex: idx, collapsed: false });
        walk(unfiled.id, idx, tid, 1, false);
      }
    } catch {}
  });

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: summarizeSpaces(bundle)
  };
}

// =============================================
// 6. BROWSER AUTO-DETECTION
// =============================================
function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_IMPORT_FILE_BYTES) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function listPackageDirs(packagesRoot, prefix) {
  const out = [];
  if (!packagesRoot || !fs.existsSync(packagesRoot)) return out;
  try {
    for (const ent of fs.readdirSync(packagesRoot, { withFileTypes: true })) {
      if (ent.isDirectory() && ent.name.toLowerCase().startsWith(prefix.toLowerCase())) {
        out.push(path.join(packagesRoot, ent.name));
      }
    }
  } catch {}
  return out;
}

function readNorlBundle(norlDir, { security, includeHistory = true, limit = DEFAULT_HISTORY_LIMIT } = {}) {
  const bundle = emptyBundle();
  if (!norlDir || !fs.existsSync(norlDir)) {
    return { ...bundle, stats: computeStats(bundle), spaceList: [], diaEncryptedNotice: false };
  }

  // 1. History (history.sqlite -> history table)
  if (includeHistory) {
    const histPath = path.join(norlDir, 'history.sqlite');
    const histRows = withSqliteCopy(histPath, db => {
      try {
        const rows = db.prepare("SELECT url, title, last_visit FROM history WHERE url LIKE 'http%' ORDER BY last_visit DESC LIMIT ?").all(Math.max(1, Math.min(5000, limit)));
        const out = [];
        const seen = new Set();
        for (const r of rows) {
          const url = cleanUrl(r.url || '', security);
          if (!url || seen.has(url)) continue;
          seen.add(url);
          let ts = Number(r.last_visit);
          if (!Number.isFinite(ts) || ts <= 0) ts = Date.now();
          else if (ts > 1e14) ts = Math.round(ts / 1000);
          else if (ts < 1e11) ts = Math.round(ts * 1000);
          out.push({ url, title: cleanText(r.title || '', 240, safeTitleFromUrl(url)), timestamp: ts });
        }
        return out;
      } catch {
        return [];
      }
    });
    if (Array.isArray(histRows)) bundle.history = histRows;
  }

  // 2. Open tabs from session.json (if any valid URLs exist)
  const sessionJson = readJsonSafe(path.join(norlDir, 'session.json'));
  const rawTabs = Array.isArray(sessionJson?.tabs) ? sessionJson.tabs : [];
  const validTabs = [];
  for (const t of rawTabs) {
    const url = cleanUrl(t?.url || '', security);
    if (!url) continue;
    validTabs.push({
      title: cleanText(t?.title || '', 240, safeTitleFromUrl(url)),
      url,
      spaceIndex: 0
    });
  }
  if (validTabs.length) {
    bundle.spaces.push({ name: 'Norl', color: '#6366f1', rgb: '99,102,241', bgColor: '#24233b' });
    bundle.openTabs = validTabs;
  }

  return {
    ...bundle,
    stats: computeStats(bundle),
    spaceList: summarizeSpaces(bundle),
    diaEncryptedNotice: false
  };
}

function expandWinEnv(str, env = process.env) {
  return String(str || '').replace(/%([^%]+)%/g, (_, key) => env[key] || env[key.toUpperCase()] || `%${key}%`);
}

function parseExePathFromCommand(rawCmd, env = process.env) {
  if (!rawCmd || typeof rawCmd !== 'string') return '';
  let s = expandWinEnv(rawCmd.trim(), env);
  let candidate = '';
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    candidate = end > 1 ? s.slice(1, end) : s.slice(1);
  } else {
    const exeIdx = s.toLowerCase().indexOf('.exe');
    candidate = exeIdx >= 0 ? s.slice(0, exeIdx + 4) : s.split(/\s+/)[0];
  }
  candidate = candidate.replace(/,\s*-?\d+\s*$/, '').trim();
  return candidate && /\.exe$/i.test(candidate) ? candidate : '';
}

async function discoverWindowsRegistryBrowsers(env = process.env) {
  const roots = [
    { query: 'HKLM\\SOFTWARE\\Clients\\StartMenuInternet', full: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet' },
    { query: 'HKCU\\SOFTWARE\\Clients\\StartMenuInternet', full: 'HKEY_CURRENT_USER\\SOFTWARE\\Clients\\StartMenuInternet' },
    { query: 'HKLM\\SOFTWARE\\WOW6432Node\\Clients\\StartMenuInternet', full: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Clients\\StartMenuInternet' }
  ];
  const entriesByKey = new Map();

  const outputs = await Promise.all(roots.map(root =>
    execFileAsync(REG_EXE, ['query', root.query, '/s'], {
      timeout: 4000,
      maxBuffer: 4 * 1024 * 1024
    }).catch(() => '')
  ));

  for (let ri = 0; ri < roots.length; ri++) {
    const root = roots[ri];
    const output = outputs[ri];
    if (!output) continue;

    let currentKey = '';
    for (const rawLine of output.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (!line) continue;
      if (/^HKEY_/i.test(line)) {
        currentKey = line.trim();
        continue;
      }
      if (!currentKey) continue;
      const m = line.match(/^\s*\([^)]+\)\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i);
      if (!m) continue;
      const val = m[1].trim();
      if (currentKey.length <= root.full.length + 1) continue;
      const rel = currentKey.slice(root.full.length + 1);
      if (!rel) continue;
      const parts = rel.split('\\');
      const clientId = parts[0];
      const subPath = parts.slice(1).join('\\').toLowerCase();
      const mapKey = clientId.toLowerCase();
      if (!entriesByKey.has(mapKey)) {
        entriesByKey.set(mapKey, { clientId, name: clientId, exePath: '', iconPath: '' });
      }
      const entry = entriesByKey.get(mapKey);
      if (!subPath) {
        entry.name = cleanText(val, 80, clientId);
      } else if (subPath === 'shell\\open\\command') {
        const exe = parseExePathFromCommand(val, env);
        if (exe) entry.exePath = exe;
      } else if (subPath === 'defaulticon') {
        const iconExe = parseExePathFromCommand(val, env);
        if (iconExe && !entry.exePath) entry.exePath = iconExe;
      }
    }
  }

  const seenExe = new Set();
  const out = [];
  for (const entry of entriesByKey.values()) {
    const exe = entry.exePath;
    if (!exe || !fs.existsSync(exe)) continue;
    const base = path.basename(exe).toLowerCase();
    if (base === 'iexplore.exe' || base === 'aero.exe' || base === 'electron.exe') continue;
    const normExe = path.resolve(exe).toLowerCase();
    if (seenExe.has(normExe)) continue;
    seenExe.add(normExe);
    out.push({ clientId: entry.clientId, name: entry.name, exePath: path.resolve(exe) });
  }
  return out;
}

async function findAppxPackageRoots(prefixes = []) {
  const result = {};
  if (!prefixes.length) return result;
  const regRoot = 'HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages';
  let output = '';
  try {
    output = await execFileAsync(REG_EXE, ['query', regRoot, '/s', '/v', 'PackageRootFolder'], {
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024
    });
  } catch {
    return result;
  }

  let currentPkg = '';
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^HKEY_/i.test(line)) {
      currentPkg = path.basename(line);
      continue;
    }
    const m = line.match(/^PackageRootFolder\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i);
    if (!m || !currentPkg) continue;
    for (const prefix of prefixes) {
      if (currentPkg.toLowerCase().startsWith(prefix.toLowerCase())) {
        const folder = m[1].trim();
        if (folder && fs.existsSync(folder)) {
          result[prefix] = folder;
        }
      }
    }
  }
  return result;
}

function findAppxLogoPath(pkgRoot) {
  if (!pkgRoot || !fs.existsSync(pkgRoot)) return '';
  const candidates = [
    path.join(pkgRoot, 'assets', 'AppList.targetsize-256_altform-unplated.png'),
    path.join(pkgRoot, 'assets', 'AppList.targetsize-48_altform-unplated.png'),
    path.join(pkgRoot, 'assets', 'AppList.targetsize-256.png'),
    path.join(pkgRoot, 'assets', 'AppInstaller.png')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return '';
}

function scanChromiumProfiles(userDataDir) {
  const profiles = [];
  if (!userDataDir || !fs.existsSync(userDataDir)) return profiles;
  const localStatePath = path.join(userDataDir, 'Local State');
  const localState = readJsonSafe(localStatePath);
  const infoCache = localState?.profile?.info_cache && typeof localState.profile.info_cache === 'object'
    ? localState.profile.info_cache
    : {};

  let dirs = [];
  try {
    dirs = fs.readdirSync(userDataDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !/^(System Profile|Guest Profile|Snapshots|Crashpad|BrowserMetrics)$/i.test(e.name))
      .filter(e => {
        if (/^(Default|Profile \d+)$/i.test(e.name)) return true;
        const pDir = path.join(userDataDir, e.name);
        return fs.existsSync(path.join(pDir, 'Bookmarks'))
          || fs.existsSync(path.join(pDir, 'History'))
          || fs.existsSync(path.join(pDir, 'Login Data'));
      })
      .map(e => e.name);
  } catch {}

  for (const dirName of dirs) {
    const profileDir = path.join(userDataDir, dirName);
    const meta = infoCache[dirName] || {};
    const fallbackName = dirName === 'Default'
      ? 'Profil principal'
      : dirName.replace(/^Profile Import\s+[0-9a-f-]{16,}$/i, 'Profil importé');
    const profileName = cleanText(meta.name || meta.gaia_name || fallbackName, 80, dirName);
    const highlightHex = argbIntToHex(meta.profile_highlight_color);
    const bookmarksPath = path.join(profileDir, 'Bookmarks');
    const historyPath = path.join(profileDir, 'History');
    const loginDataPath = path.join(profileDir, 'Login Data');
    const accountLoginDataPath = path.join(profileDir, 'Login Data For Account');
    const loginDataPaths = [loginDataPath, accountLoginDataPath].filter(p => fs.existsSync(p));
    const encryptedBookmarksPath = path.join(profileDir, 'EncryptedBookmarks2');
    const tabsDbPath = path.join(profileDir, 'tabs.db');
    profiles.push({
      dirName,
      profileDir,
      profileName,
      color: highlightHex || '#6366f1',
      hasBookmarks: fs.existsSync(bookmarksPath),
      hasHistory: fs.existsSync(historyPath),
      hasPasswords: loginDataPaths.length > 0 && fs.existsSync(localStatePath),
      hasEncryptedDia: fs.existsSync(encryptedBookmarksPath) || fs.existsSync(tabsDbPath),
      bookmarksPath,
      historyPath,
      loginDataPaths,
      localStatePath
    });
  }
  return profiles;
}

function classifyRegistryBrowser(regEntry, env = process.env) {
  const localApp = env.LOCALAPPDATA || '';
  const appData = env.APPDATA || '';
  const nameLower = (regEntry.name || '').toLowerCase();
  const exeLower = (regEntry.exePath || '').toLowerCase();
  const exeBase = path.basename(exeLower);

  if (exeBase === 'chrome.exe' || nameLower.includes('google chrome')) {
    return { browserId: 'chrome', browserName: 'Google Chrome', priority: 3, color: '#4285f4', kind: 'chromium', userDataDir: path.join(localApp, 'Google', 'Chrome', 'User Data') };
  }
  if (exeBase === 'msedge.exe' || nameLower.includes('microsoft edge')) {
    return { browserId: 'edge', browserName: 'Microsoft Edge', priority: 4, color: '#0ea5e9', kind: 'chromium', userDataDir: path.join(localApp, 'Microsoft', 'Edge', 'User Data') };
  }
  if (exeBase === 'brave.exe' || nameLower.includes('brave')) {
    return { browserId: 'brave', browserName: 'Brave', priority: 5, color: '#fb542b', kind: 'chromium', userDataDir: path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'User Data') };
  }
  if (exeBase === 'comet.exe' || nameLower.includes('comet') || exeLower.includes('\\perplexity\\comet\\')) {
    return { browserId: 'comet', browserName: 'Comet', priority: 6, color: '#20b8cd', kind: 'chromium', userDataDir: path.join(localApp, 'Perplexity', 'Comet', 'User Data') };
  }
  if (exeBase === 'aside.exe' || nameLower === 'aside') {
    return { browserId: 'aside', browserName: 'Aside', priority: 7, color: '#6366f1', kind: 'chromium', userDataDir: path.join(localApp, 'Aside', 'User Data') };
  }
  if (exeBase === 'samsunginternet.exe' || nameLower.includes('samsung')) {
    return { browserId: 'samsung', browserName: 'Samsung Browser', priority: 8, color: '#7c3aed', kind: 'chromium', userDataDir: path.join(localApp, 'Samsung', 'Internet', 'User Data') };
  }
  if (exeBase === 'vivaldi.exe' || nameLower.includes('vivaldi')) {
    return { browserId: 'vivaldi', browserName: 'Vivaldi', priority: 9, color: '#ef3939', kind: 'chromium', userDataDir: path.join(localApp, 'Vivaldi', 'User Data') };
  }
  if (exeLower.includes('opera gx') || nameLower.includes('opera gx')) {
    return { browserId: 'operagx', browserName: 'Opera GX', priority: 10, color: '#fa1e4e', kind: 'chromium', flat: true, userDataDir: path.join(appData, 'Opera Software', 'Opera GX Stable') };
  }
  if (exeBase === 'opera.exe' || nameLower === 'opera' || nameLower.includes('opera ')) {
    return { browserId: 'opera', browserName: 'Opera', priority: 11, color: '#ff1b2d', kind: 'chromium', flat: true, userDataDir: path.join(appData, 'Opera Software', 'Opera Stable') };
  }
  if (exeBase === 'zen.exe' || nameLower.includes('zen')) {
    return { browserId: 'zen', browserName: 'Zen Browser', priority: 12, color: '#f26b4e', kind: 'firefox', userDataDir: path.join(appData, 'zen', 'Profiles') };
  }
  if (exeBase === 'firefox.exe' || nameLower.includes('firefox')) {
    return { browserId: 'firefox', browserName: 'Mozilla Firefox', priority: 13, color: '#ff7139', kind: 'firefox', userDataDir: path.join(appData, 'Mozilla', 'Firefox', 'Profiles') };
  }
  if (exeBase === 'norl.exe' || nameLower === 'norl') {
    return { browserId: 'norl', browserName: 'Norl', priority: 14, color: '#6366f1', kind: 'norl', userDataDir: path.join(appData, 'Norl') };
  }

  // Generic Chromium / custom browser fallback from Registry exe path
  const slug = (regEntry.name || exeBase.replace(/\.exe$/i, '')).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'browser';
  const exeParent = path.dirname(regEntry.exePath);
  const exeGrandParent = path.dirname(exeParent);
  const candidates = [
    path.join(exeGrandParent, 'User Data'),
    path.join(localApp, regEntry.name, 'User Data'),
    path.join(localApp, path.basename(exeGrandParent), 'User Data')
  ];
  const matched = candidates.find(c => fs.existsSync(c)) || '';
  return {
    browserId: slug,
    browserName: regEntry.name,
    priority: 20,
    color: '#6366f1',
    kind: 'chromium',
    userDataDir: matched
  };
}

async function detectInstalledBrowsers({ env = process.env, platform = process.platform } = {}) {
  const sources = [];
  const seenKeys = new Set();
  const exeByBrowserId = new Map();
  const localApp = env.LOCALAPPDATA || '';
  const appData = env.APPDATA || '';
  const home = os.homedir();

  let appxRoots = {};
  let registryBrowsers = [];
  if (platform === 'win32') {
    [appxRoots, registryBrowsers] = await Promise.all([
      findAppxPackageRoots(['TheBrowserCompany.Arc_', 'TheBrowserCompany.Dia_']),
      discoverWindowsRegistryBrowsers(env)
    ]);
    for (const rb of registryBrowsers) {
      const cls = classifyRegistryBrowser(rb, env);
      if (!exeByBrowserId.has(cls.browserId)) exeByBrowserId.set(cls.browserId, rb.exePath);
    }
  }

  const pushSource = (src, dedupeKey) => {
    const key = dedupeKey.toLowerCase();
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    sources.push(src);
  };

  // --- 1. ARC (Priority #1) ---
  const arcIconPath = findAppxLogoPath(appxRoots['TheBrowserCompany.Arc_']);
  const arcCandidates = [];
  if (platform === 'win32' && localApp) {
    for (const pkg of listPackageDirs(path.join(localApp, 'Packages'), 'TheBrowserCompany.Arc_')) {
      arcCandidates.push(path.join(pkg, 'LocalCache', 'Local', 'Arc'));
    }
    arcCandidates.push(path.join(localApp, 'Arc'));
  } else if (platform === 'darwin') {
    arcCandidates.push(path.join(home, 'Library', 'Application Support', 'Arc'));
  }
  for (const arcRoot of arcCandidates) {
    const sidebarPath = path.join(arcRoot, 'StorableSidebar.json');
    if (!fs.existsSync(sidebarPath)) continue;
    const udDir = path.join(arcRoot, 'User Data');
    const arcLocalStatePath = path.join(udDir, 'Local State');
    const historyCandidates = [];
    const loginDataCandidates = [];
    for (const p of scanChromiumProfiles(udDir)) {
      if (p.hasHistory) historyCandidates.push(p.historyPath);
      if (Array.isArray(p.loginDataPaths) && p.loginDataPaths.length) {
        loginDataCandidates.push(...p.loginDataPaths);
      }
    }
    const canArcPasswords = loginDataCandidates.length > 0 && fs.existsSync(arcLocalStatePath);
    const sbJson = readJsonSafe(sidebarPath);
    const preview = sbJson ? parseArcSidebar(sbJson) : null;
    pushSource({
      id: opaqueId('arc'),
      browserId: 'arc',
      browserName: 'Arc',
      profileName: preview?.spaces?.length ? `${preview.spaces.length} espaces` : 'Sidebar Arc',
      kind: 'arc',
      priority: 1,
      diaEncryptedNotice: false,
      capabilities: {
        spaces: true,
        favorites: Boolean(preview?.stats?.favorites),
        folders: Boolean(preview?.stats?.folders || preview?.stats?.pinnedTabs),
        openTabs: Boolean(preview?.stats?.openTabs),
        history: historyCandidates.length > 0,
        passwords: canArcPasswords
      },
      _internalPaths: {
        sidebarPath,
        historyPaths: historyCandidates,
        loginDataPaths: canArcPasswords ? loginDataCandidates : [],
        localStatePath: canArcPasswords ? arcLocalStatePath : '',
        iconPath: arcIconPath,
        exePath: ''
      }
    }, `arc:${sidebarPath}`);
    break;
  }

  // --- 2. DIA (Priority #2) ---
  const diaIconPath = findAppxLogoPath(appxRoots['TheBrowserCompany.Dia_']);
  const diaCandidates = [];
  if (platform === 'win32' && localApp) {
    for (const pkg of listPackageDirs(path.join(localApp, 'Packages'), 'TheBrowserCompany.Dia_')) {
      diaCandidates.push(path.join(pkg, 'LocalCache', 'Local', 'Dia', 'User Data'));
    }
    diaCandidates.push(path.join(localApp, 'Dia', 'User Data'));
  } else if (platform === 'darwin') {
    diaCandidates.push(path.join(home, 'Library', 'Application Support', 'Dia', 'User Data'));
  }
  for (const diaUD of diaCandidates) {
    if (!fs.existsSync(diaUD)) continue;
    for (const prof of scanChromiumProfiles(diaUD)) {
      const bmJson = prof.hasBookmarks ? readJsonSafe(prof.bookmarksPath) : null;
      const bmParsed = bmJson ? parseChromiumBookmarks(bmJson) : null;
      const bmCount = bmParsed ? (bmParsed.stats.favorites + bmParsed.stats.pinnedTabs) : 0;
      const diaEncryptedNotice = prof.hasEncryptedDia && bmCount === 0;
      pushSource({
        id: opaqueId('dia'),
        browserId: 'dia',
        browserName: 'Dia',
        profileName: prof.profileName,
        kind: 'dia',
        priority: 2,
        diaEncryptedNotice,
        capabilities: {
          spaces: bmCount > 0,
          favorites: Boolean(bmParsed?.stats?.favorites),
          folders: Boolean(bmParsed?.stats?.folders || bmParsed?.stats?.pinnedTabs),
          openTabs: false,
          history: prof.hasHistory,
          passwords: Boolean(prof.hasPasswords)
        },
        _internalPaths: {
          bookmarksPath: prof.hasBookmarks ? prof.bookmarksPath : '',
          historyPath: prof.hasHistory ? prof.historyPath : '',
          loginDataPaths: prof.hasPasswords ? prof.loginDataPaths : [],
          localStatePath: prof.hasPasswords ? prof.localStatePath : '',
          color: prof.color,
          diaEncryptedNotice,
          iconPath: diaIconPath,
          exePath: ''
        }
      }, `dia:${prof.profileDir}`);
    }
  }

  // Helper to add a browser definition cleanly
  const addBrowserDef = (def, exePath = '') => {
    const dir = def.userDataDir || def.dir || '';
    if (!dir || !fs.existsSync(dir)) return;

    if (def.kind === 'norl') {
      const hist = path.join(dir, 'history.sqlite');
      const sess = path.join(dir, 'session.json');
      if (!fs.existsSync(hist) && !fs.existsSync(sess)) return;
      pushSource({
        id: opaqueId('norl'),
        browserId: 'norl',
        browserName: def.browserName,
        profileName: 'Profil principal',
        kind: 'norl',
        priority: def.priority,
        diaEncryptedNotice: false,
        capabilities: { spaces: false, favorites: false, folders: false, openTabs: fs.existsSync(sess), history: fs.existsSync(hist), passwords: false },
        _internalPaths: { norlDir: dir, color: def.color, iconPath: '', exePath }
      }, `norl:${dir}`);
      return;
    }

    if (def.kind === 'firefox') {
      try {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!ent.isDirectory()) continue;
          const placesPath = path.join(dir, ent.name, 'places.sqlite');
          if (!fs.existsSync(placesPath)) continue;
          const cleanName = ent.name.replace(/^[a-z0-9]+\./i, '') || ent.name;
          pushSource({
            id: opaqueId(def.browserId),
            browserId: def.browserId,
            browserName: def.browserName,
            profileName: cleanText(cleanName, 80, ent.name),
            kind: 'firefox',
            priority: def.priority,
            diaEncryptedNotice: false,
            capabilities: { spaces: true, favorites: true, folders: true, openTabs: false, history: true, passwords: false },
            _internalPaths: { placesPath, color: def.color, iconPath: '', exePath }
          }, `${def.browserId}:${placesPath}`);
        }
      } catch {}
      return;
    }

    if (def.flat) {
      const bm = path.join(dir, 'Bookmarks');
      const hi = path.join(dir, 'History');
      const ld = path.join(dir, 'Login Data');
      const lda = path.join(dir, 'Login Data For Account');
      const ls = path.join(dir, 'Local State');
      const loginDataPaths = [ld, lda].filter(p => fs.existsSync(p));
      const hasPasswords = loginDataPaths.length > 0 && fs.existsSync(ls);
      if (fs.existsSync(bm) || fs.existsSync(hi) || hasPasswords) {
        pushSource({
          id: opaqueId(def.browserId),
          browserId: def.browserId,
          browserName: def.browserName,
          profileName: 'Profil principal',
          kind: 'chromium',
          priority: def.priority,
          diaEncryptedNotice: false,
          capabilities: { spaces: fs.existsSync(bm), favorites: fs.existsSync(bm), folders: fs.existsSync(bm), openTabs: false, history: fs.existsSync(hi), passwords: hasPasswords },
          _internalPaths: {
            bookmarksPath: fs.existsSync(bm) ? bm : '',
            historyPath: fs.existsSync(hi) ? hi : '',
            loginDataPaths: hasPasswords ? loginDataPaths : [],
            localStatePath: hasPasswords ? ls : '',
            color: def.color,
            iconPath: '',
            exePath
          }
        }, `${def.browserId}:${dir}`);
      }
      return;
    }

    for (const prof of scanChromiumProfiles(dir)) {
      if (!prof.hasBookmarks && !prof.hasHistory && !prof.hasPasswords) continue;
      pushSource({
        id: opaqueId(def.browserId),
        browserId: def.browserId,
        browserName: def.browserName,
        profileName: prof.profileName,
        kind: 'chromium',
        priority: def.priority,
        diaEncryptedNotice: false,
        capabilities: { spaces: prof.hasBookmarks, favorites: prof.hasBookmarks, folders: prof.hasBookmarks, openTabs: false, history: prof.hasHistory, passwords: Boolean(prof.hasPasswords) },
        _internalPaths: {
          bookmarksPath: prof.hasBookmarks ? prof.bookmarksPath : '',
          historyPath: prof.hasHistory ? prof.historyPath : '',
          loginDataPaths: prof.hasPasswords ? prof.loginDataPaths : [],
          localStatePath: prof.hasPasswords ? prof.localStatePath : '',
          color: def.color,
          iconPath: '',
          exePath
        }
      }, `${def.browserId}:${prof.profileDir}`);
    }
  };

  // --- 3. REGISTRY-DISCOVERED BROWSERS (All browsers installed on Windows) ---
  for (const rb of registryBrowsers) {
    const cls = classifyRegistryBrowser(rb, env);
    addBrowserDef(cls, rb.exePath);
  }

  // --- 4. KNOWN PATHS FALLBACK (macOS/Linux + Windows browsers not in Registry) ---
  const knownDefs = platform === 'win32' ? [
    { browserId: 'chrome', browserName: 'Google Chrome', kind: 'chromium', priority: 3, userDataDir: path.join(localApp, 'Google', 'Chrome', 'User Data'), color: '#4285f4' },
    { browserId: 'edge', browserName: 'Microsoft Edge', kind: 'chromium', priority: 4, userDataDir: path.join(localApp, 'Microsoft', 'Edge', 'User Data'), color: '#0ea5e9' },
    { browserId: 'brave', browserName: 'Brave', kind: 'chromium', priority: 5, userDataDir: path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'User Data'), color: '#fb542b' },
    { browserId: 'comet', browserName: 'Comet', kind: 'chromium', priority: 6, userDataDir: path.join(localApp, 'Perplexity', 'Comet', 'User Data'), color: '#20b8cd' },
    { browserId: 'aside', browserName: 'Aside', kind: 'chromium', priority: 7, userDataDir: path.join(localApp, 'Aside', 'User Data'), color: '#6366f1' },
    { browserId: 'samsung', browserName: 'Samsung Browser', kind: 'chromium', priority: 8, userDataDir: path.join(localApp, 'Samsung', 'Internet', 'User Data'), color: '#7c3aed' },
    { browserId: 'vivaldi', browserName: 'Vivaldi', kind: 'chromium', priority: 9, userDataDir: path.join(localApp, 'Vivaldi', 'User Data'), color: '#ef3939' },
    { browserId: 'operagx', browserName: 'Opera GX', kind: 'chromium', priority: 10, userDataDir: path.join(appData, 'Opera Software', 'Opera GX Stable'), color: '#fa1e4e', flat: true },
    { browserId: 'opera', browserName: 'Opera', kind: 'chromium', priority: 11, userDataDir: path.join(appData, 'Opera Software', 'Opera Stable'), color: '#ff1b2d', flat: true },
    { browserId: 'zen', browserName: 'Zen Browser', kind: 'firefox', priority: 12, userDataDir: path.join(appData, 'zen', 'Profiles'), color: '#f26b4e' },
    { browserId: 'firefox', browserName: 'Mozilla Firefox', kind: 'firefox', priority: 13, userDataDir: path.join(appData, 'Mozilla', 'Firefox', 'Profiles'), color: '#ff7139' },
    { browserId: 'norl', browserName: 'Norl', kind: 'norl', priority: 14, userDataDir: path.join(appData, 'Norl'), color: '#6366f1' }
  ] : platform === 'darwin' ? [
    { browserId: 'chrome', browserName: 'Google Chrome', kind: 'chromium', priority: 3, userDataDir: path.join(home, 'Library', 'Application Support', 'Google', 'Chrome'), color: '#4285f4' },
    { browserId: 'edge', browserName: 'Microsoft Edge', kind: 'chromium', priority: 4, userDataDir: path.join(home, 'Library', 'Application Support', 'Microsoft Edge'), color: '#0ea5e9' },
    { browserId: 'brave', browserName: 'Brave', kind: 'chromium', priority: 5, userDataDir: path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser'), color: '#fb542b' },
    { browserId: 'vivaldi', browserName: 'Vivaldi', kind: 'chromium', priority: 9, userDataDir: path.join(home, 'Library', 'Application Support', 'Vivaldi'), color: '#ef3939' },
    { browserId: 'zen', browserName: 'Zen Browser', kind: 'firefox', priority: 12, userDataDir: path.join(home, 'Library', 'Application Support', 'zen', 'Profiles'), color: '#f26b4e' },
    { browserId: 'firefox', browserName: 'Mozilla Firefox', kind: 'firefox', priority: 13, userDataDir: path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles'), color: '#ff7139' }
  ] : [
    { browserId: 'chrome', browserName: 'Google Chrome', kind: 'chromium', priority: 3, userDataDir: path.join(home, '.config', 'google-chrome'), color: '#4285f4' },
    { browserId: 'brave', browserName: 'Brave', kind: 'chromium', priority: 5, userDataDir: path.join(home, '.config', 'BraveSoftware', 'Brave-Browser'), color: '#fb542b' },
    { browserId: 'firefox', browserName: 'Mozilla Firefox', kind: 'firefox', priority: 13, userDataDir: path.join(home, '.mozilla', 'firefox'), color: '#ff7139' }
  ];

  for (const def of knownDefs) {
    addBrowserDef(def, exeByBrowserId.get(def.browserId) || '');
  }

  sources.sort((a, b) => a.priority - b.priority || a.browserName.localeCompare(b.browserName));
  return sources;
}

// =============================================
// 7. UNIFIED SOURCE & FILE LOADERS
// =============================================
async function loadSourceBundle(source, { security, rootFoldersAsSpaces = false, includeHistory = true, passwordMode = 'none', unwrapKeyFn } = {}) {
  if (!source || !source._internalPaths) {
    const empty = emptyBundle();
    return { ...empty, stats: computeStats(empty), spaceList: [], diaEncryptedNotice: false };
  }
  const p = source._internalPaths;

  if (source.kind === 'arc') {
    const json = readJsonSafe(p.sidebarPath);
    const parsed = json ? parseArcSidebar(json, { security }) : { ...emptyBundle(), stats: computeStats(emptyBundle()), spaceList: [] };
    if (includeHistory && Array.isArray(p.historyPaths) && p.historyPaths.length) {
      const seen = new Set();
      const hist = [];
      for (const hp of p.historyPaths) {
        for (const item of readChromiumHistorySqlite(hp, { security, limit: DEFAULT_HISTORY_LIMIT })) {
          if (!seen.has(item.url)) { seen.add(item.url); hist.push(item); }
        }
      }
      hist.sort((a, b) => b.timestamp - a.timestamp);
      parsed.history = hist.slice(0, DEFAULT_HISTORY_LIMIT);
    }
    let passwordCount = 0;
    if ((passwordMode === 'count' || passwordMode === 'decrypt') && Array.isArray(p.loginDataPaths) && p.loginDataPaths.length && p.localStatePath) {
      const pwdRes = await readChromiumPasswordsSqliteAsync(p.loginDataPaths, p.localStatePath, {
        security,
        countOnly: passwordMode === 'count',
        unwrapKeyFn
      });
      if (passwordMode === 'decrypt') parsed.passwords = pwdRes.passwords;
      passwordCount = pwdRes.count;
    }
    parsed.stats = computeStats(parsed);
    if (passwordMode === 'count') parsed.stats.passwords = passwordCount;
    parsed.spaceList = summarizeSpaces(parsed);
    parsed.diaEncryptedNotice = false;
    return parsed;
  }

  if (source.kind === 'chromium' || source.kind === 'dia') {
    const bmJson = p.bookmarksPath ? readJsonSafe(p.bookmarksPath) : null;
    const parsed = bmJson
      ? parseChromiumBookmarks(bmJson, {
          security,
          spaceName: source.kind === 'dia' ? (source.profileName || 'Dia') : source.browserName,
          spaceColor: p.color || '#6366f1',
          spaceBgColor: darkenHex(p.color || '#6366f1', 0.25),
          rootFoldersAsSpaces
        })
      : { ...emptyBundle(), stats: computeStats(emptyBundle()), spaceList: [] };
    if (includeHistory && p.historyPath) {
      parsed.history = readChromiumHistorySqlite(p.historyPath, { security, limit: DEFAULT_HISTORY_LIMIT });
    }
    let passwordCount = 0;
    if ((passwordMode === 'count' || passwordMode === 'decrypt') && Array.isArray(p.loginDataPaths) && p.loginDataPaths.length && p.localStatePath) {
      const pwdRes = await readChromiumPasswordsSqliteAsync(p.loginDataPaths, p.localStatePath, {
        security,
        countOnly: passwordMode === 'count',
        unwrapKeyFn
      });
      if (passwordMode === 'decrypt') parsed.passwords = pwdRes.passwords;
      passwordCount = pwdRes.count;
    }
    parsed.stats = computeStats(parsed);
    if (passwordMode === 'count') parsed.stats.passwords = passwordCount;
    parsed.spaceList = summarizeSpaces(parsed);
    parsed.diaEncryptedNotice = Boolean(p.diaEncryptedNotice && (parsed.stats.favorites + parsed.stats.pinnedTabs) === 0);
    return parsed;
  }

  if (source.kind === 'firefox') {
    const parsed = readFirefoxPlacesSqlite(p.placesPath, {
      security,
      spaceName: source.browserName,
      spaceColor: p.color || '#ff7139',
      spaceBgColor: darkenHex(p.color || '#ff7139', 0.25),
      rootFoldersAsSpaces,
      limit: includeHistory ? DEFAULT_HISTORY_LIMIT : 0
    });
    if (!includeHistory) parsed.history = [];
    parsed.stats = computeStats(parsed);
    parsed.spaceList = summarizeSpaces(parsed);
    parsed.diaEncryptedNotice = false;
    return parsed;
  }

  if (source.kind === 'norl') {
    return readNorlBundle(p.norlDir, { security, includeHistory });
  }

  const empty = emptyBundle();
  return { ...empty, stats: computeStats(empty), spaceList: [], diaEncryptedNotice: false };
}

function parseImportedFile(filePath, { security, rootFoldersAsSpaces = false } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const st = fs.statSync(filePath);
  if (!st.isFile() || st.size <= 0 || st.size > MAX_IMPORT_FILE_BYTES) return null;
  const content = fs.readFileSync(filePath, 'utf8');
  const trimmed = content.trim();
  const baseName = path.basename(filePath);

  if (trimmed.startsWith('{')) {
    let json = null;
    try { json = JSON.parse(trimmed); } catch { return null; }
    if (json?.sidebar?.containers) {
      const parsed = parseArcSidebar(json, { security });
      return { format: 'arc-json', formatLabel: 'Arc · StorableSidebar.json', fileName: baseName, ...parsed };
    }
    if (json?.roots) {
      const parsed = parseChromiumBookmarks(json, { security, spaceName: path.basename(baseName, path.extname(baseName)) || 'Favoris', rootFoldersAsSpaces });
      return { format: 'chromium-json', formatLabel: 'Favoris Chromium (JSON)', fileName: baseName, ...parsed };
    }
    return null;
  }

  if (/<!doctype\s+netscape-bookmark|<dl\b|<h3\b/i.test(trimmed.slice(0, 4000)) || /\.html?$/i.test(baseName)) {
    const parsed = parseNetscapeBookmarksHtml(trimmed, { security, spaceName: path.basename(baseName, path.extname(baseName)) || 'Favoris HTML', rootFoldersAsSpaces });
    return { format: 'netscape-html', formatLabel: 'Favoris HTML (Netscape)', fileName: baseName, ...parsed };
  }

  if (/\.csv$/i.test(baseName) || /^(name|url|origin|hostname|website)\s*,/i.test(trimmed.slice(0, 400))) {
    const parsed = parsePasswordsCsv(trimmed, { security });
    return { format: 'passwords-csv', formatLabel: 'Mots de passe (CSV)', fileName: baseName, ...parsed };
  }

  return null;
}

async function extractWindowsExeIcons(exePaths = []) {
  const result = new Map();
  if (process.platform !== 'win32') return result;
  const unique = [...new Set(exePaths.filter(p => typeof p === 'string' && p && /\.exe$/i.test(p) && fs.existsSync(p)))];
  if (!unique.length) return result;

  // Pass paths via temp UTF-8 JSON file to avoid any shell injection / escaping risk
  let tmpFile = '';
  try {
    tmpFile = path.join(os.tmpdir(), `aero-icons-${crypto.randomBytes(6).toString('hex')}.json`);
    await fs.promises.writeFile(tmpFile, JSON.stringify(unique), 'utf8');
    const psScript = [
      'Add-Type -AssemblyName System.Drawing',
      "$code = 'using System; using System.Runtime.InteropServices; public static class AeroWinIco { [DllImport(\"user32.dll\", CharSet = CharSet.Unicode)] public static extern uint PrivateExtractIcons(string f, int i, int cx, int cy, IntPtr[] h, uint[] id, uint n, uint fl); [DllImport(\"user32.dll\")] public static extern bool DestroyIcon(IntPtr h); }'",
      'Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing',
      `$paths = Get-Content -LiteralPath '${tmpFile.replace(/'/g, "''")}' -Raw -Encoding UTF8 | ConvertFrom-Json`,
      '$out = @{}',
      'foreach ($p in $paths) {',
      '  try {',
      '    $h = New-Object IntPtr[] 1; $id = New-Object uint32[] 1',
      '    $cnt = [AeroWinIco]::PrivateExtractIcons([string]$p, 0, 64, 64, $h, $id, 1, 0)',
      '    if ($cnt -gt 0 -and $h[0] -ne [IntPtr]::Zero) {',
      '      $ico = [System.Drawing.Icon]::FromHandle($h[0])',
      '      $bmp = $ico.ToBitmap()',
      '      $ms = New-Object System.IO.MemoryStream',
      '      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)',
      '      $out[[string]$p] = "data:image/png;base64," + [Convert]::ToBase64String($ms.ToArray())',
      '      $ms.Dispose(); $bmp.Dispose(); $ico.Dispose(); [void][AeroWinIco]::DestroyIcon($h[0])',
      '    }',
      '  } catch {}',
      '}',
      '$out | ConvertTo-Json -Compress'
    ].join('\n');

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    const stdout = (await execFileAsync(POWERSHELL_EXE, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      timeout: 6000,
      maxBuffer: 8 * 1024 * 1024
    })).trim();
    if (stdout && stdout.startsWith('{')) {
      const parsed = JSON.parse(stdout);
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.startsWith('data:image/png;base64,')) {
          result.set(k.toLowerCase(), v);
        }
      }
    }
  } catch {
  } finally {
    if (tmpFile) {
      await fs.promises.unlink(tmpFile).catch(() => {});
    }
  }
  return result;
}

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBookmarksHtml({ spaces = [], folders = [], tabs = [] } = {}) {
  const safeSpaces = Array.isArray(spaces) ? spaces : [];
  const safeFolders = Array.isArray(folders) ? folders : [];
  const safeTabs = Array.isArray(tabs) ? tabs : [];
  const nowSec = Math.floor(Date.now() / 1000);
  const isHttp = u => typeof u === 'string' && /^https?:\/\//i.test(u);

  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- Exported by Aero Browser -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>'
  ];

  const writeLink = (tab, indent) => {
    const rawUrl = tab?.pinnedUrl && isHttp(tab.pinnedUrl) ? tab.pinnedUrl : tab?.url;
    if (!isHttp(rawUrl)) return;
    const title = escapeHtmlAttr(String(tab?.title || rawUrl).slice(0, 240));
    lines.push(`${indent}<DT><A HREF="${escapeHtmlAttr(rawUrl)}" ADD_DATE="${nowSec}">${title}</A>`);
  };

  // Favorites folder
  const favorites = safeTabs.filter(t => t && t.favorite && !t.private && isHttp(t.pinnedUrl || t.url));
  if (favorites.length) {
    lines.push(`    <DT><H3 ADD_DATE="${nowSec}">Favoris Aero</H3>`);
    lines.push('    <DL><p>');
    for (const fav of favorites) writeLink(fav, '        ');
    lines.push('    </DL><p>');
  }

  // Recursive folder writer with cycle guard
  const writeFolder = (folder, spaceIdx, indent, visited) => {
    if (!folder || !folder.id || visited.has(folder.id)) return;
    visited.add(folder.id);
    const name = escapeHtmlAttr(String(folder.name || 'Dossier').slice(0, 128));
    lines.push(`${indent}<DT><H3 ADD_DATE="${nowSec}">${name}</H3>`);
    lines.push(`${indent}<DL><p>`);
    const childFolders = safeFolders.filter(f => f && f.space === spaceIdx && f.parentId === folder.id);
    for (const cf of childFolders) writeFolder(cf, spaceIdx, indent + '    ', visited);
    const folderTabs = safeTabs.filter(t => t && !t.favorite && !t.private && t.space === spaceIdx && t.folderId === folder.id);
    for (const ft of folderTabs) writeLink(ft, indent + '    ');
    lines.push(`${indent}</DL><p>`);
  };

  safeSpaces.forEach((sp, idx) => {
    const rootFolders = safeFolders.filter(f => f && f.space === idx && !f.parentId);
    const rootPinned = safeTabs.filter(t => t && !t.favorite && !t.private && t.pinned && !t.folderId && t.space === idx);
    if (!rootFolders.length && !rootPinned.length) return;
    const spName = escapeHtmlAttr(String(sp?.name || `Espace ${idx + 1}`).slice(0, 128));
    lines.push(`    <DT><H3 ADD_DATE="${nowSec}">${spName}</H3>`);
    lines.push('    <DL><p>');
    const visited = new Set();
    for (const rf of rootFolders) writeFolder(rf, idx, '        ', visited);
    for (const pt of rootPinned) writeLink(pt, '        ');
    lines.push('    </DL><p>');
  });

  lines.push('</DL><p>');
  return lines.join('\n') + '\n';
}

module.exports = {
  parseArcSidebar,
  parseChromiumBookmarks,
  parseNetscapeBookmarksHtml,
  parsePasswordsCsv,
  buildBookmarksHtml,
  readChromiumHistorySqlite,
  readChromiumPasswordsSqlite,
  decryptChromiumPasswordValue,
  readFirefoxPlacesSqlite,
  readNorlBundle,
  detectInstalledBrowsers,
  extractWindowsExeIcons,
  loadSourceBundle,
  parseImportedFile
};
