/* ============================================================
 * views/invest.js — 投资账本 / 定投 / 再平衡
 * ------------------------------------------------------------
 * 行情不联网：现价由用户手动更新，交易从本机录入或 CSV 导入。
 * ============================================================ */

import { h, s, store, haptic, toast, fixed } from '../util.js';
import { parseNumeric } from '../expr.js';
import { pageHead, card, notice } from '../ui/kit.js';
import {
  MARKETS,
  TX_TYPES,
  TYPE_LABELS,
  MARKET_LABELS,
  addTransaction,
  createEmptyLedger,
  dcaProjection,
  mergeTransactions,
  normalizeLedger,
  parseLedgerCsv,
  portfolioSummary,
  rebalancePlan,
  removeTransaction,
  setPrice,
  todayISO,
  transactionsToCsv,
  validateLedger,
} from '../data/invest.js';

const LEDGER_KEY = 'invest.ledger';
const TAB_KEY = 'invest.tab';
const DCA_KEY = 'invest.dca';
const REBALANCE_KEY = 'invest.rebalance';

const TABS = [
  { id: 'ledger', label: '持仓' },
  { id: 'dca', label: '定投' },
  { id: 'rebalance', label: '再平衡' },
];

const DCA_DEFAULTS = { monthly: 1000, years: 10, annualRate: 8, feeRate: 0, initial: 0 };

const money = (n) => `¥${fixed(n, 2)}`;
const signedMoney = (n) => `${n >= 0 ? '+' : '-'}¥${fixed(Math.abs(n), 2)}`;
const signedPct = (n) => `${n >= 0 ? '+' : ''}${fixed(n, 2)}%`;
const tone = (n) => (n > 0 ? 'iv-up' : n < 0 ? 'iv-down' : '');

function readLedger() {
  return normalizeLedger(store.get(LEDGER_KEY, createEmptyLedger()));
}

function readDca() {
  const saved = store.get(DCA_KEY, {});
  const s = saved && typeof saved === 'object' ? saved : {};
  const num = (v, fallback, min, max) => {
    const n = parseNumeric(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    monthly: num(s.monthly, DCA_DEFAULTS.monthly, 0, 1e7),
    years: num(s.years, DCA_DEFAULTS.years, 1 / 12, 50),
    annualRate: num(s.annualRate, DCA_DEFAULTS.annualRate, -99, 1000),
    feeRate: num(s.feeRate, DCA_DEFAULTS.feeRate, 0, 10),
    initial: num(s.initial, DCA_DEFAULTS.initial, 0, 1e9),
  };
}

function readThreshold() {
  const saved = store.get(REBALANCE_KEY, {});
  const n = parseNumeric(saved?.threshold);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 5;
}

function stat(label, value, cls = '') {
  return h(
    'div',
    { class: 'metric iv-stat' },
    h('div', { class: 'metric-k', text: label }),
    h('div', { class: `metric-v ${cls}`.trim(), text: value }),
  );
}

function tag(text, cls = '') {
  return h('span', { class: `iv-tag ${cls}`.trim(), text });
}

function field(label, control, hint = '') {
  return h(
    'label',
    { class: 'iv-field' },
    h('span', { class: 'iv-field-k', text: label }),
    h('span', { class: 'field' }, control),
    hint ? h('span', { class: 'iv-field-hint', text: hint }) : null,
  );
}

function input(value, props = {}) {
  return h('input', {
    class: 'iv-input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    spellcheck: 'false',
    value: value == null ? '' : String(value),
    ...props,
  });
}

function select(options, value, props = {}) {
  const el = h('select', { class: 'iv-select', ...props });
  for (const opt of options) {
    const o = h('option', { value: opt.id, text: opt.label });
    if (opt.id === value) o.selected = true;
    el.append(o);
  }
  return el;
}

function pctInput(value, onCommit, label) {
  const el = input(value, { inputmode: 'decimal', 'aria-label': label });
  el.addEventListener('change', () => {
    const n = parseNumeric(el.value);
    if (!Number.isFinite(n)) {
      toast('请输入有效的百分比', 2200);
      el.value = String(value);
      return;
    }
    onCommit(Math.min(100, Math.max(0, n)));
  });
  return el;
}

/* ---------------- 组合概览 ---------------- */

const ALLOC_COLORS = ['#4ee0ff', '#8f7bff', '#ff6ec7', '#a8ff7a', '#ffc46b', '#7ce9ff', '#b4a6ff', '#ff9dd8'];

function allocationBlock(positions) {
  if (!positions.length) return null;
  const bar = h(
    'div',
    { class: 'iv-alloc', role: 'img', 'aria-label': '持仓占比' },
    ...positions.map((p, i) =>
      h('span', {
        class: 'iv-alloc-seg',
        style: { width: `${Math.max(0, p.weight)}%`, background: ALLOC_COLORS[i % ALLOC_COLORS.length] },
        title: `${p.name} ${fixed(p.weight, 1)}%`,
      }),
    ),
  );
  const legend = h(
    'div',
    { class: 'iv-legend' },
    ...positions.map((p, i) =>
      h(
        'span',
        { class: 'iv-legend-item' },
        h('i', { style: { background: ALLOC_COLORS[i % ALLOC_COLORS.length] } }),
        h('span', { text: p.name }),
        h('b', { text: `${fixed(p.weight, 1)}%` }),
      ),
    ),
  );
  return h('div', { class: 'iv-alloc-wrap' }, bar, legend);
}

function summaryCard(sum) {
  const xirr = sum.xirr == null ? '—' : signedPct(sum.xirr);
  return card(
    { title: '组合概览', note: `${sum.positions.length} 只 · ${sum.txCount} 笔`, glow: true, delay: 0 },
    h(
      'div',
      { class: 'iv-stats' },
      stat('总市值', money(sum.totalMarketValue)),
      stat('总成本', money(sum.totalCost)),
      stat('总盈亏', signedMoney(sum.totalPnl), tone(sum.totalPnl)),
      stat('XIRR', xirr, sum.xirr == null ? '' : tone(sum.xirr)),
    ),
    h(
      'div',
      { class: 'iv-summary-line' },
      h('span', { text: `未实现 ${signedMoney(sum.unrealized)}` }),
      h('span', { text: `已实现 ${signedMoney(sum.realized)}` }),
      h('span', { text: `分红 ${money(sum.dividends)}` }),
    ),
    allocationBlock(sum.positions),
    h(
      'p',
      { class: 'small' },
      '总盈亏 = 未实现盈亏 + 已实现盈亏 + 分红。XIRR 按每笔现金流与实际日期计算，年化口径；结果只反映已录入的交易与手动现价。',
    ),
  );
}

/* ---------------- 持仓 ---------------- */

function positionCard(p, onPrice) {
  const price = input(fixed(p.price, 4).replace(/,/g, ''), {
    inputmode: 'decimal',
    'aria-label': `${p.name} 现价`,
  });
  price.addEventListener('change', () => {
    const n = parseNumeric(price.value);
    if (!Number.isFinite(n) || n <= 0) {
      toast('现价必须大于 0', 2200);
      price.value = fixed(p.price, 4).replace(/,/g, '');
      return;
    }
    onPrice(p.code, n);
  });

  return h(
    'article',
    { class: 'iv-pos' },
    h(
      'div',
      { class: 'iv-pos-hd' },
      h(
        'div',
        { class: 'iv-pos-id' },
        h('span', { class: 'iv-pos-code', text: p.code }),
        h('span', { class: 'iv-pos-name', text: p.name }),
        tag(MARKET_LABELS[p.market] || p.market, `iv-tag-${p.market}`),
      ),
      h(
        'div',
        { class: 'iv-pos-val' },
        h('strong', { text: money(p.marketValue) }),
        h('span', { class: `iv-sub ${tone(p.unrealized)}`.trim(), text: `${signedMoney(p.unrealized)} · ${signedPct(p.unrealizedPct)}` }),
      ),
    ),
    h(
      'div',
      { class: 'iv-pos-grid' },
      h('div', {}, h('span', { class: 'iv-k', text: '份额' }), h('b', { text: fixed(p.shares, 2) })),
      h('div', {}, h('span', { class: 'iv-k', text: '成本价' }), h('b', { text: fixed(p.avgCost, 4) })),
      h('div', {}, h('span', { class: 'iv-k', text: '现价' }), h('b', { text: fixed(p.price, 4) })),
      h('div', {}, h('span', { class: 'iv-k', text: '占比' }), h('b', { text: `${fixed(p.weight, 1)}%` })),
    ),
    h(
      'div',
      { class: 'iv-price-row' },
      h('span', { class: 'iv-k', text: '手动现价' }),
      h('span', { class: 'field iv-price-field' }, price),
      h('span', { class: 'iv-price-hint', text: p.priceDate ? `更新于 ${p.priceDate}` : '默认取最近成交价' }),
    ),
  );
}

function positionsCard(sum, onPrice) {
  return card(
    { title: '持仓', note: sum.positions.length ? `${sum.positions.length} 只` : '还没有持仓', delay: 0 },
    sum.positions.length
      ? h('div', { class: 'iv-pos-list' }, ...sum.positions.map((p) => positionCard(p, onPrice)))
      : h('p', { class: 'small', text: '先在下方记一笔买入，或从 CSV 导入交易。现价与净值需要手动更新，不会联网抓取。' }),
  );
}

/* ---------------- 记一笔 ---------------- */

function addForm(ledger, commit) {
  const date = input(todayISO(), { inputmode: 'text', 'aria-label': '交易日期' });
  const type = select(TX_TYPES, 'buy', { 'aria-label': '交易类型' });
  const market = select(MARKETS, 'fund', { 'aria-label': '品种' });
  const code = input('', { inputmode: 'text', placeholder: '如 000001', 'aria-label': '代码' });
  const name = input('', { inputmode: 'text', placeholder: '如 沪深300', 'aria-label': '名称' });
  const shares = input('', { placeholder: '100', 'aria-label': '份额' });
  const price = input('', { placeholder: '1.2345', 'aria-label': '成交价' });
  const fee = input('0', { placeholder: '0', 'aria-label': '手续费' });
  const amount = input('', { placeholder: '30', 'aria-label': '分红金额' });
  const note = input('', { placeholder: '可选', 'aria-label': '备注' });

  const sharesField = field('份额', shares);
  const priceField = field('成交价 / 净值', price);
  const feeField = field('手续费', fee, '买入计入成本，卖出从收入扣除');
  const amountField = field('分红金额', amount, '现金分红，不改变持仓成本');

  const sync = () => {
    const dividend = type.value === 'dividend';
    sharesField.hidden = dividend;
    priceField.hidden = dividend;
    feeField.hidden = dividend;
    amountField.hidden = !dividend;
  };
  type.addEventListener('change', sync);
  sync();

  const err = h('p', { class: 'small iv-form-err', 'aria-live': 'polite' });

  const submit = () => {
    err.textContent = '';
    const tx = {
      date: date.value.trim(),
      type: type.value,
      market: market.value,
      code: code.value.trim(),
      name: name.value.trim(),
      shares: parseNumeric(shares.value),
      price: parseNumeric(price.value),
      fee: parseNumeric(fee.value),
      amount: parseNumeric(amount.value),
      note: note.value.trim(),
    };
    for (const key of ['shares', 'price', 'fee', 'amount']) {
      if (!Number.isFinite(tx[key])) tx[key] = key === 'fee' ? 0 : 0;
    }
    if (tx.type === 'dividend') {
      if (!Number.isFinite(parseNumeric(amount.value)) || parseNumeric(amount.value) <= 0) {
        err.textContent = '分红金额必须大于 0';
        return;
      }
    } else {
      if (!Number.isFinite(parseNumeric(shares.value)) || parseNumeric(shares.value) <= 0) {
        err.textContent = '份额必须大于 0';
        return;
      }
      if (!Number.isFinite(parseNumeric(price.value)) || parseNumeric(price.value) <= 0) {
        err.textContent = '成交价必须大于 0';
        return;
      }
    }
    const result = addTransaction(ledger, tx);
    if (!result.ok) {
      err.textContent = result.error;
      return;
    }
    haptic(8);
    toast(`已记录${TYPE_LABELS[tx.type]} ${tx.code}`, 1800);
    commit(result.ledger);
  };

  return card(
    { title: '记一笔', note: '只保存在本机', delay: 0 },
    h(
      'div',
      { class: 'iv-form' },
      field('日期', date),
      field('类型', type),
      field('品种', market),
      field('代码', code),
      field('名称', name),
      sharesField,
      priceField,
      feeField,
      amountField,
      field('备注', note),
    ),
    err,
    h('button', { class: 'btn primary iv-submit', type: 'button', text: '保存这笔交易', onclick: submit }),
  );
}

/* ---------------- 交易明细 ---------------- */

function txLine(tx, onDelete) {
  const detail =
    tx.type === 'dividend'
      ? `分红 ${money(tx.amount)}`
      : `${fixed(tx.shares, 2)} 份 @ ${fixed(tx.price, 4)}${tx.fee > 0 ? ` · 费用 ${money(tx.fee)}` : ''}`;
  return h(
    'div',
    { class: 'iv-tx' },
    h(
      'div',
      { class: 'iv-tx-main' },
      h(
        'div',
        { class: 'iv-tx-hd' },
        tag(TYPE_LABELS[tx.type] || tx.type, `iv-tag-${tx.type}`),
        h('span', { class: 'iv-tx-code', text: `${tx.code} ${tx.name}` }),
        h('span', { class: 'iv-tx-date', text: tx.date }),
      ),
      h('div', { class: 'iv-tx-detail', text: detail }),
      tx.note ? h('div', { class: 'iv-tx-note', text: tx.note }) : null,
    ),
    h('button', {
      class: 'iv-del',
      type: 'button',
      'aria-label': `删除 ${tx.code} ${tx.date}`,
      text: '删除',
      onclick: () => onDelete(tx.id),
    }),
  );
}

function txCard(ledger, commit) {
  const list = [...ledger.transactions].reverse();
  const deleteTx = (id) => {
    const next = removeTransaction(ledger, id);
    const check = validateLedger(next);
    if (!check.ok) {
      toast(check.error, 3600);
      return;
    }
    haptic(6);
    commit(next);
  };
  return card(
    { title: '交易明细', note: `${ledger.transactions.length} 笔`, delay: 0 },
    list.length
      ? h(
          'div',
          { class: 'iv-tx-list' },
          ...list.slice(0, 12).map((tx) => txLine(tx, deleteTx)),
          list.length > 12 ? h('p', { class: 'small', text: `仅显示最近 12 笔，共 ${list.length} 笔。导出 CSV 可查看全部。` }) : null,
        )
      : h('p', { class: 'small', text: '还没有交易。记一笔后，这里会显示买入、卖出与分红记录。' }),
  );
}

/* ---------------- CSV 与清空 ---------------- */

function downloadText(text, filename, mime = 'text/csv;charset=utf-8') {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

function dataCard(ledger, commit) {
  const file = h('input', {
    type: 'file',
    accept: '.csv,text/csv,text/plain',
    style: { display: 'none' },
  });

  const onFile = async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      if (f.size > 256 * 1024) {
        toast('CSV 过大，上限 256 KB', 3000);
        return;
      }
      const parsed = parseLedgerCsv(await f.text());
      if (!parsed.ok) {
        toast(parsed.error, 4200);
        return;
      }
      const merged = mergeTransactions(ledger, parsed.transactions);
      const check = validateLedger(merged);
      if (!check.ok) {
        toast(check.error, 4200);
        return;
      }
      haptic(8);
      toast(`已导入 ${parsed.transactions.length} 笔交易`, 2600);
      commit(merged);
    } catch (e) {
      toast(`读取失败：${e?.message || e}`, 3600);
    } finally {
      file.value = '';
    }
  };
  file.addEventListener('change', onFile);

  const template = () => {
    const sample = [
      'date,type,market,code,name,shares,price,fee,amount,note',
      `${todayISO()},buy,fund,000001,示例基金,1000,1.2345,1.23,0,首次买入`,
      `${todayISO()},dividend,fund,000001,示例基金,0,0,0,30,现金分红`,
    ].join('\n');
    if (downloadText(`\uFEFF${sample}`, 'mybench-invest-template.csv')) {
      toast('模板已生成，填好后从「导入 CSV」选回', 3000);
    } else {
      toast('当前浏览器不支持下载', 2600);
    }
  };

  const exportCsv = () => {
    if (!ledger.transactions.length) {
      toast('还没有可导出的交易', 2200);
      return;
    }
    const csv = transactionsToCsv(ledger.transactions);
    if (downloadText(`\uFEFF${csv}`, `mybench-invest-${todayISO()}.csv`)) {
      toast('已导出交易 CSV', 2200);
    } else {
      toast('当前浏览器不支持下载', 2600);
    }
  };

  let armed = false;
  let timer = 0;
  const clearBtn = h('button', { class: 'btn sm ghost', type: 'button', text: '清空账本' });
  clearBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      clearBtn.textContent = '再次点击确认清空';
      clearBtn.classList.add('iv-danger-armed');
      clearTimeout(timer);
      timer = setTimeout(() => {
        armed = false;
        clearBtn.textContent = '清空账本';
        clearBtn.classList.remove('iv-danger-armed');
      }, 4000);
      return;
    }
    clearTimeout(timer);
    haptic(10);
    commit(createEmptyLedger());
    toast('账本已清空', 2200);
  });

  return card(
    { title: '数据', note: 'CSV · 本机', delay: 0 },
    h(
      'div',
      { class: 'btn-row iv-data-actions' },
      h('button', { class: 'btn sm', type: 'button', text: '导入 CSV', onclick: () => file.click() }),
      h('button', { class: 'btn sm ghost', type: 'button', text: '导出 CSV', onclick: exportCsv }),
      h('button', { class: 'btn sm ghost', type: 'button', text: '下载模板', onclick: template }),
      clearBtn,
      file,
    ),
    h(
      'p',
      { class: 'small' },
      'CSV 表头：date,type,market,code,name,shares,price,fee,amount,note；也接受日期、类型、代码等中文表头。导入按字段去重，不覆盖原有交易。现价与目标仓位只保存在本机。',
    ),
  );
}

/* ---------------- 定投 ---------------- */

function dcaChart(rows) {
  if (!rows || rows.length < 2) return null;
  const width = 320;
  const height = 122;
  const pad = 6;
  const max = Math.max(...rows.map((r) => r.balance), ...rows.map((r) => r.contributed), 1);
  const x = (i) => pad + (i / (rows.length - 1)) * (width - pad * 2);
  const y = (v) => height - pad - (v / max) * (height - pad * 2);
  const line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(r.balance).toFixed(2)}`).join(' ');
  const base = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(r.contributed).toFixed(2)}`).join(' ');
  const area = `${line} L${x(rows.length - 1).toFixed(2)} ${height - pad} L${x(0).toFixed(2)} ${height - pad} Z`;

  return s(
    'svg',
    { class: 'iv-chart', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': '定投余额增长曲线' },
    s(
      'defs',
      {},
      s(
        'linearGradient',
        { id: 'ivArea', x1: '0', y1: '0', x2: '0', y2: '1' },
        s('stop', { offset: '0', 'stop-color': '#4ee0ff', 'stop-opacity': '0.34' }),
        s('stop', { offset: '1', 'stop-color': '#8f7bff', 'stop-opacity': '0' }),
      ),
    ),
    s('path', { d: area, fill: 'url(#ivArea)' }),
    s('path', { d: base, fill: 'none', stroke: 'rgba(255,255,255,.28)', 'stroke-width': '1.3', 'stroke-dasharray': '4 4' }),
    s('path', { d: line, fill: 'none', stroke: '#7ce9ff', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    s('circle', { cx: x(rows.length - 1), cy: y(rows[rows.length - 1].balance), r: '3', fill: '#ff6ec7' }),
  );
}

function renderDca(redraw) {
  const state = readDca();
  const result = dcaProjection(state);

  const update = (key, min, max, fallback) => (e) => {
    const n = parseNumeric(e.target.value);
    if (!Number.isFinite(n)) {
      toast('请输入有效数值', 2000);
      redraw();
      return;
    }
    state[key] = Math.min(max, Math.max(min, n));
    store.set(DCA_KEY, state);
    haptic(3);
    redraw();
  };

  const monthly = input(state.monthly);
  const years = input(state.years);
  const annualRate = input(state.annualRate);
  const feeRate = input(state.feeRate);
  const initial = input(state.initial);
  monthly.addEventListener('change', update('monthly', 0, 1e7));
  years.addEventListener('change', update('years', 1 / 12, 50));
  annualRate.addEventListener('change', update('annualRate', -99, 1000));
  feeRate.addEventListener('change', update('feeRate', 0, 10));
  initial.addEventListener('change', update('initial', 0, 1e9));

  return [
    card(
      { title: '定投参数', note: '月末投入 · 复利', delay: 0 },
      h(
        'div',
        { class: 'iv-form' },
        field('每月投入', monthly, '元'),
        field('年限', years, '年'),
        field('预期年化', annualRate, '%'),
        field('申购费率', feeRate, '% / 每期'),
        field('初始本金', initial, '元，一次性投入'),
      ),
    ),
    card(
      { title: '预期结果', note: `${result.months} 个月`, glow: true, delay: 0 },
      h(
        'div',
        { class: 'iv-stats' },
        stat('总投入', money(result.contributed)),
        stat('预期市值', money(result.balance)),
        stat('预期收益', signedMoney(result.gain), tone(result.gain)),
        stat('收益倍数', `${fixed(result.multiple, 2)}×`),
      ),
      dcaChart(result.rows),
      h(
        'div',
        { class: 'iv-legend iv-chart-legend' },
        h('span', { class: 'iv-legend-item' }, h('i', { style: { background: '#7ce9ff' } }), h('span', { text: '预期余额' })),
        h('span', { class: 'iv-legend-item' }, h('i', { class: 'dash' }), h('span', { text: '累计投入' })),
      ),
      h('p', { class: 'small', text: `每期投入先扣 ${fixed(state.feeRate, 2)}% 申购费，再按年化 ${fixed(state.annualRate, 2)}% 折算的月利率增长；手续费合计 ${money(result.paidFees)}。` }),
    ),
    card(
      { title: '逐年推演', note: `${result.rows.length} 个年度节点`, delay: 0 },
      h(
        'div',
        { class: 'iv-table-wrap' },
        h(
          'table',
          { class: 'iv-table' },
          h(
            'thead',
            {},
            h('tr', {}, h('th', { text: '年度' }), h('th', { text: '累计投入' }), h('th', { text: '预期余额' }), h('th', { text: '收益' })),
          ),
          h(
            'tbody',
            {},
            ...result.rows.map((r) =>
              h(
                'tr',
                {},
                h('td', { text: `第 ${fixed(r.year, 1)} 年` }),
                h('td', { text: money(r.contributed) }),
                h('td', { text: money(r.balance) }),
                h('td', { class: tone(r.gain), text: signedMoney(r.gain) }),
              ),
            ),
          ),
        ),
      ),
    ),
    card(
      { title: '算法依据', note: '可复算', delay: 0 },
      h(
        'p',
        { class: 'small' },
        '月末定投：每期先扣申购费，再按 (1 + 年化 / 12) 增长；初始本金在期初投入。结果不包含赎回费、税费与净值波动，只作为长期规划的数学参考，不构成收益承诺。',
      ),
    ),
  ];
}

/* ---------------- 再平衡 ---------------- */

function renderRebalance(ledger, commit, redraw, goTab) {
  const sum = portfolioSummary(ledger);
  const threshold = readThreshold();
  const plan = rebalancePlan(sum.positions, ledger.targets, threshold);

  const saveTarget = (code, pct) => {
    const next = { ...ledger, targets: { ...ledger.targets, [code]: pct } };
    commit(next, { keepTab: true });
  };

  const average = () => {
    if (!sum.positions.length) return;
    const pct = Math.round((100 / sum.positions.length) * 100) / 100;
    const targets = {};
    for (const p of sum.positions) targets[p.code] = pct;
    const fixedTotal = pct * sum.positions.length;
    if (sum.positions.length && Math.abs(fixedTotal - 100) > 0.01) {
      targets[sum.positions[0].code] = Math.round((100 - pct * (sum.positions.length - 1)) * 100) / 100;
    }
    haptic(5);
    commit({ ...ledger, targets }, { keepTab: true });
  };

  const clear = () => {
    haptic(5);
    commit({ ...ledger, targets: {} }, { keepTab: true });
  };

  if (!sum.positions.length) {
    return [
      card(
        { title: '再平衡', note: '需要先有持仓', delay: 0 },
        notice('再平衡按当前持仓的市值分配目标比例。先记录买入或导入 CSV，再回来设置目标仓位。'),
        h('button', { class: 'btn primary', type: 'button', text: '去记一笔', onclick: () => goTab('ledger') }),
      ),
    ];
  }

  const thresholdInput = input(threshold);
  thresholdInput.addEventListener('change', () => {
    const n = parseNumeric(thresholdInput.value);
    if (!Number.isFinite(n)) {
      toast('请输入有效阈值', 2200);
      redraw();
      return;
    }
    store.set(REBALANCE_KEY, { threshold: Math.min(100, Math.max(0, n)) });
    haptic(3);
    redraw();
  });

  const targetRows = sum.positions.map((p) =>
    h(
      'div',
      { class: 'iv-target' },
      h(
        'div',
        { class: 'iv-target-id' },
        h('b', { text: `${p.code} ${p.name}` }),
        h('span', { text: `当前 ${fixed(p.weight, 1)}% · ${money(p.marketValue)}` }),
      ),
      h(
        'span',
        { class: 'field iv-target-field' },
        pctInput(
          ledger.targets[p.code] ?? 0,
          (v) => saveTarget(p.code, v),
          `${p.name} 目标仓位`,
        ),
        h('span', { class: 'field-unit', text: '%' }),
      ),
    ),
  );

  const validPlan = plan.valid;
  return [
    card(
      { title: '目标仓位', note: `合计 ${fixed(plan.targetTotal, 2)}%`, delay: 0 },
      h(
        'div',
        { class: 'btn-row' },
        h('button', { class: 'btn sm ghost', type: 'button', text: '平均分配', onclick: average }),
        h('button', { class: 'btn sm ghost', type: 'button', text: '清空目标', onclick: clear }),
        h('span', { class: 'iv-inline-field' }, h('span', { class: 'iv-k', text: '偏离阈值' }), h('span', { class: 'field iv-threshold-field' }, thresholdInput), h('span', { class: 'field-unit', text: '%' })),
      ),
      h('div', { class: 'iv-target-list' }, ...targetRows),
      plan.targetTotal > 100.0001
        ? h('p', { class: 'small iv-warn', text: `目标合计 ${fixed(plan.targetTotal, 2)}% 超过 100%，请先调低目标，再生成建议。` })
        : plan.targetTotal < 99.999
          ? h('p', { class: 'small', text: `目标合计 ${fixed(plan.targetTotal, 2)}%，剩余 ${fixed(100 - plan.targetTotal, 2)}% 视为现金，不生成买入。` })
          : null,
      h(
        'p',
        { class: 'small' },
        '偏离阈值：当前占比与目标占比的绝对差小于阈值时，建议「持有」，避免频繁交易。目标为 0 的持仓会被建议全部卖出。',
      ),
    ),
    card(
      { title: '调仓建议', note: validPlan ? `换手 ${money(plan.turnover)}` : '目标无效', glow: true, delay: 0 },
      validPlan
        ? h(
            'div',
            { class: 'iv-rebal-list' },
            ...plan.rows.map((r) =>
              h(
                'div',
                { class: `iv-rebal-row ${r.action}` },
                h(
                  'div',
                  { class: 'iv-rebal-id' },
                  h('b', { text: `${r.code} ${r.name}` }),
                  h('span', { text: `${fixed(r.currentPct, 1)}% → ${fixed(r.targetPct, 1)}%` }),
                ),
                h(
                  'div',
                  { class: 'iv-rebal-act' },
                  tag(r.action === 'buy' ? '买入' : r.action === 'sell' ? '卖出' : '持有', `iv-tag-${r.action}`),
                  h('strong', { text: r.action === 'hold' ? '—' : money(r.amount) }),
                  h('span', { class: 'iv-k', text: `偏离 ${r.drift >= 0 ? '+' : ''}${fixed(r.drift, 2)}%` }),
                ),
              ),
            ),
          )
        : h('p', { class: 'small', text: '目标合计超过 100%，暂时无法给出建议。' }),
      validPlan
        ? h('div', { class: 'iv-summary-line' }, h('span', { text: `建议买入 ${money(plan.buyTotal)}` }), h('span', { text: `建议卖出 ${money(plan.sellTotal)}` }))
        : null,
      h(
        'p',
        { class: 'small' },
        '建议金额按当前总市值 × 目标比例计算，不含手续费、税费与最小交易单位。实际下单前请结合基金限购、股票手数与交易成本自行调整。',
      ),
    ),
  ];
}

/* ---------------- 外壳 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';
  const stored = String(store.get(TAB_KEY, 'ledger') || 'ledger');
  let active = TABS.some((t) => t.id === params.tab) ? params.tab : TABS.some((t) => t.id === stored) ? stored : 'ledger';
  let ledger = readLedger();

  const bar = h('div', { class: 'seg life-seg invest-seg', role: 'tablist', 'aria-label': '投资工具' });
  const host = h('div', { class: 'iv-host' });

  const drawBar = () => {
    bar.replaceChildren(
      ...TABS.map((t) =>
        h('button', {
          class: 'seg-btn' + (t.id === active ? ' active' : ''),
          type: 'button',
          role: 'tab',
          'aria-selected': String(t.id === active),
          text: t.label,
          onclick: () => {
            if (t.id === active) return;
            active = t.id;
            store.set(TAB_KEY, active);
            drawBar();
            drawBody();
            history.replaceState({ tab: 'invest' }, '', `#/invest?tab=${active}`);
            haptic(5);
          },
        }),
      ),
    );
  };

  const drawBody = () => {
    host.innerHTML = '';
    ledger = readLedger();
    const draw = () => {
      drawBar();
      drawBody();
    };
    if (active === 'dca') {
      host.append(...renderDca(draw).filter(Boolean));
    } else if (active === 'rebalance') {
      host.append(...renderRebalance(ledger, commit, draw, (tab) => switchTab(tab)).filter(Boolean));
    } else {
      const sum = portfolioSummary(ledger);
      host.append(
        ...(ledger.transactions.length
          ? [
              summaryCard(sum),
              positionsCard(sum, (code, price) => {
                haptic(4);
                commit(setPrice(ledger, code, price));
              }),
            ]
          : [
              card(
                { title: '开始记账', note: '0 个请求', delay: 0 },
                notice('投资账本不联网：你把买入、卖出、分红和现价记下来，应用负责算成本、盈亏、XIRR 与调仓建议。'),
                h(
                  'p',
                  { class: 'small' },
                  '第一步：在下方「记一笔」录入第一笔买入。第二步：在持仓卡片里手动更新现价。第三步：导出 CSV 做备份。',
                ),
              ),
            ]),
        addForm(ledger, commit),
        txCard(ledger, commit),
        dataCard(ledger, commit),
      );
    }
  };

  const commit = (next) => {
    ledger = normalizeLedger(next);
    store.set(LEDGER_KEY, ledger);
    drawBody();
  };

  const switchTab = (tab) => {
    if (!TABS.some((t) => t.id === tab)) return;
    active = tab;
    store.set(TAB_KEY, active);
    drawBar();
    drawBody();
    history.replaceState({ tab: 'invest' }, '', `#/invest?tab=${active}`);
  };

  store.set(TAB_KEY, active);
  drawBar();
  drawBody();

  root.append(
    pageHead({
      kicker: 'INVEST · 投资',
      title: '把持仓算<em>清楚</em>',
      desc: '基金与股票账本、定投复利、再平衡建议。行情不联网，现价与净值全部手动更新；交易与目标只保存在本机。',
    }),
    bar,
    host,
  );

  return () => {};
}
