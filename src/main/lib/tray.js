'use strict';

const { Tray, Menu, nativeImage } = require('electron');

class TrayService {
  constructor({ assetsDir, onOpen, onManualCapture, onRequestDisable, onResume, onOpenRecords, onOpenSchedule, onRequestQuit, log = () => {} }) {
    this.assetsDir = assetsDir;
    this.onOpen = onOpen;
    this.onManualCapture = onManualCapture;
    this.onRequestDisable = onRequestDisable;
    this.onResume = onResume;
    this.onOpenRecords = onOpenRecords;
    this.onOpenSchedule = onOpenSchedule;
    this.onRequestQuit = onRequestQuit;
    this.log = log;
    this.tray = null;
    this.state = null;
  }

  create() {
    if (this.tray) return this.tray;
    try {
      const icon = nativeImage.createFromPath(`${this.assetsDir}/tray-idle.png`);
      this.tray = new Tray(icon);
      this.tray.on('double-click', () => this.onOpen());
      this.tray.on('click', () => this.onOpen());
      this.update({ status: 'setup', statusText: '等待完成初始化设置' });
      return this.tray;
    } catch (err) {
      this.log('tray create failed: ' + err.message);
      this.tray = null;
      return null;
    }
  }

  _iconFor(status) {
    const name = status === 'running' ? 'tray-running.png' : status === 'paused' ? 'tray-paused.png' : 'tray-idle.png';
    return nativeImage.createFromPath(`${this.assetsDir}/${name}`);
  }

  update(state) {
    this.state = state;
    if (!this.tray) {
      try { this.create(); } catch { /* ignore */ }
      if (!this.tray) return;
    }
    const { status, statusText } = state;
    try {
      this.tray.setImage(this._iconFor(status));
      this.tray.setToolTip(`LyteClass+ 班级监控 · ${statusText}`);
    } catch { /* ignore */ }
    const paused = status === 'paused';
    const setup = status === 'setup';
    const template = [
      { label: `当前状态：${statusText}`, enabled: false },
      { type: 'separator' },
      { label: '打开监控主控制台', click: () => this.onOpen() },
      { label: '立即抓拍', enabled: !setup, click: () => this.onManualCapture() },
      paused
        ? { label: '恢复监控', click: () => this.onResume() }
        : { label: '临时关闭监控...', enabled: !setup, click: () => this.onRequestDisable() },
      { label: '查看抓拍记录', click: () => this.onOpenRecords() },
      { label: '监控时段与规则设置', click: () => this.onOpenSchedule() },
      { type: 'separator' },
      { label: '退出监控终端（需验证）', click: () => this.onRequestQuit() }
    ];
    try {
      this.tray.setContextMenu(Menu.buildFromTemplate(template));
    } catch (err) {
      this.log('tray menu update failed: ' + err.message);
    }
  }

  destroy() {
    if (this.tray) {
      try { this.tray.destroy(); } catch { /* ignore */ }
      this.tray = null;
    }
  }
}

module.exports = { TrayService };
