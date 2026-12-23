'use strict';

const { BrowserWindow, screen } = require('electron');

const ACTION_SUMMARY = {
  file_create: '创建了文件',
  folder_create: '创建了文件夹',
  file_modify: '修改了文件',
  file_open: '打开了文件',
  folder_open: '打开了文件夹',
  app_open: '打开了应用',
  system: '执行了系统操作',
  manual: '管理员手动抓拍'
};

function actionSummary(type) {
  return ACTION_SUMMARY[type] || '执行了受控操作';
}

class OverlayService {
  constructor({ preloadPath, htmlPath, log = () => {} }) {
    this.preloadPath = preloadPath;
    this.htmlPath = htmlPath;
    this.log = log;
    this.win = null;
    this.ready = false;
    this.current = null;
    this.dismissTimer = null;
    this._readyPromise = null;
  }

  async init() {
    if (this.win && !this.win.isDestroyed()) return;
    this.win = new BrowserWindow({
      width: 940,
      height: 172,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullScreenable: false,
      skipTaskbar: true,
      focusable: true,
      alwaysOnTop: true,
      hasShadow: false,
      roundedCorners: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        webSecurity: true
      }
    });
    this.win.setAlwaysOnTop(true, 'screen-saver');
    try { this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* ignore */ }
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    this._readyPromise = new Promise((resolve) => {
      this.win.webContents.once('did-finish-load', () => {
        this.ready = true;
        resolve();
      });
    });
    await this.win.loadFile(this.htmlPath);
    await this._readyPromise;
  }

  async _send(channel, payload) {
    if (!this.win || this.win.isDestroyed()) return;
    if (!this.ready) await this._readyPromise;
    try {
      this.win.webContents.send(channel, payload);
    } catch (err) {
      this.log('overlay send failed: ' + err.message);
    }
  }

  _clearTimer() {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }

  async show({ event, settings, windowLabel = '监控时段' }) {
    await this.init();
    this._clearTimer();
    const display = screen.getPrimaryDisplay();
    const area = display.workArea;
    const width = Math.max(680, Math.min(960, area.width - 32));
    const height = 148;
    const x = area.x + Math.round((area.width - width) / 2);
    const y = area.y + 12;
    try {
      this.win.setBounds({ x, y, width, height });
    } catch { /* ignore */ }

    const wasVisible = this.win.isVisible();
    const delayMs = settings.alert.captureEnabled ? settings.alert.captureDelaySec * 1000 : 0;
    const autoDismissMs = Math.max(settings.alert.durationSec * 1000, delayMs + 6500, 6500);
    this.current = { id: event.id, shownAt: Date.now() };
    await this._send('overlay:show', {
      event: {
        id: event.id,
        ts: event.ts,
        title: event.title,
        target: event.target,
        type: event.type,
        typeLabel: event.typeLabel,
        terminal: event.terminal
      },
      alertTitle: settings.alert.title,
      actionSummary: actionSummary(event.type),
      captureEnabled: settings.alert.captureEnabled !== false,
      captureDelaySec: settings.alert.captureDelaySec || 0,
      durationSec: settings.alert.durationSec || 10,
      windowLabel,
      autoDismissMs,
      animate: !wasVisible
    });
    if (this.win && !this.win.isDestroyed()) {
      this.win.setAlwaysOnTop(true, 'screen-saver');
      this.win.showInactive();
      try { this.win.moveTop(); } catch { /* ignore */ }
    }
    this.dismissTimer = setTimeout(() => {
      this.dismiss();
    }, autoDismissMs);
  }

  async sendCaptureState(state) {
    if (!this.current || state.eventId !== this.current.id) return;
    await this._send('overlay:capture', state);
  }

  dismiss() {
    this._clearTimer();
    this.current = null;
    if (this.win && !this.win.isDestroyed()) {
      try { this.win.hide(); } catch { /* ignore */ }
    }
  }

  destroy() {
    this._clearTimer();
    this.current = null;
    if (this.win && !this.win.isDestroyed()) {
      try { this.win.destroy(); } catch { /* ignore */ }
    }
    this.win = null;
  }
}

module.exports = { OverlayService, actionSummary, ACTION_SUMMARY };
