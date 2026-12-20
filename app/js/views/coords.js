/* ============================================================
 * views/coords.js — 大地坐标 / ECEF / 东北天（ENU）
 * ============================================================ */

import { h, s, fixed, store, haptic, toast } from '../util.js';
import { parseNumeric } from '../expr.js';
import { pageHead, card, notice, defList, resultActions } from '../ui/kit.js';
import {
  ELLIPSOIDS,
  DEFAULT_ELLIPSOID,
  getEllipsoid,
  geodeticToEcef,
  ecefToGeodetic,
  geodeticToEnu,
  enuToGeodetic,
  enuToEcef,
  enuToPolar,
  parseAngle,
  formatDms,
  formatAngle,
  geocentricRadius,
} from '../data/coords.js';

const STORE_KEY = 'coords.state';

/* 三维视图实例（按卡片容器复用；离开页面后由渲染循环自行释放） */
let enu3dState = null;
const DEFAULT_POINT = { lat: 39.9087, lon: 116.3975, h: 44 };
const PRESETS = [
  { name: '天安门', lat: 39.9087, lon: 116.3975, h: 44 },
  { name: '珠峰', lat: 27.9881, lon: 86.925, h: 8848.86 },
  { name: '赤道 0°', lat: 0, lon: 0, h: 0 },
  { name: '北极', lat: 90, lon: 0, h: 0 },
];
const ELLIPSOID_USE = {
  wgs84: 'GPS / GNSS 与大多数在线地图的通用基准',
  cgcs2000: '中国 2000 国家大地坐标系（2000 国家重力基准）',
  grs80: 'NAD83 等区域基准采用的椭球',
  krasovsky: '北京 54、西安 80 等旧制坐标常用椭球',
  intl1924: '历史海图与早期国际地图',
};

const clampLat = (v) => Math.min(90, Math.max(-90, v));
const clampLon = (v) => Math.min(180, Math.max(-180, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/* ---------------- 状态 ---------------- */

const savedRaw = store.get(STORE_KEY, null);
const saved = savedRaw && typeof savedRaw === 'object' ? savedRaw : {};

const state = {
  ell: ELLIPSOIDS[saved.ell] ? saved.ell : DEFAULT_ELLIPSOID,
  mode: saved.mode === 'ecef2geo' ? 'ecef2geo' : 'geo2ecef',
  enuMode: saved.enuMode === 'enu2geo' ? 'enu2geo' : 'geo2enu',
  lat: clampLat(num(saved.lat, DEFAULT_POINT.lat)),
  lon: clampLon(num(saved.lon, DEFAULT_POINT.lon)),
  h: num(saved.h, DEFAULT_POINT.h),
  originLat: clampLat(num(saved.originLat, DEFAULT_POINT.lat)),
  originLon: clampLon(num(saved.originLon, DEFAULT_POINT.lon)),
  originH: num(saved.originH, DEFAULT_POINT.h),
  e: num(saved.e, 0),
  n: num(saved.n, 0),
  u: num(saved.u, 0),
};

{
  const e = geodeticToEcef({ lat: state.lat, lon: state.lon, h: state.h }, getEllipsoid(state.ell));
  state.x = e.x;
  state.y = e.y;
  state.z = e.z;
}

function save() {
  store.set(STORE_KEY, {
    ell: state.ell,
    mode: state.mode,
    enuMode: state.enuMode,
    lat: state.lat,
    lon: state.lon,
    h: state.h,
    originLat: state.originLat,
    originLon: state.originLon,
    originH: state.originH,
    e: state.e,
    n: state.n,
    u: state.u,
  });
}

/* ---------------- 格式化 ---------------- */

const angleText = (v) => String(Number(Number(v).toFixed(8)));
const meterText = (v) => String(Number(Number(v).toFixed(3)));
const nz = (v) => (Math.abs(v) < 0.0005 ? 0 : v);

function pointFromState() {
  return { lat: state.lat, lon: state.lon, h: state.h };
}

function originFromState() {
  return { lat: state.originLat, lon: state.originLon, h: state.originH };
}

function ecefFromState() {
  return geodeticToEcef(pointFromState(), getEllipsoid(state.ell));
}

function applyParams(params) {
  if (params.ell && ELLIPSOIDS[params.ell]) state.ell = params.ell;
  const ell = getEllipsoid(state.ell);

  let hasEcef = false;
  for (const key of ['x', 'y', 'z']) {
    if (params[key] != null && Number.isFinite(Number(params[key]))) {
      state[key] = Number(params[key]);
      hasEcef = true;
    }
  }

  if (hasEcef) {
    const g = ecefToGeodetic({ x: state.x, y: state.y, z: state.z }, ell);
    state.lat = g.lat;
    state.lon = g.lon;
    state.h = g.h;
  } else {
    let geoChanged = false;
    if (params.lat != null) {
      const v = parseAngle(params.lat);
      if (Number.isFinite(v)) {
        state.lat = clampLat(v);
        geoChanged = true;
      }
    }
    if (params.lon != null) {
      const v = parseAngle(params.lon);
      if (Number.isFinite(v)) {
        state.lon = clampLon(v);
        geoChanged = true;
      }
    }
    if (params.h != null && Number.isFinite(Number(params.h))) {
      state.h = Number(params.h);
      geoChanged = true;
    }
    if (geoChanged) {
      const e = geodeticToEcef(pointFromState(), ell);
      state.x = e.x;
      state.y = e.y;
      state.z = e.z;
    }
  }

  if (params.mode === 'geo2ecef' || params.mode === 'ecef2geo') state.mode = params.mode;
  else if (hasEcef) state.mode = 'ecef2geo';
  else if (params.lat != null || params.lon != null || params.h != null) state.mode = 'geo2ecef';
  if (params.enuMode === 'geo2enu' || params.enuMode === 'enu2geo') state.enuMode = params.enuMode;
}

/* ---------------- 视图 ---------------- */

export function render(root, params = {}) {
  root.innerHTML = '';
  applyParams(params);

  const refs = {};
  const inputs = {};

  function refreshReadouts() {
    drawResult();
    drawEnu();
    drawSteps();
    drawEllipsoid();
  }

  function syncEcef() {
    const e = ecefFromState();
    state.x = e.x;
    state.y = e.y;
    state.z = e.z;
    if (inputs.x) inputs.x.value = meterText(state.x);
    if (inputs.y) inputs.y.value = meterText(state.y);
    if (inputs.z) inputs.z.value = meterText(state.z);
  }

  function syncGeo() {
    const g = ecefToGeodetic({ x: state.x, y: state.y, z: state.z }, getEllipsoid(state.ell));
    state.lat = g.lat;
    state.lon = g.lon;
    state.h = g.h;
    if (inputs.lat) inputs.lat.value = angleText(state.lat);
    if (inputs.lon) inputs.lon.value = angleText(state.lon);
    if (inputs.h) inputs.h.value = meterText(state.h);
  }

  /* ---- 输入工厂 ---- */

  const fieldShell = (label, input, unit) =>
    h(
      'label',
      { class: 'coord-field' },
      h('span', { class: 'form-label', text: label }),
      h('span', { class: 'field' }, input, unit ? h('span', { class: 'field-unit', text: unit }) : null),
    );

  function makeAngle(key, label, axis, onChange = syncEcef) {
    const input = h('input', {
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      'aria-label': label,
      placeholder: axis === 'lat' ? '39.9087 或 39°54′31″N' : '116.3975 或 116°23′51″E',
      title: '支持十进制度，也支持粘贴度分秒',
      oninput: (e) => {
        const raw = e.target.value.trim();
        const v = parseAngle(raw);
        const limit = axis === 'lat' ? 90 : 180;
        const valid = raw !== '' && Number.isFinite(v) && Math.abs(v) <= limit;
        e.target.classList.toggle('bad', raw !== '' && !valid);
        if (!valid) return;
        state[key] = v;
        onChange();
        refreshReadouts();
        save();
      },
      onblur: (e) => {
        e.target.classList.remove('bad');
        e.target.value = angleText(state[key]);
      },
      onfocus: (e) => e.target.select(),
    });
    input.value = angleText(state[key]);
    inputs[key] = input;
    return fieldShell(label, input, '°');
  }

  function makeNumber(key, label, unit, onChange = () => {}) {
    const input = h('input', {
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      'aria-label': label,
      title: '支持算式，例如 1000+50',
      oninput: (e) => {
        const raw = e.target.value.trim();
        const v = parseNumeric(raw);
        const valid = raw !== '' && Number.isFinite(v);
        e.target.classList.toggle('bad', raw !== '' && !valid);
        if (!valid) return;
        state[key] = v;
        onChange();
        refreshReadouts();
        save();
      },
      onblur: (e) => {
        e.target.classList.remove('bad');
        e.target.value = meterText(state[key]);
      },
      onfocus: (e) => e.target.select(),
    });
    input.value = meterText(state[key]);
    inputs[key] = input;
    return fieldShell(label, input, unit);
  }

  function seg(items, get, onPick) {
    const buttons = items.map(([value, label]) =>
      h('button', {
        class: 'seg-btn',
        type: 'button',
        dataset: { value },
        text: label,
        onclick: () => {
          if (get() === value) return;
          onPick(value);
          sync();
          refreshReadouts();
          save();
          haptic(4);
        },
      }),
    );
    const sync = () =>
      buttons.forEach((b) => {
        const on = b.dataset.value === get();
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    sync();
    return { el: h('div', { class: 'seg', role: 'group' }, ...buttons), sync };
  }

  /* ---- 坐标换算卡 ---- */

  const ellSelect = h(
    'select',
    {
      'aria-label': '参考椭球',
      onchange: (e) => {
        if (!ELLIPSOIDS[e.target.value]) return;
        state.ell = e.target.value;
        syncEcef();
        refreshReadouts();
        save();
        haptic(4);
      },
    },
    ...Object.values(ELLIPSOIDS).map((ell) =>
      h('option', { value: ell.id, text: `${ell.name} · 1/f ${ell.invF}` }),
    ),
  );
  ellSelect.value = state.ell;

  const ellRow = h(
    'label',
    { class: 'coord-field' },
    h('span', { class: 'form-label', text: '参考椭球' }),
    h('span', { class: 'field' }, ellSelect),
  );

  refs.ellLine = h('p', { class: 'small mt-8' });

  const geoBox = h(
    'div',
    { class: 'form-grid mt-12' },
    makeAngle('lat', '纬度 φ', 'lat'),
    makeAngle('lon', '经度 λ', 'lon'),
    makeNumber('h', '大地高 h', 'm', syncEcef),
  );

  const ecefBox = h(
    'div',
    { class: 'form-grid mt-12' },
    makeNumber('x', 'ECEF X', 'm', syncGeo),
    makeNumber('y', 'ECEF Y', 'm', syncGeo),
    makeNumber('z', 'ECEF Z', 'm', syncGeo),
  );
  geoBox.hidden = state.mode !== 'geo2ecef';
  ecefBox.hidden = state.mode !== 'ecef2geo';

  const modeSeg = seg(
    [
      ['geo2ecef', '输入大地坐标'],
      ['ecef2geo', '输入 ECEF'],
    ],
    () => state.mode,
    (mode) => {
      state.mode = mode;
      geoBox.hidden = mode !== 'geo2ecef';
      ecefBox.hidden = mode !== 'ecef2geo';
    },
  );

  const presetChips = h(
    'div',
    { class: 'chips mt-12' },
    ...PRESETS.map((p) =>
      h('button', {
        class: 'chip',
        type: 'button',
        text: p.name,
        onclick: () => applyPoint(p),
      }),
    ),
  );

  refs.hero = h('div', { class: 'coord-hero' });
  refs.defs = h('div', { class: 'mt-12' });
  refs.modeHint = h('div', { class: 'coord-mode-hint mt-8' });
  refs.inputLabel = h('div', { class: 'coord-io-label' });
  refs.outputLabel = h('div', { class: 'coord-io-label coord-io-out' });

  const resultCard = card(
    { title: '坐标换算', note: 'WGS84 等椭球', glow: true, delay: 0 },
    ellRow,
    refs.ellLine,
    h('p', { class: 'small coord-mode-help', text: '先选你手上已有的坐标，填入后另一侧会自动算出来。' }),
    h('div', { class: 'mt-8' }, modeSeg.el),
    refs.modeHint,
    refs.inputLabel,
    geoBox,
    ecefBox,
    presetChips,
    refs.outputLabel,
    refs.hero,
    refs.defs,
    resultActions(() => copyPayload(), 'MyBench · 坐标转换'),
  );

  /* ---- 东北天卡 ---- */

  const originBox = h(
    'div',
    { class: 'form-grid mt-12' },
    makeAngle('originLat', '起点纬度 φ₀', 'lat', () => {}),
    makeAngle('originLon', '起点经度 λ₀', 'lon', () => {}),
    makeNumber('originH', '起点高 h₀', 'm'),
  );

  const useCurrentBtn = h('button', {
    class: 'btn sm ghost',
    type: 'button',
    text: '把上方点设为起点',
    onclick: () => {
      state.originLat = state.lat;
      state.originLon = state.lon;
      state.originH = state.h;
      inputs.originLat.value = angleText(state.originLat);
      inputs.originLon.value = angleText(state.originLon);
      inputs.originH.value = meterText(state.originH);
      refreshReadouts();
      save();
      haptic(5);
    },
  });

  const enuBox = h(
    'div',
    { class: 'form-grid mt-12' },
    makeNumber('e', '东向 E', 'm'),
    makeNumber('n', '北向 N', 'm'),
    makeNumber('u', '天向 U', 'm'),
  );
  enuBox.hidden = state.enuMode !== 'enu2geo';

  const enuSeg = seg(
    [
      ['geo2enu', '已知目标点'],
      ['enu2geo', '已知东北天'],
    ],
    () => state.enuMode,
    (mode) => setEnuMode(mode),
  );

  function applyPoint(p) {
    state.lat = clampLat(Number(p.lat));
    state.lon = clampLon(Number(p.lon));
    state.h = Number(p.h) || 0;
    inputs.lat.value = angleText(state.lat);
    inputs.lon.value = angleText(state.lon);
    inputs.h.value = meterText(state.h);
    syncEcef();
    refreshReadouts();
    save();
    haptic(6);
  }

  function setEllipsoid(id) {
    if (!ELLIPSOIDS[id] || state.ell === id) return;
    state.ell = id;
    ellSelect.value = id;
    syncEcef();
    refreshReadouts();
    save();
    haptic(4);
  }

  function setEnuMode(mode) {
    state.enuMode = mode;
    enuBox.hidden = mode !== 'enu2geo';
    if (mode === 'enu2geo') {
      const enu = geodeticToEnu(pointFromState(), originFromState(), getEllipsoid(state.ell));
      state.e = enu.e;
      state.n = enu.n;
      state.u = enu.u;
      inputs.e.value = meterText(state.e);
      inputs.n.value = meterText(state.n);
      inputs.u.value = meterText(state.u);
    }
    enuSeg.sync();
  }

  refs.enuHint = h('div', { class: 'coord-mode-hint mt-8' });
  refs.enuSource = h('div', { class: 'coord-source mt-8' });
  refs.enuHero = h('div', { class: 'coord-hero mt-8' });
  refs.enuZero = h('p', { class: 'small coord-zero', hidden: true });
  refs.enuViz = h('div', { class: 'coord-viz mt-12' });
  refs.enuDetails = h('div', { class: 'mt-12' });
  refs.enuOutLabel = h('div', { class: 'coord-io-label coord-io-out' });

  const enuCard = card(
    { title: '东北天 · ENU', note: '以起点为原点', delay: 1 },
    h('p', {
      class: 'small',
      text: '起点 O 是「你站的位置」，目标点 P 是「要描述的地方」：E 向东、N 向北、U 指向天顶。先定起点，再选你已知的是 P 还是偏移。',
    }),
    h('div', { class: 'coord-io-label' },
      h('span', { class: 'coord-io-badge in', text: '① 起点' }),
      h('span', { text: 'ENU 原点 O 的经纬高' }),
    ),
    originBox,
    h('div', { class: 'coord-actions mt-12' }, useCurrentBtn),
    h('div', { class: 'coord-io-label' },
      h('span', { class: 'coord-io-badge in', text: '② 已知' }),
      h('span', { text: '你手上有的是哪一组' }),
    ),
    enuSeg.el,
    refs.enuHint,
    refs.enuSource,
    enuBox,
    refs.enuOutLabel,
    refs.enuHero,
    refs.enuZero,
    refs.enuViz,
    refs.enuDetails,
  );

  /* ---- 依据卡 ---- */

  refs.steps = h('div', { class: 'steps coord-steps' });
  const stepsCard = card({ title: '计算依据', badge: '逐步可复算', delay: 2 }, refs.steps);

  /* ---- 椭球卡 ---- */

  refs.ellDefs = h('div', {});
  const ellCard = card(
    { title: '椭球参数', note: '常量来自定义', delay: 3 },
    refs.ellDefs,
    h('div', { class: 'mt-12' }, notice('WGS84 与 CGCS2000 的扁率略有差异，地面坐标差异通常在厘米以内；旧制北京 54 / 西安 80 使用克拉索夫斯基椭球，与 GPS 结果可能相差上百米。')),
  );

  /* ---- 小课堂 ---- */

  const classNav = h('div', { class: 'class-tabs', role: 'tablist', 'aria-label': '坐标小课堂' });
  const classBody = h('div', { class: 'class-body' });

  const classItems = [
    { label: '① 三种写法', build: buildBasicLesson },
    { label: '② 度分秒', build: buildAngleLesson },
    { label: '③ 东北天', build: buildEnuLesson },
    { label: '④ 椭球', build: buildEllipsoidLesson },
    { label: '⑤ 小测', build: buildQuizLesson },
  ];
  let classIndex = 0;
  const classButtons = classItems.map((item, i) =>
    h('button', {
      class: 'class-tab',
      type: 'button',
      role: 'tab',
      text: item.label,
      onclick: () => {
        if (classIndex === i) return;
        classIndex = i;
        syncClass();
        haptic(4);
      },
    }),
  );

  function syncClass() {
    classButtons.forEach((b, i) => {
      b.classList.toggle('active', i === classIndex);
      b.setAttribute('aria-selected', String(i === classIndex));
    });
    classBody.replaceChildren(classItems[classIndex].build());
  }

  function classItem(title, value, note) {
    return h(
      'div',
      { class: 'class-item' },
      h('div', { class: 'class-item-hd' },
        h('span', { class: 'class-item-title', text: title }),
        h('span', { class: 'class-item-note', text: note }),
      ),
      h('div', { class: 'class-item-val', text: value }),
    );
  }

  function classNote(title, text) {
    return h('div', { class: 'class-note' }, h('b', { text: title }), h('span', { text }));
  }

  function earthFigure() {
    return s(
      'svg',
      { viewBox: '0 0 320 152', class: 'class-fig', role: 'img', 'aria-label': '大地坐标、地心坐标与当地天顶方向' },
      s('defs', {},
        s('radialGradient', { id: 'classEarthFill', cx: '50%', cy: '40%', r: '72%' },
          s('stop', { offset: '0%', 'stop-color': '#4ee0ff', 'stop-opacity': '0.3' }),
          s('stop', { offset: '100%', 'stop-color': '#8f7bff', 'stop-opacity': '0.04' }),
        ),
      ),
      s('ellipse', { cx: 150, cy: 82, rx: 124, ry: 54, fill: 'url(#classEarthFill)', stroke: 'rgba(78,224,255,0.42)', 'stroke-width': '1.2' }),
      s('line', { x1: 34, y1: 82, x2: 266, y2: 82, stroke: 'rgba(255,255,255,0.12)', 'stroke-width': '1', 'stroke-dasharray': '2 4' }),
      s('line', { x1: 150, y1: 82, x2: 238, y2: 47, stroke: 'rgba(255,110,199,0.5)', 'stroke-width': '1.1', 'stroke-dasharray': '3 3' }),
      s('line', { x1: 238, y1: 47, x2: 253, y2: 20, stroke: 'rgba(78,224,255,0.75)', 'stroke-width': '1.1' }),
      s('circle', { cx: 150, cy: 82, r: '3', fill: '#8f7bff' }),
      s('circle', { cx: 238, cy: 47, r: '4', fill: '#ff6ec7' }),
      s('text', { x: 150, y: 99, 'text-anchor': 'middle', 'font-size': '9', fill: '#8f7bff' }, '地心 O'),
      s('text', { x: 238, y: 37, 'text-anchor': 'middle', 'font-size': '9', fill: '#ff6ec7' }, 'P'),
      s('text', { x: 258, y: 18, 'font-size': '8.5', fill: '#4ee0ff' }, '天顶'),
      s('text', { x: 58, y: 128, 'font-size': '8.5', fill: '#7d89a3' }, '赤道面'),
      s('text', { x: 204, y: 122, 'font-size': '8.5', fill: '#7d89a3' }, '椭球面'),
    );
  }

  function enuFigure() {
    return s(
      'svg',
      { viewBox: '0 0 320 140', class: 'class-fig', role: 'img', 'aria-label': '东北天坐标的东、北、天三个方向' },
      s('line', { x1: 52, y1: 112, x2: 264, y2: 112, stroke: 'rgba(78,224,255,0.55)', 'stroke-width': '1.2' }),
      s('line', { x1: 160, y1: 112, x2: 160, y2: 18, stroke: 'rgba(168,255,122,0.55)', 'stroke-width': '1.2' }),
      s('line', { x1: 160, y1: 112, x2: 224, y2: 62, stroke: 'rgba(255,110,199,0.55)', 'stroke-width': '1.1', 'stroke-dasharray': '3 3' }),
      s('circle', { cx: 160, cy: 112, r: '4', fill: '#4ee0ff' }),
      s('text', { x: 264, y: 105, 'text-anchor': 'end', 'font-size': '9', fill: '#4ee0ff' }, 'E 东'),
      s('text', { x: 168, y: 26, 'font-size': '9', fill: '#a8ff7a' }, 'N 北'),
      s('text', { x: 160, y: 130, 'text-anchor': 'middle', 'font-size': '8.5', fill: '#7d89a3' }, '起点 O'),
      s('text', { x: 228, y: 58, 'font-size': '9', fill: '#ff6ec7' }, 'U 天顶'),
      s('text', { x: 228, y: 70, 'font-size': '7.5', fill: '#7d89a3' }, '垂直纸面'),
      s('text', { x: 92, y: 70, 'font-size': '8.5', fill: '#7d89a3' }, '切平面 E–N'),
    );
  }

  function enuPlot(enu, polar) {
    const fmtLen = (v) => {
      const a = Math.abs(v);
      if (a < 0.0005) return '0 m';
      if (a >= 1000) return `${(v / 1000).toFixed(2)} km`;
      if (a >= 100) return `${v.toFixed(0)} m`;
      return `${v.toFixed(1)} m`;
    };
    const rad = (deg) => (deg * Math.PI) / 180;
    const azDeg = ((polar.azimuth % 360) + 360) % 360;
    const az = rad(azDeg);
    const elev = polar.elevation;
    const d = Math.max(0, polar.horizontal);
    const u = enu.u;
    const e = enu.e;
    const n = enu.n;
    const hasOffset = d > 0.0005 || Math.abs(u) > 0.0005;

    /* 等轴测投影：E 向右上，N 向左上，U 竖直向上 */
    const CX = 160;
    const CY = 160;
    const COS = 0.866;
    const SIN = 0.5;
    const maxGround = Math.max(Math.abs(e), Math.abs(n));

    const pt = (gx, gn, gu = 0) => ({
      x: CX + (gx - gn) * COS,
      y: CY - (gx + gn) * SIN - gu,
    });

    const layout = (kk) => {
      const ep = e * kk;
      const np = n * kk;
      const up = u * kk;
      const base = maxGround * kk;
      const axisG = base > 0.5 ? Math.min(122, Math.max(base * 1.18, 44)) : 94;
      const uLen = Math.abs(up) > 0.5 ? Math.min(112, Math.max(Math.abs(up) + 18, 88)) : 88;
      return {
        ep,
        np,
        up,
        base,
        axisG,
        uLen,
        O: { x: CX, y: CY },
        Pp: pt(ep, np, 0),
        P: pt(ep, np, up),
        Eend: pt(axisG, 0, 0),
        Nend: pt(0, axisG, 0),
        NEend: pt(axisG, axisG, 0),
        Uend: { x: CX, y: CY - uLen },
      };
    };

    const measure = (L) => {
      const pts = [L.O, L.Pp, L.P, L.Eend, L.Nend, L.NEend, L.Uend];
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs) - 26;
      const maxX = Math.max(...xs) + 26;
      const minY = Math.min(...ys) - 18;
      const maxY = Math.max(...ys) + 24;
      return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
    };

    let k = 1;
    const kg = maxGround > 0.0005 ? 108 / maxGround : Infinity;
    const ku = Math.abs(u) > 0.0005 ? 104 / Math.abs(u) : Infinity;
    k = Math.min(kg, ku);
    if (!Number.isFinite(k) || k <= 0) k = 1;
    for (let i = 0; i < 2; i += 1) {
      const b = measure(layout(k));
      const shrink = Math.min(1, 300 / b.w, 208 / b.h);
      if (shrink >= 1) break;
      k *= shrink;
    }

    const L = layout(k);
    const { ep, np, up, base } = L;
    const { O, Pp, P, Eend, Nend, NEend, Uend } = L;

    const at = (p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    const toPath = (pts) => `M ${pts.map(at).join(' L ')}`;

    /* 地面方位角弧：从 N 起顺时针 */
    const arcPts = (r, a0, a1, steps) => {
      const out = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = a0 + ((a1 - a0) * i) / steps;
        out.push(pt(r * Math.sin(t), r * Math.cos(t), 0));
      }
      return out;
    };
    const rA = base > 0.5 ? Math.max(24, Math.min(58, base * 0.58)) : 30;
    const azArc =
      hasOffset && d > 0.05 && azDeg > 0.5 && azDeg < 359.5
        ? toPath(arcPts(rA, 0, az, Math.max(8, Math.round(azDeg / 6))))
        : null;

    /* 俯仰角弧：位于 O–P′–P 的竖直平面内 */
    const rE = base > 0.5 ? Math.max(20, Math.min(46, Math.min(d, Math.abs(polar.slant)) * k * 0.42)) : 22;
    let elevArc = null;
    if (hasOffset && d > 0.05 && Math.abs(elev) > 0.3) {
      const pts = [];
      const steps = Math.max(8, Math.round(Math.abs(elev) / 3));
      for (let i = 0; i <= steps; i += 1) {
        const t = rad(elev) * (i / steps);
        const g = Math.cos(t) * rE;
        pts.push(pt(g * Math.sin(az), g * Math.cos(az), rE * Math.sin(t)));
      }
      elevArc = toPath(pts);
    }

    const grid = [];
    if (base > 0.5) {
      for (let i = 1; i <= 3; i += 1) {
        const f = (base * i) / 4;
        const a = pt(0, f, 0);
        const b = pt(base, f, 0);
        const c = pt(f, 0, 0);
        const g = pt(f, base, 0);
        grid.push(
          s('line', {
            x1: a.x.toFixed(2),
            y1: a.y.toFixed(2),
            x2: b.x.toFixed(2),
            y2: b.y.toFixed(2),
            stroke: 'rgba(255,255,255,0.06)',
            'stroke-width': '1',
          }),
          s('line', {
            x1: c.x.toFixed(2),
            y1: c.y.toFixed(2),
            x2: g.x.toFixed(2),
            y2: g.y.toFixed(2),
            stroke: 'rgba(255,255,255,0.06)',
            'stroke-width': '1',
          }),
        );
      }
    }

    const mid = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const segLen = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

    /* 带底色的数值标签，避免压在距离线上 */
    const chip = (x, y, label, color) => {
      let w = 10;
      for (const ch of label) w += ch.charCodeAt(0) > 0x2e80 ? 9.4 : 5.4;
      return s(
        'g',
        {},
        s('rect', {
          x: (x - w / 2).toFixed(2),
          y: (y - 11.5).toFixed(2),
          width: w.toFixed(2),
          height: 15,
          rx: 4,
          fill: 'rgba(7,10,18,0.86)',
          stroke: color,
          'stroke-opacity': '0.32',
          'stroke-width': '1',
        }),
        s('text', { x: x.toFixed(2), y: y.toFixed(2), 'text-anchor': 'middle', 'font-size': '9.2', fill: color }, label),
      );
    };

    const dMid = mid(O, Pp);
    const uMid = mid(Pp, P, 0.55);
    const dNorm = (() => {
      const dx = Pp.x - O.x;
      const dy = Pp.y - O.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = dy / len;
      let ny = -dx / len;
      if (nx < 0) {
        nx = -nx;
        ny = -ny;
      }
      return { x: nx, y: ny };
    })();

    const b = measure(L);
    const fit = Math.min(1, 300 / b.w, 208 / b.h);
    const ox = 160 - (fit * (b.minX + b.maxX)) / 2;
    const oy = 40 + (208 - b.h * fit) / 2 - fit * b.minY;
    const sceneTransform = `translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${fit.toFixed(3)})`;

    return s(
      'svg',
      {
        viewBox: '0 0 320 252',
        class: 'coord-viz-svg',
        role: 'img',
        'aria-label': '东北天三维示意：E、N、U 轴，目标点 P、地面投影 P′、水平距离、高差、斜距、方位角与俯仰角',
      },
      s('text', { x: 12, y: 15, 'font-size': '8.5', fill: '#7d89a3' }, 'E / N 组成地面，U 指向天顶 · 图形自动缩放'),
      s('text', { x: 12, y: 28, 'font-size': '8.5', fill: '#5a6379' }, '弧线 = 方位角 / 俯仰角，数值见下方'),
      s(
        'g',
        { transform: sceneTransform },

      /* 地面 */
      s('path', {
        d: `M ${at(O)} L ${at(Eend)} L ${at(NEend)} L ${at(Nend)} Z`,
        fill: 'rgba(78,224,255,0.045)',
        stroke: 'rgba(78,224,255,0.16)',
        'stroke-width': '1',
      }),
      ...grid,

      /* 竖直平面 O–P′–P */
      hasOffset
        ? s('path', {
            d: `M ${at(O)} L ${at(Pp)} L ${at(P)} Z`,
            fill: 'rgba(255,110,199,0.06)',
            stroke: 'rgba(255,110,199,0.12)',
            'stroke-width': '1',
          })
        : null,

      /* 坐标轴 */
      s('line', { x1: CX, y1: CY, x2: Eend.x.toFixed(2), y2: Eend.y.toFixed(2), stroke: 'rgba(78,224,255,0.55)', 'stroke-width': '1.2' }),
      s('line', { x1: CX, y1: CY, x2: Nend.x.toFixed(2), y2: Nend.y.toFixed(2), stroke: 'rgba(168,255,122,0.55)', 'stroke-width': '1.2' }),
      s('line', { x1: CX, y1: CY, x2: Uend.x.toFixed(2), y2: Uend.y.toFixed(2), stroke: 'rgba(255,110,199,0.5)', 'stroke-width': '1.2', 'stroke-dasharray': '4 3' }),
      s('text', { x: (Eend.x + 6).toFixed(2), y: (Eend.y + 12).toFixed(2), 'font-size': '9.2', fill: '#4ee0ff' }, 'E'),
      s('text', { x: (Nend.x - 15).toFixed(2), y: (Nend.y + 2).toFixed(2), 'font-size': '9.2', fill: '#a8ff7a' }, 'N'),
      s('text', { x: (Uend.x - 7).toFixed(2), y: (Uend.y + 3).toFixed(2), 'text-anchor': 'end', 'font-size': '9.2', fill: '#ff6ec7' }, 'U'),

      /* 距离线 */
      hasOffset
        ? s('line', { x1: CX, y1: CY, x2: Pp.x.toFixed(2), y2: Pp.y.toFixed(2), stroke: 'rgba(78,224,255,0.85)', 'stroke-width': '1.4' })
        : null,
      hasOffset && Math.abs(up) > 0.0005
        ? s('line', { x1: Pp.x.toFixed(2), y1: Pp.y.toFixed(2), x2: P.x.toFixed(2), y2: P.y.toFixed(2), stroke: 'rgba(168,255,122,0.7)', 'stroke-width': '1.1', 'stroke-dasharray': '3 3' })
        : null,
      hasOffset
        ? s('line', { x1: CX, y1: CY, x2: P.x.toFixed(2), y2: P.y.toFixed(2), stroke: 'rgba(255,110,199,0.95)', 'stroke-width': '1.5' })
        : null,

      /* 角弧 */
      azArc
        ? s('path', { d: azArc, fill: 'none', stroke: 'rgba(168,255,122,0.75)', 'stroke-width': '1.2', 'stroke-dasharray': '3 2' })
        : null,
      elevArc
        ? s('path', { d: elevArc, fill: 'none', stroke: 'rgba(168,255,122,0.75)', 'stroke-width': '1.2', 'stroke-dasharray': '3 2' })
        : null,

      /* 点 */
      s('circle', { cx: CX, cy: CY, r: '2.8', fill: '#4ee0ff' }),
      s('text', { x: CX, y: (CY + 13).toFixed(2), 'text-anchor': 'middle', 'font-size': '8.5', fill: '#7d89a3' }, 'O'),
      hasOffset
        ? s('circle', { cx: Pp.x.toFixed(2), cy: Pp.y.toFixed(2), r: '2.4', fill: 'rgba(78,224,255,0.85)' })
        : null,
      hasOffset
        ? s('text', { x: (Pp.x - 7).toFixed(2), y: (Pp.y - 6).toFixed(2), 'text-anchor': 'end', 'font-size': '9', fill: '#4ee0ff' }, 'P′')
        : null,
      hasOffset
        ? s('circle', { cx: P.x.toFixed(2), cy: P.y.toFixed(2), r: '3.6', fill: '#ff6ec7' })
        : null,
      hasOffset
        ? s('text', { x: (P.x + 6).toFixed(2), y: (P.y - 6).toFixed(2), 'font-size': '9.2', fill: '#ff6ec7' }, 'P')
        : null,

      /* 数值标签 */
      hasOffset && segLen(O, Pp) > 24
        ? chip(dMid.x + dNorm.x * 24, dMid.y + dNorm.y * 24, `d ${fmtLen(d)}`, '#4ee0ff')
        : null,
      hasOffset && Math.abs(up) > 12 ? chip(uMid.x - 24, uMid.y, `U ${fmtLen(u)}`, '#a8ff7a') : null,

      !hasOffset
        ? s('text', { x: CX, y: (CY - 18).toFixed(2), 'text-anchor': 'middle', 'font-size': '10', fill: '#8a95ad' }, '起点与目标点重合')
        : null,
      ),
    );
  }

  function buildBasicLesson() {
    const e = ecefFromState();
    return h(
      'div',
      { class: 'class-lesson' },
      h('p', { class: 'class-lead', text: '同一个点，换一种坐标只是换一种「说法」，位置本身不会变。' }),
      earthFigure(),
      classItem('大地坐标 LLA', `${formatAngle(state.lat, 'lat', 6)} · ${formatAngle(state.lon, 'lon', 6)} · ${fixed(state.h, 1)} m`, '给人看：地图、GPS、导航'),
      classItem('地心直角 ECEF', `X ${fixed(e.x, 0)} m\nY ${fixed(e.y, 0)} m\nZ ${fixed(e.z, 0)} m`, '给机器算：卫星、轨道、几何'),
      classItem('东北天 ENU', 'E 东 · N 北 · U 天顶', '给两点比：相对位置、天线指向'),
      h('p', { class: 'class-tip', text: '三者只要用同一个椭球，就能无损地来回换算——上方「坐标换算」和「东北天」两张卡就是这条链。' }),
      h('div', { class: 'class-actions' },
        h('button', {
          class: 'btn sm ghost',
          type: 'button',
          text: '载入天安门示例',
          onclick: () => {
            applyPoint(PRESETS[0]);
            toast('已载入天安门示例');
          },
        }),
      ),
    );
  }

  function buildAngleLesson() {
    const mPerSecLat = 30.9;
    const mPerSecLon = 30.9 * Math.cos((Math.abs(state.lat) * Math.PI) / 180);
    return h(
      'div',
      { class: 'class-lesson' },
      h('p', { class: 'class-lead', text: '纬度告诉你「离赤道多北」，经度告诉你「绕到哪条经线」。' }),
      h('div', { class: 'class-two' },
        classNote('纬度 φ', '赤道 0°，向北 +90°，向南 −90°。'),
        classNote('经度 λ', '本初子午线 0°，向东 +180°，向西 −180°。'),
      ),
      classNote('度分秒', '1° = 60′ = 3600″；39°54′31″N = 39 + 54/60 + 31/3600 ≈ 39.9086°。'),
      classNote('1 角秒有多远', `当前纬度下，1″ 纬度 ≈ ${mPerSecLat.toFixed(1)} m，1″ 经度 ≈ ${mPerSecLon.toFixed(1)} m。越靠近两极，经线越挤。`),
      h('div', { class: 'class-actions' },
        h('button', {
          class: 'btn sm ghost',
          type: 'button',
          text: '把当前坐标写成度分秒',
          onclick: () => toast(`${formatDms(state.lat, 'lat')} · ${formatDms(state.lon, 'lon')}`),
        }),
      ),
    );
  }

  function buildEnuLesson() {
    const ell = getEllipsoid(state.ell);
    const origin = originFromState();
    const enu = geodeticToEnu(pointFromState(), origin, ell);
    const polar = enuToPolar(enu);
    return h(
      'div',
      { class: 'class-lesson' },
      h('p', { class: 'class-lead', text: '东北天是一块「贴在你脚下的平板」：E 向东、N 向北、U 垂直地面指向天顶。' }),
      enuFigure(),
      classItem(
        '当前偏移',
        `E ${fixed(nz(enu.e), 1)} · N ${fixed(nz(enu.n), 1)} · U ${fixed(nz(enu.u), 1)} m`,
        `水平 ${fixed(polar.horizontal, 1)} m · 方位 ${fixed(polar.azimuth, 1)}°`,
      ),
      h('p', { class: 'class-tip', text: '水平距离很近时很好用；拉到几百公里外，地球是弯的，U 就会包含曲率影响。' }),
      h('div', { class: 'class-actions' },
        h('button', {
          class: 'btn sm',
          type: 'button',
          text: '载入 1 km 正北示例',
          onclick: () => {
            const target = enuToGeodetic({ e: 0, n: 1000, u: 0 }, origin, ell);
            state.lat = target.lat;
            state.lon = target.lon;
            state.h = target.h;
            inputs.lat.value = angleText(state.lat);
            inputs.lon.value = angleText(state.lon);
            inputs.h.value = meterText(state.h);
            setEnuMode('geo2enu');
            refreshReadouts();
            save();
            syncClass();
            haptic(6);
            toast('目标点已放到起点正北 1 km');
          },
        }),
        h('button', {
          class: 'btn sm ghost',
          type: 'button',
          text: '把上方点设为起点',
          onclick: () => {
            useCurrentBtn.click();
            syncClass();
          },
        }),
      ),
    );
  }

  function buildEllipsoidLesson() {
    const p = pointFromState();
    const base = geodeticToEcef(p, getEllipsoid('wgs84'));
    const rows = Object.values(ELLIPSOIDS).map((ell) => {
      const e = geodeticToEcef(p, ell);
      return { ell, d: Math.hypot(e.x - base.x, e.y - base.y, e.z - base.z) };
    });
    const delta = (d) => (d < 1e-6 ? '0' : d < 1 ? `${(d * 1000).toFixed(3)} mm` : `${fixed(d, 1)} m`);
    return h(
      'div',
      { class: 'class-lesson' },
      h('p', { class: 'class-lead', text: '地球不是正球：赤道略鼓、两极略扁。椭球就是描述这个形状的数学模型。' }),
      classNote('两个数决定形状', '长半轴 a 是赤道半径，扁率 1/f 描述「扁」的程度。a 或 1/f 一变，同一经纬度对应的 ECEF 就变了。'),
      h('div', { class: 'class-table' },
        h('div', { class: 'class-tr class-th' },
          h('span', { text: '椭球' }),
          h('span', { text: '与 WGS84 的 ECEF 差值' }),
        ),
        ...rows.map(({ ell, d }) =>
          h('div', { class: `class-tr${ell.id === state.ell ? ' on' : ''}` },
            h('span', { text: ell.name }),
            h('span', { class: 'mono', text: delta(d) }),
          ),
        ),
      ),
      h('p', { class: 'class-tip', text: '现代椭球之间往往只差亚毫米；克拉索夫斯基等旧椭球却能差上百米——这就是「换基准」必须重算的原因。' }),
      h('div', { class: 'class-actions class-ell-chips' },
        ...Object.values(ELLIPSOIDS).map((ell) =>
          h('button', {
            class: `chip${ell.id === state.ell ? ' active' : ''}`,
            type: 'button',
            text: ell.name,
            onclick: () => {
              setEllipsoid(ell.id);
              syncClass();
            },
          }),
        ),
      ),
    );
  }

  function buildQuizLesson() {
    const quiz = [
      {
        q: '大地坐标里的 h（大地高）是相对谁的高度？',
        options: ['相对平均海平面', '相对地心', '相对参考椭球面'],
        answer: 2,
        why: '大地高沿椭球法线量到参考椭球面；海拔（正高）是相对大地水准面。两者不是一回事。',
      },
      {
        q: '同一个点，WGS84 与 CGCS2000 算出的 ECEF 通常相差多少？',
        options: ['完全一样', '不到 1 毫米', '上百米'],
        answer: 1,
        why: '两者长半轴相同，扁率只差约 1.5×10⁻¹²，在本页会看到亚毫米级差异。',
      },
      {
        q: 'ENU 的 U 轴指向哪里？',
        options: ['正北', '天顶', '地心'],
        answer: 1,
        why: 'ENU 是站心切平面：E 东、N 北、U 沿当地法线指向天顶，不是地心方向。',
      },
      {
        q: '1 角秒的纬度大约对应地面多少米？',
        options: ['约 3 米', '约 31 米', '约 310 米'],
        answer: 1,
        why: '子午线一圈约 40000 km：1° ≈ 111 km，1′ ≈ 1.85 km，1″ ≈ 30.9 m。',
      },
    ];
    const picked = new Array(quiz.length).fill(-1);
    const scoreEl = h('div', { class: 'quiz-score', text: `答对 0 / ${quiz.length}` });

    const refreshScore = () => {
      const done = picked.filter((v) => v !== -1).length;
      const right = picked.reduce((n, v, i) => n + (v === quiz[i].answer ? 1 : 0), 0);
      scoreEl.textContent = done === quiz.length
        ? `答对 ${right} / ${quiz.length}${right === quiz.length ? ' · 全部答对！' : ' · 点「重做」再来一次'}`
        : `答对 ${right} / ${quiz.length} · 已答 ${done}`;
      scoreEl.classList.toggle('done', done === quiz.length);
    };

    const questions = quiz.map((item, qi) => {
      const why = h('p', { class: 'quiz-why', hidden: true, text: item.why });
      const opts = item.options.map((label, oi) =>
        h('button', {
          class: 'quiz-opt',
          type: 'button',
          text: label,
          onclick: (ev) => {
            if (picked[qi] !== -1) return;
            picked[qi] = oi;
            const ok = oi === item.answer;
            ev.currentTarget.classList.add(ok ? 'correct' : 'wrong');
            if (!ok) opts[item.answer].classList.add('correct');
            opts.forEach((b) => { b.disabled = true; });
            why.hidden = false;
            why.classList.toggle('bad', !ok);
            refreshScore();
            haptic(ok ? 6 : 8);
          },
        }),
      );
      return h('div', { class: 'quiz-q' },
        h('div', { class: 'quiz-title' },
          h('span', { class: 'quiz-no', text: String(qi + 1) }),
          h('span', { text: item.q }),
        ),
        h('div', { class: 'quiz-opts' }, ...opts),
        why,
      );
    });

    return h('div', { class: 'class-lesson' },
      h('p', { class: 'class-lead', text: '四个小问题，看看概念有没有立住。点选项立刻判分。' }),
      scoreEl,
      ...questions,
      h('div', { class: 'class-actions' },
        h('button', { class: 'btn sm ghost', type: 'button', text: '重做小测', onclick: () => syncClass() }),
      ),
    );
  }

  classNav.append(...classButtons);
  syncClass();

  const classCard = card(
    { title: '坐标小课堂', badge: '5 节', note: '三分钟入门', delay: 4 },
    classNav,
    classBody,
  );

  root.append(
    pageHead({
      kicker: 'Geodesy · 大地坐标',
      title: '从经纬度到<em>地心</em>',
      desc: '大地坐标、ECEF 与东北天（ENU）互转，支持 WGS84 等五种椭球，每一步都给出公式与代入值。',
    }),
    resultCard,
    enuCard,
    stepsCard,
    ellCard,
    classCard,
    card(
      { title: '精度与边界', delay: 5 },
      notice('所有计算在本机完成。ECEF 采用地心直角坐标定义；ENU 是切平面近似，距离越远，「天」向受地球曲率影响越明显。结果保留到毫米，但实际精度取决于输入坐标本身的精度。', 'warn'),
    ),
  );

  /* ---- 绘制 ---- */

  function drawEllipsoid() {
    const ell = getEllipsoid(state.ell);
    refs.ellLine.textContent = `a = ${fixed(ell.a, 3)} m · 1/f = ${ell.invF} · e² = ${ell.e2.toFixed(12)}`;
    refs.ellDefs.replaceChildren(
      defList([
        ['长半轴 a', `${fixed(ell.a, 3)} m`],
        ['短半轴 b', `${fixed(ell.b, 3)} m`],
        ['扁率 f', ell.f.toExponential(10)],
        ['扁率倒数 1/f', String(ell.invF)],
        ['第一偏心率² e²', ell.e2.toFixed(12)],
        ['典型用途', ELLIPSOID_USE[ell.id] || '—'],
      ]),
    );
  }

  function drawResult() {
    const ell = getEllipsoid(state.ell);
    const p = pointFromState();
    const e = ecefFromState();
    const radius = geocentricRadius(e);
    const form = `${formatAngle(p.lat, 'lat', 8)}  ${formatAngle(p.lon, 'lon', 8)}`;
    const geoIn = state.mode === 'geo2ecef';

    refs.modeHint.replaceChildren(
      h('span', { class: 'coord-io-chip in', text: '已知' }),
      h('span', { class: 'coord-io-txt', text: geoIn ? '大地坐标 φ λ h' : 'ECEF X / Y / Z' }),
      h('span', { class: 'coord-io-arrow', text: '→' }),
      h('span', { class: 'coord-io-chip out', text: '自动求' }),
      h('span', { class: 'coord-io-txt', text: geoIn ? 'ECEF X / Y / Z' : '大地坐标 φ λ h' }),
    );
    refs.inputLabel.replaceChildren(
      h('span', { class: 'coord-io-badge in', text: '① 输入' }),
      h('span', { text: geoIn ? '填写你已有的大地坐标' : '填写你已有的 ECEF 坐标' }),
    );
    refs.outputLabel.replaceChildren(
      h('span', { class: 'coord-io-badge out', text: '② 结果' }),
      h('span', { text: geoIn ? '自动算出 ECEF 地心直角坐标' : '自动反算大地坐标' }),
    );

    if (geoIn) {
      refs.hero.replaceChildren(
        h('div', {
          class: 'coord-hero-main coord-hero-xyz',
          text: `X  ${fixed(e.x, 3)} m\nY  ${fixed(e.y, 3)} m\nZ  ${fixed(e.z, 3)} m`,
        }),
        h('div', { class: 'coord-hero-sub', text: `${ell.name} · 地心距 ${fixed(radius, 3)} m` }),
        h('div', { class: 'coord-hero-tag', text: 'ECEF · 地心直角坐标（输出）' }),
      );
    } else {
      refs.hero.replaceChildren(
        h('div', { class: 'coord-hero-main', text: form }),
        h('div', {
          class: 'coord-hero-sub',
          text: `${formatDms(p.lat, 'lat')} · ${formatDms(p.lon, 'lon')} · ${fixed(p.h, 3)} m`,
        }),
        h('div', { class: 'coord-hero-tag', text: `大地坐标 LLA · ${ell.name} · 地心距 ${fixed(radius, 3)} m` }),
      );
    }

    refs.defs.replaceChildren(
      defList(
        geoIn
          ? [
              ['已知纬度', `${formatAngle(p.lat, 'lat', 8)}<br><span class="coord-dim">${formatDms(p.lat, 'lat')}</span>`],
              ['已知经度', `${formatAngle(p.lon, 'lon', 8)}<br><span class="coord-dim">${formatDms(p.lon, 'lon')}</span>`],
              ['已知大地高', `${fixed(p.h, 3)} m`],
              ['地心距 R', `${fixed(radius, 3)} m`],
            ]
          : [
              ['已知 ECEF X', `${fixed(e.x, 3)} m`],
              ['已知 ECEF Y', `${fixed(e.y, 3)} m`],
              ['已知 ECEF Z', `${fixed(e.z, 3)} m`],
              ['地心距 R', `${fixed(radius, 3)} m`],
            ],
      ),
    );
  }

  /* 三维视图按需加载：先显示轻量 SVG，WebGL 就绪后无缝替换；失败则保留 SVG */
  function loadEnu3d() {
    const slot = enu3dState;
    if (!slot || slot.api || slot.pending || slot.failed) return;
    slot.pending = true;
    import('./enu3d.js')
      .then((mod) => {
        if (enu3dState !== slot || !slot.container.isConnected) {
          slot.pending = false;
          return;
        }
        slot.container.replaceChildren();
        slot.container.classList.add('enu3d');
        slot.api = mod.mountEnu3d(slot.container);
        slot.pending = false;
        drawEnu();
      })
      .catch(() => {
        slot.pending = false;
        slot.failed = true;
        slot.container.classList.remove('enu3d');
        if (enu3dState === slot) drawEnu();
      });
  }

  function drawEnu() {
    const ell = getEllipsoid(state.ell);
    const origin = originFromState();
    const target = pointFromState();
    const geoMode = state.enuMode === 'geo2enu';
    const enu = geoMode ? geodeticToEnu(target, origin, ell) : { e: state.e, n: state.n, u: state.u };
    const polar = enuToPolar(enu);
    const geo = geoMode ? target : enuToGeodetic(enu, origin, ell);

    refs.enuHint.replaceChildren(
      h('span', { class: 'coord-io-chip in', text: '已知' }),
      h('span', { class: 'coord-io-txt', text: geoMode ? '目标点（取自上方）' : 'E / N / U 偏移' }),
      h('span', { class: 'coord-io-arrow', text: '→' }),
      h('span', { class: 'coord-io-chip out', text: '自动求' }),
      h('span', { class: 'coord-io-txt', text: geoMode ? 'E / N / U 偏移' : '目标点经纬高' }),
    );

    refs.enuSource.hidden = !geoMode;
    enuBox.hidden = geoMode;
    if (geoMode) {
      refs.enuSource.replaceChildren(
        h('span', { class: 'coord-source-tag', text: '目标点 P · 来自上方' }),
        h('span', {
          class: 'coord-source-val',
          text: `${formatAngle(target.lat, 'lat', 8)} ${formatAngle(target.lon, 'lon', 8)} · ${fixed(target.h, 2)} m`,
        }),
        h('span', { class: 'coord-source-note', text: '随上方坐标自动更新' }),
      );
    }

    refs.enuOutLabel.replaceChildren(
      h('span', { class: 'coord-io-badge out', text: '③ 结果' }),
      h('span', { text: geoMode ? '目标点相对起点的 E / N / U' : '由 E / N / U 反算的目标点' }),
    );

    if (geoMode) {
      refs.enuHero.replaceChildren(
        h('div', {
          class: 'coord-hero-main coord-hero-xyz',
          text: `E  ${fixed(nz(enu.e), 3)} m\nN  ${fixed(nz(enu.n), 3)} m\nU  ${fixed(nz(enu.u), 3)} m`,
        }),
        h('div', {
          class: 'coord-hero-sub',
          text: `起点 ${formatAngle(origin.lat, 'lat', 6)} ${formatAngle(origin.lon, 'lon', 6)} · 高 ${fixed(origin.h, 1)} m`,
        }),
        h('div', { class: 'coord-hero-tag', text: 'ENU · 东 / 北 / 天（输出）' }),
      );
    } else {
      refs.enuHero.replaceChildren(
        h('div', {
          class: 'coord-hero-main',
          text: `${formatAngle(geo.lat, 'lat', 8)}  ${formatAngle(geo.lon, 'lon', 8)}`,
        }),
        h('div', {
          class: 'coord-hero-sub',
          text: `${formatDms(geo.lat, 'lat')} · ${formatDms(geo.lon, 'lon')} · ${fixed(geo.h, 3)} m`,
        }),
        h('div', { class: 'coord-hero-tag', text: '目标点 P · 大地坐标 LLA（输出）' }),
      );
    }

    refs.enuZero.hidden = !(geoMode && Math.abs(polar.horizontal) < 0.0005 && Math.abs(enu.u) < 0.0005);
    if (!refs.enuZero.hidden) {
      refs.enuZero.textContent = '起点与目标点重合，所以 E / N / U 都是 0。把起点改到别处，或在小课堂载入「1 km 正北」示例。';
    }

    if (!enu3dState || enu3dState.container !== refs.enuViz) {
      enu3dState = { container: refs.enuViz, api: null, pending: false, failed: false };
      refs.enuViz.replaceChildren(enuPlot(enu, polar));
      loadEnu3d();
    } else if (enu3dState.api) {
      enu3dState.api.update(enu, polar);
    } else if (!enu3dState.pending) {
      refs.enuViz.replaceChildren(enuPlot(enu, polar));
    }

    refs.enuDetails.replaceChildren(
      defList([
        ['水平距离', `${fixed(nz(polar.horizontal), 3)} m`],
        ['斜距', `${fixed(nz(polar.slant), 3)} m`],
        ['方位角', `${fixed(polar.azimuth, 3)}°`],
        ['俯仰角', `${fixed(polar.elevation, 3)}°`],
      ]),
    );
  }

  function stepRow([tag, label, eq], extra) {
    return h(
      'div',
      { class: 'step' },
      h(
        'div',
        {},
        h('div', { class: 'step-tag', text: tag }),
        h('div', { class: 'step-text', text: label }),
        eq ? h('code', { class: 'eq', text: eq }) : null,
        extra || null,
      ),
    );
  }

  function drawSteps() {
    const ell = getEllipsoid(state.ell);
    const p = pointFromState();
    const e = ecefFromState();
    const phi = (p.lat * Math.PI) / 180;
    const rows = [];

    rows.push([
      '椭球常数',
      `扁率 f = 1 / ${ell.invF}，第一偏心率平方 e² = f(2 − f)。`,
      `f = ${ell.f.toExponential(8)}   e² = ${ell.e2.toFixed(12)}`,
    ]);

    if (state.mode === 'geo2ecef') {
      rows.push([
        '卯酉圈半径',
        `φ = ${fixed(p.lat, 8)}° = ${fixed(phi, 10)} rad，N = a / √(1 − e² sin²φ)。`,
        `N = ${fixed(e.N, 3)} m`,
      ]);
      rows.push([
        'X 分量',
        'X = (N + h) · cosφ · cosλ',
        `X = (${fixed(e.N, 3)} + ${fixed(p.h, 3)}) × cos(${fixed(p.lat, 6)}°) × cos(${fixed(p.lon, 6)}°) = ${fixed(e.x, 3)} m`,
      ]);
      rows.push([
        'Y 分量',
        'Y = (N + h) · cosφ · sinλ',
        `Y = (${fixed(e.N, 3)} + ${fixed(p.h, 3)}) × cos(${fixed(p.lat, 6)}°) × sin(${fixed(p.lon, 6)}°) = ${fixed(e.y, 3)} m`,
      ]);
      rows.push([
        'Z 分量',
        'Z = (N(1 − e²) + h) · sinφ',
        `Z = (${fixed(e.N, 3)} × (1 − ${ell.e2.toFixed(12)}) + ${fixed(p.h, 3)}) × sin(${fixed(p.lat, 6)}°) = ${fixed(e.z, 3)} m`,
      ]);
    } else {
      const g = ecefToGeodetic({ x: state.x, y: state.y, z: state.z }, ell);
      const hypot = Math.hypot(state.x, state.y);
      rows.push([
        '经度',
        'λ = atan2(Y, X)，直接由 X、Y 的象限决定。',
        `λ = atan2(${fixed(state.y, 3)}, ${fixed(state.x, 3)}) = ${fixed(g.lon, 8)}°`,
      ]);
      rows.push([
        '纬度迭代',
        '以 p = √(X² + Y²) 与 φ₀ = atan2(Z, p(1 − e²)) 起步，反复代入 φ ← atan2(Z, p(1 − e²N/(N + h)))，直到 φ 稳定。',
        `p = ${fixed(hypot, 3)} m；收敛后 φ = ${fixed(g.lat, 8)}°`,
      ]);
      rows.push([
        '大地高',
        'h = p / cosφ − N',
        `h = ${fixed(hypot, 3)} / cos(${fixed(g.lat, 6)}°) − ${fixed(g.N, 3)} = ${fixed(g.h, 3)} m`,
      ]);
    }

    /* ENU 步骤 */
    const origin = originFromState();
    const o = geodeticToEcef(origin, ell);
    const enu = state.enuMode === 'geo2enu' ? geodeticToEnu(p, origin, ell) : { e: state.e, n: state.n, u: state.u };
    const polar = enuToPolar(enu);
    const matrix =
      state.enuMode === 'geo2enu'
        ? [
            'E = −sinλ₀·ΔX + cosλ₀·ΔY',
            'N = −sinφ₀cosλ₀·ΔX − sinφ₀sinλ₀·ΔY + cosφ₀·ΔZ',
            'U =  cosφ₀cosλ₀·ΔX + cosφ₀sinλ₀·ΔY + sinφ₀·ΔZ',
          ].join('\n')
        : [
            'ΔX = −sinλ₀·E − sinφ₀cosλ₀·N + cosφ₀cosλ₀·U',
            'ΔY =  cosλ₀·E − sinφ₀sinλ₀·N + cosφ₀sinλ₀·U',
            'ΔZ =  cosφ₀·N + sinφ₀·U',
          ].join('\n');

    rows.push([
      '起点地心',
      `O = geodeticToEcef(φ₀ = ${fixed(origin.lat, 8)}°, λ₀ = ${fixed(origin.lon, 8)}°, h₀ = ${fixed(origin.h, 3)} m)。`,
      `O = (${fixed(o.x, 3)}, ${fixed(o.y, 3)}, ${fixed(o.z, 3)}) m`,
    ]);

    if (state.enuMode === 'geo2enu') {
      const t = ecefFromState();
      const dx = t.x - o.x;
      const dy = t.y - o.y;
      const dz = t.z - o.z;
      rows.push([
        '坐标差',
        '把目标点与起点的地心坐标相减，得到局部向量 Δ。',
        `Δ = (${fixed(dx, 3)}, ${fixed(dy, 3)}, ${fixed(dz, 3)}) m`,
      ]);
      rows.push([
        '旋转到 ENU',
        '用起点纬度、经度构造旋转矩阵，把地心向量旋到当地东-北-天坐标系。',
        null,
        matrix,
      ]);
      rows.push([
        '极坐标',
        '水平 = √(E² + N²)，方位角 = atan2(E, N)，俯仰角 = atan2(U, 水平)。',
        `水平 = ${fixed(polar.horizontal, 3)} m；斜距 = ${fixed(polar.slant, 3)} m；方位 = ${fixed(polar.azimuth, 3)}°；俯仰 = ${fixed(polar.elevation, 3)}°`,
      ]);
    } else {
      rows.push(
        ['逆旋转', `用同一个旋转矩阵的转置，把 E/N/U 还原为地心坐标差。`, null, matrix],
      );
      const t = enuToEcef(enu, origin, ell);
      rows.push([
        '目标地心',
        'P = O + Δ',
        `P = (${fixed(t.x, 3)}, ${fixed(t.y, 3)}, ${fixed(t.z, 3)}) m`,
      ]);
      const g = enuToGeodetic(enu, origin, ell);
      rows.push([
        '转回大地',
        '对 P 再做一次 ECEF → 大地坐标，得到目标点的纬度、经度与大地高。',
        `φ = ${fixed(g.lat, 8)}°；λ = ${fixed(g.lon, 8)}°；h = ${fixed(g.h, 3)} m`,
      ]);
    }

    refs.steps.replaceChildren(...rows.map((row) => stepRow(row.slice(0, 3), row[3] ? h('pre', { class: 'coord-matrix', text: row[3] }) : null)));
  }

  function copyPayload() {
    const ell = getEllipsoid(state.ell);
    const p = pointFromState();
    const e = ecefFromState();
    const origin = originFromState();
    const enu = state.enuMode === 'geo2enu' ? geodeticToEnu(p, origin, ell) : { e: state.e, n: state.n, u: state.u };
    const polar = enuToPolar(enu);
    return [
      `坐标换算（${ell.name}）`,
      `大地坐标：${formatAngle(p.lat, 'lat', 8)}, ${formatAngle(p.lon, 'lon', 8)}, ${fixed(p.h, 3)} m`,
      `度分秒：${formatDms(p.lat, 'lat')}, ${formatDms(p.lon, 'lon')}`,
      `ECEF：X ${fixed(e.x, 3)} m · Y ${fixed(e.y, 3)} m · Z ${fixed(e.z, 3)} m`,
      `地心距：${fixed(geocentricRadius(e), 3)} m`,
      `ENU（起点 ${formatAngle(origin.lat, 'lat', 8)} ${formatAngle(origin.lon, 'lon', 8)}）：E ${fixed(nz(enu.e), 3)} m · N ${fixed(nz(enu.n), 3)} m · U ${fixed(nz(enu.u), 3)} m`,
      `方位 ${fixed(polar.azimuth, 3)}° · 俯仰 ${fixed(polar.elevation, 3)}° · 斜距 ${fixed(nz(polar.slant), 3)} m`,
    ].join('\n');
  }

  /* 首次绘制 */
  drawEllipsoid();
  drawResult();
  drawEnu();
  drawSteps();

  return () => {};
}
