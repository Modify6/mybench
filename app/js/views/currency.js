/* ============================================================
 * views/currency.js — 汇率换算与可解释推导
 * ============================================================ */

import { h, fmt, store, animateValue, clamp, haptic, toast } from '../util.js';
import { parseNumeric } from '../expr.js';
import { RATES, META, MAJORS, QUICK, SNAPSHOT, SAVED_GROUPS, rate, sanitizeSaved, MAX_SAVED } from '../data/currencies.js';
import {
  parseSnapshot,
  applySnapshot,
  resetSnapshot,
  listSnapshots,
  getSnapshot,
  compareSnapshots,
  compareMatrix,
  pairChange,
  snapshotSeries,
  activeSnapshotId,
  clearHistory,
  removeSnapshot,
  saveSnapshot,
  exportHistory,
  importHistory,
} from '../data/snapshot.js';
import { feeForward, feeReverse } from '../data/fees.js';
import { openSheet } from '../ui/sheet.js';
import { pageHead, card, notice, defList, metric, resultActions } from '../ui/kit.js';
import { icons } from '../icons.js';

const meta = (c) => META[c] || { name: c, symbol: c, flag: '🏳️', region: '—' };

/** 快照距今多少天（无法解析日期时返回 null） */
function snapshotAge(date) {
  const t = Date.parse(`${date}T00:00:00`);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

/** 当前快照里实际存在的展示货币（自制快照可能只覆盖部分） */
const majorsInUse = () => {
  const list = MAJORS.filter((c) => RATES[c]);
  return list.length >= 2 ? list : Object.keys(RATES).slice(0, 6);
};

const state = {
  amount: store.get('fx.amount', 1000),
  from: store.get('fx.from', 'CNY'),
  to: store.get('fx.to', 'USD'),
};
if (!RATES[state.from]) state.from = 'CNY';
if (!RATES[state.to]) state.to = 'USD';

const save = () => store.set('fx', { ...state });

/* ---- 保存的换算 ---- */
const persistSaved = (list) => store.set('fx.saved', list);
const savedKey = (item) => `${item.from}>${item.to}>${item.amount}>${item.label || ''}>${item.group || ''}`;
const SAVED_SORTS = [
  { key: 'recent', label: '最近' },
  { key: 'group', label: '分类' },
  { key: 'amount', label: '金额' },
];

function loadSaved() {
  const stored = store.get('fx.saved', null);
  if (stored != null) return sanitizeSaved(stored);
  // 兼容 1.22 的快捷货币对：迁移为金额 1 的保存换算
  const legacy = store.get('fx.quickPairs', null);
  if (!Array.isArray(legacy) || !legacy.length) return [];
  const migrated = sanitizeSaved(
    legacy.map((p) => ({ amount: 1, from: p?.from, to: p?.to, group: '常用' })),
  );
  if (migrated.length) persistSaved(migrated);
  return migrated;
}

/** 手续费：百分比 + 源货币固定费；支持正算汇出与反算到账 */
const fee = {
  pct: clamp(Number(store.get('fx.feePct', 0.5)) || 0, 0, 100),
  fixed: Math.max(0, Number(store.get('fx.feeFixed', 0)) || 0),
  mode: store.get('fx.feeMode', 'send') === 'recv' ? 'recv' : 'send',
  net: Math.max(0, Number(store.get('fx.feeNet', 1000)) || 0),
};

/* ---------------- 片段 ---------------- */

function pickerContent(code) {
  const m = meta(code);
  return [
    h('span', { class: 'flag', text: m.flag }),
    h(
      'span',
      { class: 'p-main' },
      h('span', { class: 'p-code', text: code }),
      h('span', { class: 'p-name', text: m.name }),
    ),
  ];
}

function buildSteps(amount, from, to) {
  const rf = RATES[from];
  const rt = RATES[to];
  const cross = rt / rf;
  const rows = [];

  if (from !== 'USD' && to !== 'USD') {
    rows.push(['锚定', '快照以美元为基准，读取源货币', `1 USD = ${fmt(rf, 7)} ${from}`]);
    rows.push(['锚定', '同一张表读取目标货币', `1 USD = ${fmt(rt, 7)} ${to}`]);
    rows.push(['消元', '两式相除，美元作为中间量被约去', `1 ${from} = ${fmt(rt, 7)} ÷ ${fmt(rf, 7)} = ${fmt(cross, 7)} ${to}`]);
  } else if (from === 'USD') {
    rows.push(['直读', '源货币即基准货币，无需交叉', `1 USD = ${fmt(rt, 7)} ${to}`]);
  } else {
    rows.push(['反读', '目标即基准货币，对基准汇率取倒数', `1 ${from} = 1 ÷ ${fmt(rf, 7)} = ${fmt(cross, 7)} USD`]);
  }
  rows.push(['代入', '金额乘以交叉汇率，得到最终结果', `${fmt(amount, 8)} × ${fmt(cross, 7)} = ${fmt(amount * cross, 8)} ${to}`]);

  return h(
    'div',
    { class: 'steps' },
    ...rows.map(([tag, text, eq]) =>
      h(
        'div',
        { class: 'step' },
        h(
          'div',
          {},
          h('div', { class: 'step-tag', text: tag }),
          h('div', { class: 'step-text', text }),
          h('code', { class: 'eq', text: eq }),
        ),
      ),
    ),
  );
}

function flowSvg(from, to) {
  const rf = RATES[from];
  const rt = RATES[to];
  const cross = rt / rf;
  const direct = from === 'USD' || to === 'USD';
  const label = `× ${fmt(cross, 5)}`;

  const node = (x, y, code, accent, sub) => `
    <g>
      <circle cx="${x}" cy="${y}" r="22" fill="rgba(255,255,255,.04)" stroke="${accent}" stroke-opacity=".55"/>
      <text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#eaf0ff" font-family="system-ui">${code}</text>
      ${sub ? `<text x="${x}" y="${y + 38}" text-anchor="middle" font-size="9.5" fill="#8a95ad" font-family="system-ui">${sub}</text>` : ''}
    </g>`;

  const midNode = `
    <g>
      <circle cx="160" cy="40" r="22" fill="rgba(143,123,255,.12)" stroke="rgba(143,123,255,.6)"/>
      <text x="160" y="44" text-anchor="middle" font-size="11" font-weight="600" fill="#d9d2ff" font-family="system-ui">USD</text>
      <text x="160" y="76" text-anchor="middle" font-size="9" fill="#5a6379" font-family="system-ui">基准锚</text>
    </g>`;

  return `
  <svg viewBox="0 0 320 126" width="100%" height="126" style="display:block;margin-top:4px" aria-hidden="true">
    <defs>
      <linearGradient id="fxa" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#4ee0ff"/><stop offset="1" stop-color="#8f7bff"/>
      </linearGradient>
      <linearGradient id="fxb" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8f7bff"/><stop offset="1" stop-color="#ff6ec7"/>
      </linearGradient>
      <marker id="arw" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
        <path d="M0 0 L10 5 L0 10 Z" fill="#9d8bff"/>
      </marker>
    </defs>
    ${
      direct
        ? `<path d="M74 56 L 244 56" stroke="url(#fxa)" stroke-width="1.7" fill="none" stroke-dasharray="4 4" marker-end="url(#arw)"/>
           <text x="159" y="44" text-anchor="middle" font-size="10" fill="#4ee0ff" font-family="ui-monospace,monospace">${label}</text>`
        : `<path d="M64 72 Q 100 44 136 42" stroke="url(#fxa)" stroke-width="1.7" fill="none" stroke-dasharray="4 4" marker-end="url(#arw)"/>
           <text x="92" y="42" text-anchor="middle" font-size="9.5" fill="#4ee0ff" font-family="ui-monospace,monospace">÷ ${fmt(rf, 5)}</text>
           <path d="M184 42 Q 220 44 256 72" stroke="url(#fxb)" stroke-width="1.7" fill="none" stroke-dasharray="4 4" marker-end="url(#arw)"/>
           <text x="228" y="42" text-anchor="middle" font-size="9.5" fill="#ff9dd8" font-family="ui-monospace,monospace">× ${fmt(rt, 5)}</text>
           ${midNode}`
    }
    ${node(direct ? 46 : 40, direct ? 56 : 80, from, '#4ee0ff', '源')}
    ${node(direct ? 272 : 280, direct ? 56 : 80, to, '#ff6ec7', '目标')}
  </svg>`;
}

function heat(v) {
  const t = clamp((Math.log10(v) + 2.6) / 5.2, 0, 1);
  return `background:hsla(${196 + t * 88}, 72%, ${11 + t * 27}%, ${0.45 + t * 0.45})`;
}

function matrixView() {
  const codes = majorsInUse().slice(0, 6);
  if (codes.length < 2) {
    return h('p', { class: 'small', text: '当前快照的有效货币不足两种，无法生成矩阵。' });
  }
  const head = `<tr><th></th>${codes.map((c) => `<th>${c}</th>`).join('')}</tr>`;
  const body = codes
    .map(
      (r) =>
        `<tr><th>${r}</th>${codes
          .map((c) => {
            if (r === c) return `<td class="diag">—</td>`;
            return `<td style="${heat(rate(r, c))}">${fmt(rate(r, c), 3)}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('');
  return h('div', { class: 'matrix-wrap' }, h('div', { html: `<table class="matrix">${head}${body}</table>` }));
}

function barsView(amount, from) {
  const items = majorsInUse().map((c) => ({ c, v: amount * rate(from, c) }));
  const logs = items.map((it) => Math.log10(Math.max(Math.abs(it.v), 1e-9)));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  const span = hi - lo || 1;

  return h(
    'div',
    { class: 'bars' },
    ...items.map((it, i) => {
      const w = 12 + 88 * ((logs[i] - lo) / span);
      return h(
        'div',
        { class: 'bar-row' },
        h('span', { class: 'bar-label' }, h('span', { text: meta(it.c).flag }), h('span', { text: it.c })),
        h('span', { class: 'bar-track' },
          h('span', { class: `bar-fill${i % 2 ? ' warm' : ''}`, style: { width: `${w}%`, '--d': i } }),
        ),
        h('span', { class: 'bar-value', text: fmt(it.v, 5) }),
      );
    }),
  );
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';

  // 全局搜索 / 深链接：?from=CNY&to=JPY
  if (params.from && RATES[params.from]) state.from = params.from;
  if (params.to && RATES[params.to]) state.to = params.to;
  if (params.from || params.to) {
    if (state.from === state.to) {
      state.to = ['USD', 'CNY', 'EUR'].find((c) => RATES[c] && c !== state.from) || state.to;
    }
    save();
  }

  // 自制快照可能不包含上次选中的货币
  let fromFixed = false;
  if (!RATES[state.from]) {
    state.from = RATES.CNY ? 'CNY' : Object.keys(RATES)[0] || 'USD';
    fromFixed = true;
  }
  if (!RATES[state.to]) {
    state.to =
      ['USD', 'CNY', 'EUR'].find((c) => RATES[c] && c !== state.from) ||
      Object.keys(RATES).find((c) => c !== state.from) ||
      'USD';
  } else if (fromFixed && state.to === state.from) {
    state.to = Object.keys(RATES).find((c) => c !== state.from) || state.to;
  }

  const refs = {};
  const fromMeta = meta(state.from);
  const toMeta = meta(state.to);

  refs.amount = h('input', {
    class: 'amount-input',
    type: 'text',
    inputmode: 'decimal',
    value: String(state.amount),
    'aria-label': '金额',
    autocomplete: 'off',
    spellcheck: 'false',
    title: '支持算式，例如 1000*1.05',
    oninput: (e) => {
      const v = parseNumeric(e.target.value);
      if (!Number.isFinite(v)) return; // 表达式尚未输完时保留上一次有效值
      state.amount = v;
      clearActiveSaved();
      update();
      save();
    },
    onblur: (e) => {
      const v = parseNumeric(e.target.value);
      if (!Number.isFinite(v)) {
        e.target.value = String(state.amount);
        return;
      }
      state.amount = v;
      e.target.value = String(Number(v.toPrecision(12)));
      update();
      save();
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') e.target.blur();
    },
    onfocus: (e) => e.target.select(),
  });

  refs.amountSuffix = h('span', { class: 'amount-suffix', text: state.from });

  refs.fromPicker = h('button', { class: 'picker', type: 'button', onclick: () => pick('from') }, ...pickerContent(state.from));
  refs.toPicker = h('button', { class: 'picker', type: 'button', onclick: () => pick('to') }, ...pickerContent(state.to));

  refs.result = h('div', { class: 'result-value', text: '0' });
  refs.rateLine = h('div', { class: 'result-meta' });

  refs.steps = h('div', {});
  refs.bars = h('div', {});
  refs.flow = null;

  /* ---- 手续费 / 点差 ---- */
  const feePctInput = h('input', {
    class: 'fi',
    type: 'number',
    min: '0',
    max: '100',
    step: '0.1',
    value: String(fee.pct),
    inputmode: 'decimal',
    'aria-label': '手续费率（百分比）',
    oninput: () => syncFee(),
    onblur: () => {
      feePctInput.value = String(fee.pct);
    },
  });

  const feeFixedInput = h('input', {
    class: 'fi',
    type: 'number',
    min: '0',
    step: '0.01',
    value: String(fee.fixed),
    inputmode: 'decimal',
    'aria-label': '固定手续费',
    oninput: () => syncFee(),
    onblur: () => {
      feeFixedInput.value = String(fee.fixed);
    },
  });

  const feeNetInput = h('input', {
    class: 'fi',
    type: 'number',
    min: '0',
    step: '0.01',
    value: String(fee.net),
    inputmode: 'decimal',
    'aria-label': '希望到账金额',
    oninput: () => {
      fee.net = Math.max(0, Number(feeNetInput.value) || 0);
      store.set('fx.feeNet', fee.net);
      syncFee();
    },
    onblur: () => {
      feeNetInput.value = String(fee.net);
    },
  });

  const feeSeg = h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': '手续费计算方向' },
    ...[
      ['send', '按汇出金额'],
      ['recv', '按到账金额'],
    ].map(([mode, label]) =>
      h('button', {
        class: 'seg-btn',
        type: 'button',
        dataset: { mode },
        'aria-pressed': String(fee.mode === mode),
        text: label,
        onclick: () => {
          if (fee.mode === mode) return;
          fee.mode = mode;
          store.set('fx.feeMode', mode);
          drawFeeMode();
          syncFee();
          haptic(5);
        },
      }),
    ),
  );

  const feeChips = h('div', { class: 'chips mt-12' });
  for (const v of [0, 0.5, 1, 2]) {
    feeChips.append(
      h('button', {
        class: 'chip',
        type: 'button',
        dataset: { v: String(v) },
        text: `${v}%`,
        onclick: () => {
          feePctInput.value = String(v);
          syncFee();
          haptic(5);
        },
      }),
    );
  }

  const feeOut = h('div', { class: 'metrics fee-metrics mt-12' });
  const feeLine = h('p', { class: 'small mt-8', style: { fontFamily: 'var(--mono)', fontSize: '10.5px', lineHeight: '1.7' } });
  refs.feeFixedUnit = h('span', { class: 'field-unit', text: state.from });
  refs.feeFixedSym = h('span', { class: 'sym', text: state.from });
  refs.feeNetUnit = h('span', { class: 'field-unit', text: state.to });
  refs.feeNetRow = h(
    'label',
    { class: 'form-row', hidden: fee.mode !== 'recv' },
    h('span', { class: 'form-label' }, '希望到账'),
    h('span', { class: 'field' }, feeNetInput, refs.feeNetUnit),
  );

  /* ---- 快照对比 ---- */
  const snaps = listSnapshots();
  const snapOrder = [...snaps].sort(
    (a, b) => String(a.date).localeCompare(String(b.date)) || a.savedAt - b.savedAt,
  );
  const snapIds = new Set(snapOrder.map((s) => s.id));
  let cmpA = store.get('fx.cmpA', '');
  let cmpB = store.get('fx.cmpB', '');
  if (!snapIds.has(cmpA)) cmpA = snapOrder[0]?.id || '';
  if (!snapIds.has(cmpB)) cmpB = snapOrder[snapOrder.length - 1]?.id || '';
  if (cmpA === cmpB && snapOrder.length > 1) {
    cmpB = snapOrder.find((s) => s.id !== cmpA)?.id || cmpB;
  }
  let cmpBase = String(store.get('fx.cmpBase', 'USD') || 'USD').toUpperCase();
  let cmpFocus = String(store.get('fx.cmpFocus', '') || '');
  let cmpSort = store.get('fx.cmpSort', 'move') === 'code' ? 'code' : 'move';
  let cmpIds = store.get('fx.cmpIds', []);
  if (!Array.isArray(cmpIds)) cmpIds = [];
  cmpIds = cmpIds.filter((id) => typeof id === 'string' && snapIds.has(id) && id !== cmpA);
  if (!cmpIds.length && snapOrder.length > 1) {
    cmpIds = snapOrder.filter((s) => s.id !== cmpA).slice(-4).map((s) => s.id);
  }
  store.set('fx.cmpIds', cmpIds);

  let savedList = loadSaved();
  let activeSaved = store.get('fx.savedActive', '');
  let savedSort = store.get('fx.savedSort', 'recent');
  let savedOpen = store.get('fx.savedOpen', false) === true;
  if (!SAVED_SORTS.some((s) => s.key === savedSort)) savedSort = 'recent';

  const chevronSvg =
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
    '<path d="M7 10l5 5 5-5" stroke="currentColor" stroke-width="1.8" ' +
    'fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const drawerSvg =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<rect x="3.4" y="4.6" width="17.2" height="14.8" rx="3" stroke="currentColor" ' +
    'stroke-width="1.6" fill="none"/><path d="M3.4 9.7h17.2" stroke="currentColor" ' +
    'stroke-width="1.5" stroke-linecap="round"/><path d="M7.2 14.1h5.4" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/></svg>';

  const savedHost = h('div', { class: 'fx-saved-grid' });
  const savedCount = h('span', { class: 'fx-saved-count' });
  const savedSummary = h('span', { class: 'fx-drawer-summary' });
  const savedSortLabel = h('span', { text: '最近' });
  const savedSortBtn = h(
    'button',
    {
      class: 'fx-drawer-sort',
      type: 'button',
      hidden: true,
      title: '排序方式',
      'aria-label': '排序方式',
      onclick: openSortSheet,
    },
    h('span', { class: 'fx-drawer-sort-icon', text: '↕' }),
    savedSortLabel,
  );
  const savedAllBtn = h('button', {
    class: 'fx-drawer-manage',
    type: 'button',
    hidden: true,
    text: '管理',
    onclick: openSavedManager,
  });
  const savedToggle = h(
    'button',
    {
      class: 'fx-drawer-toggle',
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': 'fx-saved-drawer',
      onclick: () => setSavedOpen(!savedOpen),
    },
    h('span', { class: 'fx-drawer-ic', html: drawerSvg }),
    h(
      'span',
      { class: 'fx-drawer-titles' },
      h(
        'span',
        { class: 'fx-drawer-title-row' },
        h('span', { class: 'fx-drawer-title', text: '快捷汇率' }),
        savedCount,
      ),
      savedSummary,
    ),
    h('span', { class: 'fx-drawer-chevron', html: chevronSvg }),
  );
  const savedBody = h(
    'div',
    { class: 'fx-drawer-body', id: 'fx-saved-drawer' },
    h(
      'div',
      { class: 'fx-drawer-inner' },
      h('div', { class: 'fx-drawer-tools' }, savedSortBtn, savedAllBtn),
      savedHost,
    ),
  );
  const savedDrawer = h(
    'div',
    { class: 'fx-drawer' },
    h(
      'div',
      { class: 'fx-drawer-hd' },
      savedToggle,
      h('button', {
        class: 'fx-saved-add-icon',
        type: 'button',
        title: '保存当前换算',
        'aria-label': '保存当前换算',
        text: '＋',
        onclick: openSavedEditor,
      }),
    ),
    savedBody,
  );

  const cmpBody = h('div', {});
  const matrixHost = h('div', {});
  const historyBox = h('div', {});
  refs.cmpPairHost = null;

  const swapBtn = h('button', {
    class: 'swap',
    type: 'button',
    'aria-label': '交换货币',
    html: `<svg viewBox="0 0 24 24" width="18" height="18">${icons.swap}</svg>`,
    onclick: () => {
      [state.from, state.to] = [state.to, state.from];
      haptic(10);
      clearActiveSaved();
      refreshPickers();
      update();
      save();
      drawSaved();
    },
  });

  const fileInput = h('input', {
    id: 'fx-file',
    type: 'file',
    accept: '.csv,.txt,.json,text/csv,text/plain,application/json',
    style: { display: 'none' },
    onchange: onFile,
  });

  const backupInput = h('input', {
    id: 'fx-backup-file',
    type: 'file',
    accept: '.json,application/json',
    style: { display: 'none' },
    onchange: onBackupFile,
  });

  async function onFile(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 256 * 1024) {
        toast('文件过大（上限 256 KB）', 3600);
        return;
      }
      const parsed = parseSnapshot(await file.text(), file.name);
      if (!parsed.ok) {
        toast(parsed.error, 4200);
        return;
      }
      const prevActive = activeSnapshotId();
      const applied = applySnapshot(parsed);
      if (!applied.ok) {
        toast(applied.error, 4200);
        return;
      }
      if (applied.snapshotId) {
        if (prevActive) store.set('fx.cmpA', prevActive);
        store.set('fx.cmpB', applied.snapshotId);
        const nextIds = [...cmpIds.filter((id) => id !== applied.snapshotId), applied.snapshotId].slice(-6);
        cmpIds = nextIds;
        store.set('fx.cmpIds', nextIds);
      }
      haptic(12);
      render(root);
      toast(`已载入 ${applied.count} 种货币 · ${applied.date}，可在下方对比`, 3600);
    } catch (err) {
      toast(`读取失败：${err?.message || err}`, 4000);
    } finally {
      input.value = '';
    }
  }

  function downloadTemplate() {
    const sample = [
      '# MyBench 离线汇率快照模板',
      `# date: ${new Date().toISOString().slice(0, 10)}`,
      '# 1 USD = 下列数值；USD,1 这一行必须保留',
      'USD,1',
      'CNY,7.2672',
      'EUR,0.9324',
      'JPY,160.88',
      'GBP,0.7908',
    ].join('\n');
    try {
      const url = URL.createObjectURL(new Blob([sample], { type: 'text/csv;charset=utf-8' }));
      const a = h('a', { href: url, download: 'mybench-rates-template.csv' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('模板已生成，填好后从「导入 CSV / JSON」选回', 3200);
    } catch {
      toast('当前浏览器不支持下载，可按下方格式手动创建', 3600);
    }
  }

  function onReset() {
    resetSnapshot();
    haptic(10);
    render(root);
    toast(`已恢复内置快照 · ${SNAPSHOT.date}`, 2400);
  }

  /** 应用内手动新建快照：以当前汇率为起点，只写入本机历史 */
  function openSnapshotEditor() {
    const overlay = h('div', { class: 'sheet-overlay' });
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const dateInput = h('input', {
      class: 'snap-edit-input',
      type: 'date',
      value: today,
      'aria-label': '快照日期',
    });
    const labelInput = h('input', {
      class: 'snap-edit-input',
      type: 'text',
      maxlength: '40',
      placeholder: '例如：十二月快照',
      'aria-label': '快照名称',
    });
    const inputs = {};
    const order = ['USD', ...QUICK.filter((c) => c !== 'USD' && RATES[c])];
    const rows = order.map((code) => {
      const input = h('input', {
        class: 'snap-edit-input',
        type: 'number',
        inputmode: 'decimal',
        step: 'any',
        min: '0',
        value: code === 'USD' ? '1' : String(RATES[code] ?? ''),
        'aria-label': `${code} 汇率`,
      });
      if (code === 'USD') {
        input.disabled = true;
      } else {
        inputs[code] = input;
      }
      return h(
        'label',
        { class: 'snap-edit-row' },
        h('span', { class: 'snap-edit-code' }, h('span', { text: meta(code).flag }), h('span', { text: code })),
        h('span', { class: 'snap-edit-name', text: code === 'USD' ? '锚定货币' : meta(code).name }),
        input,
      );
    });

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      overlay.classList.remove('open');
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      setTimeout(() => overlay.remove(), 300);
    };
    const submit = () => {
      const rates = { USD: 1 };
      for (const [code, input] of Object.entries(inputs)) {
        const raw = String(input.value).trim();
        if (!raw) continue;
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) {
          toast(`${code} 的汇率需要是大于 0 的数字`, 2800);
          input.focus();
          return;
        }
        rates[code] = n;
      }
      if (Object.keys(rates).length < 2) {
        toast('至少填写两种货币的汇率', 2600);
        return;
      }
      const label = labelInput.value.trim() || '手动快照';
      const res = saveSnapshot({ date: dateInput.value, label, rates });
      if (!res.ok) {
        toast(res.error, 3000);
        return;
      }
      close();
      if (res.duplicate) {
        toast('这份快照与历史中已有快照完全相同，未重复保存', 3000);
        return;
      }
      const next = [...cmpIds.filter((id) => id !== res.id), res.id].slice(-6);
      cmpIds = next;
      store.set('fx.cmpIds', next);
      haptic(8);
      render(root);
      toast(`已保存「${label}」· 可在下方矩阵中勾选对比`, 3200);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        submit();
      }
    };

    const panel = h(
      'div',
      { class: 'sheet snap-editor', role: 'dialog', 'aria-modal': 'true', 'aria-label': '手动新建汇率快照' },
      h('div', { class: 'sheet-grab' }),
      h(
        'div',
        { class: 'sheet-hd' },
        h(
          'div',
          {},
          h('h3', { class: 'sheet-title', text: '手动新建快照' }),
          h('p', { class: 'sheet-sub', text: '以 1 USD = ? 填写 · 只保存在本机' }),
        ),
        h('button', {
          class: 'sheet-x',
          type: 'button',
          'aria-label': '关闭',
          html: `<svg viewBox="0 0 24 24" width="16" height="16">${icons.close}</svg>`,
          onclick: close,
        }),
      ),
      h(
        'div',
        { class: 'snap-edit-scroll' },
        h(
          'div',
          { class: 'snap-edit-fields' },
          h('label', { class: 'snap-edit-field' }, h('span', { text: '快照日期' }), dateInput),
          h('label', { class: 'snap-edit-field' }, h('span', { text: '快照名称' }), labelInput),
        ),
        h('div', { class: 'snap-edit-grid' }, ...rows),
        h(
          'p',
          { class: 'small mt-8', id: 'snap-usd-hint' },
          'USD 始终为 1；清空某个货币的输入即可不保存它，至少保留两种货币。',
        ),
      ),
      h(
        'div',
        { class: 'snap-edit-actions' },
        h('button', { class: 'btn sm ghost', type: 'button', onclick: close }, '取消'),
        h('button', { class: 'btn sm', type: 'button', onclick: submit }, '保存到历史'),
      ),
    );

    overlay.append(panel);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    document.body.append(overlay);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => {
      overlay.classList.add('open');
      labelInput.focus({ preventScroll: true });
    });
  }

  function downloadBackup() {
    const payload = exportHistory();
    if (!payload.snapshots.length) {
      toast('还没有可备份的自制快照', 2400);
      return;
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    try {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
      );
      const a = h('a', { href: url, download: `mybench-fx-snapshots-${today}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(`已备份 ${payload.snapshots.length} 份自制快照`, 2800);
    } catch {
      toast('当前浏览器不支持下载备份', 3000);
    }
  }

  async function onBackupFile(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 256 * 1024) {
        toast('备份文件过大（上限 256 KB）', 3600);
        return;
      }
      let payload;
      try {
        payload = JSON.parse(await file.text());
      } catch {
        toast('备份文件不是有效的 JSON', 3600);
        return;
      }
      const res = importHistory(payload);
      if (!res.ok) {
        toast(res.error, 4200);
        return;
      }
      if (res.ids.length) {
        const next = [...cmpIds, ...res.ids.filter((id) => id !== cmpA && !cmpIds.includes(id))].slice(-6);
        cmpIds = next;
        store.set('fx.cmpIds', next);
      }
      haptic(10);
      render(root);
      toast(
        res.added
          ? `已恢复 ${res.added} 份快照${res.skipped ? ` · 跳过 ${res.skipped} 份` : ''}`
          : '没有新增快照 · 均已存在或无效',
        3400,
      );
    } catch (err) {
      toast(`恢复失败：${err?.message || err}`, 4000);
    } finally {
      input.value = '';
    }
  }

  /* ---- 保存的换算：金额 + 方向 + 分类 ---- */
  function clearActiveSaved() {
    if (!activeSaved) return;
    activeSaved = '';
    store.remove('fx.savedActive');
    drawSaved();
  }

  function applySaved(item) {
    if (!RATES[item.from] || !RATES[item.to]) return;
    state.amount = item.amount;
    state.from = item.from;
    state.to = item.to;
    activeSaved = savedKey(item);
    store.set('fx.savedActive', activeSaved);
    refs.amount.value = String(item.amount);
    save();
    haptic(8);
    refreshPickers();
    update();
    drawSaved();
  }

  function removeSaved(item) {
    const key = savedKey(item);
    savedList = savedList.filter((x) => savedKey(x) !== key);
    persistSaved(savedList);
    if (activeSaved === key) {
      activeSaved = '';
      store.remove('fx.savedActive');
    }
    drawSaved();
    toast('已删除这组换算', 1800);
  }

  function cycleSavedGroup(item) {
    const oldKey = savedKey(item);
    const idx = SAVED_GROUPS.indexOf(item.group);
    item.group = SAVED_GROUPS[(idx + 1) % SAVED_GROUPS.length];
    persistSaved(savedList);
    if (activeSaved === oldKey) {
      activeSaved = savedKey(item);
      store.set('fx.savedActive', activeSaved);
    }
    drawSaved();
    toast(`已移到「${item.group}」`, 1800);
  }

  function savedMatches(item) {
    return item.from === state.from && item.to === state.to && item.amount === Number(state.amount);
  }

  function orderedSaved() {
    const list = [...savedList];
    if (savedSort === 'group') {
      list.sort(
        (a, b) =>
          SAVED_GROUPS.indexOf(a.group) - SAVED_GROUPS.indexOf(b.group) ||
          b.amount - a.amount,
      );
    } else if (savedSort === 'amount') {
      list.sort(
        (a, b) =>
          b.amount - a.amount ||
          a.from.localeCompare(b.from) ||
          a.to.localeCompare(b.to),
      );
    }
    return list;
  }

  function sortLabel() {
    return SAVED_SORTS.find((s) => s.key === savedSort)?.label || '最近';
  }

  function openSortSheet() {
    openSheet({
      title: '排序方式',
      sub: '决定「快捷汇率」的排列顺序',
      searchable: false,
      items: SAVED_SORTS.map((s) => ({
        key: s.key,
        label: s.label,
        sub:
          s.key === 'recent'
            ? '最新保存的在前'
            : s.key === 'group'
              ? '按分类聚合 · 组内金额从大到小'
              : '金额从大到小',
        active: s.key === savedSort,
      })),
      onPick: (key) => {
        if (!SAVED_SORTS.some((s) => s.key === key)) return;
        savedSort = key;
        store.set('fx.savedSort', key);
        drawSaved();
      },
    });
  }

  function savedCard(item) {
    const key = savedKey(item);
    const on = activeSaved ? key === activeSaved : savedMatches(item);
    const out = item.amount * rate(item.from, item.to);
    const sub = item.label ? `${item.group} · ${item.label}` : item.group;
    return h(
      'button',
      {
        class: `fx-quick${on ? ' active' : ''}`,
        type: 'button',
        'data-group': item.group,
        'aria-pressed': String(on),
        title: `切到 ${fmt(item.amount, 8)} ${item.from} → ${item.to}${item.label ? ` · ${item.label}` : ''}`,
        onclick: () => {
          applySaved(item);
          setSavedOpen(false);
        },
      },
      h(
        'span',
        { class: 'fx-quick-top' },
        h('span', { class: 'fx-saved-dot' }),
        h('span', { class: 'fx-quick-flag', text: meta(item.from).flag }),
        h('span', { class: 'fx-quick-pair', text: `${fmt(item.amount, 8)} ${item.from} → ${item.to}` }),
      ),
      h(
        'span',
        { class: 'fx-quick-val' },
        h('span', { class: 'fx-quick-val-num', text: fmt(out, 6) }),
        h('span', { class: 'fx-quick-val-code', text: item.to }),
      ),
      h('span', { class: 'fx-quick-name', text: sub }),
    );
  }

  function setSavedOpen(open) {
    savedOpen = !!open;
    store.set('fx.savedOpen', savedOpen);
    savedDrawer.classList.toggle('open', savedOpen);
    savedToggle.setAttribute('aria-expanded', String(savedOpen));
    savedBody.setAttribute('aria-hidden', String(!savedOpen));
    savedBody.inert = !savedOpen;
  }

  function drawSaved() {
    const total = savedList.length;
    savedCount.textContent = total ? `${total} 组` : '空';
    if (activeSaved && !savedList.some((x) => savedKey(x) === activeSaved)) {
      activeSaved = '';
      store.remove('fx.savedActive');
    }

    savedSortBtn.hidden = total < 2;
    savedSortLabel.textContent = sortLabel();
    savedSortBtn.title = `排序方式：${sortLabel()}`;
    savedSortBtn.setAttribute('aria-label', `排序方式：${sortLabel()}`);
    savedAllBtn.hidden = !total;

    const ordered = orderedSaved();
    const focus =
      ordered.find((x) => savedKey(x) === activeSaved) ||
      ordered.find(savedMatches) ||
      ordered[0];
    savedSummary.textContent = focus
      ? `${fmt(focus.amount, 8)} ${focus.from} → ${focus.to} · ${fmt(focus.amount * rate(focus.from, focus.to), 6)} ${focus.to}`
      : '暂无 · 点 ＋ 保存当前换算';

    const nodes = ordered.map(savedCard);
    if (!nodes.length) {
      nodes.push(
        h(
          'button',
          {
            class: 'fx-saved-add',
            type: 'button',
            onclick: openSavedEditor,
          },
          h('span', { class: 'fx-saved-add-plus', text: '＋' }),
          h(
            'span',
            { class: 'fx-saved-add-text' },
            h('span', { text: '把当前换算设为快捷' }),
            h('span', {
              class: 'fx-saved-add-sub',
              text: `${fmt(state.amount, 8)} ${state.from} → ${state.to}`,
            }),
          ),
        ),
      );
    }
    savedHost.replaceChildren(...nodes);
  }

  /** 保存当前金额与方向，并选择分类 */
  function openSavedEditor() {
    const overlay = h('div', { class: 'sheet-overlay' });
    const current = `${fmt(state.amount, 8)} ${state.from} → ${state.to}`;
    let group = '常用';

    const labelInput = h('input', {
      class: 'snap-edit-input',
      type: 'text',
      maxlength: '24',
      placeholder: '名称（可选），例如：印度采购',
      'aria-label': '换算名称',
    });

    const groupHost = h('div', { class: 'chips fx-group-row' });
    const drawGroups = () => {
      groupHost.replaceChildren(
        ...SAVED_GROUPS.map((g) =>
          h('button', {
            class: `chip fx-group-chip${g === group ? ' active' : ''}`,
            type: 'button',
            'aria-pressed': String(g === group),
            text: g,
            onclick: () => {
              group = g;
              drawGroups();
            },
          }),
        ),
      );
    };
    drawGroups();

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      overlay.classList.remove('open');
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      setTimeout(() => overlay.remove(), 300);
    };
    const submit = () => {
      const amount = Number(state.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        toast('金额需要大于 0', 2400);
        return;
      }
      const item = {
        amount,
        from: state.from,
        to: state.to,
        label: labelInput.value.trim().slice(0, 24),
        group,
      };
      if (savedList.some((x) => savedKey(x) === savedKey(item))) {
        toast('已有完全相同的换算，可改个名称或分类再保存', 2800);
        return;
      }
      if (savedList.length >= MAX_SAVED) {
        toast(`最多保存 ${MAX_SAVED} 组，请先在「全部」中删除`, 3000);
        return;
      }
      savedList = [item, ...savedList];
      persistSaved(savedList);
      activeSaved = savedKey(item);
      store.set('fx.savedActive', activeSaved);
      close();
      haptic(8);
      drawSaved();
      toast(`已保存 ${current}`, 2600);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        submit();
      }
    };

    const panel = h(
      'div',
      { class: 'sheet fx-saved-editor', role: 'dialog', 'aria-modal': 'true', 'aria-label': '保存当前换算' },
      h('div', { class: 'sheet-grab' }),
      h(
        'div',
        { class: 'sheet-hd' },
        h(
          'div',
          {},
          h('h3', { class: 'sheet-title', text: '保存当前换算' }),
          h('p', { class: 'sheet-sub', text: `${current} · 只保存在本机` }),
        ),
        h('button', {
          class: 'sheet-x',
          type: 'button',
          'aria-label': '关闭',
          html: `<svg viewBox="0 0 24 24" width="16" height="16">${icons.close}</svg>`,
          onclick: close,
        }),
      ),
      h(
        'div',
        { class: 'snap-edit-scroll' },
        h(
          'div',
          { class: 'fx-saved-preview' },
          h('span', { class: 'fx-saved-preview-main', text: current }),
          h('span', {
            class: 'fx-saved-preview-sub',
            text: `1 ${state.from} = ${fmt(rate(state.from, state.to), 6)} ${state.to}`,
          }),
        ),
        h('label', { class: 'snap-edit-field mt-12' }, h('span', { text: '名称' }), labelInput),
        h('div', { class: 'snap-edit-field mt-12' }, h('span', { text: '分类' }), groupHost),
        h(
          'p',
          { class: 'small mt-8' },
          '保存后会出现在「快捷汇率」里；分类可在「管理」中点击标签切换。',
        ),
      ),
      h(
        'div',
        { class: 'snap-edit-actions' },
        h('button', { class: 'btn sm ghost', type: 'button', onclick: close }, '取消'),
        h('button', { class: 'btn sm', type: 'button', onclick: submit }, '保存'),
      ),
    );

    overlay.append(panel);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    document.body.append(overlay);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => {
      overlay.classList.add('open');
      labelInput.focus({ preventScroll: true });
    });
  }

  /** 快捷汇率管理：按分类分组、可搜索、可删除 */
  function openSavedManager() {
    const overlay = h('div', { class: 'sheet-overlay' });
    let query = '';
    const subEl = h('p', { class: 'sheet-sub' });
    const listHost = h('div', { class: 'saved-manage-scroll' });
    const search = h('input', {
      class: 'snap-edit-input',
      type: 'search',
      placeholder: '搜索金额、币种或名称',
      autocomplete: 'off',
      'aria-label': '搜索保存的换算',
      oninput: (e) => {
        query = e.target.value;
        drawList();
      },
    });

    const drawList = () => {
      const q = query.trim().toLowerCase();
      const matched = savedList.filter((item) => {
        if (!q) return true;
        const hay = [
          item.amount,
          item.from,
          item.to,
          item.label,
          item.group,
          meta(item.from).name,
          meta(item.to).name,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
      subEl.textContent = `${savedList.length} / ${MAX_SAVED} 组 · 点击名称切换，点分类可改`;
      listHost.replaceChildren();

      if (!matched.length) {
        listHost.append(
          h('div', {
            class: 'empty',
            text: savedList.length ? '没有匹配的换算' : '还没有快捷汇率，点右上角 ＋ 把当前换算存下来。',
          }),
        );
        return;
      }

      for (const g of SAVED_GROUPS) {
        const items = matched.filter((x) => x.group === g);
        if (!items.length) continue;
        listHost.append(
          h(
            'div',
            { class: 'saved-group-hd' },
            h('span', { text: g }),
            h('span', { class: 'small', text: `${items.length} 组` }),
          ),
        );
        for (const item of items) {
          listHost.append(
            h(
              'div',
              { class: 'saved-item' },
              h(
                'button',
                {
                  class: 'saved-apply',
                  type: 'button',
                  onclick: () => {
                    applySaved(item);
                    close();
                  },
                },
                h('span', {
                  class: 'saved-title',
                  text: item.label
                    ? `${meta(item.from).flag} ${item.label}`
                    : `${item.amount} ${item.from} → ${item.to}`,
                }),
                h('span', {
                  class: 'saved-sub',
                  text: `${fmt(item.amount, 8)} ${item.from} → ${item.to} · 1 ${item.from} = ${fmt(rate(item.from, item.to), 6)} ${item.to}`,
                }),
              ),
              h('button', {
                class: 'saved-tag',
                type: 'button',
                'data-group': item.group,
                title: '点击切换分类',
                'aria-label': `分类 ${item.group}，点击切换`,
                text: item.group,
                onclick: () => {
                  cycleSavedGroup(item);
                  drawList();
                },
              }),
              h('button', {
                class: 'saved-del',
                type: 'button',
                'aria-label': '删除这组换算',
                html: `<svg viewBox="0 0 24 24" width="14" height="14">${icons.close}</svg>`,
                onclick: () => {
                  removeSaved(item);
                  drawList();
                },
              }),
            ),
          );
        }
      }
    };

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      overlay.classList.remove('open');
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      setTimeout(() => overlay.remove(), 300);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };

    const panel = h(
      'div',
      { class: 'sheet saved-manager', role: 'dialog', 'aria-modal': 'true', 'aria-label': '快捷汇率' },
      h('div', { class: 'sheet-grab' }),
      h(
        'div',
        { class: 'sheet-hd' },
        h('div', {}, h('h3', { class: 'sheet-title', text: '快捷汇率' }), subEl),
        h('button', {
          class: 'sheet-x',
          type: 'button',
          'aria-label': '关闭',
          html: `<svg viewBox="0 0 24 24" width="16" height="16">${icons.close}</svg>`,
          onclick: close,
        }),
      ),
      h('div', { class: 'saved-manage-tools' }, search),
      listHost,
    );

    overlay.append(panel);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    document.body.append(overlay);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    drawList();
    requestAnimationFrame(() => {
      overlay.classList.add('open');
      panel.focus({ preventScroll: true });
    });
  }

  const age = snapshotAge(SNAPSHOT.date);
  const stale = age != null && age > (SNAPSHOT.custom ? 30 : 120);
  const snapNote = SNAPSHOT.custom
    ? `自制快照 · ${SNAPSHOT.date}`
    : stale
      ? `内置快照 · 已过期 ${age} 天`
      : `${SNAPSHOT.base} 锚定 · 6 位有效数字`;

  root.append(
    pageHead({
      kicker: 'Currency · 汇率',
      title: '换得准，也<em>看得懂</em>',
      desc: '以美元为锚的交叉汇率推导：每一步因子、每一次约分、每一个精度边界都摊开给你看。',
    }),

    card(
      { title: '换算器', note: snapNote, noteType: stale ? 'warn' : '', delay: 0, glow: true },
      h('div', { class: 'amount-row' }, refs.amount, refs.amountSuffix),
      h('div', { class: 'pickers' }, refs.fromPicker, swapBtn, refs.toPicker),
      h('div', { class: 'result' }, refs.result, refs.rateLine),
      resultActions(() => {
        const { amount, from, to } = state;
        const cross = rate(from, to);
        return [
          `${fmt(amount, 8)} ${from} = ${fmt(amount * cross, 7)} ${to}`,
          `1 ${from} = ${fmt(cross, 7)} ${to}`,
          `${SNAPSHOT.custom ? '自制快照' : '快照'} ${SNAPSHOT.date}`,
        ].join('\n');
      }, 'MyBench · 汇率换算'),
      h('div', { class: 'fx-saved-block' }, savedDrawer),
    ),

    card(
      { title: '到手金额', note: '手续费 / 点差', delay: 1 },
      feeSeg,
      h(
        'div',
        { class: 'form-grid mt-12' },
        h(
          'label',
          { class: 'form-row' },
          h('span', { class: 'form-label' }, '手续费率', h('span', { class: 'sym', text: '%' })),
          h('span', { class: 'field' }, feePctInput, h('span', { class: 'field-unit', text: '%' })),
        ),
        h(
          'label',
          { class: 'form-row' },
          h('span', { class: 'form-label' }, '固定费', refs.feeFixedSym),
          h('span', { class: 'field' }, feeFixedInput, refs.feeFixedUnit),
        ),
        refs.feeNetRow,
      ),
      feeChips,
      feeOut,
      feeLine,
      resultActions(() => {
        const { from, to } = state;
        const cross = rate(from, to);
        if (fee.mode === 'recv') {
          const r = feeReverse({ net: fee.net, cross, pct: fee.pct, fixed: fee.fixed });
          return [
            `目标到账：${fmt(fee.net, 8)} ${to}`,
            `手续费：${fmt(fee.pct, 4)}% + ${fmt(fee.fixed, 6)} ${from}`,
            `需汇出：${fmt(r.required, 7)} ${from}`,
            `有效汇率：1 ${from} = ${fmt(r.effRate, 6)} ${to}`,
            `快照 ${SNAPSHOT.date}`,
          ].join('\n');
        }
        const fw = feeForward({ amount: state.amount, cross, pct: fee.pct, fixed: fee.fixed });
        return [
          `名义：${fmt(state.amount, 8)} ${from} = ${fmt(fw.gross, 7)} ${to}`,
          `手续费：${fmt(fee.pct, 4)}% + ${fmt(fee.fixed, 6)} ${from}`,
          `实收：${fmt(fw.net, 7)} ${to}`,
          `有效汇率：1 ${from} = ${fmt(fw.effRate, 6)} ${to}`,
          `快照 ${SNAPSHOT.date}`,
        ].join('\n');
      }, 'MyBench · 到手金额'),
      h(
        'p',
        { class: 'small mt-8' },
        '银行或平台的买卖点差通常折算成 0.3%–1% 的费率；固定费按源货币扣除后再换算。' +
          '正算时有效汇率 = 实收 ÷ 汇出金额；反算时用同一公式解出所需汇出金额，它才是你真正付出的价格。',
      ),
    ),

    card(
      { title: '计算依据', badge: '可复算', delay: 2 },
      refs.steps,
      (refs.flow = h('div', { class: 'flow-host', html: flowSvg(state.from, state.to) })),
    ),

    card(
      { title: '精度边界', note: '为什么结果值得信', delay: 3 },
      h(
        'div',
        { class: 'metrics' },
        metric('快照精度', SNAPSHOT.custom ? '用户提供' : '5–6', SNAPSHOT.custom ? '' : '位有效数字'),
        metric('交叉相对误差', '≈2×10⁻⁵', ''),
        metric('日波动量级', '0.3–1%', ''),
      ),
      h(
        'p',
        { class: 'small mt-12' },
        SNAPSHOT.custom
          ? '自制快照的误差取决于你导入的数据：交叉换算本身仍是两次查表相除，算术误差在 10⁻¹⁵ 量级，' +
            '远小于数据本身的时效误差。应用不做任何“修正”，只保证过程可复算。'
          : '交叉汇率的相对不确定度由两条基准汇率的误差线性叠加：ε ≈ ε₁ + ε₂。快照按 6 位有效数字存储，' +
            '因此换算结果的相对误差约 2×10⁻⁵（±0.002%），比真实汇率的日波动小两个数量级 —— 精度瓶颈在数据时效，不在算术。',
      ),
      h('p', { class: 'small mt-8' }, '有效数字规则：中间量保留 7 位参与运算，仅在最终结果处按 6 位有效数字呈现，避免逐步舍入误差累积。'),
    ),

    card(
      { title: '同一笔钱，在各地值多少', note: '对数刻度', delay: 4 },
      refs.bars,
      h('p', { class: 'small mt-12' }, '条形长度按 log₁₀ 归一化，因此币值相差两个数量级时仍可同屏比较；右侧为实际换算值。'),
    ),

    card({ title: '交叉汇率矩阵', note: '6 种主要货币 · 行 → 列', delay: 5 }, matrixView(), h('p', { class: 'small mt-12' }, '第 i 行第 j 列 = 1 单位第 i 种货币可兑换的第 j 种货币数量。颜色越暖表示数值越大。')),

    card(
      { title: '快照对比', note: `${snapOrder.length} 份快照`, delay: 6 },
      cmpBody,
      historyBox,
      snapOrder.length > 1
        ? resultActions(() => {
        const a = getSnapshot(cmpA);
        const b = getSnapshot(cmpB);
        if (!a || !b || cmpA === cmpB) return '';
        const ch = pairChange(a, b, state.from, state.to);
        if (!ch) return '';
        return [
          `快照 ${a.date} → ${b.date}`,
          `1 ${state.from} = ${fmt(ch.rateA, 6)} → ${fmt(ch.rateB, 6)} ${state.to}`,
          `变化 ${ch.pct >= 0 ? '+' : ''}${fmt(ch.pct, 3)}%`,
        ].join('\n');
          }, 'MyBench · 快照对比')
        : null,
      h(
        'p',
        { class: 'small mt-12' },
        '变化 = 基准汇率 ÷ 对比汇率 − 1，以 1 单位货币的美元价值计。正值为该货币相对美元升值；' +
          '条形按最大变动归一化，只比较两份快照共有的货币。',
      ),
      h(
        'p',
        { class: 'small mt-8' },
        '每导入一份自制快照都会自动存入本机历史（最多 8 份），内置快照始终作为基线。',
      ),
      snapOrder.length > 1
        ? h(
            'div',
            { class: 'btn-row mt-8' },
            h(
              'button',
              {
                class: 'btn sm ghost',
                type: 'button',
                onclick: () => {
                  const hadActive = Boolean(activeSnapshotId());
                  clearHistory();
                  const stillActive = Boolean(activeSnapshotId());
                  if (hadActive && !stillActive) {
                    resetSnapshot();
                    render(root);
                    toast('已清空对比历史 · 已恢复内置快照', 2800);
                    return;
                  }
                  render(root);
                  toast('已清空对比历史 · 内置基线保留', 2600);
                },
              },
              '清空对比历史',
            ),
          )
        : null,
    ),

    card(
      { title: '多快照矩阵', note: '统一计价 · 变动优先', delay: 7 },
      matrixHost,
      h(
        'p',
        { class: 'small mt-12' },
        '行是货币，列是快照；单元格为 1 单位计价货币可兑换的数量，' +
          '下方小字为相对基准快照的变化。只展示变动最大的 8 种，导出包含全部共同货币。',
      ),
    ),

    card(
      {
        title: '数据来源',
        badge: stale ? '内置 · 已过期' : SNAPSHOT.custom ? '自制' : '内置',
        badgeType: stale ? 'warn' : '',
        delay: 8,
      },
      defList([
        ['快照日期', SNAPSHOT.date],
        ['数据年龄', age == null ? '未知' : `${age} 天`],
        ['基准货币', 'USD（美元）'],
        ['覆盖范围', `${Object.keys(RATES).length} 种货币`],
        ['数据类型', SNAPSHOT.custom ? '自制导入 · 仅存本机' : '内置离线快照'],
        ['更新方式', '离线读取，不联网、不上传'],
      ]),
      h(
        'div',
        { class: 'btn-row mt-12' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => fileInput.click() }, '导入 CSV / JSON'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: openSnapshotEditor }, '手动新建'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: downloadTemplate }, '下载模板'),
        SNAPSHOT.custom ? h('button', { class: 'btn sm ghost', type: 'button', onclick: onReset }, '恢复内置') : null,
      ),
      fileInput,
      backupInput,
      h(
        'p',
        { class: 'small mt-8' },
        SNAPSHOT.custom
          ? '当前使用自制快照，数据仅保存在本机浏览器（localStorage），不上传、不联网；随时可恢复内置快照。'
          : '内置快照随应用打包，完全离线。也可以导入自己的 CSV / JSON 覆盖它 —— 文件只在本机解析与保存。',
      ),
      h('div', { class: 'mt-12' }, notice(SNAPSHOT.note, SNAPSHOT.custom ? 'warn' : 'info')),
      stale
        ? h(
            'div',
            { class: 'mt-8' },
            notice(
              SNAPSHOT.custom
                ? `这份自制快照距今 ${age} 天，若汇率已变化请重新导入。`
                : `内置快照距今 ${age} 天，汇率可能已明显偏离。建议从下方导入自己的 CSV / JSON。`,
            ),
          )
        : null,
      h(
        'details',
        { class: 'disclose' },
        h('summary', {}, '快照格式'),
        h('pre', {
          class: 'eq',
          style: { 'white-space': 'pre', 'line-height': '1.7', padding: '10px 0' },
          text: '# date: 2026-12-01\nUSD,1\nCNY,7.12\nEUR,0.92',
        }),
        h(
          'p',
          { class: 'small' },
          'CSV 两列：货币代码、1 USD 可兑换的数量，必须保留 USD,1 作为锚定。也接受 JSON：' +
            '{"date":"2026-12-01","rates":{"USD":1,"CNY":7.12}}。',
        ),
        h(
          'p',
          { class: 'small mt-8' },
          '导入时会校验：代码为 2–6 位字母、汇率均为正数、至少两种货币。若表中的 USD 不是 1，会自动按 USD 归一化。',
        ),
      ),
    ),
  );

  /* ---- 手续费计算 ---- */
  function drawFeeMode() {
    refs.feeNetRow.hidden = fee.mode !== 'recv';
    for (const btn of feeSeg.children) {
      const on = btn.dataset.mode === fee.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function syncFee() {
    const pct = clamp(Number(feePctInput.value) || 0, 0, 100);
    const fixed = Math.max(0, Number(feeFixedInput.value) || 0);
    fee.pct = pct;
    fee.fixed = fixed;
    store.set('fx.feePct', pct);
    store.set('fx.feeFixed', fixed);

    const { from, to } = state;
    const cross = rate(from, to);

    if (fee.mode === 'recv') {
      fee.net = Math.max(0, Number(feeNetInput.value) || 0);
      store.set('fx.feeNet', fee.net);
      const r = feeReverse({ net: fee.net, cross, pct, fixed });
      feeOut.replaceChildren(
        metric('需汇出', h('span', { class: 'grad-text', text: fmt(r.required, 7) }), from),
        metric('目标到账', h('span', { text: fmt(fee.net, 7) }), to),
        metric('有效汇率', h('span', { text: `1 ${from} = ${fmt(r.effRate, 6)}` }), to),
        metric('汇兑成本', `${fmt(r.cost, 3)} %`, ''),
      );
      feeLine.textContent = `需汇出 = ${fmt(fee.net, 6)} ÷ (${fmt(cross, 6)} × (1 − ${fmt(pct, 4)}%)) + ${fmt(fixed, 6)} = ${fmt(r.required, 7)} ${from}`;
    } else {
      const fw = feeForward({ amount: state.amount, cross, pct, fixed });
      feeOut.replaceChildren(
        metric('名义到账', h('span', { text: fmt(fw.gross, 7) }), to),
        metric('实际到账', h('span', { class: 'grad-text', text: fmt(fw.net, 7) }), to),
        metric('有效汇率', h('span', { text: `1 ${from} = ${fmt(fw.effRate, 6)}` }), to),
        metric('汇兑成本', `${fmt(fw.cost, 3)} %`, ''),
      );
      feeLine.textContent = `实收 = (${fmt(state.amount, 6)} − ${fmt(fixed, 6)}) × ${fmt(cross, 6)} × (1 − ${fmt(pct, 4)}%) = ${fmt(fw.net, 7)} ${to}`;
    }

    for (const btn of feeChips.children) {
      btn.classList.toggle('active', Number(btn.dataset.v) === pct);
    }
    drawFeeMode();
  }

  /* ---- 快照对比 ---- */
  function snapPicker(which) {
    const activeId = activeSnapshotId();
    openSheet({
      title: which === 'a' ? '选择基准快照' : '选择对比快照',
      sub: `共 ${snapOrder.length} 份 · 最多保留 8 份`,
      placeholder: '搜索日期或来源',
      items: snapOrder.map((s) => ({
        key: s.id,
        label: `${s.date}${s.id === activeId ? ' · 当前' : ''}`,
        sub: `${s.label} · ${s.count} 种货币`,
        active: (which === 'a' ? cmpA : cmpB) === s.id,
      })),
      onPick: (id) => {
        if (which === 'a') cmpA = id;
        else cmpB = id;
        store.set('fx.cmpA', cmpA);
        store.set('fx.cmpB', cmpB);
        haptic(6);
        drawCmp();
        drawMatrix();
      },
    });
  }

  function pickerButton(which) {
    const s = snapOrder.find((x) => x.id === (which === 'a' ? cmpA : cmpB));
    if (!s) {
      return h(
        'button',
        { class: 'picker', type: 'button', disabled: 'disabled' },
        h('span', { class: 'flag', text: '📅' }),
        h('span', { class: 'p-main' }, h('span', { class: 'p-code', text: '无快照' }), h('span', { class: 'p-name', text: '请先导入' })),
      );
    }
    return h(
      'button',
      { class: 'picker', type: 'button', onclick: () => snapPicker(which) },
      h('span', { class: 'flag', text: '📅' }),
      h(
        'span',
        { class: 'p-main' },
        h('span', { class: 'p-code', text: s.date }),
        h('span', { class: 'p-name', text: s.label + (s.id === activeSnapshotId() ? ' · 当前' : '') }),
      ),
    );
  }

  function pendingPicker() {
    return h(
      'div',
      { class: 'picker is-pending', 'aria-hidden': 'true' },
      h('span', { class: 'flag', text: '➕' }),
      h(
        'span',
        { class: 'p-main' },
        h('span', { class: 'p-code', text: '待导入' }),
        h('span', { class: 'p-name', text: 'CSV / JSON' }),
      ),
    );
  }

  function snapDeleteButton(s) {
    let armed = false;
    let timer = 0;
    const btn = h('button', {
      class: 'snap-del',
      type: 'button',
      'aria-label': `删除 ${s.date} 快照`,
      text: '删除',
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!armed) {
        armed = true;
        btn.textContent = '确认';
        btn.classList.add('danger');
        clearTimeout(timer);
        timer = setTimeout(() => {
          armed = false;
          btn.textContent = '删除';
          btn.classList.remove('danger');
        }, 3000);
        return;
      }
      clearTimeout(timer);
      const wasActive = s.id === activeSnapshotId();
      const res = removeSnapshot(s.id);
      if (!res.removed) {
        toast(res.reason === 'builtin' ? '内置基线不可删除' : '这份快照已不存在', 2400);
        return;
      }
      if (wasActive) resetSnapshot();

      const left = listSnapshots().sort(
        (a, b) => String(a.date).localeCompare(String(b.date)) || a.savedAt - b.savedAt,
      );
      if (!left.some((x) => x.id === cmpA)) cmpA = left[0]?.id || '';
      if (!left.some((x) => x.id === cmpB)) cmpB = left[left.length - 1]?.id || '';
      if (cmpA === cmpB && left.length > 1) {
        cmpB = left.find((x) => x.id !== cmpA)?.id || cmpB;
      }
      store.set('fx.cmpA', cmpA);
      store.set('fx.cmpB', cmpB);

      render(root);
      toast(wasActive ? '已删除该快照 · 已恢复内置基线' : '已删除该快照', 2600);
    });
    return btn;
  }

  function drawHistory() {
    const activeId = activeSnapshotId();
    const list = listSnapshots().sort(
      (a, b) => String(a.date).localeCompare(String(b.date)) || a.savedAt - b.savedAt,
    );
    historyBox.replaceChildren(
      h(
        'div',
        { class: 'snap-history-hd' },
        h('span', { class: 'snap-history-title', text: '快照历史' }),
        h('span', { class: 'small', text: `${list.length} / 8 份` }),
      ),
      h(
        'div',
        { class: 'snap-list' },
        ...list.map((s) => {
          const current = s.id === activeId;
          return h(
            'div',
            { class: 'snap-row' + (current ? ' current' : '') },
            h(
              'div',
              { class: 'snap-info' },
              h(
                'div',
                { class: 'snap-date' },
                h('span', { text: s.date }),
                s.builtin
                  ? h('span', { class: 'badge', text: '内置基线' })
                  : current
                    ? h('span', { class: 'badge violet', text: '当前' })
                    : null,
              ),
              h('div', { class: 'snap-meta', text: `${s.label} · ${s.count} 种货币` }),
            ),
            s.builtin ? h('span', { class: 'snap-lock', text: '保留' }) : snapDeleteButton(s),
          );
        }),
      ),
      h(
        'div',
        { class: 'btn-row mt-8' },
        h('button', { class: 'btn sm ghost', type: 'button', onclick: downloadBackup }, '备份快照'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => backupInput.click() }, '恢复备份'),
      ),
      h(
        'p',
        { class: 'small mt-8' },
        '删除只影响本机历史，不会改动内置快照；正在使用的快照被删除时会自动恢复内置基线。',
      ),
    );
  }

  /** 解析出两份快照都能对比的货币对 */
  function resolvePair(a, b) {
    let from = state.from;
    let to = state.to;
    if (!pairChange(a, b, from, to)) {
      const altFrom = Object.keys(a.rates).find((c) => c !== 'USD' && Number.isFinite(b.rates[c]));
      const altTo = ['USD', 'CNY', 'EUR'].find((c) => c !== altFrom && a.rates[c] && b.rates[c]);
      if (!altFrom || !altTo) return null;
      from = altFrom;
      to = altTo;
    }
    return { from, to };
  }

  function pairNode() {
    const a = getSnapshot(cmpA);
    const b = getSnapshot(cmpB);
    if (!a || !b || cmpA === cmpB) return h('div', {});

    const pair = resolvePair(a, b);
    if (!pair) return h('p', { class: 'small mt-12', text: '两份快照没有可对比的货币对。' });
    const { from, to } = pair;

    const ch = pairChange(a, b, from, to);
    const up = ch.pct >= 0;
    return h(
      'div',
      { class: 'cmp-pair mt-12' },
      h(
        'div',
        { class: 'row between' },
        h('span', { class: 'cmp-pair-title', text: `1 ${from} → ${to}` }),
        h('span', { class: `delta-val ${up ? 'up' : 'down'}`, text: `${up ? '+' : ''}${fmt(ch.pct, 3)}%` }),
      ),
      h(
        'div',
        { class: 'cmp-rates mt-8' },
        h('span', { text: `1 ${from} = ${fmt(ch.rateA, 6)} ${to}` }),
        h('span', { class: 'cmp-arrow', text: '→' }),
        h('span', { text: `${fmt(ch.rateB, 6)} ${to}` }),
        h('span', { class: 'cmp-tag', text: up ? '升值' : '贬值' }),
      ),
      h('p', {
        class: 'small mt-8',
        text: `${from} 相对 ${to} ${up ? '升值' : '贬值'} ${fmt(Math.abs(ch.pct), 3)}%。`,
      }),
    );
  }

  /** 快照轨迹：把同一货币对在全部历史快照中的汇率画成折线 */
  function seriesNode() {
    const a = getSnapshot(cmpA);
    const b = getSnapshot(cmpB);
    if (!a || !b) return null;
    const pair = resolvePair(a, b);
    if (!pair) return null;

    const series = snapshotSeries(pair.from, pair.to);
    if (series.length < 2) return null;

    const W = 320;
    const H = 96;
    const padL = 8;
    const padR = 44;
    const padT = 12;
    const padB = 22;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const rates = series.map((s) => s.rate);
    const lo = Math.min(...rates);
    const hi = Math.max(...rates);
    const flat = hi === lo;
    const span = hi - lo || 1;
    const y = (v) => (flat ? padT + innerH / 2 : padT + innerH - ((v - lo) / span) * innerH);
    const x = (i) => padL + (series.length === 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);

    const pts = series.map((s, i) => ({ ...s, x: x(i), y: y(s.rate) }));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

    const marks = new Set([cmpA, cmpB]);
    const dots = pts
      .map((p) => {
        const hit = marks.has(p.id);
        return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${hit ? 3.6 : 2.2}" class="spark-dot${hit ? ' hit' : ''}"><title>${p.date} · 1 ${pair.from} = ${fmt(p.rate, 6)} ${pair.to}</title></circle>`;
      })
      .join('');

    const first = pts[0];
    const last = pts[pts.length - 1];
    const delta = (last.rate / first.rate - 1) * 100;
    const up = delta >= 0;
    const deltaText = Math.abs(delta) < 5e-3 ? '0%' : `${up ? '+' : ''}${fmt(delta, 2)}%`;
    const yLabels = flat
      ? `<text x="${(W - padR + 6).toFixed(1)}" y="${(padT + innerH / 2 + 3).toFixed(1)}" class="spark-label">${fmt(hi, 4)}</text>`
      : `<text x="${(W - padR + 6).toFixed(1)}" y="${(padT + 4).toFixed(1)}" class="spark-label">${fmt(hi, 4)}</text>
        <text x="${(W - padR + 6).toFixed(1)}" y="${(padT + innerH + 3).toFixed(1)}" class="spark-label">${fmt(lo, 4)}</text>`;

    const svg = `
      <svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="1 ${pair.from} 兑 ${pair.to} 在 ${series.length} 份快照中的走势">
        <defs>
          <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(78,224,255,0.26)"/>
            <stop offset="100%" stop-color="rgba(78,224,255,0)"/>
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${(padT + innerH).toFixed(1)}" x2="${(W - padR).toFixed(1)}" y2="${(padT + innerH).toFixed(1)}" class="spark-axis"/>
        <path d="${area}" fill="url(#sparkFill)"/>
        <path d="${line}" class="spark-line"/>
        ${dots}
        ${yLabels}
        <text x="${padL}" y="${(H - 4).toFixed(1)}" class="spark-label">${first.date}</text>
        <text x="${(W - padR).toFixed(1)}" y="${(H - 4).toFixed(1)}" text-anchor="end" class="spark-label">${last.date}</text>
      </svg>`;

    return h(
      'div',
      { class: 'spark-wrap mt-12' },
      h(
        'div',
        { class: 'row between' },
        h('span', { class: 'cmp-pair-title', text: `快照轨迹 · 1 ${pair.from} → ${pair.to}` }),
        h('span', {
          class: `delta-val ${up ? 'up' : 'down'}`,
          text: deltaText,
        }),
      ),
      h('div', { class: 'spark-host mt-8', html: svg }),
      h('p', {
        class: 'small mt-8',
        text: `${series.length} 份快照的完整轨迹，高亮点为当前对比的两端。`,
      }),
    );
  }

  /** 多快照矩阵：统一计价货币，横向比较选中的快照 */
  function matrixCommonCodes(base) {
    if (!base) return [];
    const selected = [base, ...cmpIds.map((id) => getSnapshot(id)).filter(Boolean)];
    return Object.keys(base.rates).filter((code) =>
      selected.every((s) => Number.isFinite(s.rates[code]) && s.rates[code] > 0),
    );
  }

  function shortDate(date) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? String(date).slice(2) : String(date);
  }

  function pickMatrixBase() {
    const base = getSnapshot(cmpA);
    const codes = matrixCommonCodes(base);
    const ordered = [...QUICK.filter((c) => codes.includes(c)), ...codes.filter((c) => !QUICK.includes(c))];
    openSheet({
      title: '选择计价货币',
      sub: `1 单位计价货币 = ? 目标货币 · 共 ${codes.length} 种`,
      placeholder: '搜索货币代码或名称',
      items: ordered.map((c) => ({
        key: c,
        label: `${meta(c).flag}  ${c}`,
        sub: `${meta(c).name} · ${meta(c).region}`,
        active: c === cmpBase,
      })),
      onPick: (c) => {
        cmpBase = c;
        store.set('fx.cmpBase', cmpBase);
        haptic(5);
        drawMatrix();
      },
    });
  }

  /** 点列头直接把该快照设为基准，并顺手把旧基准放回对比集合 */
  function setMatrixBase(id) {
    if (!id || id === cmpA) return;
    const oldBase = cmpA;
    cmpA = id;
    store.set('fx.cmpA', cmpA);

    let next = cmpIds.filter((x) => x !== cmpA);
    if (oldBase && oldBase !== cmpA && !next.includes(oldBase)) next.push(oldBase);
    if (next.length > 6) next = next.slice(-6);
    cmpIds = next;
    store.set('fx.cmpIds', cmpIds);

    if (cmpB === cmpA || !cmpB) {
      cmpB = cmpIds[cmpIds.length - 1] || oldBase || cmpB;
      store.set('fx.cmpB', cmpB);
    }
    haptic(6);
    drawCmp();
    drawMatrix();
  }

  /** 点货币行，展开它在所选快照间的汇率与变化明细 */
  function focusMatrixRow(code) {
    if (!code) return;
    cmpFocus = cmpFocus === code ? '' : code;
    store.set('fx.cmpFocus', cmpFocus);
    haptic(4);
    drawMatrix();
  }

  function matrixFocusPanel(result, row) {
    if (!row) return null;
    const values = row.values;
    const maxAbs = Math.max(...row.pct.map((v) => Math.abs(v)), 0.01);
    const hi = Math.max(...values);
    const lo = Math.min(...values);
    const last = values[values.length - 1];
    const first = values[0];
    const total = first > 0 ? (last / first - 1) * 100 : 0;
    const up = total >= 0;

    const W = 320;
    const H = 82;
    const padL = 6;
    const padR = 42;
    const padT = 10;
    const padB = 18;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const flat = hi === lo;
    const span = hi - lo || 1;
    const vy = (v) => (flat ? padT + innerH / 2 : padT + innerH - ((v - lo) / span) * innerH);
    const vx = (i) =>
      padL + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW);
    const pts = values.map((v, i) => ({ v, x: vx(i), y: vy(v), snap: result.snapshots[i] }));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.snap.isBase ? 3.4 : 2.2}" class="spark-dot${p.snap.isBase ? ' hit' : ''}"><title>${p.snap.date} · 1 ${result.baseCurrency} = ${fmt(p.v, 6)} ${row.code}</title></circle>`,
      )
      .join('');
    const yLabels = flat
      ? `<text x="${(W - padR + 6).toFixed(1)}" y="${(padT + innerH / 2 + 3).toFixed(1)}" class="spark-label">${fmt(hi, 4)}</text>`
      : `<text x="${(W - padR + 6).toFixed(1)}" y="${(padT + 4).toFixed(1)}" class="spark-label">${fmt(hi, 4)}</text>
        <text x="${(W - padR + 6).toFixed(1)}" y="${(padT + innerH + 3).toFixed(1)}" class="spark-label">${fmt(lo, 4)}</text>`;
    const chart = `
      <svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="1 ${result.baseCurrency} 兑 ${row.code} 在 ${values.length} 份快照中的走势">
        <defs>
          <linearGradient id="fxFocusFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(78,224,255,0.24)"/>
            <stop offset="100%" stop-color="rgba(78,224,255,0)"/>
          </linearGradient>
        </defs>
        <path d="${area}" fill="url(#fxFocusFill)"/>
        <path d="${line}" class="spark-line"/>
        ${dots}
        ${yLabels}
        <text x="${padL}" y="${(H - 3).toFixed(1)}" class="spark-label">${shortDate(result.snapshots[0].date)}</text>
        <text x="${(W - padR).toFixed(1)}" y="${(H - 3).toFixed(1)}" text-anchor="end" class="spark-label">${shortDate(result.snapshots[result.snapshots.length - 1].date)}</text>
      </svg>`;
    return h(
      'div',
      { class: 'matrix-focus mt-12' },
      h(
        'div',
        { class: 'row between' },
        h(
          'span',
          { class: 'cmp-pair-title' },
          h('span', { text: meta(row.code).flag }),
          h('span', { text: ` ${row.code} · 1 ${result.baseCurrency} = ?` }),
        ),
        h('span', {
          class: `delta-val ${up ? 'up' : 'down'}`,
          text: `${up ? '+' : ''}${fmt(total, 2)}%`,
        }),
      ),
      h(
        'div',
        { class: 'row between mt-8' },
        h('span', { class: 'small', text: `区间 ${fmt(lo, 4)} – ${fmt(hi, 4)}` }),
        h('span', { class: 'small', text: `首 → 末 ${fmt(first, 4)} → ${fmt(last, 4)}` }),
      ),
      h('div', { class: 'matrix-focus-chart mt-8', html: chart }),
      h(
        'div',
        { class: 'deltas mt-8' },
        ...result.snapshots.map((s, i) => {
          const pct = row.pct[i];
          const positive = pct >= 0;
          const w = Math.max(3, (Math.abs(pct) / maxAbs) * 50);
          return h(
            'div',
            { class: 'delta-row fx-focus-row' + (s.isBase ? ' is-base' : '') },
            h(
              'span',
              { class: 'delta-label', title: s.label },
              h('span', { text: shortDate(s.date) }),
            ),
            h(
              'span',
              { class: 'delta-track' },
              h('span', { class: `delta-fill ${positive ? 'up' : 'down'}`, style: { width: `${w}%` } }),
            ),
            h(
              'span',
              { class: 'fx-focus-rate' },
              h('span', { class: 'fx-focus-val', text: fmt(row.values[i], 4) }),
              h('span', {
                class: `delta-val ${s.isBase ? '' : positive ? 'up' : 'down'}`,
                text: s.isBase ? '基准' : `${positive ? '+' : ''}${fmt(pct, 2)}%`,
              }),
            ),
          );
        }),
      ),
      h('p', {
        class: 'small mt-8',
        text: '点击同一货币可收起明细；明细按所选快照的时间顺序排列。',
      }),
    );
  }

  function exportMatrix(result) {
    const header = [
      '货币',
      ...result.snapshots.map((s) => `${s.date} 汇率`),
      ...result.snapshots.map((s) => `${s.date} 变化%`),
    ];
    const lines = [
      '# MyBench 多快照对比',
      `# 基准快照: ${result.base.date} ${result.base.label}`,
      `# 计价货币: 1 ${result.baseCurrency} = ?`,
      header.join(','),
      ...result.rows.map((r) =>
        [
          r.code,
          ...r.values.map((v) => Number(v.toPrecision(10))),
          ...r.pct.map((p) => p.toFixed(4)),
        ].join(','),
      ),
    ];
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    try {
      const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' }));
      const a = h('a', { href: url, download: `mybench-fx-compare-${today}.csv` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(`已导出 ${result.rows.length} 种货币的对比表`, 2600);
    } catch {
      toast('当前浏览器不支持下载 CSV', 3000);
    }
  }

  function drawMatrix() {
    const base = getSnapshot(cmpA);
    if (!base || snapOrder.length < 2) {
      matrixHost.replaceChildren(
        notice('至少需要两份快照。导入自己的 CSV / JSON 后，这里可以同时比较多份快照。'),
        h(
          'div',
          { class: 'btn-row mt-12' },
          h('button', { class: 'btn sm', type: 'button', onclick: () => fileInput.click() }, '导入快照'),
        ),
      );
      return;
    }

    const valid = new Set(snapOrder.map((s) => s.id));
    cmpIds = cmpIds.filter((id) => valid.has(id) && id !== cmpA);
    if (!cmpIds.length) {
      cmpIds = snapOrder.filter((s) => s.id !== cmpA).slice(-4).map((s) => s.id);
      store.set('fx.cmpIds', cmpIds);
    }
    if (cmpIds.length > 6) {
      cmpIds = cmpIds.slice(0, 6);
      store.set('fx.cmpIds', cmpIds);
    }

    const commonCodes = matrixCommonCodes(base);
    if (!commonCodes.includes(cmpBase)) {
      cmpBase = commonCodes.includes('USD') ? 'USD' : commonCodes[0] || 'USD';
      store.set('fx.cmpBase', cmpBase);
    }

    const result = compareMatrix(cmpA, cmpIds, cmpBase);
    if (!result.ok) {
      matrixHost.replaceChildren(notice(result.error, 'warn'));
      return;
    }

    const baseSnap = snapOrder.find((s) => s.id === cmpA);
    const picked = new Set(cmpIds);
    const chips = h(
      'div',
      { class: 'chips mt-8' },
      ...snapOrder
        .filter((s) => s.id !== cmpA)
        .map((s) => {
          const on = picked.has(s.id);
          return h('button', {
            class: `chip${on ? ' active' : ''}`,
            type: 'button',
            'aria-pressed': String(on),
            title: s.label,
            text: shortDate(s.date),
            onclick: () => {
              if (on) {
                if (cmpIds.length <= 1) {
                  toast('至少保留一份对比快照', 2400);
                  return;
                }
                cmpIds = cmpIds.filter((id) => id !== s.id);
              } else {
                if (cmpIds.length >= 6) {
                  toast('最多同时对比 6 份快照', 2400);
                  return;
                }
                cmpIds = [...cmpIds, s.id];
              }
              store.set('fx.cmpIds', cmpIds);
              haptic(5);
              drawMatrix();
            },
          });
        }),
    );

    const top = result.rows[0];
    const codes = result.rows.map((r) => r.code);
    if (cmpFocus && !codes.includes(cmpFocus)) cmpFocus = '';
    const rowsView = [...result.rows];
    if (cmpSort === 'code') rowsView.sort((a, b) => a.code.localeCompare(b.code));
    const shownRows = rowsView.slice(0, 8);
    const focusRow = result.rows.find((r) => r.code === cmpFocus) || null;

    const headRow = h(
      'tr',
      {},
      h('th', { text: '货币' }),
      ...result.snapshots.map((s) =>
        h('th', {
          class: s.isBase ? 'base' : 'clickable',
          title: s.isBase ? '当前基准快照' : `点击将 ${s.date} 设为基准`,
          text: shortDate(s.date),
          onclick: s.isBase ? undefined : () => setMatrixBase(s.id),
        }),
      ),
    );

    const bodyRows = shownRows.map((r) =>
      h(
        'tr',
        { class: r.code === cmpFocus ? 'focused' : '' },
        h(
          'th',
          {
            class: 'sm-code clickable',
            title: '点击查看该货币在所选快照间的明细',
            onclick: () => focusMatrixRow(r.code),
          },
          h('span', { class: 'sm-flag', text: meta(r.code).flag }),
          h('span', { text: r.code }),
        ),
        ...r.values.map((v, i) => {
          const pct = r.pct[i];
          const cls = i === result.baseIndex ? 'base' : pct > 1e-9 ? 'up' : pct < -1e-9 ? 'down' : '';
          return h(
            'td',
            { class: `sm-cell ${cls}` },
            h('span', { class: 'sm-rate', text: fmt(v, 4) }),
            h('span', {
              class: 'sm-pct',
              text: i === result.baseIndex ? '基准' : `${pct >= 0 ? '+' : ''}${fmt(pct, 2)}%`,
            }),
          );
        }),
      ),
    );

    matrixHost.replaceChildren(
      h(
        'div',
        { class: 'row between' },
        h('span', { class: 'small', text: `基准 ${baseSnap?.date || result.base.date} · ${result.snapshots.length} 份快照` }),
        h(
          'span',
          { class: 'row', style: { gap: '6px' } },
          h('button', {
            class: 'chip',
            type: 'button',
            title: '切换排序方式',
            text: cmpSort === 'code' ? '排序 代码' : '排序 变动',
            onclick: () => {
              cmpSort = cmpSort === 'code' ? 'move' : 'code';
              store.set('fx.cmpSort', cmpSort);
              drawMatrix();
            },
          }),
          h('button', {
            class: 'chip',
            type: 'button',
            text: `计价 ${cmpBase} ▾`,
            onclick: pickMatrixBase,
          }),
        ),
      ),
      h(
        'div',
        { class: 'row between mt-8' },
        h('span', { class: 'snap-history-title', text: '参与对比' }),
        h('span', { class: 'small', text: `${cmpIds.length} / 6 份` }),
      ),
      chips,
      h(
        'div',
        { class: 'metrics cmp-metrics mt-12' },
        metric('共同货币', String(result.currencies.length), '种'),
        metric('最大变动', top ? `±${fmt(top.maxAbs, 2)}%` : '—', top ? top.code : ''),
        metric('基准', `1 ${cmpBase}`, ''),
        metric('对比', String(result.snapshots.length), '份'),
      ),
      h(
        'div',
        { class: 'matrix-wrap mt-12' },
        h(
          'table',
          { class: 'matrix snap-matrix' },
          h('thead', {}, headRow),
          h('tbody', {}, ...bodyRows),
        ),
      ),
      result.rows.length > 8
        ? h('p', {
            class: 'small mt-8',
            text: `共 ${result.rows.length} 种共同货币，表格显示${cmpSort === 'code' ? '按代码排序的前' : '变动最大的'} 8 种；导出包含全部。`,
          })
        : null,
      matrixFocusPanel(result, focusRow),
      h(
        'div',
        { class: 'btn-row mt-12' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => exportMatrix(result) }, '导出对比 CSV'),
        h(
          'button',
          {
            class: 'btn sm ghost',
            type: 'button',
            onclick: () => {
              cmpIds = snapOrder.filter((s) => s.id !== cmpA).slice(-4).map((s) => s.id);
              store.set('fx.cmpIds', cmpIds);
              cmpFocus = '';
              store.remove('fx.cmpFocus');
              drawMatrix();
            },
          },
          '恢复默认选择',
        ),
      ),
      h(
        'p',
        { class: 'small mt-8' },
        '点击列头即可把该快照设为基准；点击货币查看它在各快照间的明细。' +
          '变化 = 该快照汇率 ÷ 基准快照汇率 − 1，数值上升表示 1 单位计价货币能换到更多目标货币。',
      ),
    );
  }

  function drawCmp() {
    const base = getSnapshot(cmpA);
    const quote = getSnapshot(cmpB);
    const arrow = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 12h16M15 7l5 5-5 5" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const nodes = [
      h(
        'div',
        { class: 'pickers' },
        pickerButton('a'),
        h('span', { class: 'swap', style: { cursor: 'default' }, html: arrow }),
        snapOrder.length < 2 ? pendingPicker() : pickerButton('b'),
      ),
    ];

    if (!base || !quote || cmpA === cmpB) {
      refs.cmpPairHost = null;
      const onlyOne = snapOrder.length < 2;
      nodes.push(
        h(
          'div',
          { class: 'mt-12' },
          notice(
            onlyOne
              ? '目前只有一份快照。导入自己的 CSV / JSON 后，这里就能比较不同时点的汇率变化。'
              : '请选择两份不同的快照。',
          ),
        ),
      );
      if (onlyOne) {
        nodes.push(
          h(
            'div',
            { class: 'btn-row mt-12' },
            h('button', { class: 'btn sm', type: 'button', onclick: () => fileInput.click() }, '导入第二份快照'),
          ),
        );
      }
      cmpBody.replaceChildren(...nodes);
      return;
    }

    const cmp = compareSnapshots(cmpA, cmpB);
    if (!cmp.ok) {
      refs.cmpPairHost = null;
      nodes.push(h('div', { class: 'mt-12' }, notice(cmp.error, 'warn')));
      cmpBody.replaceChildren(...nodes);
      return;
    }

    refs.cmpPairHost = h('div', {}, pairNode(), seriesNode());
    nodes.push(refs.cmpPairHost);

    const changes = cmp.usdChanges;
    const ups = changes.filter((x) => x.pct > 1e-12);
    const downs = changes.filter((x) => x.pct < -1e-12);
    const flat = changes.length - ups.length - downs.length;
    const sorted = [...changes].sort((a, b) => b.pct - a.pct);
    const topUp = ups.length ? sorted[0] : null;
    const topDown = downs.length ? sorted[sorted.length - 1] : null;
    const pair = pairChange(base, quote, state.from, state.to);
    const pairText = pair
      ? `1 ${state.from} = ${fmt(pair.rateA, 6)} → ${fmt(pair.rateB, 6)} ${state.to}（${pair.pct >= 0 ? '+' : ''}${fmt(pair.pct, 3)}%）`
      : '';
    const brief = [
      `${base.date} → ${quote.date} · ${cmp.common.length} 种共同货币`,
      `${ups.length} 种相对美元升值 / ${downs.length} 种贬值${flat ? ` / ${flat} 种持平` : ''}`,
      topUp ? `最大升值：${topUp.code} +${fmt(topUp.pct, 3)}%` : '',
      topDown ? `最大贬值：${topDown.code} ${fmt(topDown.pct, 3)}%` : '',
      pairText,
    ]
      .filter(Boolean)
      .join('\n');
    const sentence =
      `${base.date} → ${quote.date}，${cmp.common.length} 种共同货币中 ` +
      `${ups.length} 种相对美元升值、${downs.length} 种贬值${flat ? `、${flat} 种持平` : ''}。` +
      (topUp || topDown
        ? `最大变动：${topUp ? `${topUp.code} +${fmt(topUp.pct, 2)}%` : ''}${topUp && topDown ? ' / ' : ''}${topDown ? `${topDown.code} ${fmt(topDown.pct, 2)}%` : ''}。`
        : '两份快照的汇率没有可辨变化。') +
      (pairText ? `当前币对 ${pairText}。` : '');

    nodes.push(
      h(
        'div',
        { class: 'cmp-brief mt-12' },
        h(
          'div',
          { class: 'cmp-brief-hd' },
          h('span', { class: 'cmp-brief-title', text: '对比摘要' }),
          h('span', { class: 'badge violet', text: `${cmp.common.length} 种共同货币` }),
        ),
        h(
          'div',
          { class: 'metrics cmp-metrics mt-8' },
          metric('升值', String(ups.length), '种'),
          metric('贬值', String(downs.length), '种'),
          metric('最大升值', topUp ? `${topUp.code} +${fmt(topUp.pct, 2)}%` : '—', ''),
          metric('最大贬值', topDown ? `${topDown.code} ${fmt(topDown.pct, 2)}%` : '—', ''),
        ),
        h('p', { class: 'cmp-brief-text mt-8', text: sentence }),
        resultActions(() => brief, 'MyBench · 快照对比摘要'),
      ),
    );

    const movers = [...cmp.usdChanges].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 8);
    const maxAbs = Math.max(...movers.map((m) => Math.abs(m.pct)), 0.01);
    nodes.push(
      h(
        'div',
        { class: 'row between mt-12' },
        h('span', { class: 'small', text: '相对美元的价值变化' }),
        h('span', {
          class: 'small',
          text:
            cmp.usdChanges.length > movers.length
              ? `共 ${cmp.usdChanges.length} 种 · 显示前 ${movers.length}`
              : `${cmp.usdChanges.length} 种货币`,
        }),
      ),
      h(
        'div',
        { class: 'deltas mt-8' },
        ...movers.map((m) => {
          const up = m.pct >= 0;
          const w = Math.max(3, (Math.abs(m.pct) / maxAbs) * 50);
          return h(
            'div',
            { class: 'delta-row' },
            h('span', { class: 'delta-label' }, h('span', { text: meta(m.code).flag }), h('span', { text: m.code })),
            h('span', { class: 'delta-track' }, h('span', { class: `delta-fill ${up ? 'up' : 'down'}`, style: { width: `${w}%` } })),
            h('span', { class: `delta-val ${up ? 'up' : 'down'}`, text: `${up ? '+' : ''}${fmt(m.pct, 3)}%` }),
          );
        }),
      ),
    );

    cmpBody.replaceChildren(...nodes);
  }

  function refreshCmpPair() {
    if (!refs.cmpPairHost) return;
    refs.cmpPairHost.replaceChildren(pairNode(), seriesNode());
  }

  function pick(which) {
    const codes = Object.keys(RATES).sort((a, b) => (META[a]?.name || a).localeCompare(META[b]?.name || b, 'zh'));
    const ordered = [...QUICK.filter((c) => RATES[c]), ...codes.filter((c) => !QUICK.includes(c))];
    openSheet({
      title: which === 'from' ? '选择源货币' : '选择目标货币',
      sub: `共 ${Object.keys(RATES).length} 种 · ${SNAPSHOT.custom ? '自制快照' : '离线快照'}`,
      placeholder: '搜索货币代码或名称',
      items: ordered.map((c) => ({
        key: c,
        label: `${meta(c).flag}  ${c}`,
        sub: `${meta(c).name} · ${meta(c).region}`,
        active: c === state[which],
      })),
      onPick: (c) => {
        state[which] = c;
        clearActiveSaved();
        refreshPickers();
        update();
        save();
        drawSaved();
      },
    });
  }

  function refreshPickers() {
    refs.fromPicker.replaceChildren(...pickerContent(state.from));
    refs.toPicker.replaceChildren(...pickerContent(state.to));
    refs.amountSuffix.textContent = state.from;
    refs.feeFixedUnit.textContent = state.from;
    refs.feeFixedSym.textContent = state.from;
    refs.feeNetUnit.textContent = state.to;
  }

  function update() {
    const { amount, from, to } = state;
    const cross = rate(from, to);
    const result = amount * cross;

    animateValue(refs.result, result, (v) => fmt(v, 7), 280);
    refs.rateLine.replaceChildren(
      h('span', { text: `1 ${from} = ${fmt(cross, 6)} ${to}` }),
      h('span', { text: `${SNAPSHOT.custom ? '自制' : '快照'} ${SNAPSHOT.date}` }),
    );

    refs.steps.replaceChildren(buildSteps(amount, from, to));
    refs.bars.replaceChildren(barsView(amount, from));
    syncFee();
    refreshCmpPair();

    // 路径图随币种变化重建
    if (refs.flow) refs.flow.innerHTML = flowSvg(from, to);
  }

  drawHistory();
  drawCmp();
  drawMatrix();
  drawSaved();
  setSavedOpen(savedOpen);
  update();
  return () => {};
}
