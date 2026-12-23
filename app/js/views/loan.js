/* ============================================================
 * views/loan.js — 贷款 / 月供 / 利息 / 反推可贷额度
 * ============================================================ */

import { h, s, fmt, fixed, store, haptic, downloadText, toast } from '../util.js';
import { parseNumeric } from '../expr.js';
import { pageHead, card, defList, resultActions } from '../ui/kit.js';
import {
  LOAN_METHODS,
  isLoanMethod,
  loanSummary,
  reverseLoan,
  rateScenarios,
  yearlySchedule,
  scheduleCsv,
  cumulativeInterest,
  prepayLoan,
  prepayTiming,
  comboLoan,
  compoundDeposit,
  reverseDeposit,
} from '../data/loan.js';

const STORE_KEY = 'loan.state';

const ADV_MODES = [
  { id: 'prepay', name: '提前还款' },
  { id: 'combo', name: '组合贷' },
  { id: 'deposit', name: '存款复利' },
];

const DEFAULT_STATE = {
  mode: 'forward',
  method: 'equalPayment',
  principal: 1000000,
  rate: 3.1,
  years: 30,
  payment: 4300,
  scheduleMode: 'year',
  showAllMonths: false,
  chartMode: 'year',
  adv: 'prepay',
  prepay: { paidPeriods: 60, amount: 200000, strategy: 'shorten' },
  combo: { cpfPrincipal: 600000, cpfRate: 2.85, commercialPrincipal: 400000, commercialRate: 3.1 },
  deposit: { principal: 100000, rate: 3, years: 10, freq: 12, monthly: 0, mode: 'forward', target: 1000000 },
};

const PRINCIPAL_PRESETS = [
  { label: '50 万', value: 500000 },
  { label: '100 万', value: 1000000 },
  { label: '200 万', value: 2000000 },
  { label: '300 万', value: 3000000 },
];

const RATE_PRESETS = [
  { label: '2.85%', value: 2.85 },
  { label: '3.1%', value: 3.1 },
  { label: '3.5%', value: 3.5 },
  { label: '4.9%', value: 4.9 },
];

const state = readState();

function readState() {
  const saved = store.get(STORE_KEY, {});
  const s = saved && typeof saved === 'object' ? saved : {};
  const num = (v, fallback, min = 0, max = Infinity) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const pick = (obj, fallback) => (obj && typeof obj === 'object' ? obj : fallback);
  const prepay = pick(s.prepay, {});
  const combo = pick(s.combo, {});
  const deposit = pick(s.deposit, {});

  return {
    mode: s.mode === 'reverse' ? 'reverse' : 'forward',
    method: isLoanMethod(s.method) ? s.method : DEFAULT_STATE.method,
    principal: num(s.principal, DEFAULT_STATE.principal, 0),
    rate: num(s.rate, DEFAULT_STATE.rate, 0, 100),
    years: num(s.years, DEFAULT_STATE.years, 1 / 12, 60),
    payment: num(s.payment, DEFAULT_STATE.payment, 0),
    scheduleMode: s.scheduleMode === 'month' ? 'month' : 'year',
    showAllMonths: s.showAllMonths === true,
    chartMode: s.chartMode === 'cumulative' ? 'cumulative' : 'year',
    adv: ADV_MODES.some((m) => m.id === s.adv) ? s.adv : DEFAULT_STATE.adv,
    prepay: {
      paidPeriods: Math.round(num(prepay.paidPeriods, DEFAULT_STATE.prepay.paidPeriods, 0, 720)),
      amount: num(prepay.amount, DEFAULT_STATE.prepay.amount, 0),
      strategy: prepay.strategy === 'reduce' ? 'reduce' : 'shorten',
    },
    combo: {
      cpfPrincipal: num(combo.cpfPrincipal, DEFAULT_STATE.combo.cpfPrincipal, 0),
      cpfRate: num(combo.cpfRate, DEFAULT_STATE.combo.cpfRate, 0, 100),
      commercialPrincipal: num(
        combo.commercialPrincipal,
        DEFAULT_STATE.combo.commercialPrincipal,
        0,
      ),
      commercialRate: num(combo.commercialRate, DEFAULT_STATE.combo.commercialRate, 0, 100),
    },
    deposit: {
      principal: num(deposit.principal, DEFAULT_STATE.deposit.principal, 0),
      rate: num(deposit.rate, DEFAULT_STATE.deposit.rate, 0, 100),
      years: num(deposit.years, DEFAULT_STATE.deposit.years, 1 / 12, 60),
      freq: [1, 4, 12, 365].includes(Number(deposit.freq)) ? Number(deposit.freq) : 12,
      monthly: num(deposit.monthly, DEFAULT_STATE.deposit.monthly, 0),
      mode: deposit.mode === 'reverse' ? 'reverse' : 'forward',
      target: num(deposit.target, DEFAULT_STATE.deposit.target, 0),
    },
  };
}

function saveState() {
  store.set(STORE_KEY, { ...state });
}

function applyParams(params) {
  if (params.mode === 'forward' || params.mode === 'reverse') state.mode = params.mode;
  if (isLoanMethod(params.method)) state.method = params.method;

  const setNum = (path, value, { min = 0, max = Infinity } = {}) => {
    const v = Number(value);
    if (!Number.isFinite(v)) return;
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((obj, key) => (obj[key] = obj[key] || {}), state);
    target[last] = Math.min(max, Math.max(min, v));
    if (last === 'paidPeriods') target[last] = Math.round(target[last]);
  };
  if (params.principal != null) setNum('principal', params.principal, { min: 0 });
  if (params.rate != null) setNum('rate', params.rate, { min: 0, max: 100 });
  if (params.years != null) setNum('years', params.years, { min: 1 / 12, max: 60 });
  if (params.months != null) {
    const m = Number(params.months);
    if (Number.isFinite(m) && m > 0) state.years = m / 12;
  }
  if (params.payment != null) {
    setNum('payment', params.payment, { min: 0 });
    if (params.mode == null) state.mode = 'reverse';
  }
  if (params.schedule === 'month' || params.schedule === 'year') state.scheduleMode = params.schedule;
  if (params.chart === 'cumulative' || params.chart === 'year') state.chartMode = params.chart;

  if (ADV_MODES.some((m) => m.id === params.adv)) state.adv = params.adv;
  if (params.pp != null) {
    setNum('prepay.paidPeriods', params.pp, { min: 0, max: 720 });
    state.adv = 'prepay';
  }
  if (params.prepay != null) {
    setNum('prepay.amount', params.prepay, { min: 0 });
    state.adv = 'prepay';
  }
  if (params.strategy === 'reduce' || params.strategy === 'shorten') {
    state.prepay.strategy = params.strategy;
    state.adv = 'prepay';
  }
  if (params.cpf != null) {
    setNum('combo.cpfPrincipal', params.cpf, { min: 0 });
    state.adv = 'combo';
  }
  if (params.cpfRate != null) {
    setNum('combo.cpfRate', params.cpfRate, { min: 0, max: 100 });
    state.adv = 'combo';
  }
  if (params.commercial != null) {
    setNum('combo.commercialPrincipal', params.commercial, { min: 0 });
    state.adv = 'combo';
  }
  if (params.commercialRate != null) {
    setNum('combo.commercialRate', params.commercialRate, { min: 0, max: 100 });
    state.adv = 'combo';
  }
  if (params.save != null) {
    setNum('deposit.principal', params.save, { min: 0 });
    state.adv = 'deposit';
  }
  if (params.saveRate != null) {
    setNum('deposit.rate', params.saveRate, { min: 0, max: 100 });
    state.adv = 'deposit';
  }
  if (params.saveYears != null) {
    setNum('deposit.years', params.saveYears, { min: 1 / 12, max: 60 });
    state.adv = 'deposit';
  }
  if (params.freq != null && [1, 4, 12, 365].includes(Number(params.freq))) {
    state.deposit.freq = Number(params.freq);
    state.adv = 'deposit';
  }
  if (params.monthly != null) {
    setNum('deposit.monthly', params.monthly, { min: 0 });
    state.adv = 'deposit';
  }
  if (params.dmode === 'forward' || params.dmode === 'reverse') {
    state.deposit.mode = params.dmode;
    state.adv = 'deposit';
  }
  if (params.target != null) {
    setNum('deposit.target', params.target, { min: 0 });
    state.adv = 'deposit';
  }
  saveState();
}

/* ---------------- 格式化 ---------------- */

const yuan = (n, d = 2) => (Number.isFinite(n) ? `¥${fixed(n, d)}` : '—');

/** 大额用「万」更易读，小额保留元 */
function yuanShort(n) {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 10000) return `¥${fixed(n / 10000, 2)} 万`;
  return `¥${fixed(n, 2)}`;
}

const wan = (n) => `${fixed(n / 10000, n >= 100000 ? 1 : 2)} 万`;

function readNumber(el, fallback) {
  const v = parseNumeric(el.value);
  return Number.isFinite(v) ? v : fallback;
}

function methodName(id) {
  return LOAN_METHODS.find((m) => m.id === id)?.name || '等额本息';
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';
  applyParams(params);

  const refs = {};

  /* ---- 输入 ---- */
  const numberInput = ({ value, label, unit, onInput, onBlur, title }) =>
    h('input', {
      type: 'text',
      inputmode: 'decimal',
      value: String(Number(value.toPrecision(12))),
      'aria-label': label,
      autocomplete: 'off',
      title: title || '支持算式，例如 100+20',
      oninput: onInput,
      onblur: onBlur,
      onfocus: (e) => e.target.select(),
    });

  const principalInput = numberInput({
    value: state.principal,
    label: '贷款金额',
    onInput: (e) => {
      const v = readNumber(e.target, state.principal);
      if (v < 0) return;
      state.principal = v;
      drawAll();
    },
    onBlur: (e) => {
      state.principal = Math.max(0, readNumber(e.target, state.principal));
      e.target.value = String(Number(state.principal.toPrecision(12)));
      drawAll();
      saveState();
    },
  });

  const rateInput = numberInput({
    value: state.rate,
    label: '年利率',
    onInput: (e) => {
      const v = readNumber(e.target, state.rate);
      if (v < 0 || v > 100) return;
      state.rate = v;
      drawAll();
    },
    onBlur: (e) => {
      state.rate = Math.min(100, Math.max(0, readNumber(e.target, state.rate)));
      e.target.value = String(Number(state.rate.toPrecision(12)));
      drawAll();
      saveState();
    },
  });

  const yearsInput = numberInput({
    value: state.years,
    label: '贷款期限',
    onInput: (e) => {
      const v = readNumber(e.target, state.years);
      if (v < 0 || v > 60) return;
      state.years = v;
      drawAll();
    },
    onBlur: (e) => {
      state.years = Math.min(60, Math.max(1 / 12, readNumber(e.target, state.years)));
      e.target.value = String(Number(state.years.toPrecision(12)));
      drawAll();
      saveState();
    },
  });

  const paymentInput = numberInput({
    value: state.payment,
    label: '每月可还金额',
    onInput: (e) => {
      const v = readNumber(e.target, state.payment);
      if (v < 0) return;
      state.payment = v;
      drawAll();
    },
    onBlur: (e) => {
      state.payment = Math.max(0, readNumber(e.target, state.payment));
      e.target.value = String(Number(state.payment.toPrecision(12)));
      drawAll();
      saveState();
    },
  });

  const principalRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '贷款金额'),
    h('span', { class: 'field' }, principalInput, h('span', { class: 'field-unit', text: '元' })),
  );
  const rateRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '年利率'),
    h('span', { class: 'field' }, rateInput, h('span', { class: 'field-unit', text: '%' })),
  );
  const yearsRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '贷款期限'),
    h('span', { class: 'field' }, yearsInput, h('span', { class: 'field-unit', text: '年' })),
  );
  const paymentRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '每月可还'),
    h('span', { class: 'field' }, paymentInput, h('span', { class: 'field-unit', text: '元 / 月' })),
  );

  /* ---- 分段按钮 ---- */
  const seg = (items, active, onPick, ariaLabel) =>
    h(
      'div',
      { class: 'seg', role: 'group', 'aria-label': ariaLabel },
      ...items.map(([id, label]) =>
        h('button', {
          class: `seg-btn${active === id ? ' active' : ''}`,
          type: 'button',
          dataset: { id },
          'aria-pressed': String(active === id),
          text: label,
          onclick: () => onPick(id),
        }),
      ),
    );

  const modeSeg = seg(
    [
      ['forward', '算月供'],
      ['reverse', '反推可贷'],
    ],
    state.mode,
    (id) => {
      if (state.mode === id) return;
      state.mode = id;
      drawAll();
      saveState();
      haptic(5);
    },
    '贷款计算方向',
  );

  const methodSeg = seg(
    LOAN_METHODS.map((m) => [m.id, m.name]),
    state.method,
    (id) => {
      if (state.method === id) return;
      state.method = id;
      drawAll();
      saveState();
      haptic(5);
    },
    '还款方式',
  );

  /* ---- 快捷值 ---- */
  const quick = (label, value, onPick) =>
    h('button', {
      class: 'qchip',
      type: 'button',
      text: label,
      onclick: () => {
        onPick(value);
        drawAll();
        saveState();
        haptic(4);
      },
    });

  const principalQuick = h(
    'div',
    { class: 'loan-quick' },
    h('span', { class: 'quick-label', text: '额度' }),
    ...PRINCIPAL_PRESETS.map((p) =>
      quick(p.label, p.value, (v) => {
        state.principal = v;
        principalInput.value = String(v);
      }),
    ),
  );

  const rateQuick = h(
    'div',
    { class: 'loan-quick' },
    h('span', { class: 'quick-label', text: '利率参考' }),
    ...RATE_PRESETS.map((p) =>
      quick(p.label, p.value, (v) => {
        state.rate = v;
        rateInput.value = String(v);
      }),
    ),
    h('span', { class: 'quick-note', text: '以合同为准' }),
  );

  /* ---- 结果块 ---- */
  refs.hero = h('div', { class: 'loan-hero' });
  refs.metrics = h('div', { class: 'loan-metrics' });
  refs.split = h('div', { class: 'loan-split' });
  refs.hint = h('p', { class: 'hint loan-hint' });
  refs.methodCompare = h('div', { class: 'loan-compare' });

  const resultCard = card(
    { title: '月供与利息', note: '等额本息 / 等额本金', delay: 0, glow: true },
    modeSeg,
    h('div', { class: 'mt-10' }, methodSeg),
    h('div', { class: 'form-grid loan-form mt-12' }, principalRow, rateRow, yearsRow, paymentRow),
    principalQuick,
    rateQuick,
    refs.hero,
    refs.metrics,
    refs.split,
    refs.hint,
    resultActions(() => buildShareText(), 'MyBench · 贷款计算'),
  );

  const methodCompareCard = card(
    { title: '还款方式对比', note: '同额 · 同期 · 同利率', delay: 0 },
    refs.methodCompare,
  );

  refs.rateSensitivity = h('div', { class: 'loan-compare' });
  const rateCard = card(
    { title: '利率敏感度', note: '利率 ±0.5%', delay: 0 },
    refs.rateSensitivity,
  );

  /* ---- 进阶工具 ---- */
  function advField({ label, unit, get, set, min = 0, max = Infinity, integer = false, draw }) {
    const fmtVal = (v) => String(Number(Number(v).toPrecision(12)));
    const input = h('input', {
      type: 'text',
      inputmode: 'decimal',
      value: fmtVal(get()),
      'aria-label': label,
      autocomplete: 'off',
      title: '支持算式，例如 100+20',
      onfocus: (e) => e.target.select(),
    });
    const commit = (value) => {
      let v = Number.isFinite(value) ? value : get();
      v = Math.min(max, Math.max(min, v));
      if (integer) v = Math.round(v);
      set(v);
      input.value = fmtVal(v);
      draw();
      saveState();
    };
    input.addEventListener('input', (e) => {
      const v = parseNumeric(e.target.value);
      if (!Number.isFinite(v) || v < min || v > max) return;
      set(integer ? Math.round(v) : v);
      draw();
    });
    input.addEventListener('blur', (e) => commit(parseNumeric(e.target.value)));
    return {
      input,
      row: h(
        'label',
        { class: 'form-row' },
        h('span', { class: 'form-label' }, label),
        h('span', { class: 'field' }, input, h('span', { class: 'field-unit', text: unit })),
      ),
    };
  }

  const advSeg = seg(
    ADV_MODES.map((m) => [m.id, m.name]),
    state.adv,
    (id) => {
      if (state.adv === id) return;
      state.adv = id;
      drawAdvanced();
      saveState();
      haptic(4);
    },
    '进阶工具',
  );
  advSeg.classList.add('loan-adv-seg');

  /* 提前还款面板 */
  const ppPaid = advField({
    label: '已还期数',
    unit: '期',
    get: () => state.prepay.paidPeriods,
    set: (v) => {
      state.prepay.paidPeriods = v;
    },
    max: 720,
    integer: true,
    draw: () => drawAdvanced(),
  });
  const ppAmount = advField({
    label: '提前还款',
    unit: '元',
    get: () => state.prepay.amount,
    set: (v) => {
      state.prepay.amount = v;
    },
    draw: () => drawAdvanced(),
  });
  const ppStrategy = seg(
    [
      ['shorten', '缩短期限'],
      ['reduce', '降低月供'],
    ],
    state.prepay.strategy,
    (id) => {
      if (state.prepay.strategy === id) return;
      state.prepay.strategy = id;
      drawAdvanced();
      saveState();
      haptic(4);
    },
    '提前还款方式',
  );
  refs.ppHero = h('div', { class: 'loan-hero compact' });
  refs.ppMetrics = h('div', { class: 'loan-metrics' });
  refs.ppCompare = h('div', { class: 'loan-compare' });
  refs.ppTiming = h('div', { class: 'loan-compare' });
  refs.ppNote = h('p', { class: 'hint loan-hint' });
  refs.ppSteps = h('div', { class: 'steps loan-steps mt-12' });
  refs.ppDefs = h('div', { class: 'mt-12' });
  const prepayPanel = h(
    'div',
    { class: 'loan-adv-panel' },
    h(
      'p',
      { class: 'hint loan-adv-lead', text: '基于上方贷款：先按原计划还到指定期数，再一次性还一笔，看看能省多少利息。' },
    ),
    h('div', { class: 'form-grid loan-form mt-10' }, ppPaid.row, ppAmount.row),
    h('div', { class: 'mt-10' }, ppStrategy),
    refs.ppHero,
    refs.ppMetrics,
    refs.ppCompare,
    refs.ppTiming,
    refs.ppNote,
    refs.ppSteps,
    refs.ppDefs,
  );

  /* 组合贷面板 */
  const cbFields = [
    ['cpfPrincipal', '公积金贷款', '元', Infinity],
    ['cpfRate', '公积金利率', '%', 100],
    ['commercialPrincipal', '商贷金额', '元', Infinity],
    ['commercialRate', '商贷利率', '%', 100],
  ].map(([key, label, unit, max]) =>
    advField({
      label,
      unit,
      get: () => state.combo[key],
      set: (v) => {
        state.combo[key] = v;
      },
      max,
      draw: () => drawAdvanced(),
    }),
  );
  refs.cbHero = h('div', { class: 'loan-hero compact' });
  refs.cbMetrics = h('div', { class: 'loan-metrics' });
  refs.cbDefs = h('div', { class: 'mt-12' });
  refs.cbSteps = h('div', { class: 'steps loan-steps mt-12' });
  const comboPanel = h(
    'div',
    { class: 'loan-adv-panel', hidden: true },
    h('p', {
      class: 'hint loan-adv-lead',
      text: '公积金与商贷分别计息再合并；期限与还款方式沿用上方设置。',
    }),
    h('div', { class: 'form-grid loan-form mt-10' }, ...cbFields.map((f) => f.row)),
    refs.cbHero,
    refs.cbMetrics,
    refs.cbDefs,
    refs.cbSteps,
  );

  /* 存款复利面板 */
  const dpPrincipal = advField({
    label: '存入本金',
    unit: '元',
    get: () => state.deposit.principal,
    set: (v) => {
      state.deposit.principal = v;
    },
    draw: () => drawAdvanced(),
  });
  const dpRate = advField({
    label: '年利率',
    unit: '%',
    get: () => state.deposit.rate,
    set: (v) => {
      state.deposit.rate = v;
    },
    max: 100,
    draw: () => drawAdvanced(),
  });
  const dpYears = advField({
    label: '存期',
    unit: '年',
    get: () => state.deposit.years,
    set: (v) => {
      state.deposit.years = v;
    },
    min: 1 / 12,
    max: 60,
    draw: () => drawAdvanced(),
  });
  const dpMonthly = advField({
    label: '每月追加',
    unit: '元',
    get: () => state.deposit.monthly,
    set: (v) => {
      state.deposit.monthly = v;
    },
    draw: () => drawAdvanced(),
  });
  const dpTarget = advField({
    label: '目标本息',
    unit: '元',
    get: () => state.deposit.target,
    set: (v) => {
      state.deposit.target = v;
    },
    draw: () => drawAdvanced(),
  });
  const dpMode = seg(
    [
      ['forward', '正算'],
      ['reverse', '目标反推'],
    ],
    state.deposit.mode,
    (id) => {
      if (state.deposit.mode === id) return;
      state.deposit.mode = id;
      drawAdvanced();
      saveState();
      haptic(4);
    },
    '存款计算模式',
  );
  dpMode.classList.add('loan-dp-seg');
  const dpLead = h('p', { class: 'hint loan-adv-lead' });
  const FREQ_NAMES = { 1: '每年 1 次', 4: '每季 1 次', 12: '每月 1 次', 365: '每日 1 次' };
  const freqSelect = h(
    'select',
    {
      'aria-label': '复利频率',
      onchange: (e) => {
        state.deposit.freq = Number(e.target.value);
        drawAdvanced();
        saveState();
        haptic(4);
      },
    },
    ...[1, 4, 12, 365].map((v) =>
      h('option', { value: String(v), selected: state.deposit.freq === v, text: FREQ_NAMES[v] }),
    ),
  );
  const freqRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '复利频率'),
    h('span', { class: 'field' }, h('span', { class: 'select-wrap' }, freqSelect)),
  );
  refs.dpHero = h('div', { class: 'loan-hero compact' });
  refs.dpMetrics = h('div', { class: 'loan-metrics' });
  refs.dpSteps = h('div', { class: 'steps loan-steps mt-12' });
  refs.dpDefs = h('div', { class: 'mt-12' });
  refs.dpTable = h('div', { class: 'loan-table-wrap compact mt-12' });
  const depositPanel = h(
    'div',
    { class: 'loan-adv-panel', hidden: true },
    dpLead,
    h('div', { class: 'mt-10' }, dpMode),
    h(
      'div',
      { class: 'form-grid loan-form mt-10' },
      dpPrincipal.row,
      dpRate.row,
      dpYears.row,
      dpMonthly.row,
      dpTarget.row,
      freqRow,
    ),
    refs.dpHero,
    refs.dpMetrics,
    refs.dpSteps,
    refs.dpDefs,
    refs.dpTable,
  );

  refs.advBody = h('div', { class: 'loan-adv-body' }, prepayPanel, comboPanel, depositPanel);
  const advCard = card(
    { title: '进阶工具', note: '提前还款 / 组合贷 / 存款复利', delay: 1 },
    advSeg,
    refs.advBody,
  );

  /* ---- 图表 ---- */
  const chartSeg = seg(
    [
      ['year', '每年构成'],
      ['cumulative', '累计利息'],
    ],
    state.chartMode,
    (id) => {
      if (state.chartMode === id) return;
      state.chartMode = id;
      syncChartSeg();
      drawChart(current());
      refs.chartHint.textContent =
        id === 'cumulative'
          ? '曲线越陡说明当年利息越多；等额本息前期利息高，累计曲线更快抬升，等额本金总利息更低。'
          : '等额本息前期利息占比高，等额本金前期本金还得更多、总利息更少。';
      saveState();
      haptic(4);
    },
    '还款图表类型',
  );
  chartSeg.classList.add('loan-chart-seg');
  refs.chart = h('div', { class: 'loan-chart' });
  refs.chartHint = h('p', {
    class: 'hint mt-8',
    text:
      state.chartMode === 'cumulative'
        ? '曲线越陡说明当年利息越多；等额本息前期利息高，累计曲线更快抬升，等额本金总利息更低。'
        : '等额本息前期利息占比高，等额本金前期本金还得更多、总利息更少。',
  });
  const chartCard = card(
    { title: '还款图表', note: '构成 / 累计利息', delay: 1 },
    chartSeg,
    refs.chart,
    refs.chartHint,
  );

  /* ---- 还款计划 ---- */
  refs.table = h('div', { class: 'loan-table-wrap' });
  refs.more = h('div', { class: 'loan-more' });
  const schedSeg = seg(
    [
      ['year', '按年'],
      ['month', '按月'],
    ],
    state.scheduleMode,
    (id) => {
      if (state.scheduleMode === id) return;
      state.scheduleMode = id;
      state.showAllMonths = false;
      drawTable();
      drawScheduleSeg();
      saveState();
      haptic(4);
    },
    '还款计划粒度',
  );
  const schedSegBox = h(
    'div',
    { class: 'loan-sched-hd' },
    schedSeg,
    h('button', {
      class: 'btn sm ghost',
      type: 'button',
      text: '导出 CSV',
      title: '导出当前粒度的完整还款计划',
      onclick: () => exportSchedule(),
    }),
  );
  const scheduleCard = card(
    { title: '还款计划', note: '逐期可核对', delay: 2 },
    schedSegBox,
    refs.table,
    refs.more,
  );
  const scheduleSegEl = schedSeg;

  /* ---- 计算依据 ---- */
  refs.steps = h('div', { class: 'steps loan-steps' });
  refs.defs = h('div', { class: 'mt-12' });
  const explainCard = card(
    { title: '计算依据', badge: '逐步可复算', delay: 3 },
    refs.steps,
    refs.defs,
  );

  root.append(
    pageHead({
      kicker: 'Loan · 贷款',
      title: '把月供<em>算明白</em>',
      desc: '选等额本息或等额本金，看清每月本金、利息与剩余本金；也可以反过来，用能承受的月供推算可贷额度，或试算提前还款、组合贷与存款复利。',
    }),
    resultCard,
    methodCompareCard,
    rateCard,
    advCard,
    chartCard,
    scheduleCard,
    explainCard,
  );

  /* ---- 交互可见性 ---- */
  function syncVisibility() {
    const reverse = state.mode === 'reverse';
    principalRow.hidden = reverse;
    paymentRow.hidden = !reverse;
    principalQuick.hidden = reverse;
    refs.hint.textContent = reverse
      ? '反推按当前还款方式计算：等额本息用整期月供反解，等额本金用首月月供反解。'
      : '等额本息每月还款相同；等额本金每月本金相同、月供逐月递减，但前期压力更大。';
  }

  function drawScheduleSeg() {
    for (const btn of scheduleSegEl.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === state.scheduleMode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function syncChartSeg() {
    for (const btn of chartSeg.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === state.chartMode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function syncModeSeg() {
    for (const btn of modeSeg.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function syncMethodSeg() {
    for (const btn of methodSeg.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === state.method;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  /* ---- 主计算 ---- */
  function current() {
    const months = Math.max(1, Math.round(state.years * 12));
    if (state.mode === 'reverse') {
      return {
        reverse: true,
        months,
        summary: reverseLoan({
          payment: state.payment,
          annualRate: state.rate,
          months,
          method: state.method,
        }),
      };
    }
    return {
      reverse: false,
      months,
      summary: loanSummary({
        principal: state.principal,
        annualRate: state.rate,
        months,
        method: state.method,
      }),
    };
  }

  function exportSchedule() {
    const result = current();
    const csv = scheduleCsv(result.summary, state.scheduleMode);
    const date = new Date().toISOString().slice(0, 10);
    if (downloadText(`\uFEFF${csv}`, `mybench-loan-schedule-${date}.csv`, 'text/csv;charset=utf-8')) {
      toast('已导出还款计划 CSV', 2200);
      haptic(4);
    } else {
      toast('当前浏览器不支持下载', 2600);
    }
  }

  function drawHero(result) {
    const s = result.summary;
    let main;
    let sub;
    let tag;

    if (result.reverse) {
      main = yuanShort(s.principal);
      sub = `按每月 ${yuan(s.monthlyGiven)} · ${s.months} 期 · ${methodName(state.method)}`;
      tag = '可贷额度（反推）';
    } else if (state.method === 'equalPrincipal') {
      main = yuan(s.firstPayment);
      const second = s.schedule[1]?.payment ?? s.firstPayment;
      const stepDown = Math.max(0, s.firstPayment - second);
      sub = `首月 · 末月 ${yuan(s.lastPayment)} · 每月递减 ${yuan(stepDown)}`;
      tag = '首月月供';
    } else {
      main = yuan(s.monthlyPayment);
      sub = `每月固定 · 共 ${s.months} 期`;
      tag = s.rate === 0 ? '每月月供 · 零利率' : '每月月供';
    }

    refs.hero.replaceChildren(
      h('div', { class: 'loan-hero-tag', text: tag }),
      h('div', { class: 'loan-hero-main', text: main }),
      h('div', { class: 'loan-hero-sub', text: sub }),
    );
  }

  function drawMetrics(result) {
    const s = result.summary;
    const ratio = s.totalPayment > 0 ? (s.totalInterest / s.totalPayment) * 100 : 0;
    const rows = [
      ['总还款', yuanShort(s.totalPayment)],
      ['总利息', yuanShort(s.totalInterest)],
      ['利息占比', `${fixed(ratio, 1)}%`],
    ];
    refs.metrics.replaceChildren(
      ...rows.map(([k, v]) =>
        h('div', { class: 'loan-metric' }, h('div', { class: 'loan-metric-k', text: k }), h('div', { class: 'loan-metric-v', text: v })),
      ),
    );

    const pPct = s.totalPayment > 0 ? (s.principal / s.totalPayment) * 100 : 0;
    const iPct = s.totalPayment > 0 ? (s.totalInterest / s.totalPayment) * 100 : 0;
    refs.split.replaceChildren(
      h(
        'div',
        { class: 'loan-split-bar' },
        h('span', { class: 'loan-split-p', style: { width: `${pPct.toFixed(2)}%` } }),
        h('span', { class: 'loan-split-i', style: { width: `${iPct.toFixed(2)}%` } }),
      ),
      h(
        'div',
        { class: 'loan-split-legend' },
        h('span', {}, h('i', { class: 'dot-p' }), `本金 ${yuanShort(s.principal)}`),
        h('span', {}, h('i', { class: 'dot-i' }), `利息 ${yuanShort(s.totalInterest)}`),
      ),
    );
  }

  function drawMethodCompare(result) {
    const s = result.summary;
    if (result.reverse || s.principal <= 0) {
      methodCompareCard.hidden = true;
      refs.methodCompare.replaceChildren();
      return;
    }
    methodCompareCard.hidden = false;

    const args = { principal: s.principal, annualRate: state.rate, months: result.months };
    const ep =
      state.method === 'equalPayment' ? s : loanSummary({ ...args, method: 'equalPayment' });
    const ap =
      state.method === 'equalPrincipal' ? s : loanSummary({ ...args, method: 'equalPrincipal' });
    const saved = ep.totalInterest - ap.totalInterest;
    const hasDiff = Math.abs(saved) > 0.005;
    const cheaper = saved > 0 ? 'equalPrincipal' : 'equalPayment';

    const row = (id, name, sub, first, total) =>
      h(
        'tr',
        { class: state.method === id ? 'is-current' : '' },
        h(
          'td',
          {},
          h('span', { class: 'loan-plan-name', text: name }),
          h('span', { class: 'loan-plan-term', text: sub }),
        ),
        h('td', { text: yuan(first) }),
        h(
          'td',
          { class: hasDiff && cheaper === id ? 'is-best' : '' },
          h('span', { text: yuanShort(total) }),
        ),
      );

    refs.methodCompare.replaceChildren(
      h(
        'div',
        { class: 'loan-table-wrap compact' },
        h(
          'table',
          { class: 'loan-table loan-compare-table' },
          h(
            'thead',
            {},
            h('tr', {}, ...['方式', '首月', '总利息'].map((t) => h('th', { text: t }))),
          ),
          h(
            'tbody',
            {},
            row('equalPayment', '等额本息', '每月固定', ep.monthlyPayment, ep.totalInterest),
            row('equalPrincipal', '等额本金', `末月 ${yuan(ap.lastPayment)}`, ap.firstPayment, ap.totalInterest),
          ),
        ),
      ),
      h('p', {
        class: 'hint loan-compare-tip',
        text: hasDiff
          ? `等额本金总利息少 ${yuanShort(saved)}，但首月多付 ${yuan(ap.firstPayment - ep.monthlyPayment)}；之后每月递减。`
          : '两种方式总利息相同，按现金流偏好选择即可。',
      }),
    );
  }

  function drawRateSensitivity(result) {
    const s = result.summary;
    if (result.reverse || s.principal <= 0) {
      rateCard.hidden = true;
      refs.rateSensitivity.replaceChildren();
      return;
    }
    rateCard.hidden = false;

    const list = rateScenarios({
      principal: s.principal,
      annualRate: state.rate,
      months: result.months,
      method: state.method,
    });
    const monthlyOf = (sc) =>
      state.method === 'equalPrincipal' ? sc.summary.firstPayment : sc.summary.monthlyPayment;
    const current = list.find((sc) => Math.abs(sc.annualRate - state.rate) < 1e-9) || list[0];
    const currentMonthly = monthlyOf(current);
    const up = list.find((sc) => Math.abs(sc.annualRate - (state.rate + 0.25)) < 1e-9);

    const row = (sc) => {
      const isCurrent = sc === current;
      const diff = monthlyOf(sc) - currentMonthly;
      return h(
        'tr',
        { class: isCurrent ? 'is-current' : '' },
        h(
          'td',
          {},
          h('span', { class: 'loan-plan-name', text: `${fmt(sc.annualRate, 4)}%` }),
          h('span', {
            class: 'loan-plan-term',
            text: isCurrent ? '当前利率' : `${diff >= 0 ? '+' : '−'}${yuan(Math.abs(diff))}/月`,
          }),
        ),
        h('td', { text: yuan(monthlyOf(sc)) }),
        h('td', { text: yuanShort(sc.summary.totalInterest) }),
      );
    };

    refs.rateSensitivity.replaceChildren(
      h(
        'div',
        { class: 'loan-table-wrap compact' },
        h(
          'table',
          { class: 'loan-table loan-compare-table' },
          h(
            'thead',
            {},
            h('tr', {}, ...['年利率', '月供', '总利息'].map((t) => h('th', { text: t }))),
          ),
          h('tbody', {}, ...list.map(row)),
        ),
      ),
      h('p', {
        class: 'hint loan-compare-tip',
        text: up
          ? `利率每 +0.25%，月供约多 ${yuan(monthlyOf(up) - currentMonthly)}，总利息多 ${yuanShort(up.summary.totalInterest - current.summary.totalInterest)}。`
          : '利率已接近区间下限，表中只保留非负利率。',
      }),
    );
  }

  function drawChart(result) {
    const sum = result.summary;
    const years = yearlySchedule(sum.schedule);
    if (!years.length) {
      refs.chart.replaceChildren(h('div', { class: 'empty', text: '没有可绘制的数据' }));
      return;
    }
    if (state.chartMode === 'cumulative') {
      drawCumulativeChart(sum);
      return;
    }

    const W = 320;
    const H = 172;
    const L = 10;
    const R = 8;
    const T = 12;
    const B = 24;
    const plotW = W - L - R;
    const plotH = H - T - B;
    const max = Math.max(1, ...years.map((y) => y.payment));
    const bw = plotW / years.length;

    const parts = [];
    /* 网格与纵轴 */
    for (let g = 1; g <= 3; g += 1) {
      const val = (max * g) / 3;
      const y = T + plotH - (val / max) * plotH;
      parts.push(s('line', { x1: L, y1: y.toFixed(2), x2: W - R, y2: y.toFixed(2), stroke: 'rgba(255,255,255,0.055)', 'stroke-width': '1' }));
      parts.push(s('text', { x: L, y: (y - 3).toFixed(2), 'font-size': '7.5', fill: '#5a6379' }, wan(val)));
    }
    parts.push(s('line', { x1: L, y1: T + plotH, x2: W - R, y2: T + plotH, stroke: 'rgba(255,255,255,0.14)', 'stroke-width': '1' }));

    /* 每年堆叠柱：下本金、上利息 */
    years.forEach((b, idx) => {
      const w = Math.max(1, Math.min(30, bw * 0.64));
      const x = L + idx * bw + (bw - w) / 2;
      const pH = (b.principal / max) * plotH;
      const iH = (b.interest / max) * plotH;
      const base = T + plotH;
      if (pH > 0) {
        parts.push(s('rect', { x: x.toFixed(2), y: (base - pH).toFixed(2), width: w.toFixed(2), height: pH.toFixed(2), fill: 'rgba(78,224,255,0.82)', rx: '1' }));
      }
      if (iH > 0) {
        parts.push(s('rect', { x: x.toFixed(2), y: (base - pH - iH).toFixed(2), width: w.toFixed(2), height: iH.toFixed(2), fill: 'rgba(255,110,199,0.72)', rx: '1' }));
      }
    });

    /* 横轴年份 */
    const step = Math.max(1, Math.ceil(years.length / 7));
    years.forEach((b, idx) => {
      if (b.year !== 1 && b.year % step !== 0 && idx !== years.length - 1) return;
      const x = L + idx * bw + bw / 2;
      parts.push(s('text', { x: x.toFixed(2), y: H - 7, 'text-anchor': 'middle', 'font-size': '7.5', fill: '#5a6379' }, `${b.year}年`));
    });

    refs.chart.replaceChildren(
      s('svg', {
        class: 'loan-chart-svg',
        viewBox: `0 0 ${W} ${H}`,
        role: 'img',
        'aria-label': '每年还款构成堆叠柱状图：下方青色为本金，上方粉色为利息',
      }, ...parts),
      h(
        'div',
        { class: 'loan-legend' },
        h('span', {}, h('i', { class: 'dot-p' }), '本金'),
        h('span', {}, h('i', { class: 'dot-i' }), '利息'),
        h('span', { class: 'loan-legend-note', text: `共 ${years.length} 年` }),
      ),
    );
  }

  function drawCumulativeChart(sum) {
    const points = cumulativeInterest(sum.schedule);
    if (!points.length) {
      refs.chart.replaceChildren(h('div', { class: 'empty', text: '没有可绘制的数据' }));
      return;
    }

    const W = 320;
    const H = 172;
    const L = 34;
    const R = 10;
    const T = 14;
    const B = 24;
    const plotW = W - L - R;
    const plotH = H - T - B;
    const max = Math.max(1, sum.totalInterest);
    const xAt = (idx) =>
      points.length > 1 ? L + (idx / (points.length - 1)) * plotW : L + plotW / 2;
    const yAt = (value) => T + plotH - (value / max) * plotH;

    const parts = [];
    for (let g = 0; g <= 3; g += 1) {
      const val = (max * g) / 3;
      const y = yAt(val);
      parts.push(
        s('line', {
          x1: L,
          y1: y.toFixed(2),
          x2: W - R,
          y2: y.toFixed(2),
          stroke: g === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.055)',
          'stroke-width': '1',
        }),
      );
      if (g > 0) {
        parts.push(
          s('text', {
            x: 2,
            y: (y - 3).toFixed(2),
            'font-size': '7.5',
            fill: '#5a6379',
          }, wan(val)),
        );
      }
    }

    const line = points
      .map((p, idx) => `${xAt(idx).toFixed(2)} ${yAt(p.cumulative).toFixed(2)}`)
      .join(' L ');
    const lastIdx = points.length - 1;
    const endY = yAt(points[lastIdx].cumulative);
    parts.push(
      s('path', {
        d: `M ${L.toFixed(2)} ${(T + plotH).toFixed(2)} L ${line} L ${xAt(lastIdx).toFixed(2)} ${(T + plotH).toFixed(2)} Z`,
        fill: 'rgba(255,110,199,0.10)',
      }),
    );
    parts.push(
      s('path', {
        d: `M ${line}`,
        fill: 'none',
        stroke: 'rgba(255,110,199,0.9)',
        'stroke-width': '2',
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
      }),
    );
    parts.push(
      s('circle', {
        cx: xAt(lastIdx).toFixed(2),
        cy: endY.toFixed(2),
        r: '2.8',
        fill: '#ff6ec7',
      }),
    );
    parts.push(
      s('text', {
        x: (W - R).toFixed(2),
        y: Math.max(T + 8, endY - 8).toFixed(2),
        'text-anchor': 'end',
        'font-size': '8.5',
        fill: '#ff9ad8',
      }, `累计 ${wan(points[lastIdx].cumulative)}`),
    );

    const step = Math.max(1, Math.ceil(points.length / 7));
    points.forEach((p, idx) => {
      if (p.year !== 1 && p.year % step !== 0 && idx !== lastIdx) return;
      parts.push(
        s('text', {
          x: xAt(idx).toFixed(2),
          y: H - 7,
          'text-anchor': 'middle',
          'font-size': '7.5',
          fill: '#5a6379',
        }, `${p.year}年`),
      );
    });

    refs.chart.replaceChildren(
      s('svg', {
        class: 'loan-chart-svg',
        viewBox: `0 0 ${W} ${H}`,
        role: 'img',
        'aria-label': '累计利息曲线：年份越往后，累计已付利息越高',
      }, ...parts),
      h(
        'div',
        { class: 'loan-legend' },
        h('span', {}, h('i', { class: 'dot-i' }), '累计利息'),
        h('span', { class: 'loan-legend-note', text: `共 ${points.length} 年 · 合计 ${yuanShort(sum.totalInterest)}` }),
      ),
    );
  }

  function tableHead(cells) {
    return h('thead', {}, h('tr', {}, ...cells.map((c) => h('th', { text: c }))));
  }

  function drawTable() {
    const result = current();
    const s = result.summary;

    if (state.scheduleMode === 'year') {
      const years = yearlySchedule(s.schedule);
      refs.table.replaceChildren(
        h(
          'table',
          { class: 'loan-table' },
          tableHead(['年份', '还款', '本金', '利息', '剩余本金']),
          h(
            'tbody',
            {},
            ...years.map((y) =>
              h(
                'tr',
                {},
                h('td', { text: `第 ${y.year} 年` }),
                h('td', { text: fixed(y.payment, 2) }),
                h('td', { text: fixed(y.principal, 2) }),
                h('td', { text: fixed(y.interest, 2) }),
                h('td', { text: fixed(y.balance, 2) }),
              ),
            ),
          ),
        ),
      );
      refs.more.replaceChildren(
        h('span', { class: 'loan-more-note', text: `按年汇总 · 每年 = 12 期` }),
      );
      return;
    }

    const all = s.schedule;
    const limit = state.showAllMonths ? all.length : Math.min(12, all.length);
    const rows = all.slice(0, limit);
    refs.table.replaceChildren(
      h(
        'table',
        { class: 'loan-table' },
        tableHead(['期数', '月供', '本金', '利息', '剩余本金']),
        h(
          'tbody',
          {},
          ...rows.map((r) =>
            h(
              'tr',
              {},
              h('td', { text: String(r.period) }),
              h('td', { text: fixed(r.payment, 2) }),
              h('td', { text: fixed(r.principal, 2) }),
              h('td', { text: fixed(r.interest, 2) }),
              h('td', { text: fixed(r.balance, 2) }),
            ),
          ),
        ),
      ),
    );

    if (all.length <= 12) {
      refs.more.replaceChildren(h('span', { class: 'loan-more-note', text: `共 ${all.length} 期` }));
      return;
    }
    refs.more.replaceChildren(
      h('button', {
        class: 'btn sm ghost',
        type: 'button',
        text: state.showAllMonths ? '收起，仅看前 12 期' : `展开全部 ${all.length} 期`,
        onclick: () => {
          state.showAllMonths = !state.showAllMonths;
          drawTable();
          saveState();
          haptic(4);
        },
      }),
      h('span', { class: 'loan-more-note', text: state.showAllMonths ? `显示 ${all.length} / ${all.length} 期` : `显示前 ${limit} / ${all.length} 期` }),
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
        h('div', { class: 'step-text', text: label }),
        eq ? h('code', { class: 'eq', text: eq }) : null,
      ),
    );
  }

  function drawSteps(result) {
    const s = result.summary;
    const i = s.rate;
    const n = s.months;
    const rows = [];

    rows.push([
      '月利率',
      `年利率 ${fixed(state.rate, 4)}% 除以 12，得到每月计息利率。`,
      `i = ${fixed(state.rate, 4)}% ÷ 12 = ${fmt(i * 100, 6)}% = ${fmt(i, 8)}`,
    ]);

    rows.push([
      '期数',
      `${fmt(state.years, 6)} 年 × 12 = ${n} 期。`,
      `n = ${fmt(state.years, 6)} × 12 = ${n}`,
    ]);

    if (state.method === 'equalPrincipal') {
      const per = s.principal / n;
      rows.push([
        '每月本金',
        '等额本金把贷款总额平均摊到每一期，本金部分固定。',
        `本金/月 = ${yuan(s.principal)} ÷ ${n} = ${fixed(per, 2)} 元`,
      ]);
      rows.push([
        '首月月供',
        '首月利息按全额本金计算，之后每月利息随余额下降。',
        `首月 = ${fixed(per, 2)} + ${yuan(s.principal)} × ${fmt(i, 8)}\n     = ${fixed(s.firstPayment, 2)} 元`,
      ]);
      rows.push([
        '每月递减',
        '本金每月减少固定值，利息随之减少，所以月供等差下降。',
        `递减 = ${fixed(per, 2)} × ${fmt(i, 8)} = ${fixed(per * i, 2)} 元/月`,
      ]);
    } else if (result.reverse) {
      const f = Math.pow(1 + i, n);
      rows.push([
        '反推公式',
        '等额本息已知月供 M，反解本金 P。',
        i === 0
          ? `P = M × n = ${fixed(s.monthlyGiven, 2)} × ${n} = ${fixed(s.principal, 2)} 元`
          : `P = M·[(1+i)ⁿ − 1] ÷ [i·(1+i)ⁿ]\n  = ${fixed(s.monthlyGiven, 2)} × ${fixed(f - 1, 8)} ÷ ${fixed(i * f, 8)}\n  = ${fixed(s.principal, 2)} 元`,
      ]);
      rows.push([
        '月供公式',
        '再按正算公式核对，月供应回到输入的数值。',
        i === 0
          ? `M = P ÷ n = ${fixed(s.principal / n, 2)} 元`
          : `M = P·i·(1+i)ⁿ ÷ [(1+i)ⁿ − 1] = ${fixed(s.monthlyPayment, 2)} 元`,
      ]);
    } else if (i === 0) {
      rows.push([
        '零利率',
        '利率为 0 时没有利息，月供就是本金平均分摊。',
        `M = ${yuan(s.principal)} ÷ ${n} = ${fixed(s.monthlyPayment, 2)} 元`,
      ]);
    } else {
      const f = Math.pow(1 + i, n);
      rows.push([
        '月供公式',
        '等额本息把本金和利息摊成每期相同的一笔钱。',
        `M = P·i·(1+i)ⁿ ÷ [(1+i)ⁿ − 1]\n  = ${fixed(s.principal, 2)} × ${fmt(i, 8)} × ${fixed(f, 8)} ÷ ${fixed(f - 1, 8)}\n  = ${fixed(s.monthlyPayment, 2)} 元`,
      ]);
    }

    rows.push([
      '总利息',
      '总还款减去本金就是利息；等额本息还可以用「月供 × 期数 − 本金」核对。',
      `总还款 = ${yuan(s.totalPayment)}\n总利息 = ${yuan(s.totalPayment)} − ${yuan(s.principal)} = ${yuan(s.totalInterest)}`,
    ]);

    if (i > 0 && s.totalPayment > 0) {
      rows.push([
        '利息占比',
        '利息占总还款的比例，用来比较不同方案的真实成本。',
        `占比 = ${yuan(s.totalInterest)} ÷ ${yuan(s.totalPayment)} = ${fixed((s.totalInterest / s.totalPayment) * 100, 2)}%`,
      ]);
    }

    refs.steps.replaceChildren(...rows.map(stepRow));

    const f = i > 0 ? Math.pow(1 + i, n) : 1;
    refs.defs.replaceChildren(
      defList([
        ['还款方式', methodName(state.method)],
        ['计息方式', '按月计息，月利率 = 年利率 ÷ 12'],
        ['期数', `${n} 期（${fmt(state.years, 6)} 年）`],
        ['月利率', `${fmt(i, 8)}（${fmt(i * 100, 6)}%）`],
        ['复利因子', i > 0 ? `(1+i)ⁿ = ${fixed(f, 8)}` : '1（零利率）'],
        ['精度', '内部保留完整浮点，展示按分四舍五入；最后一期结清尾差'],
      ]),
    );
  }

  function advHero(el, tag, main, sub) {
    el.replaceChildren(
      h('div', { class: 'loan-hero-tag', text: tag }),
      h('div', { class: 'loan-hero-main', text: main }),
      h('div', { class: 'loan-hero-sub', text: sub }),
    );
  }

  function advMetrics(el, rows) {
    el.replaceChildren(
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

  function drawPrepay() {
    const base = current().summary;
    const p = state.prepay;
    const maxPaid = Math.max(0, base.months - 1);
    if (p.paidPeriods > maxPaid) {
      p.paidPeriods = maxPaid;
      ppPaid.input.value = String(maxPaid);
    }
    for (const btn of ppStrategy.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === p.strategy;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }

    const r = prepayLoan({
      principal: base.principal,
      annualRate: state.rate,
      months: base.months,
      method: state.method,
      paidPeriods: p.paidPeriods,
      prepayAmount: p.amount,
      strategy: p.strategy,
    });

    if (base.principal <= 0) {
      advHero(refs.ppHero, '提前还款', '—', '先在上方填入贷款金额');
      refs.ppMetrics.replaceChildren();
      refs.ppCompare.replaceChildren();
      refs.ppTiming.replaceChildren();
      refs.ppSteps.replaceChildren();
      refs.ppDefs.replaceChildren();
      refs.ppNote.textContent = '';
      return;
    }

    if (r.closed) {
      advHero(
        refs.ppHero,
        '提前还款 · 结清',
        '贷款已结清',
        `第 ${r.paidPeriods} 期后一次性还 ${yuan(r.prepayAmount)}，剩余本金归零`,
      );
    } else {
      advHero(
        refs.ppHero,
        `提前还款 · ${p.strategy === 'shorten' ? '缩短期限' : '降低月供'} · 可省利息`,
        yuanShort(r.savedInterest),
        `余额 ${yuanShort(r.balanceAfter)} · 期限 ${base.months} → ${r.newTotalMonths} 期 · 新月供 ${yuan(r.newMonthly)}`,
      );
    }

    advMetrics(refs.ppMetrics, [
      ['提前还款后余额', yuanShort(r.balanceAfter)],
      ['新月供', r.closed ? '—' : yuan(r.newMonthly)],
      ['少还期数', `${r.savedMonths} 期`],
    ]);

    const scenarioArgs = {
      principal: base.principal,
      annualRate: state.rate,
      months: base.months,
      method: state.method,
      paidPeriods: p.paidPeriods,
      prepayAmount: p.amount,
    };
    const shortPlan = p.strategy === 'shorten' ? r : prepayLoan({ ...scenarioArgs, strategy: 'shorten' });
    const reducePlan = p.strategy === 'reduce' ? r : prepayLoan({ ...scenarioArgs, strategy: 'reduce' });
    const bestSaved = Math.max(shortPlan.savedInterest, reducePlan.savedInterest);
    const baseMonthly = state.method === 'equalPrincipal' ? base.firstPayment : base.monthlyPayment;

    const planRow = (name, plan, monthly, current) => {
      const term =
        plan.newTotalMonths < base.months
          ? `${plan.newTotalMonths} 期（−${base.months - plan.newTotalMonths}）`
          : `${plan.newTotalMonths} 期`;
      return h(
        'tr',
        { class: current ? 'is-current' : '' },
        h(
          'td',
          {},
          h('span', { class: 'loan-plan-name', text: name }),
          h('span', { class: 'loan-plan-term', text: term }),
        ),
        h(
          'td',
          { class: plan.savedInterest > 0 && plan.savedInterest >= bestSaved - 0.005 ? 'is-best' : '' },
          plan.savedInterest > 0 ? `省 ${yuanShort(plan.savedInterest)}` : '—',
        ),
        h('td', { text: monthly > 0 ? yuan(monthly) : '—' }),
      );
    };

    refs.ppCompare.replaceChildren(
      h(
        'div',
        { class: 'loan-compare-hd' },
        h('span', { class: 'loan-compare-title', text: '三种走法' }),
        h('span', { class: 'loan-compare-note', text: '同一笔提前还款' }),
      ),
      h(
        'div',
        { class: 'loan-table-wrap compact' },
        h(
          'table',
          { class: 'loan-table loan-compare-table' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              ...['方案 / 期限', '省息', '新月供'].map((t) => h('th', { text: t })),
            ),
          ),
          h(
            'tbody',
            {},
            planRow('不提前还', { savedInterest: 0, newTotalMonths: base.months }, baseMonthly, false),
            planRow('缩短期限', shortPlan, shortPlan.newMonthly, p.strategy === 'shorten'),
            planRow('降低月供', reducePlan, reducePlan.newMonthly, p.strategy === 'reduce'),
          ),
        ),
      ),
      h('p', {
        class: 'hint loan-compare-tip',
        text: '缩短期限通常省息更多；降低月供把压力摊到以后。两者都以当前提前还款额和时点计算。',
      }),
    );

    const points = [12, 36, 60, 120, p.paidPeriods];
    const timings = prepayTiming({
      principal: base.principal,
      annualRate: state.rate,
      months: base.months,
      method: state.method,
      prepayAmount: p.amount,
      strategy: p.strategy,
      points,
    });
    if (!timings.length || p.amount <= 0) {
      refs.ppTiming.replaceChildren();
    } else {
      const bestSaved = Math.max(...timings.map((t) => t.savedInterest));
      const first = timings[0];
      const last = timings[timings.length - 1];
      const shorten = p.strategy === 'shorten';
      const timingRow = (t) =>
        h(
          'tr',
          { class: t.paidPeriods === r.paidPeriods ? 'is-current' : '' },
          h(
            'td',
            {},
            h('span', {
              class: 'loan-plan-name',
              text: `第 ${t.paidPeriods} 期`,
            }),
            h('span', {
              class: 'loan-plan-term',
              text: `${fixed(t.paidPeriods / 12, 1)} 年`,
            }),
          ),
          h(
            'td',
            { class: t.savedInterest >= bestSaved - 0.005 ? 'is-best' : '' },
            `省 ${yuanShort(t.savedInterest)}`,
          ),
          h('td', {
            text: shorten ? `${t.newTotalMonths} 期` : `月供 ${yuan(t.newMonthly)}`,
          }),
        );

      refs.ppTiming.replaceChildren(
        h(
          'div',
          { class: 'loan-compare-hd' },
          h('span', { class: 'loan-compare-title', text: '提前时点' }),
          h('span', { class: 'loan-compare-note', text: '同样金额，越早越省' }),
        ),
        h(
          'div',
          { class: 'loan-table-wrap compact' },
          h(
            'table',
            { class: 'loan-table loan-compare-table' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                ...['时点', '省息', shorten ? '剩余期限' : '新月供'].map((t) => h('th', { text: t })),
              ),
            ),
            h('tbody', {}, ...timings.map(timingRow)),
          ),
        ),
        h('p', {
          class: 'hint loan-compare-tip',
          text:
            timings.length > 1 && first.savedInterest > last.savedInterest + 0.005
              ? `第 ${first.paidPeriods} 期还省 ${yuanShort(first.savedInterest)}，拖到第 ${last.paidPeriods} 期只省 ${yuanShort(last.savedInterest)}，相差 ${yuanShort(first.savedInterest - last.savedInterest)}。`
              : '越早提前还款，剩余本金越高，节省的利息通常越多。',
        }),
      );
    }

    refs.ppNote.textContent =
      r.requestedAmount > r.balanceBefore
        ? `提前还款额超过剩余本金，已按 ${yuan(r.balanceBefore)} 结清计算。`
        : p.strategy === 'shorten'
          ? '缩短期限：月供基本不变，把省下的利息换成更早还完。'
          : '降低月供：期限不变，把提前还的钱摊到剩余每一期。';

    const i = base.rate;
    const n = base.months;
    const k = r.paidPeriods;
    const rows = [];
    if (k === 0) {
      rows.push(['原计划余额', '还没有开始还款，余额就是贷款本金。', `B₀ = ${yuan(base.principal)}`]);
    } else if (state.method === 'equalPrincipal') {
      rows.push([
        '原计划余额',
        '等额本金每月本金固定，第 k 期末余额 = 本金 − k × 每月本金。',
        `P/n = ${yuan(base.principal)} ÷ ${n} = ${fixed(base.principal / n, 2)}\nB${k} = ${yuan(base.principal)} − ${k} × ${fixed(base.principal / n, 2)}\n     = ${yuan(r.balanceBefore)}`,
      ]);
    } else {
      const f = i > 0 ? Math.pow(1 + i, k) : 1;
      rows.push([
        '原计划余额',
        '等额本息第 k 期末余额，等于已还月供的终值抵扣本金终值。',
        i === 0
          ? `B${k} = P − k × M = ${yuan(r.balanceBefore)}`
          : `B${k} = P(1+i)^${k} − M[(1+i)^${k} − 1] / i\n     = ${yuan(r.balanceBefore)}`,
      ]);
      if (i > 0) rows[0][2] += `\n(1+i)^${k} = ${fixed(f, 8)}`;
    }

    rows.push([
      '提前还款后',
      '先还掉 A，剩余本金 B′ 重新安排。',
      `B′ = B${k} − A = ${yuan(r.balanceBefore)} − ${yuan(r.prepayAmount)}\n   = ${yuan(r.balanceAfter)}`,
    ]);

    if (!r.closed) {
      if (p.strategy === 'shorten') {
        if (state.method === 'equalPrincipal') {
          const per = base.principal / n;
          rows.push([
            '新剩余期数',
            '保持每月本金不变，剩余本金还能摊多少期。',
            `n′ = ⌈B′ ÷ (P/n)⌉ = ⌈${yuan(r.balanceAfter)} ÷ ${fixed(per, 2)}⌉ = ${r.remaining.months} 期`,
          ]);
        } else if (i === 0) {
          rows.push([
            '新剩余期数',
            '零利率时，月供全部用于还本金。',
            `n′ = ⌈B′ ÷ M⌉ = ${r.remaining.months} 期`,
          ]);
        } else {
          const raw = -Math.log(1 - (r.balanceAfter * i) / base.monthlyPayment) / Math.log(1 + i);
          rows.push([
            '新剩余期数',
            '月供 M 不变，由年金公式反解剩余期数，再向上取整。',
            `n′ = ⌈−ln(1 − B′·i/M) ÷ ln(1+i)⌉\n   = ⌈${fixed(raw, 4)}⌉ = ${r.remaining.months} 期`,
          ]);
        }
        rows.push([
          '新总期限',
          '已还期数 + 新的剩余期数。',
          `${k} + ${r.remaining.months} = ${r.newTotalMonths} 期（原 ${n} 期）`,
        ]);
      } else {
        const n2 = r.remaining.months;
        if (state.method === 'equalPrincipal') {
          rows.push([
            '新月供',
            '期限不变，把剩余本金重新平均到每一期。',
            `每月本金 = B′ ÷ ${n2} = ${fixed(r.balanceAfter / n2, 2)}\n新月供 = ${fixed(r.balanceAfter / n2, 2)} + ${yuan(r.balanceAfter)} × ${fmt(i, 8)}\n       = ${yuan(r.newMonthly)}`,
          ]);
        } else if (i === 0) {
          rows.push(['新月供', '零利率，剩余本金平均摊到剩余期数。', `M′ = B′ ÷ ${n2} = ${yuan(r.newMonthly)}`]);
        } else {
          const f2 = Math.pow(1 + i, n2);
          rows.push([
            '新月供',
            '期限不变，用剩余本金重算等额本息月供。',
            `M′ = B′·i·(1+i)^${n2} ÷ [(1+i)^${n2} − 1]\n   = ${yuan(r.newMonthly)}（原 ${yuan(base.monthlyPayment)}）`,
          ]);
        }
      }
    }

    rows.push([
      '利息对比',
      '原计划总利息 − 已付利息 − 剩余计划利息 = 节省利息。',
      `原总利息 = ${yuan(base.totalInterest)}\n已付 ${yuan(r.interestPaid)} + 剩余 ${yuan(r.remaining.totalInterest)}\n节省 = ${yuan(r.savedInterest)}`,
    ]);

    refs.ppSteps.replaceChildren(...rows.map(stepRow));
    refs.ppDefs.replaceChildren(
      defList([
        ['原计划', `${methodName(state.method)} · ${n} 期 · 年利率 ${fmt(state.rate, 4)}%`],
        ['提前还款时点', k === 0 ? '放款后立即还' : `第 ${k} 期还款后`],
        ['处理方式', p.strategy === 'shorten' ? '月供基本不变，缩短期限' : '期限不变，降低月供'],
        ['新总期限', r.closed ? '已结清' : `${r.newTotalMonths} 期`],
        ['是否结清', r.closed ? '是' : '否'],
      ]),
    );
  }

  function drawCombo() {
    const c = state.combo;
    const r = comboLoan({
      ...c,
      years: state.years,
      method: state.method,
    });

    if (!r.parts.length) {
      advHero(refs.cbHero, '组合贷', '—', '填入公积金或商贷金额');
      refs.cbMetrics.replaceChildren();
      refs.cbDefs.replaceChildren();
      refs.cbSteps.replaceChildren();
      return;
    }

    advHero(
      refs.cbHero,
      state.method === 'equalPrincipal' ? '组合贷首月月供' : '组合贷合计月供',
      yuan(r.monthlyPayment),
      `${r.parts.map((p) => `${p.name} ${yuanShort(p.principal)}`).join(' + ')} · ${r.months} 期 · ${methodName(state.method)}`,
    );

    advMetrics(refs.cbMetrics, [
      ['总利息', yuanShort(r.totalInterest)],
      ['综合利率', `${fixed(r.blendedRate, 4)}%`],
      ['总还款', yuanShort(r.totalPayment)],
    ]);

    refs.cbDefs.replaceChildren(
      defList([
        ...r.parts.map((p) => [
          p.name,
          `${yuanShort(p.principal)} @ ${fmt(p.annualRate, 4)}% → ${
            state.method === 'equalPrincipal'
              ? `首月 ${yuan(p.summary.firstPayment)} · 每月本金 ${yuan(p.principal / r.months)}`
              : `月供 ${yuan(p.summary.monthlyPayment)}`
          }`,
        ]),
        ['合计', `本金 ${yuanShort(r.principal)} · 利息 ${yuanShort(r.totalInterest)}`],
      ]),
    );

    const rows = [];
    for (const p of r.parts) {
      const i = p.summary.rate;
      const n = r.months;
      if (state.method === 'equalPrincipal') {
        rows.push([
          `${p.name}首月`,
          `每月本金 ${yuan(p.principal)} ÷ ${n} = ${yuan(p.principal / n)}，首月利息按全额本金计。`,
          `首月 = ${fixed(p.principal / n, 2)} + ${yuan(p.principal)} × ${fmt(i, 8)} = ${yuan(p.summary.firstPayment)}`,
        ]);
      } else if (i === 0) {
        rows.push([`${p.name}月供`, '零利率，本金平均分摊。', `M = ${yuan(p.principal)} ÷ ${n} = ${yuan(p.summary.monthlyPayment)}`]);
      } else {
        const f = Math.pow(1 + i, n);
        rows.push([
          `${p.name}月供`,
          '两部分都按各自利率做等额本息，再逐项相加。',
          `M = ${yuan(p.principal)} × ${fmt(i, 8)} × ${fixed(f, 6)} ÷ ${fixed(f - 1, 6)}\n  = ${yuan(p.summary.monthlyPayment)}`,
        ]);
      }
    }
    rows.push([
      '合计月供',
      state.method === 'equalPrincipal' ? '两部分首月月供相加，之后各自递减。' : '两部分月供相加。',
      `${r.parts.map((p) => yuan(state.method === 'equalPrincipal' ? p.summary.firstPayment : p.summary.monthlyPayment)).join(' + ')}\n= ${yuan(r.monthlyPayment)}`,
    ]);
    rows.push([
      '综合利率',
      '按本金加权，只用于横向比较，不参与实际计息。',
      `${r.parts.map((p) => `${fmt(p.principal / r.principal * 100, 2)}% × ${fmt(p.annualRate, 4)}%`).join(' + ')}\n= ${fmt(r.blendedRate, 4)}%`,
    ]);
    rows.push([
      '总利息',
      '两部分利息分别累计后相加。',
      `${r.parts.map((p) => `${p.name} ${yuan(p.summary.totalInterest)}`).join(' + ')}\n= ${yuan(r.totalInterest)}`,
    ]);
    refs.cbSteps.replaceChildren(...rows.map(stepRow));
  }

  function drawDeposit() {
    const d = state.deposit;
    const reverse = d.mode === 'reverse';
    dpMonthly.row.hidden = reverse;
    dpTarget.row.hidden = !reverse;
    dpLead.textContent = reverse
      ? '给定目标本息、已有本金和存期，反推每月需要追加多少；仍按复利频率折算月利率。'
      : '按复利频率折算成等效月利率逐月滚存；可加每月追加，利息继续生息。';
    for (const btn of dpMode.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === d.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }

    const inv = reverse
      ? reverseDeposit({
          target: d.target,
          annualRate: d.rate,
          years: d.years,
          freq: d.freq,
          principal: d.principal,
        })
      : null;
    const r = compoundDeposit({
      principal: d.principal,
      annualRate: d.rate,
      years: d.years,
      freq: d.freq,
      monthly: reverse ? inv.requiredMonthly : d.monthly,
    });
    const freqName = FREQ_NAMES[r.freq] || `每年 ${r.freq} 次`;
    const i = r.monthlyRate;

    if (reverse) {
      const totalIn = r.principal + r.totalContrib;
      advHero(
        refs.dpHero,
        inv.requiredMonthly > 0 ? '存款 · 每月需存' : '存款 · 已足够',
        yuan(inv.requiredMonthly),
        `目标 ${yuanShort(inv.target)} · ${fmt(r.years, 6)} 年 · ${freqName}复利${
          r.principal > 0 ? ` · 已有 ${yuanShort(r.principal)}` : ''
        }`,
      );

      advMetrics(refs.dpMetrics, [
        ['目标本息', yuanShort(inv.target)],
        ['总投入', yuanShort(totalIn)],
        ['利息贡献', yuanShort(Math.max(0, inv.target - totalIn))],
      ]);

      const growth = Math.pow(1 + i, r.months);
      const rows = [];
      rows.push([
        '目标缺口',
        '本金按等效月利率滚存后的终值，与目标本息之间的差。',
        `P(1+i)^m = ${yuan(r.principal)} × ${fixed(growth, 8)} = ${yuan(r.principal * growth)}\n缺口 = ${yuan(inv.target)} − ${yuan(r.principal * growth)} = ${yuan(inv.needed)}`,
      ]);
      if (inv.needed <= 0) {
        rows.push([
          '无需追加',
          '仅靠已有本金复利，到期已经达到或超过目标。',
          `已有本金的终值 ${yuan(r.principal * growth)} ≥ 目标 ${yuan(inv.target)}`,
        ]);
      } else {
        rows.push([
          '反推每月追加',
          '把目标缺口摊成期末追加的年金，再反解每月追加 C。',
          i > 0
            ? `C = 缺口 × i ÷ [(1+i)^m − 1]\n  = ${yuan(inv.needed)} × ${fmt(i, 8)} ÷ ${fixed(growth - 1, 8)}\n  = ${yuan(inv.requiredMonthly)}`
            : `C = 缺口 ÷ m = ${yuan(inv.needed)} ÷ ${r.months} = ${yuan(inv.requiredMonthly)}`,
        ]);
        rows.push([
          '验证终值',
          '已有本金终值，加上每月追加年金的终值，应回到目标本息。',
          i > 0
            ? `P(1+i)^m + C[(1+i)^m − 1]/i\n= ${yuan(r.principal * growth)} + ${yuan(inv.requiredMonthly)} × ${fixed((growth - 1) / i, 8)}\n= ${yuan(r.futureValue)}`
            : `P + C × m = ${yuan(r.principal)} + ${yuan(inv.requiredMonthly)} × ${r.months}\n= ${yuan(r.futureValue)}`,
        ]);
      }
      rows.push([
        '有效年利率',
        '把复利频率折算成一年真实增长比例，方便横向比较。',
        `EAR = (1 + r/n)^n − 1 = (1 + ${fmt(r.annualRate / 100 / r.freq, 8)})^${r.freq} − 1\n    = ${fixed(r.effectiveAnnualRate * 100, 6)}%`,
      ]);
      refs.dpSteps.replaceChildren(...rows.map(stepRow));

      refs.dpDefs.replaceChildren(
        defList([
          ['目标本息', yuan(inv.target)],
          ['已有本金', yuan(r.principal)],
          ['年利率', `${fmt(r.annualRate, 4)}%`],
          ['存期', `${fmt(r.years, 6)} 年（${r.months} 个月）`],
          ['复利频率', freqName],
          ['每月需存', yuan(inv.requiredMonthly)],
          ['需存总额', yuan(r.totalContrib)],
        ]),
      );
    } else {
      const monthlyNote = r.monthly > 0 ? ` · 每月追加 ${yuan(r.monthly)}` : '';
      advHero(
        refs.dpHero,
        '存款 · 到期本息',
        yuanShort(r.futureValue),
        `${fmt(r.years, 6)} 年 · ${freqName}复利${monthlyNote}`,
      );

      advMetrics(refs.dpMetrics, [
        ['利息', yuanShort(r.totalInterest)],
        ['有效年利率', `${fixed(r.effectiveAnnualRate * 100, 4)}%`],
        ['本息 / 投入', `${fixed(r.growth, 3)}×`],
      ]);

      const rows = [];
      rows.push([
        '复利期利率',
        `年利率 ÷ 每年复利次数，得到每一期的利率。`,
        `r/n = ${fmt(r.annualRate, 4)}% ÷ ${r.freq} = ${fmt((r.annualRate / 100 / r.freq) * 100, 6)}%`,
      ]);
      rows.push([
        '等效月利率',
        `(1 + r/n)^(n/12) − 1，把任意复利频率折算成逐月滚存。`,
        `i_m = (1 + ${fmt(r.annualRate / 100 / r.freq, 8)})^(${r.freq}/12) − 1\n    = ${fmt(i * 100, 8)}%`,
      ]);
      if (r.monthly > 0) {
        rows.push([
          '逐月滚存',
          '每月先结息，再追加 C；追加的钱从下个月开始生息。',
          `B_{k+1} = B_k(1 + ${fmt(i, 8)}) + ${yuan(r.monthly)}\n共 ${r.months} 期，追加总额 ${yuan(r.totalContrib)}`,
        ]);
      } else {
        rows.push([
          '复利终值',
          '没有追加时，直接套用复利公式。',
          `A = P(1 + r/n)^(n·t)\n  = ${yuan(r.principal)} × (1 + ${fmt(r.annualRate / 100 / r.freq, 8)})^${r.freq * r.years}\n  = ${yuan(r.futureValue)}`,
        ]);
      }
      rows.push([
        '有效年利率',
        '把复利频率折算成一年真实增长比例，方便横向比较。',
        `EAR = (1 + r/n)^n − 1 = (1 + ${fmt(r.annualRate / 100 / r.freq, 8)})^${r.freq} − 1\n    = ${fixed(r.effectiveAnnualRate * 100, 6)}%`,
      ]);
      rows.push([
        '利息合计',
        '到期本息减去本金与追加投入。',
        `利息 = ${yuan(r.futureValue)} − ${yuan(r.principal)} − ${yuan(r.totalContrib)}\n     = ${yuan(r.totalInterest)}`,
      ]);
      refs.dpSteps.replaceChildren(...rows.map(stepRow));

      refs.dpDefs.replaceChildren(
        defList([
          ['本金', yuan(r.principal)],
          ['年利率', `${fmt(r.annualRate, 4)}%`],
          ['存期', `${fmt(r.years, 6)} 年（${r.months} 个月）`],
          ['复利频率', freqName],
          ['每月追加', yuan(r.monthly)],
          ['追加总额', yuan(r.totalContrib)],
        ]),
      );
    }

    if (!r.schedule.length) {
      refs.dpTable.replaceChildren();
      return;
    }
    const maxRows = 10;
    const step = Math.max(1, Math.ceil(r.schedule.length / maxRows));
    const rowsShown = r.schedule.filter(
      (row, idx) => idx === 0 || idx === r.schedule.length - 1 || (idx + 1) % step === 0,
    );
    refs.dpTable.replaceChildren(
      h(
        'table',
        { class: 'loan-table' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            ...['年份', '年末余额', '当年利息', '当年追加'].map((t) => h('th', { text: t })),
          ),
        ),
        h(
          'tbody',
          {},
          ...rowsShown.map((row) =>
            h(
              'tr',
              {},
              h('td', { text: `第 ${row.year} 年` }),
              h('td', { text: fixed(row.balance, 2) }),
              h('td', { text: fixed(row.interest, 2) }),
              h('td', { text: fixed(row.contributions, 2) }),
            ),
          ),
        ),
      ),
    );
  }

  function drawAdvanced() {
    for (const btn of advSeg.querySelectorAll('.seg-btn')) {
      const on = btn.dataset.id === state.adv;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    prepayPanel.hidden = state.adv !== 'prepay';
    comboPanel.hidden = state.adv !== 'combo';
    depositPanel.hidden = state.adv !== 'deposit';

    if (state.adv === 'prepay') drawPrepay();
    else if (state.adv === 'combo') drawCombo();
    else drawDeposit();
  }

  function drawAll() {
    syncVisibility();
    syncModeSeg();
    syncMethodSeg();
    const result = current();
    drawHero(result);
    drawMetrics(result);
    drawMethodCompare(result);
    drawRateSensitivity(result);
    drawChart(result);
    drawTable();
    drawSteps(result);
    drawAdvanced();
  }

  function buildShareText() {
    const result = current();
    const s = result.summary;
    const head = result.reverse
      ? `可贷额度 ${yuanShort(s.principal)}（每月 ${yuan(s.monthlyGiven)} · ${s.months} 期）`
      : `月供 ${yuan(s.method === 'equalPrincipal' ? s.firstPayment : s.monthlyPayment)}（${methodName(state.method)}）`;
    return [
      head,
      `贷款 ${yuan(s.principal)} · 年利率 ${fmt(state.rate, 4)}% · ${s.months} 期`,
      `总还款 ${yuan(s.totalPayment)} · 总利息 ${yuan(s.totalInterest)}`,
      `利息占比 ${fixed((s.totalInterest / Math.max(1, s.totalPayment)) * 100, 2)}%`,
      `计算依据：月利率 i = 年利率 ÷ 12，期数 n = 年 × 12`,
    ].join('\n');
  }

  drawScheduleSeg();
  drawAll();

  return () => {
    saveState();
  };
}
