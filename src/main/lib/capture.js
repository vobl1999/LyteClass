'use strict';

const { BrowserWindow, nativeImage } = require('electron');

function dataUrlToBuffer(dataUrl) {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  return Buffer.from(m[1], 'base64');
}

function makeThumbBuffer(dataUrl) {
  const img = nativeImage.createFromDataURL(dataUrl);
  if (img.isEmpty()) return null;
  const size = img.getSize();
  const width = 360;
  const height = Math.max(1, Math.round((size.height / Math.max(1, size.width)) * width));
  return img.resize({ width, height, quality: 'good' }).toJPEG(76);
}

class CaptureService {
  constructor({ preloadPath, htmlPath, session, log = () => {} }) {
    this.preloadPath = preloadPath;
    this.htmlPath = htmlPath;
    this.session = session;
    this.log = log;
    this.win = null;
    this.ready = null;
    this._queue = Promise.resolve();
    this._installPermissionHandlers();
  }

  _installPermissionHandlers() {
    if (!this.session) return;
    this.session.setPermissionRequestHandler((wc, permission, callback, details) => {
      if (permission !== 'media' || !this.win || wc !== this.win.webContents) {
        callback(false);
        return;
      }
      const mediaTypes = (details && details.mediaTypes) || [];
      const wantsAudio = mediaTypes.includes('audio');
      callback(!wantsAudio);
    });
    this.session.setPermissionCheckHandler((wc, permission, origin, details) => {
      if (permission !== 'media') return false;
      if (!this.win || wc !== this.win.webContents) return false;
      if (details && details.mediaType === 'audio') return false;
      return true;
    });
  }

  async init() {
    if (this.win && !this.win.isDestroyed()) return;
    this.win = new BrowserWindow({
      width: 640,
      height: 360,
      show: false,
      skipTaskbar: true,
      focusable: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        session: this.session,
        webSecurity: true
      }
    });
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    await this.win.loadFile(this.htmlPath);
    // Wait for the helper page script to signal readiness.
    await this.win.webContents.executeJavaScript('window.__cgReady || true').catch(() => null);
  }

  _enqueue(task) {
    const run = this._queue.then(task, task);
    this._queue = run.catch(() => null);
    return run;
  }

  grab() {
    return this._enqueue(async () => {
      if (!this.win || this.win.isDestroyed()) await this.init();
      const result = await Promise.race([
        this.win.webContents.executeJavaScript('window.__cgGrab()'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('摄像头启动超时，请检查设备是否被占用')), 15000))
      ]);
      if (!result || !result.ok) {
        return { ok: false, error: (result && result.error) || '摄像头抓拍失败' };
      }
      const buffer = dataUrlToBuffer(result.dataUrl);
      if (!buffer || buffer.length < 100) return { ok: false, error: '摄像头返回了无效图像' };
      let thumbBuffer = dataUrlToBuffer(result.thumbDataUrl);
      if (!thumbBuffer) thumbBuffer = makeThumbBuffer(result.dataUrl);
      if (!thumbBuffer) return { ok: false, error: '无法生成缩略图' };
      return {
        ok: true,
        buffer,
        thumbBuffer,
        width: Number(result.width) || 0,
        height: Number(result.height) || 0,
        deviceLabel: result.deviceLabel || ''
      };
    });
  }

  test() {
    return this._enqueue(async () => {
      if (!this.win || this.win.isDestroyed()) await this.init();
      try {
        const result = await Promise.race([
          this.win.webContents.executeJavaScript('window.__cgTest()'),
          new Promise((_, reject) => setTimeout(() => reject(new Error('摄像头检测超时')), 12000))
        ]);
        return result || { ok: false, error: '未获取到摄像头响应' };
      } catch (err) {
        return { ok: false, error: err.message || '摄像头检测失败' };
      }
    });
  }

  destroy() {
    if (this.win && !this.win.isDestroyed()) {
      try { this.win.destroy(); } catch { /* ignore */ }
    }
    this.win = null;
  }
}

module.exports = { CaptureService, dataUrlToBuffer, makeThumbBuffer };
