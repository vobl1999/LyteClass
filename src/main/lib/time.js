'use strict';

const DAY_NAMES = { 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 0: '周日' };
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDateKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDateTime(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function formatTime(ts = Date.now()) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function formatClock(ts = Date.now()) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatCompact(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

function parseTimeToMinutes(str) {
  if (typeof str !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(str.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function startOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function endOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

function addDays(ts, days) {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function atMinutes(ts, minutes) {
  const d = new Date(ts);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
}

/**
 * Pure schedule evaluation. Days use JS convention: 0 = Sunday ... 6 = Saturday.
 * Windows with end <= start are treated as crossing midnight.
 */
function getScheduleStatus(schedule, now = Date.now()) {
  if (!schedule || !schedule.enabled) {
    return { allDay: true, inWindow: false, current: null, next: null, nextAt: null };
  }
  const windows = (schedule.windows || []).filter((w) => w && w.enabled !== false);
  const nowDate = new Date(now);
  const today = nowDate.getDay();
  const yesterday = (today + 6) % 7;
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  let current = null;
  for (const w of windows) {
    const start = parseTimeToMinutes(w.start);
    const end = parseTimeToMinutes(w.end);
    if (start == null || end == null || start === end) continue;
    const days = Array.isArray(w.days) ? w.days : [];
    let hit = false;
    if (end > start) {
      hit = days.includes(today) && nowMin >= start && nowMin < end;
    } else {
      hit = (days.includes(today) && nowMin >= start) || (days.includes(yesterday) && nowMin < end);
    }
    if (hit) {
      current = w;
      break;
    }
  }

  let next = null;
  let nextAt = null;
  for (let offset = 0; offset <= 7; offset += 1) {
    const dayTs = addDays(startOfDay(now), offset);
    const dayDow = new Date(dayTs).getDay();
    for (const w of windows) {
      const start = parseTimeToMinutes(w.start);
      if (start == null) continue;
      if (!Array.isArray(w.days) || !w.days.includes(dayDow)) continue;
      const candidate = atMinutes(dayTs, start);
      if (candidate <= now) continue;
      if (nextAt == null || candidate < nextAt) {
        nextAt = candidate;
        next = w;
      }
    }
    if (nextAt != null && offset >= 1) break;
  }

  return { allDay: false, inWindow: Boolean(current), current, next, nextAt };
}

function describeDays(days) {
  const list = DAY_ORDER.filter((d) => (days || []).includes(d));
  if (list.length === 7) return '每天';
  if (list.length === 5 && [1, 2, 3, 4, 5].every((d) => list.includes(d))) return '工作日';
  return list.map((d) => DAY_NAMES[d]).join('、');
}

module.exports = {
  DAY_NAMES,
  DAY_ORDER,
  pad2,
  formatDateKey,
  formatDateTime,
  formatTime,
  formatClock,
  formatCompact,
  parseTimeToMinutes,
  startOfDay,
  endOfDay,
  addDays,
  getScheduleStatus,
  describeDays
};
