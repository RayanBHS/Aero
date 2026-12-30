const {app, BrowserWindow, webContents} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'aero-local-'));
app.setPath('userData',profile);
app.on('web-contents-created', (_ev, contents) => {
  try { contents.setAudioMuted(true); } catch {}
});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((req,res) => {
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  if (req.url === '/road-map.pdf') {
    const enc = s => Buffer.from(s, 'latin1');
    const s1 = 'BT /F1 22 Tf 64 700 Td (Road Map Aero Intercept) Tj ET';
    const objs = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      `5 0 obj\n<< /Length ${s1.length} >>\nstream\n${s1}\nendstream\nendobj\n`
    ];
    const parts = [enc('%PDF-1.4\n')];
    const offsets = [0];
    let pos = parts[0].length;
    for (const o of objs) { offsets.push(pos); const b = enc(o); parts.push(b); pos += b.length; }
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    parts.push(enc(`${xref}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
    const pdfBuf = Buffer.concat(parts);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="Road_Map.pdf"');
    res.setHeader('Content-Length', String(pdfBuf.length));
    return res.end(pdfBuf);
  }
  if (req.url === '/cours') {
    if (req.method === 'POST') req.resume();
    return res.end('<title>Cours Moodle</title><h1>Contenu Cours</h1>');
  }
  if (req.url === '/login') {
    return res.end('<title>Connexion</title><form id="login-form" method="POST" action="/cours"><input id="user-inp" type="email" name="email"><input id="pw-inp" type="password" name="password"><button id="login-submit" type="submit">Connexion</button></form>');
  }
  if (req.url === '/spa-login') {
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline'");
    return res.end('<title>SPA Login</title><div id="spa-box"><input id="spa-user" type="email"><input id="spa-pw" type="password"><button id="spa-btn" type="button">Connexion</button></div><p id="spa-done" hidden>OK</p><script>document.getElementById("spa-btn").addEventListener("click",()=>{setTimeout(()=>{document.getElementById("spa-box").remove();document.getElementById("spa-done").hidden=false;},550);});</script>');
  }
  if (req.url === '/login-enter') {
    return res.end('<title>Enter Login</title><input id="e-user" type="email"><input id="e-pw" type="password">');
  }
  const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const TINY_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#6366f1"/></svg>';
  if (req.url === '/protected-icon.png') {
    if (!String(req.headers.cookie || '').includes('aero_auth=1')) {
      res.statusCode = 403;
      return res.end('Forbidden');
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    return res.end(TINY_PNG);
  }
  if (req.url === '/missing-404.ico') {
    res.statusCode = 404;
    return res.end('Not found');
  }
  if (req.url === '/real-icon.svg') {
    res.setHeader('Content-Type', 'image/svg+xml');
    return res.end(TINY_SVG);
  }
  if (req.url === '/favicon.ico') {
    res.setHeader('Content-Type', 'image/png');
    return res.end(TINY_PNG);
  }
  if (req.url === '/fav-corp') {
    res.setHeader('Set-Cookie', 'aero_auth=1; Path=/; HttpOnly');
    return res.end('<title>Fav CORP</title><link rel="icon" href="/protected-icon.png">');
  }
  if (req.url === '/fav-fallback') {
    return res.end('<title>Fav Fallback</title><link rel="icon" href="/missing-404.ico"><link rel="apple-touch-icon" href="/real-icon.svg">');
  }
  if (req.url === '/fav-root-ico') {
    return res.end('<title>Fav Root ICO</title><p>No link tag</p>');
  }
  if (req.url === '/audio-only') {
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline'");
    return res.end(`<title>Audio Only Track</title>
      <audio id="aud" preload="none"></audio>
      <video id="hidden-vid" width="0" height="0" style="display:none"></video>
      <p>Audio only page</p>
      <script>
        if (navigator.mediaSession) {
          navigator.mediaSession.metadata = new MediaMetadata({ title: 'MW2', artist: 'Freeze Corleone' });
        }
      </script>`);
  }
  if (req.url === '/video') {
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' mediastreambuf: blob:");
    return res.end(`<title>(12) Demo Video - YouTube</title>
      <div id="player-wrap"><video id="vid" width="320" height="180" muted playsinline></video></div>
      <p id="bg-text">Background page text</p>
      <script>
        const c = document.createElement('canvas'); c.width = 320; c.height = 180;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#5a4fff'; ctx.fillRect(0, 0, 320, 180);
        const v = document.getElementById('vid');
        v.srcObject = c.captureStream(12);
        v.play().catch(() => {});
        if (navigator.mediaSession) {
          navigator.mediaSession.metadata = new MediaMetadata({ title: 'Aero Demo Video', artist: 'Aero Channel' });
        }
      </script>`);
  }
  if (req.url === '/two-step') {
    return res.end('<title>Two Step</title><input id="ts-email" type="email" autocomplete="username">');
  }
  res.end('<title>Page locale</title><p>Test Aero</p><a id="peek-link" href="/cours" target="_blank">Ouvrir cours</a><input><div contenteditable="true">Note</div><div style="height:3000px"></div>');
});
const errors = [];
let mainTestStarted = false;
app.on('browser-window-created',(_,win) => {
  win.setOpacity(0);
  if (mainTestStarted) return;
  mainTestStarted = true;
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
      assert.equal(await page.executeJavaScript('!document.querySelector("[data-aero-scrollbar]")'), true);
      let sbInfo = null;
      for (let i = 0; i < 15; i++) {
        sbInfo = await page.executeJavaScript(`(() => {
          const sb = getComputedStyle(document.documentElement, '::-webkit-scrollbar');
          return {
            width: sb.width,
            bg: sb.backgroundColor,
            scrollbarWidth: getComputedStyle(document.documentElement).scrollbarWidth
          };
        })()`);
        if (sbInfo && sbInfo.width === '6px') break;
        await wait(80);
      }
      assert.equal(sbInfo.width, '6px');
      assert.equal(sbInfo.bg, 'rgba(0, 0, 0, 0)');
      assert.equal(sbInfo.scrollbarWidth, 'auto');
      assert.equal(page.getLastWebPreferences().sandbox,true);
      assert.equal(page.getLastWebPreferences().contextIsolation,true);
      assert.equal(await run("window.api.invoke('reset-permissions')"),true);
      await wait(350);
      await run("state.settings.sidebarWidth = 297; saveSettings(); saveTabs(); flushSaves();");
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
      // Verify reactive top-of-page color sync on the live left-pane webview
      const leftPage = webContents.fromId(await run("getActiveWebview('left').getWebContentsId()"));
      await leftPage.executeJavaScript("document.body.style.background = '#12101c';");
      await run("requestPaneTopColor('left', true);");
      for (let i = 0; i < 30 && !(await run("document.getElementById('left-panel-header').classList.contains('is-dark-surface') && getComputedStyle(document.getElementById('left-panel-header')).backgroundColor === 'rgb(18, 16, 28)'")); i++) {
        await wait(80);
      }
      assert.equal(await run("document.getElementById('left-panel-header').classList.contains('is-dark-surface')"), true);
      assert.equal(await run("getComputedStyle(document.getElementById('left-panel-header')).backgroundColor"), 'rgb(18, 16, 28)');
      await leftPage.executeJavaScript("document.body.style.background = '#ffffff';");
      await run("requestPaneTopColor('left', true);");
      for (let i = 0; i < 30 && !(await run("document.getElementById('left-panel-header').classList.contains('is-light-surface') && getComputedStyle(document.getElementById('left-panel-header')).backgroundColor === 'rgb(255, 255, 255)'")); i++) {
        await wait(80);
      }
      assert.equal(await run("document.getElementById('left-panel-header').classList.contains('is-light-surface')"), true);
      assert.equal(await run("getComputedStyle(document.getElementById('left-panel-header')).backgroundColor"), 'rgb(255, 255, 255)');
      await run("state.tabs.forEach(t=>t.lastAccessed=Date.now()-1200000);state.settings.tabSuspendEnabled=false;runMaintenance()");
      assert.equal(await run("state.tabs.some(t=>t.sleeping)"),false);
      await run("state.settings.tabSuspendEnabled=true; runMaintenance()");
      assert.deepEqual(await run("state.tabs.map(t=>t.sleeping===true)"),[false,true,false,false]);
      assert.equal(await page.executeJavaScript("document.querySelector('input').value"),'draft');
      await run("selectTab(state.tabs[1].id)");
      await wait(400);
      assert.equal(await run("getActiveWebview().getTitle()"),'Page locale');
      // Plain tab displays ALONE without destroying or mixing the saved split group!
      assert.equal(await run("document.querySelectorAll('webview:not(.offscreen-tab)').length"),1);
      assert.equal(await run("state.splitActive"),false);
      assert.equal(await run("state.splitGroups.length"),1);
      // Clicking a tab from the saved split group restores both split panes cleanly
      await run("selectTab(state.tabs[2].id)");
      await wait(300);
      assert.equal(await run("state.splitActive"),true);
      assert.equal(await run("document.querySelectorAll('webview:not(.offscreen-tab)').length"),2);
      // Verify encrypted password vault save, same-origin autofill & cross-origin refusal
      await run("{ const lt = createNewTab(state.tabs[0].url + 'login', false, 0, 'Login'); selectTab(lt.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'Connexion'")); i++) await wait(100);
      const savedRes = await run("window.api.invoke('save-password', { host: '127.0.0.1', url: state.tabs[state.tabs.length - 1].url, username: 'alice@aero.app', password: 'IntegrationPassword!1' })");
      assert.equal(savedRes.entry.host, '127.0.0.1');
      const otherOrigin = await run("window.api.invoke('save-password', { host: 'example.org', username: 'mallory@evil.org', password: 'WrongOriginPassword!' })");
      const loginGuestId = await run("getActiveWebview().getWebContentsId()");
      const loginPage = webContents.fromId(loginGuestId);
      const blockedCross = await run(`window.api.invoke('fill-guest-password', { guestId: ${loginGuestId}, id: '${otherOrigin.entry.id}' })`);
      assert.equal(blockedCross.ok, false);
      assert.equal(blockedCross.reason, 'origin-mismatch');
      const fillOk = await run(`window.api.invoke('fill-guest-password', { guestId: ${loginGuestId}, id: '${savedRes.entry.id}' })`);
      assert.equal(fillOk.ok, true);
      assert.equal(await loginPage.executeJavaScript("document.getElementById('user-inp').value"), 'alice@aero.app');
      assert.equal(await loginPage.executeJavaScript("document.getElementById('pw-inp').value"), 'IntegrationPassword!1');
      await run(`window.api.invoke('delete-password', '${savedRes.entry.id}'); window.api.invoke('delete-password', '${otherOrigin.entry.id}');`);
      for (let i = 0; i < 20 && !fs.existsSync(path.join(profile, 'aero-passwords.enc')); i++) await wait(50);
      assert.equal(fs.existsSync(path.join(profile, 'aero-passwords.enc')), true);

      // Helper to type real key events into a focused guest input
      const typeRealText = async (wc, str) => {
        for (const ch of str) {
          wc.sendInputEvent({ type: 'rawKeyDown', keyCode: ch });
          wc.sendInputEvent({ type: 'char', keyCode: ch });
          wc.sendInputEvent({ type: 'keyUp', keyCode: ch });
          await wait(12);
        }
      };

      // 1) Live typing detection -> URL bar key indicator (.has-draft) opens prompt
      await run("hidePasswordPrompt();");
      await loginPage.executeJavaScript("document.getElementById('user-inp').value='';document.getElementById('pw-inp').value='';document.getElementById('user-inp').focus();");
      await typeRealText(loginPage, 'bob@aero.app');
      await loginPage.executeJavaScript("document.getElementById('pw-inp').focus();");
      await typeRealText(loginPage, 'TypedPass42');
      for (let i = 0; i < 30 && !(await run("!document.getElementById('omnibox-pwd-btn').classList.contains('hidden') && document.getElementById('omnibox-pwd-btn').classList.contains('has-draft')")); i++) {
        await wait(80);
      }
      assert.equal(await run("document.getElementById('omnibox-pwd-btn').classList.contains('has-draft')"), true);
      await run("document.getElementById('omnibox-pwd-btn').click();");
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);
      assert.equal(await run("document.getElementById('pwd-prompt-user').value"), 'bob@aero.app');
      assert.equal(await run("document.getElementById('pwd-prompt-pass').value"), 'TypedPass42');
      await run("hidePasswordPrompt();");

      // 2) Show-password toggle + classic <form method="POST"> navigation keeps cached draft
      await loginPage.executeJavaScript("const p=document.getElementById('pw-inp');p.type='text';p.focus();");
      await typeRealText(loginPage, '!');
      await wait(260);
      const submitPt = await loginPage.executeJavaScript("(() => { const r = document.getElementById('login-submit').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()");
      loginPage.sendInputEvent({ type: 'mouseDown', x: submitPt.x, y: submitPt.y, button: 'left', clickCount: 1 });
      loginPage.sendInputEvent({ type: 'mouseUp', x: submitPt.x, y: submitPt.y, button: 'left', clickCount: 1 });
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'Cours Moodle' && !document.getElementById('password-prompt').classList.contains('hidden')")); i++) {
        await wait(100);
      }
      assert.equal(await run("getActiveWebview()?.getTitle()"), 'Cours Moodle');
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);
      assert.equal(await run("document.getElementById('pwd-prompt-user').value"), 'bob@aero.app');
      assert.equal(await run("document.getElementById('pwd-prompt-pass').value"), 'TypedPass42!');
      await run("hidePasswordPrompt();");

      // 3) SPA delayed login (no <form>, no navigation, unmount after 550ms)
      await run("{ const st = createNewTab(state.tabs[0].url + 'spa-login', false, 0, 'SPA'); selectTab(st.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'SPA Login'")); i++) await wait(100);
      const spaPage = webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
      await spaPage.executeJavaScript("document.getElementById('spa-user').focus();");
      await typeRealText(spaPage, 'spa@aero.app');
      await spaPage.executeJavaScript("document.getElementById('spa-pw').focus();");
      await typeRealText(spaPage, 'SpaSecret9');
      await wait(240);
      const spaBtnPt = await spaPage.executeJavaScript("(() => { const r = document.getElementById('spa-btn').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()");
      spaPage.sendInputEvent({ type: 'mouseDown', x: spaBtnPt.x, y: spaBtnPt.y, button: 'left', clickCount: 1 });
      spaPage.sendInputEvent({ type: 'mouseUp', x: spaBtnPt.x, y: spaBtnPt.y, button: 'left', clickCount: 1 });
      for (let i = 0; i < 40 && !(await run("!document.getElementById('password-prompt').classList.contains('hidden')")); i++) {
        await wait(100);
      }
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);
      assert.equal(await run("document.getElementById('pwd-prompt-user').value"), 'spa@aero.app');
      assert.equal(await run("document.getElementById('pwd-prompt-pass').value"), 'SpaSecret9');
      await run("hidePasswordPrompt();");

      // 4) Enter key without <form>
      await run("{ const et = createNewTab(state.tabs[0].url + 'login-enter', false, 0, 'Enter'); selectTab(et.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'Enter Login'")); i++) await wait(100);
      const enterPage = webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
      await enterPage.executeJavaScript("document.getElementById('e-user').focus();");
      await typeRealText(enterPage, 'ent@aero.app');
      await enterPage.executeJavaScript("document.getElementById('e-pw').focus();");
      await typeRealText(enterPage, 'EnterPass7');
      await wait(240);
      enterPage.sendInputEvent({ type: 'rawKeyDown', keyCode: 'Return' });
      enterPage.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      for (let i = 0; i < 30 && !(await run("!document.getElementById('password-prompt').classList.contains('hidden')")); i++) {
        await wait(100);
      }
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);
      assert.equal(await run("document.getElementById('pwd-prompt-user').value"), 'ent@aero.app');
      assert.equal(await run("document.getElementById('pwd-prompt-pass').value"), 'EnterPass7');
      await run("hidePasswordPrompt();");

      // 5) Autofill prompting: auto-prompt on load, click to fill, re-prompt on reload & clicking empty pw input
      assert.equal(await run("hostMatchesVault('app.efrei.fr', 'sso.efrei.fr')"), true);
      assert.equal(await run("hostMatchesVault('alice.github.io', 'bob.github.io')"), false);
      assert.equal(await run("hostMatchesVault('127.0.0.1', 'example.org')"), false);

      const autoEntry = await run("window.api.invoke('save-password', { host: '127.0.0.1', username: 'auto@aero.app', password: 'AutoFillPassword!9' })");
      await run("loadPasswords();");
      await run("{ const at = createNewTab(state.tabs[0].url + 'login', false, 0, 'AutoLogin'); selectTab(at.id); }");
      for (let i = 0; i < 40 && !(await run("!document.getElementById('password-prompt').classList.contains('hidden') && !document.getElementById('password-prompt-fill-view').classList.contains('hidden')")); i++) {
        await wait(100);
      }
      assert.equal(await run("!document.getElementById('password-prompt-fill-view').classList.contains('hidden')"), true);
      assert.equal(await run("document.getElementById('omnibox-pwd-btn').classList.contains('has-matches')"), true);
      await run("document.querySelector('#pwd-fill-list .pwd-fill-item')?.click();");
      const autoPage = webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
      for (let i = 0; i < 20 && (await autoPage.executeJavaScript("document.getElementById('pw-inp')?.value || ''")) !== 'AutoFillPassword!9'; i++) {
        await wait(80);
      }
      assert.equal(await autoPage.executeJavaScript("document.getElementById('user-inp').value"), 'auto@aero.app');
      assert.equal(await autoPage.executeJavaScript("document.getElementById('pw-inp').value"), 'AutoFillPassword!9');
      assert.equal(await run("document.getElementById('password-prompt').classList.contains('hidden')"), true);

      // Reload without draft must re-prompt automatically
      autoPage.reload();
      for (let i = 0; i < 40 && !(await run("!document.getElementById('password-prompt-fill-view').classList.contains('hidden') && !document.getElementById('password-prompt').classList.contains('hidden')")); i++) {
        await wait(100);
      }
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);

      // Dismiss, then click empty password input -> must re-open fill prompt immediately
      await run("hidePasswordPrompt();");
      const pwPt = await autoPage.executeJavaScript("(() => { const r = document.getElementById('pw-inp').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()");
      autoPage.sendInputEvent({ type: 'mouseDown', x: pwPt.x, y: pwPt.y, button: 'left', clickCount: 1 });
      autoPage.sendInputEvent({ type: 'mouseUp', x: pwPt.x, y: pwPt.y, button: 'left', clickCount: 1 });
      for (let i = 0; i < 30 && !(await run("!document.getElementById('password-prompt').classList.contains('hidden') && !document.getElementById('password-prompt-fill-view').classList.contains('hidden')")); i++) {
        await wait(80);
      }
      assert.equal(await run("!document.getElementById('password-prompt').classList.contains('hidden')"), true);
      await run("hidePasswordPrompt();");

      // 6) 2-step login step-1 email autofill (no password input yet)
      await run("{ const tt = createNewTab(state.tabs[0].url + 'two-step', false, 0, 'TwoStep'); selectTab(tt.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'Two Step'")); i++) await wait(100);
      const tsPage = webContents.fromId(await run("getActiveWebview().getWebContentsId()"));
      const tsPt = await tsPage.executeJavaScript("(() => { const r = document.getElementById('ts-email').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()");
      tsPage.sendInputEvent({ type: 'mouseDown', x: tsPt.x, y: tsPt.y, button: 'left', clickCount: 1 });
      tsPage.sendInputEvent({ type: 'mouseUp', x: tsPt.x, y: tsPt.y, button: 'left', clickCount: 1 });
      for (let i = 0; i < 30 && !(await run("!document.getElementById('password-prompt').classList.contains('hidden') && !document.getElementById('password-prompt-fill-view').classList.contains('hidden')")); i++) {
        await wait(80);
      }
      assert.equal(await run("!document.getElementById('password-prompt-fill-view').classList.contains('hidden')"), true);
      await run("document.querySelector('#pwd-fill-list .pwd-fill-item')?.click();");
      for (let i = 0; i < 20 && (await tsPage.executeJavaScript("document.getElementById('ts-email')?.value || ''")) !== 'auto@aero.app'; i++) {
        await wait(80);
      }
      assert.equal(await tsPage.executeJavaScript("document.getElementById('ts-email').value"), 'auto@aero.app');
      await run(`hidePasswordPrompt(); window.api.invoke('delete-password', '${autoEntry.entry.id}'); loadPasswords();`);

      // Verify guest-session Main-Process favicon resolver (CORP+cookie, 404 fallback, root /favicon.ico)
      await run("{ const ft1 = createNewTab(state.tabs[0].url + 'fav-corp', false, 0, 'FavCorp'); window.__ft1 = ft1.id; selectTab(ft1.id); }");
      for (let i = 0; i < 40 && !(await run("state.tabs.find(t => t.id === window.__ft1)?.favicon?.startsWith('data:image/png;base64,')")); i++) await wait(100);
      assert.equal(await run("state.tabs.find(t => t.id === window.__ft1)?.favicon?.startsWith('data:image/png;base64,')"), true);
      const favImgLoaded = await run(`(() => { const img = document.querySelector('.tab-item[data-id="' + window.__ft1 + '"] .tab-fav img'); return Boolean(img && img.complete && img.naturalWidth > 0); })()`);
      assert.equal(favImgLoaded, true);

      await run("{ const ft2 = createNewTab(state.tabs[0].url + 'fav-fallback', false, 0, 'FavFallback'); window.__ft2 = ft2.id; selectTab(ft2.id); }");
      for (let i = 0; i < 40 && !(await run("state.tabs.find(t => t.id === window.__ft2)?.favicon?.startsWith('data:image/svg+xml;base64,')")); i++) await wait(100);
      assert.equal(await run("state.tabs.find(t => t.id === window.__ft2)?.favicon?.startsWith('data:image/svg+xml;base64,')"), true);

      await run("{ const ft3 = createNewTab(state.tabs[0].url + 'fav-root-ico', false, 0, 'FavRootIco'); window.__ft3 = ft3.id; selectTab(ft3.id); }");
      for (let i = 0; i < 40 && !(await run("state.tabs.find(t => t.id === window.__ft3)?.favicon?.startsWith('data:image/')")); i++) await wait(100);
      assert.equal(await run("state.tabs.find(t => t.id === window.__ft3)?.favicon?.startsWith('data:image/')"), true);
      await run("closeTab(window.__ft1); closeTab(window.__ft2); closeTab(window.__ft3);");

      // Verify live media controller metadata, play/pause persistence, and video-only floating PiP
      await run("{ const vt = createNewTab(state.tabs[0].url + 'video', false, 0, '(12) Demo Video - YouTube'); window.__vt = vt.id; selectTab(vt.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === '(12) Demo Video - YouTube'")); i++) await wait(100);
      const vidGuestId = await run("getActiveWebview().getWebContentsId()");
      const vidPage = webContents.fromId(vidGuestId);
      for (let i = 0; i < 30 && !(await vidPage.executeJavaScript("(() => { const v=document.getElementById('vid'); return Boolean(v && v.readyState >= 2 && v.videoWidth >= 64 && !v.paused); })()")); i++) await wait(80);
      const mState = await run(`refreshMediaState(window.__vt)`);
      assert.equal(mState.hasVideo, true);
      assert.equal(mState.playing, true);
      assert.equal(mState.title, 'Aero Demo Video');
      assert.equal(mState.artist, 'Aero Channel');
      assert.equal(await run("!document.getElementById('audio-mini-player').classList.contains('hidden')"), true);
      // Pause via controller -> video pauses and controller STAYS visible
      await run("document.getElementById('audio-player-play').click();");
      for (let i = 0; i < 20 && !(await vidPage.executeJavaScript("document.getElementById('vid').paused")); i++) await wait(60);
      assert.equal(await vidPage.executeJavaScript("document.getElementById('vid').paused"), true);
      assert.equal(await run("!document.getElementById('audio-mini-player').classList.contains('hidden')"), true);
      // Resume via controller
      await run("document.getElementById('audio-player-play').click();");
      for (let i = 0; i < 20 && (await vidPage.executeJavaScript("document.getElementById('vid').paused")); i++) await wait(60);
      assert.equal(await vidPage.executeJavaScript("document.getElementById('vid').paused"), false);
      // Enter OS-level always-on-top video-only PiP window
      const pipEntered = await run("enterPipForTab(window.__vt)");
      assert.equal(pipEntered, true);
      assert.equal(await run("document.querySelector('webview[data-id=\"' + window.__vt + '\"]').classList.contains('is-pip-webview')"), true);
      assert.equal(await run("!document.getElementById('aero-pip-placeholder').classList.contains('hidden')"), true);
      assert.equal(await vidPage.executeJavaScript("document.documentElement.classList.contains('aero-pip-mode') && Boolean(document.querySelector('[data-aero-pip-video=\"1\"]'))"), true);
      const pipWin = BrowserWindow.getAllWindows().find(w => w !== win && !w.isDestroyed());
      assert.ok(pipWin, 'OS PiP BrowserWindow should be created');
      assert.equal(pipWin.isAlwaysOnTop(), true);
      assert.equal(pipWin.getParentWindow(), null);
      for (let i = 0; i < 40 && !(await pipWin.webContents.executeJavaScript("(() => { const v = document.getElementById('pip-video'); return Boolean(v && v.videoWidth >= 64 && v.videoHeight >= 48); })()")); i++) await wait(100);
      const pipVideoSize = await pipWin.webContents.executeJavaScript("(() => { const v = document.getElementById('pip-video'); return { w: v.videoWidth, h: v.videoHeight }; })()");
      assert.ok(pipVideoSize.w >= 64 && pipVideoSize.h >= 48, 'OS PiP window should receive live video stream');
      // Switch tab -> PiP window stays alive & placeholder hides in Aero
      await run("selectTab(state.tabs[0].id, 'left');");
      assert.equal(await run("!document.querySelector('webview[data-id=\"' + window.__vt + '\"]').classList.contains('offscreen-tab')"), true);
      assert.equal(await run("document.querySelector('webview[data-id=\"' + window.__vt + '\"]').classList.contains('is-pip-webview')"), true);
      assert.equal(await run("document.getElementById('aero-pip-placeholder').classList.contains('hidden')"), true);
      assert.equal(pipWin.isDestroyed(), false);
      assert.equal(pipWin.isAlwaysOnTop(), true);
      // Return button inside OS PiP window closes PiP cleanly and switches back
      await pipWin.webContents.executeJavaScript("document.getElementById('pip-return').click();");
      for (let i = 0; i < 30 && !pipWin.isDestroyed(); i++) await wait(80);
      assert.equal(pipWin.isDestroyed(), true);
      assert.equal(await run("document.getElementById('aero-pip-placeholder').classList.contains('hidden')"), true);
      assert.equal(await vidPage.executeJavaScript("document.documentElement.classList.contains('aero-pip-mode')"), false);
      assert.equal(await run("state.activeTabId.left === window.__vt"), true);
      await run("closeTab(window.__vt);");

      // Verify audio-only / hidden 0x0 video NEVER triggers PiP or opens an extra BrowserWindow
      await run("{ const ao = createNewTab(state.tabs[0].url + 'audio-only', false, 0, 'AudioOnly'); window.__ao = ao.id; selectTab(ao.id); }");
      for (let i = 0; i < 40 && !(await run("getActiveWebview()?.getTitle() === 'Audio Only Track'")); i++) await wait(100);
      const aoGuestId = await run("getActiveWebview().getWebContentsId()");
      const aoPage = webContents.fromId(aoGuestId);
      const aoState = await run("refreshMediaState(window.__ao)");
      assert.equal(aoState.hasMedia, true);
      assert.equal(aoState.hasVideo, false);
      assert.equal(await run("document.getElementById('audio-player-pip').disabled"), true);
      assert.equal(await run("enterPipForTab(window.__ao)"), false);
      assert.equal(await run("document.querySelector('webview[data-id=\"' + window.__ao + '\"]').classList.contains('is-pip-webview')"), false);
      assert.equal(await run("document.getElementById('aero-pip-placeholder').classList.contains('hidden')"), true);
      assert.equal(BrowserWindow.getAllWindows().filter(w => !w.isDestroyed()).length, 1);
      assert.equal(await aoPage.executeJavaScript("document.documentElement.classList.contains('aero-pip-mode')"), false);
      assert.equal(await run(`window.api.invoke('toggle-pip', { id: ${aoGuestId}, enable: true })`), false);
      await run("closeTab(window.__ao);");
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
      // Verify real end-to-end F12 DevTools via native WebContentsView attached to mainWindow.contentView
      await run("openDevToolsForTab(state.tabs[0].id);");
      for (let i = 0; i < 40 && win.contentView.children.length === 0; i++) await wait(100);
      assert.equal(win.contentView.children.length > 0, true);
      const dtWc = win.contentView.children[0].webContents;
      for (let i = 0; i < 40 && !(dtWc.getURL() || '').startsWith('devtools://'); i++) await wait(100);
      assert.equal((dtWc.getURL() || '').startsWith('devtools://'), true);
      let dtFloatingCheck = {};
      for (let i = 0; i < 30; i++) {
        dtFloatingCheck = await dtWc.executeJavaScript(`(() => {
          const mainTp = document.querySelector('.main-tabbed-pane');
          const sr = mainTp?.shadowRoot;
          const styleEl = sr?.getElementById('aero-dt-floating-style');
          const hdr = sr?.querySelector('.tabbed-pane-header');
          const wrap = document.querySelector('.elements-wrap');
          return {
            hasFloatingStyle: Boolean(styleEl),
            hdrPos: hdr ? getComputedStyle(hdr).position : '',
            wrapPadTop: wrap ? getComputedStyle(wrap).paddingTop : ''
          };
        })()`).catch(() => ({}));
        if (dtFloatingCheck.hasFloatingStyle && dtFloatingCheck.hdrPos === 'absolute' && dtFloatingCheck.wrapPadTop === '48px') break;
        await wait(120);
      }
      assert.equal(dtFloatingCheck.hasFloatingStyle, true);
      assert.equal(dtFloatingCheck.hdrPos, 'absolute');
      assert.equal(dtFloatingCheck.wrapPadTop, '48px');
      if (process.env.AERO_DEVTOOLS_PREVIEW) {
        fs.mkdirSync(path.dirname(process.env.AERO_DEVTOOLS_PREVIEW), { recursive: true });
        fs.writeFileSync(process.env.AERO_DEVTOOLS_PREVIEW, (await dtWc.capturePage()).toPNG());
        await dtWc.executeJavaScript("(() => { const w = document.querySelector('.elements-wrap'); if (w) w.scrollTop = 36; })()").catch(() => {});
        await wait(160);
        const scrolledPath = process.env.AERO_DEVTOOLS_PREVIEW.replace(/\.png$/i, '-scrolled.png');
        fs.writeFileSync(scrolledPath, (await dtWc.capturePage()).toPNG());
      }
      await run("closeDevTools();");
      for (let i = 0; i < 20 && win.contentView.children.length > 0; i++) await wait(50);
      assert.equal(win.contentView.children.length, 0);

      // Local files: open HTML by OS path, follow sibling local link, navigate HTTP->file via IPC, block remote JS->file
      const localFile1 = path.join(profile, 'local-test.html');
      const localFile2 = path.join(profile, 'local-page2.html');
      const localFile1Url = require('node:url').pathToFileURL(localFile1).href;
      fs.writeFileSync(localFile1, '<!doctype html><html><head><title>Fichier local Aero</title></head><body><h1>Bonjour local</h1><a id="next" href="local-page2.html">Suivant</a></body></html>');
      fs.writeFileSync(localFile2, '<!doctype html><html><head><title>Page locale 2</title></head><body><h1>Deuxieme page</h1></body></html>');

      const localTabId = await run(`(() => {
        const t = createNewTab(${JSON.stringify(localFile1)}, false, state.activeSpace);
        selectTab(t.id);
        return t.id;
      })()`);
      let localWc = null;
      let localHeading = '';
      let localTitle = '';
      for (let i = 0; i < 40; i++) {
        const gid = await run(`(() => { const w = document.querySelector('webview[data-id="${localTabId}"]'); try { return w ? w.getWebContentsId() : 0; } catch { return 0; } })()`);
        if (gid) {
          localWc = require('electron').webContents.fromId(gid);
          if (localWc && !localWc.isLoading()) {
            const info = await localWc.executeJavaScript("({ h1: document.querySelector('h1')?.textContent || '', title: document.title })").catch(() => ({}));
            if (info.h1 === 'Bonjour local') {
              localHeading = info.h1;
              localTitle = info.title;
              break;
            }
          }
        }
        await wait(100);
      }
      assert.equal(localHeading, 'Bonjour local');
      assert.equal(localTitle, 'Fichier local Aero');
      const localTabUrl = await run(`state.tabs.find(t => t.id === ${JSON.stringify(localTabId)})?.url || ''`);
      assert.ok(localTabUrl.startsWith('file:///'), `Expected file:/// URL, got ${localTabUrl}`);

      // Follow sibling local link inside local HTML file
      await localWc.executeJavaScript("document.getElementById('next').click()");
      let page2Title = '';
      for (let i = 0; i < 30; i++) {
        if (localWc && !localWc.isLoading()) {
          page2Title = await localWc.executeJavaScript('document.title').catch(() => '');
          if (page2Title === 'Page locale 2') break;
        }
        await wait(100);
      }
      assert.equal(page2Title, 'Page locale 2');
      await run(`closeTab(${JSON.stringify(localTabId)});`);

      // Remote HTTP tab: JS navigation to file:// MUST be blocked, while explicit navigateTab MUST succeed
      const httpTabId = await run(`(() => {
        const t = createNewTab(${JSON.stringify('http://127.0.0.1:' + server.address().port + '/')}, false, state.activeSpace);
        selectTab(t.id);
        return t.id;
      })()`);
      let httpWc = null;
      for (let i = 0; i < 40; i++) {
        const gid = await run(`(() => { const w = document.querySelector('webview[data-id="${httpTabId}"]'); try { return w ? w.getWebContentsId() : 0; } catch { return 0; } })()`);
        if (gid) {
          httpWc = require('electron').webContents.fromId(gid);
          if (httpWc && !httpWc.isLoading() && (httpWc.getURL() || '').startsWith('http://127.0.0.1:')) break;
        }
        await wait(100);
      }
      assert.ok(httpWc && (httpWc.getURL() || '').startsWith('http://127.0.0.1:'));
      await httpWc.executeJavaScript(`location.href = ${JSON.stringify(localFile1Url)}`).catch(() => {});
      await wait(350);
      assert.ok((httpWc.getURL() || '').startsWith('http://127.0.0.1:'), `Remote page must not navigate to file://, got ${httpWc.getURL()}`);

      await run(`navigateTab(${JSON.stringify(httpTabId)}, ${JSON.stringify(localFile1)});`);
      let navLocalTitle = '';
      for (let i = 0; i < 30; i++) {
        if (!httpWc.isLoading() && (httpWc.getURL() || '').startsWith('file:///')) {
          navLocalTitle = await httpWc.executeJavaScript('document.title').catch(() => '');
          if (navLocalTitle === 'Fichier local Aero') break;
        }
        await wait(100);
      }
      assert.equal(navLocalTitle, 'Fichier local Aero');
      await run(`closeTab(${JSON.stringify(httpTabId)});`);

      // L'Aérologie real Windows .lnk shortcut creation/readback in isolated temp profile + standalone PWA window
      if (process.platform === 'win32') {
        const { shell, nativeImage } = require('electron');
        const aerologieShortcuts = require('../aerologie-shortcuts');
        const fakeAppData = path.join(profile, 'mock-appdata');
        const fakeDesktop = path.join(profile, 'mock-desktop');
        const fakeIcons = path.join(profile, 'mock-icons');
        const onePxPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        const scRes = aerologieShortcuts.setShortcut({
          appId: 'calculatrice',
          location: 'both',
          enabled: true,
          iconPngDataUrl: onePxPng,
          appDataDir: fakeAppData,
          desktopDir: fakeDesktop,
          iconsDir: fakeIcons,
          fallbackIcoPath: path.join(__dirname, '..', 'assets', 'aero-icon.ico'),
          execPath: process.execPath,
          isPackaged: false,
          repoDir: path.join(__dirname, '..'),
          nativeImage,
          writeShortcutLink: shell.writeShortcutLink.bind(shell)
        });
        assert.equal(scRes.ok, true);
        assert.equal(scRes.startMenu, true);
        assert.equal(scRes.desktop, true);
        assert.equal(fs.existsSync(scRes.iconPath), true);
        const { startMenuPath } = aerologieShortcuts.getShortcutPaths('calculatrice', { appDataDir: fakeAppData, desktopDir: fakeDesktop });
        const linkInfo = shell.readShortcutLink(startMenuPath);
        assert.ok(String(linkInfo.args || '').includes('--aero-app=calculatrice'));
        assert.equal(linkInfo.appUserModelId, 'com.aero.browser.app.calculatrice');
      }

      const launchRes = await run("window.api.invoke('launch-aerologie-window', { appId: 'calculatrice' })");
      assert.equal(launchRes.ok, true);
      let pwaWin = null;
      for (let i = 0; i < 40; i++) {
        pwaWin = BrowserWindow.getAllWindows().find(w => w !== win && !w.isDestroyed());
        if (pwaWin) {
          const mounted = await pwaWin.webContents.executeJavaScript("Boolean(document.querySelector('.pwa-body .fx-calc-shell'))").catch(() => false);
          if (mounted) break;
        }
        await wait(100);
      }
      assert.ok(pwaWin, 'Standalone PWA window should open');
      assert.equal(await pwaWin.webContents.executeJavaScript("Boolean(document.querySelector('.pwa-body .fx-calc-shell'))"), true);
      if (process.env.AERO_PWA_PREVIEW) {
        await wait(180);
        fs.mkdirSync(path.dirname(process.env.AERO_PWA_PREVIEW), { recursive: true });
        fs.writeFileSync(process.env.AERO_PWA_PREVIEW, (await pwaWin.webContents.capturePage()).toPNG());
      }
      pwaWin.close();
      for (let i = 0; i < 20 && !pwaWin.isDestroyed(); i++) await wait(50);
      assert.equal(pwaWin.isDestroyed(), true);

      // Verify automatic interception of HTTP PDFs into Aero's Lecteur PDF (never Chrome PDF viewer)
      const baseOrigin = await run("new URL(state.tabs[0].url).origin");
      await run(`{ const pt = createNewTab(${JSON.stringify(baseOrigin + '/road-map.pdf')}, false, 0, 'Road Map'); selectTab(pt.id); }`);
      let pdfIntercepted = false;
      let interceptedTitle = '';
      for (let i = 0; i < 60; i++) {
        const pdfWcId = await run(`(() => {
          const w = document.querySelector('#left-panel webview.aerologie-webview[data-app-id="pdf"]:not(.offscreen-tab)');
          if (!w || typeof w.getWebContentsId !== 'function') return 0;
          try { return w.getWebContentsId() || 0; } catch { return 0; }
        })()`);
        if (pdfWcId > 0) {
          const pdfWc = webContents.fromId(pdfWcId);
          if (pdfWc && !pdfWc.isDestroyed()) {
            const res = await pdfWc.executeJavaScript(`({
              hasCanvas: Boolean(document.querySelector('.aerologie-surface[data-app-id="pdf"] .pdf-page-canvas')),
              title: document.querySelector('.aerologie-surface[data-app-id="pdf"] .pdf-doc-title')?.textContent?.trim() || ''
            })`).catch(() => null);
            if (res?.hasCanvas) {
              pdfIntercepted = true;
              interceptedTitle = res.title;
              break;
            }
          }
        }
        await wait(100);
      }
      assert.equal(pdfIntercepted, true, 'HTTP PDF should open inside Aero PDF reader instead of Chrome PDF viewer');
      assert.equal(interceptedTitle, 'Road_Map.pdf');
      await run("closeTab(state.activeTabId.left);");

      assert.deepEqual(errors,[]);
      console.log('Integration OK',process.versions.electron,process.versions.chrome);
      app.exit(0);
    } catch (error) { console.error(errors,error); app.exit(1); }
  });
});
setTimeout(()=>{ console.error('Integration timeout',errors); app.exit(1); },55000);
server.listen(0,'127.0.0.1',() => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  fs.writeFileSync(path.join(profile,'aero-settings.json'), JSON.stringify({ startupBehavior: 'restore' }));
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
