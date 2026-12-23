'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  onShow: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('overlay:show', listener);
    return () => ipcRenderer.removeListener('overlay:show', listener);
  },
  onCapture: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('overlay:capture', listener);
    return () => ipcRenderer.removeListener('overlay:capture', listener);
  },
  dismiss: () => ipcRenderer.invoke('overlay:dismiss')
});
