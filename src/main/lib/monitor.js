'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const readline = require('node:readline');
const { EventEmitter } = require('node:events');
const chokidar = require('chokidar');

const SYSTEM_IGNORE = new Set([
  'system', 'registry', 'smss', 'csrss', 'wininit', 'services', 'lsass', 'svchost',
  'fontdrvhost', 'dwm', 'winlogon', 'runtimebroker', 'dllhost', 'conhost', 'taskhostw',
  'sihost', 'ctfmon', 'searchindexer', 'searchprotocolhost', 'searchfilterhost',
  'securityhealthservice', 'securityhealthsystray', 'smartscreen', 'applicationframehost',
  'shellexperiencehost', 'startmenuexperiencehost', 'textinputhost', 'widgets', 'widgetservice',
  'searchhost', 'lockapp', 'logonui', 'userinit', 'wudfhost', 'wmiprvse', 'backgroundtaskhost',
  'usocoreworker', 'mousocoreworker', 'compattelrunner', 'officeclicktorun',
  'microsoftedgeupdate', 'googleupdate', 'adobearm', 'werfault', 'sppsvc', 'tasklist',
  'taskkill', 'steamwebhelper', 'steamservice', 'gameoverlayui', 'msedgewebview2',
  'webviewhost', 'searchapp', 'backgroundtransferhost', 'dosvc', 'usoclient',
  'trustedinstaller', 'tiworker', 'audiodg', 'spoolsv', 'taskeng', 'msmpeng', 'nissrv',
  'securityhealthhost', 'mpdefendercoreservice', 'senseir', 'sensecncproxy', 'sedlauncher',
  'devicecensus', 'diagnosticstrack', 'diagnosticpolicy', 'diagtrack', 'unsecapp',
  'xvfb', 'xvfb-run', 'dbus-daemon', 'at-spi-bus-launcher', 'at-spi2-registryd',
  'chrome_crashpad_handler', 'crashpad_handler', 'ps'
]);

const IGNORED_BASENAMES = new Set([
  'thumbs.db', 'desktop.ini', '.ds_store', 'ntuser.dat', 'ntuser.ini', 'iconcache.db'
]);
const IGNORED_EXTENSIONS = [
  '.tmp', '.temp', '.crdownload', '.part', '.partial', '.download', '.cgp', '.swp', '.lock',
  // 软件数据库 / 日志类文件：几乎只有程序会写入，人工不会直接“编辑”它们
  '.log', '.db', '.db-wal', '.db-shm', '.db-journal', '.ldb', '.sqlite', '.sqlite3', '.sqlite-wal', '.sqlite-shm'
];
const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.svn', '$recycle.bin', 'system volume information', 'appdata',
  '.cache', 'cache', 'code cache', 'gpucache', 'crashpad', 'service worker', 'blob_storage',
  // 即时通讯/游戏客户端自动落盘目录（自动接收的文件不算人为操作）
  'wechat files', 'xwechat_files', 'tencent files', 'my games'
]);
// 命中“路径中任意一级目录”即忽略的软件数据目录（比 IGNORED_DIRS 更保守：
// 不含 appdata / cache 这类可能出现在正常路径里的名字，避免误伤学生文件）
const IGNORED_PATH_SEGMENTS = new Set([
  'node_modules', '.git', '.svn', '$recycle.bin', 'system volume information',
  '.cache', 'code cache', 'gpucache', 'crashpad', 'service worker', 'blob_storage',
  'wechat files', 'xwechat_files', 'tencent files', 'my games'
]);

// 人为操作判定：文件类事件只有发生在“刚刚还有人在操作这台电脑”时才提醒，
// 用来过滤软件自动更新、云同步、即时通讯自动接收、自动保存等后台写入。
const HUMAN_IDLE_TOLERANCE_MS = 8000;      // 最近 8 秒内有键鼠活动（仅读取系统空闲时长，不采集内容）
const TOUCH_TTL_MS = 60 * 60 * 1000;       // 用户打开/创建过的文件，1 小时内修改才提醒
const MODIFY_ALERT_COOLDOWN_MS = 5 * 60 * 1000; // 同一文件的“修改”提醒 5 分钟内只触发一次

const APP_FRIENDLY_NAMES = {
  chrome: '浏览器', msedge: '浏览器', firefox: '浏览器', iexplore: '浏览器', opera: '浏览器',
  brave: '浏览器', '360se': '浏览器', '360chrome': '浏览器', qqbrowser: '浏览器', sogouexplorer: '浏览器',
  steam: 'Steam', leagueclient: '英雄联盟客户端', leagueclientux: '英雄联盟客户端',
  'league of legends': '英雄联盟客户端', 'tencentdl': '游戏客户端', wegame: 'WeGame',
  qq: '即时通讯客户端', tim: '即时通讯客户端', wechat: '即时通讯客户端', weixin: '即时通讯客户端',
  dingtalk: '即时通讯客户端', feishu: '即时通讯客户端', lark: '即时通讯客户端',
  winword: 'Microsoft Word', excel: 'Microsoft Excel', powerpnt: 'Microsoft PowerPoint',
  wps: 'WPS 文字', et: 'WPS 表格', wpp: 'WPS 演示',
  notepad: '记事本', notepadpp: 'Notepad++', mspaint: '画图', calc: '计算器',
  explorer: '文件资源管理器', cmd: '命令提示符', powershell: 'PowerShell', pwsh: 'PowerShell',
  wt: 'Windows 终端', regedit: '注册表编辑器', taskmgr: '任务管理器',
  code: 'Visual Studio Code', idea64: 'IntelliJ IDEA', pycharm64: 'PyCharm', eclipse: 'Eclipse',
  python: 'Python', pythonw: 'Python', idle: 'Python IDLE', scratch: 'Scratch',
  teamviewer: '远程控制软件', anydesk: '远程控制软件', sunloginclient: '远程控制软件',
  vlc: 'VLC 播放器', potplayer: 'PotPlayer', cloudmusic: '音乐播放器', qqmusic: '音乐播放器',
  photoshop: 'Adobe Photoshop', illustrator: 'Adobe Illustrator', acrobat: 'Adobe Acrobat',
  '7zfm': '7-Zip', winrar: 'WinRAR', bandizip: 'Bandizip', everything: 'Everything'
};

const CHROMIUM_CHILD_MARKERS = ['--type=', '--utility-sub-type=', '--mojo-platform-channel-handle', '--field-trial-handle', '--shared-files', '--seatbelt-client'];

function stripExe(name) {
  return String(name || '').trim().toLowerCase().replace(/\.exe$/i, '');
}

function tokenizeCommandLine(cmd) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(cmd || '')))) {
    tokens.push(m[1] ?? m[2] ?? m[3] ?? '');
  }
  return tokens;
}

function extractFileArgument(cmd, { existsSync = fs.existsSync, statSync = fs.statSync, platform = process.platform } = {}) {
  const tokens = tokenizeCommandLine(cmd);
  for (let i = 1; i < tokens.length; i += 1) {
    let token = tokens[i].trim();
    if (!token) continue;
    if (token.startsWith('-')) continue;
    if (platform === 'win32' && token.startsWith('/')) continue;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(token)) continue;
    if (token.startsWith('file://')) {
      try { token = decodeURIComponent(token.slice(7)); } catch { continue; }
    }
    token = token.replace(/^"(.*)"$/, '$1');
    if (!token || token.length > 1024) continue;
    let ok = false;
    try { ok = existsSync(token); } catch { ok = false; }
    if (!ok) continue;
    try {
      const st = statSync(token);
      if (st.isDirectory()) return { path: token, kind: 'folder' };
      if (st.isFile()) return { path: token, kind: 'file' };
    } catch { /* ignore */ }
  }
  return null;
}

function isIgnoredPath(targetPath, ctx) {
  const norm = String(targetPath || '').replace(/\\/g, '/');
  const lower = norm.toLowerCase();
  if (ctx.appDataDir) {
    const dataNorm = String(ctx.appDataDir).replace(/\\/g, '/').toLowerCase();
    if (lower === dataNorm || lower.startsWith(`${dataNorm}/`)) return true;
  }
  const base = path.basename(norm);
  const baseLower = base.toLowerCase();
  if (!base) return false;
  if (base.startsWith('~$')) return true;
  if (IGNORED_BASENAMES.has(baseLower)) return true;
  if (IGNORED_EXTENSIONS.some((ext) => baseLower.endsWith(ext))) return true;
  if (IGNORED_DIRS.has(baseLower)) return true;
  if (base.startsWith('.') && baseLower !== '.') return true;
  // 软件自动落盘目录：路径中任意一级命中即忽略（如 WeChat Files、node_modules）
  for (const seg of lower.split('/')) {
    if (seg && IGNORED_PATH_SEGMENTS.has(seg)) return true;
  }
  return false;
}

function isIgnoredProcess(proc, ctx) {
  const rawName = String(proc.name || '').trim();
  if (!rawName) return true;
  const base = stripExe(rawName);
  const fullPath = String(proc.path || '').replace(/\\/g, '/');
  const pathBase = fullPath ? stripExe(path.basename(fullPath)) : base;
  const cmd = String(proc.cmd || '');
  const cmdLower = cmd.toLowerCase();

  if (ctx.selfNames && (ctx.selfNames.has(base) || ctx.selfNames.has(pathBase))) return true;
  if (ctx.execPath && fullPath && path.resolve(fullPath).toLowerCase() === path.resolve(ctx.execPath).toLowerCase()) return true;
  if (SYSTEM_IGNORE.has(base)) return true;
  if (CHROMIUM_CHILD_MARKERS.some((marker) => cmdLower.includes(marker))) return true;
  if (ctx.appDir) {
    const appDir = String(ctx.appDir).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    if (fullPath && (fullPath.toLowerCase() === appDir || fullPath.toLowerCase().startsWith(`${appDir}/`))) return true;
  }
  if (ctx.ignoreApps && (ctx.ignoreApps.has(base) || ctx.ignoreApps.has(`${base}.exe`) || ctx.ignoreApps.has(rawName.toLowerCase()))) return true;
  return false;
}

function friendlyAppName(rawName) {
  const base = stripExe(rawName);
  if (APP_FRIENDLY_NAMES[base]) return APP_FRIENDLY_NAMES[base];
  return String(rawName || '').trim() || '未知应用';
}

/**
 * Pure classifier for a newly observed process. Returns a detection object or null.
 */
function classifyProcess(proc, ctx) {
  const rawName = String(proc.name || '').trim();
  if (!rawName) return null;
  const base = stripExe(rawName);
  const fullPath = String(proc.path || '');
  const cmd = String(proc.cmd || '');
  const ignoreApps = ctx.ignoreApps || new Set();

  if (ctx.ignoredPids && ctx.ignoredPids.has(Number(proc.ppid))) return null;
  if (isIgnoredProcess(proc, ctx)) return null;

  const fileArg = extractFileArgument(cmd, ctx);
  if (fileArg) {
    if (isIgnoredPath(fileArg.path, ctx)) return null;
    if (!ctx.rules || ctx.rules.fileOpen !== false) {
      const baseName = path.basename(fileArg.path);
      const isFolder = fileArg.kind === 'folder';
      return {
        type: isFolder ? 'folder_open' : 'file_open',
        category: 'fileOpen',
        title: `打开了 ${baseName}`,
        target: baseName,
        detail: fileArg.path,
        processName: rawName,
        source: 'process'
      };
    }
    return null;
  }

  if (base === 'explorer') return null;
  if (ctx.rules && ctx.rules.appLaunch === false) return null;
  if (ignoreApps.has(base) || ignoreApps.has(rawName.toLowerCase())) return null;
  return {
    type: 'app_open',
    category: 'appLaunch',
    title: `打开了 ${friendlyAppName(rawName)}`,
    target: rawName,
    detail: fullPath || cmd || rawName,
    processName: rawName,
    source: 'process'
  };
}

class MonitorEngine extends EventEmitter {
  constructor({
    store,
    isActive,
    rootsProvider,
    now = () => Date.now(),
    platform = process.platform,
    appDir = null,
    helperDir = path.join(__dirname, '..', 'helpers'),
    getIdleMs = () => 0
  }) {
    super();
    this.store = store;
    this.isActive = isActive;
    this.rootsProvider = rootsProvider || (() => []);
    this.now = now;
    this.platform = platform;
    this.appDir = appDir;
    this.helperDir = helperDir;
    this.getIdleMs = getIdleMs;
    this.touched = new Map();
    this.running = false;
    this.generation = 0;
    this.watchers = new Map();
    this.debounce = new Map();
    this.fsCooldown = new Map();
    this.appCooldown = new Map();
    this.recentCooldown = new Map();
    this.fileOpenDedupe = new Map();
    this.recentSeen = new Map();
    this.globalLastEmit = 0;
    this.procChild = null;
    this.procRestartTimer = null;
    this.procBackoffMs = 2000;
    this.procReady = false;
    this.procStopping = false;
    this.posixTimer = null;
    this.posixKnown = new Map();
    this.posixBusy = false;
    this.posixBaselineDone = false;
    this.ignoredPids = new Set([process.pid]);
    this.knownDrives = new Set();
    this.driveTimer = null;
    this.driveRoots = new Set();
    this.selfNames = new Set(['lyteclass', 'lyteclass+', 'electron']);
    if (process.execPath) this.selfNames.add(stripExe(path.basename(process.execPath)));
  }

  _log(level, message, extra) {
    this.emit('log', { level, message, extra: extra || null, ts: this.now() });
  }

  _ctx() {
    const settings = this.store.settings;
    return {
      appDataDir: this.store.dataDir,
      appDir: this.appDir,
      execPath: process.execPath,
      selfNames: this.selfNames,
      ignoreApps: new Set(settings.storage.ignoreApps || []),
      rules: settings.rules,
      ignoredPids: this.ignoredPids,
      existsSync: fs.existsSync,
      statSync: fs.statSync,
      platform: this.platform
    };
  }

  _ruleEnabled(category) {
    const rules = this.store.settings.rules;
    if (category === 'fileChanges') return rules.fileChanges !== false;
    if (category === 'fileOpen') return rules.fileOpen !== false;
    if (category === 'appLaunch') return rules.appLaunch !== false;
    if (category === 'systemOps') return rules.systemOps !== false;
    return true;
  }

  // ---------- human-activity attribution ----------

  _humanRecently() {
    try {
      return Number(this.getIdleMs()) <= HUMAN_IDLE_TOLERANCE_MS;
    } catch {
      return true;
    }
  }

  _touchKey(p) {
    return path.basename(String(p || '').replace(/\\/g, '/')).toLowerCase();
  }

  _markTouched(p, ts) {
    const key = this._touchKey(p);
    if (!key) return;
    this.touched.set(key, ts);
    if (this.touched.size > 500) {
      for (const [k, t] of this.touched) {
        if (ts - t > TOUCH_TTL_MS) this.touched.delete(k);
      }
    }
  }

  _isTouched(p, ts) {
    const key = this._touchKey(p);
    if (!key) return false;
    const last = this.touched.get(key);
    if (!last) return false;
    if (ts - last > TOUCH_TTL_MS) {
      this.touched.delete(key);
      return false;
    }
    return true;
  }

  _emitDetection(det) {
    if (!this.running || !this.isActive()) return false;
    if (!this._ruleEnabled(det.category)) return false;
    const now = this.now();
    if (now - this.globalLastEmit < 700) return false;
    this.globalLastEmit = now;
    this.emit('detection', { ...det, ts: now });
    return true;
  }

  setActive(active) {
    if (active) {
      if (!this.running) this.start();
    } else if (this.running) {
      this.stop('inactive');
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.generation += 1;
    const gen = this.generation;
    this.debounce.clear();
    this.fsCooldown.clear();
    this.appCooldown.clear();
    this.recentCooldown.clear();
    this.fileOpenDedupe.clear();
    this.recentSeen.clear();
    this.touched.clear();
    this.globalLastEmit = 0;
    this.ignoredPids = new Set([process.pid]);
    this.knownDrives = new Set();
    this.driveRoots = new Set();

    this._startFileWatchers(gen);
    this._startRecentWatcher(gen);
    this._startDrivePolling(gen);
    this._startProcessWatcher(gen);
    this._log('info', 'monitor engine started');
    this.emit('started');
  }

  stop(reason = 'stopped') {
    if (!this.running) return;
    this.running = false;
    this.generation += 1;
    const gen = this.generation;
    for (const t of this.debounce.values()) clearTimeout(t.timer);
    this.debounce.clear();
    for (const entry of this.watchers.values()) {
      try { entry.watcher.close(); } catch { /* ignore */ }
    }
    this.watchers.clear();
    if (this.procRestartTimer) {
      clearTimeout(this.procRestartTimer);
      this.procRestartTimer = null;
    }
    if (this.posixTimer) {
      clearInterval(this.posixTimer);
      this.posixTimer = null;
    }
    if (this.driveTimer) {
      clearInterval(this.driveTimer);
      this.driveTimer = null;
    }
    if (this.procChild) {
      this.procStopping = true;
      try { this.procChild.kill(); } catch { /* ignore */ }
      this.procChild = null;
    }
    this.procReady = false;
    this.posixKnown.clear();
    this.posixBaselineDone = false;
    this._log('info', `monitor engine stopped (${reason})`);
    this.emit('stopped', { reason });
    void gen;
  }

  restart(reason = 'restart') {
    if (!this.running) return;
    this.stop(reason);
    if (this.isActive()) this.start();
  }

  getStatus() {
    return {
      running: this.running,
      roots: [...this.watchers.keys()],
      processWatcher: this.platform === 'win32' ? (this.procChild ? 'powershell' : 'off') : (this.posixTimer ? 'poll' : 'off'),
      processReady: this.procReady
    };
  }

  // ---------- filesystem watchers ----------

  _watchOptions(depth) {
    // chokidar calls `ignored` for every path it walks, so build the context once per watcher
    // instead of allocating a fresh one (with a new Set) for each path.
    const ctx = this._pathCtx();
    return {
      ignoreInitial: true,
      persistent: true,
      depth,
      awaitWriteFinish: { stabilityThreshold: 450, pollInterval: 100 },
      ignored: (p) => isIgnoredPath(p, ctx)
    };
  }

  _pathCtx() {
    // Path filtering only depends on the app data directory, which never changes at runtime.
    if (!this._pathCtxCache) this._pathCtxCache = { appDataDir: this.store.dataDir };
    return this._pathCtxCache;
  }

  _addWatcher(root, gen, depth = 8) {
    const key = path.resolve(root);
    if (this.watchers.has(key)) return;
    let watcher;
    try {
      watcher = chokidar.watch(key, this._watchOptions(depth));
    } catch (err) {
      this._log('warn', `无法监听目录 ${key}: ${err.message}`);
      return;
    }
    const entry = { watcher, root: key, gen };
    this.watchers.set(key, entry);
    watcher.on('add', (p) => { if (this._isGen(gen)) this._onFsEvent(p, 'file_create', gen); });
    watcher.on('addDir', (p) => { if (this._isGen(gen)) this._onFsEvent(p, 'folder_create', gen); });
    watcher.on('change', (p) => { if (this._isGen(gen)) this._onFsEvent(p, 'file_modify', gen); });
    watcher.on('error', (err) => this._log('warn', `文件监听错误 (${key}): ${err.message}`));
    watcher.on('ready', () => this._log('info', `watching ${key}`));
  }

  _isGen(gen) {
    return this.running && gen === this.generation;
  }

  _startFileWatchers(gen) {
    const roots = new Set();
    for (const r of this.rootsProvider() || []) {
      if (typeof r === 'string' && r) roots.add(path.resolve(r));
    }
    for (const r of this.store.settings.storage.extraWatchPaths || []) {
      if (typeof r === 'string' && r) roots.add(path.resolve(r));
    }
    for (const r of roots) {
      if (!fs.existsSync(r)) continue;
      try {
        if (!fs.statSync(r).isDirectory()) continue;
      } catch { continue; }
      this._addWatcher(r, gen, 8);
    }
  }

  _onFsEvent(filePath, kind, gen) {
    if (!this._isGen(gen)) return;
    if (isIgnoredPath(filePath, this._pathCtx())) return;
    const key = path.resolve(filePath);
    const existing = this.debounce.get(key);
    if (existing) {
      clearTimeout(existing.timer);
      // Never downgrade a create event to a modify event inside the debounce window.
      if (existing.kind === 'file_create' && kind === 'file_modify') existing.kind = 'file_create';
      if (existing.kind === 'folder_create') existing.kind = 'folder_create';
      existing.timer = setTimeout(() => this._flushFsEvent(key, gen), 360);
      this.debounce.set(key, existing);
      return;
    }
    const timer = setTimeout(() => this._flushFsEvent(key, gen), 360);
    this.debounce.set(key, { kind, timer });
  }

  _flushFsEvent(filePath, gen) {
    if (!this._isGen(gen)) return;
    const entry = this.debounce.get(filePath);
    this.debounce.delete(filePath);
    if (!entry) return;
    if (!this._ruleEnabled('fileChanges')) return;
    const now = this.now();
    // 只有近期有人操作这台电脑时才提醒，过滤软件后台自动创建/下载/更新
    if (!this._humanRecently()) return;
    if (entry.kind === 'file_modify') {
      // 只有“用户最近打开或创建过的文件”被修改才算人为操作；软件自动写入的其他文件直接忽略
      if (!this._isTouched(filePath, now)) return;
    }
    const last = this.fsCooldown.get(filePath) || 0;
    const cooldownMs = entry.kind === 'file_modify' ? MODIFY_ALERT_COOLDOWN_MS : 1200;
    if (now - last < cooldownMs) return;
    let st = null;
    try { st = fs.statSync(filePath); } catch { return; }
    if (entry.kind === 'folder_create' && !st.isDirectory()) return;
    if (entry.kind !== 'folder_create' && st.isDirectory()) return;
    this.fsCooldown.set(filePath, now);
    if (this.fsCooldown.size > 2000) {
      for (const [k, ts] of this.fsCooldown) if (now - ts > 10 * 60 * 1000) this.fsCooldown.delete(k);
    }
    // 用户新建的文件也算“用户文件”，之后编辑保存时允许触发修改提醒
    if (entry.kind === 'file_create' || entry.kind === 'folder_create') this._markTouched(filePath, now);
    const base = path.basename(filePath);
    const det = entry.kind === 'file_create'
      ? { type: 'file_create', category: 'fileChanges', typeLabel: '创建文件', title: `创建了 ${base}`, target: base, detail: filePath, source: 'watch' }
      : entry.kind === 'folder_create'
        ? { type: 'folder_create', category: 'fileChanges', typeLabel: '创建文件', title: `创建了文件夹 ${base}`, target: base, detail: filePath, source: 'watch' }
        : { type: 'file_modify', category: 'fileChanges', typeLabel: '修改文件', title: `修改了 ${base}`, target: base, detail: filePath, source: 'watch' };
    this._emitDetection(det);
  }

  // ---------- Windows Recent shortcuts (file opens via already-running apps) ----------

  _startRecentWatcher(gen) {
    if (this.platform !== 'win32') return;
    const appData = process.env.APPDATA;
    if (!appData) return;
    const recentDir = path.join(appData, 'Microsoft', 'Windows', 'Recent');
    if (!fs.existsSync(recentDir)) return;
    const key = `recent:${recentDir}`;
    if (this.watchers.has(key)) return;
    let watcher;
    try {
      watcher = chokidar.watch(recentDir, {
        ignoreInitial: true,
        persistent: true,
        depth: 0,
        awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 80 },
        ignored: (p) => {
          const base = path.basename(p);
          if (p === recentDir) return false;
          return !base.toLowerCase().endsWith('.lnk');
        }
      });
    } catch (err) {
      this._log('warn', `无法监听最近访问记录: ${err.message}`);
      return;
    }
    this.watchers.set(key, { watcher, root: recentDir, gen, kind: 'recent' });
    watcher.on('add', (p) => this._onRecentEvent(p, gen));
    watcher.on('change', (p) => this._onRecentEvent(p, gen));
    watcher.on('error', (err) => this._log('warn', `最近访问记录监听错误: ${err.message}`));
  }

  _onRecentEvent(filePath, gen) {
    if (!this._isGen(gen)) return;
    if (!this._ruleEnabled('fileOpen')) return;
    const base = path.basename(filePath);
    if (!base.toLowerCase().endsWith('.lnk')) return;
    const name = base.slice(0, -4).trim();
    if (!name || name.startsWith('~') || name.startsWith('.')) return;
    const lower = name.toLowerCase();
    if (lower === 'lyteclass' || lower === 'lyteclass+' || lower === path.basename(this.store.dataDir).toLowerCase()) return;
    const now = this.now();
    if ((this.recentCooldown.get(lower) || 0) + 8000 > now) return;
    if ((this.fileOpenDedupe.get(lower) || 0) + 5000 > now) return;
    this.recentCooldown.set(lower, now);
    this.fileOpenDedupe.set(lower, now);
    // 最近访问记录代表“用户打开了这个文件”，后续对它的修改才视为人为修改
    this._markTouched(name, now);
    const hasExt = Boolean(path.extname(name));
    const det = hasExt
      ? { type: 'file_open', category: 'fileOpen', title: `打开了 ${name}`, target: name, detail: `最近访问记录：${name}`, source: 'recent' }
      : { type: 'folder_open', category: 'fileOpen', title: `打开了 ${name}`, target: name, detail: `最近访问记录：${name}`, source: 'recent' };
    this._emitDetection(det);
  }

  // ---------- removable drives (new drive letters) ----------

  _startDrivePolling(gen) {
    if (this.platform !== 'win32') return;
    const letters = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    for (const letter of letters) {
      try { if (fs.existsSync(`${letter}:\\`)) this.knownDrives.add(letter); } catch { /* ignore */ }
    }
    this.driveTimer = setInterval(() => {
      if (!this._isGen(gen)) return;
      for (const letter of letters) {
        const root = `${letter}:\\`;
        let exists = false;
        try { exists = fs.existsSync(root); } catch { exists = false; }
        const had = this.knownDrives.has(letter);
        if (exists && !had) {
          this.knownDrives.add(letter);
          this.driveRoots.add(letter);
          this._addWatcher(root, gen, 6);
          if (this._ruleEnabled('systemOps')) {
            this._emitDetection({
              type: 'system',
              category: 'systemOps',
              typeLabel: '系统操作',
              title: `接入了存储设备 ${letter}:`,
              target: `${letter}:`,
              detail: `检测到新的磁盘分区 ${root}，已纳入文件操作监测`,
              source: 'system'
            });
          }
          this.store.audit('drive_attached', { drive: root }, 'system');
        } else if (!exists && had) {
          this.knownDrives.delete(letter);
          this.driveRoots.delete(letter);
          this.store.audit('drive_removed', { drive: root }, 'system');
        }
      }
    }, 5000);
  }

  // ---------- process watcher ----------

  _startProcessWatcher(gen) {
    if (this.platform === 'win32') {
      this._spawnPowerShellWatcher(gen);
    } else {
      this._startPosixProcessPolling(gen);
    }
  }

  _resolvePowerShellScript() {
    const bundled = path.join(this.helperDir, 'process-watch.ps1');
    // Inside an app.asar archive PowerShell cannot execute the script directly, so extract a real copy.
    if (!/[\\/]app\.asar([\\/]|$)/.test(bundled)) return bundled;
    const outDir = path.join(os.tmpdir(), 'lyteclass-helpers');
    const target = path.join(outDir, 'process-watch.ps1');
    try {
      const source = fs.readFileSync(bundled);
      let same = false;
      try { same = fs.readFileSync(target).equals(source); } catch { /* missing */ }
      if (!same) {
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(target, source);
      }
      return target;
    } catch (err) {
      this._log('error', `无法解压进程监测脚本: ${err.message}`);
      return bundled;
    }
  }

  _spawnPowerShellWatcher(gen) {
    if (!this._isGen(gen)) return;
    const script = this._resolvePowerShellScript();
    let child;
    try {
      child = spawn('powershell.exe', [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-File', script, '-IntervalMs', '1500'
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      this._log('error', `无法启动进程监测: ${err.message}`);
      this._scheduleProcessRestart(gen);
      return;
    }
    this.procChild = child;
    this.procStopping = false;
    this.procReady = false;
    this.ignoredPids.add(child.pid);
    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      if (!this._isGen(gen)) return;
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (msg.type === 'ready') {
        this.procReady = true;
        this.procBackoffMs = 2000;
        this._log('info', `process watcher ready (${msg.count} baseline processes)`);
        return;
      }
      if (msg.type === 'process') {
        this.ignoredPids.add(child.pid);
        this._handleProcessMessage(msg);
      }
    });
    child.stderr.on('data', (d) => {
      const text = String(d || '').trim();
      if (text) this._log('debug', `process watcher stderr: ${text.slice(0, 300)}`);
    });
    child.on('error', (err) => {
      this._log('error', `process watcher error: ${err.message}`);
    });
    child.on('exit', (code) => {
      if (this.procChild === child) this.procChild = null;
      this.procReady = false;
      if (!this._isGen(gen) || this.procStopping) return;
      this._log('warn', `process watcher exited (code ${code}), restarting`);
      this._scheduleProcessRestart(gen);
    });
  }

  _scheduleProcessRestart(gen) {
    if (!this._isGen(gen)) return;
    if (this.procRestartTimer) clearTimeout(this.procRestartTimer);
    const delay = this.procBackoffMs;
    this.procBackoffMs = Math.min(15000, this.procBackoffMs * 2);
    this.procRestartTimer = setTimeout(() => {
      this.procRestartTimer = null;
      if (this._isGen(gen)) this._spawnPowerShellWatcher(gen);
    }, delay);
  }

  _handleProcessMessage(proc) {
    if (!this._isGen(this.generation)) return;
    const pid = Number(proc.pid);
    if (!pid || pid === process.pid) return;
    if (this.procChild && pid === this.procChild.pid) return;
    const ppid = Number(proc.ppid) || 0;
    if (ppid && this.ignoredPids.has(ppid)) {
      this.ignoredPids.add(pid);
      return;
    }
    if (this.ignoredPids.size > 3000) {
      const keep = new Set([process.pid, this.procChild ? this.procChild.pid : -1]);
      this.ignoredPids = keep;
    }
    const ctx = this._ctx();
    const det = classifyProcess(proc, ctx);
    if (!det) {
      this.ignoredPids.add(pid);
      return;
    }
    this._dispatchProcessDetection(det, proc);
  }

  _dispatchProcessDetection(det, proc) {
    const now = this.now();
    const rawBase = stripExe(det.processName || proc.name || '');
    if (det.type === 'app_open') {
      // 只有近期有人在操作时启动的应用才提醒，过滤后台自启动/自动更新拉起的新进程
      if (!this._humanRecently()) return;
      const last = this.appCooldown.get(rawBase) || 0;
      if (now - last < 8000) return;
      this.appCooldown.set(rawBase, now);
      if (this.appCooldown.size > 500) {
        for (const [k, ts] of this.appCooldown) if (now - ts > 120000) this.appCooldown.delete(k);
      }
    } else {
      const targetLower = String(det.target || '').toLowerCase();
      // 用户通过命令行参数/双击打开的文件，记录为“用户文件”
      this._markTouched(det.target || det.detail || '', now);
      if ((this.fileOpenDedupe.get(targetLower) || 0) + 3000 > now) return;
      this.fileOpenDedupe.set(targetLower, now);
      this.recentCooldown.set(targetLower, now);
      if (this.fileOpenDedupe.size > 1000) {
        for (const [k, ts] of this.fileOpenDedupe) if (now - ts > 120000) this.fileOpenDedupe.delete(k);
      }
    }
    this._emitDetection(det);
  }

  _startPosixProcessPolling(gen) {
    this.posixKnown = new Map();
    this.posixBaselineDone = false;
    const poll = () => {
      if (!this._isGen(gen) || this.posixBusy) return;
      this.posixBusy = true;
      execFile('ps', ['-eo', 'pid=,ppid=,comm=,args='], { maxBuffer: 4 * 1024 * 1024, timeout: 2500 }, (err, stdout) => {
        this.posixBusy = false;
        if (!this._isGen(gen)) return;
        if (err) return;
        const seen = new Map();
        const lines = String(stdout || '').split('\n');
        for (const line of lines) {
          const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line);
          if (!m) continue;
          const pid = Number(m[1]);
          const ppid = Number(m[2]);
          const comm = m[3];
          const args = m[4];
          seen.set(pid, comm);
          if (this.posixBaselineDone && !this.posixKnown.has(pid)) {
            const proc = { pid, ppid, name: comm, cmd: args, path: '' };
            if (this.ignoredPids.has(ppid)) {
              this.ignoredPids.add(pid);
            } else {
              const det = classifyProcess(proc, this._ctx());
              if (!det) {
                this.ignoredPids.add(pid);
              } else {
                this._dispatchProcessDetection(det, proc);
              }
            }
          }
        }
        this.posixKnown = seen;
        if (!this.posixBaselineDone) {
          this.posixBaselineDone = true;
          this.procReady = true;
          this._log('info', `posix process watcher ready (${seen.size} baseline processes)`);
        }
      });
    };
    poll();
    this.posixTimer = setInterval(poll, 1500);
  }
}

module.exports = {
  MonitorEngine,
  classifyProcess,
  extractFileArgument,
  isIgnoredProcess,
  isIgnoredPath,
  friendlyAppName,
  tokenizeCommandLine,
  stripExe,
  SYSTEM_IGNORE,
  APP_FRIENDLY_NAMES
};
