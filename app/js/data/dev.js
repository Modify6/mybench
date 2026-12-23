/* ============================================================
 * data/dev.js — 开发工具元数据与纯函数
 * ------------------------------------------------------------
 * 这些函数不依赖 DOM，既供 views/dev.js 使用，也供自检直接调用。
 * ============================================================ */

export const DEV_TOOLS = [
  {
    id: 'base',
    name: '进制与位运算',
    emoji: '🔢',
    desc: '二 / 八 / 十 / 十六进制互转，AND / OR / XOR / 移位',
    search: 'base binary octal decimal hex bitwise 进制 位运算 二进制 十六进制',
  },
  {
    id: 'json',
    name: 'JSON 格式化',
    emoji: '🧩',
    desc: '格式化、压缩、键排序与结构统计',
    search: 'json format minify pretty 格式化 压缩 校验',
  },
  {
    id: 'codec',
    name: 'Base64 / URL',
    emoji: '🔐',
    desc: 'UTF-8 Base64 与 URL 百分号编解码',
    search: 'base64 url encode decode 编码 解码 百分号',
  },
  {
    id: 'hash',
    name: 'SHA 哈希',
    emoji: '🧬',
    desc: 'SHA-1 / SHA-256 / SHA-384 / SHA-512 摘要',
    search: 'hash sha digest 哈希 摘要 校验',
  },
  {
    id: 'regex',
    name: '正则测试',
    emoji: '🪤',
    desc: '实时匹配、分组与位置，标出每一处命中',
    search: 'regex regexp pattern 正则 匹配 分组',
  },
  {
    id: 'time',
    name: '时间戳',
    emoji: '🕰️',
    desc: '秒 / 毫秒 / ISO / 本地时间互转',
    search: 'timestamp unix date epoch 时间戳 时间 日期',
  },
  {
    id: 'jwt',
    name: 'JWT 解析',
    emoji: '🪪',
    desc: '解出 Header / Payload，检查 exp / nbf 时间',
    search: 'jwt json web token jws bearer header payload signature 令牌 解析 解码 过期',
  },
  {
    id: 'uuid',
    name: 'UUID',
    emoji: '🆔',
    desc: '生成 RFC 4122 v4 UUID，可批量与去连字符',
    search: 'uuid guid random id 标识 随机',
  },
  {
    id: 'text',
    name: '命名转换',
    emoji: '🔤',
    desc: 'camelCase / snake_case / kebab-case 与文本统计',
    search: 'case camel snake kebab pascal naming 命名 大小写 文本',
  },
];

/* ---------------- 进制 ---------------- */

const BASE_DIGITS = {
  2: /^[01]+$/,
  8: /^[0-7]+$/,
  10: /^[0-9]+$/,
  16: /^[0-9a-fA-F]+$/,
};

const PREFIX = { 2: /^0[bB]/, 8: /^0[oO]/, 16: /^0[xX]/ };

/** 根据 0b / 0o / 0x 前缀识别进制；无前缀按十进制。 */
export function detectBase(text) {
  const s = String(text).trim().replace(/[_\s]/g, '');
  if (/^[+-]?0[bB]/.test(s)) return 2;
  if (/^[+-]?0[oO]/.test(s)) return 8;
  if (/^[+-]?0[xX]/.test(s)) return 16;
  return 10;
}

/**
 * 把整数字符串解析成 BigInt。
 * @param {string} text
 * @param {number} [base] 0 表示自动识别，否则为 2 / 8 / 10 / 16
 */
export function parseInteger(text, base = 0) {
  let s = String(text).trim().replace(/[_\s]/g, '');
  if (!s) throw new Error('请输入一个整数');
  let sign = 1n;
  if (s[0] === '-' || s[0] === '+') {
    sign = s[0] === '-' ? -1n : 1n;
    s = s.slice(1);
  }
  const b = base || detectBase(sign < 0n ? `-${s}` : s);
  if (!BASE_DIGITS[b]) throw new Error(`不支持的进制：${b}`);
  if (PREFIX[b] && PREFIX[b].test(s)) s = s.replace(PREFIX[b], '');
  if (!s) throw new Error('缺少数字部分');
  if (!BASE_DIGITS[b].test(s)) throw new Error(`不是合法的 ${b} 进制整数`);
  const body = b === 2 ? `0b${s}` : b === 8 ? `0o${s}` : b === 16 ? `0x${s}` : s;
  return sign * BigInt(body);
}

/** 输出不带前缀的绝对值字符串，十六进制统一大写。 */
export function formatInteger(value, base) {
  const v = typeof value === 'bigint' ? value : BigInt(value);
  const neg = v < 0n;
  const body = (neg ? -v : v).toString(base).toUpperCase();
  return (neg ? '-' : '') + body;
}

/** 位运算；移位量限制在 0–1024，避免无意义的大位移。 */
export function bitOp(a, b, op) {
  const x = typeof a === 'bigint' ? a : BigInt(a);
  const y = typeof b === 'bigint' ? b : BigInt(b);
  switch (op) {
    case 'AND':
      return x & y;
    case 'OR':
      return x | y;
    case 'XOR':
      return x ^ y;
    case 'SHL':
      if (y < 0n || y > 1024n) throw new Error('左移位数需在 0–1024 之间');
      return x << y;
    case 'SHR':
      if (y < 0n || y > 1024n) throw new Error('右移位数需在 0–1024 之间');
      return x >> y;
    default:
      throw new Error(`未知位运算：${op}`);
  }
}

/* ---------------- JSON ---------------- */

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortKeys(value[k])]),
    );
  }
  return value;
}

function countKeys(value) {
  if (Array.isArray(value)) return value.reduce((n, x) => n + countKeys(x), 0);
  if (value && typeof value === 'object') {
    return Object.keys(value).reduce((n, k) => n + 1 + countKeys(value[k]), 0);
  }
  return 0;
}

function depthOf(value) {
  if (Array.isArray(value)) return 1 + Math.max(0, ...value.map(depthOf));
  if (value && typeof value === 'object') {
    return 1 + Math.max(0, ...Object.values(value).map(depthOf));
  }
  return 0;
}

/**
 * 解析并转换 JSON。
 * @param {string} text
 * @param {'pretty'|'minify'|'sort'} mode
 */
export function jsonTransform(text, mode = 'pretty') {
  const cleaned = String(text).replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return { ok: false, error: '请输入 JSON 文本' };
  let value;
  try {
    value = JSON.parse(cleaned);
  } catch (e) {
    return { ok: false, error: e.message || 'JSON 解析失败' };
  }
  if (mode === 'sort') value = sortKeys(value);
  let out;
  try {
    out = mode === 'minify' ? JSON.stringify(value) : JSON.stringify(value, null, 2);
  } catch (e) {
    return { ok: false, error: e.message || '无法序列化该 JSON' };
  }
  return {
    ok: true,
    out,
    keys: countKeys(value),
    depth: depthOf(value),
    bytes: new TextEncoder().encode(out).length,
  };
}

/* ---------------- Base64 / URL ---------------- */

function bytesToBinary(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return s;
}

export function base64Encode(text) {
  return btoa(bytesToBinary(new TextEncoder().encode(String(text))));
}

export function base64Decode(text) {
  const clean = String(text).replace(/\s+/g, '');
  if (!clean) return '';
  const bin = atob(clean);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function byteLength(text) {
  return new TextEncoder().encode(String(text)).length;
}

/* ---------------- 文本命名 ---------------- */

export function splitWords(text) {
  return String(text)
    .replace(/[_\-.]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9\u4e00-\u9fff]+/)
    .filter(Boolean);
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '');

/** 返回一组命名与大小写结果。 */
export function caseVariants(text) {
  const raw = String(text);
  const words = splitWords(raw);
  const lower = words.map((w) => w.toLowerCase());
  return [
    { id: 'camel', label: 'camelCase', value: lower.map((w, i) => (i ? cap(w) : w)).join('') },
    { id: 'pascal', label: 'PascalCase', value: lower.map(cap).join('') },
    { id: 'snake', label: 'snake_case', value: lower.join('_') },
    { id: 'kebab', label: 'kebab-case', value: lower.join('-') },
    { id: 'constant', label: 'CONSTANT_CASE', value: lower.map((w) => w.toUpperCase()).join('_') },
    { id: 'title', label: 'Title Case', value: words.map(cap).join(' ') },
    { id: 'lower', label: 'lowercase', value: raw.toLowerCase() },
    { id: 'upper', label: 'UPPERCASE', value: raw.toUpperCase() },
  ];
}

export function textStats(text) {
  const raw = String(text);
  return {
    chars: [...raw].length,
    words: splitWords(raw).length,
    lines: raw ? raw.split(/\r\n|\r|\n/).length : 0,
    bytes: byteLength(raw),
  };
}

/* ---------------- 时间戳 ---------------- */

/**
 * 解析时间戳或日期字符串，返回毫秒时间戳。
 * @param {string} input
 * @param {'auto'|'s'|'ms'} unit
 */
export function parseTimestamp(input, unit = 'auto') {
  const s = String(input).trim();
  if (!s) throw new Error('请输入时间戳或日期');
  if (/^(now|现在)$/i.test(s)) return Date.now();
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (!isFinite(n)) throw new Error('数值超出可表示范围');
    const u = unit === 'auto' ? (Math.abs(n) < 1e11 ? 's' : 'ms') : unit;
    return Math.round(u === 's' ? n * 1000 : n);
  }
  const t = Date.parse(s);
  if (!isFinite(t)) throw new Error('无法识别的时间格式');
  return t;
}

export function timestampInfo(ms) {
  const d = new Date(ms);
  return {
    ms,
    millis: ms,
    seconds: Math.floor(ms / 1000),
    iso: d.toISOString(),
    utc: d.toUTCString(),
  };
}

/* ---------------- JWT ---------------- */

function base64UrlDecode(part) {
  const clean = String(part).replace(/\s+/g, '');
  if (!clean || /[^A-Za-z0-9+/=_-]/.test(clean)) throw new Error('不是合法的 Base64URL 片段');
  const normalized = clean.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  let bin;
  try {
    bin = atob(padded);
  } catch {
    throw new Error('不是合法的 Base64URL 片段');
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function jwtPart(part, name) {
  let value;
  try {
    value = JSON.parse(base64UrlDecode(part));
  } catch (e) {
    throw new Error(`${name} 解析失败：${e.message || '不是合法的 JSON'}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} 应为 JSON 对象`);
  return value;
}

/**
 * 解码 JWT（仅 Base64URL 解码与 JSON 解析，不验证签名）。
 * @param {string} token
 * @param {number} [now] 当前时间（毫秒），便于自检固定时间
 */
export function decodeJwt(token, now = Date.now()) {
  const raw = String(token).trim().replace(/^Bearer\s+/i, '');
  if (!raw) throw new Error('请粘贴 JWT');
  const parts = raw.split('.');
  if (parts.length !== 3) throw new Error('JWT 应包含 header.payload.signature 三段');
  if (!parts[0] || !parts[1]) throw new Error('JWT 缺少 Header 或 Payload');
  if (!/^[A-Za-z0-9_-]*=*$/.test(parts[2])) throw new Error('签名段包含非法字符');
  const header = jwtPart(parts[0], 'Header');
  const payload = jwtPart(parts[1], 'Payload');
  const toMs = (v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    const ms = v * 1000;
    return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : null;
  };
  const expMs = toMs(payload.exp);
  const iatMs = toMs(payload.iat);
  const nbfMs = toMs(payload.nbf);
  return {
    header,
    payload,
    signature: parts[2],
    alg: typeof header.alg === 'string' ? header.alg : '',
    typ: typeof header.typ === 'string' ? header.typ : '',
    expMs,
    iatMs,
    nbfMs,
    expired: expMs != null && expMs <= now,
    notYetValid: nbfMs != null && nbfMs > now,
    secondsLeft: expMs != null ? Math.floor((expMs - now) / 1000) : null,
  };
}

/* ---------------- 正则 ---------------- */

/**
 * 执行正则并返回所有匹配，最多 1000 条。
 * @returns {{ok:boolean,error?:string,flags?:string,matches:Array<{index:number,text:string,groups:string[]}>}}
 */
export function runRegex(pattern, flags, text) {
  if (!String(pattern)) return { ok: false, error: '请输入正则表达式', matches: [] };
  const rawFlags = String(flags || '').replace(/[^gimsuy]/g, '');
  const finalFlags = /[gy]/.test(rawFlags) ? rawFlags : rawFlags + 'g';
  let re;
  try {
    re = new RegExp(pattern, finalFlags);
  } catch (e) {
    return { ok: false, error: e.message || '正则表达式无效', matches: [] };
  }
  const matches = [];
  let m;
  let guard = 0;
  const source = String(text);
  while ((m = re.exec(source)) && guard < 1000) {
    guard++;
    matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
    if (m[0] === '') re.lastIndex++;
  }
  return { ok: true, flags: re.flags, matches };
}

/* ---------------- UUID ---------------- */

export function uuidV4() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
