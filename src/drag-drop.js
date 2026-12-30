// Keep the source in place until the pointer is released, while smoothly sliding sibling rows out of the way.
function moveTab(id, targetId, category, after = false, folderId = null) {
  const tab = state.tabs.find(t => t.id === id);
  if (!tab || id === targetId) return;
  if (tab.private && (category === 'favorites' || category === 'pinned')) {
    return showToast('Un onglet privé ne peut pas être épinglé.');
  }
  const rest = state.tabs.filter(t => t !== tab);
  const index = rest.findIndex(t => t.id === targetId);
  if (targetId && index < 0) return;

  tab.favorite = category === 'favorites';
  tab.pinned = category === 'pinned';
  tab.space = state.activeSpace;

  if (tab.favorite || tab.pinned) {
    if (!tab.pinnedUrl) tab.pinnedUrl = tab.url;
  } else {
    delete tab.pinnedUrl;
  }

  if (category === 'pinned' && typeof folderId === 'string' && folderId) {
    tab.folderId = folderId;
    const fld = state.folders.find(f => f.id === folderId);
    if (fld && fld.collapsed) {
      fld.collapsed = false;
      saveFolders();
    }
  } else if (category === 'pinned' && folderId === null && targetId) {
    const targetTab = rest[index];
    if (targetTab?.folderId) tab.folderId = targetTab.folderId;
    else delete tab.folderId;
  } else {
    delete tab.folderId;
  }

  rest.splice(index < 0 ? rest.length : index + Number(after), 0, tab);
  state.tabs = rest;
  if (typeof detachTabFromSplitGroups === 'function') {
    const grp = typeof findSplitGroupForTab === 'function' ? findSplitGroupForTab(id) : null;
    if (grp && (category === 'favorites' || tab.folderId || !grp.tabIds.some(gid => gid === targetId))) {
      detachTabFromSplitGroups(id);
    }
  }
  renderTabs();
  saveTabs();
}

function populateGhostIcon(container, tab) {
  if (tab?.private) {
    container.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab?.favicon) {
    const img = document.createElement('img');
    img.src = tab.favicon;
    img.onerror = () => { container.innerHTML = defaultFavSVG(tab); };
    container.appendChild(img);
  } else {
    container.innerHTML = defaultFavSVG(tab);
  }
}

function buildTabGhost(tabId, width = 220, compact = false) {
  const tab = state.tabs.find(t => t.id === tabId);
  const isVisible = Boolean(tab && activePanes().some(p => state.activeTabId[p] === tab.id));
  const ghost = document.createElement('div');
  ghost.className = `tab-preview ${isVisible ? 'is-active' : ''} ${compact ? 'is-compact' : ''}`.trim();
  ghost.style.width = `${Math.max(150, Math.round(width))}px`;

  const fav = document.createElement('div');
  fav.className = 'tab-fav';
  populateGhostIcon(fav, tab);
  ghost.appendChild(fav);

  const title = document.createElement('div');
  title.className = 'tab-title';
  title.textContent = tab?.title || 'Onglet';
  ghost.appendChild(title);

  return ghost;
}

function setupDragAndDrop() {
  const sidebar = document.getElementById('sidebar');
  const frame = document.getElementById('split-container');
  const favSection = document.querySelector('.favorites-section');
  const favGrid = document.getElementById('favorites-grid');
  let drag, marker, raf;
  const shiftedEls = new Set();
  const paddedLists = new Set();
  const scrollArea = sidebar.querySelector('.tabs-scroll-area');
  let rectCache = new WeakMap();
  let rectCacheScrollTop = -1;

  function invalidateRectCache() {
    rectCache = new WeakMap();
    rectCacheScrollTop = scrollArea ? scrollArea.scrollTop : -1;
  }

  function clearMarker() {
    marker?.classList.remove('insert-before', 'insert-after', 'drop-target', 'drop-line-end');
    marker = null;
    const dropPrev = document.getElementById('split-drop-preview');
    if (dropPrev) dropPrev.classList.add('hidden');
  }

  function showSplitDropPreview(left, top, width, height, label) {
    const dropPrev = document.getElementById('split-drop-preview');
    const dropLabel = document.getElementById('split-drop-label');
    if (!dropPrev) return;
    dropPrev.style.left = `${Math.round(left)}px`;
    dropPrev.style.top = `${Math.round(top)}px`;
    dropPrev.style.width = `${Math.max(40, Math.round(width))}px`;
    dropPrev.style.height = `${Math.max(40, Math.round(height))}px`;
    if (dropLabel) dropLabel.textContent = label;
    dropPrev.classList.remove('hidden');
  }

  function naturalRect(el) {
    if (scrollArea && scrollArea.scrollTop !== rectCacheScrollTop) {
      invalidateRectCache();
    }
    const cached = rectCache.get(el);
    if (cached) return cached;
    const r = el.getBoundingClientRect();
    const tx = getComputedStyle(el).transform;
    let ty = 0;
    if (tx && tx !== 'none') {
      if (tx.startsWith('matrix3d(')) {
        ty = parseFloat(tx.slice(9, -1).split(',')[13]) || 0;
      } else if (tx.startsWith('matrix(')) {
        ty = parseFloat(tx.slice(7, -1).split(',')[5]) || 0;
      }
    }
    const top = r.top - ty;
    const res = { top, bottom: r.bottom - ty, height: r.height, midY: top + r.height / 2 };
    rectCache.set(el, res);
    return res;
  }

  function firstTabId(rowEl) {
    if (rowEl.dataset.id) return rowEl.dataset.id;
    return rowEl.querySelector('.split-tab-half[data-id]')?.dataset.id || null;
  }

  function lastTabId(rowEl) {
    if (rowEl.dataset.id) return rowEl.dataset.id;
    const halves = rowEl.querySelectorAll('.split-tab-half[data-id]');
    return halves.length ? halves[halves.length - 1].dataset.id : null;
  }

  function applyShifts(nextShifts, nextPaddingList = null, nextPaddingPx = 0) {
    for (const el of [...shiftedEls]) {
      if (!nextShifts.has(el)) {
        el.style.transform = '';
        delete el.dataset.shiftY;
        shiftedEls.delete(el);
      }
    }
    for (const [el, dy] of nextShifts) {
      if (!dy) {
        if (shiftedEls.has(el)) {
          el.style.transform = '';
          delete el.dataset.shiftY;
          shiftedEls.delete(el);
        }
      } else {
        const nextVal = String(Math.round(dy));
        if (el.dataset.shiftY !== nextVal) {
          el.dataset.shiftY = nextVal;
          el.style.transform = `translate3d(0, ${nextVal}px, 0)`;
        }
        shiftedEls.add(el);
      }
    }
    let paddingChanged = false;
    for (const listEl of [...paddedLists]) {
      if (listEl !== nextPaddingList || !nextPaddingPx) {
        listEl.style.paddingBottom = '';
        paddedLists.delete(listEl);
        paddingChanged = true;
      }
    }
    if (nextPaddingList && nextPaddingPx > 0) {
      const nextPadStr = `${Math.round(nextPaddingPx)}px`;
      if (nextPaddingList.style.paddingBottom !== nextPadStr) {
        nextPaddingList.style.paddingBottom = nextPadStr;
        paddingChanged = true;
      }
      paddedLists.add(nextPaddingList);
    }
    if (paddingChanged) invalidateRectCache();
  }

  function resetAllShiftsImmediate() {
    for (const el of shiftedEls) {
      el.style.transition = 'none';
      el.style.transform = '';
      delete el.dataset.shiftY;
      requestAnimationFrame(() => { el.style.transition = ''; });
    }
    shiftedEls.clear();
    for (const listEl of paddedLists) {
      listEl.style.transition = 'none';
      listEl.style.paddingBottom = '';
      requestAnimationFrame(() => { listEl.style.transition = ''; });
    }
    paddedLists.clear();
  }

  function addSourceCloseShifts(map) {
    if (!drag?.sourceRow || !drag.sourceListEl) return;
    const srcRows = [...drag.sourceListEl.children].filter(el => el.offsetParent !== null && el.classList.contains('tab-item'));
    const srcIdx = srcRows.indexOf(drag.sourceRow);
    if (srcIdx < 0) return;
    for (let i = srcIdx + 1; i < srcRows.length; i++) {
      map.set(srcRows[i], -drag.step);
    }
  }

  function setCompactMode(compact) {
    if (!drag?.ghost || drag.compact === compact) return;
    drag.compact = compact;
    drag.ghost.classList.toggle('is-compact', compact);
  }

  function positionGhost() {
    if (!drag?.ghost) return;
    if (drag.compact) {
      drag.ghost.style.transform = `translate3d(${Math.round(drag.x - 20)}px, ${Math.round(drag.y - 20)}px, 0) scale(1.05)`;
      return;
    }
    const pillY = drag.y - drag.grabOffsetY;
    const dx = drag.x - drag.grabStartX;
    const sbRect = sidebar.getBoundingClientRect();
    const insideSidebar = drag.x >= sbRect.left - 36 && drag.x <= sbRect.right + 36;
    const pillX = insideSidebar
      ? drag.baseLeft + Math.max(-12, Math.min(14, dx * 0.2))
      : drag.x - drag.rowWidth * 0.5;
    drag.ghost.style.transform = `translate3d(${Math.round(pillX)}px, ${Math.round(pillY)}px, 0) scale(1.015)`;
  }

  function layoutVerticalList(listEl, category, centerY, folderId = false) {
    if (!listEl) return;
    const rows = [...listEl.children].filter(el => el.offsetParent !== null && el.classList.contains('tab-item'));
    const shifts = new Map();
    const srcIdx = drag.sourceRow && drag.sourceListEl === listEl ? rows.indexOf(drag.sourceRow) : -1;

    if (srcIdx >= 0) {
      const otherRows = rows.filter((_, i) => i !== srcIdx);
      let k = 0;
      for (const rEl of otherRows) {
        if (naturalRect(rEl).midY < centerY) k++;
      }
      for (let i = 0; i < rows.length; i++) {
        if (i === srcIdx) continue;
        if (i < srcIdx && i >= k) shifts.set(rows[i], drag.step);
        else if (i > srcIdx && i <= k) shifts.set(rows[i], -drag.step);
      }
      applyShifts(shifts, null, 0);
      if (!otherRows.length || k === srcIdx) return () => {};
      if (k < otherRows.length) {
        const targetId = firstTabId(otherRows[k]);
        return () => moveTab(drag.id, targetId, category, false, folderId);
      }
      const targetId = lastTabId(otherRows[otherRows.length - 1]);
      return () => moveTab(drag.id, targetId, category, true, folderId);
    }

    // Cross-list insertion: close gap in source list and slide target rows down to open a full-tab slot
    addSourceCloseShifts(shifts);
    if (!rows.length) {
      applyShifts(shifts, listEl, drag.step);
      return () => moveTab(drag.id, null, category, false, folderId);
    }
    let k = 0;
    for (const rEl of rows) {
      if (naturalRect(rEl).midY < centerY) k++;
    }
    for (let i = k; i < rows.length; i++) {
      shifts.set(rows[i], drag.step);
    }
    applyShifts(shifts, listEl, drag.step);
    if (k < rows.length) {
      const targetId = firstTabId(rows[k]);
      return () => moveTab(drag.id, targetId, category, false, folderId);
    }
    const targetId = lastTabId(rows[rows.length - 1]);
    return () => moveTab(drag.id, targetId, category, true, folderId);
  }

  function preview() {
    clearMarker();
    const {x, y} = drag;
    const isOutsideWindow = x < -20 || x > window.innerWidth + 20 || y < -20 || y > window.innerHeight + 20;
    if (isOutsideWindow) {
      const shifts = new Map();
      addSourceCloseShifts(shifts);
      applyShifts(shifts, null, 0);
      setCompactMode(false);
      drag.ghost?.classList.add('is-detaching');
      positionGhost();
      return () => {
        if (typeof detachTabToNewWindow === 'function') {
          detachTabToNewWindow(drag.id, { x: Math.round(drag.screenX || 0), y: Math.round(drag.screenY || 0) });
        }
      };
    }
    drag.ghost?.classList.remove('is-detaching');
    const hit = document.elementFromPoint(x, y);
    if (!hit) return;

    // 1. Top Favorites Grid: morph to compact icon tile + 2D row-aware slot indicator
    if ((favSection && favSection.contains(hit)) || (favGrid && favGrid.contains(hit))) {
      setCompactMode(true);
      positionGhost();
      const shifts = new Map();
      addSourceCloseShifts(shifts);
      applyShifts(shifts, null, 0);

      const items = favGrid ? [...favGrid.querySelectorAll('[data-id]')].filter(el => el.offsetParent !== null) : [];
      if (!items.length) {
        marker = favGrid;
        marker?.classList.add('drop-line-end');
        return () => moveTab(drag.id, null, 'favorites');
      }
      const measured = items.map(el => ({ el, r: el.getBoundingClientRect() }));
      const rowSample = measured.find(m => y <= m.r.bottom + 5) || measured[measured.length - 1];
      const rowMidY = rowSample.r.top + rowSample.r.height / 2;
      const rowItems = measured.filter(m => Math.abs((m.r.top + m.r.height / 2) - rowMidY) <= rowSample.r.height * 0.6);
      const beforeTile = rowItems.find(m => x <= m.r.left + m.r.width / 2);
      if (beforeTile) {
        marker = beforeTile.el;
        marker.classList.add('insert-before');
        return () => moveTab(drag.id, beforeTile.el.dataset.id, 'favorites', false);
      }
      const lastInRow = rowItems[rowItems.length - 1].el;
      marker = lastInRow;
      marker.classList.add('insert-after');
      return () => moveTab(drag.id, lastInRow.dataset.id, 'favorites', true);
    }

    // 2. Webpage Directional Split-View drop zone (left, right, top, bottom, and 2->3->4 panes)
    if (frame.contains(hit)) {
      const shifts = new Map();
      addSourceCloseShifts(shifts);
      applyShifts(shifts, null, 0);
      setCompactMode(true);
      positionGhost();

      const rect = frame.getBoundingClientRect();
      const pad = 8;
      const DIR_LABELS = {
        left: 'Partager à gauche',
        right: 'Partager à droite',
        top: 'Partager en haut',
        bottom: 'Partager en bas',
        replace: 'Afficher dans ce volet'
      };

      if (!state.splitActive) {
        const nx = (x - rect.left) / Math.max(1, rect.width);
        const ny = (y - rect.top) / Math.max(1, rect.height);
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const dir = Math.abs(dx) >= Math.abs(dy)
          ? (dx < 0 ? 'left' : 'right')
          : (dy < 0 ? 'top' : 'bottom');
        if (dir === 'left') showSplitDropPreview(pad, pad, rect.width / 2 - pad * 1.5, rect.height - pad * 2, DIR_LABELS.left);
        else if (dir === 'right') showSplitDropPreview(rect.width / 2 + pad * 0.5, pad, rect.width / 2 - pad * 1.5, rect.height - pad * 2, DIR_LABELS.right);
        else if (dir === 'top') showSplitDropPreview(pad, pad, rect.width - pad * 2, rect.height / 2 - pad * 1.5, DIR_LABELS.top);
        else showSplitDropPreview(pad, rect.height / 2 + pad * 0.5, rect.width - pad * 2, rect.height / 2 - pad * 1.5, DIR_LABELS.bottom);
        return () => dropTabIntoSplit(drag.id, 'left', dir);
      }

      const panes = activePanes();
      const canAddPane = panes.length < 4 && !panes.some(p => state.activeTabId[p] === drag.id);
      const outerMargin = 36;
      if (canAddPane && panes.length === 2) {
        if (y - rect.top < outerMargin) {
          showSplitDropPreview(pad, pad, rect.width - pad * 2, rect.height * 0.4 - pad, 'Ajouter en haut (3 volets)');
          return () => dropTabIntoSplit(drag.id, 'outer', 'top');
        }
        if (rect.bottom - y < outerMargin) {
          showSplitDropPreview(pad, rect.height * 0.6, rect.width - pad * 2, rect.height * 0.4 - pad, 'Ajouter en bas (3 volets)');
          return () => dropTabIntoSplit(drag.id, 'outer', 'bottom');
        }
        if (x - rect.left < outerMargin) {
          showSplitDropPreview(pad, pad, rect.width * 0.34 - pad, rect.height - pad * 2, 'Ajouter à gauche (3 volets)');
          return () => dropTabIntoSplit(drag.id, 'outer', 'left');
        }
        if (rect.right - x < outerMargin) {
          showSplitDropPreview(rect.width * 0.66, pad, rect.width * 0.34 - pad, rect.height - pad * 2, 'Ajouter à droite (3 volets)');
          return () => dropTabIntoSplit(drag.id, 'outer', 'right');
        }
      }

      const panelEl = hit.closest('.split-panel');
      let targetPane = 'right';
      if (panelEl && panelEl.id) {
        const candidate = panelEl.id.replace('-panel', '');
        if (PANES.includes(candidate)) targetPane = candidate;
      } else {
        targetPane = x < rect.left + rect.width / 2 ? 'left' : 'right';
      }
      const pEl = document.getElementById(`${targetPane}-panel`);
      const pr = pEl ? pEl.getBoundingClientRect() : rect;
      const pl = pr.left - rect.left;
      const pt = pr.top - rect.top;

      let dir = 'replace';
      if (canAddPane) {
        const ex = (x - pr.left) / Math.max(1, pr.width);
        const ey = (y - pr.top) / Math.max(1, pr.height);
        const edge = 0.28;
        const dLeft = ex;
        const dRight = 1 - ex;
        const dTop = ey;
        const dBottom = 1 - ey;
        const minD = Math.min(dLeft, dRight, dTop, dBottom);
        if (minD < edge) {
          if (minD === dLeft) dir = 'left';
          else if (minD === dRight) dir = 'right';
          else if (minD === dTop) dir = 'top';
          else dir = 'bottom';
        }
      }

      if (dir === 'left') showSplitDropPreview(pl + pad, pt + pad, pr.width / 2 - pad * 1.5, pr.height - pad * 2, 'Scinder à gauche');
      else if (dir === 'right') showSplitDropPreview(pl + pr.width / 2 + pad * 0.5, pt + pad, pr.width / 2 - pad * 1.5, pr.height - pad * 2, 'Scinder à droite');
      else if (dir === 'top') showSplitDropPreview(pl + pad, pt + pad, pr.width - pad * 2, pr.height / 2 - pad * 1.5, 'Scinder en haut');
      else if (dir === 'bottom') showSplitDropPreview(pl + pad, pt + pr.height / 2 + pad * 0.5, pr.width - pad * 2, pr.height / 2 - pad * 1.5, 'Scinder en bas');
      else showSplitDropPreview(pl + pad, pt + pad, pr.width - pad * 2, pr.height - pad * 2, DIR_LABELS.replace);

      return () => dropTabIntoSplit(drag.id, targetPane, dir);
    }

    // 3. Pinned Folder Header
    const folderHeader = hit.closest('.folder-header[data-folder-id]');
    if (folderHeader) {
      setCompactMode(false);
      positionGhost();
      const shifts = new Map();
      addSourceCloseShifts(shifts);
      applyShifts(shifts, null, 0);
      marker = folderHeader;
      marker.classList.add('drop-target');
      return () => moveTab(drag.id, null, 'pinned', false, folderHeader.dataset.folderId);
    }

    // 4. Expanded Pinned Folder items list
    const folderItemsEl = hit.closest('.folder-items');
    if (folderItemsEl) {
      const groupHeader = folderItemsEl.parentElement?.querySelector('.folder-header[data-folder-id]');
      if (groupHeader) {
        setCompactMode(false);
        positionGhost();
        const centerY = (y - drag.grabOffsetY) + 17.5;
        return layoutVerticalList(folderItemsEl, 'pinned', centerY, groupHeader.dataset.folderId);
      }
    }

    // 5. Fluid Arc Vertical Sidebar Lists (Space Pinned Tabs above divider, Today Tabs below divider)
    if (sidebar.contains(hit)) {
      setCompactMode(false);
      positionGhost();
      const centerY = (y - drag.grabOffsetY) + 17.5;
      const dividerEl = document.getElementById('space-tabs-divider');
      const divRect = dividerEl ? dividerEl.getBoundingClientRect() : null;
      const inPinnedZone = divRect ? y <= divRect.top + divRect.height / 2 : Boolean(hit.closest('#pinned-tabs-section, .group-header'));
      const listEl = document.getElementById(inPinnedZone ? 'pinned-tabs-list' : 'today-tabs-list');
      return layoutVerticalList(listEl, inPinnedZone ? 'pinned' : 'today', centerY, false);
    }

    setCompactMode(false);
    positionGhost();
  }

  function scroll() {
    if (!drag) return;
    const {x, y} = drag;
    const area = document.elementFromPoint(x, y)?.closest('.tabs-scroll-area, .favorites-grid');
    if (area) {
      const rect = area.getBoundingClientRect();
      const step = y < rect.top + 22 ? -7 : y > rect.bottom - 22 ? 7 : 0;
      if (step) { area.scrollTop += step; preview(); }
    }
    raf = requestAnimationFrame(scroll);
  }

  function finish(commit = false) {
    if (!drag) return;
    cancelAnimationFrame(raf);
    const {id, source, pointer, ghost, compact} = drag;
    if (ghost) {
      const ghostRect = !compact ? ghost.getBoundingClientRect() : null;
      const action = commit ? preview() : null;
      resetAllShiftsImmediate();
      clearMarker();
      ghost.remove();
      source.classList.remove('dragging-tab');
      document.body.classList.remove('moving-tab');
      action?.();

      if (commit && ghostRect) {
        const landed = document.querySelector(`.tabs-scroll-area .tab-item[data-id="${id}"], .tabs-scroll-area .split-tab-half[data-id="${id}"]`);
        if (landed && typeof landed.animate === 'function') {
          const finalEl = landed.closest('.split-tab-item') || landed;
          const finalRect = finalEl.getBoundingClientRect();
          const dx = ghostRect.left - finalRect.left;
          const dy = ghostRect.top - finalRect.top;
          if (Math.hypot(dx, dy) > 0.5) {
            finalEl.animate([
              { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.015)`, zIndex: 25 },
              { transform: 'translate3d(0, 0, 0) scale(1)', zIndex: 25 }
            ], { duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
          }
        }
      }
    }
    drag = null;
    invalidateRectCache();
    try {
      if (sidebar.hasPointerCapture(pointer)) sidebar.releasePointerCapture(pointer);
    } catch {}
  }

  sidebar.addEventListener('pointerdown', e => {
    const source = e.target.closest('.split-tab-half, .tab-item:not(.split-tab-item), .fav-item');
    if (!source || e.button !== 0 || e.target.closest('button') || drag) return;
    const srcRect = source.getBoundingClientRect();
    const isFullRow = source.classList.contains('tab-item') && !source.classList.contains('split-tab-item');
    const trackEl = document.getElementById('today-tabs-list') || document.getElementById('pinned-tabs-list');
    const trackRect = trackEl ? trackEl.getBoundingClientRect() : srcRect;
    const rowWidth = isFullRow ? srcRect.width : (trackRect.width || Math.max(180, sidebar.clientWidth - 20));
    const baseLeft = isFullRow ? srcRect.left : trackRect.left;
    const grabOffsetY = isFullRow
      ? e.clientY - srcRect.top
      : Math.max(6, Math.min(29, ((e.clientY - srcRect.top) / Math.max(1, srcRect.height)) * 35));
    const step = isFullRow ? Math.round(srcRect.height + 2) : 37;

    drag = {
      source,
      sourceRow: isFullRow ? source : null,
      sourceListEl: isFullRow ? source.parentElement : null,
      id: source.dataset.id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      grabStartX: e.clientX,
      grabOffsetY,
      baseLeft,
      rowWidth,
      step,
      compact: source.classList.contains('fav-item')
    };
  });

  window.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (!(e.buttons & 1)) return finish();
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      try { sidebar.setPointerCapture(e.pointerId); } catch {}
      drag.ghost = buildTabGhost(drag.id, drag.rowWidth, drag.compact);
      document.body.append(drag.ghost);
      document.body.classList.add('moving-tab');
      drag.source.classList.add('dragging-tab');
      invalidateRectCache();
      raf = requestAnimationFrame(scroll);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.screenX = e.screenX;
    drag.screenY = e.screenY;
    positionGhost();
    preview();
  });

  window.addEventListener('pointerup', e => {
    if (drag?.pointer !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.screenX = e.screenX;
    drag.screenY = e.screenY;
    finish(true);
  });

  window.addEventListener('pointercancel', () => finish());
  window.addEventListener('blur', () => finish());
  window.addEventListener('keydown', e => { if (e.key === 'Escape') finish(); });

  setupTopTabsDragAndDrop(frame, showSplitDropPreview, clearMarker);
}

function setupTopTabsDragAndDrop(frame, showSplitDropPreview, clearMarker) {
  const strip = document.getElementById('top-tabs-strip');
  if (!strip) return;
  let drag = null;
  let raf = null;
  const shiftedTopEls = new Set();
  let topRectCache = new WeakMap();
  let topRectCacheScrollLeft = -1;

  function invalidateTopRectCache() {
    topRectCache = new WeakMap();
    topRectCacheScrollLeft = strip ? strip.scrollLeft : -1;
  }

  function naturalRectX(el) {
    if (strip && strip.scrollLeft !== topRectCacheScrollLeft) {
      invalidateTopRectCache();
    }
    const cached = topRectCache.get(el);
    if (cached) return cached;
    const r = el.getBoundingClientRect();
    const tx = getComputedStyle(el).transform;
    let dx = 0;
    if (tx && tx !== 'none') {
      if (tx.startsWith('matrix3d(')) {
        dx = parseFloat(tx.slice(9, -1).split(',')[12]) || 0;
      } else if (tx.startsWith('matrix(')) {
        dx = parseFloat(tx.slice(7, -1).split(',')[4]) || 0;
      }
    }
    const left = r.left - dx;
    const res = { left, right: r.right - dx, width: r.width, midX: left + r.width / 2 };
    topRectCache.set(el, res);
    return res;
  }

  function firstTopTabId(el) {
    if (el.dataset.id) return el.dataset.id;
    return el.querySelector('.top-split-half[data-id]')?.dataset.id || null;
  }

  function lastTopTabId(el) {
    if (el.dataset.id) return el.dataset.id;
    const halves = el.querySelectorAll('.top-split-half[data-id]');
    return halves.length ? halves[halves.length - 1].dataset.id : null;
  }

  function applyTopShifts(nextShifts) {
    for (const el of [...shiftedTopEls]) {
      if (!nextShifts.has(el)) {
        el.style.transform = '';
        delete el.dataset.shiftX;
        shiftedTopEls.delete(el);
      }
    }
    for (const [el, dx] of nextShifts) {
      if (!dx) {
        if (shiftedTopEls.has(el)) {
          el.style.transform = '';
          delete el.dataset.shiftX;
          shiftedTopEls.delete(el);
        }
      } else {
        const nextVal = String(Math.round(dx));
        if (el.dataset.shiftX !== nextVal) {
          el.dataset.shiftX = nextVal;
          el.style.transform = `translate3d(${nextVal}px, 0, 0)`;
        }
        shiftedTopEls.add(el);
      }
    }
  }

  function resetTopShiftsImmediate() {
    for (const el of shiftedTopEls) {
      el.style.transition = 'none';
      el.style.transform = '';
      delete el.dataset.shiftX;
      requestAnimationFrame(() => { el.style.transition = ''; });
    }
    shiftedTopEls.clear();
  }

  function addSourceCloseShiftsX(map) {
    if (!drag?.isFullItem) return;
    const children = [...strip.children].filter(el => el.offsetParent !== null && (el.classList.contains('top-tab-item') || el.classList.contains('top-tab-fav-sep')));
    const srcIdx = children.indexOf(drag.sourceEl);
    if (srcIdx < 0) return;
    for (let i = srcIdx + 1; i < children.length; i++) {
      map.set(children[i], -drag.step);
    }
  }

  function previewTop() {
    clearMarker();
    strip.querySelectorAll('.top-folder-pill.drop-target').forEach(el => el.classList.remove('drop-target'));
    const { x, y } = drag;
    const isOutsideWindow = x < -20 || x > window.innerWidth + 20 || y < -20 || y > window.innerHeight + 20;
    if (isOutsideWindow) {
      const shifts = new Map();
      addSourceCloseShiftsX(shifts);
      applyTopShifts(shifts);
      drag.ghost?.classList.remove('is-compact');
      drag.ghost?.classList.add('is-detaching');
      if (drag.ghost) {
        drag.ghost.style.transform = `translate3d(${Math.round(x - 24)}px, ${Math.round(y - 18)}px, 0) scale(1.02)`;
      }
      return () => {
        if (typeof detachTabToNewWindow === 'function') {
          detachTabToNewWindow(drag.id, { x: Math.round(drag.screenX || 0), y: Math.round(drag.screenY || 0) });
        }
      };
    }
    drag.ghost?.classList.remove('is-detaching');
    const hit = document.elementFromPoint(x, y);
    if (!hit) return null;

    // 1. Directional split drop onto webpage area
    if (frame && frame.contains(hit)) {
      const shifts = new Map();
      addSourceCloseShiftsX(shifts);
      applyTopShifts(shifts);
      drag.ghost.classList.add('is-compact');
      drag.ghost.style.transform = `translate3d(${Math.round(x - 20)}px, ${Math.round(y - 20)}px, 0) scale(1.05)`;
      const rect = frame.getBoundingClientRect();
      const pad = 8;
      if (!state.splitActive) {
        const dx = (x - rect.left) / Math.max(1, rect.width) - 0.5;
        const dy = (y - rect.top) / Math.max(1, rect.height) - 0.5;
        const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom');
        if (dir === 'left') showSplitDropPreview(pad, pad, rect.width / 2 - pad * 1.5, rect.height - pad * 2, 'Partager à gauche');
        else if (dir === 'right') showSplitDropPreview(rect.width / 2 + pad * 0.5, pad, rect.width / 2 - pad * 1.5, rect.height - pad * 2, 'Partager à droite');
        else if (dir === 'top') showSplitDropPreview(pad, pad, rect.width - pad * 2, rect.height / 2 - pad * 1.5, 'Partager en haut');
        else showSplitDropPreview(pad, rect.height / 2 + pad * 0.5, rect.width - pad * 2, rect.height / 2 - pad * 1.5, 'Partager en bas');
        return () => dropTabIntoSplit(drag.id, 'left', dir);
      }
      const panelEl = hit.closest('.split-panel');
      let targetPane = 'right';
      if (panelEl?.id) {
        const candidate = panelEl.id.replace('-panel', '');
        if (PANES.includes(candidate)) targetPane = candidate;
      }
      const pEl = document.getElementById(`${targetPane}-panel`);
      const pr = pEl ? pEl.getBoundingClientRect() : rect;
      const pl = pr.left - rect.left;
      const pt = pr.top - rect.top;
      const panes = activePanes();
      const canAddPane = panes.length < 4 && !panes.some(p => state.activeTabId[p] === drag.id);
      let dir = 'replace';
      if (canAddPane) {
        const ex = (x - pr.left) / Math.max(1, pr.width);
        const ey = (y - pr.top) / Math.max(1, pr.height);
        const minD = Math.min(ex, 1 - ex, ey, 1 - ey);
        if (minD < 0.28) {
          dir = minD === ex ? 'left' : minD === 1 - ex ? 'right' : minD === ey ? 'top' : 'bottom';
        }
      }
      if (dir === 'left') showSplitDropPreview(pl + pad, pt + pad, pr.width / 2 - pad * 1.5, pr.height - pad * 2, 'Scinder à gauche');
      else if (dir === 'right') showSplitDropPreview(pl + pr.width / 2 + pad * 0.5, pt + pad, pr.width / 2 - pad * 1.5, pr.height - pad * 2, 'Scinder à droite');
      else if (dir === 'top') showSplitDropPreview(pl + pad, pt + pad, pr.width - pad * 2, pr.height / 2 - pad * 1.5, 'Scinder en haut');
      else if (dir === 'bottom') showSplitDropPreview(pl + pad, pt + pr.height / 2 + pad * 0.5, pr.width - pad * 2, pr.height / 2 - pad * 1.5, 'Scinder en bas');
      else showSplitDropPreview(pl + pad, pt + pad, pr.width - pad * 2, pr.height - pad * 2, 'Afficher dans ce volet');
      return () => dropTabIntoSplit(drag.id, targetPane, dir);
    }

    // 1.5 Drop tab onto a top-bar folder pill
    const folderPill = hit.closest('.top-folder-pill[data-folder-id]');
    if (folderPill) {
      const shifts = new Map();
      addSourceCloseShiftsX(shifts);
      applyTopShifts(shifts);
      drag.ghost.classList.toggle('is-compact', drag.isFav);
      drag.ghost.style.transform = `translate3d(${Math.round(x - 20)}px, ${Math.round(y - 20)}px, 0) scale(1.02)`;
      folderPill.classList.add('drop-target');
      return () => moveTab(drag.id, null, 'pinned', false, folderPill.dataset.folderId);
    }

    // 2. Fluid horizontal reordering inside #top-tabs-strip
    const sepEl = strip.querySelector('.top-tab-fav-sep');
    const sepMidX = sepEl ? naturalRectX(sepEl).midX : null;
    const inFavZone = Boolean(sepMidX !== null && x < sepMidX);
    drag.ghost.classList.toggle('is-compact', drag.isFav && (inFavZone || sepMidX === null));
    const ghostX = drag.isFav && (inFavZone || sepMidX === null)
      ? Math.round(x - 20)
      : Math.round(x - drag.grabOffsetX);
    const ghostY = drag.isFav && (inFavZone || sepMidX === null)
      ? Math.round(y - 20)
      : Math.round(drag.sourceTop);
    drag.ghost.style.transform = `translate3d(${ghostX}px, ${ghostY}px, 0) scale(1.015)`;

    const allChildren = [...strip.children].filter(el => el.offsetParent !== null && (el.classList.contains('top-tab-item') || el.classList.contains('top-tab-fav-sep')));
    const items = allChildren.filter(el => el.classList.contains('top-tab-item'));
    if (!items.length) return null;

    const srcIdx = drag.isFullItem ? allChildren.indexOf(drag.sourceEl) : -1;
    const otherItems = drag.isFullItem ? items.filter(el => el !== drag.sourceEl) : items;
    const centerX = drag.isFav ? x : (x - drag.grabOffsetX + drag.sourceWidth / 2);

    let k = 0;
    for (const el of otherItems) {
      if (naturalRectX(el).midX < centerX) k++;
    }

    const shifts = new Map();
    if (srcIdx >= 0) {
      const insertBeforeEl = k < otherItems.length ? otherItems[k] : null;
      const targetChildIdx = insertBeforeEl ? allChildren.indexOf(insertBeforeEl) : allChildren.length;
      if (targetChildIdx < srcIdx) {
        for (let i = targetChildIdx; i < srcIdx; i++) shifts.set(allChildren[i], drag.step);
      } else if (targetChildIdx > srcIdx + 1) {
        for (let i = srcIdx + 1; i < targetChildIdx; i++) shifts.set(allChildren[i], -drag.step);
      }
    }
    applyTopShifts(shifts);

    if (!otherItems.length) return null;
    if (srcIdx >= 0 && k === items.indexOf(drag.sourceEl)) return () => {};

    if (k < otherItems.length) {
      const targetEl = otherItems[k];
      const targetId = firstTopTabId(targetEl);
      const targetTab = state.tabs.find(t => t.id === targetId);
      if (!targetTab) return null;
      const category = targetTab.favorite ? 'favorites' : targetTab.pinned ? 'pinned' : 'today';
      return () => moveTab(drag.id, targetId, category, false);
    }
    const lastEl = otherItems[otherItems.length - 1];
    const lastId = lastTopTabId(lastEl);
    const lastTab = state.tabs.find(t => t.id === lastId);
    if (!lastTab) return null;
    const category = lastTab.favorite ? 'favorites' : lastTab.pinned ? 'pinned' : 'today';
    return () => moveTab(drag.id, lastId, category, true);
  }

  function autoScrollTop() {
    if (!drag) return;
    if (strip.scrollWidth > strip.clientWidth) {
      const rect = strip.getBoundingClientRect();
      const step = drag.x < rect.left + 26 ? -8 : drag.x > rect.right - 26 ? 8 : 0;
      if (step) {
        strip.scrollLeft += step;
        previewTop();
      }
    }
    raf = requestAnimationFrame(autoScrollTop);
  }

  function finishTop(commit = false) {
    if (!drag) return;
    cancelAnimationFrame(raf);
    const { ghost, source, id, pointer, isFav } = drag;
    if (ghost) {
      const ghostRect = !isFav ? ghost.getBoundingClientRect() : null;
      const action = commit ? previewTop() : null;
      resetTopShiftsImmediate();
      clearMarker();
      strip.querySelectorAll('.top-folder-pill.drop-target').forEach(el => el.classList.remove('drop-target'));
      ghost.remove();
      source.classList.remove('dragging-tab');
      document.body.classList.remove('moving-tab');
      action?.();

      if (commit && ghostRect) {
        const landed = strip.querySelector(`.top-tab-item[data-id="${id}"], .top-split-half[data-id="${id}"]`);
        const finalEl = landed?.closest('.top-tab-item') || landed;
        if (finalEl && typeof finalEl.animate === 'function') {
          const finalRect = finalEl.getBoundingClientRect();
          const dx = ghostRect.left - finalRect.left;
          const dy = ghostRect.top - finalRect.top;
          if (Math.hypot(dx, dy) > 0.5) {
            finalEl.animate([
              { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.015)`, zIndex: 25 },
              { transform: 'translate3d(0, 0, 0) scale(1)', zIndex: 25 }
            ], { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
          }
        }
      }
    }
    drag = null;
    invalidateTopRectCache();
    try {
      if (strip.hasPointerCapture(pointer)) strip.releasePointerCapture(pointer);
    } catch {}
  }

  strip.addEventListener('pointerdown', e => {
    const source = e.target.closest('.top-split-half, .top-tab-item:not(.top-tab-split)');
    if (!source || e.button !== 0 || e.target.closest('button') || drag) return;
    const srcRect = source.getBoundingClientRect();
    const isFav = source.classList.contains('is-fav');
    const isFullItem = !source.classList.contains('top-split-half');
    drag = {
      source,
      sourceEl: source.closest('.top-tab-item') || source,
      id: source.dataset.id,
      isFav,
      isFullItem,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      grabOffsetX: isFav ? 20 : Math.max(10, Math.min(srcRect.width - 10, e.clientX - srcRect.left)),
      sourceTop: srcRect.top,
      sourceWidth: Math.round(srcRect.width),
      step: Math.round(srcRect.width + 2)
    };
  });

  window.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (!(e.buttons & 1)) return finishTop(false);
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      try { strip.setPointerCapture(e.pointerId); } catch {}
      drag.ghost = buildTabGhost(drag.id, drag.sourceWidth, drag.isFav);
      drag.ghost.classList.add('is-top-tab');
      if (!drag.isFav) drag.ghost.style.width = `${drag.sourceWidth}px`;
      document.body.append(drag.ghost);
      document.body.classList.add('moving-tab');
      drag.source.classList.add('dragging-tab');
      invalidateTopRectCache();
      raf = requestAnimationFrame(autoScrollTop);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.screenX = e.screenX;
    drag.screenY = e.screenY;
    previewTop();
  });

  window.addEventListener('pointerup', e => {
    if (drag?.pointer !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.screenX = e.screenX;
    drag.screenY = e.screenY;
    finishTop(true);
  });

  window.addEventListener('pointercancel', () => finishTop(false));
  window.addEventListener('blur', () => finishTop(false));
  window.addEventListener('keydown', e => { if (e.key === 'Escape') finishTop(false); });
}
