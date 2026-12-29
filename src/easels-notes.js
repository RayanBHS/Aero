// =============================================
// AERO BROWSER — Notes, Easels (Visual Boards) & Region Capture
// =============================================

let activeStudioId = null;
let studioFilter = 'all';
let studioSearch = '';
let studioFilterSelector = null;

function notifyNotesChanged() {
  if (typeof refreshAerologieNotesSurfaces === 'function') refreshAerologieNotesSurfaces();
}

function createStudioItem(kind = 'note', title = '', initialContent = '') {
  const now = Date.now();
  const item = {
    id: (kind === 'easel' ? 'esl_' : 'nte_') + Math.random().toString(36).substr(2, 8),
    kind,
    title: title || (kind === 'easel' ? 'Nouvel Easel' : 'Nouvelle note'),
    content: kind === 'note' ? initialContent : '',
    items: [],
    pinned: false,
    folder: '',
    tags: [],
    createdAt: now,
    updatedAt: now
  };
  state.notes.unshift(item);
  activeStudioId = item.id;
  saveNotes();
  notifyNotesChanged();
  return item;
}

function openStudio(preferredKind = null) {
  const overlay = document.getElementById('studio-overlay');
  if (!overlay) return;
  if (!state.notes.length) {
    createStudioItem(preferredKind || 'note');
  } else if (preferredKind) {
    const currentMatches = state.notes.find(n => n.id === activeStudioId && n.kind === preferredKind);
    if (!currentMatches) {
      const match = state.notes.find(n => n.kind === preferredKind);
      activeStudioId = match ? match.id : createStudioItem(preferredKind).id;
    }
  } else if (!activeStudioId || !state.notes.some(n => n.id === activeStudioId)) {
    activeStudioId = state.notes[0].id;
  }
  overlay.classList.add('show');
  renderStudio();
}

function closeStudio() {
  const overlay = document.getElementById('studio-overlay');
  if (!overlay || !overlay.classList.contains('show')) return false;
  overlay.classList.remove('show');
  return true;
}

function appendSelectionToNote(text, sourceUrl = '') {
  let note = state.notes.find(n => n.kind === 'note');
  const quote = sourceUrl ? `« ${text} »\n— ${sourceUrl}\n\n` : `« ${text} »\n\n`;
  if (!note) {
    note = createStudioItem('note', 'Notes de lecture', quote);
  } else {
    note.content = (note.content ? note.content + '\n\n' : '') + quote;
    note.updatedAt = Date.now();
    activeStudioId = note.id;
    saveNotes();
  }
  notifyNotesChanged();
  showToast('Extrait ajouté à vos Notes Aero');
}

function addCardToEasel(card) {
  let easel = state.notes.find(n => n.id === activeStudioId && n.kind === 'easel') ||
    state.notes.find(n => n.kind === 'easel');
  if (!easel) {
    easel = createStudioItem('easel', 'Tableau de captures');
  }
  easel.items = easel.items || [];
  easel.items.push({
    id: 'crd_' + Math.random().toString(36).substr(2, 8),
    x: 24 + (easel.items.length * 22) % 240,
    y: 24 + (easel.items.length * 22) % 180,
    w: card.type === 'capture' ? 320 : 240,
    ...card
  });
  easel.updatedAt = Date.now();
  activeStudioId = easel.id;
  saveNotes();
  notifyNotesChanged();
  return easel;
}

function formatStudioMeta(item) {
  if (!item) return '';
  if (item.kind === 'easel') {
    const c = (item.items || []).length;
    return c <= 1 ? `${c} carte` : `${c} cartes`;
  }
  const t = (item.content || '').trim();
  const w = t ? t.split(/\s+/).filter(Boolean).length : 0;
  return w <= 1 ? `${w} mot` : `${w} mots`;
}

function renderStudio() {
  const listEl = document.getElementById('studio-list');
  const titleInput = document.getElementById('studio-title-input');
  const metaEl = document.getElementById('studio-meta');
  const noteEditor = document.getElementById('studio-note-editor');
  const easelWrap = document.getElementById('studio-easel-wrap');
  const easelCanvas = document.getElementById('studio-easel-canvas');
  if (!listEl || !titleInput || !noteEditor || !easelWrap || !easelCanvas) return;

  const q = studioSearch.trim().toLowerCase();
  const filtered = state.notes.filter(item => {
    if (studioFilter !== 'all' && item.kind !== studioFilter) return false;
    if (!q) return true;
    return (item.title || '').toLowerCase().includes(q) || (item.content || '').toLowerCase().includes(q);
  });

  listEl.replaceChildren();
  filtered.forEach(item => {
    const row = document.createElement('div');
    row.className = `studio-list-item ${item.id === activeStudioId ? 'active' : ''}`;
    row.dataset.studioId = item.id;

    const textWrap = document.createElement('div');
    textWrap.className = 'studio-item-text';
    const label = document.createElement('span');
    label.className = 'studio-item-label';
    label.textContent = item.title || 'Sans titre';
    const sub = document.createElement('span');
    sub.className = 'studio-item-sub';
    const kindLbl = item.kind === 'easel' ? 'Easel' : 'Note';
    const snippet = item.kind === 'easel'
      ? formatStudioMeta(item)
      : ((item.content || '').replace(/\s+/g, ' ').trim().slice(0, 32) || 'Vide');
    sub.textContent = `${kindLbl} · ${snippet}`;
    textWrap.append(label, sub);
    row.appendChild(textWrap);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'studio-item-del';
    del.title = 'Supprimer';
    del.textContent = '×';
    del.addEventListener('click', e => {
      e.stopPropagation();
      state.notes = state.notes.filter(n => n.id !== item.id);
      if (activeStudioId === item.id) activeStudioId = state.notes[0]?.id || null;
      saveNotes();
      notifyNotesChanged();
      if (!state.notes.length) closeStudio();
      else renderStudio();
    });
    row.appendChild(del);

    row.addEventListener('click', () => {
      activeStudioId = item.id;
      renderStudio();
    });
    listEl.appendChild(row);
  });

  const current = state.notes.find(n => n.id === activeStudioId) || filtered[0] || null;
  if (!current) {
    if (metaEl) metaEl.textContent = '';
    return;
  }

  if (document.activeElement !== titleInput) titleInput.value = current.title;
  if (metaEl) metaEl.textContent = formatStudioMeta(current);
  if (current.kind === 'note') {
    noteEditor.classList.remove('hidden');
    easelWrap.classList.add('hidden');
    if (document.activeElement !== noteEditor) noteEditor.value = current.content || '';
  } else {
    noteEditor.classList.add('hidden');
    easelWrap.classList.remove('hidden');
    renderEaselCards(current, easelCanvas);
  }
}

function renderEaselCards(easel, canvas) {
  canvas.innerHTML = '';
  (easel.items || []).forEach(card => {
    const el = document.createElement('div');
    el.className = `easel-card easel-card-${card.type}`;
    el.style.left = `${card.x}px`;
    el.style.top = `${card.y}px`;
    el.style.width = `${card.w || 260}px`;

    const bar = document.createElement('div');
    bar.className = 'easel-card-handle';
    const tag = document.createElement('span');
    tag.textContent = card.type === 'capture' ? 'Capture' : card.type === 'link' ? 'Lien web' : 'Note';
    const removeBtn = document.createElement('button');
    removeBtn.className = 'easel-card-remove';
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', e => {
      e.stopPropagation();
      easel.items = easel.items.filter(c => c.id !== card.id);
      saveNotes();
      renderEaselCards(easel, canvas);
    });
    bar.appendChild(tag);
    bar.appendChild(removeBtn);
    el.appendChild(bar);

    if (card.type === 'capture' && typeof card.src === 'string' && /^data:image\/(?:png|jpeg|webp);base64,/i.test(card.src)) {
      const img = new Image();
      img.src = card.src;
      img.className = 'easel-card-img';
      el.appendChild(img);
    } else if (card.type === 'link') {
      const linkBtn = document.createElement('button');
      linkBtn.className = 'easel-card-link';
      linkBtn.textContent = card.text || card.url || 'Ouvrir le lien';
      linkBtn.addEventListener('click', () => {
        if (!card.url || !/^https?:\/\//i.test(card.url)) return;
        if (typeof createNewTab === 'function') {
          closeStudio();
          const t = createNewTab(card.url, false, state.activeSpace, card.text || 'Lien Easel');
          if (t && typeof selectTab === 'function') selectTab(t.id);
        } else if (window.pwaApi && typeof window.pwaApi.notifyHost === 'function') {
          window.pwaApi.notifyHost('aerologie-open-url', card.url);
        }
      });
      el.appendChild(linkBtn);
    } else {
      const area = document.createElement('textarea');
      area.className = 'easel-card-textarea';
      area.value = card.text || '';
      area.placeholder = 'Écrire sur le tableau…';
      area.addEventListener('input', () => {
        card.text = area.value;
        easel.updatedAt = Date.now();
        saveNotes();
      });
      el.appendChild(area);
    }

    // Drag card on canvas via handle
    let dragStart = null;
    bar.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target === removeBtn) return;
      bar.setPointerCapture(e.pointerId);
      dragStart = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: card.x, oy: card.y };
    });
    bar.addEventListener('pointermove', e => {
      if (!dragStart || dragStart.id !== e.pointerId) return;
      card.x = Math.max(0, Math.min(2000, Math.round(dragStart.ox + (e.clientX - dragStart.sx))));
      card.y = Math.max(0, Math.min(1600, Math.round(dragStart.oy + (e.clientY - dragStart.sy))));
      el.style.left = `${card.x}px`;
      el.style.top = `${card.y}px`;
    });
    const endDrag = () => {
      if (!dragStart) return;
      if (bar.hasPointerCapture(dragStart.id)) bar.releasePointerCapture(dragStart.id);
      dragStart = null;
      easel.updatedAt = Date.now();
      saveNotes();
    };
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('lostpointercapture', endDrag);

    canvas.appendChild(el);
  });
}

// --- INTERACTIVE REGION CAPTURE (Ctrl+Shift+S) ---
function startRegionCapture() {
  const overlay = document.getElementById('capture-overlay');
  const box = document.getElementById('capture-selection-box');
  if (!overlay || !box) return;

  const wasStudioOpen = Boolean(document.getElementById('studio-overlay')?.classList.contains('show'));
  closeStudio();
  overlay.classList.add('show');
  box.classList.add('hidden');
  let origin = null;

  function cleanup() {
    overlay.classList.remove('show');
    box.classList.add('hidden');
    overlay.onpointerdown = null;
    overlay.onpointermove = null;
    overlay.onpointerup = null;
    overlay.onpointercancel = null;
  }

  overlay.onpointerdown = e => {
    if (e.button !== 0) return cleanup();
    try { overlay.setPointerCapture(e.pointerId); } catch {}
    origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
    box.style.left = `${origin.x}px`;
    box.style.top = `${origin.y}px`;
    box.style.width = '0px';
    box.style.height = '0px';
    box.classList.remove('hidden');
  };

  overlay.onpointermove = e => {
    if (!origin || origin.id !== e.pointerId) return;
    const x = Math.min(origin.x, e.clientX);
    const y = Math.min(origin.y, e.clientY);
    const w = Math.abs(e.clientX - origin.x);
    const h = Math.abs(e.clientY - origin.y);
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
  };

  overlay.onpointercancel = () => {
    cleanup();
    if (wasStudioOpen) openStudio('easel');
  };

  overlay.onpointerup = async e => {
    if (!origin || origin.id !== e.pointerId) return;
    const rect = {
      x: Math.min(origin.x, e.clientX),
      y: Math.min(origin.y, e.clientY),
      width: Math.abs(e.clientX - origin.x),
      height: Math.abs(e.clientY - origin.y)
    };
    cleanup();
    if (rect.width < 12 || rect.height < 12) {
      if (wasStudioOpen) openStudio('easel');
      return;
    }
    // Wait two paints so selection overlay disappears before capture
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const dataUrl = await window.api.invoke('capture-rect', rect).catch(() => null);
    if (dataUrl) {
      const currentTab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
      const easel = addCardToEasel({ type: 'capture', src: dataUrl, url: currentTab?.url });
      activeStudioId = easel.id;
      openStudio('easel');
      showToast('Capture copiée et ajoutée à votre Easel');
    } else {
      if (wasStudioOpen) openStudio('easel');
      showToast('Impossible de capturer cette zone', 'error');
    }
  };
}

function setupStudioAndCapture() {
  document.getElementById('notes-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    closeAllPopovers();
    const overlay = document.getElementById('studio-overlay');
    if (overlay?.classList.contains('show')) closeStudio();
    else openStudio();
  });
  document.getElementById('studio-close-btn')?.addEventListener('click', closeStudio);
  document.getElementById('studio-overlay')?.addEventListener('click', e => {
    if (e.target.id === 'studio-overlay') closeStudio();
  });
  document.getElementById('studio-new-note-btn')?.addEventListener('click', () => {
    createStudioItem('note');
    if (studioFilter === 'easel') { studioFilter = 'all'; studioFilterSelector?.synchroniser(0); }
    renderStudio();
  });
  document.getElementById('studio-new-easel-btn')?.addEventListener('click', () => {
    createStudioItem('easel');
    if (studioFilter === 'note') { studioFilter = 'all'; studioFilterSelector?.synchroniser(0); }
    renderStudio();
  });
  const filterSel = document.getElementById('studio-filter-sel');
  if (filterSel && typeof mountJamalSelector === 'function') {
    const vals = ['all', 'note', 'easel'];
    studioFilterSelector = mountJamalSelector(filterSel, 0, idx => {
      studioFilter = vals[idx] || 'all';
      renderStudio();
    });
  }
  document.getElementById('studio-search-input')?.addEventListener('input', e => {
    studioSearch = e.target.value;
    renderStudio();
  });
  document.getElementById('studio-title-input')?.addEventListener('input', e => {
    const cur = state.notes.find(n => n.id === activeStudioId);
    if (cur) {
      cur.title = e.target.value || 'Sans titre';
      cur.updatedAt = Date.now();
      saveNotes();
      const rowLabel = document.querySelector(`.studio-list-item[data-studio-id="${cur.id}"] .studio-item-label`);
      if (rowLabel) rowLabel.textContent = cur.title;
      notifyNotesChanged();
    }
  });
  document.getElementById('studio-note-editor')?.addEventListener('input', e => {
    const cur = state.notes.find(n => n.id === activeStudioId);
    if (cur && cur.kind === 'note') {
      cur.content = e.target.value;
      cur.updatedAt = Date.now();
      saveNotes();
      const metaEl = document.getElementById('studio-meta');
      if (metaEl) metaEl.textContent = formatStudioMeta(cur);
      const sub = document.querySelector(`.studio-list-item[data-studio-id="${cur.id}"] .studio-item-sub`);
      if (sub) sub.textContent = `Note · ${(cur.content || '').replace(/\s+/g, ' ').trim().slice(0, 32) || 'Vide'}`;
      notifyNotesChanged();
    }
  });
  document.getElementById('easel-add-text-btn')?.addEventListener('click', () => {
    addCardToEasel({ type: 'text', text: '' });
    renderStudio();
  });
  document.getElementById('easel-add-link-btn')?.addEventListener('click', () => {
    const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
    if (!tab) return showToast('Aucun onglet actif à épingler');
    addCardToEasel({ type: 'link', text: tab.title, url: tab.url });
    renderStudio();
  });
  document.getElementById('easel-capture-btn')?.addEventListener('click', startRegionCapture);
}
