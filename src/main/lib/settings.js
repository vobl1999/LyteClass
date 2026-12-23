'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const { parseTimeToMinutes, DAY_NAMES } = require('./time');

const CONSENT_VERSION = 1;

function defaultSettings(hostname = 'PC-A302') {
  return {
    version: 1,
    classInfo: {
      className: '高二（3）班计算机教室',
      terminalName: `PC-${String(hostname || 'A302').toUpperCase()}`.slice(0, 24),
      totalStudents: 48,
      consentSigned: 48
    },
    schedule: {
      enabled: true,
      windows: [
        { id: 'noon', label: '午休时段', start: '12:30', end: '13:50', days: [1, 2, 3, 4, 5], enabled: true },
        { id: 'evening', label: '晚自习时段', start: '19:00', end: '21:30', days: [1, 2, 3, 4, 5, 0], enabled: true }
      ]
    },
    rules: {
      fileChanges: true,
      fileOpen: true,
      appLaunch: true,
      systemOps: true
    },
    alert: {
      title: '你的行为已被记录',
      captureDelaySec: 0,
      captureEnabled: true,
      durationSec: 2
    },
    storage: {
      retentionDays: 30,
      extraWatchPaths: [],
      ignoreApps: []
    },
    ui: {
      autoStart: false,
      startMinimized: false
    },
    privacy: {
      consentVersion: CONSENT_VERSION,
      consentConfirmedAt: null
    },
    consoleLocked: false,
    admin: {
      passwordHash: null,
      passwordUpdatedAt: null
    },
    monitor: {
      disabledUntil: null,
      disabledUntilReboot: false,
      disabledAt: null,
      disabledAtBootTime: null
    }
  };
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function normalizeSettings(raw, hostname) {
  const base = defaultSettings(hostname);
  if (!isPlainObject(raw)) return base;
  const out = clone(base);

  if (isPlainObject(raw.classInfo)) {
    const c = raw.classInfo;
    if (typeof c.className === 'string' && c.className.trim()) out.classInfo.className = c.className.trim().slice(0, 40);
    if (typeof c.terminalName === 'string' && c.terminalName.trim()) out.classInfo.terminalName = c.terminalName.trim().slice(0, 24);
    if (Number.isFinite(Number(c.totalStudents))) out.classInfo.totalStudents = Math.max(1, Math.min(200, Math.round(Number(c.totalStudents))));
    if (Number.isFinite(Number(c.consentSigned))) out.classInfo.consentSigned = Math.max(0, Math.min(out.classInfo.totalStudents, Math.round(Number(c.consentSigned))));
  }

  if (isPlainObject(raw.schedule)) {
    out.schedule.enabled = raw.schedule.enabled !== false;
    if (Array.isArray(raw.schedule.windows)) {
      out.schedule.windows = raw.schedule.windows
        .filter(isPlainObject)
        .slice(0, 12)
        .map((w, idx) => ({
          id: typeof w.id === 'string' && w.id ? w.id.slice(0, 40) : `window-${idx + 1}`,
          label: typeof w.label === 'string' && w.label.trim() ? w.label.trim().slice(0, 20) : `监控时段 ${idx + 1}`,
          start: typeof w.start === 'string' ? w.start : '08:00',
          end: typeof w.end === 'string' ? w.end : '09:00',
          days: Array.isArray(w.days) ? [...new Set(w.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [1, 2, 3, 4, 5],
          enabled: w.enabled !== false
        }));
    }
  }

  if (isPlainObject(raw.rules)) {
    out.rules.fileChanges = raw.rules.fileChanges !== false;
    out.rules.fileOpen = raw.rules.fileOpen !== false;
    out.rules.appLaunch = raw.rules.appLaunch !== false;
    out.rules.systemOps = raw.rules.systemOps !== false;
  }

  if (isPlainObject(raw.alert)) {
    const a = raw.alert;
    if (typeof a.title === 'string' && a.title.trim()) out.alert.title = a.title.trim().slice(0, 30);
    out.alert.captureEnabled = a.captureEnabled !== false;
  }
  // 固定策略：顶部提醒浮层只显示 2 秒，触发后立即在后台抓拍。
  out.alert.captureDelaySec = 0;
  out.alert.durationSec = 2;

  if (isPlainObject(raw.storage)) {
    const s = raw.storage;
    if (Number.isFinite(Number(s.retentionDays))) out.storage.retentionDays = Math.max(1, Math.min(3650, Math.round(Number(s.retentionDays))));
    if (Array.isArray(s.extraWatchPaths)) {
      out.storage.extraWatchPaths = [...new Set(s.extraWatchPaths.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim()).slice(0, 8))];
    }
    if (Array.isArray(s.ignoreApps)) {
      out.storage.ignoreApps = [...new Set(s.ignoreApps.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim().toLowerCase().slice(0, 80)).slice(0, 40))];
    }
  }

  if (isPlainObject(raw.ui)) {
    out.ui.autoStart = raw.ui.autoStart === true;
    out.ui.startMinimized = raw.ui.startMinimized === true;
  }

  if (isPlainObject(raw.privacy)) {
    if (Number(raw.privacy.consentVersion) === CONSENT_VERSION && typeof raw.privacy.consentConfirmedAt === 'string') {
      out.privacy.consentVersion = CONSENT_VERSION;
      out.privacy.consentConfirmedAt = raw.privacy.consentConfirmedAt;
    }
  }

  out.consoleLocked = raw.consoleLocked === true;

  if (isPlainObject(raw.admin)) {
    if (typeof raw.admin.passwordHash === 'string' && raw.admin.passwordHash.startsWith('scrypt$')) out.admin.passwordHash = raw.admin.passwordHash;
    if (typeof raw.admin.passwordUpdatedAt === 'string') out.admin.passwordUpdatedAt = raw.admin.passwordUpdatedAt;
  }

  if (isPlainObject(raw.monitor)) {
    const m = raw.monitor;
    out.monitor.disabledUntil = Number.isFinite(Number(m.disabledUntil)) && Number(m.disabledUntil) > 0 ? Number(m.disabledUntil) : null;
    out.monitor.disabledUntilReboot = m.disabledUntilReboot === true;
    out.monitor.disabledAt = Number.isFinite(Number(m.disabledAt)) && Number(m.disabledAt) > 0 ? Number(m.disabledAt) : null;
    out.monitor.disabledAtBootTime = Number.isFinite(Number(m.disabledAtBootTime)) ? Number(m.disabledAtBootTime) : null;
  }

  return out;
}

function isSetupComplete(settings) {
  return Boolean(settings.admin.passwordHash && settings.privacy.consentConfirmedAt);
}

function publicSettings(settings) {
  const s = clone(settings);
  const hasPassword = Boolean(s.admin && s.admin.passwordHash);
  s.admin = { hasPassword, passwordUpdatedAt: s.admin.passwordUpdatedAt || null };
  s.privacy.consentVersion = CONSENT_VERSION;
  s.setupComplete = isSetupComplete(settings);
  return s;
}

/**
 * Validate and merge the editable subset of settings sent by the renderer.
 * Throws Error with a user-facing Chinese message when invalid.
 */
function applyEditablePatch(current, patch, now = Date.now()) {
  if (!isPlainObject(patch)) throw new Error('设置数据格式不正确');
  const next = clone(current);

  if (isPlainObject(patch.classInfo)) {
    const c = patch.classInfo;
    const className = String(c.className ?? next.classInfo.className).trim();
    const terminalName = String(c.terminalName ?? next.classInfo.terminalName).trim();
    const totalStudents = Number(c.totalStudents ?? next.classInfo.totalStudents);
    const consentSigned = Number(c.consentSigned ?? next.classInfo.consentSigned);
    if (!className || className.length > 40) throw new Error('班级/教室名称需为 1–40 个字符');
    if (!terminalName || terminalName.length > 24) throw new Error('终端名称需为 1–24 个字符');
    if (!Number.isInteger(totalStudents) || totalStudents < 1 || totalStudents > 200) throw new Error('班级人数需为 1–200 的整数');
    if (!Number.isInteger(consentSigned) || consentSigned < 0 || consentSigned > totalStudents) throw new Error('已签署人数不能超过班级人数');
    next.classInfo = { className, terminalName, totalStudents, consentSigned };
  }

  if (isPlainObject(patch.schedule)) {
    const enabled = patch.schedule.enabled !== false;
    const rawWindows = Array.isArray(patch.schedule.windows) ? patch.schedule.windows : next.schedule.windows;
    if (rawWindows.length > 12) throw new Error('最多可配置 12 个监控时段');
    const seenIds = new Set();
    const windows = rawWindows.map((w, idx) => {
      if (!isPlainObject(w)) throw new Error('监控时段数据格式不正确');
      const label = String(w.label ?? '').trim();
      if (!label || label.length > 20) throw new Error(`第 ${idx + 1} 个时段的名称需为 1–20 个字符`);
      const start = String(w.start ?? '').trim();
      const end = String(w.end ?? '').trim();
      const startMin = parseTimeToMinutes(start);
      const endMin = parseTimeToMinutes(end);
      if (startMin == null || endMin == null) throw new Error(`“${label}”的开始或结束时间格式不正确`);
      if (startMin === endMin) throw new Error(`“${label}”的开始时间与结束时间不能相同`);
      const days = Array.isArray(w.days) ? [...new Set(w.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b) : [];
      if (days.length === 0) throw new Error(`“${label}”至少需要选择一天`);
      let id = typeof w.id === 'string' && w.id ? w.id.slice(0, 40) : `win-${crypto.randomUUID().slice(0, 8)}`;
      if (seenIds.has(id)) id = `win-${crypto.randomUUID().slice(0, 8)}`;
      seenIds.add(id);
      return {
        id,
        label,
        start: start.padStart(5, '0'),
        end: end.padStart(5, '0'),
        days,
        enabled: w.enabled !== false
      };
    });
    if (enabled && !windows.some((w) => w.enabled)) {
      throw new Error('开启定时监控时，至少需要保留一个已启用的监控时段');
    }
    next.schedule = { enabled, windows };
  }

  if (isPlainObject(patch.rules)) {
    const rules = {
      fileChanges: patch.rules.fileChanges !== false,
      fileOpen: patch.rules.fileOpen !== false,
      appLaunch: patch.rules.appLaunch !== false,
      systemOps: patch.rules.systemOps !== false
    };
    if (!rules.fileChanges && !rules.fileOpen && !rules.appLaunch && !rules.systemOps) {
      throw new Error('至少需要启用一项监控行为规则');
    }
    next.rules = rules;
  }

  if (isPlainObject(patch.alert)) {
    const title = String(patch.alert.title ?? next.alert.title).trim();
    if (!title || title.length > 30) throw new Error('顶部提醒文案需为 1–30 个字符');
    next.alert = {
      title,
      captureDelaySec: 0,
      captureEnabled: patch.alert.captureEnabled !== false,
      durationSec: 2
    };
  }

  if (isPlainObject(patch.storage)) {
    const days = Number(patch.storage.retentionDays ?? next.storage.retentionDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error('抓拍留存天数需为 1–3650 的整数');
    let extraWatchPaths = next.storage.extraWatchPaths;
    if (Array.isArray(patch.storage.extraWatchPaths)) {
      extraWatchPaths = [];
      for (const raw of patch.storage.extraWatchPaths) {
        const p = String(raw || '').trim();
        if (!p) continue;
        if (!path.isAbsolute(p)) throw new Error(`附加监控目录需为绝对路径：${p}`);
        if (!extraWatchPaths.includes(p)) extraWatchPaths.push(p);
      }
      if (extraWatchPaths.length > 8) throw new Error('附加监控目录最多 8 个');
    }
    let ignoreApps = next.storage.ignoreApps;
    if (Array.isArray(patch.storage.ignoreApps)) {
      ignoreApps = [...new Set(patch.storage.ignoreApps
        .flatMap((v) => String(v || '').split(/[\n,，;；]+/))
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean))];
      if (ignoreApps.length > 40) throw new Error('免提醒应用最多 40 个');
      for (const name of ignoreApps) {
        if (name.length > 80) throw new Error('免提醒应用名称过长');
      }
    }
    next.storage = { retentionDays: days, extraWatchPaths, ignoreApps };
  }

  if (isPlainObject(patch.ui)) {
    next.ui.autoStart = patch.ui.autoStart === true;
    next.ui.startMinimized = patch.ui.startMinimized === true;
  }

  // admin, monitor, privacy are managed by dedicated flows and never accepted from a settings patch.
  next.version = 1;
  return next;
}

function daysLabel(days) {
  const list = [1, 2, 3, 4, 5, 6, 0].filter((d) => (days || []).includes(d));
  if (list.length === 7) return '每天';
  return list.map((d) => DAY_NAMES[d]).join('、');
}

module.exports = {
  CONSENT_VERSION,
  defaultSettings,
  normalizeSettings,
  isSetupComplete,
  publicSettings,
  applyEditablePatch,
  daysLabel,
  clone
};
