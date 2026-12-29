'use strict';

const fs = require('node:fs');
const path = require('node:path');

const AEROLOGIE_APP_META = Object.freeze({
  calculatrice: Object.freeze({
    id: 'calculatrice',
    kind: 'builtin',
    name: 'Calculatrice',
    shortcutName: 'Calculatrice Aero',
    description: 'Calculatrice scientifique et grapheur Aero',
    aumid: 'com.aero.browser.app.calculatrice',
    url: 'aero:calculatrice',
    width: 980,
    height: 700,
    minWidth: 520,
    minHeight: 540
  }),
  musique: Object.freeze({
    id: 'musique',
    kind: 'web',
    name: 'Jamal',
    shortcutName: 'Jamal',
    description: 'Lecteur de musique Jamal',
    aumid: 'com.aero.browser.app.musique',
    url: 'https://jamalmusic.onrender.com/',
    width: 1120,
    height: 740,
    minWidth: 460,
    minHeight: 520
  }),
  notes: Object.freeze({
    id: 'notes',
    kind: 'builtin',
    name: 'Notes',
    shortcutName: 'Notes Aero',
    description: 'Notes rapides et tableaux Easel Aero',
    aumid: 'com.aero.browser.app.notes',
    url: 'aero:notes',
    width: 1020,
    height: 700,
    minWidth: 560,
    minHeight: 480
  }),
  pdf: Object.freeze({
    id: 'pdf',
    kind: 'builtin',
    name: 'PDF',
    shortcutName: 'Lecteur PDF Aero',
    description: 'Lecteur PDF intégré Aero',
    aumid: 'com.aero.browser.app.pdf',
    url: 'aero:pdf',
    width: 1120,
    height: 780,
    minWidth: 560,
    minHeight: 500
  }),
  chrono: Object.freeze({
    id: 'chrono',
    kind: 'builtin',
    name: 'Chrono',
    shortcutName: 'Chrono Aero',
    description: 'Chronomètre, minuteur et Pomodoro Aero',
    aumid: 'com.aero.browser.app.chrono',
    url: 'aero:chrono',
    width: 720,
    height: 620,
    minWidth: 460,
    minHeight: 480
  }),
  images: Object.freeze({
    id: 'images',
    kind: 'builtin',
    name: 'Studio Image',
    shortcutName: 'Studio Image Aero',
    description: 'Convertir, compresser et redimensionner vos images hors-ligne',
    aumid: 'com.aero.browser.app.images',
    url: 'aero:images',
    width: 1100,
    height: 720,
    minWidth: 640,
    minHeight: 520
  }),
  meteo: Object.freeze({
    id: 'meteo',
    kind: 'builtin',
    name: 'Météo',
    shortcutName: 'Météo Aero',
    description: 'Prévisions météo épurées sans pub (Open-Meteo)',
    aumid: 'com.aero.browser.app.meteo',
    url: 'aero:meteo',
    width: 960,
    height: 680,
    minWidth: 520,
    minHeight: 480
  })
});

const APP_IDS = Object.freeze(Object.keys(AEROLOGIE_APP_META));

function getAppMeta(appId) {
  if (typeof appId !== 'string') return null;
  const key = appId.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(AEROLOGIE_APP_META, key)
    ? AEROLOGIE_APP_META[key]
    : null;
}

function parseCliAerologieApp(argv) {
  if (!Array.isArray(argv)) return null;
  for (let i = 0; i < argv.length; i++) {
    const raw = String(argv[i] || '').trim();
    if (raw.startsWith('--aero-app=')) {
      const val = raw.slice('--aero-app='.length).trim().replace(/^["']|["']$/g, '');
      const meta = getAppMeta(val);
      if (meta) return meta;
    } else if (raw === '--aero-app' && i + 1 < argv.length) {
      const val = String(argv[i + 1] || '').trim().replace(/^["']|["']$/g, '');
      const meta = getAppMeta(val);
      if (meta) return meta;
    }
  }
  return null;
}

function buildIcoFromPngBuffers(entries) {
  const valid = Array.isArray(entries)
    ? entries.filter(e => e && Buffer.isBuffer(e.pngBuffer) && e.pngBuffer.length > 0)
    : [];
  if (!valid.length) return null;

  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize + dirEntrySize * valid.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // image type: icon
  header.writeUInt16LE(valid.length, 4); // count

  let offset = header.length;
  const chunks = [header];

  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    const w = Number.isFinite(item.width) ? Math.max(1, Math.min(256, Math.round(item.width))) : 256;
    const h = Number.isFinite(item.height) ? Math.max(1, Math.min(256, Math.round(item.height))) : 256;
    const pos = headerSize + i * dirEntrySize;
    header.writeUInt8(w >= 256 ? 0 : w, pos);
    header.writeUInt8(h >= 256 ? 0 : h, pos + 1);
    header.writeUInt8(0, pos + 2); // color palette
    header.writeUInt8(0, pos + 3); // reserved
    header.writeUInt16LE(1, pos + 4); // color planes
    header.writeUInt16LE(32, pos + 6); // bits per pixel
    header.writeUInt32LE(item.pngBuffer.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    chunks.push(item.pngBuffer);
    offset += item.pngBuffer.length;
  }

  return Buffer.concat(chunks, offset);
}

function writeAppIco(appId, iconPngDataUrl, { iconsDir, nativeImage, fallbackIcoPath } = {}) {
  const meta = getAppMeta(appId);
  if (!meta) return fallbackIcoPath || '';
  const targetPath = iconsDir ? path.join(iconsDir, `${meta.id}.ico`) : '';

  if (
    targetPath &&
    typeof iconPngDataUrl === 'string' &&
    /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(iconPngDataUrl) &&
    nativeImage &&
    typeof nativeImage.createFromBuffer === 'function'
  ) {
    try {
      const b64 = iconPngDataUrl.slice(iconPngDataUrl.indexOf(',') + 1);
      const rawBuf = Buffer.from(b64, 'base64');
      const img = nativeImage.createFromBuffer(rawBuf);
      if (img && !img.isEmpty()) {
        const sizes = [256, 48, 32];
        const entries = sizes.map(sz => {
          const resized = img.resize({ width: sz, height: sz, quality: 'best' });
          return { width: sz, height: sz, pngBuffer: resized.toPNG() };
        });
        const icoBuf = buildIcoFromPngBuffers(entries);
        if (icoBuf) {
          fs.mkdirSync(iconsDir, { recursive: true });
          fs.writeFileSync(targetPath, icoBuf);
          return targetPath;
        }
      }
    } catch {}
  }

  if (targetPath && fs.existsSync(targetPath)) {
    return targetPath;
  }
  if (fallbackIcoPath) {
    const unpackedPath = fallbackIcoPath.includes('app.asar' + path.sep)
      ? fallbackIcoPath.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep)
      : fallbackIcoPath;
    if (fs.existsSync(unpackedPath)) {
      if (iconsDir) {
        try {
          const copied = path.join(iconsDir, 'aero-fallback.ico');
          if (path.resolve(unpackedPath) !== path.resolve(copied)) {
            fs.mkdirSync(iconsDir, { recursive: true });
            fs.copyFileSync(unpackedPath, copied);
          }
          return copied;
        } catch {}
      }
      return unpackedPath;
    }
    if (fs.existsSync(fallbackIcoPath)) {
      return fallbackIcoPath;
    }
  }
  return '';
}

function getShortcutPaths(appId, { appDataDir, desktopDir } = {}) {
  const meta = getAppMeta(appId);
  if (!meta) return { startMenuPath: '', desktopPath: '' };
  const fileName = `${meta.shortcutName}.lnk`;
  const startMenuPath = appDataDir
    ? path.join(appDataDir, 'Microsoft', 'Windows', 'Start Menu', 'Programs', fileName)
    : '';
  const desktopPath = desktopDir
    ? path.join(desktopDir, fileName)
    : '';
  return { startMenuPath, desktopPath };
}

function getShortcutStatus(appId, dirs = {}) {
  const meta = getAppMeta(appId);
  if (!meta) return { appId: String(appId || ''), startMenu: false, desktop: false };
  const { startMenuPath, desktopPath } = getShortcutPaths(meta.id, dirs);
  return {
    appId: meta.id,
    startMenu: Boolean(startMenuPath && fs.existsSync(startMenuPath)),
    desktop: Boolean(desktopPath && fs.existsSync(desktopPath))
  };
}

function getAllShortcutStatuses(dirs = {}) {
  const out = {};
  for (const id of APP_IDS) {
    const status = getShortcutStatus(id, dirs);
    out[id] = { startMenu: status.startMenu, desktop: status.desktop };
  }
  return out;
}

function buildRelaunchArgs(appId, { isPackaged, repoDir } = {}) {
  const meta = getAppMeta(appId);
  if (!meta) return '';
  if (isPackaged) return `--aero-app=${meta.id}`;
  return `"${repoDir}" --aero-app=${meta.id}`;
}

function setShortcut({
  appId,
  location,
  enabled,
  iconPngDataUrl,
  appDataDir,
  desktopDir,
  iconsDir,
  fallbackIcoPath,
  execPath,
  isPackaged,
  repoDir,
  nativeImage,
  writeShortcutLink
}) {
  const meta = getAppMeta(appId);
  if (!meta) return { ok: false, error: 'invalid-app' };
  if (!['start-menu', 'desktop', 'both'].includes(location)) {
    return { ok: false, error: 'invalid-location' };
  }

  const dirs = { appDataDir, desktopDir };
  const { startMenuPath, desktopPath } = getShortcutPaths(meta.id, dirs);
  const targets = [];
  if (location === 'start-menu' || location === 'both') targets.push(startMenuPath);
  if (location === 'desktop' || location === 'both') targets.push(desktopPath);

  if (enabled) {
    if (typeof writeShortcutLink !== 'function') {
      return { ok: false, error: 'shortcut-api-unavailable' };
    }
    const icoPath = writeAppIco(meta.id, iconPngDataUrl, { iconsDir, nativeImage, fallbackIcoPath });
    const args = buildRelaunchArgs(meta.id, { isPackaged, repoDir });
    const cwd = isPackaged ? path.dirname(execPath) : repoDir;

    for (const lnkPath of targets) {
      if (!lnkPath) continue;
      fs.mkdirSync(path.dirname(lnkPath), { recursive: true });
      const op = fs.existsSync(lnkPath) ? 'replace' : 'create';
      const ok = writeShortcutLink(lnkPath, op, {
        target: execPath,
        args,
        cwd,
        icon: icoPath || execPath,
        iconIndex: 0,
        description: meta.description,
        appUserModelId: meta.aumid
      });
      if (!ok) {
        return {
          ok: false,
          error: 'write-failed',
          ...getShortcutStatus(meta.id, dirs),
          iconPath: icoPath
        };
      }
    }
    return {
      ok: true,
      ...getShortcutStatus(meta.id, dirs),
      iconPath: icoPath
    };
  }

  for (const lnkPath of targets) {
    if (!lnkPath) continue;
    try {
      if (fs.existsSync(lnkPath)) fs.unlinkSync(lnkPath);
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'remove-failed',
        ...getShortcutStatus(meta.id, dirs),
        iconPath: ''
      };
    }
  }
  return {
    ok: true,
    ...getShortcutStatus(meta.id, dirs),
    iconPath: iconsDir ? path.join(iconsDir, `${meta.id}.ico`) : ''
  };
}

module.exports = {
  AEROLOGIE_APP_META,
  APP_IDS,
  getAppMeta,
  parseCliAerologieApp,
  buildIcoFromPngBuffers,
  writeAppIco,
  getShortcutPaths,
  getShortcutStatus,
  getAllShortcutStatuses,
  buildRelaunchArgs,
  setShortcut
};
