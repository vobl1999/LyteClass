'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { getScheduleStatus, parseTimeToMinutes, formatDateKey } = require('../src/main/lib/time');
const { defaultSettings, normalizeSettings, publicSettings, applyEditablePatch, isSetupComplete } = require('../src/main/lib/settings');
const { hashPassword, verifyPassword, validatePasswordPolicy, AuthGuard } = require('../src/main/lib/auth');
const { Store, queryEvents } = require('../src/main/lib/store');
const { classifyProcess, extractFileArgument, isIgnoredProcess, friendlyAppName, isIgnoredPath } = require('../src/main/lib/monitor');
const { exportRecords, sanitizeFileName } = require('../src/main/lib/exporter');

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function localTs(y, m, d, hh, mm, ss = 0) {
  return new Date(y, m - 1, d, hh, mm, ss).getTime();
}

test('time: parseTimeToMinutes validates ranges', () => {
  assert.equal(parseTimeToMinutes('08:05'), 485);
  assert.equal(parseTimeToMinutes('23:59'), 1439);
  assert.equal(parseTimeToMinutes('24:00'), null);
  assert.equal(parseTimeToMinutes('ab:cd'), null);
});

test('time: schedule daytime window evaluation', () => {
  const schedule = {
    enabled: true,
    windows: [{ id: 'noon', label: '午休', start: '12:30', end: '13:50', days: [1, 2, 3, 4, 5], enabled: true }]
  };
  // 2026-05-12 is a Tuesday
  const inside = getScheduleStatus(schedule, localTs(2026, 5, 12, 13, 0));
  assert.equal(inside.inWindow, true);
  assert.equal(inside.current.id, 'noon');
  const before = getScheduleStatus(schedule, localTs(2026, 5, 12, 12, 29));
  assert.equal(before.inWindow, false);
  assert.equal(before.next.id, 'noon');
  assert.equal(before.nextAt, localTs(2026, 5, 12, 12, 30));
  const endExclusive = getScheduleStatus(schedule, localTs(2026, 5, 12, 13, 50));
  assert.equal(endExclusive.inWindow, false);
  const weekend = getScheduleStatus(schedule, localTs(2026, 5, 16, 13, 0));
  assert.equal(weekend.inWindow, false);
  assert.equal(weekend.next.id, 'noon');
});

test('time: schedule overnight window and disabled schedule', () => {
  const schedule = {
    enabled: true,
    windows: [{ id: 'night', label: '夜间', start: '22:00', end: '06:00', days: [5], enabled: true }]
  };
  // Friday 2026-05-15 23:00 and Saturday 05:30 are inside.
  assert.equal(getScheduleStatus(schedule, localTs(2026, 5, 15, 23, 0)).inWindow, true);
  assert.equal(getScheduleStatus(schedule, localTs(2026, 5, 16, 5, 30)).inWindow, true);
  assert.equal(getScheduleStatus(schedule, localTs(2026, 5, 16, 6, 0)).inWindow, false);
  assert.equal(getScheduleStatus({ enabled: false, windows: [] }, localTs(2026, 5, 12, 3, 0)).allDay, true);
});

test('settings: defaults, public settings and editable patch validation', () => {
  const base = defaultSettings('a302');
  assert.equal(base.alert.title, '你的行为已被记录');
  assert.equal(base.classInfo.terminalName, 'PC-A302');
  const hashed = hashPassword('Class1234');
  base.admin.passwordHash = hashed;
  base.privacy.consentConfirmedAt = new Date().toISOString();
  const pub = publicSettings(base);
  assert.equal(pub.admin.passwordHash, undefined);
  assert.equal(pub.admin.hasPassword, true);
  assert.equal(pub.setupComplete, true);
  assert.equal(isSetupComplete(base), true);

  const next = applyEditablePatch(base, {
    classInfo: { className: '高一（1）班机房', terminalName: 'PC-01', totalStudents: 40, consentSigned: 40 },
    schedule: { enabled: true, windows: [{ id: 'w1', label: '晚自习', start: '19:00', end: '21:00', days: [1, 3, 5], enabled: true }] },
    rules: { fileChanges: true, fileOpen: true, appLaunch: false, systemOps: true },
    alert: { title: '你的行为已被记录', captureDelaySec: 3, captureEnabled: true, durationSec: 12 },
    storage: { retentionDays: 60, extraWatchPaths: ['/tmp/extra'], ignoreApps: ['Chrome.exe', 'winword.exe'] }
  });
  assert.equal(next.classInfo.totalStudents, 40);
  // v1.1.0 固定策略：浮层只显示 2 秒、不显示图片，触发后立即后台抓拍（延迟/时长不可调）
  assert.equal(next.alert.captureDelaySec, 0);
  assert.equal(next.alert.durationSec, 2);
  assert.deepEqual(next.storage.ignoreApps, ['chrome.exe', 'winword.exe']);
  assert.equal(next.admin.passwordHash, hashed, 'admin hash must be preserved');
  assert.equal(next.privacy.consentConfirmedAt, base.privacy.consentConfirmedAt);

  assert.throws(() => applyEditablePatch(base, { schedule: { enabled: true, windows: [] } }), /至少需要保留一个已启用的监控时段/);
  assert.throws(() => applyEditablePatch(base, { schedule: { enabled: true, windows: [{ label: 'x', start: '08:00', end: '08:00', days: [1], enabled: true }] } }), /不能相同/);
  assert.throws(() => applyEditablePatch(base, { rules: { fileChanges: false, fileOpen: false, appLaunch: false, systemOps: false } }), /至少需要启用一项/);
  assert.throws(() => applyEditablePatch(base, { alert: { title: '', captureDelaySec: 0, captureEnabled: true, durationSec: 10 } }), /提醒文案/);
  assert.throws(() => applyEditablePatch(base, { classInfo: { className: 'x', terminalName: 'y', totalStudents: 10, consentSigned: 11 } }), /不能超过班级人数/);
  assert.throws(() => applyEditablePatch(base, { storage: { retentionDays: 30, extraWatchPaths: ['relative/path'], ignoreApps: [] } }), /绝对路径/);
  // schedule disabled with zero windows is allowed
  const off = applyEditablePatch(base, { schedule: { enabled: false, windows: [] } });
  assert.equal(off.schedule.enabled, false);
  assert.equal(off.schedule.windows.length, 0);
});

test('auth: scrypt hash, verify, policy and lockout guard', () => {
  assert.match(validatePasswordPolicy('short'), /至少需要 8 位/);
  assert.match(validatePasswordPolicy('abcdefgh'), /字母和数字/);
  assert.equal(validatePasswordPolicy('Class1234'), null);
  const hash = hashPassword('Class1234');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(hash.includes('Class1234'), false);
  assert.equal(verifyPassword('Class1234', hash), true);
  assert.equal(verifyPassword('Class12345', hash), false);
  assert.equal(verifyPassword('Class1234', 'garbage'), false);

  let now = 1000000;
  const guard = new AuthGuard({ maxAttempts: 5, lockMs: 60000, now: () => now });
  assert.equal(guard.state().attemptsLeft, 5);
  for (let i = 1; i <= 4; i += 1) {
    const r = guard.recordFailure();
    assert.equal(r.locked, false);
    assert.equal(r.attemptsLeft, 5 - i);
  }
  const fifth = guard.recordFailure();
  assert.equal(fifth.locked, true);
  assert.equal(guard.canAttempt(), false);
  assert.equal(guard.state().locked, true);
  now += 61000;
  assert.equal(guard.canAttempt(), true);
  assert.equal(guard.state().attemptsLeft, 5);
  guard.recordFailure();
  guard.recordSuccess();
  assert.equal(guard.state().attemptsLeft, 5);
});

test('store: AES-GCM capture encryption, tamper detection and event lifecycle', () => {
  const dir = tmpDir('cg-store-');
  const store = new Store({ dataDir: dir, hostname: 'test' }).init();
  assert.equal(store.keyProtection, 'plain');
  const original = Buffer.from('fake-jpeg-bytes-0123456789');
  const encrypted = store.encryptBuffer(original);
  assert.notDeepEqual(encrypted, original);
  assert.deepEqual(store.decryptBuffer(encrypted), original);
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => store.decryptBuffer(tampered));

  const evt = {
    id: 'evt_test_1', ts: localTs(2026, 5, 12, 19, 24, 15), type: 'app_open', typeLabel: '打开应用',
    title: '打开了 浏览器', target: 'chrome.exe', detail: 'C:\\Program Files\\Chrome\\chrome.exe',
    terminal: 'PC-A302', notified: true, captured: false, captureError: null,
    photoFile: null, thumbFile: null, processName: 'chrome'
  };
  store.addEvent(evt);
  const saved = store.saveCaptureFiles(evt, Buffer.from('full-image-bytes'), Buffer.from('thumb-bytes'));
  store.updateEvent(evt.id, { captured: true, ...saved });
  store.flushEvents();
  assert.equal(saved.photoFile.includes('20260512-192415'), true);
  assert.equal(saved.photoFile.includes('app_open'), true);
  assert.equal(fs.existsSync(path.join(store.capturesDir, saved.photoFile)), true);
  assert.deepEqual(store.readCapture(saved.photoFile), Buffer.from('full-image-bytes'));
  assert.deepEqual(store.readCapture(saved.thumbFile), Buffer.from('thumb-bytes'));
  assert.throws(() => store.readCapture('../../settings.json'));

  // reload from disk
  const store2 = new Store({ dataDir: dir, hostname: 'test' }).init();
  assert.equal(store2.events.length, 1);
  assert.equal(store2.getEvent(evt.id).captured, true);
  assert.deepEqual(store2.readCapture(store2.getEvent(evt.id).photoFile), Buffer.from('full-image-bytes'));

  // remove deletes files
  const fullPath = path.join(store2.capturesDir, saved.photoFile);
  store2.removeEvent(evt.id);
  assert.equal(fs.existsSync(fullPath), false);
  assert.equal(store2.events.length, 0);
});

test('store: queryEvents filters date, type, keyword and paginates', () => {
  const now = localTs(2026, 5, 12, 20, 0);
  const events = [
    { id: 'a', ts: localTs(2026, 5, 12, 19, 0), type: 'app_open', title: '打开了 浏览器', target: 'chrome.exe', detail: 'chrome', terminal: 'PC-1' },
    { id: 'b', ts: localTs(2026, 5, 12, 18, 0), type: 'file_create', title: '创建了 新建文本文档.txt', target: '新建文本文档.txt', detail: 'C:\\Desktop\\新建文本文档.txt', terminal: 'PC-1' },
    { id: 'c', ts: localTs(2026, 5, 11, 19, 0), type: 'file_open', title: '打开了 试卷.docx', target: '试卷.docx', detail: 'D:\\试卷.docx', terminal: 'PC-1' },
    { id: 'd', ts: localTs(2026, 5, 1, 10, 0), type: 'file_modify', title: '修改了 笔记.txt', target: '笔记.txt', detail: 'C:\\笔记.txt', terminal: 'PC-1' },
    { id: 'e', ts: localTs(2026, 4, 20, 10, 0), type: 'system', title: '接入了存储设备 E:', target: 'E:', detail: 'E:\\', terminal: 'PC-1' }
  ];
  assert.equal(queryEvents(events, { date: 'today' }, now).total, 2);
  assert.equal(queryEvents(events, { date: 'yesterday' }, now).total, 1);
  assert.equal(queryEvents(events, { date: 'week' }, now).total, 3);
  assert.equal(queryEvents(events, { date: 'month' }, now).total, 4);
  assert.equal(queryEvents(events, { date: 'all', type: 'file' }, now).total, 2);
  assert.equal(queryEvents(events, { date: 'all', type: 'file_open' }, now).total, 1);
  assert.equal(queryEvents(events, { date: 'all', keyword: '试卷' }, now).total, 1);
  assert.equal(queryEvents(events, { date: 'all', keyword: 'PC-1 浏览器' }, now).total, 1);
  const paged = queryEvents(events, { date: 'all', page: 2, pageSize: 2 }, now);
  assert.equal(paged.total, 5);
  assert.equal(paged.items.length, 2);
  assert.equal(paged.totalPages, 3);
  assert.equal(paged.from, 3);
  assert.equal(paged.to, 4);
});

test('monitor: classify app launch, file open, folder open, ignores and whitelist', () => {
  const tmp = tmpDir('cg-mon-');
  const file = path.join(tmp, 'homework.docx');
  const folder = path.join(tmp, 'courseware');
  fs.writeFileSync(file, 'x');
  fs.mkdirSync(folder);
  const ctx = {
    appDataDir: path.join(tmp, 'appdata'),
    appDir: path.join(tmp, 'app'),
    execPath: '/opt/LyteClass+/LyteClass+.exe',
    selfNames: new Set(['lyteclass', 'lyteclass+', 'electron']),
    ignoreApps: new Set(['chrome.exe']),
    rules: { fileChanges: true, fileOpen: true, appLaunch: true, systemOps: true },
    ignoredPids: new Set(),
    platform: 'linux'
  };
  const appDet = classifyProcess({ name: 'notepad', cmd: 'notepad.exe' }, ctx);
  assert.equal(appDet.type, 'app_open');
  assert.equal(appDet.title, '打开了 记事本');
  assert.equal(appDet.category, 'appLaunch');

  const fileDet = classifyProcess({ name: 'winword', cmd: `WINWORD.EXE "${file}"` }, ctx);
  assert.equal(fileDet.type, 'file_open');
  assert.equal(fileDet.title, '打开了 homework.docx');
  assert.equal(fileDet.detail, file);

  const folderDet = classifyProcess({ name: 'explorer', cmd: `explorer.exe "${folder}"` }, ctx);
  assert.equal(folderDet.type, 'folder_open');
  assert.equal(folderDet.title, '打开了 courseware');

  // explorer with no argument is ignored (it is the shell itself)
  assert.equal(classifyProcess({ name: 'explorer', cmd: 'explorer.exe' }, ctx), null);
  // whitelist
  assert.equal(classifyProcess({ name: 'chrome', cmd: 'chrome.exe' }, ctx), null);
  // chromium helper child
  assert.equal(classifyProcess({ name: 'chrome', cmd: 'chrome.exe --type=renderer --foo' }, { ...ctx, ignoreApps: new Set() }), null);
  // self and system
  assert.equal(isIgnoredProcess({ name: 'LyteClass+', cmd: 'LyteClass+.exe' }, ctx), true);
  assert.equal(isIgnoredProcess({ name: 'LyteClass+.exe', cmd: 'LyteClass+.exe --type=renderer' }, { ...ctx, selfNames: new Set() }), true);
  assert.equal(isIgnoredProcess({ name: 'svchost', cmd: 'svchost.exe -k netsvcs' }, ctx), true);
  // file in app data is ignored
  const privateFile = path.join(tmp, 'appdata', 'captures', 'x.jpg');
  assert.equal(isIgnoredPath(privateFile, ctx), true);
  assert.equal(isIgnoredPath(path.join(tmp, '~$temp.docx'), ctx), true);
  assert.equal(isIgnoredPath(path.join(tmp, 'download.crdownload'), ctx), true);
  // rules disabled
  const noApp = classifyProcess({ name: 'notepad', cmd: 'notepad.exe' }, { ...ctx, rules: { fileChanges: true, fileOpen: true, appLaunch: false, systemOps: true } });
  assert.equal(noApp, null);
  // friendly names
  assert.equal(friendlyAppName('LeagueClient.exe'), '英雄联盟客户端');
  assert.equal(friendlyAppName('unknown-tool.exe'), 'unknown-tool.exe');
  // windows-style switches are ignored, quoted paths work
  const winCtx = { ...ctx, platform: 'win32', existsSync: (p) => p === 'C:\\Users\\A\\报告.docx', statSync: () => ({ isDirectory: () => false, isFile: () => true }) };
  const winArg = extractFileArgument('WINWORD.EXE /n "C:\\Users\\A\\报告.docx"', winCtx);
  assert.equal(winArg.path, 'C:\\Users\\A\\报告.docx');
  assert.equal(winArg.kind, 'file');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('exporter: writes self-contained report, csv, decrypted captures and manifest', () => {
  const dir = tmpDir('cg-exp-');
  const store = new Store({ dataDir: path.join(dir, 'data'), hostname: 'test' }).init();
  const evt = {
    id: 'evt_export_1', ts: localTs(2026, 5, 12, 19, 24, 15), type: 'app_open', typeLabel: '打开应用',
    title: '打开了 浏览器', target: 'chrome.exe', detail: 'C:\\Program Files\\Chrome\\chrome.exe',
    terminal: 'PC-A302', notified: true, captured: false, captureError: null,
    photoFile: null, thumbFile: null, processName: 'chrome', source: 'process'
  };
  store.addEvent(evt);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const saved = store.saveCaptureFiles(evt, jpeg, Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]));
  store.updateEvent(evt.id, { captured: true, ...saved });
  store.flushEvents();
  store.audit('test_action', { hello: 'world' }, 'admin');

  const outParent = path.join(dir, 'exports');
  const res = exportRecords({ store, events: [store.getEvent(evt.id)], dir: outParent, now: localTs(2026, 5, 12, 20, 0, 0) });
  assert.equal(res.ok, true);
  assert.equal(res.count, 1);
  assert.ok(fs.existsSync(path.join(res.dir, 'report.html')));
  assert.ok(fs.existsSync(path.join(res.dir, 'records.csv')));
  assert.ok(fs.existsSync(path.join(res.dir, 'manifest.json')));
  assert.ok(fs.existsSync(path.join(res.dir, 'audit')));
  const report = fs.readFileSync(path.join(res.dir, 'report.html'), 'utf8');
  assert.ok(report.includes('你的行为') === false);
  assert.ok(report.includes('打开了 浏览器'));
  assert.ok(report.includes('captures/'));
  const csv = fs.readFileSync(path.join(res.dir, 'records.csv'), 'utf8');
  assert.ok(csv.charCodeAt(0) === 0xfeff);
  assert.ok(csv.includes('打开应用'));
  assert.ok(csv.includes('chrome.exe'));
  const photoFiles = fs.readdirSync(path.join(res.dir, 'captures'));
  assert.equal(photoFiles.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(res.dir, 'captures', photoFiles[0])), jpeg);
  const manifest = JSON.parse(fs.readFileSync(path.join(res.dir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.count, 1);
  assert.equal(manifest.files.length, 1);
  assert.equal(sanitizeFileName('a/b:c*?.txt'), 'a_b_c__.txt');
  fs.rmSync(dir, { recursive: true, force: true });
});
