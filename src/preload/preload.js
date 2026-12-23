'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);
const subscribe = (channel, callback) => {
  const listener = (_event, data) => {
    try { callback(data); } catch (err) { console.error(err); }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('lyteclass', {
  getState: () => invoke('app:getState'),
  completeSetup: (payload) => invoke('auth:completeSetup', payload),
  disable: (payload) => invoke('auth:disable', payload),
  resume: () => invoke('auth:resume'),
  lockScreen: (payload) => invoke('auth:lockScreen', payload),
  lockConsole: () => invoke('auth:lockConsole'),
  unlockLocal: (payload) => invoke('auth:unlockLocal', payload),
  quit: (payload) => invoke('auth:quit', payload),
  changePassword: (payload) => invoke('auth:changePassword', payload),
  deleteRecord: (payload) => invoke('auth:deleteRecord', payload),
  deleteRecords: (payload) => invoke('auth:deleteRecords', payload),
  listRecords: (query) => invoke('records:list', { query }),
  getPhoto: (id, kind) => invoke('records:getPhoto', { id, kind }),
  exportRecords: (query) => invoke('records:export', { query }),
  saveSettings: (patch) => invoke('settings:save', { patch }),
  chooseDirectory: (title) => invoke('settings:chooseDirectory', { title }),
  testCamera: () => invoke('settings:testCamera'),
  manualCapture: () => invoke('monitor:manualCapture'),
  openDataDir: () => invoke('monitor:openDataDir'),
  dismissOverlay: () => invoke('overlay:dismiss'),
  onStateChanged: (cb) => subscribe('state:changed', cb),
  onEventNew: (cb) => subscribe('event:new', cb),
  onEventUpdated: (cb) => subscribe('event:updated', cb),
  onNavigate: (cb) => subscribe('ui:navigate', cb),
  onOpenDisableModal: (cb) => subscribe('ui:openDisableModal', cb),
  onOpenQuitModal: (cb) => subscribe('ui:openQuitModal', cb),
  onShowLockScreen: (cb) => subscribe('ui:showLockScreen', cb),
  onHideLockScreen: (cb) => subscribe('ui:hideLockScreen', cb)
});
