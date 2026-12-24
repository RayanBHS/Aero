const {app, webContents} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'aero-local-'));
app.setPath('userData',profile);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((req,res) => {
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  if (req.url === '/cours') {
    return res.end('<title>Cours Moodle</title><h1>Contenu Cours</h1>');
  }
  res.end('<title>Page locale</title><p>Test Aero</p><a id="peek-link" href="/cours" target="_blank">Ouvrir cours</a><input><div contenteditable="true">Note</div><div style="height:3000px"></div>');
});
const errors = [];
app.on('browser-window-created',(_,win) => {
  win.setOpacity(0);
  win.webContents.on('console-message', e => { if (e.level === 'error') errors.push(e.message); });
  win.webContents.once('did-finish-load', async () => {
    try {
      const run = script => win.webContents.executeJavaScript(script);
      const stats = await run("window.api.invoke('get-initial-stats')");
      assert.ok(stats.blocklistSize > 0);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profile,'aero-blocklist.json'),'utf8')),['sample.test','second.test']);
      for (let i=0;i<60 && !(await run("state.tabs[0]?.title === 'Page locale'"));i++) await wait(100);
      assert.equal(await run('state.tabs[0]?.title'),'Page locale');
      const page = webContents.fromId(await run('getActiveWebview().getWebContentsId()'));
      assert.equal(await page.executeJavaScript('typeof window.api'), 'undefined');
      assert.equal(await page.executeJavaScript('typeof require'), 'undefined');
      assert.equal(await page.executeJavaScript('!!document.querySelector("[data-aero-scrollbar]")'), true);
      assert.equal(await page.executeJavaScript('window.innerWidth === document.documentElement.clientWidth'), true);
      assert.equal(page.getLastWebPreferences().sandbox,true);
      assert.equal(page.getLastWebPreferences().contextIsolation,true);
      assert.equal(await run("window.api.invoke('reset-permissions')"),true);
      await wait(350);
      await run("state.settings.sidebarWidth = 297; saveSettings(); saveTabs()");
      await wait(300);
      assert.equal((await run("window.api.invoke('load-settings')")).sidebarWidth,297);
      assert.equal((await run("window.api.invoke('load-tabs')"))[0].title,'Page locale');
      assert.equal(await run("window.api.invoke('clear-browsing-data')"),true);
      await wait(350);
      // A touched form survives, an unused page sleeps, and both split panes remain live.
      await page.executeJavaScript("document.querySelector('input').value='draft';document.querySelector('input').dispatchEvent(new Event('input',{bubbles:true}))");
      for (let i=0;i<3;i++) {
        await run("selectTab(createNewTab(state.tabs[0].url).id)");
        await wait(350);
      }
      await run("setSplitVisible(true);selectTab(state.tabs[2].id,'right')");
      await wait(400);
      await run("state.tabs.forEach(t=>t.lastAccessed=Date.now()-1200000);state.settings.tabSuspendEnabled=false;runMaintenance()");
      assert.equal(await run("state.tabs.some(t=>t.sleeping)"),false);
      await run("state.settings.tabSuspendEnabled=true; runMaintenance()");
      assert.deepEqual(await run("state.tabs.map(t=>t.sleeping===true)"),[false,true,false,false]);
      assert.equal(await page.executeJavaScript("document.querySelector('input').value"),'draft');
      await run("selectTab(state.tabs[1].id)");
      await wait(400);
      assert.equal(await run("getActiveWebview().getTitle()"),'Page locale');
      assert.equal(await run("document.querySelectorAll('webview:not(.offscreen-tab)').length"),2);
      // Verify target="_blank" link in a pinned tab opens automatically in Peek overlay
      await run("state.tabs[0].pinned = true; selectTab(state.tabs[0].id, 'left');");
      await wait(300);
      const linkPt = await page.executeJavaScript("(() => { const r = document.getElementById('peek-link').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()");
      page.sendInputEvent({ type: 'mouseDown', x: linkPt.x, y: linkPt.y, button: 'left', clickCount: 1 });
      page.sendInputEvent({ type: 'mouseUp', x: linkPt.x, y: linkPt.y, button: 'left', clickCount: 1 });
      for (let i = 0; i < 40 && !(await run("document.getElementById('peek-overlay').classList.contains('show') && document.getElementById('peek-title').textContent === 'Cours Moodle'")); i++) {
        await wait(100);
      }
      assert.equal(await run("document.getElementById('peek-overlay').classList.contains('show')"), true);
      assert.equal(await run("document.getElementById('peek-title').textContent"), 'Cours Moodle');
      await run("closePeek();");
      assert.deepEqual(errors,[]);
      console.log('Integration OK',process.versions.electron,process.versions.chrome);
      app.exit(0);
    } catch (error) { console.error(errors,error); app.exit(1); }
  });
});
setTimeout(()=>{ console.error('Integration timeout',errors); app.exit(1); },20000);
server.listen(0,'127.0.0.1',() => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  fs.writeFileSync(path.join(profile,'aero-tabs.json'), JSON.stringify([{id:'tab_1',space:0,title:'Local',url}]));
  // No remote list download in the test profile.
  require('node:https').get = (_,opts,callback) => {
    const {PassThrough} = require('node:stream');
    const stream = new PassThrough();
    stream.statusCode = 200;
    stream.complete = true;
    callback(stream);
    stream.write('0.0.0.0 sample.');
    stream.end('test\n0.0.0.0 second.test');
    return stream;
  };
  require(process.argv.includes('--packaged') ? '../dist/performance/AeroBrowser-win32-x64/resources/app.asar/main.js' : '../main');
});
