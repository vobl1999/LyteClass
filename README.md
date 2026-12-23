<div align="center">

# LyteClass+

**A local-only classroom PC activity logger & reminder for Windows**  
面向课堂计算机教室的本地行为记录与提醒工具（Windows x64）

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-38-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6)

[**English**](#english-documentation) · [中文](#中文文档)

</div>

---

## English Documentation

LyteClass+ is a **local-only behavior logging and reminder tool** for classroom computer labs (evening self-study, lunch-break labs, etc.) where students and guardians have already given informed consent for the use of portrait/camera capture. During the configured monitoring windows it detects substantive actions on the PC — creating or modifying files, opening files or applications, plugging in removable drives — and, when triggered, shows a brief top-of-screen reminder, takes one camera snapshot and one main-display screenshot, and stores them encrypted on the machine for later review by the administrator. **It does not record keystrokes, mouse movement, screen recordings or audio, and it never connects to the network.**

- **Stack**: Electron 38 (Windows x64, portable or installer), vanilla HTML/CSS/JS renderer, pre-compiled Tailwind CSS; Inter and Material Symbols fonts and all icons are bundled locally — **no CDN, no network requests**.
- **Built for compliance**: explicit consent checkbox at first launch, visible status at all times, 2-second reminder before every capture, AES-256-GCM encrypted photos/screenshots, full audit trail, configurable retention.
- **Everything stays on this computer**: `%APPDATA%\LyteClass+` — nothing is uploaded anywhere.

### Features (v1.2.0)

- **Scheduled monitoring windows** — default lunch break 12:30–13:50 and evening self-study 19:00–21:30 (Mon–Fri; evening also Sunday); fully editable, cross-midnight ranges supported, up to 12 windows, or switch to all-day monitoring.
- **Human-intent detection** — alerts only when someone is actually using the PC (keyboard/mouse activity within the last 8 seconds, read from system idle time only). Background writes by auto-updaters, cloud sync and chat apps do not trigger alerts.
- **Reminder first, then capture** — a top-most overlay (`你的行为已被记录`, customizable, fixed 2 s, no images in it) appears first; the camera snapshot and main-display screenshot are taken in the background at the same moment.
- **Camera + screen capture, encrypted** — a 1280×720 JPEG photo (`.cgp`) and a main-display screenshot up to 1600 px (`.screen.cgp`), both AES-256-GCM encrypted; the key is protected by Windows DPAPI through Electron `safeStorage`.
- **Records page** — thumbnails, filters, search, pagination, detail viewer with a camera / screenshot switch, single delete and multi-select batch delete (admin password required).
- **Lock the control page** — one click on “锁定控制页面” locks the console; it stays locked across restarts and needs the admin password to unlock; monitoring keeps running.
- **Tray control** — colour-coded status icon (blue = running, amber = paused, grey = outside windows), manual capture, temporary pause (15 min / 30 min / 1 h / until next boot; admin password), quit requires the admin password.
- **Export** — one click produces `report.html`, `records.csv` (UTF-8 BOM), decrypted photo/screenshot copies, audit log copies and a `manifest.json` with SHA-256 hashes.
- **Audit trail** — every key action is appended to `logs/audit-YYYY-MM-DD.jsonl` (start/quit, setup, settings change, notification shown, capture saved/failed, failed password attempts, pause/resume, lock/unlock, record deletion, export, password change…).
- **Retention** — default 30 days (1–3650 configurable); expired records, empty folders and old audit logs are cleaned automatically.
- **One-click record cleaner** — `LyteClass+-一键清除记录.exe` wipes all records and encrypted photos after admin password verification.

### Screenshots

| Main console | Reminder overlay (capturing) |
| --- | --- |
| ![Dashboard](screenshots/02-主控制台.png) | ![Overlay capturing](screenshots/03-顶部提醒浮层-正在抓拍.png) |

| Reminder overlay (evidence saved) | Records list |
| --- | --- |
| ![Overlay saved](screenshots/04-顶部提醒浮层-已留证.png) | ![Records](screenshots/05-抓拍记录列表.png) |

| Capture detail (full size) | Schedule & rules |
| --- | --- |
| ![Detail](screenshots/06-抓拍详情大图.png) | ![Schedule](screenshots/07-监控时段与规则.png) |

| Temporary pause · admin verification | Wrong-password hint (attempts left) |
| --- | --- |
| ![Admin verify](screenshots/08-临时关闭-管理员验证.png) | ![Wrong password](screenshots/09-密码错误提示.png) |

| Monitoring paused | Tray & overlay settings |
| --- | --- |
| ![Paused](screenshots/10-监控已临时关闭.png) | ![Settings](screenshots/11-托盘与浮层设置.png) |

| Empty state | Emergency lock screen |
| --- | --- |
| ![Empty state](screenshots/12-记录空状态.png) | ![Lock screen](screenshots/13-紧急锁屏.png) |

> The captured images in the screenshots are **synthetic demo frames** (`test/fixtures/capture-1.jpg`, watermarked “非真实抓拍”), produced by a virtual camera during automated tests — no real people appear in them.

### Download & Installation

- **Releases** — download `LyteClass+-<version>-安装包.exe` (installer, recommended: per-user install to `%LOCALAPPDATA%\Programs\LyteClass+`, no administrator rights needed, desktop/Start-menu shortcuts and uninstall entry created) or `LyteClass+-win32-x64-<version>.zip` (portable, extract and run).
- **Requirements** — Windows 10 / 11 x64. Process monitoring uses the built-in Windows PowerShell; nothing else to install.
- **Camera permission** — `Settings → Privacy & security → Camera → Let desktop apps access your camera` must be on. The app also has a built-in `Test camera` button that explains failures (permission denied / no camera / in use by another app).
- **First launch** — tick the consent confirmation (“I have verified consent from every student and guardian…”), set an admin password (8–64 characters, letters and digits), then click *Finish setup and start monitoring*.
- **Data location** — configuration and evidence are stored in `%APPDATA%\LyteClass+`; keep the program in a writable folder (not `C:\Program Files`) for the portable build.
- **Suggested first steps** — review the default windows, fill in class/room info and the number of signed consents, run *Test camera*, then use a standard (non-admin) student account on student PCs and keep the admin password with the teacher.

### What is recorded

| Type | Source | Example title |
| --- | --- | --- |
| File created / folder created / file modified | File-system watch on Desktop, Documents, Downloads, Public Desktop/Documents and extra folders | `创建了 数学作业.docx`, `创建了文件夹 班会资料`, `修改了 课件.pptx` |
| File opened / folder opened | ① file/folder arguments on a new process command line; ② new `.lnk` shortcuts in Windows `Recent` (also covers double-click in already-running Explorer/Office) | `打开了 物理实验报告.docx` |
| Application opened | New executable process found by process polling, mapped to friendly names (browser, Steam, League of Legends client, IM client, Microsoft Word…) | `打开了 英雄联盟客户端` |
| System operation | Removable drive inserted (new drive letter) | `接入了存储设备 E:` |
| Manual capture | Admin clicks *Capture now* | `管理员手动抓拍` (no overlay) |

### What is never recorded

- **No keyboard hooks** — key contents, mouse movement and clicks are never recorded.
- No screen recording, no audio; only one camera photo and one main-display screenshot per trigger, both AES-256-GCM encrypted.
- No network access of any kind; nothing is uploaded.
- Chat history, browser history and file contents are never read.
- Automatically ignored: the app's own data folder, temp files (`.tmp`, `.temp`, `.crdownload`, `.part`, `.cgp`…), Office lock files (`~$*`), `Thumbs.db`, `desktop.ini`, hidden files, `node_modules` / `.git` / cache folders, system processes and Chromium helpers, and directories such as `WeChat Files`, `Tencent Files`, `My Games`, plus `.log/.db/.sqlite` data files.
- Processes listed under “apps that never alert” (e.g. `notepad.exe`) do not raise app-launch alerts (file changes are still evaluated normally).
- Detection is briefly suppressed while the overlay is showing or a system dialog (export / choose folder) is open, so the administrator's own actions do not trigger records.

### Trigger rules & debounce

- **Human action only**: file/folder creation and app launches alert only if there was keyboard/mouse activity within the last 8 seconds (system idle time via `powerMonitor.getSystemIdleTime()`, no input content is collected). A *file modification* additionally requires the file to have been opened or created by the user within the last 60 minutes; the same file alerts at most once every 5 minutes; auto-start background processes are filtered out.
- Same file: at most one alert per 1.2 s for creation; global minimum gap 0.7 s.
- File writes use `awaitWriteFinish` (450 ms stability) to avoid repeated triggers while copying large files.
- The overlay stays for 2 seconds and can be dismissed early with the *Got it* button or `Esc`; it shows capture status, terminal name and window label only.

### Privacy & compliance by design

- **Consent confirmation** — first launch requires ticking the portrait-rights consent confirmation; the timestamp is written to `settings.json` and the audit log; the main console permanently shows “students with signed consent verified: X/Y”, in amber if not all are confirmed.
- **Visibility** — status bar, header badge, tray icon and tooltip always show the current state and window; while paused the remaining time and “no files/apps will be recorded and the camera will not be used while paused” are shown.
- **Reminder before capture** — every automatic capture is preceded by the overlay (text customizable, ≤30 characters); the camera and screenshot start in the background immediately when the overlay appears.
- **Data minimisation** — only one 1280×720 JPEG + one ≤1600 px screenshot + thumbnails, plus action title, target, full path, time and terminal name.
- **Local encryption** — AES-256-GCM for photos, screenshots and thumbnails (header `CG1`, random 12-byte IV, AAD binds the format version); no plaintext JPEG ever hits the disk; `key.bin` is DPAPI-protected (`safeStorage`).
- **Retention** — 30 days by default (1–3650), cleanup every 6 hours and on settings save; audit logs are kept at least 180 days.
- **Auditable, deletable, exportable** — see Features; all deletion and export paths require the admin password (export is available from the records page).

### Data storage

Data directory: `%APPDATA%\LyteClass+` (override with `--data-dir=<path>`).

```
%APPDATA%\LyteClass+\
├─ settings.json                  config (scrypt password hash, windows, rules, consent time)
├─ events.json                    record index (max 5000, photo paths + SHA-256)
├─ key.bin                        photo encryption key (DPAPI/safeStorage protected)
├─ captures\2026-05-12\
│    ├─ 20260512-193208_file_create_a1b2c3.cgp            AES-256-GCM camera photo (1280×720 JPEG)
│    ├─ 20260512-193208_file_create_a1b2c3.thumb.cgp      encrypted thumbnail
│    ├─ 20260512-193208_file_create_a1b2c3.screen.cgp     AES-256-GCM main-display screenshot
│    └─ 20260512-193208_file_create_a1b2c3.screen.thumb.cgp  encrypted screenshot thumbnail
└─ logs\
     ├─ audit-2026-05-12.jsonl    audit log (one JSON per line)
     └─ main-error.log            main-process error log (if any)
```

- Record fields: `id, ts, time, type, typeLabel, category, title, target, detail, processName, source, terminal, notified, captured, captureError, photoFile, thumbFile, photoHash, photoBytes, width, height, screenshot, screenshotError, screenFile, screenThumbFile, screenHash, screenBytes, screenWidth, screenHeight`.
- Export folder: `LyteClass+-报告-YYYYMMDD-HHmmss\` containing `report.html`, `records.csv` (UTF-8 BOM), `captures\*.jpg` (decrypted copies), `audit\*.jsonl` and `manifest.json` (file list with SHA-256).

### Admin password & security

- Stored as `scrypt` (N=16384, r=8, p=1, 64-byte derived key, 16-byte random salt), format `scrypt$16384$8$1$<salt>$<hash>`, compared with `timingSafeEqual`; the plaintext never reaches disk or the renderer.
- Policy: 8–64 characters, letters and digits.
- Protected actions: pause/resume monitoring, emergency lock screen, quit, delete record, batch delete, unlock console/lock screen, change password.
- 5 consecutive wrong passwords lock verification for 60 seconds (shared counter across entry points, reset on success).
- Forgot password: no recovery, no backdoor — delete the `admin` field from `%APPDATA%\LyteClass+\settings.json` and set up again (records and photos are kept).
- Renderer runs with `contextIsolation`, `sandbox` and a CSP; all business IPC handlers verify the caller is the main window; only a whitelist is exposed on `window.lyteclass`.

### Development

**Requirements**: Node.js ≥ 20 (developed on v22), npm. First install with `npm ci` (if your npm blocks Electron's post-install script, run `node node_modules/electron/install.js`). All front-end assets are local; **after editing `src/renderer/input.css` or any class names, run `npm run build:css`.**

```bash
npm ci                  # install dependencies
npm start               # run in development (electron .)
npm run build:css       # rebuild Tailwind CSS
npm test                # unit tests (node:test, 9 tests)
npm run test:e2e        # end-to-end tests (34 checks, ~40 s; Playwright + Electron + virtual camera)
npm run package:win     # package Windows x64 portable build -> dist/LyteClass+-win32-x64
npm run build:installer # build the installer with WinRAR SFX -> dist_installer/ (see build/README.md)
```

Debug flags: `--data-dir=<dir>`, `--hidden` (tray only), `LYTECLASS_TEST=1` (disables system notifications for tests).

```
lyteclass-plus/
├─ package.json / package-lock.json / tailwind.config.js
├─ README.md / CHANGELOG.md / LICENSE
├─ .github/workflows/ci.yml       GitHub Actions: npm ci + unit tests
├─ build/                         installer build (WinRAR SFX + setup wizard + uninstaller)
├─ src/
│  ├─ main/main.js                lifecycle, IPC, state, detection handling, capture queue, tray
│  ├─ main/helpers/process-watch.ps1  new-process poller (1.5 s, JSON lines)
│  ├─ main/lib/                   settings, time, auth, store, monitor, capture, screenshot, overlay, exporter, tray
│  ├─ preload/                    preload.js / overlay-preload.js / capture-preload.js
│  └─ renderer/                   index.html+app.js, overlay.html+js, capture.html+js, input.css/styles.css, fonts/, assets/
├─ test/                          unit.test.js, e2e.js, fixtures/
└─ scripts/使用说明.txt           end-user manual shipped with the Windows build
```

### Tests

- `npm test` — 9 unit tests: time-window parsing (incl. cross-midnight), default settings & patch validation, scrypt hashing & lockout, AES-256-GCM encrypt/decrypt/tamper/delete, record filtering & pagination, process classification, human-intent heuristics, export artefacts.
- `npm run test:e2e` — 34 checks driving the real Electron app with a virtual camera (`test/fixtures/capture-1.y4m`) in a temp data dir: setup, schedule, camera self-test, detection → overlay → encrypted capture, records & detail, delete, pause/resume, lock screen, password change, export, audit completeness. On headless Linux use `xvfb-run -a -s "-screen 0 1600x1000x24" npm run test:e2e`.
- CI runs the unit tests on `windows-latest` (see `.github/workflows/ci.yml`).

### Known limitations

1. **Process monitoring needs PowerShell** — a 1.5 s poll of `Win32_Process`; processes shorter-lived than that can be missed. If PowerShell is blocked by policy, file and drive monitoring keep working, only app-launch / command-line file detection is unavailable (no crash).
2. **“File opened” is heuristic** — for already-running apps (Explorer, Office) it relies on `Recent` shortcuts; apps that do not write `Recent` entries may be missed.
3. **Application-level, not tamper-proof** — students with local administrator rights can still kill the process or delete `%APPDATA%\LyteClass+`. Use a standard student account and keep the admin password safe.
4. **Capture timing** — the camera needs 0.3–1 s to start, so the photo reflects roughly one second after the overlay appears (fixed 2 s, no delay setting). Without a camera or permission, the action is still recorded with a screenshot, and the record is marked “not captured” with the reason. Screenshots cover the primary display only (multi-monitor: secondary displays excluded) and are scaled down to 1600 px. Human-intent detection is heuristic: very long copies (>8 s without input) or scripted batches may not alert, and background writes during active use may alert — add the process to “apps that never alert” if needed.
5. **Exclusive full-screen apps** — some exclusive-fullscreen 3D games may cover the top-most overlay; the record and capture still happen.
6. **Multi-monitor** — the overlay appears top-centre of the primary display.
7. **Clock** — windows are evaluated against the local system clock; keep student PCs time-synchronised.
8. **Single instance** — only one LyteClass+ instance per user session.
9. **Volume** — the index keeps at most 5000 records (oldest records and their photos are dropped); photos are removed by retention.

### FAQ

- **Camera test says “permission denied”** — enable *Let desktop apps access your camera* and check security software.
- **“No camera found” / “in use”** — check Device Manager and drivers, close meeting apps using the camera and retry.
- **Not monitoring although the time is within a window** — look at the status bar: `非监控时段` shows the next window start; `临时关闭中` shows the remaining pause; check “enable scheduled windows” and the weekday selection.
- **Actions right after saving settings are not recorded** — detection is suppressed for 1.5–5 s after saving a policy or choosing a folder.
- **Exported report will not open** — open `report.html` in Edge/Chrome; `records.csv` opens directly in Excel.
- **Forgot the admin password** — not recoverable; quit the app, remove the `admin` field from `%APPDATA%\LyteClass+\settings.json` (or set `passwordHash` to `null`), restart and set up again (records and photos are kept).
- **Why did a background file change not alert?** — only human actions alert; modifications need the file to have been opened/created recently and input activity within 8 s; auto-updaters, cloud sync and chat auto-receive do not trigger; `WeChat Files`, `Tencent Files`, `My Games` and `.log/.db/.sqlite` files are ignored outright.
- **Lock the console before handing the PC over** — “锁定控制页面” in the sidebar; unlock with the admin password; monitoring keeps running and the lock survives restarts.
- **Batch delete** — tick records (or “select all on this page”), click “批量清除（N）”, enter the admin password; records with their photos and screenshots are removed.

### License & disclaimer

- This software is intended **only** for classroom device management where **students and guardians have given consent to the use of portrait/camera capture** and have been clearly informed of the monitoring windows, scope and capture method. Users must comply with local laws and school policies.
- Do not upload exported reports or captured photos to public networks or use them for anything unrelated to classroom management.
- Code is released under the MIT License (see [LICENSE](LICENSE)); bundled components (`electron`, `chokidar`, fonts, icons) remain under their respective licenses.

---

## 中文文档

面向已取得学生及监护人肖像权使用同意的课堂计算机教室（如晚自习、午休机房）的**本地行为记录与提醒工具**。
程序在设定的监控时段内检测文件/应用/系统层面的受控操作（**不记录鼠标移动与键盘输入**），触发时先在屏幕顶部弹出
`你的行为已被记录` 提醒浮层（固定 2 秒、不显示图片），同时调用摄像头抓拍并截取屏幕画面，按“时间 + 操作类型”加密留存，供管理员事后审计。

- 技术栈：Electron 38（Windows x64 便携版）、原生 HTML/CSS/JS 渲染层、Tailwind 编译产物（本地资源，无任何 CDN / 联网请求）
- 界面：按 Stitch 设计稿还原（主控制台、抓拍记录、监控时段与规则、顶部提醒浮层、托盘菜单、管理员验证、空状态 / 加载 / 错误状态）
- 全部数据仅保存在本机，不上传任何服务器

## 下载与安装

- **普通用户**：到本仓库的 **Releases** 页面下载 `LyteClass+-<版本>-安装包.exe`（推荐，双击按向导安装，免管理员权限）或 `LyteClass+-win32-x64-<版本>.zip`（便携版，解压即用）。
- **源码**：`git clone` 本仓库后 `npm ci`，详见[第 9 节 开发指南](#9-开发指南)。当前版本 v1.2.0，变更见 [CHANGELOG.md](CHANGELOG.md)，随包说明见 [scripts/使用说明.txt](scripts/使用说明.txt)。
- **合规提醒**：本工具仅限**已取得学生及监护人肖像权使用同意**、并已明确告知监控时段/范围/抓拍方式的课堂设备管理场景使用，详见[第 13 节 许可与声明](#13-许可与声明)。

---

## 1. 界面预览

| 主控制台 | 顶部提醒浮层（正在抓拍） |
| --- | --- |
| ![主控制台](screenshots/02-主控制台.png) | ![顶部提醒](screenshots/03-顶部提醒浮层-正在抓拍.png) |

| 顶部提醒浮层（已留证） | 抓拍记录与日志 |
| --- | --- |
| ![已留证](screenshots/04-顶部提醒浮层-已留证.png) | ![抓拍记录](screenshots/05-抓拍记录列表.png) |

| 抓拍详情（高清大图） | 监控时段与规则 |
| --- | --- |
| ![抓拍详情](screenshots/06-抓拍详情大图.png) | ![监控时段](screenshots/07-监控时段与规则.png) |

| 临时关闭 · 管理员验证 | 密码错误提示（剩余次数） |
| --- | --- |
| ![管理员验证](screenshots/08-临时关闭-管理员验证.png) | ![密码错误](screenshots/09-密码错误提示.png) |

| 监控已临时关闭 | 托盘与浮层设置 |
| --- | --- |
| ![已临时关闭](screenshots/10-监控已临时关闭.png) | ![设置](screenshots/11-托盘与浮层设置.png) |

| 记录空状态 | 紧急锁屏 |
| --- | --- |
| ![空状态](screenshots/12-记录空状态.png) | ![锁屏](screenshots/13-紧急锁屏.png) |

> 截图中的抓拍画面为**合成演示画面**（`test/fixtures/capture-1.jpg`，带“非真实抓拍”水印），由虚拟摄像头在自动化测试中生成，不含任何真实人物。

---

## 2. 功能与需求对照

| 需求 | 实现方式 |
| --- | --- |
| ① 在配置时段内监测创建文件/文件夹、打开文件/应用等实质操作，**排除鼠标移动与键盘输入** | 文件系统监听（chokidar）+ Windows 进程监测（PowerShell 轮询新进程、命令行参数、Recent 快捷方式）+ 可移动磁盘接入检测；不安装键盘钩子、不采集鼠标轨迹、不录屏 |
| ② 检测到后在屏幕顶部显示 `你的行为已被记录` 浮层（固定 2 秒、不显示图片），并同时调用摄像头抓拍 + 截屏，按“时间戳 + 操作类型”保存 | 独立置顶浮层窗口（`overlay.html`）+ 隐藏抓拍窗口（`capture.html`，`getUserMedia`）+ 主进程 `desktopCapturer` 主屏截图；抓拍照片与屏幕截图分别以 AES-256-GCM 加密保存为 `.cgp` / `.screen.cgp`，文件名含 `YYYYMMDD-HHmmss_操作类型_随机` |
| ③ 托盘图标右键菜单可临时关闭监控，需管理员密码 | 托盘菜单 `临时关闭监控...` → 管理员验证弹窗（密码 + 时长 15 分钟 / 30 分钟 / 1 小时 / 直到下次开机）；到期自动恢复；错误 5 次锁定 60 秒 |
| ④ 界面与模板一致（布局、配色、字体、组件） | 按模板 `_1`~`_5` 及空/加载/错误状态逐页还原；Inter 与 Material Symbols 字体本地打包；图标为内联 SVG |
| ⑤ 隐私合规：摄像头权限可控、照片安全存储、审计日志、低占用、状态可见、密码加密、时段可配 | 仅抓拍窗口可申请摄像头权限；照片加密存储 + 留存天数自动清理；JSONL 审计日志；事件驱动监听（无常驻高 CPU 轮询，仅进程监测 1.5 s 轮询与 10 s 状态评估）；界面/托盘/浮层持续显示状态；密码 scrypt 哈希；时段与规则可视化编辑 |

---

## 3. Windows 便携版使用方法

### 3.1 启动

1. 从 Releases 下载 `LyteClass+-win32-x64-<版本>.zip` 并解压到任意目录（例如 `D:\LyteClass+\`），**不要**放在 `C:\Program Files` 等需要管理员权限写入的位置；程序会把配置与抓拍数据写入 `%APPDATA%\LyteClass+`。
   也可以直接运行安装包 `LyteClass+-<版本>-安装包.exe`（默认装到 `%LOCALAPPDATA%\Programs\LyteClass+`，自动创建快捷方式与卸载项）。
2. 双击 `LyteClass+.exe`。首次启动会弹出**初始化设置**：
   - 阅读并勾选“已逐一核对并取得肖像权使用同意”的确认项；
   - 设置管理员密码（8–64 位，需同时包含字母和数字）；
   - 点击“完成设置并启动监控”。
3. 系统要求：Windows 10 / 11 x64。进程监测依赖系统自带的 Windows PowerShell（`powershell.exe`），无需额外安装。

### 3.2 摄像头权限（重要）

Windows 10/11 默认可能禁止桌面应用访问摄像头。请先在目标电脑上确认：

`设置 → 隐私和安全性 → 相机 → 让桌面应用访问你的相机` 打开（Windows 10 为 `设置 → 隐私 → 相机 → 允许桌面应用访问你的相机`）。

也可以在程序内 `托盘与浮层设置 → 测试摄像头` 一键自检；若不可用会显示具体原因（权限被拒绝 / 未检测到摄像头 / 被其他程序占用）。

### 3.3 托盘菜单

关闭主窗口只会最小化到托盘，监控继续运行。右键托盘图标：

| 菜单项 | 说明 |
| --- | --- |
| 当前状态：监控运行中 / 临时关闭中… / 非监控时段 | 只读状态行 |
| 打开监控主控制台 | 打开/显示主窗口 |
| 立即抓拍 | 管理员手动抓拍一张（不弹提醒、不计入提醒次数） |
| 临时关闭监控... | 需管理员密码；关闭期间不检测、不提醒、不抓拍 |
| 恢复监控 | 仅在临时关闭状态出现 |
| 查看抓拍记录 | 打开记录列表 |
| 监控时段与规则设置 | 打开策略页 |
| 退出监控终端（需验证） | 需管理员密码，退出后监控完全停止 |

托盘图标颜色：蓝色 = 运行中，琥珀色 = 临时关闭，灰色 = 非监控时段 / 等待初始化。

### 3.4 首次使用建议

1. 在“监控时段与规则”中核对默认时段（午休 12:30–13:50、晚自习 19:00–21:30，周一至周五；晚自习含周日），按学校实际作息调整，或关闭“启用定时监控时段”改为全时段监控。
2. 在“托盘与浮层设置”中填写班级/教室名称、终端名称、班级人数与已核对签署人数；按需开启“开机自动启动（最小化到托盘）”。
3. 点击“测试摄像头”确认抓拍可用。
4. 用普通学生账号（非管理员）登录学生机，管理员密码由教师保管。

---

## 4. 监控范围与触发规则

### 4.1 会记录的行为

| 类型 | 触发来源 | 记录标题示例 |
| --- | --- | --- |
| 创建文件 / 创建文件夹 / 修改文件 | 桌面、文档、下载、公共桌面/文档（Windows）及“附加监控目录”的文件监听 | `创建了 数学作业.docx`、`创建了文件夹 班会资料`、`修改了 课件.pptx` |
| 打开文件 / 打开文件夹 | ① 新进程命令行中的文件/文件夹参数（如 `explorer.exe D:\资料`、`WINWORD.EXE 报告.docx`）② Windows `Recent` 目录新增的 `.lnk` 快捷方式（对已运行程序如资源管理器双击打开同样有效） | `打开了 物理实验报告.docx` |
| 打开应用 | 进程监测发现新的可执行进程（按常见应用映射友好名称：浏览器 / Steam / 英雄联盟客户端 / 即时通讯客户端 / Microsoft Word …） | `打开了 英雄联盟客户端` |
| 系统操作 | 新接入可移动磁盘（盘符出现） | `接入了存储设备 E:` |
| 手动抓拍 | 管理员点击“立即抓拍” | `管理员手动抓拍`（不弹提醒） |

### 4.2 明确不会记录

- **不安装键盘钩子**，不记录按键内容、不记录鼠标移动或点击；
- 不录屏、不录音；仅在触发时保存 1 张摄像头抓拍照片和 1 张主屏幕截图，均以 AES-256-GCM 加密存储；
- 不访问网络，不上传照片或日志；
- 不读取聊天记录、浏览器历史或文件内容；
- 自动忽略：程序自身数据目录、临时文件（`.tmp` `.temp` `.crdownload` `.part` `.cgp` 等）、Office 锁文件（`~$*`）、`Thumbs.db`、`desktop.ini`、隐藏文件、`node_modules` / `.git` / 缓存目录、系统进程与 Chromium 子进程；
- 可在“免提醒应用”中填写进程名（如 `notepad.exe`），这些程序启动时不提醒（文件变化仍按规则记录）；
- 触发提醒浮层或打开导出/选择目录对话框期间会自动短暂抑制检测，避免管理员操作自身触发记录。

### 4.3 触发与防抖

- **只有人为操作才提醒**：文件创建/修改/文件夹创建与“打开应用”要求最近 8 秒内系统有键鼠活动（通过 `powerMonitor.getSystemIdleTime()` 读取系统空闲时长判断，不采集任何键鼠内容）；“修改文件”还要求该文件在最近 1 小时内被用户打开或创建过（来自“打开文件”事件、Recent 快捷方式或本次新建），同一文件 5 分钟内只提醒一次；后台自启动进程同样被过滤；
- 同一文件 1.2 秒内（创建）只记录一次；全局最短间隔 0.7 秒；
- 文件写入采用 `awaitWriteFinish`（稳定 450 ms 后才触发），避免复制大文件时反复触发；
- 顶部提醒浮层固定显示 2 秒后自动关闭，不显示任何图片或摄像头画面，仅保留“正在抓拍 / 已留证”状态、终端名与时段；抓拍（摄像头 + 屏幕截图）在浮层出现后立即于后台开始；
- 提醒浮层可用鼠标点击“已知晓”或按 `Esc` 提前关闭；

---

## 5. 隐私与合规设计

- **同意书确认**：首次启动必须勾选确认已取得学生及监护人肖像权使用同意，确认时间写入 `settings.json` 与审计日志（`setup_complete`、`consent_confirmed`）；主控制台常驻显示“已签署肖像权同意书学生核对状态：全班 X/Y 人已核对签署”，签署人数不足时以琥珀色提示。
- **可见性**：监控运行期间，主窗口状态条、顶栏状态标签、托盘图标与提示文字持续显示当前状态与时段；临时关闭期间显示剩余时间与“暂停期间不会记录文件/应用操作，也不会调用摄像头”。
- **先提醒、后抓拍**：每次自动抓拍前必定先弹出 `你的行为已被记录` 浮层（可自定义文案，最多 30 字），浮层内含“正在抓拍 / 已留证”状态、终端名与时段（不显示图片/摄像头画面，不显示倒计时）；抓拍在浮层出现后立即于后台开始。
- **数据最小化**：只保存触发时的 1 张抓拍照片（1280×720 JPEG）和 1 张主屏幕截图（最长边 1600 px 的 JPEG）及各自缩略图，以及操作标题、目标名、完整路径、时间、终端名；不保存连续录屏、不保存按键。
- **本地加密**：照片、截屏与缩略图使用 AES-256-GCM 加密后写入 `captures/YYYY-MM-DD/*.cgp` 与 `*.screen.cgp`（文件头 `CG1`，随机 12 字节 IV，AAD 绑定格式版本），磁盘上不存在明文 JPEG；密钥文件 `key.bin` 在 Windows 上由系统 DPAPI（Electron `safeStorage`）加密保护（`keyProtection: "safeStorage"`）。
- **自动留存清理**：默认保留 30 天（可设 1–3650 天），每 6 小时及保存设置时清理过期记录、空目录与过期审计日志（审计日志至少保留 180 天）。
- **可审计**：所有关键操作写入 `logs/audit-YYYY-MM-DD.jsonl`：启动/退出、初始化、设置变更、提醒弹出、抓拍成功/失败、管理员验证失败、临时关闭/恢复、紧急锁屏/解锁、删除记录、导出报告、修改密码等。
- **可删除、可导出**：管理员可逐条删除记录，或在记录页勾选多条 / “全选本页”后点击“批量清除”（均需管理员密码，同时删除加密照片与截屏文件）；可导出带照片/截屏副本、CSV、审计日志副本与 SHA-256 清单的 HTML 报告，便于学校留档核查。
- **控制页面锁定**：左侧栏“锁定控制页面”可一键锁定主控制台（状态持久化在 `settings.json` 的 `consoleLocked`，窗口重载/程序重启后仍保持锁定），需管理员密码验证后解锁；紧急锁屏与临时关闭期间同样运行。

---

## 6. 数据存储

数据目录：`%APPDATA%\LyteClass+`（开发模式下为项目目录下的用户数据目录，可用 `--data-dir=<路径>` 覆盖）。

```
%APPDATA%\LyteClass+\
├─ settings.json                  配置（含 scrypt 密码哈希、时段、规则、同意书确认时间）
├─ events.json                    记录索引（最多 5000 条，含照片相对路径与 SHA-256）
├─ key.bin                        照片加密密钥（Windows 下为 safeStorage/DPAPI 密文）
├─ captures\
│   └─ 2026-05-12\
│        ├─ 20260512-193208_file_create_a1b2c3.cgp          AES-256-GCM 加密的 1280×720 JPEG（摄像头抓拍）
│        ├─ 20260512-193208_file_create_a1b2c3.thumb.cgp    加密缩略图（360×202）
│        ├─ 20260512-193208_file_create_a1b2c3.screen.cgp   AES-256-GCM 加密的主屏幕截图 JPEG（最长边 1600 px）
│        └─ 20260512-193208_file_create_a1b2c3.screen.thumb.cgp 加密截屏缩略图（360 px 宽）
└─ logs\
    ├─ audit-2026-05-12.jsonl     操作审计日志（逐行 JSON）
    └─ main-error.log             主进程错误日志（如有）
```

- 记录字段：`id, ts, time, type, typeLabel, category, title, target, detail(完整路径), processName, source, terminal, notified, captured, captureError, photoFile, thumbFile, photoHash, photoBytes, width, height, screenshot, screenshotError, screenFile, screenThumbFile, screenHash, screenBytes, screenWidth, screenHeight`
- 导出报告目录结构：`LyteClass+-报告-YYYYMMDD-HHmmss\` 内含 `report.html`（可直接打开/打印）、`records.csv`（UTF-8 BOM，Excel 可读）、`captures\*.jpg`（解密副本）、`audit\*.jsonl`、`manifest.json`（文件清单与 SHA-256）。

---

## 7. 管理员密码与安全机制

- 存储：`scrypt`（N=16384, r=8, p=1, 64 字节派生密钥，16 字节随机盐），格式 `scrypt$16384$8$1$<salt>$<hash>`；比较使用 `timingSafeEqual`；磁盘与渲染进程均不出现明文或哈希。
- 强度：8–64 位，必须同时包含字母与数字。
- 保护的操作：临时关闭监控、恢复监控（托盘/控制台）、紧急锁屏、退出程序、删除记录、批量清除记录、解锁控制页面/锁屏、修改密码、保存策略设置（策略页无需密码，但记录审计日志）。
- 失败限制：连续 5 次密码错误锁定 60 秒（所有验证入口共享计数，成功即清零）；弹窗内实时显示“当前还可尝试 N 次”与锁定倒计时。
- 忘记密码无法找回（无后门），只能删除 `%APPDATA%\LyteClass+\settings.json` 中的 `admin` 字段后重新初始化（记录与照片仍保留）。

---

## 8. 配置项说明

| 位置 | 配置 | 说明 |
| --- | --- | --- |
| 监控时段与规则 | 启用定时监控时段 | 关闭后为全时段监控（`全时段监控（未启用定时时段）`） |
| | 时段列表（最多 12 个） | 名称（≤20 字）、开始/结束时间（支持跨零点，如 22:00–06:00）、星期几、单独启用开关 |
| | 行为规则 | 文件创建/修改、打开文件/文件夹、应用启动、系统操作（至少启用一项） |
| | 顶部提醒文案 | 默认 `你的行为已被记录`，≤30 字，实时预览 |
| | 管理员密码 | 卡片内“修改密码” |
| 托盘与浮层设置 | 触发提醒后自动调用摄像头抓拍 | 关闭后仅提醒并记录，不调用摄像头 |
| | 测试摄像头 | 打开摄像头自检并显示设备名称或错误原因 |
| | 开机自动启动 / 启动时最小化到托盘 | 写入系统登录项（`--hidden`） |
| | 留存天数 | 1–3650 天，默认 30 |
| | 附加监控目录 | 最多 8 个绝对路径，保存后生效 |
| | 免提醒应用 | 最多 40 个进程名（不区分大小写，如 `notepad.exe`） |
| | 班级/教室信息 | 名称（≤40 字）、终端名（≤24 字）、班级人数（1–200）、已核对签署人数（≤班级人数） |

---

## 9. 开发指南

### 9.1 环境

- Node.js ≥ 20（开发时使用 v22），npm
- 首次安装：`npm install`（若 npm 的 `allowScripts` 策略阻止了 Electron 下载脚本，需再执行 `node node_modules/electron/install.js`）
- 所有前端依赖均已本地化：`src/renderer/fonts/`（Inter 400/500/600/700 + Material Symbols）、`src/renderer/styles.css`（Tailwind 编译产物）。**修改 `src/renderer/input.css` 或任何 HTML/JS 中的 class 后，必须重新执行 `npm run build:css`。**

### 9.2 常用命令

```bash
npm start              # 开发模式启动（Linux 无桌面环境：xvfb-run -a npm start -- --no-sandbox）
npm run build:css      # 重新编译 Tailwind 样式
npm test               # 单元测试（node:test，9 项）
npm run test:e2e       # 端到端测试（34 项检查，约 40 秒）
npm run package:win    # 打包 Windows x64 便携版到 dist/LyteClass+-win32-x64
npm run build:installer # 用 WinRAR SFX 生成安装包到 dist_installer/（详见 build/README.md）
```

调试参数：`--data-dir=<目录>` 指定数据目录；`--hidden` 启动后只显示托盘；环境变量 `LYTECLASS_TEST=1` 关闭系统通知（自动化测试用）。

### 9.3 目录结构

```
lyteclass/
├─ package.json / package-lock.json / tailwind.config.js
├─ README.md / CHANGELOG.md / LICENSE
├─ .github/workflows/ci.yml        GitHub Actions：npm ci + 单元测试
├─ build/                          安装包构建（WinRAR SFX + 图形安装向导 + 卸载脚本）
│  ├─ build_installer.py           stage → sign → pack → 签名
│  └─ installer_assets/            install.cmd/ps1、uninstall.cmd/ps1
├─ src/
│  ├─ main/
│  │  ├─ main.js                  应用生命周期、IPC、状态计算、检测处理、抓拍队列、托盘回调
│  │  ├─ helpers/process-watch.ps1  Windows 进程监测（每 1.5 秒输出新增进程 JSON 行）
│  │  └─ lib/
│  │     ├─ settings.js           默认配置、归一化、可编辑字段校验（中文错误提示）
│  │     ├─ time.js               时段解析（含跨零点）与格式化
│  │     ├─ auth.js               scrypt 哈希/校验、失败锁定
│  │     ├─ store.js              配置/记录/密钥/加密照片/审计/留存清理
│  │     ├─ monitor.js            文件监听、进程分类、Recent 快捷方式、磁盘接入、防抖
│  │     ├─ capture.js            隐藏抓拍窗口与摄像头权限控制
│  │     ├─ screenshot.js         desktopCapturer 主屏幕截图（JPEG + 缩略图）
│  │     ├─ overlay.js            顶部提醒浮层窗口
│  │     ├─ exporter.js           HTML/CSV/照片/审计/清单导出
│  │     └─ tray.js               托盘图标与右键菜单
│  ├─ preload/                    preload.js / overlay-preload.js / capture-preload.js
│  └─ renderer/
│     ├─ index.html / app.js      主控制台、抓拍记录、监控时段与规则、设置、弹窗、锁屏
│     ├─ overlay.html / overlay.js 顶部提醒浮层
│     ├─ capture.html / capture.js 摄像头抓拍页
│     ├─ input.css / styles.css   Tailwind 源文件与编译产物
│     ├─ fonts/  assets/          本地字体与图标（应用图标、托盘图标）
├─ test/
│  ├─ unit.test.js                单元测试（时间/设置/密码/存储/查询/进程分类/导出）
│  ├─ e2e.js                      端到端测试（Playwright 驱动 Electron + 虚拟摄像头）
│  └─ fixtures/                   合成抓拍演示图（JPG）与虚拟摄像头视频（Y4M）
└─ scripts/使用说明.txt          Windows 便携版随附使用说明（打包后复制到程序目录）
```

### 9.4 主要 IPC 通道

`app:getState`、`auth:completeSetup / disable / resume / lockScreen / unlockLocal / quit / changePassword / deleteRecord`、`records:list / getPhoto / export`、`settings:save / chooseDirectory / testCamera`、`monitor:manualCapture / openDataDir`、`overlay:dismiss`。
业务 IPC 均校验调用方必须为主窗口的 `webContents`（`overlay:dismiss` 仅接受浮层窗口调用）；渲染进程启用 `contextIsolation`、`sandbox` 与 CSP，仅通过 `window.lyteclass` / `window.overlayApi` 暴露白名单方法。

---

## 10. 测试

### 10.1 单元测试（9 项，全部通过）

```bash
npm test
```

覆盖：时段解析与跨零点、默认设置与补丁校验、scrypt 哈希与锁定、AES-256-GCM 加解密/防篡改/重载/删除、记录筛选分页、进程分类（文件参数、白名单、忽略列表、Windows 开关）、导出产物（HTML/CSV/照片/审计/清单）。

### 10.2 端到端测试（34 项检查，全部通过）

```bash
# Linux 无桌面环境（容器 / CI）
xvfb-run -a -s "-screen 0 1600x1000x24" npm run test:e2e
# Windows / macOS 桌面环境
npm run test:e2e
```

测试使用临时数据目录与临时监控目录、Chromium 虚拟摄像头（`test/fixtures/capture-1.y4m`），不会触碰真实用户数据，结束后自动清理。覆盖流程：

1. 首次启动初始化（同意书校验、弱密码/不一致校验、scrypt 落盘）；
2. 时段与规则（默认两个时段、空文案校验、关闭定时时段保存）；
3. 设置页（摄像头自检、添加附加监控目录并保存生效）；
4. 行为检测 → 顶部浮层（置顶可见、文案/终端/时段、`正在抓拍`→`已留证`）→ 抓拍加密落盘（`CG1` 容器、非明文 JPEG）→ 解密读取 1280×720 照片 → 文件夹/批量文件 → 手动抓拍不弹提醒；
5. 记录列表（分页、翻页、类型筛选、关键词搜索、日期筛选空状态）；
6. 高清大图预览、删除记录（错误密码剩余次数 + 正确密码并删除照片文件）；
7. 临时关闭监控（错误密码、正确密码、暂停期间不记录、恢复后重新检测）；
8. 紧急锁屏（验证、错误密码、解锁）；
9. 修改密码（旧密码失效、新密码生效）；
10. 通知面板、全局搜索、使用说明；
11. 导出报告（HTML/CSV/照片副本/审计副本/清单与 BOM 校验）；
12. 审计日志动作完整性、退出需管理员验证。

---

## 11. 已知限制与注意事项

1. **进程监测依赖 PowerShell**：Windows 下每 1.5 秒轮询一次新增进程（`Win32_Process`），生命周期极短（<1.5 秒）的进程可能漏检；如 PowerShell 被组策略禁用，文件与磁盘监测仍正常，仅“打开应用/打开文件（命令行参数）”不可用（应用内不会崩溃）。
2. **“打开文件”为启发式判断**：已运行程序（如资源管理器、Office）双击打开文件时，主要通过 `Recent` 快捷方式识别，标题取快捷方式对应的文件名；个别应用不写 Recent 时可能漏检。
3. **软件级管控而非系统级防篡改**：临时关闭与退出由应用层密码保护，学生若拥有本机管理员权限，仍可能结束进程或删除 `%APPDATA%\LyteClass+`。建议学生使用受限的标准账户，并妥善保管管理员密码。
4. **抓拍时机**：摄像头启动通常需要 0.3–1 秒，抓拍的是浮层出现后约 1 秒左右的画面（浮层固定显示 2 秒，不可调延迟）。无摄像头或权限被拒时仍会记录操作并保存屏幕截图，并在记录中标注“未抓拍”及原因。
   **屏幕截图**只截取主显示器（多屏时不含副屏），分辨率超过 1600 px 宽会等比缩小；Windows 上由系统 `desktopCapturer` 完成，无需额外权限。
   **人为操作判定为启发式**：大文件复制/下载耗时超过 8 秒、或用户长时间不操作而由脚本批量生成文件时可能不提醒；反之若有人在操作电脑期间恰有程序后台写入（且带有键鼠活动），仍可能提醒，可在“免提醒应用”中补充忽略进程。
5. **全屏独占程序**：部分独占全屏的 3D 游戏可能遮挡置顶浮层；此时提醒仍会记录并抓拍。
6. **多显示器**：浮层显示在主显示器顶部居中。
7. **时间**：时段判断使用本机系统时间；请保证学生机系统时间准确（建议开启 Windows 时间同步）。
8. **单实例**：同一用户会话只允许运行一个 LyteClass+ 实例。
9. **数据体量**：记录索引最多保留 5000 条，超出后自动丢弃最旧记录及其照片文件；照片按留存天数清理。

---

## 12. 常见问题

- **摄像头测试失败“权限被拒绝”**：按 3.2 节开启“让桌面应用访问你的相机”，并确认未被安全软件拦截。
- **“未检测到摄像头”/“被其他程序占用”**：检查设备管理器与相机驱动，关闭占用摄像头的会议软件后重试。
- **到时间了但没有开始监控**：查看主控制台状态条——`非监控时段` 会显示下一时段开始时间；`临时关闭中` 会显示剩余时间；确认“启用定时监控时段”与时段星期设置。
- **刚保存设置后马上操作没有记录**：保存策略或选择目录后会短暂抑制检测（1.5–5 秒），避免管理员操作自身触发提醒。
- **导出报告打不开**：请使用 Edge / Chrome 打开 `report.html`；`records.csv` 可直接用 Excel 打开。
- **忘记管理员密码**：无法找回。退出程序后编辑 `%APPDATA%\LyteClass+\settings.json`，删除 `admin` 字段（或将 `passwordHash` 置为 `null`）后重新启动，按引导重新初始化（历史记录与照片保留）。
- **软件后台改文件为什么没提醒**：现在只有人为操作才提醒——文件修改需该文件最近被打开/创建过且 8 秒内有键鼠活动，软件自动更新、云同步、聊天软件自动接收不会触发；`WeChat Files`、`Tencent Files`、`My Games` 及 `.log/.db/.sqlite` 等文件直接忽略。
- **控制页面被锁定 / 要锁定给他人看**：左侧栏“锁定控制页面”一键锁定，输入管理员密码解锁；锁定期间监控照常运行，重启程序后仍保持锁定直到解锁。
- **批量清除记录**：记录页每条记录前有复选框，可勾选多条或点“全选本页”，再点“批量清除（N）”，输入管理员密码后一次删除所选记录及其照片/截图。

---

## 13. 许可与声明

- 本软件仅用于**已取得学生及监护人肖像权使用同意**、并已向学生明确告知监控时段、范围与抓拍方式的课堂设备管理场景；使用者应遵守当地法律法规与学校制度。
- 请勿将导出报告或抓拍照片上传至公共网络或用于与课堂管理无关的用途。
- 代码以 MIT 许可提供；`electron`、`chokidar` 等第三方组件遵循其各自许可（见 `LICENSE`、`LICENSES.chromium.html`）。
