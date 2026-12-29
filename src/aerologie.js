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
    let settled = false;
    let timer = null;
    const done = val => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      resolve(val);
    };
    timer = setTimeout(() => done(undefined), 1200);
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
          done(canvas.toDataURL('image/png'));
        } catch {
          done(undefined);
        }
      };
      img.onerror = () => done(undefined);
      img.src = svgDataUrl;
    } catch {
      done(undefined);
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
  setTimeout(refreshAerologieShortcutStatuses, 350);
}


// =============================================
// PER-TAB ISOLATED APP WEBVIEWS (Dedicated Process · Split View Safe)
// =============================================
const aerologieSurfaces = new Map(); // tabId -> { appId, wv, ready, pendingPdf, visible }

function getHostThemePayload() {
  const root = document.documentElement;
  const light = root.classList.contains('theme-light');
  const cs = getComputedStyle(root);
  return {
    light,
    sidebarBg: (cs.getPropertyValue('--sidebar-bg') || '').trim(),
    accent: (cs.getPropertyValue('--accent') || '').trim()
  };
}

function buildEmbeddedAerologieUrl(appId) {
  const theme = getHostThemePayload();
  const base = new URL('src/pwa.html', window.location.href);
  base.searchParams.set('app', appId);
  base.searchParams.set('embedded', '1');
  base.searchParams.set('theme', theme.light ? 'light' : 'dark');
  if (theme.sidebarBg && /^#[0-9a-f]{3,8}$/i.test(theme.sidebarBg)) {
    base.searchParams.set('sb', theme.sidebarBg);
  }
  return base.href;
}

function syncThemeToWebview(rec) {
  if (!rec || !rec.wv || !rec.ready) return;
  try { rec.wv.send('aerologie-theme', getHostThemePayload()); } catch {}
}

function syncAerologieThemeToViews() {
  for (const rec of aerologieSurfaces.values()) {
    syncThemeToWebview(rec);
  }
}

function destroyAerologieSurface(tabId) {
  const rec = aerologieSurfaces.get(tabId);
  if (!rec) return;
  rec.ready = false;
  try { rec.wv?.remove(); } catch {}
  aerologieSurfaces.delete(tabId);
}

function createEmbeddedAerologieWebview(tabId, app) {
  const wv = document.createElement('webview');
  wv.className = 'aerologie-webview active-tab';
  wv.setAttribute('partition', 'persist:aero-interface');
  wv.dataset.aeroTabId = tabId;
  wv.dataset.appId = app.id;
  const rec = { appId: app.id, wv, ready: false, pendingPdf: null, visible: true };
  wv.addEventListener('ipc-message', e => {
    if (e.channel === 'aerologie-ready') {
      rec.ready = true;
      try { wv.send('aerologie-visibility', rec.visible); } catch {}
      syncThemeToWebview(rec);
      if (rec.pendingPdf) {
        const queued = rec.pendingPdf;
        rec.pendingPdf = null;
        try { wv.send('aerologie-open-pdf', queued); } catch {}
      }
    } else if (e.channel === 'aerologie-title') {
      const nextTitle = typeof e.args?.[0] === 'string' ? e.args[0].trim() : '';
      if (!nextTitle || typeof state === 'undefined' || !Array.isArray(state.tabs)) return;
      const liveTab = state.tabs.find(t => t.id === tabId);
      if (liveTab) {
        if (liveTab.title !== nextTitle) {
          liveTab.title = nextTitle;
          if (typeof updateTabDOM === 'function') updateTabDOM(liveTab);
          else if (typeof renderTabs === 'function') renderTabs();
        }
        if (typeof updatePaneHeader === 'function') {
          if (state.activeTabId?.left === tabId) updatePaneHeader('left');
          if (state.activeTabId?.right === tabId) updatePaneHeader('right');
        }
      }
    } else if (e.channel === 'aerologie-toast') {
      const msg = typeof e.args?.[0] === 'string' ? e.args[0] : '';
      if (msg && typeof showToast === 'function') showToast(msg);
    } else if (e.channel === 'aerologie-open-url') {
      const rawUrl = typeof e.args?.[0] === 'string' ? e.args[0].trim() : '';
      if (!rawUrl || rawUrl.length > 2048 || !/^https?:\/\//i.test(rawUrl)) return;
      if (typeof createNewTab === 'function') {
        const targetSide = typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left';
        const t = createNewTab(rawUrl, false, state.activeSpace);
        if (t && typeof selectTab === 'function') selectTab(t.id, targetSide);
      }
    }
  });
  wv.src = buildEmbeddedAerologieUrl(app.id);
  return rec;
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
      rec = createEmbeddedAerologieWebview(tab.id, app);
      panelEl.appendChild(rec.wv);
      aerologieSurfaces.set(tab.id, rec);
    } else if (rec.wv.parentElement !== panelEl) {
      rec.ready = false;
      panelEl.appendChild(rec.wv);
    }
    const wasVisible = rec.visible;
    rec.visible = true;
    rec.wv.className = 'aerologie-webview active-tab';
    rec.wv.inert = false;
    if (rec.ready && !wasVisible) {
      try { rec.wv.send('aerologie-visibility', true); } catch {}
    }
    panelEl.querySelector('.panel-placeholder')?.classList.add('hidden');
  }

  for (const [tid, rec] of aerologieSurfaces.entries()) {
    if (!visibleBuiltins.has(tid)) {
      const ownerTab = Array.isArray(state.tabs) ? state.tabs.find(t => t.id === tid) : null;
      const ownerApp = (ownerTab && isAerologieUrl(ownerTab.url)) ? getAerologieAppByUrl(ownerTab.url) : null;
      if (!ownerTab || !ownerApp || ownerApp.kind !== 'builtin' || ownerApp.id !== rec.appId) {
        destroyAerologieSurface(tid);
        continue;
      }
      const wasVisible = rec.visible;
      rec.visible = false;
      rec.wv.className = 'aerologie-webview offscreen-tab';
      rec.wv.inert = true;
      if (rec.ready && wasVisible) {
        try { rec.wv.send('aerologie-visibility', false); } catch {}
      }
    }
  }
}

// =============================================
// CROSS-APP BRIDGES (PDF, Notes, AI)
// =============================================
const notesSurfaceRefreshers = new Set();
function refreshAerologieNotesSurfaces() {
  for (const fn of notesSurfaceRefreshers) {
    try { fn(); } catch {}
  }
}

window.isLocalPdfFileUrl = function (url) {
  return typeof url === 'string' && /^file:\/\/.+\.pdf(?:$|[?#])/i.test(url);
};

window.fileUrlToLocalPdfPath = function (url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'file:') return '';
    let p = decodeURIComponent(u.pathname || '');
    if (/^\/[a-z]:\//i.test(p)) p = p.slice(1);
    return p;
  } catch {
    return '';
  }
};

window.openPdfInAerologie = function ({ filePath = '', name = '', bytes = null, panel = null, newTab = true, replaceTabId = null } = {}) {
  if (!filePath && !bytes) return null;
  const targetPanel = panel || (typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left');
  const displayTitle = name || (filePath ? filePath.split(/[\\/]/).pop() : 'Document.pdf');
  const allTabs = (typeof state !== 'undefined' && Array.isArray(state.tabs)) ? state.tabs : [];
  const currentTab = allTabs.find(t => t.id === state.activeTabId[targetPanel]) || null;

  let tab = null;
  const explicitTarget = replaceTabId ? allTabs.find(t => t.id === replaceTabId) || null : null;
  const reuseCurrent = !newTab && currentTab && (
    (typeof isNewTabUrl === 'function' && isNewTabUrl(currentTab.url)) ||
    currentTab.url === 'aero:pdf'
  );
  if (explicitTarget && typeof navigateTab === 'function') {
    tab = explicitTarget;
    tab.title = displayTitle;
    if (tab.url !== 'aero:pdf') navigateTab(tab.id, 'aero:pdf', targetPanel);
    if (typeof selectTab === 'function') selectTab(tab.id, targetPanel);
  } else if (reuseCurrent && typeof navigateTab === 'function') {
    tab = currentTab;
    if (tab.url !== 'aero:pdf') navigateTab(tab.id, 'aero:pdf', targetPanel);
  } else if (typeof createNewTab === 'function' && typeof selectTab === 'function') {
    tab = createNewTab('aero:pdf', false, state.activeSpace, displayTitle);
    selectTab(tab.id, targetPanel);
  }
  if (!tab) return null;

  const rec = aerologieSurfaces.get(tab.id);
  const payload = { filePath, name: displayTitle, bytes };
  if (rec && rec.appId === 'pdf') {
    if (rec.ready) {
      try { rec.wv.send('aerologie-open-pdf', payload); } catch { rec.pendingPdf = payload; }
    } else {
      rec.pendingPdf = payload;
    }
  }
  return tab;
};

window.getActivePdfTextForAi = async function (tabId) {
  const rec = aerologieSurfaces.get(tabId);
  if (!rec || rec.appId !== 'pdf' || !rec.ready) return '';
  try {
    return await rec.wv.executeJavaScript('window.getActivePdfTextForAi ? window.getActivePdfTextForAi("pwa_pdf") : ""');
  } catch {
    return '';
  }
};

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
