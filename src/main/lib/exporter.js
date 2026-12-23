'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { formatDateTime, formatCompact } = require('./time');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileName(name) {
  return String(name || '未命名')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 70) || '未命名';
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function typeDisplay(evt) {
  if (evt.typeLabel) return evt.typeLabel;
  const map = {
    file_create: '创建文件', folder_create: '创建文件夹', file_modify: '修改文件',
    file_open: '打开文件', folder_open: '打开文件夹', app_open: '打开应用',
    system: '系统操作', manual: '手动抓拍'
  };
  return map[evt.type] || '操作记录';
}

function buildReportHtml({ events, exportedAt, meta, rows }) {
  const cards = rows.map((row) => {
    const e = row.event;
    const tagClass = row.tagClass;
    const shots = [];
    if (row.exportedPhoto) shots.push(`<div class="shot"><img src="captures/${escapeHtml(row.exportedPhoto)}" alt="抓拍照片"><span class="shot-label">摄像头抓拍</span></div>`);
    if (row.exportedScreen) shots.push(`<div class="shot"><img src="captures/${escapeHtml(row.exportedScreen)}" alt="屏幕截图"><span class="shot-label">屏幕截图</span></div>`);
    const image = shots.length
      ? `<div class="shots">${shots.join('')}</div>`
      : `<div class="shot no-shot"><span>未抓拍 / 照片不可用</span></div>`;
    const captureNote = `${e.captured ? '已抓拍并加密存储' : '未抓拍'}${(row.exportedScreen || e.screenshot) ? ' · 已截屏并加密存储' : ''}`;
    return `<article class="record">
      ${image}
      <div class="record-body">
        <div class="record-top"><span class="tag ${tagClass}">${escapeHtml(typeDisplay(e))}</span><span class="time">${escapeHtml(formatDateTime(e.ts))}</span><span class="terminal">${escapeHtml(e.terminal || meta.terminal)}</span></div>
        <h3>${escapeHtml(e.title)}</h3>
        <p class="detail">${escapeHtml(e.detail || '')}</p>
        <p class="status">${e.notified ? '已弹出顶部提醒' : '未弹出提醒'} · ${captureNote}${row.sha256 ? ` · SHA-256 ${escapeHtml(row.sha256.slice(0, 16))}…` : ''}</p>
      </div>
    </article>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>LyteClass+ 抓拍与日志报告 · ${escapeHtml(formatDateTime(exportedAt))}</title>
<style>
  :root { --ink:#131b2e; --muted:#434655; --line:#e2e8f0; --primary:#1d4ed8; --surface:#faf8ff; --soft:#f2f3ff; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--surface); color:var(--ink); font-family: Inter, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif; font-size:14px; line-height:1.55; }
  .wrap { max-width: 980px; margin: 0 auto; padding: 32px 28px 48px; }
  header { border-bottom: 2px solid var(--primary); padding-bottom: 18px; margin-bottom: 22px; display:flex; justify-content:space-between; align-items:flex-end; gap:20px; flex-wrap:wrap; }
  .brand { display:flex; align-items:center; gap:12px; }
  .logo { width:38px; height:38px; border-radius:4px; background:var(--primary); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:18px; }
  h1 { font-size:22px; margin:0; letter-spacing:-.01em; }
  .sub { color:var(--muted); font-size:12px; margin-top:2px; }
  .meta { text-align:right; color:var(--muted); font-size:12px; font-variant-numeric: tabular-nums; }
  .summary { display:grid; grid-template-columns: repeat(4, 1fr); gap:12px; margin-bottom:22px; }
  .stat { background:#fff; border:1px solid var(--line); border-radius:4px; padding:14px 16px; }
  .stat b { display:block; font-size:24px; line-height:1.2; font-variant-numeric: tabular-nums; }
  .stat span { color:var(--muted); font-size:12px; }
  .notice { background:var(--soft); border:1px solid var(--line); border-radius:4px; padding:12px 14px; color:var(--muted); font-size:12px; margin-bottom:22px; }
  .record { background:#fff; border:1px solid var(--line); border-radius:4px; padding:14px; margin-bottom:12px; display:flex; gap:16px; align-items:flex-start; break-inside: avoid; }
  .record .shots + .record-body { min-width: 0; }
  .shot { position:relative; width:240px; flex:0 0 240px; aspect-ratio:16/9; border:1px solid var(--line); border-radius:2px; overflow:hidden; background:#0f172a; }
  .shot img { width:100%; height:100%; object-fit:cover; display:block; }
  .shots { width:240px; flex:0 0 240px; display:flex; flex-direction:column; gap:8px; }
  .shots .shot { width:100%; flex:none; }
  .shot-label { position:absolute; left:6px; bottom:6px; background:rgba(15,23,42,.78); color:#fff; font-size:11px; padding:1px 6px; border-radius:2px; }
  .no-shot { display:flex; align-items:center; justify-content:center; color:#cbd5e1; font-size:12px; background:#f1f5f9; }
  .record-body { flex:1; min-width:0; }
  .record-top { display:flex; align-items:center; gap:10px; flex-wrap:wrap; color:var(--muted); font-size:12px; font-variant-numeric: tabular-nums; }
  .tag { display:inline-block; padding:1px 7px; border-radius:2px; font-size:11px; font-weight:600; border:1px solid transparent; }
  .tag-app { background:#ffdad6; color:#93000a; border-color:rgba(186,26,26,.2); }
  .tag-file { background:#ffdad7; color:#930013; border-color:rgba(187,1,18,.2); }
  .tag-open { background:#dbe1ff; color:#003ea8; border-color:rgba(29,78,216,.2); }
  .tag-system { background:#fef3c7; color:#92400e; border-color:rgba(217,119,6,.25); }
  h3 { font-size:16px; margin:8px 0 4px; font-weight:600; word-break:break-all; }
  .detail { color:var(--muted); font-size:12px; margin:0 0 8px; word-break:break-all; }
  .status { color:#006c49; font-size:12px; margin:0; }
  footer { margin-top:26px; color:var(--muted); font-size:11px; border-top:1px solid var(--line); padding-top:14px; }
  @media print { body { background:#fff; } .wrap { padding: 12mm; max-width:none; } .record { break-inside: avoid; } }
  @media (max-width: 720px) { .summary { grid-template-columns: repeat(2, 1fr); } .record { flex-direction:column; } .shot { width:100%; flex-basis:auto; } }
</style></head>
<body><div class="wrap">
  <header>
    <div class="brand"><div class="logo">LC</div><div><h1>LyteClass+ 抓拍记录与日志报告</h1><div class="sub">${escapeHtml(meta.className)} · 终端 ${escapeHtml(meta.terminal)}</div></div></div>
    <div class="meta">导出时间：${escapeHtml(formatDateTime(exportedAt))}<br>记录区间：${escapeHtml(rows.length ? `${formatDateTime(rows[rows.length - 1].event.ts)} 至 ${formatDateTime(rows[0].event.ts)}` : '无记录')}</div>
  </header>
  <section class="summary">
    <div class="stat"><b>${rows.length}</b><span>导出记录总数</span></div>
    <div class="stat"><b>${rows.filter((r) => r.event.notified).length}</b><span>已弹出顶部提醒</span></div>
    <div class="stat"><b>${rows.filter((r) => r.exportedPhoto || r.exportedScreen).length}</b><span>已抓拍/截屏并导出</span></div>
    <div class="stat"><b>${escapeHtml(meta.consentSigned)}/${escapeHtml(meta.totalStudents)}</b><span>肖像权同意书已核对</span></div>
  </section>
  <div class="notice">本报告由 LyteClass+ 在本地生成，仅用于已获得学生及监护人肖像权授权、并已向学生明确告知的课堂设备管理用途。原始抓拍照片在终端上以 AES-256-GCM 加密存储；本报告副本导出后请由管理员妥善保管，不要上传至公共网络或用于与课堂管理无关的用途。</div>
  ${cards || '<div class="notice">当前筛选条件下没有可导出的记录。</div>'}
  <footer>LyteClass+ 班级电脑监控终端 · 本报告包含导出时间点的记录快照与操作审计日志副本（audit/ 目录）。</footer>
</div></body></html>`;
}

/**
 * Export filtered events to a self-contained folder. `events` must already be filtered and sorted newest-first.
 */
function exportRecords({ store, events, dir, now = Date.now(), meta }) {
  if (!dir) throw new Error('未选择导出目录');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = formatCompact(now);
  let folderName = `LyteClass+-报告-${stamp}`;
  let outDir = path.join(dir, folderName);
  let n = 2;
  while (fs.existsSync(outDir)) {
    folderName = `LyteClass+-报告-${stamp}-${n}`;
    outDir = path.join(dir, folderName);
    n += 1;
  }
  const capturesOut = path.join(outDir, 'captures');
  fs.mkdirSync(capturesOut, { recursive: true });

  const settingsMeta = {
    className: meta?.className || store.settings.classInfo.className,
    terminal: meta?.terminal || store.settings.classInfo.terminalName,
    totalStudents: meta?.totalStudents ?? store.settings.classInfo.totalStudents,
    consentSigned: meta?.consentSigned ?? store.settings.classInfo.consentSigned
  };

  const usedNames = new Set();
  const rows = [];
  for (const evt of events) {
    let exportedPhoto = null;
    let sha256 = '';
    if (evt.photoFile) {
      try {
        const buf = store.readCapture(evt.photoFile);
        let base = `${formatCompact(evt.ts)}_${typeDisplay(evt)}_${sanitizeFileName(evt.target || '记录')}`;
        let name = `${base}.jpg`;
        let k = 2;
        while (usedNames.has(name.toLowerCase())) {
          name = `${base}_${k}.jpg`;
          k += 1;
        }
        usedNames.add(name.toLowerCase());
        fs.writeFileSync(path.join(capturesOut, name), buf);
        exportedPhoto = name;
        sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      } catch (err) {
        exportedPhoto = null;
      }
    }
    let exportedScreen = null;
    let screenSha256 = '';
    if (evt.screenFile) {
      try {
        const buf = store.readCapture(evt.screenFile);
        const base = `${formatCompact(evt.ts)}_${typeDisplay(evt)}_${sanitizeFileName(evt.target || '记录')}_屏幕`;
        let name = `${base}.jpg`;
        let k = 2;
        while (usedNames.has(name.toLowerCase())) {
          name = `${base}_${k}.jpg`;
          k += 1;
        }
        usedNames.add(name.toLowerCase());
        fs.writeFileSync(path.join(capturesOut, name), buf);
        exportedScreen = name;
        screenSha256 = crypto.createHash('sha256').update(buf).digest('hex');
      } catch (err) {
        exportedScreen = null;
      }
    }
    const tagClass = evt.type === 'app_open' ? 'tag-app'
      : (evt.type === 'file_create' || evt.type === 'folder_create' || evt.type === 'file_modify') ? 'tag-file'
        : (evt.type === 'file_open' || evt.type === 'folder_open') ? 'tag-open' : 'tag-system';
    rows.push({ event: evt, exportedPhoto, sha256, exportedScreen, screenSha256, tagClass });
  }

  const html = buildReportHtml({ events, exportedAt: now, meta: settingsMeta, rows });
  fs.writeFileSync(path.join(outDir, 'report.html'), html, 'utf8');

  const header = ['序号', '时间', '类型', '操作描述', '对象', '终端', '进程', '详情/路径', '是否弹出提醒', '是否抓拍', '抓拍照片', '照片SHA-256', '是否截屏', '屏幕截图', '屏幕截图SHA-256'];
  const lines = [header.map(csvCell).join(',')];
  rows.forEach((row, idx) => {
    const e = row.event;
    lines.push([
      idx + 1,
      formatDateTime(e.ts),
      typeDisplay(e),
      e.title,
      e.target,
      e.terminal || settingsMeta.terminal,
      e.processName || '',
      e.detail || '',
      e.notified ? '是' : '否',
      e.captured ? '是' : '否',
      row.exportedPhoto || '',
      row.sha256,
      (e.screenshot || row.exportedScreen) ? '是' : '否',
      row.exportedScreen || '',
      row.screenSha256
    ].map(csvCell).join(','));
  });
  fs.writeFileSync(path.join(outDir, 'records.csv'), `\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');

  const auditDir = path.join(outDir, 'audit');
  fs.mkdirSync(auditDir, { recursive: true });
  for (const file of store.listAuditFiles()) {
    try { fs.copyFileSync(file, path.join(auditDir, path.basename(file))); } catch { /* ignore */ }
  }

  const manifest = {
    product: 'LyteClass+',
    exportedAt: new Date(now).toISOString(),
    count: rows.length,
    terminal: settingsMeta.terminal,
    files: [
      ...rows.filter((r) => r.exportedPhoto).map((r) => ({ file: `captures/${r.exportedPhoto}`, sha256: r.sha256, eventId: r.event.id, kind: 'photo' })),
      ...rows.filter((r) => r.exportedScreen).map((r) => ({ file: `captures/${r.exportedScreen}`, sha256: r.screenSha256, eventId: r.event.id, kind: 'screen' }))
    ]
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  return {
    ok: true,
    dir: outDir,
    count: rows.length,
    reportPath: path.join(outDir, 'report.html'),
    csvPath: path.join(outDir, 'records.csv')
  };
}

module.exports = { exportRecords, escapeHtml, sanitizeFileName, buildReportHtml, typeDisplay };
