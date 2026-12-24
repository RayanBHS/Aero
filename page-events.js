const {webURL, allowedPartition} = require('./security');
const allowed = url => url === 'about:blank' || webURL(url);

// Page keyboard events do not bubble out of Electron guest views.
module.exports = function attachPageEvents(host, guests = new Set(), hooks = {}) {
  host.on('will-navigate', event => event.preventDefault());
  host.on('will-redirect', event => event.preventDefault());
  host.on('will-attach-webview', (event, prefs, params) => {
    if (!allowed(params.src) || !allowedPartition(params.partition) || params.preload || params.webpreferences ||
        params.nodeintegration || params.disablewebsecurity) {
      event.preventDefault();
      return;
    }
    delete prefs.preload;
    delete prefs.preloadURL;
    Object.assign(prefs, {
      nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
      webviewTag: false, plugins: false, experimentalFeatures: false
    });
  });
  host.setWindowOpenHandler(() => ({action: 'deny'}));
  host.on('did-attach-webview', (_, page) => {
    guests.add(page);
    if (hooks.onGuestSession && page.session) hooks.onGuestSession(page.session);
    if (hooks.onGuestAttach) hooks.onGuestAttach(page);
    require('./tab-activity').track(page);
    page.once('destroyed', () => guests.delete(page));
    const restrict = event => {
      if (event.isMainFrame !== false && !allowed(event.url)) event.preventDefault();
    };
    page.on('will-navigate', restrict);
    page.on('will-redirect', restrict);
    const hasPopupDims = features => /\b(width|height)=/i.test(features || '');
    const transientFrames = new Set();

    page.setWindowOpenHandler(details => {
      const targetUrl = details.url || '';
      const isSized = hasPopupDims(details.features);
      const isBlank = targetUrl === '' || targetUrl === 'about:blank';

      // Cas A: Popup dimensionnée OAuth / SSO / paiement (conserve window.opener)
      if (isSized && (isBlank || allowed(targetUrl))) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 540,
            height: 680,
            autoHideMenuBar: true,
            parent: hooks.getParentWindow ? hooks.getParentWindow() : undefined,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false
            }
          }
        };
      }

      // Cas B: Ouverture SPA asynchrone via about:blank sans dimensions
      if (isBlank && !isSized) {
        transientFrames.add(details.frameName || '__blank__');
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            show: false,
            width: 900,
            height: 680,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false
            }
          }
        };
      }

      // Cas C: Lien target="_blank" ou window.open('https://...', '_blank') direct
      if (webURL(targetUrl)) {
        host.send('open-tab', targetUrl, {
          sourceId: page.id,
          disposition: details.disposition,
          features: details.features || ''
        });
      }
      return {action: 'deny'};
    });

    page.on('did-create-window', (childWin, details) => {
      const childWc = childWin.webContents;
      const key = details.frameName || '__blank__';
      const isTransient = !childWin.isVisible() && !hasPopupDims(details.features) &&
        (transientFrames.has(key) || !details.url || details.url === 'about:blank');
      transientFrames.delete(key);

      if (hooks.onGuestSession && childWc.session) hooks.onGuestSession(childWc.session);

      if (isTransient) {
        let settled = false;
        const timer = setTimeout(() => {
          if (!childWin.isDestroyed()) childWin.destroy();
        }, 8000);
        childWc.once('destroyed', () => clearTimeout(timer));

        const interceptFirstNav = (event, navUrl) => {
          const nextUrl = navUrl || event.url || '';
          if (!nextUrl || nextUrl === 'about:blank') return;
          if (!webURL(nextUrl)) {
            event.preventDefault();
            return;
          }
          if (settled) { event.preventDefault(); return; }
          settled = true;
          event.preventDefault();
          clearTimeout(timer);
          host.send('open-tab', nextUrl, {
            sourceId: page.id,
            disposition: details.disposition || 'foreground-tab'
          });
          if (!childWin.isDestroyed()) childWin.destroy();
        };
        childWc.on('will-navigate', interceptFirstNav);
        childWc.on('will-redirect', interceptFirstNav);
        childWc.setWindowOpenHandler(sub => {
          if (webURL(sub.url)) {
            host.send('open-tab', sub.url, { sourceId: page.id, disposition: sub.disposition });
          }
          return {action: 'deny'};
        });
        return;
      }

      // Cas A: Popup OAuth / SSO visible — restreindre aux URL autorisées
      const childRestrict = event => {
        if (event.isMainFrame !== false && !allowed(event.url)) event.preventDefault();
      };
      childWc.on('will-navigate', childRestrict);
      childWc.on('will-redirect', childRestrict);
      childWc.setWindowOpenHandler(sub => {
        if (webURL(sub.url)) {
          host.send('open-tab', sub.url, { sourceId: page.id, disposition: sub.disposition });
        }
        return {action: 'deny'};
      });
    });
    page.on('context-menu', (_event, params) => {
      if (hooks.onContextMenu) hooks.onContextMenu(page, params);
    });
    page.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const rawKey = input.key;
      const key = rawKey.toLowerCase();

      if (rawKey === 'Escape' && !input.control && !input.alt && !input.meta) {
        if (!input.isAutoRepeat) host.send('page-shortcut', {key: 'escape', id: page.id});
        return;
      }

      if (!input.control || input.meta) return;

      // Ctrl+Shift shortcuts
      if (input.shift && !input.alt) {
        const shiftMap = { t: 'restore-tab', n: 'private-tab', s: 'capture' };
        if (shiftMap[key]) {
          event.preventDefault();
          if (!input.isAutoRepeat) host.send('page-shortcut', {key: shiftMap[key], id: page.id});
        }
        return;
      }

      // Ctrl+Alt shortcuts
      if (input.alt && !input.shift) {
        if (['arrowleft', 'arrowright', 'n'].includes(key)) {
          event.preventDefault();
          if (!input.isAutoRepeat) host.send('page-shortcut', {key: key === 'n' ? 'little-arc' : key, id: page.id});
        }
        return;
      }

      // Ctrl shortcuts (no Shift, no Alt)
      if (!input.shift && !input.alt) {
        if (['t', 'l', 'w', 's', 'f', 'tab'].includes(key)) {
          event.preventDefault();
          if (!input.isAutoRepeat) host.send('page-shortcut', {key, id: page.id});
          return;
        }
        if (['+', '=', '-', '0'].includes(rawKey)) {
          event.preventDefault();
          const zoomAction = rawKey === '0' ? 'zoom-reset' : rawKey === '-' ? 'zoom-out' : 'zoom-in';
          host.send('page-shortcut', {key: zoomAction, id: page.id});
        }
      }
    });
  });
};
