/* ============================================================
 * views/discount.js — 折扣 / 满减 / 凑单 / 方案对比
 * ============================================================ */

import { h, fmt, fixed, store, clamp, haptic, toast } from '../util.js';
import { parseNumeric } from '../expr.js';
import { calcDiscount, bestOrder, compareDiscounts, reverseDiscount, zheToRate, formatZhe, parseRuleLines } from '../data/discount.js';
import { pageHead, card, notice, defList, metric, resultActions } from '../ui/kit.js';

const COLORS = ['#4ee0ff', '#ff6ec7', '#ffc46b', '#a8ff7a', '#8f7bff', '#ff9d6b', '#6bffd1', '#ff7a8a', '#7ab8ff', '#d18bff'];
const MAX_RULES = 10;
const PRESET_RULES = [
  { name: '6.9折减50', zhe: 6.9, cap: 50 },
  { name: '5折减15', zhe: 5, cap: 15 },
  { name: '6折减20', zhe: 6, cap: 20 },
  { name: '6折减30', zhe: 6, cap: 30 },
  { name: '7折减50', zhe: 7, cap: 50 },
  { name: '7折减80', zhe: 7, cap: 80 },
  { name: '7.5折减50', zhe: 7.5, cap: 50 },
  { name: '8折减50', zhe: 8, cap: 50 },
  { name: '8折减100', zhe: 8, cap: 100 },
  { name: '9折减200', zhe: 9, cap: 200 },
];
const REFERENCE_COUPONS = [
  { name: '9折减100', zhe: 9, cap: 100 },
  { name: '8折减100', zhe: 8, cap: 100 },
  { name: '7折减80', zhe: 7, cap: 80 },
  { name: '6.9折减50', zhe: 6.9, cap: 50 },
  { name: '6折减20', zhe: 6, cap: 20 },
  { name: '5折减15', zhe: 5, cap: 15 },
];
const MAX_REFS = 8;

const DEFAULT_RULES = [
  { id: 'a', name: '方案 A', zhe: 7, cap: 80 },
  { id: 'b', name: '方案 B', zhe: 6, cap: 60 },
];

const state = {
  mode: store.get('discount.mode', 'forward') === 'reverse' ? 'reverse' : 'forward',
  price: Math.max(0, Number(store.get('discount.price', 32)) || 0),
  paid: Math.max(0, Number(store.get('discount.paid', 32)) || 0),
  zhe: clamp(Number(store.get('discount.zhe', 7)) || 0, 0, 10),
  cap: Math.max(0, Number(store.get('discount.cap', 80)) || 0),
  rules: readRules(),
  refs: readRefs(),
  refsOpen: store.get('discount.refsOpen', false) === true,
};

function fallbackName(i) {
  return `方案 ${String.fromCharCode(65 + i)}`;
}

function normalizeRule(rule, i = 0) {
  return {
    id: typeof rule?.id === 'string' && rule.id ? rule.id : `r${Date.now().toString(36)}${i}`,
    name: typeof rule?.name === 'string' && rule.name.trim() ? rule.name.trim().slice(0, 16) : fallbackName(i),
    zhe: clamp(Number(rule?.zhe) || 0, 0, 10),
    cap: Math.max(0, Number(rule?.cap) || 0),
  };
}

function readRules() {
  const saved = store.get('discount.rules', null);
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_RULES.map((r) => ({ ...r }));
  return saved.slice(0, MAX_RULES).map((r, i) => normalizeRule(r, i));
}

function refName(zhe, cap) {
  return `${formatZhe(zheToRate(zhe))}减${fmt(cap, 4)}`;
}

function normalizeRef(ref, i = 0) {
  const zhe = clamp(Number(ref?.zhe) || 0, 0, 10);
  const cap = Math.max(0, Number(ref?.cap) || 0);
  return {
    id: typeof ref?.id === 'string' && ref.id ? ref.id : `rf${Date.now().toString(36)}${i}`,
    name:
      typeof ref?.name === 'string' && ref.name.trim()
        ? ref.name.trim().slice(0, 16)
        : refName(zhe, cap),
    zhe,
    cap,
  };
}

function readRefs() {
  const saved = store.get('discount.refs', null);
  if (!Array.isArray(saved)) return [];
  return saved.slice(0, MAX_REFS).map((r, i) => normalizeRef(r, i));
}

const saveMain = () => {
  store.set('discount.mode', state.mode);
  store.set('discount.price', state.price);
  store.set('discount.paid', state.paid);
  store.set('discount.zhe', state.zhe);
  store.set('discount.cap', state.cap);
};
const saveRules = () => store.set('discount.rules', state.rules.map((r) => ({ ...r })));
const saveRefs = () => store.set('discount.refs', state.refs.map((r) => ({ ...r })));

/** 金额：常规保留两位，极小值回退到有效数字 */
function money(n) {
  if (!Number.isFinite(n)) return '—';
  if (n !== 0 && Math.abs(n) < 0.01) return fmt(n, 4);
  return fixed(n, 2);
}

/** 允许输入算式，例如 100+20 */
function readNumber(el, fallback) {
  const v = parseNumeric(el.value);
  return Number.isFinite(v) ? v : fallback;
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';

  if (params.mode === 'reverse' || params.mode === 'forward') state.mode = params.mode;
  if (params.price != null) {
    const v = Number(params.price);
    if (Number.isFinite(v) && v >= 0) state.price = v;
  }
  if (params.paid != null) {
    const v = Number(params.paid);
    if (Number.isFinite(v) && v >= 0) {
      state.paid = v;
      if (params.mode == null) state.mode = 'reverse';
    }
  }
  if (params.zhe != null) {
    const v = Number(params.zhe);
    if (Number.isFinite(v)) state.zhe = clamp(v, 0, 10);
  }
  if (params.cap != null) {
    const v = Number(params.cap);
    if (Number.isFinite(v) && v >= 0) state.cap = v;
  }
  saveMain();

  const refs = {};

  /* ---- 输入 ---- */
  const priceInput = h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: String(state.price),
    'aria-label': '商品原价',
    autocomplete: 'off',
    title: '支持算式，例如 200+30',
    oninput: (e) => {
      const v = readNumber(e.target, state.price);
      if (v < 0) return;
      state.price = v;
      drawMain();
      syncCompare();
      saveMain();
    },
    onblur: (e) => {
      const v = readNumber(e.target, state.price);
      state.price = Math.max(0, v);
      e.target.value = String(Number(state.price.toPrecision(12)));
      drawMain();
      syncCompare();
      saveMain();
    },
    onfocus: (e) => e.target.select(),
  });

  const paidInput = h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: String(state.paid),
    'aria-label': '券后价（实付金额）',
    autocomplete: 'off',
    title: '支持算式，例如 32+8',
    oninput: (e) => {
      const v = readNumber(e.target, state.paid);
      if (v < 0) return;
      state.paid = v;
      drawMain();
      syncCompare();
      saveMain();
    },
    onblur: (e) => {
      state.paid = Math.max(0, readNumber(e.target, state.paid));
      e.target.value = String(Number(state.paid.toPrecision(12)));
      drawMain();
      syncCompare();
      saveMain();
    },
    onfocus: (e) => e.target.select(),
  });

  const zheInput = h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: String(state.zhe),
    'aria-label': '折扣，单位折',
    autocomplete: 'off',
    oninput: (e) => {
      const v = readNumber(e.target, state.zhe);
      if (v < 0 || v > 10) return;
      state.zhe = v;
      drawMain();
      saveMain();
    },
    onblur: (e) => {
      state.zhe = clamp(readNumber(e.target, state.zhe), 0, 10);
      e.target.value = String(Number(state.zhe.toPrecision(12)));
      drawMain();
      saveMain();
    },
    onfocus: (e) => e.target.select(),
  });

  const capInput = h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: String(state.cap),
    'aria-label': '最高优惠金额',
    autocomplete: 'off',
    oninput: (e) => {
      const v = readNumber(e.target, state.cap);
      if (v < 0) return;
      state.cap = v;
      drawMain();
      saveMain();
    },
    onblur: (e) => {
      state.cap = Math.max(0, readNumber(e.target, state.cap));
      e.target.value = String(Number(state.cap.toPrecision(12)));
      drawMain();
      saveMain();
    },
    onfocus: (e) => e.target.select(),
  });

  /* ---- 结果节点 ---- */
  refs.payable = h('div', { class: 'result-value', text: '0' });
  refs.meta = h('div', { class: 'result-meta' });
  refs.bar = h('div', { class: 'disc-bar' });
  refs.metrics = h('div', { class: 'metrics mt-12' });
  refs.steps = h('div', {});
  refs.capBox = h('div', {});
  refs.bestBox = h('div', {});
  refs.defs = h('div', {});

  const priceRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '商品原价'),
    h('span', { class: 'field' }, priceInput, h('span', { class: 'field-unit', text: '元' })),
  );
  const paidRow = h(
    'label',
    { class: 'form-row' },
    h('span', { class: 'form-label' }, '券后价'),
    h('span', { class: 'field' }, paidInput, h('span', { class: 'field-unit', text: '元' })),
  );
  const zheLabel = h('span', { class: 'form-label' }, '折扣');
  const capLabel = h('span', { class: 'form-label' }, '最多减');
  const zheRow = h(
    'label',
    { class: 'form-row' },
    zheLabel,
    h('span', { class: 'field' }, zheInput, h('span', { class: 'field-unit', text: '折' })),
  );
  const capRow = h(
    'label',
    { class: 'form-row' },
    capLabel,
    h('span', { class: 'field' }, capInput, h('span', { class: 'field-unit', text: '元' })),
  );

  const modeSeg = h(
    'div',
    { class: 'seg', role: 'group', 'aria-label': '折扣计算方向' },
    ...[
      ['forward', '按原价算'],
      ['reverse', '按券后价反推'],
    ].map(([mode, label]) =>
      h('button', {
        class: 'seg-btn',
        type: 'button',
        dataset: { mode },
        'aria-pressed': String(state.mode === mode),
        text: label,
        onclick: () => {
          if (state.mode === mode) return;
          state.mode = mode;
          saveMain();
          drawMode();
          drawMain();
          syncCompare();
          haptic(5);
        },
      }),
    ),
  );

  const resultCard = card(
    { title: '折扣计算', note: '7 折 = 支付 70%', delay: 0, glow: true },
    modeSeg,
    h('div', { class: 'form-grid mt-12' }, priceRow, paidRow, zheRow, capRow),
    h('div', { class: 'result' }, refs.payable, refs.meta),
    refs.bar,
    refs.metrics,
    refs.capBox,
    resultActions(() => {
      const rate = zheToRate(state.zhe);
      const b = bestOrder({ rate, cap: state.cap });
      if (state.mode === 'reverse') {
        const rev = reverseDiscount({ payable: state.paid, rate, cap: state.cap });
        if (!rev.valid) return '0 折时券后价恒为 0，无法反推出唯一原价。';
        const d = calcDiscount({ price: rev.price, rate, cap: state.cap });
        return [
          `反推原价 ${money(rev.price)} 元`,
          `券后价 ${money(rev.payable)} 元 · ${formatZhe(rate)} · 最多减 ${money(state.cap)} 元`,
          `优惠 ${money(d.discount)} 元（${fmt(d.savingPct, 3)}%）`,
          `实际折扣 ${formatZhe(d.effectiveRate)}`,
          b.valid ? `临界价 ${money(b.threshold)} 元（成交 ${money(b.payable)} 元）` : '无封顶',
        ].join('\n');
      }
      const d = calcDiscount({ price: state.price, rate, cap: state.cap });
      return [
        `成交价 ${money(d.payable)} 元`,
        `原价 ${money(d.price)} 元 · ${formatZhe(d.rate)} · 最多减 ${money(d.cap)} 元`,
        `优惠 ${money(d.discount)} 元（${fmt(d.savingPct, 3)}%）`,
        `实际折扣 ${formatZhe(d.effectiveRate)}`,
        b.valid ? `临界价 ${money(b.threshold)} 元（成交 ${money(b.payable)} 元）` : '无封顶',
      ].join('\n');
    }, 'MyBench · 折扣计算'),
  );

  const resultNote = resultCard.querySelector('.card-note');

  const bestCard = card({ title: '最优凑单', note: '优惠封顶点', delay: 1 }, refs.bestBox);
  const bestTitle = bestCard.querySelector('.card-title');
  const bestNote = bestCard.querySelector('.card-note');
  const rulesBox = h('div', {});
  const importBox = h('div', {});
  const chartBox = h('div', {});
  const compareIntro = h('p', { class: 'small' });
  const compareCard = card(
    { title: '方案对比', note: `最多 ${MAX_RULES} 条 · 可改名`, delay: 2 },
    compareIntro,
    rulesBox,
    importBox,
    chartBox,
  );
  const compareTitle = compareCard.querySelector('.card-title');

  const explainCard = card(
    { title: '计算依据', badge: '逐步可复算', delay: 3 },
    refs.steps,
    h('div', { class: 'mt-12' }, refs.defs),
  );

  root.append(
    pageHead({
      kicker: 'Discount · 折扣',
      title: '把优惠<em>算到分</em>',
      desc: '7 折是支付 70%，最多减是优惠封顶。知道原价就算成交价，知道券后价就反推原价，再比较换券后的价格。',
    }),
    resultCard,
    bestCard,
    compareCard,
    explainCard,
  );

  /* ---- 单笔计算 ---- */
  function drawMode() {
    const reverse = state.mode === 'reverse';
    priceRow.hidden = reverse;
    paidRow.hidden = !reverse;
    zheLabel.textContent = reverse ? '券折扣' : '折扣';
    capLabel.textContent = reverse ? '券最多减' : '最多减';
    if (resultNote) resultNote.textContent = reverse ? '券后价 → 原价' : '7 折 = 支付 70%';
    if (bestTitle?.lastChild) {
      bestTitle.lastChild.textContent = reverse ? '参考券券后价' : '最优凑单';
    }
    if (bestNote) {
      bestNote.textContent = reverse ? '按反推原价自动算' : '优惠封顶点';
    }
    for (const btn of modeSeg.children) {
      const on = btn.dataset.mode === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function currentPrice() {
    if (state.mode !== 'reverse') return state.price;
    const rev = reverseDiscount({ payable: state.paid, rate: zheToRate(state.zhe), cap: state.cap });
    return Number.isFinite(rev.price) ? rev.price : 0;
  }

  /** 反推后用一组常见券 + 自定义券直接给出券后价，按价格从低到高排序 */
  function referenceRows(price) {
    const rate = zheToRate(state.zhe);
    const key = (zhe, cap) => `${Number(zheToRate(zhe)).toFixed(6)}|${Number(cap).toFixed(6)}`;
    const list = REFERENCE_COUPONS.map((r) => ({ ...r, custom: false }));
    const seen = new Set(list.map((r) => key(r.zhe, r.cap)));

    if (!seen.has(key(state.zhe, state.cap))) {
      list.push({
        name: refName(state.zhe, state.cap),
        zhe: state.zhe,
        cap: state.cap,
        custom: false,
      });
      seen.add(key(state.zhe, state.cap));
    }

    for (const ref of state.refs) {
      const k = key(ref.zhe, ref.cap);
      if (seen.has(k)) continue;
      list.push({ ...ref, custom: true });
      seen.add(k);
    }

    return list
      .map((r) => {
        const itemRate = zheToRate(r.zhe);
        return {
          ...r,
          rate: itemRate,
          result: calcDiscount({ price, rate: itemRate, cap: r.cap }),
          best: bestOrder({ rate: itemRate, cap: r.cap }),
        };
      })
      .sort((a, b) => a.result.payable - b.result.payable);
  }

  /** 把用户输入追加为参考券 */
  function addRef(inputZhe, inputCap) {
    const zhe = readNumber(inputZhe, NaN);
    const cap = readNumber(inputCap, 0);
    if (!Number.isFinite(zhe) || zhe < 0 || zhe > 10) {
      toast('请输入 0–10 之间的折扣');
      return;
    }
    if (!Number.isFinite(cap) || cap < 0) {
      toast('最多减不能为负数');
      return;
    }
    if (state.refs.length >= MAX_REFS) {
      toast(`自定义参考券最多 ${MAX_REFS} 张`);
      return;
    }
    const key = (z, c) => `${Number(zheToRate(z)).toFixed(6)}|${Number(c).toFixed(6)}`;
    const k = key(zhe, cap);
    const exists =
      REFERENCE_COUPONS.some((r) => key(r.zhe, r.cap) === k) ||
      key(state.zhe, state.cap) === k ||
      state.refs.some((r) => key(r.zhe, r.cap) === k);
    if (exists) {
      toast('这张参考券已经在列表里了');
      return;
    }
    state.refs.push(normalizeRef({ zhe, cap, id: `rf${Date.now().toString(36)}${state.refs.length}` }));
    saveRefs();
    drawMain();
    haptic(6);
    toast('已添加参考券');
  }

  const stepRow = ([tag, label, eq]) =>
    h(
      'div',
      { class: 'step' },
      h(
        'div',
        {},
        h('div', { class: 'step-tag', text: tag }),
        h('div', { class: 'step-text', text: label }),
        h('code', { class: 'eq', text: eq }),
      ),
    );

  function drawMain() {
    const rate = zheToRate(state.zhe);
    const reverse = state.mode === 'reverse';
    const rev = reverse ? reverseDiscount({ payable: state.paid, rate, cap: state.cap }) : null;
    const price = rev ? rev.price : state.price;
    const d = calcDiscount({ price, rate, cap: state.cap });
    const b = bestOrder({ rate, cap: state.cap });
    const valid = Number.isFinite(price) && Number.isFinite(d.payable);

    refs.payable.textContent = valid ? money(reverse ? price : d.payable) : '—';
    refs.meta.replaceChildren(
      h('span', { text: reverse ? '原价 · 元' : '成交价 · 元' }),
      h('span', {
        text: !valid
          ? '0 折时券后价恒为 0，无法反推出唯一原价'
          : reverse
            ? `券后价 ${money(rev.payable)} = 原价 ${money(price)} × ${formatZhe(rate)}`
            : `原价 ${money(d.price)} − 优惠 ${money(d.discount)}`,
      }),
    );

    const payPct = valid && d.price > 0 ? clamp((d.payable / d.price) * 100, 0, 100) : 0;
    const savePct = valid && d.price > 0 ? clamp((d.discount / d.price) * 100, 0, 100) : 0;
    refs.bar.replaceChildren(
      h('span', { class: 'disc-fill', style: { width: `${payPct}%` } }),
      h('span', { class: 'disc-save', style: { width: `${savePct}%` } }),
    );

    refs.metrics.replaceChildren(
      metric('优惠金额', valid ? money(d.discount) : '—', valid ? '元' : ''),
      metric('实际折扣', valid && d.price > 0 ? formatZhe(d.effectiveRate) : '—', ''),
      metric('节省比例', valid ? `${fmt(d.savingPct, 3)}%` : '—', ''),
    );

    // 封顶进度
    if (!valid) {
      refs.capBox.replaceChildren();
    } else if (d.cap > 0) {
      const ratio = clamp((d.nominal / d.cap) * 100, 0, 100);
      refs.capBox.replaceChildren(
        h(
          'div',
          { class: 'cap-row mt-12' },
          h('span', { class: 'cap-label', text: d.capped ? '优惠已封顶' : '优惠进度' }),
          h('span', { class: 'cap-num', text: `${money(Math.min(d.nominal, d.cap))} / ${money(d.cap)} 元` }),
        ),
        h('div', { class: 'cap-track mt-8' }, h('span', { class: 'cap-fill', style: { width: `${ratio}%` } })),
      );
    } else {
      refs.capBox.replaceChildren(
        h('p', { class: 'small mt-12', text: '未设置最多减：优惠不封顶，任何金额都按名义折扣结算。' }),
      );
    }

    // 最优凑单 / 反推后的参考券
    if (!valid) {
      refs.bestBox.replaceChildren(
        notice('0 折时券后价恒为 0，任何原价都成立，无法反推唯一原价。请把折扣调高。'),
      );
    } else if (reverse) {
      const rows = referenceRows(price);
      const lowest = rows[0];
      const open = state.refsOpen;
      const zheIn = h('input', {
        type: 'text',
        inputmode: 'decimal',
        placeholder: '折扣',
        'aria-label': '新参考券折扣',
        autocomplete: 'off',
      });
      const capIn = h('input', {
        type: 'text',
        inputmode: 'decimal',
        placeholder: '金额',
        'aria-label': '新参考券最多减',
        autocomplete: 'off',
      });
      const submit = () => addRef(zheIn, capIn);
      for (const el of [zheIn, capIn]) {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        });
      }
      refs.bestBox.replaceChildren(
        h(
          'button',
          {
            class: `ref-fold ${open ? 'open' : ''}`.trim(),
            type: 'button',
            'aria-expanded': String(open),
            onclick: () => {
              state.refsOpen = !state.refsOpen;
              store.set('discount.refsOpen', state.refsOpen);
              drawMain();
              haptic(5);
            },
          },
          h(
            'span',
            { class: 'ref-fold-main' },
            h('span', { class: 'ref-fold-title', text: '参考券明细' }),
            h('span', { class: 'ref-fold-count', text: `${rows.length} 张` }),
          ),
          h(
            'span',
            { class: 'ref-fold-sum' },
            h('span', { text: `最低 ${money(lowest.result.payable)} 元` }),
            h('span', { class: 'ref-fold-chevron', 'aria-hidden': 'true' }),
          ),
        ),
        open
          ? h(
              'div',
              { class: 'ref-body' },
        h(
          'div',
          { class: 'rule-list' },
          ...rows.map((r, i) => {
            const isBest = Math.abs(r.result.payable - lowest.result.payable) < 1e-9;
            const isCurrent =
              Math.abs(zheToRate(r.zhe) - rate) < 1e-9 && Math.abs(r.cap - state.cap) < 1e-9;
            const opt = r.best.valid
              ? [
                  h(
                    'span',
                    { class: 'ref-opt-item' },
                    '最佳使用金额 ',
                    h('b', { text: money(r.best.threshold) }),
                    ' 元',
                  ),
                  h(
                    'span',
                    { class: 'ref-opt-item' },
                    '最佳券后价 ',
                    h('b', { text: money(r.best.payable) }),
                    ' 元',
                  ),
                ]
              : [
                  h('span', {
                    class: 'ref-opt-item',
                    text:
                      r.rate >= 1
                        ? '10 折无优惠，券后价即原价'
                        : '不封顶，没有最佳使用金额',
                  }),
                ];
            return h(
              'div',
              {
                class: `rule-row ${isBest ? 'best' : ''}`.trim(),
                style: { '--rule-color': COLORS[i % COLORS.length] },
              },
              h(
                'div',
                { class: 'rule-hd' },
                h('span', { class: 'rule-name' }, h('span', { class: 'rule-dot' }), r.name),
                isCurrent ? h('span', { class: 'badge', text: '当前券' }) : null,
                isBest ? h('span', { class: 'badge violet', text: '最省' }) : null,
                h('b', { class: 'rule-pay', text: money(r.result.payable) }),
                r.custom
                  ? h('button', {
                      class: 'ref-del',
                      type: 'button',
                      'aria-label': `删除参考券 ${r.name}`,
                      title: '删除这张参考券',
                      text: '×',
                      onclick: () => {
                        state.refs = state.refs.filter((x) => x.id !== r.id);
                        saveRefs();
                        drawMain();
                        haptic(5);
                        toast('已删除参考券');
                      },
                    })
                  : null,
              ),
              h('div', { class: 'rule-calc', text: ruleCalcText(price, r) }),
              h('div', { class: 'ref-opt' }, ...opt),
            );
          }),
        ),
        h('p', {
          class: 'small mt-8',
          text: `按反推原价 ${money(price)} 元计算，已按券后价从低到高排序。每行还给出「最佳使用金额」（优惠刚好拿满的原价）和「最佳券后价」（此时到手价）。`,
        }),
        h(
          'div',
          { class: 'ref-add-hd mt-12' },
          h('span', { class: 'small', text: `追加参考券（${state.refs.length}/${MAX_REFS}）` }),
          state.refs.length
            ? h('button', {
                class: 'rule-reset',
                type: 'button',
                text: '清空自定义',
                onclick: () => {
                  state.refs = [];
                  saveRefs();
                  drawMain();
                  haptic(5);
                  toast('已清空自定义参考券');
                },
              })
            : null,
        ),
        h(
          'div',
          { class: 'ref-add' },
          h('label', { class: 'rule-field' }, zheIn, h('span', { text: '折' })),
          h(
            'label',
            { class: 'rule-field wide' },
            h('span', { class: 'rule-pre', text: '减' }),
            capIn,
            h('span', { text: '元' }),
          ),
          h('button', {
            class: 'btn sm ghost ref-add-btn',
            type: 'button',
            text: '+ 添加',
            onclick: submit,
          }),
        ),
            )
          : null,
      );
    } else if (b.valid) {
      const atThreshold = Math.abs(d.price - b.threshold) < 1e-9;
      const maxP = Math.max(d.price, b.threshold) || 1;
      const nowPct = clamp((d.price / maxP) * 100, 0, 100);
      const markPct = clamp((b.threshold / maxP) * 100, 0, 100);
      let tip = '';
      if (atThreshold) {
        tip = `正好踩在临界价上：优惠拿满 ${money(b.saving)} 元，成交 ${money(b.payable)} 元，实际仍是 ${formatZhe(rate)}。`;
      } else if (d.price < b.threshold) {
        tip = reverse
          ? `反推原价 ${money(d.price)} 元低于封顶点 ${money(b.threshold)} 元，优惠按 ${formatZhe(rate)} 计算；原价达到 ${money(b.threshold)} 元时优惠固定 ${money(b.saving)} 元。`
          : `再加 ${money(d.gap)} 元到 ${money(b.threshold)} 元，就能把 ${money(b.saving)} 元优惠拿满；此时成交 ${money(b.payable)} 元。`;
      } else {
        tip = reverse
          ? `反推原价 ${money(d.price)} 元已超过封顶点 ${money(b.threshold)} 元，优惠固定 ${money(b.saving)} 元，多出的 ${money(d.overflow)} 元不参与折扣。`
          : `已超过临界价 ${money(d.overflow)} 元；超出部分不参与折扣，实际折扣被稀释到 ${formatZhe(d.effectiveRate)}。`;
      }
      refs.bestBox.replaceChildren(
        h(
          'div',
          { class: 'metrics mt-12' },
          metric('临界价', money(b.threshold), '元'),
          metric('此时成交', money(b.payable), '元'),
          metric('最大优惠', money(b.saving), '元'),
        ),
        h(
          'div',
          { class: 'range mt-12' },
          h('div', { class: 'range-track' }, h('span', { class: 'range-fill', style: { width: `${nowPct}%` } }), h('span', { class: 'range-mark', style: { left: `${markPct}%` } })),
          h(
            'div',
            { class: 'range-labels' },
            h('span', { text: `当前 ${money(d.price)}` }),
            h('span', { text: `临界 ${money(b.threshold)}` }),
          ),
        ),
        h('p', { class: 'best-tip mt-8', text: tip }),
        h('p', {
          class: 'small mt-8',
          text: '原价不超过临界价时，实际折扣始终等于名义折扣；刚好到达临界价时优惠最大。超过后，多出的金额按原价计算。',
        }),
      );
    } else {
      refs.bestBox.replaceChildren(
        notice(
          state.cap <= 0
            ? `未设置最多减，优惠不封顶，任何金额都按 ${formatZhe(rate)} 结算。`
            : '10 折没有优惠，把折扣调低才有计算意义。',
        ),
      );
    }

    // 计算依据
    if (!valid) {
      refs.steps.replaceChildren(
        notice('0 折无法反推原价：券后价金额恒为 0，任何原价都满足。'),
      );
      refs.defs.replaceChildren(
        defList([['0 折', '券后价金额恒为 0，任何原价都满足，无法反推唯一原价']]),
      );
    } else if (reverse) {
      const boundaryText = Number.isFinite(rev.boundary) ? money(rev.boundary) : '∞';
      const capped = rev.capped;
      const capCheck = rev.cap > 0
        ? `${money(rev.nominal)} ${capped ? `≥ ${money(rev.cap)}，优惠取 ${money(rev.cap)}` : `≤ ${money(rev.cap)}，优惠取 ${money(rev.nominal)}`}`
        : `${money(rev.nominal)}（未封顶）`;
      refs.steps.replaceChildren(
        h(
          'div',
          { class: 'steps' },
          ...[
            [
              '①',
              '判断区间',
              rev.cap > 0
                ? `券后价 ${money(rev.payable)} ${capped ? '≥' : '<'} 临界成交价 ${boundaryText} → 优惠${capped ? '已封顶' : '未封顶'}`
                : '未设置最多减 → 优惠不封顶',
            ],
            [
              '②',
              '反推原价',
              capped
                ? `原价 = 券后价 + 最多减 = ${money(rev.payable)} + ${money(rev.cap)} = ${money(rev.price)}`
                : `原价 = 券后价 ÷ 折扣 = ${money(rev.payable)} ÷ ${fmt(rate, 4)} = ${money(rev.price)}`,
            ],
            [
              '③',
              '校验成交',
              `原价 × (1 − 折扣) = ${capCheck}；成交 ${money(rev.price)} − ${money(rev.discount)} = ${money(rev.payable)}`,
            ],
          ].map(stepRow),
        ),
      );

      const defsRows = [
        [
          '反推原价',
          rev.capped
            ? `券后价 + 最多减 = ${money(rev.payable)} + ${money(rev.cap)} = ${money(rev.price)} 元`
            : `券后价 ÷ 折扣 = ${money(rev.payable)} ÷ ${fmt(rate, 4)} = ${money(rev.price)} 元`,
        ],
        ['反推区间', `券后价 ≤ ${boundaryText} 元时优惠未封顶；超过后原价 = 券后价 + 最多减`],
        [formatZhe(rate), `支付原价的 ${fmt(rate * 100, 3)}%，也就是优惠 ${fmt((1 - rate) * 100, 3)}%`],
        ['临界价', d.cap > 0 && rate < 1 ? `${money(d.cap)} ÷ (1 − ${fmt(rate, 4)}) = ${money(d.cap / (1 - rate))} 元` : '没有封顶，临界价不存在'],
      ];
      refs.defs.replaceChildren(defList(defsRows));
    } else {
      const capStep = d.cap > 0
        ? `min(${money(d.nominal)}, ${money(d.cap)}) = ${money(d.discount)}`
        : `${money(d.nominal)}（未封顶）`;
      refs.steps.replaceChildren(
        h(
          'div',
          { class: 'steps' },
          ...[
            ['①', '名义优惠', `原价 × (1 − 折扣) = ${money(d.price)} × (1 − ${fmt(d.rate, 4)}) = ${money(d.nominal)}`],
            ['②', '封顶', `min(名义优惠, 最多减) = ${capStep}`],
            ['③', '成交价', `原价 − 优惠 = ${money(d.price)} − ${money(d.discount)} = ${money(d.payable)}`],
          ].map(stepRow),
        ),
      );

      refs.defs.replaceChildren(
        defList([
          [formatZhe(rate), `支付原价的 ${fmt(rate * 100, 3)}%，也就是优惠 ${fmt((1 - rate) * 100, 3)}%`],
          [
            d.cap > 0 ? `最多减 ${money(d.cap)}` : '未封顶',
            d.cap > 0
              ? `优惠金额最多 ${money(d.cap)} 元；名义优惠超过 ${money(d.cap)} 时只减 ${money(d.cap)}`
              : '优惠不封顶，任何金额都按名义折扣结算',
          ],
          ['临界价', d.cap > 0 && rate < 1 ? `${money(d.cap)} ÷ (1 − ${fmt(rate, 4)}) = ${money(d.cap / (1 - rate))} 元` : '没有封顶，临界价不存在'],
          ['超过临界价', '超出部分按原价计算，实际折扣会高于名义折扣（更不划算）'],
        ]),
      );
    }
  }

  /* ---- 方案对比 ---- */
  function ruleCalcText(price, row) {
    const result = row.result;
    const pct = fmt((1 - result.rate) * 100, 3);
    const nominal = money(result.nominal);
    const pay = money(result.payable);
    if (result.cap > 0) {
      return result.capped
        ? `${money(price)} × ${pct}% = ${nominal} ≥ 上限 ${money(result.cap)} → 实减 ${money(result.cap)} → ${pay} 元`
        : `${money(price)} × ${pct}% = ${nominal} ≤ 上限 ${money(result.cap)} → ${pay} 元`;
    }
    return `${money(price)} × ${pct}% = ${nominal} → ${pay} 元`;
  }

  function syncCompare() {
    const price = currentPrice();
    const rows = compareDiscounts(
      price,
      state.rules.map((r, i) => ({ name: r.name || fallbackName(i), rate: zheToRate(r.zhe), cap: r.cap })),
    );

    for (let i = 0; i < refs.ruleRows.length; i++) {
      const row = refs.ruleRows[i];
      const data = rows[i];
      if (!data) continue;
      row.pay.textContent = money(data.result.payable);
      row.eff.textContent = `实际 ${formatZhe(data.result.effectiveRate)} · 省 ${money(data.result.discount)}`;
      row.calc.textContent = ruleCalcText(price, data);
      row.best.hidden = !data.best;
      row.root.classList.toggle('best', data.best);
    }

    compareIntro.textContent =
      state.mode === 'reverse'
        ? `同一件商品：反推原价 ${money(price)} 元。下面每张券的成交价与算式都按这个原价计算。`
        : '每条的折扣、最多减和名称都能改，成交价会立即重算；如果知道的是券后价，切到「按券后价反推」先算原价。曲线越低越划算。';
    if (compareTitle?.lastChild) {
      compareTitle.lastChild.textContent = state.mode === 'reverse' ? '换券对比' : '方案对比';
    }

    chartBox.replaceChildren(...(state.rules.length > 1 ? [compareChart(rows, price)] : []));
  }

  function makeId() {
    return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  function uniqueName() {
    const used = new Set(state.rules.map((r) => r.name));
    for (let i = 0; i < 26; i++) {
      if (!used.has(fallbackName(i))) return fallbackName(i);
    }
    return `方案 ${state.rules.length + 1}`;
  }

  function addRule(rule) {
    if (state.rules.length >= MAX_RULES) {
      toast(`最多 ${MAX_RULES} 条方案`);
      return;
    }
    state.rules.push(
      normalizeRule({ ...rule, id: makeId(), name: rule.name || uniqueName() }, state.rules.length),
    );
    saveRules();
    buildRules();
    syncCompare();
    haptic(6);
  }

  function buildImport() {
    const presetChips = PRESET_RULES.map((preset) =>
      h('button', {
        class: 'preset-chip',
        type: 'button',
        text: preset.name,
        title: `添加 ${formatZhe(zheToRate(preset.zhe))} / 减 ${preset.cap} 元`,
        onclick: () => addRule(preset),
      }),
    );

    const paste = h('textarea', {
      class: 'rule-paste',
      rows: 3,
      spellcheck: 'false',
      'aria-label': '批量导入折扣规则',
      placeholder: '每行一条，例如：\n6折 减20\n7折 最多减80\n也可以直接粘贴整张表格',
    });

    const parseBtn = h('button', {
      class: 'btn sm ghost',
      type: 'button',
      text: '解析并替换',
      onclick: () => {
        const parsed = parseRuleLines(paste.value, MAX_RULES);
        if (!parsed.length) {
          toast('没有识别到规则，试试「6折 减20」');
          return;
        }
        state.rules = parsed.map((r, i) => normalizeRule({ ...r, id: makeId() }, i));
        saveRules();
        buildRules();
        syncCompare();
        haptic(8);
        toast(`已导入 ${state.rules.length} 条规则`);
      },
    });

    const loadAll = h('button', {
      class: 'btn sm ghost',
      type: 'button',
      text: `载入示例 ${Math.min(PRESET_RULES.length, MAX_RULES)} 条`,
      onclick: () => {
        state.rules = PRESET_RULES.slice(0, MAX_RULES).map((r, i) =>
          normalizeRule({ ...r, id: makeId() }, i),
        );
        saveRules();
        buildRules();
        syncCompare();
        haptic(8);
        toast(`已载入 ${state.rules.length} 条规则`);
      },
    });

    importBox.replaceChildren(
      h(
        'div',
        { class: 'rule-tools mt-12' },
        h('div', { class: 'rule-tools-hd' }, h('span', { text: '快速添加' }), loadAll),
        h('div', { class: 'preset-row' }, ...presetChips),
      ),
      h(
        'details',
        { class: 'rule-import mt-12' },
        h('summary', { text: '批量导入 / 粘贴表格' }),
        paste,
        h(
          'div',
          { class: 'rule-import-actions' },
          h('span', { class: 'small', text: '支持「6折 减20」「6 20」与表格行，最多 10 条。' }),
          parseBtn,
        ),
      ),
    );
  }

  function buildRules() {
    refs.ruleRows = [];
    const rows = state.rules.map((rule, i) => {
      const name = h('input', {
        class: 'rule-name-input',
        type: 'text',
        value: rule.name,
        maxlength: 16,
        autocomplete: 'off',
        'aria-label': `第 ${i + 1} 条方案名称`,
        oninput: (e) => {
          rule.name = e.target.value.slice(0, 16);
          saveRules();
          syncCompare();
        },
        onblur: (e) => {
          const v = e.target.value.trim().slice(0, 16);
          rule.name = v || fallbackName(i);
          e.target.value = rule.name;
          saveRules();
          syncCompare();
        },
      });

      const zhe = h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: String(rule.zhe),
        'aria-label': `${rule.name || fallbackName(i)} 折扣`,
        autocomplete: 'off',
        oninput: (e) => {
          const v = readNumber(e.target, rule.zhe);
          if (v < 0 || v > 10) return;
          rule.zhe = v;
          saveRules();
          syncCompare();
        },
        onblur: (e) => {
          rule.zhe = clamp(readNumber(e.target, rule.zhe), 0, 10);
          e.target.value = String(Number(rule.zhe.toPrecision(12)));
          saveRules();
          syncCompare();
        },
        onfocus: (e) => e.target.select(),
      });
      const cap = h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: String(rule.cap),
        'aria-label': `${rule.name || fallbackName(i)} 最多减`,
        autocomplete: 'off',
        oninput: (e) => {
          const v = readNumber(e.target, rule.cap);
          if (v < 0) return;
          rule.cap = v;
          saveRules();
          syncCompare();
        },
        onblur: (e) => {
          rule.cap = Math.max(0, readNumber(e.target, rule.cap));
          e.target.value = String(Number(rule.cap.toPrecision(12)));
          saveRules();
          syncCompare();
        },
        onfocus: (e) => e.target.select(),
      });

      const pay = h('b', { class: 'rule-pay', text: '—' });
      const eff = h('span', { class: 'rule-eff', text: '' });
      const calc = h('div', { class: 'rule-calc', text: '' });
      const best = h('span', { class: 'badge violet rule-best', text: '最省', hidden: true });

      const del = h('button', {
        class: 'rule-del',
        type: 'button',
        'aria-label': `删除${rule.name || fallbackName(i)}`,
        text: '✕',
        onclick: () => {
          if (state.rules.length <= 1) return;
          state.rules.splice(i, 1);
          saveRules();
          buildRules();
          syncCompare();
          haptic(6);
        },
      });

      const rootRow = h(
        'div',
        { class: 'rule-row', style: { '--rule-color': COLORS[i % COLORS.length] } },
        h(
          'div',
          { class: 'rule-hd' },
          h('span', { class: 'rule-name' }, h('span', { class: 'rule-dot' }), name),
          best,
          del,
        ),
        h(
          'div',
          { class: 'rule-edit' },
          h('label', { class: 'rule-field' }, zhe, h('span', { text: '折' })),
          h('label', { class: 'rule-field wide' }, h('span', { class: 'rule-pre', text: '减' }), cap, h('span', { text: '元' })),
          h('div', { class: 'rule-out' }, pay, eff),
        ),
        calc,
      );

      refs.ruleRows.push({ root: rootRow, pay, eff, calc, best });
      return rootRow;
    });

    const add = h('button', {
      class: 'btn sm ghost rule-add',
      type: 'button',
      text: '+ 添加方案',
      disabled: state.rules.length >= MAX_RULES,
      onclick: () => {
        if (state.rules.length >= MAX_RULES) return;
        state.rules.push(
          normalizeRule({ id: makeId(), name: uniqueName(), zhe: 8, cap: 0 }, state.rules.length),
        );
        saveRules();
        buildRules();
        syncCompare();
        haptic(6);
      },
    });

    const reset = h('button', {
      class: 'rule-reset',
      type: 'button',
      text: '恢复默认',
      onclick: () => {
        state.rules = DEFAULT_RULES.map((r, i) => normalizeRule({ ...r, id: makeId() }, i));
        saveRules();
        buildRules();
        syncCompare();
        haptic(6);
        toast('已恢复默认方案');
      },
    });

    rulesBox.replaceChildren(
      h(
        'div',
        { class: 'rule-bar mt-12' },
        h('span', { class: 'rule-count', text: `${state.rules.length} / ${MAX_RULES} 条` }),
        reset,
      ),
      h('div', { class: 'rule-list' }, ...rows),
      add,
    );
  }

  function compareChart(rows, price) {
    const W = 320;
    const H = 150;
    const padL = 8;
    const padR = 10;
    const padT = 16;
    const padB = 24;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const thresholds = rows.map((r) => r.result.threshold).filter((t) => Number.isFinite(t));
    // 横轴聚焦在「当前原价」和最早出现的封顶点附近；否则一条大额规则会把整张图压扁。
    const pMax = Math.max(price * 1.6, thresholds.length ? Math.min(...thresholds) * 1.15 : 0, 10);
    const yMax = Math.max(...rows.map((r) => calcDiscount({ price: pMax, rate: r.rate, cap: r.cap }).payable), 1);
    const x = (p) => padL + (p / pMax) * innerW;
    const y = (v) => padT + innerH - (v / yMax) * innerH;

    const lines = rows.map((r, i) => {
      const t = r.result.threshold;
      const pts = [[0, 0]];
      if (Number.isFinite(t) && t > 0 && t < pMax) pts.push([t, calcDiscount({ price: t, rate: r.rate, cap: r.cap }).payable]);
      pts.push([pMax, calcDiscount({ price: pMax, rate: r.rate, cap: r.cap }).payable]);
      const poly = pts.map(([p, v]) => `${x(p).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const cy = y(r.result.payable);
      const bend = Number.isFinite(t) && t > 0 && t < pMax
        ? `<circle cx="${x(t).toFixed(1)}" cy="${y(calcDiscount({ price: t, rate: r.rate, cap: r.cap }).payable).toFixed(1)}" r="1.8" fill="${COLORS[i % COLORS.length]}" opacity="0.55"/>`
        : '';
      return `
        <polyline points="${poly}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>
        ${bend}
        <circle cx="${x(price).toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#0a1020" stroke="${COLORS[i % COLORS.length]}" stroke-width="1.6"/>`;
    }).join('');

    const px = x(price);
    const labelAnchor = px < W * 0.22 ? 'start' : px > W * 0.78 ? 'end' : 'middle';
    const labelX = px < W * 0.22 ? padL : px > W * 0.78 ? W - padR : px;
    const svg = `
      <svg class="rule-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="各方案成交价随原价变化的曲线">
        <line x1="${padL}" y1="${(padT + innerH).toFixed(1)}" x2="${(W - padR).toFixed(1)}" y2="${(padT + innerH).toFixed(1)}" class="spark-axis"/>
        <line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${(padT + innerH).toFixed(1)}" class="rule-cursor"/>
        <text x="${labelX.toFixed(1)}" y="${(padT - 5).toFixed(1)}" text-anchor="${labelAnchor}" class="spark-label">当前 ${money(price)}</text>
        ${lines}
        <text x="${padL}" y="${(H - 4).toFixed(1)}" class="spark-label">0</text>
        <text x="${(W - padR).toFixed(1)}" y="${(H - 4).toFixed(1)}" text-anchor="end" class="spark-label">${money(pMax)} 元</text>
      </svg>`;

    const legend = rows.map((r, i) =>
      h(
        'span',
        {
          class: 'rule-legend',
          title: `${formatZhe(r.rate)}${r.cap > 0 ? ` / 减 ${money(r.cap)} 元` : ' / 不封顶'}`,
        },
        h('i', { class: 'rule-dot', style: { background: COLORS[i % COLORS.length] } }),
        r.name || fallbackName(i),
      ),
    );

    const best = rows.find((r) => r.best);
    const bestRows = rows.filter((r) => r.best);
    const caption =
      bestRows.length > 1
        ? `当前原价 ${money(price)} 元，${bestRows.map((r) => r.name || fallbackName(rows.indexOf(r))).join('、')} 成交价相同。`
        : best
          ? `当前原价 ${money(price)} 元，${best.name || fallbackName(rows.indexOf(best))} 最省，成交 ${money(best.result.payable)} 元。`
          : '';

    return h(
      'div',
      { class: 'rule-chart-wrap mt-12' },
      h('div', { class: 'rule-legend-row' }, ...legend),
      h('div', { class: 'rule-chart-host', html: svg }),
      h('p', { class: 'small mt-8', text: caption }),
    );
  }

  buildImport();
  buildRules();
  drawMode();
  drawMain();
  syncCompare();
}
