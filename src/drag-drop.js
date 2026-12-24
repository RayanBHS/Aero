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
  renderTabs();
  saveTabs();
}

function populateGhostIcon(container, tab) {
  if (tab?.private) {
    container.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  } else if (tab?.favicon) {
    const img = document.createElement('img');
    img.src = tab.favicon;
    img.onerror = () => { container.innerHTML = defaultFavSVG(); };
    container.appendChild(img);
  } else {
    container.innerHTML = defaultFavSVG();
  }
}

function buildTabIconGhost(tabId) {
  const ghost = document.createElement('div');
  ghost.className = 'tab-preview is-compact';
  populateGhostIcon(ghost, state.tabs.find(t => t.id === tabId));
  return ghost;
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

  function clearMarker() {
    marker?.classList.remove('insert-before', 'insert-after', 'drop-target', 'drop-line-end');
    marker = null;
  }

  function naturalRect(el) {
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
    return { top, bottom: r.bottom - ty, height: r.height, midY: top + r.height / 2 };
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
    for (const listEl of [...paddedLists]) {
      if (listEl !== nextPaddingList || !nextPaddingPx) {
        listEl.style.paddingBottom = '';
        paddedLists.delete(listEl);
      }
    }
    if (nextPaddingList && nextPaddingPx > 0) {
      nextPaddingList.style.paddingBottom = `${Math.round(nextPaddingPx)}px`;
      paddedLists.add(nextPaddingList);
    }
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

    // 2. Webpage Split-View drop zone
    if (frame.contains(hit)) {
      const shifts = new Map();
      addSourceCloseShifts(shifts);
      applyShifts(shifts, null, 0);
      const rect = frame.getBoundingClientRect();
      if (!state.splitActive && (x < rect.right - rect.width * .32 || drag.id === state.activeTabId.left)) {
        setCompactMode(false);
        positionGhost();
        return;
      }
      setCompactMode(true);
      positionGhost();
      let panel = 'right';
      if (state.splitActive) {
        const panelEl = hit.closest('.split-panel');
        if (panelEl && panelEl.id) {
          const candidate = panelEl.id.replace('-panel', '');
          if (PANES.includes(candidate)) panel = candidate;
        } else {
          panel = x < rect.left + rect.width / 2 ? 'left' : 'right';
        }
      }
      marker = state.splitActive ? document.getElementById(panel + '-panel') : frame;
      marker?.classList.add('drop-target');
      return () => {
        if (!state.splitActive) {
          state.paneCount = 2;
          setSplitVisible(true);
        }
        selectTab(drag.id, panel);
      };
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
      raf = requestAnimationFrame(scroll);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    positionGhost();
    preview();
  });

  window.addEventListener('pointerup', e => {
    if (drag?.pointer !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    finish(true);
  });

  window.addEventListener('pointercancel', () => finish());
  window.addEventListener('keydown', e => { if (e.key === 'Escape') finish(); });
}
