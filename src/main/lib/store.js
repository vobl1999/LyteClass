'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  formatDateKey,
  formatCompact,
  formatDateTime,
  startOfDay,
  endOfDay,
  addDays
} = require('./time');
const { defaultSettings, normalizeSettings, isSetupComplete } = require('./settings');

const PHOTO_MAGIC = Buffer.from('CG1');
const PHOTO_AAD = Buffer.from('lyteclass-photo-v1');
const MAX_EVENTS = 5000;
const AUDIT_RETENTION_DAYS = 180;

function safeJsonParse(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function atomicWrite(file, data, mode) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, data, mode ? { mode } : undefined);
  fs.renameSync(tmp, file);
}

function queryEvents(events, query = {}, now = Date.now()) {
  const pageSize = Math.max(1, Math.min(50, Number(query.pageSize) || 4));
  const q = String(query.keyword || '').trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const date = String(query.date || 'all');
  const type = String(query.type || 'all');

  let from = -Infinity;
  let to = Infinity;
  if (date === 'today') {
    from = startOfDay(now);
    to = endOfDay(now);
  } else if (date === 'yesterday') {
    const y = addDays(now, -1);
    from = startOfDay(y);
    to = endOfDay(y);
  } else if (date === 'week') {
    from = startOfDay(addDays(now, -6));
    to = endOfDay(now);
  } else if (date === 'month') {
    const d = new Date(now);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    from = d.getTime();
    to = endOfDay(now);
  }

  const typeSets = {
    all: null,
    file: ['file_create', 'folder_create', 'file_modify'],
    file_open: ['file_open', 'folder_open'],
    app_open: ['app_open'],
    system: ['system'],
    manual: ['manual']
  };
  const allowed = Object.prototype.hasOwnProperty.call(typeSets, type) ? typeSets[type] : null;

  const filtered = (events || []).filter((evt) => {
    if (!evt || !Number.isFinite(evt.ts)) return false;
    if (evt.ts < from || evt.ts > to) return false;
    if (allowed && !allowed.includes(evt.type)) return false;
    if (tokens.length) {
      const haystack = [
        evt.title,
        evt.target,
        evt.detail,
        evt.processName,
        evt.terminal,
        evt.typeLabel,
        evt.type
      ].filter(Boolean).join(' ').toLowerCase();
      if (!tokens.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });

  filtered.sort((a, b) => (b.ts - a.ts) || String(b.id).localeCompare(String(a.id)));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(query.page) || 1));
  const start = (page - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(total, start + pageSize)
  };
}

class Store {
  constructor({ dataDir, keyProtector = null, now = () => Date.now(), hostname = 'PC-A302' }) {
    if (!dataDir) throw new Error('Store requires dataDir');
    this.dataDir = dataDir;
    this.capturesDir = path.join(dataDir, 'captures');
    this.logsDir = path.join(dataDir, 'logs');
    this.keyFile = path.join(dataDir, 'key.bin');
    this.settingsFile = path.join(dataDir, 'settings.json');
    this.eventsFile = path.join(dataDir, 'events.json');
    this.keyProtector = keyProtector;
    this.now = now;
    this.hostname = hostname;
    this.settings = defaultSettings(hostname);
    this.events = [];
    this.key = null;
    this.keyProtection = 'none';
    this.keyError = null;
    this.loadWarnings = [];
    this._eventsDirty = false;
    this._eventsTimer = null;
  }

  init() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.capturesDir, { recursive: true });
    fs.mkdirSync(this.logsDir, { recursive: true });
    this._loadSettings();
    this._loadEvents();
    this._initKey();
    return this;
  }

  _loadSettings() {
    if (!fs.existsSync(this.settingsFile)) {
      this.settings = defaultSettings(this.hostname);
      this.saveSettings();
      return;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.settingsFile, 'utf8'));
      this.settings = normalizeSettings(raw, this.hostname);
    } catch (err) {
      const backup = `${this.settingsFile}.corrupt-${Date.now()}`;
      try { fs.copyFileSync(this.settingsFile, backup); } catch { /* ignore */ }
      this.loadWarnings.push(`配置文件损坏，已备份为 ${path.basename(backup)} 并恢复默认设置`);
      this.settings = defaultSettings(this.hostname);
      this.saveSettings();
    }
  }

  _loadEvents() {
    if (!fs.existsSync(this.eventsFile)) {
      this.events = [];
      return;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.eventsFile, 'utf8'));
      const list = Array.isArray(raw) ? raw : (Array.isArray(raw.events) ? raw.events : []);
      this.events = list.filter((e) => e && typeof e.id === 'string' && Number.isFinite(e.ts));
      this.events.sort((a, b) => b.ts - a.ts);
    } catch (err) {
      const backup = `${this.eventsFile}.corrupt-${Date.now()}`;
      try { fs.copyFileSync(this.eventsFile, backup); } catch { /* ignore */ }
      this.loadWarnings.push(`记录索引损坏，已备份为 ${path.basename(backup)}`);
      this.events = [];
    }
  }

  _initKey() {
    const protectorAvailable = Boolean(this.keyProtector && this.keyProtector.isAvailable && this.keyProtector.isAvailable());
    if (fs.existsSync(this.keyFile)) {
      try {
        const meta = JSON.parse(fs.readFileSync(this.keyFile, 'utf8'));
        let hex;
        if (meta.mode === 'safeStorage' && protectorAvailable) {
          hex = this.keyProtector.decryptString(Buffer.from(meta.data, 'base64'));
        } else if (meta.mode === 'plain') {
          hex = meta.data;
        } else {
          throw new Error('密钥保护方式不可用');
        }
        const key = Buffer.from(hex, 'hex');
        if (key.length !== 32) throw new Error('密钥长度不正确');
        this.key = key;
        this.keyProtection = meta.mode;
        return;
      } catch (err) {
        this.keyError = err.message;
        this.loadWarnings.push('本地密钥无法读取，已生成新密钥；旧抓拍照片可能无法解密');
        try { fs.renameSync(this.keyFile, `${this.keyFile}.old-${Date.now()}`); } catch { /* ignore */ }
      }
    }
    const key = crypto.randomBytes(32);
    const hex = key.toString('hex');
    let meta;
    if (protectorAvailable) {
      meta = { v: 1, mode: 'safeStorage', data: this.keyProtector.encryptString(hex).toString('base64') };
      this.keyProtection = 'safeStorage';
    } else {
      meta = { v: 1, mode: 'plain', data: hex };
      this.keyProtection = 'plain';
    }
    atomicWrite(this.keyFile, JSON.stringify(meta), 0o600);
    this.key = key;
  }

  // ---------- settings ----------

  saveSettings() {
    atomicWrite(this.settingsFile, JSON.stringify(this.settings, null, 2));
  }

  get setupComplete() {
    return isSetupComplete(this.settings);
  }

  // ---------- events ----------

  _scheduleEventsSave() {
    this._eventsDirty = true;
    if (this._eventsTimer) return;
    this._eventsTimer = setTimeout(() => {
      this._eventsTimer = null;
      this.flushEvents();
    }, 80);
  }

  flushEvents() {
    if (this._eventsTimer) {
      clearTimeout(this._eventsTimer);
      this._eventsTimer = null;
    }
    if (!this._eventsDirty && fs.existsSync(this.eventsFile)) return;
    this._eventsDirty = false;
    atomicWrite(this.eventsFile, JSON.stringify({ version: 1, updatedAt: this.now(), events: this.events }));
  }

  addEvent(event) {
    this.events.unshift(event);
    const removed = [];
    if (this.events.length > MAX_EVENTS) {
      removed.push(...this.events.splice(MAX_EVENTS));
    }
    this._scheduleEventsSave();
    for (const old of removed) this._deleteCaptureFiles(old);
    return event;
  }

  getEvent(id) {
    return this.events.find((e) => e.id === id) || null;
  }

  updateEvent(id, patch) {
    const evt = this.getEvent(id);
    if (!evt) return null;
    Object.assign(evt, patch);
    this._scheduleEventsSave();
    return evt;
  }

  removeEvent(id) {
    const idx = this.events.findIndex((e) => e.id === id);
    if (idx < 0) return null;
    const [evt] = this.events.splice(idx, 1);
    this._deleteCaptureFiles(evt);
    this.flushEvents();
    return evt;
  }

  removeEvents(ids) {
    const wanted = new Set((ids || []).map((id) => String(id)));
    if (!wanted.size) return { count: 0, removed: [] };
    const keep = [];
    const removed = [];
    for (const evt of this.events) {
      if (wanted.has(evt.id)) {
        removed.push(evt);
        this._deleteCaptureFiles(evt);
      } else {
        keep.push(evt);
      }
    }
    if (!removed.length) return { count: 0, removed: [] };
    this.events = keep;
    this.flushEvents();
    return { count: removed.length, removed };
  }

  queryEvents(query, now = this.now()) {
    return queryEvents(this.events, query, now);
  }

  countToday(now = this.now()) {
    const from = startOfDay(now);
    const to = endOfDay(now);
    let reminders = 0;
    let captures = 0;
    let total = 0;
    for (const e of this.events) {
      if (e.ts < from || e.ts > to) continue;
      if (e.type === 'manual') continue;
      total += 1;
      if (e.notified) reminders += 1;
      if (e.captured) captures += 1;
    }
    return { reminders, captures, total };
  }

  // ---------- capture encryption & storage ----------

  encryptBuffer(buffer) {
    if (!this.key) throw new Error('本地加密密钥尚未初始化');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(PHOTO_AAD);
    const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([PHOTO_MAGIC, iv, tag, ciphertext]);
  }

  decryptBuffer(buffer) {
    if (!this.key) throw new Error('本地加密密钥尚未初始化');
    if (!Buffer.isBuffer(buffer) || buffer.length < 3 + 12 + 16 + 1 || !buffer.subarray(0, 3).equals(PHOTO_MAGIC)) {
      throw new Error('抓拍文件格式不正确');
    }
    const iv = buffer.subarray(3, 15);
    const tag = buffer.subarray(15, 31);
    const ciphertext = buffer.subarray(31);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAAD(PHOTO_AAD);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  _resolveCapture(rel) {
    const cleaned = String(rel || '').replace(/\\/g, '/');
    const full = path.resolve(this.capturesDir, cleaned);
    const root = path.resolve(this.capturesDir) + path.sep;
    if (!full.startsWith(root)) throw new Error('非法的抓拍文件路径');
    return full;
  }

  saveCaptureFiles(event, jpegBuffer, thumbBuffer, screen = null) {
    const day = formatDateKey(event.ts);
    const dir = path.join(this.capturesDir, day);
    fs.mkdirSync(dir, { recursive: true });
    const stamp = formatCompact(event.ts);
    const suffix = crypto.randomBytes(3).toString('hex');
    const base = `${stamp}_${event.type}_${suffix}`;
    const out = {
      photoFile: null,
      thumbFile: null,
      photoHash: null,
      photoBytes: null,
      screenFile: null,
      screenThumbFile: null,
      screenHash: null,
      screenBytes: null
    };
    if (jpegBuffer && jpegBuffer.length) {
      const photoRel = `${day}/${base}.cgp`;
      const thumbRel = `${day}/${base}.thumb.cgp`;
      fs.writeFileSync(this._resolveCapture(photoRel), this.encryptBuffer(jpegBuffer));
      out.photoFile = photoRel;
      if (thumbBuffer && thumbBuffer.length) {
        fs.writeFileSync(this._resolveCapture(thumbRel), this.encryptBuffer(thumbBuffer));
        out.thumbFile = thumbRel;
      }
      out.photoHash = crypto.createHash('sha256').update(jpegBuffer).digest('hex');
      out.photoBytes = jpegBuffer.length;
    }
    if (screen && screen.buffer && screen.buffer.length) {
      const screenRel = `${day}/${base}.screen.cgp`;
      fs.writeFileSync(this._resolveCapture(screenRel), this.encryptBuffer(screen.buffer));
      out.screenFile = screenRel;
      if (screen.thumbBuffer && screen.thumbBuffer.length) {
        const screenThumbRel = `${day}/${base}.screen.thumb.cgp`;
        fs.writeFileSync(this._resolveCapture(screenThumbRel), this.encryptBuffer(screen.thumbBuffer));
        out.screenThumbFile = screenThumbRel;
      }
      out.screenHash = crypto.createHash('sha256').update(screen.buffer).digest('hex');
      out.screenBytes = screen.buffer.length;
    }
    return out;
  }

  readCapture(rel) {
    const full = this._resolveCapture(rel);
    if (!fs.existsSync(full)) throw new Error('抓拍文件不存在或已被清理');
    return this.decryptBuffer(fs.readFileSync(full));
  }

  _deleteCaptureFiles(evt) {
    if (!evt) return;
    for (const rel of [evt.photoFile, evt.thumbFile, evt.screenFile, evt.screenThumbFile]) {
      if (!rel) continue;
      try {
        const full = this._resolveCapture(rel);
        if (fs.existsSync(full)) fs.unlinkSync(full);
        const dir = path.dirname(full);
        if (dir.startsWith(path.resolve(this.capturesDir)) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
      } catch { /* best effort */ }
    }
  }

  // ---------- retention ----------

  pruneRetention(days = this.settings.storage.retentionDays, now = this.now()) {
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    let removedEvents = 0;
    const keep = [];
    for (const evt of this.events) {
      if (evt.ts < cutoff) {
        this._deleteCaptureFiles(evt);
        removedEvents += 1;
      } else {
        keep.push(evt);
      }
    }
    if (removedEvents > 0) {
      this.events = keep;
      this._eventsDirty = true;
      this.flushEvents();
    }
    // Prune old audit logs (keep at least AUDIT_RETENTION_DAYS).
    const auditCutoffDay = formatDateKey(now - Math.max(days, AUDIT_RETENTION_DAYS) * 24 * 60 * 60 * 1000);
    try {
      for (const name of fs.readdirSync(this.logsDir)) {
        const m = /^audit-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
        if (m && m[1] < auditCutoffDay) {
          try { fs.unlinkSync(path.join(this.logsDir, name)); } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
    // Remove empty capture day folders older than cutoff.
    try {
      for (const name of fs.readdirSync(this.capturesDir)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(name) || name >= formatDateKey(cutoff)) continue;
        const dir = path.join(this.capturesDir, name);
        try {
          if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
        } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
    return { removedEvents };
  }

  // ---------- audit log ----------

  audit(action, detail = null, actor = 'system') {
    try {
      const ts = this.now();
      const entry = {
        ts,
        time: formatDateTime(ts),
        action,
        actor,
        terminal: this.settings.classInfo.terminalName,
        detail: detail == null ? null : detail
      };
      const file = path.join(this.logsDir, `audit-${formatDateKey(ts)}.jsonl`);
      fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
      return entry;
    } catch {
      return null;
    }
  }

  listAuditFiles() {
    try {
      return fs.readdirSync(this.logsDir)
        .filter((n) => /^audit-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n))
        .sort()
        .map((n) => path.join(this.logsDir, n));
    } catch {
      return [];
    }
  }

  dispose() {
    if (this._eventsTimer) clearTimeout(this._eventsTimer);
    this.flushEvents();
  }
}

module.exports = { Store, queryEvents, MAX_EVENTS, PHOTO_MAGIC };
