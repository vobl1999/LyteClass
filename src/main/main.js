'use strict';

const {
  app, BrowserWindow, ipcMain, Menu, dialog, shell, session, safeStorage, Notification,
  powerMonitor, screen
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const { Store } = require('./lib/store');
const {
  publicSettings, applyEditablePatch, CONSENT_VERSION, isSetupComplete
} = require('./lib/settings');
const { hashPassword, verifyPassword, validatePasswordPolicy, AuthGuard } = require('./lib/auth');
const {
  getScheduleStatus, formatDateKey, formatDateTime, formatTime, formatClock
} = require('./lib/time');
const { MonitorEngine } = require('./lib/monitor');
const { CaptureService } = require('./lib/capture');
const { grabScreen } = require('./lib/screenshot');
const { OverlayService } = require('./lib/overlay');
const { TrayService } = require('./lib/tray');
const { exportRecords } = require('./lib/exporter');

const APP_NAME = 'LyteClass+';
const isDev = !app.isPackaged;
const rawArgs = process.argv.slice(1);
const argValue = (prefix) => {
  const hit = rawArgs.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
};
const HIDDEN_START = rawArgs.includes('--hidden');
const TEST_MODE = process.env.LYTECLASS_TEST === '1';
const dataDirArg = argValue('--data-dir=');
if (dataDirArg) {
  app.setPath('userData', path.resolve(dataDirArg));
}

let store = null;
let monitor = null;
let captureService = null;
let overlayService = null;
let trayService = null;
let mainWindow = null;
let authGuard = null;
let isQuitting = false;
let cleanedUp = false;
let suppressUntil = 0;
let lastStatusCode = null;
let lastTrayText = null;
let lastEmittedTickKey = null;
let schedulerTimer = null;
let maintenanceTimer = null;
let closeHintShown = false;
const pendingCaptureTimers = new Set();
let captureChain = Promise.resolve();
const cameraStatus = { lastTest: null, lastError: null, lastCaptureAt: null };

const ASSETS_DIR = path.join(__dirname, '..', 'renderer', 'assets');
const PRELOAD_DIR = path.join(__dirname, '..', 'preload');
const RENDERER_DIR = path.join(__dirname, '..', 'renderer');

// ---------- helpers ----------

function logError(scope, err) {
  const msg = `[${new Date().toISOString()}] ${scope}: ${err && err.stack ? err.stack : err}\n`;
  try {
    console.error(msg.trim());
    if (store) fs.appendFileSync(path.join(store.logsDir, 'main-error.log'), msg, 'utf8');
  } catch { /* ignore */ }
}

function notify(title, body) {
  if (TEST_MODE) return;
  try {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false });
    n.on('click', () => showMainWindow());
    n.show();
  } catch { /* ignore */ }
}

function makeKeyProtector() {
  try {
    if (process.platform === 'linux' && typeof safeStorage.getSelectedStorageBackend === 'function') {
      const backend = safeStorage.getSelectedStorageBackend();
      if (!backend || backend === 'basic_text' || backend === 'unknown') return null;
    }
    if (safeStorage.isEncryptionAvailable()) {
      return {
        isAvailable: () => true,
        encryptString: (s) => safeStorage.encryptString(s),
        decryptString: (b) => safeStorage.decryptString(b)
      };
    }
  } catch { /* ignore */ }
  return null;
}

function defaultWatchRoots() {
  const roots = [];
  let home = '';
  try { home = path.resolve(app.getPath('home')); } catch { /* ignore */ }
  const add = (p) => {
    if (!p) return;
    let resolved;
    try { resolved = path.resolve(p); } catch { return; }
    // Never watch a whole user profile or drive root (e.g. Linux without XDG user dirs).
    if (home && resolved === home) return;
    if (path.dirname(resolved) === resolved) return;
    if (!roots.includes(resolved)) roots.push(resolved);
  };
  try { add(app.getPath('desktop')); } catch { /* ignore */ }
  try { add(app.getPath('documents')); } catch { /* ignore */ }
  try { add(app.getPath('downloads')); } catch { /* ignore */ }
  if (process.platform === 'win32') {
    const publicRoot = process.env.PUBLIC || 'C:\\Users\\Public';
    add(path.join(publicRoot, 'Desktop'));
    add(path.join(publicRoot, 'Documents'));
  }
  return roots;
}

function typeLabelFor(type) {
  const map = {
    file_create: '创建文件', folder_create: '创建文件', file_modify: '修改文件',
    file_open: '打开文件', folder_open: '打开文件', app_open: '打开应用',
    system: '系统操作', manual: '手动抓拍'
  };
  return map[type] || '操作记录';
}

// Decrypted capture images are cached as data URLs: thumbnails are requested on every state
// broadcast / record list load, full photos when the preview modal is opened repeatedly.
const THUMB_CACHE_LIMIT = 400;
const PHOTO_CACHE_LIMIT = 6;
const thumbCache = new Map();
const photoCache = new Map();

function cachedCaptureDataUrl(rel, cache, limit) {
  if (!rel) return null;
  if (cache.has(rel)) {
    const hit = cache.get(rel);
    cache.delete(rel);
    cache.set(rel, hit);
    return hit;
  }
  try {
    const buf = store.readCapture(rel);
    const url = `data:image/jpeg;base64,${buf.toString('base64')}`;
    cache.set(rel, url);
    while (cache.size > limit) cache.delete(cache.keys().next().value);
    return url;
  } catch {
    return null;
  }
}

function forgetCaptureCache(evt) {
  if (!evt) return;
  for (const rel of [evt.photoFile, evt.thumbFile, evt.screenFile, evt.screenThumbFile]) {
    if (!rel) continue;
    thumbCache.delete(rel);
    photoCache.delete(rel);
  }
}

function thumbDataUrl(evt) {
  if (!evt || !evt.thumbFile) return null;
  return cachedCaptureDataUrl(evt.thumbFile, thumbCache, THUMB_CACHE_LIMIT);
}

function screenThumbDataUrl(evt) {
  if (!evt || !evt.screenThumbFile) return null;
  return cachedCaptureDataUrl(evt.screenThumbFile, thumbCache, THUMB_CACHE_LIMIT);
}

function sanitizeEvent(evt, thumb) {
  if (!evt) return null;
  const out = { ...evt };
  if (thumb !== undefined) out.thumbDataUrl = thumb;
  return out;
}

function withThumbs(evt, thumb) {
  const out = sanitizeEvent(evt, thumb !== undefined ? thumb : thumbDataUrl(evt));
  if (!out) return null;
  const screen = screenThumbDataUrl(evt);
  if (screen) out.screenThumbDataUrl = screen;
  return out;
}

function isTrustedSender(event) {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents);
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send(channel, payload); } catch { /* ignore */ }
  }
}

function suppressMonitoring(ms = 4000) {
  suppressUntil = Math.max(suppressUntil, Date.now() + ms);
}

// ---------- status ----------

function currentBootTime() {
  return Date.now() - os.uptime() * 1000;
}

function clearDisableState() {
  const m = store.settings.monitor;
  m.disabledUntil = null;
  m.disabledUntilReboot = false;
  m.disabledAt = null;
  m.disabledAtBootTime = null;
}

function checkDisableExpiry(now) {
  const m = store.settings.monitor;
  let changed = false;
  if (m.disabledUntil && now >= m.disabledUntil) {
    clearDisableState();
    store.saveSettings();
    store.audit('temp_disable_expired', { reason: 'timeout' }, 'system');
    changed = true;
    notify('LyteClass+ 监控已恢复', '临时关闭时长已结束，监控已自动恢复运行。');
  }
  if (m.disabledUntilReboot) {
    const boot = currentBootTime();
    if (m.disabledAtBootTime && Math.abs(boot - m.disabledAtBootTime) > 120000) {
      clearDisableState();
      store.saveSettings();
      store.audit('temp_disable_expired', { reason: 'reboot' }, 'system');
      changed = true;
      notify('LyteClass+ 监控已恢复', '设备已重新启动，监控已恢复运行。');
    }
  }
  return changed;
}

function computeStatus(now = Date.now()) {
  checkDisableExpiry(now);
  const settings = store.settings;
  const setupComplete = isSetupComplete(settings);
  const m = settings.monitor;
  const tempDisabled = Boolean((m.disabledUntil && now < m.disabledUntil) || m.disabledUntilReboot);
  const schedule = getScheduleStatus(settings.schedule, now);
  const inWindow = schedule.allDay || schedule.inWindow;
  const active = setupComplete && inWindow && !tempDisabled;
  const today = store.countToday(now);

  let statusCode = 'setup';
  let statusText = '等待完成初始化';
  if (setupComplete) {
    if (tempDisabled) {
      statusCode = 'paused';
      if (m.disabledUntilReboot) {
        statusText = '临时关闭中 · 直到下次开机';
      } else {
        const remain = Math.max(0, m.disabledUntil - now);
        const mins = Math.floor(remain / 60000);
        const secs = Math.floor((remain % 60000) / 1000);
        statusText = `临时关闭中 · 剩余 ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      }
    } else if (!inWindow) {
      statusCode = 'inactive';
      statusText = '非监控时段';
    } else {
      statusCode = 'running';
      statusText = '监控运行中';
    }
  }

  let periodText = '';
  if (!settings.schedule.enabled) {
    periodText = '全时段监控（未启用定时时段）';
  } else if (schedule.current) {
    periodText = `${schedule.current.label} ${schedule.current.start} - ${schedule.current.end}`;
  } else if (schedule.next) {
    const nextDay = new Date(schedule.nextAt);
    const isToday = formatDateKey(schedule.nextAt) === formatDateKey(now);
    periodText = `当前不在监控时段 · 下一时段 ${schedule.next.label} ${isToday ? '今天' : `${nextDay.getMonth() + 1}月${nextDay.getDate()}日`} ${schedule.next.start}`;
  } else {
    periodText = '当前不在监控时段';
  }

  let engineStatus = { running: false, roots: [], processWatcher: 'off', processReady: false };
  if (monitor) {
    try { engineStatus = monitor.getStatus(); } catch { /* ignore */ }
  }

  return {
    setupComplete,
    monitoringActive: active,
    consoleLocked: Boolean(settings.consoleLocked),
    statusCode,
    statusText,
    tempDisabled,
    disabledUntil: tempDisabled ? m.disabledUntil : null,
    disabledUntilReboot: tempDisabled && m.disabledUntilReboot,
    disabledRemainingMs: tempDisabled && m.disabledUntil ? Math.max(0, m.disabledUntil - now) : null,
    scheduleEnabled: settings.schedule.enabled,
    inWindow,
    currentWindow: schedule.current ? { label: schedule.current.label, start: schedule.current.start, end: schedule.current.end } : null,
    nextWindow: schedule.next && schedule.nextAt ? {
      label: schedule.next.label, start: schedule.next.start, end: schedule.next.end, at: schedule.nextAt
    } : null,
    periodText,
    today,
    totalEvents: store.events.length,
    camera: { ...cameraStatus },
    engine: engineStatus,
    keyProtection: store.keyProtection,
    dataDir: store.dataDir,
    capturesDir: store.capturesDir,
    logsDir: store.logsDir,
    version: app.getVersion(),
    now
  };
}

function publicState() {
  const status = computeStatus();
  const recent = store.events.slice(0, 3).map((e) => withThumbs(e));
  return {
    settings: publicSettings(store.settings),
    status,
    recent,
    warnings: store.loadWarnings.slice()
  };
}

function tickKey(status) {
  return [
    status.statusCode,
    status.monitoringActive ? '1' : '0',
    status.disabledUntilReboot ? 'r' : '',
    status.disabledUntil ? Math.ceil(status.disabledUntil / 1000) : '',
    status.consoleLocked ? 'L' : '',
    status.today.reminders,
    status.today.captures,
    status.totalEvents,
    status.currentWindow ? status.currentWindow.label : '',
    status.nextWindow ? `${status.nextWindow.label}@${status.nextWindow.at}` : ''
  ].join('|');
}

function emitState() {
  const state = publicState();
  lastEmittedTickKey = tickKey(state.status);
  sendToRenderer('state:changed', state);
  updateTray(state.status);
  return state;
}

function updateTray(status) {
  if (!trayService) return;
  let text = status.statusText;
  if (status.tempDisabled && status.disabledUntil && !status.disabledUntilReboot) {
    const mins = Math.max(1, Math.ceil(status.disabledRemainingMs / 60000));
    text = `临时关闭中（剩余约 ${mins} 分钟）`;
  }
  const key = `${status.statusCode}|${text}`;
  if (key === lastTrayText) return;
  lastTrayText = key;
  trayService.update({ status: status.statusCode, statusText: text });
}

// ---------- monitoring lifecycle ----------

function evaluateMonitoring(reason = 'tick', { silent = false, onlyIfChanged = false } = {}) {
  if (!store) return;
  const now = Date.now();
  const before = lastStatusCode;
  const status = computeStatus(now);
  if (monitor) monitor.setActive(status.monitoringActive);
  if (status.statusCode !== before) {
    if (before !== null) {
      if (status.statusCode === 'running') {
        const prev = store.settings.monitor.disabledAt;
        if (prev && !status.tempDisabled) {
          // resumed via timeout/reboot is audited in checkDisableExpiry; explicit resume is audited by handler
        } else {
          store.audit('monitor_window_start', { window: status.currentWindow, reason }, 'system');
        }
      } else if (status.statusCode === 'inactive' && before === 'running') {
        store.audit('monitor_window_end', { reason }, 'system');
      }
    }
    lastStatusCode = status.statusCode;
  }
  if (!silent) {
    const key = tickKey(status);
    if (onlyIfChanged && key === lastEmittedTickKey) {
      updateTray(status);
    } else {
      emitState();
    }
  }
}

function resumeMonitoring(reason = 'manual_resume') {
  clearDisableState();
  store.saveSettings();
  store.audit('monitor_resumed', { reason }, 'admin');
  lastStatusCode = null;
  evaluateMonitoring('resume');
  return { ok: true, state: publicState() };
}

// ---------- capture pipeline ----------

function queueCapture(eventId, delayMs) {
  const timer = setTimeout(() => {
    pendingCaptureTimers.delete(timer);
    captureChain = captureChain.then(() => runCapture(eventId)).catch((err) => logError('capture', err));
  }, Math.max(0, delayMs));
  pendingCaptureTimers.add(timer);
}

async function runCapture(eventId) {
  const evt = store.getEvent(eventId);
  if (!evt) return;
  const pausedPatch = { captured: false, captureError: 'paused', screenshot: false, screenshotError: 'paused' };
  if (!computeStatus().monitoringActive) {
    store.updateEvent(eventId, pausedPatch);
    store.flushEvents();
    sendToRenderer('event:updated', withThumbs(store.getEvent(eventId)));
    overlayService.sendCaptureState({ eventId, status: 'failed', error: '监控已暂停，本次未抓拍' }).catch(() => {});
    emitState();
    return;
  }
  overlayService.sendCaptureState({ eventId, status: 'capturing' }).catch(() => {});
  const wantCamera = store.settings.alert.captureEnabled !== false;
  let res;
  let screenRes;
  try {
    [res, screenRes] = await Promise.all([
      wantCamera
        ? captureService.grab().catch((err) => ({ ok: false, error: (err && err.message) || '摄像头抓拍失败' }))
        : Promise.resolve({ ok: false, error: 'disabled' }),
      grabScreen().catch((err) => ({ ok: false, error: (err && err.message) || '屏幕截图失败' }))
    ]);
  } catch (err) {
    res = { ok: false, error: (err && err.message) || '摄像头抓拍失败' };
    screenRes = { ok: false, error: (err && err.message) || '屏幕截图失败' };
  }
  const stillThere = store.getEvent(eventId);
  if (!stillThere) return;
  if (!computeStatus().monitoringActive) {
    store.updateEvent(eventId, pausedPatch);
    store.flushEvents();
    overlayService.sendCaptureState({ eventId, status: 'failed', error: '监控已暂停，本次未抓拍' }).catch(() => {});
    sendToRenderer('event:updated', withThumbs(store.getEvent(eventId)));
    emitState();
    return;
  }
  const cameraOk = Boolean(res && res.ok && res.buffer);
  const screenOk = Boolean(screenRes && screenRes.ok && screenRes.buffer);
  const cameraError = cameraOk ? null : ((res && res.error) || '摄像头不可用');
  const screenError = screenOk ? null : ((screenRes && screenRes.error) || '屏幕截图失败');
  if (!cameraOk && !screenOk) {
    if (cameraError !== 'disabled') cameraStatus.lastError = cameraError;
    store.updateEvent(eventId, { captured: false, captureError: cameraError, screenshot: false, screenshotError: screenError });
    store.flushEvents();
    store.audit('capture_failed', { id: eventId, error: cameraError, screenshotError: screenError }, 'system');
    overlayService.sendCaptureState({ eventId, status: 'failed', error: cameraError === 'disabled' ? '未启用摄像头抓拍，且屏幕截图失败' : cameraError }).catch(() => {});
    sendToRenderer('event:updated', withThumbs(store.getEvent(eventId)));
    emitState();
    return;
  }
  try {
    const saved = store.saveCaptureFiles(
      stillThere,
      cameraOk ? res.buffer : null,
      cameraOk ? res.thumbBuffer : null,
      screenOk ? { buffer: screenRes.buffer, thumbBuffer: screenRes.thumbBuffer } : null
    );
    const patch = {
      captured: cameraOk,
      captureError: cameraError,
      screenshot: screenOk,
      screenshotError: screenError,
      ...saved,
      width: cameraOk ? (res.width || null) : null,
      height: cameraOk ? (res.height || null) : null,
      screenWidth: screenOk ? (screenRes.width || null) : null,
      screenHeight: screenOk ? (screenRes.height || null) : null
    };
    store.updateEvent(eventId, patch);
    store.flushEvents();
    if (cameraOk) {
      cameraStatus.lastError = null;
      cameraStatus.lastCaptureAt = Date.now();
    } else if (cameraError && cameraError !== 'disabled') {
      cameraStatus.lastError = cameraError;
    }
    store.audit('capture_saved', {
      id: eventId,
      camera: cameraOk ? { bytes: res.buffer.length, width: res.width, height: res.height } : { error: cameraError },
      screenshot: screenOk ? { bytes: screenRes.buffer.length, width: screenRes.width, height: screenRes.height } : { error: screenError }
    }, 'system');
    const thumbBuffer = cameraOk ? res.thumbBuffer : screenRes.thumbBuffer;
    const thumb = `data:image/jpeg;base64,${thumbBuffer.toString('base64')}`;
    overlayService.sendCaptureState({ eventId, status: 'captured' }).catch(() => {});
    sendToRenderer('event:updated', withThumbs(store.getEvent(eventId), cameraOk ? thumb : undefined));
    emitState();
  } catch (err) {
    logError('save capture', err);
    store.updateEvent(eventId, { captured: false, captureError: '抓拍照片保存失败', screenshot: false, screenshotError: '截屏保存失败' });
    store.flushEvents();
    overlayService.sendCaptureState({ eventId, status: 'failed', error: '抓拍照片保存失败' }).catch(() => {});
    emitState();
  }
}

async function handleDetection(det) {
  try {
    if (!store || !store.setupComplete) return;
    if (Date.now() < suppressUntil) return;
    if (!computeStatus().monitoringActive) return;
    const now = det.ts || Date.now();
    const event = {
      id: `evt_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      ts: now,
      time: formatDateTime(now),
      type: det.type,
      typeLabel: det.typeLabel || typeLabelFor(det.type),
      category: det.category || 'other',
      title: det.title,
      target: det.target || '',
      detail: det.detail || '',
      processName: det.processName || null,
      source: det.source || 'monitor',
      terminal: store.settings.classInfo.terminalName,
      notified: true,
      captured: false,
      captureError: null,
      photoFile: null,
      thumbFile: null,
      photoHash: null,
      photoBytes: null,
      width: null,
      height: null,
      screenshot: false,
      screenshotError: null,
      screenFile: null,
      screenThumbFile: null,
      screenHash: null,
      screenBytes: null,
      screenWidth: null,
      screenHeight: null
    };
    store.addEvent(event);
    store.flushEvents();
    store.audit('event_detected', { id: event.id, type: event.type, title: event.title, source: event.source }, 'system');
    const windowLabel = store.settings.schedule.enabled ? '监控时段' : '全时段监控';
    overlayService.show({ event, settings: store.settings, windowLabel }).catch((err) => logError('overlay', err));
    store.audit('notification_shown', { id: event.id, title: store.settings.alert.title }, 'system');
    sendToRenderer('event:new', sanitizeEvent(event));
    emitState();
    // 提醒浮层固定显示 2 秒且不显示图片；抓拍（摄像头 + 屏幕截图）在浮层出现后立即于后台开始。
    queueCapture(event.id, 0);
  } catch (err) {
    logError('handleDetection', err);
  }
}

async function manualCapture() {
  if (!store || !store.setupComplete) return { ok: false, error: '请先完成初始化设置' };
  if (suppressUntil > Date.now()) return { ok: false, error: '请稍候再试' };
  let res;
  let screenRes;
  try {
    [res, screenRes] = await Promise.all([
      captureService.grab().catch((err) => ({ ok: false, error: (err && err.message) || '摄像头抓拍失败' })),
      grabScreen().catch((err) => ({ ok: false, error: (err && err.message) || '屏幕截图失败' }))
    ]);
  } catch (err) {
    res = { ok: false, error: (err && err.message) || '摄像头抓拍失败' };
    screenRes = { ok: false, error: (err && err.message) || '屏幕截图失败' };
  }
  const cameraOk = Boolean(res && res.ok && res.buffer);
  const screenOk = Boolean(screenRes && screenRes.ok && screenRes.buffer);
  if (!cameraOk && !screenOk) {
    cameraStatus.lastError = (res && res.error) || (screenRes && screenRes.error) || '摄像头不可用';
    store.audit('manual_capture_failed', { error: cameraStatus.lastError }, 'admin');
    emitState();
    return { ok: false, error: cameraStatus.lastError };
  }
  const cameraError = cameraOk ? null : ((res && res.error) || '摄像头不可用');
  const screenError = screenOk ? null : ((screenRes && screenRes.error) || '屏幕截图失败');
  const now = Date.now();
  const event = {
    id: `evt_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    ts: now,
    time: formatDateTime(now),
    type: 'manual',
    typeLabel: '手动抓拍',
    category: 'manual',
    title: '管理员手动抓拍',
    target: '本机屏幕',
    detail: '由管理员从托盘或控制台手动触发，不弹出学生端提醒',
    processName: null,
    source: 'manual',
    terminal: store.settings.classInfo.terminalName,
    notified: false,
    captured: cameraOk,
    captureError: cameraError,
    photoFile: null,
    thumbFile: null,
    photoHash: null,
    photoBytes: null,
    width: cameraOk ? (res.width || null) : null,
    height: cameraOk ? (res.height || null) : null,
    screenshot: screenOk,
    screenshotError: screenError,
    screenFile: null,
    screenThumbFile: null,
    screenHash: null,
    screenBytes: null,
    screenWidth: screenOk ? (screenRes.width || null) : null,
    screenHeight: screenOk ? (screenRes.height || null) : null
  };
  try {
    const saved = store.saveCaptureFiles(
      event,
      cameraOk ? res.buffer : null,
      cameraOk ? res.thumbBuffer : null,
      screenOk ? { buffer: screenRes.buffer, thumbBuffer: screenRes.thumbBuffer } : null
    );
    Object.assign(event, saved);
    store.addEvent(event);
    store.flushEvents();
    if (cameraOk) {
      cameraStatus.lastError = null;
      cameraStatus.lastCaptureAt = now;
    } else if (cameraError) {
      cameraStatus.lastError = cameraError;
    }
    store.audit('manual_capture', {
      id: event.id,
      camera: cameraOk ? { bytes: res.buffer.length } : { error: cameraError },
      screenshot: screenOk ? { bytes: screenRes.buffer.length } : { error: screenError }
    }, 'admin');
    const thumbBuffer = cameraOk ? res.thumbBuffer : screenRes.thumbBuffer;
    const thumb = `data:image/jpeg;base64,${thumbBuffer.toString('base64')}`;
    sendToRenderer('event:new', withThumbs(event, cameraOk ? thumb : null));
    const state = emitState();
    return { ok: true, event: withThumbs(event, cameraOk ? thumb : null), state };
  } catch (err) {
    logError('manualCapture save', err);
    store.audit('manual_capture_failed', { error: '保存失败' }, 'admin');
    return { ok: false, error: '抓拍照片保存失败，请检查磁盘空间' };
  }
}

// ---------- auth ----------

function authFailure(action, password) {
  if (!store.setupComplete) {
    return { ok: false, error: '请先完成初始化设置', attemptsLeft: 0 };
  }
  const guardState = authGuard.state();
  if (guardState.locked) {
    store.audit('auth_locked', { action }, 'system');
    return {
      ok: false,
      error: `尝试次数过多，请在 ${guardState.lockSeconds} 秒后重试`,
      locked: true,
      lockSeconds: guardState.lockSeconds,
      attemptsLeft: 0
    };
  }
  if (!verifyPassword(password, store.settings.admin.passwordHash)) {
    const r = authGuard.recordFailure();
    store.audit('auth_failed', { action, attemptsLeft: r.attemptsLeft, locked: r.locked }, 'system');
    return {
      ok: false,
      error: r.locked
        ? `管理员密码不正确，已锁定 ${r.lockSeconds} 秒`
        : `管理员密码不正确，请核对后重试（当前还可尝试 ${r.attemptsLeft} 次）`,
      locked: r.locked,
      lockSeconds: r.lockSeconds || 0,
      attemptsLeft: r.attemptsLeft
    };
  }
  authGuard.recordSuccess();
  return { ok: true };
}

function applyAutoStart(enabled) {
  try {
    const args = app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden'];
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled), path: process.execPath, args });
  } catch (err) {
    logError('autoStart', err);
  }
}

// ---------- IPC ----------

function registerIpc() {
  const handle = (channel, fn) => {
    ipcMain.handle(channel, async (event, payload) => {
      if (!isTrustedSender(event)) return { ok: false, error: '未授权的调用来源' };
      try {
        return await fn(payload || {}, event);
      } catch (err) {
        logError(`ipc ${channel}`, err);
        return { ok: false, error: err.message || '操作失败' };
      }
    });
  };

  handle('app:getState', async () => publicState());

  handle('auth:completeSetup', async (payload) => {
    if (store.setupComplete) return { ok: false, error: '初始化设置已完成' };
    if (payload.consentAccepted !== true) {
      return { ok: false, error: '请先确认已取得学生及监护人的肖像权使用同意，并已向学生明确告知监控方式' };
    }
    const password = String(payload.password || '');
    const confirm = String(payload.confirmPassword ?? password);
    const policyError = validatePasswordPolicy(password);
    if (policyError) return { ok: false, error: policyError };
    if (password !== confirm) return { ok: false, error: '两次输入的管理员密码不一致' };
    const now = Date.now();
    store.settings.admin.passwordHash = hashPassword(password);
    store.settings.admin.passwordUpdatedAt = new Date(now).toISOString();
    store.settings.privacy.consentVersion = CONSENT_VERSION;
    store.settings.privacy.consentConfirmedAt = new Date(now).toISOString();
    store.saveSettings();
    authGuard.recordSuccess();
    store.audit('setup_complete', {
      className: store.settings.classInfo.className,
      terminalName: store.settings.classInfo.terminalName,
      consentVersion: CONSENT_VERSION,
      consentConfirmedAt: store.settings.privacy.consentConfirmedAt,
      passwordProtection: 'scrypt'
    }, 'admin');
    store.audit('consent_confirmed', { version: CONSENT_VERSION, signed: store.settings.classInfo.consentSigned, total: store.settings.classInfo.totalStudents }, 'admin');
    lastStatusCode = null;
    evaluateMonitoring('setup');
    return { ok: true, state: publicState() };
  });

  handle('auth:disable', async (payload) => {
    const password = String(payload.password || '');
    const duration = String(payload.duration || '30m');
    if (!['15m', '30m', '1h', 'reboot'].includes(duration)) return { ok: false, error: '临时关闭时长无效' };
    const auth = authFailure('temp_disable', password);
    if (!auth.ok) return auth;
    const now = Date.now();
    const m = store.settings.monitor;
    clearDisableState();
    if (duration === 'reboot') {
      m.disabledUntilReboot = true;
      m.disabledUntil = null;
      m.disabledAtBootTime = currentBootTime();
    } else {
      const ms = duration === '15m' ? 15 * 60000 : duration === '30m' ? 30 * 60000 : 60 * 60000;
      m.disabledUntil = now + ms;
    }
    m.disabledAt = now;
    store.saveSettings();
    for (const t of pendingCaptureTimers) clearTimeout(t);
    pendingCaptureTimers.clear();
    overlayService.dismiss();
    store.audit('temp_disable', {
      duration,
      until: m.disabledUntil ? formatDateTime(m.disabledUntil) : 'next_reboot',
      by: 'admin_password_verified'
    }, 'admin');
    lastStatusCode = null;
    evaluateMonitoring('temp_disable');
    return { ok: true, state: publicState() };
  });

  handle('auth:resume', async () => resumeMonitoring('manual_resume'));

  handle('auth:lockScreen', async (payload) => {
    const auth = authFailure('emergency_lock', String(payload.password || ''));
    if (!auth.ok) return auth;
    store.audit('emergency_lock', { platform: process.platform }, 'admin');
    if (process.platform === 'win32') {
      try {
        await new Promise((resolve, reject) => {
          execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, (err) => err ? reject(err) : resolve());
        });
        return { ok: true, osLocked: true };
      } catch (err) {
        logError('lockWorkStation', err);
      }
    }
    store.settings.consoleLocked = true;
    store.saveSettings();
    sendToRenderer('ui:showLockScreen', { at: Date.now() });
    emitState();
    return { ok: true, osLocked: false };
  });

  handle('auth:lockConsole', async () => {
    if (!store.setupComplete) return { ok: false, error: '请先完成初始化设置' };
    store.settings.consoleLocked = true;
    store.saveSettings();
    store.audit('console_locked', {}, 'admin');
    // 通知渲染层立即显示锁屏，同时广播状态（重载/重启后也保持锁定）
    sendToRenderer('ui:showLockScreen', { at: Date.now() });
    emitState();
    return { ok: true, state: publicState() };
  });

  handle('auth:unlockLocal', async (payload) => {
    const auth = authFailure('unlock_local', String(payload.password || ''));
    if (!auth.ok) return auth;
    if (store.settings.consoleLocked) {
      store.settings.consoleLocked = false;
      store.saveSettings();
    }
    store.audit('local_lock_unlocked', {}, 'admin');
    sendToRenderer('ui:hideLockScreen');
    emitState();
    return { ok: true, state: publicState() };
  });

  handle('auth:quit', async (payload) => {
    const auth = authFailure('quit_app', String(payload.password || ''));
    if (!auth.ok) return auth;
    store.audit('quit', {}, 'admin');
    setTimeout(() => quitApplication(), 80);
    return { ok: true };
  });

  handle('auth:changePassword', async (payload) => {
    const current = String(payload.currentPassword || '');
    const next = String(payload.newPassword || '');
    const confirm = String(payload.confirmPassword ?? '');
    const auth = authFailure('change_password', current);
    if (!auth.ok) return auth;
    const policyError = validatePasswordPolicy(next);
    if (policyError) return { ok: false, error: policyError };
    if (next !== confirm) return { ok: false, error: '两次输入的新密码不一致' };
    if (next === current) return { ok: false, error: '新密码不能与当前密码相同' };
    store.settings.admin.passwordHash = hashPassword(next);
    store.settings.admin.passwordUpdatedAt = new Date().toISOString();
    store.saveSettings();
    store.audit('password_changed', {}, 'admin');
    return { ok: true };
  });

  handle('auth:deleteRecord', async (payload) => {
    const id = String(payload.id || '');
    const auth = authFailure('delete_record', String(payload.password || ''));
    if (!auth.ok) return auth;
    const evt = store.getEvent(id);
    if (!evt) return { ok: false, error: '记录不存在或已被删除' };
    const removed = store.removeEvent(id);
    forgetCaptureCache(removed);
    store.audit('record_deleted', { id, type: removed.type, title: removed.title, ts: removed.ts }, 'admin');
    return { ok: true, state: emitState() };
  });

  handle('auth:deleteRecords', async (payload) => {
    const ids = Array.isArray(payload.ids) ? [...new Set(payload.ids.map((v) => String(v || '')).filter(Boolean))] : [];
    if (!ids.length) return { ok: false, error: '请先勾选要清除的记录' };
    if (ids.length > 5000) return { ok: false, error: '一次最多清除 5000 条记录' };
    const auth = authFailure('delete_records', String(payload.password || ''));
    if (!auth.ok) return auth;
    const result = store.removeEvents(ids);
    for (const evt of result.removed) forgetCaptureCache(evt);
    if (result.count === 0) return { ok: false, error: '所选记录不存在或已被删除' };
    store.audit('records_deleted_batch', { count: result.count, ids: ids.slice(0, 100) }, 'admin');
    return { ok: true, deleted: result.count, state: emitState() };
  });

  handle('records:list', async (payload) => {
    const result = store.queryEvents(payload.query || {}, Date.now());
    const items = result.items.map((e) => withThumbs(e));
    const todayCount = store.countToday().total;
    return { ok: true, ...result, items, todayCount };
  });

  handle('records:getPhoto', async (payload) => {
    const evt = store.getEvent(String(payload.id || ''));
    if (!evt) return { ok: false, error: '记录不存在或已被删除' };
    const kind = String(payload.kind || 'full');
    const rel = kind === 'thumb' ? evt.thumbFile
      : kind === 'screen' ? evt.screenFile
        : kind === 'screenThumb' ? evt.screenThumbFile
          : evt.photoFile;
    if (!rel) {
      const fallback = kind === 'screen'
        ? (evt.screenshotError && evt.screenshotError !== 'disabled' ? `屏幕截图失败：${evt.screenshotError}` : '该记录没有屏幕截图')
        : (evt.captureError === 'disabled' ? '该记录未启用摄像头抓拍' : '该记录没有抓拍照片');
      return { ok: false, error: fallback };
    }
    const cache = kind === 'thumb' || kind === 'screenThumb' ? thumbCache : photoCache;
    const limit = cache === thumbCache ? THUMB_CACHE_LIMIT : PHOTO_CACHE_LIMIT;
    const dataUrl = cachedCaptureDataUrl(rel, cache, limit);
    if (!dataUrl) return { ok: false, error: kind === 'screen' ? '屏幕截图无法读取或已被清理' : '抓拍照片无法读取或已被清理' };
    return { ok: true, dataUrl, event: sanitizeEvent(evt) };
  });

  handle('records:export', async (payload) => {
    const query = { ...(payload.query || {}), page: 1, pageSize: 100000 };
    const result = store.queryEvents(query, Date.now());
    if (result.total === 0) return { ok: false, error: '当前筛选条件下没有可导出的记录' };
    suppressMonitoring(8000);
    let chosen;
    try {
      chosen = await dialog.showOpenDialog(mainWindow, {
        title: '选择日志报告导出位置',
        buttonLabel: '导出到此文件夹',
        defaultPath: app.getPath('downloads'),
        properties: ['openDirectory', 'createDirectory']
      });
    } finally {
      suppressMonitoring(3000);
    }
    if (chosen.canceled || !chosen.filePaths || !chosen.filePaths[0]) return { ok: false, canceled: true };
    const exported = exportRecords({ store, events: result.items, dir: chosen.filePaths[0], now: Date.now() });
    store.audit('export_created', { count: exported.count, dir: exported.dir }, 'admin');
    return exported;
  });

  handle('settings:save', async (payload) => {
    const next = applyEditablePatch(store.settings, payload.patch || {}, Date.now());
    const prevAutoStart = store.settings.ui.autoStart;
    store.settings = next;
    store.saveSettings();
    if (next.ui.autoStart !== prevAutoStart) applyAutoStart(next.ui.autoStart);
    store.audit('settings_saved', {
      scheduleEnabled: next.schedule.enabled,
      windows: next.schedule.windows.length,
      rules: next.rules,
      alertTitle: next.alert.title,
      captureDelaySec: next.alert.captureDelaySec,
      captureEnabled: next.alert.captureEnabled,
      retentionDays: next.storage.retentionDays,
      ignoreApps: next.storage.ignoreApps
    }, 'admin');
    try { store.pruneRetention(next.storage.retentionDays); } catch (err) { logError('pruneRetention', err); }
    if (monitor && monitor.running) monitor.restart('settings_changed');
    lastStatusCode = null;
    evaluateMonitoring('settings_saved');
    return { ok: true, state: publicState() };
  });

  handle('settings:chooseDirectory', async (payload) => {
    suppressMonitoring(5000);
    const res = await dialog.showOpenDialog(mainWindow, {
      title: payload.title || '选择文件夹',
      buttonLabel: '选择此文件夹',
      properties: ['openDirectory', 'createDirectory']
    });
    suppressMonitoring(3000);
    return res.canceled || !res.filePaths[0] ? { ok: false, canceled: true } : { ok: true, path: res.filePaths[0] };
  });

  handle('settings:testCamera', async () => {
    const res = await captureService.test();
    cameraStatus.lastTest = {
      ok: Boolean(res && res.ok),
      label: res && res.label ? String(res.label).slice(0, 80) : '',
      error: res && res.error ? res.error : null,
      at: Date.now()
    };
    store.audit('camera_test', { ok: cameraStatus.lastTest.ok, error: cameraStatus.lastTest.error }, 'admin');
    emitState();
    return { ok: Boolean(res && res.ok), label: cameraStatus.lastTest.label, error: cameraStatus.lastTest.error };
  });

  handle('monitor:manualCapture', async () => manualCapture());

  handle('monitor:openDataDir', async () => {
    suppressMonitoring(5000);
    const err = await shell.openPath(store.dataDir);
    return err ? { ok: false, error: err } : { ok: true };
  });

  // Overlay-only channel
  ipcMain.handle('overlay:dismiss', async (event) => {
    if (overlayService && overlayService.win && event.sender === overlayService.win.webContents) {
      overlayService.dismiss();
    }
    return { ok: true };
  });
}

// ---------- windows & tray ----------

function showMainWindow(route) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (route) sendToRenderer('ui:navigate', route);
}

function createMainWindow() {
  const startHidden = (HIDDEN_START || (store.settings.ui.startMinimized && store.setupComplete)) && store.setupComplete;
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: '#faf8ff',
    title: 'LyteClass+ 班级监控',
    icon: path.join(ASSETS_DIR, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (e) => e.preventDefault());
  if (!isDev) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = String(input.key || '').toLowerCase();
      const blocked = key === 'f12' || (input.control && input.shift && ['i', 'j', 'c'].includes(key));
      if (blocked) event.preventDefault();
    });
  }
  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show();
  });
  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    mainWindow.hide();
    if (!closeHintShown && store.setupComplete) {
      closeHintShown = true;
      notify('LyteClass+ 仍在后台运行', '监控与托盘图标保持运行。右键任务栏托盘图标可临时关闭监控或退出。');
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(path.join(RENDERER_DIR, 'index.html'));
}

function createTray() {
  trayService = new TrayService({
    assetsDir: ASSETS_DIR,
    onOpen: () => showMainWindow(),
    onManualCapture: async () => {
      const res = await manualCapture();
      if (res.ok) notify('LyteClass+ 抓拍成功', '已保存到抓拍记录与日志。');
      else notify('LyteClass+ 抓拍失败', res.error || '摄像头不可用');
    },
    onRequestDisable: () => {
      showMainWindow();
      sendToRenderer('ui:openDisableModal');
    },
    onResume: () => { resumeMonitoring('tray_resume'); notify('LyteClass+ 监控已恢复', '监控已恢复运行。'); },
    onOpenRecords: () => showMainWindow('records'),
    onOpenSchedule: () => showMainWindow('schedule'),
    onRequestQuit: () => {
      showMainWindow();
      sendToRenderer('ui:openQuitModal');
    },
    log: (msg) => logError('tray', msg)
  });
  trayService.create();
}

// ---------- lifecycle ----------

function cleanup() {
  if (cleanedUp) return;
  cleanedUp = true;
  try { if (schedulerTimer) clearInterval(schedulerTimer); } catch { /* ignore */ }
  try { if (maintenanceTimer) clearInterval(maintenanceTimer); } catch { /* ignore */ }
  for (const t of pendingCaptureTimers) clearTimeout(t);
  pendingCaptureTimers.clear();
  try { if (monitor) monitor.stop('app_quit'); } catch { /* ignore */ }
  try { if (overlayService) overlayService.destroy(); } catch { /* ignore */ }
  try { if (captureService) captureService.destroy(); } catch { /* ignore */ }
  try { if (trayService) trayService.destroy(); } catch { /* ignore */ }
  try {
    if (store) {
      store.audit('app_exit', {}, 'system');
      store.dispose();
    }
  } catch { /* ignore */ }
}

function quitApplication() {
  if (isQuitting) return;
  isQuitting = true;
  cleanup();
  app.quit();
}

function startScheduler() {
  schedulerTimer = setInterval(() => {
    try {
      evaluateMonitoring('tick', { onlyIfChanged: true });
    } catch (err) { logError('scheduler', err); }
  }, 10000);
  maintenanceTimer = setInterval(() => {
    try {
      if (store) store.pruneRetention();
    } catch (err) { logError('maintenance', err); }
  }, 6 * 60 * 60 * 1000);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    try {
      app.setAppUserModelId('com.lyteclass.desktop');
      Menu.setApplicationMenu(null);
      const hostname = (os.hostname() || 'A302').replace(/[^A-Za-z0-9-]/g, '').slice(-8) || 'A302';
      store = new Store({
        dataDir: app.getPath('userData'),
        keyProtector: makeKeyProtector(),
        hostname
      }).init();
      for (const w of store.loadWarnings) logError('store', w);
      authGuard = new AuthGuard();

      captureService = new CaptureService({
        preloadPath: path.join(PRELOAD_DIR, 'capture-preload.js'),
        htmlPath: path.join(RENDERER_DIR, 'capture.html'),
        session: session.defaultSession,
        log: (m) => logError('capture', m)
      });
      overlayService = new OverlayService({
        preloadPath: path.join(PRELOAD_DIR, 'overlay-preload.js'),
        htmlPath: path.join(RENDERER_DIR, 'overlay.html'),
        log: (m) => logError('overlay', m)
      });
      monitor = new MonitorEngine({
        store,
        isActive: () => computeStatus().monitoringActive,
        rootsProvider: defaultWatchRoots,
        appDir: app.getAppPath(),
        // 系统空闲时长只用于判断"最近是否有人在操作"（过滤软件后台自动改文件），不采集任何键鼠内容。
        getIdleMs: () => {
          if (TEST_MODE) return 0;
          try { return powerMonitor.getSystemIdleTime() * 1000; } catch { return 0; }
        }
      });
      monitor.on('detection', (det) => { handleDetection(det); });
      monitor.on('log', (entry) => {
        if (entry.level === 'error') logError('monitor', entry.message);
        else if (isDev) console.log(`[monitor:${entry.level}] ${entry.message}`);
      });

      registerIpc();
      createTray();
      createMainWindow();
      startScheduler();

      store.audit('app_start', {
        version: app.getVersion(),
        platform: process.platform,
        setupComplete: store.setupComplete,
        keyProtection: store.keyProtection,
        testMode: TEST_MODE
      }, 'system');
      try { store.pruneRetention(); } catch (err) { logError('pruneRetention', err); }
      evaluateMonitoring('app_start');
      if (store.setupComplete) applyAutoStart(store.settings.ui.autoStart);
    } catch (err) {
      logError('startup', err);
      dialog.showErrorBox('LyteClass+ 启动失败', `无法初始化应用：${err.message}`);
      app.quit();
    }
  });

  app.on('activate', () => showMainWindow());
  app.on('window-all-closed', () => { /* tray app: keep running */ });
  app.on('render-process-gone', (_event, webContents, details) => {
    const url = (() => { try { return webContents.getURL(); } catch { return ''; } })();
    logError('render-process-gone', `reason=${details && details.reason} exitCode=${details && details.exitCode} url=${url}`);
    if (webContents === mainWindow && mainWindow && !mainWindow.isDestroyed() && details && details.reason !== 'clean-exit') {
      // Recover the control console automatically so monitoring status stays visible.
      setTimeout(() => { try { mainWindow.reload(); } catch { /* ignore */ } }, 400);
    }
  });
  app.on('before-quit', () => {
    isQuitting = true;
    cleanup();
  });
  powerMonitor.on('resume', () => { try { evaluateMonitoring('system_resume'); } catch { /* ignore */ } });
  powerMonitor.on('unlock-screen', () => { try { evaluateMonitoring('system_unlock'); } catch { /* ignore */ } });
  process.on('uncaughtException', (err) => logError('uncaughtException', err));
  process.on('unhandledRejection', (err) => logError('unhandledRejection', err));
}

