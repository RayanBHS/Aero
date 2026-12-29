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

function ensureCtxBackdropBound(backdrop) {
  if (!backdrop || backdrop.dataset.bound) return;
  backdrop.dataset.bound = 'true';
  backdrop.addEventListener('mousedown', () => {
    hideContextMenu();
    hidePageContextMenu();
  });
  backdrop.addEventListener('click', () => {
    hideContextMenu();
    hidePageContextMenu();
  });
  backdrop.addEventListener('contextmenu', e => {
    e.preventDefault();
    hideContextMenu();
    hidePageContextMenu();
  });
}

function showContextMenu(e, tabId, folderId = null) {
  if (typeof hidePageContextMenu === 'function') hidePageContextMenu();
  const backdrop = document.getElementById('page-ctx-backdrop');
  if (backdrop) {
    ensureCtxBackdropBound(backdrop);
    backdrop.classList.add('show');
  }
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
  const aeroTabApp = (tab && typeof getAerologieAppForTab === 'function') ? getAerologieAppForTab(tab) : null;

  menu.querySelectorAll('.ctx-item').forEach(button => {
    const action = button.dataset.action;
    let hide = false;
    if (tab) {
      if (action === current && !tab.folderId) hide = true;
      if (tab.private && ['favorites', 'pinned'].includes(action)) hide = true;
      if (action === 'reset-pinned' && !drifted) hide = true;
      if (action === 'remove-from-folder' && !tab.folderId) hide = true;
      if ((action === 'aerologie-open-window' || action === 'aerologie-toggle-startmenu') && !aeroTabApp) hide = true;
      if (action === 'reload-tab' && aeroTabApp) hide = true;
      if (action === 'duplicate-tab' && (aeroTabApp || !tab.url)) hide = true;
      if (action === 'mute-tab') {
        if (aeroTabApp) hide = true;
        else button.textContent = state.mutedTabs?.has(tab.id) ? 'Rétablir le son' : 'Couper le son';
      }
      if (action === 'close-other-tabs') {
        const otherClosable = state.tabs.some(t => t.space === tab.space && t.id !== tab.id && !t.favorite && !t.pinned);
        if (!otherClosable) hide = true;
      }
      if (action === 'toggle-keep-active') {
        if (aeroTabApp) hide = true;
        else {
          const isOn = Boolean(tab.keepActive);
          button.classList.add('ctx-item--toggle');
          button.classList.toggle('is-checked', isOn);
          button.setAttribute('role', 'menuitemcheckbox');
          button.setAttribute('aria-checked', String(isOn));
          if (!button.querySelector('.ctx-mini-switch')) {
            const labelEl = document.createElement('span');
            labelEl.className = 'ctx-item-label';
            labelEl.textContent = 'Garder actif en arrière-plan';
            const switchEl = document.createElement('span');
            switchEl.className = 'ctx-mini-switch';
            switchEl.setAttribute('aria-hidden', 'true');
            button.replaceChildren(labelEl, switchEl);
          } else {
            const labelEl = button.querySelector('.ctx-item-label');
            if (labelEl) labelEl.textContent = 'Garder actif en arrière-plan';
          }
        }
      }
      if (action === 'aerologie-toggle-startmenu' && aeroTabApp) {
        const st = (typeof aerologieShortcutStatus !== 'undefined' && aerologieShortcutStatus[aeroTabApp.id]) || {};
        button.textContent = st.startMenu
          ? 'Retirer du Menu Démarrer Windows'
          : 'Ajouter au Menu Démarrer Windows';
      }
    } else if (!folder) {
      if (action === 'delete-space' && SPACES.length <= 1) hide = true;
    }
    button.classList.toggle('hidden', hide);
  });

  const extGroup = document.getElementById('tab-ext-actions');
  if (extGroup) {
    extGroup.innerHTML = '';
    const matchingExts = (tab && !aeroTabApp && typeof getExtensionsForUrl === 'function')
      ? getExtensionsForUrl(tab.url)
      : [];
    if (!matchingExts.length) {
      extGroup.classList.add('hidden');
    } else {
      extGroup.classList.remove('hidden');
      const div = document.createElement('div');
      div.className = 'ctx-divider';
      extGroup.appendChild(div);
      const gearSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
      for (const ext of matchingExts) {
        const row = document.createElement('div');
        row.className = 'ctx-item ctx-ext-row';
        row.setAttribute('role', 'menuitem');
        row.tabIndex = 0;
        row.dataset.extId = ext.id;

        const left = document.createElement('span');
        left.className = 'ctx-item-left';
        if (ext.icon && typeof ext.icon === 'string' && ext.icon.startsWith('data:image/')) {
          const img = document.createElement('img');
          img.className = 'ctx-ext-icon';
          img.src = ext.icon;
          img.alt = '';
          img.draggable = false;
          left.appendChild(img);
        } else {
          const badge = document.createElement('span');
          badge.className = 'ctx-ext-fallback';
          badge.textContent = (ext.name || 'E').slice(0, 1).toUpperCase();
          left.appendChild(badge);
        }
        const label = document.createElement('span');
        label.className = 'ctx-item-label';
        label.textContent = ext.name || 'Extension';
        left.appendChild(label);
        row.appendChild(left);

        const openPopup = () => {
          const pt = { ...lastContextMenuPoint };
          hideContextMenu();
          if (typeof openExtensionSurface === 'function') {
            openExtensionSurface(ext, { x: pt.x, y: pt.y, mode: 'popup' });
          }
        };
        row.addEventListener('click', e => { e.stopPropagation(); openPopup(); });
        row.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openPopup(); }
        });

        if (ext.popupPath && ext.optionsPath && ext.popupPath !== ext.optionsPath) {
          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = 'ctx-ext-opt-btn';
          optBtn.title = 'Options de l’extension';
          optBtn.setAttribute('aria-label', `Options de ${ext.name || 'l’extension'}`);
          optBtn.innerHTML = gearSvg;
          optBtn.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            const pt = { ...lastContextMenuPoint };
            hideContextMenu();
            if (typeof openExtensionSurface === 'function') {
              openExtensionSurface(ext, { x: pt.x, y: pt.y, mode: 'options' });
            }
          });
          row.appendChild(optBtn);
        }
        extGroup.appendChild(row);
      }
    }
  }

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
  const pageMenu = document.getElementById('page-context-menu');
  const backdrop = document.getElementById('page-ctx-backdrop');
  if (backdrop && (!pageMenu || !pageMenu.classList.contains('show'))) {
    backdrop.classList.remove('show');
  }
}

// =============================================
// IN-APP WEB PAGE CONTEXT MENU (Aero D.A.)
// =============================================
let pageCtxKeyHandler = null;

const PAGE_CTX_ICONS = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  forward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>',
  copyImg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  newTab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  peek: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>',
  incognito: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  capture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  boost: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  chevron: '<svg class="ctx-item-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  cut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
  paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>'
};

function hidePageContextMenu() {
  const menu = document.getElementById('page-context-menu');
  const backdrop = document.getElementById('page-ctx-backdrop');
  if (menu) {
    menu.classList.remove('show');
    menu.replaceChildren();
  }
  if (backdrop && !document.getElementById('context-menu')?.classList.contains('show')) {
    backdrop.classList.remove('show');
  }
  if (pageCtxKeyHandler) {
    document.removeEventListener('keydown', pageCtxKeyHandler, true);
    pageCtxKeyHandler = null;
  }
}

function showPageContextMenu(payload) {
  if (!payload || !Number.isSafeInteger(payload.guestId)) return;
  const menu = document.getElementById('page-context-menu');
  const backdrop = document.getElementById('page-ctx-backdrop');
  if (!menu || !backdrop) return;

  hideContextMenu();
  hidePageContextMenu();

  ensureCtxBackdropBound(backdrop);

  const sendCmd = (action, extra = {}) => {
    window.api.invoke('page-context-command', { action, guestId: payload.guestId, ...extra }).catch(() => {});
  };
  const sendUi = (action, extra = {}) => {
    if (typeof dispatchPageContextAction === 'function') {
      dispatchPageContextAction({ action, guestId: payload.guestId, ...extra });
    }
  };

  const addDivider = () => {
    const d = document.createElement('div');
    d.className = 'ctx-divider';
    menu.appendChild(d);
  };

  const addItem = ({ label, icon = '', shortcut = '', dataAction = '', extraClass = '', disabled = false, onClick }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClass ? `ctx-item ${extraClass}` : 'ctx-item';
    btn.setAttribute('role', 'menuitem');
    if (dataAction) btn.dataset.pageAction = dataAction;
    if (disabled) btn.disabled = true;

    const left = document.createElement('span');
    left.className = 'ctx-item-left';
    if (icon) {
      const ico = document.createElement('span');
      ico.style.display = 'inline-flex';
      ico.innerHTML = icon;
      left.appendChild(ico);
    }
    const txt = document.createElement('span');
    txt.textContent = label;
    left.appendChild(txt);
    btn.appendChild(left);

    if (shortcut) {
      const k = document.createElement('span');
      k.className = 'ctx-shortcut';
      k.textContent = shortcut;
      btn.appendChild(k);
    }

    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      hidePageContextMenu();
      if (typeof onClick === 'function') onClick();
    });
    menu.appendChild(btn);
    return btn;
  };

  // Top compact navigation strip (← → ↻)
  const navRow = document.createElement('div');
  navRow.className = 'page-ctx-nav-row';
  const mkNav = (title, icon, disabled, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'page-ctx-nav-btn';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = Boolean(disabled);
    b.innerHTML = icon;
    b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      hidePageContextMenu();
      sendCmd(action);
    });
    return b;
  };
  navRow.append(
    mkNav('Précédent', PAGE_CTX_ICONS.back, !payload.canGoBack, 'back'),
    mkNav('Suivant', PAGE_CTX_ICONS.forward, !payload.canGoForward, 'forward'),
    mkNav('Actualiser', PAGE_CTX_ICONS.reload, false, 'reload')
  );
  menu.appendChild(navRow);

  // Image group
  if (payload.mediaType === 'image') {
    addDivider();
    addItem({
      label: 'Copier l’image',
      icon: PAGE_CTX_ICONS.copyImg,
      dataAction: 'copy-image',
      onClick: () => {
        sendCmd('copy-image', { x: payload.x || 0, y: payload.y || 0 });
        if (typeof showToast === 'function') showToast('Image copiée');
      }
    });
    if (payload.srcURL) {
      addItem({
        label: 'Enregistrer l’image sous…',
        icon: PAGE_CTX_ICONS.download,
        dataAction: 'download-image',
        onClick: () => sendCmd('download-image', { url: payload.srcURL })
      });
    }
    if (payload.srcIsWeb && payload.srcURL) {
      addItem({
        label: 'Ouvrir l’image dans un nouvel onglet',
        icon: PAGE_CTX_ICONS.newTab,
        dataAction: 'open-image',
        onClick: () => sendUi('open-tab', { url: payload.srcURL })
      });
    }
    if (payload.srcURL) {
      addItem({
        label: 'Copier l’adresse de l’image',
        icon: PAGE_CTX_ICONS.link,
        dataAction: 'copy-image-url',
        onClick: () => {
          sendCmd('copy-text', { text: payload.srcURL });
          if (typeof showToast === 'function') showToast('Adresse de l’image copiée');
        }
      });
    }
  }

  // Link group
  if (payload.linkURL) {
    addDivider();
    addItem({ label: 'Aperçu rapide (Peek)', icon: PAGE_CTX_ICONS.peek, onClick: () => sendUi('peek-url', { url: payload.linkURL }) });
    addItem({ label: 'Ouvrir dans un nouvel onglet', icon: PAGE_CTX_ICONS.newTab, onClick: () => sendUi('open-tab', { url: payload.linkURL }) });
    addItem({ label: 'Ouvrir en vue partagée', icon: PAGE_CTX_ICONS.split, onClick: () => sendUi('split-url', { url: payload.linkURL }) });
    addItem({ label: 'Ouvrir dans un onglet privé', icon: PAGE_CTX_ICONS.incognito, onClick: () => sendUi('private-url', { url: payload.linkURL }) });
    addItem({ label: 'Résumé 5 secondes', icon: PAGE_CTX_ICONS.sparkle, onClick: () => sendUi('preview-5s', { url: payload.linkURL, x: payload.winX, y: payload.winY }) });
    addItem({
      label: 'Copier l’adresse du lien',
      icon: PAGE_CTX_ICONS.link,
      onClick: () => {
        sendCmd('copy-text', { text: payload.linkURL });
        if (typeof showToast === 'function') showToast('Lien copié');
      }
    });
  }

  // Editable / Text selection group
  if (payload.isEditable) {
    const flags = payload.editFlags || {};
    if (payload.misspelledWord) {
      addDivider();
      const suggestions = Array.isArray(payload.dictionarySuggestions) ? payload.dictionarySuggestions : [];
      if (suggestions.length) {
        for (const word of suggestions) {
          addItem({
            label: word,
            dataAction: 'spell-suggestion',
            extraClass: 'is-spell-suggestion',
            onClick: () => sendCmd('replace-misspelling', { text: word })
          });
        }
      } else {
        addItem({ label: 'Aucune suggestion', disabled: true, onClick: () => {} });
      }
      addItem({
        label: `Ajouter « ${payload.misspelledWord} » au dictionnaire`,
        dataAction: 'add-to-dictionary',
        onClick: () => {
          sendCmd('add-to-dictionary', { text: payload.misspelledWord });
          if (typeof showToast === 'function') showToast('Mot ajouté au dictionnaire');
        }
      });
    }
    addDivider();
    addItem({ label: 'Couper', icon: PAGE_CTX_ICONS.cut, shortcut: 'Ctrl+X', disabled: !flags.canCut, onClick: () => sendCmd('cut') });
    addItem({ label: 'Copier', icon: PAGE_CTX_ICONS.copy, shortcut: 'Ctrl+C', disabled: !flags.canCopy, onClick: () => sendCmd('copy') });
    addItem({ label: 'Coller', icon: PAGE_CTX_ICONS.paste, shortcut: 'Ctrl+V', disabled: !flags.canPaste, onClick: () => sendCmd('paste') });
    addItem({ label: 'Tout sélectionner', shortcut: 'Ctrl+A', disabled: !flags.canSelectAll, onClick: () => sendCmd('select-all') });
    if (typeof hasAutofillProfileData === 'function' && hasAutofillProfileData()) {
      addItem({ label: 'Remplir mes coordonnées', dataAction: 'autofill-profile', onClick: () => sendUi('autofill-profile') });
    }
  } else if (payload.selectionText && payload.selectionText.trim()) {
    const snippet = payload.selectionText.trim();
    const short = snippet.length > 24 ? `${snippet.slice(0, 24)}…` : snippet;
    addDivider();
    addItem({ label: 'Copier', icon: PAGE_CTX_ICONS.copy, shortcut: 'Ctrl+C', onClick: () => sendCmd('copy') });
    addItem({ label: `Rechercher « ${short} »`, icon: PAGE_CTX_ICONS.search, onClick: () => sendUi('search-selection', { query: snippet }) });

    // Inline collapsible Aero IA sub-actions
    const aiToggle = document.createElement('button');
    aiToggle.type = 'button';
    aiToggle.className = 'ctx-item';
    aiToggle.setAttribute('aria-expanded', 'false');
    aiToggle.innerHTML = `<span class="ctx-item-left">${PAGE_CTX_ICONS.sparkle}<span>Aero IA</span></span>${PAGE_CTX_ICONS.chevron}`;
    const subGroup = document.createElement('div');
    subGroup.className = 'ctx-sub-group';
    const aiSubActions = [
      ['Expliquer avec Aero IA', 'ai-selection-explain'],
      ['Résumer la sélection', 'ai-selection-summarize'],
      ['Traduire en français', 'ai-selection-translate'],
      ['Reformuler / Corriger', 'ai-selection-rewrite']
    ];
    for (const [subLbl, subAct] of aiSubActions) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'ctx-item';
      sb.textContent = subLbl;
      sb.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        hidePageContextMenu();
        sendUi(subAct, { text: snippet, url: payload.pageURL });
      });
      subGroup.appendChild(sb);
    }
    aiToggle.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      const open = subGroup.classList.toggle('is-open');
      aiToggle.setAttribute('aria-expanded', String(open));
    });
    addItem({ label: 'Traduire la sélection', dataAction: 'translate-selection', onClick: () => sendUi('translate-selection', { text: snippet }) });
    menu.append(aiToggle, subGroup);

    addItem({ label: 'Envoyer vers une Note Aero', icon: PAGE_CTX_ICONS.note, onClick: () => sendUi('selection-to-note', { text: snippet, url: payload.pageURL }) });
  }

  // Page & Aero tools group
  addDivider();
  addItem({ label: 'Ouvrir Aero IA', icon: PAGE_CTX_ICONS.sparkle, shortcut: 'Ctrl+Maj+A', onClick: () => sendUi('open-ai-sidebar') });
  addItem({ label: 'Résumer cette page', icon: PAGE_CTX_ICONS.sparkle, onClick: () => sendUi('ai-summarize-page') });
  addItem({ label: 'Mode lecture', dataAction: 'reader-mode', onClick: () => sendUi('reader-mode') });
  addItem({ label: 'Traduire la page', dataAction: 'translate-page', onClick: () => sendUi('translate-page', { guestId: payload.guestId }) });
  addItem({ label: 'Imprimer…', shortcut: 'Ctrl+P', dataAction: 'print-page', onClick: () => sendUi('print-page') });
  addItem({ label: 'Rechercher dans la page', icon: PAGE_CTX_ICONS.search, shortcut: 'Ctrl+F', onClick: () => sendUi('open-find') });
  addItem({ label: 'Capturer vers Easel…', icon: PAGE_CTX_ICONS.capture, shortcut: 'Ctrl+Maj+S', onClick: () => sendUi('capture-region') });
  addItem({ label: 'Capturer toute la page (PNG)', dataAction: 'capture-full-page', onClick: () => sendUi('capture-full-page', { guestId: payload.guestId }) });
  addItem({ label: 'Personnaliser (Boost)…', icon: PAGE_CTX_ICONS.boost, onClick: () => sendUi('open-boost') });
  addDivider();
  addItem({ label: 'Inspecter l’élément', icon: PAGE_CTX_ICONS.code, shortcut: 'F12', onClick: () => sendUi('inspect-element', { x: payload.x || 0, y: payload.y || 0 }) });

  backdrop.classList.add('show');
  menu.classList.add('show');
  menu.style.left = '0px';
  menu.style.top = '0px';

  const mw = menu.offsetWidth || 268;
  const mh = menu.offsetHeight || 320;
  let px = Number.isFinite(payload.winX) ? payload.winX : 120;
  let py = Number.isFinite(payload.winY) ? payload.winY : 120;
  if (px + mw > window.innerWidth - 8) px = window.innerWidth - mw - 8;
  if (py + mh > window.innerHeight - 8) py = window.innerHeight - mh - 8;
  if (px < 8) px = 8;
  if (py < 8) py = 8;
  menu.style.left = `${Math.round(px)}px`;
  menu.style.top = `${Math.round(py)}px`;

  pageCtxKeyHandler = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      hidePageContextMenu();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...menu.querySelectorAll('.ctx-item:not(:disabled)')].filter(el => el.offsetParent !== null);
      if (!items.length) return;
      e.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown'
        ? (idx < 0 ? 0 : (idx + 1) % items.length)
        : (idx <= 0 ? items.length - 1 : idx - 1);
      items[next]?.focus();
    }
  };
  document.addEventListener('keydown', pageCtxKeyHandler, true);
}

async function handleContextAction(action) {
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
      if (tab && typeof openPeek === 'function') {
        openPeek(tab.url, { partition: partitionForTab(tab), sourceTabId: tab.id });
      }
      break;
    }
    case 'split-with-tab': {
      if (!contextTabId) break;
      if (!state.splitActive) dropTabIntoSplit(contextTabId, 'right', 'right');
      else selectTab(contextTabId, 'right', { replaceInSplit: true });
      break;
    }
    case 'move-to-new-window': {
      if (contextTabId && typeof detachTabToNewWindow === 'function') {
        detachTabToNewWindow(contextTabId);
      } else {
        window.api.send('open-new-window', {});
      }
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
    case 'aerologie-open-window': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      const app = (tab && typeof getAerologieAppForTab === 'function') ? getAerologieAppForTab(tab) : null;
      if (app && typeof launchAerologieWindow === 'function') launchAerologieWindow(app.id);
      break;
    }
    case 'aerologie-toggle-startmenu': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      const app = (tab && typeof getAerologieAppForTab === 'function') ? getAerologieAppForTab(tab) : null;
      if (app && typeof toggleAerologieShortcut === 'function') toggleAerologieShortcut(app.id, 'start-menu');
      break;
    }
    case 'toggle-keep-active':
      if (contextTabId && typeof toggleTabKeepActive === 'function') toggleTabKeepActive(contextTabId);
      break;
    case 'reload-tab': {
      const wv = document.querySelector(`webview[data-id="${contextTabId}"]`);
      if (wv) { try { wv.reload(); } catch {} }
      break;
    }
    case 'duplicate-tab': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      if (tab?.url) {
        const dup = createNewTab(tab.url, false, tab.space, tab.title, false, { private: Boolean(tab.private) });
        selectTab(dup.id);
      }
      break;
    }
    case 'mute-tab':
      if (contextTabId && typeof toggleTabMute === 'function') toggleTabMute(contextTabId);
      break;
    case 'close-other-tabs': {
      const tab = state.tabs.find(t => t.id === contextTabId);
      if (!tab) break;
      const toClose = state.tabs.filter(t => t.space === tab.space && t.id !== tab.id && !t.favorite && !t.pinned).map(t => t.id);
      toClose.forEach(id => closeTab(id));
      break;
    }
    case 'close-tab':
      closeTab(contextTabId);
      break;
    case 'new-subfolder': {
      const parent = state.folders.find(f => f.id === contextFolderId);
      if (!parent) break;
      parent.collapsed = false;
      const created = createFolder('Nouveau sous-dossier', parent.space, parent.id);
      openRenameModal('folder', created.id, created.name);
      break;
    }
    case 'rename-folder': {
      const folder = state.folders.find(f => f.id === contextFolderId);
      if (folder) openRenameModal('folder', folder.id, folder.name);
      break;
    }
    case 'delete-folder': {
      const folder = state.folders.find(f => f.id === contextFolderId);
      if (!folder) break;
      const parentId = folder.parentId || undefined;
      state.folders.forEach(f => {
        if (f.parentId === folder.id) {
          if (parentId && parentId !== f.id) f.parentId = parentId;
          else delete f.parentId;
        }
      });
      state.tabs.forEach(t => {
        if (t.folderId === folder.id) {
          if (parentId) t.folderId = parentId;
          else delete t.folderId;
        }
      });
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
      selectTab(t.id);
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
      if (SPACES.length <= 1) return;
      const ok = await showAeroConfirm({
        title: 'Supprimer cet espace ?',
        message: 'Les onglets ouverts dans cet espace seront fermés. Vos favoris seront conservés.',
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (!ok) return;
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
      if (typeof reindexActiveTabBySpaceOnDelete === 'function') reindexActiveTabBySpaceOnDelete(deletedIdx);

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
  const popup = document.getElementById('mode-picker-popup');
  const listEl = document.getElementById('mode-picker-list');
  popup?.classList.remove('is-grid');
  listEl?.classList.remove('is-grid');
  popup?.querySelector('.mode-picker-legend')?.remove();
  if (modePickerState?.onKeydown) {
    document.removeEventListener('keydown', modePickerState.onKeydown, true);
  }
  const onClose = modePickerState?.onClose;
  modePickerState = null;
  if (typeof onClose === 'function') onClose();
  return true;
}

function openModePickerPopup({ title = 'Choisir un mode', subtitle = '', layout = 'list', items = [], currentValue = undefined, anchorEl = null, anchorPoint = null, onSelect = null, onClose = null } = {}) {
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

  const isGrid = layout === 'grid';
  popup.classList.toggle('is-grid', isGrid);
  listEl.classList.toggle('is-grid', isGrid);
  titleEl.textContent = title;
  popup.querySelector('.mode-picker-legend')?.remove();
  if (subtitle) {
    const legend = document.createElement('div');
    legend.className = 'mode-picker-legend';
    legend.textContent = subtitle;
    titleEl.insertAdjacentElement('afterend', legend);
  }
  listEl.innerHTML = '';

  const buttons = items.map(item => {
    const isCustom = Boolean(item.customEl);
    const btn = document.createElement(isCustom ? 'div' : 'button');
    if (!isCustom) btn.type = 'button';
    else btn.tabIndex = 0;
    const isActive = item.value === currentValue;
    btn.className = `mode-picker-item${isActive ? ' is-active' : ''}${item.danger ? ' is-danger' : ''}${item.fullWidth ? ' is-full-width' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(isActive));

    if (item.customEl) {
      const diag = document.createElement('div');
      diag.className = 'mode-picker-diagram is-interactive';
      diag.appendChild(item.customEl);
      btn.appendChild(diag);
    } else if (item.previewSvg) {
      const diag = document.createElement('div');
      diag.className = 'mode-picker-diagram';
      diag.innerHTML = item.previewSvg;
      btn.appendChild(diag);
    }

    if (item.iconSvg && !isGrid) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'mode-picker-item-icon';
      iconWrap.innerHTML = item.iconSvg;
      btn.appendChild(iconWrap);
    }

    const texts = document.createElement('div');
    texts.className = 'mode-picker-item-texts';
    const label = document.createElement('span');
    label.className = 'mode-picker-item-label';
    label.textContent = item.label;
    texts.appendChild(label);
    if (item.desc && !isGrid) {
      const desc = document.createElement('span');
      desc.className = 'mode-picker-item-desc';
      desc.textContent = item.desc;
      texts.appendChild(desc);
    }
    btn.appendChild(texts);

    if (!isGrid) {
      const check = document.createElement('span');
      check.className = 'mode-picker-item-check';
      if (isActive) {
        check.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
      }
      btn.appendChild(check);
    }

    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (btn.dataset.justDragged === '1') return;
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
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (isGrid && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
      e.preventDefault();
      e.stopPropagation();
      let delta = 0;
      if (e.key === 'ArrowRight') delta = 1;
      else if (e.key === 'ArrowLeft') delta = -1;
      else if (e.key === 'ArrowDown') delta = isGrid ? 2 : 1;
      else if (e.key === 'ArrowUp') delta = isGrid ? -2 : -1;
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
    y = r.bottom + 8;
    if (y + mh > window.innerHeight - 8) y = r.top - mh - 8;
  } else if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
    x = anchorPoint.x;
    y = anchorPoint.y;
  }
  x = Math.max(8, Math.min(window.innerWidth - mw - 8, x));
  y = Math.max(8, Math.min(window.innerHeight - mh - 8, y));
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
