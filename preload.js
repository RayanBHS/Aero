const { contextBridge, ipcRenderer } = require('electron');

// Expose protected APIs to the renderer process
contextBridge.exposeInMainWorld('api', {
  send: (channel, data) => {
    const validChannels = [
      'minimize-window',
      'maximize-window',
      'close-window',
      'save-history',
      'save-settings',
      'save-tabs',
      'save-spaces',
      'save-folders',
      'save-boosts',
      'save-notes',
      'cancel-download',
      'pause-download',
      'resume-download',
      'open-download',
      'show-download-in-folder',
      'open-little-arc',
      'set-space-color'
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.send(channel, data);
    }
  },
  receive: (channel, func) => {
    const validChannels = [
      'ad-blocked',
      'open-tab',
      'context-action',
      'page-shortcut',
      'initial-stats',
      'download-update',
      'mouse-nav-command',
      'update-status'
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (event, ...args) => func(...args));
    }
  },
  invoke: (channel, data) => {
    const validChannels = [
      'sleepable-pages',
      'reset-permissions',
      'clear-browsing-data',
      'load-history',
      'load-settings',
      'load-tabs',
      'load-spaces',
      'load-folders',
      'load-boosts',
      'load-notes',
      'load-downloads',
      'get-initial-stats',
      'capture-rect',
      'preview-url',
      'ask-ai',
      'query-page-text',
      'toggle-pip',
      'apply-boost-js',
      'start-zap',
      'set-guest-zoom',
      'load-extension',
      'list-extensions',
      'remove-extension',
      'get-update-info',
      'check-for-updates',
      'install-update'
    ];
    if (validChannels.includes(channel)) {
      return ipcRenderer.invoke(channel, data);
    }
    return Promise.reject(new Error(`Unauthorized IPC channel: ${channel}`));
  }
});
