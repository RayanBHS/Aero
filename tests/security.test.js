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
  assert.deepEqual(clean('settings',{archiveTimeHours:0}),{archiveTimeHours:0});
  assert.deepEqual(clean('settings',{archiveTimeHours:8760}),{});
  assert.deepEqual(clean('settings',{autoUpdateEnabled:false,updateRepo:'belho/aero-browser'}),{autoUpdateEnabled:false,updateRepo:'belho/aero-browser'});
  assert.deepEqual(clean('settings',{updateRepo:'https://evil.org/a/b'}),{});
  const tab = {space:0,id:'tab_1',title:'Test',url:'https://example.org/',favicon:'file:///icon.png'};
  assert.equal(clean('tabs',[tab])[0].favicon,null);
  assert.equal(clean('tabs',[{...tab,url:'about:blank'}])[0].url,'about:blank');
  assert.equal(clean('tabs',[{...tab,url:'file:///local.html'}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',icon:'⚡'}])[0].icon,'⚡');
  const fullSpace = clean('spaces',[{name:'Dev',color:'#f59e0b',bgColor:'#1f2f3f',icon:'🧑‍💻'}])[0];
  assert.equal(fullSpace.bgColor,'#1f2f3f');
  assert.equal(fullSpace.icon,'🧑‍💻');
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',bgColor:'not-a-color'}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',profile:'persist:aero-profile-work'}])[0].profile,'persist:aero-profile-work');
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',profile:'persist:aero-interface'}]),null);
  assert.equal(clean('spaces',[{name:'Dev',color:'#f59e0b',icon:'\n'}]),null);
  assert.equal(clean('tabs',[tab,{...tab,id:'priv_1',private:true}]).length,1);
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
  for (const params of [{src:'file:///test'},{src:'https://example.org/',partition:'other'},{src:'https://example.org/',partition:'persist:aero-interface'},{src:'https://example.org/',preload:'custom'}]) {
    denied=false;
    host.emit('will-attach-webview',event,{},params);
    assert.ok(denied);
  }
  for (const partition of ['persist:aero-profile-work','aero-private-session']) {
    denied=false;
    host.emit('will-attach-webview',event,{},{src:'https://example.org/',partition});
    assert.equal(denied,false);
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
  let prompts=0;
  const reset = require('../permissions')(session,p=>p===page,async()=>{prompts++;return true;});
  const details = {isMainFrame:true,requestingUrl:page.getURL()};
  const request = (permission,opts=details)=>new Promise(resolve=>session.request(page,permission,resolve,opts));
  assert.equal(await request('openExternal'),false);
  assert.equal(await request('media',{...details,isMainFrame:false}),false);
  assert.equal(await request('media',{...details,requestingUrl:'https://example.net'}),false);
  assert.equal(await request('media'),true);
  assert.equal(session.check(page,'media',page.getURL(),details),true);
  assert.equal(await request('media'),true);
  assert.equal(prompts,1);
  reset();
  assert.equal(session.check(page,'media',page.getURL(),details),false);
  assert.equal(session.device(),false);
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
