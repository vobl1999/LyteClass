#!/usr/bin/env node
/*
 * LyteClass+ 端到端测试（Electron + Playwright）
 *
 * 运行方式：
 *   Linux（无桌面环境）：xvfb-run -a -s "-screen 0 1600x1000x24" npm run test:e2e
 *   Windows / macOS：    npm run test:e2e
 *
 * 说明：
 *  - 使用临时数据目录（--data-dir）与临时监控目录，不会读写真实用户数据。
 *  - 使用 Chromium 虚拟摄像头（test/fixtures/capture-1.y4m，为合成演示画面，不含真实人物）。
 *  - 测试结束自动清理临时目录。
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert/strict');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const PASSWORD = 'Class1234';
const NEW_PASSWORD = 'NewPass5678';
const Y4M = path.join(__dirname, 'fixtures', 'capture-1.y4m');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lyteclass-e2e-'));
const DATA_DIR = path.join(tmpRoot, 'data');
const WATCH_DIR = path.join(tmpRoot, 'watch');
const EXPORT_DIR = path.join(tmpRoot, 'export');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(WATCH_DIR, { recursive: true });
fs.mkdirSync(EXPORT_DIR, { recursive: true });

// 沙箱/CI 环境中会有 sleep、xauth 等后台进程反复启动，Linux 进程轮询会将其视为“打开应用”。
// 预置忽略列表，避免与测试数据相互干扰（不影响任何断言路径）。
fs.writeFileSync(path.join(DATA_DIR, 'settings.json'), JSON.stringify({
  storage: { ignoreApps: ['sleep', 'sh', 'bash', 'dash', 'xauth', 'xdpyinfo', 'xprop', 'xwininfo', 'timeout'] }
}));

let passed = 0;
const startedAt = Date.now();

async function step(name, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    passed += 1;
    console.log(`  ✓ ${name}${info ? ` — ${info}` : ''} (${Date.now() - t0}ms)`);
  } catch (err) {
    console.error(`  ✗ ${name} (${Date.now() - t0}ms)`);
    throw err;
  }
}

function section(title) {
  console.log(`\n■ ${title}`);
}

async function main() {
  if (process.platform === 'linux' && !process.env.DISPLAY) {
    console.error('未检测到 DISPLAY。请使用：xvfb-run -a -s "-screen 0 1600x1000x24" npm run test:e2e');
    process.exit(2);
  }
  if (!fs.existsSync(Y4M)) {
    console.error(`缺少虚拟摄像头素材：${Y4M}\n可用 ffmpeg 生成：ffmpeg -loop 1 -i test/fixtures/capture-1.jpg -t 0.6 -r 5 -pix_fmt yuv420p -s 1280x720 test/fixtures/capture-1.y4m`);
    process.exit(2);
  }

  const args = [
    ROOT,
    `--data-dir=${DATA_DIR}`,
    '--lang=zh-CN',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${Y4M}`
  ];
  if (process.platform === 'linux') args.splice(1, 0, '--no-sandbox');

  console.log('LyteClass+ E2E 启动中...');
  const app = await electron.launch({
    executablePath: require('electron'),
    args,
    cwd: ROOT,
    env: { ...process.env, LYTECLASS_TEST: '1', ELECTRON_DISABLE_SECURITY_WARNINGS: '1' }
  });

  app.process().stdout.on('data', (d) => { if (process.env.CG_E2E_VERBOSE) String(d).split('\n').filter(Boolean).forEach((l) => console.log(`[main ${Date.now()}] ${l}`)); });
  app.process().stderr.on('data', (d) => { const t = String(d); if (process.env.CG_E2E_VERBOSE && !/atom_cache|dbus|viz|gpu|Fontconfig/.test(t)) process.stderr.write('[main:err] ' + t); });
  const pageErrors = [];
  let page = await app.firstWindow();
  const hookPage = (p) => {
    p.on('pageerror', (e) => pageErrors.push(e.message));
  };
  hookPage(page);
  await page.waitForLoadState('domcontentloaded');

  const api = (fn, arg) => page.evaluate(fn, arg);
  const getState = () => page.evaluate(() => window.lyteclass.getState());
  const listRecords = (query) => page.evaluate((q) => window.lyteclass.listRecords(q), query);
  const waitToast = (text, timeout = 6000) => page.waitForFunction(
    (t) => { const r = document.querySelector('#toast-root'); return !!r && r.textContent.includes(t); },
    text, { timeout }
  );
  const waitState = async (predicate, { timeout = 10000, label = 'state' } = {}) => {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
      last = await getState();
      if (predicate(last)) return last;
      await sleep(150);
    }
    throw new Error(`等待状态超时：${label}（当前 statusCode=${last && last.status && last.status.statusCode}）`);
  };
  const waitFor = async (fn, { timeout = 10000, interval = 150, label = 'condition' } = {}) => {
    const deadline = Date.now() + timeout;
    let lastErr;
    while (Date.now() < deadline) {
      try {
        const v = await fn();
        if (v) return v;
      } catch (err) { lastErr = err; }
      await sleep(interval);
    }
    throw new Error(`等待超时：${label}${lastErr ? `（${lastErr.message}）` : ''}`);
  };
  const nav = async (route) => {
    await page.click(`#sidebar [data-route="${route}"]`);
    await sleep(350);
  };
  const findOverlay = () => app.windows().find((w) => w.url().includes('overlay.html')) || null;
  const submitAuth = async (password) => {
    await page.waitForSelector('#auth-form', { timeout: 5000 });
    await page.fill('#auth-password', password);
    await page.click('#auth-submit');
  };

  try {
    // ------------------------------------------------------------------
    section('1. 首次启动与初始化设置');
    await page.waitForSelector('#setup-form', { timeout: 20000 });
    await step('首次启动弹出初始化设置弹窗（含隐私合规确认）', async () => {
      const text = await page.textContent('#setup-form');
      assert.match(text, /肖像权使用同意/);
      assert.match(text, /不会记录鼠标移动与键盘输入/);
      const st = await getState();
      assert.equal(st.status.setupComplete, false);
      return '已展示合规说明与密码设置';
    });

    await step('未勾选同意书时拒绝初始化', async () => {
      await page.fill('#setup-password', PASSWORD);
      await page.fill('#setup-confirm', PASSWORD);
      await page.click('#setup-submit');
      await page.waitForSelector('#setup-error:not(.hidden)', { timeout: 3000 });
      assert.match(await page.textContent('#setup-error'), /请先勾选确认/);
    });

    await step('弱密码与两次密码不一致均被拒绝', async () => {
      await page.check('#setup-consent');
      await page.fill('#setup-password', '12345678');
      await page.fill('#setup-confirm', '12345678');
      await page.click('#setup-submit');
      await page.waitForFunction(() => /同时包含字母和数字/.test(document.querySelector('#setup-error')?.textContent || ''), null, { timeout: 3000 });
      await page.fill('#setup-password', PASSWORD);
      await page.fill('#setup-confirm', PASSWORD + 'x');
      await page.click('#setup-submit');
      await page.waitForFunction(() => /不一致/.test(document.querySelector('#setup-error')?.textContent || ''), null, { timeout: 3000 });
    });

    await step('完成初始化并进入主控制台', async () => {
      await page.fill('#setup-confirm', PASSWORD);
      await page.click('#setup-submit');
      await page.waitForSelector('#setup-form', { state: 'detached', timeout: 15000 });
      const st = await getState();
      assert.equal(st.status.setupComplete, true);
      assert.ok(['running', 'inactive'].includes(st.status.statusCode), `意外状态：${st.status.statusCode}`);
      assert.equal(st.settings.admin.hasPassword, true);
      assert.equal(st.settings.admin.passwordHash, undefined, '管理员密码哈希不应下发到渲染进程');
      assert.equal(st.settings.classInfo.totalStudents, 48);
      assert.equal(st.settings.classInfo.consentSigned, 48);
      const hash = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'settings.json'), 'utf8')).admin.passwordHash;
      assert.match(hash, /^scrypt\$16384\$8\$1\$/, '密码需以 scrypt 加盐哈希保存');
      assert.ok(!hash.includes(PASSWORD), '磁盘上不得出现明文密码');
      await page.waitForSelector('#view h1', { timeout: 5000 });
      assert.match(await page.textContent('#view h1'), /监控主控制台/);
      return `状态：${st.status.statusCode}`;
    });

    // ------------------------------------------------------------------
    section('2. 监控时段与规则');
    await nav('schedule');
    await page.waitForSelector('#master-schedule-toggle', { timeout: 6000 });

    await step('默认策略包含午间与晚自习两个时段，且键鼠输入已排除', async () => {
      const info = await page.evaluate(() => ({
        windows: document.querySelectorAll('[data-window-enabled]').length,
        master: document.querySelector('#master-schedule-toggle').checked,
        text: document.querySelector('#view').innerText
      }));
      assert.equal(info.windows, 2);
      assert.equal(info.master, true);
      assert.match(info.text, /已自动排除：鼠标移动、键盘普通敲击/);
      assert.match(info.text, /48\/48 已签署|48\/48 人已核对签署/);
    });

    await step('空提醒文案被前端校验拦截', async () => {
      const original = await page.inputValue('#schedule-alert-title');
      await page.fill('#schedule-alert-title', '   ');
      await page.click('[data-action="schedule-save"]');
      await waitToast('顶部提醒文案不能为空');
      await page.fill('#schedule-alert-title', original);
      await sleep(150);
      return `原文案：${original}`;
    });

    await step('关闭定时时段并保存 → 进入全时段监控', async () => {
      await page.evaluate(() => {
        const t = document.querySelector('#master-schedule-toggle');
        t.checked = false;
        t.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(200);
      assert.match(await page.textContent('#schedule-save-state'), /待保存|已修改/);
      await page.click('[data-action="schedule-save"]');
      await waitToast('监控时段与规则设置已保存');
      const st = await waitState((s) => s.settings.schedule.enabled === false && s.status.statusCode === 'running', { label: '全时段监控运行中' });
      assert.match(st.status.periodText, /全时段监控/);
      assert.equal(await page.evaluate(() => document.querySelector('#master-schedule-toggle').checked), false);
      return st.status.periodText;
    });

    // ------------------------------------------------------------------
    section('3. 设置页：摄像头自检与附加监控目录');
    await app.evaluate(({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
    }, WATCH_DIR);
    await nav('settings');
    await page.waitForSelector('#camera-test-status', { timeout: 6000 });

    await step('测试摄像头：虚拟摄像头可用', async () => {
      await page.click('[data-action="settings-test-camera"]');
      await page.waitForFunction(() => /摄像头可用/.test(document.querySelector('#camera-test-status')?.textContent || ''), null, { timeout: 20000 });
      const st = await getState();
      assert.equal(st.status.camera.lastTest.ok, true);
      return `设备：${path.basename(st.status.camera.lastTest.label || '')}`;
    });

    await step('添加附加监控目录并保存生效', async () => {
      await page.click('[data-action="settings-add-dir"]');
      await page.waitForFunction((dir) => (document.querySelector('#settings-watch-paths')?.textContent || '').includes(dir.split(/[\\/]/).pop()), WATCH_DIR, { timeout: 6000 });
      await page.click('[data-action="settings-save"]');
      await waitToast('设置已保存并生效');
      const st = await waitState((s) => s.settings.storage.extraWatchPaths.includes(WATCH_DIR) && s.status.engine.roots.includes(WATCH_DIR), { label: '附加目录已加入监控' });
      await sleep(5200); // 等待 chokidar 完成附加目录初始扫描，并避开选择目录对话框触发的 5 秒抑制窗口
      return `监控根目录 ${st.status.engine.roots.length} 个`;
    });

    // ------------------------------------------------------------------
    section('4. 行为检测 → 顶部提醒 → 摄像头抓拍');
    await nav('dashboard');
    await page.waitForSelector('[data-action="open-disable"]', { timeout: 5000 });

    const file1 = 'e2e-数学作业.docx';
    let overlay = null;
    await step('创建文件触发提醒：顶部浮层显示“你的行为已被记录”', async () => {
      fs.writeFileSync(path.join(WATCH_DIR, file1), 'e2e');
      overlay = await waitFor(() => findOverlay(), { timeout: 8000, label: '顶部提醒窗口' });
      hookPage(overlay);
      await overlay.waitForFunction(() => {
        const t = document.querySelector('#overlay-title')?.textContent.trim();
        const sub = document.querySelector('#overlay-subtitle')?.textContent || '';
        return t === '你的行为已被记录' && sub.startsWith('检测到受控操作：');
      }, null, { timeout: 8000 });
      const info = await overlay.evaluate(() => ({
        title: document.querySelector('#overlay-title').textContent.trim(),
        subtitle: document.querySelector('#overlay-subtitle').textContent,
        terminal: document.querySelector('#overlay-terminal').textContent,
        time: document.querySelector('#overlay-time').textContent,
        state: document.querySelector('#state-text').textContent
      }));
      assert.match(info.subtitle, /创建了文件/);
      assert.match(info.subtitle, /系统已自动调用摄像头留存记录/);
      assert.match(info.terminal, /终端 /);
      assert.match(info.time, /·\s*\d{2}:\d{2}:\d{2}/);
      assert.ok(['正在抓拍', '已留证'].includes(info.state), `浮层状态异常：${info.state}`);
      const visible = await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('overlay.html'));
        return !!w && w.isVisible() && w.isAlwaysOnTop();
      });
      assert.equal(visible, true, '浮层窗口应以置顶方式显示');
      return `${info.terminal} ${info.time}`;
    });

    await step('浮层显示抓拍完成，记录已加密落盘', async () => {
      await overlay.waitForFunction(() => document.querySelector('#state-text')?.textContent.trim() === '已留证', null, { timeout: 20000 });
      const res = await waitFor(async () => {
        const r = await listRecords({ date: 'today', type: 'all', keyword: file1, page: 1, pageSize: 10 });
        return r.ok && r.items[0] && r.items[0].captured ? r : null;
      }, { timeout: 15000, label: '首条记录完成抓拍' });
      const evt = res.items[0];
      assert.equal(evt.type, 'file_create');
      assert.equal(evt.typeLabel, '创建文件');
      assert.equal(evt.title, `创建了 ${file1}`);
      assert.equal(evt.terminal.length > 0, true);
      assert.equal(evt.notified, true);
      assert.equal(evt.width, 1280);
      assert.equal(evt.height, 720);
      assert.match(evt.photoFile, /^\d{4}-\d{2}-\d{2}\/\d{8}-\d{6}_file_create_[0-9a-f]{6}\.cgp$/);
      assert.match(evt.photoHash, /^[0-9a-f]{64}$/);
      const abs = path.join(DATA_DIR, 'captures', evt.photoFile);
      const head = fs.readFileSync(abs).subarray(0, 3).toString('latin1');
      assert.equal(head, 'CG1', '抓拍文件应为 LyteClass+ 加密容器（CG1）');
      assert.ok(!fs.readFileSync(abs).includes(Buffer.from([0xff, 0xd8, 0xff])), '磁盘上的抓拍文件不应为明文 JPEG');
      return `${evt.id} · ${evt.photoBytes} 字节`;
    });

    await step('读取解密后的高清抓拍图（1280×720 JPEG）', async () => {
      const res = await listRecords({ date: 'today', type: 'all', keyword: file1, page: 1, pageSize: 10 });
      const evt = res.items[0];
      const photo = await page.evaluate((id) => window.lyteclass.getPhoto(id, 'full'), evt.id);
      assert.equal(photo.ok, true);
      assert.match(photo.dataUrl, /^data:image\/jpeg;base64,/);
      const buf = Buffer.from(photo.dataUrl.split(',')[1], 'base64');
      assert.ok(buf.length > 8000, `解密后的照片过小：${buf.length}`);
      assert.equal(buf[0], 0xff);
      assert.equal(buf[1], 0xd8);
      const thumb = await page.evaluate((id) => window.lyteclass.getPhoto(id, 'thumb'), evt.id);
      assert.equal(thumb.ok, true);
      assert.ok(thumb.dataUrl.length < photo.dataUrl.length);
      return `${buf.length} 字节`;
    });

    await step('创建文件夹、批量创建文件：持续触发提醒与抓拍', async () => {
      fs.mkdirSync(path.join(WATCH_DIR, 'e2e-新建文件夹'), { recursive: true });
      await sleep(1500);
      for (let i = 2; i <= 5; i += 1) {
        fs.writeFileSync(path.join(WATCH_DIR, `e2e-文件-${i}.txt`), `e2e ${i}`);
        await sleep(1500);
      }
      const res = await waitFor(async () => {
        const r = await listRecords({ date: 'today', type: 'file', page: 1, pageSize: 20 });
        return r.ok && r.total >= 6 && r.items.every((e) => e.captured) ? r : null;
      }, { timeout: 30000, label: '6 条文件类记录均完成抓拍' });
      const folder = res.items.find((e) => e.type === 'folder_create');
      assert.ok(folder, '应包含创建文件夹记录');
      assert.equal(folder.title, '创建了文件夹 e2e-新建文件夹');
      assert.equal(res.total, 6);
      const st = await getState();
      assert.equal(st.status.today.captures >= 6, true);
      return `今日提醒 ${st.status.today.reminders} 次 / 抓拍 ${st.status.today.captures} 张`;
    });

    await step('手动抓拍：不弹提醒，直接记录', async () => {
      await page.click('[data-action="manual-capture"]');
      const res = await waitFor(async () => {
        const r = await listRecords({ date: 'today', type: 'manual', page: 1, pageSize: 5 });
        return r.ok && r.items.length >= 1 && r.items[0].captured ? r : null;
      }, { timeout: 15000, label: '手动抓拍记录' });
      const evt = res.items[0];
      assert.equal(evt.type, 'manual');
      assert.equal(evt.notified, false);
      assert.equal(evt.typeLabel, '手动抓拍');
      return evt.title;
    });

    // ------------------------------------------------------------------
    section('5. 抓拍记录与日志列表');
    await nav('records');
    await page.waitForSelector('#records-list article, #records-list .border', { timeout: 8000 });
    await sleep(600);

    await step('今日记录列表：每页 4 条 + 分页统计', async () => {
      await page.selectOption('#records-date', 'today');
      await page.click('#records-type-group [data-type="all"]');
      await sleep(700);
      const info = await page.evaluate(() => ({
        cards: document.querySelectorAll('#records-list article').length,
        pag: document.querySelector('#records-pagination').innerText,
        today: document.querySelector('#records-today-count').textContent
      }));
      assert.equal(info.cards, 4);
      assert.match(info.pag, /显示第 1 至 4 条，共 \d+ 条抓拍记录/);
      const st = await getState();
      assert.equal(info.today, String(st.status.today.reminders));
      return info.pag.split('\n')[0];
    });

    await step('翻页到第 2 页', async () => {
      await page.click('#records-pagination [data-action="records-page"][data-page="2"]');
      await sleep(700);
      const info = await page.evaluate(() => ({
        cards: document.querySelectorAll('#records-list article').length,
        pag: document.querySelector('#records-pagination').innerText
      }));
      assert.ok(info.cards >= 1 && info.cards <= 4);
      assert.match(info.pag, /显示第 5 至 \d+ 条/);
      return info.pag.split('\n')[0];
    });

    await step('类型筛选：创建文件', async () => {
      await page.click('#records-type-group [data-type="file"]');
      await sleep(700);
      const info = await page.evaluate(() => ({
        cards: document.querySelectorAll('#records-list article').length,
        pag: document.querySelector('#records-pagination').innerText,
        text: document.querySelector('#records-list').innerText
      }));
      assert.match(info.pag, /共 6 条抓拍记录/);
      assert.equal(info.cards, 4);
      assert.match(info.text, /创建文件|创建文件夹/);
      assert.ok(!/打开应用/.test(info.text));
      await page.click('#records-pagination [data-action="records-page"][data-page="2"]');
      await sleep(700);
      const page2 = await page.evaluate(() => document.querySelectorAll('#records-list article').length);
      assert.equal(page2, 2);
    });

    await step('关键词搜索', async () => {
      await page.click('#records-type-group [data-type="all"]');
      await page.fill('#records-search', '数学作业');
      await sleep(900); // 输入防抖
      const info = await page.evaluate(() => ({
        cards: document.querySelectorAll('#records-list article').length,
        text: document.querySelector('#records-list').innerText
      }));
      assert.equal(info.cards, 1);
      assert.match(info.text, new RegExp(file1));
      await page.fill('#records-search', '不存在的关键词xyz');
      await sleep(900);
      assert.match(await page.textContent('#records-list'), /当前筛选条件下没有记录/);
      await page.fill('#records-search', '');
      await sleep(900);
    });

    await step('日期筛选：昨天为空状态', async () => {
      await page.selectOption('#records-date', 'yesterday');
      await sleep(900);
      const text = await page.textContent('#records-list');
      assert.match(text, /昨日暂未检测到异常操作|当前筛选条件下没有记录/);
      assert.match(text, /查看历史归档记录/);
      assert.match(text, /调整监控时段与规则/);
      await page.selectOption('#records-date', 'today');
      await sleep(900);
      assert.equal(await page.locator('#records-list article').count(), 4);
    });

    // ------------------------------------------------------------------
    section('6. 高清大图与删除记录');
    await step('查看高清大图（解密显示 + 哈希校验信息）', async () => {
      await page.click('#records-list [data-action="record-view"]');
      await page.waitForSelector('#photo-img:not(.hidden)', { timeout: 10000 });
      const info = await page.evaluate(() => {
        const img = document.querySelector('#photo-img');
        return { w: img.naturalWidth, h: img.naturalHeight, text: document.querySelector('#modal-root').innerText };
      });
      assert.equal(info.w, 1280);
      assert.equal(info.h, 720);
      assert.match(info.text, /抓拍详情/);
      assert.match(info.text, /SHA-256/);
      assert.match(info.text, /关闭预览/);
      await page.keyboard.press('Escape');
      await sleep(300);
      return `${info.w}×${info.h}`;
    });

    await step('删除记录：错误密码提示剩余次数，正确密码删除记录与照片', async () => {
      const before = await listRecords({ date: 'today', type: 'all', page: 1, pageSize: 50 });
      const target = before.items[before.items.length - 1];
      const abs = path.join(DATA_DIR, 'captures', target.photoFile);
      assert.equal(fs.existsSync(abs), true);
      await page.click('#records-pagination [data-action="records-page"][data-page="2"]');
      await sleep(600);
      const card = page.locator(`#records-list article`).filter({ hasText: target.target || target.title }).first();
      await card.locator('[data-action="record-delete"]').click();
      await submitAuth('WrongPass99');
      await page.waitForFunction(() => /还可尝试 4 次/.test(document.querySelector('#auth-error')?.textContent || ''), null, { timeout: 4000 });
      assert.match(await page.textContent('#modal-root'), /删除抓拍记录 - 管理员验证/);
      await page.fill('#auth-password', PASSWORD);
      await page.click('#auth-submit');
      await page.waitForSelector('#auth-form', { state: 'detached', timeout: 8000 });
      await waitToast('记录已删除');
      await sleep(700);
      const after = await listRecords({ date: 'today', type: 'all', page: 1, pageSize: 50 });
      assert.equal(after.total, before.total - 1);
      assert.equal(after.items.some((e) => e.id === target.id), false);
      assert.equal(fs.existsSync(abs), false, '删除记录后应同时删除加密照片文件');
      return `剩余 ${after.total} 条`;
    });

    section('7. 临时关闭监控（管理员验证）');
    await nav('dashboard');
    await step('错误密码：提示剩余尝试次数', async () => {
      await page.click('[data-action="open-disable"]');
      await page.waitForSelector('#auth-form', { timeout: 5000 });
      const modalText = await page.textContent('#modal-root');
      assert.match(modalText, /临时关闭监控 - 管理员验证/);
      assert.match(modalText, /15分钟/);
      assert.match(modalText, /直到下次开机/);
      await submitAuth('WrongPass99');
      await page.waitForFunction(() => /管理员密码不正确，请核对后重试（当前还可尝试 4 次）/.test(document.querySelector('#auth-error')?.textContent || ''), null, { timeout: 4000 });
      const st = await getState();
      assert.equal(st.status.tempDisabled, false);
    });

    await step('正确密码：监控临时关闭，浮层与检测停止', async () => {
      await page.fill('#auth-password', PASSWORD);
      await page.selectOption('#auth-duration', '15m');
      await page.click('#auth-submit');
      await page.waitForSelector('#auth-form', { state: 'detached', timeout: 8000 });
      await waitToast('监控已临时关闭');
      const st = await waitState((s) => s.status.tempDisabled === true && s.status.statusCode === 'paused', { label: '监控已临时关闭' });
      assert.match(st.status.statusText, /临时关闭中 · 剩余 \d{2}:\d{2}/);
      assert.equal(st.status.monitoringActive, false);
      assert.equal(await page.locator('[data-action="resume-monitor"]').count(), 1);
      assert.match(await page.textContent('#view'), /暂停期间不会记录文件\/应用操作/);
      const overlayVisible = await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('overlay.html'));
        return !!w && w.isVisible();
      });
      assert.equal(overlayVisible, false, '关闭监控后顶部浮层应隐藏');
      return st.status.statusText;
    });

    await step('暂停期间创建文件不触发提醒与抓拍', async () => {
      const before = await listRecords({ date: 'today', type: 'all', page: 1, pageSize: 100 });
      fs.writeFileSync(path.join(WATCH_DIR, 'e2e-暂停期间.txt'), 'paused');
      await sleep(2800);
      const after = await listRecords({ date: 'today', type: 'all', page: 1, pageSize: 100 });
      assert.equal(after.total, before.total, '暂停期间不应产生新记录');
      assert.equal(after.items.some((e) => /暂停期间/.test(e.title)), false);
    });

    await step('恢复监控后重新检测', async () => {
      await page.click('[data-action="resume-monitor"]');
      await waitToast('监控已恢复运行');
      await waitState((s) => s.status.statusCode === 'running', { label: '监控恢复运行' });
      await sleep(1600); // 等待恢复后重建的文件监听器就绪
      fs.writeFileSync(path.join(WATCH_DIR, 'e2e-恢复后.txt'), 'resumed');
      const res = await waitFor(async () => {
        const r = await listRecords({ date: 'today', type: 'all', keyword: '恢复后', page: 1, pageSize: 5 });
        return r.ok && r.items[0] && r.items[0].captured ? r : null;
      }, { timeout: 15000, label: '恢复后检测到新文件' });
      assert.equal(res.items[0].type, 'file_create');
    });

    // ------------------------------------------------------------------
    section('8. 紧急锁屏');
    await step('验证管理员密码后进入锁屏，错误密码无法解锁，正确密码解除', async () => {
      await page.click('#lock-screen-btn');
      await page.waitForSelector('#auth-form', { timeout: 5000 });
      assert.match(await page.textContent('#modal-root'), /紧急锁屏 - 管理员验证/);
      await submitAuth(PASSWORD);
      await page.waitForSelector('#lock-form', { timeout: 6000 });
      assert.match(await page.textContent('#lock-root'), /屏幕已锁定/);
      await page.fill('#lock-password', 'WrongPass99');
      await page.click('#lock-submit');
      await page.waitForFunction(() => /管理员密码不正确/.test(document.querySelector('#lock-error')?.textContent || ''), null, { timeout: 4000 });
      await page.fill('#lock-password', PASSWORD);
      await page.click('#lock-submit');
      await page.waitForFunction(() => document.querySelector('#lock-root')?.classList.contains('hidden'), null, { timeout: 6000 });
      await sleep(400);
    });

    // ------------------------------------------------------------------
    section('9. 修改管理员密码');
    await nav('settings');
    await step('修改密码：校验当前密码并更新', async () => {
      await page.click('[data-action="settings-change-password"]');
      await page.waitForSelector('#cp-form', { timeout: 5000 });
      await page.fill('#cp-current', 'WrongPass99');
      await page.fill('#cp-new', NEW_PASSWORD);
      await page.fill('#cp-confirm', NEW_PASSWORD);
      await page.click('#cp-submit');
      await page.waitForFunction(() => /管理员密码不正确/.test(document.querySelector('#cp-error')?.textContent || ''), null, { timeout: 4000 });
      await page.fill('#cp-current', PASSWORD);
      await page.fill('#cp-new', NEW_PASSWORD);
      await page.fill('#cp-confirm', NEW_PASSWORD);
      await page.click('#cp-submit');
      await page.waitForSelector('#cp-form', { state: 'detached', timeout: 8000 });
      await waitToast('管理员密码已更新');
    });

    await step('旧密码失效、新密码生效', async () => {
      const oldRes = await page.evaluate((pw) => window.lyteclass.disable({ password: pw, duration: '15m' }), PASSWORD);
      assert.equal(oldRes.ok, false);
      const newRes = await page.evaluate((pw) => window.lyteclass.disable({ password: pw, duration: '15m' }), NEW_PASSWORD);
      assert.equal(newRes.ok, true);
      assert.equal(newRes.state.status.tempDisabled, true);
      const resumed = await page.evaluate(() => window.lyteclass.resume());
      assert.equal(resumed.ok, true);
      await waitState((s) => s.status.statusCode === 'running', { label: '恢复运行' });
    });

    // ------------------------------------------------------------------
    section('10. 通知面板、全局搜索与使用说明');
    await step('通知面板展示最近动态', async () => {
      await page.click('#bell-btn');
      await page.waitForFunction(() => /最近动态/.test(document.querySelector('#notif-popover')?.innerText || '') && !/正在读取/.test(document.querySelector('#notif-popover')?.innerText || ''), null, { timeout: 6000 });
      const text = await page.textContent('#notif-popover');
      assert.match(text, /查看全部/);
      assert.match(text, /创建了|创建了文件夹/);
      await page.keyboard.press('Escape');
      await sleep(250);
    });

    await step('全局搜索跳转到抓拍记录', async () => {
      await page.fill('#global-search', '文件-5');
      await page.press('#global-search', 'Enter');
      await page.waitForFunction(() => location.hash.startsWith('#/records'), null, { timeout: 5000 });
      await sleep(900);
      const info = await page.evaluate(() => ({
        value: document.querySelector('#records-search')?.value,
        cards: document.querySelectorAll('#records-list article').length,
        text: document.querySelector('#records-list')?.innerText || ''
      }));
      assert.equal(info.value, '文件-5');
      assert.ok(info.cards >= 1);
      assert.match(info.text, /e2e-文件-5\.txt/);
      await page.fill('#records-search', '');
      await sleep(800);
    });

    await step('使用说明与隐私合规弹窗', async () => {
      await page.click('#help-btn');
      await page.waitForSelector('#modal-root [role="dialog"]', { timeout: 5000 });
      const text = await page.textContent('#modal-root');
      assert.match(text, /使用说明与隐私合规/);
      assert.match(text, /明确排除/);
      assert.match(text, /不安装键盘钩子/);
      assert.match(text, /AES-256-GCM/);
      assert.match(text, /scrypt/);
      await page.keyboard.press('Escape');
      await sleep(250);
    });

    // ------------------------------------------------------------------
    section('11. 导出日志报告');
    await step('导出日志报告：HTML / CSV / 照片副本 / 审计日志 / 清单', async () => {
      await app.evaluate(({ dialog }, dir) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
      }, EXPORT_DIR);
      await nav('records');
      await page.waitForSelector('#records-export', { timeout: 8000 });
      await page.selectOption('#records-date', 'today');
      await page.click('#records-type-group [data-type="all"]');
      await sleep(900);
      const before = await listRecords({ date: 'today', type: 'all', page: 1, pageSize: 50 });
      await page.click('#records-export');
      await page.waitForSelector('#modal-root [role="dialog"]', { timeout: 20000 });
      await page.waitForFunction(() => /日志报告已导出/.test(document.querySelector('#modal-root')?.innerText || ''), null, { timeout: 15000 });
      const modalText = await page.textContent('#modal-root');
      assert.match(modalText, /report\.html/);
      assert.match(modalText, /records\.csv/);
      const dirs = fs.readdirSync(EXPORT_DIR).filter((n) => n.startsWith('LyteClass+-报告-'));
      assert.equal(dirs.length, 1);
      const outDir = path.join(EXPORT_DIR, dirs[0]);
      for (const f of ['report.html', 'records.csv', 'manifest.json']) {
        assert.equal(fs.existsSync(path.join(outDir, f)), true, `缺少 ${f}`);
      }
      const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
      assert.equal(manifest.count, before.total);
      const csv = fs.readFileSync(path.join(outDir, 'records.csv'));
      assert.equal(csv[0], 0xef); assert.equal(csv[1], 0xbb); assert.equal(csv[2], 0xbf, 'CSV 应带 UTF-8 BOM');
      const csvLines = csv.toString('utf8').trim().split(/\r?\n/);
      assert.equal(csvLines.length, before.total + 1);
      const photos = fs.readdirSync(path.join(outDir, 'captures'));
      assert.ok(photos.length >= before.items.filter((e) => e.captured).length);
      const firstJpg = fs.readFileSync(path.join(outDir, 'captures', photos[0]));
      assert.equal(firstJpg[0], 0xff); assert.equal(firstJpg[1], 0xd8, '导出的照片应为解密后的 JPEG');
      assert.ok(fs.readdirSync(path.join(outDir, 'audit')).some((n) => /^audit-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n)));
      const html = fs.readFileSync(path.join(outDir, 'report.html'), 'utf8');
      assert.match(html, /LyteClass\+ 抓拍记录与日志报告/);
      assert.match(html, /e2e-文件-5\.txt/);
      assert.match(html, /管理员手动抓拍/);
      await page.keyboard.press('Escape');
      await sleep(300);
      return `${dirs[0]}（${before.total} 条）`;
    });

    // ------------------------------------------------------------------
    section('12. 审计日志与退出');
    await step('审计日志完整记录关键操作', async () => {
      const file = fs.readdirSync(path.join(DATA_DIR, 'logs')).find((n) => /^audit-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n));
      assert.ok(file, '应存在审计日志文件');
      const actions = new Set(fs.readFileSync(path.join(DATA_DIR, 'logs', file), 'utf8').trim().split('\n').map((l) => JSON.parse(l).action));
      for (const a of ['setup_complete', 'settings_saved', 'event_detected', 'notification_shown', 'capture_saved', 'manual_capture', 'temp_disable', 'monitor_resumed', 'auth_failed', 'record_deleted', 'export_created', 'password_changed', 'emergency_lock', 'local_lock_unlocked', 'consent_confirmed']) {
        assert.equal(actions.has(a), true, `审计日志缺少动作：${a}`);
      }
      return `${actions.size} 类动作`;
    });

    await step('退出程序需管理员验证（托盘菜单触发）', async () => {
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('index.html'));
        if (w) { w.show(); w.focus(); w.webContents.send('ui:openQuitModal'); }
      });
      await page.waitForSelector('#auth-form', { timeout: 6000 });
      assert.match(await page.textContent('#modal-root'), /退出监控终端 - 管理员验证/);
      await page.fill('#auth-password', NEW_PASSWORD);
      const closed = new Promise((resolve) => app.once('close', resolve));
      await page.click('#auth-submit');
      await Promise.race([closed, sleep(10000).then(() => { throw new Error('应用未在 10 秒内退出'); })]);
    });

    assert.deepEqual(pageErrors, [], `渲染进程出现脚本错误：\n${pageErrors.join('\n')}`);

    console.log(`\n全部通过：${passed} 项检查，用时 ${((Date.now() - startedAt) / 1000).toFixed(1)} 秒`);
  } finally {
    try { await app.close(); } catch { /* already closed */ }
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((err) => {
  console.error('\nE2E 失败：', err && err.stack ? err.stack : err);
  process.exit(1);
});
