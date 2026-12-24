const {app, BrowserWindow, ipcMain, session} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'aero-test-'));
app.setPath('userData', profile);
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
app.whenReady().then(async () => {
  session.defaultSession.webRequest.onBeforeRequest({urls: ['http://*/*','https://*/*']}, (_, done) => done({cancel:true}));
  const win = new BrowserWindow({show:false, width:1200,height:700,frame:false,webPreferences:{
    partition:'persist:aero-interface', sandbox:true, backgroundThrottling:false, webviewTag:true, preload:path.join(root, 'preload.js')
  }});
  const wc = win.webContents;
  require('../page-events')(wc);
  win.setOpacity(0.05);
  win.showInactive();
  const errors = [];
  wc.on('console-message', event => {if(event.level === 'error') errors.push(event.message)});
  const tabs = ['A','B','C'].map((id,i)=>({id,title:id,space:0,favorite:i===0,pinned:i===1,url:'about:blank'}));
  ipcMain.handle('load-tabs',()=>tabs);
  for(const name of ['load-history','load-spaces','load-folders','load-boosts','load-notes','load-downloads','list-extensions']) ipcMain.handle(name,()=>[]);
  ipcMain.handle('ask-ai',()=>({offline:true}));
  ipcMain.handle('get-update-info',()=>({appVersion:'1.0.0',electronVersion:'45.8.2',chromeVersion:'156.0.8078.159',isPackaged:false,status:'up-to-date',availableVersion:null,latestElectron:'45.8.2',progress:0,message:''}));
  ipcMain.handle('check-for-updates',()=>({appVersion:'1.0.0',electronVersion:'45.8.2',chromeVersion:'156.0.8078.159',isPackaged:false,status:'available',availableVersion:null,latestElectron:'45.9.0',progress:0,message:''}));
  ipcMain.handle('load-settings',()=>({sidebarWidth:400}));
  ipcMain.handle('get-initial-stats',()=>({blockedCount:0}));
  await win.loadFile(path.join(root,'index.html'));
  const run = script => wc.executeJavaScript(script);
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
  assert.equal(await run("!!buildTabIconGhost('A').querySelector('img, svg') && buildTabIconGhost('A').textContent === ''"), true);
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
  assert.ok(mainSrc.includes('width: 2px;') && mainSrc.includes("thumb.style.boxShadow = 'none'"));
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

    // Split mode button opens popup with 5 options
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
    splitChoices: 5,
    shieldStrict: true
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
    for (const el of document.querySelectorAll('[title], [aria-label]')) {
      for (const attr of ['title', 'aria-label']) {
        const val = el.getAttribute(attr);
        if (val && rx.test(val)) hits.push(attr + ':' + val);
      }
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent && ['SCRIPT', 'STYLE'].includes(parent.tagName)) continue;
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
  // Verify allowpopups on webview & Dia-style Peek sheet controls + expand to tab
  const peekUiCheck = await run(`(() => {
    const activeWv = getActiveWebview();
    const hasAllowPopups = Boolean(activeWv && activeWv.hasAttribute('allowpopups'));
    const countBefore = state.tabs.length;
    openPeek('about:blank');
    const peekWv = document.getElementById('peek-webview');
    const peekOpen = document.getElementById('peek-overlay').classList.contains('show');
    const peekAllowPopups = Boolean(peekWv && peekWv.hasAttribute('allowpopups'));
    const controlsPresent = ['peek-back-btn', 'peek-forward-btn', 'peek-reload-btn', 'peek-split-btn', 'peek-expand-btn', 'peek-close-btn']
      .every(id => Boolean(document.getElementById(id)));
    document.getElementById('peek-expand-btn').click();
    const closedAfterExpand = !document.getElementById('peek-overlay').classList.contains('show');
    const tabCreated = state.tabs.length === countBefore + 1;
    return { hasAllowPopups, peekOpen, peekAllowPopups, controlsPresent, closedAfterExpand, tabCreated };
  })()`);
  assert.deepEqual(peekUiCheck, {
    hasAllowPopups: true,
    peekOpen: true,
    peekAllowPopups: true,
    controlsPresent: true,
    closedAfterExpand: true,
    tabCreated: true
  });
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
  assert.equal(await run("formatUrl('https://example.org/a?b=c#d')"),'https://example.org/a?b=c#d');
  const guest = require('electron').webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
  assert.equal(guest.session, session.defaultSession);
  assert.notEqual(wc.session,guest.session);
  guest.sendInputEvent({type:'keyDown',keyCode:'T',modifiers:['control']});
  await wait(150);
  assert.equal(await run("document.querySelector('#command-bar-overlay').classList.contains('show')"),true);
  assert.deepEqual(errors,[]);
  console.log('Smoke tests passed');
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
