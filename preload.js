const { contextBridge, ipcRenderer, webUtils } = require('electron');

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
      'pdf-download-decision',
      'open-little-arc',
      'set-space-color',
      'request-guest-top-color',
      'update-devtools-bounds',
      'permission-response',
      'sync-pip-meta',
      'set-split-active',
      'preconnect-url',
      'open-new-window',
      'renderer-ready'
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
      'update-status',
      'guest-top-color',
      'guest-favicon',
      'password-form-detected',
      'password-form-submitted',
      'password-draft-state',
      'permission-request',
      'pdf-download-prompt',
      'pip-event',
      'page-context-menu',
      'open-aerologie-app',
      'open-pdf-data',
      'notes-synced',
      'chrome-context-menu',
      'guest-fullscreen',
      'extensions-updated'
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
      'load-startup-bundle',
      'load-tabs',
      'load-spaces',
      'load-folders',
      'load-boosts',
      'load-notes',
      'load-downloads',
      'get-download-dir',
      'pick-download-dir',
      'delete-download-file',
      'remove-download-entry',
      'clear-downloads',
      'get-initial-stats',
      'capture-rect',
      'preview-url',
      'ask-ai',
      'save-ai-key',
      'get-ai-status',
      'test-ai-connection',
      'ai-tidy-tabs',
      'query-page-text',
      'toggle-pip',
      'get-media-state',
      'media-control',
      'apply-boost-js',
      'start-zap',
      'set-guest-zoom',
      'set-tab-keep-active',
      'load-extension',
      'list-extensions',
      'remove-extension',
      'get-update-info',
      'check-for-updates',
      'install-update',
      'load-passwords',
      'save-password',
      'delete-password',
      'fill-guest-password',
      'get-win-hello-status',
      'unlock-password-vault',
      'reveal-password',
      'lock-password-vault',
      'attach-devtools',
      'detach-devtools',
      'open-detached-devtools',
      'open-local-file-dialog',
      'navigate-guest-local',
      'resolve-site-favicon',
      'search-suggestions',
      'translate-guest-page',
      'restore-guest-translation',
      'translate-text',
      'detect-guest-language',
      'capture-full-page',
      'page-context-command',
      'get-aerologie-shortcuts',
      'set-aerologie-shortcut',
      'launch-aerologie-window',
      'weather-search',
      'weather-forecast',
      'weather-locate',
      'pdf-open-dialog',
      'pdf-read-file',
      'pdf-get-printers',
      'pdf-print-file',
      'pdf-save-file',
      'pdf-download-file',
      'pdf-pick-merge-files',
      'pdf-pick-image-file',
      'image-save-file',
      'image-copy-clipboard',
      'image-read-file',
      'image-read-clipboard',
      'import-detect-browsers',
      'import-preview-source',
      'import-pick-file',
      'import-execute',
      'print-guest-page',
      'open-extension-popup',
      'install-extension-crx',
      'install-extension-webstore',
      'get-default-browser-status',
      'set-default-browser',
      'get-site-info',
      'revoke-site-permission',
      'clear-site-cookies',
      'query-reader-article',
      'fill-guest-autofill',
      'export-aero-backup',
      'export-bookmarks-html',
      'import-aero-backup'
    ];
    if (validChannels.includes(channel)) {
      return ipcRenderer.invoke(channel, data);
    }
    return Promise.reject(new Error(`Unauthorized IPC channel: ${channel}`));
  },
  getPathForFile: file => {
    try {
      return webUtils && typeof webUtils.getPathForFile === 'function'
        ? (webUtils.getPathForFile(file) || '')
        : '';
    } catch {
      return '';
    }
  }
});
