'use strict';

(function () {
  const api = window.lyteclass;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clone = (obj) => JSON.parse(JSON.stringify(obj));
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad2 = (n) => String(n).padStart(2, '0');

  const DAY_NAMES = { 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 0: '周日' };
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

  function fmtDateKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function fmtDateTime(ts) {
    const d = new Date(ts);
    return `${fmtDateKey(ts)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function fmtTime(ts) {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function fmtClock(ts) {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function fmtRemain(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    if (m >= 60) return `${Math.floor(m / 60)} 小时 ${m % 60} 分钟`;
    return `${pad2(m)}:${pad2(s)}`;
  }
  function fmtNextWhen(ts) {
    const now = new Date();
    const d = new Date(ts);
    if (fmtDateKey(ts) === fmtDateKey(now.getTime())) return '今天';
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    if (fmtDateKey(ts) === fmtDateKey(tomorrow)) return '明天';
    return `${d.getMonth() + 1}月${d.getDate()}日 ${DAY_NAMES[d.getDay()]}`;
  }
  function fmtIsoDate(iso) {
    if (!iso) return '尚未修改';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '尚未修改';
    return fmtDateTime(d.getTime());
  }

  const ICON_PATHS = {
    dashboard: '<rect height="7" rx="1" width="7" x="3" y="3"></rect><rect height="7" rx="1" width="7" x="14" y="3"></rect><rect height="7" rx="1" width="7" x="14" y="14"></rect><rect height="7" rx="1" width="7" x="3" y="14"></rect>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle>',
    cameraOff: '<path d="M1 1l22 22"></path><path d="M21 21H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3m3-3h6l2 3h4a2 2 0 0 1 2 2v9.34"></path><path d="M9.5 13.5a3 3 0 0 0 5 2"></path>',
    sliders: '<line x1="4" x2="4" y1="21" y2="14"></line><line x1="4" x2="4" y1="10" y2="3"></line><line x1="12" x2="12" y1="21" y2="12"></line><line x1="12" x2="12" y1="8" y2="3"></line><line x1="20" x2="20" y1="21" y2="16"></line><line x1="20" x2="20" y1="12" y2="3"></line><line x1="1" x2="7" y1="14" y2="14"></line><line x1="9" x2="15" y1="8" y2="8"></line><line x1="17" x2="23" y1="16" y2="16"></line>',
    monitor: '<rect height="14" rx="1" width="20" x="2" y="3"></rect><line x1="8" x2="16" y1="21" y2="21"></line><line x1="12" x2="12" y1="17" y2="21"></line>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline>',
    shieldAlert: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><line x1="12" x2="12" y1="8" y2="12"></line><line x1="12" x2="12.01" y1="16" y2="16"></line>',
    search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" x2="16.65" y1="21" y2="16.65"></line>',
    lock: '<rect height="11" rx="1" width="18" x="3" y="11"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>',
    help: '<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" x2="12.01" y1="17" y2="17"></line>',
    x: '<path d="M18 6 6 18M6 6l12 12"></path>',
    clock: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
    history: '<path d="M3 3v5h5"></path><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"></path><polyline points="12 7 12 12 15 14"></polyline>',
    calendar: '<rect height="18" rx="1" width="18" x="3" y="4"></rect><line x1="16" x2="16" y1="2" y2="6"></line><line x1="8" x2="8" y1="2" y2="6"></line><line x1="3" x2="21" y1="10" y2="10"></line>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" x2="12" y1="15" y2="3"></line>',
    image: '<rect height="18" rx="1" width="18" x="3" y="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline>',
    trash: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
    chevronDown: '<path d="m6 9 6 6 6-6"></path>',
    chevronLeft: '<path d="m15 18-6-6 6-6"></path>',
    chevronRight: '<path d="m9 18 6-6-6-6"></path>',
    plus: '<line x1="12" x2="12" y1="5" y2="19"></line><line x1="5" x2="19" y1="12" y2="12"></line>',
    alert: '<circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="8" y2="12"></line><line x1="12" x2="12.01" y1="16" y2="16"></line>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
    info: '<circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="16" y2="12"></line><line x1="12" x2="12.01" y1="8" y2="8"></line>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>',
    play: '<polygon points="6 3 20 12 6 21 6 3"></polygon>',
    pause: '<circle cx="12" cy="12" r="10"></circle><line x1="10" x2="10" y1="15" y2="9"></line><line x1="14" x2="14" y1="15" y2="9"></line>',
    power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path><line x1="12" x2="12" y1="2" y2="12"></line>',
    refresh: '<polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path><polyline points="12 7 12 12 15 14"></polyline>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path><line x1="2" x2="22" y1="2" y2="22"></line>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
    desktop: '<rect height="14" rx="1" width="20" x="2" y="3"></rect><line x1="8" x2="16" y1="21" y2="21"></line><line x1="12" x2="12" y1="17" y2="21"></line>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline>',
    check: '<polyline points="20 6 9 17 4 12"></polyline>',
    undo: '<path d="M9 14 4 9l5-5"></path><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"></path>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" x2="8" y1="13" y2="13"></line><line x1="16" x2="8" y1="17" y2="17"></line>',
    arrowRight: '<line x1="5" x2="19" y1="12" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline>',
    arrowLeft: '<line x1="19" x2="5" y1="12" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" x2="21" y1="14" y2="3"></line>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>'
  };

  function icon(name, cls = 'w-4 h-4') {
    return `<svg class="${cls}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
  }

  const state = {
    data: null,
    route: 'dashboard',
    records: {
      query: { date: 'today', type: 'all', keyword: '', page: 1, pageSize: 4 },
      result: null,
      loading: false,
      error: null,
      requestSeq: 0,
      initialized: false,
      searchTimer: null,
      refreshTimer: null,
      selected: new Set()
    },
    scheduleDraft: null,
    scheduleDirty: false,
    settingsDraft: null,
    settingsDirty: false,
    eventCache: new Map(),
    modal: null,
    modalTimers: [],
    lockVisible: false,
    notifOpen: false
  };

  // ---------- Toast ----------

  function toast(message, type = 'info') {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast-item pointer-events-auto';
    const iconName = type === 'success' ? 'checkCircle' : type === 'error' || type === 'warn' ? 'alert' : 'info';
    const color = type === 'success' ? 'text-secondary-fixed' : type === 'error' ? 'text-error-container' : type === 'warn' ? 'text-[#fcd34d]' : 'text-inverse-primary';
    el.innerHTML = `<span class="${color} shrink-0">${icon(iconName, 'w-4 h-4')}</span><span class="break-all leading-relaxed"></span>`;
    el.lastElementChild.textContent = message;
    root.appendChild(el);
    while (root.children.length > 3) root.firstElementChild.remove();
    setTimeout(() => { el.remove(); }, type === 'error' ? 5200 : 3400);
  }

  // ---------- Modal core ----------

  function clearModalTimers() {
    for (const t of state.modalTimers) clearInterval(t);
    state.modalTimers = [];
  }

  function closeModal() {
    clearModalTimers();
    const root = $('#modal-root');
    if (root) root.innerHTML = '';
    state.modal = null;
  }

  function openModalHtml(html, { closable = true, onClose = null } = {}) {
    closeModal();
    const root = $('#modal-root');
    root.innerHTML = html;
    state.modal = { closable, onClose };
    const backdrop = root.firstElementChild;
    if (backdrop) {
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop && closable) {
          const cb = onClose;
          closeModal();
          if (cb) cb();
        }
      });
    }
  }

  function modalShell({ title, iconName = 'shield', iconClass = 'bg-primary-fixed/70 border-primary/20 text-primary', body, width = 'max-w-[440px]', closable = true }) {
    return `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card ${width}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#e2e8f0]">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-8 h-8 rounded-sm ${iconClass} border flex items-center justify-center shrink-0">${icon(iconName, 'w-4 h-4')}</div>
            <h1 class="text-headline-sm font-headline-sm text-on-surface truncate">${esc(title)}</h1>
          </div>
          ${closable ? `<button type="button" data-modal-close aria-label="关闭" class="w-8 h-8 rounded-sm flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors">${icon('x', 'w-4 h-4')}</button>` : ''}
        </div>
        ${body}
      </div>
    </div>`;
  }

  // ---------- Admin verification modal ----------

  const AUTH_PURPOSES = {
    disable: {
      title: '临时关闭监控 - 管理员验证',
      description: '请输入管理员密码以临时暂停监控（暂停期间将不触发提醒与抓拍）',
      confirmText: '验证并临时关闭',
      iconName: 'lock',
      tone: 'primary',
      showDuration: true
    },
    lockscreen: {
      title: '紧急锁屏 - 管理员验证',
      description: '请输入管理员密码以确认执行紧急锁屏，操作将被记录至系统审计日志。',
      confirmText: '验证并锁屏',
      iconName: 'lock',
      tone: 'primary'
    },
    quit: {
      title: '退出监控终端 - 管理员验证',
      description: '退出后将停止行为检测、顶部提醒与摄像头抓拍，托盘图标也会消失。请输入管理员密码确认退出。',
      confirmText: '验证并退出',
      iconName: 'power',
      tone: 'danger'
    },
    'delete-many': {
      title: '批量清除记录 - 管理员验证',
      description: '将删除所选记录及其对应的加密抓拍照片与屏幕截图，删除后无法恢复，操作会写入系统审计日志。',
      confirmText: '验证并批量清除',
      iconName: 'trash',
      tone: 'danger'
    },
    delete: {
      title: '删除抓拍记录 - 管理员验证',
      description: '删除后该条记录及对应的加密抓拍照片与屏幕截图将无法恢复，操作会写入系统审计日志。',
      confirmText: '验证并删除',
      iconName: 'trash',
      tone: 'danger'
    }
  };

  function openAuthModal(purpose, options = {}) {
    const cfg = { ...AUTH_PURPOSES[purpose], ...options };
    const warningHtml = options.warningHtml || '';
    const body = `<form class="px-6 py-5 space-y-5" id="auth-form" novalidate>
      <p class="text-body-md font-body-md text-on-surface-variant leading-relaxed">${esc(cfg.description)}</p>
      ${warningHtml}
      <div class="space-y-1.5">
        <label class="block font-label-lg text-label-lg text-on-surface" for="auth-password">管理员密码</label>
        <div class="relative">
          <input id="auth-password" class="w-full h-9 pl-3 pr-10 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary-container focus:border-primary-container transition-all" placeholder="请输入管理员密码" type="password" autocomplete="off" maxlength="64">
          <button aria-label="显示或隐藏密码" class="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-sm flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors" id="auth-toggle-pw" type="button">${icon('eye', 'w-4 h-4')}</button>
        </div>
      </div>
      ${cfg.showDuration ? `<div class="space-y-1.5">
        <label class="block font-label-lg text-label-lg text-on-surface" for="auth-duration">临时关闭时长</label>
        <div class="relative">
          <select class="w-full h-9 pl-3 pr-9 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] font-body-md text-body-md text-on-surface appearance-none focus:outline-none focus:ring-1 focus:ring-primary-container focus:border-primary-container transition-all cursor-pointer" id="auth-duration">
            <option value="15m">15分钟</option>
            <option value="30m" selected>30分钟</option>
            <option value="1h">1小时</option>
            <option value="reboot">直到下次开机</option>
          </select>
          <span class="w-4 h-4 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">${icon('chevronDown', 'w-4 h-4')}</span>
        </div>
      </div>` : ''}
      <div id="auth-error" class="hidden items-start gap-2 text-label-md font-label-md text-error leading-relaxed"></div>
      <div class="flex items-center justify-end gap-2 pt-2">
        <button class="px-4 py-1.5 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] font-label-lg text-label-lg text-on-surface hover:bg-surface-container-low active:scale-95 transition-all" data-modal-close type="button">取消</button>
        <button class="px-4 py-1.5 rounded-sm ${cfg.tone === 'danger' ? 'bg-error border-error hover:opacity-90' : 'bg-primary-container border-primary hover:bg-primary'} border font-label-lg text-label-lg text-on-primary shadow-sm active:scale-95 transition-all flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed" id="auth-submit" type="submit">
          ${icon(cfg.iconName === 'trash' ? 'trash' : 'shield', 'w-4 h-4')}<span id="auth-submit-text">${esc(cfg.confirmText)}</span>
        </button>
      </div>
    </form>`;
    openModalHtml(modalShell({
      title: cfg.title,
      iconName: cfg.iconName === 'power' ? 'power' : cfg.iconName === 'trash' ? 'trash' : 'lock',
      iconClass: cfg.tone === 'danger' ? 'bg-error-container/70 border-error/20 text-error' : 'bg-primary-fixed/70 border-primary/20 text-primary',
      body
    }));

    const form = $('#auth-form');
    const pwd = $('#auth-password');
    const errBox = $('#auth-error');
    const submit = $('#auth-submit');
    const submitText = $('#auth-submit-text');
    let lockTimer = null;

    function showError(message) {
      errBox.classList.remove('hidden');
      errBox.classList.add('flex');
      errBox.innerHTML = `<span class="shrink-0 mt-[1px]">${icon('alert', 'w-3.5 h-3.5')}</span><span class="auth-error-text"></span>`;
      errBox.querySelector('.auth-error-text').textContent = message;
      pwd.classList.add('border-error');
      pwd.classList.remove('border-[#e2e8f0]');
    }
    function clearError() {
      errBox.classList.add('hidden');
      errBox.classList.remove('flex');
      errBox.innerHTML = '';
      pwd.classList.remove('border-error');
      pwd.classList.add('border-[#e2e8f0]');
      if (lockTimer) {
        clearInterval(lockTimer);
        lockTimer = null;
        state.modalTimers = state.modalTimers.filter((t) => t !== lockTimer);
      }
    }
    function startLockCountdown(seconds, prefix) {
      let remain = Math.max(1, Number(seconds) || 60);
      const base = prefix || '尝试次数过多';
      submit.disabled = true;
      const tick = () => {
        showError(`${base}，请在 ${remain} 秒后重试`);
        if (remain <= 0) {
          clearInterval(lockTimer);
          lockTimer = null;
          submit.disabled = false;
          clearError();
          pwd.focus();
          return;
        }
        remain -= 1;
      };
      tick();
      lockTimer = setInterval(tick, 1000);
      state.modalTimers.push(lockTimer);
    }

    $('#auth-toggle-pw').addEventListener('click', () => {
      const show = pwd.type === 'password';
      pwd.type = show ? 'text' : 'password';
      $('#auth-toggle-pw').innerHTML = icon(show ? 'eyeOff' : 'eye', 'w-4 h-4');
      pwd.focus();
    });
    pwd.addEventListener('input', clearError);
    pwd.focus();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      clearError();
      const password = pwd.value;
      if (!password) {
        showError('请输入管理员密码');
        pwd.focus();
        return;
      }
      const original = submitText.textContent;
      submit.disabled = true;
      submitText.textContent = '验证中...';
      let res;
      try {
        if (purpose === 'disable') res = await api.disable({ password, duration: $('#auth-duration').value });
        else if (purpose === 'lockscreen') res = await api.lockScreen({ password });
        else if (purpose === 'quit') res = await api.quit({ password });
        else if (purpose === 'delete') res = await api.deleteRecord({ id: options.recordId, password });
        else if (purpose === 'delete-many') res = await api.deleteRecords({ ids: options.ids || [], password });
        else res = { ok: false, error: '未知操作' };
      } catch (err) {
        res = { ok: false, error: err.message || '操作失败，请重试' };
      }
      submitText.textContent = original;
      if (!res || !res.ok) {
        submit.disabled = false;
        if (res && res.locked) {
          startLockCountdown(res.lockSeconds || 60, (res.error || '').includes('锁定') ? '尝试次数过多' : null);
        } else {
          showError((res && res.error) || '验证失败，请重试');
          pwd.select();
        }
        return;
      }
      closeModal();
      if (purpose === 'disable') {
        if (res.state) applyState(res.state);
        const m = res.state && res.state.status;
        if (m && m.disabledUntilReboot) toast('监控已临时关闭，直到下次开机前保持关闭', 'warn');
        else if (m && m.disabledUntil) toast(`监控已临时关闭，将于 ${fmtClock(m.disabledUntil)} 自动恢复`, 'warn');
        else toast('监控已临时关闭', 'warn');
      } else if (purpose === 'lockscreen') {
        if (res.osLocked) toast('已发送系统锁屏指令', 'success');
      } else if (purpose === 'delete') {
        if (res.state) applyState(res.state);
        toast('记录已删除', 'success');
        if (state.route === 'records') loadRecords({ silent: true });
      } else if (purpose === 'delete-many') {
        if (res.state) applyState(res.state);
        state.records.selected.clear();
        toast(`已批量清除 ${res.deleted || 0} 条记录`, 'success');
        if (state.route === 'records') loadRecords({ silent: true });
      } else if (purpose === 'quit') {
        // App is quitting.
      }
    });
  }

  function openDisableModal() {
    if (state.data && state.data.status.tempDisabled) {
      resumeMonitoring();
      return;
    }
    openAuthModal('disable');
  }
  function openLockModal() { openAuthModal('lockscreen'); }
  function openQuitModal() { openAuthModal('quit'); }
  function openDeleteModal(evt) {
    if (!evt) return;
    openAuthModal('delete', {
      recordId: evt.id,
      warningHtml: `<div class="p-3 rounded-sm bg-error-container/40 border border-error/20 text-body-sm font-body-sm text-on-error-container break-all">即将删除：<strong>${esc(evt.title)}</strong><br><span class="text-label-md">${esc(fmtDateTime(evt.ts))} · ${esc(evt.terminal || '')}</span></div>`
    });
  }
  function openBatchDeleteModal() {
    const ids = [...state.records.selected];
    if (!ids.length) {
      toast('请先勾选要清除的记录', 'info');
      return;
    }
    const preview = ids.slice(0, 3)
      .map((id) => state.eventCache.get(id))
      .filter(Boolean)
      .map((e) => `${esc(fmtDateTime(e.ts))} · ${esc(e.title)}`)
      .join('<br>');
    openAuthModal('delete-many', {
      ids,
      warningHtml: `<div class="p-3 rounded-sm bg-error-container/40 border border-error/20 text-body-sm font-body-sm text-on-error-container break-all">即将批量清除 <strong>${ids.length}</strong> 条记录及其加密照片与屏幕截图${preview ? `<br><span class="text-label-md">${preview}${ids.length > 3 ? '<br>…' : ''}</span>` : ''}</div>`
    });
  }

  // ---------- Change password modal ----------

  function openChangePasswordModal() {
    const body = `<form class="px-6 py-5 space-y-4" id="cp-form" novalidate>
      <p class="text-body-md font-body-md text-on-surface-variant leading-relaxed">修改后请妥善保管新密码。管理员密码使用 scrypt 加盐哈希保存，不会以明文写入磁盘。</p>
      <div class="space-y-1.5">
        <label class="field-label" for="cp-current">当前管理员密码</label>
        <input id="cp-current" class="input" type="password" autocomplete="off" maxlength="64" placeholder="请输入当前密码">
      </div>
      <div class="space-y-1.5">
        <label class="field-label" for="cp-new">新密码</label>
        <input id="cp-new" class="input" type="password" autocomplete="off" maxlength="64" placeholder="8–64 位，需同时包含字母和数字">
      </div>
      <div class="space-y-1.5">
        <label class="field-label" for="cp-confirm">确认新密码</label>
        <input id="cp-confirm" class="input" type="password" autocomplete="off" maxlength="64" placeholder="请再次输入新密码">
      </div>
      <div id="cp-error" class="hidden items-start gap-2 text-label-md font-label-md text-error leading-relaxed"></div>
      <div class="flex items-center justify-end gap-2 pt-2">
        <button type="button" class="btn-secondary" data-modal-close>取消</button>
        <button type="submit" id="cp-submit" class="btn-primary"><span id="cp-submit-text">更新密码</span></button>
      </div>
    </form>`;
    openModalHtml(modalShell({ title: '修改管理员密码', iconName: 'key', body }));
    const form = $('#cp-form');
    const errBox = $('#cp-error');
    const submit = $('#cp-submit');
    const showErr = (msg) => {
      errBox.classList.remove('hidden');
      errBox.classList.add('flex');
      errBox.innerHTML = `<span class="shrink-0 mt-[1px]">${icon('alert', 'w-3.5 h-3.5')}</span><span></span>`;
      errBox.lastElementChild.textContent = msg;
    };
    ['#cp-current', '#cp-new', '#cp-confirm'].forEach((sel) => $(sel).addEventListener('input', () => {
      errBox.classList.add('hidden');
      errBox.classList.remove('flex');
    }));
    $('#cp-current').focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = $('#cp-current').value;
      const newPassword = $('#cp-new').value;
      const confirmPassword = $('#cp-confirm').value;
      if (!currentPassword) return showErr('请输入当前管理员密码');
      if (newPassword.length < 8) return showErr('新密码至少需要 8 位字符');
      if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) return showErr('新密码需同时包含字母和数字');
      if (newPassword !== confirmPassword) return showErr('两次输入的新密码不一致');
      if (newPassword === currentPassword) return showErr('新密码不能与当前密码相同');
      submit.disabled = true;
      $('#cp-submit-text').textContent = '更新中...';
      let res;
      try {
        res = await api.changePassword({ currentPassword, newPassword, confirmPassword });
      } catch (err) {
        res = { ok: false, error: err.message || '修改失败' };
      }
      submit.disabled = false;
      $('#cp-submit-text').textContent = '更新密码';
      if (!res || !res.ok) return showErr((res && res.error) || '密码修改失败');
      closeModal();
      toast('管理员密码已更新', 'success');
    });
  }

  // ---------- Help / privacy modal ----------

  function openHelpModal() {
    const s = state.data.status;
    const sections = [
      ['shield', '监控范围', '仅监测创建/修改文件、打开文件或文件夹、启动应用程序，以及 U 盘等新存储设备接入。'],
      ['eyeOff', '明确排除', '不安装键盘钩子，不记录鼠标移动或键盘输入内容，不截取屏幕画面，也不向任何远程服务器上传数据。'],
      ['bell', '可见与告知', '监控运行期间，界面顶部与任务栏托盘持续显示状态；每次触发都会先在屏幕顶部弹出“你的行为已被记录”横幅，再调用摄像头抓拍。'],
      ['database', '本地加密存储', '抓拍照片与缩略图使用 AES-256-GCM 加密后保存在本机数据目录；索引与审计日志仅保存在本机，超过留存期会自动清理。'],
      ['key', '管理员密码', '管理员密码使用 scrypt 加盐哈希保存，不保存明文。临时关闭、紧急锁屏、退出、删除记录与修改密码均需验证，连续输错 5 次会锁定 60 秒。']
    ];
    const body = `<div class="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto">
      <div class="grid grid-cols-1 gap-3">
        ${sections.map(([ic, title, text]) => `<div class="flex items-start gap-3 p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
          <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface-container-low text-primary flex items-center justify-center shrink-0">${icon(ic, 'w-4 h-4')}</div>
          <div><div class="text-title-md font-title-md text-on-surface">${esc(title)}</div><p class="text-body-sm font-body-sm text-on-surface-variant mt-1 leading-relaxed">${esc(text)}</p></div>
        </div>`).join('')}
      </div>
      <div class="p-3.5 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm text-on-surface-variant leading-relaxed">
        <div class="text-title-md font-title-md text-on-surface mb-1">数据与版本</div>
        版本 v${esc(s.version)} · 数据目录：<span class="break-all">${esc(s.dataDir)}</span><br>
        存储保护：${s.keyProtection === 'safeStorage' ? '照片密钥由系统安全存储（DPAPI / Keychain）保护' : '照片密钥保存在本机受限权限文件中'}
      </div>
      <div class="flex items-center justify-between gap-2 pt-1">
        <button type="button" class="btn-secondary btn-sm" data-action="help-open-data">${icon('folder', 'w-4 h-4')}打开数据目录</button>
        <button type="button" class="btn-primary btn-sm" data-modal-close>知道了</button>
      </div>
    </div>`;
    openModalHtml(modalShell({ title: '使用说明与隐私合规', iconName: 'shield', body, width: 'max-w-[560px]' }));
  }

  // ---------- Setup (first run) ----------

  function showSetupModal() {
    const root = $('#setup-root');
    const warnings = (state.data && state.data.warnings) || [];
    root.innerHTML = `<div class="fixed inset-0 z-[70] bg-on-surface/50 flex items-center justify-center p-4 overflow-y-auto">
      <div class="modal-card max-w-[540px] my-6" role="dialog" aria-modal="true" aria-label="LyteClass+ 初始化设置">
        <div class="flex items-center gap-3 px-6 pt-5 pb-4 border-b border-[#e2e8f0]">
          <div class="w-9 h-9 rounded-sm bg-primary-container text-on-primary flex items-center justify-center shrink-0 border border-primary">${icon('shield', 'w-4 h-4')}</div>
          <div>
            <h1 class="text-headline-sm font-headline-sm text-on-surface">LyteClass+ 初始化设置</h1>
            <p class="text-label-md font-label-md text-on-surface-variant mt-0.5">首次使用需确认隐私合规并设置管理员密码</p>
          </div>
        </div>
        <form id="setup-form" class="px-6 py-5 space-y-4" novalidate>
          <div class="p-3.5 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface-variant leading-relaxed">
            <div class="flex items-center gap-2 text-title-md font-title-md text-on-surface mb-1.5">${icon('info', 'w-4 h-4 text-primary')}使用前请确认</div>
            本软件仅用于<strong class="text-on-surface">已取得学生及监护人肖像权使用同意</strong>的课堂设备管理。监控运行期间，界面与托盘持续显示状态；每次抓拍前都会先在屏幕顶部弹出提醒，再调用摄像头。软件不会记录鼠标移动与键盘输入内容，照片仅加密保存在本机。
          </div>
          ${warnings.length ? `<div class="p-3 rounded-sm bg-[#fffbeb] border border-[#f59e0b]/40 text-body-sm text-[#92400e] leading-relaxed">${warnings.map((w) => `<div>· ${esc(w)}</div>`).join('')}</div>` : ''}
          <label class="flex items-start gap-3 p-3.5 rounded-sm border border-[#e2e8f0] bg-surface hover:bg-surface-container-low/60 cursor-pointer">
            <input id="setup-consent" type="checkbox" class="mt-0.5 w-4 h-4 rounded-sm text-primary-container border-outline focus:ring-primary-container">
            <span class="text-body-sm font-body-sm text-on-surface leading-relaxed">我已逐一核对并取得全班学生及监护人的<strong>肖像权使用同意</strong>，并已向学生明确告知监控时段、监控范围、顶部提醒与摄像头抓拍方式。</span>
          </label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <label class="field-label" for="setup-password">设置管理员密码</label>
              <input id="setup-password" class="input" type="password" autocomplete="new-password" maxlength="64" placeholder="8–64 位，含字母和数字">
            </div>
            <div class="space-y-1.5">
              <label class="field-label" for="setup-confirm">确认管理员密码</label>
              <input id="setup-confirm" class="input" type="password" autocomplete="new-password" maxlength="64" placeholder="请再次输入">
            </div>
          </div>
          <p class="text-label-md font-label-md text-on-surface-variant">管理员密码用于临时关闭监控、紧急锁屏、退出、删除记录与修改策略；密码以 scrypt 加盐哈希保存，无法找回，请妥善保管。</p>
          <div id="setup-error" class="hidden items-start gap-2 text-label-md font-label-md text-error leading-relaxed"></div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
            <button type="submit" id="setup-submit" class="btn-primary"><span id="setup-submit-text">完成设置并启动监控</span></button>
          </div>
        </form>
      </div>
    </div>`;
    const form = $('#setup-form');
    const errBox = $('#setup-error');
    const submit = $('#setup-submit');
    const showErr = (msg) => {
      errBox.classList.remove('hidden');
      errBox.classList.add('flex');
      errBox.innerHTML = `<span class="shrink-0 mt-[1px]">${icon('alert', 'w-3.5 h-3.5')}</span><span></span>`;
      errBox.lastElementChild.textContent = msg;
    };
    ['#setup-consent', '#setup-password', '#setup-confirm'].forEach((sel) => $(sel).addEventListener('input', () => {
      errBox.classList.add('hidden');
      errBox.classList.remove('flex');
    }));
    $('#setup-password').focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const consentAccepted = $('#setup-consent').checked;
      const password = $('#setup-password').value;
      const confirmPassword = $('#setup-confirm').value;
      if (!consentAccepted) return showErr('请先勾选确认已取得肖像权使用同意并告知学生');
      if (password.length < 8) return showErr('管理员密码至少需要 8 位字符');
      if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return showErr('管理员密码需同时包含字母和数字');
      if (password !== confirmPassword) return showErr('两次输入的管理员密码不一致');
      submit.disabled = true;
      $('#setup-submit-text').textContent = '正在初始化...';
      let res;
      try {
        res = await api.completeSetup({ password, confirmPassword, consentAccepted });
      } catch (err) {
        res = { ok: false, error: err.message || '初始化失败' };
      }
      submit.disabled = false;
      $('#setup-submit-text').textContent = '完成设置并启动监控';
      if (!res || !res.ok) return showErr((res && res.error) || '初始化失败，请重试');
      state.data = res.state;
      root.innerHTML = '';
      applyState(state.data);
      renderRoute();
      toast('初始化完成，监控已按计划运行', 'success');
      if (res.state.status.statusCode === 'inactive') {
        setTimeout(() => toast('当前不在监控时段，将在下一个时段自动开始监控', 'info'), 500);
      }
    });
  }

  // ---------- Local lock screen ----------

  function showLockScreen() {
    state.lockVisible = true;
    const consoleLocked = Boolean(state.data && state.data.status && state.data.status.consoleLocked);
    const root = $('#lock-root');
    root.classList.remove('hidden');
    root.innerHTML = `<div class="fixed inset-0 z-[80] bg-inverse-surface/95 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-[400px] bg-surface-container-lowest border border-outline-variant rounded shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)] overflow-hidden">
        <div class="bg-primary-container text-on-primary px-6 py-5 flex items-center gap-3">
          <div class="w-10 h-10 rounded-sm bg-white/15 border border-white/25 flex items-center justify-center">${icon('lock', 'w-5 h-5')}</div>
          <div><div class="text-headline-sm font-headline-sm">${consoleLocked ? '控制页面已锁定' : '屏幕已锁定'}</div><div class="text-label-md opacity-80 mt-0.5">${consoleLocked ? 'LyteClass+ 控制页面锁定已启用' : 'LyteClass+ 紧急锁屏已启用'}</div></div>
        </div>
        <form id="lock-form" class="px-6 py-5 space-y-4" novalidate>
          <p class="text-body-sm font-body-sm text-on-surface-variant leading-relaxed">请输入管理员密码以解除锁定。锁定期间监控仍按原计划运行，顶部提醒与抓拍不受影响。</p>
          <div class="space-y-1.5">
            <label class="field-label" for="lock-password">管理员密码</label>
            <input id="lock-password" class="input" type="password" autocomplete="off" maxlength="64" placeholder="请输入管理员密码">
          </div>
          <div id="lock-error" class="hidden items-start gap-2 text-label-md font-label-md text-error leading-relaxed"></div>
          <button type="submit" id="lock-submit" class="btn-primary w-full"><span id="lock-submit-text">验证并解锁</span></button>
        </form>
      </div>
    </div>`;
    const form = $('#lock-form');
    const pwd = $('#lock-password');
    const errBox = $('#lock-error');
    const submit = $('#lock-submit');
    const showErr = (msg) => {
      errBox.classList.remove('hidden');
      errBox.classList.add('flex');
      errBox.innerHTML = `<span class="shrink-0 mt-[1px]">${icon('alert', 'w-3.5 h-3.5')}</span><span></span>`;
      errBox.lastElementChild.textContent = msg;
    };
    pwd.addEventListener('input', () => { errBox.classList.add('hidden'); errBox.classList.remove('flex'); });
    pwd.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pwd.value) return showErr('请输入管理员密码');
      submit.disabled = true;
      $('#lock-submit-text').textContent = '验证中...';
      let res;
      try { res = await api.unlockLocal({ password: pwd.value }); } catch (err) { res = { ok: false, error: err.message }; }
      // The main process broadcasts ui:hideLockScreen on success, which may already have removed the form.
      if (!form.isConnected) {
        if (res && res.ok) toast('已解除锁定', 'success');
        return;
      }
      submit.disabled = false;
      $('#lock-submit-text').textContent = '验证并解锁';
      if (!res || !res.ok) {
        showErr((res && res.error) || '验证失败');
        pwd.select();
        return;
      }
      hideLockScreen();
      toast('已解除锁定', 'success');
    });
  }
  function hideLockScreen() {
    state.lockVisible = false;
    const root = $('#lock-root');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  // ---------- State / header / router ----------

  function cacheEvents(list) {
    for (const evt of list || []) {
      if (evt && evt.id) state.eventCache.set(evt.id, evt);
    }
    if (state.eventCache.size > 400) {
      const keys = Array.from(state.eventCache.keys()).slice(0, state.eventCache.size - 300);
      for (const k of keys) state.eventCache.delete(k);
    }
  }

  function statusChipHtml(status) {
    const map = {
      running: ['hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border text-label-md font-label-md whitespace-nowrap bg-secondary-fixed/30 text-on-secondary-fixed-variant border-secondary/30', '本机终端在线'],
      paused: ['hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border text-label-md font-label-md whitespace-nowrap bg-[#fef3c7] text-[#92400e] border-[#f59e0b]/40', '监控已临时关闭'],
      inactive: ['hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border text-label-md font-label-md whitespace-nowrap bg-surface-container-low text-on-surface-variant border-[#e2e8f0]', '非监控时段'],
      setup: ['hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border text-label-md font-label-md whitespace-nowrap bg-surface-container-low text-on-surface-variant border-[#e2e8f0]', '等待初始化']
    };
    const [cls, text] = map[status] || map.setup;
    if (status === 'running') {
      return `<span class="${cls}"><span class="relative flex h-2 w-2"><span class="animate-ping absolute inline-flex h-full w-full rounded-sm bg-secondary opacity-75"></span><span class="relative inline-flex rounded-sm h-2 w-2 bg-secondary"></span></span>${text}</span>`;
    }
    const dot = status === 'paused' ? 'bg-[#d97706]' : 'bg-outline';
    return `<span class="${cls}"><span class="w-2 h-2 rounded-sm ${dot}"></span>${text}</span>`;
  }

  function updateHeader() {
    if (!state.data) return;
    const s = state.data.status;
    const chip = $('#header-status-chip');
    if (chip) {
      chip.className = statusChipHtml(s.statusCode).match(/^<span class="([^"]+)"/)[1];
      chip.innerHTML = statusChipHtml(s.statusCode).replace(/^<span[^>]*>|<\/span>$/g, '');
      chip.title = s.periodText;
    }
    const verifyText = $('#sidebar-verify-text');
    if (verifyText) verifyText.textContent = s.tempDisabled ? '恢复监控' : '管理员验证';
    const dot = $('#bell-dot');
    if (dot) dot.classList.toggle('hidden', !(s.today && s.today.reminders > 0));
  }

  function applyState(next) {
    if (!next || !next.status) return;
    state.data = next;
    if (next.recent) cacheEvents(next.recent);
    updateHeader();
    // 控制页面锁定以主进程状态为准：窗口重载/程序重启后仍保持锁定
    if (next.status.consoleLocked) {
      if (!state.lockVisible) showLockScreen();
    } else if (state.lockVisible) {
      hideLockScreen();
    }
    if (!next.status.setupComplete) {
      if (!$('#setup-form')) showSetupModal();
      return;
    }
    if (state.route === 'dashboard') renderDashboard();
    else if (state.route === 'records') {
      const el = $('#records-today-count');
      if (el) el.textContent = String(next.status.today.reminders);
      updateExportButton();
    } else if (state.route === 'settings') {
      refreshSettingsLiveBits();
    }
  }

  const ROUTE_TITLES = {
    dashboard: '监控主控制台',
    records: '抓拍记录与日志',
    schedule: '监控时段与规则',
    settings: '托盘与浮层设置'
  };

  function routeFromHash() {
    const m = /^#\/(dashboard|records|schedule|settings)/.exec(location.hash || '');
    return m ? m[1] : 'dashboard';
  }

  function navigate(route) {
    const target = `#/${route}`;
    if (location.hash === target) renderRoute();
    else location.hash = target;
  }

  function renderRoute() {
    const route = routeFromHash();
    state.route = route;
    document.title = `LyteClass+ 班级监控 - ${ROUTE_TITLES[route]}`;
    $$('#sidebar [data-route]').forEach((btn) => btn.classList.toggle('active', btn.dataset.route === route));
    closePopover();
    const view = $('#view');
    if (view) view.innerHTML = '';
    dashboardRenderKey = null;
    window.scrollTo(0, 0);
    if (!state.data) return;
    if (route === 'dashboard') renderDashboard();
    else if (route === 'records') renderRecordsPage();
    else if (route === 'schedule') { resetScheduleDraft(); renderSchedulePage(); }
    else if (route === 'settings') { resetSettingsDraft(); renderSettingsPage(); }
  }

  function openAllRecords() {
    state.records.query = { date: 'all', type: 'all', keyword: '', page: 1, pageSize: 4 };
    state.records.initialized = true;
    if (state.route === 'records') renderRecordsPage();
    else navigate('records');
  }

  function searchRecords(keyword) {
    state.records.query = { date: 'all', type: 'all', keyword: String(keyword || '').trim(), page: 1, pageSize: 4 };
    state.records.initialized = true;
    if (state.route === 'records') renderRecordsPage();
    else navigate('records');
  }

  async function resumeMonitoring() {
    let res;
    try { res = await api.resume(); } catch (err) { res = { ok: false, error: err.message }; }
    if (!res || !res.ok) {
      toast((res && res.error) || '恢复监控失败', 'error');
      return;
    }
    if (res.state) applyState(res.state);
    toast('监控已恢复运行', 'success');
  }

  async function handleManualCapture(btn) {
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `${icon('camera', 'w-4 h-4 text-primary')}抓拍中...`;
    }
    let res;
    try { res = await api.manualCapture(); } catch (err) { res = { ok: false, error: err.message }; }
    if (res && res.ok) {
      toast('已抓拍并加密保存到抓拍记录', 'success');
      if (res.state) applyState(res.state);
    } else {
      toast((res && res.error) || '摄像头抓拍失败', 'error');
      if (btn && btn.isConnected) {
        btn.disabled = false;
        btn.innerHTML = `${icon('camera', 'w-4 h-4 text-primary')}立即抓拍`;
      }
    }
  }

  // ---------- Dashboard ----------

  function dashboardTag(evt) {
    if (evt.type === 'app_open') return { label: '应用启动', cls: 'bg-primary-container text-on-primary' };
    if (evt.type === 'file_create' || evt.type === 'folder_create' || evt.type === 'file_modify') return { label: '文件操作', cls: 'bg-tertiary-container text-on-tertiary-container' };
    if (evt.type === 'file_open' || evt.type === 'folder_open') return { label: '文件访问', cls: 'bg-[#fef3c7] text-[#92400e]' };
    if (evt.type === 'manual') return { label: '手动抓拍', cls: 'bg-surface-container text-on-surface' };
    return { label: '系统操作', cls: 'bg-surface-container text-on-surface' };
  }

  function dashboardTitle(evt) {
    const t = evt.title || '';
    if (evt.type === 'app_open') return `打开应用：${t.replace(/^打开了\s*/, '')}`;
    if (evt.type === 'file_create') return `新建文件：${evt.target || t}`;
    if (evt.type === 'folder_create') return `新建文件夹：${evt.target || t}`;
    if (evt.type === 'file_modify') return `修改文件：${evt.target || t}`;
    if (evt.type === 'file_open') return `打开文件：${evt.target || t}`;
    if (evt.type === 'folder_open') return `打开文件夹：${evt.target || t}`;
    if (evt.type === 'manual') return '管理员手动抓拍';
    return t;
  }

  let dashboardRenderKey = null;

  function renderDashboard() {
    const view = $('#view');
    if (!view || !state.data) return;
    const { settings, status: s, recent } = state.data;
    // 状态广播（每次检测/抓拍/定时 tick）都会触发重绘；只有可见内容变化时才重建主控制台 DOM，
    // 避免整页 innerHTML 反复重建导致缩略图闪烁和动画重启。
    const renderKey = JSON.stringify([
      settings,
      { ...s, now: 0 },
      (recent || []).map((e) => [e.id, e.captured, e.captureError, e.screenshot, e.thumbDataUrl || '', e.screenThumbDataUrl || ''])
    ]);
    if (renderKey === dashboardRenderKey) {
      const syncEl = $('#dashboard-sync-time');
      if (syncEl) syncEl.textContent = fmtTime(s.now);
      return;
    }
    dashboardRenderKey = renderKey;
    const c = settings.classInfo;
    const allSigned = c.consentSigned >= c.totalStudents;
    const rules = settings.rules;
    const enabledCount = [rules.fileChanges, rules.fileOpen, rules.appLaunch, rules.systemOps].filter(Boolean).length;
    const rulesText = enabledCount === 4 ? '仅监控文件与应用操作，已排除键鼠移动' : `已启用 ${enabledCount} 项监控规则，已排除键鼠移动`;

    let badge = '';
    if (s.statusCode === 'running') {
      badge = `<div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm bg-secondary-fixed/30 text-on-secondary-fixed-variant border border-secondary/30">
        <span class="relative flex h-2 w-2"><span class="animate-ping absolute inline-flex h-full w-full rounded-sm bg-secondary opacity-75"></span><span class="relative inline-flex rounded-sm h-2 w-2 bg-secondary"></span></span>
        <span class="text-label-lg font-label-lg font-semibold">监控系统运行中</span></div>`;
    } else if (s.statusCode === 'paused') {
      badge = `<div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm bg-[#fef3c7] text-[#92400e] border border-[#f59e0b]/40">
        <span class="w-2 h-2 rounded-sm bg-[#d97706]"></span><span class="text-label-lg font-label-lg font-semibold">监控已临时关闭</span></div>`;
    } else if (s.statusCode === 'inactive') {
      badge = `<div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm bg-surface-container-low text-on-surface-variant border border-[#e2e8f0]">
        <span class="w-2 h-2 rounded-sm bg-outline"></span><span class="text-label-lg font-label-lg font-semibold">当前为非监控时段</span></div>`;
    } else {
      badge = `<div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm bg-surface-container-low text-on-surface-variant border border-[#e2e8f0]">
        <span class="w-2 h-2 rounded-sm bg-outline"></span><span class="text-label-lg font-label-lg font-semibold">等待完成初始化</span></div>`;
    }

    let statusNote = '';
    if (s.statusCode === 'paused') {
      const until = s.disabledUntilReboot ? '将保持关闭直到下次开机。' : `剩余 ${fmtRemain(s.disabledRemainingMs)}，将于 ${fmtClock(s.disabledUntil)} 自动恢复。`;
      statusNote = `<div class="flex items-start gap-2 p-3 rounded-sm bg-[#fffbeb] border border-[#f59e0b]/35 text-body-sm font-body-sm text-[#92400e] leading-relaxed">
        <span class="shrink-0 mt-[1px]">${icon('pause', 'w-4 h-4')}</span><span>暂停期间不会记录文件/应用操作，也不会调用摄像头。${esc(until)}</span></div>`;
    } else if (s.statusCode === 'inactive') {
      const nextText = s.nextWindow ? `下一时段：${esc(s.nextWindow.label)} ${fmtNextWhen(s.nextWindow.at)} ${esc(s.nextWindow.start)} - ${esc(s.nextWindow.end)}。` : '请检查监控时段设置。';
      statusNote = `<div class="flex items-start gap-2 p-3 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface-variant leading-relaxed">
        <span class="shrink-0 mt-[1px]">${icon('info', 'w-4 h-4 text-primary')}</span><span>当前不在监控时段，行为检测与抓拍已暂停。${nextText}</span></div>`;
    }

    const consentNote = allSigned
      ? `已签署肖像权同意书学生核对状态：<strong class="text-on-surface font-semibold">全班 ${c.consentSigned}/${c.totalStudents} 人已核对签署</strong>`
      : `已签署肖像权同意书学生核对状态：<strong class="text-[#92400e] font-semibold">已核对 ${c.consentSigned}/${c.totalStudents} 人，请及时核对</strong>`;

    let recentHtml = '';
    if (!recent || recent.length === 0) {
      recentHtml = `<div class="p-10 flex flex-col items-center text-center gap-3">
        <div class="w-14 h-14 rounded-sm bg-surface-container-low border border-[#e2e8f0] flex items-center justify-center text-primary">${icon('camera', 'w-7 h-7')}</div>
        <div><h3 class="text-title-lg font-title-lg text-on-surface">暂无抓拍与触发记录</h3>
        <p class="text-body-sm font-body-sm text-on-surface-variant mt-1">监控运行期间，检测到受控操作后会在此显示最近记录。</p></div>
        <button type="button" data-action="open-schedule" class="btn-secondary btn-sm">${icon('sliders', 'w-4 h-4')}查看监控时段与规则</button>
      </div>`;
    } else {
      recentHtml = `<div class="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">${recent.map((evt) => {
        const tag = dashboardTag(evt);
        const thumbSrc = evt.thumbDataUrl || evt.screenThumbDataUrl || '';
        const thumb = thumbSrc
          ? `<img alt="抓拍缩略图" class="w-full h-full object-cover" src="${esc(thumbSrc)}">`
          : `<div class="w-full h-full flex flex-col items-center justify-center gap-1.5 text-outline bg-surface-container-low">${icon('cameraOff', 'w-6 h-6')}<span class="text-label-md font-label-md">未抓拍照片</span></div>`;
        return `<article class="bg-surface-container-lowest border border-[#e2e8f0] rounded overflow-hidden hover:border-primary/60 transition-colors duration-150 group cursor-pointer" data-action="open-record" data-id="${esc(evt.id)}">
          <div class="aspect-video bg-surface-container-low relative overflow-hidden border-b border-[#e2e8f0]">
            ${thumb}
            <span class="absolute top-2 left-2 px-2 py-0.5 rounded-sm ${tag.cls} text-label-sm font-label-sm">${tag.label}</span>
          </div>
          <div class="p-3.5 space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-label-md font-label-md text-on-surface-variant">
              <span class="font-medium text-on-surface truncate">${esc(evt.terminal || c.terminalName)} · 本机</span>
              <span class="tabular-nums shrink-0">${fmtTime(evt.ts)}</span>
            </div>
            <p class="text-title-md font-title-md text-on-surface truncate" title="${esc(evt.title)}">${esc(dashboardTitle(evt))}</p>
          </div>
        </article>`;
      }).join('')}</div>`;
    }

    view.innerHTML = `<div class="flex flex-col gap-5">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 class="text-headline-md font-headline-md text-on-surface">监控主控制台</h1>
          <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">${esc(c.className)} · 实时终端状态与安全审计概览</p>
        </div>
        <div class="flex items-center gap-1.5 text-label-md font-label-md text-on-surface-variant">
          ${icon('clock', 'w-3.5 h-3.5')}<span>数据同步于 <span id="dashboard-sync-time">${fmtTime(s.now)}</span> · 每 10 秒自动刷新</span>
        </div>
      </div>

      <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded p-5">
        <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
          <div class="space-y-3 min-w-0">
            <div class="flex flex-wrap items-center gap-2.5">
              ${badge}
              <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-container-low text-on-surface border border-[#e2e8f0]">
                ${icon('moon', 'w-3.5 h-3.5 text-primary')}<span class="text-body-sm font-body-sm font-medium">${esc(s.periodText)}</span>
              </div>
            </div>
            <div class="flex items-start gap-2 text-body-md font-body-md text-on-surface-variant">
              <span class="shrink-0 mt-0.5">${icon(allSigned ? 'checkCircle' : 'alert', `w-4 h-4 ${allSigned ? 'text-secondary' : 'text-[#d97706]'}`)}</span>
              <span>${consentNote}</span>
            </div>
            ${statusNote}
          </div>
          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            ${s.tempDisabled
              ? `<button type="button" data-action="resume-monitor" class="btn-outline-primary">${icon('play', 'w-4 h-4')}恢复监控</button>`
              : `<button type="button" data-action="open-disable" class="btn-secondary"><span class="text-tertiary">${icon('power', 'w-4 h-4')}</span>临时关闭（需密码）</button>`}
            <button type="button" data-action="manual-capture" class="btn-secondary">${icon('camera', 'w-4 h-4 text-primary')}立即抓拍</button>
          </div>
        </div>
      </section>

      <section class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-surface-container-lowest border border-[#e2e8f0] rounded p-5 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <span class="text-label-lg font-label-lg text-on-surface-variant">今日触发提醒次数</span>
            ${icon('bell', 'w-4 h-4 text-tertiary')}
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-headline-lg font-headline-lg text-on-surface tabular-nums">${s.today.reminders}</span>
            <span class="text-body-md font-body-md text-on-surface-variant">次</span>
          </div>
          <div class="text-label-md font-label-md text-on-surface-variant flex items-center gap-1.5">
            <span class="inline-block w-1.5 h-1.5 rounded-sm bg-tertiary"></span>
            <span>${s.today.reminders > 0 ? '均已自动弹窗提醒' : '今日暂无触发提醒'}</span>
          </div>
        </div>
        <div class="bg-surface-container-lowest border border-[#e2e8f0] rounded p-5 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <span class="text-label-lg font-label-lg text-on-surface-variant">今日摄像头抓拍数</span>
            ${icon('camera', 'w-4 h-4 text-primary')}
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-headline-lg font-headline-lg text-on-surface tabular-nums">${s.today.captures}</span>
            <span class="text-body-md font-body-md text-on-surface-variant">张</span>
          </div>
          <div class="text-label-md font-label-md text-on-surface-variant flex items-center gap-1.5">
            <span class="inline-block w-1.5 h-1.5 rounded-sm bg-primary"></span>
            <span>本地加密存储，仅管理员可阅</span>
          </div>
          ${s.camera.lastError ? `<div class="text-label-md font-label-md text-[#92400e] truncate" title="${esc(s.camera.lastError)}">最近抓拍失败：${esc(s.camera.lastError)}</div>` : ''}
        </div>
        <div class="bg-surface-container-lowest border border-[#e2e8f0] rounded p-5 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <span class="text-label-lg font-label-lg text-on-surface-variant">当前监控规则</span>
            ${icon('shield', 'w-4 h-4 text-secondary')}
          </div>
          <div class="text-title-md font-title-md text-on-surface leading-snug">${esc(rulesText)}</div>
          <div class="text-label-md font-label-md text-on-secondary-container flex items-center gap-1.5">
            ${icon('check', 'w-3.5 h-3.5 shrink-0')}<span>低干扰合规模式已生效</span>
          </div>
        </div>
      </section>

      <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[#e2e8f0] flex items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <span class="text-primary">${icon('refresh', 'w-4 h-4')}</span>
            <h2 class="text-headline-sm font-headline-sm text-on-surface">最近抓拍与触发记录预览</h2>
          </div>
          <button type="button" data-action="open-all-records" class="inline-flex items-center gap-1 text-label-lg font-label-lg text-primary hover:text-on-primary-fixed-variant transition-colors">
            <span>查看全部记录</span>${icon('arrowRight', 'w-3.5 h-3.5')}
          </button>
        </div>
        ${recentHtml}
      </section>

      <p class="text-label-md font-label-md text-on-surface-variant text-center pb-2">所有记录仅保存在本机 · 不采集鼠标移动与键盘输入 · 每次抓拍前均会弹出顶部提醒</p>
    </div>`;
  }

  // ---------- Records page ----------

  function recordTag(evt) {
    const map = {
      app_open: ['打开应用', 'bg-error-container text-on-error-container border-error/20'],
      file_create: ['创建文件', 'bg-tertiary-fixed text-on-tertiary-fixed-variant border-tertiary-fixed-dim'],
      folder_create: ['创建文件夹', 'bg-tertiary-fixed text-on-tertiary-fixed-variant border-tertiary-fixed-dim'],
      file_modify: ['修改文件', 'bg-tertiary-fixed text-on-tertiary-fixed-variant border-tertiary-fixed-dim'],
      file_open: ['打开文件', 'bg-primary-fixed text-on-primary-fixed-variant border-primary/20'],
      folder_open: ['打开文件夹', 'bg-primary-fixed text-on-primary-fixed-variant border-primary/20'],
      system: ['系统操作', 'bg-[#fef3c7] text-[#92400e] border-[#f59e0b]/30'],
      manual: ['手动抓拍', 'bg-surface-container text-on-surface-variant border-[#e2e8f0]']
    };
    const [label, cls] = map[evt.type] || ['操作记录', 'bg-surface-container text-on-surface-variant border-[#e2e8f0]'];
    return { label, cls };
  }

  function recordTitleHtml(evt) {
    const target = esc(evt.target || '');
    const colorMap = {
      app_open: 'text-tertiary',
      file_create: 'text-primary', folder_create: 'text-primary', file_modify: 'text-primary',
      file_open: 'text-primary', folder_open: 'text-primary',
      system: 'text-[#92400e]', manual: 'text-on-surface'
    };
    const prefixMap = {
      file_create: '创建了 ', folder_create: '创建了文件夹 ', file_modify: '修改了 ',
      file_open: '打开了 ', folder_open: '打开了 ', app_open: '打开了 '
    };
    if (prefixMap[evt.type] && target) {
      return `${prefixMap[evt.type]}<span class="${colorMap[evt.type] || 'text-primary'} font-semibold">${target}</span>`;
    }
    if (evt.type === 'system' && target && String(evt.title || '').includes(evt.target)) {
      const parts = String(evt.title).split(evt.target);
      return `${esc(parts[0])}<span class="${colorMap.system} font-semibold">${target}</span>${esc(parts.slice(1).join(evt.target))}`;
    }
    return esc(evt.title || '');
  }

  function shortError(msg) {
    const s = String(msg || '');
    if (!s) return '';
    if (s.length <= 18) return s;
    return `${s.slice(0, 17)}…`;
  }

  function recordStatusHtml(evt) {
    if (evt.type === 'manual') {
      return `<div class="flex items-center gap-1.5 text-label-md font-label-md text-secondary">
        ${icon('checkCircle', 'w-4 h-4 shrink-0')}<span>管理员手动抓拍${evt.screenshot ? ' · 已截屏' : ''} · 已加密保存</span></div>`;
    }
    const prefix = evt.notified ? '已弹出顶部提醒' : '已记录';
    if (evt.captured && evt.screenshot) {
      return `<div class="flex items-center gap-1.5 text-label-md font-label-md text-secondary">
        ${icon('checkCircle', 'w-4 h-4 shrink-0')}<span>${prefix} + 已抓拍并截屏</span></div>`;
    }
    if (evt.captured) {
      const note = evt.screenshotError ? `（截屏失败：${shortError(evt.screenshotError)}）` : '（未截屏）';
      return `<div class="flex items-center gap-1.5 text-label-md font-label-md text-secondary" title="${esc(evt.screenshotError || '')}">
        ${icon('checkCircle', 'w-4 h-4 shrink-0')}<span>${prefix} + 已抓拍${esc(note)}</span></div>`;
    }
    if (evt.screenshot) {
      const note = evt.captureError === 'disabled' ? '（未启用摄像头）' : (evt.captureError ? `（摄像头未抓拍：${shortError(evt.captureError)}）` : '');
      return `<div class="flex items-center gap-1.5 text-label-md font-label-md text-secondary" title="${esc(evt.captureError || '')}">
        ${icon('checkCircle', 'w-4 h-4 shrink-0')}<span>${prefix} + 已截屏${esc(note)}</span></div>`;
    }
    let reason = '';
    if (evt.captureError === 'disabled') reason = '（未启用摄像头抓拍）';
    else if (evt.captureError) reason = `（${shortError(evt.captureError)}）`;
    return `<div class="flex items-center gap-1.5 text-label-md font-label-md text-[#92400e]" title="${esc(evt.captureError || '')}">
      ${icon('alert', 'w-4 h-4 shrink-0')}<span>${prefix} · 未抓拍${esc(reason)}</span></div>`;
  }

  function recordCardHtml(evt) {
    const tag = recordTag(evt);
    const time = fmtDateTime(evt.ts);
    const checked = state.records.selected.has(evt.id);
    const thumbSrc = evt.thumbDataUrl || evt.screenThumbDataUrl || '';
    const thumb = thumbSrc
      ? `<img alt="抓拍缩略图" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" src="${esc(thumbSrc)}">${!evt.thumbDataUrl ? '<span class="absolute top-2 left-2 px-1.5 py-0.5 rounded-sm bg-on-surface/80 text-on-primary text-label-sm font-label-sm">屏幕截图</span>' : ''}`
      : `<div class="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-inverse-surface text-on-primary/60">${icon('cameraOff', 'w-6 h-6')}<span class="text-label-sm font-label-sm">未抓拍照片</span></div>`;
    return `<article class="log-card bg-surface-container-lowest rounded border ${checked ? 'border-primary' : 'border-[#e2e8f0]'} p-4 hover:border-primary-container/50 transition-colors flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-1 min-w-0 w-full">
        <label class="flex items-center shrink-0 p-1.5 cursor-pointer" title="勾选后可批量清除">
          <input type="checkbox" class="records-check w-4 h-4 cursor-pointer" data-record-select="${esc(evt.id)}" aria-label="选择该记录" ${checked ? 'checked' : ''}>
        </label>
        <div class="relative w-full sm:w-48 aspect-video rounded-sm overflow-hidden border border-[#e2e8f0] shrink-0 cursor-pointer group bg-surface-container-low" data-action="record-view" data-id="${esc(evt.id)}">
          ${thumb}
          <div class="absolute inset-0 bg-on-surface/0 group-hover:bg-on-surface/20 transition-colors flex items-center justify-center">
            <span class="text-on-primary opacity-0 group-hover:opacity-100 transition-opacity">${icon('search', 'w-6 h-6')}</span>
          </div>
          <span class="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-sm bg-on-surface/80 text-on-primary text-label-sm font-label-sm tracking-tight tabular-nums">${time}</span>
        </div>
        <div class="flex flex-col gap-2 min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="px-2 py-0.5 rounded-sm border ${tag.cls} text-label-sm font-label-sm">${tag.label}</span>
            <span class="text-body-sm font-body-sm text-on-surface-variant flex items-center gap-1 tabular-nums">${icon('clock', 'w-3.5 h-3.5 shrink-0')}${time}</span>
            <span class="text-body-sm font-body-sm text-on-surface-variant truncate">· ${esc(evt.terminal || '')}（本机）</span>
          </div>
          <h3 class="text-title-lg font-title-lg text-on-surface truncate" title="${esc(evt.detail || evt.title)}">${recordTitleHtml(evt)}</h3>
          ${recordStatusHtml(evt)}
        </div>
      </div>
      <div class="flex items-center gap-2 w-full md:w-auto justify-end shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#e2e8f0]">
        <button type="button" data-action="record-view" data-id="${esc(evt.id)}" class="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] text-on-surface text-label-lg font-label-lg hover:bg-surface-container-low transition-colors">
          ${icon('image', 'w-4 h-4 shrink-0')}<span>${evt.photoFile ? '查看高清大图' : '查看详情'}</span>
        </button>
        <button type="button" data-action="record-delete" data-id="${esc(evt.id)}" class="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] text-error text-label-lg font-label-lg hover:bg-error-container/40 transition-colors">
          ${icon('trash', 'w-4 h-4 shrink-0')}<span>删除记录</span>
        </button>
      </div>
    </article>`;
  }

  function renderRecordsPage() {
    const view = $('#view');
    if (!view || !state.data) return;
    state.records.selected.clear();
    const q = state.records.query;
    const now = Date.now();
    const todayKey = fmtDateKey(now);
    const yesterdayKey = fmtDateKey(now - 86400000);
    const dateOptions = [
      ['today', `今天 (${todayKey})`],
      ['yesterday', `昨天 (${yesterdayKey})`],
      ['week', '最近 7 天'],
      ['month', '本月全部'],
      ['all', '全部时间']
    ];
    const typeTabs = [['all', '全部'], ['file', '创建文件'], ['file_open', '打开文件'], ['app_open', '打开应用']];
    view.innerHTML = `<div class="flex flex-col gap-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-headline-md font-headline-md text-on-surface">抓拍记录与日志列表</h1>
          <p class="text-body-md font-body-md text-on-surface-variant mt-1">实时审计本机终端受控操作、违规应用启动及摄像头抓拍与屏幕截图留证</p>
        </div>
        <div class="flex items-center gap-2 text-label-md font-label-md text-on-surface-variant bg-surface-container-lowest px-3 py-1.5 rounded border border-[#e2e8f0] w-fit">
          <span class="w-2 h-2 rounded-sm bg-secondary"></span>
          <span>今日已记录 <strong class="text-on-surface font-semibold" id="records-today-count">${state.data.status.today.reminders}</strong> 条触发事件</span>
        </div>
      </div>

      <section class="bg-surface-container-lowest rounded border border-[#e2e8f0] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3 flex-1">
          <div class="flex items-center gap-2 bg-surface-container-low/60 border border-[#e2e8f0] rounded px-3 py-2">
            <span class="text-on-surface-variant shrink-0">${icon('calendar', 'w-4 h-4')}</span>
            <select id="records-date" class="bg-transparent border-none p-0 text-body-sm font-body-sm text-on-surface focus:ring-0 cursor-pointer focus:outline-none">
              ${dateOptions.map(([val, label]) => `<option value="${val}" ${q.date === val ? 'selected' : ''}>${esc(label)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1 bg-surface-container-low/60 p-1 rounded border border-[#e2e8f0]" id="records-type-group">
            ${typeTabs.map(([val, label]) => `<button type="button" data-action="records-type" data-type="${val}" class="px-3 py-1.5 rounded-sm text-label-lg font-label-lg transition-colors">${label}</button>`).join('')}
          </div>
          <div class="relative flex-1 min-w-[200px]">
            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">${icon('search', 'w-4 h-4')}</span>
            <input id="records-search" class="w-full pl-9 pr-3 py-2 bg-surface-container-lowest border border-[#e2e8f0] rounded-sm text-body-sm font-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary-container focus:ring-1 focus:ring-primary-container/20 focus:outline-none" placeholder="搜索文件名、应用名称或关键词..." type="text" autocomplete="off" spellcheck="false" value="${esc(q.keyword || '')}">
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <label class="inline-flex items-center gap-1.5 text-label-md font-label-md text-on-surface-variant cursor-pointer select-none px-1" title="全选当前页所有记录">
            <input type="checkbox" id="records-select-all" class="records-check w-4 h-4 cursor-pointer">
            <span>全选本页</span>
          </label>
          <button type="button" id="records-batch-delete" data-action="records-batch-delete" class="flex items-center justify-center gap-1.5 px-4 py-2 rounded-sm border border-error/20 bg-error-container/40 text-error font-label-lg text-label-lg hover:bg-error-container transition-colors duration-150 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed" disabled>
            ${icon('trash', 'w-4 h-4 shrink-0')}<span id="records-batch-delete-text">批量清除</span>
          </button>
          <button type="button" id="records-export" data-action="export-records" class="flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-primary-container text-on-primary font-label-lg text-label-lg hover:bg-primary transition-colors duration-150 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed">
            ${icon('download', 'w-4 h-4 shrink-0')}<span id="records-export-text">导出日志报告</span>
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-3" id="records-list"></section>
      <div id="records-pagination"></div>
    </div>`;
    updateTypeButtons();
    loadRecords();
  }

  function updateTypeButtons() {
    const cur = state.records.query.type;
    $$('#records-type-group [data-type]').forEach((btn) => {
      const active = btn.dataset.type === cur;
      btn.className = active
        ? 'px-3 py-1.5 rounded-sm text-label-lg font-label-lg bg-primary-container text-on-primary transition-colors'
        : 'px-3 py-1.5 rounded-sm text-label-lg font-label-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest transition-colors';
    });
  }

  function updateExportButton() {
    const btn = $('#records-export');
    if (!btn) return;
    const r = state.records.result;
    const disabled = Boolean(state.records.loading || state.records.exporting || !r || r.total === 0);
    btn.disabled = disabled;
    const txt = $('#records-export-text');
    if (txt) txt.textContent = state.records.exporting ? '正在导出...' : '导出日志报告';
  }

  function updateSelectionUi() {
    const list = $('#records-list');
    const selected = state.records.selected;
    // 静默刷新会重建列表 DOM，这里把勾选状态同步回可见的复选框
    $$('[data-record-select]', list || document).forEach((box) => {
      box.checked = selected.has(box.dataset.recordSelect);
    });
    const items = (state.records.result && state.records.result.items) || [];
    const pageIds = items.map((e) => e.id);
    const onPage = pageIds.filter((id) => selected.has(id)).length;
    const all = $('#records-select-all');
    if (all) {
      all.disabled = pageIds.length === 0;
      all.checked = pageIds.length > 0 && onPage === pageIds.length;
      all.indeterminate = onPage > 0 && onPage < pageIds.length;
    }
    const btn = $('#records-batch-delete');
    if (btn) btn.disabled = selected.size === 0;
    const txt = $('#records-batch-delete-text');
    if (txt) txt.textContent = selected.size ? `批量清除（${selected.size}）` : '批量清除';
  }

  function renderRecordsSkeleton() {
    const list = $('#records-list');
    if (!list) return;
    list.innerHTML = `${[0, 1, 2].map(() => `<div class="bg-surface-container-lowest rounded border border-[#e2e8f0] p-4 flex flex-col md:flex-row items-start md:items-center gap-4">
        <div class="w-full sm:w-48 aspect-video rounded-sm skeleton shrink-0"></div>
        <div class="flex-1 w-full space-y-2.5 py-1">
          <div class="h-4 w-32 rounded-sm skeleton"></div>
          <div class="h-5 w-2/3 rounded-sm skeleton"></div>
          <div class="h-4 w-1/2 rounded-sm skeleton"></div>
        </div>
        <div class="flex gap-2 shrink-0"><div class="h-8 w-24 rounded-sm skeleton"></div><div class="h-8 w-20 rounded-sm skeleton"></div></div>
      </div>`).join('')}
      <div class="py-4 text-center text-body-sm font-body-sm text-on-surface-variant">正在从本地加密存储加载最新抓拍记录...</div>`;
    const pag = $('#records-pagination');
    if (pag) pag.innerHTML = '';
  }

  function renderRecordsError(message) {
    const list = $('#records-list');
    if (!list) return;
    list.innerHTML = `<div class="bg-surface-container-lowest rounded border border-[#e2e8f0] px-6 py-12 flex flex-col items-center text-center gap-3">
      <div class="w-14 h-14 rounded-sm bg-error-container border border-error/20 text-error flex items-center justify-center">${icon('alert', 'w-7 h-7')}</div>
      <div><h3 class="text-headline-sm font-headline-sm text-on-surface">记录加载失败</h3>
      <p class="text-body-sm font-body-sm text-on-surface-variant mt-1 max-w-md break-all">${esc(message || '无法读取本地记录，请稍后重试。')}</p></div>
      <button type="button" data-action="retry-records" class="btn-primary btn-sm">${icon('refresh', 'w-4 h-4')}重新加载</button>
    </div>`;
    const pag = $('#records-pagination');
    if (pag) pag.innerHTML = '';
  }

  function renderRecordsEmpty() {
    const list = $('#records-list');
    if (!list) return;
    const q = state.records.query;
    const plain = !q.keyword && q.type === 'all' && (q.date === 'today' || q.date === 'yesterday');
    const title = plain ? (q.date === 'today' ? '今日暂未检测到异常操作' : '昨日暂未检测到异常操作') : '当前筛选条件下没有记录';
    const desc = plain ? '当前终端处于合规使用状态，鼠标移动与常规键盘输入已自动排除。' : '请尝试调整时间范围、操作类型或搜索关键词。';
    list.innerHTML = `<div class="bg-surface-container-lowest rounded border border-[#e2e8f0] px-6 py-16 flex flex-col items-center text-center gap-4">
      <div class="relative w-16 h-16">
        <div class="w-14 h-12 rounded-sm border border-[#cbd5e1] bg-surface-container-low absolute left-0 top-1"></div>
        <div class="w-14 h-12 rounded-sm border border-primary bg-surface-container-lowest absolute left-2.5 top-3 flex items-center justify-center text-primary">${icon('shield', 'w-6 h-6')}</div>
      </div>
      <div>
        <h3 class="text-headline-sm font-headline-sm text-on-surface">${title}</h3>
        <p class="text-body-sm font-body-sm text-on-surface-variant mt-1.5 leading-relaxed max-w-md">${desc}</p>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        ${plain
          ? `<button type="button" data-action="records-empty-history" class="btn-primary btn-sm">${icon('history', 'w-4 h-4')}查看历史归档记录</button>`
          : `<button type="button" data-action="records-reset" class="btn-primary btn-sm">${icon('refresh', 'w-4 h-4')}重置筛选条件</button>`}
        <button type="button" data-action="open-schedule" class="btn-secondary btn-sm">${icon('sliders', 'w-4 h-4')}调整监控时段与规则</button>
      </div>
    </div>`;
  }

  function renderRecordsList() {
    const r = state.records.result;
    const list = $('#records-list');
    if (!list || !r) return;
    if (r.total === 0) {
      renderRecordsEmpty();
      return;
    }
    list.innerHTML = r.items.map(recordCardHtml).join('');
    updateSelectionUi();
  }

  function pageNumbers(total, cur) {
    const pages = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (cur > 3) pages.push('...');
    for (let i = Math.max(2, cur - 1); i <= Math.min(total - 1, cur + 1); i += 1) pages.push(i);
    if (cur < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  }

  function renderRecordsPagination() {
    const pag = $('#records-pagination');
    const r = state.records.result;
    if (!pag) return;
    if (!r || r.total === 0) {
      pag.innerHTML = '';
      return;
    }
    const nums = pageNumbers(r.totalPages, r.page);
    pag.innerHTML = `<nav aria-label="分页导航" class="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 pb-6">
      <span class="text-body-sm font-body-sm text-on-surface-variant">显示第 ${r.from} 至 ${r.to} 条，共 ${r.total} 条抓拍记录</span>
      <div class="flex items-center gap-1.5">
        <button type="button" data-action="records-page" data-page="${r.page - 1}" class="px-3 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-on-surface-variant text-label-lg font-label-lg hover:bg-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed" ${r.page <= 1 ? 'disabled' : ''}>上一页</button>
        ${nums.map((n) => n === '...'
          ? '<span class="px-1.5 text-on-surface-variant">...</span>'
          : `<button type="button" data-action="records-page" data-page="${n}" class="w-8 h-8 rounded-sm ${n === r.page ? 'bg-primary-container text-on-primary' : 'border border-[#e2e8f0] bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'} text-label-lg font-label-lg tabular-nums">${n}</button>`).join('')}
        <button type="button" data-action="records-page" data-page="${r.page + 1}" class="px-3 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-on-surface text-label-lg font-label-lg hover:bg-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed" ${r.page >= r.totalPages ? 'disabled' : ''}>下一页</button>
      </div>
    </nav>`;
  }

  async function loadRecords({ silent = false } = {}) {
    const q = { ...state.records.query };
    const seq = ++state.records.requestSeq;
    state.records.loading = true;
    state.records.error = null;
    if (!silent) renderRecordsSkeleton();
    updateExportButton();
    let res;
    try {
      res = await api.listRecords(q);
    } catch (err) {
      res = { ok: false, error: err.message || '无法读取本地记录' };
    }
    if (seq !== state.records.requestSeq) return;
    state.records.loading = false;
    if (!res || res.ok === false) {
      state.records.error = (res && res.error) || '无法读取本地记录';
      state.records.result = null;
      if (state.route === 'records') {
        renderRecordsError(state.records.error);
        updateExportButton();
      }
      return;
    }
    state.records.result = res;
    if (Array.isArray(res.items)) cacheEvents(res.items);
    // 选择只对当前可见记录有效：翻页/筛选后自动剔除已不可见的勾选
    if (Array.isArray(res.items)) {
      const visible = new Set(res.items.map((e) => e.id));
      for (const id of [...state.records.selected]) {
        if (!visible.has(id)) state.records.selected.delete(id);
      }
    }
    if (state.route !== 'records') return;
    if (res.page !== state.records.query.page) state.records.query.page = res.page;
    renderRecordsList();
    renderRecordsPagination();
    const todayEl = $('#records-today-count');
    if (todayEl) todayEl.textContent = String(res.todayCount ?? state.data.status.today.reminders);
    updateExportButton();
  }

  function scheduleRecordsRefresh() {
    if (state.route !== 'records') return;
    if (state.records.refreshTimer) clearTimeout(state.records.refreshTimer);
    state.records.refreshTimer = setTimeout(() => {
      state.records.refreshTimer = null;
      if (state.route === 'records') loadRecords({ silent: true });
    }, 220);
  }

  async function openPhotoModal(id) {
    const evt = state.eventCache.get(id);
    if (!evt) {
      toast('未找到该条记录，请刷新列表后重试', 'error');
      return;
    }
    const time = fmtDateTime(evt.ts);
    const statusParts = [evt.type === 'manual' ? '管理员手动抓拍' : (evt.notified ? '已弹出顶部提醒' : '已记录')];
    if (evt.captured) statusParts.push('已抓拍');
    else if (evt.captureError === 'disabled') statusParts.push('未启用摄像头');
    else if (evt.captureError && evt.captureError !== 'paused') statusParts.push('摄像头未抓拍');
    if (evt.screenshot) statusParts.push('已截屏');
    const statusText = `${statusParts.join(' + ')} · AES-256-GCM 加密存储`;
    const tabs = [];
    if (evt.photoFile) tabs.push({ kind: 'full', label: '摄像头抓拍' });
    if (evt.screenFile) tabs.push({ kind: 'screen', label: '屏幕截图' });
    const initialKind = tabs.length ? tabs[0].kind : 'full';
    const tabCls = (active) => (active
      ? 'photo-tab-btn px-3 py-1.5 rounded-sm text-label-lg font-label-lg border transition-colors bg-primary-container text-on-primary border-primary'
      : 'photo-tab-btn px-3 py-1.5 rounded-sm text-label-lg font-label-lg border transition-colors bg-surface-container-lowest text-on-surface-variant border-[#e2e8f0] hover:text-on-surface');
    const tabsHtml = tabs.length > 1
      ? `<div class="flex items-center gap-1.5 px-4 py-2.5 bg-surface-container-low border-b border-[#e2e8f0]" id="photo-tabs">${tabs.map((t) => `<button type="button" data-action="photo-tab" data-kind="${t.kind}" class="${tabCls(t.kind === initialKind)}">${t.label}</button>`).join('')}</div>`
      : '';
    const body = `<div class="flex flex-col">
      ${tabsHtml}
      <div class="relative bg-inverse-surface aspect-video w-full flex items-center justify-center overflow-hidden">
        <div id="photo-loading" class="flex flex-col items-center gap-2 text-on-primary/80">
          <span class="animate-spin">${icon('refresh', 'w-6 h-6')}</span>
          <span class="text-body-sm font-body-sm">正在解密加密留证文件...</span>
        </div>
        <img id="photo-img" alt="高清抓拍大图" class="hidden w-full h-full object-contain">
        <div id="photo-error" class="hidden flex-col items-center gap-2 text-on-primary/85 px-6 text-center">
          <span>${icon('cameraOff', 'w-8 h-8')}</span>
          <span id="photo-error-text" class="text-body-sm font-body-sm"></span>
        </div>
        <span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-sm bg-on-surface/80 text-on-primary text-label-md font-label-md tabular-nums">${time}</span>
      </div>
      <div class="px-5 py-3 bg-surface-container-low border-t border-[#e2e8f0] flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <span class="text-title-md font-title-md text-on-surface">${recordTitleHtml(evt)}</span>
          <span class="text-label-md font-label-md ${(evt.captured || evt.screenshot) ? 'text-secondary' : 'text-[#92400e]'}">${esc(statusText)}</span>
        </div>
        <span class="text-label-md font-label-md text-on-surface-variant break-all">${esc(evt.detail || '')}</span>
        ${evt.photoHash ? `<span class="text-label-sm font-label-sm text-outline break-all">照片 SHA-256：${esc(evt.photoHash)}</span>` : ''}
        ${evt.screenHash ? `<span class="text-label-sm font-label-sm text-outline break-all">截屏 SHA-256：${esc(evt.screenHash)}</span>` : ''}
      </div>
    </div>
    <div class="px-5 py-3 bg-surface-container-low border-t border-[#e2e8f0] flex items-center justify-between gap-2">
      <span class="text-label-md font-label-md text-on-surface-variant">${esc(evt.terminal || '')}（本机） · ${esc(recordTag(evt).label)}</span>
      <button type="button" class="px-4 py-1.5 rounded-sm bg-primary-container text-on-primary text-label-lg font-label-lg hover:bg-primary" data-modal-close>关闭预览</button>
    </div>`;
    openModalHtml(modalShell({
      title: '抓拍详情',
      iconName: 'image',
      body,
      width: 'max-w-3xl',
      onClose: () => { const img = $('#photo-img'); if (img) img.removeAttribute('src'); }
    }));

    const loading = $('#photo-loading');
    const img = $('#photo-img');
    const errBox = $('#photo-error');
    const errText = $('#photo-error-text');
    let photoSeq = 0;
    async function loadPhoto(kind) {
      const seq = ++photoSeq;
      if (!img || !loading || !errBox) return;
      img.classList.add('hidden');
      img.removeAttribute('src');
      errBox.classList.add('hidden');
      errBox.classList.remove('flex');
      loading.classList.remove('hidden');
      let res;
      try { res = await api.getPhoto(id, kind); } catch (err) { res = { ok: false, error: err.message || '读取失败' }; }
      if (seq !== photoSeq || !img.isConnected) return;
      loading.classList.add('hidden');
      if (res && res.ok && res.dataUrl) {
        img.src = res.dataUrl;
        img.classList.remove('hidden');
      } else {
        errBox.classList.remove('hidden');
        errBox.classList.add('flex');
        errText.textContent = (res && res.error) || (kind === 'screen' ? '该记录没有可用的屏幕截图' : '该记录没有可用的抓拍照片');
      }
    }
    if (state.modal) state.modal.onPhotoTab = (kind) => { loadPhoto(kind); };
    await loadPhoto(initialKind);
  }

  function openExportResultModal(res) {
    const body = `<div class="px-6 py-5 space-y-4">
      <div class="flex items-start gap-3 p-3.5 rounded-sm bg-secondary-container/30 border border-secondary/20">
        <span class="text-secondary shrink-0 mt-0.5">${icon('checkCircle', 'w-5 h-5')}</span>
        <div><div class="text-title-md font-title-md text-on-surface">日志报告已导出</div>
        <p class="text-body-sm font-body-sm text-on-surface-variant mt-1">共导出 ${res.count} 条记录，包含 HTML 报告、CSV 表格、抓拍照片与屏幕截图副本及审计日志副本。</p></div>
      </div>
      <div class="space-y-1.5">
        <div class="field-label">导出目录</div>
        <div class="p-3 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface break-all select-all">${esc(res.dir)}</div>
      </div>
      <div class="text-label-md font-label-md text-on-surface-variant leading-relaxed">
        目录内包含：<strong class="text-on-surface">report.html</strong>（可直接打开或打印）、<strong class="text-on-surface">records.csv</strong>（Excel 可读）、<strong class="text-on-surface">captures/</strong>（解密后的抓拍照片与屏幕截图）、<strong class="text-on-surface">audit/</strong>（操作审计日志）、<strong class="text-on-surface">manifest.json</strong>（文件校验清单）。
      </div>
      <div class="flex justify-end pt-1"><button type="button" class="btn-primary" data-modal-close>关闭</button></div>
    </div>`;
    openModalHtml(modalShell({ title: '导出完成', iconName: 'download', iconClass: 'bg-secondary-container/60 border-secondary/20 text-secondary', body, width: 'max-w-[520px]' }));
  }

  async function handleExport() {
    if (state.records.exporting) return;
    const r = state.records.result;
    if (!r || r.total === 0) {
      toast('当前筛选条件下没有可导出的记录', 'warn');
      return;
    }
    state.records.exporting = true;
    updateExportButton();
    const q = { ...state.records.query };
    delete q.page;
    delete q.pageSize;
    let res;
    try { res = await api.exportRecords(q); } catch (err) { res = { ok: false, error: err.message || '导出失败' }; }
    state.records.exporting = false;
    updateExportButton();
    if (res && res.ok) {
      openExportResultModal(res);
    } else if (res && res.canceled) {
      // user closed the folder picker
    } else {
      toast((res && res.error) || '导出失败，请检查目标目录写入权限', 'error');
    }
  }

  // ---------- Schedule & rules page ----------

  function resetScheduleDraft() {
    const s = state.data.settings;
    state.scheduleDraft = {
      schedule: clone(s.schedule),
      rules: clone(s.rules),
      alertTitle: s.alert.title
    };
    state.scheduleDirty = false;
  }

  function updateScheduleSaveChip() {
    const el = $('#schedule-save-state');
    if (!el) return;
    if (state.scheduleDirty) {
      el.className = 'inline-flex items-center gap-2 text-label-md font-label-md text-[#92400e] bg-[#fef3c7] border border-[#f59e0b]/40 px-2.5 py-1 rounded-sm w-fit';
      el.innerHTML = '<span class="w-2 h-2 rounded-sm bg-[#d97706]"></span><span>设置已修改，待保存</span>';
    } else {
      el.className = 'inline-flex items-center gap-2 text-label-md font-label-md text-on-secondary-container bg-secondary-container/40 border border-secondary/20 px-2.5 py-1 rounded-sm w-fit';
      el.innerHTML = '<span class="w-2 h-2 rounded-sm bg-secondary"></span><span>策略已保存至本机终端</span>';
    }
  }

  function markScheduleDirty() {
    if (!state.scheduleDirty) {
      state.scheduleDirty = true;
      updateScheduleSaveChip();
    }
  }

  function scheduleWindowsHtml() {
    const d = state.scheduleDraft;
    if (!d || !d.schedule.windows.length) {
      return '<div class="p-4 rounded-sm border border-dashed border-[#e2e8f0] text-body-sm font-body-sm text-on-surface-variant text-center">暂无监控时段，点击下方“添加监控时段”创建。</div>';
    }
    return d.schedule.windows.map((w) => {
      const daysHtml = DAY_ORDER.map((day) => {
        const on = Array.isArray(w.days) && w.days.includes(day);
        return `<button type="button" data-action="schedule-day" data-id="${esc(w.id)}" data-day="${day}" class="${on ? 'px-2 py-0.5 rounded-sm text-label-sm font-label-sm bg-surface-container-lowest border border-[#e2e8f0] text-on-surface-variant hover:border-primary/40 transition-colors' : 'px-2 py-0.5 rounded-sm text-label-sm font-label-sm bg-surface-container-low/40 border border-dashed border-[#e2e8f0] text-outline hover:text-on-surface transition-colors'}">${DAY_NAMES[day]}</button>`;
      }).join('');
      return `<div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-3.5 rounded-sm border border-[#e2e8f0] bg-surface hover:bg-surface-container-low/50 transition-colors" data-window-row="${esc(w.id)}">
        <div class="flex flex-col gap-2 min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <input type="text" data-window-field="label" data-id="${esc(w.id)}" value="${esc(w.label)}" maxlength="20" aria-label="时段名称" class="w-32 bg-transparent text-title-md font-title-md text-on-surface border border-transparent hover:border-[#e2e8f0] focus:border-primary-container focus:bg-surface-container-lowest rounded-sm px-1 py-0.5 focus:outline-none">
            <div class="flex items-center gap-1.5">
              <input type="time" data-window-field="start" data-id="${esc(w.id)}" value="${esc(w.start)}" aria-label="开始时间" class="h-6 px-1.5 rounded-sm bg-surface-container border border-[#e2e8f0] text-primary text-label-md font-semibold tabular-nums focus:outline-none focus:border-primary-container">
              <span class="text-label-md text-on-surface-variant">-</span>
              <input type="time" data-window-field="end" data-id="${esc(w.id)}" value="${esc(w.end)}" aria-label="结束时间" class="h-6 px-1.5 rounded-sm bg-surface-container border border-[#e2e8f0] text-primary text-label-md font-semibold tabular-nums focus:outline-none focus:border-primary-container">
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">${daysHtml}</div>
        </div>
        <div class="flex items-center gap-4 self-end xl:self-center">
          <label class="inline-flex items-center cursor-pointer" title="启用或停用该时段">
            <input type="checkbox" class="sr-only peer" data-window-enabled data-id="${esc(w.id)}" ${w.enabled ? 'checked' : ''}>
            <div class="switch-track switch-track-sm"><span class="switch-thumb"></span></div>
          </label>
          <button type="button" data-action="schedule-remove-window" data-id="${esc(w.id)}" aria-label="删除时段" class="p-1.5 rounded-sm text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors">${icon('trash', 'w-4 h-4')}</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderSchedulePage() {
    const view = $('#view');
    if (!view || !state.data || !state.scheduleDraft) return;
    const d = state.scheduleDraft;
    const s = state.data.settings;
    const c = s.classInfo;
    const allSigned = c.consentSigned >= c.totalStudents;
    const ruleCards = [
      ['fileChanges', '创建/修改文件', '监测桌面、文档、下载及附加目录的新建与改动'],
      ['fileOpen', '打开文件或文件夹', '监测文件打开、文件夹访问及最近访问记录'],
      ['appLaunch', '启动应用程序', '监测浏览器、游戏或未授权软件启动'],
      ['systemOps', '其他实质性系统操作', '监测 U 盘等可移动存储设备接入']
    ];
    view.innerHTML = `<div class="flex flex-col gap-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 class="text-headline-md font-headline-md text-on-surface">监控时段与规则</h1>
          <p class="text-body-md font-body-md text-on-surface-variant mt-1">配置本机终端的定时监控计划、敏感行为触发条件及屏幕顶部提醒策略。</p>
        </div>
        <div id="schedule-save-state" class="inline-flex items-center gap-2 text-label-md font-label-md px-2.5 py-1 rounded-sm w-fit"></div>
      </div>

      <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-[#e2e8f0]">
          <div class="flex items-start gap-3">
            <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('clock', 'w-4 h-4')}</div>
            <div>
              <h2 class="text-headline-sm font-headline-sm text-on-surface">1. 监控时段设置</h2>
              <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">开启定时监控后，系统仅在以下预设时间段内自动执行行为检测与抓拍；关闭后按全时段监控。</p>
            </div>
          </div>
          <label class="inline-flex items-center gap-3 cursor-pointer select-none shrink-0">
            <span class="text-label-lg font-label-lg text-on-surface">开启定时监控</span>
            <input id="master-schedule-toggle" type="checkbox" class="sr-only peer" ${d.schedule.enabled ? 'checked' : ''}>
            <div class="switch-track"><span class="switch-thumb"></span></div>
          </label>
        </div>
        <div class="flex flex-col gap-2.5" id="schedule-list">${scheduleWindowsHtml()}</div>
        <div>
          <button type="button" data-action="schedule-add-window" class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-on-surface text-label-lg font-label-lg hover:bg-surface-container-low transition-colors duration-150">
            <span class="text-primary">${icon('plus', 'w-4 h-4')}</span><span>添加监控时段</span>
          </button>
        </div>
      </section>

      <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
        <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
          <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('checkCircle', 'w-4 h-4')}</div>
          <div>
            <h2 class="text-headline-sm font-headline-sm text-on-surface">2. 监控行为规则配置</h2>
            <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">勾选需要触发实时提醒与摄像头抓拍的系统操作行为。</p>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          ${ruleCards.map(([key, title, desc]) => `<label class="rule-card">
            <input type="checkbox" data-rule="${key}" class="mt-0.5 w-4 h-4 rounded-sm text-primary-container border-outline focus:ring-primary-container" ${d.rules[key] ? 'checked' : ''}>
            <div class="flex flex-col">
              <span class="text-title-md font-title-md text-on-surface">${title}</span>
              <span class="text-body-sm font-body-sm text-on-surface-variant mt-0.5 leading-relaxed">${desc}</span>
            </div>
          </label>`).join('')}
        </div>
        <div class="flex items-center gap-3 p-3.5 rounded-sm bg-surface-container-low border border-[#e2e8f0]">
          <span class="text-primary shrink-0">${icon('info', 'w-4 h-4')}</span>
          <p class="text-body-md font-body-md text-on-primary-fixed-variant font-medium">已自动排除：鼠标移动、键盘普通敲击（不触发提醒与抓拍）</p>
        </div>
      </section>

      <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-5">
        <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
          <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('camera', 'w-4 h-4')}</div>
          <div>
            <h2 class="text-headline-sm font-headline-sm text-on-surface">3. 提醒与摄像头设置</h2>
            <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">自定义屏幕顶部提醒文案、抓拍时机以及隐私合规核验状态。</p>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div class="flex flex-col gap-1.5">
            <label class="text-label-lg font-label-lg text-on-surface" for="schedule-alert-title">顶部提醒文案自定义</label>
            <input class="w-full px-3 py-1.5 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] text-body-md font-body-md text-on-surface focus:outline-none focus:ring-1 focus:ring-primary-container focus:border-primary-container" id="schedule-alert-title" type="text" maxlength="30" value="${esc(d.alertTitle)}">
            <span class="text-body-sm font-body-sm text-on-surface-variant">触发监控规则时将在屏幕顶部横幅展示，默认文案为“你的行为已被记录”</span>
          </div>
          <div class="flex flex-col gap-1.5">
            <div class="text-label-lg font-label-lg text-on-surface">顶部提醒浮层</div>
            <div class="w-full px-3 py-1.5 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-md font-body-md text-on-surface">固定显示 2 秒 · 不显示图片</div>
            <span class="text-body-sm font-body-sm text-on-surface-variant">触发后立即在后台抓拍；弹窗只显示文字提醒，不显示摄像头画面，2 秒后自动关闭</span>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
          <div class="flex items-center justify-between gap-3 p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
            <div class="flex items-center gap-3 min-w-0">
              <span class="text-on-surface-variant shrink-0">${icon('key', 'w-4 h-4')}</span>
              <div class="min-w-0">
                <div class="text-title-md font-title-md text-on-surface">管理员密码修改</div>
                <div class="text-body-sm font-body-sm text-on-surface-variant">用于解锁客户端及修改全局策略</div>
              </div>
            </div>
            <button type="button" data-action="schedule-change-password" class="px-3 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-label-lg font-label-lg text-on-surface hover:bg-surface-container-low transition-colors shrink-0">修改密码</button>
          </div>
          <div class="flex items-center justify-between gap-3 p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
            <div class="flex items-center gap-3 min-w-0">
              <span class="${allSigned ? 'text-secondary' : 'text-[#d97706]'} shrink-0">${icon(allSigned ? 'checkCircle' : 'alert', 'w-4 h-4')}</span>
              <div class="min-w-0">
                <div class="text-title-md font-title-md text-on-surface">肖像权同意书核对状态</div>
                <div class="text-body-sm font-body-sm text-on-surface-variant">全班学生及家长电子签署核验</div>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-sm ${allSigned ? 'bg-secondary-container border border-secondary/20 text-on-secondary-container' : 'bg-[#fef3c7] border border-[#f59e0b]/40 text-[#92400e]'} text-label-md font-label-md font-semibold whitespace-nowrap">${c.consentSigned}/${c.totalStudents} ${allSigned ? '已签署' : '已核对'}</span>
          </div>
        </div>
        <div class="flex items-center justify-end gap-3 pt-4 border-t border-[#e2e8f0]">
          <button type="button" data-action="schedule-save" class="px-5 py-2 rounded-sm bg-primary-container text-on-primary text-label-lg font-label-lg hover:bg-primary transition-colors duration-150 flex items-center gap-2 disabled:opacity-60">
            ${icon('save', 'w-4 h-4')}<span>保存设置</span>
          </button>
        </div>
      </section>
    </div>`;
    updateScheduleSaveChip();
  }

  async function handleSaveSchedule(btn) {
    const d = state.scheduleDraft;
    const s = state.data.settings;
    const fail = (msg) => toast(msg, 'error');
    if (d.schedule.enabled && !d.schedule.windows.some((w) => w.enabled)) return fail('开启定时监控时，至少需要保留一个已启用的监控时段');
    for (const w of d.schedule.windows) {
      if (!String(w.label || '').trim()) return fail('监控时段名称不能为空');
      if (!w.start || !w.end) return fail(`“${w.label}”的开始或结束时间不能为空`);
      if (w.start === w.end) return fail(`“${w.label}”的开始时间与结束时间不能相同`);
      if (!Array.isArray(w.days) || w.days.length === 0) return fail(`“${w.label}”至少需要选择一天`);
    }
    if (!Object.values(d.rules).some(Boolean)) return fail('至少需要启用一项监控行为规则');
    if (!String(d.alertTitle || '').trim()) return fail('顶部提醒文案不能为空');

    const patch = {
      classInfo: s.classInfo,
      schedule: clone(d.schedule),
      rules: clone(d.rules),
      alert: { ...s.alert, title: d.alertTitle.trim(), captureDelaySec: 0, durationSec: 2 },
      storage: s.storage,
      ui: s.ui
    };
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${icon('save', 'w-4 h-4')}<span>保存中...</span>`;
    let res;
    try { res = await api.saveSettings(patch); } catch (err) { res = { ok: false, error: err.message || '保存失败' }; }
    btn.disabled = false;
    btn.innerHTML = original;
    if (!res || !res.ok) return fail((res && res.error) || '保存失败，请检查设置');
    state.data = res.state;
    state.scheduleDirty = false;
    resetScheduleDraft();
    if (state.route === 'schedule') renderSchedulePage();
    updateHeader();
    toast('监控时段与规则设置已保存', 'success');
    const st = res.state.status;
    if (st.statusCode === 'inactive' && res.state.settings.schedule.enabled) {
      setTimeout(() => toast('当前不在监控时段，将在下一个时段自动开始监控', 'info'), 450);
    } else if (st.statusCode === 'paused') {
      setTimeout(() => toast('当前处于临时关闭状态，恢复后新规则才会生效', 'info'), 450);
    }
  }

  // ---------- Settings page (tray / overlay / storage) ----------

  function resetSettingsDraft() {
    const s = state.data.settings;
    state.settingsDraft = clone({
      classInfo: s.classInfo,
      schedule: s.schedule,
      rules: s.rules,
      alert: s.alert,
      storage: s.storage,
      ui: s.ui
    });
    state.settingsDirty = false;
  }

  function updateSettingsSaveChip() {
    const el = $('#settings-save-state');
    if (!el) return;
    if (state.settingsDirty) {
      el.className = 'inline-flex items-center gap-2 text-label-md font-label-md text-[#92400e] bg-[#fef3c7] border border-[#f59e0b]/40 px-2.5 py-1 rounded-sm w-fit';
      el.innerHTML = '<span class="w-2 h-2 rounded-sm bg-[#d97706]"></span><span>设置已修改，待保存</span>';
    } else {
      el.className = 'inline-flex items-center gap-2 text-label-md font-label-md text-on-secondary-container bg-secondary-container/40 border border-secondary/20 px-2.5 py-1 rounded-sm w-fit';
      el.innerHTML = '<span class="w-2 h-2 rounded-sm bg-secondary"></span><span>设置已保存并生效</span>';
    }
  }

  function markSettingsDirty() {
    if (!state.settingsDirty) {
      state.settingsDirty = true;
      updateSettingsSaveChip();
    }
  }

  function trayStatusText(code) {
    return code === 'running' ? '监控运行中' : code === 'paused' ? '临时关闭中' : code === 'inactive' ? '非监控时段' : '等待初始化';
  }

  function cameraStatusHtml(cam) {
    if (!cam) return `<span class="text-on-surface-variant">尚未检测摄像头</span>`;
    if (cam.lastTest) {
      if (cam.lastTest.ok) {
        return `<span class="inline-flex items-center gap-1.5 text-secondary">${icon('checkCircle', 'w-4 h-4 shrink-0')}<span>摄像头可用${cam.lastTest.label ? `：${esc(cam.lastTest.label)}` : ''}</span></span>`;
      }
      return `<span class="inline-flex items-start gap-1.5 text-error">${icon('alert', 'w-4 h-4 shrink-0 mt-[1px]')}<span class="break-all">摄像头不可用：${esc(cam.lastTest.error || '未知错误')}</span></span>`;
    }
    if (cam.lastError) {
      return `<span class="inline-flex items-start gap-1.5 text-[#92400e]">${icon('alert', 'w-4 h-4 shrink-0 mt-[1px]')}<span class="break-all">最近抓拍失败：${esc(cam.lastError)}</span></span>`;
    }
    return `<span class="text-on-surface-variant">尚未检测摄像头</span>`;
  }

  function keyProtectionHtml(kp) {
    if (kp === 'safeStorage') {
      return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-secondary-container/50 border border-secondary/20 text-on-secondary-container text-label-md font-label-md"><span class="w-1.5 h-1.5 rounded-full bg-secondary"></span>由系统安全存储保护（DPAPI / Keychain）</span>`;
    }
    return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#fef3c7] border border-[#f59e0b]/40 text-[#92400e] text-label-md font-label-md"><span class="w-1.5 h-1.5 rounded-full bg-[#d97706]"></span>本机受限权限密钥文件（当前系统无安全存储后端）</span>`;
  }

  function watchPathsHtml() {
    const d = state.settingsDraft;
    const paths = d ? d.storage.extraWatchPaths : [];
    if (!paths.length) {
      return '<div class="text-body-sm font-body-sm text-on-surface-variant py-1">未添加附加目录（默认监测桌面、文档、下载与公共目录）</div>';
    }
    return paths.map((p, idx) => `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-sm border border-[#e2e8f0] bg-surface">
      <span class="text-body-sm font-body-sm text-on-surface break-all">${esc(p)}</span>
      <button type="button" data-action="settings-remove-dir" data-index="${idx}" aria-label="移除目录" class="p-1 rounded-sm text-on-surface-variant hover:text-error hover:bg-error-container/40 shrink-0">${icon('x', 'w-4 h-4')}</button>
    </div>`).join('');
  }

  function alertPreviewHtml(d, s) {
    return `<div class="rounded-sm bg-gradient-to-br from-surface-bright via-surface-container-low to-surface-container-high p-3.5 border border-[#e2e8f0]">
      <div class="bg-surface-container-lowest border border-outline-variant rounded shadow-[0_10px_25px_-5px_rgba(15,23,42,0.16)] overflow-hidden">
        <div class="h-1 w-full bg-error"></div>
        <div class="p-3.5 flex flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded bg-error-container/60 border border-error/25 text-error flex items-center justify-center shrink-0">${icon('shieldAlert', 'w-5 h-5')}</div>
              <div>
                <div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border badge-capturing">
                  <span class="relative flex h-2 w-2"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-error badge-dot"></span></span>
                  <span class="text-label-sm font-label-sm">${d.alert.captureEnabled ? '正在抓拍' : '仅记录'}</span>
                </div>
                <div class="text-label-sm font-label-sm text-on-surface-variant mt-1">本地安全留证</div>
              </div>
            </div>
          </div>
          <div>
            <h3 id="alert-preview-title" class="text-title-lg font-title-lg font-bold text-on-surface tracking-tight break-all">${esc(d.alert.title)}</h3>
            <p class="text-body-sm font-body-sm text-on-surface-variant mt-1 leading-relaxed">检测到受控操作：打开了应用，${d.alert.captureEnabled ? '系统已自动调用摄像头留存记录' : '系统已记录该操作（未启用摄像头抓拍）'}</p>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant text-label-sm font-label-sm text-on-surface-variant">${icon('monitor', 'w-3.5 h-3.5')}<span>终端 ${esc(s.classInfo.terminalName)}</span></span>
              <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant text-label-sm font-label-sm text-on-surface-variant">${icon('clock', 'w-3.5 h-3.5')}<span>监控时段 · 19:24:15</span></span>
            </div>
          </div>
          <div class="flex items-center justify-between gap-3 pt-2.5 border-t border-[#e2e8f0]">
            <span class="text-label-md font-label-md text-on-surface-variant leading-relaxed">实际浮层显示在屏幕顶部最前层，固定停留 <span id="alert-preview-duration">2</span> 秒；弹窗内不显示任何抓拍图片，抓拍在后台完成。</span>
            <button type="button" class="px-3 py-1.5 rounded-sm font-label-md text-label-md text-on-surface-variant border border-outline-variant shrink-0" disabled>已知晓</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  function trayPreviewHtml(s) {
    return `<div class="rounded-sm bg-gradient-to-br from-surface-bright via-surface-container-low to-surface-container-high p-4 border border-[#e2e8f0] flex justify-end">
      <div class="w-60 bg-surface-container-lowest border border-outline-variant rounded shadow-[0_10px_25px_-5px_rgba(15,23,42,0.16)] p-1 select-none">
        <div class="flex items-center justify-between px-2.5 py-2 rounded">
          <div class="flex items-center gap-2.5">
            <span class="w-2 h-2 rounded-full ${s.statusCode === 'running' ? 'bg-secondary ring-4 ring-secondary-fixed/50' : s.statusCode === 'paused' ? 'bg-[#d97706] ring-4 ring-[#fef3c7]' : 'bg-outline ring-4 ring-surface-container-low'}"></span>
            <span class="text-label-md font-label-md text-on-surface">当前状态：<span id="tray-preview-status-text">${trayStatusText(s.statusCode)}</span></span>
          </div>
        </div>
        <div class="my-1 border-t border-outline-variant"></div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded bg-surface-container text-primary font-label-lg text-label-lg text-left">
          ${icon('pause', 'w-4 h-4 shrink-0')}<span>临时关闭监控...</span>
        </div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-on-surface font-body-sm text-body-sm text-left">${icon('dashboard', 'w-4 h-4 shrink-0 text-on-surface-variant')}<span>打开监控主控制台</span></div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-on-surface font-body-sm text-body-sm text-left">${icon('camera', 'w-4 h-4 shrink-0 text-on-surface-variant')}<span>立即抓拍</span></div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-on-surface font-body-sm text-body-sm text-left">${icon('image', 'w-4 h-4 shrink-0 text-on-surface-variant')}<span>查看抓拍记录</span></div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-on-surface font-body-sm text-body-sm text-left">${icon('sliders', 'w-4 h-4 shrink-0 text-on-surface-variant')}<span>监控时段与规则设置</span></div>
        <div class="my-1 border-t border-outline-variant"></div>
        <div class="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-error font-body-sm text-body-sm text-left">${icon('power', 'w-4 h-4 shrink-0')}<span>退出监控终端（需验证）</span></div>
      </div>
    </div>`;
  }

  function renderSettingsPage() {
    const view = $('#view');
    if (!view || !state.data || !state.settingsDraft) return;
    const d = state.settingsDraft;
    const s = state.data.settings;
    const st = state.data.status;
    const retentions = [7, 30, 90, 180, 365];
    if (!retentions.includes(Number(d.storage.retentionDays))) retentions.push(Number(d.storage.retentionDays));
    const kp = st.keyProtection;
    const pwUpdated = s.admin && s.admin.passwordUpdatedAt ? fmtIsoDate(s.admin.passwordUpdatedAt) : '尚未修改';

    view.innerHTML = `<div class="flex flex-col gap-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 class="text-headline-md font-headline-md text-on-surface">托盘与浮层设置</h1>
          <p class="text-body-md font-body-md text-on-surface-variant mt-1">配置屏幕顶部提醒浮层、任务栏托盘菜单、数据留存与管理员安全选项。</p>
        </div>
        <div id="settings-save-state" class="inline-flex items-center gap-2 text-label-md font-label-md px-2.5 py-1 rounded-sm w-fit"></div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div class="xl:col-span-7 flex flex-col gap-5">
          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
            <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
              <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('bell', 'w-4 h-4')}</div>
              <div><h2 class="text-headline-sm font-headline-sm text-on-surface">浮层提醒与摄像头</h2><p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">设置提醒文案与摄像头抓拍行为（提醒浮层固定显示 2 秒且不显示图片）。</p></div>
            </div>
            <label class="flex items-center justify-between gap-4 cursor-pointer select-none p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
              <div><div class="text-title-md font-title-md text-on-surface">触发提醒后自动调用摄像头抓拍</div><div class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">关闭后仅弹出顶部提醒并记录日志，不调用摄像头</div></div>
              <input id="settings-capture-enabled" type="checkbox" class="sr-only peer" ${d.alert.captureEnabled ? 'checked' : ''}>
              <div class="switch-track shrink-0"><span class="switch-thumb"></span></div>
            </label>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="flex flex-col gap-1.5">
                <div class="field-label">顶部提醒浮层</div>
                <div class="px-3 py-2 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface leading-relaxed">固定停留 <span class="font-semibold">2 秒</span> 后自动关闭，弹窗内不显示任何图片或摄像头画面；抓拍在后台完成。</div>
              </div>
              <div class="flex flex-col gap-1.5">
                <div class="field-label">摄像头状态</div>
                <div class="flex items-center gap-2">
                  <button type="button" data-action="settings-test-camera" class="btn-secondary btn-sm shrink-0">${icon('camera', 'w-4 h-4')}<span>测试摄像头</span></button>
                </div>
                <div id="camera-test-status" class="text-body-sm font-body-sm leading-relaxed">${cameraStatusHtml(st.camera)}</div>
              </div>
            </div>
            <p class="text-label-md font-label-md text-on-surface-variant leading-relaxed">测试会短暂打开摄像头（系统摄像头指示灯会亮起），不会保存照片。抓拍照片保存在本机并加密，不会上传。</p>
          </section>

          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
            <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
              <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('desktop', 'w-4 h-4')}</div>
              <div><h2 class="text-headline-sm font-headline-sm text-on-surface">托盘菜单与启动</h2><p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">配置任务栏托盘图标行为与系统登录后的启动方式。</p></div>
            </div>
            <label class="flex items-center justify-between gap-4 cursor-pointer select-none p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
              <div><div class="text-title-md font-title-md text-on-surface">开机自动启动（最小化到托盘）</div><div class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">登录系统后自动在后台运行 LyteClass+，托盘图标持续显示监控状态</div></div>
              <input id="settings-autostart" type="checkbox" class="sr-only peer" ${d.ui.autoStart ? 'checked' : ''}>
              <div class="switch-track shrink-0"><span class="switch-thumb"></span></div>
            </label>
            <label class="flex items-center justify-between gap-4 cursor-pointer select-none p-3.5 rounded-sm border border-[#e2e8f0] bg-surface">
              <div><div class="text-title-md font-title-md text-on-surface">启动时最小化到托盘</div><div class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">手动打开程序时不显示主窗口，仅显示托盘图标；监控仍按计划运行</div></div>
              <input id="settings-start-minimized" type="checkbox" class="sr-only peer" ${d.ui.startMinimized ? 'checked' : ''}>
              <div class="switch-track shrink-0"><span class="switch-thumb"></span></div>
            </label>
            <div class="flex items-start gap-2.5 p-3.5 rounded-sm bg-surface-container-low border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface-variant leading-relaxed">
              <span class="text-primary shrink-0 mt-[1px]">${icon('info', 'w-4 h-4')}</span>
              <span>关闭主窗口时程序会最小化到托盘并继续运行。右键托盘图标可打开主控制台、立即抓拍、临时关闭监控或退出；临时关闭与退出均需管理员密码。</span>
            </div>
          </section>

          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
            <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
              <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('database', 'w-4 h-4')}</div>
              <div><h2 class="text-headline-sm font-headline-sm text-on-surface">存储、留存与排除规则</h2><p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">管理本地加密抓拍数据的留存周期与监测范围。</p></div>
            </div>
            <div class="flex flex-col gap-1.5">
              <label class="field-label" for="settings-retention">抓拍与日志留存天数</label>
              <select id="settings-retention" class="select sm:max-w-[220px]">${retentions.map((n) => `<option value="${n}" ${Number(d.storage.retentionDays) === n ? 'selected' : ''}>${n} 天</option>`).join('')}</select>
              <span class="text-body-sm font-body-sm text-on-surface-variant">超过留存期的抓拍照片、记录与审计日志会自动清理；照片使用 AES-256-GCM 加密存储</span>
            </div>
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-3">
                <span class="field-label">附加监控目录</span>
                <button type="button" data-action="settings-add-dir" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-label-lg font-label-lg text-on-surface hover:bg-surface-container-low transition-colors">${icon('plus', 'w-4 h-4 text-primary')}<span>添加目录</span></button>
              </div>
              <div id="settings-watch-paths" class="flex flex-col gap-2">${watchPathsHtml()}</div>
              <span class="text-body-sm font-body-sm text-on-surface-variant">默认监测桌面、文档、下载与公共目录；可添加公共盘或教学目录（最多 8 个）</span>
            </div>
            <div class="flex flex-col gap-1.5">
              <label class="field-label" for="settings-ignore-apps">免提醒应用</label>
              <textarea id="settings-ignore-apps" rows="2" class="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-[#e2e8f0] text-body-sm font-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary-container focus:border-primary-container" placeholder="每行一个进程名，例如 chrome.exe、winword.exe" spellcheck="false">${esc((d.storage.ignoreApps || []).join('\n'))}</textarea>
              <span class="text-body-sm font-body-sm text-on-surface-variant">列表中的应用启动时不触发提醒与抓拍（如教学常用软件）；不区分大小写，最多 40 个</span>
            </div>
            <div class="p-3.5 rounded-sm border border-[#e2e8f0] bg-surface flex flex-col gap-2">
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <span class="field-label">本地数据目录</span>
                <button type="button" data-action="settings-open-data" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#e2e8f0] bg-surface-container-lowest text-label-lg font-label-lg text-on-surface hover:bg-surface-container-low transition-colors">${icon('folder', 'w-4 h-4')}<span>打开数据目录</span></button>
              </div>
              <div class="text-body-sm font-body-sm text-on-surface-variant break-all">${esc(st.dataDir)}</div>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <span class="text-label-md font-label-md text-on-surface-variant">照片密钥保护：</span>
                <span id="key-protection-badge">${keyProtectionHtml(kp)}</span>
              </div>
            </div>
          </section>

          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-4">
            <div class="flex items-start gap-3 pb-3.5 border-b border-[#e2e8f0]">
              <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('users', 'w-4 h-4')}</div>
              <div><h2 class="text-headline-sm font-headline-sm text-on-surface">班级与终端信息</h2><p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">用于控制台、记录与导出报告中的身份标识和同意书核对展示。</p></div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="flex flex-col gap-1.5">
                <label class="field-label" for="settings-class-name">班级 / 教室名称</label>
                <input id="settings-class-name" class="input" type="text" maxlength="40" value="${esc(d.classInfo.className)}">
              </div>
              <div class="flex flex-col gap-1.5">
                <label class="field-label" for="settings-terminal-name">终端名称</label>
                <input id="settings-terminal-name" class="input" type="text" maxlength="24" value="${esc(d.classInfo.terminalName)}">
              </div>
              <div class="flex flex-col gap-1.5">
                <label class="field-label" for="settings-total-students">班级人数</label>
                <input id="settings-total-students" class="input" type="number" min="1" max="200" step="1" value="${esc(d.classInfo.totalStudents)}">
              </div>
              <div class="flex flex-col gap-1.5">
                <label class="field-label" for="settings-consent-signed">已核对签署人数</label>
                <input id="settings-consent-signed" class="input" type="number" min="0" max="200" step="1" value="${esc(d.classInfo.consentSigned)}">
              </div>
            </div>
            <p class="text-label-md font-label-md text-on-surface-variant leading-relaxed">请确保已签署人数与实际情况一致。本软件不能替代学校取得监护人同意的流程，仅用于展示管理员核对结果。</p>
          </section>

          <div class="flex flex-col gap-2">
            <div id="settings-save-error" class="hidden text-label-md font-label-md text-error"></div>
            <div class="flex items-center justify-end gap-3">
              <button type="button" data-action="settings-reset" class="btn-secondary">${icon('undo', 'w-4 h-4')}撤销修改</button>
              <button type="button" data-action="settings-save" class="btn-primary">${icon('save', 'w-4 h-4')}保存设置</button>
            </div>
          </div>
        </div>

        <div class="xl:col-span-5 flex flex-col gap-5">
          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm overflow-hidden">
            <div class="px-5 py-3.5 border-b border-[#e2e8f0]">
              <h2 class="text-headline-sm font-headline-sm text-on-surface">顶部提醒浮层预览</h2>
              <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">屏幕顶部横幅，按模板样式还原；标题与左侧输入联动</p>
            </div>
            <div class="p-4" id="alert-preview-wrap">${alertPreviewHtml(d, s)}</div>
          </section>

          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm overflow-hidden">
            <div class="px-5 py-3.5 border-b border-[#e2e8f0]">
              <h2 class="text-headline-sm font-headline-sm text-on-surface">托盘菜单预览</h2>
              <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">右键任务栏托盘图标即可打开此菜单；双击图标打开主控制台</p>
            </div>
            <div class="p-4">${trayPreviewHtml(st)}</div>
          </section>

          <section class="bg-surface-container-lowest border border-[#e2e8f0] rounded-sm p-5 flex flex-col gap-3">
            <div class="flex items-start gap-3">
              <div class="w-8 h-8 rounded-sm border border-[#e2e8f0] bg-surface text-primary flex items-center justify-center shrink-0">${icon('key', 'w-4 h-4')}</div>
              <div><h2 class="text-headline-sm font-headline-sm text-on-surface">管理员密码</h2><p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5">scrypt 加盐哈希存储，不保存明文</p></div>
            </div>
            <div class="text-label-md font-label-md text-on-surface-variant">上次修改：${esc(pwUpdated)}</div>
            <button type="button" data-action="settings-change-password" class="btn-secondary btn-sm w-fit">${icon('key', 'w-4 h-4')}修改管理员密码</button>
          </section>
        </div>
      </div>
    </div>`;
    updateSettingsSaveChip();
  }

  function refreshSettingsLiveBits() {
    if (!state.data) return;
    const cam = state.data.status.camera;
    const el = $('#camera-test-status');
    if (el) el.innerHTML = cameraStatusHtml(cam);
    const tp = $('#tray-preview-status-text');
    if (tp) tp.textContent = trayStatusText(state.data.status.statusCode);
    const kb = $('#key-protection-badge');
    if (kb) kb.innerHTML = keyProtectionHtml(state.data.status.keyProtection);
  }

  function parseIgnoreApps(value) {
    return [...new Set(String(value || '').split(/[\n,，;；]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
  }

  async function handleTestCamera(btn) {
    if (!btn || btn.disabled) return;
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${icon('camera', 'w-4 h-4')}<span>检测中...</span>`;
    let res;
    try { res = await api.testCamera(); } catch (err) { res = { ok: false, error: err.message || '摄像头检测失败' }; }
    if (btn.isConnected) {
      btn.disabled = false;
      btn.innerHTML = original;
    }
    const el = $('#camera-test-status');
    if (el) el.innerHTML = cameraStatusHtml({ lastTest: { ok: Boolean(res && res.ok), label: res && res.label, error: res && res.error }, lastError: res && !res.ok ? res.error : null });
    if (res && res.ok) toast(`摄像头可用${res.label ? `：${res.label}` : ''}`, 'success');
    else toast((res && res.error) || '摄像头不可用', 'error');
  }

  async function handleSaveSettings(btn) {
    const d = state.settingsDraft;
    const errEl = $('#settings-save-error');
    const fail = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
      toast(msg, 'error');
    };
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
    const className = String(d.classInfo.className || '').trim();
    const terminalName = String(d.classInfo.terminalName || '').trim();
    const totalStudents = Number(d.classInfo.totalStudents);
    const consentSigned = Number(d.classInfo.consentSigned);
    if (!className || className.length > 40) return fail('班级/教室名称需为 1–40 个字符');
    if (!terminalName || terminalName.length > 24) return fail('终端名称需为 1–24 个字符');
    if (!Number.isInteger(totalStudents) || totalStudents < 1 || totalStudents > 200) return fail('班级人数需为 1–200 的整数');
    if (!Number.isInteger(consentSigned) || consentSigned < 0 || consentSigned > totalStudents) return fail('已核对签署人数需为 0–班级人数 之间的整数');
    if (d.storage.ignoreApps.length > 40) return fail('免提醒应用最多 40 个');

    const patch = clone(d);
    patch.classInfo = { className, terminalName, totalStudents, consentSigned };
    patch.alert.durationSec = 2;
    patch.alert.captureDelaySec = 0;
    patch.storage.retentionDays = Number(d.storage.retentionDays);
    patch.storage.ignoreApps = parseIgnoreApps(d.storage.ignoreApps.join('\n'));
    patch.ui = { autoStart: Boolean(d.ui.autoStart), startMinimized: Boolean(d.ui.startMinimized) };

    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${icon('save', 'w-4 h-4')}保存中...`;
    let res;
    try { res = await api.saveSettings(patch); } catch (err) { res = { ok: false, error: err.message || '保存失败' }; }
    btn.disabled = false;
    btn.innerHTML = original;
    if (!res || !res.ok) return fail((res && res.error) || '保存失败，请检查设置');
    state.data = res.state;
    state.settingsDirty = false;
    resetSettingsDraft();
    if (state.route === 'settings') renderSettingsPage();
    updateHeader();
    toast('设置已保存并生效', 'success');
  }

  // ---------- Notification popover ----------

  function closePopover() {
    const p = $('#notif-popover');
    if (p) {
      p.classList.add('hidden');
      p.innerHTML = '';
    }
    state.notifOpen = false;
  }

  async function togglePopover() {
    if (state.notifOpen) {
      closePopover();
      return;
    }
    state.notifOpen = true;
    const p = $('#notif-popover');
    p.classList.remove('hidden');
    p.innerHTML = `<div class="px-4 py-3 border-b border-[#e2e8f0] flex items-center justify-between"><span class="text-title-md font-title-md text-on-surface">最近动态</span><span class="text-label-md font-label-md text-on-surface-variant">加载中...</span></div>
      <div class="p-5 text-center text-body-sm font-body-sm text-on-surface-variant">正在读取最近记录...</div>`;
    let res;
    try { res = await api.listRecords({ date: 'all', type: 'all', page: 1, pageSize: 5 }); } catch (err) { res = { ok: false, error: err.message }; }
    if (!state.notifOpen) return;
    if (!res || !res.ok) {
      p.innerHTML = `<div class="px-4 py-3 border-b border-[#e2e8f0]"><span class="text-title-md font-title-md text-on-surface">最近动态</span></div>
        <div class="p-5 text-center text-body-sm font-body-sm text-error">${esc((res && res.error) || '读取失败')}</div>`;
      return;
    }
    if (!res.items.length) {
      p.innerHTML = `<div class="px-4 py-3 border-b border-[#e2e8f0]"><span class="text-title-md font-title-md text-on-surface">最近动态</span></div>
        <div class="p-6 text-center"><div class="w-10 h-10 mx-auto rounded-sm bg-surface-container-low border border-[#e2e8f0] flex items-center justify-center text-primary mb-2">${icon('bell', 'w-5 h-5')}</div>
        <div class="text-body-sm font-body-sm text-on-surface-variant">暂无触发提醒或抓拍记录</div></div>`;
      return;
    }
    cacheEvents(res.items);
    p.innerHTML = `<div class="px-4 py-3 border-b border-[#e2e8f0] flex items-center justify-between">
        <span class="text-title-md font-title-md text-on-surface">最近动态</span>
        <button type="button" data-action="popover-all" class="text-label-md font-label-md text-primary hover:underline">查看全部</button>
      </div>
      <div class="divide-y divide-[#e2e8f0]">
        ${res.items.map((evt) => {
          const tag = recordTag(evt);
          return `<button type="button" data-action="popover-view" data-id="${esc(evt.id)}" class="w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors flex items-start gap-3">
            <span class="mt-1.5 w-2 h-2 rounded-sm shrink-0 ${evt.type === 'app_open' ? 'bg-tertiary-container' : evt.type === 'manual' ? 'bg-outline' : 'bg-primary-container'}"></span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center justify-between gap-2 text-label-sm font-label-sm text-on-surface-variant"><span class="px-1.5 py-0.5 rounded-sm border ${tag.cls}">${tag.label}</span><span class="tabular-nums">${fmtTime(evt.ts)}</span></span>
              <span class="block text-body-sm font-body-sm text-on-surface mt-1.5 truncate">${esc(evt.title)}</span>
            </span>
          </button>`;
        }).join('')}
      </div>`;
  }

  // ---------- Event handlers ----------

  function updateAlertPreview() {
    const wrap = $('#alert-preview-wrap');
    if (wrap && state.settingsDraft && state.data) {
      wrap.innerHTML = alertPreviewHtml(state.settingsDraft, state.data.settings);
    }
  }

  function refreshScheduleWindowsDom(focusLast = false) {
    const list = $('#schedule-list');
    if (!list || !state.scheduleDraft) return;
    list.innerHTML = scheduleWindowsHtml();
    if (focusLast) {
      const inputs = $$('#schedule-list [data-window-field="label"]');
      const last = inputs[inputs.length - 1];
      if (last) {
        last.focus();
        last.select();
      }
    }
  }

  async function handleAction(action, el) {
    if (el.disabled) return;
    switch (action) {
      case 'open-disable': openDisableModal(); break;
      case 'resume-monitor': await resumeMonitoring(); break;
      case 'manual-capture': await handleManualCapture(el); break;
      case 'open-all-records': openAllRecords(); break;
      case 'open-record': openPhotoModal(el.dataset.id); break;
      case 'open-schedule': navigate('schedule'); break;
      case 'retry-records': loadRecords(); break;
      case 'records-type': {
        state.records.query.type = el.dataset.type || 'all';
        state.records.query.page = 1;
        updateTypeButtons();
        loadRecords();
        break;
      }
      case 'records-page': {
        const page = Number(el.dataset.page);
        if (!Number.isFinite(page)) break;
        state.records.query.page = page;
        loadRecords();
        const list = $('#records-list');
        if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      }
      case 'records-empty-history': {
        state.records.query.date = 'all';
        state.records.query.page = 1;
        const sel = $('#records-date');
        if (sel) sel.value = 'all';
        loadRecords();
        break;
      }
      case 'records-reset': {
        state.records.query = { date: 'today', type: 'all', keyword: '', page: 1, pageSize: 4 };
        renderRecordsPage();
        break;
      }
      case 'record-view': openPhotoModal(el.dataset.id); break;
      case 'record-delete': {
        const evt = state.eventCache.get(el.dataset.id);
        if (evt) openDeleteModal(evt);
        else toast('记录不存在或已被删除', 'error');
        break;
      }
      case 'records-batch-delete': openBatchDeleteModal(); break;
      case 'photo-tab': {
        const kind = el.dataset.kind === 'screen' ? 'screen' : 'full';
        if (state.modal && state.modal.onPhotoTab) state.modal.onPhotoTab(kind);
        $$('#photo-tabs [data-action="photo-tab"]').forEach((b) => {
          const active = b.dataset.kind === kind;
          b.className = active
            ? 'photo-tab-btn px-3 py-1.5 rounded-sm text-label-lg font-label-lg border transition-colors bg-primary-container text-on-primary border-primary'
            : 'photo-tab-btn px-3 py-1.5 rounded-sm text-label-lg font-label-lg border transition-colors bg-surface-container-lowest text-on-surface-variant border-[#e2e8f0] hover:text-on-surface';
        });
        break;
      }
      case 'export-records': await handleExport(); break;
      case 'schedule-add-window': {
        const d = state.scheduleDraft;
        if (!d) break;
        if (d.schedule.windows.length >= 12) {
          toast('最多可配置 12 个监控时段', 'warn');
          break;
        }
        d.schedule.windows.push({
          id: `win-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`,
          label: '新监控时段',
          start: '08:00',
          end: '09:00',
          days: [1, 2, 3, 4, 5],
          enabled: true
        });
        markScheduleDirty();
        refreshScheduleWindowsDom(true);
        break;
      }
      case 'schedule-remove-window': {
        const d = state.scheduleDraft;
        if (!d) break;
        d.schedule.windows = d.schedule.windows.filter((w) => w.id !== el.dataset.id);
        markScheduleDirty();
        refreshScheduleWindowsDom();
        break;
      }
      case 'schedule-day': {
        const d = state.scheduleDraft;
        if (!d) break;
        const w = d.schedule.windows.find((x) => x.id === el.dataset.id);
        if (!w) break;
        const day = Number(el.dataset.day);
        const on = w.days.includes(day);
        if (on) w.days = w.days.filter((x) => x !== day);
        else w.days = [...w.days, day].sort((a, b) => a - b);
        el.className = on
          ? 'px-2 py-0.5 rounded-sm text-label-sm font-label-sm bg-surface-container-low/40 border border-dashed border-[#e2e8f0] text-outline hover:text-on-surface transition-colors'
          : 'px-2 py-0.5 rounded-sm text-label-sm font-label-sm bg-surface-container-lowest border border-[#e2e8f0] text-on-surface-variant hover:border-primary/40 transition-colors';
        markScheduleDirty();
        break;
      }
      case 'schedule-save': await handleSaveSchedule(el); break;
      case 'schedule-change-password':
      case 'settings-change-password': openChangePasswordModal(); break;
      case 'settings-add-dir': {
        const d = state.settingsDraft;
        if (!d) break;
        if (d.storage.extraWatchPaths.length >= 8) {
          toast('附加监控目录最多 8 个', 'warn');
          break;
        }
        let res;
        try { res = await api.chooseDirectory('选择附加监控目录'); } catch (err) { res = { ok: false, error: err.message }; }
        if (res && res.ok && res.path) {
          if (d.storage.extraWatchPaths.includes(res.path)) {
            toast('该目录已在监控列表中', 'info');
          } else {
            d.storage.extraWatchPaths.push(res.path);
            const box = $('#settings-watch-paths');
            if (box) box.innerHTML = watchPathsHtml();
            markSettingsDirty();
            toast('已添加附加监控目录，保存后生效', 'success');
          }
        } else if (res && !res.canceled && res.error) {
          toast(res.error, 'error');
        }
        break;
      }
      case 'settings-remove-dir': {
        const d = state.settingsDraft;
        if (!d) break;
        const idx = Number(el.dataset.index);
        if (Number.isInteger(idx) && idx >= 0 && idx < d.storage.extraWatchPaths.length) {
          d.storage.extraWatchPaths.splice(idx, 1);
          const box = $('#settings-watch-paths');
          if (box) box.innerHTML = watchPathsHtml();
          markSettingsDirty();
        }
        break;
      }
      case 'settings-open-data':
      case 'help-open-data': {
        let res;
        try { res = await api.openDataDir(); } catch (err) { res = { ok: false, error: err.message }; }
        if (res && res.ok) toast('已打开本地数据目录', 'success');
        else toast((res && res.error) || '无法打开数据目录', 'error');
        break;
      }
      case 'settings-test-camera': await handleTestCamera(el); break;
      case 'settings-save': await handleSaveSettings(el); break;
      case 'settings-reset': {
        resetSettingsDraft();
        renderSettingsPage();
        toast('已撤销未保存的修改', 'info');
        break;
      }
      case 'popover-view': {
        const id = el.dataset.id;
        closePopover();
        openPhotoModal(id);
        break;
      }
      case 'popover-all': closePopover(); openAllRecords(); break;
      default: break;
    }
  }

  function bindEvents() {
    // Static navigation
    $$('#sidebar [data-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeMobileSidebar();
        if (btn.dataset.route === 'records' && state.route !== 'records') {
          state.records.query = { date: 'today', type: 'all', keyword: '', page: 1, pageSize: 4 };
          state.records.initialized = true;
        }
        navigate(btn.dataset.route);
      });
    });
    $('#sidebar-verify-btn').addEventListener('click', () => {
      if (state.data && state.data.status.tempDisabled) resumeMonitoring();
      else openDisableModal();
    });
    const lockConsoleBtn = $('#lock-console-btn');
    if (lockConsoleBtn) {
      lockConsoleBtn.addEventListener('click', async () => {
        if (!state.data || !state.data.status.setupComplete) return;
        let res;
        try { res = await api.lockConsole(); } catch (err) { res = { ok: false, error: err.message }; }
        if (!res || !res.ok) {
          toast((res && res.error) || '锁定控制页面失败', 'error');
          return;
        }
        if (res.state) applyState(res.state);
        if (!state.lockVisible) showLockScreen();
      });
    }
    $('#lock-screen-btn').addEventListener('click', openLockModal);
    $('#help-btn').addEventListener('click', openHelpModal);
    $('#avatar-btn').addEventListener('click', () => navigate('settings'));
    $('#bell-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      togglePopover();
    });
    $('#global-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const kw = e.target.value.trim();
        if (kw) searchRecords(kw);
      }
    });
    $('#mobile-menu-btn').addEventListener('click', () => {
      const sb = $('#sidebar');
      const bd = $('#mobile-backdrop');
      const showing = sb.classList.contains('hidden');
      sb.classList.toggle('hidden', !showing);
      sb.classList.toggle('flex', showing);
      bd.classList.toggle('hidden', !showing);
    });
    $('#mobile-backdrop').addEventListener('click', closeMobileSidebar);
    window.addEventListener('hashchange', renderRoute);

    // Delegated clicks (actions, modal close, popover outside)
    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-modal-close]');
      if (closeBtn) {
        const cb = state.modal && state.modal.onClose;
        closeModal();
        if (cb) cb();
        return;
      }
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        handleAction(actionEl.dataset.action, actionEl);
        return;
      }
      if (state.notifOpen && !e.target.closest('#notif-popover') && !e.target.closest('#bell-btn')) {
        closePopover();
      }
    });

    // Delegated form inputs for #view
    const view = $('#view');
    view.addEventListener('input', (e) => {
      const t = e.target;
      if (!t || !t.id && !t.dataset.windowField) return;
      if (t.id === 'records-search') {
        if (state.records.searchTimer) clearTimeout(state.records.searchTimer);
        state.records.searchTimer = setTimeout(() => {
          state.records.searchTimer = null;
          state.records.query.keyword = t.value.trim();
          state.records.query.page = 1;
          if (state.route === 'records') loadRecords({ silent: true });
        }, 260);
        return;
      }
      if (t.id === 'schedule-alert-title' && state.scheduleDraft) {
        state.scheduleDraft.alertTitle = t.value;
        markScheduleDirty();
        return;
      }
      if (t.dataset.windowField && state.scheduleDraft) {
        const w = state.scheduleDraft.schedule.windows.find((x) => x.id === t.dataset.id);
        if (w) {
          w[t.dataset.windowField] = t.value;
          markScheduleDirty();
        }
        return;
      }
      if (t.id === 'settings-alert-title' && state.settingsDraft) {
        state.settingsDraft.alert.title = t.value;
        const pt = $('#alert-preview-title');
        if (pt) pt.textContent = t.value || '（请输入提醒文案）';
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-class-name' && state.settingsDraft) {
        state.settingsDraft.classInfo.className = t.value;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-terminal-name' && state.settingsDraft) {
        state.settingsDraft.classInfo.terminalName = t.value;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-total-students' && state.settingsDraft) {
        state.settingsDraft.classInfo.totalStudents = t.value;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-consent-signed' && state.settingsDraft) {
        state.settingsDraft.classInfo.consentSigned = t.value;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-ignore-apps' && state.settingsDraft) {
        state.settingsDraft.storage.ignoreApps = parseIgnoreApps(t.value);
        markSettingsDirty();
      }
    });

    view.addEventListener('change', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'records-date') {
        state.records.query.date = t.value;
        state.records.query.page = 1;
        if (state.route === 'records') loadRecords();
        return;
      }
      if (t.id === 'records-select-all') {
        // 全选/取消全选“当前页”的记录
        const items = (state.records.result && state.records.result.items) || [];
        for (const e of items) {
          if (t.checked) state.records.selected.add(e.id);
          else state.records.selected.delete(e.id);
        }
        const list = $('#records-list');
        if (list) {
          $$('[data-record-select]', list).forEach((box) => { box.checked = t.checked; });
          $$('article', list).forEach((card) => {
            card.classList.toggle('border-primary', t.checked);
            card.classList.toggle('border-[#e2e8f0]', !t.checked);
          });
        }
        updateSelectionUi();
        return;
      }
      if (t.dataset && t.dataset.recordSelect) {
        const id = t.dataset.recordSelect;
        if (t.checked) state.records.selected.add(id);
        else state.records.selected.delete(id);
        const card = t.closest('article');
        if (card) {
          card.classList.toggle('border-primary', t.checked);
          card.classList.toggle('border-[#e2e8f0]', !t.checked);
        }
        updateSelectionUi();
        return;
      }
      if (t.id === 'master-schedule-toggle' && state.scheduleDraft) {
        state.scheduleDraft.schedule.enabled = t.checked;
        markScheduleDirty();
        return;
      }
      if (t.dataset.rule && state.scheduleDraft) {
        state.scheduleDraft.rules[t.dataset.rule] = t.checked;
        markScheduleDirty();
        return;
      }
      if (t.dataset.windowEnabled !== undefined && state.scheduleDraft) {
        const w = state.scheduleDraft.schedule.windows.find((x) => x.id === t.dataset.id);
        if (w) {
          w.enabled = t.checked;
          markScheduleDirty();
        }
        return;
      }
      if (t.dataset.windowField && state.scheduleDraft) {
        const w = state.scheduleDraft.schedule.windows.find((x) => x.id === t.dataset.id);
        if (w) {
          w[t.dataset.windowField] = t.value;
          markScheduleDirty();
        }
        return;
      }
      if (!state.settingsDraft) return;
      if (t.id === 'settings-capture-enabled') {
        state.settingsDraft.alert.captureEnabled = t.checked;
        markSettingsDirty();
        updateAlertPreview();
        return;
      }
      if (t.id === 'settings-autostart') {
        state.settingsDraft.ui.autoStart = t.checked;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-start-minimized') {
        state.settingsDraft.ui.startMinimized = t.checked;
        markSettingsDirty();
        return;
      }
      if (t.id === 'settings-retention') {
        state.settingsDraft.storage.retentionDays = Number(t.value);
        markSettingsDirty();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.notifOpen) {
          closePopover();
          return;
        }
        if (state.modal && state.modal.closable) {
          const cb = state.modal.onClose;
          closeModal();
          if (cb) cb();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const input = $('#global-search');
        if (input) {
          input.focus();
          input.select();
        }
      }
    });
  }

  function closeMobileSidebar() {
    const sb = $('#sidebar');
    const bd = $('#mobile-backdrop');
    if (!sb || !bd) return;
    if (window.innerWidth < 1024) {
      sb.classList.add('hidden');
      sb.classList.remove('flex');
      bd.classList.add('hidden');
    }
  }

  // ---------- Bootstrap ----------

  async function init() {
    bindEvents();
    let st;
    try {
      st = await api.getState();
    } catch (err) {
      const view = $('#view');
      if (view) {
        view.innerHTML = `<div class="card p-8 max-w-lg mx-auto text-center"><div class="text-error mb-2">${icon('alert', 'w-8 h-8 mx-auto')}</div><h2 class="text-headline-sm font-headline-sm">无法连接本地服务</h2><p class="text-body-sm text-on-surface-variant mt-2">${esc(err.message || '请重新启动 LyteClass+')}</p></div>`;
      }
      return;
    }
    if (!st || !st.status) {
      toast('无法读取本地状态，请重新启动 LyteClass+', 'error');
      return;
    }
    state.data = st;
    if (st.recent) cacheEvents(st.recent);
    updateHeader();
    if (st.status.consoleLocked) showLockScreen();

    if (!st.status.setupComplete) {
      if (location.hash !== '#/dashboard') history.replaceState(null, '', '#/dashboard');
      renderRoute();
      showSetupModal();
    } else {
      if (!/^#\/(dashboard|records|schedule|settings)/.test(location.hash || '')) {
        history.replaceState(null, '', '#/dashboard');
      }
      renderRoute();
      if (st.warnings && st.warnings.length) {
        setTimeout(() => toast(st.warnings[0], 'warn'), 700);
      }
    }

    api.onStateChanged((next) => applyState(next));
    api.onEventNew((evt) => {
      if (evt) cacheEvents([evt]);
      if (state.route === 'records') scheduleRecordsRefresh();
    });
    api.onEventUpdated((evt) => {
      if (evt) cacheEvents([evt]);
      if (state.route === 'records') scheduleRecordsRefresh();
    });
    api.onNavigate((route) => {
      if (state.data && state.data.status.consoleLocked) return;
      if (!['dashboard', 'records', 'schedule', 'settings'].includes(route)) return;
      if (route === 'records') {
        state.records.query = { date: 'today', type: 'all', keyword: '', page: 1, pageSize: 4 };
        state.records.initialized = true;
      }
      navigate(route);
    });
    api.onOpenDisableModal(() => {
      if (!state.data || !state.data.status.setupComplete) return;
      if (state.data.status.consoleLocked) return;
      if (state.data.status.tempDisabled) toast('监控当前已临时关闭，可在控制台或托盘中恢复', 'info');
      else openDisableModal();
    });
    api.onOpenQuitModal(() => {
      if (state.data && state.data.status.setupComplete && !state.data.status.consoleLocked) openQuitModal();
    });
    api.onShowLockScreen(() => showLockScreen());
    api.onHideLockScreen(() => hideLockScreen());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
