/* ============================================================
 * ui/search.js — 全局搜索（货币 / 单位 / 公式 / 工具）
 * ------------------------------------------------------------
 * 复用底部面板的视觉与交互，结果按类型分组；
 * 最近打开过的条目会记在 localStorage，下次优先显示。
 * ============================================================ */

import { h, fmt, store } from '../util.js';
import { APP_VERSION } from '../version.js';
import { svgIcon } from '../icons.js';
import { RATES, META } from '../data/currencies.js';
import { CATEGORIES } from '../data/units.js';
import { DEV_TOOLS } from '../data/dev.js';
import { TOOLS as TOOL_REGISTRY } from '../data/tools.js';
import { FORMULAS } from '../data/formulas.js';

const RECENT_KEY = 'search.recent';
const MAX_RECENT = 6;
const GROUP_LABELS = { tool: '工具', dev: '开发', currency: '货币', unit: '单位', formula: '公式' };
const GROUP_ORDER = ['tool', 'dev', 'currency', 'unit', 'formula'];
const GROUP_LIMIT = 6;

const TOOLS = TOOL_REGISTRY;

const CAT_EMOJI = {
  length: '📏', mass: '⚖️', area: '▦', volume: '🧊', temperature: '🌡️', speed: '🚀',
  pressure: '🌀', energy: '⚡', power: '🔌', time: '⏱️', angle: '📐', data: '💾',
  force: '🧲', frequency: '📶',
};

/** 常见英文别名，方便直接搜 feet / inches / pounds */
const UNIT_ALIAS = {
  m: 'meter metre meters metres', km: 'kilometer kilometre', cm: 'centimeter centimetre',
  mm: 'millimeter millimetre', ft: 'foot feet', in: 'inch inches', yd: 'yard yards',
  mi: 'mile miles', lb: 'pound pounds', oz: 'ounce ounces', gal: 'gallon gallons',
  l: 'liter litre liters litres', ml: 'milliliter millilitre', g: 'gram grams',
  kg: 'kilogram kilograms', t: 'ton tonne', h: 'hour hours', min: 'minute minutes',
  s: 'second seconds', deg: 'degree degrees', rad: 'radian radians', ha: 'hectare',
  kn: 'knot knots', mph: 'miles per hour', kmh: 'kilometers per hour',
};

let INDEX = null;

function buildIndex() {
  const items = [];

  for (const t of TOOLS) {
    items.push({
      key: `tool:${t.id}`,
      type: 'tool',
      label: t.name,
      sub: `工具 · ${t.desc}`,
      lead: '→',
      hay: `${t.name} ${t.short} ${t.desc} ${t.id} ${t.search}`.toLowerCase(),
      tab: t.route,
      params: { ...t.params },
    });
  }

  for (const t of DEV_TOOLS) {
    items.push({
      key: `dev:${t.id}`,
      type: 'dev',
      label: t.name,
      sub: `开发 · ${t.desc}`,
      lead: t.emoji,
      hay: `${t.name} ${t.desc} ${t.id} ${t.search} 开发 程序员 developer tool`.toLowerCase(),
      tab: 'dev',
      params: { tool: t.id },
    });
  }

  for (const [code, m] of Object.entries(META)) {
    if (!RATES[code]) continue;
    items.push({
      key: `currency:${code}`,
      type: 'currency',
      label: `${code} · ${m.name}`,
      sub: `货币 · ${m.region} · ${m.symbol}`,
      lead: m.flag,
      hay: `${code} ${m.name} ${m.region} ${m.symbol} 货币 currency`.toLowerCase(),
      tab: 'currency',
      params: { from: code, to: code === 'USD' ? 'CNY' : 'USD' },
    });
  }

  for (const c of CATEGORIES) {
    for (const u of c.units) {
      items.push({
        key: `unit:${c.id}:${u.id}`,
        type: 'unit',
        label: `${u.symbol} · ${u.name}`,
        sub: c.affine ? `${c.name} · 仿射温标` : `${c.name} · 1 ${u.symbol} = ${fmt(u.factor, 6)} ${c.base}`,
        lead: CAT_EMOJI[c.id] || '·',
        hay: `${u.id} ${u.symbol} ${u.name} ${c.name} ${UNIT_ALIAS[u.id] || ''} unit 单位`.toLowerCase(),
        tab: 'units',
        params: { cat: c.id, from: u.id },
      });
    }
  }

  for (const f of FORMULAS) {
    items.push({
      key: `formula:${f.id}`,
      type: 'formula',
      label: f.name,
      sub: `公式 · ${f.f}`,
      lead: 'ƒ',
      hay: `${f.name} ${f.f} ${f.id} ${f.vars.map((v) => `${v.name}${v.sym}`).join(' ')} ${f.out.name} 公式 formula`.toLowerCase(),
      tab: 'science',
      params: { formula: f.id },
    });
  }

  return items;
}

/** 供自检使用：返回完整索引 */
export function buildSearchIndex() {
  return INDEX || (INDEX = buildIndex());
}

function rank(item, q) {
  const tokens = q.split(/\s+/).filter(Boolean);
  if (!tokens.every((t) => item.hay.includes(t))) return -1;
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 0;
  if (item.key.toLowerCase().endsWith(`:${q}`)) return 1;
  if (label.includes(q)) return 2;
  if ((item.sub || '').toLowerCase().includes(q)) return 3;
  return 4;
}

function searchItems(q) {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  return buildSearchIndex()
    .map((item) => ({ item, score: rank(item, query) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || a.item.label.length - b.item.label.length)
    .map((x) => x.item);
}

/** 让最匹配的类型排在前面，例如搜 base64 时先显示开发工具。 */
function orderedGroups(hits, q) {
  const query = q.trim().toLowerCase();
  const best = (type) => {
    const arr = hits.filter((it) => it.type === type);
    if (!arr.length) return Infinity;
    return Math.min(...arr.map((it) => rank(it, query)));
  };
  return [...GROUP_ORDER].sort((a, b) => best(a) - best(b));
}

/* ---------------- 面板 ---------------- */

let overlay = null;
let keyHandler = null;
let returnFocus = null;

function closeSearch() {
  if (!overlay) return;
  const el = overlay;
  overlay = null;
  el.classList.remove('open');
  document.body.style.overflow = '';
  if (keyHandler) {
    document.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
  const back = returnFocus;
  returnFocus = null;
  if (back && back.isConnected) {
    try {
      back.focus({ preventScroll: true });
    } catch {
      /* 触发元素已被移除，忽略 */
    }
  }
  setTimeout(() => el.remove(), 280);
}

function readRecent() {
  const saved = store.get(RECENT_KEY, []);
  return Array.isArray(saved) ? saved.filter((k) => typeof k === 'string').slice(0, MAX_RECENT) : [];
}

function remember(key) {
  const next = [key, ...readRecent().filter((k) => k !== key)].slice(0, MAX_RECENT);
  store.set(RECENT_KEY, next);
}

/**
 * 打开全局搜索
 * @param {{onOpen:(tab:string, params:object)=>void}} opt
 */
export function openSearch({ onOpen, trigger } = {}) {
  if (overlay) return;

  returnFocus =
    trigger instanceof HTMLElement
      ? trigger
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  const items = buildSearchIndex();
  const byKey = new Map(items.map((it) => [it.key, it]));
  const list = h('div', { class: 'sheet-list search-list' });

  const pick = (item) => {
    remember(item.key);
    closeSearch();
    onOpen?.(item.tab, item.params || {});
  };

  const itemNode = (item) =>
    h(
      'button',
      { class: 'sheet-item search-item', type: 'button', onclick: () => pick(item) },
      h('span', { class: 'si-lead', text: item.lead || '' }),
      h(
        'span',
        { class: 'si-main' },
        h('span', { class: 'si-label', text: item.label }),
        h('span', { class: 'si-sub', text: item.sub }),
      ),
      h('span', { class: 'si-type', text: GROUP_LABELS[item.type] || '' }),
    );

  const addGroup = (title, arr, limit = 0) => {
    if (!arr.length) return;
    const shown = limit ? arr.slice(0, limit) : arr;
    list.append(h('div', { class: 'search-group' }, h('span', { text: title }), h('span', { class: 'search-count', text: String(arr.length) })));
    list.append(...shown.map(itemNode));
  };

  const draw = (raw = '') => {
    list.replaceChildren();
    const q = raw.trim();

    if (!q) {
      const recents = readRecent().map((k) => byKey.get(k)).filter(Boolean);
      addGroup('最近', recents, 4);
      addGroup('工具', items.filter((it) => it.type === 'tool'));
      addGroup('开发', items.filter((it) => it.type === 'dev'));
      const counts = items.reduce((acc, it) => ((acc[it.type] = (acc[it.type] || 0) + 1), acc), {});
      list.append(
        h(
          'div',
          { class: 'search-foot' },
          h('span', { text: `${counts.currency} 种货币 · ${counts.unit} 个单位 · ${counts.formula} 个公式 · ${counts.dev} 个开发工具` }),
          h('span', { text: 'Ctrl K 打开 · Esc 关闭' }),
        ),
      );
      return;
    }

    const hits = searchItems(q);
    if (!hits.length) {
      list.append(h('div', { class: 'empty', text: '没有匹配项，试试「英尺」「CNY」「欧姆定律」。' }));
      return;
    }

    for (const type of orderedGroups(hits, q)) {
      addGroup(GROUP_LABELS[type], hits.filter((it) => it.type === type), GROUP_LIMIT);
    }
    if (hits.length > GROUP_LIMIT * GROUP_ORDER.length) {
      list.append(h('div', { class: 'search-foot' }, h('span', { text: `共 ${hits.length} 个结果，继续输入以缩小范围` })));
    }
  };

  const input = h('input', {
    class: 'sheet-input',
    type: 'search',
    placeholder: '搜货币、单位、公式、开发工具…',
    autocomplete: 'off',
    'aria-label': '全局搜索',
    oninput: (e) => draw(e.target.value),
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        const first = list.querySelector('.search-item');
        if (first) first.click();
      }
    },
  });

  const panel = h(
    'div',
    { class: 'sheet search-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '全局搜索' },
    h('div', { class: 'sheet-grab' }),
    h(
      'div',
      { class: 'sheet-hd' },
      h('div', {}, h('h3', { class: 'sheet-title', text: '搜索' }), h('p', { class: 'sheet-sub', text: '货币 · 单位 · 公式 · 工具 · 开发' })),
      h('button', { class: 'sheet-x', type: 'button', 'aria-label': '关闭', text: '✕', onclick: closeSearch }),
    ),
    h('div', { class: 'sheet-search' }, h('span', { class: 'ss-ico', html: svgIcon('search') }), input),
    list,
    h('div', { class: 'search-foot', text: `MyBench v${APP_VERSION} · 本地离线` }),
  );

  overlay = h('div', { class: 'sheet-overlay' }, panel);
  const shell = overlay;
  shell.addEventListener('click', (e) => {
    if (e.target === shell) closeSearch();
  });

  document.body.append(shell);
  document.body.style.overflow = 'hidden';
  draw('');
  requestAnimationFrame(() => {
    shell.classList.add('open');
    input.focus({ preventScroll: true });
  });

  keyHandler = (e) => {
    if (e.key === 'Escape') closeSearch();
  };
  document.addEventListener('keydown', keyHandler);
}
