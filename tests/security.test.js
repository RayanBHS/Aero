const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {guard, clean, shellURL, safeFilename} = require('../security');

test('IPC réservé au document principal et aux identifiants de téléchargement', () => {
  const host = {mainFrame:{url:shellURL},isDestroyed:()=>false};
  const ipc = new EventEmitter();
  const messages = [];
  guard(ipc,()=>host).on('open-download',(_,id)=>messages.push(id));
  const event = {sender:host,senderFrame:host.mainFrame};
  ipc.emit('open-download',event,'dl_123');
  ipc.emit('open-download',event,'C:/Downloads/test.txt');
  ipc.emit('open-download',{...event,sender:{}},'dl_123');
  ipc.emit('open-download',{...event,senderFrame:{url:shellURL}},'dl_123');
  host.mainFrame.url = 'https://example.org/';
  ipc.emit('open-download',event,'dl_123');
  assert.deepEqual(messages,['dl_123']);
});

test('Les réglages, adresses et noms restaurés sont filtrés', () => {
  assert.deepEqual(clean('settings',{sidebarWidth:260,searchEngine:'incorrect',unexpected:1}),{sidebarWidth:260});
  assert.deepEqual(clean('settings',{sidebarAlignment:'top'}),{sidebarAlignment:'top'});
  assert.deepEqual(clean('settings',{archiveTimeHours:0}),{archiveTimeHours:0});
  assert.deepEqual(clean('settings',{archiveTimeHours:8760}),{});
  assert.deepEqual(clean('settings',{suspendTimeMinutes:15,liveTabLimit:25,archiveTimeHours:1}),{suspendTimeMinutes:15,liveTabLimit:25,archiveTimeHours:1});
  assert.deepEqual(clean('settings',{suspendTimeMinutes:999,liveTabLimit:13}),{});
  assert.deepEqual(clean('settings',{autoUpdateEnabled:false,updateRepo:'belho/aero-browser'}),{autoUpdateEnabled:false,updateRepo:'belho/aero-browser'});
  assert.deepEqual(clean('settings',{updateRepo:'https://evil.org/a/b'}),{});
  const tab = {space:0,id:'tab_1',title:'Test',url:'https://example.org/',favicon:'file:///icon.png'};
  assert.equal(clean('tabs',[tab])[0].favicon,null);
  assert.equal(clean('tabs',[{...tab,url:'about:blank'}])[0].url,'about:blank');
  assert.equal(clean('tabs',[{...tab,url:'file:///C:/docs/local.html'}])[0].url,'file:///C:/docs/local.html');
  assert.equal(clean('tabs',[{...tab,url:'file://evil.example/share/local.html'}]),null);
  assert.equal(clean('tabs',[{...tab,url:shellURL}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',icon:'⚡'}])[0].icon,'⚡');
  const fullSpace = clean('spaces',[{name:'Dev',color:'#f59e0b',bgColor:'#1f2f3f',icon:'🧑‍💻'}])[0];
  assert.equal(fullSpace.bgColor,'#1f2f3f');
  assert.equal(fullSpace.icon,'🧑‍💻');
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',bgColor:'not-a-color'}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',profile:'persist:aero-profile-work'}])[0].profile,'persist:aero-profile-work');
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',profile:'persist:aero-interface'}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',icon:'\n'}]),null);
  assert.equal(clean('tabs',[tab,{...tab,id:'priv_1',private:true}]).length,1);
  const pngFav = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const svgFav = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiI+PC9zdmc+';
  assert.equal(clean('tabs',[{...tab,favicon:pngFav}])[0].favicon,pngFav);
  assert.equal(clean('tabs',[{...tab,favicon:svgFav}])[0].favicon,svgFav);
  assert.equal(clean('tabs',[{...tab,favicon:'data:text/html,<script>alert(1)</script>'}])[0].favicon,null);
  assert.equal(clean('tabs',[{...tab,favicon:'javascript:alert(1)'}])[0].favicon,null);
  assert.equal(clean('folders',[{id:'fld_1',name:'Docs',space:0,collapsed:true}])[0].name,'Docs');
  assert.equal(clean('boosts',[{host:'Example.ORG',css:'body{color:red}',invert:true,zaps:['.ad']}])[0].host,'example.org');
  assert.equal(clean('notes',[{id:'nte_1',kind:'note',title:'Idées',content:'Test'}])[0].title,'Idées');
  assert.equal(safeFilename('folder/report.pdf'),'report.pdf');
  assert.equal(safeFilename('NUL.txt'),'telechargement');
});

test('Les vues intégrées restent isolées et les fenêtres natives sont refusées', () => {
  const host = new EventEmitter();
  host.setWindowOpenHandler = fn => { host.open = fn; };
  require('../page-events')(host);
  assert.equal(host.open().action,'deny');
  let denied = false;
  const event = {preventDefault:()=>{denied=true;}};
  const prefs = {preload:'old'};
  host.emit('will-attach-webview',event,prefs,{src:'https://example.org/'});
  assert.equal(denied,false);
  assert.equal(prefs.preload,undefined);
  assert.equal(prefs.nodeIntegration,false);
  assert.equal(prefs.sandbox,true);
  assert.equal(prefs.webSecurity,true);
  for (const params of [{src:'file://evil.example/share/test.html'},{src:shellURL},{src:'https://example.org/',partition:'other'},{src:'https://example.org/',partition:'persist:aero-interface'},{src:'https://example.org/',preload:'custom'}]) {
    denied=false;
    host.emit('will-attach-webview',event,{},params);
    assert.ok(denied);
  }
  denied = false;
  const localPrefs = {preload:'old'};
  host.emit('will-attach-webview',event,localPrefs,{src:'file:///C:/docs/local.html'});
  assert.equal(denied,false);
  assert.equal(localPrefs.preload,undefined);
  assert.equal(localPrefs.nodeIntegration,false);
  assert.equal(localPrefs.sandbox,true);
  assert.equal(localPrefs.webSecurity,true);
  for (const partition of ['persist:aero-profile-work','aero-private-session']) {
    denied=false;
    host.emit('will-attach-webview',event,{},{src:'https://example.org/',partition});
    assert.equal(denied,false);
  }

  // Embedded Aérologie webviews: strict allowlist + forced main-process preload
  const { pathToFileURL } = require('node:url');
  const pwaBase = pathToFileURL(require('node:path').join(__dirname, '..', 'src', 'pwa.html')).href;
  const pageEvents = require('../page-events');
  const embPrefs = {};
  denied = false;
  host.emit('will-attach-webview', event, embPrefs, {
    src: `${pwaBase}?app=meteo&embedded=1&theme=dark`,
    partition: 'persist:aero-interface'
  });
  assert.equal(denied, false);
  assert.equal(embPrefs.preload, pageEvents.PWA_PRELOAD_PATH);
  assert.equal(embPrefs.sandbox, true);
  assert.equal(embPrefs.nodeIntegration, false);
  assert.equal(embPrefs.webSecurity, true);
  assert.equal(embPrefs.webviewTag, false);

  // Spoofed/invalid embedded Aérologie URLs must be denied
  for (const bad of [
    { src: `${pwaBase}?app=evil&embedded=1`, partition: 'persist:aero-interface' },
    { src: `${pwaBase}?app=meteo`, partition: 'persist:aero-interface' },
    { src: `${pwaBase}?app=meteo&embedded=1`, partition: 'persist:aero-profile-work' },
    { src: `${pwaBase}?app=meteo&embedded=1`, partition: 'persist:aero-interface', preload: 'custom.js' }
  ]) {
    denied = false;
    host.emit('will-attach-webview', event, {}, bad);
    assert.equal(denied, true);
  }
});

test('Permissions par origine HTTPS, refus par défaut et révocation', async () => {
  const session = {
    setPermissionRequestHandler(fn){this.request=fn;},
    setPermissionCheckHandler(fn){this.check=fn;},
    setDevicePermissionHandler(fn){this.device=fn;},
    setDisplayMediaRequestHandler(fn){this.display=fn;}
  };
  const page = {isDestroyed:()=>false,getURL:()=> 'https://example.org/page'};
  const httpPage = {isDestroyed:()=>false,getURL:()=> 'http://example.org/page'};
  const persisted = new Set();
  const store = { has: k => persisted.has(k), add: k => persisted.add(k), clear: () => persisted.clear() };
  let prompts=0;
  let nextDecision = true;
  const reset = require('../permissions')(session,p=>p===page||p===httpPage,async()=>{prompts++;return nextDecision;},store);
  const details = {isMainFrame:true,requestingUrl:page.getURL()};
  const request = (permission,opts=details,target=page)=>new Promise(resolve=>session.request(target,permission,resolve,opts));

  // Everyday UX permissions auto-allow on HTTPS without prompting (and fullscreen works in HTTPS iframes)
  assert.equal(await request('fullscreen'),true);
  assert.equal(await request('fullscreen',{isMainFrame:false,requestingUrl:'https://www.youtube.com/embed/abc'}),true);
  assert.equal(await request('clipboard-sanitized-write'),true);
  assert.equal(await request('pointerLock'),true);
  assert.equal(prompts,0);

  // Denied on non-HTTPS or unknown permissions
  assert.equal(await request('fullscreen',{isMainFrame:true,requestingUrl:'http://example.org/page'},httpPage),false);
  assert.equal(await request('openExternal'),false);

  // Sensitive permissions strictly prompt, reject cross-origin/subframe, and support 'always' persistence
  assert.equal(await request('media',{...details,isMainFrame:false}),false);
  assert.equal(await request('media',{...details,requestingUrl:'https://example.net'}),false);
  assert.equal(await request('media'),true);
  assert.equal(session.check(page,'media',page.getURL(),details),true);
  assert.equal(await request('media'),true);
  assert.equal(prompts,1);

  nextDecision = 'always';
  assert.equal(await request('notifications'),true);
  assert.equal(persisted.has('https://example.org notifications'),true);
  reset();
  assert.equal(session.check(page,'media',page.getURL(),details),false);
  assert.equal(persisted.size,0);
  assert.equal(session.device(),false);

  // IPC validation for permission-response
  const host = {mainFrame:{url:shellURL},isDestroyed:()=>false};
  const ipc = new EventEmitter();
  const responses = [];
  guard(ipc,()=>host).on('permission-response',(_,data)=>responses.push(data));
  const ev = {sender:host,senderFrame:host.mainFrame};
  ipc.emit('permission-response',ev,{reqId:'perm_abc1',decision:'always'});
  ipc.emit('permission-response',ev,{reqId:'perm_abc2',decision:'session'});
  ipc.emit('permission-response',ev,{reqId:'perm_abc3',decision:'deny'});
  ipc.emit('permission-response',ev,{reqId:'perm_abc4',decision:'invalid'});
  ipc.emit('permission-response',ev,{reqId:'bad/id',decision:'always'});
  assert.equal(responses.length,3);
});

test('Les téléchargements, médias et captures empêchent la mise en veille', async () => {
  const activity = require('../tab-activity');
  const page = Object.assign(new EventEmitter(), {
    isDestroyed:()=>false, isLoading:()=>false, isCurrentlyAudible:()=>false,
    isBeingCaptured:()=>false, isDevToolsOpened:()=>false,
    executeJavaScriptInIsolatedWorld:async()=>false
  });
  activity.track(page);
  page.emit('dom-ready');
  await Promise.resolve();
  assert.equal(await activity.canSleep(page),true);
  page.emit('media-started-playing');
  assert.equal(await activity.canSleep(page),false);
  page.emit('media-paused');
  const item = new EventEmitter();
  activity.download(page,item);
  assert.equal(await activity.canSleep(page),false);
  item.emit('done');
  assert.equal(await activity.canSleep(page),true);
  page.isBeingCaptured = ()=>true;
  assert.equal(await activity.canSleep(page),false);
  page.isBeingCaptured = ()=>false;
  activity.mediaAccess(page);
  assert.equal(await activity.canSleep(page),false);
});

test('Le gestionnaire de mots de passe valide strictement ses IPC', () => {
  const host = {mainFrame:{url:shellURL},isDestroyed:()=>false};
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const saved = [];
  const deleted = [];
  const filled = [];
  const g = guard(ipc,()=>host);
  g.handle('save-password',(_,data)=>{ saved.push(data); return { ok: true }; });
  g.handle('delete-password',(_,data)=>{ deleted.push(data); return { ok: true }; });
  g.handle('fill-guest-password',(_,data)=>{ filled.push(data); return { ok: true }; });
  const event = {sender:host,senderFrame:host.mainFrame};

  ipc.emit('save-password',event,{host:'example.org',username:'alice',password:'S3cr3t!'});
  ipc.emit('save-password',event,{host:'bad host/path',username:'alice',password:'S3cr3t!'});
  ipc.emit('save-password',event,{host:'example.org',username:'alice',password:''});
  ipc.emit('delete-password',event,'pwd_123');
  ipc.emit('delete-password',event,'../evil');
  ipc.emit('fill-guest-password',event,{guestId:42,id:'pwd_123'});
  ipc.emit('fill-guest-password',event,{guestId:'42',id:'pwd_123'});

  assert.equal(saved.length, 1);
  assert.deepEqual(deleted, ['pwd_123']);
  assert.deepEqual(filled, [{guestId:42,id:'pwd_123'}]);
});

test('Le mode développeur F12 valide strictement ses IPC', () => {
  const host = {mainFrame:{url:shellURL},isDestroyed:()=>false};
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const attached = [];
  const detached = [];
  const resized = [];
  const g = guard(ipc,()=>host);
  g.handle('attach-devtools',(_,data)=>{ attached.push(data); return { ok: true }; });
  g.handle('detach-devtools',(_,data)=>{ detached.push(data); return { ok: true }; });
  g.on('update-devtools-bounds',(_,data)=>{ resized.push(data); });
  const event = {sender:host,senderFrame:host.mainFrame};

  ipc.emit('attach-devtools',event,{pageId:10,dark:true,bounds:{x:400,y:80,width:430,height:600},inspectX:120,inspectY:45});
  ipc.emit('attach-devtools',event,{pageId:'10',dark:true,bounds:{x:400,y:80,width:430,height:600}});
  ipc.emit('attach-devtools',event,{pageId:10,dark:'yes',bounds:{x:400,y:80,width:430,height:600}});
  ipc.emit('attach-devtools',event,{pageId:10,dark:true,bounds:{x:-10,y:80,width:430,height:600}});
  ipc.emit('update-devtools-bounds',event,{x:400,y:80,width:430,height:600,visible:false});
  ipc.emit('update-devtools-bounds',event,{x:400,y:80,width:'bad',height:600});
  ipc.emit('detach-devtools',event,10);
  ipc.emit('detach-devtools',event,undefined);
  ipc.emit('detach-devtools',event,'10');

  assert.equal(attached.length, 1);
  assert.equal(resized.length, 1);
  assert.deepEqual(detached, [10, undefined]);
});

test('Les contrôles multimédia et PiP valident strictement leurs IPC', () => {
  const host = {mainFrame:{url:shellURL},isDestroyed:()=>false};
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const states = [];
  const controls = [];
  const pipToggles = [];
  const pipMetas = [];
  const g = guard(ipc,()=>host);
  g.handle('get-media-state',(_,id)=>{ states.push(id); return null; });
  g.handle('media-control',(_,data)=>{ controls.push(data); return { ok: true }; });
  g.handle('toggle-pip',(_,data)=>{ pipToggles.push(data); return true; });
  g.on('sync-pip-meta',(_,data)=>{ pipMetas.push(data); });
  const event = {sender:host,senderFrame:host.mainFrame};

  ipc.emit('get-media-state',event,15);
  ipc.emit('get-media-state',event,'15');
  ipc.emit('media-control',event,{id:15,action:'toggle-play'});
  ipc.emit('media-control',event,{id:15,action:'seek',value:0.42});
  ipc.emit('media-control',event,{id:15,action:'seek',value:1.5});
  ipc.emit('media-control',event,{id:15,action:'delete-all'});
  ipc.emit('media-control',event,{id:'15',action:'prev'});
  ipc.emit('toggle-pip',event,{id:15,enable:true,title:'Demo',playing:true,muted:false});
  ipc.emit('toggle-pip',event,{id:15,enable:false});
  ipc.emit('toggle-pip',event,{id:15,enable:'yes'});
  ipc.emit('toggle-pip',event,{id:15,enable:true,title:'x'.repeat(250)});
  ipc.emit('sync-pip-meta',event,{title:'Demo',playing:false,muted:true});
  ipc.emit('sync-pip-meta',event,{title:'x'.repeat(250),playing:true,muted:false});
  ipc.emit('sync-pip-meta',event,{title:'Bad',playing:'true',muted:false});

  assert.deepEqual(states, [15]);
  assert.deepEqual(controls, [{id:15,action:'toggle-play'},{id:15,action:'seek',value:0.42}]);
  assert.deepEqual(pipToggles, [{id:15,enable:true,title:'Demo',playing:true,muted:false},{id:15,enable:false}]);
  assert.deepEqual(pipMetas, [{title:'Demo',playing:false,muted:true}]);
});

test('Les fichiers locaux sont isolés des sites distants et du shell Aero', () => {
  const host = new EventEmitter();
  host.isDestroyed = () => false;
  host.mainFrame = { url: shellURL };
  host.sent = [];
  host.send = (ch, ...args) => host.sent.push({ ch, args });
  host.setWindowOpenHandler = fn => { host.open = fn; };
  require('../page-events')(host);

  const page = new EventEmitter();
  page.id = 42;
  page.isDestroyed = () => false;
  page.getURL = () => 'https://example.org/';
  page.setWindowOpenHandler = fn => { page.open = fn; };
  host.emit('did-attach-webview', {}, page);

  // Remote HTTPS page CANNOT navigate, redirect, or window.open to file://
  const navEv = (url) => {
    const ev = { url, isMainFrame: true, prevented: false, preventDefault() { this.prevented = true; } };
    page.emit('will-navigate', ev);
    return ev.prevented;
  };
  const redirEv = (url) => {
    const ev = { url, isMainFrame: true, prevented: false, preventDefault() { this.prevented = true; } };
    page.emit('will-redirect', ev);
    return ev.prevented;
  };
  assert.equal(navEv('file:///C:/docs/a.html'), true);
  assert.equal(redirEv('file:///C:/docs/a.html'), true);
  assert.equal(page.open({ url: 'file:///C:/docs/a.html', features: '' }).action, 'deny');
  assert.equal(host.sent.length, 0);

  // Explicit IPC-authorized navigation from HTTPS -> local file works once
  page._aeroAllowedFileUrl = 'file:///C:/docs/a.html';
  assert.equal(navEv('file:///C:/docs/a.html'), false);
  assert.equal(navEv('file:///C:/docs/a.html'), true);

  // Local file page CAN navigate and open sibling local files, but NOT UNC or shellURL
  page.getURL = () => 'file:///C:/docs/a.html';
  assert.equal(navEv('file:///C:/docs/b.html'), false);
  assert.equal(navEv('file://evil.example/share/b.html'), true);
  assert.equal(navEv(shellURL), true);
  assert.equal(page.open({ url: 'file:///C:/docs/b.html', features: '' }).action, 'deny');
  assert.equal(host.sent.length, 1);
  assert.equal(host.sent[0].args[0], 'file:///C:/docs/b.html');

  // IPC guard strictly validates navigate-guest-local
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const navs = [];
  guard(ipc, () => host).handle('navigate-guest-local', (_, data) => navs.push(data));
  const event = { sender: host, senderFrame: host.mainFrame };
  ipc.emit('navigate-guest-local', event, { id: 1, url: 'file:///C:/docs/a.html' });
  ipc.emit('navigate-guest-local', event, { id: 1, url: 'file://evil.example/share/a.html' });
  ipc.emit('navigate-guest-local', event, { id: 1, url: shellURL });
  ipc.emit('navigate-guest-local', event, { id: '1', url: 'file:///C:/docs/a.html' });
  assert.deepEqual(navs, [{ id: 1, url: 'file:///C:/docs/a.html' }]);
});

test('Windows Hello valide les réglages, garde les IPC et vérifie la disponibilité locale', async () => {
  const winHello = require('../win-hello');
  assert.equal(winHello.sanitizeReason('  Déverrouiller\n\x00Aero  '), 'Déverrouiller Aero');
  assert.ok(winHello.sanitizeReason('').length > 0);
  const avail = await winHello.checkWindowsHelloAvailability();
  assert.equal(typeof avail.available, 'boolean');
  assert.equal(typeof avail.status, 'string');
  if (process.platform === 'win32') {
    const validStatuses = new Set([
      'Available',
      'DeviceNotPresent',
      'NotConfiguredForUser',
      'DisabledByPolicy',
      'DeviceBusy',
      'Unavailable'
    ]);
    assert.ok(validStatuses.has(avail.status), `Statut Windows Hello inattendu : ${avail.status}`);
    assert.equal(avail.available, avail.status === 'Available');
  }

  assert.deepEqual(clean('settings', { passwordWinHelloEnabled: true, passwordWinHelloAutofill: true }), {
    passwordWinHelloEnabled: true,
    passwordWinHelloAutofill: true
  });
  assert.deepEqual(clean('settings', { passwordWinHelloEnabled: 'yes', passwordWinHelloAutofill: 1 }), {});

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const calls = [];
  g.handle('get-win-hello-status', () => { calls.push('status'); });
  g.handle('lock-password-vault', () => { calls.push('lock'); });
  g.handle('unlock-password-vault', (_, reason) => { calls.push(['unlock', reason]); });
  g.handle('reveal-password', (_, data) => { calls.push(['reveal', data]); });
  const event = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('get-win-hello-status', event, undefined);
  ipc.emit('get-win-hello-status', event, { bad: true });
  ipc.emit('lock-password-vault', event, undefined);
  ipc.emit('lock-password-vault', event, 'extra');
  ipc.emit('unlock-password-vault', event, 'Ouvrir le coffre');
  ipc.emit('unlock-password-vault', event, 'x'.repeat(200));
  ipc.emit('reveal-password', event, { id: 'pwd_abc123', reason: 'Voir' });
  ipc.emit('reveal-password', event, { id: 'bad id!', reason: 'Voir' });
  ipc.emit('reveal-password', event, { id: 'pwd_abc123', reason: 'x'.repeat(200) });

  assert.deepEqual(calls, [
    'status',
    'lock',
    ['unlock', 'Ouvrir le coffre'],
    ['reveal', { id: 'pwd_abc123', reason: 'Voir' }]
  ]);
});

test('Les identifiants déjà enregistrés ne déclenchent ni brouillon ni prompt de mise à jour', async () => {
  const host = new EventEmitter();
  host.isDestroyed = () => false;
  host.mainFrame = { url: shellURL };
  host.sent = [];
  host.send = (ch, payload) => host.sent.push({ ch, payload });
  host.setWindowOpenHandler = () => {};

  const saved = new Set(['example.org\0alice@example.org\0SavedSecret!1']);
  const isPasswordAlreadySaved = ({ host: h, username, password }) =>
    saved.has(`${h}\0${username}\0${password}`);
  require('../page-events')(host, new Set(), { isPasswordAlreadySaved });

  let probeResult = null;
  const page = new EventEmitter();
  page.id = 77;
  page.isDestroyed = () => false;
  page.getURL = () => 'https://example.org/login';
  page.setWindowOpenHandler = () => {};
  page.mainFrame = { framesInSubtree: [] };
  page.executeJavaScriptInIsolatedWorld = async () => probeResult;
  host.emit('did-attach-webview', {}, page);

  // 1) Autofilled / unchanged saved password -> hasDraft: false and NO password-form-submitted
  probeResult = {
    hasVisiblePw: true,
    hasLoginEmail: true,
    hasFilledPw: true,
    username: 'alice@example.org',
    password: 'SavedSecret!1',
    submitted: false,
    submitAttemptedAt: 0,
    focusSeq: 0,
    focusedField: ''
  };
  page.emit('dom-ready');
  await new Promise(r => setTimeout(r, 140));
  assert.equal(host.sent.some(m => m.ch === 'password-draft-state' && m.payload.hasDraft === true), false);
  assert.equal(host.sent.some(m => m.ch === 'password-form-submitted'), false);

  // 2) Modified password -> tracked as draft and emitted on submit
  probeResult = { ...probeResult, password: 'NewSecret!2', submitted: false };
  page.emit('dom-ready');
  await new Promise(r => setTimeout(r, 140));
  assert.equal(host.sent.some(m => m.ch === 'password-draft-state' && m.payload.hasDraft === true && m.payload.password === 'NewSecret!2'), true);

  probeResult = { ...probeResult, hasVisiblePw: false, hasFilledPw: false, password: '', submitted: true, submitAttemptedAt: Date.now() };
  page.emit('dom-ready');
  await new Promise(r => setTimeout(r, 140));
  const submitted = host.sent.filter(m => m.ch === 'password-form-submitted');
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].payload.password, 'NewSecret!2');
  page.emit('destroyed');
});

test('resolve-site-favicon valide son IPC et conserve le favicon après réécriture SPA', async () => {
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const resolved = [];
  const g = guard(ipc, () => host);
  g.handle('resolve-site-favicon', (_, url) => { resolved.push(url); return null; });
  const event = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('resolve-site-favicon', event, 'https://mail.google.com/mail/u/0/');
  ipc.emit('resolve-site-favicon', event, 'file:///C:/secret.html');
  ipc.emit('resolve-site-favicon', event, 'javascript:alert(1)');
  assert.deepEqual(resolved, ['https://mail.google.com/mail/u/0/']);

  // SPA URL rewrite on same origin must NOT drop resolved guest-favicon
  const winHost = new EventEmitter();
  winHost.isDestroyed = () => false;
  winHost.mainFrame = { url: shellURL };
  winHost.sent = [];
  winHost.send = (ch, payload) => winHost.sent.push({ ch, payload });
  winHost.setWindowOpenHandler = () => {};
  require('../page-events')(winHost);

  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  let curUrl = 'https://mail.google.com/mail/';
  const page = new EventEmitter();
  page.id = 88;
  page.isDestroyed = () => false;
  page.getURL = () => curUrl;
  page.setWindowOpenHandler = () => {};
  page.executeJavaScriptInIsolatedWorld = async () => [];
  page.session = {
    isPersistent: () => false,
    fetch: async () => {
      // Simulate Gmail rewriting URL hash mid-fetch on the same origin
      curUrl = 'https://mail.google.com/mail/u/0/#inbox';
      return {
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => tinyPng
      };
    }
  };
  winHost.emit('did-attach-webview', {}, page);
  page.emit('page-favicon-updated', {}, ['https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico']);
  await new Promise(r => setTimeout(r, 140));
  const favMsgs = winHost.sent.filter(m => m.ch === 'guest-favicon');
  assert.equal(favMsgs.length, 1);
  assert.ok(favMsgs[0].payload.favicon.startsWith('data:image/png;base64,'));
  page.emit('destroyed');
});

test('security.clean(history) conserve un favicon valide et supprime une URL dangereuse', () => {
  const dataPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const cleaned = clean('history', [
    { title: 'YouTube', url: 'https://www.youtube.com/', timestamp: 1700000000000, favicon: dataPng },
    { title: 'Site', url: 'https://example.org/', timestamp: 1700000000001, favicon: 'https://example.org/favicon.ico' },
    { title: 'Evil', url: 'https://evil.example/', timestamp: 1700000000002, favicon: 'javascript:alert(1)' }
  ], true);
  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[0].favicon, dataPng);
  assert.equal(cleaned[1].favicon, 'https://example.org/favicon.ico');
  assert.equal('favicon' in cleaned[2], false);
});

test('ai-service résout les fournisseurs, masque les clés, gère OpenAI/Anthropic et les erreurs HTTP', async () => {
  const aiService = require('../ai-service');
  assert.equal(aiService.maskApiKey(''), '');
  assert.equal(aiService.maskApiKey('abcd1234'), '••••34');
  assert.equal(aiService.maskApiKey('sk-1234567890abcd'), 'sk-1••••abcd');

  const gemUnconf = aiService.resolveConfig({ provider: 'gemini', apiKey: '' });
  assert.equal(gemUnconf.configured, false);
  const gemConf = aiService.resolveConfig({ provider: 'gemini', apiKey: 'AIzaTestKey12345' });
  assert.equal(gemConf.configured, true);
  assert.equal(gemConf.model, 'gemini-2.5-flash');

  const ollamaConf = aiService.resolveConfig({ provider: 'ollama', apiKey: '' });
  assert.equal(ollamaConf.configured, true);
  assert.equal(ollamaConf.endpoint, 'http://localhost:11434/v1/chat/completions');

  const orUnconf = aiService.resolveConfig({ provider: 'openrouter', apiKey: '' });
  assert.equal(orUnconf.configured, false);
  const orConf = aiService.resolveConfig({ provider: 'openrouter', apiKey: 'sk-or-v1-test123456' });
  assert.equal(orConf.configured, true);
  assert.equal(orConf.endpoint, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(orConf.model, 'openrouter/auto');
  const orReq = aiService.buildRequest(orConf, { system: 'Sys', messages: [{ role: 'user', content: 'Hi' }] });
  assert.equal(orReq.headers['HTTP-Referer'], 'https://github.com/RayanBHS/Aero');
  assert.equal(orReq.headers['X-Title'], 'Aero Browser');

  const lmsConf = aiService.resolveConfig({ provider: 'lmstudio', apiKey: '' });
  assert.equal(lmsConf.configured, true);
  assert.equal(lmsConf.endpoint, 'http://localhost:1234/v1/chat/completions');
  assert.equal(lmsConf.model, 'local-model');
  const lmsOverride = aiService.resolveConfig({ provider: 'lmstudio', endpoint: 'http://127.0.0.1:4321/v1/chat/completions' });
  assert.equal(lmsOverride.endpoint, 'http://127.0.0.1:4321/v1/chat/completions');

  const makeTransport = (statusCode, responseObj) => ({
    request(url, opts, cb) {
      const req = new EventEmitter();
      req.written = '';
      req.write = chunk => { req.written += chunk; };
      req.destroy = () => {};
      req.end = () => {
        const res = new EventEmitter();
        res.statusCode = statusCode;
        res.setEncoding = () => {};
        cb(res);
        res.emit('data', JSON.stringify(responseObj));
        res.emit('end');
      };
      req.opts = opts;
      return req;
    }
  });

  // OpenAI-compatible response
  const okOpenAi = await aiService.chat(
    { provider: 'openai', apiKey: 'sk-test-123456', model: 'gpt-4o-mini' },
    { mode: 'summarize', prompt: 'Résume', context: 'Contenu de test suffisamment long.' },
    { transport: makeTransport(200, { choices: [{ message: { content: 'Résumé **court**.' } }] }) }
  );
  assert.equal(okOpenAi.ok, true);
  assert.equal(okOpenAi.answer, 'Résumé **court**.');

  // Anthropic format
  const okClaude = await aiService.testConnection(
    { provider: 'anthropic', apiKey: 'sk-ant-test-99999', model: 'claude-3-5-haiku-latest' },
    { transport: makeTransport(200, { content: [{ type: 'text', text: 'OK' }] }) }
  );
  assert.equal(okClaude.ok, true);
  assert.equal(okClaude.answer, 'OK');

  // Error mapping 401 & 429
  const err401 = await aiService.chat(
    { provider: 'openai', apiKey: 'sk-bad-123456' },
    { prompt: 'Bonjour', context: '' },
    { transport: makeTransport(401, { error: { message: 'Incorrect API key' } }) }
  );
  assert.equal(err401.ok, false);
  assert.match(err401.error, /401/);

  const err429 = await aiService.chat(
    { provider: 'gemini', apiKey: 'AIzaBadQuota' },
    { prompt: 'Bonjour', context: '' },
    { transport: makeTransport(429, { error: { message: 'Rate limit exceeded' } }) }
  );
  assert.equal(err429.ok, false);
  assert.match(err429.error, /429/);
});

test('Les IPC Aero IA et clean(settings) valident strictement leurs charges utiles', () => {
  const cleanedSettings = clean('settings', {
    aiProvider: 'anthropic',
    aiSidebarEnabled: true,
    aiAskPageEnabled: false,
    aiTidyTabsEnabled: true,
    aiPreviewEnabled: true,
    aiSelectionActionsEnabled: false,
    badField: 'drop'
  });
  assert.equal(cleanedSettings.aiProvider, 'anthropic');
  assert.equal(cleanedSettings.aiAskPageEnabled, false);
  assert.equal(cleanedSettings.aiSelectionActionsEnabled, false);
  assert.equal('badField' in cleanedSettings, false);
  assert.equal(clean('settings', { aiProvider: 'openrouter' }).aiProvider, 'openrouter');
  assert.equal(clean('settings', { aiProvider: 'lmstudio' }).aiProvider, 'lmstudio');

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const savedKeys = [];
  const asked = [];
  const tidied = [];
  const statuses = [];
  const g = guard(ipc, () => host);
  g.handle('save-ai-key', (_, data) => { savedKeys.push(data); return { ok: true }; });
  g.handle('get-ai-status', () => { statuses.push(true); return { configured: false }; });
  g.handle('ask-ai', (_, data) => { asked.push(data); return { offline: true }; });
  g.handle('ai-tidy-tabs', (_, data) => { tidied.push(data); return { offline: true }; });
  const event = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('save-ai-key', event, { apiKey: 'AIzaValidKey' });
  ipc.emit('save-ai-key', event, { apiKey: 'bad\nkey' });
  ipc.emit('get-ai-status', event, undefined);
  ipc.emit('get-ai-status', event, { unexpected: true });
  ipc.emit('ask-ai', event, { mode: 'chat', prompt: 'Salut', context: 'Texte', messages: [{ role: 'user', content: 'Salut' }] });
  ipc.emit('ask-ai', event, { mode: 'evil-mode', prompt: 'Salut', context: '' });
  ipc.emit('ai-tidy-tabs', event, { tabs: [{ id: 'tab_1', title: 'GitHub', host: 'github.com' }, { id: 'tab_2', title: 'YouTube', host: 'youtube.com' }] });
  ipc.emit('ai-tidy-tabs', event, { tabs: [{ id: 'tab_1', title: 'Seul', host: 'example.com' }] });

  assert.equal(savedKeys.length, 1);
  assert.equal(statuses.length, 1);
  assert.equal(asked.length, 1);
  assert.equal(tidied.length, 1);
});

test('AeroCalcEngine évalue exactement les formules fx-92 / TI-83 sans eval et security accepte aero:', () => {
  const calc = require('../src/calc-engine');

  // Precedence & implicit multiplication
  assert.equal(calc.evaluateExpression('2+3*4').exact, '14');
  assert.equal(calc.evaluateExpression('-3^2').exact, '-9');
  assert.equal(calc.evaluateExpression('(-3)^2').exact, '9');
  assert.equal(calc.evaluateExpression('2^3^2').exact, '512');
  assert.equal(calc.evaluateExpression('2(3+4)').exact, '14');
  assert.equal(calc.evaluateExpression('2π', { angleMode: 'RAD' }).exact, '2π');

  // Trigonometry + exact symbolic S⇔D
  assert.equal(calc.evaluateExpression('sin(30)', { angleMode: 'DEG' }).exact, '1/2');
  assert.equal(calc.evaluateExpression('sin(30)', { angleMode: 'DEG' }).decimal, '0.5');
  assert.equal(calc.evaluateExpression('sin(45)', { angleMode: 'DEG' }).exact, '√2/2');
  assert.equal(calc.evaluateExpression('cos(30)', { angleMode: 'DEG' }).exact, '√3/2');
  assert.equal(calc.evaluateExpression('arccos(0.5)', { angleMode: 'RAD' }).exact, 'π/3');
  assert.equal(calc.evaluateExpression('1/3+1/6').exact, '1/2');
  assert.equal(calc.evaluateExpression('sin(100)', { angleMode: 'GRAD' }).exact, '1');

  // Combinatorics, factorial & f(x)
  assert.equal(calc.evaluateExpression('5!').exact, '120');
  assert.equal(calc.evaluateExpression('nCr(5,2)').exact, '10');
  assert.equal(calc.evaluateExpression('nPr(5,2)').exact, '20');
  assert.equal(calc.evaluateExpression('2x^2-3x+1', { x: 3 }).exact, '10');
  assert.equal(calc.evaluateExpression('7⁴').value, 2401);
  assert.equal(calc.evaluateExpression('2¹⁰').value, 1024);
  assert.equal(calc.evaluateExpression('2⁻³').exact, '1/8');

  // Errors
  assert.equal(calc.evaluateExpression('1/0').error, 'Erreur Math');
  assert.equal(calc.evaluateExpression('sqrt(-4)').error, 'Erreur Math');
  assert.equal(calc.evaluateExpression('2+*3').error, 'Erreur Syntaxe');

  // security.clean allows aero:<app> tabs and rejects malformed aero: URLs
  const cleanedTabs = clean('tabs', [
    { id: 'tab_calc', title: 'Calculatrice', url: 'aero:calculatrice', space: 0 },
    { id: 'tab_bad', title: 'Bad', url: 'aero:../evil', space: 0 }
  ], true);
  assert.equal(cleanedTabs.length, 1);
  assert.equal(cleanedTabs[0].url, 'aero:calculatrice');
});

test('page-context-command valide strictement les actions, coordonnées et URLs', () => {
  const { guard, shellURL } = require('../security');
  const handlers = {};
  const fakeHost = {
    isDestroyed: () => false,
    mainFrame: { url: shellURL }
  };
  fakeHost.sender = fakeHost;
  const fakeIpc = {
    on: () => {},
    handle: (name, fn) => { handlers[name] = fn; }
  };
  let calls = [];
  guard(fakeIpc, () => fakeHost).handle('page-context-command', (_e, data) => {
    calls.push(data.action);
    return { ok: true };
  });
  const ev = { sender: fakeHost, senderFrame: fakeHost.mainFrame };
  const h = handlers['page-context-command'];

  assert.deepEqual(h(ev, { action: 'copy-image', guestId: 42, x: 120, y: 80 }), { ok: true });
  assert.deepEqual(h(ev, { action: 'download-image', guestId: 42, url: 'https://example.com/a.png' }), { ok: true });
  assert.deepEqual(h(ev, { action: 'download-image', guestId: 42, url: 'data:image/png;base64,iVBORw0KGgo=' }), { ok: true });
  assert.deepEqual(h(ev, { action: 'copy-text', text: 'https://example.com' }), { ok: true });
  assert.deepEqual(h(ev, { action: 'reload', guestId: 42 }), { ok: true });

  // Rejected payloads
  assert.equal(h(ev, { action: 'unknown', guestId: 42 }), undefined);
  assert.equal(h(ev, { action: 'copy-image', guestId: 42, x: -5, y: 10 }), undefined);
  assert.equal(h(ev, { action: 'copy-image', guestId: '42', x: 10, y: 10 }), undefined);
  assert.equal(h(ev, { action: 'download-image', guestId: 42, url: 'javascript:alert(1)' }), undefined);
  assert.equal(h(ev, { action: 'copy-text', text: 12345 }), undefined);
  assert.equal(calls.length, 5);
});

test('save-ai-key accepte les clés longues (jusqu’à 2048 car.) et refuse les caractères de contrôle', () => {
  const { guard, shellURL } = require('../security');
  const handlers = {};
  const fakeHost = {
    isDestroyed: () => false,
    mainFrame: { url: shellURL }
  };
  const fakeIpc = {
    on: () => {},
    handle: (name, fn) => { handlers[name] = fn; }
  };
  guard(fakeIpc, () => fakeHost).handle('save-ai-key', (_e, data) => ({ ok: true, len: data.apiKey.length }));
  const ev = { sender: fakeHost, senderFrame: fakeHost.mainFrame };
  const h = handlers['save-ai-key'];

  const longKey = 'sk-or-v1-' + 'a'.repeat(700);
  assert.deepEqual(h(ev, { apiKey: longKey }), { ok: true, len: 709 });
  assert.deepEqual(h(ev, { apiKey: '' }), { ok: true, len: 0 });
  assert.equal(h(ev, { apiKey: 'sk-bad\nkey' }), undefined);
  assert.equal(h(ev, { apiKey: 'x'.repeat(2049) }), undefined);
});

test('aerologie-shortcuts valide le CLI, génère un ICO binaire et protège ses IPC', () => {
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');
  const {
    parseCliAerologieApp,
    buildIcoFromPngBuffers,
    setShortcut,
    getAllShortcutStatuses
  } = require('../aerologie-shortcuts');
  const { guard, shellURL } = require('../security');

  assert.equal(parseCliAerologieApp(['exe', '--aero-app=calculatrice'])?.id, 'calculatrice');
  assert.equal(parseCliAerologieApp(['exe', '--aero-app', 'musique'])?.id, 'musique');
  assert.equal(parseCliAerologieApp(['exe', '--aero-app=notes'])?.id, 'notes');
  assert.equal(parseCliAerologieApp(['exe', '--aero-app=pdf'])?.id, 'pdf');
  assert.equal(parseCliAerologieApp(['exe', '--aero-app=evil']), null);
  assert.equal(parseCliAerologieApp(['exe', '--aero-app=../cmd']), null);

  const fakePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const ico = buildIcoFromPngBuffers([
    { width: 256, height: 256, pngBuffer: fakePng },
    { width: 32, height: 32, pngBuffer: fakePng }
  ]);
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 2);
  assert.equal(ico.readUInt8(6), 0); // 256 encoded as 0
  assert.equal(ico.readUInt8(22), 32);
  assert.equal(ico.readUInt32LE(14), fakePng.length);
  assert.equal(ico.readUInt32LE(18), 6 + 32);

  // Mock shortcut write/read in temp dir (never touches real Start Menu/Desktop)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-sc-test-'));
  const appDataDir = path.join(tmpDir, 'appdata');
  const desktopDir = path.join(tmpDir, 'desktop');
  const iconsDir = path.join(tmpDir, 'icons');
  const written = [];
  const resAdd = setShortcut({
    appId: 'calculatrice',
    location: 'start-menu',
    enabled: true,
    appDataDir,
    desktopDir,
    iconsDir,
    fallbackIcoPath: path.join(__dirname, '..', 'assets', 'aero-icon.ico'),
    execPath: 'C:\\Aero\\Aero.exe',
    isPackaged: true,
    repoDir: 'C:\\Aero',
    writeShortcutLink: (lnkPath, op, opts) => {
      fs.mkdirSync(path.dirname(lnkPath), { recursive: true });
      fs.writeFileSync(lnkPath, JSON.stringify({ op, opts }));
      written.push({ lnkPath, opts });
      return true;
    }
  });
  assert.equal(resAdd.ok, true);
  assert.equal(resAdd.startMenu, true);
  assert.equal(resAdd.desktop, false);
  assert.equal(written[0].opts.args, '--aero-app=calculatrice');
  assert.equal(written[0].opts.appUserModelId, 'com.aero.browser.app.calculatrice');
  const all = getAllShortcutStatuses({ appDataDir, desktopDir });
  assert.equal(all.calculatrice.startMenu, true);
  assert.equal(all.notes.startMenu, false);

  const resRem = setShortcut({
    appId: 'calculatrice',
    location: 'start-menu',
    enabled: false,
    appDataDir,
    desktopDir,
    iconsDir
  });
  assert.equal(resRem.ok, true);
  assert.equal(resRem.startMenu, false);
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // Guard IPC validation
  const handlers = {};
  const fakeHost = { isDestroyed: () => false, mainFrame: { url: shellURL } };
  const fakeIpc = { on: () => {}, handle: (name, fn) => { handlers[name] = fn; } };
  const g = guard(fakeIpc, () => fakeHost);
  g.handle('get-aerologie-shortcuts', () => ({ ok: true }));
  g.handle('set-aerologie-shortcut', (_e, d) => ({ ok: true, d }));
  g.handle('launch-aerologie-window', (_e, d) => ({ ok: true, d }));
  g.handle('pdf-open-dialog', () => ({ ok: true }));
  g.handle('pdf-read-file', (_e, d) => ({ ok: true, d }));
  g.handle('pdf-print-file', (_e, d) => ({ ok: true, d }));
  const ev = { sender: fakeHost, senderFrame: fakeHost.mainFrame };

  assert.deepEqual(handlers['get-aerologie-shortcuts'](ev, undefined), { ok: true });
  assert.equal(handlers['get-aerologie-shortcuts'](ev, 'extra'), undefined);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'calculatrice', location: 'start-menu', enabled: true }).ok, true);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'pdf', location: 'desktop', enabled: true }).ok, true);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'evil', location: 'start-menu', enabled: true }), undefined);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'notes', location: 'system32', enabled: true }), undefined);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'notes', location: 'desktop', enabled: 'yes' }), undefined);
  assert.equal(handlers['set-aerologie-shortcut'](ev, { appId: 'notes', location: 'desktop', enabled: true, iconPng: 'javascript:alert(1)' }), undefined);
  assert.equal(handlers['launch-aerologie-window'](ev, { appId: 'musique' }).ok, true);
  assert.equal(handlers['launch-aerologie-window'](ev, { appId: 'pdf' }).ok, true);
  assert.equal(handlers['launch-aerologie-window'](ev, { appId: 'bad' }), undefined);

  assert.deepEqual(handlers['pdf-open-dialog'](ev, undefined), { ok: true });
  assert.equal(handlers['pdf-open-dialog'](ev, 'bad'), undefined);
  assert.equal(handlers['pdf-read-file'](ev, { filePath: 'C:\\docs\\guide.pdf' }).ok, true);
  assert.equal(handlers['pdf-read-file'](ev, { filePath: 'C:\\docs\\script.exe' }), undefined);
  assert.equal(handlers['pdf-read-file'](ev, { filePath: 'C:\\docs\\bad\n.pdf' }), undefined);
  assert.equal(handlers['pdf-print-file'](ev, { filePath: 'C:\\docs\\guide.pdf' }).ok, true);
  assert.equal(handlers['pdf-print-file'](ev, { bytes: new Uint8Array([37, 80, 68, 70]) }).ok, true);
  assert.equal(handlers['pdf-print-file'](ev, { bytes: new Uint8Array([]) }), undefined);
  assert.equal(handlers['pdf-print-file'](ev, { filePath: 'C:\\docs\\notpdf.txt' }), undefined);

  g.handle('pdf-save-file', (_e, d) => ({ ok: true, d }));
  g.handle('pdf-get-printers', () => []);
  g.handle('pdf-pick-merge-files', () => ({ ok: true }));
  g.handle('pdf-pick-image-file', () => ({ ok: true }));
  assert.deepEqual(handlers['pdf-get-printers'](ev, undefined), []);
  assert.equal(handlers['pdf-get-printers'](ev, 'extra'), undefined);
  assert.equal(handlers['pdf-print-file'](ev, { pages: ['data:image/png;base64,iVBORw0KGgo='], copies: 2, color: false, landscape: true, deviceName: 'Office' }).ok, true);
  assert.equal(handlers['pdf-print-file'](ev, { pages: ['javascript:alert(1)'] }), undefined);
  assert.equal(handlers['pdf-print-file'](ev, { pages: ['data:image/png;base64,iVBORw0KGgo='], copies: 0 }), undefined);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([37, 80, 68, 70]), filePath: 'C:\\docs\\out.pdf', saveAs: false }).ok, true);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([37, 80, 68, 70]), defaultName: 'rapport.pdf', saveAs: true }).ok, true);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([]) }), undefined);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([1, 2]), filePath: 'C:\\docs\\evil.exe' }), undefined);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([1, 2]), defaultName: 'bad\n.pdf' }), undefined);
  assert.deepEqual(handlers['pdf-pick-merge-files'](ev, undefined), { ok: true });
  assert.equal(handlers['pdf-pick-merge-files'](ev, 'extra'), undefined);
  assert.deepEqual(handlers['pdf-pick-image-file'](ev, undefined), { ok: true });
  assert.equal(handlers['pdf-pick-image-file'](ev, 'extra'), undefined);
});

test('AeroPdfEditor (pdf-lib) crée, fusionne, réorganise, extrait et compile un PDF', async () => {
  const ed = require('../src/pdf-editor');
  const { PDFDocument } = await ed.ensurePdfLib();

  assert.deepEqual(ed.parsePageRange('1-3, 5, 3, 99, 0', 6), [1, 2, 3, 5]);
  assert.equal(ed.sanitizeWinAnsi('Café résumé €😀'), 'Café résumé € ');

  const blank1 = await ed.createBlankPdfBytes();
  const withPage2 = await ed.insertBlankPdfPage(blank1, 1);
  const duped = await ed.duplicatePdfPage(withPage2, 1);
  const rotated = await ed.rotatePdfPage(duped, 2, 90);
  const reordered = await ed.reorderPdfPages(rotated, [3, 1, 2]);
  const extra = await ed.createBlankPdfBytes();
  const merged = await ed.mergePdfDocuments(reordered, [extra]);
  const mergedDoc = await PDFDocument.load(merged);
  assert.equal(mergedDoc.getPageCount(), 4);

  const deleted = await ed.deletePdfPage(merged, 4);
  assert.equal((await PDFDocument.load(deleted)).getPageCount(), 3);

  const compiled = await ed.compileEditedPdf(deleted, {
    annotationsByPage: {
      1: [
        { type: 'text', x: 60, y: 700, w: 280, h: 40, text: 'Note éditée Aero PDF', color: '#111111', fontSize: 16, bold: true },
        { type: 'highlight', x: 60, y: 650, w: 180, h: 22, color: '#facc15' },
        { type: 'rect', x: 60, y: 580, w: 140, h: 50, color: '#2563eb', strokeWidth: 2 },
        { type: 'arrow', x1: 220, y1: 600, x2: 320, y2: 640, color: '#ef4444', strokeWidth: 2.5 },
        { type: 'redact', x: 60, y: 530, w: 120, h: 20 }
      ]
    },
    watermark: { text: 'CONFIDENTIEL', opacity: 0.16, size: 54 },
    pageNumbers: { enabled: true, position: 'bottom-center', format: 'n-of-total' },
    metadata: { title: 'Guide Édité', author: 'Aero Test', subject: 'Aérologie' }
  });

  const finalMeta = await ed.readPdfMetadata(compiled);
  assert.equal(finalMeta.title, 'Guide Édité');
  assert.equal(finalMeta.author, 'Aero Test');
  assert.equal(finalMeta.subject, 'Aérologie');

  const extracted = await ed.extractPdfPages(compiled, [1, 3]);
  assert.equal((await PDFDocument.load(extracted)).getPageCount(), 2);
});

test('security valide parentId sur les dossiers et les IPC import-*', () => {
  const security = require('../security');
  const cleaned = security.clean('folders', [
    { id: 'fld_root', name: 'Travail', space: 0, collapsed: false },
    { id: 'fld_sub1', name: 'Projets', space: 0, collapsed: true, parentId: 'fld_root' },
    { id: 'fld_self', name: 'Cycle', space: 0, collapsed: false, parentId: 'fld_self' },
    { id: 'fld_bad', name: 'Bad', space: 0, collapsed: false, parentId: 'bad id!!' }
  ]);
  assert.equal(cleaned.length, 4);
  assert.equal(cleaned[0].parentId, undefined);
  assert.equal(cleaned[1].parentId, 'fld_root');
  assert.equal(cleaned[2].parentId, undefined);
  assert.equal(cleaned[3].parentId, undefined);

  const handlers = {};
  const fakeHost = { mainFrame: { url: shellURL }, id: 1, isDestroyed: () => false };
  const fakeIPC = { on: (c, f) => { handlers[c] = f; }, handle: (c, f) => { handlers[c] = f; } };
  const g = security.guard(fakeIPC, () => fakeHost);
  const ev = { sender: fakeHost, senderFrame: fakeHost.mainFrame };
  g.handle('import-detect-browsers', () => ({ ok: true }));
  g.handle('import-preview-source', (_e, d) => ({ ok: true, d }));
  g.handle('import-pick-file', (_e, d) => ({ ok: true, d }));
  g.handle('import-execute', (_e, d) => ({ ok: true, d }));

  assert.equal(handlers['import-detect-browsers'](ev, undefined).ok, true);
  assert.equal(handlers['import-detect-browsers'](ev, { bad: 1 }), undefined);
  assert.equal(handlers['import-preview-source'](ev, { sourceId: 'arc_abc123', rootFoldersAsSpaces: true }).ok, true);
  assert.equal(handlers['import-preview-source'](ev, { sourceId: '../evil' }), undefined);
  assert.equal(handlers['import-pick-file'](ev, undefined).ok, true);
  assert.equal(handlers['import-pick-file'](ev, { rootFoldersAsSpaces: true }).ok, true);
  assert.equal(handlers['import-pick-file'](ev, { rootFoldersAsSpaces: 'yes' }), undefined);
  assert.equal(handlers['import-execute'](ev, { sourceId: 'arc_1', options: { spaces: true, favorites: true, folders: true, openTabs: false, history: true, passwords: false } }).ok, true);
  assert.equal(handlers['import-execute'](ev, { fileToken: 'impfile_1', options: { passwords: true } }).ok, true);
  assert.equal(handlers['import-execute'](ev, { options: { spaces: true } }), undefined);
  assert.equal(handlers['import-execute'](ev, { sourceId: 'arc_1', options: { spaces: 'yes' } }), undefined);
});

test('browser-importer parse Arc, Chromium/Dia, HTML, CSV et SQLite (History + places.sqlite)', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { DatabaseSync } = require('node:sqlite');
  const security = require('../security');
  const imp = require('../browser-importer');

  // 1. Arc StorableSidebar.json (2 spaces, colors, emojis, topApps favorites, 3-level nested folders, splitView, unpinned tab, javascript: rejected)
  const arcSample = {
    sidebar: {
      containers: [
        { global: {} },
        {
          topAppsContainerIDs: [{ default: true }, 'top_default'],
          spaces: [
            'sp1', {
              id: 'sp1',
              title: 'Perso Arc',
              profile: { default: true },
              customInfo: {
                iconType: { emoji_v2: '🌿' },
                windowTheme: {
                  primaryColorPalette: {
                    midTone: { red: 0.2, green: 0.7, blue: 0.5 },
                    shadedDark: { red: 0.05, green: 0.14, blue: 0.1 }
                  }
                }
              },
              containerIDs: ['pinned', 'p_sp1', 'unpinned', 'u_sp1']
            },
            'sp2', {
              id: 'sp2',
              title: 'Travail',
              profile: { default: true },
              newContainerIDs: [{ pinned: {} }, 'p_sp2', { unpinned: { _0: {} } }, 'u_sp2']
            }
          ],
          items: [
            'top_default', { id: 'top_default', data: { itemContainer: { containerType: { topApps: {} } } }, childrenIds: ['fav1'] },
            'fav1', { id: 'fav1', parentID: 'top_default', title: 'GitHub', data: { tab: { savedURL: 'https://github.com', savedTitle: 'GitHub' } } },
            'p_sp1', { id: 'p_sp1', data: { itemContainer: { containerType: { spaceItems: { _0: 'sp1' } } } }, childrenIds: ['f1', 'bad_js'] },
            'bad_js', { id: 'bad_js', parentID: 'p_sp1', title: 'Bad', data: { tab: { savedURL: 'javascript:alert(1)' } } },
            'f1', { id: 'f1', parentID: 'p_sp1', title: 'Cours', data: { list: {} }, childrenIds: ['f2'] },
            'f2', { id: 'f2', parentID: 'f1', title: 'Maths', data: { list: {} }, childrenIds: ['f3', 'split1'] },
            'f3', { id: 'f3', parentID: 'f2', title: 'Crypto', data: { list: {} }, childrenIds: ['t1'] },
            't1', { id: 't1', parentID: 'f3', title: 'Notes Crypto', data: { tab: { savedURL: 'https://example.org/crypto' } } },
            'split1', { id: 'split1', parentID: 'f2', data: { splitView: {} }, childrenIds: ['t2'] },
            't2', { id: 't2', parentID: 'split1', title: 'Split Docs', data: { tab: { savedURL: 'https://example.org/docs' } } },
            'u_sp1', { id: 'u_sp1', data: { itemContainer: { containerType: { spaceItems: { _0: 'sp1' } } } }, childrenIds: ['o1'] },
            'o1', { id: 'o1', parentID: 'u_sp1', title: 'Ouvert', data: { tab: { savedURL: 'https://example.org/today' } } },
            'p_sp2', { id: 'p_sp2', data: { itemContainer: { containerType: { spaceItems: { _0: 'sp2' } } } }, childrenIds: ['t3'] },
            't3', { id: 't3', parentID: 'p_sp2', title: 'Linear', data: { tab: { savedURL: 'https://linear.app' } } }
          ]
        }
      ]
    }
  };
  const arcRes = imp.parseArcSidebar(arcSample, { security });
  assert.equal(arcRes.spaces.length, 2);
  assert.equal(arcRes.spaces[0].name, 'Perso Arc');
  assert.equal(arcRes.spaces[0].icon, '🌿');
  assert.equal(arcRes.spaces[0].color, '#33b380');
  assert.equal(arcRes.stats.favorites, 1);
  assert.equal(arcRes.stats.folders, 3);
  assert.equal(arcRes.stats.subfolders, 2);
  assert.equal(arcRes.stats.pinnedTabs, 3);
  assert.equal(arcRes.stats.openTabs, 1);
  assert.ok(arcRes.pinnedTabs.every(t => !t.url.startsWith('javascript:')));

  // 2. Chromium / Dia Bookmarks JSON (+ rootFoldersAsSpaces)
  const chrSample = {
    roots: {
      bookmark_bar: {
        name: 'Barre',
        children: [
          { type: 'url', name: 'MDN', url: 'https://developer.mozilla.org' },
          {
            type: 'folder',
            name: 'Dev',
            children: [
              { type: 'folder', name: 'Backend', children: [{ type: 'url', name: 'Node', url: 'https://nodejs.org' }] }
            ]
          }
        ]
      },
      other: { name: 'Autres', children: [] },
      synced: { name: 'Sync', children: [] }
    }
  };
  const chrFlat = imp.parseChromiumBookmarks(chrSample, { security, spaceName: 'Dia' });
  assert.equal(chrFlat.stats.spaces, 1);
  assert.equal(chrFlat.stats.favorites, 1);
  assert.equal(chrFlat.stats.folders, 2);
  assert.equal(chrFlat.stats.subfolders, 1);

  const chrSpaces = imp.parseChromiumBookmarks(chrSample, { security, rootFoldersAsSpaces: true });
  assert.equal(chrSpaces.stats.spaces, 2);
  assert.equal(chrSpaces.spaces[1].name, 'Dev');
  assert.equal(chrSpaces.folders[0].name, 'Backend');

  // 3. Netscape HTML bookmarks (+ entities + nested subfolders)
  const htmlSample = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
  <DL><p>
    <DT><H3>Design &amp; UI</H3>
    <DL><p>
      <DT><H3>Couleurs</H3>
      <DL><p>
        <DT><A HREF="https://coolors.co/?a=1&amp;b=2">Coolors &amp; Co</A>
      </DL><p>
      <DT><A HREF="javascript:evil()">Skip</A>
    </DL><p>
  </DL><p>`;
  const htmlRes = imp.parseNetscapeBookmarksHtml(htmlSample, { security, rootFoldersAsSpaces: true });
  assert.equal(htmlRes.stats.spaces, 1);
  assert.equal(htmlRes.spaces[0].name, 'Design & UI');
  assert.equal(htmlRes.stats.folders, 1);
  assert.equal(htmlRes.pinnedTabs[0].title, 'Coolors & Co');
  assert.equal(htmlRes.pinnedTabs[0].url, 'https://coolors.co/?a=1&b=2');

  // 4. Passwords CSV
  const csvSample = 'name,url,username,password\n"Mon, Site",https://example.org/login,alice@example.org,"s3cr,et""1"\nBad,javascript:alert(1),x,y\n';
  const csvRes = imp.parsePasswordsCsv(csvSample, { security });
  assert.equal(csvRes.passwords.length, 1);
  assert.equal(csvRes.passwords[0].host, 'example.org');
  assert.equal(csvRes.passwords[0].password, 's3cr,et"1');

  // 5. SQLite Chromium History & Firefox places.sqlite
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-imp-test-'));
  try {
    const histPath = path.join(tmp, 'History');
    const hdb = new DatabaseSync(histPath);
    hdb.exec('CREATE TABLE urls (url TEXT, title TEXT, last_visit_time INTEGER)');
    const webkitNow = (Date.now() + 11644473600000) * 1000;
    hdb.prepare('INSERT INTO urls VALUES (?, ?, ?)').run('https://example.com/a', 'Site A', webkitNow);
    hdb.prepare('INSERT INTO urls VALUES (?, ?, ?)').run('chrome://settings', 'Settings', webkitNow);
    hdb.close();
    const hRows = imp.readChromiumHistorySqlite(histPath, { security });
    assert.equal(hRows.length, 1);
    assert.equal(hRows[0].url, 'https://example.com/a');

    const placesPath = path.join(tmp, 'places.sqlite');
    const fdb = new DatabaseSync(placesPath);
    fdb.exec('CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url TEXT, title TEXT, last_visit_date INTEGER)');
    fdb.exec('CREATE TABLE moz_bookmarks (id INTEGER PRIMARY KEY, type INTEGER, fk INTEGER, parent INTEGER, position INTEGER, title TEXT, guid TEXT)');
    fdb.prepare('INSERT INTO moz_places VALUES (1, ?, ?, ?)').run('https://mozilla.org', 'Mozilla', Date.now() * 1000);
    fdb.prepare('INSERT INTO moz_bookmarks VALUES (1, 2, NULL, 0, 0, ?, ?)').run('toolbar', 'toolbar_____');
    fdb.prepare('INSERT INTO moz_bookmarks VALUES (2, 2, NULL, 1, 0, ?, ?)').run('Parent', 'f_parent');
    fdb.prepare('INSERT INTO moz_bookmarks VALUES (3, 2, NULL, 2, 0, ?, ?)').run('Enfant', 'f_child');
    fdb.prepare('INSERT INTO moz_bookmarks VALUES (4, 1, 1, 3, 0, ?, ?)').run('Mozilla Doc', 'bm_1');
    fdb.close();
    const fRes = imp.readFirefoxPlacesSqlite(placesPath, { security });
    assert.equal(fRes.stats.history, 1);
    assert.equal(fRes.stats.folders, 2);
    assert.equal(fRes.stats.subfolders, 1);
    assert.equal(fRes.stats.pinnedTabs, 1);

    // 6. Norl SQLite history + session.json
    const norlDir = path.join(tmp, 'Norl');
    fs.mkdirSync(norlDir, { recursive: true });
    const ndb = new DatabaseSync(path.join(norlDir, 'history.sqlite'));
    ndb.exec('CREATE TABLE history (space_id TEXT, url TEXT, title TEXT, visit_count INTEGER, last_visit INTEGER)');
    ndb.prepare('INSERT INTO history VALUES (?, ?, ?, ?, ?)').run('sp1', 'https://example.net/norl', 'Norl Page', 3, Date.now());
    ndb.close();
    fs.writeFileSync(path.join(norlDir, 'session.json'), JSON.stringify({ tabs: [{ url: 'https://example.net/tab', title: 'Norl Tab' }] }));
    const nRes = imp.readNorlBundle(norlDir, { security, includeHistory: true });
    assert.equal(nRes.stats.history, 1);
    assert.equal(nRes.stats.openTabs, 1);
    assert.equal(nRes.history[0].url, 'https://example.net/norl');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('security persiste keepActive sur les onglets et valide set-tab-keep-active', () => {
  const security = require('../security');
  const cleaned = security.clean('tabs', [
    { id: 'tab_ka1', title: 'Stay Alive', url: 'https://example.org/app', space: 0, keepActive: true }
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].keepActive, true);

  const cleanedFalse = security.clean('tabs', [
    { id: 'tab_ka2', title: 'Bad Flag', url: 'https://example.org/app', space: 0, keepActive: 'yes' }
  ]);
  assert.equal(cleanedFalse[0].keepActive, undefined);

  const handlers = {};
  const fakeHost = { mainFrame: { url: shellURL }, id: 1, isDestroyed: () => false };
  const fakeIPC = { on: (c, f) => { handlers[c] = f; }, handle: (c, f) => { handlers[c] = f; } };
  const g = security.guard(fakeIPC, () => fakeHost);
  const ev = { sender: fakeHost, senderFrame: fakeHost.mainFrame };
  g.handle('set-tab-keep-active', (_e, d) => ({ ok: true, d }));

  assert.deepEqual(handlers['set-tab-keep-active'](ev, { id: 42, enabled: true }), { ok: true, d: { id: 42, enabled: true } });
  assert.deepEqual(handlers['set-tab-keep-active'](ev, { id: 42, enabled: false }), { ok: true, d: { id: 42, enabled: false } });
  assert.equal(handlers['set-tab-keep-active'](ev, { id: '42', enabled: true }), undefined);
  assert.equal(handlers['set-tab-keep-active'](ev, { id: 42, enabled: 1 }), undefined);
});

test('page-events résout les favicons d’extensions (chrome-extension://, blob:, SVG multiligne, remplacement dynamique) et bloque le traversal', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { faviconURL } = require('../security');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-ext-fav-'));
  try {
    const extDir = path.join(tmp, 'ext');
    const iconsDir = path.join(extDir, 'icons');
    fs.mkdirSync(iconsDir, { recursive: true });
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const altPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    fs.writeFileSync(path.join(iconsDir, 'custom.png'), tinyPng);
    const outsideSecret = path.join(tmp, 'secret.png');
    fs.writeFileSync(outsideSecret, altPng);

    const extId = 'abcdefghijklmnop';
    const makeHost = () => {
      const h = new EventEmitter();
      h.isDestroyed = () => false;
      h.mainFrame = { url: shellURL };
      h.sent = [];
      h.send = (ch, payload) => h.sent.push({ ch, payload });
      h.setWindowOpenHandler = () => {};
      require('../page-events')(h);
      return h;
    };

    const makePage = (id, curUrl, { fetchedMap = {}, execFn = async () => [] } = {}) => {
      const p = new EventEmitter();
      p.id = id;
      p.isDestroyed = () => false;
      p.getURL = () => curUrl;
      p.setWindowOpenHandler = () => {};
      p.executeJavaScriptInIsolatedWorld = execFn;
      p.session = {
        isPersistent: () => false,
        extensions: { getAllExtensions: () => [{ id: extId, path: extDir }] },
        fetch: async url => {
          const hit = fetchedMap[url];
          if (!hit) return { ok: false, headers: { get: () => '' }, arrayBuffer: async () => Buffer.alloc(0) };
          return {
            ok: true,
            headers: { get: () => hit.ct },
            arrayBuffer: async () => hit.buf
          };
        }
      };
      return p;
    };

    // 1. chrome-extension:// icon resolves from disk into data:image/png;base64,...
    const host1 = makeHost();
    const page1 = makePage(101, 'https://site.example/dashboard');
    host1.emit('did-attach-webview', {}, page1);
    page1.emit('page-favicon-updated', {}, [`chrome-extension://${extId}/icons/custom.png`]);
    await new Promise(r => setTimeout(r, 120));
    const fav1 = host1.sent.filter(m => m.ch === 'guest-favicon');
    assert.equal(fav1.length, 1);
    assert.equal(fav1[0].payload.favicon, 'data:image/png;base64,' + tinyPng.toString('base64'));
    page1.emit('destroyed');

    // 2. Path traversal (both plain and percent-encoded) must be rejected
    const host2 = makeHost();
    const page2 = makePage(102, 'https://site.example/secret');
    host2.emit('did-attach-webview', {}, page2);
    page2.emit('page-favicon-updated', {}, [
      `chrome-extension://${extId}/../../secret.png`,
      `chrome-extension://${extId}/%2e%2e/secret.png`
    ]);
    await new Promise(r => setTimeout(r, 120));
    const fav2 = host2.sent.filter(m => m.ch === 'guest-favicon');
    assert.equal(fav2.length, 0);
    page2.emit('destroyed');

    // 3. Dynamic replacement: new .png replaces old .svg instead of being beaten by stale pendingFavicons
    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#000"/></svg>', 'utf8');
    const host3 = makeHost();
    const page3 = makePage(103, 'https://dyn.example/', {
      fetchedMap: {
        'https://dyn.example/old.svg': { ct: 'image/svg+xml', buf: svgBuf },
        'https://dyn.example/new.png': { ct: 'image/png', buf: altPng }
      }
    });
    host3.emit('did-attach-webview', {}, page3);
    page3.emit('page-favicon-updated', {}, ['https://dyn.example/old.svg']);
    await new Promise(r => setTimeout(r, 120));
    page3.emit('page-favicon-updated', {}, ['https://dyn.example/old.svg', 'https://dyn.example/new.png']);
    await new Promise(r => setTimeout(r, 120));
    const fav3 = host3.sent.filter(m => m.ch === 'guest-favicon');
    assert.equal(fav3.length, 2);
    assert.ok(fav3[0].payload.favicon.startsWith('data:image/svg+xml;base64,'));
    assert.equal(fav3[1].payload.favicon, 'data:image/png;base64,' + altPng.toString('base64'));
    page3.emit('destroyed');

    // 4. Multiline UTF-8 data:image/svg+xml and blob:https://... normalize cleanly and pass faviconURL()
    const multilineSvg = 'data:image/svg+xml;charset=utf-8,<svg xmlns="http://www.w3.org/2000/svg">\n<circle cx="8" cy="8" r="7" fill="#f00"/>\n</svg>';
    const host4 = makeHost();
    const page4 = makePage(104, 'https://blob.example/');
    host4.emit('did-attach-webview', {}, page4);
    page4.emit('page-favicon-updated', {}, [multilineSvg]);
    await new Promise(r => setTimeout(r, 120));
    const fav4 = host4.sent.filter(m => m.ch === 'guest-favicon');
    assert.equal(fav4.length, 1);
    assert.ok(fav4[0].payload.favicon.startsWith('data:image/svg+xml;base64,'));
    assert.ok(!/[\r\n]/.test(fav4[0].payload.favicon));
    assert.equal(faviconURL(fav4[0].payload.favicon), true);
    page4.emit('destroyed');

    const host5 = makeHost();
    const page5 = makePage(105, 'https://blob.example/', {
      execFn: async (_worldId, scripts) => {
        if (scripts?.[0]?.code?.includes('FileReader')) {
          return 'data:image/png;base64,' + tinyPng.toString('base64');
        }
        return [];
      }
    });
    host5.emit('did-attach-webview', {}, page5);
    page5.emit('page-favicon-updated', {}, ['blob:https://blob.example/1234-5678']);
    await new Promise(r => setTimeout(r, 120));
    const fav5 = host5.sent.filter(m => m.ch === 'guest-favicon');
    assert.equal(fav5.length, 1);
    assert.equal(fav5[0].payload.favicon, 'data:image/png;base64,' + tinyPng.toString('base64'));
    assert.equal(faviconURL(fav5[0].payload.favicon), true);
    page5.emit('destroyed');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('security valide preconnect-url (HTTPS + partition autorisée uniquement)', () => {
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  const received = [];
  guard(ipc, () => host).on('preconnect-url', (_e, payload) => received.push(payload));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('preconnect-url', ev, { url: 'https://www.google.com/', partition: '' });
  ipc.emit('preconnect-url', ev, { url: 'https://github.com/', partition: 'persist:aero-profile-work' });
  ipc.emit('preconnect-url', ev, { url: 'file:///C:/secret.html', partition: '' });
  ipc.emit('preconnect-url', ev, { url: 'javascript:alert(1)', partition: '' });
  ipc.emit('preconnect-url', ev, { url: 'https://example.org/', partition: 'persist:evil-partition!' });
  ipc.emit('preconnect-url', ev, null);

  assert.deepEqual(received, [
    { url: 'https://www.google.com/', partition: '' },
    { url: 'https://github.com/', partition: 'persist:aero-profile-work' }
  ]);
});

test('extension-installer parse les IDs Web Store, retire les en-têtes CRX2/CRX3 et protège contre zip-slip', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const ei = require('../extension-installer');

  const validId = 'abcdefghijklmnopabcdefghijklmnop';
  assert.equal(ei.parseChromeWebStoreId(validId), validId);
  assert.equal(ei.parseChromeWebStoreId(`https://chromewebstore.google.com/detail/test-ext/${validId}`), validId);
  assert.equal(ei.parseChromeWebStoreId(`https://chrome.google.com/webstore/detail/test/${validId}?hl=fr`), validId);
  assert.equal(ei.parseChromeWebStoreId('https://evil.example/detail/' + validId), null);
  assert.equal(ei.parseChromeWebStoreId('not-an-id'), null);

  // Synthetic ZIP payload (min 22 bytes with PK\x03\x04 magic)
  const fakeZip = Buffer.alloc(32, 0);
  fakeZip[0] = 0x50; fakeZip[1] = 0x4b; fakeZip[2] = 0x03; fakeZip[3] = 0x04;
  assert.equal(ei.stripCrxHeader(fakeZip).equals(fakeZip), true);

  // Synthetic CRX2
  const crx2Head = Buffer.alloc(16 + 4 + 2, 0);
  crx2Head.write('Cr24', 0, 'ascii');
  crx2Head.writeUInt32LE(2, 4);
  crx2Head.writeUInt32LE(4, 8);
  crx2Head.writeUInt32LE(2, 12);
  const crx2 = Buffer.concat([crx2Head, fakeZip]);
  assert.equal(ei.stripCrxHeader(crx2).equals(fakeZip), true);

  // Synthetic CRX3
  const crx3Head = Buffer.alloc(12 + 8, 0);
  crx3Head.write('Cr24', 0, 'ascii');
  crx3Head.writeUInt32LE(3, 4);
  crx3Head.writeUInt32LE(8, 8);
  const crx3 = Buffer.concat([crx3Head, fakeZip]);
  assert.equal(ei.stripCrxHeader(crx3).equals(fakeZip), true);

  // Invalid magic throws
  assert.throws(() => ei.stripCrxHeader(Buffer.alloc(32, 0x41)));

  // Real valid zip extraction + zip-slip rejection
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-ext-inst-'));
  try {
    const srcDir = path.join(tmp, 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Demo', version: '1.0' }));
    const goodZipPath = path.join(tmp, 'good.zip');
    execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${goodZipPath}' -Force`
    ]);
    const destOk = path.join(tmp, 'dest-ok');
    const manifestDir = await ei.extractZipSafe(fs.readFileSync(goodZipPath), destOk);
    assert.ok(fs.existsSync(path.join(manifestDir, 'manifest.json')));

    // Zip with path traversal entry must be rejected
    const badZipPath = path.join(tmp, 'bad.zip');
    const psBad = [
      'Add-Type -AssemblyName System.IO.Compression',
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      `$fs = [System.IO.File]::Open('${badZipPath.replace(/'/g, "''")}', [System.IO.FileMode]::Create)`,
      '$za = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)',
      '$e = $za.CreateEntry("../../evil.txt")',
      '$sw = New-Object System.IO.StreamWriter($e.Open())',
      '$sw.Write("pwn"); $sw.Close(); $za.Dispose(); $fs.Close()'
    ].join('; ');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psBad]);
    await assert.rejects(() => ei.extractZipSafe(fs.readFileSync(badZipPath), path.join(tmp, 'dest-bad')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('permissions expose listForOrigin et revokeForOrigin et security valide les nouveaux IPC daily-driver', async () => {
  const installPermissions = require('../permissions');
  const set = new Set(['https://meet.example media', 'https://other.example notifications']);
  const store = {
    has: k => set.has(k),
    add: k => set.add(k),
    delete: k => set.delete(k),
    values: () => set.values(),
    clear: () => set.clear()
  };
  const fakeSession = {
    setPermissionCheckHandler: () => {},
    setPermissionRequestHandler: () => {},
    setDevicePermissionHandler: () => {},
    setDisplayMediaRequestHandler: () => {}
  };
  const ctrl = installPermissions(fakeSession, () => true, async () => 'deny', store);
  assert.deepEqual(ctrl.listForOrigin('https://meet.example'), [
    { permission: 'media', label: 'Caméra et microphone', scope: 'always' }
  ]);
  assert.equal(ctrl.revokeForOrigin('https://meet.example', 'media'), true);
  assert.deepEqual(ctrl.listForOrigin('https://meet.example'), []);
  assert.equal(set.has('https://other.example notifications'), true);

  // autofillProfile clean + new IPC guards
  assert.deepEqual(
    clean('settings', { autofillProfile: { fullName: 'Alice Martin', email: 'alice@example.org', badKey: 'nope' } }),
    {}
  );
  assert.deepEqual(
    clean('settings', { autofillProfile: { fullName: 'Alice Martin', email: 'alice@example.org' } }),
    { autofillProfile: { fullName: 'Alice Martin', email: 'alice@example.org' } }
  );

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const extra = { mainFrame: { url: shellURL + '?secondary=1' }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  const seen = [];
  const g = guard(ipc, () => host, sender => sender === extra);
  for (const ch of [
    'print-guest-page', 'open-extension-popup', 'install-extension-webstore',
    'get-site-info', 'revoke-site-permission', 'clear-site-cookies',
    'fill-guest-autofill', 'open-new-window', 'page-context-command'
  ]) {
    g.on(ch, (_e, p) => seen.push([ch, p]));
  }
  const ev = { sender: host, senderFrame: host.mainFrame };
  const ev2 = { sender: extra, senderFrame: extra.mainFrame };
  ipc.emit('print-guest-page', ev, 12);
  ipc.emit('print-guest-page', ev, '12');
  ipc.emit('open-extension-popup', ev, { extId: 'abc123', x: 100, y: 40 });
  ipc.emit('open-extension-popup', ev, { extId: 'abc123', x: 100, y: 40, mode: 'options' });
  ipc.emit('open-extension-popup', ev, { extId: 'abc123', x: 100, y: 40, mode: 'invalid' });
  ipc.emit('open-extension-popup', ev, { extId: '../bad', x: 100, y: 40 });
  ipc.emit('install-extension-webstore', ev, 'abcdefghijklmnopabcdefghijklmnop');
  ipc.emit('get-site-info', ev, { url: 'https://example.org/', partition: '' });
  ipc.emit('get-site-info', ev, { url: 'file:///C:/secret', partition: '' });
  ipc.emit('revoke-site-permission', ev, { origin: 'https://example.org', permission: 'media' });
  ipc.emit('revoke-site-permission', ev, { origin: 'https://example.org', permission: 'root' });
  ipc.emit('clear-site-cookies', ev, { url: 'https://example.org/', partition: '' });
  ipc.emit('fill-guest-autofill', ev, { guestId: 12, profile: { email: 'a@b.c' } });
  ipc.emit('fill-guest-autofill', ev, { guestId: 12, profile: { bad: 'x' } });
  ipc.emit('open-new-window', ev2, { url: 'https://example.org/' });
  ipc.emit('page-context-command', ev, { action: 'replace-misspelling', guestId: 12, text: 'bonjour' });
  ipc.emit('page-context-command', ev, { action: 'add-to-dictionary', guestId: 12, text: 'Aerologie' });

  assert.deepEqual(seen.map(x => x[0]), [
    'print-guest-page',
    'open-extension-popup',
    'open-extension-popup',
    'install-extension-webstore',
    'get-site-info',
    'revoke-site-permission',
    'clear-site-cookies',
    'fill-guest-autofill',
    'open-new-window',
    'page-context-command',
    'page-context-command'
  ]);
});

test('AeroCalcEngine solves equations, polynomials, and linear systems', () => {
  const calc = require('../src/calc-engine');

  // Linear equation
  const lin = calc.solveEquation('2x + 5 = 11');
  assert.equal(lin.ok, true);
  assert.equal(lin.method, 'exact');
  assert.equal(lin.degree, 1);
  assert.equal(lin.solutions.length, 1);
  assert.equal(lin.solutions[0].exact, '3');

  // Identity & impossible
  const idEq = calc.solveEquation('x + 2 = x + 2');
  assert.equal(idEq.ok, true);
  assert.equal(idEq.kind, 'identity');
  const impEq = calc.solveEquation('x + 1 = x + 5');
  assert.equal(impEq.ok, true);
  assert.equal(impEq.kind, 'none');

  // Quadratic: 2 real roots
  const qReal = calc.solveEquation('x^2 - 5x + 6 = 0');
  assert.equal(qReal.ok, true);
  assert.equal(qReal.method, 'exact');
  assert.equal(qReal.meta.discriminant.exact, '1');
  assert.deepEqual(qReal.solutions.map(s => s.exact), ['2', '3']);
  assert.equal(qReal.meta.vertex.xExact, '5/2');

  // Quadratic: double root
  const qDbl = calc.solveEquation('x^2 - 4x + 4 = 0');
  assert.equal(qDbl.ok, true);
  assert.equal(qDbl.meta.discriminant.exact, '0');
  assert.equal(qDbl.solutions.length, 1);
  assert.equal(qDbl.solutions[0].exact, '2');

  // Quadratic: complex conjugate roots
  const qCpx = calc.solveEquation('x^2 + 1 = 0');
  assert.equal(qCpx.ok, true);
  assert.equal(qCpx.kind, 'complex');
  assert.deepEqual(qCpx.solutions.map(s => s.exact), ['i', '-i']);

  // Cubic: 3 distinct real roots (x-1)(x-2)(x-3) = x^3 - 6x^2 + 11x - 6
  const cub3 = calc.solvePolynomial([1, -6, 11, -6]);
  assert.equal(cub3.ok, true);
  assert.equal(cub3.degree, 3);
  assert.deepEqual(cub3.solutions.map(s => s.exact), ['1', '2', '3']);

  // Cubic: 1 real + 2 complex (x^3 - 1 = 0)
  const cub1 = calc.solveEquation('x^3 = 1');
  assert.equal(cub1.ok, true);
  assert.equal(cub1.method, 'exact');
  assert.equal(cub1.solutions.length, 3);
  assert.equal(cub1.solutions[0].exact, '1');
  assert.equal(cub1.solutions[1].isComplex, true);

  // Transcendental numerical equations
  const trig = calc.solveEquation('sin(x) = 0.5', { angleMode: 'DEG', min: 0, max: 180 });
  assert.equal(trig.ok, true);
  assert.equal(trig.method, 'numeric');
  assert.deepEqual(trig.solutions.map(s => s.exact), ['30', '150']);

  const expEq = calc.solveEquation('exp(x) = 1', { min: -5, max: 5 });
  assert.equal(expEq.ok, true);
  assert.equal(expEq.solutions[0].exact, '0');

  const lnEq = calc.solveEquation('ln(x) = 2', { min: 0.01, max: 20 });
  assert.equal(lnEq.ok, true);
  assert.ok(Math.abs(lnEq.solutions[0].value - Math.exp(2)) < 1e-5);

  // Pole rejection: 1/x = 0 has NO roots
  const pole = calc.solveEquation('1/x = 0', { min: -10, max: 10 });
  assert.equal(pole.ok, true);
  assert.equal(pole.kind, 'none');
  assert.equal(pole.solutions.length, 0);

  // Invalid double '='
  const bad = calc.solveEquation('x = 1 = 2');
  assert.equal(bad.ok, false);

  // Linear system 2x2 unique: x + y = 5, x - y = 1 -> (3, 2)
  const s2 = calc.solveLinearSystem([[1, 1, 5], [1, -1, 1]]);
  assert.equal(s2.ok, true);
  assert.equal(s2.kind, 'unique');
  assert.equal(s2.detExact, '-2');
  assert.deepEqual(s2.solutions.map(s => s.exact), ['3', '2']);

  // Linear system 3x3 unique
  const s3 = calc.solveLinearSystem([
    [2, 1, -1, 8],
    [-3, -1, 2, -11],
    [-2, 1, 2, -3]
  ]);
  assert.equal(s3.ok, true);
  assert.equal(s3.kind, 'unique');
  assert.deepEqual(s3.solutions.map(s => s.exact), ['2', '3', '-1']);

  // Linear system infinite & incompatible
  const sInf = calc.solveLinearSystem([[1, 2, 3], [2, 4, 6]]);
  assert.equal(sInf.ok, true);
  assert.equal(sInf.kind, 'infinite');

  const sNone = calc.solveLinearSystem([[1, 2, 3], [2, 4, 7]]);
  assert.equal(sNone.ok, true);
  assert.equal(sNone.kind, 'none');
});

test('security valide les réglages et IPC de téléchargement et de choix PDF', () => {
  assert.deepEqual(
    clean('settings', { downloadDir: 'C:\\Users\\test\\Downloads', downloadAutoOpenPopup: false }),
    { downloadDir: 'C:\\Users\\test\\Downloads', downloadAutoOpenPopup: false }
  );
  assert.deepEqual(clean('settings', { downloadDir: '' }), { downloadDir: '' });
  assert.deepEqual(clean('settings', { downloadDir: 'relative/path', downloadAutoOpenPopup: 'no' }), {});

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const seen = [];
  for (const ch of ['delete-download-file', 'remove-download-entry', 'pdf-download-decision']) {
    g.on(ch, (_e, p) => seen.push([ch, p]));
  }
  for (const ch of ['clear-downloads', 'get-download-dir', 'pick-download-dir', 'pdf-download-file']) {
    g.handle(ch, (_e, p) => seen.push([ch, p]));
  }
  const ev = { sender: host, senderFrame: host.mainFrame };
  ipc.emit('delete-download-file', ev, 'dl_12345_abc');
  ipc.emit('delete-download-file', ev, '../bad');
  ipc.emit('remove-download-entry', ev, 'dl_12345_abc');
  ipc.emit('clear-downloads', ev, undefined);
  ipc.emit('clear-downloads', ev, { bad: true });
  ipc.emit('get-download-dir', ev, undefined);
  ipc.emit('pick-download-dir', ev, undefined);
  ipc.emit('pdf-download-decision', ev, { promptId: 'pdfdl_123_abc', action: 'view' });
  ipc.emit('pdf-download-decision', ev, { promptId: 'pdfdl_123_abc', action: 'download' });
  ipc.emit('pdf-download-decision', ev, { promptId: 'pdfdl_123_abc', action: 'delete' });
  ipc.emit('pdf-download-file', ev, { bytes: new Uint8Array([1, 2, 3]), name: 'cours.pdf' });
  ipc.emit('pdf-download-file', ev, { bytes: new Uint8Array(0), name: 'vide.pdf' });
  ipc.emit('pdf-download-file', ev, { bytes: new Uint8Array([1, 2]), name: 'bad\nname.pdf' });

  assert.deepEqual(seen.map(x => x[0]), [
    'delete-download-file',
    'remove-download-entry',
    'clear-downloads',
    'get-download-dir',
    'pick-download-dir',
    'pdf-download-decision',
    'pdf-download-decision',
    'pdf-download-file'
  ]);
});

test('Les artifactName NSIS et portable sont sans espace pour correspondre à latest.yml et GitHub Releases', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const nsisName = pkg?.build?.nsis?.artifactName;
  const portableName = pkg?.build?.portable?.artifactName;
  for (const [label, val] of [['nsis.artifactName', nsisName], ['portable.artifactName', portableName]]) {
    assert.equal(typeof val, 'string', `${label} doit être défini`);
    assert.ok(val.includes('${version}'), `${label} doit inclure \${version}`);
    assert.ok(val.includes('${ext}'), `${label} doit inclure \${ext}`);
    assert.equal(/\s/.test(val), false, `${label} ne doit contenir aucun espace`);
  }
});

test('L’installateur NSIS lance le splash PowerShell sans fenêtre console ni icône barre des tâches', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
  const ps1 = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer-splash.ps1'), 'utf8');
  assert.ok(nsh.includes('CreateProcessW'), 'installer.nsh doit utiliser CreateProcessW');
  assert.ok(nsh.includes('134217728'), 'installer.nsh doit passer CREATE_NO_WINDOW (0x08000000 = 134217728)');
  assert.equal(nsh.includes('Exec \'"$SYSDIR\\WindowsPowerShell'), false, 'installer.nsh ne doit pas lancer PowerShell via Exec');
  assert.ok(ps1.includes('ShowInTaskbar="False"'), 'installer-splash.ps1 doit masquer le splash dans la barre des tâches');
  assert.ok(ps1.includes('$window.Icon'), 'installer-splash.ps1 doit définir $window.Icon');
});

test('browser-importer lit et déchiffre Login Data Chromium/Arc (v10 AES-256-GCM, ignore v20 et blacklistés)', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const { DatabaseSync } = require('node:sqlite');
  const importer = require('../browser-importer');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aero-pwd-test-'));
  try {
    const masterKey = crypto.randomBytes(32);
    const localStatePath = path.join(tmpDir, 'Local State');
    const dpapiFake = Buffer.concat([Buffer.from('DPAPI', 'latin1'), Buffer.from('fake-dpapi-blob')]);
    fs.writeFileSync(localStatePath, JSON.stringify({
      os_crypt: { encrypted_key: dpapiFake.toString('base64') }
    }));

    const encV10 = plain => {
      const nonce = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, nonce);
      const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return Buffer.concat([Buffer.from('v10', 'latin1'), nonce, ct, tag]);
    };

    const dbPath = path.join(tmpDir, 'Login Data');
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE logins (origin_url TEXT, signon_realm TEXT, username_value TEXT, password_value BLOB, blacklisted_by_user INTEGER)');
    const ins = db.prepare('INSERT INTO logins VALUES (?, ?, ?, ?, ?)');
    ins.run('https://example.org/login', 'https://example.org/', 'alice@example.org', encV10('Secret!1'), 0);
    ins.run('', 'https://www.github.com/', 'bob', encV10('GitPass!2'), 0);
    ins.run('https://example.org/other', 'https://example.org/', 'alice@example.org', encV10('DupPass!3'), 0);
    ins.run('https://blocked.test/', 'https://blocked.test/', 'nope', encV10('SkipMe!4'), 1);
    ins.run('https://appbound.test/', 'https://appbound.test/', 'eve', Buffer.concat([Buffer.from('v20', 'latin1'), crypto.randomBytes(40)]), 0);
    db.close();

    let unwrapCalled = 0;
    const unwrapKeyFn = () => { unwrapCalled++; return Buffer.from(masterKey); };

    const countRes = importer.readChromiumPasswordsSqlite([dbPath], localStatePath, {
      security: { webURL: u => /^https?:\/\//i.test(u) },
      countOnly: true,
      unwrapKeyFn
    });
    assert.equal(countRes.count, 2);
    assert.deepEqual(countRes.passwords, []);
    assert.equal(unwrapCalled, 0);

    const decRes = importer.readChromiumPasswordsSqlite([dbPath], localStatePath, {
      security: { webURL: u => /^https?:\/\//i.test(u) },
      countOnly: false,
      unwrapKeyFn
    });
    assert.equal(unwrapCalled, 1);
    assert.equal(decRes.count, 2);
    assert.deepEqual(decRes.passwords, [
      { host: 'example.org', url: 'https://example.org/login', username: 'alice@example.org', password: 'Secret!1', note: '' },
      { host: 'github.com', url: 'https://www.github.com/', username: 'bob', password: 'GitPass!2', note: '' }
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('page-events relaie les boutons souris supplémentaires (BrowserBack/Forward/Refresh et before-mouse-event)', () => {
  const host = new EventEmitter();
  host.isDestroyed = () => false;
  host.mainFrame = { url: shellURL };
  const sent = [];
  host.send = (ch, payload) => sent.push([ch, payload]);
  host.setWindowOpenHandler = () => {};
  require('../page-events')(host, new Set(), {});

  const page = new EventEmitter();
  page.id = 88;
  page.isDestroyed = () => false;
  page.getURL = () => 'https://example.org/';
  page.setWindowOpenHandler = () => {};
  page.mainFrame = { framesInSubtree: [] };
  host.emit('did-attach-webview', {}, page);

  const mkEv = () => {
    let prevented = false;
    return { preventDefault: () => { prevented = true; }, get prevented() { return prevented; } };
  };

  for (const key of ['BrowserBack', 'BrowserForward', 'BrowserRefresh']) {
    const ev = mkEv();
    page.emit('before-input-event', ev, { type: 'keyDown', key, control: false, alt: false, meta: false, shift: false, isAutoRepeat: false });
    assert.equal(ev.prevented, true);
  }
  // Ignore mouseDown (prevents double navigation), forward mouseUp back/forward
  page.emit('before-mouse-event', mkEv(), { type: 'mouseDown', button: 'back' });
  page.emit('before-mouse-event', mkEv(), { type: 'mouseUp', button: 'back' });
  page.emit('before-mouse-event', mkEv(), { type: 'mouseUp', button: 'forward' });
  page.emit('before-mouse-event', mkEv(), { type: 'mouseUp', button: 'left' });

  const navCmds = sent.filter(x => x[0] === 'mouse-nav-command').map(x => x[1]);
  assert.deepEqual(navCmds, ['back', 'forward', 'reload', 'back', 'forward']);
  page.emit('destroyed');
});

test('search-suggestions parse Google/DDG/Bing/Qwant, sécurise ses IPC et valide spellcheck + open-new-window', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ss = require('../search-suggestions');

  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('search-suggestions.js'), 'build.files doit inclure search-suggestions.js');

  assert.ok(ss.buildSuggestUrl('meteo paris', 'google').includes('suggestqueries.google.com'));
  assert.ok(ss.buildSuggestUrl('meteo', 'duckduckgo').includes('duckduckgo.com/ac'));
  assert.ok(ss.buildSuggestUrl('meteo', 'bing').includes('api.bing.com/osjson.aspx'));
  assert.ok(ss.buildSuggestUrl('meteo', 'qwant').includes('api.qwant.com/v3/suggest'));

  assert.deepEqual(
    ss.parseSuggestPayload('google', ['aero', ['aero', 'Aero Browser', 'aero browser', 'aero calc', 'aero pdf', 'aero notes', 'extra']], 'aero'),
    ['Aero Browser', 'aero calc', 'aero pdf', 'aero notes', 'extra']
  );
  assert.deepEqual(
    ss.parseSuggestPayload('qwant', { data: { items: [{ value: 'Qwant' }, { value: 'qwant maps' }, { value: 'qwant\nnews' }] } }, 'qwant'),
    ['qwant maps', 'qwant news']
  );

  // Settings validation
  assert.deepEqual(
    clean('settings', { searchSuggestionsEnabled: false, spellCheckEnabled: true, spellCheckLanguages: 'fr,en-US' }),
    { searchSuggestionsEnabled: false, spellCheckEnabled: true, spellCheckLanguages: 'fr,en-US' }
  );
  assert.deepEqual(
    clean('settings', { spellCheckLanguages: 'xx-INVALID', searchSuggestionsEnabled: 'yes' }),
    {}
  );

  // IPC guard validation
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const accepted = [];
  g.handle('search-suggestions', (_e, p) => accepted.push(['search-suggestions', p]));
  g.on('open-new-window', (_e, p) => accepted.push(['open-new-window', p]));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('search-suggestions', ev, { query: 'paris', engine: 'google' });
  ipc.emit('search-suggestions', ev, { query: 'paris', engine: 'evil' });
  ipc.emit('search-suggestions', ev, { query: '   ', engine: 'google' });
  ipc.emit('open-new-window', ev, { url: 'https://example.org/', x: 300, y: 200, private: true });
  ipc.emit('open-new-window', ev, { url: 'aero:calculatrice', x: 100, y: 100 });
  ipc.emit('open-new-window', ev, { url: 'javascript:alert(1)' });
  ipc.emit('open-new-window', ev, { url: 'https://example.org/', x: 999999, y: 0 });

  assert.equal(accepted.length, 3);
  assert.deepEqual(accepted.map(x => x[0]), ['search-suggestions', 'open-new-window', 'open-new-window']);
});

test('page-translator traduit par lots (dict-chrome-ex multi-q), gère le fallback gtx, les erreurs et sécurise ses IPC', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pt = require('../page-translator');

  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('page-translator.js'), 'build.files doit inclure page-translator.js');

  assert.equal(pt.normalizeTargetLang('es'), 'es');
  assert.equal(pt.normalizeTargetLang('invalid'), 'fr');

  assert.deepEqual(
    pt.parseTranslateResponse([[['Bonjour ', 'Hello ', null, null], ['le monde', 'world', null, null]], null, 'en']),
    { text: 'Bonjour le monde', detectedLang: 'en' }
  );
  assert.deepEqual(pt.parseTranslateResponse({ bad: true }), { text: '', detectedLang: '' });

  assert.deepEqual(
    pt.parseDictBatchResponse([['Bonjour', 'en'], ['Monde', 'en'], ['Hola', 'es']], 3),
    { translations: ['Bonjour', 'Monde', 'Hola'], detectedLang: 'en' }
  );
  assert.deepEqual(
    pt.parseDictBatchResponse(['Bonjour', 'Monde'], 2),
    { translations: ['Bonjour', 'Monde'], detectedLang: '' }
  );
  assert.equal(pt.parseDictBatchResponse([['Seul', 'en']], 2), null);

  const batches = pt.packTextBatches(['First\nline', '  ', 'Second', 'Third'], { maxItems: 2, maxChars: 100 });
  assert.equal(batches.length, 2);
  assert.deepEqual(batches[0], [{ index: 0, text: 'First line' }, { index: 2, text: 'Second' }]);
  assert.deepEqual(batches[1], [{ index: 3, text: 'Third' }]);

  const makeMockRequest = responder => (url, opts, cb) => {
    const req = new EventEmitter();
    req.written = '';
    req.write = chunk => { req.written += chunk.toString('utf8'); };
    req.destroy = () => {};
    req.end = () => {
      const qs = new URLSearchParams(req.written).getAll('q');
      const out = responder(qs, url, opts);
      if (out.error) {
        req.emit('error', new Error(out.error));
        return;
      }
      const res = new EventEmitter();
      res.statusCode = out.statusCode || 200;
      res.setEncoding = () => {};
      res.resume = () => {};
      cb(res);
      res.emit('data', JSON.stringify(out.body));
      res.emit('end');
    };
    return req;
  };

  // 1. Primary: native multi-q dict-chrome-ex batching
  const dictUrls = [];
  const normalRes = await pt.translateTexts(['Hello', 'World'], 'fr', {
    requestImpl: makeMockRequest((qs, url) => {
      dictUrls.push(url);
      return { body: qs.map(item => [`TR(${item})`, 'en']) };
    })
  });
  assert.equal(normalRes.ok, true);
  assert.equal(normalRes.detectedLang, 'en');
  assert.equal(normalRes.targetLang, 'fr');
  assert.deepEqual(normalRes.translations, ['TR(Hello)', 'TR(World)']);
  assert.ok(dictUrls[0].includes('clients5.google.com/translate_a/t?client=dict-chrome-ex'));

  // 2. Fallback to gtx when dict-chrome-ex returns HTTP 429 (with line-count mismatch -> per-item fallback)
  const gtxCalls = [];
  const fallbackRes = await pt.translateTexts(['One', 'Two'], 'fr', {
    requestImpl: makeMockRequest((qs, url) => {
      if (url.includes('clients5.google.com')) {
        return { statusCode: 429, body: {} };
      }
      const q = qs[0] || '';
      gtxCalls.push(q);
      if (q.includes('\n')) {
        return { body: [[['Merged single line']], null, 'en'] };
      }
      return { body: [[[`FR:${q}`]], null, 'en'] };
    })
  });
  assert.equal(fallbackRes.ok, true);
  assert.deepEqual(fallbackRes.translations, ['FR:One', 'FR:Two']);
  assert.equal(gtxCalls.length, 3);

  // 3. Offline error handling when both endpoints fail
  const errRes = await pt.translateTexts(['Hello'], 'fr', {
    requestImpl: makeMockRequest(() => ({ error: 'ENOTFOUND' }))
  });
  assert.equal(errRes.ok, false);
  assert.ok(errRes.error);

  // 4. Snippet helper via dict-chrome-ex
  const snipRes = await pt.translateTextSnippet('Good morning', 'es', {
    requestImpl: makeMockRequest((qs, url) => {
      assert.ok(url.includes('clients5.google.com/translate_a/t?client=dict-chrome-ex'));
      return { body: [[`ES:${qs[0]}`, 'en']] };
    })
  });
  assert.deepEqual(snipRes, { ok: true, text: 'ES:Good morning', detectedLang: 'en', targetLang: 'es' });

  // Settings & IPC guard validation
  assert.deepEqual(clean('settings', { translateTargetLang: 'de' }), { translateTargetLang: 'de' });
  assert.deepEqual(clean('settings', { translateTargetLang: 'xx' }), {});

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const accepted = [];
  g.handle('translate-guest-page', (_e, p) => accepted.push(['translate-guest-page', p]));
  g.handle('restore-guest-translation', (_e, p) => accepted.push(['restore-guest-translation', p]));
  g.handle('translate-text', (_e, p) => accepted.push(['translate-text', p]));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('translate-guest-page', ev, { guestId: 12, targetLang: 'fr' });
  ipc.emit('translate-guest-page', ev, { guestId: '12', targetLang: 'fr' });
  ipc.emit('translate-guest-page', ev, { guestId: 12, targetLang: 'zz' });
  ipc.emit('restore-guest-translation', ev, { guestId: 12, mode: 'original' });
  ipc.emit('restore-guest-translation', ev, { guestId: 12, mode: 'translated' });
  ipc.emit('restore-guest-translation', ev, { guestId: 12, mode: 'evil' });
  ipc.emit('translate-text', ev, { text: 'Hello world', targetLang: 'fr' });
  ipc.emit('translate-text', ev, { text: '   ', targetLang: 'fr' });
  ipc.emit('translate-text', ev, { text: 'Hello', targetLang: 'invalid' });

  assert.equal(accepted.length, 4);
  assert.deepEqual(accepted.map(x => x[0]), [
    'translate-guest-page',
    'restore-guest-translation',
    'restore-guest-translation',
    'translate-text'
  ]);
});

test('HTTPS-Only exempte les adresses locales/LAN, valide ses IPC et buildBookmarksHtml génère un export Netscape sûr', () => {
  const security = require('../security');
  const imp = require('../browser-importer');

  // HTTPS-Only upgrades public HTTP only
  assert.equal(security.upgradeHttpToHttps('http://example.com/path?a=1'), 'https://example.com/path?a=1');
  assert.equal(security.upgradeHttpToHttps('http://localhost:3000/'), null);
  assert.equal(security.upgradeHttpToHttps('http://127.0.0.1:8080/api'), null);
  assert.equal(security.upgradeHttpToHttps('http://[::1]:5173/'), null);
  assert.equal(security.upgradeHttpToHttps('http://192.168.1.10/'), null);
  assert.equal(security.upgradeHttpToHttps('http://10.0.0.5/'), null);
  assert.equal(security.upgradeHttpToHttps('http://172.16.0.1/'), null);
  assert.equal(security.upgradeHttpToHttps('http://printer.local/'), null);
  assert.equal(security.upgradeHttpToHttps('https://example.com/'), null);
  assert.equal(security.upgradeHttpToHttps('file:///C:/test.html'), null);

  // Settings & IPC guard validation
  assert.deepEqual(security.clean('settings', { httpsOnlyEnabled: true }), { httpsOnlyEnabled: true });
  assert.deepEqual(security.clean('settings', { httpsOnlyEnabled: 'yes' }), {});

  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const accepted = [];
  g.handle('export-bookmarks-html', (_e, p) => accepted.push(p));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('export-bookmarks-html', ev, { spaces: [], folders: [], tabs: [] });
  ipc.emit('export-bookmarks-html', ev, { spaces: 'bad', folders: [], tabs: [] });
  ipc.emit('export-bookmarks-html', ev, null);
  assert.equal(accepted.length, 1);

  // Netscape HTML Bookmarks Export
  const html = imp.buildBookmarksHtml({
    spaces: [{ name: 'Travail & <Dev>' }],
    folders: [
      { id: 'f1', name: 'Docs', space: 0 },
      { id: 'f2', name: 'JS', space: 0, parentId: 'f1' }
    ],
    tabs: [
      { id: 't_fav', favorite: true, title: 'GitHub "Home"', url: 'https://github.com/', space: 0 },
      { id: 't_bad', favorite: true, title: 'XSS', url: 'javascript:alert(1)', space: 0 },
      { id: 't_sub', pinned: true, folderId: 'f2', title: 'MDN <Ref>', url: 'https://developer.mozilla.org/', space: 0 },
      { id: 't_root', pinned: true, title: 'Linear', url: 'https://linear.app/', space: 0 }
    ]
  });
  assert.ok(html.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>'));
  assert.ok(html.includes('Favoris Aero'));
  assert.ok(html.includes('Travail &amp; &lt;Dev&gt;'));
  assert.ok(html.includes('GitHub &quot;Home&quot;'));
  assert.ok(html.includes('MDN &lt;Ref&gt;'));
  assert.ok(html.includes('https://developer.mozilla.org/'));
  assert.ok(html.includes('https://linear.app/'));
  assert.ok(!html.includes('javascript:alert(1)'));
});

test('Features 1-7: QR Code hors-ligne, whitelist Shield, clear sélectif, auto-translate, capture complète et raccourcis custom', () => {
  const security = require('../security');
  const qr = require('../src/qr-code');

  // 1. Offline QR Code encoder (short, medium, long URLs + error guards)
  for (const url of [
    'https://example.com',
    'https://github.com/RayanBHS/Aero/releases/tag/v2.1.8?ref=qr_share&source=desktop&mode=full',
    'https://example.org/' + 'a'.repeat(200)
  ]) {
    const m = qr.encodeQrMatrix(url);
    assert.ok(m && m.version >= 1 && m.version <= 10);
    assert.equal(m.size, m.version * 4 + 17);
    assert.equal(m.modules.length, m.size * m.size);
    // Top-left finder corner must be dark (0,0), separator (7,0) light
    assert.equal(m.modules[0], 1);
    assert.equal(m.modules[7 * m.size], 0);
    // Dark module at (4*v + 9, 8) must be dark
    assert.equal(m.modules[(4 * m.version + 9) * m.size + 8], 1);
  }
  assert.equal(qr.encodeQrMatrix(''), null);
  assert.equal(qr.encodeQrMatrix('x'.repeat(300)), null);

  // 2. Settings validators
  const validSettings = security.clean('settings', {
    adBlockWhitelist: ['example.com', 'sub.site.fr'],
    translateAutoDetectEnabled: false,
    translateAlwaysHosts: ['bbc.com'],
    translateNeverHosts: ['github.com'],
    customShortcuts: { 'translate-page': 'Ctrl+Alt+T', 'command-bar': 'Ctrl+K' }
  });
  assert.deepEqual(validSettings, {
    adBlockWhitelist: ['example.com', 'sub.site.fr'],
    translateAutoDetectEnabled: false,
    translateAlwaysHosts: ['bbc.com'],
    translateNeverHosts: ['github.com'],
    customShortcuts: { 'translate-page': 'Ctrl+Alt+T', 'command-bar': 'Ctrl+K' }
  });
  const badSettings = security.clean('settings', {
    adBlockWhitelist: ['https://bad url!'],
    translateAlwaysHosts: 'not-an-array',
    customShortcuts: { 'INVALID KEY': 'Ctrl+T' }
  });
  assert.deepEqual(badSettings, {});

  // 3. IPC guards
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const accepted = [];
  g.handle('clear-browsing-data', (_e, p) => accepted.push(['clear', p]));
  g.handle('detect-guest-language', (_e, p) => accepted.push(['lang', p]));
  g.handle('capture-full-page', (_e, p) => accepted.push(['shot', p]));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('clear-browsing-data', ev, undefined);
  ipc.emit('clear-browsing-data', ev, { range: '1h', cache: true, cookies: false, permissions: false });
  ipc.emit('clear-browsing-data', ev, { range: '99y' });
  ipc.emit('detect-guest-language', ev, 42);
  ipc.emit('detect-guest-language', ev, '42');
  ipc.emit('capture-full-page', ev, 42);
  ipc.emit('capture-full-page', ev, null);
  assert.equal(accepted.length, 4);

  // 4. Custom shortcut forwarding in page-events.js
  const attachPageEvents = require('../page-events');
  attachPageEvents.setCustomShortcuts({ 'translate-page': 'Ctrl+Alt+T' });
  const winHost = new EventEmitter();
  winHost.isDestroyed = () => false;
  winHost.mainFrame = { url: shellURL };
  const sent = [];
  winHost.send = (ch, p) => sent.push([ch, p]);
  winHost.setWindowOpenHandler = () => {};
  attachPageEvents(winHost);
  const page = new EventEmitter();
  page.id = 91;
  page.isDestroyed = () => false;
  page.getURL = () => 'https://example.org/';
  page.setWindowOpenHandler = () => {};
  page.executeJavaScriptInIsolatedWorld = async () => [];
  winHost.emit('did-attach-webview', {}, page);
  let prevented = false;
  page.emit('before-input-event', { preventDefault: () => { prevented = true; } }, {
    type: 'keyDown', key: 'T', control: true, alt: true, shift: false, meta: false, isAutoRepeat: false
  });
  assert.equal(prevented, true);
  assert.ok(sent.some(([ch, p]) => ch === 'page-shortcut' && p.key === 'custom:translate-page'));
  attachPageEvents.setCustomShortcuts({});
  page.emit('destroyed');
});

test('Aérologie Trio: weather-service (Open-Meteo), ICO binaire, shortcuts CLI et IPC guard', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const weather = require('../weather-service');
  const shortcuts = require('../aerologie-shortcuts');
  const trio = require('../src/aerologie-trio');

  // 1. package.json build.files includes weather-service.js
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('weather-service.js'), 'build.files doit inclure weather-service.js');

  // 2. CLI parser recognizes chrono, images, meteo
  assert.equal(shortcuts.parseCliAerologieApp(['exe', '--aero-app=chrono'])?.id, 'chrono');
  assert.equal(shortcuts.parseCliAerologieApp(['exe', '--aero-app=images'])?.id, 'images');
  assert.equal(shortcuts.parseCliAerologieApp(['exe', '--aero-app=meteo'])?.id, 'meteo');

  // 3. WMO weather descriptions
  assert.deepEqual(weather.describeWmoCode(0), { label: 'Ciel dégagé', icon: 'sun' });
  assert.deepEqual(weather.describeWmoCode(95), { label: 'Orage', icon: 'storm' });
  assert.deepEqual(weather.describeWmoCode(999), { label: 'Variable', icon: 'cloud' });

  // 4. Mocked Open-Meteo geocoding & forecast
  const makeMockGet = responder => (url, _opts, cb) => {
    const req = new EventEmitter();
    req.destroy = () => {};
    const out = responder(url);
    if (out.error) {
      queueMicrotask(() => req.emit('error', new Error(out.error)));
      return req;
    }
    const res = new EventEmitter();
    res.statusCode = out.statusCode || 200;
    res.setEncoding = () => {};
    res.resume = () => {};
    queueMicrotask(() => {
      cb(res);
      res.emit('data', JSON.stringify(out.body));
      res.emit('end');
    });
    return req;
  };

  const cityRes = await weather.searchCities('Lyon', {
    requestImpl: makeMockGet(url => {
      assert.ok(url.includes('geocoding-api.open-meteo.com'));
      return {
        body: { results: [{ name: 'Lyon', admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.75, longitude: 4.85 }] }
      };
    })
  });
  assert.equal(cityRes.ok, true);
  assert.equal(cityRes.results.length, 1);
  assert.equal(cityRes.results[0].name, 'Lyon');

  const fcRes = await weather.fetchForecast(48.85, 2.35, {
    requestImpl: makeMockGet(url => {
      assert.ok(url.includes('api.open-meteo.com/v1/forecast'));
      return {
        body: {
          timezone: 'Europe/Paris',
          current: { time: '2026-12-29T15:00', temperature_2m: 9.4, apparent_temperature: 7.1, relative_humidity_2m: 68, wind_speed_10m: 14.2, weather_code: 2, is_day: 1 },
          hourly: {
            time: ['2026-12-29T14:00', '2026-12-29T15:00', '2026-12-29T16:00'],
            temperature_2m: [9, 9.4, 8.8],
            weather_code: [3, 2, 61],
            precipitation_probability: [10, 20, 65],
            uv_index: [1.2, 0.8, 0.2]
          },
          daily: {
            time: ['2026-12-29', '2026-12-30'],
            temperature_2m_min: [4.1, 3.0],
            temperature_2m_max: [10.6, 8.9],
            weather_code: [2, 61],
            precipitation_probability_max: [20, 80],
            uv_index_max: [1.5, 0.9]
          }
        }
      };
    })
  });
  assert.equal(fcRes.ok, true);
  assert.equal(fcRes.current.temp, 9);
  assert.equal(fcRes.current.label, 'Partiellement nuageux');
  assert.equal(fcRes.hourly[0].time, '2026-12-29T15:00');
  assert.equal(fcRes.daily.length, 2);

  // Offline error handling
  const errFc = await weather.fetchForecast(48.85, 2.35, {
    requestImpl: makeMockGet(() => ({ error: 'ENOTFOUND' }))
  });
  assert.equal(errFc.ok, false);

  // 5. ICO header builder in aerologie-trio.js
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const ico = trio.buildIcoFromSinglePng(fakePng, 128);
  assert.equal(ico.length, 22 + fakePng.length);
  assert.equal(ico[0], 0);
  assert.equal(ico[2], 1); // type ICO
  assert.equal(ico[4], 1); // count 1
  assert.equal(ico[6], 128);
  assert.equal(ico[7], 128);

  // 6. IPC guard validation for weather & new appIds
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  const accepted = [];
  g.handle('weather-search', (_e, p) => accepted.push(['ws', p]));
  g.handle('weather-forecast', (_e, p) => accepted.push(['wf', p]));
  g.handle('launch-aerologie-window', (_e, p) => accepted.push(['lw', p]));
  const ev = { sender: host, senderFrame: host.mainFrame };

  ipc.emit('weather-search', ev, { query: 'Paris' });
  ipc.emit('weather-search', ev, { query: 'a' });
  ipc.emit('weather-forecast', ev, { lat: 48.85, lon: 2.35 });
  ipc.emit('weather-forecast', ev, { lat: 120, lon: 2.35 });
  ipc.emit('launch-aerologie-window', ev, { appId: 'chrono' });
  ipc.emit('launch-aerologie-window', ev, { appId: 'images' });
  ipc.emit('launch-aerologie-window', ev, { appId: 'meteo' });
  assert.equal(accepted.length, 5);
});

test('meteo-globe latLonToVec3 produit des vecteurs unitaires et weather-service expose vent/pression/visibilité/soleil', async () => {
  const globe = require('../src/meteo-globe');
  const weather = require('../weather-service');

  const checkUnit = (lat, lon, expected) => {
    const [x, y, z] = globe.latLonToVec3(lat, lon);
    const len = Math.hypot(x, y, z);
    assert.ok(Math.abs(len - 1) < 1e-9, `Norme non unitaire pour (${lat}, ${lon}): ${len}`);
    if (expected) {
      assert.ok(Math.abs(x - expected[0]) < 1e-6);
      assert.ok(Math.abs(y - expected[1]) < 1e-6);
      assert.ok(Math.abs(z - expected[2]) < 1e-6);
    }
  };
  checkUnit(0, 0, [0, 0, 1]);
  checkUnit(90, 0, [0, 1, 0]);
  checkUnit(-90, 0, [0, -1, 0]);
  checkUnit(48.85, 2.35);

  const sunPos = globe.getUtcSunLatLon(new Date('2026-06-21T12:00:00Z'));
  assert.ok(Number.isFinite(sunPos.lat) && sunPos.lat >= -24 && sunPos.lat <= 24);
  assert.ok(Math.abs(sunPos.lon) < 1);

  const mockGet = (_url, _opts, cb) => {
    const res = new EventEmitter();
    res.statusCode = 200;
    res.setEncoding = () => {};
    res.resume = () => {};
    queueMicrotask(() => {
      cb(res);
      res.emit('data', JSON.stringify({
        timezone: 'Europe/Paris',
        current: {
          time: '2026-12-29T15:00',
          temperature_2m: 11.2,
          apparent_temperature: 9.0,
          relative_humidity_2m: 74,
          wind_speed_10m: 15.6,
          wind_direction_10m: 225.4,
          surface_pressure: 1018.7,
          visibility: 12400,
          weather_code: 3,
          is_day: 1
        },
        hourly: {
          time: ['2026-12-29T15:00'],
          temperature_2m: [11.2],
          weather_code: [3],
          precipitation_probability: [15],
          uv_index: [1.1]
        },
        daily: {
          time: ['2026-12-29'],
          temperature_2m_min: [7.4],
          temperature_2m_max: [12.1],
          weather_code: [3],
          precipitation_probability_max: [20],
          uv_index_max: [1.2],
          sunrise: ['2026-12-29T08:42'],
          sunset: ['2026-12-29T17:01']
        }
      }));
      res.emit('end');
    });
    return { on() {}, destroy() {} };
  };
  const fc = await weather.fetchForecast(48.8566, 2.3522, { requestImpl: mockGet });
  assert.equal(fc.ok, true);
  assert.equal(fc.current.windDir, 225);
  assert.equal(fc.current.pressure, 1019);
  assert.equal(fc.current.visibilityKm, 12.4);
  assert.equal(fc.daily[0].sunrise, '2026-12-29T08:42');
  assert.equal(fc.daily[0].sunset, '2026-12-29T17:01');
});

test('weather-locate (GeoJS + fallback ipwho.is), garde IPC et carteOptique Jamal liquid glass', async () => {
  const weather = require('../weather-service');
  const lg = require('../src/liquid-glass');

  // 1. Primary GeoJS geolocation
  const makeReq = responder => (url, _opts, cb) => {
    const out = responder(url);
    const res = new EventEmitter();
    res.statusCode = out.status || 200;
    res.setEncoding = () => {};
    res.resume = () => {};
    queueMicrotask(() => {
      if (out.error) { req.emit('error', new Error(out.error)); return; }
      cb(res);
      res.emit('data', JSON.stringify(out.body));
      res.emit('end');
    });
    const req = new EventEmitter();
    req.destroy = () => {};
    return req;
  };

  const primary = await weather.locateCurrentCity({
    requestImpl: makeReq(url => {
      assert.ok(url.includes('get.geojs.io'));
      return { body: { city: 'Créteil', country: 'France', latitude: '48.79', longitude: '2.47' } };
    })
  });
  assert.equal(primary.ok, true);
  assert.equal(primary.city.name, 'Créteil');
  assert.equal(primary.city.isCurrentLocation, true);

  // 2. Fallback to ipwho.is when GeoJS fails
  const fallback = await weather.locateCurrentCity({
    requestImpl: makeReq(url => {
      if (url.includes('get.geojs.io')) return { error: 'ECONNRESET' };
      return { body: { success: true, city: 'Lyon', country: 'France', latitude: 45.75, longitude: 4.85 } };
    })
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.city.name, 'Lyon');

  // 3. Offline error
  const fail = await weather.locateCurrentCity({ requestImpl: makeReq(() => ({ error: 'ENOTFOUND' })) });
  assert.equal(fail.ok, false);

  // 4. IPC guard accepts undefined and rejects payloads
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  let locCalls = 0;
  g.handle('weather-locate', () => { locCalls++; });
  const ev = { sender: host, senderFrame: host.mainFrame };
  ipc.emit('weather-locate', ev, undefined);
  ipc.emit('weather-locate', ev, { spoof: true });
  assert.equal(locCalls, 1);

  // 5. Jamal carteOptique optical displacement map & mountSlidingLens export
  assert.equal(typeof lg.mountSlidingLens, 'function');
  const W = 40;
  const H = 24;
  const map = lg.carteOptique(W, H, 12);
  assert.equal(map.length, W * H * 4);
  const centerIdx = (Math.floor(H / 2) * W + Math.floor(W / 2)) * 4;
  assert.equal(map[centerIdx], 128);
  assert.equal(map[centerIdx + 1], 128);
  assert.equal(map[centerIdx + 3], 255);

  // 6. Bundled offline NASA Blue Marble textures present
  const nodeFs = require('node:fs');
  const nodePath = require('node:path');
  for (const name of ['day.jpg', 'night.png', 'specular.jpg', 'normal.jpg', 'clouds.png']) {
    const stat = nodeFs.statSync(nodePath.join(__dirname, '..', 'assets', 'earth', name));
    assert.ok(stat.size > 100000, `Texture manquante ou trop petite: ${name} (${stat.size} bytes)`);
  }
});

test('resolveFaviconForUrl n’envoie le Referer qu’en same-origin et sans chemin sensible', async () => {
  const { resolveFaviconForUrl } = require('../page-events');
  const pngBuf = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const calls = [];
  const ses = {
    isPersistent: () => true,
    getStoragePath: () => 'test-partition',
    async fetch(url, opts) {
      calls.push({ url, opts });
      if (url === 'https://example.test/favicon.ico') {
        return { ok: false, status: 404 };
      }
      if (url.startsWith('https://www.google.com/s2/favicons?')) {
        return {
          ok: true,
          headers: { get: name => (String(name).toLowerCase() === 'content-type' ? 'image/png' : '') },
          arrayBuffer: async () => pngBuf.buffer.slice(pngBuf.byteOffset, pngBuf.byteOffset + pngBuf.byteLength)
        };
      }
      return { ok: false, status: 404 };
    }
  };

  const dataUrl = await resolveFaviconForUrl(ses, 'https://example.test/private/path?token=secret');
  assert.ok(typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png;base64,'));

  const sameOriginCall = calls.find(c => c.url === 'https://example.test/favicon.ico');
  assert.ok(sameOriginCall, 'Devrait tenter /favicon.ico en premier');
  assert.equal(sameOriginCall.opts.headers.Referer, 'https://example.test/');
  assert.equal(sameOriginCall.opts.referrerPolicy, undefined);

  const crossOriginCall = calls.find(c => c.url.startsWith('https://www.google.com/s2/favicons?'));
  assert.ok(crossOriginCall, 'Devrait basculer sur Google s2/favicons');
  assert.equal(crossOriginCall.opts.headers.Referer, undefined);
  assert.equal(crossOriginCall.opts.referrerPolicy, 'no-referrer');
});

test('image-save-file, image-copy-clipboard, image-read-file et image-read-clipboard valident strictement leurs IPC', () => {
  const host = { mainFrame: { url: shellURL }, isDestroyed: () => false };
  const ipc = new EventEmitter();
  ipc.handle = (ch, fn) => ipc.on(ch, fn);
  const g = guard(ipc, () => host);
  let saves = 0;
  let copies = 0;
  let reads = 0;
  let clipReads = 0;
  g.handle('image-save-file', () => { saves++; });
  g.handle('image-copy-clipboard', () => { copies++; });
  g.handle('image-read-file', () => { reads++; });
  g.handle('image-read-clipboard', () => { clipReads++; });
  const ev = { sender: host, senderFrame: host.mainFrame };
  const bytes = new Uint8Array([137, 80, 78, 71]);

  // Valid payloads
  ipc.emit('image-save-file', ev, { bytes, defaultName: 'photo.webp', ext: 'webp', saveAs: true });
  ipc.emit('image-save-file', ev, { bytes, defaultName: 'icone.ico', ext: 'ico', saveAs: false });
  ipc.emit('image-copy-clipboard', ev, { bytes });
  ipc.emit('image-read-file', ev, { filePath: 'C:\\Users\\test\\photo.png' });
  ipc.emit('image-read-file', ev, { filePath: 'C:\\Users\\test\\export.webp' });
  ipc.emit('image-read-clipboard', ev, undefined);

  // Rejected payloads
  ipc.emit('image-save-file', ev, { bytes: new Uint8Array([]), ext: 'png' });
  ipc.emit('image-save-file', ev, { bytes, defaultName: 'bad.exe', ext: 'exe' });
  ipc.emit('image-save-file', ev, { bytes, defaultName: 'bad\nname.png', ext: 'png' });
  ipc.emit('image-save-file', ev, { bytes, saveAs: 'yes' });
  ipc.emit('image-copy-clipboard', ev, { bytes: new Uint8Array([]) });
  ipc.emit('image-copy-clipboard', ev, { bytes: 'not-bytes' });
  ipc.emit('image-read-file', ev, { filePath: 'C:\\Users\\test\\evil.exe' });
  ipc.emit('image-read-file', ev, { filePath: 'C:\\Users\\test\\bad\n.png' });
  ipc.emit('image-read-clipboard', ev, { extra: true });

  assert.equal(saves, 2);
  assert.equal(copies, 1);
  assert.equal(reads, 2);
  assert.equal(clipReads, 1);
});

test('main.js importe webContents, teste isBlocked avant adBlockWhitelist et resolveFaviconForUrl déduplique les appels simultanés', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const electronImport = mainSrc.match(/const\s*\{([^}]+)\}\s*=\s*require\(['"]electron['"]\)/);
  assert.ok(electronImport && /\bwebContents\b/.test(electronImport[1]), 'main.js doit importer webContents depuis electron');

  const reqHandlerStart = mainSrc.indexOf('ses.webRequest.onBeforeRequest(');
  const reqHandlerSlice = mainSrc.slice(reqHandlerStart, reqHandlerStart + 1200);
  const blockedIdx = reqHandlerSlice.indexOf('isBlocked(details.url)');
  const whitelistIdx = reqHandlerSlice.indexOf('adBlockWhitelist.size');
  assert.ok(blockedIdx > 0 && whitelistIdx > blockedIdx, 'isBlocked(details.url) doit être vérifié avant adBlockWhitelist.size');

  const { resolveFaviconForUrl } = require('../page-events');
  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  let fetchCount = 0;
  const ses = {
    isPersistent: () => false,
    fetch: async () => {
      fetchCount++;
      await new Promise(r => setTimeout(r, 40));
      return {
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => tinyPng
      };
    }
  };
  const results = await Promise.all([
    resolveFaviconForUrl(ses, 'https://dedup-test.example/a'),
    resolveFaviconForUrl(ses, 'https://dedup-test.example/b'),
    resolveFaviconForUrl(ses, 'https://dedup-test.example/c'),
    resolveFaviconForUrl(ses, 'https://dedup-test.example/d')
  ]);
  assert.equal(fetchCount, 1, '4 appels simultanés pour la même origine doivent déclencher 1 seul ses.fetch');
  for (const r of results) {
    assert.ok(typeof r === 'string' && r.startsWith('data:image/png;base64,'));
  }
});

test('occlusion offscreen-tab, filtre types onBeforeRequest, setMaxListeners(0) et idempotence did-attach-webview', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  // 1. CSS background-tab occlusion (skips transition hold and keep-active tabs)
  const contentCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'content.css'), 'utf8');
  assert.match(
    contentCss,
    /webview\.offscreen-tab:not\(\.is-transition-hold\):not\(\.is-keep-active-webview\)\s*\{[^}]*visibility\s*:\s*hidden\s*!important/
  );

  // 2. onBeforeRequest uses explicit valid Electron WebRequestFilter types excluding stylesheet, font, and media from JS IPC
  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  const reqIdx = mainSrc.indexOf('const filter = blockActive');
  assert.ok(reqIdx > 0, 'main.js doit définir le filtre types pour onBeforeRequest');
  const reqBlock = mainSrc.slice(reqIdx, reqIdx + 500);
  assert.match(reqBlock, /types:\s*httpsOnlyEnabled/);
  assert.doesNotMatch(reqBlock, /'stylesheet'|'font'|'media'/);
  const validElectronTypes = new Set(['mainFrame', 'subFrame', 'stylesheet', 'script', 'image', 'font', 'object', 'xhr', 'ping', 'cspReport', 'media', 'webSocket']);
  const typeArrays = [...reqBlock.matchAll(/types:\s*(?:httpsOnlyEnabled\s*\?\s*(\[[^\]]+\])\s*:\s*(\[[^\]]+\])|(\[[^\]]+\]))/g)];
  assert.ok(typeArrays.length >= 2, 'Les filtres types de onBeforeRequest doivent être présents');
  for (const m of typeArrays) {
    for (const arrText of [m[1], m[2], m[3]].filter(Boolean)) {
      for (const lit of arrText.matchAll(/'([^']+)'/g)) {
        assert.ok(validElectronTypes.has(lit[1]), `Type WebRequestFilter invalide: ${lit[1]}`);
      }
    }
  }

  // 3. attachPageEvents calls host.setMaxListeners(0) and ignores duplicate did-attach-webview for same guest
  const attachPageEvents = require('../page-events');
  const host = new EventEmitter();
  let maxListenersVal = -1;
  host.setMaxListeners = n => { maxListenersVal = n; return host; };
  host.setWindowOpenHandler = () => {};
  host.isDestroyed = () => false;
  host.send = () => {};
  attachPageEvents(host, new Set(), {});
  assert.equal(maxListenersVal, 0, 'host.setMaxListeners(0) doit être appelé');

  const page = new EventEmitter();
  page.id = 909;
  page.isDestroyed = () => false;
  page.getURL = () => 'https://example.org/';
  page.setWindowOpenHandler = () => {};
  page.mainFrame = { framesInSubtree: [] };
  host.emit('did-attach-webview', {}, page);
  const countAfterFirst = page.listenerCount('did-stop-loading');
  host.emit('did-attach-webview', {}, page);
  const countAfterSecond = page.listenerCount('did-stop-loading');
  assert.equal(countAfterSecond, countAfterFirst, 'did-attach-webview ne doit pas dupliquer les listeners sur le même guest');
  page.emit('destroyed');
});

test('persistence retire les favicons data: de l’historique, debounce >= 1000ms et main.js évite enable-zero-copy sous Windows', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const persSrc = fs.readFileSync(path.join(rootDir, 'src', 'persistence.js'), 'utf8');
  assert.match(persSrc, /h\.favicon\.startsWith\('data:'\)/);
  assert.match(persSrc, /scheduleSave\('save-history',[\s\S]*?,\s*1200\)/);
  assert.match(persSrc, /scheduleSave\('save-tabs',[\s\S]*?,\s*1200\)/);

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.match(mainSrc, /function compactHistoryEntries\(/);
  assert.match(mainSrc, /if\s*\(compacted\)\s*saveSnapshot\(historyPath,\s*list\)/);
  assert.match(mainSrc, /hardwareAcceleration\s*&&\s*process\.platform\s*!==\s*'win32'/);
  assert.doesNotMatch(mainSrc, /cloneCachedJson/);
});

test('security valide startupBehavior (ntp, clean, restore) et rejette toute autre valeur', () => {
  assert.deepEqual(clean('settings', { startupBehavior: 'ntp' }), { startupBehavior: 'ntp' });
  assert.deepEqual(clean('settings', { startupBehavior: 'clean' }), { startupBehavior: 'clean' });
  assert.deepEqual(clean('settings', { startupBehavior: 'restore' }), { startupBehavior: 'restore' });
  assert.deepEqual(clean('settings', { startupBehavior: 'invalid' }), {});
});

test('chrono tourne en arrière-plan sans throttling et notifie l’hôte avec la nouvelle sonnerie', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const pageEventsSrc = fs.readFileSync(path.join(rootDir, 'page-events.js'), 'utf8');
  assert.match(pageEventsSrc, /appId === 'chrono'[\s\S]*?setBackgroundThrottling\(false\)/);

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.match(mainSrc, /backgroundThrottling:\s*meta\.id !== 'chrono'/);

  const trioSrc = fs.readFileSync(path.join(rootDir, 'src', 'aerologie-trio.js'), 'utf8');
  assert.match(trioSrc, /function playAlarmPhrase\(/);
  assert.match(trioSrc, /const checkDeadlines = \(\) =>/);
  assert.match(trioSrc, /const syncBackgroundWatch = \(\) =>/);
  assert.match(trioSrc, /notifyHost\?\.\('aerologie-toast'/);
  assert.match(trioSrc, /tmEndAt = now \+ tmRemainingMs/);
  assert.match(trioSrc, /ctx\.state === 'running'/);
  assert.match(trioSrc, /e\.ctrlKey \|\| e\.metaKey \|\| e\.altKey \|\| e\.repeat/);

  const uiSrc = fs.readFileSync(path.join(rootDir, 'tests', 'ui.js'), 'utf8');
  assert.match(uiSrc, /web-contents-created[\s\S]*?setAudioMuted\(true\)/);

  const aeroSrc = fs.readFileSync(path.join(rootDir, 'src', 'aerologie.js'), 'utf8');
  assert.match(aeroSrc, /ownerApp\.id !== rec\.appId[\s\S]*?destroyAerologieSurface\(tid\)/);
});

test('notes: schéma étendu (pinned/folder/tags/createdAt), helpers Markdown purs et chargement pwa-shell', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  // 1. security.clean('notes', ...) backwards compatible + validates new fields
  const legacy = clean('notes', [{ id: 'nte_old1', kind: 'note', title: 'Ancienne', content: 'Texte' }]);
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].pinned, false);
  assert.equal(legacy[0].folder, '');
  assert.deepEqual(legacy[0].tags, []);
  assert.ok(Number.isFinite(legacy[0].createdAt));

  const modern = clean('notes', [{
    id: 'nte_new1',
    kind: 'note',
    title: 'Moderne',
    content: '# Hello',
    pinned: true,
    folder: '  Travail  ',
    tags: ['#Dev', 'dev', 'bad tag', 'Cours', 'x'.repeat(40)],
    createdAt: 1700000000000,
    updatedAt: 1700000005000
  }]);
  assert.equal(modern[0].pinned, true);
  assert.equal(modern[0].folder, 'Travail');
  assert.deepEqual(modern[0].tags, ['dev', 'cours']);
  assert.equal(modern[0].createdAt, 1700000000000);

  // Oversized folder stripped safely
  const bigFolder = clean('notes', [{ id: 'nte_bigf', kind: 'note', title: 'F', folder: 'a'.repeat(80) }]);
  assert.equal(bigFolder[0].folder, '');

  // Easel accepts png/jpeg/webp capture data URIs
  const easelWebp = clean('notes', [{
    id: 'esl_webp1',
    kind: 'easel',
    title: 'Board',
    items: [{ id: 'crd_1', type: 'capture', x: 10, y: 10, w: 200, src: 'data:image/webp;base64,UklGRg==' }]
  }]);
  assert.equal(easelWebp[0].items.length, 1);

  // 2. Pure helpers from src/aerologie-notes.js
  const notesMod = require('../src/aerologie-notes.js');
  assert.ok(Array.isArray(notesMod.NOTE_TEMPLATES) && notesMod.NOTE_TEMPLATES.length >= 5);

  const sample = '# Titre\n\n- [ ] Tâche A\n- [x] Tâche B\n\n```md\n# Pas un titre\n- [ ] Ignoré\n```\n\n## Section 2\nFin';
  const stats = notesMod.countWordsAndTasks(sample);
  assert.equal(stats.tasksTotal, 2);
  assert.equal(stats.tasksDone, 1);
  assert.ok(stats.words > 5 && stats.readingMin >= 1);

  const toggled = notesMod.toggleChecklistLine(sample, 2);
  assert.ok(toggled.includes('- [x] Tâche A'));
  assert.ok(toggled.includes('- [x] Tâche B'));
  const toggledBack = notesMod.toggleChecklistLine(toggled, 2);
  assert.ok(toggledBack.includes('- [ ] Tâche A'));

  const headings = notesMod.extractHeadings(sample);
  assert.equal(headings.length, 2);
  assert.equal(headings[0].level, 1);
  assert.equal(headings[0].text, 'Titre');
  assert.equal(headings[1].level, 2);
  assert.equal(headings[1].text, 'Section 2');

  const snippet = notesMod.stripMarkdownSnippet('## Bonjour **monde** avec [lien](https://example.org) et `code`');
  assert.equal(snippet, 'Bonjour monde avec lien et code');

  assert.equal(notesMod.getNotesMetaLabel({ kind: 'note', content: 'Design verre noir minimaliste et fluide.' }), '6 mots');
  assert.equal(notesMod.getNotesMetaLabel({ kind: 'easel', items: [{}, {}] }), '2 cartes');

  // 3. pwa-shell.js loads liquid-glass.js + aerologie-notes.js for notes
  const pwaShellSrc = fs.readFileSync(path.join(rootDir, 'src', 'pwa-shell.js'), 'utf8');
  assert.match(pwaShellSrc, /notes:\s*\['liquid-glass\.js',\s*'easels-notes\.js',\s*'aerologie-notes\.js'\]/);
});

test('performance cleanup regressions stay fixed', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.ok(!mainSrc.includes('OVERLAY_SCROLLBAR_SCRIPT'));
  assert.ok(!mainSrc.includes('__aeroUpdateScrollbarColor'));
  assert.match(mainSrc, /enable-features',\s*'OverlayScrollbar,FluentOverlayScrollbar'/);
  const sbFnMatch = mainSrc.match(/async function applyGuestOverlayScrollbar\(page\) \{[\s\S]*?\n\}/);
  assert.ok(sbFnMatch);
  assert.ok(!sbFnMatch[0].includes('scrollbar-width: thin'));
  assert.ok(!sbFnMatch[0].includes('scrollbar-color:'));

  const tabsSrc = fs.readFileSync(path.join(rootDir, 'src', 'tabs.js'), 'utf8');
  assert.match(tabsSrc, /let splitColorWatchTimer = null;/);
  const watchMatch = tabsSrc.match(/function syncSplitColorWatcher\(\) \{[\s\S]*?\n\}/);
  assert.ok(watchMatch && !watchMatch[0].includes('setInterval'));

  const pageEventsSrc = fs.readFileSync(path.join(rootDir, 'page-events.js'), 'utf8');
  const pwdScriptMatch = pageEventsSrc.match(/const PASSWORD_SYNC_SCRIPT = `[\s\S]*?\)\(\)`;/);
  assert.ok(pwdScriptMatch && !pwdScriptMatch[0].includes('MutationObserver'));
  assert.ok(!pageEventsSrc.includes('mouseWheel'));
  assert.match(pageEventsSrc, /if \(!isActive\) return;/);

  const lgSrc = fs.readFileSync(path.join(rootDir, 'src', 'liquid-glass.js'), 'utf8');
  const onMoveMatch = lgSrc.match(/const onMove = ev => \{[\s\S]*?\n    \};/);
  assert.ok(onMoveMatch);
  const guardIdx = onMoveMatch[0].indexOf('if (!activeTouch || ev.pointerId !== activeTouch.pointerId) return;');
  const trackIdx = onMoveMatch[0].indexOf('trackPointer(');
  assert.ok(guardIdx > 0 && trackIdx > guardIdx);

  const devtoolsSrc = fs.readFileSync(path.join(rootDir, 'src', 'devtools.js'), 'utf8');
  assert.match(devtoolsSrc, /function startDevToolsObservers\(\)/);
  assert.match(devtoolsSrc, /function stopDevToolsObservers\(\)/);
  const closeMatch = devtoolsSrc.match(/function closeDevTools\(\) \{[\s\S]*?\n\}/);
  assert.ok(closeMatch && closeMatch[0].includes('stopDevToolsObservers()'));

  assert.equal(fs.existsSync(path.join(rootDir, 'src', 'styles.css')), false);
});

test('Lot 1 bugfixes stay fixed', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const calc = require('../src/calc-engine.js');
  assert.equal(calc.evaluateExpression('10 mod 3').exact, '1');
  assert.equal(calc.evaluateExpression('mod(10, 3)').exact, '1');
  const eq = calc.solveEquation('sqrt(x - 3) = 0');
  assert.equal(eq.ok, true);
  assert.ok(Array.isArray(eq.solutions) && eq.solutions.some(s => s.exact === '3' || Math.abs(Number(s.numeric ?? s.decimal) - 3) < 1e-4));

  const passwordsSrc = fs.readFileSync(path.join(rootDir, 'src', 'passwords.js'), 'utf8');
  assert.match(passwordsSrc, /function getActivePasswordGuestInfo\(\)/);
  assert.ok(!passwordsSrc.includes('function getActiveGuestInfo()'));
  assert.match(passwordsSrc, /const wasEditing = Boolean\(editingPasswordId\);/);

  const pwaHtml = fs.readFileSync(path.join(rootDir, 'src', 'pwa.html'), 'utf8');
  assert.match(pwaHtml, /img-src[^;]*\bblob:/);

  const mediaSrc = fs.readFileSync(path.join(rootDir, 'src', 'media-pip.js'), 'utf8');
  assert.match(mediaSrc, /top-media-panel/);
  assert.match(mediaSrc, /tabs-top/);
  assert.match(mediaSrc, /audio-mini-player/);
  assert.match(mediaSrc, /dismissedMediaTabs/);

  const persistenceSrc = fs.readFileSync(path.join(rootDir, 'src', 'persistence.js'), 'utf8');
  assert.match(persistenceSrc, /IS_SECONDARY_WINDOW/);
  assert.match(persistenceSrc, /if \(IS_SECONDARY_WINDOW\) return;/);

  const eventsSrc = fs.readFileSync(path.join(rootDir, 'src', 'events.js'), 'utf8');
  assert.ok(!eventsSrc.includes('state.splitMode'));

  const aerologieCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'aerologie.css'), 'utf8');
  assert.match(aerologieCss, /\.pdf-modal \.pdf-secondary-btn \{/);

  const settingsSrc = fs.readFileSync(path.join(rootDir, 'src', 'settings-ui.js'), 'utf8');
  assert.match(settingsSrc, /\/?\^\[0-9a-f\]\{6\}\$\/i\.test\(clean\)/);

  const tabsSrc = fs.readFileSync(path.join(rootDir, 'src', 'tabs.js'), 'utf8');
  assert.match(tabsSrc, /if \(!ntpState\.historyOpen \|\| document\.getElementById\('ntp-history-panel'\)\?\.classList\.contains\('hidden'\)\) return;/);
  assert.match(tabsSrc, /top-tabs-strip/);

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.match(mainSrc, /if \(!entry\.decided && st !== 'completed'\)/);
});

test('Lot 2 security hardening stays enforced', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { EventEmitter } = require('node:events');
  const security = require('../security');
  const rootDir = path.join(__dirname, '..');

  // 1. UNC / device paths blocked by security.guard
  const ipc = new EventEmitter();
  const handlers = {};
  ipc.handle = (ch, fn) => { handlers[ch] = fn; };
  const host = { isDestroyed: () => false, mainFrame: { url: shellURL } };
  const ev = { sender: host, senderFrame: host.mainFrame };
  const g = security.guard(ipc, () => host);
  g.handle('pdf-read-file', () => ({ ok: true }));
  g.handle('pdf-save-file', () => ({ ok: true }));
  g.handle('image-read-file', () => ({ ok: true }));
  assert.equal(handlers['pdf-read-file'](ev, { filePath: '\\\\evil\\share\\doc.pdf' }), undefined);
  assert.equal(handlers['pdf-read-file'](ev, { filePath: '//evil/share/doc.pdf' }), undefined);
  assert.equal(handlers['pdf-read-file'](ev, { filePath: 'C:\\docs\\guide.pdf' }).ok, true);
  assert.equal(handlers['pdf-save-file'](ev, { bytes: new Uint8Array([1, 2, 3]), filePath: '\\\\evil\\share\\out.pdf' }), undefined);
  assert.equal(handlers['image-read-file'](ev, { filePath: '\\\\evil\\share\\pic.png' }), undefined);
  assert.equal(handlers['image-read-file'](ev, { filePath: 'C:\\Users\\test\\pic.png' }).ok, true);

  // 2. main.js hardening checks
  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.match(mainSrc, /passwordVaultCorruptOrLocked/);
  assert.match(mainSrc, /Refusing to overwrite locked\/corrupt password vault/);
  assert.match(mainSrc, /Refusing plaintext downgrade of encrypted password vault/);
  assert.match(mainSrc, /transientError === true/);
  assert.match(mainSrc, /isBlockedPrivateIpOrHost/);
  assert.match(mainSrc, /isPublicPreviewTarget/);
  assert.match(mainSrc, /authorizedPdfPaths\.has\(normPdfAuthKey\(candidate\)\)/);
  assert.match(mainSrc, /app\.isPackaged && process\.env\.AERO_ALLOW_CUSTOM_UPDATE_REPO !== '1'/);
  for (const k of ['updateRepo', 'extensions', 'downloadDir', 'aiEndpoint', 'passwordWinHelloEnabled']) {
    assert.ok(mainSrc.includes(`'${k}'`), `missing backup strip key ${k}`);
  }
  assert.match(mainSrc, /data\.boosts\.map\(b => \(b && typeof b === 'object' \? \{ \.\.\.b, js: '' \} : b\)\)/);
  assert.match(mainSrc, /if \(!security\.webURL\(fUrl\) \|\| !hostMatchesEntry\(fUrl, entry\.host, entry\.url\)\) continue;/);
  assert.match(mainSrc, /if \(page\.isDestroyed\(\) \|\| !hostMatchesEntry\(page\.getURL\(\), entry\.host, entry\.url\)\)/);

  // 3. src/passwords.js blocks shared-suffix bypass & exposes cleanup helper
  const pwdSrc = fs.readFileSync(path.join(rootDir, 'src', 'passwords.js'), 'utf8');
  assert.match(pwdSrc, /isPublicOrSharedPwdSuffix/);
  assert.match(pwdSrc, /function cleanupPasswordDraftForTab/);
  assert.match(pwdSrc, /'workers\.dev'/);

  // 4. Absolute System32 paths in win-hello.js, extension-installer.js, browser-importer.js
  for (const rel of ['win-hello.js', 'extension-installer.js', 'browser-importer.js']) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.ok(!src.includes("execFile('powershell.exe'"), `${rel} uses relative powershell.exe`);
    assert.ok(!src.includes("'powershell.exe',"), `${rel} uses relative powershell.exe`);
    assert.ok(!src.includes("'reg.exe',"), `${rel} uses relative reg.exe`);
  }

  // 5. extension-installer zip-bomb limits & host allowlist
  const extSrc = fs.readFileSync(path.join(rootDir, 'extension-installer.js'), 'utf8');
  assert.match(extSrc, /MAX_EXTRACT_ENTRIES/);
  assert.match(extSrc, /MAX_EXTRACT_BYTES/);
  assert.match(extSrc, /ALLOWED_WEBSTORE_HOST_RE/);

  // 6. page-events.js isolates subframe password observation to same-origin
  const peSrc = fs.readFileSync(path.join(rootDir, 'page-events.js'), 'utf8');
  assert.match(peSrc, /new URL\(fUrl\)\.origin !== mainOrigin/);
  assert.match(peSrc, /frame\.executeJavaScriptInIsolatedWorld\(PASSWORD_OBSERVER_WORLD_ID/);

  // 7. src/easels-notes.js validates image data URIs & http(s) link URLs
  const easelSrc = fs.readFileSync(path.join(rootDir, 'src', 'easels-notes.js'), 'utf8');
  assert.match(easelSrc, /\^data:image\\\/\(\?:png\|jpeg\|webp\);base64,/);
  assert.match(easelSrc, /!\/\^https\?:\\\/\\\/\/i\.test\(card\.url\)/);
});

test('Lot 3 stability, memory, GPU & packaging fixes stay enforced', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const pdfSrc = fs.readFileSync(path.join(rootDir, 'src', 'pdf-reader.js'), 'utf8');
  assert.match(pdfSrc, /function destroySliderCtrl/);
  assert.match(pdfSrc, /ctrl\.detruire\(\)/);
  assert.match(pdfSrc, /pointercancel/);
  assert.match(pdfSrc, /finally \{\s*if \(tempDoc\)/);
  assert.match(pdfSrc, /metadataDirty/);

  const globeSrc = fs.readFileSync(path.join(rootDir, 'src', 'meteo-globe.js'), 'utf8');
  assert.match(globeSrc, /webglcontextlost/);
  assert.match(globeSrc, /gl\.deleteShader\(vs\)/);
  assert.match(globeSrc, /gl\.deleteBuffer\(quadBuf\)/);
  const hudFn = globeSrc.match(/const drawCityHud = [\s\S]*?\n    \};/);
  assert.ok(hudFn && !hudFn[0].includes('getBoundingClientRect'));

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.match(mainSrc, /details\.resourceType !== 'mainFrame' && isBlocked/);
  assert.match(mainSrc, /!ctx \|\| ctx\.embedded \|\|/);
  assert.match(mainSrc, /if \(!updateCheckInterval\)/);
  const siBlock = mainSrc.match(/app\.on\('second-instance',[\s\S]*?\n    \}\);/);
  assert.ok(siBlock && siBlock[0].includes('resolveCliLocalFile') && siBlock[0].includes('cliUrl'));

  const impSrc = fs.readFileSync(path.join(rootDir, 'browser-importer.js'), 'utf8');
  assert.match(impSrc, /const htmlLower = html\.toLowerCase\(\);/);
  assert.ok(!impSrc.includes("html.toLowerCase().indexOf('</h3>'"));
  assert.ok(!impSrc.includes("html.toLowerCase().indexOf('</a>'"));

  const modalsCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'modals.css'), 'utf8');
  assert.ok(!modalsCss.includes('transition: all'));
  const modalOverlay = modalsCss.match(/\.modal-overlay \{[\s\S]*?\n\}/);
  assert.ok(modalOverlay && !modalOverlay[0].includes('backdrop-filter: blur(8px)'));

  const aeroCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'aerologie.css'), 'utf8');
  assert.ok(!aeroCss.includes('will-change: scale'));

  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.ok(Array.isArray(pkg.build?.asarUnpack) && pkg.build.asarUnpack.includes('assets/aero-icon.ico'));
  assert.match(pkg.scripts.release, /--win nsis portable/);
  assert.match(pkg.scripts.publish, /--win nsis portable/);

  const wf = fs.readFileSync(path.join(rootDir, '.github', 'workflows', 'auto-update-electron.yml'), 'utf8');
  assert.match(wf, /--win nsis portable --publish never/);
  assert.match(wf, /dist\/release\/latest\.yml/);
  assert.match(wf, /AERO_LATEST_ELECTRON/);
});

test('Lot 4 tests repair & dead code purge stay enforced', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const uiTest = fs.readFileSync(path.join(rootDir, 'tests', 'ui.js'), 'utf8');
  assert.match(uiTest, /UI smoke tests timeout/);

  const intTest = fs.readFileSync(path.join(rootDir, 'tests', 'integration.js'), 'utf8');
  assert.match(intTest, /startupBehavior:\s*'restore'/);
  assert.match(intTest, /webview\.aerologie-webview\[data-app-id="pdf"\]/);

  const perfTest = fs.readFileSync(path.join(rootDir, 'tests', 'performance.js'), 'utf8');
  assert.match(perfTest, /startupBehavior:\s*'restore'/);
  assert.ok(!perfTest.includes('dist/secure/'));

  const tabsSrc = fs.readFileSync(path.join(rootDir, 'src', 'tabs.js'), 'utf8');
  assert.ok(!tabsSrc.includes('function toggleSplitOrientation('));

  const eventsSrc = fs.readFileSync(path.join(rootDir, 'src', 'events.js'), 'utf8');
  assert.ok(!eventsSrc.includes('function openTopMaxPicker('));

  const ddSrc = fs.readFileSync(path.join(rootDir, 'src', 'drag-drop.js'), 'utf8');
  assert.ok(!ddSrc.includes('function buildTabIconGhost('));
  assert.match(ddSrc, /addEventListener\('blur', \(\) => finish\(\)\)/);
  assert.match(ddSrc, /addEventListener\('blur', \(\) => finishTop\(false\)\)/);

  const trioSrc = fs.readFileSync(path.join(rootDir, 'src', 'aerologie-trio.js'), 'utf8');
  assert.ok(!trioSrc.includes('function playGentleChime('));

  const aeroCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'aerologie.css'), 'utf8');
  assert.ok(!aeroCss.includes('.aero-seg-pills'));

  const contentCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'content.css'), 'utf8');
  assert.ok(!contentCss.includes('.placeholder-logo'));
});

test('Lot 5: fusion 3 voies des Notes (mergeNotes) multi-fenêtre', () => {
  const { mergeNotes } = require('../security');
  const noteA = (content, updatedAt) => ({ id: 'nte_a', kind: 'note', title: 'A', content, items: [], pinned: false, folder: '', tags: [], createdAt: 1, updatedAt });
  const noteB = (content, updatedAt) => ({ id: 'nte_b', kind: 'note', title: 'B', content, items: [], pinned: false, folder: '', tags: [], createdAt: 1, updatedAt });
  const noteC = (content, updatedAt) => ({ id: 'nte_c', kind: 'note', title: 'C', content, items: [], pinned: false, folder: '', tags: [], createdAt: 1, updatedAt });

  // 1. Null base -> overwrite cleanly
  assert.deepEqual(mergeNotes([noteA('old', 10)], [noteB('new', 20)], null), [noteB('new', 20)]);

  // 2. Concurrent edits to two different notes -> both preserved
  const base1 = new Map([['nte_a', 10], ['nte_b', 10]]);
  const server1 = [noteA('win1', 20), noteB('init', 10)];
  const incoming1 = [noteA('init', 10), noteB('win2', 25)];
  const res1 = mergeNotes(server1, incoming1, base1);
  assert.equal(res1.find(n => n.id === 'nte_a').content, 'win1');
  assert.equal(res1.find(n => n.id === 'nte_b').content, 'win2');

  // 3. Concurrent creation in another window is preserved while sender edits existing note
  const base2 = new Map([['nte_a', 10]]);
  const server2 = [noteA('init', 10), noteC('created-in-win1', 30)];
  const incoming2 = [noteA('edited-in-win2', 35)];
  const res2 = mergeNotes(server2, incoming2, base2);
  assert.equal(res2.length, 2);
  assert.equal(res2.find(n => n.id === 'nte_a').content, 'edited-in-win2');
  assert.equal(res2.find(n => n.id === 'nte_c').content, 'created-in-win1');

  // 4. Intentional deletion of known unchanged note is honored
  const base3 = new Map([['nte_a', 10], ['nte_b', 10]]);
  const server3 = [noteA('init', 10), noteB('init', 10)];
  const incoming3 = [noteA('init', 10)];
  const res3 = mergeNotes(server3, incoming3, base3);
  assert.equal(res3.length, 1);
  assert.equal(res3[0].id, 'nte_a');

  // 5. Deletion vs newer concurrent edit -> newer edit wins
  const base4 = new Map([['nte_a', 10], ['nte_b', 10]]);
  const server4 = [noteA('init', 10), noteB('edited-in-win1', 50)];
  const incoming4 = [noteA('init', 10)];
  const res4 = mergeNotes(server4, incoming4, base4);
  assert.equal(res4.length, 2);
  assert.equal(res4.find(n => n.id === 'nte_b').content, 'edited-in-win1');

  // 6. Remote deletion while note unchanged in sender -> stays deleted
  const base5 = new Map([['nte_a', 10], ['nte_b', 10]]);
  const server5 = [noteA('init', 10)];
  const incoming5 = [noteA('edited', 40), noteB('init', 10)];
  const res5 = mergeNotes(server5, incoming5, base5);
  assert.equal(res5.length, 1);
  assert.equal(res5[0].id, 'nte_a');
});

test('Lot 6: streaming limit, SSRF favicon guard, isolation médias/favicons, Boosts CSS/JS & importer async', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  const { readResponseBytesWithLimit, isBlockedPrivateIpOrHost, sanitizeBoostCss } = require('../security');
  const attachPageEvents = require('../page-events');

  // 1. Streaming reader: accepts under limit, cancels immediately on overflow, rejects Content-Length > limit
  const makeStreamRes = (chunks, contentLength = null) => {
    let idx = 0;
    let cancelled = false;
    return {
      ok: true,
      headers: { get: k => (k.toLowerCase() === 'content-length' && contentLength !== null ? String(contentLength) : null) },
      body: {
        getReader: () => ({
          read: async () => (idx < chunks.length ? { done: false, value: chunks[idx++] } : { done: true, value: undefined }),
          cancel: async () => { cancelled = true; }
        })
      },
      wasCancelled: () => cancelled,
      readsDone: () => idx
    };
  };

  const okRes = makeStreamRes([new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])]);
  const okBuf = await readResponseBytesWithLimit(okRes, 10);
  assert.deepEqual([...okBuf], [1, 2, 3, 4, 5]);
  assert.equal(okRes.wasCancelled(), false);

  const bigRes = makeStreamRes([new Uint8Array(6), new Uint8Array(6), new Uint8Array(6)]);
  const bigBuf = await readResponseBytesWithLimit(bigRes, 10);
  assert.equal(bigBuf, null);
  assert.equal(bigRes.wasCancelled(), true);
  assert.equal(bigRes.readsDone(), 2);

  const clRes = makeStreamRes([new Uint8Array(2)], 999);
  assert.equal(await readResponseBytesWithLimit(clRes, 10), null);
  assert.equal(clRes.readsDone(), 0);

  const fbBuf = await readResponseBytesWithLimit({ ok: true, arrayBuffer: async () => new Uint8Array([9, 8]).buffer }, 10);
  assert.deepEqual([...fbBuf], [9, 8]);
  assert.equal(await readResponseBytesWithLimit({ ok: true, arrayBuffer: async () => new Uint8Array(12).buffer }, 10), null);

  // 2. SSRF guard on private/loopback/metadata hosts + favicon resolution
  assert.equal(isBlockedPrivateIpOrHost('169.254.169.254'), true);
  assert.equal(isBlockedPrivateIpOrHost('127.0.0.1'), true);
  assert.equal(isBlockedPrivateIpOrHost('10.0.0.1'), true);
  assert.equal(isBlockedPrivateIpOrHost('192.168.1.1'), true);
  assert.equal(isBlockedPrivateIpOrHost('::1'), true);
  assert.equal(isBlockedPrivateIpOrHost('example.org'), false);

  const fetchedUrls = [];
  const fakePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const fakeSes = {
    isPersistent: () => false,
    fetch: async u => {
      fetchedUrls.push(u);
      return {
        ok: true,
        headers: { get: k => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
        arrayBuffer: async () => fakePng.buffer.slice(fakePng.byteOffset, fakePng.byteOffset + fakePng.byteLength)
      };
    }
  };
  const blocked = await attachPageEvents.resolveFaviconForUrl(fakeSes, 'https://public-site.example/page', ['http://169.254.169.254/favicon.ico']);
  assert.equal(fetchedUrls.includes('http://169.254.169.254/favicon.ico'), false);
  assert.ok(blocked && blocked.startsWith('data:image/png;base64,'));

  fetchedUrls.length = 0;
  const localOk = await attachPageEvents.resolveFaviconForUrl(fakeSes, 'http://localhost:3000/app');
  assert.equal(fetchedUrls[0], 'http://localhost:3000/favicon.ico');
  assert.ok(localOk && localOk.startsWith('data:image/png;base64,'));

  // 3. Boost CSS sanitizer strips @import, external url(), expression(), keeps benign CSS & safe data:image
  const cleanedCss = sanitizeBoostCss(
    '```css\n@import url("https://evil.tld/x.css");\nbody { color: #fff; background: url("https://evil.tld/leak?a=1"); }\n.ok { background: url(data:image/png;base64,AAAA); width: expression(alert(1)); }\n```'
  );
  assert.ok(!/@import/i.test(cleanedCss));
  assert.ok(!/evil\.tld/i.test(cleanedCss));
  assert.ok(!/expression\s*\(/i.test(cleanedCss));
  assert.match(cleanedCss, /color:\s*#fff/);
  assert.match(cleanedCss, /data:image\/png;base64,AAAA/);

  // 4. Static checks: async importer, Boosts JS decoupling, isolated favicons, tightened img-src CSP
  const importerSrc = fs.readFileSync(path.join(rootDir, 'browser-importer.js'), 'utf8');
  assert.ok(!importerSrc.includes('execFileSync'));

  const boostsSrc = fs.readFileSync(path.join(rootDir, 'src', 'boosts.js'), 'utf8');
  assert.match(boostsSrc, /function persistCurrentBoostFromUI\(\{ applyJs = false \} = \{\}\)/);
  assert.match(boostsSrc, /persistCurrentBoostFromUI\(\{ applyJs: true \}\)/);
  assert.match(boostsSrc, /sanitizeGeneratedBoostCss\(res\.answer\)/);

  const tabsSrc = fs.readFileSync(path.join(rootDir, 'src', 'tabs.js'), 'utf8');
  assert.match(tabsSrc, /function isTabSessionIsolated\(tab\)/);
  assert.match(tabsSrc, /if \(isTabSessionIsolated\(tab\) && !\/\^data:image\\\/\/i\.test\(favicon\)\) return;/);

  const peekSrc = fs.readFileSync(path.join(rootDir, 'src', 'peek.js'), 'utf8');
  assert.match(peekSrc, /if \(peekCurrentPartition && !\/\^data:image\\\/\/i\.test\(u\)\) return false;/);

  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const pwaHtml = fs.readFileSync(path.join(rootDir, 'src', 'pwa.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /img-src[^;]*\bhttp:/);
  assert.doesNotMatch(pwaHtml, /img-src[^;]*\bhttp:/);
  assert.match(pwaHtml, /img-src[^;]*\bblob:/);
});

test('Lot 7: DevTools observer borné, Split swap/closeTabsBatch/LRU, drag rect cache & hygiène bundle', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');

  const mainSrc = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');
  assert.ok(!mainSrc.includes('observe(document.body, { childList: true, subtree: true })'));
  assert.match(mainSrc, /globalThis\.__aeroDtMoStopTimer = setTimeout\(/);
  assert.match(mainSrc, /globalThis\.__aeroDtMo\.observe\(document\.body, \{ childList: true \}\)/);

  const tabsSrc = fs.readFileSync(path.join(rootDir, 'src', 'tabs.js'), 'utf8');
  assert.match(tabsSrc, /function closeTabsBatch\(tabIds\)/);
  assert.match(tabsSrc, /function setBoundedRendererMap\(map, key, value, max = 256\)/);
  assert.match(tabsSrc, /if \(side === panel && !swappedPane && \(outgoingView \|\| wasHoldingNtp\)\)/);
  assert.match(tabsSrc, /closeTabsBatch\(ids\)/);

  const ctxSrc = fs.readFileSync(path.join(rootDir, 'src', 'context-menu.js'), 'utf8');
  assert.match(ctxSrc, /closeTabsBatch\(toClose\)/);

  const ddSrc = fs.readFileSync(path.join(rootDir, 'src', 'drag-drop.js'), 'utf8');
  assert.match(ddSrc, /let rectCache = new WeakMap\(\)/);
  assert.match(ddSrc, /let topRectCache = new WeakMap\(\)/);

  const aeroCss = fs.readFileSync(path.join(rootDir, 'src', 'css', 'aerologie.css'), 'utf8');
  const imgStageMatch = aeroCss.match(/\.aero-img-stage\s*\{[^}]*\}/);
  assert.ok(imgStageMatch && !imgStageMatch[0].includes('will-change'));

  const fontsDir = path.join(rootDir, 'src', 'fonts');
  const fontFiles = fs.readdirSync(fontsDir);
  assert.equal(fontFiles.some(f => f.startsWith('dmmono-')), false);

  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.ok(pkg.description.includes('—'));
  assert.ok(!pkg.description.includes('â€'));
});

test('Aero IA: reasoning OpenRouter, erreurs HTTP 200, retry length, extractText & historique', async () => {
  const aiService = require('../ai-service');
  const orCfg = aiService.resolveConfig({ provider: 'openrouter', apiKey: 'sk-or-v1-test999' });
  const reqObj = aiService.buildRequest(orCfg, { system: 'Sys', messages: [{ role: 'user', content: 'Salut' }], maxTokens: 6000 });
  const reqBody = JSON.parse(reqObj.body);
  assert.deepEqual(reqBody.reasoning, { effort: 'low', exclude: true });
  assert.equal(reqBody.max_tokens, 6000);

  // extractText strips <think>, skips thinking parts, supports output_text & choices[].text
  assert.equal(aiService.extractText({ choices: [{ message: { content: '<think>secret</think>Bonjour !' } }] }), 'Bonjour !');
  assert.equal(aiService.extractText({ choices: [{ message: { content: [{ type: 'thinking', text: 'plan' }, { type: 'text', text: 'Réponse' }] } }] }), 'Réponse');
  assert.equal(aiService.extractText({ output_text: 'Via responses API' }), 'Via responses API');
  assert.equal(aiService.extractText({ choices: [{ text: 'Via completions' }] }), 'Via completions');

  // HTTP 200 embedded error (OpenRouter style) surfaces real message instead of "Réponse vide"
  const err200Transport = {
    request(_url, _opts, cb) {
      const req = new EventEmitter();
      req.write = () => {};
      req.destroy = () => {};
      req.end = () => {
        const res = new EventEmitter();
        res.statusCode = 200;
        res.setEncoding = () => {};
        cb(res);
        res.emit('data', JSON.stringify({ error: { code: 429, message: 'Provider rate-limited' } }));
        res.emit('end');
      };
      return req;
    }
  };
  const errRes = await aiService.chat(orCfg, { mode: 'chat', prompt: 'Test' }, { transport: err200Transport });
  assert.equal(errRes.ok, false);
  assert.match(errRes.error, /429/);
  assert.match(errRes.error, /Provider rate-limited/);

  // Auto-retry once on finish_reason === 'length' with empty content
  let calls = 0;
  const seenTokens = [];
  let seenMessages = null;
  const retryTransport = {
    request(_url, _opts, cb) {
      calls++;
      let written = '';
      const req = new EventEmitter();
      req.write = c => { written += c; };
      req.destroy = () => {};
      req.end = () => {
        const parsed = JSON.parse(written);
        seenTokens.push(parsed.max_tokens);
        if (calls === 1) seenMessages = parsed.messages;
        const res = new EventEmitter();
        res.statusCode = 200;
        res.setEncoding = () => {};
        cb(res);
        const body = calls === 1
          ? { choices: [{ message: { content: '' }, finish_reason: 'length' }] }
          : { choices: [{ message: { content: 'Le panuozzo classique est excellent !' }, finish_reason: 'stop' }] };
        res.emit('data', JSON.stringify(body));
        res.emit('end');
      };
      return req;
    }
  };
  const retryRes = await aiService.chat(
    orCfg,
    { mode: 'chat', messages: [{ role: 'user', content: 'A' }, { role: 'user', content: 'B' }] },
    { transport: retryTransport }
  );
  assert.equal(retryRes.ok, true);
  assert.equal(retryRes.answer, 'Le panuozzo classique est excellent !');
  assert.equal(calls, 2);
  assert.ok(seenTokens[1] > seenTokens[0]);
  // Consecutive same-role user messages merged into a single turn
  assert.equal(seenMessages.filter(m => m.role === 'user').length, 1);
  assert.match(seenMessages[1].content, /A[\s\S]*B/);

  // testConnection uses maxTokens >= 128
  let testMaxTokens = 0;
  await aiService.testConnection(orCfg, {
    transport: {
      request(_url, _opts, cb) {
        let w = '';
        const req = new EventEmitter();
        req.write = c => { w += c; };
        req.destroy = () => {};
        req.end = () => {
          testMaxTokens = JSON.parse(w).max_tokens;
          const res = new EventEmitter();
          res.statusCode = 200;
          res.setEncoding = () => {};
          cb(res);
          res.emit('data', JSON.stringify({ choices: [{ message: { content: 'OK' } }] }));
          res.emit('end');
        };
        return req;
      }
    }
  });
  assert.ok(testMaxTokens >= 128);
});
