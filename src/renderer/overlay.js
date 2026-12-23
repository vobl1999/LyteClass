'use strict';

(function () {
  const els = {
    banner: document.getElementById('alert-banner'),
    badge: document.getElementById('state-badge'),
    stateText: document.getElementById('state-text'),
    title: document.getElementById('overlay-title'),
    subtitle: document.getElementById('overlay-subtitle'),
    terminal: document.getElementById('overlay-terminal'),
    time: document.getElementById('overlay-time'),
    dismiss: document.getElementById('dismiss-btn')
  };

  let current = null;

  function pad2(n) { return String(n).padStart(2, '0'); }
  function clock(ts) {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function setBadge(kind, text) {
    els.badge.className = `inline-flex items-center gap-1.5 px-2 py-0.5 rounded border w-fit badge-${kind}`;
    els.stateText.textContent = text;
  }
  function replayEnter() {
    els.banner.classList.remove('overlay-enter');
    // Force a reflow so the entrance animation replays for each new alert.
    void els.banner.offsetWidth;
    els.banner.classList.add('overlay-enter');
  }

  function render(payload) {
    current = payload;
    const evt = payload.event;
    els.title.textContent = payload.alertTitle || '你的行为已被记录';
    const captureText = payload.captureEnabled
      ? '系统已自动调用摄像头留存记录'
      : '系统已记录该操作（未启用摄像头抓拍）';
    els.subtitle.textContent = `检测到受控操作：${payload.actionSummary}，${captureText}`;
    els.subtitle.title = els.subtitle.textContent;
    els.terminal.textContent = `终端 ${evt.terminal || '本机'}`;
    els.time.textContent = `${payload.windowLabel || '监控时段'} · ${clock(evt.ts)}`;
    if (payload.captureEnabled) {
      setBadge('capturing', '正在抓拍');
    } else {
      setBadge('idle', '仅记录');
    }
    replayEnter();
  }

  function onCapture(state) {
    if (!current || !state || state.eventId !== current.event.id) return;
    if (state.status === 'captured') {
      setBadge('captured', '已留证');
    } else if (state.status === 'failed') {
      setBadge('failed', '未抓拍');
    } else if (state.status === 'disabled') {
      setBadge('idle', '仅记录');
    } else if (state.status === 'capturing') {
      setBadge('capturing', '正在抓拍');
    }
  }

  els.dismiss.addEventListener('click', () => {
    if (window.overlayApi) window.overlayApi.dismiss();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (window.overlayApi) window.overlayApi.dismiss();
    }
  });

  if (window.overlayApi) {
    window.overlayApi.onShow(render);
    window.overlayApi.onCapture(onCapture);
  }
})();
