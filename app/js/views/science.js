/* ============================================================
 * views/science.js — 函数绘图 / 公式代入 / 量纲分析
 * ============================================================ */

import { h, fmt, store, clamp, setupCanvas, haptic } from '../util.js';
import { pageHead, card, notice, defList, metric, resultActions } from '../ui/kit.js';
import { tryCompile } from '../expr.js';
import { DEV_TOOLS } from '../data/dev.js';
import { FORMULAS } from '../data/formulas.js';

/** 视图卸载时需要释放的监听器 */
let disposers = [];

/* ---------------- 绘图 ---------------- */

const COLORS = ['#4ee0ff', '#ff6ec7'];

function niceStep(range, target = 6) {
  const raw = range / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return m * p;
}

function tag(v, step) {
  if (Math.abs(v) < step / 1000) return '0';
  const d = Math.max(0, -Math.floor(Math.log10(step)));
  let s = v.toFixed(d);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function drawPlot(canvas, fns, view) {
  if (!canvas || !canvas.clientWidth) return;
  const { ctx, w, h: hgt } = setupCanvas(canvas);
  ctx.clearRect(0, 0, w, hgt);

  const X = (x) => ((x - view.xmin) / (view.xmax - view.xmin)) * w;
  const Y = (y) => hgt - ((y - view.ymin) / (view.ymax - view.ymin)) * hgt;

  const gx = niceStep(view.xmax - view.xmin, 6);
  const gy = niceStep(view.ymax - view.ymin, 5);

  // 网格
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1;
  for (let x = Math.ceil(view.xmin / gx) * gx; x <= view.xmax; x += gx) {
    const px = Math.round(X(x)) + 0.5;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, hgt); ctx.stroke();
  }
  for (let y = Math.ceil(view.ymin / gy) * gy; y <= view.ymax; y += gy) {
    const py = Math.round(Y(y)) + 0.5;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
  }

  // 坐标轴
  ctx.strokeStyle = 'rgba(200,215,245,0.32)';
  ctx.lineWidth = 1.2;
  if (view.ymin < 0 && view.ymax > 0) {
    const py = Math.round(Y(0)) + 0.5;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
  }
  if (view.xmin < 0 && view.xmax > 0) {
    const px = Math.round(X(0)) + 0.5;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, hgt); ctx.stroke();
  }

  // 刻度
  ctx.fillStyle = 'rgba(150,170,205,0.62)';
  ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  for (let x = Math.ceil(view.xmin / gx) * gx; x <= view.xmax; x += gx) {
    if (Math.abs(x) < gx / 100) continue;
    const py = clamp(Y(0) + 11, 10, hgt - 3);
    ctx.fillText(tag(x, gx), X(x), py);
  }
  ctx.textAlign = 'right';
  for (let y = Math.ceil(view.ymin / gy) * gy; y <= view.ymax; y += gy) {
    if (Math.abs(y) < gy / 100) continue;
    const px = clamp(X(0) - 5, 18, w - 2);
    ctx.fillText(tag(y, gy), px, clamp(Y(y) + 3, 8, hgt - 2));
  }

  // 曲线
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, hgt);
  ctx.clip();

  fns.forEach((fn, idx) => {
    const color = COLORS[idx % COLORS.length];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.shadowBlur = 10;
    ctx.shadowColor = color;
    ctx.beginPath();

    const N = Math.round(w);
    let pen = false;
    let lastPy = 0;
    for (let i = 0; i <= N; i++) {
      const x = view.xmin + (i / N) * (view.xmax - view.xmin);
      let y;
      try {
        y = fn.f({ x });
      } catch {
        y = NaN;
      }
      if (!isFinite(y)) { pen = false; continue; }
      const px = X(x);
      const py = Y(y);
      if (!pen || Math.abs(py - lastPy) > hgt * 0.7) {
        ctx.moveTo(px, py);
        pen = true;
      } else {
        ctx.lineTo(px, py);
      }
      lastPy = py;
    }
    ctx.stroke();
  });
  ctx.restore();
  ctx.shadowBlur = 0;
}

function plotCard() {
  const view = { xmin: -7, xmax: 7, ymin: -1.6, ymax: 1.6 };
  const home = { ...view };
  const fns = [];

  const canvas = h('canvas', { style: { height: '232px' } });
  const box = h('div', { class: 'canvas-box', style: { height: '232px', touchAction: 'none' } }, canvas);
  const hint = h('div', { class: 'small mt-8' });
  const metaLine = h('div', { class: 'card-note' });

  const inputs = [0, 1].map((i) =>
    h('input', {
      class: 'fx-input',
      type: 'text',
      value: i === 0 ? 'sin(x)' : '',
      placeholder: i === 0 ? 'f(x) = 输入表达式' : '第二条曲线（可选）',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      oninput: () => rebuild(),
    }),
  );

  const autoY = () => {
    const all = [];
    for (const item of fns) {
      for (let i = 0; i <= 240; i++) {
        const x = view.xmin + (i / 240) * (view.xmax - view.xmin);
        try {
          const y = item.f({ x });
          if (isFinite(y) && Math.abs(y) < 1e7) all.push(y);
        } catch { /* 忽略定义域外 */ }
      }
    }
    if (!all.length) { view.ymin = -1; view.ymax = 1; return; }
    all.sort((a, b) => a - b);
    const lo = all[Math.floor(all.length * 0.02)];
    const hi = all[Math.floor(all.length * 0.98)];
    const pad = (hi - lo) * 0.16 || 1;
    view.ymin = lo - pad;
    view.ymax = hi + pad;
  };

  const rebuild = () => {
    fns.length = 0;
    const errs = [];
    inputs.forEach((inp, i) => {
      const src = inp.value.trim();
      if (!src) { inp.classList.remove('bad'); return; }
      const res = tryCompile(src);
      if (res.error) {
        inp.classList.add('bad');
        errs.push(`f${i + 1}: ${res.error}`);
        return;
      }
      inp.classList.remove('bad');
      fns.push({ src, f: res.fn });
    });
    if (errs.length) {
      hint.textContent = errs.join('；');
      hint.style.color = '#ff9a9a';
    } else {
      hint.textContent = '拖动平移 · 双指或滚轮缩放 · 支持 sin、cos、exp、ln、sqrt、^、π 等';
      hint.style.color = '';
    }
    autoY();
    home.ymin = view.ymin;
    home.ymax = view.ymax;
    updateMeta();
    drawPlot(canvas, fns, view);
  };

  const updateMeta = () => {
    const span = view.xmax - view.xmin;
    metaLine.textContent = `x ∈ [${fmt(view.xmin, 4)}, ${fmt(view.xmax, 4)}] · 步长 ${(span / (canvas.clientWidth || 320)).toExponential(2)} / px`;
  };

  const zoom = (k) => {
    const cx = (view.xmin + view.xmax) / 2;
    const cy = (view.ymin + view.ymax) / 2;
    const hw = ((view.xmax - view.xmin) / 2) * k;
    const hh = ((view.ymax - view.ymin) / 2) * k;
    view.xmin = cx - hw; view.xmax = cx + hw;
    view.ymin = cy - hh; view.ymax = cy + hh;
    updateMeta();
    drawPlot(canvas, fns, view);
  };

  const reset = () => {
    view.xmin = -7; view.xmax = 7;
    autoY();
    home.ymin = view.ymin; home.ymax = view.ymax;
    updateMeta();
    drawPlot(canvas, fns, view);
  };

  // 指针交互：单指平移，双指缩放
  const pointers = new Map();
  let drag = null;
  let pinch = null;

  const beginDrag = () => {
    const p = [...pointers.values()][0];
    if (!p) { drag = null; return; }
    drag = { x: p.x, y: p.y, v: { ...view } };
  };

  const beginPinch = () => {
    const [a, b] = [...pointers.values()];
    if (!a || !b) { pinch = null; return; }
    pinch = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      rect: canvas.getBoundingClientRect(),
      v: { ...view },
    };
    drag = null;
  };

  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      /* 合成事件或指针已释放时忽略捕获失败 */
    }
    if (pointers.size === 1) beginDrag();
    else if (pointers.size === 2) beginPinch();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = clamp(pinch.dist / dist, 0.35, 2.8);
      const rect = pinch.rect;
      const v = pinch.v;
      const ax = v.xmin + ((pinch.mid.x - rect.left) / rect.width) * (v.xmax - v.xmin);
      const ay = v.ymax - ((pinch.mid.y - rect.top) / rect.height) * (v.ymax - v.ymin);
      const hw = ((v.xmax - v.xmin) / 2) * k;
      const hh = ((v.ymax - v.ymin) / 2) * k;
      const panX = ((mid.x - pinch.mid.x) / rect.width) * hw * 2;
      const panY = ((mid.y - pinch.mid.y) / rect.height) * hh * 2;
      view.xmin = ax - hw - panX;
      view.xmax = ax + hw - panX;
      view.ymin = ay - hh + panY;
      view.ymax = ay + hh + panY;
      updateMeta();
      drawPlot(canvas, fns, view);
      return;
    }

    if (!drag) return;
    const rect = canvas.getBoundingClientRect();
    const dx = ((e.clientX - drag.x) / rect.width) * (drag.v.xmax - drag.v.xmin);
    const dy = ((e.clientY - drag.y) / rect.height) * (drag.v.ymax - drag.v.ymin);
    view.xmin = drag.v.xmin - dx; view.xmax = drag.v.xmax - dx;
    view.ymin = drag.v.ymin + dy; view.ymax = drag.v.ymax + dy;
    updateMeta();
    drawPlot(canvas, fns, view);
  });

  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    drag = null;
    pinch = null;
    if (pointers.size === 1) beginDrag();
    else if (pointers.size >= 2) beginPinch();
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.12 : 0.89);
    },
    { passive: false },
  );

  const ro = new ResizeObserver(() => drawPlot(canvas, fns, view));
  ro.observe(box);
  disposers.push(() => ro.disconnect());
  requestAnimationFrame(rebuild);

  return card(
    { title: '函数绘图', badge: '逐像素采样', delay: 0, glow: true },
    h('div', { class: 'fx-bar' },
      h('span', { class: 'fx-tag', style: { color: COLORS[0] }, text: 'f₁' }), inputs[0]),
    h('div', { class: 'fx-bar' },
      h('span', { class: 'fx-tag', style: { color: COLORS[1] }, text: 'f₂' }), inputs[1]),
    h('div', { class: 'mt-12' }, box),
    h('div', { class: 'row between mt-8' },
      metaLine,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn sm', type: 'button', text: '−', onclick: () => zoom(1.35) }),
        h('button', { class: 'btn sm', type: 'button', text: '+', onclick: () => zoom(0.74) }),
        h('button', { class: 'btn sm ghost', type: 'button', text: '重置', onclick: reset }),
      ),
    ),
    hint,
    h('details', { class: 'disclose' },
      h('summary', {}, '绘图算法说明'),
      h('p', { class: 'small mt-8' },
        '横向按 1 像素一个样本对表达式求值，相邻样本纵向落差超过画布高度 70% 时判定为不连续点并断开路径，' +
        '避免 tan(x) 一类函数在渐近线处产生虚假竖线。纵轴范围取样本值的 2%–98% 分位并留 16% 边距，' +
        '防止渐近线把可视区间压扁。'),
    ),
  );
}

/* ---------------- 公式代入 ---------------- */

function formulasCard(initialId = '') {
  const picks = h('div', { class: 'chips' });
  const formulaEl = h('div', { class: 'formula' });
  const varsBox = h('div', { class: 'form-grid mt-12' });
  const metricsBox = h('div', { class: 'metrics mt-12' });
  const stepsBox = h('div', { class: 'subst' });
  const noteBox = h('p', { class: 'hint mt-12' });
  const errBox = h('p', { class: 'small mt-8' });

  let current = FORMULAS[0];
  let values = {};

  const compute = () => {
    const r = current.run(values);
    const bad = !isFinite(r);
    metricsBox.replaceChildren(
      metric('结果', h('span', { class: 'grad-text', text: fmt(r, 7) }), current.out.unit),
      metric('公式', current.out.sym, ''),
      metric('变量数', String(current.vars.length), ''),
    );
    const rows = current.steps(values, r);
    stepsBox.replaceChildren(
      ...rows.map(([lhs, rhs], i) =>
        h('div', { class: 'subst-line' + (i === rows.length - 1 ? ' final' : '') },
          h('span', { class: 'lhs', text: lhs }),
          h('span', { class: 'rhs', text: rhs }),
        ),
      ),
    );
    errBox.textContent = bad ? '输入超出定义域（除零、负数开方等），结果无意义。请调整分母或变量后重试。' : '';
    errBox.style.color = bad ? '#ff9a9a' : '';
  };

  const select = (f) => {
    current = f;
    values = Object.fromEntries(f.vars.map((v) => [v.k, v.def]));
    formulaEl.textContent = f.f;
    varsBox.replaceChildren(
      ...f.vars.map((v) => {
        const inp = h('input', {
          class: 'fi',
          type: 'number',
          step: 'any',
          inputmode: 'decimal',
          value: String(values[v.k]),
          oninput: (e) => {
            values[v.k] = Number(e.target.value) || 0;
            compute();
          },
        });
        return h('label', { class: 'form-row' },
          h('span', { class: 'form-label' }, h('span', { class: 'sym', text: v.sym }), v.name),
          h('span', { class: 'field' }, inp, h('span', { class: 'field-unit', text: v.unit })),
        );
      }),
    );
    noteBox.textContent = f.note;
    compute();
    [...picks.children].forEach((b) => b.classList.toggle('active', b.dataset.id === f.id));
    const activeBtn = [...picks.children].find((b) => b.dataset.id === f.id);
    if (activeBtn) {
      requestAnimationFrame(() => {
        const target = activeBtn.offsetLeft - (picks.clientWidth - activeBtn.offsetWidth) / 2;
        picks.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
      });
    }
  };

  picks.replaceChildren(
    ...FORMULAS.map((f) =>
      h('button', {
        class: 'chip' + (f.id === FORMULAS[0].id ? ' active' : ''),
        type: 'button',
        text: f.name,
        dataset: { id: f.id },
        onclick: () => { select(f); haptic(6); },
      }),
    ),
  );

  // 初始状态
  formulaEl.textContent = FORMULAS[0].f;
  values = Object.fromEntries(FORMULAS[0].vars.map((v) => [v.k, v.def]));

  const box = h('div', {});
  const payload = () => {
    const r = current.run(values);
    const rows = current.steps(values, r);
    return [
      `${current.name}：${current.f}`,
      ...rows.map(([lhs, rhs]) => `${lhs}：${rhs}`),
      `结果：${current.out.sym} = ${fmt(r, 7)} ${current.out.unit}`,
    ].join('\n');
  };
  box.append(picks, formulaEl, varsBox, metricsBox, stepsBox, errBox, noteBox, resultActions(payload, 'MyBench · 公式代入'));

  const start = FORMULAS.find((f) => f.id === initialId) || FORMULAS[0];
  select(start);

  return card({ title: '公式代入', badge: '可复算', delay: 1 }, box);
}

/* ---------------- 量纲分析 ---------------- */

const DIM_KEYS = ['M', 'L', 'T', 'I', 'Θ', 'N', 'J'];
const DIM_NAMES = { M: '质量', L: '长度', T: '时间', I: '电流', Θ: '温度', N: '物质量', J: '光强' };

const UNIT_DIM = {
  kg: { M: 1 }, g: { M: 1 }, mg: { M: 1 }, t: { M: 1 }, lb: { M: 1 },
  m: { L: 1 }, km: { L: 1 }, cm: { L: 1 }, mm: { L: 1 }, ft: { L: 1 }, in: { L: 1 }, mi: { L: 1 },
  s: { T: 1 }, ms: { T: 1 }, min: { T: 1 }, h: { T: 1 }, d: { T: 1 },
  A: { I: 1 }, mA: { I: 1 },
  K: { Θ: 1 }, '°C': { Θ: 1 },
  mol: { N: 1 },
  cd: { J: 1 },
  N: { M: 1, L: 1, T: -2 },
  J: { M: 1, L: 2, T: -2 },
  W: { M: 1, L: 2, T: -3 },
  Pa: { M: 1, L: -1, T: -2 },
  Hz: { T: -1 }, Bq: { T: -1 },
  C: { I: 1, T: 1 },
  V: { M: 1, L: 2, T: -3, I: -1 },
  Ω: { M: 1, L: 2, T: -3, I: -2 },
  ohm: { M: 1, L: 2, T: -3, I: -2 },
  F: { M: -1, L: -2, T: 4, I: 2 },
  T: { M: 1, T: -2, I: -1 },
  Wb: { M: 1, L: 2, T: -2, I: -1 },
  H: { M: 1, L: 2, T: -2, I: -2 },
  S: { M: -1, L: -2, T: 3, I: 2 },
  lm: { J: 1 }, lx: { L: -2, J: 1 },
  Gy: { L: 2, T: -2 }, Sv: { L: 2, T: -2 },
  rad: {}, sr: {},
};

const KNOWN_DIMS = [
  { d: { L: 1 }, name: '长度', sym: 'm' },
  { d: { M: 1 }, name: '质量', sym: 'kg' },
  { d: { T: 1 }, name: '时间', sym: 's' },
  { d: { L: 1, T: -1 }, name: '速度', sym: 'm/s' },
  { d: { L: 1, T: -2 }, name: '加速度', sym: 'm/s²' },
  { d: { M: 1, L: 1, T: -2 }, name: '力', sym: 'N' },
  { d: { M: 1, L: 2, T: -2 }, name: '能量 / 功', sym: 'J' },
  { d: { M: 1, L: 2, T: -3 }, name: '功率', sym: 'W' },
  { d: { M: 1, L: -1, T: -2 }, name: '压强', sym: 'Pa' },
  { d: { M: 1, L: 1, T: -1 }, name: '动量', sym: 'kg·m/s' },
  { d: { T: -1 }, name: '频率', sym: 'Hz' },
  { d: { L: 3 }, name: '体积', sym: 'm³' },
  { d: { L: 2 }, name: '面积', sym: 'm²' },
];

function fmtDim(d) {
  const parts = DIM_KEYS.filter((k) => Math.abs(d[k] || 0) > 1e-9).map((k) => {
    const e = d[k];
    if (e === 1) return k;
    const sup = String(e).replace('-', '⁻').replace(/[0-9]/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]);
    return `${k}${sup}`;
  });
  return parts.length ? parts.join('·') : '1（无量纲）';
}

function parseUnit(src) {
  const s = String(src).replace(/×/g, '*').replace(/·/g, '*').replace(/÷/g, '/');
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      tokens.push({ t: 'num', v: Number(s.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[A-Za-z°Ωµ]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z°Ωµ]/.test(s[j])) j++;
      tokens.push({ t: 'id', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if ('*/^()-'.includes(c)) { tokens.push({ t: c }); i++; continue; }
    if (c === '⁻') { tokens.push({ t: '^' }); tokens.push({ t: 'num', v: -1 }); i++; continue; }
    throw new Error(`无法识别的字符「${c}」`);
  }

  let p = 0;
  const peek = () => tokens[p];
  const next = () => tokens[p++];
  const add = (a, b, sign = 1) => {
    const out = {};
    for (const k of DIM_KEYS) out[k] = (a[k] || 0) + sign * (b[k] || 0);
    return out;
  };
  const mul = (a, k) => {
    const out = {};
    for (const key of DIM_KEYS) out[key] = (a[key] || 0) * k;
    return out;
  };

  function expr() {
    let node = factor();
    while (peek() && (peek().t === '*' || peek().t === '/')) {
      const op = next().t;
      node = add(node, factor(), op === '/' ? -1 : 1);
    }
    return node;
  }
  function factor() {
    let node = atom();
    if (peek() && peek().t === '^') {
      next();
      let sign = 1;
      if (peek() && peek().t === '-') { next(); sign = -1; }
      if (peek() && peek().t === 'num') {
        const e = sign * next().v;
        return mul(node, e);
      }
      throw new Error('指数必须是数字');
    }
    return node;
  }
  function atom() {
    const tok = peek();
    if (!tok) throw new Error('表达式不完整');
    if (tok.t === 'num') { next(); return {}; }
    if (tok.t === '(') {
      next();
      const n = expr();
      if (!peek() || peek().t !== ')') throw new Error('括号不匹配');
      next();
      return n;
    }
    if (tok.t === 'id') {
      next();
      const name = tok.v;
      if (name === '1') return {};
      if (!(name in UNIT_DIM)) throw new Error(`未知单位「${name}」`);
      const base = {};
      for (const k of DIM_KEYS) base[k] = UNIT_DIM[name][k] || 0;
      return base;
    }
    throw new Error('无法解析的单位表达式');
  }

  const d = expr();
  if (p < tokens.length) throw new Error('表达式有多余内容');
  return d;
}

function dimCard() {
  const input = h('input', {
    class: 'field-input',
    type: 'text',
    value: 'kg*m/s^2',
    spellcheck: 'false',
    autocapitalize: 'off',
    oninput: () => run(),
  });
  const out = h('div', { class: 'dim-out mt-12' });
  const detail = h('div', { class: 'mt-12' });
  const err = h('p', { class: 'small mt-8' });

  const run = () => {
    try {
      const d = parseUnit(input.value);
      const matched = KNOWN_DIMS.find((k) => DIM_KEYS.every((key) => Math.abs((d[key] || 0) - (k.d[key] || 0)) < 1e-9));
      out.replaceChildren(
        h('span', { class: 'val', text: `[${fmtDim(d)}]` }),
        h('span', { class: 'name', text: matched ? `= ${matched.name} · ${matched.sym}` : '未匹配已知导出量' }),
      );
      detail.replaceChildren(
        h('div', { class: 'metrics' },
          ...DIM_KEYS.filter((k) => d[k]).slice(0, 3).map((k) => metric(DIM_NAMES[k], String(d[k]), '次幂')),
        ),
        h('div', { class: 'mt-12' }, defList([
          ['规则', '相乘 → 指数相加；相除 → 指数相减；乘方 → 指数倍乘'],
          ['指数', `<span class="mono">${DIM_KEYS.filter((k) => d[k]).map((k) => `${k} ${d[k] > 0 ? '+' : '−'}${Math.abs(d[k])}`).join(' · ') || '全部为 0'}</span>`],
        ])),
      );
      err.textContent = '';
    } catch (e) {
      err.textContent = e.message;
      err.style.color = '#ff9a9a';
      out.replaceChildren(h('span', { class: 'val', text: '—' }));
    }
  };
  run();

  return card(
    { title: '量纲分析', badge: '7 个基本量', delay: 2 },
    h('div', { class: 'field' }, h('span', { class: 'field-unit', text: '单位式' }), input),
    out,
    detail,
    err,
    h('p', { class: 'small mt-8' }, '输入用 * / ^ 连接的单位表达式，例如 kg*m/s^2。量纲是比单位更底层的身份：无论用米还是英尺，长度都记为 L。'),
  );
}

/* ---------------- 开发工具入口 ---------------- */

function devCard() {
  return card(
    { title: '开发工具', note: '离线 · 9 件', delay: 0, glow: true },
    h(
      'p',
      { class: 'small' },
      '进制、JSON、编码、哈希、正则、时间戳、JWT、UUID 与命名转换。全部在本机完成，输入不会离开设备。',
    ),
    h(
      'div',
      { class: 'dev-entry-grid' },
      ...DEV_TOOLS.map((t) =>
        h(
          'a',
          { class: 'dev-entry', href: `#/dev?tool=${t.id}` },
          h('span', { class: 'dev-entry-ic', text: t.emoji }),
          h(
            'span',
            { class: 'dev-entry-main' },
            h('span', { class: 'dev-entry-name', text: t.name }),
            h('span', { class: 'dev-entry-desc', text: t.desc }),
          ),
        ),
      ),
    ),
  );
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';
  disposers = [];
  const fCard = formulasCard(params.formula);
  root.append(
    pageHead({
      kicker: 'Science · 科学',
      title: '公式的<em>每一步</em>',
      desc: '把表达式画出来、把代入过程写清楚、把量纲算到底 —— 结果之外，还有它为什么成立。',
    }),
    devCard(),
    plotCard(),
    fCard,
    dimCard(),
    card({ title: '计算边界', delay: 3 },
      notice('绘图与公式计算使用 IEEE 754 双精度浮点，有效数字约 15–17 位。涉及相减抵消、极大极小量相乘时，浮点误差会放大，结果需谨慎解释。', 'warn'),
    ),
  );
  if (params.formula) {
    requestAnimationFrame(() => fCard.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }
  const own = disposers;
  return () => {
    for (const fn of own) {
      try {
        fn();
      } catch {
        /* 单项清理失败不应阻塞其他清理 */
      }
    }
  };
}
