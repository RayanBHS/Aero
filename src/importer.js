// =============================================
// AERO BROWSER — Importateur de données (UI & Fusion)
// Arc, Dia, Chrome, Edge, Brave, Opera, Vivaldi, Firefox, Zen, HTML & CSV
// =============================================

let importerInitialized = false;
let importerSources = [];
let importerSelected = null; // { kind: 'source', id } | { kind: 'file', fileToken, fileName, formatLabel }
let importerPreview = null;
let importerBusy = false;

function plural(n, singular, pluralWord = singular + 's') {
  return `${n} ${n > 1 ? pluralWord : singular}`;
}

function setImportResult(kind, title, detail = '') {
  const banner = document.getElementById('import-result-banner');
  if (!banner) return;
  if (!title) {
    banner.classList.add('hidden');
    banner.replaceChildren();
    return;
  }
  banner.className = `import-result-banner is-${kind}`;
  const strong = document.createElement('strong');
  strong.textContent = title;
  banner.replaceChildren(strong);
  if (detail) {
    const p = document.createElement('span');
    p.textContent = detail;
    banner.appendChild(p);
  }
}

function setImportControlsBusy(busy) {
  importerBusy = busy;
  const runBtn = document.getElementById('btn-import-run');
  const refreshBtn = document.getElementById('btn-import-refresh');
  const fileBtn = document.getElementById('btn-import-file');
  if (runBtn) {
    runBtn.disabled = busy || !importerPreview;
    runBtn.textContent = busy ? 'Importation…' : 'Importer dans Aero';
  }
  if (refreshBtn) refreshBtn.disabled = busy;
  if (fileBtn) fileBtn.disabled = busy;
}

function renderImportSourcesList() {
  const listEl = document.getElementById('import-sources-list');
  if (!listEl) return;
  listEl.replaceChildren();

  if (!importerSources.length) {
    const empty = document.createElement('div');
    empty.className = 'import-empty-sources';
    empty.textContent = 'Aucun navigateur compatible détecté automatiquement. Utilisez « Importer un fichier… » ci-dessus.';
    listEl.appendChild(empty);
    return;
  }

  for (const src of importerSources) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = importerSelected?.kind === 'source' && importerSelected.id === src.id;
    btn.className = `import-source-row ${isActive ? 'is-selected' : ''}`;
    btn.dataset.sourceId = src.id;

    const ic = document.createElement('span');
    const validIcon = typeof src.iconDataUrl === 'string' && /^data:image\/(?:png|jpeg|jpg|webp|x-icon);base64,/i.test(src.iconDataUrl);
    const needsLightPlate = validIcon && src.browserId === 'aside';
    ic.className = validIcon
      ? (needsLightPlate ? 'import-source-icon is-light-plate' : 'import-source-icon')
      : 'import-source-icon is-monogram';
    ic.setAttribute('aria-hidden', 'true');
    if (validIcon) {
      const img = document.createElement('img');
      img.className = 'import-source-logo';
      img.src = src.iconDataUrl;
      img.alt = '';
      img.draggable = false;
      ic.appendChild(img);
    } else {
      ic.textContent = (src.browserName || '?').trim().charAt(0).toUpperCase();
    }

    const text = document.createElement('span');
    text.className = 'import-source-meta';
    const titleRow = document.createElement('span');
    titleRow.className = 'import-source-title-row';
    const name = document.createElement('strong');
    name.textContent = src.browserName;
    titleRow.appendChild(name);
    if (src.browserId === 'arc' || src.browserId === 'dia') {
      const tag = document.createElement('span');
      tag.className = 'import-source-tag';
      tag.textContent = src.browserId === 'arc' ? 'Espaces & Dossiers' : 'Profils & Favoris';
      titleRow.appendChild(tag);
    }
    const sub = document.createElement('small');
    const caps = [];
    if (src.profileName) caps.push(src.profileName);
    if (src.diaEncryptedNotice) caps.push('Favoris chiffrés');
    else if (src.capabilities?.spaces && src.browserId === 'arc') caps.push('Espaces');
    else if (src.capabilities?.history) caps.push('Historique');
    if (src.capabilities?.passwords) caps.push('Mots de passe');
    sub.textContent = caps.join(' · ') || 'Profil détecté';
    text.append(titleRow, sub);

    const check = document.createElement('span');
    check.className = 'import-source-check';
    check.setAttribute('aria-hidden', 'true');
    if (isActive) {
      check.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    }

    btn.append(ic, text, check);
    btn.addEventListener('click', () => selectImportSource(src.id));
    listEl.appendChild(btn);
  }
}

function renderImportPreview() {
  const configSec = document.getElementById('import-config-section');
  const diaNotice = document.getElementById('import-dia-notice');
  const sourceBadge = document.getElementById('import-selected-label');
  const spacesWrap = document.getElementById('import-spaces-preview');
  const rootFoldersRow = document.getElementById('import-opt-root-spaces-row');
  const mergeCurrentEl = document.getElementById('import-opt-merge-current');
  const spacesCheck = document.getElementById('import-opt-spaces');
  const favCheck = document.getElementById('import-opt-favorites');
  const foldersCheck = document.getElementById('import-opt-folders');
  const openTabsRow = document.getElementById('import-opt-opentabs-row');
  const openTabsCheck = document.getElementById('import-opt-opentabs');
  const historyRow = document.getElementById('import-opt-history-row');
  const historyCheck = document.getElementById('import-opt-history');
  const pwdRow = document.getElementById('import-opt-passwords-row');
  const pwdCheck = document.getElementById('import-opt-passwords');
  const runBtn = document.getElementById('btn-import-run');

  if (!configSec) return;
  if (!importerPreview) {
    configSec.classList.add('hidden');
    if (diaNotice) diaNotice.classList.add('hidden');
    if (runBtn) runBtn.disabled = true;
    return;
  }

  const stats = importerPreview.stats || {};
  const isDiaNotice = Boolean(importerPreview.diaEncryptedNotice);
  if (diaNotice) diaNotice.classList.toggle('hidden', !isDiaNotice);

  configSec.classList.remove('hidden');
  if (sourceBadge) {
    const label = importerSelected?.kind === 'file'
      ? `${importerPreview.formatLabel || 'Fichier'} · ${importerSelected.fileName}`
      : `${importerPreview.browserName || 'Navigateur'}${importerPreview.profileName ? ` · ${importerPreview.profileName}` : ''}`;
    sourceBadge.textContent = label;
  }

  // Space preview chips
  if (spacesWrap) {
    spacesWrap.replaceChildren();
    const list = Array.isArray(importerPreview.spaceList) ? importerPreview.spaceList : [];
    if (list.length) {
      spacesWrap.classList.remove('hidden');
      for (const sp of list.slice(0, 16)) {
        const chip = document.createElement('div');
        chip.className = 'import-space-chip';
        if (sp.icon) {
          const ic = document.createElement('span');
          ic.className = 'import-space-chip-emoji';
          ic.textContent = sp.icon;
          chip.appendChild(ic);
        } else {
          const dot = document.createElement('span');
          dot.className = 'import-space-chip-dot';
          dot.style.background = /^#[0-9a-f]{6}$/i.test(sp.color || '') ? sp.color : '#6366f1';
          chip.appendChild(dot);
        }
        const label = document.createElement('span');
        label.className = 'import-space-chip-name';
        label.textContent = sp.name;
        const meta = document.createElement('span');
        meta.className = 'import-space-chip-meta';
        const parts = [];
        if (sp.favorites > 0) parts.push(`${sp.favorites} fav.`);
        if (sp.folders > 0) {
          parts.push(sp.subfolders > 0 ? `${sp.folders} dos. (${sp.subfolders} sous-dos.)` : `${sp.folders} dos.`);
        }
        if (sp.tabs > 0) parts.push(`${sp.tabs} ong.`);
        meta.textContent = parts.join(' · ') || 'Vide';
        chip.append(label, meta);
        spacesWrap.appendChild(chip);
      }
    } else {
      spacesWrap.classList.add('hidden');
    }
  }

  // Option rows & live counts
  const setCount = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const showRootFoldersAsSpaces = ['chromium', 'dia', 'firefox', 'chromium-json', 'netscape-html'].includes(importerPreview.kind || importerPreview.format)
    || importerPreview.format === 'chromium-json'
    || importerPreview.format === 'netscape-html';
  if (rootFoldersRow) rootFoldersRow.classList.toggle('hidden', !showRootFoldersAsSpaces || (stats.folders || 0) === 0);

  setCount('import-count-spaces', stats.spaces ? plural(stats.spaces, 'espace') : 'Aucun espace');
  setCount('import-count-favorites', stats.favorites ? plural(stats.favorites, 'favori') : 'Aucun favori');
  setCount(
    'import-count-folders',
    (stats.folders || stats.pinnedTabs)
      ? `${plural(stats.folders || 0, 'dossier')}${stats.subfolders > 0 ? ` (dont ${plural(stats.subfolders, 'sous-dossier')})` : ''} · ${plural(stats.pinnedTabs || 0, 'onglet')}`
      : 'Aucun dossier ni onglet épinglé'
  );
  setCount('import-count-opentabs', stats.openTabs ? plural(stats.openTabs, 'onglet ouvert', 'onglets ouverts') : 'Aucun');
  setCount('import-count-history', stats.history ? plural(stats.history, 'page récente', 'pages récentes') : 'Aucun historique');
  setCount('import-count-passwords', stats.passwords ? plural(stats.passwords, 'identifiant') : 'Aucun');

  if (spacesCheck) {
    const canSpaces = (stats.spaces || 0) > 0;
    spacesCheck.disabled = !canSpaces;
    if (!canSpaces) spacesCheck.checked = false;
  }
  if (favCheck) {
    const canFav = (stats.favorites || 0) > 0;
    favCheck.disabled = !canFav;
    if (!canFav) favCheck.checked = false;
    else if (canFav && !favCheck.dataset.userTouched) favCheck.checked = true;
  }
  if (foldersCheck) {
    const canFld = (stats.folders || 0) + (stats.pinnedTabs || 0) > 0;
    foldersCheck.disabled = !canFld;
    if (!canFld) foldersCheck.checked = false;
    else if (canFld && !foldersCheck.dataset.userTouched) foldersCheck.checked = true;
  }
  if (openTabsRow && openTabsCheck) {
    const hasOpen = (stats.openTabs || 0) > 0;
    openTabsRow.classList.toggle('hidden', !hasOpen);
    openTabsCheck.disabled = !hasOpen;
    if (!hasOpen) openTabsCheck.checked = false;
  }
  if (historyRow && historyCheck) {
    const hasHist = (stats.history || 0) > 0;
    historyRow.classList.toggle('hidden', !hasHist && importerSelected?.kind === 'file');
    historyCheck.disabled = !hasHist;
    if (!hasHist) historyCheck.checked = false;
    else if (!historyCheck.dataset.userTouched) historyCheck.checked = true;
  }
  if (pwdRow && pwdCheck) {
    const hasPwd = (stats.passwords || 0) > 0;
    pwdRow.classList.toggle('hidden', !hasPwd);
    pwdCheck.disabled = !hasPwd;
    pwdCheck.checked = hasPwd;
  }
  if (mergeCurrentEl && spacesCheck) {
    mergeCurrentEl.disabled = !spacesCheck.checked;
  }

  const totalImportable = (stats.spaces || 0) + (stats.favorites || 0) + (stats.folders || 0) + (stats.pinnedTabs || 0) + (stats.openTabs || 0) + (stats.history || 0) + (stats.passwords || 0);
  if (runBtn) runBtn.disabled = importerBusy || totalImportable === 0;
}

async function selectImportSource(sourceId) {
  importerSelected = { kind: 'source', id: sourceId };
  importerPreview = null;
  setImportResult('', '');
  renderImportSourcesList();
  const rootAsSpaces = Boolean(document.getElementById('import-opt-root-spaces')?.checked);
  try {
    const res = await window.api.invoke('import-preview-source', {
      sourceId,
      rootFoldersAsSpaces: rootAsSpaces
    });
    if (res?.ok) {
      importerPreview = res;
      // Reset auto-checked flags for the newly picked source
      ['import-opt-favorites', 'import-opt-folders', 'import-opt-history'].forEach(id => {
        const el = document.getElementById(id);
        if (el) delete el.dataset.userTouched;
      });
      renderImportPreview();
    } else {
      setImportResult('error', 'Lecture impossible', 'Impossible d’analyser ce profil de navigateur.');
    }
  } catch {
    setImportResult('error', 'Erreur d’analyse', 'La lecture locale a échoué.');
  }
}

async function pickImportFile() {
  if (importerBusy) return;
  setImportResult('', '');
  const rootAsSpaces = Boolean(document.getElementById('import-opt-root-spaces')?.checked);
  try {
    const res = await window.api.invoke('import-pick-file', { rootFoldersAsSpaces: rootAsSpaces });
    if (!res || res.canceled) return;
    if (!res.ok) {
      setImportResult('error', 'Format non reconnu', 'Choisissez StorableSidebar.json (Arc), Bookmarks (Chromium/Dia), un export HTML ou un fichier CSV.');
      return;
    }
    importerSelected = {
      kind: 'file',
      fileToken: res.fileToken,
      fileName: res.fileName,
      formatLabel: res.formatLabel
    };
    importerPreview = res;
    ['import-opt-favorites', 'import-opt-folders', 'import-opt-history'].forEach(id => {
      const el = document.getElementById(id);
      if (el) delete el.dataset.userTouched;
    });
    renderImportSourcesList();
    renderImportPreview();
  } catch {
    setImportResult('error', 'Impossible d’ouvrir le fichier', 'Vérifiez que le fichier est lisible et non corrompu.');
  }
}

function mergeImportedPayload(payload, options = {}) {
  const summary = { spaces: 0, folders: 0, subfolders: 0, favorites: 0, pinnedTabs: 0, openTabs: 0, history: 0 };
  const mergeIntoCurrent = Boolean(options.mergeIntoCurrentSpace);
  const spaceIndexMap = new Map(); // imported spaceIdx -> Aero SPACES index
  let firstImportedSpaceIdx = state.activeSpace;

  // 1. Spaces
  const importedSpaces = Array.isArray(payload?.spaces) ? payload.spaces : [];
  if (importedSpaces.length && options.spaces && !mergeIntoCurrent) {
    importedSpaces.forEach((sp, idx) => {
      const normName = String(sp.name || '').trim() || `Espace ${idx + 1}`;
      let targetIdx = SPACES.findIndex(existing => (existing.name || '').trim().toLowerCase() === normName.toLowerCase());
      if (targetIdx < 0) {
        const col = /^#[0-9a-f]{6}$/i.test(sp.color || '') ? sp.color : '#6366f1';
        const rgb = typeof sp.rgb === 'string' && /^\d{1,3},\d{1,3},\d{1,3}$/.test(sp.rgb) ? sp.rgb : hexToRgbString(col);
        const bgCol = /^#[0-9a-f]{6}$/i.test(sp.bgColor || '') ? sp.bgColor : '#24233b';
        const nextSpace = { name: normName, color: col, rgb, bgColor: bgCol };
        if (sp.icon && typeof sp.icon === 'string') nextSpace.icon = sp.icon;
        targetIdx = SPACES.length;
        SPACES.push(nextSpace);
        summary.spaces++;
      }
      if (idx === 0) firstImportedSpaceIdx = targetIdx;
      spaceIndexMap.set(idx, targetIdx);
    });
  } else {
    importedSpaces.forEach((_sp, idx) => spaceIndexMap.set(idx, state.activeSpace));
  }

  const resolveSpace = idx => spaceIndexMap.has(idx) ? spaceIndexMap.get(idx) : state.activeSpace;

  // 2. Folders & Nested Subfolders (preserve arbitrary depth + deduplicate)
  const tempToRealFolderId = new Map();
  const importedFolders = Array.isArray(payload?.folders) ? payload.folders : [];
  if (importedFolders.length && options.folders) {
    const remaining = importedFolders.slice();
    let madeProgress = true;
    let passes = 0;
    while (remaining.length && madeProgress && passes < 16) {
      madeProgress = false;
      passes++;
      for (let i = remaining.length - 1; i >= 0; i--) {
        const f = remaining[i];
        const hasParentTemp = Boolean(f.parentTempId);
        if (hasParentTemp && !tempToRealFolderId.has(f.parentTempId)) continue;
        const spaceIdx = resolveSpace(f.spaceIndex || 0);
        const parentRealId = hasParentTemp ? tempToRealFolderId.get(f.parentTempId) : undefined;
        const fname = String(f.name || 'Dossier').trim().slice(0, 128) || 'Dossier';

        const existing = state.folders.find(ex =>
          ex.space === spaceIdx &&
          (ex.parentId || undefined) === parentRealId &&
          ex.name.trim().toLowerCase() === fname.toLowerCase()
        );
        if (existing) {
          tempToRealFolderId.set(f.tempId, existing.id);
        } else {
          const newId = 'fld_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
          const created = { id: newId, name: fname, space: spaceIdx, collapsed: f.collapsed === true };
          if (parentRealId) {
            created.parentId = parentRealId;
            summary.subfolders++;
          }
          state.folders.push(created);
          tempToRealFolderId.set(f.tempId, newId);
          summary.folders++;
        }
        remaining.splice(i, 1);
        madeProgress = true;
      }
    }
    // Any unresolved folders (e.g., broken parent ref) attach at root so nothing is lost
    for (const f of remaining) {
      const spaceIdx = resolveSpace(f.spaceIndex || 0);
      const fname = String(f.name || 'Dossier').trim().slice(0, 128) || 'Dossier';
      const newId = 'fld_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
      state.folders.push({ id: newId, name: fname, space: spaceIdx, collapsed: false });
      tempToRealFolderId.set(f.tempId, newId);
      summary.folders++;
    }
  }

  const now = Date.now();
  const makeTabObj = (item, extra) => ({
    id: 'tab_' + Math.random().toString(36).slice(2, 11),
    url: item.url,
    title: String(item.title || item.url).slice(0, 240),
    favicon: null,
    active: false,
    sleeping: true,
    createdTime: Number.isFinite(item.createdAt) ? item.createdAt : now,
    lastAccessed: now,
    ...extra
  });

  // 3. Favorites
  if (Array.isArray(payload?.favorites) && options.favorites) {
    const seenFavs = new Set(state.tabs.filter(t => t.favorite).map(t => `${t.space}\0${t.url}`));
    for (const fav of payload.favorites) {
      const spaceIdx = resolveSpace(fav.spaceIndex || 0);
      const key = `${spaceIdx}\0${fav.url}`;
      if (seenFavs.has(key)) continue;
      seenFavs.add(key);
      state.tabs.push(makeTabObj(fav, {
        space: spaceIdx,
        favorite: true,
        pinned: false,
        pinnedUrl: fav.url
      }));
      summary.favorites++;
    }
  }

  // 4. Pinned tabs (inside folders, subfolders, or space root)
  if (Array.isArray(payload?.pinnedTabs) && options.folders) {
    const seenPinned = new Set(state.tabs.filter(t => t.pinned && !t.favorite).map(t => `${t.space}\0${t.folderId || ''}\0${t.url}`));
    for (const tab of payload.pinnedTabs) {
      const spaceIdx = resolveSpace(tab.spaceIndex || 0);
      const realFolderId = tab.folderTempId ? (tempToRealFolderId.get(tab.folderTempId) || undefined) : undefined;
      const key = `${spaceIdx}\0${realFolderId || ''}\0${tab.url}`;
      if (seenPinned.has(key)) continue;
      seenPinned.add(key);
      const extra = { space: spaceIdx, favorite: false, pinned: true, pinnedUrl: tab.url };
      if (realFolderId) extra.folderId = realFolderId;
      state.tabs.push(makeTabObj(tab, extra));
      summary.pinnedTabs++;
    }
  }

  // 5. Open (Today) tabs
  if (Array.isArray(payload?.openTabs) && options.openTabs) {
    const seenOpen = new Set(state.tabs.filter(t => !t.pinned && !t.favorite).map(t => `${t.space}\0${t.url}`));
    for (const tab of payload.openTabs) {
      const spaceIdx = resolveSpace(tab.spaceIndex || 0);
      const key = `${spaceIdx}\0${tab.url}`;
      if (seenOpen.has(key)) continue;
      seenOpen.add(key);
      state.tabs.push(makeTabObj(tab, { space: spaceIdx, favorite: false, pinned: false }));
      summary.openTabs++;
    }
  }

  // 6. History
  if (Array.isArray(payload?.history) && options.history) {
    const byUrl = new Map();
    for (const h of state.history) {
      if (h && h.url) byUrl.set(h.url, h);
    }
    for (const h of payload.history) {
      if (!h || !h.url) continue;
      const prev = byUrl.get(h.url);
      const ts = Number.isFinite(h.timestamp) ? h.timestamp : now;
      if (!prev) {
        byUrl.set(h.url, { url: h.url, title: String(h.title || h.url).slice(0, 240), timestamp: ts });
        summary.history++;
      } else if (ts > (prev.timestamp || 0)) {
        prev.timestamp = ts;
        if (h.title) prev.title = String(h.title).slice(0, 240);
      }
    }
    state.history = [...byUrl.values()].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 5000);
  }

  // Persist & refresh UI
  saveSpaces();
  saveFolders();
  saveTabs();
  if (typeof saveHistory === 'function') saveHistory();
  if (typeof renderSpaceDots === 'function') renderSpaceDots();
  if (summary.spaces > 0 && typeof switchSpace === 'function') {
    switchSpace(firstImportedSpaceIdx);
  } else if (typeof renderTabs === 'function') {
    renderTabs();
  }
  if (typeof renderSettingsSpacesList === 'function') renderSettingsSpacesList();
  if (typeof syncSettingsVisualControls === 'function') syncSettingsVisualControls();

  return summary;
}

async function runBrowserImport() {
  if (importerBusy || !importerSelected || !importerPreview) return;
  const options = {
    spaces: Boolean(document.getElementById('import-opt-spaces')?.checked),
    favorites: Boolean(document.getElementById('import-opt-favorites')?.checked),
    folders: Boolean(document.getElementById('import-opt-folders')?.checked),
    openTabs: Boolean(document.getElementById('import-opt-opentabs')?.checked),
    history: Boolean(document.getElementById('import-opt-history')?.checked),
    passwords: Boolean(document.getElementById('import-opt-passwords')?.checked),
    mergeIntoCurrentSpace: Boolean(document.getElementById('import-opt-merge-current')?.checked),
    rootFoldersAsSpaces: Boolean(document.getElementById('import-opt-root-spaces')?.checked)
  };
  if (!options.favorites && !options.folders && !options.openTabs && !options.history && !options.passwords && !options.spaces) {
    setImportResult('error', 'Rien à importer', 'Cochez au moins une catégorie à importer.');
    return;
  }

  setImportControlsBusy(true);
  setImportResult('', '');
  try {
    const req = importerSelected.kind === 'source'
      ? { sourceId: importerSelected.id, options }
      : { fileToken: importerSelected.fileToken, options };
    const res = await window.api.invoke('import-execute', req);
    if (!res?.ok || !res.payload) {
      setImportResult('error', 'Échec de l’importation', 'Impossible d’extraire les données sélectionnées.');
      return;
    }
    const merged = mergeImportedPayload(res.payload, options);
    const pwdCount = res.stats?.passwords || 0;
    if (pwdCount > 0 && typeof loadPasswords === 'function') {
      await loadPasswords().catch(() => {});
      if (typeof updatePasswordsCountUI === 'function') updatePasswordsCountUI();
    }
    const parts = [];
    if (merged.spaces) parts.push(plural(merged.spaces, 'espace'));
    if (merged.favorites) parts.push(plural(merged.favorites, 'favori'));
    if (merged.folders) {
      parts.push(merged.subfolders > 0
        ? `${plural(merged.folders, 'dossier')} (${plural(merged.subfolders, 'sous-dossier')})`
        : plural(merged.folders, 'dossier'));
    }
    if (merged.pinnedTabs) parts.push(plural(merged.pinnedTabs, 'onglet épinglé', 'onglets épinglés'));
    if (merged.openTabs) parts.push(plural(merged.openTabs, 'onglet ouvert', 'onglets ouverts'));
    if (merged.history) parts.push(plural(merged.history, 'page d’historique', 'pages d’historique'));
    if (pwdCount) parts.push(plural(pwdCount, 'mot de passe', 'mots de passe'));

    setImportResult(
      'ok',
      parts.length ? 'Importation terminée' : 'Tout était déjà présent dans Aero',
      parts.length ? parts.join(' · ') : 'Aucun doublon n’a été créé.'
    );
    if (typeof showToast === 'function') {
      showToast(parts.length ? `Import terminé (${parts.length} catégories)` : 'Déjà importé dans Aero');
    }
  } catch {
    setImportResult('error', 'Erreur inattendue', 'L’importation a été interrompue.');
  } finally {
    setImportControlsBusy(false);
  }
}

async function refreshDetectedBrowsers() {
  const listEl = document.getElementById('import-sources-list');
  if (listEl) {
    listEl.replaceChildren();
    const loading = document.createElement('div');
    loading.className = 'import-empty-sources';
    loading.textContent = 'Recherche des navigateurs installés…';
    listEl.appendChild(loading);
  }
  try {
    const res = await window.api.invoke('import-detect-browsers');
    importerSources = Array.isArray(res?.sources) ? res.sources : [];
    renderImportSourcesList();
    // Auto-select Arc or Dia first when nothing is selected yet
    if (!importerSelected && importerSources.length) {
      await selectImportSource(importerSources[0].id);
    }
  } catch {
    importerSources = [];
    renderImportSourcesList();
  }
}

function initBrowserImporterUI() {
  if (!importerInitialized) {
    importerInitialized = true;
    document.getElementById('btn-import-refresh')?.addEventListener('click', () => {
      importerSelected = null;
      importerPreview = null;
      renderImportPreview();
      setImportResult('', '');
      refreshDetectedBrowsers();
    });
    document.getElementById('btn-import-file')?.addEventListener('click', pickImportFile);
    document.getElementById('btn-import-dia-file')?.addEventListener('click', pickImportFile);
    document.getElementById('btn-import-run')?.addEventListener('click', runBrowserImport);

    ['import-opt-favorites', 'import-opt-folders', 'import-opt-history'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', e => {
        e.target.dataset.userTouched = '1';
      });
    });

    document.getElementById('import-opt-spaces')?.addEventListener('change', e => {
      const mergeEl = document.getElementById('import-opt-merge-current');
      if (mergeEl) mergeEl.disabled = !e.target.checked;
    });

    document.getElementById('import-opt-root-spaces')?.addEventListener('change', async () => {
      if (importerSelected?.kind === 'source') {
        await selectImportSource(importerSelected.id);
      } else if (importerSelected?.kind === 'file') {
        setImportResult('info', 'Relancez la sélection du fichier', 'Activez cette option puis choisissez de nouveau le fichier pour recalculer les espaces.');
      }
    });
  }
  refreshDetectedBrowsers();
}
