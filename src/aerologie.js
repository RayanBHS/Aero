// =============================================
// AERO BROWSER — L’Aérologie (Built-in Apps Hub & fx-92 / TI-83 Calculator)
// =============================================

const AEROLOGIE_APPS = [
  {
    id: 'calculatrice',
    kind: 'builtin',
    url: 'aero:calculatrice',
    addressLabel: 'aero.calculatrice',
    name: 'Calculatrice',
    subtitle: 'Scientifique · Exact, trigonométrie & graphes',
    category: 'Outils',
    accent: '#6366f1',
    aliases: [
      'aero.calculatrice', 'aero.calc', 'aero.fx', 'aero.fx92', 'aero.ti', 'aero.ti83',
      'aero:calculatrice', 'aero:calc'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="3"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8.01" y2="11"/><line x1="12" y1="11" x2="12.01" y2="11"/><line x1="16" y1="11" x2="16.01" y2="11"/><line x1="8" y1="15" x2="8.01" y2="15"/><line x1="12" y1="15" x2="12.01" y2="15"/><line x1="16" y1="15" x2="16" y2="19"/><line x1="8" y1="19" x2="12" y2="19"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><g stroke="#fff" stroke-width="5.5" stroke-linecap="round"><line x1="36" y1="26" x2="36" y2="48"/><line x1="25" y1="37" x2="47" y2="37"/><line x1="73" y1="37" x2="95" y2="37"/><line x1="28" y1="75" x2="44" y2="91"/><line x1="44" y1="75" x2="28" y2="91"/></g><rect x="65" y="65" width="38" height="36" rx="11" fill="#fff"/><g stroke="#000" stroke-width="5" stroke-linecap="round"><line x1="75" y1="78" x2="93" y2="78"/><line x1="75" y1="88" x2="93" y2="88"/></g></svg>'
  },
  {
    id: 'musique',
    kind: 'web',
    url: 'https://jamalmusic.onrender.com/',
    addressLabel: 'aero.musique',
    tileLabel: 'Jamal',
    tileCmd: 'aero.jamal',
    name: 'Musique',
    subtitle: 'JamalMusic · Lecteur personnel',
    category: 'Médias',
    accent: '#ffffff',
    aliases: [
      'aero.musique', 'aero.jamal', 'aero.music',
      'aero:musique', 'aero:jamal'
    ],
    iconSvg: '<svg viewBox="82 66 300 340" fill="currentColor"><path d="M300 112v196a68 68 0 1 1-44-63.6V150l-60 14v-44l104-24z"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" fill="#000"/><path transform="translate(24 20)" d="M300 112v196a68 68 0 1 1-44-63.6V150l-60 14v-44l104-24z" fill="#fff"/></svg>'
  },
  {
    id: 'notes',
    kind: 'builtin',
    url: 'aero:notes',
    addressLabel: 'aero.notes',
    name: 'Notes',
    subtitle: 'Notes rapides & tableaux Easel',
    category: 'Productivité',
    accent: '#f5f5f7',
    aliases: [
      'aero.notes', 'aero.note', 'aero.easel', 'aero.easels',
      'aero:notes', 'aero:note'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><rect x="28" y="22" width="64" height="76" rx="12" fill="#fff"/><g stroke="#000" stroke-width="6.5" stroke-linecap="round"><line x1="42" y1="44" x2="78" y2="44"/><line x1="42" y1="60" x2="78" y2="60"/><line x1="42" y1="76" x2="64" y2="76"/></g></svg>'
  },
  {
    id: 'pdf',
    kind: 'builtin',
    url: 'aero:pdf',
    addressLabel: 'aero.pdf',
    name: 'PDF',
    subtitle: 'Lire, annoter, signer, fusionner & modifier',
    category: 'Documents',
    accent: '#ffffff',
    aliases: [
      'aero.pdf', 'aero.lecteur', 'aero.lecteurpdf', 'aero.document', 'aero.documents',
      'aero:pdf', 'aero:lecteur'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 15h8"/><path d="M8 11h3"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><path d="M36 22h32l20 20v50a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8z" fill="#fff"/><path d="M68 22v20h20" fill="#d4d4d8"/><rect x="38" y="64" width="44" height="20" rx="6" fill="#000"/><text x="60" y="78" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="12.5" letter-spacing="0.5" fill="#fff">PDF</text></svg>'
  },
  {
    id: 'chrono',
    kind: 'builtin',
    url: 'aero:chrono',
    addressLabel: 'aero.chrono',
    name: 'Chrono',
    subtitle: 'Chronomètre, minuteur & Pomodoro focus',
    category: 'Productivité',
    accent: '#ffffff',
    aliases: [
      'aero.chrono', 'aero.chronometre', 'aero.minuteur', 'aero.timer', 'aero.pomodoro', 'aero.focus',
      'aero:chrono', 'aero:focus', 'aero:pomodoro'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/><path d="M12 2v3"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><circle cx="60" cy="66" r="34" fill="none" stroke="#fff" stroke-width="7"/><line x1="48" y1="22" x2="72" y2="22" stroke="#fff" stroke-width="7" stroke-linecap="round"/><line x1="60" y1="22" x2="60" y2="32" stroke="#fff" stroke-width="7" stroke-linecap="round"/><line x1="60" y1="66" x2="60" y2="47" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/><line x1="60" y1="66" x2="74" y2="74" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/></svg>'
  },
  {
    id: 'images',
    kind: 'builtin',
    url: 'aero:images',
    addressLabel: 'aero.images',
    name: 'Studio Image',
    subtitle: 'Convertir, compresser, redimensionner & ICO',
    category: 'Outils',
    accent: '#ffffff',
    aliases: [
      'aero.images', 'aero.image', 'aero.studio', 'aero.photo', 'aero.compress', 'aero.ico',
      'aero:images', 'aero:image', 'aero:studio'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><rect x="24" y="26" width="72" height="68" rx="14" fill="none" stroke="#fff" stroke-width="7"/><circle cx="46" cy="48" r="7" fill="#fff"/><path d="M26 84l24-26 18 18 12-12 14 20" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  {
    id: 'meteo',
    kind: 'builtin',
    url: 'aero:meteo',
    addressLabel: 'aero.meteo',
    name: 'Météo',
    subtitle: 'Prévisions 24 h & 7 jours · Sans pub',
    category: 'Quotidien',
    accent: '#ffffff',
    aliases: [
      'aero.meteo', 'aero.météo', 'aero.weather', 'aero.climat',
      'aero:meteo', 'aero:weather'
    ],
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M20 12h2"/><path d="M17.66 6.34l1.41-1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/></svg>',
    tileIconSvg: '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="#000"/><circle cx="48" cy="48" r="16" fill="#fff"/><path d="M42 86h40a16 16 0 0 0 2-31.9A22 22 0 0 0 42 60a14 14 0 0 0 0 26z" fill="#fff" stroke="#000" stroke-width="4"/></svg>'
  }
];

function isAerologieUrl(url) {
  return typeof url === 'string' && /^aero:[a-z0-9-]+$/i.test(url);
}

function getAerologieAppById(appId) {
  return AEROLOGIE_APPS.find(a => a.id === appId) || null;
}

function getAerologieAppByUrl(url) {
  if (!url) return null;
  const low = String(url).trim().toLowerCase();
  return AEROLOGIE_APPS.find(a => a.url.toLowerCase() === low) || null;
}

function resolveAerologieAddress(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!cleaned || /\s/.test(cleaned)) return null;
  for (const app of AEROLOGIE_APPS) {
    if (app.aliases.some(al => al.toLowerCase() === cleaned)) {
      return app.url;
    }
  }
  return null;
}

function matchAerologieApps(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase().replace(/^https?:\/\//, '');
  if (!q) return [];
  const stripped = q.replace(/^aero[.:]/, '');
  return AEROLOGIE_APPS.filter(app => {
    if (q === 'aero' || q === 'aero.' || q === 'aero:') return true;
    if (app.aliases.some(al => al.includes(q) || (stripped && al.replace(/^aero[.:]/, '').includes(stripped)))) return true;
    if (app.name.toLowerCase().includes(q) || app.subtitle.toLowerCase().includes(q)) return true;
    if (stripped && (app.name.toLowerCase().includes(stripped) || app.category.toLowerCase().includes(stripped))) return true;
    return false;
  });
}

function openAerologieApp(appId, { newTab = false, panel = null } = {}) {
  const app = getAerologieAppById(appId);
  if (!app) return null;
  const targetPanel = panel || (typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left');
  const currentTab = state.tabs.find(t => t.id === state.activeTabId[targetPanel]) || null;
  if (!newTab && currentTab && typeof isNewTabUrl === 'function' && isNewTabUrl(currentTab.url)) {
    navigateTab(currentTab.id, app.url, targetPanel);
    return currentTab;
  }
  const tab = createNewTab(app.url, false, state.activeSpace, app.name);
  selectTab(tab.id, targetPanel);
  return tab;
}

let aerologieShortcutStatus = {};
let aerologieShortcutMenuKeyHandler = null;

function getAerologieAppForTab(tab) {
  if (!tab || !tab.url) return null;
  const direct = getAerologieAppByUrl(tab.url);
  if (direct) return direct;
  const low = String(tab.url).trim().toLowerCase();
  if (low.startsWith('https://jamalmusic.onrender.com')) {
    return getAerologieAppById('musique');
  }
  return null;
}

function applyAerologieShortcutBadges() {
  document.querySelectorAll('#ntp-aerologie-grid .aerologie-card[data-app-id]').forEach(card => {
    const id = card.dataset.appId;
    const st = aerologieShortcutStatus[id] || {};
    const active = Boolean(st.startMenu || st.desktop);
    card.classList.toggle('has-win-shortcut', active);
    const dot = card.querySelector('.aerologie-card-pin-dot');
    if (dot) {
      const parts = [];
      if (st.startMenu) parts.push('Menu Démarrer');
      if (st.desktop) parts.push('Bureau');
      dot.title = parts.length ? `Raccourci Windows : ${parts.join(' & ')}` : '';
    }
  });
}

async function refreshAerologieShortcutStatuses() {
  if (!window.api || typeof window.api.invoke !== 'function') return aerologieShortcutStatus;
  try {
    const res = await window.api.invoke('get-aerologie-shortcuts');
    if (res && typeof res === 'object') {
      aerologieShortcutStatus = res;
      applyAerologieShortcutBadges();
    }
  } catch {}
  return aerologieShortcutStatus;
}

function renderAerologieTilePng(app) {
  if (!app || !app.tileIconSvg) return Promise.resolve(undefined);
  return new Promise(resolve => {
    try {
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(app.tileIconSvg)}`;
      const img = new Image();
      img.onload = () => {
        try {
          const size = 256;
          const r = 58;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(size - r, 0);
          ctx.quadraticCurveTo(size, 0, size, r);
          ctx.lineTo(size, size - r);
          ctx.quadraticCurveTo(size, size, size - r, size);
          ctx.lineTo(r, size);
          ctx.quadraticCurveTo(0, size, 0, size - r);
          ctx.lineTo(0, r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(undefined);
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = svgDataUrl;
    } catch {
      resolve(undefined);
    }
  });
}

async function toggleAerologieShortcut(appId, location) {
  const app = getAerologieAppById(appId);
  if (!app || !window.api?.invoke) return null;
  const st = aerologieShortcutStatus[app.id] || { startMenu: false, desktop: false };
  const currentlyEnabled = location === 'start-menu' ? Boolean(st.startMenu) : Boolean(st.desktop);
  const nextEnabled = !currentlyEnabled;
  const iconPng = nextEnabled ? await renderAerologieTilePng(app) : undefined;
  const payload = { appId: app.id, location, enabled: nextEnabled };
  if (iconPng) payload.iconPng = iconPng;

  try {
    const res = await window.api.invoke('set-aerologie-shortcut', payload);
    if (res?.ok) {
      aerologieShortcutStatus[app.id] = {
        startMenu: Boolean(res.startMenu),
        desktop: Boolean(res.desktop)
      };
      applyAerologieShortcutBadges();
      const label = app.tileLabel || app.name;
      const where = location === 'start-menu' ? 'Menu Démarrer' : 'Bureau';
      if (typeof showToast === 'function') {
        showToast(nextEnabled ? `« ${label} » ajoutée au ${where}` : `« ${label} » retirée du ${where}`);
      }
    } else if (typeof showToast === 'function') {
      showToast(res?.unsupported ? 'Raccourcis Windows uniquement' : 'Impossible de modifier le raccourci');
    }
    return res;
  } catch {
    if (typeof showToast === 'function') showToast('Impossible de modifier le raccourci');
    return null;
  }
}

async function launchAerologieWindow(appId) {
  const app = getAerologieAppById(appId);
  if (!app || !window.api?.invoke) return null;
  const iconPng = await renderAerologieTilePng(app);
  const payload = { appId: app.id };
  if (iconPng) payload.iconPng = iconPng;
  try {
    return await window.api.invoke('launch-aerologie-window', payload);
  } catch {
    if (typeof showToast === 'function') showToast('Impossible d’ouvrir la fenêtre dédiée');
    return null;
  }
}

function showAerologieAppMenu(app, anchorOrPoint) {
  const menu = document.getElementById('page-context-menu');
  const backdrop = document.getElementById('page-ctx-backdrop');
  if (!menu || !backdrop || !app) return;

  if (typeof hideContextMenu === 'function') hideContextMenu();
  if (typeof hidePageContextMenu === 'function') hidePageContextMenu();
  if (aerologieShortcutMenuKeyHandler) {
    document.removeEventListener('keydown', aerologieShortcutMenuKeyHandler, true);
    aerologieShortcutMenuKeyHandler = null;
  }

  const st = aerologieShortcutStatus[app.id] || { startMenu: false, desktop: false };
  const closeMenu = () => {
    if (aerologieShortcutMenuKeyHandler) {
      document.removeEventListener('keydown', aerologieShortcutMenuKeyHandler, true);
      aerologieShortcutMenuKeyHandler = null;
    }
    if (typeof hidePageContextMenu === 'function') hidePageContextMenu();
  };

  const icons = {
    openTab: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    standalone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>',
    startMenu: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>',
    desktop: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    check: '✓'
  };

  menu.replaceChildren();
  const addDivider = () => {
    const d = document.createElement('div');
    d.className = 'ctx-divider';
    menu.appendChild(d);
  };
  const addItem = ({ label, icon, badge = '', dataAction = '', onClick }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctx-item';
    btn.setAttribute('role', 'menuitem');
    if (dataAction) btn.dataset.aeroAction = dataAction;
    const left = document.createElement('span');
    left.className = 'ctx-item-left';
    const ico = document.createElement('span');
    ico.className = 'page-ctx-ico';
    ico.innerHTML = icon;
    const txt = document.createElement('span');
    txt.textContent = label;
    left.append(ico, txt);
    btn.appendChild(left);
    if (badge) {
      const k = document.createElement('span');
      k.className = 'ctx-shortcut';
      k.textContent = badge;
      btn.appendChild(k);
    }
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      onClick();
    });
    menu.appendChild(btn);
  };

  addItem({
    label: 'Ouvrir dans un onglet',
    icon: icons.openTab,
    dataAction: 'open-tab',
    onClick: () => openAerologieApp(app.id)
  });
  addItem({
    label: 'Ouvrir en fenêtre dédiée',
    icon: icons.standalone,
    dataAction: 'open-window',
    onClick: () => launchAerologieWindow(app.id)
  });
  addDivider();
  addItem({
    label: st.startMenu ? 'Retirer du Menu Démarrer' : 'Ajouter au Menu Démarrer',
    icon: icons.startMenu,
    badge: st.startMenu ? icons.check : '',
    dataAction: 'toggle-start-menu',
    onClick: () => toggleAerologieShortcut(app.id, 'start-menu')
  });
  addItem({
    label: st.desktop ? 'Retirer du Bureau' : 'Ajouter au Bureau',
    icon: icons.desktop,
    badge: st.desktop ? icons.check : '',
    dataAction: 'toggle-desktop',
    onClick: () => toggleAerologieShortcut(app.id, 'desktop')
  });

  backdrop.classList.add('show');
  menu.classList.add('show');
  menu.style.left = '0px';
  menu.style.top = '0px';

  let px = 120;
  let py = 120;
  if (anchorOrPoint && typeof anchorOrPoint.getBoundingClientRect === 'function') {
    const rect = anchorOrPoint.getBoundingClientRect();
    px = rect.left;
    py = rect.bottom + 6;
  } else if (anchorOrPoint && Number.isFinite(anchorOrPoint.x) && Number.isFinite(anchorOrPoint.y)) {
    px = anchorOrPoint.x;
    py = anchorOrPoint.y;
  }
  const mw = menu.offsetWidth || 248;
  const mh = menu.offsetHeight || 160;
  if (px + mw > window.innerWidth - 8) px = window.innerWidth - mw - 8;
  if (py + mh > window.innerHeight - 8) py = window.innerHeight - mh - 8;
  if (px < 8) px = 8;
  if (py < 8) py = 8;
  menu.style.left = `${Math.round(px)}px`;
  menu.style.top = `${Math.round(py)}px`;

  aerologieShortcutMenuKeyHandler = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    }
  };
  document.addEventListener('keydown', aerologieShortcutMenuKeyHandler, true);
}

function renderNtpAerologieShelf() {
  const grid = document.getElementById('ntp-aerologie-grid');
  if (!grid) return;
  grid.replaceChildren();

  for (const app of AEROLOGIE_APPS) {
    const wrap = document.createElement('div');
    wrap.className = 'aerologie-card-wrap';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'aerologie-card';
    card.dataset.appId = app.id;
    card.title = app.tileCmd || app.addressLabel;

    const iconWrap = document.createElement('span');
    iconWrap.className = 'aerologie-card-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = app.tileIconSvg || app.iconSvg;

    const titleRow = document.createElement('span');
    titleRow.className = 'aerologie-card-title-row';

    const title = document.createElement('span');
    title.className = 'aerologie-card-title';
    title.textContent = app.tileLabel || app.name;

    const pinDot = document.createElement('span');
    pinDot.className = 'aerologie-card-pin-dot';
    pinDot.setAttribute('aria-hidden', 'true');

    titleRow.append(title, pinDot);

    const cmd = document.createElement('span');
    cmd.className = 'aerologie-card-cmd';
    cmd.textContent = app.tileCmd || app.addressLabel;

    card.append(iconWrap, titleRow, cmd);
    card.addEventListener('click', () => {
      openAerologieApp(app.id);
    });
    card.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      showAerologieAppMenu(app, { x: e.clientX, y: e.clientY });
    });

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'aerologie-card-menu-btn';
    menuBtn.title = 'Options et raccourcis Windows';
    menuBtn.setAttribute('aria-label', `Options pour ${app.tileLabel || app.name}`);
    menuBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
    menuBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      showAerologieAppMenu(app, menuBtn);
    });

    wrap.append(card, menuBtn);
    grid.appendChild(wrap);
  }

  applyAerologieShortcutBadges();
  refreshAerologieShortcutStatuses();
}

// =============================================
// PER-TAB NATIVE APP SURFACES (Split View Safe)
// =============================================
const aerologieSurfaces = new Map(); // tabId -> { appId, el, cleanup }

function destroyAerologieSurface(tabId) {
  const rec = aerologieSurfaces.get(tabId);
  if (!rec) return;
  try { if (typeof rec.cleanup === 'function') rec.cleanup(); } catch {}
  rec.el?.remove();
  aerologieSurfaces.delete(tabId);
}

function syncAerologiePanes() {
  const activeSides = typeof activePanes === 'function' ? activePanes() : ['left'];
  const visibleBuiltins = new Set();

  for (const side of activeSides) {
    const panelEl = document.getElementById(`${side}-panel`);
    if (!panelEl) continue;
    const tab = state.tabs.find(t => t.id === state.activeTabId[side]) || null;
    const app = (tab && isAerologieUrl(tab.url)) ? getAerologieAppByUrl(tab.url) : null;
    if (!app || app.kind !== 'builtin') continue;

    visibleBuiltins.add(tab.id);
    let rec = aerologieSurfaces.get(tab.id);
    if (!rec || rec.appId !== app.id) {
      if (rec) destroyAerologieSurface(tab.id);
      const el = document.createElement('div');
      el.className = 'aerologie-surface';
      el.dataset.tabId = tab.id;
      el.dataset.appId = app.id;
      panelEl.appendChild(el);
      let cleanup = null;
      if (app.id === 'calculatrice') {
        cleanup = mountCalculatorSurface(el, tab);
      } else if (app.id === 'notes') {
        cleanup = mountNotesSurface(el, tab);
      } else if (app.id === 'pdf' && typeof mountPdfSurface === 'function') {
        cleanup = mountPdfSurface(el, tab);
      } else if (app.id === 'chrono' && typeof mountChronoSurface === 'function') {
        cleanup = mountChronoSurface(el, tab);
      } else if (app.id === 'images' && typeof mountImagesSurface === 'function') {
        cleanup = mountImagesSurface(el, tab);
      } else if (app.id === 'meteo' && typeof mountMeteoSurface === 'function') {
        cleanup = mountMeteoSurface(el, tab);
      }
      rec = { appId: app.id, el, cleanup };
      aerologieSurfaces.set(tab.id, rec);
    } else if (rec.el.parentElement !== panelEl) {
      panelEl.appendChild(rec.el);
    }
    rec.el.classList.remove('hidden');
    panelEl.querySelector('.panel-placeholder')?.classList.add('hidden');
  }

  for (const [tid, rec] of aerologieSurfaces.entries()) {
    if (!visibleBuiltins.has(tid)) {
      rec.el.classList.add('hidden');
    }
  }
}

// =============================================
// JAMAL SLIDING SELECTOR (port of jamal-design/assets/lentille.js)
// =============================================
function mountJamalSelector(rowEl, initialIndex, onChoose) {
  const GRAB_THRESHOLD_PX = 6;
  const lens = rowEl.querySelector('.jam-selecteur__lentille');
  const ac = new AbortController();
  const opts = { signal: ac.signal };
  const items = () => [...rowEl.querySelectorAll('.jam-selecteur__choix')];
  let target = initialIndex;
  let gesture = null;
  let grabX = null;
  let skipClick = false;

  const rects = () => items().map(el => ({ left: el.offsetLeft, width: el.offsetWidth }));

  const nearest = x => {
    let best = 0;
    let bestDist = Infinity;
    rects().forEach((r, i) => {
      const d = Math.abs(r.left + r.width / 2 - x);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return best;
  };

  const paint = () => {
    const rs = rects();
    if (!rs.length || !lens) return;
    let left, width, lit;
    if (grabX !== null) {
      lit = nearest(grabX);
      width = rs[lit].width;
      const min = rs[0].left + width / 2;
      const max = rs[rs.length - 1].left + rs[rs.length - 1].width - width / 2;
      left = Math.min(max, Math.max(min, grabX)) - width / 2;
    } else {
      lit = Math.max(0, Math.min(rs.length - 1, target));
      ({ left, width } = rs[lit]);
    }
    lens.style.translate = `${left}px 0`;
    lens.style.width = `${width}px`;
    lens.classList.toggle('is-saisie', grabX !== null);
    lens.classList.toggle('sans-transition', grabX !== null);
    items().forEach((el, i) => {
      el.classList.toggle('is-active', i === lit);
      el.setAttribute('aria-pressed', String(i === target));
    });
  };

  const stretch = () => {
    if (!lens) return;
    lens.dataset.etire = lens.dataset.etire === 'a' ? 'b' : 'a';
  };

  const synchroniser = (idx, byPointer = false) => {
    const list = items();
    if (!list.length) return;
    const clamped = Math.max(0, Math.min(list.length - 1, idx));
    if (clamped !== target && !byPointer) stretch();
    target = clamped;
    paint();
  };

  const choisir = (idx, byPointer = false) => {
    synchroniser(idx, byPointer);
    if (typeof onChoose === 'function') onChoose(target);
  };

  items().forEach((el, i) => {
    el.addEventListener('click', () => {
      if (skipClick) return;
      if (i !== target) choisir(i);
    }, opts);
  });

  rowEl.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || !ev.isPrimary) return;
    gesture = { x: ev.clientX, id: ev.pointerId, moved: false };
  }, opts);

  rowEl.addEventListener('pointermove', ev => {
    if (!gesture || gesture.id !== ev.pointerId) return;
    if (!gesture.moved && Math.abs(ev.clientX - gesture.x) < GRAB_THRESHOLD_PX) return;
    if (!gesture.moved) {
      gesture.moved = true;
      if (lens) delete lens.dataset.etire;
      try { rowEl.setPointerCapture(ev.pointerId); } catch {}
    }
    const r = rowEl.getBoundingClientRect();
    if (!r.width) return;
    grabX = (ev.clientX - r.left) * rowEl.offsetWidth / r.width;
    paint();
  }, opts);

  const finish = (ev, cancelled) => {
    const g = gesture;
    if (!g || g.id !== ev.pointerId) return;
    gesture = null;
    if (!g.moved || grabX === null) return;
    const idx = nearest(grabX);
    grabX = null;
    if (cancelled) { paint(); return; }
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 0);
    if (idx !== target) choisir(idx, true);
    else paint();
  };

  rowEl.addEventListener('pointerup', ev => finish(ev, false), opts);
  rowEl.addEventListener('pointercancel', ev => finish(ev, true), opts);
  rowEl.addEventListener('lostpointercapture', ev => {
    if (ev.target === rowEl) finish(ev, true);
  }, opts);

  const placeInstant = () => {
    if (!lens) return;
    lens.style.transition = 'none';
    paint();
    lens.getBoundingClientRect();
    lens.style.transition = '';
  };

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(placeInstant) : null;
  if (ro) ro.observe(rowEl);
  placeInstant();

  return {
    choisir,
    synchroniser,
    detruire() {
      ac.abort();
      if (ro) ro.disconnect();
    }
  };
}

// =============================================
// SCIENTIFIC & GRAPHING CALCULATOR (Jamal « verre noir »)
// =============================================
const FX_GRAPH_CURVE_COLORS_DARK = ['#7bb8ff', '#6fe3a1', '#ff9ab0', '#ffd166'];
const FX_GRAPH_CURVE_COLORS_LIGHT = ['#0a7cff', '#1a9e5c', '#e0436b', '#c98a00'];

function mountCalculatorSurface(container, tab) {
  const ANGLE_MODES = ['DEG', 'RAD', 'GRAD'];
  const calc = {
    mode: 'calc',             // 'calc' | 'graph' | 'eq'
    angleMode: 'DEG',         // 'DEG' | 'RAD' | 'GRAD' (Calc & Eq mode)
    graphAngleMode: 'RAD',    // 'RAD' default in Graph mode so sin(x) shows a readable wave
    shift: false,
    exactMode: true,          // true -> EXACT (S⇔D), false -> DÉC
    ans: 0,
    mem: 0,
    committedExact: null,
    committedDecimal: null,
    committedError: null,
    hasCommitted: false,
    history: [],              // oldest -> newest { expr, exact, decimal, value, angleMode }
    historyCursor: -1,        // -1 = editing current, 0 = newest, ...
    graphKeypadOpen: false,
    eqSubMode: 'free',        // 'free' | 'poly' | 'sys'
    eqPolyDeg: 2,             // 2 | 3
    eqSysSize: 2,             // 2 | 3
    eqMin: -100,
    eqMax: 100,
    eqResult: null,
    eqKeypadOpen: true,
    functions: [{ id: 'f1', expr: 'sin(x)' }],
    activeFnIdx: 0,
    graph: {
      centerX: 0,
      centerY: 0,
      ppu: 56,                // pixels per unit (1:1 isotropic)
      hoverX: null,
      hoverY: null,
      dragging: false,
      dragStartX: 0,
      dragStartY: 0,
      dragOriginCX: 0,
      dragOriginCY: 0
    }
  };

  container.classList.add('aerologie-calc-host');

  const shell = document.createElement('div');
  shell.className = 'fx-calc-shell';
  shell.tabIndex = 0;
  shell.setAttribute('role', 'application');
  shell.setAttribute('aria-label', 'Calculatrice scientifique Aero');

  // --- Top Bar: Jamal sliding mode selector · Angle selector · Utility pills ---
  const topBar = document.createElement('header');
  topBar.className = 'fx-topbar';

  // Left: Calcul | Graphe f(x)
  const modeSelEl = document.createElement('div');
  modeSelEl.className = 'jam-selecteur fx-mode-sel';
  modeSelEl.setAttribute('role', 'group');
  modeSelEl.setAttribute('aria-label', 'Mode de la calculatrice');
  const modeLens = document.createElement('span');
  modeLens.className = 'jam-selecteur__lentille';
  modeLens.setAttribute('aria-hidden', 'true');
  const btnCalcMode = document.createElement('button');
  btnCalcMode.type = 'button';
  btnCalcMode.className = 'jam-selecteur__choix';
  btnCalcMode.dataset.modeBtn = 'calc';
  btnCalcMode.textContent = 'Calcul';
  const btnGraphMode = document.createElement('button');
  btnGraphMode.type = 'button';
  btnGraphMode.className = 'jam-selecteur__choix';
  btnGraphMode.dataset.modeBtn = 'graph';
  btnGraphMode.textContent = 'Graphe f(x)';
  const btnEqMode = document.createElement('button');
  btnEqMode.type = 'button';
  btnEqMode.className = 'jam-selecteur__choix';
  btnEqMode.dataset.modeBtn = 'eq';
  btnEqMode.textContent = 'Équations';
  modeSelEl.append(modeLens, btnCalcMode, btnGraphMode, btnEqMode);

  // Right: DEG | RAD | GRAD + Exact/Déc + Mem pill + Clear history
  const topRight = document.createElement('div');
  topRight.className = 'fx-topbar-actions';

  const angleSelEl = document.createElement('div');
  angleSelEl.className = 'jam-selecteur fx-angle-sel';
  angleSelEl.setAttribute('role', 'group');
  angleSelEl.setAttribute('aria-label', 'Unité d’angle');
  const angleLens = document.createElement('span');
  angleLens.className = 'jam-selecteur__lentille';
  angleLens.setAttribute('aria-hidden', 'true');
  angleSelEl.appendChild(angleLens);
  for (const unit of ANGLE_MODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jam-selecteur__choix';
    b.dataset.angleBtn = unit;
    b.textContent = unit;
    angleSelEl.appendChild(b);
  }

  const btnSdQuick = document.createElement('button');
  btnSdQuick.type = 'button';
  btnSdQuick.className = 'fx-pill-btn';
  btnSdQuick.dataset.modeBtn = 'sd';
  btnSdQuick.title = 'Basculer entre écriture exacte et décimale';
  btnSdQuick.textContent = 'Exact';
  btnSdQuick.addEventListener('click', () => { toggleSD(); focusActiveInput(); });

  const btnMemBadge = document.createElement('button');
  btnMemBadge.type = 'button';
  btnMemBadge.className = 'fx-pill-btn fx-mem-pill hidden';
  btnMemBadge.title = 'Insérer la mémoire M';
  btnMemBadge.textContent = 'M';
  btnMemBadge.addEventListener('click', () => { insertToken('M'); focusActiveInput(); });

  const btnClearHist = document.createElement('button');
  btnClearHist.type = 'button';
  btnClearHist.className = 'fx-pill-btn fx-clear-hist hidden';
  btnClearHist.textContent = 'Effacer';
  btnClearHist.title = 'Effacer l’historique des calculs';
  btnClearHist.addEventListener('click', () => {
    calc.history = [];
    calc.historyCursor = -1;
    calc.hasCommitted = false;
    calc.committedExact = null;
    calc.committedDecimal = null;
    calc.committedError = null;
    syncUI();
    focusActiveInput();
  });

  topRight.append(angleSelEl, btnSdQuick, btnMemBadge, btnClearHist);
  topBar.append(modeSelEl, topRight);
  shell.appendChild(topBar);

  // --- Main Content Region (Calc Display OR Full-Viewport Graph) ---
  const stage = document.createElement('div');
  stage.className = 'fx-stage';

  // Fixed-height expanding Display (never jumps when history grows!)
  const display = document.createElement('div');
  display.className = 'fx-display';

  const tapeEl = document.createElement('div');
  tapeEl.className = 'fx-lcd-tape';
  tapeEl.setAttribute('aria-label', 'Historique des calculs');

  const inputZone = document.createElement('div');
  inputZone.className = 'fx-input-zone';

  const resultLine = document.createElement('button');
  resultLine.type = 'button';
  resultLine.className = 'fx-lcd-result';
  resultLine.title = 'Cliquer pour insérer ou copier le résultat';
  resultLine.textContent = '';
  resultLine.addEventListener('click', () => {
    const raw = (resultLine.dataset.rawValue || resultLine.textContent || '').replace(/^=\s*/, '');
    if (!raw || calc.committedError) return;
    if (exprInput.value === '') {
      insertToken(raw);
    } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(raw).catch(() => {});
    }
    focusActiveInput();
  });

  // --- Safe DOM vertical fraction & superscript renderer (preserves exact .textContent like "1/2") ---
  const SUP_TO_ASCII_MAP = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁻': '-', '⁺': '+', 'ˣ': 'x', 'ⁿ': 'n', '⁽': '(', '⁾': ')'
  };
  const ASCII_TO_SUP_MAP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '-': '⁻', '−': '⁻', '+': '⁺', 'x': 'ˣ', 'n': 'ⁿ', '(': '⁽', ')': '⁾'
  };
  const SUP_RUN_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣⁿ⁽⁾]+/g;
  const ATOM_CHAR_RE = /[0-9a-zA-Z.,πe√∛⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣⁿ]/;

  function toSuperscriptRun(str) {
    let out = '';
    for (const ch of String(str || '')) {
      const m = ASCII_TO_SUP_MAP[ch];
      if (!m) return null;
      out += m;
    }
    return out || null;
  }

  function fromSuperscriptRun(str) {
    let out = '';
    for (const ch of String(str || '')) {
      out += SUP_TO_ASCII_MAP[ch] || ch;
    }
    return out;
  }

  function stripOuterParens(str) {
    let s = str.trim();
    while (s.length >= 2 && s[0] === '(' && s[s.length - 1] === ')') {
      let depth = 0;
      let wrapsAll = true;
      for (let i = 0; i < s.length - 1; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth === 0) { wrapsAll = false; break; }
      }
      if (!wrapsAll) break;
      s = s.slice(1, -1).trim();
    }
    return s;
  }

  function findNumStart(text, slashIdx) {
    let i = slashIdx - 1;
    while (i >= 0 && text[i] === ' ') i--;
    if (i < 0) return -1;
    if (text[i] === ')') {
      let depth = 0;
      for (let j = i; j >= 0; j--) {
        if (text[j] === ')') depth++;
        else if (text[j] === '(') {
          depth--;
          if (depth === 0) {
            let k = j - 1;
            while (k >= 0 && /[a-zA-Z√∛]/.test(text[k])) k--;
            return k + 1;
          }
        }
      }
      return -1;
    }
    let j = i;
    while (j >= 0 && ATOM_CHAR_RE.test(text[j])) j--;
    return j + 1 <= i ? j + 1 : -1;
  }

  function findDenEnd(text, slashIdx) {
    let i = slashIdx + 1;
    while (i < text.length && text[i] === ' ') i++;
    if (i >= text.length) return -1;
    if (text[i] === '(') {
      let depth = 0;
      for (let j = i; j < text.length; j++) {
        if (text[j] === '(') depth++;
        else if (text[j] === ')') {
          depth--;
          if (depth === 0) return j + 1;
        }
      }
      return -1;
    }
    let j = i;
    while (j < text.length && ATOM_CHAR_RE.test(text[j])) j++;
    if (j <= i) return -1;
    // Keep trailing imaginary unit `i` outside denominator (e.g. √3/2i -> (√3/2)i)
    if (j - i > 1 && text[j - 1] === 'i' && /[0-9πe⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(text[j - 2])) {
      j--;
    }
    return j;
  }

  function appendWithPowers(frag, segment) {
    const s = String(segment || '');
    if (!s.includes('^')) {
      frag.appendChild(document.createTextNode(s));
      return;
    }
    let i = 0;
    let buf = '';
    const flush = () => {
      if (buf) {
        frag.appendChild(document.createTextNode(buf));
        buf = '';
      }
    };
    while (i < s.length) {
      if (s[i] === '^') {
        const next = s[i + 1];
        if (next === '(') {
          let depth = 0;
          let closeIdx = -1;
          for (let j = i + 1; j < s.length; j++) {
            if (s[j] === '(') depth++;
            else if (s[j] === ')') {
              depth--;
              if (depth === 0) { closeIdx = j; break; }
            }
          }
          if (closeIdx > i + 1) {
            flush();
            const sup = document.createElement('sup');
            sup.className = 'fx-sup';
            sup.appendChild(buildMathFragment(s.slice(i + 2, closeIdx)));
            frag.appendChild(sup);
            i = closeIdx + 1;
            continue;
          }
        } else if (next && /[0-9a-zA-Zπ−-]/.test(next)) {
          let j = i + 1;
          if (s[j] === '-' || s[j] === '−') j++;
          while (j < s.length && /[0-9a-zA-Zπ]/.test(s[j])) j++;
          if (j > i + 1) {
            flush();
            const sup = document.createElement('sup');
            sup.className = 'fx-sup';
            sup.appendChild(document.createTextNode(s.slice(i + 1, j)));
            frag.appendChild(sup);
            i = j;
            continue;
          }
        }
      }
      buf += s[i++];
    }
    flush();
  }

  function buildMathFragment(rawText) {
    const frag = document.createDocumentFragment();
    const s = String(rawText ?? '');
    if (!s.includes('/')) {
      appendWithPowers(frag, s);
      return frag;
    }

    let cursor = 0;
    let pos = 0;
    while (pos < s.length) {
      const slash = s.indexOf('/', pos);
      if (slash === -1) break;
      const numStart = findNumStart(s, slash);
      const denEnd = findDenEnd(s, slash);
      if (numStart >= cursor && numStart < slash && denEnd > slash + 1) {
        if (numStart > cursor) {
          appendWithPowers(frag, s.slice(cursor, numStart));
        }
        const numRaw = s.slice(numStart, slash).trim();
        const denRaw = s.slice(slash + 1, denEnd).trim();
        const fracEl = document.createElement('span');
        fracEl.className = 'fx-frac';

        const numEl = document.createElement('span');
        numEl.className = 'fx-frac-num';
        numEl.appendChild(buildMathFragment(stripOuterParens(numRaw)));

        const barEl = document.createElement('span');
        barEl.className = 'fx-frac-bar';
        barEl.textContent = '/';

        const denEl = document.createElement('span');
        denEl.className = 'fx-frac-den';
        denEl.appendChild(buildMathFragment(stripOuterParens(denRaw)));

        fracEl.append(numEl, barEl, denEl);
        frag.appendChild(fracEl);
        cursor = denEnd;
        pos = denEnd;
      } else {
        pos = slash + 1;
      }
    }
    if (cursor < s.length) {
      appendWithPowers(frag, s.slice(cursor));
    }
    return frag;
  }

  function renderMathInto(el, rawText) {
    if (!el) return;
    el.replaceChildren(buildMathFragment(rawText));
  }

  function wrapFracOperand(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (s.startsWith('(') && s.endsWith(')')) {
      let depth = 0;
      let wrapsAll = true;
      for (let i = 0; i < s.length - 1; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth === 0) { wrapsAll = false; break; }
      }
      if (wrapsAll) return s;
    }
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && i > 0 && /[+−\-*/^]/.test(ch)) {
        return `(${s})`;
      }
    }
    return s;
  }

  // --- True Inline Natural Math Editor (inline superscripts & stacked fractions, zero popups, zero '^') ---
  function createNaturalMathField({
    className = '',
    placeholder = '',
    ariaLabel = '',
    align = 'right',
    allowEquals = false,
    onChange = null,
    onEnter = null,
    onEscape = null,
    onHistoryUp = null,
    onHistoryDown = null
  }) {
    const el = document.createElement('div');
    el.className = `${className} fx-math-field${align === 'left' ? ' is-left' : ' is-right'}`.trim();
    el.tabIndex = 0;
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-label', ariaLabel);
    el.setAttribute('aria-multiline', 'false');

    const lineEl = document.createElement('span');
    lineEl.className = 'fx-math-line';
    el.appendChild(lineEl);

    let root = [];
    let cursor = { list: root, index: 0 };
    let isFocused = false;

    function isNode(item) {
      return item && typeof item === 'object';
    }

    function findParent(list, target) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!isNode(item)) continue;
        if (item.type === 'frac') {
          if (item.num === target) return { list, index: i, slotKey: 'num', node: item };
          if (item.den === target) return { list, index: i, slotKey: 'den', node: item };
          const r1 = findParent(item.num, target);
          if (r1) return r1;
          const r2 = findParent(item.den, target);
          if (r2) return r2;
        } else if (item.type === 'pow') {
          if (item.exp === target) return { list, index: i, slotKey: 'exp', node: item };
          const r = findParent(item.exp, target);
          if (r) return r;
        }
      }
      return null;
    }

    function serializeNodes(list) {
      let out = '';
      for (const item of list) {
        if (typeof item === 'string') {
          out += item;
        } else if (item.type === 'frac') {
          const nRaw = serializeNodes(item.num);
          const dRaw = serializeNodes(item.den);
          out += `${nRaw ? wrapFracOperand(nRaw) : ''}/${dRaw ? wrapFracOperand(dRaw) : ''}`;
        } else if (item.type === 'pow') {
          const eRaw = serializeNodes(item.exp);
          if (!eRaw) out += '^';
          else if (eRaw.length === 1 && /^[0-9a-zA-Zπ]$/.test(eRaw)) out += `^${eRaw}`;
          else out += `^(${eRaw})`;
        }
      }
      return out;
    }

    function stripOuterParenNodes(nodes) {
      let list = nodes.slice();
      while (list.length >= 2 && list[0] === '(' && list[list.length - 1] === ')') {
        let depth = 0;
        let wrapsAll = true;
        for (let i = 0; i < list.length - 1; i++) {
          if (list[i] === '(') depth++;
          else if (list[i] === ')') depth--;
          if (depth === 0) { wrapsAll = false; break; }
        }
        if (!wrapsAll) break;
        list = list.slice(1, -1);
      }
      return list;
    }

    function extractPrecedingAtom(list, idx) {
      let start = idx;
      const isStopOp = ch => typeof ch === 'string' && /^[+\-−*×÷=,()]$/.test(ch);
      while (start > 0) {
        const prev = list[start - 1];
        if (isNode(prev)) {
          start--;
          continue;
        }
        if (prev === ')') {
          let depth = 0;
          let matched = -1;
          for (let j = start - 1; j >= 0; j--) {
            if (list[j] === ')') depth++;
            else if (list[j] === '(') {
              depth--;
              if (depth === 0) { matched = j; break; }
            }
          }
          if (matched === -1) break;
          start = matched;
          while (start > 0 && typeof list[start - 1] === 'string' && /[a-zA-Z√∛]/.test(list[start - 1])) {
            start--;
          }
          continue;
        }
        if (isStopOp(prev) || prev === ' ') break;
        start--;
      }
      if (start >= idx) return [];
      const raw = list.splice(start, idx - start);
      return stripOuterParenNodes(raw);
    }

    function parseToNodes(str) {
      const s = String(str || '');
      const out = [];
      let i = 0;
      while (i < s.length) {
        const ch = s[i];
        // Unicode superscript runs (e.g. x² -> x + pow([2]))
        if (SUP_TO_ASCII_MAP[ch]) {
          let run = '';
          while (i < s.length && SUP_TO_ASCII_MAP[s[i]]) run += SUP_TO_ASCII_MAP[s[i++]];
          out.push({ type: 'pow', exp: parseToNodes(run) });
          continue;
        }
        if (ch === '^') {
          i++;
          if (s[i] === '(') {
            let depth = 0;
            let closeIdx = -1;
            for (let j = i; j < s.length; j++) {
              if (s[j] === '(') depth++;
              else if (s[j] === ')') {
                depth--;
                if (depth === 0) { closeIdx = j; break; }
              }
            }
            if (closeIdx > i) {
              out.push({ type: 'pow', exp: parseToNodes(s.slice(i + 1, closeIdx)) });
              i = closeIdx + 1;
              continue;
            }
          }
          let expStr = '';
          if (i < s.length && (s[i] === '-' || s[i] === '−')) expStr += s[i++];
          while (i < s.length && /[0-9a-zA-Zπ]/.test(s[i])) expStr += s[i++];
          out.push({ type: 'pow', exp: parseToNodes(expStr) });
          continue;
        }
        if (ch === '/') {
          const num = extractPrecedingAtom(out, out.length);
          i++;
          let den = [];
          if (s[i] === '(') {
            let depth = 0;
            let closeIdx = -1;
            for (let j = i; j < s.length; j++) {
              if (s[j] === '(') depth++;
              else if (s[j] === ')') {
                depth--;
                if (depth === 0) { closeIdx = j; break; }
              }
            }
            if (closeIdx > i) {
              den = parseToNodes(s.slice(i + 1, closeIdx));
              i = closeIdx + 1;
            }
          } else {
            let denStr = '';
            while (i < s.length && ATOM_CHAR_RE.test(s[i])) denStr += s[i++];
            den = parseToNodes(denStr);
          }
          out.push({ type: 'frac', num, den });
          continue;
        }
        out.push(ch);
        i++;
      }
      return out;
    }

    function createCaret() {
      const c = document.createElement('span');
      c.className = 'fx-m-caret';
      c.setAttribute('aria-hidden', 'true');
      return c;
    }

    function renderSlot(list, extraClass) {
      const slot = document.createElement('span');
      const active = isFocused && cursor.list === list;
      slot.className = `fx-m-slot ${extraClass}${list.length === 0 ? ' is-empty' : ''}${active ? ' is-active' : ''}`.trim();
      slot.addEventListener('pointerdown', ev => {
        ev.stopPropagation();
        if (ev.target === slot) {
          cursor = { list, index: list.length };
          el.focus({ preventScroll: true });
          render();
        }
      });
      renderNodesInto(slot, list);
      return slot;
    }

    function renderNodesInto(container, list) {
      for (let i = 0; i < list.length; i++) {
        if (isFocused && cursor.list === list && cursor.index === i) {
          container.appendChild(createCaret());
        }
        const item = list[i];
        if (typeof item === 'string') {
          const chEl = document.createElement('span');
          chEl.className = 'fx-m-ch';
          chEl.textContent = item;
          chEl.addEventListener('pointerdown', ev => {
            ev.stopPropagation();
            const r = chEl.getBoundingClientRect();
            const after = ev.clientX >= r.left + r.width / 2;
            cursor = { list, index: after ? i + 1 : i };
            el.focus({ preventScroll: true });
            render();
          });
          container.appendChild(chEl);
        } else if (item.type === 'frac') {
          const fracEl = document.createElement('span');
          fracEl.className = 'fx-m-frac';
          const numSlot = renderSlot(item.num, 'fx-m-num');
          const barEl = document.createElement('span');
          barEl.className = 'fx-m-fbar';
          barEl.setAttribute('aria-hidden', 'true');
          const denSlot = renderSlot(item.den, 'fx-m-den');
          fracEl.append(numSlot, barEl, denSlot);
          fracEl.addEventListener('pointerdown', ev => {
            if (ev.target === fracEl || ev.target === barEl) {
              ev.stopPropagation();
              const r = fracEl.getBoundingClientRect();
              cursor = { list, index: ev.clientX >= r.left + r.width / 2 ? i + 1 : i };
              el.focus({ preventScroll: true });
              render();
            }
          });
          container.appendChild(fracEl);
        } else if (item.type === 'pow') {
          const powEl = document.createElement('sup');
          powEl.className = 'fx-m-pow';
          const expSlot = renderSlot(item.exp, 'fx-m-exp');
          powEl.appendChild(expSlot);
          container.appendChild(powEl);
        }
      }
      if (isFocused && cursor.list === list && cursor.index === list.length) {
        container.appendChild(createCaret());
      }
    }

    function render() {
      lineEl.replaceChildren();
      if (root.length === 0) {
        el.classList.add('is-empty');
        if (isFocused) lineEl.appendChild(createCaret());
        if (placeholder) {
          const ph = document.createElement('span');
          ph.className = 'fx-m-placeholder';
          ph.textContent = placeholder;
          lineEl.appendChild(ph);
        }
      } else {
        el.classList.remove('is-empty');
        renderNodesInto(lineEl, root);
      }
      const caret = lineEl.querySelector('.fx-m-caret');
      if (caret && typeof caret.scrollIntoView === 'function') {
        try { caret.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {}
      }
    }

    function notifyChange() {
      render();
      if (typeof onChange === 'function') onChange(getValue());
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function getValue() {
      return serializeNodes(root);
    }

    function setValue(str) {
      root = parseToNodes(str);
      cursor = { list: root, index: root.length };
      render();
    }

    function insertPower(presetChars = null, exitAfter = false) {
      const node = { type: 'pow', exp: presetChars ? [...presetChars] : [] };
      cursor.list.splice(cursor.index, 0, node);
      if (exitAfter) {
        cursor = { list: cursor.list, index: cursor.index + 1 };
      } else {
        cursor = { list: node.exp, index: node.exp.length };
      }
      notifyChange();
    }

    function insertFraction() {
      const prevIdx = cursor.index;
      const num = extractPrecedingAtom(cursor.list, prevIdx);
      const insertAt = prevIdx - num.length;
      const node = { type: 'frac', num, den: [] };
      cursor.list.splice(insertAt, 0, node);
      if (num.length > 0) cursor = { list: node.den, index: 0 };
      else cursor = { list: node.num, index: 0 };
      notifyChange();
    }

    function insertText(str) {
      const s = String(str ?? '');
      if (!s) return;
      if (s === '^') { insertPower(); return; }
      if (s === '/') { insertFraction(); return; }
      if (s === '²') { insertPower(['2'], true); return; }
      if (s === '³') { insertPower(['3'], true); return; }
      if (s.includes('^') || s.includes('/') || /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣⁿ⁽⁾]/.test(s)) {
        const parsed = parseToNodes(s);
        if (parsed.length) {
          cursor.list.splice(cursor.index, 0, ...parsed);
          cursor.index += parsed.length;
          notifyChange();
        }
        return;
      }
      for (const ch of s) {
        cursor.list.splice(cursor.index, 0, ch);
        cursor.index++;
      }
      notifyChange();
    }

    function moveLeft() {
      if (cursor.index > 0) {
        const prev = cursor.list[cursor.index - 1];
        if (isNode(prev)) {
          if (prev.type === 'frac') cursor = { list: prev.den, index: prev.den.length };
          else if (prev.type === 'pow') cursor = { list: prev.exp, index: prev.exp.length };
        } else {
          cursor.index--;
        }
        render();
        return true;
      }
      const parent = findParent(root, cursor.list);
      if (!parent) return false;
      if (parent.slotKey === 'den') {
        cursor = { list: parent.node.num, index: parent.node.num.length };
      } else {
        cursor = { list: parent.list, index: parent.index };
      }
      render();
      return true;
    }

    function moveRight() {
      if (cursor.index < cursor.list.length) {
        const next = cursor.list[cursor.index];
        if (isNode(next)) {
          if (next.type === 'frac') cursor = { list: next.num, index: 0 };
          else if (next.type === 'pow') cursor = { list: next.exp, index: 0 };
        } else {
          cursor.index++;
        }
        render();
        return true;
      }
      const parent = findParent(root, cursor.list);
      if (!parent) return false;
      if (parent.slotKey === 'num') {
        cursor = { list: parent.node.den, index: 0 };
      } else {
        cursor = { list: parent.list, index: parent.index + 1 };
      }
      render();
      return true;
    }

    function moveUp() {
      const parent = findParent(root, cursor.list);
      if (parent && parent.slotKey === 'den') {
        cursor = { list: parent.node.num, index: parent.node.num.length };
        render();
        return true;
      }
      return false;
    }

    function moveDown() {
      const parent = findParent(root, cursor.list);
      if (parent && parent.slotKey === 'num') {
        cursor = { list: parent.node.den, index: parent.node.den.length };
        render();
        return true;
      }
      if (parent && parent.slotKey === 'exp') {
        cursor = { list: parent.list, index: parent.index + 1 };
        render();
        return true;
      }
      return false;
    }

    function backspace() {
      if (cursor.index > 0) {
        const prev = cursor.list[cursor.index - 1];
        if (isNode(prev)) {
          if (prev.type === 'pow') {
            if (prev.exp.length === 0) {
              cursor.list.splice(cursor.index - 1, 1);
              cursor.index--;
              notifyChange();
            } else {
              cursor = { list: prev.exp, index: prev.exp.length - 1 };
              prev.exp.pop();
              notifyChange();
            }
          } else if (prev.type === 'frac') {
            if (prev.num.length === 0 && prev.den.length === 0) {
              cursor.list.splice(cursor.index - 1, 1);
              cursor.index--;
              notifyChange();
            } else {
              cursor = { list: prev.den, index: prev.den.length };
              render();
            }
          }
          return;
        }
        cursor.list.splice(cursor.index - 1, 1);
        cursor.index--;
        notifyChange();
        return;
      }
      const parent = findParent(root, cursor.list);
      if (!parent) return;
      if (parent.slotKey === 'pow' || parent.slotKey === 'exp') {
        const kept = parent.node.exp.slice();
        parent.list.splice(parent.index, 1, ...kept);
        cursor = { list: parent.list, index: parent.index };
        notifyChange();
      } else if (parent.slotKey === 'den') {
        if (parent.node.den.length === 0) {
          const kept = parent.node.num.slice();
          parent.list.splice(parent.index, 1, ...kept);
          cursor = { list: parent.list, index: parent.index + kept.length };
          notifyChange();
        } else {
          cursor = { list: parent.node.num, index: parent.node.num.length };
          render();
        }
      } else if (parent.slotKey === 'num') {
        if (parent.node.num.length === 0 && parent.node.den.length === 0) {
          parent.list.splice(parent.index, 1);
          cursor = { list: parent.list, index: parent.index };
          notifyChange();
        } else {
          cursor = { list: parent.list, index: parent.index };
          render();
        }
      }
    }

    function deleteForward() {
      if (cursor.index < cursor.list.length) {
        cursor.list.splice(cursor.index, 1);
        notifyChange();
      }
    }

    function clear() {
      root = [];
      cursor = { list: root, index: 0 };
      notifyChange();
    }

    el.addEventListener('focus', () => {
      isFocused = true;
      el.classList.add('is-focused');
      render();
    });
    el.addEventListener('blur', () => {
      isFocused = false;
      el.classList.remove('is-focused');
      render();
    });
    el.addEventListener('pointerdown', ev => {
      if (ev.target === el || ev.target === lineEl) {
        ev.preventDefault();
        cursor = { list: root, index: root.length };
        el.focus({ preventScroll: true });
        render();
      }
    });
    el.addEventListener('paste', ev => {
      ev.preventDefault();
      const txt = ev.clipboardData?.getData('text/plain') || '';
      if (txt) insertText(txt.replace(/\s+/g, allowEquals ? ' ' : ''));
    });
    el.addEventListener('keydown', ev => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c') {
        const val = getValue();
        if (val && navigator.clipboard?.writeText) navigator.clipboard.writeText(val).catch(() => {});
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v') {
        return; // handled by paste event
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      if (ev.key === 'ArrowLeft') { ev.preventDefault(); moveLeft(); return; }
      if (ev.key === 'ArrowRight') { ev.preventDefault(); moveRight(); return; }
      if (ev.key === 'ArrowUp') {
        if (moveUp()) { ev.preventDefault(); return; }
        if (typeof onHistoryUp === 'function') { ev.preventDefault(); onHistoryUp(); return; }
        return;
      }
      if (ev.key === 'ArrowDown') {
        if (moveDown()) { ev.preventDefault(); return; }
        if (typeof onHistoryDown === 'function') { ev.preventDefault(); onHistoryDown(); return; }
        return;
      }
      if (ev.key === 'Tab') {
        const parent = findParent(root, cursor.list);
        if (parent) {
          ev.preventDefault();
          if (parent.slotKey === 'num' && !ev.shiftKey) cursor = { list: parent.node.den, index: 0 };
          else if (parent.slotKey === 'den' && ev.shiftKey) cursor = { list: parent.node.num, index: 0 };
          else cursor = { list: parent.list, index: parent.index + 1 };
          render();
        }
        return;
      }
      if (ev.key === ' ') {
        const parent = findParent(root, cursor.list);
        if (parent && parent.slotKey === 'exp') {
          ev.preventDefault();
          cursor = { list: parent.list, index: parent.index + 1 };
          render();
          return;
        }
        if (allowEquals) {
          ev.preventDefault();
          insertText(' ');
        }
        return;
      }
      if (ev.key === 'Home') {
        ev.preventDefault();
        cursor = { list: cursor.list, index: 0 };
        render();
        return;
      }
      if (ev.key === 'End') {
        ev.preventDefault();
        cursor = { list: cursor.list, index: cursor.list.length };
        render();
        return;
      }
      if (ev.key === 'Backspace') { ev.preventDefault(); backspace(); return; }
      if (ev.key === 'Delete') { ev.preventDefault(); deleteForward(); return; }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        if (typeof onEnter === 'function') onEnter();
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (typeof onEscape === 'function') onEscape();
        return;
      }
      if (ev.key === '=') {
        ev.preventDefault();
        if (allowEquals) insertText('=');
        else if (typeof onEnter === 'function') onEnter();
        return;
      }
      if (ev.key === '^') { ev.preventDefault(); insertPower(); return; }
      if (ev.key === '/') { ev.preventDefault(); insertFraction(); return; }
      if (ev.key === '*') { ev.preventDefault(); insertText('×'); return; }
      if (/^[0-9a-zA-Z.,()+\-−×÷!,%π√∛⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣⁿ]$/.test(ev.key)) {
        ev.preventDefault();
        insertText(ev.key);
      }
    });

    const api = {
      getValue,
      setValue,
      insertText,
      insertPower,
      insertFraction,
      moveLeft,
      moveRight,
      moveUp,
      moveDown,
      backspace,
      deleteForward,
      clear,
      isEmpty: () => root.length === 0
    };
    el._mathField = api;
    Object.defineProperty(el, 'value', {
      configurable: true,
      get: () => getValue(),
      set: v => setValue(v)
    });
    el.setSelectionRange = (_s, e) => {
      if (e === 0) cursor = { list: root, index: 0 };
      else cursor = { list: root, index: root.length };
      render();
    };
    render();
    return el;
  }

  const exprInput = createNaturalMathField({
    className: 'fx-expr-input',
    placeholder: 'Saisissez un calcul…',
    ariaLabel: 'Expression mathématique',
    align: 'right',
    onChange: () => {
      calc.committedError = null;
      calc.historyCursor = -1;
      updateLiveResult();
    },
    onEnter: () => evaluateNow(),
    onEscape: () => clearAll(),
    onHistoryUp: () => recallHistory(1),
    onHistoryDown: () => recallHistory(-1)
  });

  inputZone.append(exprInput, resultLine);
  display.append(tapeEl, inputZone);

  // Clicking empty display area focuses the real expression editor
  display.addEventListener('pointerdown', ev => {
    if (ev.target === display || ev.target === tapeEl || ev.target === inputZone) {
      requestAnimationFrame(() => exprInput.focus());
    }
  });

  // Full-Viewport Interactive Graph View
  const graphView = document.createElement('div');
  graphView.className = 'fx-lcd-graph hidden';

  const graphDock = document.createElement('div');
  graphDock.className = 'fx-graph-dock';
  const graphFnList = document.createElement('div');
  graphFnList.className = 'fx-graph-fns';
  const btnAddFn = document.createElement('button');
  btnAddFn.type = 'button';
  btnAddFn.className = 'fx-graph-add';
  btnAddFn.title = 'Ajouter une fonction (max 4)';
  btnAddFn.setAttribute('aria-label', 'Ajouter une fonction');
  btnAddFn.textContent = '+';
  btnAddFn.addEventListener('click', () => {
    if (calc.functions.length >= 4) return;
    const nextIdx = calc.functions.length + 1;
    calc.functions.push({ id: `f${Date.now()}`, expr: '' });
    calc.activeFnIdx = calc.functions.length - 1;
    renderGraphDock();
    const inputs = graphFnList.querySelectorAll('.fx-graph-input');
    inputs[inputs.length - 1]?.focus();
    drawGraph();
  });
  graphDock.append(graphFnList, btnAddFn);

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'fx-graph-canvas-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'fx-graph-canvas';
  canvas.setAttribute('aria-label', 'Repère graphique interactif');

  const traceEl = document.createElement('div');
  traceEl.className = 'fx-graph-trace';
  traceEl.textContent = 'Molette : zoomer · Glisser : déplacer · Double-clic : recentrer';

  const graphCtrls = document.createElement('div');
  graphCtrls.className = 'fx-graph-controls';
  const mkGraphCtrl = (lbl, title, fn, cls = 'fx-graph-zoom') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.textContent = lbl;
    b.addEventListener('click', fn);
    return b;
  };
  const zIn = mkGraphCtrl('+', 'Zoom avant', () => zoomAtCenter(1.3));
  const zOut = mkGraphCtrl('−', 'Zoom arrière', () => zoomAtCenter(1 / 1.3));
  const zReset = mkGraphCtrl('⌂', 'Recentrer le repère', resetGraphView);
  const btnToggleGPad = mkGraphCtrl('Clavier', 'Afficher ou masquer le clavier', () => {
    calc.graphKeypadOpen = !calc.graphKeypadOpen;
    syncUI();
    scheduleGraphDraw();
  }, 'fx-graph-pad-btn');
  graphCtrls.append(btnToggleGPad, zOut, zIn, zReset);

  canvasWrap.append(canvas, graphDock, traceEl, graphCtrls);
  graphView.appendChild(canvasWrap);

  // --- Equation Solver View ---
  const eqView = document.createElement('div');
  eqView.className = 'fx-eq-view hidden';

  let eqLastFocusedInput = null;
  eqView.addEventListener('focusin', ev => {
    if (ev.target && ev.target.tagName === 'INPUT') {
      eqLastFocusedInput = ev.target;
    }
  });

  // Sub-mode bar: f(x) = g(x) | Polynôme | Système  +  Degree/Size & Clavier toggle
  const eqHead = document.createElement('div');
  eqHead.className = 'fx-eq-head';

  const eqSubSelEl = document.createElement('div');
  eqSubSelEl.className = 'jam-selecteur fx-eq-subsel';
  eqSubSelEl.setAttribute('role', 'group');
  eqSubSelEl.setAttribute('aria-label', 'Type d’équation');
  const eqSubLens = document.createElement('span');
  eqSubLens.className = 'jam-selecteur__lentille';
  eqSubLens.setAttribute('aria-hidden', 'true');
  eqSubSelEl.appendChild(eqSubLens);
  const EQ_SUBMODES = [
    { id: 'free', label: 'f(x) = g(x)' },
    { id: 'poly', label: 'Polynôme' },
    { id: 'sys', label: 'Système' }
  ];
  for (const sm of EQ_SUBMODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jam-selecteur__choix';
    b.dataset.eqSubBtn = sm.id;
    b.textContent = sm.label;
    eqSubSelEl.appendChild(b);
  }

  const eqHeadRight = document.createElement('div');
  eqHeadRight.className = 'fx-eq-head-right';

  const eqDegGroup = document.createElement('div');
  eqDegGroup.className = 'fx-eq-seg hidden';
  const btnDeg2 = document.createElement('button');
  btnDeg2.type = 'button';
  btnDeg2.className = 'fx-pill-btn fx-eq-seg-btn';
  btnDeg2.dataset.eqDeg = '2';
  btnDeg2.textContent = 'Degré 2';
  const btnDeg3 = document.createElement('button');
  btnDeg3.type = 'button';
  btnDeg3.className = 'fx-pill-btn fx-eq-seg-btn';
  btnDeg3.dataset.eqDeg = '3';
  btnDeg3.textContent = 'Degré 3';
  eqDegGroup.append(btnDeg2, btnDeg3);

  const eqSysGroup = document.createElement('div');
  eqSysGroup.className = 'fx-eq-seg hidden';
  const btnSys2 = document.createElement('button');
  btnSys2.type = 'button';
  btnSys2.className = 'fx-pill-btn fx-eq-seg-btn';
  btnSys2.dataset.eqSys = '2';
  btnSys2.textContent = '2×2';
  const btnSys3 = document.createElement('button');
  btnSys3.type = 'button';
  btnSys3.className = 'fx-pill-btn fx-eq-seg-btn';
  btnSys3.dataset.eqSys = '3';
  btnSys3.textContent = '3×3';
  eqSysGroup.append(btnSys2, btnSys3);

  const btnToggleEqPad = document.createElement('button');
  btnToggleEqPad.type = 'button';
  btnToggleEqPad.className = 'fx-pill-btn';
  btnToggleEqPad.textContent = 'Clavier';
  btnToggleEqPad.title = 'Afficher ou masquer le clavier';
  btnToggleEqPad.addEventListener('click', () => {
    calc.eqKeypadOpen = !calc.eqKeypadOpen;
    syncUI();
  });

  eqHeadRight.append(eqDegGroup, eqSysGroup, btnToggleEqPad);
  eqHead.append(eqSubSelEl, eqHeadRight);

  // Free equation pane
  const eqFreePane = document.createElement('div');
  eqFreePane.className = 'fx-eq-pane fx-eq-free';

  const eqFreeRow = document.createElement('div');
  eqFreeRow.className = 'fx-eq-free-row';

  const eqFreeInput = createNaturalMathField({
    className: 'fx-eq-input',
    placeholder: 'Ex. x² − 5x + 6 = 0',
    ariaLabel: 'Équation en x',
    align: 'left',
    allowEquals: true,
    onChange: () => {},
    onEnter: () => solveActiveEquation(),
    onEscape: () => clearAll()
  });
  eqFreeInput.addEventListener('focus', () => { eqLastFocusedInput = eqFreeInput; });

  const btnEqInsertEq = document.createElement('button');
  btnEqInsertEq.type = 'button';
  btnEqInsertEq.className = 'fx-eq-sym-btn';
  btnEqInsertEq.textContent = '=';
  btnEqInsertEq.title = 'Insérer le signe égal';
  btnEqInsertEq.addEventListener('click', () => {
    eqLastFocusedInput = eqFreeInput;
    insertToken('=');
  });

  eqFreeRow.append(eqFreeInput, btnEqInsertEq);

  const eqFreeFooter = document.createElement('div');
  eqFreeFooter.className = 'fx-eq-footer-row';

  const eqRangeWrap = document.createElement('div');
  eqRangeWrap.className = 'fx-eq-range';
  const eqRangeLbl = document.createElement('span');
  eqRangeLbl.className = 'fx-eq-range-lbl';
  eqRangeLbl.textContent = 'Intervalle';
  const eqMinInput = document.createElement('input');
  eqMinInput.type = 'text';
  eqMinInput.className = 'fx-eq-range-input';
  eqMinInput.value = String(calc.eqMin);
  eqMinInput.setAttribute('aria-label', 'Borne minimale');
  const eqRangeSep = document.createElement('span');
  eqRangeSep.className = 'fx-eq-range-sep';
  eqRangeSep.textContent = ';';
  const eqMaxInput = document.createElement('input');
  eqMaxInput.type = 'text';
  eqMaxInput.className = 'fx-eq-range-input';
  eqMaxInput.value = String(calc.eqMax);
  eqMaxInput.setAttribute('aria-label', 'Borne maximale');
  eqRangeWrap.append(eqRangeLbl, eqMinInput, eqRangeSep, eqMaxInput);

  const eqFreeActions = document.createElement('div');
  eqFreeActions.className = 'fx-eq-actions';
  const btnEqPlotFree = document.createElement('button');
  btnEqPlotFree.type = 'button';
  btnEqPlotFree.className = 'fx-pill-btn fx-eq-plot-btn';
  btnEqPlotFree.textContent = 'Tracer';
  btnEqPlotFree.title = 'Tracer la courbe f(x) − g(x) dans Graphe f(x)';
  btnEqPlotFree.addEventListener('click', plotActiveEquation);

  const btnEqSolveFree = document.createElement('button');
  btnEqSolveFree.type = 'button';
  btnEqSolveFree.className = 'fx-eq-solve-btn';
  btnEqSolveFree.textContent = 'Résoudre';
  btnEqSolveFree.addEventListener('click', () => solveActiveEquation());
  eqFreeActions.append(btnEqPlotFree, btnEqSolveFree);

  eqFreeFooter.append(eqRangeWrap, eqFreeActions);
  eqFreePane.append(eqFreeRow, eqFreeFooter);

  // Polynomial pane
  const eqPolyPane = document.createElement('div');
  eqPolyPane.className = 'fx-eq-pane fx-eq-poly hidden';
  const eqPolyRow = document.createElement('div');
  eqPolyRow.className = 'fx-eq-poly-row';
  const eqPolyFooter = document.createElement('div');
  eqPolyFooter.className = 'fx-eq-footer-row fx-eq-footer-end';
  const eqPolyActions = document.createElement('div');
  eqPolyActions.className = 'fx-eq-actions';
  const btnEqPlotPoly = document.createElement('button');
  btnEqPlotPoly.type = 'button';
  btnEqPlotPoly.className = 'fx-pill-btn fx-eq-plot-btn';
  btnEqPlotPoly.textContent = 'Tracer';
  btnEqPlotPoly.addEventListener('click', plotActiveEquation);
  const btnEqSolvePoly = document.createElement('button');
  btnEqSolvePoly.type = 'button';
  btnEqSolvePoly.className = 'fx-eq-solve-btn';
  btnEqSolvePoly.textContent = 'Résoudre';
  btnEqSolvePoly.addEventListener('click', () => solveActiveEquation());
  eqPolyActions.append(btnEqPlotPoly, btnEqSolvePoly);
  eqPolyFooter.appendChild(eqPolyActions);
  eqPolyPane.append(eqPolyRow, eqPolyFooter);

  const eqPolyValues = { 2: ['', '', ''], 3: ['', '', '', ''] };
  let eqPolyInputs = [];

  function renderPolyInputs() {
    eqPolyRow.replaceChildren();
    eqPolyInputs = [];
    const deg = calc.eqPolyDeg;
    const vals = eqPolyValues[deg];
    const terms = deg === 3 ? ['x³', 'x²', 'x', ''] : ['x²', 'x', ''];
    const placeholders = deg === 3 ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c'];

    for (let i = 0; i <= deg; i++) {
      if (i > 0) {
        const plus = document.createElement('span');
        plus.className = 'fx-eq-op';
        plus.textContent = '+';
        eqPolyRow.appendChild(plus);
      }
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'fx-eq-coeff-input';
      inp.value = vals[i];
      inp.placeholder = placeholders[i];
      inp.autocomplete = 'off';
      inp.spellcheck = false;
      inp.setAttribute('aria-label', `Coefficient ${placeholders[i]}`);
      inp.addEventListener('input', () => { vals[i] = inp.value; });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); solveActiveEquation(); }
      });
      eqPolyInputs.push(inp);
      eqPolyRow.appendChild(inp);

      if (terms[i]) {
        const vr = document.createElement('span');
        vr.className = 'fx-eq-var';
        vr.textContent = terms[i];
        eqPolyRow.appendChild(vr);
      }
    }
    const eqZero = document.createElement('span');
    eqZero.className = 'fx-eq-op';
    eqZero.textContent = '= 0';
    eqPolyRow.appendChild(eqZero);
  }

  // Linear system pane
  const eqSysPane = document.createElement('div');
  eqSysPane.className = 'fx-eq-pane fx-eq-sys hidden';
  const eqSysGrid = document.createElement('div');
  eqSysGrid.className = 'fx-eq-sys-grid';
  const eqSysFooter = document.createElement('div');
  eqSysFooter.className = 'fx-eq-footer-row fx-eq-footer-end';
  const eqSysActions = document.createElement('div');
  eqSysActions.className = 'fx-eq-actions';
  const btnEqClearSys = document.createElement('button');
  btnEqClearSys.type = 'button';
  btnEqClearSys.className = 'fx-pill-btn';
  btnEqClearSys.textContent = 'Effacer';
  btnEqClearSys.addEventListener('click', () => clearAll());
  const btnEqSolveSys = document.createElement('button');
  btnEqSolveSys.type = 'button';
  btnEqSolveSys.className = 'fx-eq-solve-btn';
  btnEqSolveSys.textContent = 'Résoudre';
  btnEqSolveSys.addEventListener('click', () => solveActiveEquation());
  eqSysActions.append(btnEqClearSys, btnEqSolveSys);
  eqSysFooter.appendChild(eqSysActions);
  eqSysPane.append(eqSysGrid, eqSysFooter);

  const eqSysValues = {
    2: [['', '', ''], ['', '', '']],
    3: [['', '', '', ''], ['', '', '', ''], ['', '', '', '']]
  };
  let eqSysInputs = [];

  function renderSysInputs() {
    eqSysGrid.replaceChildren();
    eqSysInputs = [];
    const n = calc.eqSysSize;
    const vars = n === 2 ? ['x', 'y'] : ['x', 'y', 'z'];
    const mat = eqSysValues[n];

    for (let r = 0; r < n; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'fx-eq-sys-row';
      const rowInputs = [];
      for (let c = 0; c <= n; c++) {
        if (c > 0 && c < n) {
          const plus = document.createElement('span');
          plus.className = 'fx-eq-op';
          plus.textContent = '+';
          rowEl.appendChild(plus);
        } else if (c === n) {
          const eqS = document.createElement('span');
          eqS.className = 'fx-eq-op';
          eqS.textContent = '=';
          rowEl.appendChild(eqS);
        }
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'fx-eq-coeff-input fx-eq-sys-input';
        inp.value = mat[r][c];
        inp.placeholder = c < n ? `a${r + 1}${c + 1}` : `b${r + 1}`;
        inp.autocomplete = 'off';
        inp.spellcheck = false;
        inp.setAttribute('aria-label', c < n ? `Coefficient ligne ${r + 1} ${vars[c]}` : `Constante ligne ${r + 1}`);
        inp.addEventListener('input', () => { mat[r][c] = inp.value; });
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); solveActiveEquation(); }
        });
        rowInputs.push(inp);
        rowEl.appendChild(inp);
        if (c < n) {
          const v = document.createElement('span');
          v.className = 'fx-eq-var';
          v.textContent = vars[c];
          rowEl.appendChild(v);
        }
      }
      eqSysInputs.push(rowInputs);
      eqSysGrid.appendChild(rowEl);
    }
  }

  // Results region
  const eqResultsEl = document.createElement('div');
  eqResultsEl.className = 'fx-eq-results';
  eqResultsEl.setAttribute('aria-live', 'polite');

  eqView.append(eqHead, eqFreePane, eqPolyPane, eqSysPane, eqResultsEl);

  function parseCoeffField(raw) {
    const s = String(raw || '').trim();
    if (!s) return 0;
    const res = AeroCalcEngine.evaluateExpression(s, {
      angleMode: calc.angleMode,
      ans: calc.ans,
      mem: calc.mem
    });
    if (!res.ok || !Number.isFinite(res.value)) return NaN;
    return res.value;
  }

  function renderEqResults() {
    eqResultsEl.replaceChildren();
    const res = calc.eqResult;
    if (!res) {
      const hint = document.createElement('div');
      hint.className = 'fx-eq-empty';
      hint.textContent = calc.eqSubMode === 'sys'
        ? 'Saisissez les coefficients du système puis validez avec Entrée ou Résoudre.'
        : calc.eqSubMode === 'poly'
          ? 'Saisissez les coefficients du polynôme (fractions et racines acceptées).'
          : 'Exemples : 2x + 5 = 11 · x² - 5x + 6 = 0 · sin(x) = 0.5 · ln(x) = 2';
      eqResultsEl.appendChild(hint);
      return;
    }

    if (!res.ok) {
      const err = document.createElement('div');
      err.className = 'fx-eq-error';
      err.textContent = res.error || 'Erreur';
      eqResultsEl.appendChild(err);
      return;
    }

    const head = document.createElement('div');
    head.className = 'fx-eq-res-head';
    const summary = document.createElement('span');
    summary.className = 'fx-eq-summary';
    summary.textContent = res.summary || '';
    head.appendChild(summary);
    if (res.method) {
      const tag = document.createElement('span');
      tag.className = 'fx-eq-method';
      tag.textContent = res.method === 'exact' ? 'Exact' : 'Numérique';
      head.appendChild(tag);
    }
    eqResultsEl.appendChild(head);

    if (res.solutions && res.solutions.length > 0) {
      const cards = document.createElement('div');
      cards.className = 'fx-eq-cards';
      for (const sol of res.solutions) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `fx-eq-card${sol.isComplex ? ' is-complex' : ''}`;
        card.title = 'Cliquer pour copier la solution';
        const lbl = document.createElement('span');
        lbl.className = 'fx-eq-card-lbl';
        lbl.textContent = `${sol.label || sol.variable || 'x'} =`;
        const val = document.createElement('span');
        val.className = 'fx-eq-card-val';
        const shown = calc.exactMode ? sol.exact : sol.decimal;
        renderMathInto(val, shown);
        card.append(lbl, val);
        card.addEventListener('click', () => {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(shown).catch(() => {});
          }
          card.classList.add('is-copied');
          setTimeout(() => card.classList.remove('is-copied'), 900);
        });
        cards.appendChild(card);
      }
      eqResultsEl.appendChild(cards);
    }

    const metaParts = [];
    if (res.meta?.discriminant) {
      metaParts.push(`Δ = ${calc.exactMode ? res.meta.discriminant.exact : res.meta.discriminant.decimal}`);
    }
    if (res.meta?.vertex) {
      const vx = calc.exactMode ? res.meta.vertex.xExact : res.meta.vertex.xDecimal;
      const vy = calc.exactMode ? res.meta.vertex.yExact : res.meta.vertex.yDecimal;
      metaParts.push(`Sommet (${vx} ; ${vy})`);
    }
    if (typeof res.det === 'number') {
      metaParts.push(`det(A) = ${calc.exactMode ? res.detExact : res.detDecimal}`);
    }
    if (metaParts.length > 0) {
      const metaRow = document.createElement('div');
      metaRow.className = 'fx-eq-meta';
      for (const txt of metaParts) {
        const chip = document.createElement('span');
        chip.className = 'fx-eq-meta-item';
        chip.textContent = txt;
        metaRow.appendChild(chip);
      }
      eqResultsEl.appendChild(metaRow);
    }

    if (res.steps && res.steps.length > 0) {
      const stepsEl = document.createElement('div');
      stepsEl.className = 'fx-eq-steps';
      for (const line of res.steps) {
        const p = document.createElement('div');
        p.className = 'fx-eq-step';
        p.textContent = line;
        stepsEl.appendChild(p);
      }
      eqResultsEl.appendChild(stepsEl);
    }
  }

  function buildPolyGraphExpr(coeffs) {
    const deg = coeffs.length - 1;
    const parts = [];
    coeffs.forEach((c, i) => {
      if (Math.abs(c) < 1e-12) return;
      const p = deg - i;
      const v = p === 0 ? '' : p === 1 ? '*x' : p === 2 ? '*x²' : p === 3 ? '*x³' : `*x^${p}`;
      parts.push(`(${c})${v}`);
    });
    return parts.length ? parts.join(' + ') : '0';
  }

  function solveActiveEquation() {
    if (calc.eqSubMode === 'free') {
      const minVal = parseCoeffField(eqMinInput.value || '-100');
      const maxVal = parseCoeffField(eqMaxInput.value || '100');
      calc.eqMin = Number.isFinite(minVal) ? minVal : -100;
      calc.eqMax = Number.isFinite(maxVal) ? maxVal : 100;
      calc.eqResult = AeroCalcEngine.solveEquation(eqFreeInput.value, {
        angleMode: calc.angleMode,
        ans: calc.ans,
        mem: calc.mem,
        min: calc.eqMin,
        max: calc.eqMax
      });
    } else if (calc.eqSubMode === 'poly') {
      const rawVals = eqPolyValues[calc.eqPolyDeg];
      const hasAny = rawVals.some(v => String(v || '').trim() !== '');
      if (!hasAny) {
        calc.eqResult = { ok: false, code: 'SYNTAX', error: 'Saisissez au moins un coefficient' };
      } else {
        const coeffs = rawVals.map(parseCoeffField);
        if (coeffs.some(c => !Number.isFinite(c))) {
          calc.eqResult = { ok: false, code: 'SYNTAX', error: 'Coefficient invalide' };
        } else {
          const res = AeroCalcEngine.solvePolynomial(coeffs);
          calc.eqResult = res.ok ? { ...res, graphExpr: buildPolyGraphExpr(coeffs) } : res;
        }
      }
    } else if (calc.eqSubMode === 'sys') {
      const rawMat = eqSysValues[calc.eqSysSize];
      const hasAny = rawMat.some(row => row.some(v => String(v || '').trim() !== ''));
      if (!hasAny) {
        calc.eqResult = { ok: false, code: 'SYNTAX', error: 'Saisissez les coefficients du système' };
      } else {
        const mat = rawMat.map(row => row.map(parseCoeffField));
        if (mat.some(row => row.some(v => !Number.isFinite(v)))) {
          calc.eqResult = { ok: false, code: 'SYNTAX', error: 'Coefficient invalide' };
        } else {
          calc.eqResult = AeroCalcEngine.solveLinearSystem(mat);
        }
      }
    }
    renderEqResults();
  }

  function plotActiveEquation() {
    let expr = '';
    if (calc.eqSubMode === 'free') {
      const raw = eqFreeInput.value.trim();
      if (!raw) return;
      const parts = raw.split('=');
      if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
        expr = parts[1].trim() === '0' ? parts[0].trim() : `${parts[0].trim()} - (${parts[1].trim()})`;
      } else {
        expr = raw;
      }
    } else if (calc.eqSubMode === 'poly') {
      const coeffs = eqPolyValues[calc.eqPolyDeg].map(parseCoeffField);
      if (coeffs.some(c => !Number.isFinite(c))) return;
      expr = buildPolyGraphExpr(coeffs);
    }
    if (!expr) return;
    calc.functions[0].expr = expr;
    calc.activeFnIdx = 0;
    calc.mode = 'graph';
    syncUI();
    scheduleGraphDraw();
  }

  eqMinInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); solveActiveEquation(); }
  });
  eqMaxInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); solveActiveEquation(); }
  });

  btnDeg2.addEventListener('click', () => {
    calc.eqPolyDeg = 2;
    calc.eqResult = null;
    renderPolyInputs();
    syncEqControls();
    renderEqResults();
  });
  btnDeg3.addEventListener('click', () => {
    calc.eqPolyDeg = 3;
    calc.eqResult = null;
    renderPolyInputs();
    syncEqControls();
    renderEqResults();
  });
  btnSys2.addEventListener('click', () => {
    calc.eqSysSize = 2;
    calc.eqResult = null;
    renderSysInputs();
    syncEqControls();
    renderEqResults();
  });
  btnSys3.addEventListener('click', () => {
    calc.eqSysSize = 3;
    calc.eqResult = null;
    renderSysInputs();
    syncEqControls();
    renderEqResults();
  });

  function syncEqControls() {
    eqFreePane.classList.toggle('hidden', calc.eqSubMode !== 'free');
    eqPolyPane.classList.toggle('hidden', calc.eqSubMode !== 'poly');
    eqSysPane.classList.toggle('hidden', calc.eqSubMode !== 'sys');
    eqDegGroup.classList.toggle('hidden', calc.eqSubMode !== 'poly');
    eqSysGroup.classList.toggle('hidden', calc.eqSubMode !== 'sys');
    btnDeg2.classList.toggle('is-active', calc.eqPolyDeg === 2);
    btnDeg3.classList.toggle('is-active', calc.eqPolyDeg === 3);
    btnSys2.classList.toggle('is-active', calc.eqSysSize === 2);
    btnSys3.classList.toggle('is-active', calc.eqSysSize === 3);
    btnToggleEqPad.classList.toggle('is-active', calc.eqKeypadOpen);
    btnEqInsertEq.classList.toggle('hidden', calc.eqKeypadOpen);
  }

  renderPolyInputs();
  renderSysInputs();

  stage.append(display, graphView, eqView);
  shell.appendChild(stage);

  // --- Flush 4-Row Two-Zone Keypad (Zero yellow label spaghetti) ---
  const keypad = document.createElement('div');
  keypad.className = 'fx-keypad';

  const sciGrid = document.createElement('div');
  sciGrid.className = 'fx-sci-grid';

  const numGrid = document.createElement('div');
  numGrid.className = 'fx-num-grid';

  // Helper: active editable input
  function getActiveInput() {
    if (calc.mode === 'graph') {
      const inputs = graphFnList.querySelectorAll('.fx-graph-input');
      return inputs[calc.activeFnIdx] || inputs[0] || null;
    }
    if (calc.mode === 'eq') {
      if (eqLastFocusedInput && eqView.contains(eqLastFocusedInput) && !eqLastFocusedInput.closest('.hidden')) {
        return eqLastFocusedInput;
      }
      if (calc.eqSubMode === 'poly') return eqPolyInputs[0] || null;
      if (calc.eqSubMode === 'sys') return eqSysInputs[0]?.[0] || null;
      return eqFreeInput;
    }
    return exprInput;
  }

  function focusActiveInput() {
    const inp = getActiveInput();
    if (inp) inp.focus({ preventScroll: true });
  }

  function updateLiveResult() {
    if (calc.mode !== 'calc') return;
    const raw = exprInput.value.trim();
    if (!raw) {
      if (calc.hasCommitted) {
        if (calc.committedError) {
          resultLine.dataset.rawValue = '';
          resultLine.textContent = calc.committedError;
          resultLine.className = 'fx-lcd-result is-error';
        } else {
          const shown = calc.exactMode ? calc.committedExact : calc.committedDecimal;
          resultLine.dataset.rawValue = shown;
          renderMathInto(resultLine, shown);
          resultLine.className = 'fx-lcd-result';
        }
      } else {
        resultLine.dataset.rawValue = '';
        resultLine.textContent = '';
        resultLine.className = 'fx-lcd-result';
      }
      return;
    }

    // Bare single numeric literal -> keep result clean (no redundant "= 5" while typing "5")
    if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) {
      resultLine.dataset.rawValue = '';
      resultLine.textContent = '';
      resultLine.className = 'fx-lcd-result';
      return;
    }

    const res = AeroCalcEngine.evaluateExpression(raw, {
      angleMode: calc.angleMode,
      ans: calc.ans,
      mem: calc.mem
    });
    if (res.ok && Number.isFinite(res.value)) {
      const shown = calc.exactMode ? res.exact : res.decimal;
      resultLine.dataset.rawValue = shown;
      renderMathInto(resultLine, `= ${shown}`);
      resultLine.className = 'fx-lcd-result is-preview';
    } else {
      // Never spam red error or bogus 0 while expression is incomplete
      resultLine.dataset.rawValue = '';
      resultLine.textContent = '';
      resultLine.className = 'fx-lcd-result';
    }
  }

  function formatPowerText(raw) {
    return String(raw || '').replace(/\^([0-9+\-−xn]+)/g, (m, exp) => {
      const sup = toSuperscriptRun(exp);
      return sup || m;
    });
  }

  function formatPowerNotationInput(inp) {
    if (!inp || inp._mathField) return;
    const val = inp.value;
    const pos = inp.selectionStart ?? val.length;
    const nextVal = formatPowerText(val);
    if (nextVal === val) return;
    const nextPrefix = formatPowerText(val.slice(0, pos));
    inp.value = nextVal;
    const nextPos = Math.min(nextVal.length, nextPrefix.length);
    inp.setSelectionRange(nextPos, nextPos);
  }

  function insertFractionAction() {
    const inp = getActiveInput();
    if (!inp) return;
    if (inp._mathField) {
      if (calc.mode === 'calc') calc.committedError = null;
      inp._mathField.insertFraction();
      inp.focus({ preventScroll: true });
      return;
    }
    insertToken('/');
  }

  function insertPowerAction(presetChars = null, exitAfter = false, prefix = '') {
    const inp = getActiveInput();
    if (!inp) return;
    if (inp._mathField) {
      if (calc.mode === 'calc') {
        calc.committedError = null;
        if (!prefix && inp._mathField.isEmpty() && calc.history.length > 0) {
          inp._mathField.insertText('Ans');
        }
      }
      if (prefix) inp._mathField.insertText(prefix);
      inp._mathField.insertPower(presetChars, exitAfter);
      inp.focus({ preventScroll: true });
      return;
    }
    if (presetChars && presetChars.length === 1 && exitAfter) {
      const sup = toSuperscriptRun(presetChars[0]);
      insertToken(`${prefix}${sup || `^${presetChars[0]}`}`);
      return;
    }
    insertToken(`${prefix}^`);
  }

  function insertToken(str) {
    const inp = getActiveInput();
    if (!inp) return;

    if (inp._mathField) {
      if (calc.mode === 'calc') {
        calc.committedError = null;
        if (inp._mathField.isEmpty() && calc.history.length > 0 && /^[+*/^×÷−-]$/.test(str)) {
          inp._mathField.insertText(`Ans${str}`);
          calc.historyCursor = -1;
          inp.focus({ preventScroll: true });
          return;
        }
        calc.historyCursor = -1;
      }
      inp._mathField.insertText(str);
      inp.focus({ preventScroll: true });
      return;
    }

    if (calc.mode === 'calc') {
      calc.committedError = null;
      // Chain previous Ans when pressing a binary operator on an empty input
      if (inp.value === '' && calc.history.length > 0 && /^[+*/^×÷−-]$/.test(str)) {
        const nextVal = `Ans${str}`;
        inp.value = nextVal;
        inp.setSelectionRange(nextVal.length, nextVal.length);
        calc.historyCursor = -1;
        updateLiveResult();
        inp.focus({ preventScroll: true });
        return;
      }
    }

    const start = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? start;
    const val = inp.value;
    inp.value = val.slice(0, start) + str + val.slice(end);
    const nextPos = start + str.length;
    inp.setSelectionRange(nextPos, nextPos);
    formatPowerNotationInput(inp);
    inp.focus({ preventScroll: true });

    if (calc.mode === 'graph') {
      const fnObj = calc.functions[calc.activeFnIdx];
      if (fnObj) fnObj.expr = inp.value;
      drawGraph();
    } else if (calc.mode === 'eq') {
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      calc.historyCursor = -1;
      updateLiveResult();
    }
  }

  function backspace() {
    const inp = getActiveInput();
    if (!inp) return;
    if (inp._mathField) {
      if (calc.mode === 'calc') calc.committedError = null;
      inp._mathField.backspace();
      inp.focus({ preventScroll: true });
      return;
    }
    const start = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? start;
    const val = inp.value;
    if (start !== end) {
      inp.value = val.slice(0, start) + val.slice(end);
      inp.setSelectionRange(start, start);
    } else if (start > 0) {
      inp.value = val.slice(0, start - 1) + val.slice(start);
      inp.setSelectionRange(start - 1, start - 1);
    }
    inp.focus({ preventScroll: true });
    if (calc.mode === 'graph') {
      const fnObj = calc.functions[calc.activeFnIdx];
      if (fnObj) fnObj.expr = inp.value;
      drawGraph();
    } else if (calc.mode === 'eq') {
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      calc.committedError = null;
      updateLiveResult();
    }
  }

  function clearAll() {
    const inp = getActiveInput();
    if (calc.mode === 'graph') {
      if (inp) inp.value = '';
      const fnObj = calc.functions[calc.activeFnIdx];
      if (fnObj) fnObj.expr = '';
      drawGraph();
      inp?.focus({ preventScroll: true });
      return;
    }
    if (calc.mode === 'eq') {
      if (calc.eqSubMode === 'free') {
        eqFreeInput.value = '';
      } else if (calc.eqSubMode === 'poly') {
        eqPolyValues[calc.eqPolyDeg] = eqPolyValues[calc.eqPolyDeg].map(() => '');
        renderPolyInputs();
      } else if (calc.eqSubMode === 'sys') {
        eqSysValues[calc.eqSysSize] = eqSysValues[calc.eqSysSize].map(row => row.map(() => ''));
        renderSysInputs();
      }
      calc.eqResult = null;
      renderEqResults();
      focusActiveInput();
      return;
    }
    exprInput.value = '';
    exprInput.setSelectionRange(0, 0);
    calc.committedError = null;
    calc.committedExact = null;
    calc.committedDecimal = null;
    calc.hasCommitted = false;
    calc.historyCursor = -1;
    updateLiveResult();
    exprInput.focus({ preventScroll: true });
  }

  function toggleSD() {
    calc.exactMode = !calc.exactMode;
    syncUI();
  }

  function evaluateNow() {
    if (calc.mode === 'graph') {
      drawGraph();
      return;
    }
    if (calc.mode === 'eq') {
      solveActiveEquation();
      return;
    }
    const raw = exprInput.value.trim();
    if (!raw) return;
    const res = AeroCalcEngine.evaluateExpression(raw, {
      angleMode: calc.angleMode,
      ans: calc.ans,
      mem: calc.mem
    });
    if (!res.ok) {
      calc.hasCommitted = true;
      calc.committedError = res.error;
      calc.committedExact = null;
      calc.committedDecimal = null;
      syncUI();
      exprInput.focus({ preventScroll: true });
      return;
    }
    calc.hasCommitted = true;
    calc.committedError = null;
    calc.ans = res.value;
    calc.committedExact = res.exact;
    calc.committedDecimal = res.decimal;
    calc.history.push({
      expr: raw,
      exact: res.exact,
      decimal: res.decimal,
      value: res.value,
      angleMode: calc.angleMode
    });
    if (calc.history.length > 100) calc.history.shift();
    exprInput.value = '';
    exprInput.setSelectionRange(0, 0);
    calc.historyCursor = -1;
    syncUI();
    tapeEl.scrollTop = tapeEl.scrollHeight;
    exprInput.focus({ preventScroll: true });
  }

  function recallHistory(dir) {
    if (!calc.history.length) return;
    // dir = +1 -> older, dir = -1 -> newer
    const next = calc.historyCursor + dir;
    if (next < 0) {
      calc.historyCursor = -1;
      exprInput.value = '';
    } else if (next < calc.history.length) {
      calc.historyCursor = next;
      const item = calc.history[calc.history.length - 1 - next];
      exprInput.value = item.expr;
    }
    const len = exprInput.value.length;
    exprInput.setSelectionRange(len, len);
    updateLiveResult();
  }

  function memOp(op) {
    if (op === 'MC') {
      calc.mem = 0;
    } else if (op === 'MR') {
      insertToken('M');
      return;
    } else if (op === 'STO') {
      const target = exprInput.value.trim()
        ? AeroCalcEngine.evaluateExpression(exprInput.value, { angleMode: calc.angleMode, ans: calc.ans, mem: calc.mem })
        : { ok: true, value: calc.ans };
      if (target.ok && Number.isFinite(target.value)) calc.mem = target.value;
    } else if (op === 'M+' || op === 'M-') {
      const target = exprInput.value.trim()
        ? AeroCalcEngine.evaluateExpression(exprInput.value, { angleMode: calc.angleMode, ans: calc.ans, mem: calc.mem })
        : { ok: true, value: calc.ans };
      if (target.ok && Number.isFinite(target.value)) {
        calc.mem += (op === 'M+' ? target.value : -target.value);
      }
    }
    syncUI();
  }

  // --- Key Factory (in-place label swap on 2nde — zero clutter!) ---
  const swappableKeys = [];
  function buildFracKeyGlyph() {
    const glyph = document.createElement('span');
    glyph.className = 'fx-key-frac-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    const topBox = document.createElement('span');
    topBox.className = 'fx-key-frac-box';
    const bar = document.createElement('span');
    bar.className = 'fx-key-frac-bar';
    const botBox = document.createElement('span');
    botBox.className = 'fx-key-frac-box';
    glyph.append(topBox, bar, botBox);
    return glyph;
  }
  function buildPowKeyGlyph() {
    const glyph = document.createElement('span');
    glyph.className = 'fx-key-pow-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    const base = document.createElement('span');
    base.className = 'fx-key-pow-base';
    base.textContent = 'x';
    const box = document.createElement('span');
    box.className = 'fx-key-sup-box';
    glyph.append(base, box);
    return glyph;
  }
  function createKey({ label, secLabel = '', cls = '', isFracGlyph = false, isPowGlyph = false, onPrimary, onSecondary = null }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `fx-key ${cls}`.trim();
    if (isFracGlyph) {
      btn.setAttribute('aria-label', 'Fraction (numérateur sur dénominateur)');
      btn.title = 'Insérer une fraction verticale';
      btn.appendChild(buildFracKeyGlyph());
    } else if (isPowGlyph) {
      btn.setAttribute('aria-label', 'Puissance (exposant)');
      btn.title = 'Insérer une puissance en exposant';
      btn.appendChild(buildPowKeyGlyph());
    } else {
      btn.textContent = label;
    }
    btn.addEventListener('click', () => {
      if (calc.shift && onSecondary) {
        calc.shift = false;
        onSecondary();
      } else if (onPrimary) {
        if (calc.shift && cls !== 'is-shift') calc.shift = false;
        onPrimary();
      }
      syncUI();
    });
    if (secLabel && onSecondary) {
      swappableKeys.push({ btn, label, secLabel, isFracGlyph, isPowGlyph });
    }
    return btn;
  }

  // Scientific 6×4 Grid (flush with 5×4 numeric grid — zero staircase!)
  const sciKeys = [
    { label: '2nde', cls: 'is-shift', onPrimary: () => { calc.shift = !calc.shift; } },
    { label: '□/□', secLabel: '1/x', cls: 'is-sci is-frac-key', isFracGlyph: true, onPrimary: insertFractionAction, onSecondary: () => insertToken('1/(') },
    { label: '√□', secLabel: '∛□', cls: 'is-sci', onPrimary: () => insertToken('√('), onSecondary: () => insertToken('∛(') },
    { label: 'x²', secLabel: 'x³', cls: 'is-sci', onPrimary: () => insertPowerAction(['2'], true), onSecondary: () => insertPowerAction(['3'], true) },
    { label: 'x□', secLabel: 'mod', cls: 'is-sci is-pow-key', isPowGlyph: true, onPrimary: () => insertPowerAction(), onSecondary: () => insertToken('mod(') },
    { label: 'log', secLabel: '10ˣ', cls: 'is-sci', onPrimary: () => insertToken('log('), onSecondary: () => insertPowerAction(null, false, '10') },

    { label: 'sin', secLabel: 'arcsin', cls: 'is-sci', onPrimary: () => insertToken('sin('), onSecondary: () => insertToken('arcsin(') },
    { label: 'cos', secLabel: 'arccos', cls: 'is-sci', onPrimary: () => insertToken('cos('), onSecondary: () => insertToken('arccos(') },
    { label: 'tan', secLabel: 'arctan', cls: 'is-sci', onPrimary: () => insertToken('tan('), onSecondary: () => insertToken('arctan(') },
    { label: 'ln', secLabel: 'eˣ', cls: 'is-sci', onPrimary: () => insertToken('ln('), onSecondary: () => insertPowerAction(null, false, 'e') },
    { label: '(', secLabel: ',', cls: 'is-sci', onPrimary: () => insertToken('('), onSecondary: () => insertToken(',') },
    { label: ')', secLabel: '%', cls: 'is-sci', onPrimary: () => insertToken(')'), onSecondary: () => insertToken('%') },

    { label: 'π', secLabel: 'e', cls: 'is-sci', onPrimary: () => insertToken('π'), onSecondary: () => insertToken('e') },
    { label: 'x', secLabel: '|x|', cls: 'is-sci', onPrimary: () => insertToken('x'), onSecondary: () => insertToken('abs(') },
    { label: 'x!', secLabel: 'nCr', cls: 'is-sci', onPrimary: () => insertToken('!'), onSecondary: () => insertToken('nCr(') },
    { label: 'nPr', secLabel: 'nCr', cls: 'is-sci', onPrimary: () => insertToken('nPr('), onSecondary: () => insertToken('nCr(') },
    { label: '(', secLabel: ',', cls: 'is-sci', onPrimary: () => insertToken('('), onSecondary: () => insertToken(',') },
    { label: ')', secLabel: '%', cls: 'is-sci', onPrimary: () => insertToken(')'), onSecondary: () => insertToken('%') },

    { label: 'S⇔D', cls: 'is-sci', onPrimary: toggleSD },
    { label: 'M+', secLabel: 'M−', cls: 'is-sci', onPrimary: () => memOp('M+'), onSecondary: () => memOp('M-') },
    { label: 'MR', secLabel: 'STO', cls: 'is-sci', onPrimary: () => memOp('MR'), onSecondary: () => memOp('STO') },
    { label: 'MC', cls: 'is-sci', onPrimary: () => memOp('MC') },
    { label: '◀', cls: 'is-sci', onPrimary: () => { const i = getActiveInput(); if (i?._mathField) { i._mathField.moveLeft(); i.focus({ preventScroll: true }); } else if (i) { const p = Math.max(0, (i.selectionStart ?? 0) - 1); i.setSelectionRange(p, p); i.focus({ preventScroll: true }); } } },
    { label: '▶', cls: 'is-sci', onPrimary: () => { const i = getActiveInput(); if (i?._mathField) { i._mathField.moveRight(); i.focus({ preventScroll: true }); } else if (i) { const p = Math.min(i.value.length, (i.selectionStart ?? 0) + 1); i.setSelectionRange(p, p); i.focus({ preventScroll: true }); } } }
  ];
  // Avoid duplicate parens on row 3 — replace with % and |x|
  sciKeys[16] = { label: '%', secLabel: 'mod', cls: 'is-sci', onPrimary: () => insertToken('%'), onSecondary: () => insertToken('mod(') };
  sciKeys[17] = { label: '|x|', secLabel: '1/x', cls: 'is-sci', onPrimary: () => insertToken('abs('), onSecondary: () => insertToken('1/(') };

  const shiftBtn = createKey(sciKeys[0]);
  sciGrid.appendChild(shiftBtn);
  for (let i = 1; i < sciKeys.length; i++) sciGrid.appendChild(createKey(sciKeys[i]));

  // Numeric & Operations 5×4 Grid
  const numKeys = [
    { label: '7', cls: 'is-num', onPrimary: () => insertToken('7') },
    { label: '8', cls: 'is-num', onPrimary: () => insertToken('8') },
    { label: '9', cls: 'is-num', onPrimary: () => insertToken('9') },
    { label: '⌫', cls: 'is-del', onPrimary: backspace },
    { label: 'AC', cls: 'is-ac', onPrimary: clearAll },

    { label: '4', cls: 'is-num', onPrimary: () => insertToken('4') },
    { label: '5', cls: 'is-num', onPrimary: () => insertToken('5') },
    { label: '6', cls: 'is-num', onPrimary: () => insertToken('6') },
    { label: '×', cls: 'is-op', onPrimary: () => insertToken('×') },
    { label: '÷', cls: 'is-op', onPrimary: () => insertToken('÷') },

    { label: '1', cls: 'is-num', onPrimary: () => insertToken('1') },
    { label: '2', cls: 'is-num', onPrimary: () => insertToken('2') },
    { label: '3', cls: 'is-num', onPrimary: () => insertToken('3') },
    { label: '+', cls: 'is-op', onPrimary: () => insertToken('+') },
    { label: '−', cls: 'is-op', onPrimary: () => insertToken('−') },

    { label: '0', cls: 'is-num', onPrimary: () => insertToken('0') },
    { label: '.', cls: 'is-num', onPrimary: () => insertToken('.') },
    { label: '×10ˣ', cls: 'is-num is-exp', onPrimary: () => insertPowerAction(null, false, '×10') },
    { label: 'Rép', cls: 'is-op is-ans', onPrimary: () => insertToken(calc.mode === 'eq' ? '=' : 'Ans') },
    { label: 'EXE', cls: 'is-exe', onPrimary: evaluateNow }
  ];
  let ansOrEqBtn = null;
  for (const k of numKeys) {
    const btn = createKey(k);
    if (k.cls.includes('is-ans')) ansOrEqBtn = btn;
    numGrid.appendChild(btn);
  }

  keypad.append(sciGrid, numGrid);
  shell.appendChild(keypad);
  container.appendChild(shell);

  // --- Mount real Jamal sliding selectors ---
  const modeSelector = mountJamalSelector(modeSelEl, 0, idx => {
    calc.mode = idx === 1 ? 'graph' : idx === 2 ? 'eq' : 'calc';
    syncUI();
    if (calc.mode === 'graph') {
      scheduleGraphDraw();
      graphFnList.querySelectorAll('.fx-graph-input')[calc.activeFnIdx]?.focus({ preventScroll: true });
    } else if (calc.mode === 'eq') {
      focusActiveInput();
    } else {
      exprInput.focus({ preventScroll: true });
    }
  });

  const eqSubSelector = mountJamalSelector(eqSubSelEl, 0, idx => {
    calc.eqSubMode = EQ_SUBMODES[idx]?.id || 'free';
    calc.eqResult = null;
    eqLastFocusedInput = null;
    syncEqControls();
    renderEqResults();
    focusActiveInput();
  });

  const angleSelector = mountJamalSelector(angleSelEl, 0, idx => {
    const nextUnit = ANGLE_MODES[idx] || 'DEG';
    if (calc.mode === 'graph') calc.graphAngleMode = nextUnit;
    else calc.angleMode = nextUnit;
    syncUI();
    if (calc.mode === 'graph') drawGraph();
    else if (calc.mode === 'eq' && calc.eqResult) solveActiveEquation();
  });

  // If user types while shell itself is focused, redirect into the active input
  const onShellKeydown = e => {
    if (e.target === exprInput || e.target.closest?.('.fx-math-field') || e.target.classList?.contains('fx-graph-input') || e.target.closest?.('.fx-eq-view')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); evaluateNow(); return; }
    if (e.key === 'Escape') { e.preventDefault(); clearAll(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
    if (/^[0-9.()+\-*/^!,%a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      insertToken(e.key);
    }
  };
  shell.addEventListener('keydown', onShellKeydown);

  // --- Multi-Function Floating Graph Dock ---
  function getCurveColors() {
    return document.documentElement.classList.contains('theme-light')
      ? FX_GRAPH_CURVE_COLORS_LIGHT
      : FX_GRAPH_CURVE_COLORS_DARK;
  }

  function renderGraphDock() {
    const colors = getCurveColors();
    graphFnList.replaceChildren();
    calc.functions.forEach((fnObj, idx) => {
      const chip = document.createElement('div');
      chip.className = `fx-fn-chip${idx === calc.activeFnIdx ? ' is-active' : ''}`;

      const dot = document.createElement('span');
      dot.className = 'fx-fn-dot';
      dot.style.backgroundColor = colors[idx % colors.length];

      const lbl = document.createElement('span');
      lbl.className = 'fx-fn-lbl';
      lbl.textContent = `f${idx + 1}(x) =`;

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'fx-graph-input';
      inp.value = fnObj.expr;
      inp.placeholder = idx === 0 ? 'sin(x)' : 'x²';
      inp.spellcheck = false;
      inp.setAttribute('aria-label', `Fonction f${idx + 1}(x)`);
      inp.addEventListener('focus', () => {
        calc.activeFnIdx = idx;
        graphFnList.querySelectorAll('.fx-fn-chip').forEach((c, ci) => c.classList.toggle('is-active', ci === idx));
      });
      inp.addEventListener('input', () => {
        formatPowerNotationInput(inp);
        fnObj.expr = inp.value;
        drawGraph();
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); drawGraph(); }
      });

      chip.append(dot, lbl, inp);
      if (calc.functions.length > 1) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'fx-fn-rm';
        rm.title = 'Retirer cette fonction';
        rm.setAttribute('aria-label', `Retirer f${idx + 1}(x)`);
        rm.textContent = '×';
        rm.addEventListener('click', () => {
          calc.functions.splice(idx, 1);
          calc.activeFnIdx = Math.min(calc.activeFnIdx, calc.functions.length - 1);
          renderGraphDock();
          drawGraph();
        });
        chip.appendChild(rm);
      }
      graphFnList.appendChild(chip);
    });
    btnAddFn.classList.toggle('hidden', calc.functions.length >= 4);
  }

  // --- HiDPI Isotropic Interactive Graph Engine ---
  function computeNiceStep(ppu) {
    const targetUnits = 84 / ppu;
    const mag = Math.pow(10, Math.floor(Math.log10(targetUnits)));
    const norm = targetUnits / mag;
    if (norm < 1.5) return 1 * mag;
    if (norm < 3.5) return 2 * mag;
    if (norm < 7.5) return 5 * mag;
    return 10 * mag;
  }

  function formatTick(val, step) {
    if (Math.abs(val) < step * 1e-6) return '0';
    if (Math.abs(val) >= 1e5 || (Math.abs(val) > 0 && Math.abs(val) < 1e-3)) {
      return val.toExponential(1).replace(/\.0e/, 'e');
    }
    const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
    return Number(val.toFixed(Math.min(6, decimals))).toString();
  }

  function resetGraphView() {
    calc.graph.centerX = 0;
    calc.graph.centerY = 0;
    calc.graph.ppu = 56;
    drawGraph();
  }

  function zoomAtPoint(factor, pxX, pxY) {
    const rect = canvasWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const g = calc.graph;
    const mathX = g.centerX + (pxX - rect.width / 2) / g.ppu;
    const mathY = g.centerY - (pxY - rect.height / 2) / g.ppu;
    g.ppu = Math.max(4, Math.min(2000, g.ppu * factor));
    g.centerX = mathX - (pxX - rect.width / 2) / g.ppu;
    g.centerY = mathY + (pxY - rect.height / 2) / g.ppu;
    drawGraph();
  }

  function zoomAtCenter(factor) {
    const rect = canvasWrap.getBoundingClientRect();
    zoomAtPoint(factor, rect.width / 2, rect.height / 2);
  }

  let graphRaf = 0;
  function scheduleGraphDraw() {
    if (graphRaf) cancelAnimationFrame(graphRaf);
    graphRaf = requestAnimationFrame(() => {
      graphRaf = 0;
      drawGraph();
    });
  }

  function drawGraph() {
    const rect = canvasWrap.getBoundingClientRect();
    const w = Math.max(10, Math.round(rect.width));
    const h = Math.max(10, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isLight = document.documentElement.classList.contains('theme-light');
    const bg = isLight ? '#ffffff' : '#08080a';
    const minorCol = isLight ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.04)';
    const majorCol = isLight ? 'rgba(0, 0, 0, 0.10)' : 'rgba(255, 255, 255, 0.10)';
    const axisCol = isLight ? 'rgba(0, 0, 0, 0.45)' : 'rgba(255, 255, 255, 0.45)';
    const labelCol = isLight ? 'rgba(0, 0, 0, 0.65)' : 'rgba(255, 255, 255, 0.65)';
    const guideCol = isLight ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.22)';
    const colors = getCurveColors();

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const g = calc.graph;
    const ppu = g.ppu;
    const toPxX = x => w / 2 + (x - g.centerX) * ppu;
    const toPxY = y => h / 2 - (y - g.centerY) * ppu;
    const xMin = g.centerX - w / (2 * ppu);
    const xMax = g.centerX + w / (2 * ppu);
    const yMin = g.centerY - h / (2 * ppu);
    const yMax = g.centerY + h / (2 * ppu);

    const step = computeNiceStep(ppu);
    const subStep = step / 4;

    // Minor grid
    ctx.strokeStyle = minorCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(xMin / subStep) * subStep; x <= xMax; x += subStep) {
      const px = Math.round(toPxX(x)) + 0.5;
      ctx.moveTo(px, 0); ctx.lineTo(px, h);
    }
    for (let y = Math.floor(yMin / subStep) * subStep; y <= yMax; y += subStep) {
      const py = Math.round(toPxY(y)) + 0.5;
      ctx.moveTo(0, py); ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Major grid
    ctx.strokeStyle = majorCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(xMin / step) * step; x <= xMax; x += step) {
      const px = Math.round(toPxX(x)) + 0.5;
      ctx.moveTo(px, 0); ctx.lineTo(px, h);
    }
    for (let y = Math.floor(yMin / step) * step; y <= yMax; y += step) {
      const py = Math.round(toPxY(y)) + 0.5;
      ctx.moveTo(0, py); ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Main axes
    const ox = toPxX(0);
    const oy = toPxY(0);
    ctx.strokeStyle = axisCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (oy >= 0 && oy <= h) { ctx.moveTo(0, Math.round(oy) + 0.5); ctx.lineTo(w, Math.round(oy) + 0.5); }
    if (ox >= 0 && ox <= w) { ctx.moveTo(Math.round(ox) + 0.5, 0); ctx.lineTo(Math.round(ox) + 0.5, h); }
    ctx.stroke();

    // Readable tick labels pinned inside viewport with subtle backing halo
    ctx.font = '500 12px "DM Mono", ui-monospace, monospace';
    const labelY = Math.max(66, Math.min(h - 54, oy + 6));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let x = Math.floor(xMin / step) * step; x <= xMax; x += step) {
      if (Math.abs(x) < step * 1e-6) continue;
      const px = toPxX(x);
      if (px < 26 || px > w - 26) continue;
      const txt = formatTick(x, step);
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(px - tw / 2 - 3, labelY - 1, tw + 6, 15);
      ctx.globalAlpha = 1;
      ctx.fillStyle = labelCol;
      ctx.fillText(txt, px, labelY);
    }

    const labelX = Math.max(10, Math.min(w - 48, ox + 8));
    ctx.textAlign = ox + 8 > w - 48 ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    const lx = ox + 8 > w - 48 ? w - 10 : labelX;
    for (let y = Math.floor(yMin / step) * step; y <= yMax; y += step) {
      if (Math.abs(y) < step * 1e-6) continue;
      const py = toPxY(y);
      if (py < 68 || py > h - 56) continue;
      const txt = formatTick(y, step);
      const tw = ctx.measureText(txt).width;
      const bx = ctx.textAlign === 'right' ? lx - tw - 3 : lx - 3;
      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(bx, py - 8, tw + 6, 16);
      ctx.globalAlpha = 1;
      ctx.fillStyle = labelCol;
      ctx.fillText(txt, lx, py);
    }

    // Plot all non-empty functions smoothly with 2 samples per CSS pixel
    const sampleStep = 0.5;
    calc.functions.forEach((fnObj, idx) => {
      const expr = (fnObj.expr || '').trim();
      if (!expr) return;
      const col = colors[idx % colors.length];
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      let drawing = false;
      let prevPy = null;
      for (let px = 0; px <= w; px += sampleStep) {
        const x = g.centerX + (px - w / 2) / ppu;
        const res = AeroCalcEngine.evaluateExpression(expr, {
          angleMode: calc.graphAngleMode,
          x,
          ans: calc.ans,
          mem: calc.mem
        });
        if (!res.ok || !Number.isFinite(res.value)) {
          drawing = false;
          prevPy = null;
          continue;
        }
        const py = toPxY(res.value);
        if (py < -h * 4 || py > h * 5 || (prevPy !== null && Math.abs(py - prevPy) > h * 0.9)) {
          drawing = false;
          prevPy = py;
          continue;
        }
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevPy = py;
      }
      ctx.stroke();
    });

    // Hover crosshair & active curve trace dot
    if (g.hoverX !== null && !g.dragging) {
      const px = toPxX(g.hoverX);
      ctx.strokeStyle = guideCol;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(px) + 0.5, 0);
      ctx.lineTo(Math.round(px) + 0.5, h);
      ctx.stroke();
      ctx.setLineDash([]);

      const activeFn = calc.functions[calc.activeFnIdx] || calc.functions[0];
      const activeExpr = (activeFn?.expr || '').trim();
      const activeCol = colors[calc.activeFnIdx % colors.length];
      if (activeExpr) {
        const res = AeroCalcEngine.evaluateExpression(activeExpr, {
          angleMode: calc.graphAngleMode,
          x: g.hoverX,
          ans: calc.ans,
          mem: calc.mem
        });
        if (res.ok && Number.isFinite(res.value)) {
          const py = toPxY(res.value);
          if (py >= -10 && py <= h + 10) {
            ctx.fillStyle = activeCol;
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = bg;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
          traceEl.textContent = `x = ${AeroCalcEngine.formatDecimal(g.hoverX)}   ·   f${calc.activeFnIdx + 1}(x) = ${AeroCalcEngine.formatDecimal(res.value)}`;
        } else {
          traceEl.textContent = `x = ${AeroCalcEngine.formatDecimal(g.hoverX)}   ·   indéfini`;
        }
      } else {
        traceEl.textContent = `x = ${AeroCalcEngine.formatDecimal(g.hoverX)}   ·   y = ${AeroCalcEngine.formatDecimal(g.hoverY)}`;
      }
    } else {
      traceEl.textContent = 'Molette : zoomer · Glisser : déplacer · Double-clic : recentrer';
    }
  }

  // Graph mouse & wheel interactions
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomAtPoint(factor, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const g = calc.graph;
    g.dragging = true;
    g.dragStartX = e.clientX;
    g.dragStartY = e.clientY;
    g.dragOriginCX = g.centerX;
    g.dragOriginCY = g.centerY;
    canvas.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    drawGraph();
  });

  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const g = calc.graph;
    if (g.dragging) {
      g.centerX = g.dragOriginCX - (e.clientX - g.dragStartX) / g.ppu;
      g.centerY = g.dragOriginCY + (e.clientY - g.dragStartY) / g.ppu;
    } else {
      g.hoverX = g.centerX + (e.clientX - r.left - r.width / 2) / g.ppu;
      g.hoverY = g.centerY - (e.clientY - r.top - r.height / 2) / g.ppu;
    }
    drawGraph();
  });

  const stopDrag = e => {
    const g = calc.graph;
    if (!g.dragging) return;
    g.dragging = false;
    canvas.classList.remove('is-dragging');
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    drawGraph();
  };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('pointerleave', () => {
    if (!calc.graph.dragging) {
      calc.graph.hoverX = null;
      calc.graph.hoverY = null;
      drawGraph();
    }
  });
  canvas.addEventListener('dblclick', resetGraphView);

  const canvasRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (calc.mode === 'graph') scheduleGraphDraw();
  }) : null;
  if (canvasRO) canvasRO.observe(canvasWrap);

  // Observe light/dark theme toggle on <html> so graph repaints immediately
  const themeObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
        if (calc.mode === 'graph') {
          renderGraphDock();
          drawGraph();
        }
      })
    : null;
  if (themeObserver) themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // --- History Tape Renderer (Full scrollable list with Jamal thin hairlines) ---
  function renderTape() {
    tapeEl.replaceChildren();
    for (const item of calc.history) {
      const row = document.createElement('div');
      row.className = 'fx-tape-row';

      const exBtn = document.createElement('button');
      exBtn.type = 'button';
      exBtn.className = 'fx-tape-expr';
      renderMathInto(exBtn, item.expr);
      exBtn.title = 'Rappeler cette expression';
      exBtn.addEventListener('click', () => {
        exprInput.value = item.expr;
        exprInput.setSelectionRange(item.expr.length, item.expr.length);
        calc.committedError = null;
        updateLiveResult();
        exprInput.focus({ preventScroll: true });
      });

      const rsBtn = document.createElement('button');
      rsBtn.type = 'button';
      rsBtn.className = 'fx-tape-res';
      const valText = calc.exactMode ? item.exact : item.decimal;
      renderMathInto(rsBtn, valText);
      rsBtn.title = 'Insérer ce résultat';
      rsBtn.addEventListener('click', () => {
        insertToken(valText);
      });

      row.append(exBtn, rsBtn);
      tapeEl.appendChild(row);
    }
  }

  function syncUI() {
    const modeIdx = calc.mode === 'graph' ? 1 : calc.mode === 'eq' ? 2 : 0;
    modeSelector.synchroniser(modeIdx);
    const activeUnit = calc.mode === 'graph' ? calc.graphAngleMode : calc.angleMode;
    angleSelector.synchroniser(Math.max(0, ANGLE_MODES.indexOf(activeUnit)));

    btnSdQuick.classList.toggle('hidden', calc.mode === 'graph');
    btnSdQuick.textContent = calc.exactMode ? 'Exact' : 'Décimal';
    btnSdQuick.classList.toggle('is-active', !calc.exactMode);

    const hasMem = Math.abs(calc.mem) > 0;
    btnMemBadge.classList.toggle('hidden', !hasMem);
    if (hasMem) btnMemBadge.textContent = `M = ${AeroCalcEngine.formatDecimal(calc.mem)}`;

    btnClearHist.classList.toggle('hidden', calc.mode !== 'calc' || calc.history.length === 0);

    // Swap scientific labels cleanly in place when 2nde is active
    shiftBtn.classList.toggle('is-active', calc.shift);
    for (const item of swappableKeys) {
      if (item.isFracGlyph) {
        if (calc.shift) item.btn.textContent = item.secLabel;
        else item.btn.replaceChildren(buildFracKeyGlyph());
      } else if (item.isPowGlyph) {
        if (calc.shift) item.btn.textContent = item.secLabel;
        else item.btn.replaceChildren(buildPowKeyGlyph());
      } else {
        item.btn.textContent = calc.shift ? item.secLabel : item.label;
      }
    }
    if (ansOrEqBtn) {
      const isEqMode = calc.mode === 'eq';
      ansOrEqBtn.textContent = isEqMode ? '=' : 'Rép';
      ansOrEqBtn.title = isEqMode ? 'Insérer le signe égal (=)' : 'Insérer le résultat précédent (Rép)';
    }

    display.classList.toggle('hidden', calc.mode !== 'calc');
    graphView.classList.toggle('hidden', calc.mode !== 'graph');
    eqView.classList.toggle('hidden', calc.mode !== 'eq');

    const showKeypad = calc.mode === 'calc' || (calc.mode === 'graph' && calc.graphKeypadOpen) || (calc.mode === 'eq' && calc.eqKeypadOpen);
    keypad.classList.toggle('hidden', !showKeypad);
    btnToggleGPad.classList.toggle('is-active', calc.graphKeypadOpen);

    if (calc.mode === 'calc') {
      renderTape();
      updateLiveResult();
    } else if (calc.mode === 'graph') {
      renderGraphDock();
      scheduleGraphDraw();
    } else {
      const subIdx = Math.max(0, EQ_SUBMODES.findIndex(s => s.id === calc.eqSubMode));
      eqSubSelector.synchroniser(subIdx);
      syncEqControls();
      renderEqResults();
    }
  }

  renderGraphDock();
  syncUI();

  return () => {
    modeSelector.detruire();
    eqSubSelector.detruire();
    angleSelector.detruire();
    if (canvasRO) canvasRO.disconnect();
    if (themeObserver) themeObserver.disconnect();
    if (graphRaf) cancelAnimationFrame(graphRaf);
    shell.removeEventListener('keydown', onShellKeydown);
  };
}

// =============================================
// NOTES & EASELS APP (Jamal « verre noir »)
// =============================================
const notesSurfaceRefreshers = new Set();

function refreshAerologieNotesSurfaces() {
  for (const fn of notesSurfaceRefreshers) {
    try { fn(); } catch {}
  }
}

function getNotesMetaLabel(item) {
  if (!item) return '';
  if (item.kind === 'easel') {
    const count = (item.items || []).length;
    return count <= 1 ? `${count} carte` : `${count} cartes`;
  }
  const txt = (item.content || '').trim();
  if (!txt) return '0 mot';
  const words = txt.split(/\s+/).filter(Boolean).length;
  return words <= 1 ? `${words} mot` : `${words} mots`;
}

function mountNotesSurface(container) {
  const ui = {
    filter: 'all', // 'all' | 'note' | 'easel'
    search: '',
    activeId: (typeof activeStudioId !== 'undefined' && activeStudioId && state.notes.some(n => n.id === activeStudioId))
      ? activeStudioId
      : (state.notes[0]?.id || null)
  };

  if (!state.notes.length && typeof createStudioItem === 'function') {
    const created = createStudioItem('note', 'Nouvelle note', '');
    ui.activeId = created.id;
  }

  container.classList.add('aerologie-notes-host');

  const shell = document.createElement('div');
  shell.className = 'aero-notes-shell';

  // --- Left Sidebar ---
  const sidebar = document.createElement('aside');
  sidebar.className = 'an-sidebar';

  const actions = document.createElement('div');
  actions.className = 'an-actions';
  const btnNewNote = document.createElement('button');
  btnNewNote.type = 'button';
  btnNewNote.className = 'an-btn-primary';
  btnNewNote.textContent = '+ Note';
  const btnNewEasel = document.createElement('button');
  btnNewEasel.type = 'button';
  btnNewEasel.className = 'an-btn-glass';
  btnNewEasel.textContent = '+ Easel';
  actions.append(btnNewNote, btnNewEasel);

  const filterEl = document.createElement('div');
  filterEl.className = 'jam-selecteur an-filter-sel';
  filterEl.setAttribute('role', 'group');
  filterEl.setAttribute('aria-label', 'Filtrer les notes et Easels');
  const filterLens = document.createElement('span');
  filterLens.className = 'jam-selecteur__lentille';
  filterLens.setAttribute('aria-hidden', 'true');
  filterEl.appendChild(filterLens);
  for (const [val, lbl] of [['all', 'Tout'], ['note', 'Notes'], ['easel', 'Easels']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jam-selecteur__choix';
    b.dataset.notesFilter = val;
    b.textContent = lbl;
    filterEl.appendChild(b);
  }

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'an-search';
  searchInput.placeholder = 'Rechercher…';
  searchInput.spellcheck = false;
  searchInput.setAttribute('aria-label', 'Rechercher dans les notes');

  const listEl = document.createElement('div');
  listEl.className = 'an-list';

  sidebar.append(actions, filterEl, searchInput, listEl);

  // --- Right Main Workspace ---
  const main = document.createElement('section');
  main.className = 'an-main';

  const header = document.createElement('header');
  header.className = 'an-header';
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'an-title-input';
  titleInput.placeholder = 'Sans titre';
  titleInput.spellcheck = false;
  titleInput.setAttribute('aria-label', 'Titre de la note');

  const headerRight = document.createElement('div');
  headerRight.className = 'an-header-right';
  const metaEl = document.createElement('span');
  metaEl.className = 'an-meta';
  const btnCopy = document.createElement('button');
  btnCopy.type = 'button';
  btnCopy.className = 'fx-pill-btn an-copy-btn';
  btnCopy.textContent = 'Copier';
  headerRight.append(metaEl, btnCopy);
  header.append(titleInput, headerRight);

  const editor = document.createElement('textarea');
  editor.className = 'an-editor';
  editor.placeholder = 'Écrivez librement ici…';
  editor.setAttribute('aria-label', 'Contenu de la note');

  const easelWrap = document.createElement('div');
  easelWrap.className = 'an-easel-wrap hidden';
  const easelBar = document.createElement('div');
  easelBar.className = 'an-easel-toolbar';
  const mkTool = (label, fn, cls = 'an-btn-glass') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  easelBar.append(
    mkTool('+ Carte texte', () => {
      const cur = state.notes.find(n => n.id === ui.activeId && n.kind === 'easel');
      if (!cur) return;
      activeStudioId = cur.id;
      addCardToEasel({ type: 'text', text: '' });
      renderMain();
      renderList();
    }),
    mkTool('+ Onglet actif', () => {
      const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
      if (!tab) return showToast('Aucun onglet actif à épingler');
      const cur = state.notes.find(n => n.id === ui.activeId && n.kind === 'easel');
      if (!cur) return;
      activeStudioId = cur.id;
      addCardToEasel({ type: 'link', text: tab.title, url: tab.url });
      renderMain();
      renderList();
    }),
    mkTool('Capturer une zone', () => {
      if (typeof startRegionCapture === 'function') startRegionCapture();
    }, 'an-btn-primary')
  );
  const easelCanvas = document.createElement('div');
  easelCanvas.className = 'studio-easel-canvas an-easel-canvas';
  easelWrap.append(easelBar, easelCanvas);

  const emptyEl = document.createElement('div');
  emptyEl.className = 'an-empty hidden';
  emptyEl.textContent = 'Aucune note ne correspond à votre recherche.';

  main.append(header, editor, easelWrap, emptyEl);
  shell.append(sidebar, main);
  container.appendChild(shell);

  const getFiltered = () => {
    const q = ui.search.trim().toLowerCase();
    return state.notes.filter(item => {
      if (ui.filter !== 'all' && item.kind !== ui.filter) return false;
      if (!q) return true;
      return (item.title || '').toLowerCase().includes(q) || (item.content || '').toLowerCase().includes(q);
    });
  };

  function updateRowTitleOnly(item) {
    const row = listEl.querySelector(`.an-item[data-note-id="${item.id}"]`);
    if (row) {
      const t = row.querySelector('.an-item-title');
      if (t) t.textContent = item.title || 'Sans titre';
    }
  }

  function renderList() {
    listEl.replaceChildren();
    const filtered = getFiltered();
    if (!filtered.length) {
      const msg = document.createElement('div');
      msg.className = 'an-list-empty';
      msg.textContent = 'Aucun élément';
      listEl.appendChild(msg);
      return;
    }
    filtered.forEach(item => {
      const row = document.createElement('div');
      row.className = `an-item${item.id === ui.activeId ? ' is-active' : ''}`;
      row.dataset.noteId = item.id;

      const textWrap = document.createElement('div');
      textWrap.className = 'an-item-text';

      const t = document.createElement('strong');
      t.className = 'an-item-title';
      t.textContent = item.title || 'Sans titre';

      const sub = document.createElement('span');
      sub.className = 'an-item-sub';
      const kindLbl = item.kind === 'easel' ? 'Easel' : 'Note';
      const ago = typeof formatTimeAgo === 'function' ? formatTimeAgo(item.updatedAt || Date.now()) : '';
      const snippet = item.kind === 'easel'
        ? getNotesMetaLabel(item)
        : ((item.content || '').replace(/\s+/g, ' ').trim().slice(0, 42) || 'Vide');
      sub.textContent = ago ? `${kindLbl} · ${snippet} · ${ago}` : `${kindLbl} · ${snippet}`;

      textWrap.append(t, sub);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'an-item-del';
      del.title = 'Supprimer';
      del.setAttribute('aria-label', 'Supprimer');
      del.textContent = '×';
      del.addEventListener('click', e => {
        e.stopPropagation();
        state.notes = state.notes.filter(n => n.id !== item.id);
        if (ui.activeId === item.id) ui.activeId = state.notes[0]?.id || null;
        if (activeStudioId === item.id) activeStudioId = ui.activeId;
        saveNotes();
        if (document.getElementById('studio-overlay')?.classList.contains('show')) renderStudio();
        renderAll();
      });

      row.append(textWrap, del);
      row.addEventListener('click', () => {
        ui.activeId = item.id;
        activeStudioId = item.id;
        renderAll();
      });
      listEl.appendChild(row);
    });
  }

  function renderMain() {
    const filtered = getFiltered();
    let cur = state.notes.find(n => n.id === ui.activeId) || null;
    if ((!cur || (ui.filter !== 'all' && cur.kind !== ui.filter)) && filtered.length) {
      cur = filtered[0];
      ui.activeId = cur.id;
    }

    if (!cur) {
      header.classList.add('hidden');
      editor.classList.add('hidden');
      easelWrap.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    header.classList.remove('hidden');
    if (document.activeElement !== titleInput) titleInput.value = cur.title || '';
    metaEl.textContent = getNotesMetaLabel(cur);

    if (cur.kind === 'note') {
      editor.classList.remove('hidden');
      easelWrap.classList.add('hidden');
      btnCopy.classList.remove('hidden');
      if (document.activeElement !== editor) editor.value = cur.content || '';
    } else {
      editor.classList.add('hidden');
      easelWrap.classList.remove('hidden');
      btnCopy.classList.add('hidden');
      if (typeof renderEaselCards === 'function') renderEaselCards(cur, easelCanvas);
    }
  }

  const renderAll = () => {
    renderList();
    renderMain();
  };

  btnNewNote.addEventListener('click', () => {
    const item = createStudioItem('note', 'Nouvelle note', '');
    ui.activeId = item.id;
    if (ui.filter === 'easel') { ui.filter = 'all'; filterSelector.synchroniser(0); }
    renderAll();
    titleInput.focus();
    titleInput.select();
  });

  btnNewEasel.addEventListener('click', () => {
    const item = createStudioItem('easel', 'Nouvel Easel');
    ui.activeId = item.id;
    if (ui.filter === 'note') { ui.filter = 'all'; filterSelector.synchroniser(0); }
    renderAll();
    titleInput.focus();
    titleInput.select();
  });

  btnCopy.addEventListener('click', () => {
    const cur = state.notes.find(n => n.id === ui.activeId && n.kind === 'note');
    if (!cur) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(cur.content || '').then(() => showToast('Note copiée')).catch(() => {});
    }
  });

  searchInput.addEventListener('input', () => {
    ui.search = searchInput.value;
    renderAll();
  });

  titleInput.addEventListener('input', () => {
    const cur = state.notes.find(n => n.id === ui.activeId);
    if (!cur) return;
    cur.title = titleInput.value || 'Sans titre';
    cur.updatedAt = Date.now();
    saveNotes();
    updateRowTitleOnly(cur);
    if (document.getElementById('studio-overlay')?.classList.contains('show')) renderStudio();
  });

  editor.addEventListener('input', () => {
    const cur = state.notes.find(n => n.id === ui.activeId && n.kind === 'note');
    if (!cur) return;
    cur.content = editor.value;
    cur.updatedAt = Date.now();
    saveNotes();
    metaEl.textContent = getNotesMetaLabel(cur);
    const sub = listEl.querySelector(`.an-item[data-note-id="${cur.id}"] .an-item-sub`);
    if (sub) {
      const snippet = cur.content.replace(/\s+/g, ' ').trim().slice(0, 42) || 'Vide';
      sub.textContent = `Note · ${snippet}`;
    }
  });

  const filterValues = ['all', 'note', 'easel'];
  const filterSelector = mountJamalSelector(filterEl, 0, idx => {
    ui.filter = filterValues[idx] || 'all';
    renderAll();
  });

  const syncExternal = () => {
    if (activeStudioId && state.notes.some(n => n.id === activeStudioId)) {
      ui.activeId = activeStudioId;
    }
    renderAll();
  };
  notesSurfaceRefreshers.add(syncExternal);

  renderAll();
  return () => {
    filterSelector.detruire();
    notesSurfaceRefreshers.delete(syncExternal);
  };
}
