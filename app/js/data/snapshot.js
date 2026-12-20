/* ============================================================
 * data/snapshot.js — 自制离线汇率快照
 * ------------------------------------------------------------
 * 允许用户导入自己的 CSV / JSON 汇率表（仍然完全离线）。
 * 快照只写入 localStorage，不上传、不联网；随时可恢复内置快照。
 *
 * CSV 约定（必须包含 USD 作为锚定货币）：
 *   # date: 2026-12-01
 *   USD,1
 *   CNY,7.12
 *   EUR,0.92
 * ============================================================ */

import { RATES, SNAPSHOT } from './currencies.js';
import { store } from '../util.js';

const KEY = 'fx.snapshot';
const HISTORY_KEY = 'fx.history';
const MAX_HISTORY = 8;
const BUILTIN_RATES = { ...RATES };
const BUILTIN_SNAPSHOT = { ...SNAPSHOT };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const fail = (error) => ({ ok: false, error });

/** 当前快照摘要 */
export function snapshotInfo() {
  return {
    ...SNAPSHOT,
    custom: Boolean(SNAPSHOT.custom),
    count: Object.keys(RATES).length,
  };
}

/* ---------------- 快照历史（用于对比） ---------------- */

/** 把任意 rates 对象清洗成「代码 → 正数」 */
function sanitizeRates(rates) {
  const out = {};
  if (!rates || typeof rates !== 'object') return out;
  for (const [code, value] of Object.entries(rates)) {
    const key = String(code).toUpperCase();
    const rate = Number(value);
    if (/^[A-Z]{2,6}$/.test(key) && Number.isFinite(rate) && rate > 0) out[key] = rate;
  }
  return out;
}

/** 稳定指纹：用于判断两份快照是否完全相同 */
function fingerprint(rates) {
  return Object.keys(rates)
    .sort()
    .map((code) => `${code}:${rates[code]}`)
    .join('|');
}

function readHistory() {
  const saved = store.get(HISTORY_KEY, []);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((e) => e && typeof e === 'object' && e.rates && typeof e.rates === 'object')
    .map((e) => ({
      id: String(e.id || ''),
      date: typeof e.date === 'string' ? e.date : '',
      label: typeof e.label === 'string' ? e.label : '快照',
      rates: sanitizeRates(e.rates),
      savedAt: Number(e.savedAt) || 0,
      builtin: Boolean(e.builtin),
    }))
    .filter((e) => e.id && Object.keys(e.rates).length >= 2)
    .slice(0, MAX_HISTORY);
}

function writeHistory(list) {
  const next = list.slice();
  // 超出上限时优先淘汰最旧的自制快照，内置基线始终保留
  while (next.length > MAX_HISTORY) {
    const idx = next.map((e) => e.builtin).lastIndexOf(false);
    if (idx === -1) break;
    next.splice(idx, 1);
  }
  store.set(HISTORY_KEY, next);
}

/** 确保内置快照始终在历史里，并随应用版本更新为最新基线 */
function seedHistory() {
  const list = readHistory();
  const builtinFp = fingerprint(BUILTIN_RATES);
  const current = list.find((e) => e.builtin);

  // 已经是最新内置快照
  if (
    current &&
    current.date === BUILTIN_SNAPSHOT.date &&
    fingerprint(current.rates) === builtinFp
  ) {
    return;
  }

  // 历史里有同款汇率但未标记为内置：直接认领，避免重复
  if (!current) {
    const same = list.find((e) => fingerprint(e.rates) === builtinFp);
    if (same) {
      writeHistory(
        list.map((e) =>
          e.id === same.id
            ? {
                ...e,
                label: '内置快照',
                savedAt: 0,
                builtin: true,
              }
            : e,
        ),
      );
      return;
    }
  }

  const rest = list.filter((e) => !e.builtin && fingerprint(e.rates) !== builtinFp);
  // 升级内置快照时保留旧基线，方便继续做跨版本对比
  const legacy =
    current && fingerprint(current.rates) !== builtinFp
      ? {
          ...current,
          id: `legacy-${current.date || 'builtin'}`,
          label:
            current.label === '内置快照' && current.date
              ? `旧内置快照 ${current.date}`
              : current.label,
          savedAt: 0,
          builtin: false,
        }
      : null;

  writeHistory([
    {
      id: `builtin-${BUILTIN_SNAPSHOT.date}`,
      date: BUILTIN_SNAPSHOT.date,
      label: '内置快照',
      rates: { ...BUILTIN_RATES },
      savedAt: 0,
      builtin: true,
    },
    ...(legacy ? [legacy] : []),
    ...rest,
  ]);
}

/**
 * 保存一份快照到历史（最多 8 份，完全相同的快照不会重复保存）。
 * @returns {{ok:true,id:string,duplicate:boolean}|{ok:false,error:string}}
 */
export function saveSnapshot({ date = '', label = '自制快照', rates, builtin = false } = {}) {
  const clean = sanitizeRates(rates);
  if (Object.keys(clean).length < 2) return fail('快照少于两种有效货币，无法保存。');
  const fp = fingerprint(clean);
  const list = readHistory();
  const same = list.find((e) => fingerprint(e.rates) === fp);
  if (same) return { ok: true, id: same.id, duplicate: true };

  const entry = {
    id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: DATE_RE.test(date) ? date : '',
    label: String(label || '自制快照').slice(0, 40),
    rates: clean,
    savedAt: Date.now(),
    builtin: Boolean(builtin),
  };
  writeHistory([entry, ...list]);
  return { ok: true, id: entry.id, duplicate: false };
}

/** 历史摘要（不含完整汇率，供列表展示） */
export function listSnapshots() {
  return readHistory().map((e) => ({
    id: e.id,
    date: e.date || '未标注',
    label: e.label,
    count: Object.keys(e.rates).length,
    savedAt: e.savedAt,
    builtin: e.builtin,
  }));
}

/** 读取一份完整快照 */
export function getSnapshot(id) {
  return readHistory().find((e) => e.id === id) || null;
}

/** 删除一份历史快照（内置基线不可删除） */
export function removeSnapshot(id) {
  const list = readHistory();
  const target = list.find((e) => e.id === id);
  if (!target) return { removed: false, count: list.length, reason: 'missing' };
  if (target.builtin) return { removed: false, count: list.length, reason: 'builtin' };
  const next = list.filter((e) => e.id !== id);
  writeHistory(next);
  return { removed: true, count: next.length };
}

/** 清空导入历史，仅保留内置基线 */
export function clearHistory() {
  writeHistory(readHistory().filter((e) => e.builtin));
  seedHistory();
  return listSnapshots().length;
}

/** 导出可备份的快照数据（内置基线会随应用自带，不写进备份） */
export function exportHistory() {
  return {
    app: 'MyBench',
    kind: 'fx-snapshot-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    snapshots: readHistory()
      .filter((e) => !e.builtin)
      .map((e) => ({ date: e.date, label: e.label, rates: { ...e.rates } })),
  };
}

/**
 * 从备份数据恢复快照。重复、无效或数量超限的条目会被跳过。
 * 接受 { snapshots: [...] } 或直接传数组。
 */
export function importHistory(payload) {
  const list = Array.isArray(payload) ? payload : payload?.snapshots;
  if (!Array.isArray(list)) return fail('备份格式无法识别：需要包含 snapshots 数组的 MyBench 备份文件。');
  if (!list.length) return fail('备份文件里没有快照。');
  if (list.length > 200) return fail('备份快照数量过多（上限 200 份）。');

  const ids = [];
  let added = 0;
  let skipped = 0;
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }
    const res = saveSnapshot({
      date: typeof item.date === 'string' ? item.date : '',
      label: typeof item.label === 'string' ? item.label : '恢复快照',
      rates: item.rates,
    });
    if (!res.ok || res.duplicate) {
      skipped++;
      continue;
    }
    ids.push(res.id);
    added++;
  }
  return { ok: true, added, skipped, ids, count: readHistory().length };
}

/** 当前正在使用的快照对应哪一条历史（相同汇率视为同一份） */
export function activeSnapshotId() {
  const fp = fingerprint(sanitizeRates({ ...RATES }));
  return readHistory().find((e) => fingerprint(e.rates) === fp)?.id || '';
}

/**
 * 按日期排序，计算 from → to 在每份历史快照中的汇率。
 * 只返回同时包含这两种货币的快照，供「快照轨迹」使用。
 * @returns {Array<{id:string,date:string,label:string,builtin:boolean,rate:number,savedAt:number}>}
 */
export function snapshotSeries(from, to, ids = null) {
  const idSet = Array.isArray(ids) ? new Set(ids) : null;
  return readHistory()
    .filter((e) => !idSet || idSet.has(e.id))
    .map((e) => {
      const rf = e.rates[from];
      const rt = e.rates[to];
      if (!(Number.isFinite(rf) && rf > 0 && Number.isFinite(rt) && rt > 0)) return null;
      return {
        id: e.id,
        date: e.date || '未标注',
        sortKey: e.date || '9999-99-99',
        label: e.label,
        builtin: e.builtin,
        rate: rt / rf,
        savedAt: e.savedAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.savedAt - b.savedAt)
    .map(({ sortKey, ...rest }) => rest);
}

/**
 * 计算 from → to 在两份快照之间的汇率变化。
 * 返回 null 表示任一份快照缺少该货币。
 * @returns {{rateA:number,rateB:number,pct:number}|null}
 */
export function pairChange(a, b, from, to) {
  const ra = a?.rates?.[from];
  const rat = a?.rates?.[to];
  const rb = b?.rates?.[from];
  const rbt = b?.rates?.[to];
  if (![ra, rat, rb, rbt].every((v) => Number.isFinite(v) && v > 0)) return null;
  const rateA = rat / ra;
  const rateB = rbt / rb;
  return { rateA, rateB, pct: (rateB / rateA - 1) * 100 };
}

/**
 * 纯函数：对比两组 rates 中所有共同货币相对美元的价值变化。
 * pct > 0 表示该货币相对美元升值。
 */
export function compareRates(baseRates, quoteRates) {
  const a = sanitizeRates(baseRates);
  const b = sanitizeRates(quoteRates);
  const common = Object.keys(a).filter((c) => Number.isFinite(b[c]) && b[c] > 0);
  const usdChanges = common
    .filter((c) => c !== 'USD')
    .map((code) => {
      // 1 USD = R 货币；1 货币的美元价值 = 1/R
      const pct = (a[code] / b[code] - 1) * 100;
      return { code, pct };
    })
    .filter((x) => Number.isFinite(x.pct));
  return { common, usdChanges };
}

/** 历史条目的公开摘要（不含完整汇率表） */
function metaOf(entry) {
  return {
    id: entry.id,
    date: entry.date || '未标注',
    label: entry.label,
    builtin: entry.builtin,
    savedAt: entry.savedAt,
    count: Object.keys(entry.rates).length,
  };
}

/**
 * 多快照矩阵：以 baseId 为基准、baseCode 为计价货币，
 * 返回每份快照中「1 baseCode 可兑换的目标货币数量」及相对基准的变化。
 *
 * @param {string} baseId 基准快照 id
 * @param {string[]} ids 参与对比的快照 id（可含基准，自动去重）
 * @param {string} baseCode 计价货币代码，默认 USD
 * @returns {{ok:true,base:object,snapshots:Array,baseIndex:number,baseCurrency:string,currencies:string[],rows:Array}|{ok:false,error:string}}
 */
export function compareMatrix(baseId, ids = [], baseCode = 'USD') {
  const list = readHistory();
  const base = list.find((e) => e.id === baseId);
  if (!base) return fail('基准快照不存在，请重新选择。');

  const wanted = new Set(Array.isArray(ids) ? ids : []);
  const picked = list.filter((e) => e.id !== base.id && wanted.has(e.id));
  const snaps = [base, ...picked].sort(
    (a, b) =>
      String(a.date || '9999-99-99').localeCompare(String(b.date || '9999-99-99')) ||
      a.savedAt - b.savedAt,
  );
  if (snaps.length < 2) return fail('至少选择两份快照才能对比。');

  const common = Object.keys(base.rates).filter((code) =>
    snaps.every((s) => Number.isFinite(s.rates[code]) && s.rates[code] > 0),
  );
  if (common.length < 2) return fail('所选快照没有足够的共同货币，无法对比。');

  const currency = common.includes(baseCode) ? baseCode : common.includes('USD') ? 'USD' : common[0];
  const baseIndex = snaps.findIndex((s) => s.id === base.id);

  const rows = common
    .filter((code) => code !== currency)
    .map((code) => {
      const values = snaps.map((s) => s.rates[code] / s.rates[currency]);
      const anchor = values[baseIndex];
      const pct = values.map((v) => (anchor > 0 ? (v / anchor - 1) * 100 : 0));
      return {
        code,
        values,
        pct,
        maxAbs: Math.max(...pct.map((v) => Math.abs(v))),
      };
    })
    .sort((a, b) => b.maxAbs - a.maxAbs || a.code.localeCompare(b.code));

  return {
    ok: true,
    base: metaOf(base),
    snapshots: snaps.map((s) => ({ ...metaOf(s), isBase: s.id === base.id })),
    baseIndex,
    baseCurrency: currency,
    currencies: common,
    rows,
  };
}

/**
 * 对比两份历史快照。
 */
export function compareSnapshots(baseId, quoteId) {
  const base = getSnapshot(baseId);
  const quote = getSnapshot(quoteId);
  if (!base || !quote) return fail('所选快照不存在，请重新选择。');

  const { common, usdChanges } = compareRates(base.rates, quote.rates);
  if (common.length < 2) return fail('两份快照没有足够的共同货币，无法对比。');

  return { ok: true, base, quote, common, usdChanges };
}

seedHistory();

/* ---------------- 解析 ---------------- */

/** 从任意一行注释里提取快照日期；也从文件名里尝试 */
function sniffDate(text, filename = '') {
  const fromText = /(?:date|日期|snapshot)\s*[:：=]\s*(\d{4}-\d{2}-\d{2})/i.exec(text);
  if (fromText) return fromText[1];
  const fromName = /(\d{4}-\d{2}-\d{2})/.exec(filename);
  return fromName ? fromName[1] : '';
}

function cleanCell(raw) {
  return String(raw).trim().replace(/^["'`]|["'`]$/g, '').trim();
}

/** 支持引号包裹的逗号（如 Excel 导出的 "16,382"） */
function splitCsvLine(line) {
  const cells = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && /[,;\t]/.test(ch)) {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map(cleanCell).filter(Boolean);
}

function parseCsv(text, filename) {
  const rates = {};
  let date = sniffDate(text, filename);
  let skippedHeader = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//') || line.startsWith(';')) {
      if (!date) {
        const m = /(\d{4}-\d{2}-\d{2})/.exec(line);
        if (m) date = m[1];
      }
      continue;
    }

    const cells = splitCsvLine(line);
    if (cells.length < 2) continue;

    const code = cells[0].toUpperCase();
    if (!/^[A-Z]{2,6}$/.test(code)) continue;

    // 取代码之后第一个可解析的数字，兼容「代码,名称,数值」
    let rate = NaN;
    for (const cell of cells.slice(1)) {
      const n = Number(cell.replace(/,/g, ''));
      if (Number.isFinite(n)) {
        rate = n;
        break;
      }
    }

    if (!Number.isFinite(rate)) {
      // 第一行可能是表头（code,rate）
      if (!skippedHeader) {
        skippedHeader = true;
        continue;
      }
      continue;
    }
    rates[code] = rate;
  }

  return finalize(rates, { date, label: '自制 CSV 快照', source: 'CSV' });
}

function parseJson(text, filename) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return fail('JSON 解析失败：请检查括号、逗号与引号。');
  }

  let list = null;
  let date = '';
  let label = '自制 JSON 快照';

  if (Array.isArray(obj)) {
    list = obj;
  } else if (obj && typeof obj === 'object') {
    date = typeof obj.date === 'string' && DATE_RE.test(obj.date) ? obj.date : '';
    if (typeof obj.label === 'string' && obj.label.trim()) label = obj.label.trim().slice(0, 40);
    const r = obj.rates ?? obj.data ?? obj;
    if (Array.isArray(r)) list = r;
    else if (r && typeof r === 'object') list = Object.entries(r).map(([code, rate]) => ({ code, rate }));
  }

  if (!list) return fail('JSON 结构无法识别：需要 { "rates": { "USD": 1, ... } } 或 [{ "code": "USD", "rate": 1 }]。');

  const rates = {};
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const code = String(item.code ?? item.id ?? item.currency ?? '').toUpperCase();
    const rate = Number(item.rate ?? item.value ?? item.price);
    if (/^[A-Z]{2,6}$/.test(code) && Number.isFinite(rate)) rates[code] = rate;
  }

  if (!date) date = sniffDate(text, filename);
  return finalize(rates, { date, label, source: 'JSON' });
}

/** 校验 + 归一化到 USD 锚 */
function finalize(raw, { date, label, source }) {
  const codes = Object.keys(raw);
  if (codes.length < 2) return fail('只识别到少于 2 种货币，快照没有意义。');
  if (codes.length > 300) return fail('识别到超过 300 种货币，请确认没有把其他表格当成汇率文件。');
  if (!Object.prototype.hasOwnProperty.call(raw, 'USD')) {
    return fail('缺少 USD 行。CSV 必须以 USD 为锚（例如 USD,1），否则无法交叉推导。');
  }

  const anchor = raw.USD;
  if (!Number.isFinite(anchor) || anchor <= 0) return fail('USD 的汇率必须是大于 0 的数字。');

  const rates = {};
  for (const [code, v] of Object.entries(raw)) {
    if (!Number.isFinite(v) || v <= 0) return fail(`${code} 的汇率「${v}」无效：必须是大于 0 的数字。`);
    const normalized = v / anchor;
    if (!Number.isFinite(normalized) || normalized <= 0) return fail(`${code} 归一化后溢出，请检查数值量级。`);
    rates[code] = normalized;
  }

  return {
    ok: true,
    rates,
    date: DATE_RE.test(date) ? date : '',
    label,
    source,
    count: Object.keys(rates).length,
  };
}

/**
 * 解析文本快照。CSV 与 JSON 自动识别。
 * @returns {{ok:true,rates:object,date:string,label:string,count:number}|{ok:false,error:string}}
 */
export function parseSnapshot(text, filename = '') {
  const body = String(text ?? '').replace(/^\uFEFF/, '').trim();
  if (!body) return fail('文件是空的。');
  if (body.length > 256 * 1024) return fail('文件过大（上限 256 KB）。');
  return body.startsWith('{') || body.startsWith('[') ? parseJson(body, filename) : parseCsv(body, filename);
}

/* ---------------- 应用 / 恢复 ---------------- */

function replaceRates(next) {
  for (const code of Object.keys(RATES)) delete RATES[code];
  Object.assign(RATES, next);
}

function persist(parsed) {
  store.set(KEY, {
    v: 1,
    date: parsed.date,
    label: parsed.label,
    rates: parsed.rates,
  });
}

/** 应用已解析的快照并持久化（只写本机 localStorage） */
export function applySnapshot(parsed) {
  if (!parsed?.ok) return parsed || fail('快照无效。');
  replaceRates(parsed.rates);
  Object.assign(SNAPSHOT, BUILTIN_SNAPSHOT, {
    date: parsed.date || '未标注',
    label: parsed.label || '自制快照',
    custom: true,
    note:
      '这是你自己导入的离线快照，仅保存在本机浏览器中，不会上传到任何服务器。' +
      '请自行确认数据时效与准确性；应用只保证交叉推导过程可复算。',
  });
  persist(parsed);
  const saved = saveSnapshot({ date: parsed.date, label: parsed.label, rates: parsed.rates });
  return { ok: true, count: parsed.count, date: parsed.date || '未标注', snapshotId: saved.ok ? saved.id : '' };
}

/** 恢复内置快照 */
export function resetSnapshot() {
  replaceRates(BUILTIN_RATES);
  for (const key of Object.keys(SNAPSHOT)) delete SNAPSHOT[key];
  Object.assign(SNAPSHOT, BUILTIN_SNAPSHOT);
  store.remove(KEY);
  return snapshotInfo();
}

/** 启动时恢复用户上次导入的快照（容错：数据损坏则忽略） */
export function restoreSnapshot() {
  const saved = store.get(KEY, null);
  if (!saved || typeof saved !== 'object' || !saved.rates || typeof saved.rates !== 'object') return false;

  const parsed = finalize(
    Object.fromEntries(
      Object.entries(saved.rates)
        .map(([code, rate]) => [String(code).toUpperCase(), Number(rate)])
        .filter(([code, rate]) => /^[A-Z]{2,6}$/.test(code) && Number.isFinite(rate) && rate > 0),
    ),
    { date: typeof saved.date === 'string' ? saved.date : '', label: '自制快照', source: 'storage' },
  );
  if (!parsed.ok) return false;

  replaceRates(parsed.rates);
  Object.assign(SNAPSHOT, BUILTIN_SNAPSHOT, {
    date: parsed.date || '未标注',
    label: '自制快照（已恢复）',
    custom: true,
    note:
      '已从本机存储恢复你上次导入的离线快照。数据没有离开这台设备，汇率的时效与准确性由你自行确认。',
  });
  return true;
}

restoreSnapshot();
