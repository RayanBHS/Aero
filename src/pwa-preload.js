'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('pwaApi', {
  windowAction: action => {
    if (['minimize', 'maximize', 'close', 'open-in-aero'].includes(action)) {
      ipcRenderer.send('pwa-window-action', action);
    }
  },
  loadNotes: () => ipcRenderer.invoke('pwa-load-notes'),
  saveNotes: notes => {
    if (Array.isArray(notes)) {
      ipcRenderer.send('pwa-save-notes', notes);
    }
  },
  onNotesSynced: fn => {
    if (typeof fn === 'function') {
      ipcRenderer.on('pwa-notes-synced', (_event, notes) => fn(notes));
    }
  },
  openPdfDialog: () => ipcRenderer.invoke('pwa-pdf-open-dialog'),
  readPdfFile: filePath => ipcRenderer.invoke('pwa-pdf-read-file', { filePath }),
  getPrinters: () => ipcRenderer.invoke('pwa-pdf-get-printers'),
  printPdf: payload => ipcRenderer.invoke('pwa-pdf-print-file', payload),
  savePdfFile: payload => ipcRenderer.invoke('pwa-pdf-save-file', payload),
  downloadPdfFile: payload => ipcRenderer.invoke('pwa-pdf-download-file', payload),
  pickMergePdfs: () => ipcRenderer.invoke('pwa-pdf-pick-merge-files'),
  pickImageFile: () => ipcRenderer.invoke('pwa-pdf-pick-image-file'),
  weatherSearch: query => ipcRenderer.invoke('pwa-weather-search', { query }),
  weatherForecast: (lat, lon) => ipcRenderer.invoke('pwa-weather-forecast', { lat, lon }),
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
