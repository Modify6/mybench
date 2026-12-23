/* ============================================================
 * views/dev.js — 开发者工具（科学 Tab 内的独立工作台）
 * ============================================================ */

import { h, store, haptic, copyText, toast } from '../util.js';
import { pageHead, card, notice, metric } from '../ui/kit.js';
import {
  DEV_TOOLS,
  parseInteger,
  formatInteger,
  bitOp,
  jsonTransform,
  base64Encode,
  base64Decode,
  byteLength,
  caseVariants,
  textStats,
  parseTimestamp,
  timestampInfo,
  decodeJwt,
  runRegex,
  uuidV4,
} from '../data/dev.js';
import { recordRecentTool } from '../data/tools.js';

const TOOL_IDS = new Set(DEV_TOOLS.map((t) => t.id));

function copyBtn(get, label = '复制') {
  return h('button', {
    class: 'dev-copy',
    type: 'button',
    text: label,
    onclick: async () => {
      const ok = await copyText(String(get() ?? ''));
      toast(ok ? '已复制' : '复制失败，请长按选择文本', ok ? 1400 : 3000);
      if (ok) haptic(4);
    },
  });
}

function valueRow(label, value, copy = true) {
  return h(
    'div',
    { class: 'dev-row' },
    h('span', { class: 'dev-key', text: label }),
    h('code', { class: 'dev-val', text: String(value) }),
    copy ? copyBtn(() => value) : null,
  );
}

function field(unit, input) {
  return h('div', { class: 'field' }, h('span', { class: 'field-unit', text: unit }), input);
}

function errorLine() {
  return h('p', { class: 'small dev-err', 'aria-live': 'polite' });
}

function fail(box, line, message = '') {
  box.replaceChildren();
  line.textContent = message;
  line.style.color = message ? '#ff9a9a' : '';
}

function textarea(value, rows = 6, placeholder = '') {
  const el = h('textarea', {
    class: 'dev-textarea',
    rows: String(rows),
    spellcheck: 'false',
    placeholder,
  });
  el.value = value;
  return el;
}

function chipRow(items, activeId, onPick) {
  return h(
    'div',
    { class: 'chips dev-chips' },
    ...items.map((item) =>
      h('button', {
        class: 'chip' + (item.id === activeId ? ' active' : ''),
        type: 'button',
        text: item.label,
        'aria-pressed': String(item.id === activeId),
        onclick: () => onPick(item.id),
      }),
    ),
  );
}

/* ---------------- 进制与位运算 ---------------- */

function baseTool() {
  const input = h('input', {
    class: 'dev-input',
    type: 'text',
    inputmode: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    value: '255',
    'aria-label': '整数',
  });
  const operand = h('input', {
    class: 'dev-input',
    type: 'text',
    inputmode: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    value: '1',
    'aria-label': '位运算操作数',
  });
  let base = 0;
  let op = 'AND';

  const baseBox = h('div', { class: 'chips dev-chips' });
  const opBox = h('div', { class: 'chips dev-chips' });
  const out = h('div', { class: 'dev-grid' });
  const opOut = h('div', { class: 'dev-grid' });
  const err = errorLine();

  const drawBases = () => {
    baseBox.replaceChildren(
      ...[
        { id: 0, label: '自动' },
        { id: 2, label: '2 进制' },
        { id: 8, label: '8 进制' },
        { id: 10, label: '10 进制' },
        { id: 16, label: '16 进制' },
      ].map((item) =>
        h('button', {
          class: 'chip' + (item.id === base ? ' active' : ''),
          type: 'button',
          text: item.label,
          onclick: () => {
            base = item.id;
            drawBases();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const drawOps = () => {
    opBox.replaceChildren(
      ...['AND', 'OR', 'XOR', 'SHL', 'SHR'].map((item) =>
        h('button', {
          class: 'chip' + (item === op ? ' active' : ''),
          type: 'button',
          text: item,
          onclick: () => {
            op = item;
            drawOps();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const run = () => {
    try {
      const v = parseInteger(input.value, base);
      const u32 = BigInt.asUintN(32, v);
      out.replaceChildren(
        valueRow('BIN', formatInteger(v, 2)),
        valueRow('OCT', formatInteger(v, 8)),
        valueRow('DEC', formatInteger(v, 10)),
        valueRow('HEX', formatInteger(v, 16)),
        valueRow('32 位补码', `${formatInteger(u32, 16).padStart(8, '0')} (HEX)`),
      );
      err.textContent = '';
      err.style.color = '';
    } catch (e) {
      fail(out, err, e.message);
    }
    try {
      const a = parseInteger(input.value, base);
      const b = parseInteger(operand.value, 0);
      const r = bitOp(a, b, op);
      opOut.replaceChildren(
        valueRow('DEC', formatInteger(r, 10)),
        valueRow('HEX', formatInteger(r, 16)),
        valueRow('BIN', formatInteger(r, 2)),
      );
    } catch (e) {
      opOut.replaceChildren();
      err.textContent = e.message;
      err.style.color = '#ff9a9a';
    }
  };

  input.addEventListener('input', run);
  operand.addEventListener('input', run);
  drawBases();
  drawOps();
  run();

  return card(
    { title: '进制与位运算', badge: 'BigInt', glow: true },
    field('整数', input),
    baseBox,
    out,
    h('div', { class: 'dev-subhd', text: '位运算' }),
    opBox,
    field('操作数', operand),
    opOut,
    err,
    h('p', { class: 'small mt-12' }, '支持 0b / 0o / 0x 前缀、负号与下划线分隔。使用 BigInt 计算，超过 2⁵³ 的整数也不会丢精度；「32 位补码」取低 32 位，便于查看有符号整数在内存中的十六进制形式。'),
  );
}

/* ---------------- JSON ---------------- */

function jsonTool() {
  const sample = '{"name":"MyBench","offline":true,"tools":["base","json","hash"],"author":{"name":"You","tags":["mobile","pwa"]}}';
  const input = textarea(sample, 7, '粘贴 JSON…');
  const out = h('pre', { class: 'dev-pre', tabindex: '0' });
  const stats = h('div', { class: 'metrics mt-12' });
  const err = errorLine();
  let mode = 'pretty';
  let last = '';

  const modes = [
    { id: 'pretty', label: '格式化' },
    { id: 'minify', label: '压缩' },
    { id: 'sort', label: '键排序' },
  ];
  const chips = h('div', { class: 'chips dev-chips' });

  const drawChips = () => {
    chips.replaceChildren(
      ...modes.map((m) =>
        h('button', {
          class: 'chip' + (m.id === mode ? ' active' : ''),
          type: 'button',
          text: m.label,
          onclick: () => {
            mode = m.id;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const run = () => {
    const res = jsonTransform(input.value, mode);
    if (!res.ok) {
      last = '';
      fail(out, err, res.error);
      stats.replaceChildren();
      return;
    }
    last = res.out;
    out.textContent = res.out;
    err.textContent = '';
    err.style.color = '';
    stats.replaceChildren(
      metric('键', String(res.keys), ''),
      metric('深度', String(res.depth), '层'),
      metric('输出', String(res.bytes), '字节'),
    );
  };

  input.addEventListener('input', run);
  drawChips();
  run();

  return card(
    { title: 'JSON 格式化', badge: '结构校验', glow: true },
    input,
    chips,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: '输出' }), copyBtn(() => last)),
    out,
    stats,
    err,
    h('p', { class: 'small mt-12' }, '格式化使用 JSON.parse 严格校验后再序列化，重复键以后出现的值为准；压缩只去掉空白，键排序会递归重排对象键，数组顺序保持原样。JSON 不允许注释、尾逗号和 NaN，这些都会直接报错。'),
  );
}

/* ---------------- Base64 / URL ---------------- */

function codecTool() {
  const MODES = [
    { id: 'b64e', label: 'Base64 编码', action: (s) => base64Encode(s), flip: 'b64d' },
    { id: 'b64d', label: 'Base64 解码', action: (s) => base64Decode(s), flip: 'b64e' },
    { id: 'url', label: 'URL 编码', action: (s) => encodeURIComponent(s), flip: 'urld' },
    { id: 'urld', label: 'URL 解码', action: (s) => decodeURIComponent(s), flip: 'url' },
  ];
  const input = textarea('你好，MyBench 👋\nhttps://example.com/?q=空格 & x=1', 5, '输入文本…');
  const out = h('pre', { class: 'dev-pre', tabindex: '0' });
  const stats = h('div', { class: 'metrics mt-12' });
  const err = errorLine();
  let mode = 'b64e';
  let last = '';
  const chips = h('div', { class: 'chips dev-chips' });

  const drawChips = () => {
    chips.replaceChildren(
      ...MODES.map((m) =>
        h('button', {
          class: 'chip' + (m.id === mode ? ' active' : ''),
          type: 'button',
          text: m.label,
          onclick: () => {
            mode = m.id;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const run = () => {
    const m = MODES.find((x) => x.id === mode) || MODES[0];
    try {
      last = m.action(input.value);
      out.textContent = last;
      err.textContent = '';
      err.style.color = '';
      stats.replaceChildren(
        metric('输入', String(byteLength(input.value)), '字节'),
        metric('输出', String(byteLength(last)), '字节'),
      );
    } catch (e) {
      last = '';
      fail(out, err, e.message || '编码失败');
      stats.replaceChildren();
    }
  };

  const swap = () => {
    if (!last) return;
    const m = MODES.find((x) => x.id === mode);
    input.value = last;
    mode = m.flip;
    drawChips();
    run();
    haptic(6);
  };

  input.addEventListener('input', run);
  drawChips();
  run();

  const btnRow = h(
    'div',
    { class: 'btn-row mt-12' },
    h('button', { class: 'btn sm', type: 'button', text: '交换输入输出', onclick: swap }),
  );

  return card(
    { title: 'Base64 / URL 编解码', badge: 'UTF-8', glow: true },
    input,
    chips,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: '输出' }), copyBtn(() => last)),
    out,
    btnRow,
    stats,
    err,
    h('p', { class: 'small mt-12' }, 'Base64 走 TextEncoder 的 UTF-8 字节，中文与 emoji 不会乱码；解码时严格校验 UTF-8。URL 使用 encodeURIComponent，它会保留 A–Z a–z 0–9 - _ . ! ~ * \' ( )，其余字符转为 %XX。Base64 只是编码，不是加密。'),
  );
}

/* ---------------- SHA 哈希 ---------------- */

function hashTool() {
  const input = textarea('MyBench · 离线工具台', 5, '输入要计算摘要的文本…');
  const out = h('div', { class: 'dev-grid' });
  const stats = h('div', { class: 'metrics mt-12' });
  const err = errorLine();
  const ALGS = [
    { id: 'SHA-256', label: 'SHA-256' },
    { id: 'SHA-1', label: 'SHA-1' },
    { id: 'SHA-512', label: 'SHA-512' },
    { id: 'SHA-384', label: 'SHA-384' },
  ];
  let alg = 'SHA-256';
  let seq = 0;
  let last = '';
  const chips = h('div', { class: 'chips dev-chips' });

  const drawChips = () => {
    chips.replaceChildren(
      ...ALGS.map((a) =>
        h('button', {
          class: 'chip' + (a.id === alg ? ' active' : ''),
          type: 'button',
          text: a.label,
          onclick: () => {
            alg = a.id;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const run = async () => {
    const my = ++seq;
    if (!globalThis.crypto?.subtle) {
      fail(out, err, '当前环境不支持 WebCrypto，无法计算哈希');
      return;
    }
    try {
      const data = new TextEncoder().encode(input.value);
      const buf = await crypto.subtle.digest(alg, data);
      if (my !== seq) return;
      const bytes = new Uint8Array(buf);
      last = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      out.replaceChildren(
        valueRow('HEX', last),
        valueRow('长度', `${bytes.length * 8} bit / ${bytes.length} byte`, false),
      );
      stats.replaceChildren(
        metric('输入', String(data.length), '字节'),
        metric('算法', alg, ''),
      );
      err.textContent = '';
      err.style.color = '';
    } catch (e) {
      if (my !== seq) return;
      last = '';
      fail(out, err, e.message || '哈希计算失败');
    }
  };

  input.addEventListener('input', run);
  drawChips();
  run();

  return card(
    { title: 'SHA 哈希', badge: 'WebCrypto', glow: true },
    input,
    chips,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: '摘要' }), copyBtn(() => last)),
    out,
    stats,
    err,
    h('p', { class: 'small mt-12' }, '完全在浏览器/WebView 本地计算，文本不会离开设备。SHA-1 与 SHA-256 已不适合直接存密码：密码应使用带随机盐的专用算法（Argon2id、scrypt 或 bcrypt），哈希只能用于完整性校验或指纹。'),
  );
}

/* ---------------- 正则 ---------------- */

function regexTool() {
  const pattern = h('input', {
    class: 'dev-input',
    type: 'text',
    spellcheck: 'false',
    autocomplete: 'off',
    value: '(\\w+)@(\\w+)\\.com',
    'aria-label': '正则表达式',
  });
  const flags = h('input', {
    class: 'dev-input',
    type: 'text',
    spellcheck: 'false',
    autocomplete: 'off',
    value: 'gi',
    'aria-label': '正则标志',
  });
  const input = textarea('联系 alice@example.com 或 bob@test.com，无效地址 carol@example.net。', 5, '测试文本…');
  const highlight = h('div', { class: 'dev-hl', tabindex: '0' });
  const list = h('div', { class: 'dev-list' });
  const stats = h('div', { class: 'metrics mt-12' });
  const err = errorLine();

  const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const run = () => {
    const res = runRegex(pattern.value, flags.value, input.value);
    if (!res.ok) {
      fail(highlight, err, res.error);
      list.replaceChildren();
      stats.replaceChildren();
      return;
    }
    const text = input.value;
    let html = '';
    let lastIndex = 0;
    const shown = res.matches.slice(0, 200);
    for (const m of shown) {
      html += escapeHtml(text.slice(lastIndex, m.index));
      html += `<mark>${m.text ? escapeHtml(m.text) : '<span class="dev-zero">空匹配</span>'}</mark>`;
      lastIndex = m.index + m.text.length;
    }
    html += escapeHtml(text.slice(lastIndex));
    highlight.innerHTML = html;

    list.replaceChildren(
      ...res.matches.slice(0, 50).map((m, i) =>
        h(
          'div',
          { class: 'dev-match' },
          h('span', { class: 'dev-match-no', text: `#${i + 1}` }),
          h('code', { class: 'dev-match-txt', text: m.text || '(空)' }),
          h('span', { class: 'dev-match-pos', text: `@${m.index}` }),
          m.groups.length
            ? h('span', { class: 'dev-match-groups', text: m.groups.map((g, gi) => `$${gi + 1}=${g ?? '∅'}`).join(' · ') })
            : null,
        ),
      ),
    );
    stats.replaceChildren(
      metric('命中', String(res.matches.length), '处'),
      metric('标志', res.flags, ''),
    );
    err.textContent = '';
    err.style.color = '';
  };

  pattern.addEventListener('input', run);
  flags.addEventListener('input', run);
  input.addEventListener('input', run);
  run();

  return card(
    { title: '正则测试', badge: '实时高亮', glow: true },
    h('div', { class: 'dev-two' },
      h('label', { class: 'dev-label' }, '模式', pattern),
      h('label', { class: 'dev-label' }, '标志', flags),
    ),
    input,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: '命中高亮' })),
    highlight,
    stats,
    list,
    err,
    h('p', { class: 'small mt-12' }, '标志支持 g / i / m / s / u / y；未写 g 时会自动补 g 以列出全部命中。JavaScript 正则没有内置超时，复杂回溯可能卡住页面，测试长文本时请先缩小范围。'),
  );
}

/* ---------------- 时间戳 ---------------- */

function relative(ms) {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const units = [
    ['年', 31557600000],
    ['天', 86400000],
    ['小时', 3600000],
    ['分钟', 60000],
    ['秒', 1000],
  ];
  for (const [name, size] of units) {
    if (abs >= size) {
      const n = Math.floor(abs / size);
      return `${n} ${name}${diff < 0 ? '前' : '后'}`;
    }
  }
  return '刚刚';
}

function timeTool() {
  const input = h('input', {
    class: 'dev-input',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    value: String(Math.floor(Date.now() / 1000)),
    'aria-label': '时间戳或日期',
  });
  const out = h('div', { class: 'dev-grid' });
  const err = errorLine();
  let unit = 'auto';
  const chips = h('div', { class: 'chips dev-chips' });

  const drawChips = () => {
    chips.replaceChildren(
      ...[
        { id: 'auto', label: '自动' },
        { id: 's', label: '秒' },
        { id: 'ms', label: '毫秒' },
      ].map((u) =>
        h('button', {
          class: 'chip' + (u.id === unit ? ' active' : ''),
          type: 'button',
          text: u.label,
          onclick: () => {
            unit = u.id;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  const run = () => {
    try {
      const ms = parseTimestamp(input.value, unit);
      const info = timestampInfo(ms);
      const d = new Date(ms);
      out.replaceChildren(
        valueRow('本地', d.toLocaleString('zh-CN', { hour12: false })),
        valueRow('UTC', info.utc),
        valueRow('ISO 8601', info.iso),
        valueRow('Unix 秒', String(info.seconds)),
        valueRow('Unix 毫秒', String(info.millis ?? ms)),
        valueRow('星期', d.toLocaleDateString('zh-CN', { weekday: 'long' })),
        valueRow('相对', relative(ms), false),
      );
      err.textContent = '';
      err.style.color = '';
    } catch (e) {
      fail(out, err, e.message);
    }
  };

  input.addEventListener('input', run);
  drawChips();
  run();

  return card(
    { title: '时间戳转换', badge: '时区可视化', glow: true },
    field('时间', input),
    chips,
    h('div', { class: 'btn-row mt-12' },
      h('button', {
        class: 'btn sm',
        type: 'button',
        text: '现在',
        onclick: () => {
          input.value = String(Math.floor(Date.now() / 1000));
          unit = 's';
          drawChips();
          run();
        },
      }),
    ),
    out,
    err,
    h('p', { class: 'small mt-12' }, '自动模式按数值大小判断：小于 10¹¹ 视为秒，否则视为毫秒（当前毫秒时间戳约 1.7×10¹²）。也可以直接输入 ISO 日期或 “now”。本地时间取决于设备时区，UTC / ISO 始终以零时区表示。'),
  );
}

/* ---------------- JWT ---------------- */

const JWT_SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJteWJlbmNoLWRlbW8iLCJuYW1lIjoiTXlCZW5jaCDnlKjmiLciLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTg5MzQ1NjAwMH0.K7gL0x2mQzX9vTn4bYc1rA5sD8fE3hJ6kM0pW2qR4tU';

function fmtJwtTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleString('zh-CN', { hour12: false })} · ${d.toISOString()}`;
}

function jwtTool() {
  const input = textarea(JWT_SAMPLE, 4, '粘贴 JWT（header.payload.signature）…');
  const headerPre = h('pre', { class: 'dev-pre', tabindex: '0' });
  const payloadPre = h('pre', { class: 'dev-pre', tabindex: '0' });
  const meta = h('div', { class: 'dev-grid mt-12' });
  const stats = h('div', { class: 'metrics mt-12' });
  const err = errorLine();
  let headerText = '';
  let payloadText = '';
  let signature = '';

  const run = () => {
    try {
      const res = decodeJwt(input.value);
      headerText = JSON.stringify(res.header, null, 2);
      payloadText = JSON.stringify(res.payload, null, 2);
      signature = res.signature;
      headerPre.textContent = headerText;
      payloadPre.textContent = payloadText;
      const status =
        res.expMs == null ? '无 exp' : res.expired ? '已过期' : res.notYetValid ? '尚未生效' : '未过期';
      meta.replaceChildren(
        valueRow('alg', res.alg || '(未声明)', false),
        valueRow('typ', res.typ || '(未声明)', false),
        valueRow('签名', signature || '(空，alg=none)', signature.length > 0),
        valueRow('iat', fmtJwtTime(res.iatMs), false),
        valueRow('nbf', fmtJwtTime(res.nbfMs), false),
        valueRow('exp', fmtJwtTime(res.expMs), false),
      );
      stats.replaceChildren(
        metric('状态', status, ''),
        metric(
          '剩余',
          res.secondsLeft == null ? '—' : res.secondsLeft > 0 ? `${Math.floor(res.secondsLeft / 86400)} 天` : '已过期',
          '',
        ),
        metric('载荷键', String(Object.keys(res.payload).length), '个'),
      );
      if (res.expired) {
        err.textContent = '该令牌的 exp 已过期（仅按时间字段判断，未验证签名）';
        err.style.color = '#ffc46b';
      } else if (res.notYetValid) {
        err.textContent = '该令牌的 nbf 晚于当前时间，尚未进入有效窗口';
        err.style.color = '#ffc46b';
      } else {
        err.textContent = '';
        err.style.color = '';
      }
    } catch (e) {
      headerText = '';
      payloadText = '';
      signature = '';
      headerPre.textContent = '';
      payloadPre.textContent = '';
      meta.replaceChildren();
      stats.replaceChildren();
      err.textContent = e.message || 'JWT 解析失败';
      err.style.color = '#ff9a9a';
    }
  };

  input.addEventListener('input', run);
  run();

  return card(
    { title: 'JWT 解析', badge: '仅解码 · 不验签', glow: true },
    input,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: 'Header' }), copyBtn(() => headerText)),
    headerPre,
    h('div', { class: 'dev-result-hd mt-12' }, h('span', { class: 'quick-cap', text: 'Payload' }), copyBtn(() => payloadText)),
    payloadPre,
    meta,
    stats,
    err,
    h('p', { class: 'small mt-12' }, 'JWT 只是 Base64URL 编码的 JSON，不是加密；本工具在浏览器内解码并检查 exp / nbf / iat，方便调试。它不验证签名，不能据此信任令牌内容；需要验签时请用服务端或专门的库，也尽量不要把生产令牌粘贴到不可信页面。'),
  );
}

/* ---------------- UUID ---------------- */

function uuidTool() {
  let count = 5;
  let upper = false;
  let hyphen = true;
  const out = h('pre', { class: 'dev-pre', tabindex: '0' });
  const stats = h('div', { class: 'metrics mt-12' });
  const countChips = h('div', { class: 'chips dev-chips' });
  const caseChips = h('div', { class: 'chips dev-chips' });
  let last = '';

  const run = () => {
    const list = Array.from({ length: count }, () => {
      let id = uuidV4();
      if (!hyphen) id = id.replace(/-/g, '');
      if (upper) id = id.toUpperCase();
      return id;
    });
    last = list.join('\n');
    out.textContent = last;
    stats.replaceChildren(
      metric('数量', String(count), '个'),
      metric('字符', String(last.replace(/\n/g, '').length), ''),
      metric('随机位', '122', 'bit'),
    );
  };

  const drawChips = () => {
    countChips.replaceChildren(
      ...[1, 5, 10, 20].map((n) =>
        h('button', {
          class: 'chip' + (n === count ? ' active' : ''),
          type: 'button',
          text: `${n} 个`,
          onclick: () => {
            count = n;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
    caseChips.replaceChildren(
      ...[
        { id: 'lower', label: '小写' },
        { id: 'upper', label: '大写' },
        { id: 'hyphen', label: '无连字符' },
      ].map((item) =>
        h('button', {
          class:
            'chip' +
            ((item.id === 'lower' && !upper) || (item.id === 'upper' && upper) || (item.id === 'hyphen' && !hyphen)
              ? ' active'
              : ''),
          type: 'button',
          text: item.label,
          onclick: () => {
            if (item.id === 'lower') upper = false;
            else if (item.id === 'upper') upper = true;
            else hyphen = !hyphen;
            drawChips();
            run();
            haptic(4);
          },
        }),
      ),
    );
  };

  drawChips();
  run();

  return card(
    { title: 'UUID v4', badge: 'RFC 4122', glow: true },
    countChips,
    caseChips,
    h('div', { class: 'dev-result-hd' }, h('span', { class: 'quick-cap', text: '结果' }), copyBtn(() => last)),
    out,
    h('div', { class: 'btn-row mt-12' },
      h('button', { class: 'btn sm', type: 'button', text: '重新生成', onclick: () => { run(); haptic(6); } }),
    ),
    stats,
    h('p', { class: 'small mt-12' }, 'UUID v4 共 128 位：其中 122 位来自密码学随机数，6 位固定为版本号 0100 与变体 10xx，因此形如 xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx。优先使用 crypto.randomUUID；不可用时退回 crypto.getRandomValues，不依赖网络。'),
  );
}

/* ---------------- 文本命名 ---------------- */

function textTool() {
  const input = textarea('Hello world example\n用户 ID', 5, '输入文本或标识符…');
  const rows = h('div', { class: 'dev-grid' });
  const stats = h('div', { class: 'metrics mt-12' });

  const run = () => {
    const list = caseVariants(input.value);
    rows.replaceChildren(...list.map((item) => valueRow(item.label, item.value)));
    const s = textStats(input.value);
    stats.replaceChildren(
      metric('字符', String(s.chars), ''),
      metric('词', String(s.words), ''),
      metric('行', String(s.lines), ''),
      metric('UTF-8', String(s.bytes), '字节'),
    );
  };

  input.addEventListener('input', run);
  run();

  return card(
    { title: '命名转换', badge: '标识符', glow: true },
    input,
    rows,
    stats,
    h('p', { class: 'small mt-12' }, '先把输入按空白、下划线、连字符和标点切词，再在大小写边界处拆分（helloWorld → hello World）；中文按连续汉字保留。camelCase / PascalCase 会统一小写后再首字母大写，适合变量、类型与文件名。'),
  );
}

/* ---------------- 视图 ---------------- */

const RENDER = {
  base: baseTool,
  json: jsonTool,
  codec: codecTool,
  hash: hashTool,
  regex: regexTool,
  time: timeTool,
  jwt: jwtTool,
  uuid: uuidTool,
  text: textTool,
};

export function render(root, params = {}) {
  root.innerHTML = '';

  const stored = String(store.get('dev.tool', 'base') || 'base');
  let active = TOOL_IDS.has(params.tool) ? params.tool : TOOL_IDS.has(stored) ? stored : 'base';

  const chips = h('div', { class: 'chips dev-tabs' });
  const host = h('div', {});

  const drawTabs = () => {
    chips.replaceChildren(
      ...DEV_TOOLS.map((t) =>
        h(
          'button',
          {
            class: 'chip' + (t.id === active ? ' active' : ''),
            type: 'button',
            'aria-pressed': String(t.id === active),
            onclick: () => {
              if (t.id === active) return;
              active = t.id;
              store.set('dev.tool', active);
              recordRecentTool(`dev:${active}`);
              drawTabs();
              drawTool();
              history.replaceState(null, '', `#/dev?tool=${active}`);
              haptic(6);
            },
          },
          h('span', { class: 'ico', text: t.emoji }),
          t.name,
        ),
      ),
    );
    const el = chips.querySelector('.chip.active');
    if (el) {
      requestAnimationFrame(() => {
        const target = el.offsetLeft - (chips.clientWidth - el.offsetWidth) / 2;
        chips.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
      });
    }
  };

  const drawTool = () => {
    const fn = RENDER[active] || RENDER.base;
    host.replaceChildren(fn());
  };

  store.set('dev.tool', active);
  recordRecentTool(`dev:${active}`);
  drawTabs();
  drawTool();

  const current = DEV_TOOLS.find((t) => t.id === active) || DEV_TOOLS[0];

  root.append(
    pageHead({
      kicker: 'Dev · 开发工具',
      title: '少切一次<em>浏览器标签</em>',
      desc: '9 个离线开发者工具：进制与位运算、JSON、Base64 / URL、SHA 哈希、正则、时间戳、JWT、UUID、命名转换。输入只在本机处理。',
    }),
    chips,
    host,
    card({ title: '边界与隐私', delay: 1 },
      notice(`当前工具：${current.name}。所有计算在浏览器或 WebView 内完成，不上传文本、不发起网络请求；哈希使用系统 WebCrypto，随机数使用 crypto。正则与 JSON 对大文本可能占用较多内存，建议先截取相关片段。`, 'info'),
    ),
  );

  return () => {};
}
