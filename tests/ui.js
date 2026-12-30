const {app, BrowserWindow, ipcMain, session, webContents} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'aero-test-'));
app.setPath('userData', profile);
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const uiWatchdog = setTimeout(() => { console.error('UI smoke tests timeout'); app.exit(1); }, 150000);
if (typeof uiWatchdog.unref === 'function') uiWatchdog.unref();
app.whenReady().then(async () => {
  app.on('web-contents-created', (_ev, contents) => {
    try { contents.setAudioMuted(true); } catch {}
  });
  for (const ses of [session.defaultSession, session.fromPartition('persist:aero-interface')]) {
    try {
      ses.setPermissionCheckHandler((_wc, permission) => permission !== 'notifications');
      ses.setPermissionRequestHandler((_wc, permission, cb) => cb(permission !== 'notifications'));
    } catch {}
  }
  session.defaultSession.webRequest.onBeforeRequest({urls: ['http://*/*','https://*/*']}, (_, done) => done({cancel:true}));
  const win = new BrowserWindow({show:false, width:1200,height:700,frame:false,webPreferences:{
    partition:'persist:aero-interface', sandbox:true, backgroundThrottling:false, webviewTag:true, preload:path.join(root, 'preload.js')
  }});
  const wc = win.webContents;
  try { wc.setAudioMuted(true); } catch {}
  require('../page-events')(wc);
  win.setOpacity(0.05);
  try { win.setIgnoreMouseEvents(true); } catch {}
  win.showInactive();
  const errors = [];
  wc.on('console-message', event => {if(event.level === 'error') errors.push(event.message)});
  const tabs = ['A','B','C'].map((id,i)=>({id,title:id,space:0,favorite:i===0,pinned:i===1,url:'about:blank'}));
  ipcMain.handle('load-tabs',()=>tabs);
  for(const name of ['load-history','load-spaces','load-folders','load-boosts','load-notes','load-downloads','list-extensions']) ipcMain.handle(name,()=>[]);
  let mockAiState = { apiKey: '', provider: 'gemini', model: 'gemini-2.5-flash', endpoint: '' };
  const isLocalMockProvider = p => p === 'ollama' || p === 'lmstudio';
  const getMockAiStatus = () => ({
    configured: Boolean(mockAiState.apiKey || isLocalMockProvider(mockAiState.provider)),
    hasKey: Boolean(mockAiState.apiKey),
    keyHint: mockAiState.apiKey ? (mockAiState.apiKey.slice(0, 4) + '••••' + mockAiState.apiKey.slice(-4)) : '',
    provider: mockAiState.provider,
    model: mockAiState.model,
    endpoint: mockAiState.endpoint,
    encrypted: true
  });
  ipcMain.handle('get-ai-status', () => getMockAiStatus());
  ipcMain.handle('save-ai-key', (_, { apiKey }) => {
    mockAiState.apiKey = String(apiKey || '').trim();
    return { ok: true, ...getMockAiStatus() };
  });
  ipcMain.handle('test-ai-connection', (_, overrides) => {
    const key = (overrides?.apiKey || mockAiState.apiKey || '').trim();
    if (!key && !isLocalMockProvider(overrides?.provider)) return { ok: false, offline: true, error: 'Aucune clé API.' };
    return { ok: true, answer: 'OK', model: overrides?.model || mockAiState.model, latencyMs: 42 };
  });
  ipcMain.handle('ai-tidy-tabs', (_, { tabs }) => ({
    ok: true,
    order: tabs.map(t => t.id).reverse(),
    categories: ['Dev', 'Médias']
  }));
  ipcMain.handle('ask-ai', (_, payload) => {
    if (!mockAiState.apiKey && !isLocalMockProvider(mockAiState.provider)) return { offline: true };
    if (payload?.mode === 'boost-css') return { ok: true, answer: '```css\nbody { background: #101218; }\n```' };
    return {
      ok: true,
      answer: '## Résumé\n- Point **clé** avec `code`\n<img src=x onerror=alert(1)>'
    };
  });
  ipcMain.handle('get-update-info',()=>({appVersion:'1.0.0',electronVersion:'45.8.2',chromeVersion:'156.0.8078.159',isPackaged:false,status:'up-to-date',availableVersion:null,latestElectron:'45.8.2',progress:0,message:''}));
  ipcMain.handle('check-for-updates',()=>({appVersion:'1.0.0',electronVersion:'45.8.2',chromeVersion:'156.0.8078.159',isPackaged:false,status:'available',availableVersion:null,latestElectron:'45.9.0',progress:0,message:''}));
  ipcMain.handle('load-settings',()=>({sidebarWidth:400}));
  ipcMain.handle('load-startup-bundle', () => ({ settings: { sidebarWidth: 400 }, spaces: [], folders: [], tabs }));
  ipcMain.handle('get-initial-stats',()=>({blockedCount:0}));
  ipcMain.handle('capture-rect', async (_, rect) => {
    try {
      const img = await wc.capturePage({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) });
      if (img && !img.isEmpty()) return img.toDataURL();
    } catch {}
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  });
  let mockVault = [];
  let mockWinHello = { available: false, status: 'NotConfiguredForUser', unlocked: false, nextResult: 'Verified' };
  const serializeMockVault = () => mockVault.map(item =>
    (mockWinHello.available && !mockWinHello.unlocked) ? { ...item, password: '', locked: true } : { ...item, locked: false }
  );
  ipcMain.handle('get-win-hello-status', () => ({
    available: mockWinHello.available,
    status: mockWinHello.status,
    enabled: true,
    autofillProtected: false,
    unlocked: mockWinHello.unlocked,
    unlockedUntil: mockWinHello.unlocked ? Date.now() + 120000 : 0
  }));
  ipcMain.handle('unlock-password-vault', () => {
    if (!mockWinHello.available) return { ok: true, status: mockWinHello.status, unavailable: true, unlockedUntil: 0, list: serializeMockVault() };
    if (mockWinHello.nextResult !== 'Verified') return { ok: false, status: mockWinHello.nextResult };
    mockWinHello.unlocked = true;
    return { ok: true, status: 'Verified', unlockedUntil: Date.now() + 120000, list: serializeMockVault() };
  });
  ipcMain.handle('reveal-password', (_, data) => {
    const entry = mockVault.find(x => x.id === data?.id);
    if (!entry) return { ok: false, status: 'NotFound' };
    if (!mockWinHello.available) return { ok: true, status: mockWinHello.status, password: entry.password, unlockedUntil: 0 };
    if (!mockWinHello.unlocked) {
      if (mockWinHello.nextResult !== 'Verified') return { ok: false, status: mockWinHello.nextResult };
      mockWinHello.unlocked = true;
    }
    return { ok: true, status: 'Verified', password: entry.password, unlockedUntil: Date.now() + 120000 };
  });
  ipcMain.handle('lock-password-vault', () => { mockWinHello.unlocked = false; return { ok: true }; });
  ipcMain.handle('__test-set-win-hello', (_, cfg) => { Object.assign(mockWinHello, cfg); return mockWinHello; });
  ipcMain.handle('load-passwords', () => serializeMockVault());
  ipcMain.handle('save-password', (_, input) => {
    const now = Date.now();
    let entry = input.id ? mockVault.find(x => x.id === input.id) : mockVault.find(x => x.host === input.host && x.username === input.username);
    if (entry) Object.assign(entry, input, { updatedAt: now });
    else { entry = { ...input, id: 'pwd_' + Math.random().toString(36).slice(2, 8), updatedAt: now }; mockVault.unshift(entry); }
    const ser = serializeMockVault();
    return { entry: ser.find(x => x.id === entry.id), list: ser };
  });
  ipcMain.handle('delete-password', (_, id) => { mockVault = mockVault.filter(x => x.id !== id); return { ok: true, list: serializeMockVault() }; });
  ipcMain.handle('fill-guest-password',()=>({ ok: true }));
  let lastDevToolsAttach = null;
  ipcMain.handle('attach-devtools',(_,data)=>{ lastDevToolsAttach = data; return { ok: true }; });
  ipcMain.handle('detach-devtools',()=>({ ok: true }));
  ipcMain.handle('open-detached-devtools',()=>({ ok: true }));
  ipcMain.handle('get-media-state',()=>({ hasMedia: true, hasVideo: true, playing: true, paused: false, muted: false, currentTime: 42, duration: 120, title: 'Midnight City', artist: 'M83', artwork: '', isPip: false }));
  ipcMain.handle('media-control',(_,data)=>({ ok: true, playing: data.action === 'toggle-play' ? false : true }));
  let lastPipMeta = null;
  ipcMain.handle('toggle-pip',()=>true);
  const mockFavPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  ipcMain.handle('resolve-site-favicon',(_, targetUrl)=>(typeof targetUrl === 'string' && targetUrl.startsWith('https://fav-resolve.test/')) ? mockFavPng : null);
  const mockAeroShortcuts = {
    calculatrice: { startMenu: false, desktop: false },
    musique: { startMenu: false, desktop: false },
    notes: { startMenu: false, desktop: false }
  };
  let lastLaunchedAeroApp = null;
  ipcMain.handle('get-aerologie-shortcuts', () => ({ ...mockAeroShortcuts }));
  ipcMain.handle('set-aerologie-shortcut', (_, { appId, location, enabled }) => {
    if (!mockAeroShortcuts[appId]) return { ok: false };
    if (location === 'start-menu' || location === 'both') mockAeroShortcuts[appId].startMenu = Boolean(enabled);
    if (location === 'desktop' || location === 'both') mockAeroShortcuts[appId].desktop = Boolean(enabled);
    return { ok: true, appId, ...mockAeroShortcuts[appId] };
  });
  let lastKeepActiveCall = null;
  ipcMain.handle('get-default-browser-status', () => ({ isDefault: false }));
  ipcMain.handle('set-default-browser', () => ({ ok: true, isDefault: false }));
  ipcMain.handle('get-download-dir', () => ({ path: 'C:\\Users\\test\\Downloads', defaultPath: 'C:\\Users\\test\\Downloads', isCustom: false }));
  ipcMain.handle('pick-download-dir', () => ({ canceled: true }));
  ipcMain.handle('delete-download-file', (_, id) => ({ ok: true, id, deletedFile: true }));
  ipcMain.handle('remove-download-entry', (_, id) => ({ ok: true, id }));
  ipcMain.handle('clear-downloads', () => ({ ok: true, list: [] }));
  ipcMain.handle('pdf-download-file', (_, data) => ({ ok: true, path: 'C:\\Users\\test\\Downloads\\' + (data?.name || 'Document.pdf'), name: data?.name || 'Document.pdf' }));
  const mockOpenNewWindowCalls = [];
  ipcMain.on('open-new-window', (_, payload) => { mockOpenNewWindowCalls.push(payload); });
  ipcMain.handle('search-suggestions', () => []);
  ipcMain.handle('export-bookmarks-html', () => ({ ok: true, filePath: 'C:\\Users\\test\\aero-favoris.html' }));
  ipcMain.handle('detect-guest-language', () => ({ lang: 'en' }));
  let mockFullCaptureCalls = 0;
  ipcMain.handle('capture-full-page', () => { mockFullCaptureCalls++; return { ok: true, filePath: 'C:\\Users\\test\\capture.png', copied: true }; });
  ipcMain.handle('weather-search', () => ({ ok: true, results: [{ name: 'Lyon', admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.75, longitude: 4.85 }] }));
  ipcMain.handle('weather-locate', () => ({
    ok: true,
    city: { name: 'Créteil', country: 'France', latitude: 48.79, longitude: 2.47, isCurrentLocation: true }
  }));
  ipcMain.handle('weather-forecast', () => ({
    ok: true,
    timezone: 'Europe/Paris',
    current: { temp: 12, feelsLike: 10, humidity: 60, windSpeed: 11, uvIndex: 2, isDay: true, code: 0, label: 'Ciel dégagé', icon: 'sun' },
    hourly: [{ time: '2026-12-29T15:00', temp: 12, code: 0, label: 'Ciel dégagé', icon: 'sun', precipProb: 0 }],
    daily: [{ date: '2026-12-29', min: 5, max: 13, code: 0, label: 'Ciel dégagé', icon: 'sun', precipProb: 0 }]
  }));
  // Mock PWA IPCs for isolated embedded Aérologie <webview> apps
  let mockPwaNotes = [];
  ipcMain.handle('pwa-load-notes', () => mockPwaNotes);
  ipcMain.on('pwa-save-notes', (_ev, notes) => {
    if (Array.isArray(notes)) {
      mockPwaNotes = notes;
      try { wc.send('notes-synced', notes); } catch {}
    }
  });
  ipcMain.handle('pwa-pdf-get-printers', () => []);
  ipcMain.handle('pwa-pdf-download-file', (_, data) => ({ ok: true, path: 'C:\\Users\\test\\Downloads\\' + (data?.name || 'Document.pdf'), name: data?.name || 'Document.pdf' }));
  ipcMain.handle('pwa-weather-search', () => ({ ok: true, results: [{ name: 'Lyon', admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.75, longitude: 4.85 }] }));
  ipcMain.handle('pwa-weather-locate', () => ({ ok: true, city: { name: 'Créteil', country: 'France', latitude: 48.79, longitude: 2.47, isCurrentLocation: true } }));
  ipcMain.handle('pwa-weather-forecast', () => ({
    ok: true,
    timezone: 'Europe/Paris',
    current: { temp: 12, feelsLike: 10, humidity: 60, windSpeed: 11, uvIndex: 2, isDay: true, code: 0, label: 'Ciel dégagé', icon: 'sun' },
    hourly: [{ time: '2026-12-29T15:00', temp: 12, code: 0, label: 'Ciel dégagé', icon: 'sun', precipProb: 0 }],
    daily: [{ date: '2026-12-29', min: 5, max: 13, code: 0, label: 'Ciel dégagé', icon: 'sun', precipProb: 0 }]
  }));
  const mockTranslateCalls = [];
  ipcMain.handle('translate-guest-page', (_, data) => {
    mockTranslateCalls.push(['page', data]);
    return { ok: true, translatedCount: 12, detectedLang: 'en', targetLang: data.targetLang };
  });
  ipcMain.handle('restore-guest-translation', (_, data) => {
    mockTranslateCalls.push(['restore', data]);
    return { ok: true, active: data.mode === 'translated', restoredCount: 12 };
  });
  ipcMain.handle('translate-text', (_, data) => {
    mockTranslateCalls.push(['text', data]);
    return { ok: true, text: `Bonjour le monde (${data.targetLang})`, detectedLang: 'en', targetLang: data.targetLang };
  });
  ipcMain.handle('set-tab-keep-active', (_, data) => {
    lastKeepActiveCall = data;
    return { ok: true, enabled: Boolean(data?.enabled) };
  });
  ipcMain.handle('launch-aerologie-window', (_, { appId }) => {
    lastLaunchedAeroApp = appId;
    return { ok: true };
  });
  ipcMain.handle('import-detect-browsers', async () => {
    const imp = require('../browser-importer');
    const list = await imp.detectInstalledBrowsers();
    const exeMap = await imp.extractWindowsExeIcons(list.map(s => s._internalPaths?.exePath).filter(Boolean));
    const icons = list.map(src => {
      try {
        const ip = src._internalPaths || {};
        if (ip.iconPath && fs.existsSync(ip.iconPath)) {
          let img = require('electron').nativeImage.createFromPath(ip.iconPath);
          if (!img.isEmpty()) {
            const sz = img.getSize();
            if (sz.width > 64 || sz.height > 64) img = img.resize({ width: 64, height: 64, quality: 'best' });
            return img.toDataURL();
          }
        }
        if (ip.exePath) return exeMap.get(ip.exePath.toLowerCase()) || '';
      } catch {}
      return '';
    });
    const realSources = list.map((src, i) => ({
      id: src.id,
      browserId: src.browserId,
      browserName: src.browserName,
      profileName: src.profileName,
      kind: src.kind,
      diaEncryptedNotice: Boolean(src.diaEncryptedNotice),
      iconDataUrl: icons[i] || '',
      capabilities: { ...src.capabilities }
    }));
    // Prepend deterministic mock Arc/Dia IDs only when testing without preview, or append real detected browsers for preview
    if (process.env.AERO_IMPORTER_PREVIEW && realSources.length) {
      return { ok: true, sources: realSources };
    }
    return {
      ok: true,
      sources: [
        {
          id: 'arc_mock',
          browserId: 'arc',
          browserName: 'Arc',
          profileName: '2 espaces',
          kind: 'arc',
          diaEncryptedNotice: false,
          iconDataUrl: mockFavPng,
          capabilities: { spaces: true, favorites: true, folders: true, openTabs: true, history: true, passwords: false }
        },
        {
          id: 'dia_mock',
          browserId: 'dia',
          browserName: 'Dia',
          profileName: 'Profil principal',
          kind: 'dia',
          diaEncryptedNotice: true,
          iconDataUrl: mockFavPng,
          capabilities: { spaces: false, favorites: false, folders: false, openTabs: false, history: true, passwords: false }
        }
      ]
    };
  });
  ipcMain.handle('import-preview-source', (_, { sourceId }) => {
    if (sourceId === 'dia_mock') {
      return {
        ok: true,
        sourceId: 'dia_mock',
        browserId: 'dia',
        browserName: 'Dia',
        profileName: 'Profil principal',
        kind: 'dia',
        diaEncryptedNotice: true,
        stats: { spaces: 0, favorites: 0, folders: 0, subfolders: 0, pinnedTabs: 0, openTabs: 0, history: 42, passwords: 0 },
        spaceList: []
      };
    }
    return {
      ok: true,
      sourceId: 'arc_mock',
      browserId: 'arc',
      browserName: 'Arc',
      profileName: '2 espaces',
      kind: 'arc',
      diaEncryptedNotice: false,
      stats: { spaces: 2, favorites: 1, folders: 2, subfolders: 1, pinnedTabs: 2, openTabs: 1, history: 1, passwords: 0 },
      spaceList: [
        { name: 'Arc Perso', icon: '🌿', color: '#10b981', bgColor: '#1b2d26', folders: 2, subfolders: 1, tabs: 2, favorites: 1, openTabs: 1 },
        { name: 'Arc Work', icon: '💼', color: '#6366f1', bgColor: '#23223b', folders: 0, subfolders: 0, tabs: 0, favorites: 0, openTabs: 0 }
      ]
    };
  });
  ipcMain.handle('import-execute', () => ({
    ok: true,
    payload: {
      spaces: [
        { name: 'Arc Perso', icon: '🌿', color: '#10b981', rgb: '16,185,129', bgColor: '#1b2d26' },
        { name: 'Arc Work', icon: '💼', color: '#6366f1', rgb: '99,102,241', bgColor: '#23223b' }
      ],
      folders: [
        { tempId: 'tmp_f1', name: 'Études', spaceIndex: 0, collapsed: false },
        { tempId: 'tmp_f2', name: 'Crypto', parentTempId: 'tmp_f1', spaceIndex: 0, collapsed: false }
      ],
      favorites: [
        { title: 'GitHub Arc', url: 'https://github.com/arc-import-test', spaceIndex: 0 }
      ],
      pinnedTabs: [
        { title: 'Cours Crypto', url: 'https://example.org/crypto-arc', folderTempId: 'tmp_f2', spaceIndex: 0 },
        { title: 'Portail Études', url: 'https://example.org/etudes-arc', folderTempId: 'tmp_f1', spaceIndex: 0 }
      ],
      openTabs: [
        { title: 'Article du jour', url: 'https://example.org/today-arc', spaceIndex: 0 }
      ],
      history: [
        { title: 'Historique Arc', url: 'https://example.org/history-arc', timestamp: Date.now() - 5000 }
      ]
    },
    stats: { spaces: 2, folders: 2, subfolders: 1, favorites: 1, pinnedTabs: 2, openTabs: 1, history: 1, passwords: 0 }
  }));
  function buildSamplePdfBytes() {
    const enc = s => Buffer.from(s, 'latin1');
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>\nendobj\n',
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
    ];
    const s1 = 'BT /F1 28 Tf 64 700 Td (Guide Aero PDF) Tj 0 -40 Td /F1 14 Tf (Lecteur integre haute vitesse avec recherche et mode OLED.) Tj 0 -28 Td (Mot cle : Aerologie) Tj ET';
    const s2 = 'BT /F1 24 Tf 64 700 Td (Page 2 - Resume IA) Tj 0 -38 Td /F1 14 Tf (Aero IA peut lire et resumer ce document ouvert.) Tj 0 -28 Td (Mot cle : Aerologie) Tj ET';
    objects.push(`6 0 obj\n<< /Length ${s1.length} >>\nstream\n${s1}\nendstream\nendobj\n`);
    objects.push(`7 0 obj\n<< /Length ${s2.length} >>\nstream\n${s2}\nendstream\nendobj\n`);
    const parts = [enc('%PDF-1.4\n')];
    const offsets = [0];
    let pos = parts[0].length;
    for (const obj of objects) {
      offsets.push(pos);
      const b = enc(obj);
      parts.push(b);
      pos += b.length;
    }
    const xrefPos = pos;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    parts.push(enc(xref + trailer));
    return Buffer.concat(parts);
  }
  ipcMain.handle('pdf-read-file', (_, payload) => {
    const filePath = String(payload?.filePath || '');
    if (filePath.includes('2526-SM503M-DE.pdf')) {
      return { ok: true, bytes: buildSamplePdfBytes(), name: '2526-SM503M-DE.pdf', path: filePath, size: 144384 };
    }
    return { ok: false, error: 'not-found' };
  });
  ipcMain.handle('pwa-pdf-read-file', (_, payload) => {
    const filePath = String(payload?.filePath || '');
    if (filePath.includes('2526-SM503M-DE.pdf')) {
      return { ok: true, bytes: buildSamplePdfBytes(), name: '2526-SM503M-DE.pdf', path: filePath, size: 144384 };
    }
    return { ok: false, error: 'not-found' };
  });
  ipcMain.on('sync-pip-meta',(_,data)=>{ lastPipMeta = data; });
  ipcMain.on('update-devtools-bounds',()=>{});
  await win.loadFile(path.join(root,'index.html'));
  const run = script => wc.executeJavaScript(script);
  async function waitForAeroWc(appId, timeoutMs = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const id = await run(`(() => {
        const w = document.querySelector('#left-panel webview.aerologie-webview[data-app-id=${JSON.stringify(appId)}]:not(.offscreen-tab)');
        if (!w || typeof w.getWebContentsId !== 'function') return 0;
        try { return w.getWebContentsId() || 0; } catch { return 0; }
      })()`);
      if (id > 0) {
        const gwc = webContents.fromId(id);
        if (gwc && !gwc.isDestroyed()) {
          const ready = await gwc.executeJavaScript(`Boolean(document.querySelector('.aerologie-surface[data-app-id=${JSON.stringify(appId)}]'))`).catch(() => false);
          if (ready) return gwc;
        }
      }
      await wait(60);
    }
    throw new Error('Timed out waiting for isolated Aérologie webview: ' + appId);
  }
  const runInAero = async (appId, script) => {
    const gwc = await waitForAeroWc(appId);
    return await gwc.executeJavaScript(script);
  };
  await wait(500);
  const width = () => run('document.querySelector("#sidebar").offsetWidth');
  const box = selector => run('document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect().toJSON()');
  async function drag(from,to,dx) {
    const a=await box(from), b=await box(to);
    const x=Math.floor(a.x+a.width/2),y=Math.floor(a.y+a.height/2);
    const end=dx ? x+dx : Math.floor(b.x+b.width/2);
    const bottom=dx ? y : Math.floor(b.y+b.height*.8);
    wc.sendInputEvent({type:'mouseMove',x,y});
    await wait(60);
    wc.sendInputEvent({type:'mouseDown',modifiers:['leftButtonDown'],x,y,button:'left',clickCount:1});
    await wait(30);
    for (let step=1;step<=4;step++) {
      wc.sendInputEvent({type:'mouseMove', x:Math.round(x+(end-x)*step/4), y:Math.round(y+(bottom-y)*step/4), modifiers:['leftButtonDown'],button:'left'});
      await wait(50);
    }
    wc.sendInputEvent({type:'mouseUp',x:end,y:bottom,button:'left',clickCount:1});
    await wait(250);
  }
  async function dragExpect(from,to,dx,read,expected,reset) {
    // Synthetic mouse input can be dropped on a busy machine: retry before asserting.
    for (let attempt=0; attempt<4; attempt++) {
      if (reset) await reset();
      await drag(from,to,dx);
      if (await read() === expected) return;
      await wait(200);
    }
    assert.equal(await read(), expected);
  }
  async function settle(expression, expected) {
    // CSS transitions run longer when the machine is busy: poll instead of a fixed wait.
    for (let i=0; i<30 && await run(expression) !== expected; i++) await wait(100);
    assert.equal(await run(expression), expected);
  }
  console.log('Initial', await width(),errors);
  assert.equal(await width(),400);
  const startupCheck = await run(`(() => {
    const sel = document.getElementById('setting-startup-behavior');
    const opts = sel ? [...sel.options].map(o => o.value) : [];
    const autoWebviews = document.querySelectorAll('webview:not(.aero-spare-webview):not(.aerologie-webview)').length;
    const ntpVisible = !document.getElementById('aero-ntp')?.classList.contains('hidden');
    return { opts, val: sel?.value, autoWebviews, ntpVisible };
  })()`);
  assert.deepEqual(startupCheck, {
    opts: ['ntp', 'clean', 'restore'],
    val: 'ntp',
    autoWebviews: 0,
    ntpVisible: true
  });
  win.setSize(800,600);
  await wait(400);
  assert.ok(Math.abs(await width() - await run('innerWidth * .38')) <= 1);
  win.setSize(1200,700);
  await settle('document.querySelector("#sidebar").offsetWidth', 400);
  await dragExpect('#sidebar-resizer','#sidebar-resizer',-80,width,320,()=>run("state.settings.sidebarWidth=400;document.documentElement.style.setProperty('--sidebar-width','400px')"));
  await run("const align=document.querySelector('#setting-sidebar-alignment'); align.value='right'; align.dispatchEvent(new Event('change'))");
  await dragExpect('#sidebar-resizer','#sidebar-resizer',60,width,260,()=>run("state.settings.sidebarWidth=320;document.documentElement.style.setProperty('--sidebar-width','320px')"));
  console.log('Resize OK');
  const order = selector => run('Array.from(document.querySelectorAll("'+selector+' [data-id]"), el=>el.dataset.id).join("")');
  if (process.env.AERO_PREVIEW) fs.writeFileSync(process.env.AERO_PREVIEW,(await wc.capturePage({x:940,y:0,width:260,height:700})).toPNG());
  await dragExpect('.fav-item','#today-tabs-section',undefined,()=>order('#today-tabs-list'),'CA');
  await dragExpect('[data-id="C"].tab-item','[data-id="A"].tab-item',undefined,()=>order('#today-tabs-list'),'AC');
  await dragExpect('[data-id="A"].tab-item','#pinned-tabs-section',undefined,()=>order('#pinned-tabs-list'),'BA');
  await dragExpect('[data-id="B"].tab-item','#favorites-grid',undefined,()=>order('#favorites-grid'),'B');
  await run("document.querySelector('.fav-item').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));document.querySelector('[data-action=today]').click()");
  assert.equal(await order('#today-tabs-list'),'CB');
  await dragExpect('[data-id="C"].tab-item','#favorites-grid',undefined,()=>order('#favorites-grid'),'C');
  console.log('Drag and context menu OK');
  // Verify Split View merged pill, right-half focus, and drag out of split pill
  await run("moveTab('A', null, 'today'); moveTab('B', null, 'today'); selectTab('A', 'left'); toggleSplitView()");
  assert.equal(await run("!!document.querySelector('.split-tab-item')"), true);
  assert.equal(await run("getFocusedPanel()"), 'right');
  await run("document.querySelector('.split-tab-half.left-half').click()");
  assert.equal(await run("getFocusedPanel()"), 'left');
  await drag('.split-tab-half.right-half', '#favorites-grid');
  assert.equal([...await order('#favorites-grid')].sort().join(''), 'BC');
  await run("closePanel('left'); switchSpace(1); switchSpace(0); toggleSidebar()");
  assert.equal(await width(),0);
  await settle("getComputedStyle(document.querySelector('#content-area')).paddingRight", '42px');
  await run("{ const a=document.querySelector('#setting-sidebar-alignment'); a.value='left'; a.dispatchEvent(new Event('change')); }");
  await settle("getComputedStyle(document.querySelector('#content-area')).paddingLeft", '42px');
  await run("{ const a=document.querySelector('#setting-sidebar-alignment'); a.value='right'; a.dispatchEvent(new Event('change')); }");
  await run('toggleSidebar()');
  assert.equal(await width(),260);
  // Verify Ctrl+L (editAddress = true) navigates active tab in-place instead of creating a duplicate tab
  const countBefore = await run('state.tabs.length');
  await run("{ openCommandBar(true); const inp=document.querySelector('#command-input'); inp.value='https://example.org/updated'; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'})); }");
  assert.equal(await run('state.tabs.length'), countBefore);
  assert.equal(await run("state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]).url"), 'https://example.org/updated');
  // Verify Pinned Folders, Pinned URL Reset, 3-pane Split View, Restore Closed Tab, Notes/Easels & Arc Max
  await run("{ const f = createFolder('Docs', 0); moveTab('A', null, 'pinned', false, f.id); }");
  assert.equal(await run("document.querySelectorAll('#pinned-tabs-list .folder-group').length"), 1);
  await run("{ const t = state.tabs.find(x => x.id === 'A'); t.pinnedUrl = 'about:blank'; t.url = 'https://example.org/away'; renderTabs(); }");
  assert.equal(await run("!!document.querySelector('#pinned-tabs-list .tab-reset-btn')"), true);
  await run("resetToPinnedUrl('A')");
  assert.equal(await run("state.tabs.find(x => x.id === 'A').url"), 'about:blank');
  await run("{ createNewTab('about:blank', false, 0, 'D'); createNewTab('about:blank', false, 0, 'E'); createNewTab('about:blank', false, 0, 'F'); selectTab(state.tabs.find(t=>t.title==='D').id, 'left'); toggleSplitView(); addSplitPane(); }");
  assert.equal(await run("state.paneCount"), 3);
  assert.equal(await run("document.querySelectorAll('.split-tab-item .split-tab-half').length"), 3);
  await run("{ closePanel('pane3'); setSplitVisible(false); }");
  await run("{ const temp = createNewTab('https://example.org/recoverable', false, 0, 'Recover'); closeTab(temp.id); restoreClosedTab(); }");
  assert.equal(await run("state.tabs.some(t => t.url === 'https://example.org/recoverable')"), true);
  assert.equal((await run("answerQuestionOnText('Que fait Aero ?', 'Aero est un navigateur rapide inspiré par Arc avec gestion avancée des espaces. Il protège votre vie privée.')")).includes('Aero'), true);
  await run("{ createStudioItem('note', 'Ma note', 'Contenu'); createStudioItem('easel', 'Mon tableau'); openStudio('easel'); closeStudio(); tidyOpenTabs(); }");
  assert.equal(await run("state.notes.length"), 2);
  assert.equal(await run("!!document.querySelector('#space-tabs-divider')"), true);
  // Verify Arc fluid full-tab drag + live sibling displacement across 2px gaps (and compact morph in top favorites)
  const gapCoords = await run(`(() => {
    const items = [...document.querySelectorAll('#today-tabs-list .tab-item:not(.split-tab-item)')];
    const r0 = items[0].getBoundingClientRect();
    const r1 = items[1].getBoundingClientRect();
    const r2 = items[2].getBoundingClientRect();
    const fav = document.getElementById('favorites-grid').getBoundingClientRect();
    return {
      x: Math.round(r2.left + r2.width / 2),
      startY: Math.round(r2.top + r2.height / 2),
      gapY: Math.round((r0.bottom + r1.top) / 2),
      favX: Math.round(fav.left + fav.width / 2),
      favY: Math.round(fav.top + fav.height / 2)
    };
  })()`);
  wc.sendInputEvent({ type: 'mouseMove', x: gapCoords.x, y: gapCoords.startY });
  await wait(40);
  wc.sendInputEvent({ type: 'mouseDown', x: gapCoords.x, y: gapCoords.startY, button: 'left', modifiers: ['leftButtonDown'], clickCount: 1 });
  await wait(30);
  wc.sendInputEvent({ type: 'mouseMove', x: gapCoords.x, y: gapCoords.startY - 12, button: 'left', modifiers: ['leftButtonDown'] });
  await wait(30);
  wc.sendInputEvent({ type: 'mouseMove', x: gapCoords.x, y: gapCoords.gapY, button: 'left', modifiers: ['leftButtonDown'] });
  await wait(60);
  const fluidState = await run(`(() => {
    const items = [...document.querySelectorAll('#today-tabs-list .tab-item:not(.split-tab-item)')];
    const ghost = document.querySelector('.tab-preview');
    return {
      fullPill: Boolean(ghost && !ghost.classList.contains('is-compact') && ghost.querySelector('.tab-title')?.textContent),
      shift0: Number(items[0].dataset.shiftY || 0),
      shift1: Number(items[1].dataset.shiftY || 0),
      sourceHidden: items[2].classList.contains('dragging-tab')
    };
  })()`);
  assert.equal(fluidState.fullPill, true);
  assert.equal(fluidState.shift0, 0);
  assert.equal(fluidState.shift1 > 30, true);
  assert.equal(fluidState.sourceHidden, true);
  wc.sendInputEvent({ type: 'mouseMove', x: gapCoords.favX, y: gapCoords.favY, button: 'left', modifiers: ['leftButtonDown'] });
  await wait(40);
  assert.equal(await run("document.querySelector('.tab-preview')?.classList.contains('is-compact')"), true);
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  wc.sendInputEvent({ type: 'mouseUp', x: gapCoords.favX, y: gapCoords.favY, button: 'left', clickCount: 1 });
  await wait(50);
  assert.equal(await run("(() => { const g = buildTabGhost('A', 220, true); return g.classList.contains('is-compact') && Boolean(g.querySelector('img, svg')); })()"), true);
  // Verify rebuilt Animelink Liquid-Glass two-column Preferences UI (capsule dock, master-detail panel, swatches, search)
  await run("openSettingsModal('appearance')");
  if (process.env.AERO_SETTINGS_PREVIEW) {
    await run("{ const m = document.getElementById('settings-modal'); const f = m.querySelector('.reglages-fenetre'); m.style.transition = 'none'; f.style.transition = 'none'; m.offsetHeight; }");
    await wait(120);
    fs.mkdirSync(path.dirname(process.env.AERO_SETTINGS_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_SETTINGS_PREVIEW, (await wc.capturePage()).toPNG());
    await run("{ const m = document.getElementById('settings-modal'); const f = m.querySelector('.reglages-fenetre'); m.style.transition = ''; f.style.transition = ''; }");
  }
  const prefsCheck = await run(`(() => {
    document.querySelector('.theme-swatch-btn[data-color="#1f2f3f"]').click();
    const hex = document.getElementById('setting-sidebar-hex').textContent;
    const spacesCount = document.querySelectorAll('#settings-spaces-list .settings-space-row').length;
    document.querySelector('[data-pills-for="setting-sidebar-alignment"] [data-value="left"]').click();
    const alignLeft = state.settings.sidebarAlignment === 'left';
    const search = document.getElementById('settings-search-input');
    search.value = 'user-agent';
    search.dispatchEvent(new Event('input'));
    const advVisible = document.querySelector('.prefs-pane[data-pane="advanced"]').classList.contains('active');
    search.value = '';
    search.dispatchEvent(new Event('input'));
    document.getElementById('close-settings-btn').click();
    return { hex, spacesCount, alignLeft, advVisible };
  })()`);
  assert.deepEqual(prefsCheck, { hex: '#1F2F3F', spacesCount: 3, alignLeft: true, advVisible: true });
  // Verify Tjrs (0) replaced 1 an (8760), independent per-space bgColor, custom emoji picker, full-width spaces bar, borderless deduplicated toasts, and adaptive command bar
  const extraCheck = await run(`(() => {
    const archiveOpts = [...document.querySelectorAll('#setting-archive-time option')].map(o => ({ v: o.value, t: o.textContent }));
    const hasTjrs = archiveOpts.some(o => o.v === '0' && o.t === 'Tjrs');
    const has8760 = archiveOpts.some(o => o.v === '8760');

    const space0Bg = SPACES[0].bgColor;
    switchSpace(1);
    const space1Bg = SPACES[1].bgColor;
    const appliedBg1 = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim().toLowerCase();

    openEmojiModal(1);
    document.getElementById('emoji-custom-input').value = '🦊';
    document.getElementById('emoji-confirm-btn').click();
    const emojiSet = SPACES[1].icon === '🦊';
    const dotEmojiText = document.querySelector('.space-dot-btn[data-space="1"] .space-dot.has-icon')?.textContent;

    const spacesRow = document.querySelector('.spaces-row');
    const rowWidth = spacesRow.getBoundingClientRect().width;
    const dotBtns = [...document.querySelectorAll('.space-dot-btn')];
    const usedWidth = dotBtns.reduce((acc, el) => acc + el.getBoundingClientRect().width, 0) + (dotBtns.length - 1) * 6;
    const fullWidthFilled = Math.abs(rowWidth - usedWidth) <= 2.5;

    document.querySelectorAll('#toast-container .toast').forEach(el => el.remove());
    showToast('Moteur de recherche mis à jour');
    showToast('Moteur de recherche mis à jour');
    const dupCount = [...document.querySelectorAll('#toast-container .toast')].filter(el => el.dataset.msg === 'Moteur de recherche mis à jour').length;
    const successToast = document.querySelector('#toast-container .toast');
    const toastBorderLeft = getComputedStyle(successToast).borderLeftWidth;
    const errToast = showToast('Erreur test réseau');
    const errIsStyled = errToast.classList.contains('toast--error');

    openCommandBar(false);
    const selItem = document.querySelector('#command-results .result-item.selected');
    const searchRow = document.querySelector('.command-search-row');
    const cmdFooter = document.querySelector('.command-footer');
    const cmdBorders = {
      selLeft: getComputedStyle(selItem).borderLeftWidth,
      rowBottom: getComputedStyle(searchRow).borderBottomWidth,
      footerTop: getComputedStyle(cmdFooter).borderTopWidth
    };
    const wasLight = document.documentElement.classList.contains('theme-light');
    applySidebarTheme('#e7e5df');
    const becameLight = document.documentElement.classList.contains('theme-light');
    applySidebarTheme(space1Bg);
    closeCommandBar();
    switchSpace(0);
    return {
      hasTjrs, has8760,
      independentBg: space0Bg.toLowerCase() === '#1f2f3f' && space1Bg.toLowerCase() !== '#1f2f3f' && appliedBg1 === space1Bg.toLowerCase(),
      emojiSet, dotEmojiText, fullWidthFilled,
      dupCount, toastBorderLeft, errIsStyled,
      cmdBorders, wasLight, becameLight
    };
  })()`);
  assert.deepEqual(extraCheck, {
    hasTjrs: true,
    has8760: false,
    independentBg: true,
    emojiSet: true,
    dotEmojiText: '🦊',
    fullWidthFilled: true,
    dupCount: 1,
    toastBorderLeft: '0px',
    errIsStyled: true,
    cmdBorders: { selLeft: '0px', rowBottom: '0px', footerTop: '0px' },
    wasLight: false,
    becameLight: true
  });
  if (process.env.AERO_REDESIGN_PREVIEW) {
    fs.mkdirSync(path.dirname(process.env.AERO_REDESIGN_PREVIEW), { recursive: true });
    await run("{ document.querySelectorAll('#toast-container .toast').forEach(el => el.remove()); showToast('Moteur de recherche mis à jour'); showToast('Erreur lors du chargement de la page'); openCommandBar(false); }");
    await wait(260);
    fs.writeFileSync(process.env.AERO_REDESIGN_PREVIEW, (await wc.capturePage()).toPNG());
    await run("{ closeCommandBar(); document.querySelectorAll('#toast-container .toast').forEach(el => el.remove()); }");
  }
  // Verify thin scrollbars, touchpad/mouse sidebar space switching, and unified mode picker popup
  const mainSrc = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('*::-webkit-scrollbar-thumb') && !mainSrc.includes('OVERLAY_SCROLLBAR_SCRIPT'));
  const gestAndModeCheck = await run(`(() => {
    const collectRules = sheet => {
      try {
        return [...sheet.cssRules].flatMap(r => r.styleSheet ? collectRules(r.styleSheet) : [r]);
      } catch { return []; }
    };
    const allRules = [...document.styleSheets].flatMap(collectRules);
    const baseScrollRule = allRules.find(r => r.selectorText === '::-webkit-scrollbar');
    const tabsScrollRule = allRules.find(r => r.selectorText === '.tabs-scroll-area::-webkit-scrollbar');
    const scrollW = (baseScrollRule?.style.width === '2px' && tabsScrollRule?.style.width === '2px') ? '2px' : 'mismatch';
    const sb = document.getElementById('sidebar');

    switchSpace(0);
    sb.dispatchEvent(new WheelEvent('wheel', { deltaX: 60, deltaY: 0, bubbles: true, cancelable: true }));
    const afterSwipeRight = state.activeSpace;
    sb.dispatchEvent(new WheelEvent('wheel', { deltaX: 30, deltaY: 0, bubbles: true, cancelable: true }));
    const afterInertia = state.activeSpace;
    sb.dispatchEvent(new WheelEvent('wheel', { deltaX: -60, deltaY: 0, bubbles: true, cancelable: true }));
    const afterSwipeLeft = state.activeSpace;

    sb.dispatchEvent(new MouseEvent('mousedown', { button: 4, bubbles: true, cancelable: true }));
    const afterMouseFwd = state.activeSpace;
    sb.dispatchEvent(new MouseEvent('mousedown', { button: 3, bubbles: true, cancelable: true }));
    const afterMouseBack = state.activeSpace;

    // Context menu profile action opens popup instead of blind cycling
    const prevProf = SPACES[0].profile || '';
    sb.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 80, clientY: 120 }));
    document.querySelector('[data-action="cycle-profile"]').click();
    const profPopupOpen = document.getElementById('mode-picker-overlay').classList.contains('show');
    const profChoices = document.querySelectorAll('#mode-picker-list .mode-picker-item').length;
    const profUnchangedBeforePick = (SPACES[0].profile || '') === prevProf;
    document.querySelectorAll('#mode-picker-list .mode-picker-item')[1].click();
    const profChangedAfterPick = SPACES[0].profile === PROFILES[1].id && !document.getElementById('mode-picker-overlay').classList.contains('show');
    applySpaceProfile(0, prevProf);

    // Engine badge opens popup and Escape closes only popup, keeping command bar open
    openCommandBar(false);
    document.getElementById('engine-badge').click();
    const engPopupOpen = document.getElementById('mode-picker-overlay').classList.contains('show');
    const engChoices = document.querySelectorAll('#mode-picker-list .mode-picker-item').length;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    const escClosedOnlyPicker = !document.getElementById('mode-picker-overlay').classList.contains('show') &&
      document.getElementById('command-bar-overlay').classList.contains('show');
    closeCommandBar();

    // Split mode button opens popup with 9 options
    if (!state.splitActive) toggleSplitView();
    document.getElementById('split-orientation-btn').click();
    const splitPopupOpen = document.getElementById('mode-picker-overlay').classList.contains('show');
    const splitChoices = document.querySelectorAll('#mode-picker-list .mode-picker-item').length;
    closeModePickerPopup();
    setSplitVisible(false);

    // Shield mode pills update level directly
    document.querySelector('#shield-mode-pills .shield-mode-pill[data-level="strict"]').click();
    const shieldStrict = state.settings.adBlockerLevel === 'strict' &&
      document.querySelector('#shield-mode-pills .shield-mode-pill[data-level="strict"]').classList.contains('is-active');
    document.querySelector('#shield-mode-pills .shield-mode-pill[data-level="standard"]').click();

    return {
      scrollW,
      afterSwipeRight, afterInertia, afterSwipeLeft,
      afterMouseFwd, afterMouseBack,
      profPopupOpen, profChoices, profUnchangedBeforePick, profChangedAfterPick,
      engPopupOpen, engChoices, escClosedOnlyPicker,
      splitPopupOpen, splitChoices, shieldStrict
    };
  })()`);
  assert.deepEqual(gestAndModeCheck, {
    scrollW: '2px',
    afterSwipeRight: 1,
    afterInertia: 1,
    afterSwipeLeft: 0,
    afterMouseFwd: 1,
    afterMouseBack: 0,
    profPopupOpen: true,
    profChoices: 4,
    profUnchangedBeforePick: true,
    profChangedAfterPick: true,
    engPopupOpen: true,
    engChoices: 4,
    escClosedOnlyPicker: true,
    splitPopupOpen: true,
    splitChoices: 9,
    shieldStrict: true
  });
  // Wait for sidebar space-slide animation from gestAndModeCheck to finish before reading tab drag coordinates
  await wait(320);
  // Verify directional Split View drops (L/R/T/B incl. active tab), 3-pane asymmetric & 4-pane grid, non-overlapping toolbar, independent nav/URL headers, and sidebar-colored gaps
  const splitDragCoords = await run(`(() => {
    setSplitVisible(false);
    const activeTabId = state.activeTabId.left;
    const tabEl = document.querySelector('#sidebar [data-id="' + activeTabId + '"]');
    const frameRect = document.getElementById('split-container').getBoundingClientRect();
    const tr = tabEl ? tabEl.getBoundingClientRect() : null;
    return {
      activeTabId,
      sx: tr ? Math.round(tr.left + tr.width / 2) : 0,
      sy: tr ? Math.round(tr.top + tr.height / 2) : 0,
      topX: Math.round(frameRect.left + frameRect.width * 0.5),
      topY: Math.round(frameRect.top + 30)
    };
  })()`);
  wc.sendInputEvent({ type: 'mouseMove', x: splitDragCoords.sx, y: splitDragCoords.sy });
  await wait(40);
  wc.sendInputEvent({ type: 'mouseDown', x: splitDragCoords.sx, y: splitDragCoords.sy, button: 'left', modifiers: ['leftButtonDown'], clickCount: 1 });
  await wait(30);
  wc.sendInputEvent({ type: 'mouseMove', x: splitDragCoords.topX, y: splitDragCoords.topY, button: 'left', modifiers: ['leftButtonDown'] });
  await wait(60);
  const topDropPreview = await run(`(() => {
    const p = document.getElementById('split-drop-preview');
    return { visible: !p.classList.contains('hidden'), label: document.getElementById('split-drop-label').textContent };
  })()`);
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  wc.sendInputEvent({ type: 'mouseUp', x: splitDragCoords.topX, y: splitDragCoords.topY, button: 'left', clickCount: 1 });
  await wait(50);

  const splitFlexCheck = await run(`(() => {
    const toHex = rgb => {
      const m = rgb.match(/\\d+/g);
      if (!m || m.length < 3) return rgb.toLowerCase();
      return '#' + m.slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('');
    };
    const pool = state.tabs.filter(t => t.space === state.activeSpace).slice(0, 4).map(t => t.id);
    while (pool.length < 4) pool.push(createNewTab('about:blank', false, state.activeSpace, 'P' + pool.length).id);
    setSplitVisible(false);
    selectTab(pool[0], 'left');

    dropTabIntoSplit(pool[1], 'left', 'left');
    const dirLeft = { layout: state.splitLayout, left: state.activeTabId.left === pool[1], right: state.activeTabId.right === pool[0] };
    setSplitVisible(false);
    selectTab(pool[0], 'left');

    dropTabIntoSplit(pool[0], 'left', 'top');
    const activeTabTop = { layout: state.splitLayout, topIsActive: state.activeTabId.left === pool[0], hasTwoPanes: state.paneCount === 2 };
    setSplitVisible(false);
    selectTab(pool[0], 'left');

    dropTabIntoSplit(pool[1], 'left', 'bottom');
    const dirBottom = { layout: state.splitLayout, top: state.activeTabId.left === pool[0], bottom: state.activeTabId.right === pool[1] };

    dropTabIntoSplit(pool[2], 'right', 'left');
    const toThree = { count: state.paneCount, layout: state.splitLayout };

    dropTabIntoSplit(pool[3], 'left', 'left');
    const toFour = { count: state.paneCount, layout: state.splitLayout, toolbarAddHidden: document.getElementById('split-add-pane-btn').classList.contains('hidden') };

    // Apply left-main 3-pane layout for Dia header, sidebar toolbar, surface adaptation & geometry audit
    applySplitConfiguration('left-main', [pool[0], pool[1], pool[2]], 'right');
    const tb = document.getElementById('split-toolbar');
    const sb = document.getElementById('sidebar');
    const omnibox = document.getElementById('omnibox');
    const toolbarInSidebar = sb.contains(tb) && !tb.classList.contains('hidden');
    const omniboxHiddenInSplit = omnibox.classList.contains('hidden');
    const headerHasToolbar = [...document.querySelectorAll('.panel-header')].some(h => h.contains(tb));

    const container = document.getElementById('split-container');
    const allIndependent = ['left', 'right', 'pane3'].every(side => {
      const h = document.getElementById(side + '-panel-header');
      return h && !h.classList.contains('hidden') &&
        h.querySelectorAll('.panel-nav-btn').length === 3 &&
        Boolean(h.querySelector('.panel-url-pill')) &&
        getComputedStyle(h).borderBottomWidth === '0px' &&
        getComputedStyle(h).boxShadow === 'none';
    });

    // Verify Dia domain / title formatting
    const tLeft = state.tabs.find(t => t.id === pool[0]);
    const tRight = state.tabs.find(t => t.id === pool[1]);
    const prevLeft = { url: tLeft.url, title: tLeft.title, topColor: tLeft.topColor };
    const prevRight = { url: tRight.url, title: tRight.title, topColor: tRight.topColor };
    tLeft.url = 'https://kyara.games/play';
    tLeft.title = 'SHu-9 — Kyara';
    tLeft.topColor = '#0d0a14';
    updatePaneHeader('left');
    tRight.url = 'https://www.youtube.com/';
    tRight.title = 'Accueil';
    tRight.topColor = '#ffffff';
    updatePaneHeader('right');
    const diaFormatOk =
      document.getElementById('left-panel-domain').textContent === 'kyara.games' &&
      !document.getElementById('left-panel-sep').classList.contains('hidden') &&
      document.getElementById('left-panel-sep').textContent === '/' &&
      document.getElementById('left-panel-title').textContent === 'SHu-9 — Kyara';

    const leftHeader = document.getElementById('left-panel-header');
    const rightHeader = document.getElementById('right-panel-header');
    leftHeader.style.transition = 'none';
    rightHeader.style.transition = 'none';
    applyPaneHeaderSurface('left', '#0d0a14');
    applyPaneHeaderSurface('right', '#ffffff');
    leftHeader.offsetHeight;
    rightHeader.offsetHeight;
    const darkSurfaceOk = leftHeader.classList.contains('is-dark-surface') &&
      getComputedStyle(leftHeader).backgroundColor === 'rgb(13, 10, 20)';
    const lightSurfaceOk = rightHeader.classList.contains('is-light-surface') &&
      getComputedStyle(rightHeader).backgroundColor === 'rgb(255, 255, 255)';
    leftHeader.style.transition = '';
    rightHeader.style.transition = '';

    const sidebarBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim().toLowerCase();
    const gapBgMatchesSidebar = toHex(getComputedStyle(container).backgroundColor) === sidebarBg;
    const leftRect = document.getElementById('left-panel').getBoundingClientRect();
    const rightRect = document.getElementById('right-panel').getBoundingClientRect();
    const p3Rect = document.getElementById('pane3-panel').getBoundingClientRect();
    const asymmetricOk = leftRect.height > rightRect.height * 1.5 && Math.abs(rightRect.left - p3Rect.left) <= 2 && p3Rect.top > rightRect.bottom;

    // Restore tab metadata only after optional preview capture
    if (!window.__keepDiaSplitPreview) {
      Object.assign(tLeft, prevLeft);
      Object.assign(tRight, prevRight);
    }
    return {
      dirLeft, activeTabTop, dirBottom, toThree, toFour,
      toolbarInSidebar, omniboxHiddenInSplit, headerHasToolbar,
      allIndependent, diaFormatOk, darkSurfaceOk, lightSurfaceOk,
      gapBgMatchesSidebar, asymmetricOk
    };
  })()`);
  if (process.env.AERO_SPLIT_PREVIEW) {
    fs.mkdirSync(path.dirname(process.env.AERO_SPLIT_PREVIEW), { recursive: true });
    await wait(300);
    await run(`(async () => {
      if (splitColorWatchTimer) { clearInterval(splitColorWatchTimer); splitColorWatchTimer = null; }
      const ids = activePanes().map(p => state.activeTabId[p]);
      const t0 = state.tabs.find(t => t.id === ids[0]);
      const t1 = state.tabs.find(t => t.id === ids[1]);
      const lh = document.getElementById('left-panel-header');
      const rh = document.getElementById('right-panel-header');
      if (lh) lh.style.transition = 'none';
      if (rh) rh.style.transition = 'none';
      if (t0) { t0.url = 'https://kyara.games/play'; t0.title = 'SHu-9 — Kyara'; t0.topColor = '#0d0a14'; updatePaneHeader('left'); applyPaneHeaderSurface('left', '#0d0a14'); }
      if (t1) { t1.url = 'https://www.youtube.com/'; t1.title = 'Accueil'; t1.topColor = '#ffffff'; updatePaneHeader('right'); applyPaneHeaderSurface('right', '#ffffff'); }
      lh?.offsetHeight;
      rh?.offsetHeight;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (t0) { applyPaneHeaderSurface('left', '#0d0a14'); }
    })()`);
    fs.writeFileSync(process.env.AERO_SPLIT_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => {
      const lh = document.getElementById('left-panel-header');
      const rh = document.getElementById('right-panel-header');
      if (lh) lh.style.transition = '';
      if (rh) rh.style.transition = '';
    })()`);
  }
  const splitExitCheck = await run(`(() => {
    setSplitVisible(false);
    return {
      omniboxRestored: !document.getElementById('omnibox').classList.contains('hidden'),
      toolbarHidden: document.getElementById('split-toolbar').classList.contains('hidden')
    };
  })()`);
  assert.deepEqual(topDropPreview, { visible: true, label: 'Partager en haut' });
  assert.deepEqual(splitFlexCheck, {
    dirLeft: { layout: 'cols-2', left: true, right: true },
    activeTabTop: { layout: 'rows-2', topIsActive: true, hasTwoPanes: true },
    dirBottom: { layout: 'rows-2', top: true, bottom: true },
    toThree: { count: 3, layout: 'top-main' },
    toFour: { count: 4, layout: 'grid-4', toolbarAddHidden: true },
    toolbarInSidebar: true,
    omniboxHiddenInSplit: true,
    headerHasToolbar: false,
    allIndependent: true,
    diaFormatOk: true,
    darkSurfaceOk: true,
    lightSurfaceOk: true,
    gapBgMatchesSidebar: true,
    asymmetricOk: true
  });
  assert.deepEqual(splitExitCheck, { omniboxRestored: true, toolbarHidden: true });
  // Verify persistent split groups never mix when clicking another tab or opening a new tab
  const splitGroupIsolationCheck = await run(`(() => {
    const plain = state.tabs.filter(t => t.space === 0 && !t.favorite && !t.folderId);
    const [tA, tB, tC] = plain.slice(0, 3);
    selectTab(tA.id);
    applySplitConfiguration('cols-2', [tA.id, tB.id], 'left');
    const groupId = state.activeSplitGroupId;
    const activeSplitPanes = document.querySelectorAll('webview:not(.offscreen-tab)').length;

    // Click plain tab C -> displays alone, split group [A | B] stays intact (inactive) in sidebar
    document.querySelector('#sidebar .tab-item[data-id="' + tC.id + '"]').click();
    const afterClickPlain = {
      splitActive: state.splitActive,
      omniboxVisible: !document.getElementById('omnibox').classList.contains('hidden'),
      toolbarHidden: document.getElementById('split-toolbar').classList.contains('hidden'),
      visibleWebviews: document.querySelectorAll('webview:not(.offscreen-tab)').length,
      leftIsC: state.activeTabId.left === tC.id,
      groupKeptInSidebar: Boolean(document.querySelector('.split-tab-item[data-split-group-id="' + groupId + '"]:not(.active)'))
    };

    // Click right half of saved split group [A | B] -> restores full split view focusing B
    document.querySelector('.split-tab-item[data-split-group-id="' + groupId + '"] .split-tab-half.right-half').click();
    const afterClickGroup = {
      splitActive: state.splitActive,
      visibleWebviews: document.querySelectorAll('webview:not(.offscreen-tab)').length,
      focused: getFocusedPanel(),
      pairIntact: state.activeTabId.left === tA.id && state.activeTabId.right === tB.id
    };

    // Opening a new tab while split is active displays it alone without overwriting [A | B]
    const tNew = createNewTab('about:blank', false, 0, 'SoloNew');
    selectTab(tNew.id);
    const afterNewTab = {
      splitActive: state.splitActive,
      leftIsNew: state.activeTabId.left === tNew.id,
      groupStillIntact: state.splitGroups.some(g => g.id === groupId && g.tabIds.includes(tA.id) && g.tabIds.includes(tB.id))
    };

    // Clean up
    closeTab(tNew.id);
    activateSplitGroup(groupId, tA.id);
    setSplitVisible(false);
    return { activeSplitPanes, afterClickPlain, afterClickGroup, afterNewTab };
  })()`);
  assert.deepEqual(splitGroupIsolationCheck, {
    activeSplitPanes: 2,
    afterClickPlain: {
      splitActive: false,
      omniboxVisible: true,
      toolbarHidden: true,
      visibleWebviews: 1,
      leftIsC: true,
      groupKeptInSidebar: true
    },
    afterClickGroup: {
      splitActive: true,
      visibleWebviews: 2,
      focused: 'right',
      pairIntact: true
    },
    afterNewTab: {
      splitActive: false,
      leftIsNew: true,
      groupStillIntact: true
    }
  });
  // Verify Password Manager inside Settings, confined non-blurred overlays, and sober border radii
  const passwordManagerCheck = await run(`(async () => {
    const noSidebarKeyBtn = !document.getElementById('passwords-btn');
    await openPasswordsModal();
    const frame = document.getElementById('webview-frame');
    const settingsOv = document.getElementById('settings-modal');
    const cmdOv = document.getElementById('command-bar-overlay');
    const settingsWin = settingsOv.querySelector('.reglages-fenetre');
    const cmdWin = cmdOv.querySelector('.command-modal');
    const sb = document.getElementById('sidebar');
    const wcControls = document.getElementById('window-controls');

    const confinedInFrame = settingsOv.parentElement === frame && cmdOv.parentElement === frame;
    const activeWv = document.querySelector('#split-container webview:not(.is-pip-webview):not(.offscreen-tab)');
    const blurredTarget = activeWv || document.querySelector('#split-container .aero-ntp:not(.hidden), #split-container .panel-placeholder:not(.hidden)');
    const settingsSiteBlur =
      getComputedStyle(settingsOv).backdropFilter === 'none' &&
      (!blurredTarget || getComputedStyle(blurredTarget).filter.includes('blur')) &&
      getComputedStyle(sb).filter === 'none';
    const cmdNoBlur = getComputedStyle(cmdOv).backdropFilter === 'none';
    const ovRect = settingsOv.getBoundingClientRect();
    const sbRect = sb.getBoundingClientRect();
    const wcRect = wcControls.getBoundingClientRect();
    const clearsSidebar = ovRect.left >= sbRect.right - 1 || ovRect.right <= sbRect.left + 1;
    const clearsWindowControls = ovRect.left >= wcRect.right - 1 || ovRect.right <= wcRect.left + 1;
    const soberRadii =
      parseFloat(getComputedStyle(settingsWin).borderTopLeftRadius) <= 16 &&
      parseFloat(getComputedStyle(cmdWin).borderTopLeftRadius) <= 16;
    const passwordsPaneActive = document.querySelector('.prefs-pane[data-pane="passwords"]').classList.contains('active');

    document.getElementById('pwd-add-toggle-btn').click();
    document.getElementById('pwd-field-host').value = 'github.com';
    document.getElementById('pwd-field-user').value = 'rayan@aero.app';
    document.getElementById('pwd-generate-btn').click();
    const genLen = document.getElementById('pwd-field-pass').value.length;
    document.getElementById('pwd-editor-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 80));
    const countAfterAdd = state.passwords.length;
    const maskedInitially = document.querySelector('#passwords-list .pwd-secret')?.textContent.includes('•');
    document.querySelector('#passwords-list .pwd-action-btn:nth-child(2)').click();
    const revealedOk = !document.querySelector('#passwords-list .pwd-secret')?.textContent.includes('•');
    const search = document.getElementById('pwd-search-input');
    search.value = 'github';
    search.dispatchEvent(new Event('input'));
    const filteredMatch = document.querySelectorAll('#passwords-list .pwd-item').length;
    search.value = 'nonexistent-xyz';
    search.dispatchEvent(new Event('input'));
    const filteredEmpty = document.querySelectorAll('#passwords-list .pwd-item').length;
    const pwdListStyle = getComputedStyle(document.getElementById('passwords-list'));
    const noInnerClip = pwdListStyle.maxHeight === 'none' && pwdListStyle.overflowY === 'visible';
    search.value = '';
    search.dispatchEvent(new Event('input'));

    return {
      noSidebarKeyBtn, confinedInFrame, settingsSiteBlur, cmdNoBlur,
      clearsSidebar, clearsWindowControls, soberRadii, passwordsPaneActive,
      genLenOk: genLen >= 16, countAfterAdd, maskedInitially, revealedOk, filteredMatch, filteredEmpty, noInnerClip
    };
  })()`);
  if (process.env.AERO_PASSWORDS_PREVIEW) {
    fs.mkdirSync(path.dirname(process.env.AERO_PASSWORDS_PREVIEW), { recursive: true });
    await run(`(async () => {
      await window.api.invoke('save-password', { host: 'myefrei.fr', username: 'r.belhous@efrei.net', password: 'StrongDemo!Password99' });
      await loadPasswords();
      renderPasswordsList();
    })()`);
    await wait(140);
    fs.writeFileSync(process.env.AERO_PASSWORDS_PREVIEW, (await wc.capturePage()).toPNG());
  }
  const pwdPromptAndClean = await run(`(async () => {
    closePasswordsModal();
    showPasswordSavePrompt({ host: 'gitlab.com', url: 'https://gitlab.com/login', username: 'dev@aero.app', password: 'MyPassword#2026' });
    const promptShown = !document.getElementById('password-prompt').classList.contains('hidden');
    document.getElementById('pwd-prompt-save').click();
    await new Promise(r => setTimeout(r, 80));
    const savedViaPrompt = state.passwords.some(p => p.host === 'gitlab.com');
    const promptClosed = document.getElementById('password-prompt').classList.contains('hidden');
    for (const p of [...state.passwords]) {
      await window.api.invoke('delete-password', p.id);
    }
    await loadPasswords();
    return { promptShown, savedViaPrompt, promptClosed, cleanedCount: state.passwords.length };
  })()`);
  assert.deepEqual(passwordManagerCheck, {
    noSidebarKeyBtn: true,
    confinedInFrame: true,
    settingsSiteBlur: true,
    cmdNoBlur: true,
    clearsSidebar: true,
    clearsWindowControls: true,
    soberRadii: true,
    passwordsPaneActive: true,
    genLenOk: true,
    countAfterAdd: 1,
    maskedInitially: true,
    revealedOk: true,
    filteredMatch: 1,
    filteredEmpty: 0,
    noInnerClip: true
  });

  // Windows Hello / Windows Security vault lock, deny, unlock, reveal & re-lock
  mockWinHello = { available: true, status: 'Available', unlocked: false, nextResult: 'Canceled' };
  const winHelloUiCheck = await run(`(async () => {
    await window.api.invoke('save-password', { host: 'banque.fr', username: 'rayan@banque.fr', password: 'HelloProtected!2026' });
    await openPasswordsModal();
    const lockBtn = document.getElementById('pwd-vault-lock-btn');
    const lockBtnShown = !lockBtn.classList.contains('hidden');
    const initialLabel = lockBtn.textContent;
    const maskedWhenLocked = document.querySelector('#passwords-list .pwd-secret')?.textContent.includes('•');
    const noPlaintextInRenderer = state.passwords[0]?.password === '' && state.passwords[0]?.locked === true;

    // Click Voir while Windows Hello cancels -> must stay masked
    document.querySelector('#passwords-list .pwd-action-btn:nth-child(2)').click();
    await new Promise(r => setTimeout(r, 80));
    const stayedMaskedOnCancel = document.querySelector('#passwords-list .pwd-secret')?.textContent.includes('•');
    return { lockBtnShown, initialLabel, maskedWhenLocked, noPlaintextInRenderer, stayedMaskedOnCancel };
  })()`);
  assert.deepEqual(winHelloUiCheck, {
    lockBtnShown: true,
    initialLabel: 'Déverrouiller',
    maskedWhenLocked: true,
    noPlaintextInRenderer: true,
    stayedMaskedOnCancel: true
  });

  // Approve Windows Hello -> reveal works, lock button toggles to Verrouiller, clicking re-locks & masks
  mockWinHello.nextResult = 'Verified';
  const winHelloApproveCheck = await run(`(async () => {
    const lockBtn = document.getElementById('pwd-vault-lock-btn');
    document.querySelector('#passwords-list .pwd-action-btn:nth-child(2)').click();
    await new Promise(r => setTimeout(r, 80));
    const revealedText = document.querySelector('#passwords-list .pwd-secret')?.textContent;
    const labelWhenUnlocked = lockBtn.textContent;
    lockBtn.click();
    await new Promise(r => setTimeout(r, 80));
    const remaskedAfterLock = document.querySelector('#passwords-list .pwd-secret')?.textContent.includes('•');
    const labelAfterRelock = lockBtn.textContent;
    const clearedInMemory = state.passwords[0]?.password === '' && state.passwords[0]?.locked === true;
    for (const p of [...state.passwords]) {
      await window.api.invoke('delete-password', p.id);
    }
    closePasswordsModal();
    return { revealedText, labelWhenUnlocked, remaskedAfterLock, labelAfterRelock, clearedInMemory };
  })()`);
  assert.deepEqual(winHelloApproveCheck, {
    revealedText: 'HelloProtected!2026',
    labelWhenUnlocked: 'Verrouiller',
    remaskedAfterLock: true,
    labelAfterRelock: 'Déverrouiller',
    clearedInMemory: true
  });
  mockWinHello = { available: false, status: 'NotConfiguredForUser', unlocked: false, nextResult: 'Verified' };
  assert.deepEqual(pwdPromptAndClean, {
    promptShown: true,
    savedViaPrompt: true,
    promptClosed: true,
    cleanedCount: 0
  });
  // Verify top window controls mirror when sidebar is on the right
  const topRowMirrorCheck = await run(`(() => {
    const shell = document.getElementById('app-shell');
    const measure = () => ({
      wcRightOfNav: document.getElementById('window-controls').getBoundingClientRect().left > document.querySelector('.nav-controls').getBoundingClientRect().left,
      closeRightOfMin: document.getElementById('btn-close').getBoundingClientRect().left > document.getElementById('btn-minimize').getBoundingClientRect().left
    });
    const wasRight = shell.classList.contains('sidebar-right');
    shell.classList.add('sidebar-right');
    const onRight = measure();
    shell.classList.remove('sidebar-right');
    const onLeft = measure();
    shell.classList.toggle('sidebar-right', wasRight);
    return { onRight, onLeft };
  })()`);
  assert.deepEqual(topRowMirrorCheck, {
    onRight: { wcRightOfNav: true, closeRightOfMin: true },
    onLeft: { wcRightOfNav: false, closeRightOfMin: false }
  });
  // Verify no visible UI text or tooltip mentions standalone "Arc"
  const strayArc = await run(`(() => {
    const hits = [];
    const rx = /\\bArc\\b/i;
    const inImportUI = el => Boolean(el && (el.closest?.('[data-pane="import"]') || el.closest?.('.reglages-ligne')?.querySelector?.('#btn-open-import-pane')));
    for (const el of document.querySelectorAll('[title], [aria-label]')) {
      if (inImportUI(el)) continue;
      for (const attr of ['title', 'aria-label']) {
        const val = el.getAttribute(attr);
        if (val && rx.test(val)) hits.push(attr + ':' + val);
      }
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent && ['SCRIPT', 'STYLE'].includes(parent.tagName)) continue;
      if (inImportUI(parent)) continue;
      const txt = walker.currentNode.nodeValue.trim();
      if (txt && rx.test(txt)) hits.push('text:' + txt);
    }
    openCommandBar(false);
    const cmdText = document.getElementById('command-bar-overlay').innerText;
    if (rx.test(cmdText)) hits.push('cmd:' + cmdText);
    closeCommandBar();
    return hits;
  })()`);
  assert.deepEqual(strayArc, []);
  // Verify allowpopups on webview & Dia-style Peek vertical sheet confined to webview frame + floating sidebar badge
  const peekUiCheck = await run(`(() => {
    const activeTabId = state.activeTabId[getFocusedPanel()];
    const activeWv = getActiveWebview();
    const hasAllowPopups = Boolean(activeWv && activeWv.hasAttribute('allowpopups'));
    const countBefore = state.tabs.length;
    openPeek('about:blank', { sourceTabId: activeTabId });
    const overlay = document.getElementById('peek-overlay');
    const frame = document.getElementById('webview-frame');
    const card = overlay.querySelector('.peek-card');
    const sb = document.getElementById('sidebar');
    const peekWv = document.getElementById('peek-webview');
    const peekOpen = overlay.classList.contains('show');
    const confinedToFrame = overlay.parentElement === frame;
    const ovRect = overlay.getBoundingClientRect();
    const sbRect = sb.getBoundingClientRect();
    const frameRect = frame.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const clearsSidebar = ovRect.left >= sbRect.right - 1 || ovRect.right <= sbRect.left + 1;
    const fullHeightNotFullWidth = card.offsetHeight >= frame.clientHeight - 20 && card.offsetWidth <= frame.clientWidth * 0.85;
    const badgeShown = Boolean(document.querySelector('#sidebar [data-id="' + activeTabId + '"] .peek-fav-badge'));
    const peekAllowPopups = Boolean(peekWv && peekWv.hasAttribute('allowpopups'));
    const controlsPresent = ['peek-back-btn', 'peek-forward-btn', 'peek-reload-btn', 'peek-split-btn', 'peek-expand-btn', 'peek-close-btn', 'peek-favicon']
      .every(id => Boolean(document.getElementById(id)));
    return {
      activeTabId, hasAllowPopups, peekOpen, confinedToFrame, clearsSidebar, fullHeightNotFullWidth,
      badgeShown, peekAllowPopups, controlsPresent, countBefore
    };
  })()`);
  if (process.env.AERO_PEEK_PREVIEW) {
    fs.mkdirSync(path.dirname(process.env.AERO_PEEK_PREVIEW), { recursive: true });
    await run("{ const o = document.getElementById('peek-overlay'); const c = o.querySelector('.peek-card'); o.style.transition = 'none'; c.style.transition = 'none'; document.getElementById('peek-domain').textContent = 'moodle.myefrei.fr'; document.getElementById('peek-sep').classList.remove('hidden'); document.getElementById('peek-title').textContent = 'Cours : International Xperience'; }");
    await wait(120);
    fs.writeFileSync(process.env.AERO_PEEK_PREVIEW, (await wc.capturePage()).toPNG());
    await run("{ const o = document.getElementById('peek-overlay'); const c = o.querySelector('.peek-card'); o.style.transition = ''; c.style.transition = ''; }");
  }
  const peekCloseCheck = await run(`(() => {
    document.getElementById('peek-expand-btn').click();
    const closedAfterExpand = !document.getElementById('peek-overlay').classList.contains('show');
    const badgeRemoved = !document.querySelector('#sidebar .peek-fav-badge');
    return { closedAfterExpand, badgeRemoved, tabCount: state.tabs.length };
  })()`);
  assert.deepEqual(
    {
      hasAllowPopups: peekUiCheck.hasAllowPopups,
      peekOpen: peekUiCheck.peekOpen,
      confinedToFrame: peekUiCheck.confinedToFrame,
      clearsSidebar: peekUiCheck.clearsSidebar,
      fullHeightNotFullWidth: peekUiCheck.fullHeightNotFullWidth,
      badgeShown: peekUiCheck.badgeShown,
      peekAllowPopups: peekUiCheck.peekAllowPopups,
      controlsPresent: peekUiCheck.controlsPresent,
      closedAfterExpand: peekCloseCheck.closedAfterExpand,
      badgeRemoved: peekCloseCheck.badgeRemoved,
      tabCreated: peekCloseCheck.tabCount === peekUiCheck.countBefore + 1
    },
    {
      hasAllowPopups: true,
      peekOpen: true,
      confinedToFrame: true,
      clearsSidebar: true,
      fullHeightNotFullWidth: true,
      badgeShown: true,
      peekAllowPopups: true,
      controlsPresent: true,
      closedAfterExpand: true,
      badgeRemoved: true,
      tabCreated: true
    }
  );
  // Verify GitHub auto-updater UI section, URL normalization, and check button
  const updaterCheck = await run(`(async () => {
    openSettingsModal('advanced');
    await new Promise(r => setTimeout(r, 80));
    const versionsText = document.getElementById('settings-engine-versions').textContent;
    const repoInput = document.getElementById('setting-update-repo');
    repoInput.value = 'https://github.com/belho/aero-browser';
    repoInput.dispatchEvent(new Event('change'));
    const normalizedRepo = state.settings.updateRepo;
    document.getElementById('btn-check-updates').click();
    await new Promise(r => setTimeout(r, 120));
    const badgeAfterCheck = document.getElementById('settings-update-badge').textContent;
    document.getElementById('close-settings-btn').click();
    return { versionsOk: versionsText.includes('Electron 45.8.2'), normalizedRepo, badgeAfterCheck };
  })()`);
  assert.deepEqual(updaterCheck, {
    versionsOk: true,
    normalizedRepo: 'belho/aero-browser',
    badgeAfterCheck: 'Electron 45.9.0 dispo'
  });
  // Verify Top Tabs mode (tabs outside rounded nav+page card, unified tools menu popup)
  const topTabsCheck = await run(`(async () => {
    const sel = document.getElementById('setting-sidebar-alignment');
    sel.value = 'top';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const shell = document.getElementById('app-shell');
    const sb = document.getElementById('sidebar');
    const chrome = document.getElementById('top-chrome');
    const content = document.getElementById('content-area');
    const navRow = document.getElementById('top-nav-row');
    const frame = document.getElementById('webview-frame');
    const minR = document.getElementById('top-btn-minimize').getBoundingClientRect();
    const maxR = document.getElementById('top-btn-maximize').getBoundingClientRect();
    const clsR = document.getElementById('top-btn-close').getBoundingClientRect();
    const tabsCount = document.querySelectorAll('#top-tabs-strip .top-tab-item').length;
    const omniText = document.getElementById('top-omnibox-text').textContent.trim();

    document.getElementById('top-spaces-btn').click();
    const spacePickerOpen = document.getElementById('mode-picker-overlay').classList.contains('show');
    closeModePickerPopup();

    document.getElementById('top-tools-menu-btn').click();
    const menuOpen = document.getElementById('tools-menu-panel').classList.contains('show');
    const menuTop = Math.round(document.getElementById('tools-menu-panel').getBoundingClientRect().top);
    document.getElementById('menu-shield-btn').click();
    const shieldRightFromMenu = document.getElementById('shield-panel').getBoundingClientRect().left > window.innerWidth / 2;
    document.getElementById('top-shield-btn').click();
    const shieldLeftFromBtn = document.getElementById('shield-panel').getBoundingClientRect().left < window.innerWidth / 2;
    document.getElementById('top-tools-menu-btn').click();
    document.getElementById('menu-downloads-btn').click();
    const dlOpen = document.getElementById('downloads-panel').classList.contains('show');
    const dlTop = Math.round(document.getElementById('downloads-panel').getBoundingClientRect().top);
    closeAllPopovers();

    return {
      hasTopClass: shell.classList.contains('tabs-top'),
      sidebarHidden: getComputedStyle(sb).display === 'none',
      chromeHeight: chrome.offsetHeight,
      navInsideContent: navRow.parentElement === content,
      navTopLeftRadius: getComputedStyle(navRow).borderTopLeftRadius,
      frameRadius: getComputedStyle(frame).borderRadius,
      contentPadding: getComputedStyle(content).padding,
      winOrderOk: minR.left < maxR.left && maxR.left < clsR.left,
      tabsCountOk: tabsCount >= 2,
      omniNonEmpty: omniText.length > 0,
      spacePickerOpen,
      menuOpen,
      menuBelowChrome: menuTop >= 78,
      shieldRightFromMenu,
      shieldLeftFromBtn,
      dlOpen,
      dlBelowChrome: dlTop >= 78
    };
  })()`);
  assert.deepEqual(topTabsCheck, {
    hasTopClass: true,
    sidebarHidden: true,
    chromeHeight: topTabsCheck.chromeHeight,
    navInsideContent: true,
    navTopLeftRadius: '10px',
    frameRadius: '0px',
    contentPadding: '0px 5px 5px',
    winOrderOk: true,
    tabsCountOk: true,
    omniNonEmpty: true,
    spacePickerOpen: true,
    menuOpen: true,
    menuBelowChrome: true,
    shieldRightFromMenu: true,
    shieldLeftFromBtn: true,
    dlOpen: true,
    dlBelowChrome: true
  });
  assert.ok(topTabsCheck.chromeHeight > 0 && topTabsCheck.chromeHeight <= 44);

  if (process.env.AERO_TOP_TABS_PREVIEW) {
    await run(`(() => {
      const prevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      window.__prevPreviewBg = prevBg;
      applySidebarTheme('#252734');
      window.__previewTabs = [
        createNewTab('https://www.google.com', false, state.activeSpace, 'Google'),
        createNewTab('https://github.com/RayanBHS/Aero', false, state.activeSpace, 'RayanBHS/Aero'),
        createNewTab('https://developer.mozilla.org', false, state.activeSpace, 'MDN Web Docs'),
        createNewTab('https://www.wikipedia.org', false, state.activeSpace, 'Wikipedia')
      ];
      selectTab(window.__previewTabs[0].id, 'left');
      document.getElementById('top-omnibox-text').textContent = 'google.com';
      renderTabs();
      document.getElementById('toast-container')?.replaceChildren();
    })()`);
    await wait(120);
    fs.mkdirSync(path.dirname(process.env.AERO_TOP_TABS_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_TOP_TABS_PREVIEW, (await wc.capturePage()).toPNG());
    if (process.env.AERO_TOOLS_MENU_PREVIEW) {
      await run("syncToolsMenuState(); togglePopover('tools-menu-panel');");
      await wait(150);
      fs.writeFileSync(process.env.AERO_TOOLS_MENU_PREVIEW, (await wc.capturePage()).toPNG());
      await run("closeAllPopovers();");
    }
    await run(`(() => {
      for (const t of window.__previewTabs || []) closeTab(t.id);
      if (window.__prevPreviewBg) applySidebarTheme(window.__prevPreviewBg);
    })()`);
  }

  const topSplitCheck = await run(`(() => {
    const t1 = createNewTab('about:blank', false, state.activeSpace, 'TopA');
    const t2 = createNewTab('about:blank', false, state.activeSpace, 'TopB');
    selectTab(t1.id, 'left');
    dropTabIntoSplit(t2.id, 'right', 'right');
    const omniHidden = document.getElementById('top-omnibox').classList.contains('hidden');
    const splitControlsShown = !document.getElementById('top-split-controls').classList.contains('hidden');
    const splitPillShown = Boolean(document.querySelector('#top-tabs-strip .top-tab-split'));

    // Verify interactive visual split layout favicon grid picker
    openSplitModePopup(document.getElementById('top-split-orientation-btn'));
    const pickerIsGrid = document.getElementById('mode-picker-popup').classList.contains('is-grid');
    const diagramCount = document.querySelectorAll('#mode-picker-list .split-mini-grid').length;
    const slotCount = document.querySelectorAll('#mode-picker-list .split-mini-slot').length;
    const legendText = document.querySelector('#mode-picker-popup .mode-picker-legend')?.textContent || '';

    // Simulate dragging slot 0 onto slot 1 inside cols-2 card to swap sites while keeping layout
    const colsGrid = document.querySelector('#mode-picker-list .split-mini-grid[data-layout="cols-2"]');
    const s0 = colsGrid?.querySelector('.split-mini-slot[data-slot-idx="0"]');
    const s1 = colsGrid?.querySelector('.split-mini-slot[data-slot-idx="1"]');
    const r0 = s0.getBoundingClientRect();
    const r1 = s1.getBoundingClientRect();
    const beforeLeft = state.activeTabId.left;
    const beforeRight = state.activeTabId.right;
    s0.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true, clientX: r0.left + r0.width / 2, clientY: r0.top + r0.height / 2, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: r1.left + r1.width / 2, clientY: r1.top + r1.height / 2, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: r1.left + r1.width / 2, clientY: r1.top + r1.height / 2, pointerId: 1 }));
    const swappedOrder = state.activeTabId.left === beforeRight && state.activeTabId.right === beforeLeft;
    const keptLayout = state.splitLayout === 'cols-2';
    const pickerStayedOpen = document.getElementById('mode-picker-overlay').classList.contains('show');

    // Normal click on another card switches layout
    document.querySelectorAll('#mode-picker-list .mode-picker-item')[2]?.click();
    const layoutSwitched = state.splitLayout === 'left-main';

    setSplitVisible(false);
    closeTab(t1.id);
    closeTab(t2.id);
    const sel = document.getElementById('setting-sidebar-alignment');
    sel.value = 'left';
    sel.dispatchEvent(new Event('change'));
    const noSbMenuBtn = !document.getElementById('tools-menu-btn');
    const directFooterTools = ['downloads-btn', 'history-btn', 'notes-btn', 'shield-btn', 'settings-btn']
      .every(id => Boolean(document.querySelector('.sidebar-footer .footer-tools #' + id)));
    return { omniHidden, splitControlsShown, splitPillShown, pickerIsGrid, diagramCount, hasSlots: slotCount >= 23, hasLegend: legendText.includes('Glissez'), swappedOrder, keptLayout, pickerStayedOpen, layoutSwitched, noSbMenuBtn, directFooterTools };
  })()`);
  assert.deepEqual(topSplitCheck, {
    omniHidden: true,
    splitControlsShown: true,
    splitPillShown: true,
    pickerIsGrid: true,
    diagramCount: 8,
    hasSlots: true,
    hasLegend: true,
    swappedOrder: true,
    keptLayout: true,
    pickerStayedOpen: true,
    layoutSwitched: true,
    noSbMenuBtn: true,
    directFooterTools: true
  });

  if (process.env.AERO_SPLIT_PICKER_PREVIEW) {
    await run(`(() => {
      window.__spPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      const mkIcon = (bg, txt, fg = '#fff') => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="' + bg + '"/><text x="12" y="16.5" font-family="system-ui,sans-serif" font-size="14" font-weight="700" text-anchor="middle" fill="' + fg + '">' + txt + '</text></svg>');
      window.__spTab1 = createNewTab('about:blank', false, state.activeSpace, 'Google');
      window.__spTab1.favicon = mkIcon('#4285F4', 'G');
      window.__spTab2 = createNewTab('about:blank', false, state.activeSpace, 'Wikipedia');
      window.__spTab2.favicon = mkIcon('#f1f3f4', 'W', '#111');
      window.__spTab3 = createNewTab('about:blank', false, state.activeSpace, 'YouTube');
      window.__spTab3.favicon = mkIcon('#FF0000', 'Y');
      selectTab(window.__spTab1.id, 'left');
      dropTabIntoSplit(window.__spTab2.id, 'right', 'right');
      const sel = document.getElementById('setting-sidebar-alignment');
      sel.value = 'top';
      sel.dispatchEvent(new Event('change'));
      applySidebarTheme('#252734');
      document.getElementById('toast-container')?.replaceChildren();
      openSplitModePopup(document.getElementById('top-split-orientation-btn'));
    })()`);
    await wait(140);
    fs.mkdirSync(path.dirname(process.env.AERO_SPLIT_PICKER_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_SPLIT_PICKER_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => {
      closeModePickerPopup();
      setSplitVisible(false);
      if (window.__spTab1) closeTab(window.__spTab1.id);
      if (window.__spTab2) closeTab(window.__spTab2.id);
      if (window.__spTab3) closeTab(window.__spTab3.id);
      const sel = document.getElementById('setting-sidebar-alignment');
      sel.value = 'left';
      sel.dispatchEvent(new Event('change'));
      if (window.__spPrevBg) applySidebarTheme(window.__spPrevBg);
    })()`);
  }

  // Verify Aero Boost popup dynamic anchoring (top/left/right) and dark/light theme adaptation
  const boostPopupCheck = await run(`(async () => {
    const prevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
    const t = createNewTab('https://www.google.com', false, state.activeSpace, 'Google');
    selectTab(t.id, 'left');
    const sel = document.getElementById('setting-sidebar-alignment');
    const panel = document.getElementById('boost-panel');

    // Top mode + dark theme
    sel.value = 'top';
    sel.dispatchEvent(new Event('change'));
    applySidebarTheme('#252734');
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById('top-boost-btn').click();
    const darkBg = getComputedStyle(panel).backgroundColor;
    const topBtnR = document.getElementById('top-boost-btn').getBoundingClientRect();
    const topPanelR = panel.getBoundingClientRect();
    const topAnchoredRight = topPanelR.left > window.innerWidth / 2 && Math.abs(topPanelR.right - topBtnR.right) <= 16;
    const topBelowBtn = topPanelR.top >= topBtnR.bottom;
    return { darkBg, topAnchoredRight, topBelowBtn, prevBg, tabId: t.id };
  })()`);
  if (process.env.AERO_BOOST_PREVIEW) {
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_BOOST_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_BOOST_PREVIEW, (await wc.capturePage()).toPNG());
  }
  const boostRestCheck = await run(`(async () => {
    const sel = document.getElementById('setting-sidebar-alignment');
    const panel = document.getElementById('boost-panel');
    const darkBg = ${JSON.stringify(boostPopupCheck.darkBg)};
    const prevBg = ${JSON.stringify(boostPopupCheck.prevBg)};
    const tId = ${JSON.stringify(boostPopupCheck.tabId)};

    // Light theme check
    applySidebarTheme('#e7e5df');
    const lightBg = getComputedStyle(panel).backgroundColor;
    applySidebarTheme('#252734');
    closeBoostPanel();

    // Left sidebar mode
    sel.value = 'left';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById('omnibox-boost-btn').click();
    const leftAnchored = panel.getBoundingClientRect().left < window.innerWidth / 2;
    closeBoostPanel();

    // Right sidebar mode
    sel.value = 'right';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById('omnibox-boost-btn').click();
    const rightAnchored = panel.getBoundingClientRect().left > window.innerWidth / 2;
    closeBoostPanel();

    // Restore
    sel.value = 'left';
    sel.dispatchEvent(new Event('change'));
    closeTab(tId);
    if (prevBg) applySidebarTheme(prevBg);
    return {
      darkIsDark: darkBg !== 'rgb(255, 255, 255)' && darkBg !== 'rgba(255, 255, 255, 0.97)',
      lightDiffersFromDark: lightBg !== darkBg,
      topAnchoredRight: ${JSON.stringify(boostPopupCheck.topAnchoredRight)},
      topBelowBtn: ${JSON.stringify(boostPopupCheck.topBelowBtn)},
      leftAnchored,
      rightAnchored
    };
  })()`);
  assert.deepEqual(boostRestCheck, {
    darkIsDark: true,
    lightDiffersFromDark: true,
    topAnchoredRight: true,
    topBelowBtn: true,
    leftAnchored: true,
    rightAnchored: true
  });

  if (process.env.AERO_BOOST_PREVIEW) {
    await run(`(() => {
      window.__boostPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      window.__boostPreviewTab = createNewTab('https://www.google.com', false, state.activeSpace, 'Google');
      selectTab(window.__boostPreviewTab.id, 'left');
      const sel = document.getElementById('setting-sidebar-alignment');
      sel.value = 'top';
      sel.dispatchEvent(new Event('change'));
      applySidebarTheme('#252734');
      document.getElementById('toast-container')?.replaceChildren();
      openBoostPanel(document.getElementById('top-boost-btn'));
    })()`);
    await wait(140);
    fs.mkdirSync(path.dirname(process.env.AERO_BOOST_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_BOOST_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => {
      closeBoostPanel();
      if (window.__boostPreviewTab) closeTab(window.__boostPreviewTab.id);
      const sel = document.getElementById('setting-sidebar-alignment');
      sel.value = 'left';
      sel.dispatchEvent(new Event('change'));
      if (window.__boostPrevBg) applySidebarTheme(window.__boostPrevBg);
    })()`);
  }

  // Verify fluid horizontal drag animation in top tabs mode (live sibling displacement + exact 28px ghost + reorder)
  const topDragSetup = await run(`(async () => {
    const sel = document.getElementById('setting-sidebar-alignment');
    sel.value = 'top';
    sel.dispatchEvent(new Event('change'));
    const t1 = createNewTab('about:blank', false, state.activeSpace, 'DragOne');
    const t2 = createNewTab('about:blank', false, state.activeSpace, 'DragTwo');
    const t3 = createNewTab('about:blank', false, state.activeSpace, 'DragThree');
    renderTabs();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const els = [t1, t2, t3].map(t => document.querySelector('#top-tabs-strip .top-tab-item[data-id="' + t.id + '"]'));
    const r0 = els[0].getBoundingClientRect();
    const r2 = els[2].getBoundingClientRect();
    return {
      ids: [t1.id, t2.id, t3.id],
      startX: Math.round(r2.left + r2.width / 2),
      startY: Math.round(r2.top + r2.height / 2),
      targetX: Math.round(r0.left + r0.width * 0.25),
      targetY: Math.round(r0.top + r0.height / 2)
    };
  })()`);
  let topFluidState = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    wc.sendInputEvent({ type: 'mouseMove', x: topDragSetup.startX, y: topDragSetup.startY });
    await wait(60);
    wc.sendInputEvent({ type: 'mouseDown', x: topDragSetup.startX, y: topDragSetup.startY, button: 'left', modifiers: ['leftButtonDown'], clickCount: 1 });
    await wait(50);
    wc.sendInputEvent({ type: 'mouseMove', x: topDragSetup.startX - 18, y: topDragSetup.startY, button: 'left', modifiers: ['leftButtonDown'] });
    await wait(50);
    wc.sendInputEvent({ type: 'mouseMove', x: topDragSetup.targetX, y: topDragSetup.targetY, button: 'left', modifiers: ['leftButtonDown'] });
    await wait(100);
    topFluidState = await run(`(() => {
      const ghost = document.querySelector('.tab-preview');
      const ids = ${JSON.stringify(topDragSetup.ids)};
      const el0 = document.querySelector('#top-tabs-strip .top-tab-item[data-id="' + ids[0] + '"]');
      const el2 = document.querySelector('#top-tabs-strip .top-tab-item[data-id="' + ids[2] + '"]');
      return {
        hasTopGhost: Boolean(ghost && ghost.classList.contains('is-top-tab')),
        ghostHeight: ghost ? ghost.offsetHeight : 0,
        sourceHidden: Boolean(el2 && el2.classList.contains('dragging-tab')),
        neighborShiftX: el0 ? Number(el0.dataset.shiftX || 0) : 0
      };
    })()`);
    if (topFluidState.hasTopGhost && topFluidState.neighborShiftX > 30) break;
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    wc.sendInputEvent({ type: 'mouseUp', x: topDragSetup.targetX, y: topDragSetup.targetY, button: 'left', clickCount: 1 });
    await wait(160);
  }
  wc.sendInputEvent({ type: 'mouseUp', x: topDragSetup.targetX, y: topDragSetup.targetY, button: 'left', clickCount: 1 });
  await wait(220);
  const topOrderAfter = await run(`(() => {
    const ids = ${JSON.stringify(topDragSetup.ids)};
    const stripIds = [...document.querySelectorAll('#top-tabs-strip .top-tab-item[data-id]')].map(el => el.dataset.id);
    const reordered = stripIds.indexOf(ids[2]) < stripIds.indexOf(ids[0]);
    for (const id of ids) closeTab(id);
    const sel = document.getElementById('setting-sidebar-alignment');
    sel.value = 'left';
    sel.dispatchEvent(new Event('change'));
    return { reordered };
  })()`);
  assert.equal(topFluidState.hasTopGhost, true);
  assert.equal(topFluidState.ghostHeight, 28);
  assert.equal(topFluidState.sourceHidden, true);
  assert.ok(topFluidState.neighborShiftX > 30, 'Expected neighborShiftX > 30, got ' + topFluidState.neighborShiftX);
  assert.equal(topOrderAfter.reordered, true);

  // Verify embedded F12 DevTools drawer opens, sends valid bounds to native WebContentsView, docks right<->bottom, and closes cleanly
  const devtoolsCheck = await run(`(async () => {
    const drawer = document.getElementById('devtools-drawer');
    const frame = document.getElementById('webview-frame');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    const opened = !drawer.classList.contains('hidden');
    document.getElementById('devtools-dock-btn').click();
    const dockedBottom = frame.classList.contains('devtools-bottom');
    document.getElementById('devtools-dock-btn').click();
    const dockedRight = !frame.classList.contains('devtools-bottom');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }));
    const closed = drawer.classList.contains('hidden');
    return { opened, dockedBottom, dockedRight, closed };
  })()`);
  assert.deepEqual(devtoolsCheck, {
    opened: true,
    dockedBottom: true,
    dockedRight: true,
    closed: true
  });
  assert.ok(lastDevToolsAttach && lastDevToolsAttach.bounds && lastDevToolsAttach.bounds.width >= 200 && lastDevToolsAttach.bounds.height >= 150);

  assert.equal(await run("formatUrl('https://example.org/a?b=c#d')"),'https://example.org/a?b=c#d');

  const localUrlCheck = await run(`(() => {
    const winSp = parseAddress('C:\\\\Users\\\\Test User\\\\My Page.html');
    const quoted = parseAddress('"C:\\\\Users\\\\Test User\\\\doc.pdf"');
    const explicit = parseAddress('file:///C:/Users/Test/a.html');
    const uncBlocked = parseAddress('file://evil.example/share/a.html');
    const fmt = formatUrl('C:\\\\Users\\\\Test User\\\\My Page.html');
    const disp = formatLocalFileDisplay(winSp);
    const t = createNewTab(winSp, false, state.activeSpace);
    updateOmnibox(t);
    const omniText = document.getElementById('omnibox-text').innerText;
    const initTitle = t.title;
    closeTab(t.id);
    return { winSp, quoted, explicit, uncBlocked, fmt, pathText: disp.pathText, fileName: disp.fileName, omniText, initTitle };
  })()`);
  assert.deepEqual(localUrlCheck, {
    winSp: 'file:///C:/Users/Test%20User/My%20Page.html',
    quoted: 'file:///C:/Users/Test%20User/doc.pdf',
    explicit: 'file:///C:/Users/Test/a.html',
    uncBlocked: null,
    fmt: 'file:///C:/Users/Test%20User/My%20Page.html',
    pathText: 'C:/Users/Test User/My Page.html',
    fileName: 'My Page.html',
    omniText: 'C:/Users/Test User/My Page.html',
    initTitle: 'My Page.html'
  });

  // Verify redesigned media controller persists when paused, has full transport controls, and zero neon border
  const mediaCheck = await run(`(() => {
    const t = createNewTab('https://www.youtube.com/watch?v=dQw4w9WgXcQ', false, state.activeSpace, '(54) Midnight City - YouTube');
    upsertMediaSession(t, { playing: true, title: 'Midnight City', artist: 'M83', currentTime: 42, duration: 120, hasVideo: true });
    state.audibleTabs.add(t.id);
    currentMediaTabId = t.id;
    updateSidebarAudioPlayer();
    const player = document.getElementById('audio-mini-player');
    const shownPlaying = !player.classList.contains('hidden');
    const noNeonBorder = getComputedStyle(player).borderTopStyle === 'none';
    const hasAllControls = ['audio-player-play', 'audio-player-prev', 'audio-player-next', 'audio-player-mute', 'audio-player-pip', 'audio-player-progress', 'audio-player-dismiss']
      .every(id => Boolean(document.getElementById(id)));
    const cleanedTitle = document.getElementById('audio-player-title').textContent;
    const artistText = document.getElementById('audio-player-artist').textContent;
    const progWidth = document.getElementById('audio-player-progress-fill').style.width;
    // Pause -> controller MUST stay visible
    state.audibleTabs.delete(t.id);
    upsertMediaSession(t, { playing: false });
    updateSidebarAudioPlayer();
    const staysVisibleOnPause = !player.classList.contains('hidden') && player.classList.contains('is-paused');
    const playTitleOnPause = document.getElementById('audio-player-play').title;
    // Keep ready for optional screenshot capture
    window.__mediaTestTabId = t.id;
    return { shownPlaying, noNeonBorder, hasAllControls, cleanedTitle, artistText, progWidth, staysVisibleOnPause, playTitleOnPause };
  })()`);
  assert.deepEqual(mediaCheck, {
    shownPlaying: true,
    noNeonBorder: true,
    hasAllControls: true,
    cleanedTitle: 'Midnight City',
    artistText: 'M83',
    progWidth: '35%',
    staysVisibleOnPause: true,
    playTitleOnPause: 'Reprendre la lecture'
  });
  if (process.env.AERO_MEDIA_PREVIEW) {
    await run(`(() => {
      window.__mPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      applySidebarTheme('#252734');
      const t = state.tabs.find(x => x.id === window.__mediaTestTabId);
      if (t) {
        const art = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b3355"/><stop offset="100%" stop-color="#6c5ce7"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><polygon points="26,20 46,32 26,44" fill="#fff" opacity="0.9"/></svg>');
        upsertMediaSession(t, { playing: true, title: 'Midnight City', artist: 'M83', artwork: art, currentTime: 56, duration: 120 });
        state.audibleTabs.add(t.id);
        updateSidebarAudioPlayer();
      }
      document.getElementById('toast-container')?.replaceChildren();
    })()`);
    await wait(140);
    fs.mkdirSync(path.dirname(process.env.AERO_MEDIA_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_MEDIA_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => { if (window.__mPrevBg) applySidebarTheme(window.__mPrevBg); })()`);
  }
  const dismissedOk = await run(`(async () => {
    const tId = window.__mediaTestTabId;
    const pipOk = await enterPipForTab(tId);
    const placeholderShown = !document.getElementById('aero-pip-placeholder').classList.contains('hidden');
    await exitPip();
    const placeholderHidden = document.getElementById('aero-pip-placeholder').classList.contains('hidden');
    document.getElementById('audio-player-dismiss').click();
    const hidden = document.getElementById('audio-mini-player').classList.contains('hidden');
    if (tId) closeTab(tId);
    return { pipOk, placeholderShown, placeholderHidden, hidden };
  })()`);
  assert.deepEqual(dismissedOk, { pipOk: false, placeholderShown: false, placeholderHidden: true, hidden: true });
  const pipPlaceholderCheck = await run(`(() => {
    const ph = document.getElementById('aero-pip-placeholder');
    const prev = activePipTabId;
    activePipTabId = state.activeTabId.left;
    syncPipPlaceholder();
    const shownActive = !ph.classList.contains('hidden');
    activePipTabId = 'tab_other_nonexistent';
    syncPipPlaceholder();
    const hiddenOther = ph.classList.contains('hidden');
    activePipTabId = prev;
    syncPipPlaceholder();
    return { shownActive, hiddenOther, hasReturn: Boolean(document.getElementById('aero-pip-return')), hasClose: Boolean(document.getElementById('aero-pip-close')) };
  })()`);
  assert.deepEqual(pipPlaceholderCheck, { shownActive: true, hiddenOther: true, hasReturn: true, hasClose: true });

  // Verify in-app Aero permission prompt (confined inside #webview-frame, no blur, sober radius, 3 actions)
  const permCheck = await run(`(() => {
    showPermissionPrompt({ reqId: 'perm_test1', host: 'meet.google.com', permission: 'media', label: 'Caméra et microphone' });
    const el = document.getElementById('permission-prompt');
    const cs = getComputedStyle(el);
    return {
      shown: !el.classList.contains('hidden'),
      confined: Boolean(el.closest('#webview-frame')),
      noBlur: cs.backdropFilter === 'none' || !cs.backdropFilter,
      soberRadius: parseFloat(cs.borderTopLeftRadius) <= 14,
      host: document.getElementById('perm-prompt-host').textContent,
      label: document.getElementById('perm-prompt-label').textContent
    };
  })()`);
  assert.deepEqual(permCheck, {
    shown: true,
    confined: true,
    noBlur: true,
    soberRadius: true,
    host: 'meet.google.com',
    label: 'Caméra et microphone'
  });
  if (process.env.AERO_PERM_PREVIEW) {
    await run(`(() => {
      window.__pmPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      applySidebarTheme('#252734');
      document.getElementById('toast-container')?.replaceChildren();
    })()`);
    await wait(240);
    fs.mkdirSync(path.dirname(process.env.AERO_PERM_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PERM_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => { if (window.__pmPrevBg) applySidebarTheme(window.__pmPrevBg); })()`);
  }
  const permClosed = await run(`(() => {
    document.getElementById('perm-prompt-always').click();
    return document.getElementById('permission-prompt').classList.contains('hidden');
  })()`);
  assert.equal(permClosed, true);

  // Verify Notes & Easels studio adapts cleanly to dark & light themes
  const studioThemeCheck = await run(`(() => {
    const prevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
    applySidebarTheme('#252734');
    document.getElementById('studio-overlay').classList.add('show');
    const modal = document.querySelector('#studio-overlay .studio-modal');
    const editor = document.getElementById('studio-note-editor');
    const easelBtn = document.getElementById('studio-new-easel-btn');
    const darkBg = getComputedStyle(modal).backgroundColor;
    const editorBg = getComputedStyle(editor).backgroundColor;
    const darkEaselBtnBg = getComputedStyle(easelBtn).backgroundColor;
    const darkEaselBtnColor = getComputedStyle(easelBtn).color;
    applySidebarTheme('#f0f1f6');
    const lightBg = getComputedStyle(modal).backgroundColor;
    applySidebarTheme('#252734');
    window.__stPrevBg = prevBg;
    return {
      darkIsNotWhite: darkBg !== 'rgb(255, 255, 255)',
      editorTransparent: editorBg === 'rgba(0, 0, 0, 0)',
      easelBtnVisible: darkEaselBtnBg !== darkEaselBtnColor,
      lightIsWhite: lightBg === 'rgb(255, 255, 255)'
    };
  })()`);
  assert.deepEqual(studioThemeCheck, {
    darkIsNotWhite: true,
    editorTransparent: true,
    easelBtnVisible: true,
    lightIsWhite: true
  });
  if (process.env.AERO_STUDIO_PREVIEW) {
    await run("{ const m = document.getElementById('studio-overlay'); m.style.transition = 'none'; m.style.opacity = '1'; document.getElementById('toast-container')?.replaceChildren(); m.offsetHeight; }");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_STUDIO_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_STUDIO_PREVIEW, (await wc.capturePage()).toPNG());
    await run("{ const m = document.getElementById('studio-overlay'); m.style.transition = ''; m.style.opacity = ''; }");
  }
  await run(`(() => {
    document.getElementById('studio-overlay').classList.remove('show');
    if (window.__stPrevBg) applySidebarTheme(window.__stPrevBg);
  })()`);

  // Verify multi-audio manager button, popover controls, and 30s paused expiry keeping the last remaining audio
  const multiAudioCheck = await run(`(() => {
    const t1 = createNewTab('https://www.youtube.com/watch?v=vid1', false, state.activeSpace, 'Song One - YouTube');
    const t2 = createNewTab('https://open.spotify.com/track/vid2', false, state.activeSpace, 'Song Two | Spotify');
    window.__ma1 = t1.id;
    window.__ma2 = t2.id;

    // 1 session -> multi button hidden
    upsertMediaSession(t1, { playing: true, title: 'Midnight City', artist: 'M83', currentTime: 40, duration: 120 });
    state.audibleTabs.add(t1.id);
    currentMediaTabId = t1.id;
    updateSidebarAudioPlayer();
    const singleHidden = document.getElementById('audio-player-all-btn').classList.contains('hidden');

    // 2 sessions -> multi button visible with '2', opens manager with 2 cards
    upsertMediaSession(t2, { playing: false, title: 'Resonance', artist: 'HOME', currentTime: 72, duration: 210, pausedAt: Date.now() });
    updateSidebarAudioPlayer();
    const multiShown = !document.getElementById('audio-player-all-btn').classList.contains('hidden');
    const multiCount = document.getElementById('audio-player-all-count').textContent;

    document.getElementById('audio-player-all-btn').click();
    const mgrOpened = document.getElementById('media-manager-panel').classList.contains('show');
    const mgrItems = document.querySelectorAll('#media-manager-list .media-mgr-item').length;
    return { singleHidden, multiShown, multiCount, mgrOpened, mgrItems };
  })()`);
  assert.deepEqual(multiAudioCheck, {
    singleHidden: true,
    multiShown: true,
    multiCount: '2',
    mgrOpened: true,
    mgrItems: 2
  });

  if (process.env.AERO_MEDIA_MGR_PREVIEW) {
    await run(`(() => {
      window.__mmPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      applySidebarTheme('#252734');
      const t1 = state.tabs.find(x => x.id === window.__ma1);
      const t2 = state.tabs.find(x => x.id === window.__ma2);
      const mkArt = (c1, c2) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + c1 + '"/><stop offset="100%" stop-color="' + c2 + '"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><polygon points="26,20 46,32 26,44" fill="#fff" opacity="0.9"/></svg>');
      if (t1) upsertMediaSession(t1, { artwork: mkArt('#3b3355', '#6c5ce7') });
      if (t2) upsertMediaSession(t2, { artwork: mkArt('#1d3557', '#457b9d') });
      document.getElementById('toast-container')?.replaceChildren();
      renderMediaManagerPanel();
      document.getElementById('media-manager-panel').classList.add('show');
    })()`);
    await wait(140);
    fs.mkdirSync(path.dirname(process.env.AERO_MEDIA_MGR_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_MEDIA_MGR_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => { if (window.__mmPrevBg) applySidebarTheme(window.__mmPrevBg); })()`);
  }

  const expiryCheck = await run(`(() => {
    const now = Date.now();
    const t1 = state.tabs.find(x => x.id === window.__ma1);
    const t2 = state.tabs.find(x => x.id === window.__ma2);

    // Case A: t1 playing, t2 paused for 31s -> t2 removed, t1 stays
    state.audibleTabs.add(t1.id);
    upsertMediaSession(t1, { playing: true });
    state.audibleTabs.delete(t2.id);
    upsertMediaSession(t2, { playing: false, pausedAt: now - 31000 });
    pruneExpiredPausedMedia(now);
    const keptPlayingSize = mediaSessions.size;
    const keptPlayingId = mediaSessions.has(t1.id) && !mediaSessions.has(t2.id);

    // Case B: both paused > 30s (t1 older than t2) -> oldest t1 removed, last t2 KEPT
    upsertMediaSession(t2, { playing: false, pausedAt: now - 30500 });
    state.audibleTabs.delete(t1.id);
    upsertMediaSession(t1, { playing: false, pausedAt: now - 32000 });
    pruneExpiredPausedMedia(now);
    const keptLastSize = mediaSessions.size;
    const keptNewest = !mediaSessions.has(t1.id) && mediaSessions.has(t2.id);
    const multiHiddenAfter = document.getElementById('audio-player-all-btn').classList.contains('hidden');

    // Even after another 60s, the LAST remaining audio MUST stay!
    pruneExpiredPausedMedia(now + 60000);
    const stillKeptLast = mediaSessions.size === 1 && mediaSessions.has(t2.id);

    closeAllPopovers();
    dismissMediaSession(t2.id);
    closeTab(t1.id);
    closeTab(t2.id);
    return { keptPlayingSize, keptPlayingId, keptLastSize, keptNewest, multiHiddenAfter, stillKeptLast };
  })()`);
  assert.deepEqual(expiryCheck, {
    keptPlayingSize: 1,
    keptPlayingId: true,
    keptLastSize: 1,
    keptNewest: true,
    multiHiddenAfter: true,
    stillKeptLast: true
  });

  // Tab Hover Card: no native title tooltips on tabs/favorites + interactive popup & actions
  const hoverFavId = await run(`(() => {
    const t = createNewTab('https://example.com/article', false, state.activeSpace, 'Aide aux révisions — Chapitre 4', true);
    t.pinnedUrl = 'https://example.com/';
    t.favicon = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#6366f1"/><circle cx="16" cy="16" r="7" fill="#fff"/></svg>');
    renderTabs();
    return t.id;
  })()`);
  const hoverCheck = await run(`(() => {
    const id = ${JSON.stringify(hoverFavId)};
    const favTabs = Array.from(document.querySelectorAll('.fav-item'));
    const sideTabs = Array.from(document.querySelectorAll('.tab-item:not(.split-tab-item), .split-tab-half'));
    const topTabs = Array.from(document.querySelectorAll('.top-tab-item:not(.top-tab-split), .top-split-half'));
    const noNativeTitles = [...favTabs, ...sideTabs, ...topTabs].every(el => !el.hasAttribute('title'));
    const hasAriaLabels = [...favTabs, ...sideTabs, ...topTabs].every(el => !!el.getAttribute('aria-label'));

    const favEl = document.querySelector('.fav-item[data-id="' + id + '"]');
    showTabHoverCard(id, favEl);
    const card = document.getElementById('tab-hover-card');
    const favRect = favEl.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const actionIds = Array.from(card.querySelectorAll('.tab-hover-act')).map(b => b.dataset.hoverAction);
    const badgeTexts = Array.from(card.querySelectorAll('.tab-hover-badge')).map(b => b.textContent);
    return {
      noNativeTitles,
      hasAriaLabels,
      shown: card.classList.contains('show') && !card.classList.contains('hidden'),
      belowFav: cardRect.top >= favRect.bottom - 1,
      inViewport: cardRect.left >= 0 && cardRect.right <= window.innerWidth && cardRect.bottom <= window.innerHeight,
      title: document.getElementById('tab-hover-title').textContent,
      url: document.getElementById('tab-hover-url').textContent,
      badgeTexts,
      hasCoreActions: ['reset', 'copy', 'pin', 'duplicate', 'close'].every(a => actionIds.includes(a))
    };
  })()`);
  assert.deepEqual(hoverCheck, {
    noNativeTitles: true,
    hasAriaLabels: true,
    shown: true,
    belowFav: true,
    inViewport: true,
    title: 'Aide aux révisions — Chapitre 4',
    url: 'example.com/article',
    badgeTexts: ['Modifié'],
    hasCoreActions: true
  });

  if (process.env.AERO_TAB_HOVER_PREVIEW) {
    await run(`(() => {
      window.__thPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      applySidebarTheme('#252734');
      document.getElementById('toast-container')?.replaceChildren();
      const favEl = document.querySelector('.fav-item[data-id="${hoverFavId}"]');
      if (favEl) showTabHoverCard(${JSON.stringify(hoverFavId)}, favEl);
    })()`);
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_TAB_HOVER_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_TAB_HOVER_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => { if (window.__thPrevBg) applySidebarTheme(window.__thPrevBg); })()`);
  }

  const hoverActionsCheck = await run(`(() => {
    const id = ${JSON.stringify(hoverFavId)};
    const t = state.tabs.find(x => x.id === id);
    const resetBtn = document.querySelector('#tab-hover-card [data-hover-action="reset"]');
    resetBtn.click();
    const card = document.getElementById('tab-hover-card');
    const closedAfterReset = !card.classList.contains('show') && card.classList.contains('hidden');
    const resetUrlOk = t.url === 'https://example.com/';

    const sideEl = document.querySelector('.tab-item:not(.split-tab-item)[data-id]');
    let belowSideTab = false;
    let closedOnEscape = false;
    if (sideEl) {
      showTabHoverCard(sideEl.dataset.id, sideEl);
      const sideRect = sideEl.getBoundingClientRect();
      const cRect = card.getBoundingClientRect();
      belowSideTab = cRect.top >= sideRect.bottom - 1 && cRect.left >= 0 && cRect.right <= window.innerWidth;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      closedOnEscape = !card.classList.contains('show') && card.classList.contains('hidden');
    }

    closeTab(id);
    return { closedAfterReset, resetUrlOk, belowSideTab, closedOnEscape };
  })()`);
  assert.deepEqual(hoverActionsCheck, {
    closedAfterReset: true,
    resetUrlOk: true,
    belowSideTab: true,
    closedOnEscape: true
  });

  // New Tab Page: full Aero view with future logo, 3-color space halo, search field & click-to-open search history
  const ntpCheck = await run(`(() => {
    clearSearchHistory();
    document.getElementById('new-tab-btn').click();
    const ntp = document.getElementById('aero-ntp');
    const cmd = document.getElementById('command-bar-overlay');
    const rootStyle = getComputedStyle(document.documentElement);
    const h1 = rootStyle.getPropertyValue('--ntp-halo-1').trim();
    const h2 = rootStyle.getPropertyValue('--ntp-halo-2').trim();
    const h3 = rootStyle.getPropertyValue('--ntp-halo-3').trim();
    const histPanel = document.getElementById('ntp-history-panel');
    const omniText = document.getElementById('omnibox-text').innerText;
    return {
      cmdHidden: !cmd.classList.contains('show'),
      ntpShown: ntp && !ntp.classList.contains('hidden'),
      hasLogo: Boolean(
        ntp.querySelector('.ntp-logo img.ntp-logo-img--dark')?.complete &&
        ntp.querySelector('.ntp-logo img.ntp-logo-img--dark')?.naturalWidth > 0 &&
        ntp.querySelector('.ntp-logo img.ntp-logo-img--light')?.complete &&
        ntp.querySelector('.ntp-logo img.ntp-logo-img--light')?.naturalWidth > 0
      ),
      orbCount: ntp.querySelectorAll('.ntp-halo-orb').length,
      distinctHalos: new Set([h1, h2, h3]).size === 3 && h1 !== '' && h2 !== '' && h3 !== '',
      historyInitiallyHidden: histPanel.classList.contains('hidden'),
      omniNotBlank: omniText !== 'about:blank',
      h1Space0: h1
    };
  })()`);
  assert.equal(ntpCheck.cmdHidden, true);
  assert.equal(ntpCheck.ntpShown, true);
  assert.equal(ntpCheck.hasLogo, true);
  assert.equal(ntpCheck.orbCount, 3);
  assert.equal(ntpCheck.distinctHalos, true);
  assert.equal(ntpCheck.historyInitiallyHidden, true);
  assert.equal(ntpCheck.omniNotBlank, true);

  if (process.env.AERO_NTP_PREVIEW) {
    await run(`(() => {
      window.__ntpPrevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim();
      applySidebarTheme('#252734');
      applySpaceColor(0);
      document.getElementById('toast-container')?.replaceChildren();
    })()`);
    await wait(180);
    fs.mkdirSync(path.dirname(process.env.AERO_NTP_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_NTP_PREVIEW, (await wc.capturePage()).toPNG());
  }

  const ntpHistoryCheck = await run(`(() => {
    recordSearchQuery('electron webview api');
    recordSearchQuery('aero browser split view');
    recordSearchQuery('css radial gradient halo');
    document.getElementById('ntp-input').click();
    const histPanel = document.getElementById('ntp-history-panel');
    const items = Array.from(histPanel.querySelectorAll('.ntp-history-item .ntp-history-text')).map(el => el.textContent);
    return {
      openedOnClick: !histPanel.classList.contains('hidden'),
      items
    };
  })()`);
  assert.deepEqual(ntpHistoryCheck, {
    openedOnClick: true,
    items: ['css radial gradient halo', 'aero browser split view', 'electron webview api']
  });

  if (process.env.AERO_NTP_HISTORY_PREVIEW) {
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_NTP_HISTORY_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_NTP_HISTORY_PREVIEW, (await wc.capturePage()).toPNG());
  }

  const enginePickerCheck = await run(`(() => {
    const btn = document.getElementById('ntp-engine-btn');
    const pillHasLogo = Boolean(btn.querySelector('svg'));
    btn.click();
    const popup = document.getElementById('mode-picker-popup');
    const form = document.getElementById('ntp-search-form');
    const popR = popup.getBoundingClientRect();
    const formR = form.getBoundingClientRect();
    const leftAligned = Math.abs(parseFloat(popup.style.left) - formR.left) <= 1.5 && Math.abs(popR.left - formR.left) <= 1.5;
    const gapIs8 = Math.abs((parseFloat(popup.style.top) - formR.bottom) - 8) <= 2;
    const items = Array.from(popup.querySelectorAll('.mode-picker-item'));
    const allHaveLogo = items.length === 4 && items.every(el => Boolean(el.querySelector('.mode-picker-item-icon svg')));
    const noDescriptions = popup.querySelectorAll('.mode-picker-item-desc').length === 0;
    return { pillHasLogo, count: items.length, allHaveLogo, noDescriptions, leftAligned, gapIs8 };
  })()`);
  assert.deepEqual(enginePickerCheck, {
    pillHasLogo: true,
    count: 4,
    allHaveLogo: true,
    noDescriptions: true,
    leftAligned: true,
    gapIs8: true
  });
  if (process.env.AERO_ENGINE_PICKER_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_ENGINE_PICKER_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_ENGINE_PICKER_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("closeModePickerPopup();");

  const ntpNavCheck = await run(`(() => {
    applySpaceColor(1);
    const h1Space1 = getComputedStyle(document.documentElement).getPropertyValue('--ntp-halo-1').trim();
    const changedHalo = h1Space1 !== ${JSON.stringify(ntpCheck.h1Space0)};
    applySpaceColor(0);
    if (window.__ntpPrevBg) applySidebarTheme(window.__ntpPrevBg);
    const ntpTabId = state.activeTabId.left;
    document.querySelector('#ntp-history-panel .ntp-history-item').click();
    const navigatedUrl = state.tabs.find(t => t.id === ntpTabId)?.url || '';
    const ntpHeldInitially = document.getElementById('aero-ntp').classList.contains('is-transition-hold');
    finishPaneTransition('left');
    return { changedHalo, ntpTabId, ntpHeldInitially, navigatedToSearch: /q=css(%20|\\+)radial/i.test(navigatedUrl) };
  })()`);
  let ntpHiddenAfterNav = false;
  for (let i = 0; i < 20; i++) {
    ntpHiddenAfterNav = await run("document.getElementById('aero-ntp').classList.contains('hidden')");
    if (ntpHiddenAfterNav) break;
    await wait(50);
  }
  await run(`(() => {
    closeTab(${JSON.stringify(ntpNavCheck.ntpTabId)});
    clearSearchHistory();
  })()`);
  assert.deepEqual({
    changedHalo: ntpNavCheck.changedHalo,
    ntpHeldInitially: ntpNavCheck.ntpHeldInitially,
    ntpHiddenAfterNav,
    navigatedToSearch: ntpNavCheck.navigatedToSearch
  }, {
    changedHalo: true,
    ntpHeldInitially: true,
    ntpHiddenAfterNav: true,
    navigatedToSearch: true
  });

  // Smooth Tab Transition & Theme-Adaptive OLED Black / Pure White Loading Veil
  const themeVeilCheck = await run(`(() => {
    const prevBg = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-bg').trim() || '#252734';
    const veil = ensurePaneLoadingVeil(document.getElementById('left-panel'));

    applySidebarTheme('#1a1b26');
    const darkContentBg = getComputedStyle(document.documentElement).getPropertyValue('--content-bg').trim();
    const darkVeilBg = getComputedStyle(veil).backgroundColor;

    applySidebarTheme('#f0f0f4');
    const lightContentBg = getComputedStyle(document.documentElement).getPropertyValue('--content-bg').trim();
    const lightVeilBg = getComputedStyle(veil).backgroundColor;

    applySidebarTheme('#1a1b26');
    const tA = createNewTab('https://example.org/prev', false, state.activeSpace, 'Prev');
    const tB = createNewTab('https://example.org/slow', false, state.activeSpace, 'Slow');
    selectTab(tA.id);
    const wA = document.querySelector('webview[data-id="' + tA.id + '"]');
    wA._aeroReady = true;
    wA._aeroLoading = false;
    cancelPaneTransition('left', { immediate: true });

    // Switch to loading tab B -> A MUST remain visible on top (is-transition-hold) while only 1 webview is active
    selectTab(tB.id);
    const wB = document.querySelector('webview[data-id="' + tB.id + '"]');
    wB._aeroReady = false;
    wB._aeroLoading = true;
    const heldA = wA.classList.contains('offscreen-tab') && wA.classList.contains('is-transition-hold');
    const activeCount = document.querySelectorAll('webview:not(.offscreen-tab)').length;
    const veilHiddenInitially = !veil.classList.contains('show');

    window.__trPrevBg = prevBg;
    window.__trA = tA.id;
    window.__trB = tB.id;
    return { darkContentBg, darkVeilBg, lightContentBg, lightVeilBg, heldA, activeCount, veilHiddenInitially };
  })()`);
  assert.deepEqual(themeVeilCheck, {
    darkContentBg: '#000000',
    darkVeilBg: 'rgb(0, 0, 0)',
    lightContentBg: '#ffffff',
    lightVeilBg: 'rgb(255, 255, 255)',
    heldA: true,
    activeCount: 1,
    veilHiddenInitially: true
  });

  // Verify 420ms slow-load threshold deterministically releases previous page and shows OLED black veil
  await run(`(() => {
    const wA = document.querySelector('webview[data-id="' + window.__trA + '"]');
    const wB = document.querySelector('webview[data-id="' + window.__trB + '"]');
    wB._aeroReady = false;
    wB._aeroLoading = true;
    beginPaneTransition('left', wA, wB, { id: 'tab_slow_sim', url: 'https://example.org/slow' });
  })()`);
  await wait(430);
  for (let i = 0; i < 12; i++) {
    if (await run("Boolean(document.querySelector('#left-panel .pane-loading-veil')?.classList.contains('show'))")) break;
    await wait(50);
  }
  const slowVeilCheck = await run(`(() => {
    const wA = document.querySelector('webview[data-id="' + window.__trA + '"]');
    const veil = document.querySelector('#left-panel .pane-loading-veil');
    const releasedA = !wA.classList.contains('is-transition-hold');
    const veilShown = veil.classList.contains('show') && !veil.classList.contains('hidden');
    notifyWebviewPainted('tab_slow_sim');
    return { releasedA, veilShown };
  })()`);
  assert.deepEqual(slowVeilCheck, { releasedA: true, veilShown: true });
  await wait(240);
  const finishCheck = await run(`(() => {
    const veil = document.querySelector('#left-panel .pane-loading-veil');
    const veilCleared = !veil.classList.contains('show') && veil.classList.contains('hidden');
    closeTab(window.__trA);
    closeTab(window.__trB);
    applySidebarTheme(window.__trPrevBg);
    return { veilCleared };
  })()`);
  assert.deepEqual(finishCheck, { veilCleared: true });

  // Regression: switching back to an already-ready tab with background _aeroLoading=true
  // (from another tab or from #aero-ntp) must be instant with zero hold or veil.
  const instantReadyCheck = await run(`(() => {
    const tReady = createNewTab('https://example.org/ready', false, state.activeSpace, 'Ready');
    const tOther = createNewTab('https://example.org/other', false, state.activeSpace, 'Other');
    const tBlank = createNewTab('about:blank', false, state.activeSpace, 'NTP');
    selectTab(tReady.id);
    const wReady = document.querySelector('webview[data-id="' + tReady.id + '"]');
    wReady._aeroReady = true;
    wReady._aeroLoading = true; // simulated background XHR / streaming

    selectTab(tOther.id);
    const wOther = document.querySelector('webview[data-id="' + tOther.id + '"]');
    wOther._aeroReady = true;
    cancelPaneTransition('left', { immediate: true });

    // Switch tab -> ready tab
    selectTab(tReady.id);
    const veil = document.querySelector('#left-panel .pane-loading-veil');
    const tabSwitchInstant = !paneTransitions.has('left') &&
      !wOther.classList.contains('is-transition-hold') &&
      (!veil || !veil.classList.contains('show'));

    // Switch NTP -> ready tab
    selectTab(tBlank.id);
    selectTab(tReady.id);
    const ntp = document.getElementById('aero-ntp');
    const ntpSwitchInstant = !paneTransitions.has('left') &&
      !ntp.classList.contains('is-transition-hold') &&
      ntp.classList.contains('hidden') &&
      (!veil || !veil.classList.contains('show'));

    closeTab(tBlank.id);
    closeTab(tOther.id);
    closeTab(tReady.id);
    return { tabSwitchInstant, ntpSwitchInstant };
  })()`);
  assert.deepEqual(instantReadyCheck, { tabSwitchInstant: true, ntpSwitchInstant: true });

  // Sidebar space switching horizontal scroll animation
  const spaceSlideCheck = await run(`(() => {
    const inner = document.getElementById('space-scroll-inner');
    const area = document.getElementById('tabs-scroll-area');
    switchSpace(1);
    const ghost1 = area.querySelector('.space-slide-ghost');
    const nextIn = inner.classList.contains('is-entering-next');
    const nextOut = Boolean(ghost1 && ghost1.classList.contains('is-leaving-next'));
    const noDupIds = Boolean(ghost1 && !ghost1.id && ghost1.querySelectorAll('[id]').length === 0);

    switchSpace(0);
    const ghostsAfterReverse = area.querySelectorAll('.space-slide-ghost');
    const prevIn = inner.classList.contains('is-entering-prev');
    const prevOut = ghostsAfterReverse.length === 1 && ghostsAfterReverse[0].classList.contains('is-leaving-prev');
    return { nextIn, nextOut, noDupIds, prevIn, prevOut };
  })()`);
  assert.deepEqual(spaceSlideCheck, {
    nextIn: true,
    nextOut: true,
    noDupIds: true,
    prevIn: true,
    prevOut: true
  });
  await wait(320);
  const slideCleaned = await run(`(() => {
    const inner = document.getElementById('space-scroll-inner');
    const area = document.getElementById('tabs-scroll-area');
    return {
      ghostCount: area.querySelectorAll('.space-slide-ghost').length,
      cleanClasses: !inner.classList.contains('is-entering-next') && !inner.classList.contains('is-entering-prev')
    };
  })()`);
  assert.deepEqual(slideCleaned, { ghostCount: 0, cleanClasses: true });

  // Fibonacci spacing tokens defined and applied across key surfaces
  const fibCheck = await run(`(() => {
    const rs = getComputedStyle(document.documentElement);
    const tokens = {
      f5: rs.getPropertyValue('--fib-5').trim(),
      f8: rs.getPropertyValue('--fib-8').trim(),
      f13: rs.getPropertyValue('--fib-13').trim(),
      f21: rs.getPropertyValue('--fib-21').trim(),
      f34: rs.getPropertyValue('--fib-34').trim()
    };
    const ntpGap = getComputedStyle(document.querySelector('.ntp-stage')).gap;
    const hoverPad = getComputedStyle(document.getElementById('tab-hover-card')).padding;
    return { tokens, ntpGap, hoverPad };
  })()`);
  assert.deepEqual(fibCheck, {
    tokens: { f5: '5px', f8: '8px', f13: '13px', f21: '21px', f34: '34px' },
    ntpGap: '21px',
    hoverPad: '13px'
  });

  // Warm tabs (visibility:hidden for true Chromium background occlusion + inert, keeping webview instance alive), 15-min default suspend, configurable settings, and MRU closeTab
  const warmTabsCheck = await run(`(() => {
    const defaultSuspend = state.settings.suspendTimeMinutes;
    const suspendOpts = [...document.querySelectorAll('#setting-suspend-time option')].map(o => o.value);
    const limitOpts = [...document.querySelectorAll('#setting-live-limit option')].map(o => o.value);
    const archiveOpts = [...document.querySelectorAll('#setting-archive-time option')].map(o => o.value);

    const prevSpace = state.activeSpace;
    const tabA = createNewTab('about:blank', false, prevSpace, 'Warm Tab A');
    const tabZ = createNewTab('about:blank', false, prevSpace, 'Older Tab Z');
    tabZ.lastAccessed = 1000;
    selectTab(tabA.id);
    const wvA = document.querySelector('webview[data-id="' + tabA.id + '"]');
    const tabB = createNewTab('about:blank', false, prevSpace, 'Temp Tab B');
    selectTab(tabB.id);
    const wvAOffscreenStyle = getComputedStyle(wvA);
    const offscreenOpacity = wvAOffscreenStyle.opacity;
    const offscreenVisibility = wvAOffscreenStyle.visibility;
    const offscreenInert = wvA.inert === true;
    const offscreenEvents = wvAOffscreenStyle.pointerEvents;

    closeTab(tabB.id);
    const activeAfterClose = state.activeTabId.left;
    const wvAAfter = document.querySelector('webview[data-id="' + tabA.id + '"]');
    const sameInstance = wvAAfter === wvA;
    const restoredInert = wvAAfter ? wvAAfter.inert : null;

    closeTab(tabZ.id);
    closeTab(tabA.id);
    return {
      defaultSuspend,
      suspendOpts,
      limitOpts,
      archiveOpts,
      offscreenOpacity,
      offscreenVisibility,
      offscreenInert,
      offscreenEvents,
      returnedToA: activeAfterClose === tabA.id,
      sameInstance,
      restoredInert
    };
  })()`);
  assert.deepEqual(warmTabsCheck, {
    defaultSuspend: 15,
    suspendOpts: ['5', '15', '30', '60', '120'],
    limitOpts: ['5', '10', '15', '25', '0'],
    archiveOpts: ['1', '12', '24', '168', '0'],
    offscreenOpacity: '0',
    offscreenVisibility: 'hidden',
    offscreenInert: true,
    offscreenEvents: 'none',
    returnedToA: true,
    sameInstance: true,
    restoredInert: false
  });

  const guest = require('electron').webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
  assert.equal(guest.session, session.defaultSession);
  assert.notEqual(wc.session,guest.session);
  const tabCountBefore = await run("state.tabs.length");
  const ntpHiddenBefore = await run("document.querySelector('#aero-ntp').classList.contains('hidden')");
  guest.sendInputEvent({type:'keyDown',keyCode:'T',modifiers:['control']});
  await wait(180);
  assert.equal(await run("document.querySelector('#command-bar-overlay').classList.contains('show')"),true);
  assert.equal(await run("document.querySelector('#aero-ntp').classList.contains('hidden')"), ntpHiddenBefore);
  assert.equal(await run("state.tabs.length"), tabCountBefore);
  await run("closeCommandBar();");
  await run("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true }));");
  await wait(120);
  assert.equal(await run("document.querySelector('#command-bar-overlay').classList.contains('show')"),true);
  await run("closeCommandBar();");
  // Legacy Ctrl+T placeholder must never appear on startup or empty left viewport
  const startupPlaceholderCheck = await run(`(() => {
    const ph = document.getElementById('left-placeholder');
    const prevId = state.activeTabId.left;
    const initiallyHidden = ph.classList.contains('hidden');
    const noLegacyText = !ph.textContent.includes('Ctrl + T');
    state.activeTabId.left = null;
    clearViewport('left');
    const stillHiddenAfterClear = ph.classList.contains('hidden');
    const ntpShown = !document.getElementById('aero-ntp').classList.contains('hidden');
    if (prevId) selectTab(prevId, 'left');
    return { initiallyHidden, noLegacyText, stillHiddenAfterClear, ntpShown };
  })()`);
  assert.deepEqual(startupPlaceholderCheck, {
    initiallyHidden: true,
    noLegacyText: true,
    stillHiddenAfterClear: true,
    ntpShown: true
  });

  // In-app Aero confirmation dialog (replaces native Windows confirm())
  const confirmCancelPromise = run(`(() => {
    window.__aeroConfirmRes = null;
    showAeroConfirm({
      title: 'Supprimer cet espace ?',
      message: 'Les onglets ouverts dans cet espace seront fermés. Vos favoris seront conservés.',
      confirmLabel: 'Supprimer',
      danger: true
    }).then(r => { window.__aeroConfirmRes = r; });
    return document.getElementById('aero-confirm-modal').classList.contains('show');
  })()`);
  assert.equal(await confirmCancelPromise, true);
  if (process.env.AERO_CONFIRM_PREVIEW) {
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_CONFIRM_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_CONFIRM_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("document.getElementById('aero-confirm-cancel').click();");
  await wait(40);
  assert.equal(await run("window.__aeroConfirmRes"), false);
  assert.equal(await run("!document.getElementById('aero-confirm-modal').classList.contains('show')"), true);
  const confirmOkRes = await run(`(async () => {
    const p = showAeroConfirm({ title: 'Effacer ?', message: 'Test OK', confirmLabel: 'Effacer', danger: true });
    document.getElementById('aero-confirm-ok').click();
    return await p;
  })()`);
  assert.equal(confirmOkRes, true);
  const confirmEscRes = await run(`(async () => {
    const p = showAeroConfirm({ title: 'Fermer ?', message: 'Test Escape' });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return await p;
  })()`);
  assert.equal(confirmEscRes, false);

  // Verify New Tab items display the adaptive Aero logo while web tabs without favicon keep the globe SVG
  const newTabLogoCheck = await run(`(() => {
    const newTab = createNewTab('about:blank', false, state.activeSpace, 'Nouvel onglet');
    const webTab = createNewTab('https://example.invalid/no-icon', false, state.activeSpace, 'Sans icone');
    webTab.favicon = null;
    renderTabs();
    const ntEl = document.querySelector('#today-tabs-list .tab-item[data-id="' + newTab.id + '"] .tab-fav');
    const wtEl = document.querySelector('#today-tabs-list .tab-item[data-id="' + webTab.id + '"] .tab-fav');
    const ntMark = ntEl?.querySelector('.aero-mark');
    const ntDarkSrc = ntMark?.querySelector('.aero-mark__dark')?.getAttribute('src') || '';
    const ntLightSrc = ntMark?.querySelector('.aero-mark__light')?.getAttribute('src') || '';
    const ntHasGlobe = !!ntEl?.querySelector('svg');
    const ntDarkShown = ntMark ? getComputedStyle(ntMark.querySelector('.aero-mark__dark')).display !== 'none' : false;
    const ntLightShown = ntMark ? getComputedStyle(ntMark.querySelector('.aero-mark__light')).display !== 'none' : false;
    const wtHasMark = !!wtEl?.querySelector('.aero-mark');
    const wtHasGlobe = !!wtEl?.querySelector('svg');
    // Also verify updateTabDOM switches Aero logo -> globe when navigating away from about:blank without favicon
    newTab.url = 'https://example.invalid/after-nav';
    newTab.favicon = null;
    updateTabDOM(newTab);
    const afterNavHasMark = !!document.querySelector('#today-tabs-list .tab-item[data-id="' + newTab.id + '"] .tab-fav .aero-mark');
    const afterNavHasGlobe = !!document.querySelector('#today-tabs-list .tab-item[data-id="' + newTab.id + '"] .tab-fav svg');
    // Clean up both temporary tabs
    closeTab(newTab.id);
    closeTab(webTab.id);
    return {
      ntHasMark: !!ntMark,
      ntDarkSrc,
      ntLightSrc,
      ntHasGlobe,
      ntSingleThemeVisible: ntDarkShown !== ntLightShown,
      wtHasMark,
      wtHasGlobe,
      afterNavHasMark,
      afterNavHasGlobe
    };
  })()`);
  assert.deepEqual(newTabLogoCheck, {
    ntHasMark: true,
    ntDarkSrc: 'assets/aero-logo-white.png',
    ntLightSrc: 'assets/aero-logo.png',
    ntHasGlobe: false,
    ntSingleThemeVisible: true,
    wtHasMark: false,
    wtHasGlobe: true,
    afterNavHasMark: false,
    afterNavHasGlobe: true
  });

  // Verify real site/tab favicons appear in NTP search suggestions, Command Bar, and History popover
  const searchFaviconCheck = await run(`(async () => {
    const savedHistory = [...state.history];
    const mockPng = ${JSON.stringify(mockFavPng)};
    const openTab = createNewTab('https://open-origin.test/watch', false, state.activeSpace, 'OpenOrigin Video');
    openTab.favicon = mockPng;
    state.history = [
      { title: 'OpenOrigin Channel', url: 'https://open-origin.test/channel', timestamp: Date.now() },
      { title: 'FavResolve Home', url: 'https://fav-resolve.test/home', timestamp: Date.now() - 1000 }
    ];
    // 1. NTP search suggestions (history from open tab origin + async resolve-site-favicon + open tab row)
    renderNtpHistory('origin');
    const ntpTabImg = document.querySelector('#ntp-history-panel .ntp-history-item[data-kind="tab"] .ntp-history-icon img');
    const ntpOriginHistImg = document.querySelector('#ntp-history-panel .ntp-history-item[data-kind="site"] .ntp-history-icon img');

    renderNtpHistory('favresolve');
    await new Promise(r => setTimeout(r, 120));
    const ntpResolvedImg = document.querySelector('#ntp-history-panel .ntp-history-item[data-kind="site"] .ntp-history-icon img');
    const ntpResolvedNoGlobe = !document.querySelector('#ntp-history-panel .ntp-history-item[data-kind="site"] .ntp-history-icon svg');
    const backfilled = state.history.find(h => h.url === 'https://fav-resolve.test/home')?.favicon === mockPng;
    hideNtpHistory();

    // 2. Command Bar history item icon
    openCommandBar(false);
    renderSuggestions('favresolve');
    const cmdHistImg = Array.from(document.querySelectorAll('#command-results .result-item'))
      .find(el => el.textContent.includes('FavResolve Home'))
      ?.querySelector('.result-icon img');
    closeCommandBar();

    // 3. History popover icon
    renderHistoryPanel();
    const popHistImg = Array.from(document.querySelectorAll('#history-list .history-item'))
      .find(el => el.textContent.includes('FavResolve Home'))
      ?.querySelector('.history-item-icon img');

    // Clean up
    closeTab(openTab.id);
    state.history = savedHistory;
    resolvedOriginFavicons.delete('https://open-origin.test');
    resolvedOriginFavicons.delete('https://fav-resolve.test');
    renderHistoryPanel();
    return {
      ntpTabHasPng: Boolean(ntpTabImg?.src?.startsWith('data:image/png;')),
      ntpOriginHistHasPng: Boolean(ntpOriginHistImg?.src?.startsWith('data:image/png;')),
      ntpResolvedHasPng: Boolean(ntpResolvedImg?.src?.startsWith('data:image/png;')),
      ntpResolvedNoGlobe,
      backfilled,
      cmdHistHasPng: Boolean(cmdHistImg?.src?.startsWith('data:image/png;')),
      popHistHasPng: Boolean(popHistImg?.src?.startsWith('data:image/png;'))
    };
  })()`);
  assert.deepEqual(searchFaviconCheck, {
    ntpTabHasPng: true,
    ntpOriginHistHasPng: true,
    ntpResolvedHasPng: true,
    ntpResolvedNoGlobe: true,
    backfilled: true,
    cmdHistHasPng: true,
    popHistHasPng: true
  });

  // Verify dedicated IA Settings pane, API key unlock, safe Markdown AI sidebar, Command Bar AI & Boost AI bar
  const aiSettingsCheck = await run(`(async () => {
    openSettingsModal('ai');
    await new Promise(r => setTimeout(r, 80));
    const paneActive = document.querySelector('.prefs-pane[data-pane="ai"]').classList.contains('active');
    const initiallyOffline = document.getElementById('settings-ai-mode-badge').textContent === 'Hors-ligne';
    const featuresLockedBefore = document.getElementById('ai-features-section').classList.contains('is-locked');
    // Switch provider pills: openai -> openrouter -> lmstudio -> gemini
    document.querySelector('[data-pills-for="setting-ai-provider"] [data-value="openai"]').click();
    await new Promise(r => setTimeout(r, 60));
    const openaiModel = document.getElementById('setting-ai-model').value;
    document.querySelector('[data-pills-for="setting-ai-provider"] [data-value="openrouter"]').click();
    await new Promise(r => setTimeout(r, 60));
    const openrouterModel = document.getElementById('setting-ai-model').value;
    const openrouterEndpointHidden = document.getElementById('row-ai-endpoint').classList.contains('hidden');
    document.querySelector('[data-pills-for="setting-ai-provider"] [data-value="lmstudio"]').click();
    await new Promise(r => setTimeout(r, 60));
    const lmstudioModel = document.getElementById('setting-ai-model').value;
    const lmstudioEndpoint = document.getElementById('setting-ai-endpoint').value;
    const lmstudioEndpointShown = !document.getElementById('row-ai-endpoint').classList.contains('hidden');
    document.querySelector('[data-pills-for="setting-ai-provider"] [data-value="gemini"]').click();
    await new Promise(r => setTimeout(r, 60));
    const geminiModel = document.getElementById('setting-ai-model').value;
    // Save key & test connection
    document.getElementById('setting-ai-key').value = 'AIzaTestSecret123456';
    document.getElementById('btn-save-ai-key').click();
    await new Promise(r => setTimeout(r, 100));
    const badgeAfterSave = document.getElementById('settings-ai-mode-badge').textContent;
    const keyInputCleared = document.getElementById('setting-ai-key').value === '';
    const keyHintText = document.getElementById('ai-key-hint').textContent;
    const featuresUnlockedAfter = !document.getElementById('ai-features-section').classList.contains('is-locked');
    document.getElementById('btn-test-ai').click();
    await new Promise(r => setTimeout(r, 80));
    const testText = document.getElementById('ai-test-feedback').textContent;
    return {
      paneActive,
      initiallyOffline,
      featuresLockedBefore,
      openaiModel,
      openrouterModel,
      openrouterEndpointHidden,
      lmstudioModel,
      lmstudioEndpoint,
      lmstudioEndpointShown,
      geminiModel,
      badgeAfterSave,
      keyInputCleared,
      keyHintMasked: keyHintText.includes('AIza••••3456'),
      featuresUnlockedAfter,
      testOk: testText.includes('Connexion réussie')
    };
  })()`);
  assert.deepEqual(aiSettingsCheck, {
    paneActive: true,
    initiallyOffline: true,
    featuresLockedBefore: true,
    openaiModel: 'gpt-4o-mini',
    openrouterModel: 'openrouter/auto',
    openrouterEndpointHidden: true,
    lmstudioModel: 'local-model',
    lmstudioEndpoint: 'http://localhost:1234/v1/chat/completions',
    lmstudioEndpointShown: true,
    geminiModel: 'gemini-2.5-flash',
    badgeAfterSave: 'Connecté',
    keyInputCleared: true,
    keyHintMasked: true,
    featuresUnlockedAfter: true,
    testOk: true
  });
  if (process.env.AERO_AI_SETTINGS_PREVIEW) {
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_AI_SETTINGS_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_AI_SETTINGS_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("document.getElementById('close-settings-btn').click();");

  const aiSidebarCheck = await run(`(async () => {
    const savedNotes = state.notes.map(n => ({ ...n }));
    openAiSidebar();
    await new Promise(r => setTimeout(r, 60));
    const sidebarOpen = !document.getElementById('ai-sidebar').classList.contains('hidden');
    const lockedHidden = document.getElementById('ai-panel-locked').classList.contains('hidden');
    document.getElementById('ai-panel-input').value = 'Résume les points essentiels';
    document.getElementById('ai-panel-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise(r => setTimeout(r, 140));
    const lastBody = document.querySelector('#ai-panel-messages .ai-msg--assistant:last-child .ai-msg-body');
    const hasHeading = Boolean(lastBody?.querySelector('.ai-md-heading'));
    const hasStrong = Boolean(lastBody?.querySelector('strong'));
    const hasCode = Boolean(lastBody?.querySelector('code'));
    const noInjectedImg = !lastBody?.querySelector('img');
    const notesContentBefore = state.notes.filter(n => n.kind === 'note').map(n => n.content || '').join('\\n');
    document.querySelector('#ai-panel-messages .ai-msg--assistant:last-child .ai-msg-action-btn:last-child')?.click();
    const notesContentAfter = state.notes.filter(n => n.kind === 'note').map(n => n.content || '').join('\\n');
    const noteAppended = notesContentAfter.length > notesContentBefore.length && notesContentAfter.includes('Résumé');
    // Command bar includes Ask Aero IA row when unlocked
    openCommandBar(false);
    renderSuggestions('expliquer electron');
    const hasCmdAiRow = Array.from(document.querySelectorAll('#command-results .result-item')).some(el => el.textContent.includes('Demander à Aero IA'));
    closeCommandBar();
    // Boost AI bar visible when unlocked on a web page
    const webTab = createNewTab('https://example.org/boost-ai', false, state.activeSpace, 'Boost AI');
    selectTab(webTab.id);
    openBoostPanel();
    const boostAiVisible = !document.getElementById('boost-ai-bar').classList.contains('hidden');
    closeBoostPanel();
    closeTab(webTab.id);
    // Verify standalone #top-ai-btn and #ai-max-tools clutter are removed, #top-max-btn directly toggles #ai-sidebar, and 4 pure AI prompts live inside #ai-quick-actions
    const noTopAiDuplicate = !document.getElementById('top-ai-btn');
    const noMaxToolsClutter = !document.getElementById('ai-max-tools');
    const aiQuickActionCount = document.querySelectorAll('#ai-sidebar #ai-quick-actions [data-ai-mode]').length;
    closeAiSidebar();
    const closedBeforeMax = document.getElementById('ai-sidebar').classList.contains('hidden');
    document.getElementById('top-max-btn').click();
    const openedByMax = !document.getElementById('ai-sidebar').classList.contains('hidden');
    const noPickerOpened = !document.getElementById('mode-picker-overlay').classList.contains('show');
    document.getElementById('top-max-btn').click();
    const closedByMax = document.getElementById('ai-sidebar').classList.contains('hidden');
    state.notes = savedNotes;
    return { sidebarOpen, lockedHidden, hasHeading, hasStrong, hasCode, noInjectedImg, noteAppended, hasCmdAiRow, boostAiVisible, noTopAiDuplicate, noMaxToolsClutter, aiQuickActionCount, closedBeforeMax, openedByMax, noPickerOpened, closedByMax };
  })()`);
  assert.deepEqual(aiSidebarCheck, {
    sidebarOpen: true,
    lockedHidden: true,
    hasHeading: true,
    hasStrong: true,
    hasCode: true,
    noInjectedImg: true,
    noteAppended: true,
    hasCmdAiRow: true,
    boostAiVisible: true,
    noTopAiDuplicate: true,
    noMaxToolsClutter: true,
    aiQuickActionCount: 4,
    closedBeforeMax: true,
    openedByMax: true,
    noPickerOpened: true,
    closedByMax: true
  });
  if (process.env.AERO_AI_SIDEBAR_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren(); openAiSidebar({ focusInput: false });");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_AI_SIDEBAR_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_AI_SIDEBAR_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("closeAiSidebar(); resetAiConversation();");
  if (process.env.AERO_AI_EMPTY_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren(); openAiSidebar({ focusInput: false });");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_AI_EMPTY_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_AI_EMPTY_PREVIEW, (await wc.capturePage()).toPNG());
    await run("closeAiSidebar();");
  }

  // L'Aérologie: aero.musique/aero.jamal -> jamalmusic.onrender.com, NTP shelf, fx-92 / TI-83 scientific & graphing calculator
  const aerologieCheck = await run(`(async () => {
    const musicUrl = formatUrl('aero.musique');
    const jamalUrl = formatUrl('aero.jamal');
    const calcUrl = formatUrl('aero.calculatrice');
    const calcAliasUrl = formatUrl('aero.fx92');

    // Open New Tab and scroll to L'Aérologie shelf
    openNewTabPage();
    await new Promise(r => setTimeout(r, 80));
    const ntpPlaceholder = document.getElementById('ntp-input').placeholder;
    const ntpScroller = document.getElementById('ntp-scroll');
    ntpScroller.scrollTo({ top: ntpScroller.scrollHeight, behavior: 'instant' });
    const scrolledDown = ntpScroller.scrollTop > 0;
    const shelfCards = Array.from(document.querySelectorAll('#ntp-aerologie-grid .aerologie-card')).map(c => c.dataset.appId);
    renderNtpHistory('aero.');
    const ntpAeroMatches = Array.from(document.querySelectorAll('#ntp-history-panel .ntp-history-item[data-kind="aerologie"]')).length;
    hideNtpHistory();

    // Command bar autocomplete
    openCommandBar(false);
    renderSuggestions('aero.j');
    const cmdJamalMatch = Array.from(document.querySelectorAll('#command-results .result-item')).some(el => el.textContent.includes('Musique'));
    closeCommandBar();

    // Open calculator via aero.calculatrice and wait 220ms to ensure isolated <webview> mounts cleanly
    const ntId = state.activeTabId.left;
    navigateTab(ntId, 'aero.calculatrice', 'left');
    await new Promise(r => setTimeout(r, 220));
    const ntpResetAfterLeave = document.getElementById('ntp-scroll').scrollTop === 0;
    const calcTabUrl = state.tabs.find(t => t.id === ntId)?.url || '';
    const hasCalcTabFav = Boolean(document.querySelector('.tab-item[data-id="' + ntId + '"] .tab-fav .aero-app-fav'));
    const hasCalcWebview = Boolean(document.querySelector('#left-panel webview.aerologie-webview[data-app-id="calculatrice"]:not(.offscreen-tab)'));
    const shellClean = !document.querySelector('.aerologie-surface') &&
      !document.querySelector('link[href*="aerologie.css"]') &&
      !document.querySelector('script[src*="pdf-reader.js"]') &&
      !document.querySelector('script[src*="meteo-globe.js"]');
    const omniAddr = document.getElementById('omnibox-text').innerText.trim();
    const ntpHiddenOnCalc = document.getElementById('aero-ntp').classList.contains('hidden');

    return {
      musicUrl, jamalUrl, calcUrl, calcAliasUrl,
      shelfCards, ntpAeroMatches, cmdJamalMatch,
      calcTabUrl, hasCalcTabFav, hasCalcWebview, shellClean,
      omniAddr, ntpHiddenOnCalc,
      ntpPlaceholder, scrolledDown, ntpResetAfterLeave, calcTabId: ntId
    };
  })()`);
  assert.equal(aerologieCheck.shellClean, true, 'Main browser shell must not load Aérologie CSS/JS/DOM');
  assert.equal(aerologieCheck.hasCalcWebview, true);
  const calcInner = await runInAero('calculatrice', `(async () => {
    const calcSurface = document.querySelector('.aerologie-surface[data-app-id="calculatrice"]');
    const initialResult = calcSurface.querySelector('.fx-lcd-result').textContent;
    const exprInputEl = calcSurface.querySelector('.fx-expr-input');
    const isRealInput = Boolean(exprInputEl?.classList.contains('fx-math-field') && exprInputEl?.tabIndex === 0);
    const displayH0 = calcSurface.querySelector('.fx-display').getBoundingClientRect().height;
    const clickKey = txt => Array.from(calcSurface.querySelectorAll('.fx-key')).find(b => b.textContent === txt)?.click();
    clickKey('2'); clickKey('+'); clickKey('3');
    const livePreview = calcSurface.querySelector('.fx-lcd-result').textContent;
    clickKey('AC');
    clickKey('sin'); clickKey('3'); clickKey('0'); clickKey(')'); clickKey('EXE');
    const exactRes = calcSurface.querySelector('.fx-lcd-result').textContent;
    clickKey('S⇔D');
    const decRes = calcSurface.querySelector('.fx-lcd-result').textContent;
    clickKey('S⇔D');
    clickKey('cos'); clickKey('4'); clickKey('5'); clickKey(')'); clickKey('EXE');
    const cos45Exact = calcSurface.querySelector('.fx-lcd-result').textContent;
    const displayH1 = calcSurface.querySelector('.fx-display').getBoundingClientRect().height;
    const displayHeightStable = Math.abs(displayH1 - displayH0) <= 1;
    calcSurface.querySelector('[data-mode-btn="graph"]').click();
    await new Promise(r => setTimeout(r, 120));
    const graphShown = !calcSurface.querySelector('.fx-lcd-graph').classList.contains('hidden');
    const graphCanvas = calcSurface.querySelector('.fx-graph-canvas');
    const hasCanvas = Boolean(graphCanvas);
    const graphHeight = graphCanvas ? Math.round(graphCanvas.getBoundingClientRect().height) : 0;
    if (graphCanvas) {
      graphCanvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: 400, clientY: 300, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 40));
    }
    calcSurface.querySelector('[data-mode-btn="calc"]').click();
    await new Promise(r => setTimeout(r, 60));
    return { calcMounted: Boolean(calcSurface), initialResult, isRealInput, livePreview, displayHeightStable, exactRes, decRes, cos45Exact, graphShown, hasCanvas, graphHeightOk: graphHeight >= 350 };
  })()`);
  Object.assign(aerologieCheck, calcInner);
  assert.deepEqual(
    {
      musicUrl: aerologieCheck.musicUrl,
      jamalUrl: aerologieCheck.jamalUrl,
      calcUrl: aerologieCheck.calcUrl,
      calcAliasUrl: aerologieCheck.calcAliasUrl,
      shelfCards: aerologieCheck.shelfCards,
      ntpAeroMatches: aerologieCheck.ntpAeroMatches,
      cmdJamalMatch: aerologieCheck.cmdJamalMatch,
      calcTabUrl: aerologieCheck.calcTabUrl,
      hasCalcTabFav: aerologieCheck.hasCalcTabFav,
      calcMounted: aerologieCheck.calcMounted,
      omniAddr: aerologieCheck.omniAddr,
      ntpHiddenOnCalc: aerologieCheck.ntpHiddenOnCalc,
      ntpPlaceholder: aerologieCheck.ntpPlaceholder,
      scrolledDown: aerologieCheck.scrolledDown,
      ntpResetAfterLeave: aerologieCheck.ntpResetAfterLeave,
      initialResult: aerologieCheck.initialResult,
      isRealInput: aerologieCheck.isRealInput,
      livePreview: aerologieCheck.livePreview,
      displayHeightStable: aerologieCheck.displayHeightStable,
      exactRes: aerologieCheck.exactRes,
      decRes: aerologieCheck.decRes,
      cos45Exact: aerologieCheck.cos45Exact,
      graphShown: aerologieCheck.graphShown,
      hasCanvas: aerologieCheck.hasCanvas,
      graphHeightOk: aerologieCheck.graphHeightOk
    },
    {
      musicUrl: 'https://jamalmusic.onrender.com/',
      jamalUrl: 'https://jamalmusic.onrender.com/',
      calcUrl: 'aero:calculatrice',
      calcAliasUrl: 'aero:calculatrice',
      shelfCards: ['calculatrice', 'musique', 'notes', 'pdf', 'chrono', 'images', 'meteo'],
      ntpAeroMatches: 7,
      cmdJamalMatch: true,
      calcTabUrl: 'aero:calculatrice',
      hasCalcTabFav: true,
      calcMounted: true,
      omniAddr: 'aero.calculatrice',
      ntpHiddenOnCalc: true,
      ntpPlaceholder: 'Rechercher ou saisir une adresse',
      scrolledDown: true,
      ntpResetAfterLeave: true,
      initialResult: '',
      isRealInput: true,
      livePreview: '= 5',
      displayHeightStable: true,
      exactRes: '1/2',
      decRes: '0.5',
      cos45Exact: '√2/2',
      graphShown: true,
      hasCanvas: true,
      graphHeightOk: true
    }
  );
  if (process.env.AERO_CALC_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_CALC_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_CALC_PREVIEW, (await wc.capturePage()).toPNG());
  }
  if (process.env.AERO_CALC_GRAPH_PREVIEW) {
    await run("document.querySelector('#left-panel .aerologie-surface[data-app-id=\"calculatrice\"] [data-mode-btn=\"graph\"]').click();");
    await wait(220);
    fs.mkdirSync(path.dirname(process.env.AERO_CALC_GRAPH_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_CALC_GRAPH_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run(`closeTab(${JSON.stringify(aerologieCheck.calcTabId)});`);

  // L'Aérologie: aero.notes full-pane app synced with #studio-overlay (isolated webview)
  const notesAppMeta = await run(`(async () => {
    const notesUrl = formatUrl('aero.notes');
    const noteAlias = formatUrl('aero.note');
    const easelAlias = formatUrl('aero.easel');
    const tab = createNewTab('about:blank', false, state.activeSpace, 'Nouvel onglet');
    selectTab(tab.id, 'left');
    navigateTab(tab.id, 'aero.notes', 'left');
    await new Promise(r => setTimeout(r, 120));
    const hasTabFav = Boolean(document.querySelector('.tab-item[data-id="' + tab.id + '"] .tab-fav .aero-app-fav'));
    return { notesUrl, noteAlias, easelAlias, hasTabFav, notesTabId: tab.id };
  })()`);
  const notesInner = await runInAero('notes', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="notes"]');
    const hasFilterSel = Boolean(surface?.querySelector('.an-filter-sel .jam-selecteur__lentille'));
    const editor = surface?.querySelector('.an-editor');
    const titleInp = surface?.querySelector('.an-title-input');
    const testNoteTitle = 'Idées Aero';
    const testNoteBody = 'Design verre noir minimaliste et fluide.';
    if (titleInp && editor) {
      titleInp.value = testNoteTitle;
      titleInp.dispatchEvent(new Event('input', { bubbles: true }));
      editor.value = testNoteBody;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 260));
    const metaText = surface?.querySelector('.an-meta')?.textContent || '';
    return { mounted: Boolean(surface), hasFilterSel, metaText };
  })()`);
  const syncedInState = await run(`state.notes.some(n => n.title === 'Idées Aero' && n.content === 'Design verre noir minimaliste et fluide.')`);
  const notesAppCheck = { ...notesAppMeta, ...notesInner, syncedInState };
  assert.deepEqual(
    {
      notesUrl: notesAppCheck.notesUrl,
      noteAlias: notesAppCheck.noteAlias,
      easelAlias: notesAppCheck.easelAlias,
      mounted: notesAppCheck.mounted,
      hasFilterSel: notesAppCheck.hasFilterSel,
      metaText: notesAppCheck.metaText,
      syncedInState: notesAppCheck.syncedInState,
      hasTabFav: notesAppCheck.hasTabFav
    },
    {
      notesUrl: 'aero:notes',
      noteAlias: 'aero:notes',
      easelAlias: 'aero:notes',
      mounted: true,
      hasFilterSel: true,
      metaText: '6 mots',
      syncedInState: true,
      hasTabFav: true
    }
  );
  if (process.env.AERO_NOTES_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_NOTES_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_NOTES_PREVIEW, (await wc.capturePage()).toPNG());
  }
  const notesAdvanced = await runInAero('notes', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="notes"]');
    const shell = surface?.querySelector('.aero-notes-shell');
    const surfCS = surface ? getComputedStyle(surface) : null;
    const fullScreen = Boolean(surfCS && surfCS.paddingTop === '0px');
    const hasFormatDock = Boolean(surface?.querySelector('.an-format-dock'));
    const hasViewSel = Boolean(surface?.querySelector('.an-view-sel'));

    // Test Markdown rendering + interactive checklist toggle
    const editor = surface?.querySelector('.an-editor');
    if (editor) {
      editor.value = '# Titre\\n- [ ] Faire les courses\\n- [x] Fait';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    surface?.querySelector('.an-view-sel__tab[data-view-mode="read"]')?.click();
    await new Promise(r => setTimeout(r, 120));
    const h1Text = surface?.querySelector('.an-preview h1')?.textContent || '';
    const cbs = surface?.querySelectorAll('.an-preview .an-md-checkbox') || [];
    const checkboxCount = cbs.length;
    if (cbs[0]) {
      cbs[0].checked = true;
      cbs[0].dispatchEvent(new Event('change', { bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 40));
    const checklistToggled = Boolean(editor && editor.value.includes('- [x] Faire les courses'));

    // Test pinning
    surface?.querySelector('.an-pin-btn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const pinnedOk = Boolean(surface?.querySelector('.an-pin-btn.is-active') && surface?.querySelector('.an-item.is-pinned'));

    // Test adding a tag
    const tagInp = surface?.querySelector('.an-tag-input');
    if (tagInp) {
      tagInp.value = 'projet';
      tagInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 40));
    const tagAdded = Boolean(surface?.querySelector('.an-tag-pill')?.textContent?.includes('#projet'));

    // Test Templates popover
    surface?.querySelector('.an-templates-btn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const templatesOpen = Boolean(surface?.querySelector('.an-popover .an-pop-item'));
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    // Test Focus mode toggle
    surface?.querySelector('.an-focus-btn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const focusModeOk = Boolean(shell?.classList.contains('is-focus'));

    // Restore sidebar to verify zero topbar overlap and dock containment
    surface?.querySelector('.an-focus-btn')?.click();
    await new Promise(r => setTimeout(r, 280));
    const mainEl = surface?.querySelector('.an-main');
    const mainR = mainEl?.getBoundingClientRect();
    const leftR = surface?.querySelector('.an-topbar-left')?.getBoundingClientRect();
    const midR = surface?.querySelector('.an-view-sel')?.getBoundingClientRect();
    const rightR = surface?.querySelector('.an-topbar-right')?.getBoundingClientRect();
    const topbarNoOverlap = Boolean(
      mainR && leftR && midR && rightR &&
      leftR.right <= midR.left - 2 &&
      midR.right <= rightR.left - 2 &&
      rightR.right <= mainR.right + 1
    );
    surface?.querySelector('.an-view-sel__tab[data-view-mode="write"]')?.click();
    await new Promise(r => setTimeout(r, 60));
    const dockR = surface?.querySelector('.an-format-dock')?.getBoundingClientRect();
    const dockFitsInside = Boolean(mainR && dockR && dockR.left >= mainR.left && dockR.right <= mainR.right + 1);

    // Check back button toggles menu-open and clicking an item closes it
    const backBtn = surface?.querySelector('.an-back-btn');
    backBtn?.click();
    const menuOpened = Boolean(shell?.classList.contains('is-menu-open'));
    surface?.querySelector('.an-item')?.click();
    const menuClosed = Boolean(shell && !shell.classList.contains('is-menu-open'));

    // Ensure .an-btn-glass never renders white-on-white
    const glassBtn = surface?.querySelector('.an-btn-glass');
    const glassCS = glassBtn ? getComputedStyle(glassBtn) : null;
    const glassContrastOk = Boolean(
      glassCS &&
      glassCS.backgroundColor !== glassCS.color &&
      glassCS.backgroundColor !== 'rgb(255, 255, 255)' &&
      glassCS.backgroundColor !== 'rgb(239, 239, 239)'
    );

    return { fullScreen, hasFormatDock, hasViewSel, h1Text, checkboxCount, checklistToggled, pinnedOk, tagAdded, templatesOpen, focusModeOk, topbarNoOverlap, dockFitsInside, menuOpened, menuClosed, glassContrastOk };
  })()`);
  assert.deepEqual(notesAdvanced, {
    fullScreen: true,
    hasFormatDock: true,
    hasViewSel: true,
    h1Text: 'Titre',
    checkboxCount: 2,
    checklistToggled: true,
    pinnedOk: true,
    tagAdded: true,
    templatesOpen: true,
    focusModeOk: true,
    topbarNoOverlap: true,
    dockFitsInside: true,
    menuOpened: true,
    menuClosed: true,
    glassContrastOk: true
  });
  await run(`closeTab(${JSON.stringify(notesAppCheck.notesTabId)});`);

  // L'Aérologie: aero.pdf (Mozilla PDF.js, isolated webview)
  const pdfEmptyMeta = await run(`(async () => {
    const pdfUrl = formatUrl('aero.pdf');
    const lecteurAlias = formatUrl('aero.lecteur');
    const tab = createNewTab('about:blank', false, state.activeSpace, 'PDF');
    selectTab(tab.id, 'left');
    navigateTab(tab.id, 'aero.pdf', 'left');
    await new Promise(r => setTimeout(r, 140));
    const hasTabFav = Boolean(document.querySelector('.tab-item[data-id="' + tab.id + '"] .tab-fav .aero-app-fav'));
    return { pdfUrl, lecteurAlias, hasTabFav, pdfTabId: tab.id };
  })()`);
  const pdfEmptyInner = await runInAero('pdf', `(() => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const hasEmptyCta = Boolean(surface?.querySelector('.pdf-primary-btn'));
    return { mounted: Boolean(surface), hasEmptyCta };
  })()`);
  const pdfEmptyCheck = { ...pdfEmptyMeta, ...pdfEmptyInner };
  assert.deepEqual(
    {
      pdfUrl: pdfEmptyCheck.pdfUrl,
      lecteurAlias: pdfEmptyCheck.lecteurAlias,
      mounted: pdfEmptyCheck.mounted,
      hasEmptyCta: pdfEmptyCheck.hasEmptyCta,
      hasTabFav: pdfEmptyCheck.hasTabFav
    },
    {
      pdfUrl: 'aero:pdf',
      lecteurAlias: 'aero:pdf',
      mounted: true,
      hasEmptyCta: true,
      hasTabFav: true
    }
  );
  if (process.env.AERO_PDF_EMPTY_PREVIEW) {
    await run(`(() => {
      try {
        localStorage.setItem('aero_pdf_recent_v1', JSON.stringify([
          { path: 'C:/Users/demo/Downloads/2526-SM503M-DE.pdf', name: '2526-SM503M-DE.pdf', size: 144384, pages: 3, openedAt: Date.now() },
          { path: 'C:/Users/demo/Documents/Road_Map.pdf', name: 'Road_Map.pdf', size: 421888, pages: 2, openedAt: Date.now() - 60000 }
        ]));
        const tab = createNewTab('aero:pdf', false, state.activeSpace, 'PDF');
        const prev = state.activeTabId.left;
        selectTab(tab.id, 'left');
        closeTab(tab.id);
        selectTab(prev, 'left');
      } catch {}
    })()`);
    // Reload empty surface cleanly so recents appear in preview
    await run(`(() => {
      const tab = createNewTab('aero:pdf', false, state.activeSpace, 'PDF');
      selectTab(tab.id, 'left');
      window.__aeroPdfPreviewTmpTab = tab.id;
      document.getElementById('toast-container')?.replaceChildren();
    })()`);
    // Wait briefly for real page 1 cover hydration
    for (let i = 0; i < 16; i++) {
      if (await run("Boolean(document.querySelector('#left-panel .aerologie-surface[data-app-id=\"pdf\"] .pdf-recent-thumb-img'))")) break;
      await wait(100);
    }
    await wait(240);
    const pdfHomeTypography = await run(`(() => {
      const nameEl = document.querySelector('#left-panel .aerologie-surface[data-app-id="pdf"] .pdf-recent-name');
      const metaEl = document.querySelector('#left-panel .aerologie-surface[data-app-id="pdf"] .pdf-recent-meta');
      const hasThumb = Boolean(document.querySelector('#left-panel .aerologie-surface[data-app-id="pdf"] .pdf-recent-thumb-img'));
      return {
        nameFont: nameEl ? getComputedStyle(nameEl).fontFamily : '',
        metaFont: metaEl ? getComputedStyle(metaEl).fontFamily : '',
        hasThumb
      };
    })()`);
    assert.ok(pdfHomeTypography.nameFont.includes('Red Hat Display'), 'Expected Red Hat Display on .pdf-recent-name, got ' + pdfHomeTypography.nameFont);
    assert.ok(!/DM Mono|monospace/i.test(pdfHomeTypography.nameFont), 'Unexpected mono font on .pdf-recent-name: ' + pdfHomeTypography.nameFont);
    assert.ok(!/DM Mono|monospace/i.test(pdfHomeTypography.metaFont), 'Unexpected mono font on .pdf-recent-meta: ' + pdfHomeTypography.metaFont);
    assert.equal(pdfHomeTypography.hasThumb, true);
    fs.mkdirSync(path.dirname(process.env.AERO_PDF_EMPTY_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PDF_EMPTY_PREVIEW, (await wc.capturePage()).toPNG());
    await run(`(() => {
      if (window.__aeroPdfPreviewTmpTab) { closeTab(window.__aeroPdfPreviewTmpTab); delete window.__aeroPdfPreviewTmpTab; }
      localStorage.removeItem('aero_pdf_recent_v1');
      selectTab(${JSON.stringify(pdfEmptyCheck.pdfTabId)}, 'left');
    })()`);
  }

  const samplePdfB64 = buildSamplePdfBytes().toString('base64');
  const pdfLoadedCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const bin = atob(${JSON.stringify(samplePdfB64)});
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const loaded = await surface._aeroPdfLoadBytes(bytes, 'Guide Aero.pdf');
    await new Promise(r => setTimeout(r, 450));
    const pageTotal = surface.querySelector('.pdf-page-total')?.textContent?.trim();
    const canvas = surface.querySelector('.pdf-page-canvas');
    const canvasOk = Boolean(canvas && canvas.width > 100 && canvas.height > 100);
    const textSpans = surface.querySelectorAll('.pdf-text-span').length;
    surface.querySelector('[aria-label="Sommaire et miniatures"]')?.click();
    await new Promise(r => setTimeout(r, 180));
    const thumbCount = surface.querySelectorAll('.pdf-thumb-item').length;
    surface.querySelector('[aria-label="Rechercher (Ctrl+F)"]')?.click();
    const searchInput = surface.querySelector('.pdf-search-input');
    searchInput.value = 'Aerologie';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 250));
    const matchCount = surface.querySelector('.pdf-search-count')?.textContent?.trim();
    const aiText = await getActivePdfTextForAi('pwa_pdf');
    surface.querySelector('[data-val="oled"]')?.click();
    const themeAttr = surface.querySelector('.aero-pdf-shell')?.dataset.readingTheme;
    return { loaded, pageTotal, canvasOk, textSpans, thumbCount, matchCount, aiHasTitle: aiText.includes('Guide Aero PDF'), themeAttr };
  })()`);
  const hostAiText = await run(`getActivePdfTextForAi(${JSON.stringify(pdfEmptyCheck.pdfTabId)})`);
  assert.equal(hostAiText.includes('Guide Aero PDF'), true, 'Host bridge getActivePdfTextForAi must read across isolated webview');
  assert.equal(pdfLoadedCheck.loaded, true);
  assert.equal(pdfLoadedCheck.pageTotal, '/ 2');
  assert.equal(pdfLoadedCheck.canvasOk, true);
  assert.ok(pdfLoadedCheck.textSpans > 0, 'Expected selectable text spans in PDF');
  assert.equal(pdfLoadedCheck.thumbCount, 2);
  assert.equal(pdfLoadedCheck.matchCount, '1 / 2');
  assert.equal(pdfLoadedCheck.aiHasTitle, true);
  assert.equal(pdfLoadedCheck.themeAttr, 'oled');

  // Verify the 7 polish fixes: % only zoom & no title, text search input, no rail horiz overflow, right-click menus, instant print modal
  const pdfPolishCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const zoomBtn = surface.querySelector('.pdf-zoom-btn');
    const zoomText = zoomBtn?.textContent?.trim() || '';
    const zoomHasTitle = Boolean(zoomBtn?.getAttribute('title'));
    const searchType = surface.querySelector('.pdf-search-input')?.type || '';
    const thumbs = surface.querySelector('.pdf-rail-thumbs');
    const noHorizScroll = thumbs ? (thumbs.scrollWidth <= thumbs.clientWidth + 1) : false;

    // Right-click on PDF page
    const page1 = surface.querySelector('.pdf-page[data-page-num="1"]');
    const pr = page1.getBoundingClientRect();
    page1.dispatchEvent(new MouseEvent('contextmenu', { clientX: pr.left + 80, clientY: pr.top + 80, bubbles: true, cancelable: true }));
    const ctxPageItems = [...surface.querySelectorAll('.pdf-ctx-menu .pdf-pop-item')].map(el => el.textContent.trim());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    surface.querySelector('.aero-pdf-shell').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    // Right-click on sidebar thumbnail
    const t1 = surface.querySelector('.pdf-thumb-item[data-page-num="1"]');
    const tr = t1.getBoundingClientRect();
    t1.dispatchEvent(new MouseEvent('contextmenu', { clientX: tr.left + 40, clientY: tr.top + 40, bubbles: true, cancelable: true }));
    const ctxThumbItems = [...surface.querySelectorAll('.pdf-ctx-menu .pdf-pop-item')].map(el => el.textContent.trim());
    surface.querySelector('.aero-pdf-shell').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    return {
      zoomPctOnly: /^\\d+%$/.test(zoomText),
      zoomHasTitle,
      searchType,
      noHorizScroll,
      hasPageCtxEdit: ctxPageItems.includes('Modifier ce PDF') && ctxPageItems.includes('Imprimer…'),
      hasThumbCtxMove: ctxThumbItems.includes('Déplacer vers un numéro…') && ctxThumbItems.includes('Pivoter de 90°')
    };
  })()`);
  assert.deepEqual(pdfPolishCheck, {
    zoomPctOnly: true,
    zoomHasTitle: false,
    searchType: 'text',
    noHorizScroll: true,
    hasPageCtxEdit: true,
    hasThumbCtxMove: true
  });

  // Verify global keyboard navigation (Tab / Shift+Tab page jump, ArrowDown / ArrowUp scroll) without focusing shell
  const pdfKeysCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const stage = surface.querySelector('.pdf-stage');
    const pageInput = surface.querySelector('.pdf-page-input');
    document.body.focus();
    stage.scrollTop = 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 120));
    const pageAfterTab = pageInput.value;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 120));
    const pageAfterShiftTab = pageInput.value;
    stage.scrollTop = 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 260));
    const scrollAfterDown = stage.scrollTop;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 260));
    const scrollAfterUp = stage.scrollTop;
    return { pageAfterTab, pageAfterShiftTab, scrolledDown: scrollAfterDown > 0, scrolledUp: scrollAfterUp < scrollAfterDown };
  })()`);
  assert.deepEqual(pdfKeysCheck, {
    pageAfterTab: '2',
    pageAfterShiftTab: '1',
    scrolledDown: true,
    scrolledUp: true
  });

  if (process.env.AERO_PDF_PREVIEW) {
    // Switch back to original paper theme for a crisp preview shot
    await run("document.querySelector('#left-panel .aerologie-surface[data-app-id=\"pdf\"] [data-val=\"original\"]')?.click(); document.getElementById('toast-container')?.replaceChildren();");
    await wait(220);
    fs.mkdirSync(path.dirname(process.env.AERO_PDF_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PDF_PREVIEW, (await wc.capturePage()).toPNG());
  }

  // Test instant Jamal OLED Print modal (zero freeze / zero Windows waiting dialog)
  const pdfPrintModalCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    surface.querySelector('[aria-label="Imprimer (Ctrl+P)"]')?.click();
    await new Promise(r => setTimeout(r, 120));
    const modalTitle = surface.querySelector('.pdf-modal-title')?.textContent?.trim() || '';
    const hasSelect = Boolean(surface.querySelector('.pdf-modal-select'));
    const hasPrintBtn = Boolean(surface.querySelector('.pdf-modal-actions .pdf-primary-btn'));
    return { modalTitle, hasSelect, hasPrintBtn };
  })()`);
  assert.deepEqual(pdfPrintModalCheck, { modalTitle: 'Imprimer', hasSelect: true, hasPrintBtn: true });
  if (process.env.AERO_PDF_PRINT_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(120);
    fs.mkdirSync(path.dirname(process.env.AERO_PDF_PRINT_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PDF_PRINT_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await runInAero('pdf', "document.querySelector('.aerologie-surface[data-app-id=\"pdf\"] .pdf-modal-head .pdf-icon-btn')?.click();");

  // Test minimalist Edit Mode button & full pdf-lib studio editing flow
  const pdfEditCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const editBtn = surface.querySelector('.pdf-edit-toggle-btn');
    if (!editBtn) return { hasEditBtn: false };
    editBtn.click();
    await new Promise(r => setTimeout(r, 180));
    const studioVisible = !surface.querySelector('.pdf-studio-dock')?.classList.contains('hidden');
    const api = surface._aeroPdfEditorApi;
    api.addAnnotation(1, { type: 'text', x: 64, y: 540, w: 300, h: 42, text: 'Annotation Aero Studio', color: '#111111', fontSize: 18, bold: true });
    api.addAnnotation(1, { type: 'highlight', x: 64, y: 500, w: 220, h: 22, color: '#facc15' });
    api.addAnnotation(1, { type: 'redact', x: 64, y: 455, w: 160, h: 20 });
    api.setWatermark({ text: 'BROUILLON', opacity: 0.14, size: 52 });
    api.setPageNumbers({ enabled: true, position: 'bottom-center', format: 'n-of-total' });
    // Select text tool to display contextual micro-pill for the preview
    surface.querySelector('.pdf-tool-btn[data-tool="text"]')?.click();
    await new Promise(r => setTimeout(r, 220));
    return {
      hasEditBtn: true,
      studioVisible,
      isDirty: api.getState().isDirty,
      annotCount: (api.getState().annotationsByPage[1] || []).length,
      optsVisible: !surface.querySelector('.pdf-tool-opts')?.classList.contains('hidden')
    };
  })()`);
  assert.deepEqual(pdfEditCheck, {
    hasEditBtn: true,
    studioVisible: true,
    isDirty: true,
    annotCount: 3,
    optsVisible: true
  });
  if (process.env.AERO_PDF_EDIT_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(180);
    fs.mkdirSync(path.dirname(process.env.AERO_PDF_EDIT_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PDF_EDIT_PREVIEW, (await wc.capturePage()).toPNG());
  }

  // Insert blank page (2 -> 3), compile with pdf-lib, reload & confirm baked text exists in PDF.js
  const pdfCompileCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const api = surface._aeroPdfEditorApi;
    await api.insertBlankPage(1);
    const compiled = await api.compileBytes();
    await surface._aeroPdfLoadBytes(compiled, 'Guide Aero Modifie.pdf');
    await new Promise(r => setTimeout(r, 380));
    const pageTotal = surface.querySelector('.pdf-page-total')?.textContent?.trim();
    const aiText = await getActivePdfTextForAi('pwa_pdf');
    return {
      pageTotal,
      hasCompiledBytes: Boolean(compiled && compiled.byteLength > 200),
      hasBakedText: aiText.includes('Annotation Aero Studio'),
      hasWatermarkText: aiText.includes('BROUILLON')
    };
  })()`);
  assert.deepEqual(pdfCompileCheck, {
    pageTotal: '/ 3',
    hasCompiledBytes: true,
    hasBakedText: true,
    hasWatermarkText: true
  });

  // Test double-click inline page number reorder + dynamic pointer-based slide drag
  const pdfReorderCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const editBtn = surface.querySelector('.pdf-edit-toggle-btn');
    if (editBtn && !surface.querySelector('.aero-pdf-shell').classList.contains('is-editing')) {
      editBtn.click();
      await new Promise(r => setTimeout(r, 180));
    }
    const lbl1 = surface.querySelector('.pdf-thumb-item[data-page-num="1"] .pdf-thumb-label');
    lbl1.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    const numInput = surface.querySelector('.pdf-thumb-num-input');
    const hadInput = Boolean(numInput);
    if (numInput) {
      numInput.value = '3';
      numInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    }
    let movedToPage3 = false;
    for (let i = 0; i < 12; i++) {
      await new Promise(r => setTimeout(r, 150));
      const aiAfterMove = await getActivePdfTextForAi('pwa_pdf');
      const p3Block = aiAfterMove.split('[Page 3]')[1] || '';
      if (p3Block.includes('Guide Aero PDF')) { movedToPage3 = true; break; }
    }

    // Now test dynamic pointer slide drag from thumbnail 1 down across thumbnail 2
    const thumb1 = surface.querySelector('.pdf-thumb-item[data-page-num="1"]');
    const thumb2 = surface.querySelector('.pdf-thumb-item[data-page-num="2"]');
    const r1 = thumb1.getBoundingClientRect();
    const r2 = thumb2.getBoundingClientRect();
    thumb1.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: r1.left + r1.width / 2, clientY: r1.top + 30, bubbles: true, cancelable: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: r2.left + r2.width / 2, clientY: r2.top + r2.height / 2 + 24, bubbles: true, cancelable: true }));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ghostShown = Boolean(document.querySelector('.pdf-thumb-ghost'));
    const siblingShifted = Boolean(thumb2.style.transform && thumb2.style.transform.includes('translate3d'));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 320));
    const ghostRemoved = !document.querySelector('.pdf-thumb-ghost');
    return { hadInput, movedToPage3, ghostShown, siblingShifted, ghostRemoved };
  })()`);
  assert.deepEqual(pdfReorderCheck, {
    hadInput: true,
    movedToPage3: true,
    ghostShown: true,
    siblingShifted: true,
    ghostRemoved: true
  });

  // Verify BOTH global bottom-dock rotate button AND per-page thumbnail rotate button visibly swap portrait -> landscape
  const pdfRotateCheck = await runInAero('pdf', `(async () => {
    const surface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    const c1 = () => surface.querySelector('.pdf-page[data-page-num="1"] .pdf-page-canvas');
    const c2 = () => surface.querySelector('.pdf-page[data-page-num="2"] .pdf-page-canvas');
    const t1 = () => surface.querySelector('.pdf-thumb-item[data-page-num="1"] .pdf-thumb-canvas');

    // Per-page rotate via sidebar thumbnail button (Edit Mode)
    const p1BeforeLandscape = c1().width > c1().height;
    surface.querySelector('.pdf-thumb-item[data-page-num="1"] .pdf-thumb-act')?.click();
    await new Promise(r => setTimeout(r, 420));
    const p1AfterLandscape = c1().width > c1().height;
    const t1AfterLandscape = t1().width > t1().height;
    const p2StillPortrait = c2().height > c2().width;

    // Exit edit mode and test global bottom-dock rotate button on page 2 (portrait -> landscape -> portrait)
    surface.querySelector('.pdf-done-btn')?.click();
    await new Promise(r => setTimeout(r, 180));
    const dockRotBtn = surface.querySelector('.pdf-bottom-dock [aria-label="Pivoter de 90°"]');
    dockRotBtn?.click();
    await new Promise(r => setTimeout(r, 260));
    const p2GlobalRotatedLandscape = c2().width > c2().height;
    const p1GlobalRotatedPortrait = c1().height > c1().width;
    return { p1BeforeLandscape, p1AfterLandscape, t1AfterLandscape, p2StillPortrait, p2GlobalRotatedLandscape, p1GlobalRotatedPortrait };
  })()`);
  assert.deepEqual(pdfRotateCheck, {
    p1BeforeLandscape: false,
    p1AfterLandscape: true,
    t1AfterLandscape: true,
    p2StillPortrait: true,
    p2GlobalRotatedLandscape: true,
    p1GlobalRotatedPortrait: true
  });

  await run(`closeTab(${JSON.stringify(pdfEmptyCheck.pdfTabId)});`);

  if (process.env.AERO_AEROLOGIE_PREVIEW) {
    await run("openNewTabPage(); document.getElementById('toast-container')?.replaceChildren(); const sc = document.getElementById('ntp-scroll'); sc.scrollTo({ top: sc.scrollHeight, behavior: 'instant' });");
    await wait(220);
    fs.mkdirSync(path.dirname(process.env.AERO_AEROLOGIE_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_AEROLOGIE_PREVIEW, (await wc.capturePage()).toPNG());
  }

  // L'Aérologie Windows shortcut menu (Start Menu / Desktop / Standalone window)
  const shortcutMenuCheck = await run(`(async () => {
    openNewTabPage();
    const sc = document.getElementById('ntp-scroll');
    sc.scrollTo({ top: sc.scrollHeight, behavior: 'instant' });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const calcWrap = document.querySelector('#ntp-aerologie-grid .aerologie-card[data-app-id="calculatrice"]').closest('.aerologie-card-wrap');
    const menuBtn = calcWrap.querySelector('.aerologie-card-menu-btn');
    menuBtn.click();
    const labelsBefore = [...document.querySelectorAll('#page-context-menu .ctx-item')].map(el => el.textContent.trim());
    document.querySelector('#page-context-menu [data-aero-action="toggle-start-menu"]').click();
    let hasDotAfter = false;
    for (let i = 0; i < 67; i++) {
      await new Promise(r => setTimeout(r, 30));
      hasDotAfter = document.querySelector('#ntp-aerologie-grid .aerologie-card[data-app-id="calculatrice"]').classList.contains('has-win-shortcut');
      if (hasDotAfter) break;
    }
    menuBtn.click();
    const labelsAfter = [...document.querySelectorAll('#page-context-menu .ctx-item')].map(el => el.textContent.trim());
    return {
      hasOpenWin: labelsBefore.some(t => t.includes('fenêtre dédiée')),
      hasAddStart: labelsBefore.some(t => t.includes('Ajouter au Menu Démarrer')),
      hasAddDesktop: labelsBefore.some(t => t.includes('Ajouter au Bureau')),
      hasDotAfter,
      hasRemoveStart: labelsAfter.some(t => t.includes('Retirer du Menu Démarrer'))
    };
  })()`);
  assert.deepEqual(shortcutMenuCheck, {
    hasOpenWin: true,
    hasAddStart: true,
    hasAddDesktop: true,
    hasDotAfter: true,
    hasRemoveStart: true
  });
  if (process.env.AERO_SHORTCUT_MENU_PREVIEW) {
    await run("document.getElementById('toast-container')?.replaceChildren();");
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_SHORTCUT_MENU_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_SHORTCUT_MENU_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("hidePageContextMenu();");

  // Custom in-app Aero page context menu (with "Copier l'image")
  const pageCtxCheck = await run(`(() => {
    showPageContextMenu({
      guestId: 999,
      winX: 480,
      winY: 160,
      x: 120,
      y: 80,
      pageURL: 'https://example.org/galerie',
      linkURL: 'https://example.org/article',
      mediaType: 'image',
      srcURL: 'https://example.org/photo.png',
      srcIsWeb: true,
      isEditable: false,
      editFlags: {},
      selectionText: '',
      canGoBack: true,
      canGoForward: false
    });
    const menu = document.getElementById('page-context-menu');
    const style = getComputedStyle(menu);
    const actions = Array.from(menu.querySelectorAll('[data-page-action]')).map(b => b.dataset.pageAction);
    const copyImgLabel = menu.querySelector('[data-page-action="copy-image"]')?.textContent?.trim() || '';
    const hasNavStrip = Boolean(menu.querySelector('.page-ctx-nav-row'));
    const navDisabled = menu.querySelectorAll('.page-ctx-nav-btn')[1]?.disabled === true;
    return {
      shown: menu.classList.contains('show'),
      borderRadius: style.borderRadius,
      actions,
      copyImgLabel,
      hasNavStrip,
      navDisabled
    };
  })()`);
  assert.deepEqual(pageCtxCheck, {
    shown: true,
    borderRadius: '13px',
    actions: ['copy-image', 'download-image', 'open-image', 'copy-image-url', 'reader-mode', 'translate-page', 'print-page', 'capture-full-page'],
    copyImgLabel: 'Copier l’image',
    hasNavStrip: true,
    navDisabled: true
  });
  if (process.env.AERO_PAGE_CTX_PREVIEW) {
    await wait(160);
    fs.mkdirSync(path.dirname(process.env.AERO_PAGE_CTX_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_PAGE_CTX_PREVIEW, (await wc.capturePage()).toPNG());
  }
  await run("document.getElementById('page-ctx-backdrop').click();");
  assert.equal(await run("!document.getElementById('page-context-menu').classList.contains('show')"), true);

  // Region capture automatically opens Easel with the captured image card
  const captureEaselCheck = await run(`(async () => {
    const savedNotes = state.notes.slice();
    state.notes = [];
    activeStudioId = null;
    startRegionCapture();
    const overlay = document.getElementById('capture-overlay');
    const overlayShown = overlay.classList.contains('show');
    overlay.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 260, clientY: 120, pointerId: 1, bubbles: true }));
    overlay.dispatchEvent(new PointerEvent('pointermove', { button: 0, clientX: 380, clientY: 220, pointerId: 1, bubbles: true }));
    overlay.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: 380, clientY: 220, pointerId: 1, bubbles: true }));
    await new Promise(r => setTimeout(r, 380));
    const studioOpen = document.getElementById('studio-overlay').classList.contains('show');
    const easelVisible = !document.getElementById('studio-easel-wrap').classList.contains('hidden');
    const imgSrc = document.querySelector('#studio-easel-canvas .easel-card-capture .easel-card-img')?.getAttribute('src') || '';
    const hasValidPng = /^data:image\\/png;base64,/.test(imgSrc);
    closeStudio();
    state.notes = savedNotes;
    activeStudioId = savedNotes[0]?.id || null;
    saveNotes();
    return { overlayShown, studioOpen, easelVisible, hasValidPng };
  })()`);
  assert.deepEqual(captureEaselCheck, {
    overlayShown: true,
    studioOpen: true,
    easelVisible: true,
    hasValidPng: true
  });

  // Nested subfolder creation, recursive render, and safe deletion promoting child
  const subfolderCheck = await run(`(() => {
    const startLen = state.folders.length;
    const p = createFolder('ParentTest', state.activeSpace);
    const c = createFolder('ChildTest', state.activeSpace, p.id);
    renderTabs();
    const hasNestedDom = Boolean(document.querySelector('#pinned-tabs-list .folder-group.is-subfolder [data-folder-id="' + c.id + '"]'));
    // Delete parent through context menu handler -> promotes child to root
    contextFolderId = p.id;
    handleContextAction('delete-folder');
    const promoted = state.folders.find(f => f.id === c.id);
    const promotedToRoot = Boolean(promoted && !promoted.parentId);
    // Cleanup
    state.folders = state.folders.filter(f => f.id !== c.id);
    renderTabs();
    return { hasNestedDom, promotedToRoot, restoredCount: state.folders.length === startLen };
  })()`);
  assert.deepEqual(subfolderCheck, { hasNestedDom: true, promotedToRoot: true, restoredCount: true });

  // Browser Data Importer (Settings > Importer) with Arc Spaces, Favorites, Folders & Subfolders
  await run("openSettingsModal('import');");
  for (let i = 0; i < 50; i++) {
    const ready = await run("Boolean(document.querySelector('#import-sources-list .import-source-row strong')) && !document.getElementById('btn-import-run')?.disabled");
    if (ready) break;
    await wait(100);
  }
  const importerReady = await run(`(() => ({
    rows: document.querySelectorAll('#import-sources-list .import-source-row').length,
    logos: document.querySelectorAll('#import-sources-list .import-source-logo').length,
    chips: document.querySelectorAll('#import-spaces-preview .import-space-chip').length,
    runDisabled: Boolean(document.getElementById('btn-import-run')?.disabled),
    font: getComputedStyle(document.querySelector('#import-sources-list .import-source-row strong')).fontFamily
  }))()`);
  assert.ok(importerReady.rows >= 2, 'Expected at least 2 detected browsers, got ' + importerReady.rows);
  assert.ok(importerReady.logos >= 2, 'Expected real browser logo <img> elements, got ' + importerReady.logos);
  assert.ok(importerReady.chips >= 1, 'Expected space preview chips, got ' + importerReady.chips);
  assert.equal(importerReady.runDisabled, false);
  assert.ok(importerReady.font.includes('Red Hat Display'), 'Expected Red Hat Display in Importer UI, got ' + importerReady.font);

  if (process.env.AERO_IMPORTER_PREVIEW) {
    fs.mkdirSync(path.dirname(process.env.AERO_IMPORTER_PREVIEW), { recursive: true });
    fs.writeFileSync(process.env.AERO_IMPORTER_PREVIEW, (await wc.capturePage()).toPNG());
  }

  await run("document.getElementById('btn-import-run').click();");
  await wait(250);
  const importResult = await run(`(() => {
    const spIdx = SPACES.findIndex(s => s.name === 'Arc Perso');
    const parentFld = state.folders.find(f => f.space === spIdx && f.name === 'Études' && !f.parentId);
    const subFld = parentFld ? state.folders.find(f => f.space === spIdx && f.name === 'Crypto' && f.parentId === parentFld.id) : null;
    const fav = state.tabs.find(t => t.space === spIdx && t.favorite && t.url === 'https://github.com/arc-import-test');
    const subTab = subFld ? state.tabs.find(t => t.space === spIdx && t.pinned && t.folderId === subFld.id && t.url === 'https://example.org/crypto-arc') : null;
    const hist = state.history.find(h => h.url === 'https://example.org/history-arc');
    const banner = document.getElementById('import-result-banner')?.textContent || '';
    const subDom = subFld ? Boolean(document.querySelector('#pinned-tabs-list .folder-group.is-subfolder [data-folder-id="' + subFld.id + '"]')) : false;
    return {
      hasSpace: spIdx >= 0,
      hasParentFld: Boolean(parentFld),
      hasSubFld: Boolean(subFld),
      hasFav: Boolean(fav),
      hasSubTab: Boolean(subTab),
      hasHist: Boolean(hist),
      subDom,
      bannerOk: banner.includes('Importation terminée')
    };
  })()`);
  assert.deepEqual(importResult, {
    hasSpace: true,
    hasParentFld: true,
    hasSubFld: true,
    hasFav: true,
    hasSubTab: true,
    hasHist: true,
    subDom: true,
    bannerOk: true
  });

  await run("document.getElementById('close-settings-btn').click();");

  // Keep-active (foreground emulation + bypass sleep/archive)
  const kaOn = await run(`(async () => {
    const saved = {
      suspend: state.settings.tabSuspendEnabled,
      suspendMin: state.settings.suspendTimeMinutes,
      archive: state.settings.archiveEnabled,
      archiveHrs: state.settings.archiveTimeHours,
      activeLeft: state.activeTabId.left
    };
    const tKeep = createNewTab('about:blank', false, state.activeSpace, 'KeepAlive');
    const tOld = createNewTab('about:blank', false, state.activeSpace, 'StaleTab');
    // Activate keep-active via context menu
    showContextMenu({ clientX: 80, clientY: 80 }, tKeep.id);
    const menuElOn = document.querySelector('[data-action="toggle-keep-active"]');
    const menuLabelOn = menuElOn?.querySelector('.ctx-item-label')?.textContent?.trim() || '';
    const hasMiniSwitch = Boolean(menuElOn?.querySelector('.ctx-mini-switch'));
    const menuCheckedOn = Boolean(menuElOn?.classList.contains('is-checked'));
    handleContextAction('toggle-keep-active');
    hideContextMenu();
    const hasBadge = Boolean(document.querySelector('#sidebar [data-id="' + tKeep.id + '"] .tab-keep-active-btn'));
    const hasClass = Boolean(document.querySelector('#sidebar [data-id="' + tKeep.id + '"]')?.classList.contains('is-keep-active'));
    // Force both tabs very stale & run maintenance
    const staleTs = Date.now() - 48 * 3600000;
    tKeep.lastAccessed = staleTs;
    tOld.lastAccessed = staleTs;
    state.settings.tabSuspendEnabled = true;
    state.settings.suspendTimeMinutes = 5;
    state.settings.archiveEnabled = true;
    state.settings.archiveTimeHours = 1;
    await runMaintenance();
    const keepStillAlive = state.tabs.some(t => t.id === tKeep.id && !t.sleeping);
    const oldArchived = !state.tabs.some(t => t.id === tOld.id);
    // Toggle OFF via context menu
    showContextMenu({ clientX: 80, clientY: 80 }, tKeep.id);
    const menuElActive = document.querySelector('[data-action="toggle-keep-active"]');
    const menuLabelActive = menuElActive?.querySelector('.ctx-item-label')?.textContent?.trim() || '';
    const menuCheckedActive = Boolean(menuElActive?.classList.contains('is-checked'));
    handleContextAction('toggle-keep-active');
    hideContextMenu();
    const flagAfterOff = Boolean(state.tabs.find(t => t.id === tKeep.id)?.keepActive);
    // Cleanup
    state.settings.tabSuspendEnabled = saved.suspend;
    state.settings.suspendTimeMinutes = saved.suspendMin;
    state.settings.archiveEnabled = saved.archive;
    state.settings.archiveTimeHours = saved.archiveHrs;
    state.tabs = state.tabs.filter(t => t.id !== tKeep.id && t.id !== tOld.id);
    renderTabs();
    return { menuLabelOn, menuLabelActive, hasMiniSwitch, menuCheckedOn, menuCheckedActive, hasBadge, hasClass, keepStillAlive, oldArchived, flagAfterOff };
  })()`);
  assert.deepEqual(kaOn, {
    menuLabelOn: 'Garder actif en arrière-plan',
    menuLabelActive: 'Garder actif en arrière-plan',
    hasMiniSwitch: true,
    menuCheckedOn: false,
    menuCheckedActive: true,
    hasBadge: true,
    hasClass: true,
    keepStillAlive: true,
    oldArchived: true,
    flagAfterOff: false
  });

  // Top-tabs mode: right-clicking #top-chrome or #top-nav-row must open Aero's space context menu
  const topCtxCheck = await run(`(() => {
    const prevAlign = state.settings.sidebarAlignment || 'left';
    applySidebarAlignment('top');
    const menu = document.getElementById('context-menu');
    const spaceActions = document.getElementById('space-actions');
    const tabActions = document.getElementById('tab-actions');

    const topChrome = document.getElementById('top-chrome');
    topChrome.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 20 }));
    const onTopChrome = {
      shown: menu.classList.contains('show'),
      spaceVisible: !spaceActions.hidden,
      tabHidden: tabActions.hidden
    };
    hideContextMenu();

    const topNavRow = document.getElementById('top-nav-row');
    topNavRow.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 56 }));
    const onTopNavRow = {
      shown: menu.classList.contains('show'),
      spaceVisible: !spaceActions.hidden,
      tabHidden: tabActions.hidden
    };
    hideContextMenu();

    applySidebarAlignment(prevAlign);
    return { onTopChrome, onTopNavRow };
  })()`);
  assert.deepEqual(topCtxCheck, {
    onTopChrome: { shown: true, spaceVisible: true, tabHidden: true },
    onTopNavRow: { shown: true, spaceVisible: true, tabHidden: true }
  });

  // Daily-driver pack: middle-click close, Ctrl+H/J/D/1, fullscreen toggle, spellcheck, top folders, reader mode, autofill
  const dailyCheck = await run(`(async () => {
    // 1. Middle-click closes tab
    const tMid = createNewTab('about:blank', false, state.activeSpace, 'MidClose');
    renderTabs();
    const midEl = document.querySelector('#today-tabs-list .tab-item[data-id="' + tMid.id + '"]');
    midEl?.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    const midClosed = !state.tabs.some(t => t.id === tMid.id);

    // 2. Ctrl+H / Ctrl+J / Ctrl+D
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true, bubbles: true }));
    const histOpen = document.getElementById('history-panel')?.classList.contains('show');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, bubbles: true }));
    const dlOpen = document.getElementById('downloads-panel')?.classList.contains('show');
    closeAllPopovers();

    const tPin = createNewTab('https://example.org/pin-me', false, state.activeSpace, 'PinMe');
    selectTab(tPin.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }));
    const pinnedOn = Boolean(state.tabs.find(t => t.id === tPin.id)?.pinned);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }));
    const pinnedOff = !state.tabs.find(t => t.id === tPin.id)?.pinned;
    closeTab(tPin.id);

    // 3. Spellcheck suggestions in page context menu
    showPageContextMenu({
      guestId: 1, winX: 120, winY: 120, x: 40, y: 40,
      pageURL: 'https://example.org/', isEditable: true,
      misspelledWord: 'bonjoru', dictionarySuggestions: ['bonjour'],
      editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true },
      canGoBack: false, canGoForward: false
    });
    const spellHasWord = Boolean(document.querySelector('[data-page-action="spell-suggestion"]')?.textContent?.includes('bonjour'));
    const spellHasAdd = Boolean(document.querySelector('[data-page-action="add-to-dictionary"]'));
    const hasReaderItem = Boolean(document.querySelector('[data-page-action="reader-mode"]'));
    const hasTranslateItem = Boolean(document.querySelector('[data-page-action="translate-page"]'));
    const hasPrintItem = Boolean(document.querySelector('[data-page-action="print-page"]'));
    hidePageContextMenu();

    // 4. Top-bar pinned folders popover
    const f = createFolder('Cours Top', state.activeSpace);
    const ft = createNewTab('https://example.org/cours', true, state.activeSpace, 'Cours PDF', false, { folderId: f.id });
    renderTabs();
    renderTopFoldersPopover();
    const topFolderText = document.getElementById('top-folders-list')?.textContent || '';
    const topFolderOk = topFolderText.includes('Cours Top') && topFolderText.includes('Cours PDF');
    closeTab(ft.id);
    state.folders = state.folders.filter(x => x.id !== f.id);
    renderTabs();

    // 5. Reader Mode overlay open/theme/close
    const rOv = document.getElementById('reader-mode-overlay');
    rOv.classList.remove('hidden');
    rOv.querySelector('[data-reader-theme="sepia"]')?.click();
    const readerSepia = rOv.dataset.readerTheme === 'sepia';
    document.getElementById('reader-close-btn')?.click();
    const readerClosed = rOv.classList.contains('hidden');

    // 6. HTML5 fullscreen CSS toggle
    document.body.classList.add('is-html-fullscreen');
    const fsHiddenSidebar = getComputedStyle(document.getElementById('sidebar')).display === 'none';
    document.body.classList.remove('is-html-fullscreen');

    // 7. Daily features UI elements present
    const hasDefaultBrowserBtn = Boolean(document.getElementById('btn-set-default-browser'));
    const hasBackupBtns = Boolean(document.getElementById('btn-export-aero-backup') && document.getElementById('btn-import-aero-backup'));
    const hasWebStoreInput = Boolean(document.getElementById('input-ext-webstore') && document.getElementById('btn-install-ext-webstore'));
    const hasAutofillForm = Boolean(document.getElementById('autofill-email') && document.getElementById('autofill-name'));
    const hasShieldSiteSection = Boolean(document.getElementById('shield-site-section'));

    return {
      midClosed, histOpen, dlOpen, pinnedOn, pinnedOff,
      spellHasWord, spellHasAdd, hasReaderItem, hasTranslateItem, hasPrintItem,
      topFolderOk, readerSepia, readerClosed, fsHiddenSidebar,
      hasDefaultBrowserBtn, hasBackupBtns, hasWebStoreInput, hasAutofillForm, hasShieldSiteSection
    };
  })()`);
  assert.deepEqual(dailyCheck, {
    midClosed: true, histOpen: true, dlOpen: true, pinnedOn: true, pinnedOff: true,
    spellHasWord: true, spellHasAdd: true, hasReaderItem: true, hasTranslateItem: true, hasPrintItem: true,
    topFolderOk: true, readerSepia: true, readerClosed: true, fsHiddenSidebar: true,
    hasDefaultBrowserBtn: true, hasBackupBtns: true, hasWebStoreInput: true, hasAutofillForm: true, hasShieldSiteSection: true
  });

  // Extension controls removed from sidebar footer and top bar; shown in tab context menu only for matching URLs
  const extCtxCheck = await run(`(() => {
    const noSidebarBar = !document.getElementById('sidebar-extensions-bar');
    const noTopExtCluster = !document.getElementById('top-extensions-cluster');
    const prevCache = installedExtensionsCache;
    const prevAlign = state.settings.sidebarAlignment || 'left';
    installedExtensionsCache = [{
      id: 'moodleextabcdefg',
      name: 'Moodle Plus',
      version: '1.0',
      popupPath: 'popup.html',
      optionsPath: 'options.html',
      matches: ['*://moodle.efrei.fr/*']
    }];
    const tMoodle = createNewTab('https://moodle.efrei.fr/my/', false, state.activeSpace, 'Moodle');
    const tYt = createNewTab('https://www.youtube.com/', false, state.activeSpace, 'YouTube');
    const extGroup = document.getElementById('tab-ext-actions');

    showContextMenu({ clientX: 80, clientY: 80 }, tMoodle.id);
    const onMoodle = {
      visible: !extGroup.classList.contains('hidden'),
      rows: extGroup.querySelectorAll('.ctx-ext-row').length,
      hasName: Boolean(extGroup.textContent?.includes('Moodle Plus')),
      hasOptionsBtn: Boolean(extGroup.querySelector('.ctx-ext-opt-btn'))
    };
    hideContextMenu();

    applySidebarAlignment('top');
    showContextMenu({ clientX: 120, clientY: 36 }, tMoodle.id);
    const onMoodleTop = {
      visible: !extGroup.classList.contains('hidden'),
      rows: extGroup.querySelectorAll('.ctx-ext-row').length
    };
    hideContextMenu();
    applySidebarAlignment(prevAlign);

    showContextMenu({ clientX: 80, clientY: 80 }, tYt.id);
    const onYoutube = {
      hidden: extGroup.classList.contains('hidden'),
      rows: extGroup.querySelectorAll('.ctx-ext-row').length
    };
    hideContextMenu();

    closeTab(tMoodle.id);
    closeTab(tYt.id);
    installedExtensionsCache = prevCache;
    return { noSidebarBar, noTopExtCluster, onMoodle, onMoodleTop, onYoutube };
  })()`);
  assert.deepEqual(extCtxCheck, {
    noSidebarBar: true,
    noTopExtCluster: true,
    onMoodle: { visible: true, rows: 1, hasName: true, hasOptionsBtn: true },
    onMoodleTop: { visible: true, rows: 1 },
    onYoutube: { hidden: true, rows: 0 }
  });

  // Update pill placement & state sync (sidebar top-row and top-nav-row before actions cluster)
  const updatePillCheck = await run(`(() => {
    const sbBtn = document.getElementById('sidebar-update-btn');
    const topBtn = document.getElementById('top-update-btn');
    const topNav = document.getElementById('top-nav-row');
    const topActions = topNav?.querySelector('.top-actions-cluster');
    const inSidebarTopRow = Boolean(sbBtn && sbBtn.closest('.sidebar .top-row'));
    const beforeTopActions = Boolean(
      topBtn && topActions && topBtn.parentElement === topNav &&
      topBtn.nextElementSibling === topActions
    );

    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'up-to-date', progress: 0 });
    const hiddenWhenUpToDate = sbBtn.classList.contains('hidden') && topBtn.classList.contains('hidden');

    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'available', availableVersion: '2.2.0', progress: 0 });
    const availableState = {
      sbVisible: !sbBtn.classList.contains('hidden'),
      topVisible: !topBtn.classList.contains('hidden'),
      sbText: sbBtn.querySelector('.chrome-update-label')?.textContent?.trim(),
      topText: topBtn.querySelector('.chrome-update-label')?.textContent?.trim()
    };

    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'downloading', availableVersion: '2.2.0', progress: 47 });
    const downloadingState = {
      sbText: sbBtn.querySelector('.chrome-update-label')?.textContent?.trim(),
      topText: topBtn.querySelector('.chrome-update-label')?.textContent?.trim(),
      hasDownloadingClass: sbBtn.classList.contains('is-downloading') && topBtn.classList.contains('is-downloading')
    };

    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'downloaded', availableVersion: '2.2.0', progress: 100 });
    const readyState = {
      topText: topBtn.querySelector('.chrome-update-label')?.textContent?.trim(),
      hasReadyClass: sbBtn.classList.contains('is-ready') && topBtn.classList.contains('is-ready')
    };

    // Dedicated update popover opened from #top-update-btn
    const pop = document.getElementById('update-popover');
    topBtn.click();
    const popReady = {
      shown: Boolean(pop?.classList.contains('show')),
      version: document.getElementById('update-pop-version')?.textContent?.trim(),
      action: document.getElementById('update-pop-action')?.textContent?.trim()
    };
    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'downloading', availableVersion: '2.2.0', progress: 47 });
    const popDownloading = {
      status: document.getElementById('update-pop-status')?.textContent?.trim(),
      progVisible: !document.getElementById('update-pop-progress')?.classList.contains('hidden'),
      fillWidth: document.getElementById('update-pop-progress-fill')?.style.width
    };
    document.getElementById('update-pop-later')?.click();
    const popClosed = !pop?.classList.contains('show');

    applyUpdateInfoToUI({ appVersion: '2.1.0', electronVersion: '45.8.2', status: 'up-to-date', progress: 0 });
    const hiddenAgain = sbBtn.classList.contains('hidden') && topBtn.classList.contains('hidden');

    return { inSidebarTopRow, beforeTopActions, hiddenWhenUpToDate, availableState, downloadingState, readyState, popReady, popDownloading, popClosed, hiddenAgain };
  })()`);
  assert.deepEqual(updatePillCheck, {
    inSidebarTopRow: true,
    beforeTopActions: true,
    hiddenWhenUpToDate: true,
    availableState: { sbVisible: true, topVisible: true, sbText: 'MàJ', topText: 'MàJ v2.2.0' },
    downloadingState: { sbText: '47%', topText: 'MàJ 47%', hasDownloadingClass: true },
    readyState: { topText: 'Mettre à jour', hasReadyClass: true },
    popReady: { shown: true, version: 'v2.1.0 → v2.2.0', action: 'Installer et redémarrer' },
    popDownloading: { status: 'Téléchargement en cours… 47%', progVisible: true, fillWidth: '47%' },
    popClosed: true,
    hiddenAgain: true
  });

  // Popover anchor & backdrop outside-click dismissal (top folders + context menu)
  const popoverPositionAndDismissCheck = await run(`(() => {
    const prevAlign = state.settings.sidebarAlignment || 'left';
    const fld = createFolder('DossierTestPos', state.activeSpace);
    const ft = createNewTab('https://example.org/doc', true, state.activeSpace, 'Doc', false, { folderId: fld.id });
    renderTabs();
    syncTopFoldersButton();
    applySidebarAlignment('top');

    const btn = document.getElementById('top-folders-btn');
    const pop = document.getElementById('top-folders-popover');
    const popBackdrop = document.getElementById('popover-backdrop');
    btn.click();
    const btnRect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const openedRight = {
      shown: pop.classList.contains('show'),
      noAnchorLeft: !pop.classList.contains('anchor-left'),
      backdropShown: popBackdrop.classList.contains('show'),
      alignedRight: btnRect.width > 0 ? Math.abs(popRect.right - btnRect.right) <= 16 : true,
      belowButton: btnRect.height > 0 ? popRect.top >= btnRect.bottom : true
    };
    popBackdrop.click();
    const closedByBackdrop = !pop.classList.contains('show') && !popBackdrop.classList.contains('show');

    // Context menu backdrop dismissal (covers webview area)
    const ctxMenu = document.getElementById('context-menu');
    const ctxBackdrop = document.getElementById('page-ctx-backdrop');
    showContextMenu({ clientX: 120, clientY: 80 }, ft.id);
    const ctxOpened = ctxMenu.classList.contains('show') && ctxBackdrop.classList.contains('show');
    ctxBackdrop.click();
    const ctxClosed = !ctxMenu.classList.contains('show') && !ctxBackdrop.classList.contains('show');

    closeTab(ft.id);
    state.folders = state.folders.filter(f => f.id !== fld.id);
    renderTabs();
    syncTopFoldersButton();
    applySidebarAlignment(prevAlign);
    return { openedRight, closedByBackdrop, ctxOpened, ctxClosed };
  })()`);
  assert.deepEqual(popoverPositionAndDismissCheck, {
    openedRight: {
      shown: true,
      noAnchorLeft: true,
      backdropShown: true,
      alignedRight: true,
      belowButton: true
    },
    closedByBackdrop: true,
    ctxOpened: true,
    ctxClosed: true
  });

  // Top-bar folders appear as interactive pills in #top-tabs-strip (their tabs stay grouped inside)
  const topBarFoldersCheck = await run(`(() => {
    const prevAlign = state.settings.sidebarAlignment || 'left';
    const rootFld = createFolder('Archives', state.activeSpace);
    const subFld = createFolder('Physique', state.activeSpace, rootFld.id);
    const tdTab = createNewTab('https://example.org/td1', true, state.activeSpace, 'TD1', false, { folderId: subFld.id });
    applySidebarAlignment('top');
    renderTabs();

    const strip = document.getElementById('top-tabs-strip');
    const pill = strip?.querySelector('.top-folder-pill[data-folder-id="' + rootFld.id + '"]');
    const flatTdTab = strip?.querySelector('.top-tab-item[data-id="' + tdTab.id + '"]');

    pill?.click();
    const pop = document.getElementById('top-folders-popover');
    const popTitle = pop?.querySelector('.popover-title')?.textContent?.trim() || '';
    const popText = document.getElementById('top-folders-list')?.textContent || '';
    const popShown = Boolean(pop?.classList.contains('show'));
    const pillRect = pill?.getBoundingClientRect();
    const popRect = pop?.getBoundingClientRect();
    const anchoredUnderPill = Boolean(
      pillRect && popRect && pillRect.width > 0 && popRect.top >= pillRect.bottom &&
      Math.abs(popRect.left - pillRect.left) <= 16
    );
    closeAllPopovers();

    selectTab(tdTab.id);
    renderTabs();
    const pillActiveAfterSelect = Boolean(
      strip?.querySelector('.top-folder-pill[data-folder-id="' + rootFld.id + '"]')?.classList.contains('active')
    );

    closeTab(tdTab.id);
    state.folders = state.folders.filter(f => f.id !== rootFld.id && f.id !== subFld.id);
    renderTabs();
    applySidebarAlignment(prevAlign);
    return {
      hasPill: Boolean(pill),
      pillText: pill?.querySelector('.top-folder-pill-title')?.textContent?.trim() || '',
      flatHidden: !flatTdTab,
      popShown,
      popTitle,
      popHasSubAndTab: popText.includes('Physique') && popText.includes('TD1'),
      anchoredUnderPill,
      pillActiveAfterSelect
    };
  })()`);
  assert.deepEqual(topBarFoldersCheck, {
    hasPill: true,
    pillText: 'Archives',
    flatHidden: true,
    popShown: true,
    popTitle: 'Archives',
    popHasSubAndTab: true,
    anchoredUnderPill: true,
    pillActiveAfterSelect: true
  });

  // Calculator Equation Solver UI (isolated webview)
  const eqCalcTabId = await run(`(() => {
    const tCalc = createNewTab('aero:calculatrice', false, state.activeSpace, 'Calculatrice');
    selectTab(tCalc.id);
    return tCalc.id;
  })()`);
  const eqCheck = await runInAero('calculatrice', `(async () => {
    const host = document.querySelector('.aerologie-surface[data-app-id="calculatrice"]');
    const calcHasRep = Array.from(host?.querySelectorAll('.fx-key.is-ans') || []).some(b => b.textContent === 'Rép');

    // Test power key glyph (no literal '^') and inline exponent in Calcul mode: 7⁴ = 2401
    const powBtn = host?.querySelector('.fx-key.is-pow-key');
    const hasPowGlyph = Boolean(powBtn?.querySelector('.fx-key-pow-glyph') && !powBtn.textContent.includes('^'));
    const calcExprInp = host?.querySelector('.fx-expr-input');
    calcExprInp.value = '';
    calcExprInp.focus();
    calcExprInp._mathField.insertText('7');
    powBtn?.click();
    calcExprInp._mathField.insertText('4');
    const powInlineRendered = Boolean(
      calcExprInp.querySelector('.fx-m-pow .fx-m-exp')?.textContent === '4' &&
      !calcExprInp.textContent.includes('^')
    );
    Array.from(host?.querySelectorAll('.fx-key') || []).find(b => b.textContent === 'EXE')?.click();
    const powResult = host?.querySelector('.fx-lcd-result')?.textContent;

    // Test inline vertical fraction (NO floating composer popup!)
    const fracBtn = host?.querySelector('.fx-key.is-frac-key');
    const hasFracGlyph = Boolean(fracBtn?.querySelector('.fx-key-frac-glyph'));
    calcExprInp.value = '';
    calcExprInp.focus();
    fracBtn?.click();
    const noFloatingComposer = !host?.querySelector('.fx-frac-composer');
    const fracInlineOpened = Boolean(calcExprInp.querySelector('.fx-m-frac'));
    calcExprInp._mathField.insertText('3');
    calcExprInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    calcExprInp._mathField.insertText('4');
    const insertedFrac = calcExprInp.value;
    const inlineFracRendered = Boolean(
      calcExprInp.querySelector('.fx-m-frac .fx-m-num')?.textContent === '3' &&
      calcExprInp.querySelector('.fx-m-frac .fx-m-den')?.textContent === '4'
    );
    Array.from(host?.querySelectorAll('.fx-key') || []).find(b => b.textContent === 'EXE')?.click();
    const resLine = host?.querySelector('.fx-lcd-result');
    const resultStacked = Boolean(
      resLine?.querySelector('.fx-frac .fx-frac-num')?.textContent === '3' &&
      resLine?.querySelector('.fx-frac .fx-frac-den')?.textContent === '4' &&
      resLine?.textContent === '3/4'
    );

    host?.querySelector('[data-mode-btn="eq"]')?.click();
    await new Promise(r => setTimeout(r, 60));

    const eqKeyBtn = host?.querySelector('.fx-keypad .fx-key.is-ans');
    const eqHasEqKey = eqKeyBtn?.textContent === '=';
    const inlineEqHiddenWithPad = Boolean(host?.querySelector('.fx-eq-sym-btn')?.classList.contains('hidden'));

    const freeInp = host?.querySelector('.fx-eq-input');
    freeInp.value = '2x^2=1';
    const eqInlinePowRendered = Boolean(
      freeInp.querySelector('.fx-m-pow .fx-m-exp')?.textContent === '2' &&
      !freeInp.textContent.includes('^')
    );

    // Test x² keypad button directly in Équations
    freeInp.value = 'x';
    freeInp.setSelectionRange(1, 1);
    freeInp.focus();
    Array.from(host?.querySelectorAll('.fx-key') || []).find(b => b.textContent === 'x²')?.click();
    const afterSqKey = freeInp.value;
    const afterSqRendered = Boolean(freeInp.querySelector('.fx-m-pow .fx-m-exp')?.textContent === '2');

    // Solve x² - 5x + 6 = 0
    freeInp.value = 'x² - 5x + 6 = 0';
    host?.querySelector('.fx-eq-free .fx-eq-solve-btn')?.click();
    const quadCards = Array.from(host?.querySelectorAll('.fx-eq-card-val') || []).map(el => el.textContent.trim());
    const quadMeta = host?.querySelector('.fx-eq-meta')?.textContent || '';

    // Check stacked fraction inside equation solution card (2x² = 1 -> √2/2)
    freeInp.value = '2x² = 1';
    host?.querySelector('.fx-eq-free .fx-eq-solve-btn')?.click();
    const eqCardFrac = host?.querySelectorAll('.fx-eq-card-val .fx-frac')[1];
    const eqStacked = Boolean(
      eqCardFrac?.querySelector('.fx-frac-num')?.textContent === '√2' &&
      eqCardFrac?.querySelector('.fx-frac-den')?.textContent === '2'
    );

    host?.querySelector('[data-eq-sub-btn="sys"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const sysInputs = Array.from(host?.querySelectorAll('.fx-eq-sys-input') || []);
    const vals = ['1', '1', '5', '1', '-1', '1'];
    sysInputs.forEach((inp, i) => {
      inp.value = vals[i];
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    host?.querySelector('.fx-eq-sys .fx-eq-solve-btn')?.click();
    const sysCards = Array.from(host?.querySelectorAll('.fx-eq-card-val') || []).map(el => el.textContent.trim());

    return {
      calcHasRep,
      hasPowGlyph,
      powInlineRendered,
      powResult,
      hasFracGlyph,
      noFloatingComposer,
      fracInlineOpened,
      insertedFrac,
      inlineFracRendered,
      resultStacked,
      eqHasEqKey,
      inlineEqHiddenWithPad,
      eqInlinePowRendered,
      afterSqKey,
      afterSqRendered,
      quadCards,
      hasDelta1: quadMeta.includes('Δ = 1'),
      eqStacked,
      sysCards
    };
  })()`);
  await run(`closeTab(${JSON.stringify(eqCalcTabId)});`);
  assert.deepEqual(eqCheck, {
    calcHasRep: true,
    hasPowGlyph: true,
    powInlineRendered: true,
    powResult: '2401',
    hasFracGlyph: true,
    noFloatingComposer: true,
    fracInlineOpened: true,
    insertedFrac: '3/4',
    inlineFracRendered: true,
    resultStacked: true,
    eqHasEqKey: true,
    inlineEqHiddenWithPad: true,
    eqInlinePowRendered: true,
    afterSqKey: 'x^2',
    afterSqRendered: true,
    quadCards: ['2', '3'],
    hasDelta1: true,
    eqStacked: true,
    sysCards: ['3', '2']
  });

  // Downloads UI (destination setting, auto-popup toggle, delete/remove buttons, PDF download prompt, PDF reader download button)
  const downloadsAndPdfCheck = await run(`(async () => {
    const hasDirSetting = Boolean(document.getElementById('btn-pick-download-dir') && document.getElementById('settings-download-dir-val'));
    const hasAutoPopSetting = Boolean(document.getElementById('setting-download-auto-popup'));
    const autoPopBtn = document.getElementById('downloads-autopop-btn');
    const prevAutoPop = state.settings.downloadAutoOpenPopup;
    autoPopBtn?.click();
    const toggledOff = state.settings.downloadAutoOpenPopup === false && autoPopBtn.classList.contains('is-muted');
    autoPopBtn?.click();
    const toggledOn = state.settings.downloadAutoOpenPopup === true && !autoPopBtn.classList.contains('is-muted');
    state.settings.downloadAutoOpenPopup = prevAutoPop;
    if (typeof syncDownloadsAutoPopupUI === 'function') syncDownloadsAutoPopupUI();

    // Render downloads panel with a completed file and check delete/remove buttons
    const prevDls = state.downloads.slice();
    state.downloads = [{
      id: 'dl_test_ui_1',
      filename: 'Cours.pdf',
      savePath: 'C:\\\\Users\\\\test\\\\Downloads\\\\Cours.pdf',
      totalBytes: 2048,
      receivedBytes: 2048,
      paused: false,
      state: 'completed',
      startTime: Date.now()
    }];
    renderDownloadsPanel();
    const hasDeleteFileBtn = Boolean(document.querySelector('#downloads-list [data-dl-action="delete-file"]'));
    const hasRemoveEntryBtn = Boolean(document.querySelector('#downloads-list [data-dl-action="remove-entry"]'));
    state.downloads = prevDls;
    renderDownloadsPanel();

    // PDF download choice prompt
    showPdfDownloadPrompt({ promptId: 'pdfdl_test_1', filename: 'TD1.pdf', host: 'moodle.efrei.fr', totalBytes: 4096 });
    const pdfPrompt = document.getElementById('pdf-download-prompt');
    const promptVisible = Boolean(pdfPrompt && !pdfPrompt.classList.contains('hidden'));
    const promptName = document.getElementById('pdf-dl-prompt-name')?.textContent?.trim();
    const promptHasActions = Boolean(document.getElementById('pdf-dl-prompt-view') && document.getElementById('pdf-dl-prompt-save'));
    respondPdfDownloadPrompt('cancel');
    const promptClosed = Boolean(pdfPrompt?.classList.contains('hidden'));

    // PDF reader topbar: Download button present, folder open button absent (isolated webview)
    const tPdf = createNewTab('aero:pdf', false, state.activeSpace, 'PDF');
    selectTab(tPdf.id);
    return {
      hasDirSetting, hasAutoPopSetting, toggledOff, toggledOn,
      hasDeleteFileBtn, hasRemoveEntryBtn,
      promptVisible, promptName, promptHasActions, promptClosed,
      __tmpPdfTabId: tPdf.id
    };
  })()`);
  const dlPdfTopbar = await runInAero('pdf', `(() => {
    const pdfSurface = document.querySelector('.aerologie-surface[data-app-id="pdf"]');
    return {
      topbarHasDownload: Boolean(pdfSurface?.querySelector('.pdf-topbar [data-pdf-action="download"]')),
      topbarHasOpenFolder: Boolean(pdfSurface?.querySelector('.pdf-topbar button[title*="Ouvrir un PDF"]'))
    };
  })()`);
  await run(`closeTab(${JSON.stringify(downloadsAndPdfCheck.__tmpPdfTabId)});`);
  delete downloadsAndPdfCheck.__tmpPdfTabId;
  Object.assign(downloadsAndPdfCheck, dlPdfTopbar);
  assert.deepEqual(downloadsAndPdfCheck, {
    hasDirSetting: true, hasAutoPopSetting: true, toggledOff: true, toggledOn: true,
    hasDeleteFileBtn: true, hasRemoveEntryBtn: true,
    promptVisible: true, promptName: 'TD1.pdf', promptHasActions: true, promptClosed: true,
    topbarHasDownload: true, topbarHasOpenFolder: false
  });

  // Mouse extra buttons (Mouse4/Mouse5 / WM_APPCOMMAND) navigate active webview and dedupe within 150ms
  const mouseNavCheck = await run(`(async () => {
    const t = createNewTab('https://example.org/', false, state.activeSpace, 'Nav');
    selectTab(t.id);
    await new Promise(r => setTimeout(r, 40));
    const wv = getActiveWebview('left');
    const calls = [];
    const origCanBack = wv.canGoBack;
    const origCanFwd = wv.canGoForward;
    const origBack = wv.goBack;
    const origFwd = wv.goForward;
    const origReload = wv.reload;
    wv.canGoBack = () => true;
    wv.canGoForward = () => true;
    wv.goBack = () => calls.push('back');
    wv.goForward = () => calls.push('forward');
    wv.reload = () => calls.push('reload');
    pointerInSidebar = false;
    pointerInTopChrome = false;
    lastMouseNavAt = 0;
    handleMouseNavCommand('back');
    handleMouseNavCommand('back'); // deduped
    await new Promise(r => setTimeout(r, 175));
    handleMouseNavCommand('forward');
    await new Promise(r => setTimeout(r, 175));
    handleMouseNavCommand('reload');
    wv.canGoBack = origCanBack;
    wv.canGoForward = origCanFwd;
    wv.goBack = origBack;
    wv.goForward = origFwd;
    wv.reload = origReload;
    closeTab(t.id);
    return calls;
  })()`);
  assert.deepEqual(mouseNavCheck, ['back', 'forward', 'reload']);

  // Command bar: instant open, left-anchored long URL, native text selection, smart engine badge, drag-out safety
  const cmdBarUxCheck = await run(`(async () => {
    const longUrl = 'https://example.org/very/long/path/edit/new?fromDefault=Zfd3qheQrOFr2FTao7ABCDEF1234567890';
    const t = createNewTab(longUrl, false, state.activeSpace, 'Long URL');
    selectTab(t.id);
    await new Promise(r => setTimeout(r, 40));
    openCommandBar(true);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ov = document.getElementById('command-bar-overlay');
    const inp = document.getElementById('command-input');
    const badge = document.getElementById('engine-badge');

    const userSelect = getComputedStyle(inp).userSelect;
    const selStart = inp.selectionStart;
    const selEnd = inp.selectionEnd;
    const scrollLeft = inp.scrollLeft;
    const badgeHiddenForUrl = badge.classList.contains('hidden');
    const resultCount = document.querySelectorAll('#command-results .result-item').length;

    // Drag selection starting inside input and releasing on overlay must NOT close command bar
    inp.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ov.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const stayedOpenOnDragOut = ov.classList.contains('show');

    // Switching to search query brings back engine badge
    inp.value = 'meteo paris';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const badgeShownForSearch = !badge.classList.contains('hidden');

    closeCommandBar();
    closeTab(t.id);
    return {
      userSelect,
      allSelected: selStart === 0 && selEnd === longUrl.length,
      scrollLeft,
      badgeHiddenForUrl,
      resultCountOk: resultCount <= 9,
      stayedOpenOnDragOut,
      badgeShownForSearch
    };
  })()`);
  assert.deepEqual(cmdBarUxCheck, {
    userSelect: 'text',
    allSelected: true,
    scrollLeft: 0,
    badgeHiddenForUrl: true,
    resultCountOk: true,
    stayedOpenOnDragOut: true,
    badgeShownForSearch: true
  });

  // Switching spaces preserves an open favorite tab per space (even when that same favorite is also opened in another space)
  const favSpacePersistCheck = await run(`(async () => {
    const origSpace = state.activeSpace;
    const origActiveMap = { ...(state.activeTabBySpace || {}) };
    if (origSpace !== 0) switchSpace(0);
    const fav = createNewTab('https://example.org/fav-persist', false, 0, 'Fav Persist', true);
    const sp1Tab = createNewTab('https://example.org/sp1-only', false, 1, 'SP1 Tab', false);
    selectTab(fav.id, 'left');
    await new Promise(r => setTimeout(r, 30));

    // Switch to Space 1 and return to Space 0 -> favorite must still be open in Space 0
    switchSpace(1);
    await new Promise(r => setTimeout(r, 30));
    switchSpace(0);
    await new Promise(r => setTimeout(r, 30));
    const backToFavAfterOtherTab = state.activeTabId.left === fav.id;

    // Switch to Space 1, open the SAME favorite there, then switch back to Space 0 -> still open in Space 0!
    switchSpace(1);
    await new Promise(r => setTimeout(r, 30));
    selectTab(fav.id, 'left');
    await new Promise(r => setTimeout(r, 30));
    switchSpace(0);
    await new Promise(r => setTimeout(r, 30));
    const backToFavAfterSameFavInOtherSpace = state.activeTabId.left === fav.id;

    closeTab(fav.id);
    closeTab(sp1Tab.id);
    state.activeTabBySpace = origActiveMap;
    if (state.activeSpace !== origSpace) switchSpace(origSpace);
    return { backToFavAfterOtherTab, backToFavAfterSameFavInOtherSpace };
  })()`);
  assert.deepEqual(favSpacePersistCheck, {
    backToFavAfterOtherTab: true,
    backToFavAfterSameFavInOtherSpace: true
  });

  // Live search suggestions + FR/EN spellcheck settings & context menu + tab detach to new window
  const dailyTrioCheck = await run(`(async () => {
    const hasSuggestToggle = Boolean(document.getElementById('setting-search-suggestions'));
    const hasSpellToggle = Boolean(document.getElementById('setting-spellcheck'));
    const hasSpellLangs = Boolean(document.getElementById('setting-spellcheck-langs'));

    // Cached live suggestion rendering in command bar
    setCachedSearchSuggestions('aerotest', state.settings.searchEngine || 'google', ['aerotest suggestion 1', 'aerotest suggestion 2']);
    openCommandBar(false);
    const inp = document.getElementById('command-input');
    inp.value = 'aerotest';
    renderSuggestions('aerotest');
    const suggestBadges = Array.from(document.querySelectorAll('#command-results .result-type')).filter(el => el.textContent === 'Suggestion').length;
    closeCommandBar();

    // Spellcheck suggestion styling in page context menu
    showPageContextMenu({
      guestId: 9999,
      winX: 120,
      winY: 120,
      x: 10,
      y: 10,
      isEditable: true,
      misspelledWord: 'bonjor',
      dictionarySuggestions: ['bonjour', 'bonsoir'],
      editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true }
    });
    const spellItems = document.querySelectorAll('#page-context-menu .ctx-item.is-spell-suggestion').length;
    hidePageContextMenu();

    // detachTabToNewWindow moves normal tab (closes it) and keeps pinned/favorite tab (tested via real IPC)
    const normalTab = createNewTab('https://example.org/detach-normal', false, state.activeSpace, 'Detach Normal', false);
    const pinnedTab = createNewTab('https://example.org/detach-pinned', true, state.activeSpace, 'Detach Pinned', false);
    detachTabToNewWindow(normalTab.id, { x: 420, y: 180 });
    const normalClosed = !state.tabs.some(t => t.id === normalTab.id);
    detachTabToNewWindow(pinnedTab.id, { x: 450, y: 200 });
    const pinnedKept = state.tabs.some(t => t.id === pinnedTab.id);
    closeTab(pinnedTab.id);

    return {
      hasSuggestToggle,
      hasSpellToggle,
      hasSpellLangs,
      suggestBadges,
      spellItems,
      normalClosed,
      pinnedKept
    };
  })()`);
  await wait(80);
  assert.deepEqual(dailyTrioCheck, {
    hasSuggestToggle: true,
    hasSpellToggle: true,
    hasSpellLangs: true,
    suggestBadges: 2,
    spellItems: 2,
    normalClosed: true,
    pinnedKept: true
  });
  assert.equal(mockOpenNewWindowCalls.length, 2);
  assert.deepEqual(mockOpenNewWindowCalls[0], { url: 'https://example.org/detach-normal', x: 420, y: 180 });
  assert.deepEqual(mockOpenNewWindowCalls[1], { url: 'https://example.org/detach-pinned', x: 450, y: 200 });

  // Zero-API-key in-page translator UI flow
  const translateUiCheck = await run(`(async () => {
    const t = createNewTab('https://example.org/article', false, state.activeSpace, 'English Article', false);
    selectTab(t.id);
    await new Promise(r => setTimeout(r, 80));
    const origGetGuest = getActiveGuestInfo;
    getActiveGuestInfo = () => ({ panel: 'left', tab: t, wv: null, guestId: 7777 });

    try {
      await translateCurrentPage('fr', 7777);
      const bar = document.getElementById('translate-bar');
      const statusEl = document.getElementById('translate-status');
      const toggleBtn = document.getElementById('translate-toggle-btn');
      const langSel = document.getElementById('translate-lang-select');
      const omniboxBtn = document.getElementById('omnibox-translate-btn');

      const openedOk = !bar.classList.contains('hidden') && !omniboxBtn.classList.contains('hidden') && omniboxBtn.classList.contains('is-active');
      const statusAfterPage = statusEl.textContent;
      const toggleLabelTranslated = toggleBtn.textContent;

      // Toggle Original -> Traduit
      toggleBtn.click();
      await new Promise(r => setTimeout(r, 40));
      const toggleLabelOriginal = toggleBtn.textContent;
      const statusOriginal = statusEl.textContent;
      const omniboxInactive = !omniboxBtn.classList.contains('is-active');

      // Switch target language -> re-translates from original
      langSel.value = 'es';
      langSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 60));
      const statusAfterLang = statusEl.textContent;
      const settingSaved = state.settings.translateTargetLang === 'es';

      // Translate selection snippet
      await translateSelectedText('Hello world', 'fr');
      const selBoxShown = !document.getElementById('translate-selection-box').classList.contains('hidden');
      const selResult = document.getElementById('translate-selection-text').textContent;

      // Close bar
      document.getElementById('translate-close-btn').click();
      const closedOk = bar.classList.contains('hidden');

      // Reset preference back to fr
      state.settings.translateTargetLang = 'fr';
      closeTab(t.id);
      return {
        openedOk, statusAfterPage, toggleLabelTranslated,
        toggleLabelOriginal, statusOriginal, omniboxInactive,
        statusAfterLang, settingSaved,
        selBoxShown, selResult, closedOk
      };
    } finally {
      getActiveGuestInfo = origGetGuest;
    }
  })()`);
  assert.deepEqual(translateUiCheck, {
    openedOk: true,
    statusAfterPage: 'Anglais → Français',
    toggleLabelTranslated: 'Original',
    toggleLabelOriginal: 'Traduit',
    statusOriginal: 'Page originale affichée',
    omniboxInactive: true,
    statusAfterLang: 'Anglais → Espagnol',
    settingSaved: true,
    selBoxShown: true,
    selResult: 'Bonjour le monde (fr)',
    closedOk: true
  });
  assert.deepEqual(mockTranslateCalls.map(c => c[0]), ['page', 'restore', 'page', 'text']);

  // Aero Boost quick page actions at top of panel
  const boostQuickCheck = await run(`(async () => {
    const t = createNewTab('https://example.org/boost-quick', false, state.activeSpace, 'Boost Quick', false);
    selectTab(t.id);
    await new Promise(r => setTimeout(r, 80));
    const origGetGuest = getActiveGuestInfo;
    getActiveGuestInfo = () => ({ panel: 'left', tab: t, wv: null, guestId: 8888 });
    try {
      openBoostPanel();
      const body = document.querySelector('#boost-panel .boost-body');
      const quickFirst = Boolean(body?.firstElementChild?.classList.contains('boost-quick-section'));
      const tileCount = document.querySelectorAll('#boost-panel .boost-quick-tile').length;
      const hasZoomAndUtils = Boolean(
        document.getElementById('boost-zoom-out') &&
        document.getElementById('boost-zoom-reset') &&
        document.getElementById('boost-zoom-in') &&
        document.getElementById('boost-action-find') &&
        document.getElementById('boost-action-mute') &&
        document.getElementById('boost-action-copy-url')
      );

      // Live zoom update inside Boost
      document.getElementById('boost-zoom-in').click();
      const zoomAfterIn = document.getElementById('boost-zoom-reset').textContent;
      document.getElementById('boost-zoom-reset').click();
      const zoomAfterReset = document.getElementById('boost-zoom-reset').textContent;

      // Translate tile triggers translation and closes Boost
      document.getElementById('boost-action-translate').click();
      await new Promise(r => setTimeout(r, 60));
      const boostClosed = !document.getElementById('boost-panel').classList.contains('show');
      const translateBarShown = !document.getElementById('translate-bar').classList.contains('hidden');

      document.getElementById('translate-close-btn').click();
      closeTab(t.id);
      return { quickFirst, tileCount, hasZoomAndUtils, zoomAfterIn, zoomAfterReset, boostClosed, translateBarShown };
    } finally {
      getActiveGuestInfo = origGetGuest;
    }
  })()`);
  assert.deepEqual(boostQuickCheck, {
    quickFirst: true,
    tileCount: 4,
    hasZoomAndUtils: true,
    zoomAfterIn: '110%',
    zoomAfterReset: '100%',
    boostClosed: true,
    translateBarShown: true
  });

  // Daily-driver perfection batch: History search/delete/closed tabs, HTTPS-Only, HTML export, tab context actions
  const perfectionBatchCheck = await run(`(async () => {
    const hasHttpsToggle = Boolean(document.getElementById('setting-https-only'));
    const hasExportHtmlBtn = Boolean(document.getElementById('btn-export-bookmarks-html'));

    // History search, delete single entry, and recently closed tab restore
    const origHistory = [...state.history];
    const origClosed = [...state.closedTabs];
    state.history = [
      { title: 'Aero Docs', url: 'https://aero.example/docs', timestamp: Date.now() },
      { title: 'Other Site', url: 'https://other.example/', timestamp: Date.now() - 2 * 24 * 60 * 60 * 1000 }
    ];
    state.closedTabs = [
      { title: 'Closed Page', url: 'https://example.org/closed-tab', space: state.activeSpace }
    ];
    historyPanelMode = 'all';
    historySearchQuery = '';
    renderHistoryPanel();
    const dateGroups = document.querySelectorAll('#history-list .history-date-group').length;

    const searchInp = document.getElementById('history-search-input');
    searchInp.value = 'aero';
    searchInp.dispatchEvent(new Event('input'));
    const filteredCount = document.querySelectorAll('#history-list .history-item').length;
    document.querySelector('#history-list .history-item-del').click();
    const afterDeleteLen = state.history.length;

    // Clear search before switching to recently closed and restore
    searchInp.value = '';
    searchInp.dispatchEvent(new Event('input'));
    document.getElementById('history-tab-closed').click();
    const closedCountBefore = document.querySelectorAll('#history-list .history-item').length;
    document.querySelector('#history-list .history-item').click();
    const restoredTab = state.tabs.find(t => t.url === 'https://example.org/closed-tab');

    // Tab context actions: duplicate & close others
    const t1 = createNewTab('https://example.org/keep-me', false, state.activeSpace, 'Keep Me', false);
    const t2 = createNewTab('https://example.org/close-me', false, state.activeSpace, 'Close Me', false);
    const menuItemsOk = ['reload-tab', 'duplicate-tab', 'mute-tab', 'close-other-tabs']
      .every(act => Boolean(document.querySelector('#tab-actions .ctx-item[data-action="' + act + '"]')));
    contextTabId = t1.id;
    await handleContextAction('duplicate-tab');
    const dupExists = state.tabs.filter(t => t.url === 'https://example.org/keep-me').length === 2;
    contextTabId = t1.id;
    await handleContextAction('close-other-tabs');
    const t2Closed = !state.tabs.some(t => t.id === t2.id);

    // Cleanup
    state.history = origHistory;
    state.closedTabs = origClosed;
    historyPanelMode = 'all';
    historySearchQuery = '';
    if (restoredTab) closeTab(restoredTab.id);
    if (state.tabs.some(t => t.id === t1.id)) closeTab(t1.id);

    return {
      hasHttpsToggle, hasExportHtmlBtn,
      dateGroups, filteredCount, afterDeleteLen,
      closedCountBefore, restoredOk: Boolean(restoredTab),
      menuItemsOk, dupExists, t2Closed
    };
  })()`);
  assert.deepEqual(perfectionBatchCheck, {
    hasHttpsToggle: true,
    hasExportHtmlBtn: true,
    dateGroups: 2,
    filteredCount: 1,
    afterDeleteLen: 1,
    closedCountBefore: 1,
    restoredOk: true,
    menuItemsOk: true,
    dupExists: true,
    t2Closed: true
  });

  // Features 1–7 smoke check
  const sevenFeaturesCheck = await run(`(async () => {
    const t = createNewTab('https://example.org/seven', false, state.activeSpace, 'Seven', false);
    selectTab(t.id);
    await new Promise(r => setTimeout(r, 60));
    const origGetGuest = getActiveGuestInfo;
    getActiveGuestInfo = () => ({ panel: 'left', tab: t, wv: null, guestId: 9090 });
    try {
      // 1. Shield whitelist
      toggleSiteWhitelist('example.org', true);
      const wlAdded = state.settings.adBlockWhitelist.includes('example.org') &&
        document.querySelectorAll('#shield-whitelist-list .shield-whitelist-chip').length === 1;
      toggleSiteWhitelist('example.org', false);
      const wlRemoved = !state.settings.adBlockWhitelist.includes('example.org');

      // 2. Selective clear data modal (1h history prune)
      const origHist = [...state.history];
      state.history = [
        { title: 'Recent', url: 'https://recent.example/', timestamp: Date.now() },
        { title: 'Old', url: 'https://old.example/', timestamp: Date.now() - 5 * 3600000 }
      ];
      document.getElementById('btn-clear-cache').click();
      const clearModalOpen = document.getElementById('clear-data-modal').classList.contains('show');
      document.getElementById('clear-opt-cache').checked = false;
      document.getElementById('clear-opt-cookies').checked = false;
      document.getElementById('clear-opt-history').checked = true;
      document.querySelector('#clear-range-pills .clear-range-pill[data-clear-range="1h"]').click();
      document.getElementById('clear-data-confirm').click();
      await new Promise(r => setTimeout(r, 40));
      const keptOldOnly = state.history.length === 1 && state.history[0].title === 'Old';
      state.history = origHist;

      // 3. Auto-translate site prefs
      setTranslateSitePref('https://example.org/seven', 'always');
      const alwaysSaved = state.settings.translateAlwaysHosts.includes('example.org');
      setTranslateSitePref('https://example.org/seven', 'never');
      const neverSaved = state.settings.translateNeverHosts.includes('example.org') &&
        !state.settings.translateAlwaysHosts.includes('example.org');
      setTranslateSitePref('https://example.org/seven', 'never');

      // 4. Offline QR modal
      openQrModalForActiveTab();
      const qrOpen = document.getElementById('qr-modal').classList.contains('show');
      const qrCanvasW = document.getElementById('qr-canvas').width;
      closeQrModal();

      // 5. Full-page capture button
      openBoostPanel();
      document.getElementById('boost-action-capture-full').click();
      await new Promise(r => setTimeout(r, 60));

      // 6. Shortcuts cheatsheet & custom remapping
      renderShortcutsSettings();
      const shortcutRows = document.querySelectorAll('#shortcuts-list .shortcut-row').length;
      state.settings.customShortcuts = { 'translate-page': 'Ctrl+Alt+Y' };
      renderShortcutsSettings();
      const customShown = document.querySelector('[data-shortcut-action="translate-page"]')?.textContent === 'Ctrl+Alt+Y';
      document.getElementById('btn-reset-shortcuts').click();
      const customReset = Object.keys(state.settings.customShortcuts).length === 0;

      // 7. Drag-and-drop overlay exists
      const hasDropOverlay = Boolean(document.getElementById('aero-drop-overlay'));

      closeTab(t.id);
      return {
        wlAdded, wlRemoved, clearModalOpen, keptOldOnly,
        alwaysSaved, neverSaved, qrOpen, qrCanvasOk: qrCanvasW > 100,
        shortcutRows, customShown, customReset, hasDropOverlay
      };
    } finally {
      getActiveGuestInfo = origGetGuest;
    }
  })()`);
  assert.deepEqual(sevenFeaturesCheck, {
    wlAdded: true,
    wlRemoved: true,
    clearModalOpen: true,
    keptOldOnly: true,
    alwaysSaved: true,
    neverSaved: true,
    qrOpen: true,
    qrCanvasOk: true,
    shortcutRows: 14,
    customShown: true,
    customReset: true,
    hasDropOverlay: true
  });
  assert.equal(mockFullCaptureCalls, 1);

  // L'Aérologie Trio: Chrono, Studio Image, Météo
  const trioMeta = await run(`(() => {
    const chronoUrl = resolveAerologieAddress('aero.chrono');
    const imagesUrl = resolveAerologieAddress('aero.images');
    const meteoUrl = resolveAerologieAddress('aero.meteo');
    const tChrono = openAerologieApp('chrono', { newTab: true });
    return { chronoUrl, imagesUrl, meteoUrl, tChronoId: tChrono.id };
  })()`);
  const chronoRes = await runInAero('chrono', `(async () => {
    const chronoSurf = document.querySelector('.aerologie-surface[data-app-id="chrono"]');
    const chronoSurfCS = chronoSurf ? getComputedStyle(chronoSurf) : null;
    const chronoFullScreen = Boolean(chronoSurfCS && chronoSurfCS.paddingTop === '0px');
    const chronoOk = Boolean(chronoSurf?.querySelector('.aero-chrono-time'));
    chronoSurf?.querySelector('.aero-btn--primary')?.click();
    await new Promise(r => setTimeout(r, 50));
    const lapBtn = chronoSurf?.querySelectorAll('.aero-btn--ghost')[1];
    lapBtn?.click();
    const lapCount = chronoSurf?.querySelectorAll('.aero-lap-row').length || 0;
    chronoSurf?.querySelector('.aero-btn--primary')?.click();
    const hasDockLens = Boolean(chronoSurf?.querySelector('.aero-chrono-dock .lentille'));
    chronoSurf?.querySelector('.aero-chrono-dock__tab[data-chrono-mode="timer"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const chronoDockOk = hasDockLens && chronoSurf?.querySelector('.aero-chrono')?.dataset?.mode === 'timer';
    const chronoWrap = chronoSurf?.querySelector('.aero-chrono');
    const testSoundBtn = chronoSurf?.querySelector('.aero-chrono-test-sound');
    let testSoundOk = false;
    try {
      if (testSoundBtn) {
        testSoundBtn.click();
        testSoundOk = true;
      }
    } catch { testSoundOk = false; }
    // Test background timer completion while hidden
    const dbg = chronoWrap?._aeroChronoDebug;
    window.__aeroAppHidden = true;
    window.dispatchEvent(new Event('aero-visibility-change'));
    dbg?.startTimerMs(180);
    await new Promise(r => setTimeout(r, 340));
    const bgTimerFinished = Boolean(dbg && !dbg.isTimerRunning());
    const bgTimerRinging = Boolean(dbg && dbg.isRinging() && chronoWrap?.dataset?.ringing === 'true');
    window.__aeroAppHidden = false;
    window.dispatchEvent(new Event('aero-visibility-change'));
    await new Promise(r => setTimeout(r, 40));
    chronoSurf?.querySelector('.aero-chrono-stop-alarm')?.click();
    const stoppedCleanly = Boolean(dbg && !dbg.isRinging() && chronoWrap?.dataset?.ringing === 'false');
    return { chronoOk, chronoFullScreen, chronoDockOk, lapCount, testSoundOk, bgTimerFinished, bgTimerRinging, stoppedCleanly };
  })()`);
  const tImagesId = await run(`openAerologieApp('images', { newTab: true }).id`);
  const imgRes = await runInAero('images', `(async () => {
    const imgSurf = document.querySelector('.aerologie-surface[data-app-id="images"]');
    const imgSurfCS = imgSurf ? getComputedStyle(imgSurf) : null;
    const imgFullScreen = Boolean(imgSurfCS && imgSurfCS.paddingTop === '0px');
    const imgFormatCount = imgSurf?.querySelectorAll('[data-img-format]').length || 0;
    const hasImgDockLens = Boolean(imgSurf?.querySelector('.aero-img-dock .lentille'));
    imgSurf?.querySelector('.aero-img-dock__tab[data-img-tool="adjust"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const adjPane = imgSurf?.querySelector('[data-img-pane="adjust"]');
    const imgDockOk = Boolean(hasImgDockLens && adjPane && !adjPane.classList.contains('hidden'));
    const b64Png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const rawBin = atob(b64Png);
    const bytes = new Uint8Array(rawBin.length);
    for (let i = 0; i < rawBin.length; i++) bytes[i] = rawBin.charCodeAt(i);
    const testFile = new File([bytes], 'test.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(testFile);
    const fInp = imgSurf?.querySelector('input[type="file"]');
    if (fInp) { fInp.files = dt.files; fInp.dispatchEvent(new Event('change')); }
    await new Promise(r => setTimeout(r, 180));
    const imgVp = imgSurf?.querySelector('.aero-img-viewport');
    const imgCanvas = imgSurf?.querySelector('.aero-img-canvas');
    const imgExportBtn = imgSurf?.querySelector('.aero-img-export-btn');
    const imgImportedOk = Boolean(imgVp && !imgVp.classList.contains('hidden') && imgCanvas && imgCanvas.width === 1 && imgCanvas.height === 1 && imgExportBtn && !imgExportBtn.disabled);
    const makePngFile = (w, h, color, name) => new Promise(resolve => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
      c.toBlob(b => resolve(new File([b], name, { type: 'image/png' })), 'image/png');
    });
    const sendFile = async file => {
      const d = new DataTransfer(); d.items.add(file); fInp.files = d.files; fInp.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 220));
    };
    await sendFile(await makePngFile(2048, 1536, '#3b82f6', 'large.png'));
    const imgFrame = imgSurf?.querySelector('.aero-img-frame');
    const vpRect = imgVp?.getBoundingClientRect();
    const frRect = imgFrame?.getBoundingClientRect();
    const imgFitOk = Boolean(vpRect && frRect && frRect.width > 0 && frRect.height > 0 && frRect.width <= vpRect.width && frRect.height <= vpRect.height);
    await sendFile(await makePngFile(20, 10, '#f07828', 'orange.png'));
    const readZoomPct = () => parseInt(imgSurf?.querySelector('.aero-img-zoom-val')?.textContent || '0', 10);
    const zBefore = readZoomPct();
    imgSurf?.querySelector('.aero-img-zoom-btn[aria-label="Zoomer"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const imgZoomOk = readZoomPct() > zBefore;
    imgSurf?.querySelector('.aero-img-dock__tab[data-img-tool="transform"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    imgSurf?.querySelector('[data-img-transform="rot-r"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const imgRotateOk = Boolean(imgCanvas && imgCanvas.width === 10 && imgCanvas.height === 20);
    imgSurf?.querySelector('.aero-img-dock__tab[data-img-tool="size"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    imgSurf?.querySelector('[data-img-scale="50"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const imgResizeOk = Boolean(imgCanvas && imgCanvas.width === 5 && imgCanvas.height === 10);
    imgSurf?.querySelector('.aero-img-dock__tab[data-img-tool="adjust"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    imgSurf?.querySelector('[data-img-preset="bw"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const px = imgCanvas?.getContext('2d')?.getImageData(2, 5, 1, 1)?.data || [0, 0, 0, 0];
    const imgFilterOk = px[3] > 200 && Math.abs(px[0] - px[1]) <= 2 && Math.abs(px[1] - px[2]) <= 2;
    imgSurf?.querySelector('.aero-img-dock__tab[data-img-tool="crop"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    imgSurf?.querySelector('[data-crop-ratio="1:1"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    imgSurf?.querySelector('.aero-img-chip-primary')?.click();
    await new Promise(r => setTimeout(r, 40));
    const imgCropOk = Boolean(imgCanvas && imgCanvas.width === imgCanvas.height && imgCanvas.width === 10);
    const zb = imgSurf?.querySelector('.aero-img-zoombar');
    const zbRect = zb?.getBoundingClientRect();
    const imgZoomBarOk = Boolean(zb && vpRect && zbRect && getComputedStyle(zb).position === 'absolute' && zbRect.left >= vpRect.left && zbRect.top >= vpRect.top && zbRect.right <= vpRect.right && zbRect.bottom <= vpRect.bottom);
    if (imgVp) {
      imgVp.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, button: 0, clientX: 200, clientY: 200, bubbles: true }));
      imgVp.dispatchEvent(new PointerEvent('pointermove', { pointerId: 77, button: 0, clientX: 5200, clientY: 5200, bubbles: true }));
      imgVp.dispatchEvent(new PointerEvent('pointerup', { pointerId: 77, button: 0, clientX: 5200, clientY: 5200, bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 40));
    const panFr = imgFrame?.getBoundingClientRect();
    const imgPanClampOk = Boolean(vpRect && panFr && panFr.left < vpRect.right - 10 && panFr.right > vpRect.left + 10 && panFr.top < vpRect.bottom - 10 && panFr.bottom > vpRect.top + 10);
    imgSurf?.querySelector('.aero-img-home-back')?.click();
    await new Promise(r => setTimeout(r, 60));
    const imgHomeEmpty = imgSurf?.querySelector('.aero-img-empty');
    const imgRecentsSec = imgSurf?.querySelector('.aero-img-recents');
    const imgDropzone = imgSurf?.querySelector('.aero-img-dropzone');
    const imgRecentCards = imgSurf?.querySelectorAll('.aero-img-recent-card') || [];
    const imgRecentThumb = imgSurf?.querySelector('.aero-img-recent-thumb');
    const imgHomeRecentsOk = Boolean(imgHomeEmpty && !imgHomeEmpty.classList.contains('hidden') && imgSurf?.querySelector('.aero-img-home-header') && imgRecentsSec && !imgRecentsSec.classList.contains('hidden') && imgRecentCards.length >= 1 && imgRecentThumb && imgRecentThumb.getAttribute('src')?.startsWith('data:image/') && imgDropzone && imgDropzone.classList.contains('is-compact'));
    return { imgFormatCount, imgFullScreen, imgDockOk, imgImportedOk, imgFitOk, imgZoomOk, imgRotateOk, imgResizeOk, imgFilterOk, imgCropOk, imgZoomBarOk, imgPanClampOk, imgHomeRecentsOk };
  })()`);
  const tMeteoId = await run(`openAerologieApp('meteo', { newTab: true }).id`);
  const meteoRes = await runInAero('meteo', `(async () => {
    await new Promise(r => setTimeout(r, 240));
    const meteoSurf = document.querySelector('.aerologie-surface[data-app-id="meteo"]');
    const meteoSurfCS = meteoSurf ? getComputedStyle(meteoSurf) : null;
    const meteoFullScreen = Boolean(meteoSurfCS && meteoSurfCS.paddingTop === '0px' && meteoSurfCS.paddingLeft === '0px');
    const meteoTemp = meteoSurf?.querySelector('.aero-meteo-temp')?.textContent || '';
    const meteoCity = meteoSurf?.querySelector('.aero-meteo-city')?.textContent || '';
    const meteoMood = meteoSurf?.querySelector('.aero-meteo')?.dataset?.mood || '';
    const locateBtn = meteoSurf?.querySelector('.aero-meteo-locate-btn');
    const refreshBtn = meteoSurf?.querySelector('.aero-meteo-refresh-btn');
    const meteoControlsOk = Boolean(locateBtn && refreshBtn && !(refreshBtn.textContent || '').trim());
    const globeCanvas = meteoSurf?.querySelector('.aero-meteo-globe-wrap canvas');
    const globeRect = globeCanvas ? globeCanvas.getBoundingClientRect() : null;
    const meteoHasGlobe = Boolean(globeCanvas && globeRect && globeRect.width >= 300 && globeRect.height >= 200);
    const validMoods = ['sun-day', 'sun-night', 'partly-day', 'partly-night', 'cloud', 'fog', 'rain', 'snow', 'storm', 'arid'];
    const meteoMoodValid = validMoods.includes(meteoMood);
    return { meteoTemp, meteoCity, meteoFullScreen, meteoControlsOk, meteoHasGlobe, meteoMoodValid };
  })()`);
  await run(`closeTab(${JSON.stringify(trioMeta.tChronoId)}); closeTab(${JSON.stringify(tImagesId)}); closeTab(${JSON.stringify(tMeteoId)});`);

  // Split View + Aérologie pane sync & anchor position regression test
  const splitAeroCheck = await run(`(async () => {
    const pinnedOld = createNewTab('https://example.org/old-pin', true, state.activeSpace, 'Old Pin');
    pinnedOld.sleeping = true;
    pinnedOld.lastAccessed = 1000;
    const recentWeb = createNewTab('https://example.org/recent-web', false, state.activeSpace, 'Recent Web');
    recentWeb.sleeping = false;
    recentWeb.lastAccessed = Date.now();
    const chronoTab = openAerologieApp('chrono', { newTab: true });
    selectTab(chronoTab.id, 'left');
    await new Promise(r => setTimeout(r, 120));

    // Verify findCandidateSplitTabId picks recent awake tab instead of old sleeping pinned tab
    const picked = findCandidateSplitTabId([chronoTab.id]);
    const pickedRecent = picked === recentWeb.id;

    // Split pinnedOld onto left while Chrono is active on right (Chrono stays anchor!)
    dropTabIntoSplit(pinnedOld.id, 'left', 'left');
    await new Promise(r => setTimeout(r, 120));

    const leftPanel = document.getElementById('left-panel');
    const rightPanel = document.getElementById('right-panel');
    const leftHasActiveAero = Boolean(leftPanel?.querySelector('.aerologie-webview.active-tab'));
    const rightHasChronoAero = Boolean(rightPanel?.querySelector('.aerologie-webview.active-tab[data-app-id="chrono"]'));
    const pillInTodayList = Boolean(document.querySelector('#today-tabs-list .split-tab-item'));
    const pillInPinnedList = Boolean(document.querySelector('#pinned-tabs-list .split-tab-item'));

    setSplitVisible(false);
    closeTab(chronoTab.id);
    closeTab(recentWeb.id);
    closeTab(pinnedOld.id);
    return { pickedRecent, leftHasActiveAero, rightHasChronoAero, pillInTodayList, pillInPinnedList };
  })()`);
  assert.deepEqual(splitAeroCheck, {
    pickedRecent: true,
    leftHasActiveAero: false,
    rightHasChronoAero: true,
    pillInTodayList: true,
    pillInPinnedList: false
  });
  const aeroTrioCheck = { chronoUrl: trioMeta.chronoUrl, imagesUrl: trioMeta.imagesUrl, meteoUrl: trioMeta.meteoUrl, ...chronoRes, ...imgRes, ...meteoRes };
  assert.deepEqual(aeroTrioCheck, {
    chronoUrl: 'aero:chrono',
    imagesUrl: 'aero:images',
    meteoUrl: 'aero:meteo',
    chronoOk: true,
    chronoFullScreen: true,
    chronoDockOk: true,
    lapCount: 1,
    testSoundOk: true,
    bgTimerFinished: true,
    bgTimerRinging: true,
    stoppedCleanly: true,
    imgFormatCount: 4,
    imgFullScreen: true,
    imgDockOk: true,
    imgImportedOk: true,
    imgFitOk: true,
    imgZoomOk: true,
    imgRotateOk: true,
    imgResizeOk: true,
    imgFilterOk: true,
    imgCropOk: true,
    imgZoomBarOk: true,
    imgPanClampOk: true,
    imgHomeRecentsOk: true,
    meteoTemp: '12°',
    meteoCity: 'Paris',
    meteoFullScreen: true,
    meteoControlsOk: true,
    meteoHasGlobe: true,
    meteoMoodValid: true
  });

  assert.deepEqual(errors,[]);
  console.log('Smoke tests passed');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
