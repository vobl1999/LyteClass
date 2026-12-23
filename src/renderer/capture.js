'use strict';

(function () {
  const video = document.getElementById('cam');
  const canvas = document.getElementById('canvas');
  let stream = null;

  function stopStream() {
    if (stream) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      stream = null;
    }
    try { video.pause(); } catch { /* ignore */ }
    try { video.srcObject = null; } catch { /* ignore */ }
  }

  function mapError(err) {
    const name = (err && err.name) || '';
    const msg = (err && err.message) || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return '摄像头权限被拒绝，请在系统隐私设置中允许 LyteClass+ 使用摄像头';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return '未检测到摄像头设备';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '摄像头正被其他程序占用，或设备无法启动';
    }
    if (name === 'OverconstrainedError') {
      return '摄像头不支持所需的画面规格';
    }
    if (name === 'AbortError') {
      return '摄像头启动被中断，请重试';
    }
    return `摄像头调用失败${msg ? `：${msg.slice(0, 120)}` : ''}`;
  }

  async function openStream() {
    stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw Object.assign(new Error('当前环境不支持摄像头访问'), { name: 'NotSupportedError' });
    }
    let media;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
      });
    } catch (err) {
      if (err && err.name === 'OverconstrainedError') {
        media = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } else {
        throw err;
      }
    }
    stream = media;
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    const started = Date.now();
    while (video.videoWidth === 0 || video.videoHeight === 0) {
      if (Date.now() - started > 5000) throw Object.assign(new Error('摄像头画面初始化超时'), { name: 'NotReadableError' });
      await new Promise((r) => setTimeout(r, 80));
    }
    // Let auto-exposure settle briefly without keeping the camera on between captures.
    await new Promise((r) => setTimeout(r, 320));
    const track = stream.getVideoTracks()[0];
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      label: track && track.label ? track.label : ''
    };
  }

  async function grabOnce() {
    const info = await openStream();
    try {
      const targetW = Math.min(1280, info.width || 1280);
      const targetH = Math.max(1, Math.round((info.height || 720) * (targetW / (info.width || 1280))));
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);

      const thumbW = 360;
      const thumbH = Math.max(1, Math.round(targetH * (thumbW / targetW)));
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbW;
      thumbCanvas.height = thumbH;
      thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, thumbW, thumbH);
      const thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.76);
      return { ok: true, dataUrl, thumbDataUrl, width: targetW, height: targetH, deviceLabel: info.label };
    } finally {
      stopStream();
    }
  }

  window.__cgGrab = async function () {
    try {
      return await grabOnce();
    } catch (err) {
      stopStream();
      return { ok: false, error: mapError(err) };
    }
  };

  window.__cgTest = async function () {
    try {
      const info = await openStream();
      stopStream();
      return { ok: true, label: info.label, width: info.width, height: info.height };
    } catch (err) {
      stopStream();
      return { ok: false, error: mapError(err) };
    }
  };

  window.__cgReady = true;
})();
