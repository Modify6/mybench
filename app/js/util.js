/* ============================================================
 * util.js — DOM / 数值 / 动画 小工具（零依赖）
 * ============================================================ */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** 创建 HTML 元素 */
export function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'style' && typeof v === 'object') applyStyle(node, v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else node.setAttribute(k, v);
  }
  for (const kid of kids.flat(9)) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

function applyStyle(node, style) {
  for (const [k, v] of Object.entries(style)) {
    if (k.startsWith('--')) node.style.setProperty(k, String(v));
    else node.style[k] = v;
  }
}

const SVGNS = 'http://www.w3.org/2000/svg';

/** 创建 SVG 元素 */
export function s(tag, props = {}, ...kids) {
  const node = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else node.setAttribute(k, v);
  }
  for (const kid of kids.flat(9)) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- 数字格式化 ---------------- */

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c] || c).join('');

/** 科学计数法：1.234×10⁻⁶ */
export function sci(n, sig = 5) {
  if (!isFinite(n) || n === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(n)));
  const m = n / Math.pow(10, e);
  let ms = m.toPrecision(sig).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return `${ms}×10${sup(e)}`;
}

/** 智能数字格式化：保留有效数字 + 千分位 + 极端值转科学计数法 */
export function fmt(n, sig = 6) {
  if (n == null || typeof n !== 'number' || !isFinite(n)) return '—';
  if (n === 0) return '0';
  sig = clamp(Math.round(Number(sig) || 6), 1, 17);
  const a = Math.abs(n);
  if (a >= 1e13 || a < 1e-5) return sci(n, Math.min(sig, 6));
  if (a >= 1e5) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  }
  let str = n.toPrecision(sig);
  if (str.includes('e')) return sci(n, Math.min(sig, 6));
  if (str.includes('.')) str = str.replace(/0+$/, '').replace(/\.$/, '');
  const neg = str.startsWith('-');
  if (neg) str = str.slice(1);
  const [i, d] = str.split('.');
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + (d ? `${ii}.${d}` : ii);
}

/** 固定小数位 */
export const fixed = (n, d = 2) =>
  !isFinite(n) ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

/** 紧凑数字：12.4k / 3.2M */
export function compact(n) {
  if (!isFinite(n)) return '—';
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e12) return sign + (a / 1e12).toFixed(1).replace(/\.0$/, '') + 'T';
  if (a >= 1e9) return sign + (a / 1e9).toFixed(1).replace(/\.0$/, '') + 'G';
  if (a >= 1e6) return sign + (a / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e4) return sign + (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return fmt(n, 4);
}

/** 百分比 */
export const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;

/* ---------------- 动画 ---------------- */

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const running = new WeakMap();

/** 数字滚动动画 */
export function animateValue(node, to, render = (v) => fmt(v), dur = 420) {
  if (!node) return;
  const from = Number(node.dataset.value ?? to);
  node.dataset.value = String(to);
  if (running.has(node)) cancelAnimationFrame(running.get(node));
  if (!isFinite(from) || Math.abs(to - from) < 1e-12 || dur <= 0) {
    node.textContent = render(to);
    return;
  }
  const t0 = performance.now();
  const tick = (now) => {
    const t = clamp((now - t0) / dur, 0, 1);
    node.textContent = render(lerp(from, to, easeOut(t)));
    if (t < 1) running.set(node, requestAnimationFrame(tick));
    else running.delete(node);
  };
  running.set(node, requestAnimationFrame(tick));
}

export function debounce(fn, ms = 120) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/* ---------------- Canvas ---------------- */

/** 高清 canvas 初始化，返回 CSS 尺寸 */
export function setupCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const hgt = Math.max(1, rect.height);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h: hgt };
}

/** 线性映射到像素 */
export const scale = (v, d0, d1, r0, r1) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/* ---------------- 存储 ---------------- */

const PREFIX = 'mybench:';
const LEGACY_PREFIXES = ['myscale:', 'omnia:'];
let migrated = false;

/** 一次性迁移旧版 MyScale / Omnia 的本地数据（金额、币种、自制快照） */
function migrateLegacy() {
  if (migrated || typeof window === 'undefined') return;
  migrated = true;
  try {
    const legacyKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && LEGACY_PREFIXES.some((p) => key.startsWith(p))) legacyKeys.push(key);
    }
    for (const key of legacyKeys) {
      const legacy = LEGACY_PREFIXES.find((p) => key.startsWith(p));
      const target = PREFIX + key.slice(legacy.length);
      if (localStorage.getItem(target) == null) localStorage.setItem(target, localStorage.getItem(key));
      localStorage.removeItem(key);
    }
  } catch {
    /* 隐私模式或空间不足时保留旧数据 */
  }
}

export const store = {
  get(key, fallback) {
    if (typeof window === 'undefined') return fallback;
    migrateLegacy();
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* 忽略隐私模式写入失败 */
    }
  },
  remove(key) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* 忽略隐私模式写入失败 */
    }
  },
};

let toastTimer = 0;

/** 轻量提示条（挂在 body 上，跨视图重绘不丢失） */
export function toast(message, ms = 2400) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/** 复制文本：安全上下文用 Clipboard API，否则回退到隐藏 textarea */
export async function copyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* 权限被拒时继续走回退方案 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
    document.body.append(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 触发浏览器下载文本文件（Blob URL，完成后回收） */
export function downloadText(text, filename, mime = 'text/plain;charset=utf-8') {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

/** 分享文本：优先系统分享面板，不可用时退回复制 */
export async function shareText({ title = 'MyBench', text }) {
  try {
    if (navigator.share && window.isSecureContext) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancel';
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

/** 触感反馈（支持的设备上） */
export const haptic = (ms = 8) => {
  try {
    // 仅在真实用户手势中触发；自动化/无手势上下文时静默跳过，避免控制台报错
    if (!navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    navigator.vibrate(ms);
  } catch {
    /* 设备不支持时忽略 */
  }
};
