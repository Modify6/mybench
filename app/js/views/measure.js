/* ============================================================
 * views/measure.js — 屏幕标尺 / 水平仪 / 仰角测距 / 比例尺
 * ============================================================ */

import { h, fmt, store, clamp, setupCanvas, haptic } from '../util.js';
import { pageHead, card, notice, defList, metric, resultActions } from '../ui/kit.js';
import { svgIcon } from '../icons.js';

const CARD_MM = 53.98; // 标准银行卡短边宽度 mm（比长边更易在手机屏内比较）

const rulerState = store.get('ruler', { pxPerMm: 3.7795 });
const levelState = { beta: 0, gamma: 0, live: false };
const rangeState = store.get('range', { eye: 1.6, up: 20, down: 10 });
const scaleState = store.get('scale', { denom: 50000, mapCm: 3.2 });

/** 视图卸载时需要释放的监听器 / 计时器 */
let disposers = [];

/* ---------------- 标尺 ---------------- */

function drawRuler(canvas, pxPerMm) {
  if (!canvas) return;
  const { ctx, w, h: hgt } = setupCanvas(canvas);
  ctx.clearRect(0, 0, w, hgt);

  const g = ctx.createLinearGradient(0, 0, 0, hgt);
  g.addColorStop(0, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0.005)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, hgt);

  const maxMm = w / pxPerMm;
  ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';

  for (let mm = 0; mm <= maxMm; mm++) {
    const x = Math.round(mm * pxPerMm) + 0.5;
    if (x > w) break;
    const major = mm % 10 === 0;
    const mid = mm % 5 === 0;
    const len = major ? 24 : mid ? 15 : 8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, len);
    ctx.strokeStyle = major ? 'rgba(228,238,255,0.72)' : mid ? 'rgba(160,180,215,0.42)' : 'rgba(140,160,195,0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (major) {
      ctx.fillStyle = 'rgba(190,208,240,0.7)';
      ctx.fillText(String(mm / 10), x + 3, 38);
    }
  }

  // 底部单位说明
  ctx.fillStyle = 'rgba(120,140,175,0.75)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText('cm', 4, hgt - 8);
  ctx.textAlign = 'right';
  ctx.fillText(`1 mm ≈ ${pxPerMm.toFixed(2)} px`, w - 4, hgt - 8);
}

function rulerCard() {
  const canvas = h('canvas', { style: { height: '78px' } });
  const box = h('div', { class: 'canvas-box', style: { height: '78px' } }, canvas);

  const strip = h('div', { class: 'calib-strip' });
  const slider = h('input', {
    class: 'range',
    type: 'range',
    min: '140',
    max: '400',
    step: '1',
    value: String(Math.round(rulerState.pxPerMm * CARD_MM)),
  });
  const ppiOut = h('span', { class: 'card-note' });

  const sync = () => {
    const wpx = Number(slider.value);
    rulerState.pxPerMm = wpx / CARD_MM;
    strip.style.width = wpx + 'px';
    ppiOut.textContent = `≈ ${(25.4 * rulerState.pxPerMm).toFixed(0)} ppi · 1 mm ≈ ${rulerState.pxPerMm.toFixed(2)} px`;
    drawRuler(canvas, rulerState.pxPerMm);
    store.set('ruler', rulerState);
  };
  slider.addEventListener('input', sync);

  const ro = new ResizeObserver(() => drawRuler(canvas, rulerState.pxPerMm));
  ro.observe(box);
  disposers.push(() => ro.disconnect());
  requestAnimationFrame(() => {
    strip.style.width = slider.value + 'px';
    ppiOut.textContent = `≈ ${(25.4 * rulerState.pxPerMm).toFixed(0)} ppi · 1 mm ≈ ${rulerState.pxPerMm.toFixed(2)} px`;
    drawRuler(canvas, rulerState.pxPerMm);
  });

  return card(
    { title: '屏幕标尺', note: '按真实毫米刻度', delay: 0, glow: true },
    box,
    h(
      'details',
      { class: 'disclose' },
      h('summary', {}, '校准屏幕（用一张银行卡）'),
      h('p', { class: 'small mt-8' }, '把银行卡的短边横放在参考条上，拖动滑块直到两者等宽。标准卡短边 53.98 mm。'),
      h('div', { class: 'calib-wrap' }, strip),
      slider,
      h('div', { class: 'row between mt-8' }, h('span', { class: 'small', text: '拖动校准' }), ppiOut),
    ),
    h('p', { class: 'small mt-12' }, '刻度由 CSS 像素换算而来：mm = px ÷ (ppi ÷ 25.4)。未经校准时使用 96 dpi 的浏览器默认假设，校准后误差通常小于 1 mm。'),
  );
}

/* ---------------- 水平仪 ---------------- */

function levelCard() {
  const bubble = h('div', { class: 'bubble', style: { transform: 'translate(0px,0px)' } });
  const stage = h(
    'div',
    { class: 'level-stage' },
    h('div', { class: 'level-ring', style: { width: '124px', height: '124px' } }),
    h('div', { class: 'level-ring', style: { width: '72px', height: '72px' } }),
    h('div', { class: 'level-cross-h' }),
    h('div', { class: 'level-cross-v' }),
    bubble,
  );

  const valX = h('div', { class: 'metric-v', text: '0.0' });
  const valY = h('div', { class: 'metric-v', text: '0.0' });
  const stateTxt = h('span', { class: 'badge', text: '等待传感器' });
  const btn = h('button', { class: 'btn sm', type: 'button', html: `${svgIcon('refresh')}<span>启用传感器</span>` });

  const apply = () => {
    const gx = clamp(levelState.gamma, -30, 30);
    const gy = clamp(levelState.beta, -30, 30);
    const r = 62;
    const x = clamp((gx / 30) * r, -r, r);
    const y = clamp((gy / 30) * r, -r, r);
    bubble.style.transform = `translate(${x}px, ${y}px)`;
    valX.textContent = gx.toFixed(1);
    valY.textContent = gy.toFixed(1);
    const flat = Math.abs(gx) < 1 && Math.abs(gy) < 1;
    bubble.style.background = flat
      ? 'radial-gradient(circle at 34% 30%, #d6ffe9, #37e6a3 55%, #0d7a55)'
      : 'radial-gradient(circle at 34% 30%, #cfe8ff, #59b6ff 55%, #0b4f7a)';
    stateTxt.textContent = flat ? '已水平' : '倾斜中';
    stateTxt.className = 'badge' + (flat ? '' : ' warn');
  };

  const onOrient = (e) => {
    if (e.beta == null && e.gamma == null) return;
    levelState.live = true;
    levelState.beta = e.beta || 0;
    levelState.gamma = e.gamma || 0;
    apply();
  };

  let timer = 0;

  const enable = async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          stateTxt.textContent = '权限被拒绝';
          stateTxt.className = 'badge warn';
          return;
        }
      }
      levelState.live = false;
      window.removeEventListener('deviceorientation', onOrient, true);
      window.addEventListener('deviceorientation', onOrient, true);
      btn.textContent = '监听中…';
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!levelState.live) {
          stateTxt.textContent = '无方向传感器';
          stateTxt.className = 'badge warn';
          btn.textContent = '重试';
        }
      }, 2200);
    } catch {
      stateTxt.textContent = '不支持';
      stateTxt.className = 'badge warn';
    }
  };

  btn.addEventListener('click', enable);
  disposers.push(() => {
    window.removeEventListener('deviceorientation', onOrient, true);
    clearTimeout(timer);
    levelState.live = false;
  });
  apply();

  return card(
    { title: '水平仪', badge: '设备方向', delay: 1 },
    stage,
    h('div', { class: 'metrics mt-12' }, metric('左右倾斜', valX, '°'), metric('前后俯仰', valY, '°'), h('div', { class: 'metric' }, h('div', { class: 'metric-k', text: '状态' }), h('div', { class: 'metric-v' }, stateTxt))),
    h('div', { class: 'row between mt-12' }, h('p', { class: 'small grow', text: '把手机平放在待测面上，气泡居中即水平。' }), btn),
    h('p', { class: 'small mt-8' }, 'iOS 需点击按钮授权；桌面浏览器通常没有方向传感器，数值会保持 0。'),
  );
}

/* ---------------- 仰角测距 ---------------- */

function rangeCard() {
  const outD = h('div', { class: 'metric-v', text: '—' });
  const outH = h('div', { class: 'metric-v', text: '—' });
  const diag = h('div', {});

  const eye = h('input', { class: 'fi', type: 'number', step: '0.1', value: String(rangeState.eye), inputmode: 'decimal' });
  const up = h('input', { class: 'fi', type: 'number', step: '1', value: String(rangeState.up), inputmode: 'decimal' });
  const down = h('input', { class: 'fi', type: 'number', step: '1', value: String(rangeState.down), inputmode: 'decimal' });

  const compute = () => {
    const h0 = Math.max(0, Number(eye.value) || 0);
    const a = (Number(up.value) || 0) * (Math.PI / 180);
    const b = Math.abs(Number(down.value) || 0) * (Math.PI / 180);
    const D = b > 0.001 ? h0 / Math.tan(b) : Infinity;
    const H = Math.max(0, h0 + D * Math.tan(a));
    outD.textContent = isFinite(D) ? `${fmt(D, 4)} m` : '—';
    outH.textContent = isFinite(H) ? `${fmt(H, 4)} m` : '—';
    diag.innerHTML = rangeSvg(h0, a, b, D, H);
    store.set('range', { eye: h0, up: Number(up.value) || 0, down: Math.abs(Number(down.value) || 0) });
  };

  [eye, up, down].forEach((el) => el.addEventListener('input', compute));
  compute();

  const field = (label, input, unit) =>
    h(
      'label',
      { class: 'form-row' },
      h('span', { class: 'form-label', text: label }),
      h('span', { class: 'field' }, input, h('span', { class: 'field-unit', text: unit })),
    );

  return card(
    { title: '仰角测距', badge: '三角测量', delay: 2 },
    h('div', { class: 'form-grid' }, field('眼睛高度 h₀', eye, 'm'), field('目标顶端仰角 θ', up, '°'), field('目标底部俯角 φ', down, '°')),
    h('div', { class: 'metrics mt-12' }, metric('水平距离 D', outD), metric('目标高度 H', outH), metric('方法', '正切法', '')),
    diag,
    resultActions(() => {
      const h0 = Math.max(0, Number(eye.value) || 0);
      const a = (Number(up.value) || 0) * (Math.PI / 180);
      const b = Math.abs(Number(down.value) || 0) * (Math.PI / 180);
      const D = b > 0.001 ? h0 / Math.tan(b) : Infinity;
      const H = Math.max(0, h0 + D * Math.tan(a));
      return [
        `仰角测距（眼高 ${h0} m / 仰角 ${fmt(Number(up.value) || 0, 4)}° / 俯角 ${fmt(Math.abs(Number(down.value) || 0), 4)}°）`,
        `水平距离 D = ${isFinite(D) ? `${fmt(D, 4)} m` : '∞'}`,
        `目标高度 H = ${isFinite(H) ? `${fmt(H, 4)} m` : '—'}`,
        '依据：D = h₀ / tan φ，H = h₀ + D·tan θ',
      ].join('\n');
    }, 'MyBench · 仰角测距'),
    h('p', { class: 'small mt-8' }, 'D = h₀ / tan φ，H = h₀ + D·tan θ。角度可直接从手机水平仪读数；俯角输入负值时会自动取绝对值。'),
  );
}

function rangeSvg(h0, a, b, D, H) {
  const groundY = 132;
  const x0 = 44;
  const x1 = 268;
  const finiteH = isFinite(H) && H >= 0;
  const scaleY = finiteH ? 88 / Math.max(H, 0.5) : 40;
  const eyeY = groundY - h0 * scaleY;
  const topY = finiteH ? clamp(groundY - H * scaleY, 8, groundY - 4) : eyeY;
  const deg = (r) => (r * 180 / Math.PI).toFixed(0);
  return `
  <svg viewBox="0 0 312 158" width="100%" height="158" style="display:block;margin-top:6px" aria-hidden="true">
    <line x1="10" y1="${groundY}" x2="302" y2="${groundY}" stroke="rgba(255,255,255,.16)" stroke-width="1"/>
    <line x1="${x1}" y1="${groundY}" x2="${x1}" y2="${topY}" stroke="rgba(255,110,199,.8)" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="${x0}" y1="${eyeY}" x2="${x1}" y2="${topY}" stroke="rgba(78,224,255,.75)" stroke-width="1.5" stroke-dasharray="4 4"/>
    <line x1="${x0}" y1="${eyeY}" x2="${x1}" y2="${groundY}" stroke="rgba(168,255,122,.7)" stroke-width="1.5" stroke-dasharray="4 4"/>
    <line x1="${x0}" y1="${eyeY}" x2="${x1}" y2="${eyeY}" stroke="rgba(255,255,255,.2)" stroke-width="1" stroke-dasharray="3 5"/>
    <circle cx="${x0}" cy="${eyeY}" r="3.6" fill="#4ee0ff"/>
    <text x="${x0 + 12}" y="${eyeY - 10}" font-size="9.5" fill="#4ee0ff" font-family="ui-monospace,monospace">θ ${deg(a)}°</text>
    <text x="${x0 + 12}" y="${eyeY + 17}" font-size="9.5" fill="#a8ff7a" font-family="ui-monospace,monospace">φ ${deg(b)}°</text>
    <text x="${x1 + 6}" y="${(topY + groundY) / 2}" font-size="10" fill="#ff9dd8" font-family="ui-monospace,monospace">H ${fmt(H, 3)} m</text>
    <text x="${(x0 + x1) / 2}" y="${groundY + 16}" text-anchor="middle" font-size="9.5" fill="#8a95ad" font-family="ui-monospace,monospace">D ${isFinite(D) ? fmt(D, 3) : '∞'} m</text>
    <text x="${x0 - 6}" y="${eyeY - 5}" text-anchor="end" font-size="9" fill="#8a95ad">眼高 ${h0} m</text>
  </svg>`;
}

/* ---------------- 比例尺 ---------------- */

function scaleCard() {
  const denom = h('input', { class: 'fi', type: 'number', min: '1', step: '1000', value: String(scaleState.denom), inputmode: 'numeric' });
  const mapCm = h('input', { class: 'fi', type: 'number', min: '0', step: '0.1', value: String(scaleState.mapCm), inputmode: 'decimal' });
  const out = h('div', { class: 'dim-out' }, h('span', { class: 'val', text: '—' }), h('span', { class: 'name', text: '实际距离' }));
  const rows = h('div', { class: 'mt-12' });

  const compute = () => {
    const n = Math.max(1, Number(denom.value) || 1);
    const d = Math.max(0, Number(mapCm.value) || 0);
    const meters = (d / 100) * n;
    const km = meters / 1000;
    out.replaceChildren(
      h('span', { class: 'val', text: `${fmt(km, 6)} km` }),
      h('span', { class: 'name', text: `即 ${fmt(meters, 6)} m` }),
    );
    rows.replaceChildren(
      defList([
        ['计算式', `<span class="mono">${d} cm × ${Math.round(n).toLocaleString('en-US')} = ${fmt(d * n, 6)} cm</span>`],
        ['换算', `<span class="mono">${fmt(d * n, 6)} cm ÷ 100 = ${fmt(meters, 6)} m</span>`],
        ['常用对照', `1 cm 图上 = ${fmt(n / 100, 4)} m 实地`],
      ]),
    );
    store.set('scale', { denom: n, mapCm: d });
  };

  denom.addEventListener('input', compute);
  mapCm.addEventListener('input', compute);
  compute();

  const preset = (n) =>
    h('button', {
      class: 'btn sm ghost',
      type: 'button',
      text: `1:${n >= 1000 ? n / 1000 + 'k' : n}`,
      onclick: () => {
        denom.value = String(n);
        compute();
      },
    });

  return card(
    { title: '地图比例尺', badge: '图上 ↔ 实地', delay: 3 },
    h('div', { class: 'form-grid' },
      h('label', { class: 'form-row' },
        h('span', { class: 'form-label', text: '比例分母 1 :' }),
        h('span', { class: 'field' }, denom, h('span', { class: 'field-unit', text: '' })),
      ),
      h('label', { class: 'form-row' },
        h('span', { class: 'form-label', text: '图上距离' }),
        h('span', { class: 'field' }, mapCm, h('span', { class: 'field-unit', text: 'cm' })),
      ),
    ),
    h('div', { class: 'btn-row mt-12' }, preset(5000), preset(25000), preset(50000), preset(100000), preset(500000)),
    h('div', { class: 'mt-12' }, out),
    rows,
    h('p', { class: 'small mt-8' }, '比例尺是无量纲比值：图上 1 cm 对应实地 N cm。所有换算只在长度维度上进行，因此不需要额外的单位因子。'),
  );
}

/* ---------------- 视图 ---------------- */

export function render(root) {
  root.innerHTML = '';
  disposers = [];
  root.append(
    pageHead({
      kicker: 'Measure · 测量',
      title: '屏幕也是<em>一把尺</em>',
      desc: '标尺、水平仪、正切测距与比例尺换算，全部在本地完成，不上传任何传感器数据。',
    }),
    rulerCard(),
    levelCard(),
    rangeCard(),
    scaleCard(),
    card(
      { title: '精度说明', delay: 4 },
      notice('屏幕标尺的精度取决于校准；方向传感器存在 ±1° 的噪声，测距误差随距离线性放大。测量结果仅供参考，不用于工程验收。', 'warn'),
    ),
  );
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
