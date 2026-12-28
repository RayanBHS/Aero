const { contextBridge, ipcRenderer } = require('electron');

const VALID_ACTIONS = ['toggle-play', 'prev', 'next', 'mute', 'return', 'close'];

contextBridge.exposeInMainWorld('pipApi', {
  action: (type) => {
    if (VALID_ACTIONS.includes(type)) {
      ipcRenderer.send('pip-action', type);
    }
  },
  onAttach: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('pip-attach', (_event, payload) => callback(payload));
    }
  },
  onMeta: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('pip-meta', (_event, payload) => callback(payload));
    }
  }
});
