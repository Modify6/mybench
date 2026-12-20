/* ============================================================
 * views/dates.js — 日期间隔 / 日期加减 / 年龄与生日
 * ============================================================ */

import { h, store, haptic } from '../util.js';
import { parseNumeric } from '../expr.js';
import { pageHead, card, defList, resultActions } from '../ui/kit.js';
import {
  DATE_UNITS,
  addDateUnit,
  addDays,
  ageOn,
  countWeekdays,
  daysBetween,
  diffParts,
  isValidDate,
  isoWeek,
  parseDate,
  todayISO,
  tripDays,
  tripEstimate,
  weekInfo,
  weekdayName,
  zodiacCycle,
  zodiacOfYear,
} from '../data/dates.js';

const STORE_KEY = 'dates.state';
const MODES = [
  ['diff', '相差多少'],
  ['add', '往前 / 往后推'],
];

const TODAY = todayISO();

const DEFAULT_STATE = {
  mode: 'diff',
  start: TODAY,
  end: addDays(TODAY, 30) || TODAY,
  base: TODAY,
  amount: 30,
  unit: 'day',
  birth: '1995-06-15',
  ref: TODAY,
  zodiacYear: Number(TODAY.slice(0, 4)),
  tripStart: TODAY,
  tripEnd: addDays(TODAY, 2) || TODAY,
  tripMode: 'full',
  tripRate: 100,
  tripHotel: 350,
  tripTransport: 0,
  tripPayBasis: 'day',
};

const TRIP_MODES = [
  ['full', '首尾整天'],
  ['half', '首尾半天'],
];

const TRIP_PAY_BASES = [
  ['day', '按天数'],
  ['workday', '按工作日'],
];

const state = readState();

function readState() {
  const saved = store.get(STORE_KEY, {});
  const s = saved && typeof saved === 'object' ? saved : {};
  const date = (v, fallback) => (isValidDate(v) ? String(v) : fallback);
  const amount = Number(s.amount);
  const zodiacYear = Number(s.zodiacYear);
  return {
    mode: MODES.some(([id]) => id === s.mode) ? s.mode : DEFAULT_STATE.mode,
    start: date(s.start, DEFAULT_STATE.start),
    end: date(s.end, DEFAULT_STATE.end),
    base: date(s.base, DEFAULT_STATE.base),
    amount: Number.isFinite(amount) ? Math.min(100000, Math.max(-100000, amount)) : DEFAULT_STATE.amount,
    unit: DATE_UNITS.some((u) => u.id === s.unit) ? s.unit : DEFAULT_STATE.unit,
    birth: date(s.birth, DEFAULT_STATE.birth),
    ref: date(s.ref, DEFAULT_STATE.ref),
    zodiacYear: Number.isFinite(zodiacYear) ? Math.min(9999, Math.max(1, Math.trunc(zodiacYear))) : DEFAULT_STATE.zodiacYear,
    tripStart: date(s.tripStart, DEFAULT_STATE.tripStart),
    tripEnd: date(s.tripEnd, DEFAULT_STATE.tripEnd),
    tripMode: TRIP_MODES.some(([id]) => id === s.tripMode) ? s.tripMode : DEFAULT_STATE.tripMode,
    tripRate: money(s.tripRate, DEFAULT_STATE.tripRate),
    tripHotel: money(s.tripHotel, DEFAULT_STATE.tripHotel),
    tripTransport: money(s.tripTransport, DEFAULT_STATE.tripTransport),
    tripPayBasis: TRIP_PAY_BASES.some(([id]) => id === s.tripPayBasis) ? s.tripPayBasis : DEFAULT_STATE.tripPayBasis,
  };
}

function saveState() {
  store.set(STORE_KEY, { ...state });
}

function applyParams(params = {}) {
  if (params.mode === 'diff' || params.mode === 'add') state.mode = params.mode;
  if (params.calc === 'add') state.mode = 'add';
  if (params.calc === 'diff') state.mode = 'diff';
  if (isValidDate(params.start)) state.start = params.start;
  if (isValidDate(params.end)) state.end = params.end;
  if (isValidDate(params.base)) state.base = params.base;
  if (isValidDate(params.birth)) state.birth = params.birth;
  if (isValidDate(params.ref)) state.ref = params.ref;
  if (params.n != null || params.amount != null) {
    const n = Number(params.n ?? params.amount);
    if (Number.isFinite(n)) state.amount = Math.min(100000, Math.max(-100000, n));
  }
  if (DATE_UNITS.some((u) => u.id === params.unit)) state.unit = params.unit;
  if (params.zodiac != null || params.year != null) {
    const y = Number(params.zodiac ?? params.year);
    if (Number.isFinite(y)) state.zodiacYear = Math.min(9999, Math.max(1, Math.trunc(y)));
  }
  if (isValidDate(params.tripFrom)) state.tripStart = params.tripFrom;
  if (isValidDate(params.tripTo)) state.tripEnd = params.tripTo;
  if (isValidDate(params.tstart)) state.tripStart = params.tstart;
  if (isValidDate(params.tend)) state.tripEnd = params.tend;
  if (TRIP_MODES.some(([id]) => id === params.tripMode)) state.tripMode = params.tripMode;
  if (params.rate != null) state.tripRate = money(params.rate, state.tripRate);
  if (params.hotel != null) state.tripHotel = money(params.hotel, state.tripHotel);
  if (params.transport != null) state.tripTransport = money(params.transport, state.tripTransport);
  if (TRIP_PAY_BASES.some(([id]) => id === params.pay)) state.tripPayBasis = params.pay;
  saveState();
}

const num = (n) => Number(n).toLocaleString('en-US');
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))}`;

function unitName(id) {
  return DATE_UNITS.find((u) => u.id === id)?.name || '天';
}

function readNumber(el, fallback) {
  const v = parseNumeric(el.value);
  return Number.isFinite(v) ? v : fallback;
}

function money(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1000000, Math.max(0, Math.round(n * 100) / 100));
}

const yuan = (n) => Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 });

function dateInput({ value, label, onPick }) {
  return h('input', {
    type: 'date',
    value,
    'aria-label': label,
    onchange: (e) => {
      if (!isValidDate(e.target.value)) {
        e.target.value = value;
        return;
      }
      onPick(e.target.value);
    },
  });
}

function dayMeta(iso) {
  const info = weekInfo(iso);
  if (!info) return '—';
  return `${info.weekdayName} · 第 ${info.dayOfYear} 天`;
}

function heroBox() {
  return h(
    'div',
    { class: 'loan-hero' },
    h('div', { class: 'loan-hero-tag' }),
    h('div', { class: 'loan-hero-main' }),
    h('div', { class: 'loan-hero-sub' }),
  );
}

function setHero(box, tag, main, sub) {
  box.querySelector('.loan-hero-tag').textContent = tag;
  box.querySelector('.loan-hero-main').textContent = main;
  box.querySelector('.loan-hero-sub').textContent = sub;
}

function metricGrid() {
  return h('div', { class: 'loan-metrics' });
}

function setMetrics(box, rows) {
  box.replaceChildren(
    ...rows.map(([k, v]) =>
      h(
        'div',
        { class: 'loan-metric' },
        h('div', { class: 'loan-metric-k', text: k }),
        h('div', { class: 'loan-metric-v', text: v }),
      ),
    ),
  );
}

function stepRow([tag, label, eq]) {
  return h(
    'div',
    { class: 'step' },
    h(
      'div',
      {},
      h('div', { class: 'step-tag', text: tag }),
      h('div', { class: 'step-text', html: label }),
      eq ? h('div', { class: 'eq', text: eq }) : null,
    ),
  );
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';
  applyParams(params);

  const refs = {};

  /* ---- 主卡：日期差 / 日期加减 ---- */
  refs.diffHero = heroBox();
  refs.diffMetrics = metricGrid();
  refs.diffDefs = h('div', { class: 'mt-12' });

  refs.addHero = heroBox();
  refs.addMetrics = metricGrid();
  refs.addDefs = h('div', { class: 'mt-12' });

  const startInput = dateInput({
    value: state.start,
    label: '开始日期',
    onPick: (v) => {
      state.start = v;
      drawMain();
      saveState();
      haptic(4);
    },
  });
  const endInput = dateInput({
    value: state.end,
    label: '结束日期',
    onPick: (v) => {
      state.end = v;
      drawMain();
      saveState();
      haptic(4);
    },
  });
  const baseInput = dateInput({
    value: state.base,
    label: '基准日期',
    onPick: (v) => {
      state.base = v;
      drawMain();
      saveState();
      haptic(4);
    },
  });
  const amountInput = h('input', {
    type: 'text',
    inputmode: 'numeric',
    value: String(state.amount),
    'aria-label': '加减数量',
    autocomplete: 'off',
    title: '可输入算式，例如 30+7',
    oninput: (e) => {
      const v = readNumber(e.target, state.amount);
      if (v < -100000 || v > 100000) return;
      state.amount = v;
      drawMain();
    },
    onblur: (e) => {
      state.amount = Math.min(100000, Math.max(-100000, Math.round(readNumber(e.target, state.amount))));
      e.target.value = String(state.amount);
      drawMain();
      saveState();
    },
    onfocus: (e) => e.target.select(),
  });

  const startLabel = h('span', { class: 'form-label' }, '开始日期');
  const endLabel = h('span', { class: 'form-label' }, '结束日期');
  const baseLabel = h('span', { class: 'form-label' }, '基准日期');
  const diffBox = h(
    'div',
    {},
    h(
      'div',
      { class: 'form-grid date-form' },
      h(
        'label',
        { class: 'form-row' },
        startLabel,
        h('span', { class: 'field' }, startInput),
      ),
      h(
        'label',
        { class: 'form-row' },
        endLabel,
        h('span', { class: 'field' }, endInput),
      ),
    ),
    refs.diffHero,
    refs.diffMetrics,
    refs.diffDefs,
  );

  const unitSeg = h('div', { class: 'seg date-unit-seg', role: 'group', 'aria-label': '日期加减单位' });
  const syncUnitSeg = () => {
    unitSeg.replaceChildren(
      ...DATE_UNITS.map((u) =>
        h('button', {
          class: `seg-btn${state.unit === u.id ? ' active' : ''}`,
          type: 'button',
          'aria-pressed': String(state.unit === u.id),
          text: u.name,
          onclick: () => {
            if (state.unit === u.id) return;
            state.unit = u.id;
            syncUnitSeg();
            drawMain();
            saveState();
            haptic(4);
          },
        }),
      ),
    );
  };
  syncUnitSeg();

  const addBox = h(
    'div',
    {},
    h(
      'div',
      { class: 'form-grid date-form' },
      h(
        'label',
        { class: 'form-row' },
        baseLabel,
        h('span', { class: 'field' }, baseInput),
      ),
      h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, '加减数量'),
        h('span', { class: 'field' }, amountInput, h('span', { class: 'field-unit', text: unitName(state.unit) })),
      ),
    ),
    h('div', { class: 'mt-10' }, unitSeg),
    refs.addHero,
    refs.addMetrics,
    refs.addDefs,
  );

  const modeSeg = h('div', { class: 'seg', role: 'group', 'aria-label': '日期计算方向' });
  const syncModeSeg = () => {
    modeSeg.replaceChildren(
      ...MODES.map(([id, label]) =>
        h('button', {
          class: `seg-btn${state.mode === id ? ' active' : ''}`,
          type: 'button',
          'aria-pressed': String(state.mode === id),
          text: label,
          onclick: () => {
            if (state.mode === id) return;
            state.mode = id;
            syncModeSeg();
            drawMain();
            saveState();
            haptic(5);
          },
        }),
      ),
    );
    diffBox.hidden = state.mode !== 'diff';
    addBox.hidden = state.mode !== 'add';
  };
  syncModeSeg();

  const shareMain = () => {
    if (state.mode === 'diff') {
      return [
        `日期间隔：${state.start} ${weekdayName(state.start)} → ${state.end} ${weekdayName(state.end)}`,
        `自然日 ${num(Math.abs(daysBetween(state.start, state.end) || 0))} 天 · 工作日 ${num(countWeekdays(state.start, state.end) || 0)} 天`,
        `拆分：${refs.diffDefs.querySelector('.def dd')?.textContent || ''}`,
        '— MyBench · 万物工作台',
      ].join('\n');
    }
    const result = addDateUnit(state.base, state.amount, state.unit);
    if (!result) return `日期推算：${state.base} ${signed(state.amount)} ${unitName(state.unit)}\n结果超出可计算范围（年份需在 1–9999 之间）\n— MyBench · 万物工作台`;
    return [
      `日期推算：${state.base} ${weekdayName(state.base)} ${signed(state.amount)} ${unitName(state.unit)}`,
      `结果：${result} ${weekdayName(result)}`,
      '— MyBench · 万物工作台',
    ].join('\n');
  };

  const mainCard = card(
    { title: '日期计算', note: '自然日 · 工作日 · 年月日', delay: 0, glow: true },
    modeSeg,
    h('div', { class: 'mt-12' }, diffBox, addBox),
    resultActions(shareMain, '日期间隔'),
  );

  /* ---- 出差天数 ---- */
  const tripStartLabel = h('span', { class: 'form-label' }, '出发日期');
  const tripEndLabel = h('span', { class: 'form-label' }, '返回日期');
  const tripStartInput = dateInput({
    value: state.tripStart,
    label: '出发日期',
    onPick: (v) => {
      state.tripStart = v;
      drawTrip();
      saveState();
      haptic(4);
    },
  });
  const tripEndInput = dateInput({
    value: state.tripEnd,
    label: '返回日期',
    onPick: (v) => {
      state.tripEnd = v;
      drawTrip();
      saveState();
      haptic(4);
    },
  });

  const moneyInput = (value, label, key) =>
    h('input', {
      type: 'text',
      inputmode: 'decimal',
      value: String(value),
      'aria-label': label,
      autocomplete: 'off',
      title: '可输入算式，例如 120+30',
      oninput: (e) => {
        const v = readNumber(e.target, state[key]);
        if (v < 0 || v > 1000000) return;
        state[key] = v;
        drawTrip();
      },
      onblur: (e) => {
        state[key] = money(readNumber(e.target, state[key]), state[key]);
        e.target.value = String(state[key]);
        drawTrip();
        saveState();
      },
      onfocus: (e) => e.target.select(),
    });

  const tripRateInput = moneyInput(state.tripRate, '每日补贴', 'tripRate');
  const tripHotelInput = moneyInput(state.tripHotel, '每晚住宿', 'tripHotel');
  const tripTransportInput = moneyInput(state.tripTransport, '往返交通', 'tripTransport');
  refs.tripHero = heroBox();
  refs.tripMetrics = metricGrid();
  refs.tripDefs = h('div', { class: 'mt-12' });
  refs.tripEstimate = h('div', { class: 'mt-12' });

  const tripModeSeg = h('div', { class: 'seg', role: 'group', 'aria-label': '出差首尾计算方式' });
  const syncTripModeSeg = () => {
    tripModeSeg.replaceChildren(
      ...TRIP_MODES.map(([id, label]) =>
        h('button', {
          class: `seg-btn${state.tripMode === id ? ' active' : ''}`,
          type: 'button',
          'aria-pressed': String(state.tripMode === id),
          text: label,
          onclick: () => {
            if (state.tripMode === id) return;
            state.tripMode = id;
            syncTripModeSeg();
            drawTrip();
            saveState();
            haptic(5);
          },
        }),
      ),
    );
  };
  syncTripModeSeg();

  const tripPaySeg = h('div', { class: 'seg mt-12', role: 'group', 'aria-label': '补贴计费方式' });
  const syncTripPaySeg = () => {
    tripPaySeg.replaceChildren(
      ...TRIP_PAY_BASES.map(([id, label]) =>
        h('button', {
          class: `seg-btn${state.tripPayBasis === id ? ' active' : ''}`,
          type: 'button',
          'aria-pressed': String(state.tripPayBasis === id),
          text: label,
          onclick: () => {
            if (state.tripPayBasis === id) return;
            state.tripPayBasis = id;
            syncTripPaySeg();
            drawTrip();
            saveState();
            haptic(5);
          },
        }),
      ),
    );
  };
  syncTripPaySeg();

  const tripCard = card(
    { title: '出差天数', note: '含首尾 · 补贴估算', delay: 1 },
    h(
      'div',
      { class: 'form-grid date-form' },
      h(
        'label',
        { class: 'form-row' },
        tripStartLabel,
        h('span', { class: 'field' }, tripStartInput),
      ),
      h(
        'label',
        { class: 'form-row' },
        tripEndLabel,
        h('span', { class: 'field' }, tripEndInput),
      ),
    ),
    tripModeSeg,
    tripPaySeg,
    h(
      'div',
      { class: 'form-grid date-form mt-12' },
      h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, '每日补贴'),
        h('span', { class: 'field' }, tripRateInput, h('span', { class: 'field-unit', text: '元/天' })),
      ),
      h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, '每晚住宿'),
        h('span', { class: 'field' }, tripHotelInput, h('span', { class: 'field-unit', text: '元/晚' })),
      ),
      h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, '往返交通'),
        h('span', { class: 'field' }, tripTransportInput, h('span', { class: 'field-unit', text: '元' })),
      ),
    ),
    refs.tripHero,
    refs.tripMetrics,
    refs.tripDefs,
    refs.tripEstimate,
    resultActions(() => {
      const t = tripDays(state.tripStart, state.tripEnd, state.tripMode);
      if (!t) return '';
      if (!t.valid) return `出差天数：日期顺序有误（${state.tripStart} → ${state.tripEnd}）`;
      const est = tripEstimate(t, state.tripRate, state.tripHotel, state.tripTransport, state.tripPayBasis);
      return [
        `出差：${state.tripStart} ${weekdayName(state.tripStart)} → ${state.tripEnd} ${weekdayName(state.tripEnd)}`,
        `天数：${t.days} 天（${t.half ? '首尾各半天' : '含首尾'}） · 住宿 ${t.nights} 晚`,
        `工作日 ${t.workdays} 天 · 周末 ${t.weekends} 天`,
        `补贴估算：日补 ${est.paidDays} ${est.byWorkday ? '个工作日' : '天'} × ${yuan(state.tripRate)} 元 = ${yuan(est.dayPay)} 元`,
        `住宿 ${yuan(est.hotelPay)} 元 + 交通 ${yuan(est.transport)} 元 = 合计 ${yuan(est.total)} 元`,
        '— MyBench · 万物工作台',
      ].join('\n');
    }, '出差天数'),
  );

  /* ---- 年龄卡 ---- */
  const birthInput = dateInput({
    value: state.birth,
    label: '出生日期',
    onPick: (v) => {
      state.birth = v;
      drawAge();
      saveState();
      haptic(4);
    },
  });
  const refInput = dateInput({
    value: state.ref,
    label: '参考日期',
    onPick: (v) => {
      state.ref = v;
      drawAge();
      saveState();
      haptic(4);
    },
  });
  const birthLabel = h('span', { class: 'form-label' }, '出生日期');
  const refLabel = h('span', { class: 'form-label' }, '参考日期');
  refs.ageHero = heroBox();
  refs.ageMetrics = metricGrid();
  refs.ageDefs = h('div', { class: 'mt-12' });

  const ageCard = card(
    { title: '年龄与生日', note: '周岁 · 下一个生日', delay: 2 },
    h(
      'div',
      { class: 'form-grid date-form' },
      h(
        'label',
        { class: 'form-row' },
        birthLabel,
        h('span', { class: 'field' }, birthInput),
      ),
      h(
        'label',
        { class: 'form-row' },
        refLabel,
        h('span', { class: 'field' }, refInput),
      ),
    ),
    refs.ageHero,
    refs.ageMetrics,
    refs.ageDefs,
    resultActions(() => {
      const a = ageOn(state.birth, state.ref);
      if (!a) return '';
      return [
        `年龄：${a.future ? '还未出生' : `${a.ageYears} 岁 ${a.months} 个月 ${a.days} 天`}`,
        `出生：${state.birth} ${weekdayName(state.birth)} · 参考：${state.ref}`,
        a.future ? `距离出生 ${num(a.daysUntilBirth)} 天` : `下一个生日：${a.nextBirthday} ${a.nextWeekday}，还有 ${num(a.daysToBirthday)} 天`,
        '— MyBench · 万物工作台',
      ].join('\n');
    }, '年龄与生日'),
  );

  /* ---- 生肖年份 ---- */
  const zodiacInput = h('input', {
    type: 'text',
    inputmode: 'numeric',
    value: String(state.zodiacYear),
    'aria-label': '生肖年份',
    autocomplete: 'off',
    title: '输入 1–9999 年，例如 2026',
    oninput: (e) => {
      const v = readNumber(e.target, state.zodiacYear);
      if (v < 1 || v > 9999) return;
      state.zodiacYear = Math.trunc(v);
      drawZodiac();
    },
    onblur: (e) => {
      state.zodiacYear = Math.min(9999, Math.max(1, Math.trunc(readNumber(e.target, state.zodiacYear))));
      e.target.value = String(state.zodiacYear);
      drawZodiac();
      saveState();
    },
    onfocus: (e) => e.target.select(),
  });
  refs.zodiacHero = heroBox();
  refs.zodiacMetrics = metricGrid();
  refs.zodiacChart = h('div', { class: 'zodiac-chart', role: 'group', 'aria-label': '生肖年份图' });
  refs.zodiacNow = h('p', { class: 'hint mt-10' });
  refs.zodiacDefs = h('div', { class: 'mt-12' });

  const zodiacCard = card(
    { title: '生肖年份', note: '12 年一轮 · 点选切换', delay: 3 },
    h(
      'div',
      { class: 'form-grid date-form' },
      h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, '输入年份'),
        h('span', { class: 'field' }, zodiacInput, h('span', { class: 'field-unit', text: '年' })),
      ),
    ),
    refs.zodiacHero,
    refs.zodiacMetrics,
    refs.zodiacChart,
    refs.zodiacNow,
    refs.zodiacDefs,
    resultActions(() => {
      const z = zodiacOfYear(state.zodiacYear);
      if (!z) return '';
      return [
        `生肖年份：${z.year} 年 · ${z.name}年（${z.ganzhi}）`,
        `上一轮 ${z.year - 12} 年 · 下一轮 ${z.year + 12} 年`,
        `今年是 ${Number(TODAY.slice(0, 4))} ${zodiacOfYear(Number(TODAY.slice(0, 4))).name}年`,
        '按公历年份近似，农历春节前出生仍属上一生肖。',
        '— MyBench · 万物工作台',
      ].join('\n');
    }, '生肖年份'),
  );

  /* ---- 计算依据 ---- */
  refs.steps = h('div', { class: 'steps loan-steps' });
  const explainCard = card(
    { title: '计算依据', note: '可复算的步骤', delay: 4 },
    refs.steps,
    h('p', {
      class: 'hint mt-10',
      text: '所有日期都按 UTC 日历日计算，避免夏令时把一天拉长或缩短；工作日只跳过周六、周日，不含法定节假日调休。',
    }),
  );

  /* ---- 小课堂 ---- */
  const learnCard = card(
    { title: '日期小课堂', note: '三个容易算错的地方', delay: 5 },
    defList([
      ['闰年', '能被 4 整除，且不能被 100 整除；或能被 400 整除。因此 1900 年不是闰年，2000 年是。'],
      ['月末加减', '1 月 31 日加 1 个月会夹到 2 月 28/29 日，而不是溢出到 3 月。'],
      ['ISO 周', '周一为一周开始；跨年那一周归属包含周四的年份，所以 12 月底可能已经属于下一年的第 1 周。'],
      ['工作日', '本工具按周一至周五计数，不处理春节、国庆等法定节假日与调休。'],
      ['年龄', '周岁按生日是否已过计算；2 月 29 日出生的人在平年按 2 月 28 日过生日。'],
    ]),
  );

  root.append(
    pageHead({
      kicker: 'Date & Time · 日期',
      title: '日期间隔<em>与推算</em>',
      desc: '算两个日期差多少天、过了多少个工作日，也可以从某一天往前或往后推；顺便算出年龄和下一个生日。',
    }),
    mainCard,
    tripCard,
    ageCard,
    zodiacCard,
    explainCard,
    learnCard,
  );

  /* ---- 绘制 ---- */

  function drawMain() {
    startLabel.textContent = '开始日期';
    endLabel.textContent = '结束日期';
    baseLabel.textContent = '基准日期';
    amountInput.parentElement.querySelector('.field-unit').textContent = unitName(state.unit);

    if (state.mode === 'diff') {
      drawDiff();
    } else {
      drawAdd();
    }
    drawSteps();
  }

  function drawTrip() {
    tripStartLabel.textContent = '出发日期';
    tripEndLabel.textContent = '返回日期';
    const half = state.tripMode === 'half';
    const t = tripDays(state.tripStart, state.tripEnd, state.tripMode);

    if (!t) {
      setHero(refs.tripHero, '日期无效', '—', '请检查出发与返回日期');
      setMetrics(refs.tripMetrics, []);
      refs.tripDefs.replaceChildren();
      refs.tripEstimate.replaceChildren();
      return;
    }

    if (!t.valid) {
      setHero(refs.tripHero, '日期顺序有误', '—', '返回日期早于出发日期，请交换后重试');
      setMetrics(refs.tripMetrics, []);
      refs.tripEstimate.replaceChildren();
      refs.tripDefs.replaceChildren(
        defList([
          ['出发', `${state.tripStart} ${weekdayName(state.tripStart)}`],
          ['返回', `${state.tripEnd} ${weekdayName(state.tripEnd)}`],
          ['说明', '出差天数需要返回日期不早于出发日期。'],
        ]),
      );
      return;
    }

    setHero(
      refs.tripHero,
      `出差天数 · ${half ? '首尾各半天' : '含首尾'}`,
      `${t.days} 天`,
      `${state.tripStart} ${weekdayName(state.tripStart)} → ${state.tripEnd} ${weekdayName(state.tripEnd)} · 住宿 ${t.nights} 晚`,
    );
    setMetrics(refs.tripMetrics, [
      ['住宿晚数', `${t.nights} 晚`],
      ['工作日', `${t.workdays} 天`],
      ['周末', `${t.weekends} 天`],
    ]);
    refs.tripDefs.replaceChildren(
      defList([
        ['出发', `${state.tripStart} ${weekdayName(state.tripStart)}`],
        ['返回', `${state.tripEnd} ${weekdayName(state.tripEnd)}`],
        [
          '计算',
          half
            ? `(${state.tripEnd} − ${state.tripStart}) = ${t.span} 天（首尾各半天，同一天按 1 天）`
            : `(${state.tripEnd} − ${state.tripStart}) + 1 = ${t.days} 天`,
        ],
        ['中间整日', `${Math.max(0, t.span - 1)} 天（不含首尾）`],
        [
          '首尾规则',
          half
            ? '出发半天 + 返回半天 = 1 天，中间整天照计；同一天往返按 1 天 0 晚。'
            : '出发日与返回日都按 1 天计；同一天往返 = 1 天 0 晚。',
        ],
        ['工作日', `含首尾共 ${t.workdays} 天，只跳过周六、周日，不含法定节假日。`],
      ]),
    );

    const est = tripEstimate(t, state.tripRate, state.tripHotel, state.tripTransport, state.tripPayBasis);
    refs.tripEstimate.replaceChildren(
      defList([
        ['补贴估算', `日补 ${est.paidDays} ${est.byWorkday ? '个工作日' : '天'} × ${yuan(state.tripRate)} 元/天 = ${yuan(est.dayPay)} 元`],
        ['住宿估算', `${t.nights} 晚 × ${yuan(state.tripHotel)} 元/晚 = ${yuan(est.hotelPay)} 元`],
        ['交通', `${yuan(est.transport)} 元（往返合计）`],
        ['合计', `约 ${yuan(est.total)} 元（标准可改）`],
      ]),
    );
  }

  function drawDiff() {
    const totalSigned = daysBetween(state.start, state.end) || 0;
    const total = Math.abs(totalSigned);
    const workdays = countWeekdays(state.start, state.end) || 0;
    const weekends = total - workdays;
    const parts = diffParts(state.start, state.end);
    const same = totalSigned === 0;

    setHero(
      refs.diffHero,
      same ? '同一天' : totalSigned > 0 ? '结束晚于开始' : '结束早于开始',
      same ? '0 天' : `${num(total)} 天`,
      `${state.start} ${weekdayName(state.start)} → ${state.end} ${weekdayName(state.end)}`,
    );
    setMetrics(refs.diffMetrics, [
      ['自然日', `${num(total)} 天`],
      ['工作日', `${num(workdays)} 天`],
      ['周末', `${num(weekends)} 天`],
    ]);

    const detail = parts ? `${parts.years} 年 ${parts.months} 个月 ${parts.days} 天` : '—';
    const wiStart = weekInfo(state.start);
    const wiEnd = weekInfo(state.end);
    const week = isoWeek(state.end);
    refs.diffDefs.replaceChildren(
      defList([
        ['年月日差', detail],
        ['方向', same ? '两个日期相同' : totalSigned > 0 ? '结束日期更晚' : '结束日期更早'],
        ['开始', `${state.start} ${wiStart.weekdayName} · 第 ${wiStart.dayOfYear} 天`],
        ['结束', `${state.end} ${wiEnd.weekdayName} · 第 ${wiEnd.dayOfYear} 天`],
        ['ISO 周', `${week.week} 周 · ${week.year} 年`],
        ['整周', `${Math.floor(total / 7)} 周${total % 7 ? ` 余 ${total % 7} 天` : ''}`],
      ]),
    );
  }

  function drawAdd() {
    const result = addDateUnit(state.base, state.amount, state.unit);
    const info = result ? weekInfo(result) : null;
    const delta = result ? daysBetween(state.base, result) : null;
    const unit = unitName(state.unit);

    if (!result) {
      setHero(refs.addHero, '日期无效', '—', '请检查基准日期');
      setMetrics(refs.addMetrics, []);
      refs.addDefs.replaceChildren();
      return;
    }

    setHero(
      refs.addHero,
      `${signed(state.amount)} ${unit}之后`,
      result,
      `${weekdayName(result)} · 从 ${state.base} ${weekdayName(state.base)} 起`,
    );
    setMetrics(refs.addMetrics, [
      ['星期', info.weekdayName],
      ['年内第', `${info.dayOfYear} / ${info.daysInYear} 天`],
      ['ISO 周', `第 ${info.isoWeek} 周`],
    ]);
    refs.addDefs.replaceChildren(
      defList([
        ['原日期', `${state.base} ${weekdayName(state.base)}`],
        ['结果日期', `${result} ${info.weekdayName}`],
        ['实际间隔', `${signed(delta)} 天`],
        ['所处季度', `第 ${info.quarter} 季度${info.isWeekend ? ' · 周末' : ''}`],
        ['闰年', `${parseDate(result).y} 年${info.daysInYear === 366 ? '是' : '不是'}闰年`],
      ]),
    );
  }

  function drawAge() {
    birthLabel.textContent = '出生日期';
    refLabel.textContent = '参考日期';
    const a = ageOn(state.birth, state.ref);

    if (!a) {
      setHero(refs.ageHero, '日期无效', '—', '请检查出生日期与参考日期');
      setMetrics(refs.ageMetrics, []);
      refs.ageDefs.replaceChildren();
      return;
    }

    if (a.future) {
      setHero(
        refs.ageHero,
        '出生日期晚于参考日',
        `还有 ${num(a.daysUntilBirth)} 天`,
        `${state.ref} → ${state.birth}`,
      );
      setMetrics(refs.ageMetrics, [
        ['出生星期', weekdayName(state.birth)],
        ['参考日期', state.ref],
        ['天数差', `${num(a.daysUntilBirth)} 天`],
      ]);
      refs.ageDefs.replaceChildren(
        defList([
          ['出生日期', `${state.birth} ${weekdayName(state.birth)}`],
          ['参考日期', `${state.ref} ${weekdayName(state.ref)}`],
          ['说明', '参考日期早于出生日期，暂时还算不出年龄。'],
        ]),
      );
      return;
    }

    setHero(
      refs.ageHero,
      '周岁',
      `${a.ageYears} 岁 ${a.months} 个月 ${a.days} 天`,
      `${state.birth} → ${state.ref} · 已过 ${num(a.totalDays)} 天`,
    );
    setMetrics(refs.ageMetrics, [
      ['下一个生日', a.nextBirthday],
      ['还有', `${num(a.daysToBirthday)} 天`],
      ['星期', a.nextWeekday],
    ]);
    refs.ageDefs.replaceChildren(
      defList([
        ['总月数', `${num(a.ageYears * 12 + a.months)} 个月`],
        ['总天数', `${num(a.totalDays)} 天`],
        ['出生星期', `${state.birth} ${weekdayName(state.birth)}`],
        ['生日提示', a.daysToBirthday === 0 ? '今天就是生日 🎂' : `再过 ${num(a.daysToBirthday)} 天`],
        ['闰日', state.birth.slice(5) === '02-29' ? '2 月 29 日出生，平年按 2 月 28 日计' : '—'],
      ]),
    );
  }

  function drawSteps() {
    if (state.mode === 'diff') {
      const total = Math.abs(daysBetween(state.start, state.end) || 0);
      const parts = diffParts(state.start, state.end);
      const wiStart = weekInfo(state.start);
      const wiEnd = weekInfo(state.end);
      refs.steps.replaceChildren(
        ...(
          [
            ['起点', `开始日期是 <b>${state.start}</b>，${wiStart.weekdayName}，年内第 ${wiStart.dayOfYear} 天。`, ''],
            ['终点', `结束日期是 <b>${state.end}</b>，${wiEnd.weekdayName}，年内第 ${wiEnd.dayOfYear} 天。`, ''],
            [
              '自然日',
              '两个日期都换算成 UTC 日历日后相减，再取绝对值。',
              `|${state.end} − ${state.start}| = ${num(total)} 天`,
            ],
            [
              '年月日差',
              '先按整月推进，目标月天数不足时夹到月末，再数剩余天数。',
              `${parts.years} 年 ${parts.months} 个月 ${parts.days} 天`,
            ],
            [
              '工作日',
              '完整周每周 5 个工作日，再把余下的几天逐个判断是否周六、周日。',
              `${num(Math.floor(total / 7))} 周 × 5 + 余数工作日 = ${num(countWeekdays(state.start, state.end))} 天`,
            ],
          ]
        ).map(stepRow),
      );
    } else {
      const result = addDateUnit(state.base, state.amount, state.unit);
      const info = result ? weekInfo(result) : null;
      const delta = result ? daysBetween(state.base, result) : null;
      const unit = unitName(state.unit);
      refs.steps.replaceChildren(
        ...(
          [
            ['起点', `基准日期是 <b>${state.base}</b>，${weekdayName(state.base)}。`, ''],
            [
              '换算',
              `把 ${num(state.amount)} ${unit}按日历规则加到基准日期上；月末不足时夹到目标月最后一天。`,
              result ? `${state.base} ${signed(state.amount)} ${unit} = ${result}` : `${state.base} ${signed(state.amount)} ${unit} → 超出范围`,
            ],
            [
              '结果',
              result
                ? `目标日期是 <b>${result}</b>，${info.weekdayName}，实际相隔 ${signed(delta)} 天。`
                : '日期无效，无法推算。',
              '',
            ],
            [
              '校验',
              '日期按 UTC 计算，不涉及时区偏移；工作日模式只跳过周末。',
              info ? `${result} · 第 ${info.isoWeek} 周 · 第 ${info.dayOfYear} 天` : '',
            ],
          ]
        ).map(stepRow),
      );
    }
  }

  drawMain();
  drawTrip();
  drawAge();
  drawZodiac();

  function drawZodiac() {
    const z = zodiacOfYear(state.zodiacYear);
    if (!z) {
      setHero(refs.zodiacHero, '年份无效', '—', '请输入 1–9999 年');
      setMetrics(refs.zodiacMetrics, []);
      refs.zodiacChart.replaceChildren();
      refs.zodiacDefs.replaceChildren();
      refs.zodiacNow.textContent = '';
      return;
    }

    const cycle = zodiacCycle(z.year);
    const nowYear = Number(TODAY.slice(0, 4));
    const now = zodiacOfYear(nowYear);
    const prev = z.year - 12;
    const next = z.year + 12;
    const hasPrev = prev >= 1;
    const hasNext = next <= 9999;

    setHero(
      refs.zodiacHero,
      `${z.year} 年 · ${z.ganzhi}`,
      `${z.name}年 ${z.emoji}`,
      `12 年一轮中的第 ${z.index + 1} 位 · 地支「${z.branch}」`,
    );
    setMetrics(refs.zodiacMetrics, [
      ['干支', z.ganzhi],
      ['上一轮', hasPrev ? `${prev}` : '—'],
      ['下一轮', hasNext ? `${next}` : '—'],
    ]);

    const cell = (item) =>
      h(
        'button',
        {
          class: `zodiac-cell${item.year === z.year ? ' active' : ''}${item.year === nowYear ? ' is-now' : ''}`,
          type: 'button',
          'aria-pressed': String(item.year === z.year),
          'aria-label': `${item.year} 年 ${item.name}年 ${item.ganzhi}`,
          onclick: () => {
            if (state.zodiacYear === item.year) return;
            state.zodiacYear = item.year;
            zodiacInput.value = String(item.year);
            drawZodiac();
            saveState();
            haptic(4);
          },
        },
        h('span', { class: 'zc-emoji', text: item.emoji }),
        h('span', { class: 'zc-name', text: item.name }),
        h('span', { class: 'zc-year', text: `${item.year}` }),
        h('span', { class: 'zc-gz', text: item.ganzhi }),
      );

    refs.zodiacChart.replaceChildren(...cycle.map(cell));
    refs.zodiacNow.textContent = `今年是 ${nowYear} ${now.name}年；农历春节前出生仍属上一生肖。`;
    refs.zodiacDefs.replaceChildren(
      defList([
        ['生肖', `${z.name}（${z.branch}）`],
        ['天干', z.stem],
        ['地支', z.branch],
        ['上一轮', hasPrev ? `${prev} 年 · ${zodiacOfYear(prev).ganzhi}` : '超出 1–9999 年'],
        ['下一轮', hasNext ? `${next} 年 · ${zodiacOfYear(next).ganzhi}` : '超出 1–9999 年'],
        ['本命年', now.index === z.index ? `是 · 与 ${nowYear} 同为${z.name}年` : `否 · 与 ${nowYear} ${now.name}年不同`],
      ]),
    );
  }
}
