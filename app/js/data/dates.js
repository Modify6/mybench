/* ============================================================
 * data/dates.js — 日期差 / 日期加减 / 工作日 / 年龄 纯计算
 * ------------------------------------------------------------
 * 全部按 UTC 日历日计算，避免本地时区与夏令时把「一天」拉长或缩短。
 * 对外接收 / 返回 `YYYY-MM-DD` 字符串。
 * ============================================================ */

const MS_DAY = 86400000;

export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const ZODIACS = [
  { name: '鼠', branch: '子', emoji: '🐭' },
  { name: '牛', branch: '丑', emoji: '🐮' },
  { name: '虎', branch: '寅', emoji: '🐯' },
  { name: '兔', branch: '卯', emoji: '🐰' },
  { name: '龙', branch: '辰', emoji: '🐲' },
  { name: '蛇', branch: '巳', emoji: '🐍' },
  { name: '马', branch: '午', emoji: '🐴' },
  { name: '羊', branch: '未', emoji: '🐑' },
  { name: '猴', branch: '申', emoji: '🐵' },
  { name: '鸡', branch: '酉', emoji: '🐔' },
  { name: '狗', branch: '戌', emoji: '🐶' },
  { name: '猪', branch: '亥', emoji: '🐷' },
];

export const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];

/** 公历年份 → 生肖与干支；农历春节前出生仍属上一生肖 */
export function zodiacOfYear(year) {
  const y = Math.trunc(Number(year));
  if (!Number.isFinite(y)) return null;
  const index = (((y - 4) % 12) + 12) % 12;
  const stem = HEAVENLY_STEMS[(((y - 4) % 10) + 10) % 10];
  const z = ZODIACS[index];
  return { year: y, index, name: z.name, branch: z.branch, emoji: z.emoji, stem, ganzhi: stem + z.branch };
}

/** 以选中生肖所在轮次展开 12 年：鼠年 → 猪年 */
export function zodiacCycle(year) {
  const z = zodiacOfYear(year);
  if (!z) return [];
  const start = z.year - z.index;
  return Array.from({ length: 12 }, (_, i) => zodiacOfYear(start + i));
}

export const DATE_UNITS = [
  { id: 'day', name: '天' },
  { id: 'week', name: '周' },
  { id: 'month', name: '月' },
  { id: 'year', name: '年' },
  { id: 'workday', name: '工作日' },
];

export function isDateUnit(id) {
  return DATE_UNITS.some((u) => u.id === id);
}

export function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** 某年某月（1–12）的天数 */
export function daysInMonth(year, month) {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[Math.min(12, Math.max(1, Math.round(month))) - 1] || 0;
}

const pad2 = (n) => String(n).padStart(2, '0');

/** 严格解析 `YYYY-MM-DD`，非法日期返回 null */
export function parseDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

export function formatDate(y, m, d) {
  return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
}

export function isValidDate(value) {
  return parseDate(value) !== null;
}

/** 日期 → UTC 毫秒（仅用日历部分） */
export function dateToTime(value) {
  const p = parseDate(value);
  if (!p) return NaN;
  const d = new Date(0);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCFullYear(p.y, p.m - 1, p.d);
  return d.getTime();
}

export function timeToDate(ms) {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  if (y < 1 || y > 9999) return null;
  return formatDate(y, d.getUTCMonth() + 1, d.getUTCDate());
}

/** 本地日历的今天，避免 UTC 跨日 */
export function todayISO() {
  const d = new Date();
  return formatDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function addDays(value, n) {
  const t = dateToTime(value);
  if (!Number.isFinite(t)) return null;
  return timeToDate(t + Math.trunc(Number(n) || 0) * MS_DAY);
}

/** 加月份；目标月份天数不足时夹到月末（1/31 + 1 月 → 2/28 或 2/29） */
export function addMonths(value, n) {
  const p = parseDate(value);
  if (!p) return null;
  const total = p.y * 12 + (p.m - 1) + Math.trunc(Number(n) || 0);
  const y = Math.floor(total / 12);
  if (y < 1 || y > 9999) return null;
  const m = ((total % 12) + 12) % 12 + 1;
  const d = Math.min(p.d, daysInMonth(y, m));
  return formatDate(y, m, d);
}

export function addYears(value, n) {
  return addMonths(value, Math.trunc(Number(n) || 0) * 12);
}

export function weekdayIndex(value) {
  const t = dateToTime(value);
  if (!Number.isFinite(t)) return null;
  return new Date(t).getUTCDay();
}

export function weekdayName(value) {
  const i = weekdayIndex(value);
  return i == null ? '—' : WEEKDAYS[i];
}

export function isWeekend(value) {
  const i = weekdayIndex(value);
  return i === 0 || i === 6;
}

/** 星期一起算的 ISO 周 */
export function isoWeek(value) {
  const t = dateToTime(value);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = dateToTime(formatDate(d.getUTCFullYear(), 1, 1));
  return {
    year: d.getUTCFullYear(),
    week: Math.ceil(((d.getTime() - yearStart) / MS_DAY + 1) / 7),
  };
}

/** 日期详情：星期、年内第几天、季度、ISO 周 */
export function weekInfo(value) {
  const p = parseDate(value);
  if (!p) return null;
  const t = dateToTime(value);
  const yearStart = dateToTime(formatDate(p.y, 1, 1));
  const week = isoWeek(value);
  return {
    weekday: weekdayIndex(value),
    weekdayName: weekdayName(value),
    dayOfYear: Math.round((t - yearStart) / MS_DAY) + 1,
    daysInYear: isLeapYear(p.y) ? 366 : 365,
    quarter: Math.floor((p.m - 1) / 3) + 1,
    isoWeek: week.week,
    isoWeekYear: week.year,
    isWeekend: isWeekend(value),
  };
}

/** 两个日期的自然日差（end − start） */
export function daysBetween(start, end) {
  const a = dateToTime(start);
  const b = dateToTime(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / MS_DAY);
}

/**
 * 出差天数：首尾两天都算，住宿晚数为日期差。
 * 例：12-07 → 12-11 = 5 天 4 晚；同一天 = 1 天 0 晚。
 * mode = 'half' 时出发、返回各按半天，中间整天（同日仍按 1 天）。
 */
export function tripDays(start, end, mode = 'full') {
  const span = daysBetween(start, end);
  if (!Number.isFinite(span)) return null;
  if (span < 0) return { valid: false, days: 0, nights: 0, workdays: 0, weekends: 0, span, mode };

  const half = mode === 'half';
  const days = half ? (span === 0 ? 1 : span) : span + 1;
  const next = addDays(end, 1);
  const workdays = next
    ? countWeekdays(start, next)
    : (countWeekdays(start, end) || 0) + (isWeekend(end) ? 0 : 1);
  return {
    valid: true,
    half,
    days,
    nights: span,
    workdays,
    weekends: span + 1 - workdays,
    span,
  };
}

/**
 * 出差补贴估算：日补按天数、住宿按晚数，返回分项与合计（元）。
 */
export function tripEstimate(trip, rate, hotel, transport = 0, basis = 'day') {
  if (!trip || !trip.valid) return null;
  const r = Number.isFinite(rate) ? Math.max(0, rate) : 0;
  const h = Number.isFinite(hotel) ? Math.max(0, hotel) : 0;
  const tr = Number.isFinite(transport) ? Math.max(0, transport) : 0;
  const byWorkday = basis === 'workday';
  const paidDays = byWorkday ? trip.workdays : trip.days;
  const dayPay = Math.round(paidDays * r * 100) / 100;
  const hotelPay = Math.round(trip.nights * h * 100) / 100;
  return {
    dayPay,
    hotelPay,
    transport: tr,
    paidDays,
    byWorkday,
    total: Math.round((dayPay + hotelPay + tr) * 100) / 100,
  };
}

/** 半开区间 [start, end) 内的工作日数（周一至周五） */
export function countWeekdays(start, end) {
  let a = dateToTime(start);
  let b = dateToTime(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (b < a) [a, b] = [b, a];
  const days = Math.round((b - a) / MS_DAY);
  const weeks = Math.floor(days / 7);
  let count = weeks * 5;
  let wd = new Date(a + weeks * 7 * MS_DAY).getUTCDay();
  for (let i = 0; i < days % 7; i += 1) {
    if (wd !== 0 && wd !== 6) count += 1;
    wd = (wd + 1) % 7;
  }
  return count;
}

/** 加减工作日，自动跳过周六、周日 */
export function addWorkdays(value, n) {
  const t = dateToTime(value);
  if (!Number.isFinite(t)) return null;
  const amount = Math.trunc(Number(n) || 0);
  if (amount === 0) return timeToDate(t);
  const step = amount > 0 ? 1 : -1;
  let left = Math.abs(amount);
  let ms = t;
  while (left > 0) {
    ms += step * MS_DAY;
    const wd = new Date(ms).getUTCDay();
    if (wd !== 0 && wd !== 6) left -= 1;
  }
  return timeToDate(ms);
}

export function addDateUnit(value, amount, unit = 'day') {
  const n = Math.trunc(Number(amount) || 0);
  switch (unit) {
    case 'week':
      return addDays(value, n * 7);
    case 'month':
      return addMonths(value, n);
    case 'year':
      return addYears(value, n);
    case 'workday':
      return addWorkdays(value, n);
    default:
      return addDays(value, n);
  }
}

/**
 * 拆分两个日期的「年 / 月 / 天」差。
 * 以「加整月后夹到月末」为锚点，再数剩余天数。
 * 例：2024-01-31 → 2024-03-01 = 1 个月 1 天；2/29 → 次年 2/28 记满 1 年。
 */
export function diffParts(start, end) {
  let a = parseDate(start);
  let b = parseDate(end);
  if (!a || !b) return null;
  const sign = dateToTime(end) >= dateToTime(start) ? 1 : -1;
  if (sign < 0) [a, b] = [b, a];

  let years = b.y - a.y;
  let months = b.m - a.m;
  const endMonthDays = daysInMonth(b.y, b.m);
  if (b.d < Math.min(a.d, endMonthDays)) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const base = formatDate(a.y, a.m, a.d);
  let anchor = addMonths(base, years * 12 + months);
  let days = daysBetween(anchor, formatDate(b.y, b.m, b.d));
  if (days < 0) {
    months -= 1;
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    anchor = addMonths(base, years * 12 + months);
    days = daysBetween(anchor, formatDate(b.y, b.m, b.d));
  }

  return {
    sign,
    years,
    months,
    days,
    totalDays: Math.abs(daysBetween(start, end)),
  };
}

/** 年龄与下一个生日 */
export function ageOn(birth, ref) {
  const b = parseDate(birth);
  const r = parseDate(ref);
  if (!b || !r) return null;

  if (dateToTime(ref) < dateToTime(birth)) {
    return { future: true, daysUntilBirth: daysBetween(ref, birth) };
  }

  const parts = diffParts(birth, ref);
  let year = r.y;
  let day = Math.min(b.d, daysInMonth(year, b.m));
  if (dateToTime(formatDate(year, b.m, day)) < dateToTime(ref)) {
    year += 1;
    day = Math.min(b.d, daysInMonth(year, b.m));
  }
  const nextBirthday = formatDate(year, b.m, day);

  return {
    ...parts,
    future: false,
    ageYears: parts.years,
    nextBirthday,
    daysToBirthday: daysBetween(ref, nextBirthday),
    nextWeekday: weekdayName(nextBirthday),
  };
}
