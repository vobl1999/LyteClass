'use strict';

const { desktopCapturer, screen } = require('electron');

const MAX_CAPTURE_WIDTH = 1600;
const THUMB_WIDTH = 360;

function resizeToWidth(image, width) {
  const size = image.getSize();
  if (!size.width || size.width <= width) return image;
  const height = Math.max(1, Math.round((size.height / size.width) * width));
  return image.resize({ width, height, quality: 'good' });
}

/**
 * Grab a JPEG screenshot of the primary display (falls back to the first screen source).
 * Runs entirely in the main process through desktopCapturer; nothing is streamed or uploaded.
 */
async function grabScreen() {
  try {
    const primary = screen.getPrimaryDisplay();
    const bounds = (primary && primary.size) || { width: 1280, height: 720 };
    const scale = Number(primary && primary.scaleFactor) || 1;
    const requestWidth = Math.min(3840, Math.max(640, Math.round(bounds.width * scale)));
    const requestHeight = Math.min(2160, Math.max(360, Math.round(bounds.height * scale)));
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: requestWidth, height: requestHeight },
      fetchWindowIcons: false
    });
    if (!sources || !sources.length) return { ok: false, error: '未检测到可截取的屏幕' };
    const source = sources.find((s) => String(s.display_id) === String(primary && primary.id)) || sources[0];
    const image = source.thumbnail;
    if (!image || image.isEmpty()) return { ok: false, error: '未能获取屏幕画面（可能被系统权限拦截）' };
    const full = resizeToWidth(image, MAX_CAPTURE_WIDTH);
    const fullSize = full.getSize();
    const buffer = full.toJPEG(82);
    if (!buffer || buffer.length < 100) return { ok: false, error: '屏幕截图内容为空' };
    const thumbBuffer = resizeToWidth(full, THUMB_WIDTH).toJPEG(76);
    return {
      ok: true,
      buffer,
      thumbBuffer,
      width: fullSize.width,
      height: fullSize.height,
      display: source.name || ''
    };
  } catch (err) {
    return { ok: false, error: `屏幕截图失败${err && err.message ? `：${String(err.message).slice(0, 80)}` : ''}` };
  }
}

module.exports = { grabScreen, MAX_CAPTURE_WIDTH, THUMB_WIDTH };
