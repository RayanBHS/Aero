// =============================================
// AERO BROWSER — Context Menu & Space/Folder Actions
// =============================================

let contextTabId = null;
let contextFolderId = null;
let renameTarget = { type: 'space', id: null };
let emojiTargetSpaceIdx = 0;
let lastContextMenuPoint = { x: 120, y: 120 };
let modePickerState = null;

const SPACE_EMOJI_PRESETS = [
  '⚡', '🚀', '💼', '🎨', '🔬', '🌐', '💡', '🔥',
  '🎧', '📚', '🎮', '🎬', '🏠', '🌿', '⭐', '💜',
  '🧠', '💻', '🛠️', '🧪', '📈', '📝', '🎯', '✈️',
  '☕', '🌙', '🌊', '🦊', '🐱', '🎵', '📌', '🛡️'
];

function showContextMenu(e, tabId, folderId = null) {
  contextTabId = tabId;
  contextFolderId = folderId;
  lastContextMenuPoint = { x: e.clientX, y: e.clientY };
  const menu = document.getElementById('context-menu');
  if (!menu) return;
  const tab = state.tabs.find(t => t.id === tabId);
  const folder = folderId ? state.folders.find(f => f.id === folderId) : null;

  document.getElementById('tab-actions').hidden = !tab;
  const folderActions = document.getElementById('folder-actions');
  if (folderActions) folderActions.hidden = !folder;
  document.getElementById('space-actions').hidden = !!(tab || folder);

  const current = tab?.favorite ? 'favorites' : tab?.pinned ? 'pinned' : 'today';
  const drifted = !!(tab?.pinnedUrl && tab.url !== tab.pinnedUrl);

  menu.querySelectorAll('.ctx-item').forEach(button => {
    const action = button.dataset.action;
    let hide = false;
    if (tab) {
      if (action === current && !tab.folderId) hide = true;
      if (tab.private && ['favorites', 'pinned'].includes(action)) hide = true;
      if (action === 'reset-pinned' && !drifted) hide = true;
      if (action === 'remove-from-folder' && !tab.folderId) hide = true;
    } else if (!folder) {
      if (action === 'delete-space' && SPACES.length <= 1) hide = true;
    }
    button.classList.toggle('hidden', hide);
  });

  const profileBtn = menu.querySelector('[data-action="cycle-profile"]');
  if (profileBtn && !tab && !folder) {
    const sp = SPACES[state.activeSpace];
    const currentProf = PROFILES.find(p => p.id === (sp?.profile || '')) || PROFILES[0];
    profileBtn.textContent = `Profil : ${currentProf.label}…`;
  }

  menu.classList.add('show');

  requestAnimationFrame(() => {
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let x = e.clientX;
    let y = e.clientY;
    if (x + mw > window.innerWidth) x = window.innerWidth - mw - 8;
    if (y + mh > window.innerHeight) y = window.innerHeight - mh - 8;
    if (x < 0) x = 8;
    if (y < 0) y = 8;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
  });
}

function hideContextMenu() {
  const menu = document.getElementById('context-menu');
  if (menu) menu.classList.remove('show');
  contextTabId = null;
  contextFolderId = null;
}

function handleContextAction(action) {
  switch (action) {
    case 'favorites':
    case 'pinned':
    case 'today':
      moveTab(contextTabId, null, action);
      break;
    case 'reset-pinned':
      resetToPinnedUrl(contextTabId);
      break;
    case 'peek-tab': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      if (tab && typeof openPeek === 'function') openPeek(tab.url);
      break;
    }
    case 'split-with-tab': {
      if (!contextTabId) break;
      if (!state.splitActive) setSplitVisible(true);
      selectTab(contextTabId, state.activeTabId.left === contextTabId ? 'right' : 'right');
      break;
    }
    case 'remove-from-folder': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      if (tab) {
        delete tab.folderId;
        renderTabs();
        saveTabs();
      }
      break;
    }
    case 'close-tab':
      closeTab(contextTabId);
      break;
    case 'rename-folder': {
      const folder = state.folders.find(f => f.id === contextFolderId);
      if (folder) openRenameModal('folder', folder.id, folder.name);
      break;
    }
    case 'delete-folder': {
      const folder = state.folders.find(f => f.id === contextFolderId);
      if (!folder) break;
      state.tabs.forEach(t => { if (t.folderId === folder.id) delete t.folderId; });
      state.folders = state.folders.filter(f => f.id !== folder.id);
      renderTabs();
      saveFolders();
      saveTabs();
      break;
    }
    case 'new-folder': {
      const created = createFolder('Nouveau dossier', state.activeSpace);
      openRenameModal('folder', created.id, created.name);
      break;
    }
    case 'new-private-tab': {
      const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Onglet privé', false, { private: true });
      selectTab(t.id, getFocusedPanel());
      break;
    }
    case 'cycle-profile': {
      openSpaceProfileModal(state.activeSpace, { anchorPoint: lastContextMenuPoint });
      break;
    }
    case 'change-icon': {
      openEmojiModal(state.activeSpace);
      break;
    }
    case 'rename-space':
      openRenameModal('space', null, SPACES[state.activeSpace].name);
      break;
    case 'edit-theme':
      if (typeof openSettingsModal === 'function') openSettingsModal('appearance');
      else document.getElementById('settings-modal').classList.add('show');
      document.getElementById('setting-sidebar-color').focus();
      break;
    case 'delete-space': {
      if (SPACES.length <= 1 || !confirm('Supprimer cet espace et fermer ses onglets ? Les favoris seront conservés.')) return;
      const deletedIdx = state.activeSpace;

      const spaceTabs = state.tabs.filter(t => !t.favorite && t.space === deletedIdx);
      spaceTabs.forEach(t => {
        const wv = document.querySelector(`webview[data-id="${t.id}"]`);
        if (wv) wv.remove();
      });
      state.tabs = state.tabs.filter(t => t.favorite || t.space !== deletedIdx);
      state.folders = state.folders.filter(f => f.space !== deletedIdx);

      state.tabs.forEach(t => {
        if (t.space === deletedIdx) t.space = 0;
        if (t.space > deletedIdx) t.space--;
      });
      state.folders.forEach(f => {
        if (f.space > deletedIdx) f.space--;
      });

      SPACES.splice(deletedIdx, 1);

      const newSpace = deletedIdx > 0 ? deletedIdx - 1 : 0;
      state.activeSpace = -1;

      saveSpaces();
      saveFolders();
      saveTabs();
      renderSpaceDots();
      switchSpace(newSpace);
      break;
    }
  }
}

// --- RENAME SPACE / FOLDER MODAL ---
function openRenameModal(type = 'space', id = null, currentValue = '') {
  const modal = document.getElementById('rename-modal');
  const input = document.getElementById('rename-input');
  const title = document.getElementById('rename-modal-title');
  if (!modal || !input) return;
  renameTarget = { type, id };
  if (title) title.textContent = type === 'folder' ? 'Renommer le dossier' : 'Renommer l’espace';
  input.value = currentValue || (type === 'space' ? SPACES[state.activeSpace].name : '');
  modal.classList.add('show');
  setTimeout(() => { input.focus(); input.select(); }, 80);
}

function closeRenameModal() {
  const modal = document.getElementById('rename-modal');
  if (modal) modal.classList.remove('show');
}

function confirmRename() {
  const newName = document.getElementById('rename-input').value.trim();
  if (newName) {
    if (renameTarget.type === 'folder') {
      const folder = state.folders.find(f => f.id === renameTarget.id);
      if (folder) {
        folder.name = newName;
        saveFolders();
        renderTabs();
      }
    } else {
      SPACES[state.activeSpace].name = newName;
      saveSpaces();
      renderSpaceDots();
      updateGroupHeaderTitle();
    }
  }
  closeRenameModal();
}

// --- CUSTOM SPACE EMOJI PICKER MODAL ---
function sanitizeSpaceIcon(raw) {
  const cleaned = String(raw ?? '').replace(/[\x00-\x1f]/g, '').trim();
  if (!cleaned) return '';
  let grapheme = '';
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const first = seg.segment(cleaned)[Symbol.iterator]().next();
    grapheme = first.value ? first.value.segment : '';
  } else {
    grapheme = Array.from(cleaned)[0] || '';
  }
  return grapheme.length <= 32 ? grapheme : '';
}

function applySpaceIcon(spaceIdx, iconValue) {
  const space = SPACES[spaceIdx];
  if (!space) return;
  const icon = sanitizeSpaceIcon(iconValue);
  if (icon) space.icon = icon;
  else delete space.icon;
  saveSpaces();
  renderSpaceDots();
  if (spaceIdx === state.activeSpace) updateGroupHeaderTitle();
  if (typeof renderSettingsSpacesList === 'function' && document.getElementById('settings-modal')?.classList.contains('show')) {
    renderSettingsSpacesList();
  }
}

function openEmojiModal(spaceIdx = state.activeSpace) {
  const modal = document.getElementById('emoji-picker-modal');
  const input = document.getElementById('emoji-custom-input');
  const grid = document.getElementById('emoji-presets-grid');
  const space = SPACES[spaceIdx];
  if (!modal || !input || !grid || !space) return;

  emojiTargetSpaceIdx = spaceIdx;
  input.value = space.icon || '';
  const title = document.getElementById('emoji-modal-title');
  if (title) title.textContent = `Smiley · ${space.name}`;

  grid.innerHTML = '';
  SPACE_EMOJI_PRESETS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `emoji-preset-btn ${space.icon === emoji ? 'is-selected' : ''}`;
    btn.textContent = emoji;
    btn.title = `Choisir ${emoji}`;
    btn.addEventListener('click', () => {
      applySpaceIcon(emojiTargetSpaceIdx, emoji);
      closeEmojiModal();
    });
    grid.appendChild(btn);
  });

  modal.classList.add('show');
  setTimeout(() => { input.focus(); input.select(); }, 60);
}

function closeEmojiModal() {
  const modal = document.getElementById('emoji-picker-modal');
  if (modal) modal.classList.remove('show');
}

function confirmEmojiModal() {
  const input = document.getElementById('emoji-custom-input');
  if (!input) return;
  applySpaceIcon(emojiTargetSpaceIdx, input.value);
  closeEmojiModal();
}

function initEmojiPickerModal() {
  const modal = document.getElementById('emoji-picker-modal');
  if (!modal || modal.dataset.bound === 'true') return;
  modal.dataset.bound = 'true';

  document.getElementById('close-emoji-btn')?.addEventListener('click', closeEmojiModal);
  document.getElementById('emoji-cancel-btn')?.addEventListener('click', closeEmojiModal);
  document.getElementById('emoji-confirm-btn')?.addEventListener('click', confirmEmojiModal);
  document.getElementById('emoji-clear-btn')?.addEventListener('click', () => {
    applySpaceIcon(emojiTargetSpaceIdx, '');
    closeEmojiModal();
  });
  modal.addEventListener('click', e => {
    if (e.target === modal) closeEmojiModal();
  });
  document.getElementById('emoji-custom-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmEmojiModal(); }
    if (e.key === 'Escape') { e.preventDefault(); closeEmojiModal(); }
  });
}

// --- UNIFIED MODE PICKER POPUP ---
function closeModePickerPopup() {
  const overlay = document.getElementById('mode-picker-overlay');
  if (!overlay || !overlay.classList.contains('show')) return false;
  overlay.classList.remove('show');
  if (modePickerState?.onKeydown) {
    document.removeEventListener('keydown', modePickerState.onKeydown, true);
  }
  const onClose = modePickerState?.onClose;
  modePickerState = null;
  if (typeof onClose === 'function') onClose();
  return true;
}

function openModePickerPopup({ title = 'Choisir un mode', items = [], currentValue = undefined, anchorEl = null, anchorPoint = null, onSelect = null, onClose = null } = {}) {
  const overlay = document.getElementById('mode-picker-overlay');
  const popup = document.getElementById('mode-picker-popup');
  const titleEl = document.getElementById('mode-picker-title');
  const listEl = document.getElementById('mode-picker-list');
  if (!overlay || !popup || !titleEl || !listEl || !items.length) return;

  closeModePickerPopup();
  if (!overlay.dataset.bound) {
    overlay.dataset.bound = 'true';
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModePickerPopup();
    });
  }

  titleEl.textContent = title;
  listEl.innerHTML = '';

  const buttons = items.map(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = item.value === currentValue;
    btn.className = `mode-picker-item${isActive ? ' is-active' : ''}${item.danger ? ' is-danger' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(isActive));

    const texts = document.createElement('div');
    texts.className = 'mode-picker-item-texts';
    const label = document.createElement('span');
    label.className = 'mode-picker-item-label';
    label.textContent = item.label;
    texts.appendChild(label);
    if (item.desc) {
      const desc = document.createElement('span');
      desc.className = 'mode-picker-item-desc';
      desc.textContent = item.desc;
      texts.appendChild(desc);
    }
    btn.appendChild(texts);

    const check = document.createElement('span');
    check.className = 'mode-picker-item-check';
    if (isActive) {
      check.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    }
    btn.appendChild(check);

    btn.addEventListener('click', e => {
      e.stopPropagation();
      closeModePickerPopup();
      if (typeof onSelect === 'function') onSelect(item.value);
    });
    listEl.appendChild(btn);
    return btn;
  });

  let focusedIdx = Math.max(0, items.findIndex(item => item.value === currentValue));
  const onKeydown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeModePickerPopup();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      focusedIdx = (focusedIdx + delta + buttons.length) % buttons.length;
      buttons[focusedIdx]?.focus();
      return;
    }
    if (e.key === 'Enter' && document.activeElement?.classList.contains('mode-picker-item')) {
      e.preventDefault();
      e.stopPropagation();
      document.activeElement.click();
    }
  };
  document.addEventListener('keydown', onKeydown, true);
  modePickerState = { onKeydown, onClose };

  overlay.classList.add('show');
  popup.style.left = '0px';
  popup.style.top = '0px';

  const mw = popup.offsetWidth || 240;
  const mh = popup.offsetHeight || 180;
  let x = (window.innerWidth - mw) / 2;
  let y = (window.innerHeight - mh) / 2;
  if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
    const r = anchorEl.getBoundingClientRect();
    x = r.left;
    y = r.bottom + 6;
    if (y + mh > window.innerHeight - 10) y = r.top - mh - 6;
  } else if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
    x = anchorPoint.x;
    y = anchorPoint.y;
  }
  x = Math.max(10, Math.min(window.innerWidth - mw - 10, x));
  y = Math.max(10, Math.min(window.innerHeight - mh - 10, y));
  popup.style.left = `${Math.round(x)}px`;
  popup.style.top = `${Math.round(y)}px`;

  requestAnimationFrame(() => buttons[focusedIdx]?.focus());
}

function applySpaceProfile(spaceIdx, profileId) {
  const space = SPACES[spaceIdx];
  if (!space) return;
  const next = PROFILES.find(p => p.id === profileId) || PROFILES[0];
  if ((space.profile || '') === next.id) return;
  if (next.id) space.profile = next.id;
  else delete space.profile;

  state.tabs.filter(t => !t.favorite && !t.private && t.space === spaceIdx).forEach(t => {
    document.querySelector(`webview[data-id="${t.id}"]`)?.remove();
  });
  saveSpaces();
  if (spaceIdx === state.activeSpace) {
    updateGroupHeaderTitle();
    const activeId = state.activeTabId[getFocusedPanel()];
    if (activeId) selectTab(activeId, getFocusedPanel());
  }
  if (typeof renderSettingsSpacesList === 'function' && document.getElementById('settings-modal')?.classList.contains('show')) {
    renderSettingsSpacesList();
  }
  showToast(`Profil de « ${space.name} » : ${next.label}`);
}

function openSpaceProfileModal(spaceIdx = state.activeSpace, anchor = {}) {
  const space = SPACES[spaceIdx];
  if (!space) return;
  openModePickerPopup({
    title: `Profil · ${space.name}`,
    currentValue: space.profile || '',
    anchorEl: anchor.anchorEl || null,
    anchorPoint: anchor.anchorPoint || null,
    items: PROFILES.map(p => ({
      value: p.id,
      label: p.label,
      desc: p.id ? 'Cookies & session isolés' : 'Session principale partagée'
    })),
    onSelect: profileId => applySpaceProfile(spaceIdx, profileId)
  });
}
