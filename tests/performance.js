// Compare the previous packaged build and current sources with the same local workload.
const {app, ipcMain} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'aero-perf-'));
app.setPath('userData',profile);
app.on('web-contents-created', (_ev, contents) => {
  try { contents.setAudioMuted(true); } catch {}
});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((req,res) => {
  res.setHeader('Content-Type','text/html');
  res.end(`<title>Local ${Number(req.url.slice(1))}</title><input><script>
    window.buffer = new Uint8Array(8*1024*1024).fill(7);
    setInterval(()=>{const end=performance.now()+2; while(performance.now()<end){}},100);
  </script>`);
});
let saves = 0;
ipcMain.on('save-tabs',()=>saves++);
const errors = [];
app.on('browser-window-created',(_,win) => {
  win.setOpacity(0.01);
  const wc = win.webContents;
  const run = script => wc.executeJavaScript(script);
  wc.on('console-message', e => { if (e.level === 'error') errors.push(e.message); });
  wc.once('did-finish-load', async () => {
    try {
      await wait(1200);
      assert.equal(await run('state.tabs.length'),100);
      console.log('Restored views:',await run('document.querySelectorAll("webview").length'));
      for(let i=1;i<24;i++) {
        await run("selectTab('tab_"+i+"')");
        // Wait for the loaded document rather than depending on scheduler speed.
        for (let n=0;n<100;n++) {
          if (await run('state.tabs['+i+'].title.startsWith("Local")')) break;
          await wait(50);
        }
        await wait(80);
      }
      for(let i=0;i<80 && !await run("state.tabs.slice(0,24).every(t=>t.title.startsWith('Local'))");i++) await wait(100);
      assert.equal(await run("state.tabs.filter(t=>t.title.startsWith('Local')).length"),24);
      await run("state.tabs.slice(0,23).forEach((t,i)=>t.lastAccessed=Date.now()-125000+i)");
      // Both versions run their regular timer at 30 seconds. Only the timestamps are simulated.
      await wait(30000);
      assert.equal(await run('state.tabs.length'),100);
      const samples=[];
      app.getAppMetrics();
      for(let i=0;i<6;i++) {
        await wait(1000);
        const metrics=app.getAppMetrics();
        samples.push({
          privateMiB:metrics.reduce((n,m)=>n+m.memory.privateBytes,0)/1024,
          cpu:metrics.reduce((n,m)=>n+m.cpu.percentCPUUsage,0)
        });
      }
      const mean = key => +(samples.reduce((n,m)=>n+m[key],0)/samples.length).toFixed(2);
      console.log({privateMiB:mean('privateMiB'),cpuPercent:mean('cpu'),saves,
        guests: await run("document.querySelectorAll('webview[src]').length"),
        sleeping:await run('state.tabs.filter(t=>t.sleeping).length')});
      assert.deepEqual(errors,[]);
      app.exit(0);
    } catch (error) { console.error(errors,error); app.exit(1); }
  });
});
setTimeout(()=>app.exit(1),75000);
server.listen(0,'127.0.0.1',() => {
  const tabs=Array.from({length:100},(_,i)=>({id:'tab_'+i,space:0,title:'Tab '+i,url:'http://127.0.0.1:'+server.address().port+'/'+i}));
  fs.writeFileSync(path.join(profile,'aero-settings.json'), JSON.stringify({ startupBehavior: 'restore' }));
  fs.writeFileSync(path.join(profile,'aero-tabs.json'), JSON.stringify(tabs));
  require('node:https').get = () => new (require('node:events').EventEmitter)();
  require(process.argv.includes('--baseline') ? (process.env.AERO_PERF_BASELINE || '../dist/performance/AeroBrowser-win32-x64/resources/app.asar/main.js') : '../main');
});
