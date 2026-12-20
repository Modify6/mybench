/* ============================================================
 * views/units.js — 单位换算与因子溯源
 * ============================================================ */

import { h, fmt, store, clamp, haptic } from '../util.js';
import { parseNumeric } from '../expr.js';
import { CATEGORIES, byId, convert, factorOf, SI_PREFIXES } from '../data/units.js';
import { openSheet } from '../ui/sheet.js';
import { pageHead, card, notice, defList, resultActions } from '../ui/kit.js';

const EMOJI = {
  length: '📏', mass: '⚖️', area: '▦', volume: '🧊', temperature: '🌡️', speed: '🚀',
  pressure: '🌀', energy: '⚡', power: '🔌', time: '⏱️', angle: '📐', data: '💾',
  force: '🧲', frequency: '📶',
};

const PREF = {
  length: 'cm', mass: 'g', area: 'm2', volume: 'mL', temperature: 'F', speed: 'kmh',
  pressure: 'bar', energy: 'kcal', power: 'hp', time: 'h', angle: 'deg', data: 'MB',
  force: 'kgf', frequency: 'MHz',
};

const state = { cat: 'length', value: 1, from: 'm', to: 'cm' };
const saved = store.get('units', null);
if (saved && byId[saved.cat] && byId[saved.cat].units.some((u) => u.id === saved.from)) {
  Object.assign(state, saved);
}
const save = () => store.set('units', { ...state });
let catOpen = store.get('units.catOpen', false) === true;

const cat = () => byId[state.cat];
const U = (c, id) => c.units.find((u) => u.id === id) || c.units[0];

/* ---------------- 收藏 / 最近使用 ---------------- */

const FAV_KEY = 'units.fav';
const RECENT_KEY = 'units.recent';
const MAX_RECENT = 16;
const unitKey = (c, u) => `${c}:${u}`;

function validUnitKey(key) {
  if (typeof key !== 'string') return false;
  const [c, u] = key.split(':');
  return Boolean(byId[c]?.units.some((x) => x.id === u));
}

function readKeys(key) {
  const list = store.get(key, []);
  return Array.isArray(list) ? [...new Set(list.filter(validUnitKey))] : [];
}

let favorites = readKeys(FAV_KEY);
let recents = readKeys(RECENT_KEY).slice(0, MAX_RECENT);

const isFav = (c, u) => favorites.includes(unitKey(c, u));
const isRecent = (c, u) => recents.includes(unitKey(c, u));

function toggleFavorite(c, u) {
  const key = unitKey(c, u);
  favorites = favorites.includes(key) ? favorites.filter((k) => k !== key) : [key, ...favorites];
  store.set(FAV_KEY, favorites);
  return favorites.includes(key);
}

function touchUnit(c, u) {
  const key = unitKey(c, u);
  recents = [key, ...recents.filter((k) => k !== key)].slice(0, MAX_RECENT);
  store.set(RECENT_KEY, recents);
}

function setCategory(id) {
  const c = byId[id];
  state.cat = id;
  state.from = (c.units.find((u) => u.symbol === c.base) || c.units[0]).id;
  const pref = c.units.find((u) => u.id === PREF[id]);
  state.to = pref && pref.id !== state.from ? pref.id : c.units[1]?.id || state.from;
  state.value = 1;
}

/* ---------------- 因子链图 ---------------- */

function chainSvg(c, from, to) {
  if (c.affine) return '';
  const f = U(c, from);
  const t = U(c, to);
  const safe = (x) => (Math.abs(x) >= 1e-3 && Math.abs(x) < 1e5 ? fmt(x, 6) : x.toExponential(3));

  return `
  <svg viewBox="0 0 320 118" width="100%" height="118" style="display:block;margin-top:8px" aria-hidden="true">
    <defs>
      <linearGradient id="ua" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#4ee0ff"/><stop offset="1" stop-color="#8f7bff"/>
      </linearGradient>
      <linearGradient id="ub" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8f7bff"/><stop offset="1" stop-color="#ff6ec7"/>
      </linearGradient>
    </defs>
    <path d="M66 46 Q 112 22 148 40" stroke="url(#ua)" stroke-width="1.6" fill="none" stroke-dasharray="4 4"/>
    <path d="M172 40 Q 208 22 254 46" stroke="url(#ub)" stroke-width="1.6" fill="none" stroke-dasharray="4 4"/>
    <text x="98" y="26" text-anchor="middle" font-size="9.5" fill="#4ee0ff" font-family="ui-monospace,monospace">× ${safe(f.factor)}</text>
    <text x="222" y="26" text-anchor="middle" font-size="9.5" fill="#ff9dd8" font-family="ui-monospace,monospace">÷ ${safe(t.factor)}</text>
    <circle cx="48" cy="56" r="22" fill="rgba(78,224,255,.1)" stroke="rgba(78,224,255,.55)"/>
    <text x="48" y="60" text-anchor="middle" font-size="11" font-weight="600" fill="#eaf0ff">${f.symbol}</text>
    <text x="48" y="94" text-anchor="middle" font-size="9" fill="#8a95ad">源单位</text>
    <circle cx="160" cy="48" r="22" fill="rgba(143,123,255,.12)" stroke="rgba(143,123,255,.6)"/>
    <text x="160" y="52" text-anchor="middle" font-size="10" font-weight="600" fill="#d9d2ff">${c.base}</text>
    <text x="160" y="86" text-anchor="middle" font-size="9" fill="#5a6379">基准单位</text>
    <circle cx="272" cy="56" r="22" fill="rgba(255,110,199,.1)" stroke="rgba(255,110,199,.55)"/>
    <text x="272" y="60" text-anchor="middle" font-size="11" font-weight="600" fill="#ffe3f4">${t.symbol}</text>
    <text x="272" y="94" text-anchor="middle" font-size="9" fill="#8a95ad">目标单位</text>
  </svg>`;
}

/* ---------------- 原理步骤 ---------------- */

function principle(c, value, from, to) {
  const f = U(c, from);
  const t = U(c, to);
  const wrap = (rows) =>
    h(
      'div',
      { class: 'steps' },
      ...rows.map(([tag, text, eq]) =>
        h(
          'div',
          { class: 'step' },
          h('div', {}, h('div', { class: 'step-tag', text: tag }), h('div', { class: 'step-text', text }), h('code', { class: 'eq', text: eq })),
        ),
      ),
    );

  if (c.affine) {
    const out = convert(c, value, from, to);
    const af = c.units.find((u) => u.id === from);
    const at = c.units.find((u) => u.id === to);
    return wrap([
      ['建模', '温度换算是仿射变换 y = a·x + b，不是纯比例缩放', `T(${to}) = a·T(${from}) + b`],
      [
        from === 'C' ? '基准' : '归中',
        from === 'C' ? '源温标本身就是基准量，无需额外归一' : '先统一到摄氏度（基准量）',
        `${fmt(value, 7)} ${af.symbol} → ${fmt(c.toBase[from](value), 7)} °C`,
      ],
      ['变换', '再由摄氏度换算到目标温标', `${fmt(c.toBase[from](value), 7)} °C → ${fmt(out, 7)} ${at.symbol}`],
      ['结果', '代入原始数值，得到最终读数', `${fmt(value, 7)} ${af.symbol} = ${fmt(out, 7)} ${at.symbol}`],
    ]);
  }

  const baseVal = value * f.factor;
  const out = baseVal / t.factor;
  const k = f.factor / t.factor;

  return wrap([
    ['归一', `把源数值折算到基准单位 ${c.base}`, `${fmt(value, 8)} ${f.symbol} × ${fmt(f.factor, 8)} = ${fmt(baseVal, 8)} ${c.base}`],
    ['缩放', `再按目标单位的因子做除法`, `${fmt(baseVal, 8)} ${c.base} ÷ ${fmt(t.factor, 8)} = ${fmt(out, 8)} ${t.symbol}`],
    ['合成', '两个因子相除，得到一次性换算系数', `1 ${f.symbol} = ${fmt(f.factor, 8)} ÷ ${fmt(t.factor, 8)} = ${fmt(k, 8)} ${t.symbol}`],
  ]);
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';

  // 全局搜索 / 深链接：?cat=length&from=ft
  let touched = false;
  if (params.cat && byId[params.cat] && params.cat !== state.cat) {
    setCategory(params.cat);
    touched = true;
  }
  if (params.from && cat().units.some((u) => u.id === params.from)) {
    state.from = params.from;
    touched = true;
  }
  if (!cat().units.some((u) => u.id === state.from)) {
    state.from = (cat().units.find((u) => u.symbol === cat().base) || cat().units[0]).id;
    touched = true;
  }
  if (params.to && params.to !== state.from && cat().units.some((u) => u.id === params.to)) {
    state.to = params.to;
    touched = true;
  }
  if (state.to === state.from) {
    const alt = cat().units.find((u) => u.id !== state.from);
    if (alt) {
      state.to = alt.id;
      touched = true;
    }
  }
  if (touched) save();

  const refs = {};

  const chevronSvg =
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
    '<path d="M7 10l5 5 5-5" stroke="currentColor" stroke-width="1.8" ' +
    'fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const catSvg =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<rect x="3.6" y="3.6" width="7" height="7" rx="2" stroke="currentColor" ' +
    'stroke-width="1.5" fill="none"/><rect x="13.4" y="3.6" width="7" height="7" rx="2" ' +
    'stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="3.6" y="13.4" width="7" ' +
    'height="7" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="13.4" ' +
    'y="13.4" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.5" ' +
    'fill="none" opacity=".55"/></svg>';

  const catCount = h('span', { class: 'un-count' });
  const catSummary = h('span', { class: 'un-summary' });
  const catGrid = h('div', { class: 'un-cat-grid' });
  const catToggle = h(
    'button',
    {
      class: 'un-drawer-toggle',
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': 'un-cat-drawer',
      onclick: () => setCatOpen(!catOpen),
    },
    h('span', { class: 'un-drawer-ic', html: catSvg }),
    h(
      'span',
      { class: 'un-drawer-titles' },
      h(
        'span',
        { class: 'un-drawer-title-row' },
        h('span', { class: 'un-drawer-title', text: '单位分类' }),
        catCount,
      ),
      catSummary,
    ),
    h('span', { class: 'un-drawer-chevron', html: chevronSvg }),
  );
  const catBody = h(
    'div',
    { class: 'un-drawer-body', id: 'un-cat-drawer' },
    h('div', { class: 'un-drawer-inner' }, catGrid),
  );
  const catDrawer = h('div', { class: 'un-drawer' }, h('div', { class: 'un-drawer-hd' }, catToggle), catBody);

  const quickBox = h('div', {});
  const listBox = h('div', {});
  const prinBox = h('div', {});
  const srcBox = h('div', {});
  const ladderBox = h('div', {});
  const ladderCard = card({ title: 'SI 前缀阶梯', note: '10 的幂', delay: 4 }, ladderBox);

  refs.input = h('input', {
    class: 'amount-input',
    type: 'text',
    inputmode: 'decimal',
    value: String(state.value),
    'aria-label': '数值',
    autocomplete: 'off',
    title: '支持算式，例如 1000/3',
    oninput: (e) => {
      const v = parseNumeric(e.target.value);
      if (!Number.isFinite(v)) return;
      state.value = v;
      draw();
      save();
    },
    onblur: (e) => {
      const v = parseNumeric(e.target.value);
      if (!Number.isFinite(v)) {
        e.target.value = String(state.value);
        return;
      }
      state.value = v;
      e.target.value = String(Number(v.toPrecision(12)));
      draw();
      save();
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') e.target.blur();
    },
    onfocus: (e) => e.target.select(),
  });

  refs.fromBtn = h('button', { class: 'picker', type: 'button', onclick: () => pickUnit('from') });
  refs.toBtn = h('button', { class: 'picker', type: 'button', onclick: () => pickUnit('to') });
  refs.result = h('div', { class: 'result-value', text: '0' });
  refs.rateLine = h('div', { class: 'result-meta' });
  refs.dimBadge = h('span', { class: 'badge' });

  root.append(
    pageHead({
      kicker: 'Units · 单位',
      title: '从米到尺，<em>因子可溯</em>',
      desc: '14 类物理量、150+ 单位。每个换算因子都锚定到 SI 基准，并标注它的定义来源与量纲。',
    }),
    catDrawer,
    card(
      { title: '换算', note: '', delay: 0, glow: true, badge: '' },
      h('div', { class: 'amount-row' }, refs.input, h('span', { class: 'amount-suffix', text: '' })),
      h('div', { class: 'pickers' }, refs.fromBtn, h('span', { class: 'swap', style: { cursor: 'default' }, html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 12h16M15 7l5 5-5 5" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' }), refs.toBtn),
      h('div', { class: 'result' }, refs.result, refs.rateLine),
      resultActions(() => {
        const c = cat();
        const f = U(c, state.from);
        const t = U(c, state.to);
        const out = convert(c, state.value, state.from, state.to);
        const factor = factorOf(c, state.from, state.to);
        return [
          `${fmt(state.value, 8)} ${f.symbol} = ${fmt(out, 7)} ${t.symbol}`,
          c.affine ? '仿射温标换算（先归一、再平移）' : `1 ${f.symbol} = ${fmt(factor, 7)} ${t.symbol}`,
          `量纲 ${c.dim}`,
        ].join('\n');
      }, 'MyBench · 单位换算'),
    ),
    card({ title: '全部单位', note: '点击设为源 · ☆ 收藏', delay: 1 }, quickBox, listBox),
    card({ title: '换算原理', badge: '逐步可复算', delay: 2 }, prinBox),
    card({ title: '定义依据', delay: 3 }, srcBox),
    ladderCard,
  );

  // 顶部副标题里的单位符号
  const suffix = root.querySelector('.amount-suffix');

  function setSource(id) {
    const c = cat();
    if (id === state.from) return;
    const oldFrom = state.from;
    if (id === state.to) state.to = oldFrom;
    // 保持物理量不变：把当前值换算到新源单位
    state.value = Number(convert(c, state.value, oldFrom, id).toPrecision(8));
    state.from = id;
    touchUnit(c.id, id);
    refs.input.value = String(state.value);
    draw();
    save();
    haptic(6);
  }

  function pickUnit(which) {
    const c = cat();
    const rank = (u) => (isFav(c.id, u.id) ? 0 : isRecent(c.id, u.id) ? 1 : 2);
    openSheet({
      title: which === 'from' ? '选择源单位' : '选择目标单位',
      sub: `${c.name} · ${c.units.length} 个单位 · 量纲 ${c.dim}`,
      placeholder: '搜索单位名称或符号',
      items: [...c.units]
        .sort((a, b) => rank(a) - rank(b) || b.factor - a.factor)
        .map((u) => {
          const r = rank(u);
          return {
            key: u.id,
            lead: r === 0 ? '★' : r === 1 ? '🕘' : '',
            label: `${u.name}  ${u.symbol}`,
            sub: `${c.affine ? '仿射温标' : `1 ${u.symbol} = ${fmt(u.factor, 6)} ${c.base}`}${r === 0 ? ' · 收藏' : r === 1 ? ' · 最近' : ''}`,
            active: u.id === state[which],
          };
        }),
      onPick: (id) => {
        if (which === 'from') {
          setSource(id);
          return;
        }
        if (id === state.to || id === state.from) return;
        state.to = id;
        touchUnit(c.id, id);
        refs.input.value = String(state.value);
        draw();
        save();
        haptic(6);
      },
    });
  }

  function drawQuick() {
    const c = cat();
    const seen = new Set();
    const items = [];
    for (const key of [...favorites, ...recents]) {
      const [cc, u] = key.split(':');
      if (cc !== c.id || seen.has(u)) continue;
      const unit = c.units.find((x) => x.id === u);
      if (!unit) continue;
      seen.add(u);
      items.push({ unit, fav: favorites.includes(key) });
      if (items.length >= 8) break;
    }

    if (!items.length) {
      quickBox.replaceChildren(
        h('p', { class: 'quick-empty small', text: '点单位右侧的 ☆ 收藏；收藏与最近使用的单位会出现在这里。' }),
      );
      return;
    }

    quickBox.replaceChildren(
      h(
        'div',
        { class: 'quick-hd' },
        h('span', { class: 'quick-cap', text: '收藏 / 最近' }),
        h('span', { class: 'small', text: '点击设为源单位' }),
      ),
      h(
        'div',
        { class: 'chips quick-chips' },
        ...items.map(({ unit, fav }) =>
          h(
            'button',
            {
              class: 'chip quick-chip' + (unit.id === state.from ? ' active' : ''),
              type: 'button',
              title: unit.name,
              onclick: () => setSource(unit.id),
            },
            h('span', { class: 'ico', text: fav ? '★' : '🕘' }),
            unit.symbol,
            h('span', { class: 'quick-name', text: unit.name }),
          ),
        ),
      ),
    );
  }

  function setCatOpen(open) {
    catOpen = !!open;
    store.set('units.catOpen', catOpen);
    catDrawer.classList.toggle('open', catOpen);
    catToggle.setAttribute('aria-expanded', String(catOpen));
    catBody.setAttribute('aria-hidden', String(!catOpen));
    catBody.inert = !catOpen;
  }

  function drawCategories() {
    const c = cat();
    catCount.textContent = `${CATEGORIES.length} 类`;
    catSummary.textContent = `${c.name} · ${c.units.length} 个单位 · ${c.dim}`;
    catGrid.replaceChildren(
      ...CATEGORIES.map((x) =>
        h(
          'button',
          {
            class: 'un-cat' + (x.id === state.cat ? ' active' : ''),
            type: 'button',
            'aria-pressed': String(x.id === state.cat),
            onclick: () => {
              if (x.id !== state.cat) {
                setCategory(x.id);
                refs.input.value = String(state.value);
                draw();
                haptic(8);
                save();
              }
              drawCategories();
              setCatOpen(false);
            },
          },
          h('span', { class: 'un-cat-ic', text: EMOJI[x.id] || '•' }),
          h(
            'span',
            { class: 'un-cat-main' },
            h('span', { class: 'un-cat-name', text: x.name }),
            h('span', { class: 'un-cat-meta', text: `${x.units.length} 个单位` }),
          ),
        ),
      ),
    );
  }

  function drawPickers() {
    const c = cat();
    const f = U(c, state.from);
    const t = U(c, state.to);
    refs.fromBtn.replaceChildren(
      h('span', { class: 'p-main' },
        h('span', { class: 'p-code', text: f.symbol }),
        h('span', { class: 'p-name', text: f.name }),
      ),
    );
    refs.toBtn.replaceChildren(
      h('span', { class: 'p-main' },
        h('span', { class: 'p-code', text: t.symbol }),
        h('span', { class: 'p-name', text: t.name }),
      ),
    );
    suffix.textContent = f.symbol;
  }

  function drawList() {
    const c = cat();
    const value = state.value;
    const rows = c.affine ? [...c.units] : [...c.units].sort((a, b) => b.factor - a.factor);
    const vals = rows.map((u) => ({ u, v: convert(c, value, state.from, u.id) }));
    const logs = vals.map((x) => Math.log10(Math.max(Math.abs(x.v), 1e-12)));
    const lo = Math.min(...logs);
    const hi = Math.max(...logs);
    const span = hi - lo || 1;

    listBox.replaceChildren(
      h(
        'div',
        { class: 'unit-list' },
        ...vals.map(({ u, v }, i) => {
          const w = value === 0 ? 0 : 6 + 94 * ((logs[i] - lo) / span);
          const fav = isFav(c.id, u.id);
          return h(
            'div',
            {
              class: 'unit-row' + (u.id === state.from ? ' hl' : ''),
              onclick: () => setSource(u.id),
            },
            h(
              'div',
              { class: 'u-name' },
              h('span', { text: u.name }),
              h('span', { class: 'u-sym', text: u.symbol }),
            ),
            h('div', { class: 'u-value' }, fmt(v, 6), h('span', { class: 'u-unit', text: u.symbol })),
            h('button', {
              class: 'u-fav' + (fav ? ' on' : ''),
              type: 'button',
              'aria-label': `${fav ? '取消收藏' : '收藏'} ${u.name}`,
              'aria-pressed': String(fav),
              title: fav ? '取消收藏' : '收藏',
              text: fav ? '★' : '☆',
              onclick: (e) => {
                e.stopPropagation();
                toggleFavorite(c.id, u.id);
                drawList();
                drawQuick();
                haptic(4);
              },
            }),
            c.affine ? null : h('span', { class: 'u-bar', style: { width: `${w}%` } }),
          );
        }),
      ),
    );
  }

  function drawPrinciple() {
    const c = cat();
    const f = U(c, state.from);
    const t = U(c, state.to);
    const out = convert(c, state.value, state.from, state.to);
    const factor = factorOf(c, state.from, state.to);

    refs.result.textContent = fmt(out, 7);
    refs.rateLine.replaceChildren(
      h('span', { text: c.affine ? `${f.symbol} → ${t.symbol}` : `1 ${f.symbol} = ${fmt(factor, 7)} ${t.symbol}` }),
      h('span', { text: `量纲 ${c.dim}` }),
    );

    prinBox.replaceChildren(principle(c, state.value, state.from, state.to));
    if (chainSvg(c, state.from, state.to)) {
      prinBox.append(h('div', { html: chainSvg(c, state.from, state.to) }));
    }
    if (c.affine) {
      prinBox.append(
        h('div', { class: 'mt-12' }, notice('温度换算不能只乘一个系数：必须先归一到基准温标，再做平移。直接用比例相乘会得到错误结果。', 'info')),
      );
    }
  }

  function drawSource() {
    const c = cat();
    const f = U(c, state.from);
    const t = U(c, state.to);
    srcBox.replaceChildren(
      defList([
        ['量纲', `<span class="mono">${c.dim}</span>`],
        ['基准单位', `${c.baseName} <span class="mono">${c.base}</span>`],
        ['换算类型', c.affine ? '仿射变换 y = a·x + b' : '线性缩放 y = k·x'],
        ['源单位', `${f.name} <span class="mono">${f.symbol}</span>${f.note ? ' · ' + f.note : ''}`],
        ['目标单位', `${t.name} <span class="mono">${t.symbol}</span>${t.note ? ' · ' + t.note : ''}`],
      ]),
      h('p', { class: 'hint mt-12', text: c.source }),
    );
  }

  function drawLadder() {
    const c = cat();
    if (!c.ladder) {
      ladderCard.hidden = true;
      return;
    }
    ladderCard.hidden = false;
    const baseVal = c.affine ? NaN : state.value * U(c, state.from).factor;
    const unit = c.ladder.unit;
    const rows = SI_PREFIXES.filter((p) => p.exp >= -9 && p.exp <= 12).map((p) => ({
      ...p,
      v: baseVal / Math.pow(10, p.exp),
    }));
    const logs = rows.map((r) => Math.log10(Math.max(Math.abs(r.v), 1e-12)));
    const lo = Math.min(...logs);
    const hi = Math.max(...logs);
    const span = hi - lo || 1;

    ladderBox.replaceChildren(
      h(
        'div',
        { class: 'bars' },
        ...rows.map((r, i) =>
          h(
            'div',
            { class: 'bar-row' },
            h('span', { class: 'bar-label' }, h('span', { text: `${r.p}${unit}` })),
            h('span', { class: 'bar-track' },
              h('span', {
                class: 'bar-fill' + (r.exp < 0 ? ' warm' : ''),
                style: { width: `${clamp(8 + 92 * ((logs[i] - lo) / span), 8, 100)}%`, '--d': i },
              }),
            ),
            h('span', { class: 'bar-value', text: fmt(r.v, 5) }),
          ),
        ),
      ),
      h('p', { class: 'small mt-12', text: `把当前数值 ${fmt(baseVal, 6)} ${unit} 依次写成不同 SI 前缀下的读数。条形长度按数值的对数归一，数值越大条越长；前缀只改变数量级，不改变物理量。` }),
    );
  }

  function draw() {
    drawPickers();
    drawQuick();
    drawList();
    drawPrinciple();
    drawSource();
    drawLadder();
  }

  drawCategories();
  setCatOpen(catOpen);
  draw();
  return () => {};
}
