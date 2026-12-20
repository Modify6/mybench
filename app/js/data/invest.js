/* ============================================================
 * data/invest.js — 投资账本、定投与再平衡（纯函数）
 * ------------------------------------------------------------
 * 不依赖 DOM，也不联网。交易、价格与目标仓位都由用户手动维护，
 * 视图层只负责读取、保存和展示。
 * ============================================================ */

export const INVEST_VERSION = 1;

export const MARKETS = [
  { id: 'fund', label: '基金' },
  { id: 'stock', label: '股票' },
];

export const TX_TYPES = [
  { id: 'buy', label: '买入' },
  { id: 'sell', label: '卖出' },
  { id: 'dividend', label: '分红' },
];

export const TYPE_LABELS = { buy: '买入', sell: '卖出', dividend: '分红' };
export const MARKET_LABELS = { fund: '基金', stock: '股票' };

const TYPE_ALIASES = {
  buy: 'buy', 买入: 'buy', 买: 'buy', 申购: 'buy',
  sell: 'sell', 卖出: 'sell', 卖: 'sell', 赎回: 'sell',
  dividend: 'dividend', 分红: 'dividend', 红利: 'dividend', 股息: 'dividend',
};

const MARKET_ALIASES = {
  fund: 'fund', 基金: 'fund', 场外基金: 'fund',
  stock: 'stock', 股票: 'stock', a股: 'stock', 场内: 'stock',
};

const HEADER_ALIASES = {
  date: ['date', '日期', '交易日期', '时间'],
  type: ['type', '类型', '交易类型'],
  market: ['market', '市场', '品种'],
  code: ['code', '代码', '基金代码', '股票代码'],
  name: ['name', '名称', '基金名称', '股票名称'],
  shares: ['shares', '份额', '数量', '股数'],
  price: ['price', '价格', '净值', '成交价', '成交净值'],
  fee: ['fee', '费用', '手续费'],
  amount: ['amount', '金额', '分红金额', '现金'],
  note: ['note', '备注', '说明'],
};

const EPS = 1e-9;
const round = (n, d = 6) => Math.round((Number(n) + Number.EPSILON) * 10 ** d) / 10 ** d;

export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISODate(value) {
  const s = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function dateSerial(value) {
  const [y, m, d] = String(value).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

function numberOr(value, fallback = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const text = String(value ?? '').trim().replace(/,/g, '').replace(/%$/, '');
  if (!text) return fallback;
  const n = Number(text);
  return Number.isFinite(n) ? n : fallback;
}

function clampNumber(value, min, max, fallback) {
  const n = numberOr(value, fallback);
  return Math.min(max, Math.max(min, n));
}

let idSeq = 0;

/** 生成一个本机唯一交易 id；只用于本地账本。 */
export function newTransactionId() {
  idSeq += 1;
  return `tx-${Date.now().toString(36)}-${idSeq.toString(36)}`;
}

export function createEmptyLedger() {
  return { version: INVEST_VERSION, transactions: [], prices: {}, targets: {} };
}

function normalizeCode(value) {
  return String(value ?? '').trim().toUpperCase();
}

function normalizeTransaction(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const date = String(raw.date ?? '').trim();
  if (!isValidISODate(date)) return null;

  const type = TYPE_ALIASES[String(raw.type ?? '').trim().toLowerCase()] || TYPE_ALIASES[String(raw.type ?? '').trim()];
  const market = MARKET_ALIASES[String(raw.market ?? '').trim().toLowerCase()] || MARKET_ALIASES[String(raw.market ?? '').trim()] || 'stock';
  const code = normalizeCode(raw.code);
  if (!type || !code) return null;

  const name = String(raw.name ?? '').trim() || code;
  const shares = type === 'dividend' ? 0 : Math.max(0, numberOr(raw.shares));
  const price = type === 'dividend' ? 0 : Math.max(0, numberOr(raw.price));
  const fee = type === 'dividend' ? 0 : Math.max(0, numberOr(raw.fee));
  const amount = type === 'dividend' ? Math.max(0, numberOr(raw.amount)) : 0;
  if (type !== 'dividend' && (shares <= 0 || price <= 0)) return null;
  if (type === 'dividend' && amount <= 0) return null;

  return {
    id: String(raw.id || `imp-${index}-${date}-${type}-${code}`),
    date,
    type,
    market,
    code,
    name,
    shares: round(shares),
    price: round(price),
    fee: round(fee),
    amount: round(amount),
    note: String(raw.note ?? '').trim(),
  };
}

/** 把外部存储或导入的数据整理成稳定结构。 */
export function normalizeLedger(raw) {
  const source = Array.isArray(raw) ? { transactions: raw } : raw && typeof raw === 'object' ? raw : {};
  const rows = Array.isArray(source.transactions) ? source.transactions : [];
  const seen = new Set();
  const transactions = [];

  rows.forEach((row, index) => {
    const tx = normalizeTransaction(row, index);
    if (!tx) return;
    let id = tx.id;
    let n = 1;
    while (seen.has(id)) {
      id = `${tx.id}-${n}`;
      n += 1;
    }
    seen.add(id);
    transactions.push({ ...tx, id });
  });

  const prices = {};
  if (source.prices && typeof source.prices === 'object') {
    for (const [code, info] of Object.entries(source.prices)) {
      const key = normalizeCode(code);
      const price = Math.max(0, numberOr(info?.price));
      if (!key || price <= 0) continue;
      prices[key] = {
        price: round(price),
        date: isValidISODate(info?.date) ? String(info.date) : '',
      };
    }
  }

  const targets = {};
  if (source.targets && typeof source.targets === 'object') {
    for (const [code, value] of Object.entries(source.targets)) {
      const key = normalizeCode(code);
      const pct = clampNumber(value, 0, 100, 0);
      if (!key) continue;
      targets[key] = round(pct, 2);
    }
  }

  return { version: INVEST_VERSION, transactions, prices, targets };
}

export function currentShares(ledger, code) {
  const key = normalizeCode(code);
  let shares = 0;
  for (const tx of normalizeLedger(ledger).transactions) {
    if (tx.code !== key) continue;
    if (tx.type === 'buy') shares += tx.shares;
    else if (tx.type === 'sell') shares -= tx.shares;
  }
  return Math.max(0, round(shares));
}

export function validateTransaction(ledger, tx) {
  const next = normalizeTransaction(tx, 0);
  if (!next) return { ok: false, error: '请填写完整的日期、类型、代码、份额与价格' };
  if (next.type === 'sell') {
    const held = currentShares(ledger, next.code);
    if (next.shares > held + EPS) {
      return { ok: false, error: `卖出份额超过当前持仓：${held}` };
    }
  }
  return { ok: true, transaction: next };
}

/** 追加一笔交易；返回新账本，不修改入参。 */
export function addTransaction(ledger, input) {
  const base = normalizeLedger(ledger);
  const checked = validateTransaction(base, input);
  if (!checked.ok) return checked;
  const id = input && typeof input.id === 'string' && input.id ? input.id : newTransactionId();
  const tx = { ...checked.transaction, id };
  return { ok: true, ledger: { ...base, transactions: [...base.transactions, tx] }, transaction: tx };
}

export function removeTransaction(ledger, id) {
  const base = normalizeLedger(ledger);
  return {
    ...base,
    transactions: base.transactions.filter((tx) => tx.id !== id),
  };
}

export function setPrice(ledger, code, price, date = todayISO()) {
  const base = normalizeLedger(ledger);
  const key = normalizeCode(code);
  const value = Math.max(0, numberOr(price));
  if (!key || value <= 0) return base;
  return {
    ...base,
    prices: {
      ...base.prices,
      [key]: { price: round(value), date: isValidISODate(date) ? date : todayISO() },
    },
  };
}

/* ---------------- 持仓与盈亏 ---------------- */

function walkPositions(ledger) {
  const base = normalizeLedger(ledger);
  const rows = base.transactions
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => (a.tx.date === b.tx.date ? a.index - b.index : a.tx.date < b.tx.date ? -1 : 1));
  const map = new Map();

  for (const { tx } of rows) {
    let p = map.get(tx.code);
    if (!p) {
      p = {
        code: tx.code,
        name: tx.name,
        market: tx.market,
        shares: 0,
        cost: 0,
        realized: 0,
        dividends: 0,
        lastPrice: 0,
      };
      map.set(tx.code, p);
    }
    if (tx.name) p.name = tx.name;
    p.market = tx.market;

    if (tx.type === 'buy') {
      p.shares += tx.shares;
      p.cost += tx.shares * tx.price + tx.fee;
      p.lastPrice = tx.price;
    } else if (tx.type === 'sell') {
      const sold = Math.min(tx.shares, p.shares);
      if (sold > EPS) {
        const avg = p.cost / p.shares;
        const costOut = avg * sold;
        p.realized += sold * tx.price - tx.fee - costOut;
        p.shares -= sold;
        p.cost -= costOut;
        if (p.shares <= EPS) {
          p.shares = 0;
          p.cost = 0;
        }
      }
      p.lastPrice = tx.price;
    } else if (tx.type === 'dividend') {
      p.dividends += tx.amount;
    }
  }

  return { base, all: [...map.values()] };
}

function cashflowsFor(ledger, finalValue = 0, today = todayISO()) {
  const base = normalizeLedger(ledger);
  const flows = base.transactions.map((tx) => {
    let amount = 0;
    if (tx.type === 'buy') amount = -(tx.shares * tx.price + tx.fee);
    else if (tx.type === 'sell') amount = tx.shares * tx.price - tx.fee;
    else amount = tx.amount;
    return { date: tx.date, amount };
  });
  if (finalValue > 0) flows.push({ date: today, amount: finalValue });
  return flows;
}

/**
 * XIRR，返回百分数（例如 12.34 表示 12.34%）。
 * 没有正负现金流或求不出根时返回 null。
 */
export function xirrPercent(cashflows) {
  const flows = (Array.isArray(cashflows) ? cashflows : [])
    .filter((f) => f && isValidISODate(f.date) && Number.isFinite(Number(f.amount)) && Math.abs(Number(f.amount)) > EPS)
    .map((f) => ({ date: f.date, amount: Number(f.amount) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (flows.length < 2) return null;
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;

  const t0 = dateSerial(flows[0].date);
  const npv = (rate) =>
    flows.reduce((sum, f) => sum + f.amount / Math.pow(1 + rate, (dateSerial(f.date) - t0) / 365.25), 0);

  let lo = -0.9999;
  let hi = 1000;
  let flo = npv(lo);
  let fhi = npv(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;

  for (let i = 0; i < 240; i += 1) {
    const mid = (lo + hi) / 2;
    const fmid = npv(mid);
    if (!Number.isFinite(fmid)) return null;
    if (Math.abs(fmid) < 1e-8) return mid * 100;
    if (flo * fmid <= 0) {
      hi = mid;
      fhi = fmid;
    } else {
      lo = mid;
      flo = fmid;
    }
  }
  void fhi;
  return ((lo + hi) / 2) * 100;
}

/**
 * 汇总持仓、成本、已实现 / 未实现盈亏与 XIRR。
 * @param {object} ledger
 * @param {string} [today]
 */
export function portfolioSummary(ledger, today = todayISO()) {
  const { base, all } = walkPositions(ledger);
  const open = all.filter((p) => p.shares > EPS);
  const totalMarketValue = open.reduce((sum, p) => sum + p.shares * priceOf(base, p), 0);
  const totalCost = open.reduce((sum, p) => sum + p.cost, 0);
  const totalRealized = all.reduce((sum, p) => sum + p.realized, 0);
  const totalDividends = all.reduce((sum, p) => sum + p.dividends, 0);
  const unrealized = totalMarketValue - totalCost;
  const totalPnl = totalRealized + totalDividends + unrealized;

  const positions = open
    .map((p) => {
      const price = priceOf(base, p);
      const marketValue = p.shares * price;
      const avgCost = p.cost / p.shares;
      const pnl = marketValue - p.cost;
      return {
        code: p.code,
        name: p.name,
        market: p.market,
        shares: p.shares,
        cost: p.cost,
        avgCost,
        price,
        priceDate: base.prices[p.code]?.date || '',
        marketValue,
        unrealized: pnl,
        unrealizedPct: p.cost > EPS ? (pnl / p.cost) * 100 : 0,
        realized: p.realized,
        dividends: p.dividends,
        totalPnl: p.realized + p.dividends + pnl,
        weight: totalMarketValue > EPS ? (marketValue / totalMarketValue) * 100 : 0,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);

  const xirr = xirrPercent(cashflowsFor(base, totalMarketValue, today));

  return {
    positions,
    totalMarketValue,
    totalCost,
    unrealized,
    unrealizedPct: totalCost > EPS ? (unrealized / totalCost) * 100 : 0,
    realized: totalRealized,
    dividends: totalDividends,
    totalPnl,
    totalPnlPct: totalCost > EPS ? (totalPnl / totalCost) * 100 : 0,
    xirr,
    txCount: base.transactions.length,
  };
}

function priceOf(ledger, position) {
  const manual = ledger.prices?.[position.code];
  if (manual && manual.price > 0) return manual.price;
  if (position.lastPrice > 0) return position.lastPrice;
  return position.shares > EPS ? position.cost / position.shares : 0;
}

/* ---------------- 定投 ---------------- */

const DCA_DEFAULTS = {
  monthly: 1000,
  years: 10,
  annualRate: 8,
  feeRate: 0,
  initial: 0,
};

/**
 * 月末定投复利。每期投入先扣申购费率，再按年化收益折算的月利率增长。
 * 返回百分数口径的输入，金额为元。
 */
export function dcaProjection(options = {}) {
  const monthly = Math.max(0, numberOr(options.monthly, DCA_DEFAULTS.monthly));
  const years = clampNumber(options.years, 1 / 12, 50, DCA_DEFAULTS.years);
  const annualRate = clampNumber(options.annualRate, -99, 1000, DCA_DEFAULTS.annualRate);
  const feeRate = clampNumber(options.feeRate, 0, 10, DCA_DEFAULTS.feeRate);
  const initial = Math.max(0, numberOr(options.initial, DCA_DEFAULTS.initial));
  const months = Math.max(1, Math.round(years * 12));
  const monthlyRate = annualRate / 100 / 12;
  const netMonthly = monthly * (1 - feeRate / 100);

  let balance = initial;
  let contributed = initial;
  let paidFees = 0;
  const rows = [];

  for (let m = 1; m <= months; m += 1) {
    paidFees += monthly - netMonthly;
    balance = balance * (1 + monthlyRate) + netMonthly;
    contributed += monthly;
    if (m % 12 === 0 || m === months) {
      rows.push({
        month: m,
        year: m / 12,
        contributed: round(contributed, 2),
        balance: round(balance, 2),
        gain: round(balance - contributed, 2),
      });
    }
  }

  return {
    months,
    years: monthToYears(months),
    contributed: round(contributed, 2),
    balance: round(balance, 2),
    gain: round(balance - contributed, 2),
    multiple: contributed > EPS ? balance / contributed : 0,
    paidFees: round(paidFees, 2),
    rows,
  };
}

function monthToYears(months) {
  return round(months / 12, 2);
}

/* ---------------- 再平衡 ---------------- */

/**
 * 按目标权重生成调仓建议。目标合计小于 100% 时，剩余部分视为现金；
 * 超过 100% 时返回 valid:false，不生成交易建议。
 */
export function rebalancePlan(positions, targets = {}, threshold = 5) {
  const list = Array.isArray(positions) ? positions : [];
  const total = list.reduce((sum, p) => sum + Math.max(0, numberOr(p.marketValue)), 0);
  const limit = Math.max(0, numberOr(threshold, 5));
  const targetTotal = list.reduce((sum, p) => sum + clampNumber(targets?.[p.code], 0, 100, 0), 0);

  const rows = list.map((p) => {
    const value = Math.max(0, numberOr(p.marketValue));
    const currentPct = total > EPS ? (value / total) * 100 : 0;
    const targetPct = clampNumber(targets?.[p.code], 0, 100, 0);
    const targetValue = total * (targetPct / 100);
    const delta = targetValue - value;
    const drift = currentPct - targetPct;
    const action = Math.abs(drift) < limit || Math.abs(delta) < 0.01 ? 'hold' : delta > 0 ? 'buy' : 'sell';
    return {
      code: p.code,
      name: p.name,
      market: p.market,
      value,
      currentPct,
      targetPct,
      targetValue,
      delta,
      drift,
      action,
      amount: Math.abs(delta),
    };
  });

  const buyTotal = rows.filter((r) => r.action === 'buy').reduce((sum, r) => sum + r.amount, 0);
  const sellTotal = rows.filter((r) => r.action === 'sell').reduce((sum, r) => sum + r.amount, 0);

  return {
    total,
    targetTotal,
    threshold: limit,
    valid: targetTotal <= 100.0001,
    rows,
    buyTotal,
    sellTotal,
    turnover: buyTotal + sellTotal,
  };
}

/* ---------------- CSV ---------------- */

const CSV_HEADERS = ['date', 'type', 'market', 'code', 'name', 'shares', 'price', 'fee', 'amount', 'note'];

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 导出交易明细 CSV；表头使用稳定的英文字段，便于再次导入。 */
export function transactionsToCsv(transactions) {
  const rows = normalizeLedger({ transactions }).transactions.map((tx) =>
    [tx.date, tx.type, tx.market, tx.code, tx.name, tx.shares, tx.price, tx.fee, tx.amount, tx.note].map(csvCell).join(','),
  );
  return [CSV_HEADERS.join(','), ...rows].join('\n');
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') {
      cell += c;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function headerKey(cell) {
  const text = String(cell || '').trim().toLowerCase();
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(text)) return key;
  }
  return '';
}

/** 解析交易 CSV；返回纯交易数组，失败时给出可读原因。 */
export function parseLedgerCsv(text) {
  const rows = parseCsvRows(text);
  const lines = rows
    .map((cells, index) => ({ cells, line: index + 1 }))
    .filter(({ cells }) => cells.some((c) => String(c).trim() !== '') && !String(cells[0]).trim().startsWith('#'));

  if (lines.length < 2) return { ok: false, error: 'CSV 至少需要表头和一行交易' };

  const header = lines[0].cells.map(headerKey);
  if (!header.includes('date') || !header.includes('type') || !header.includes('code')) {
    return { ok: false, error: '表头缺少 date / type / code（也接受日期 / 类型 / 代码）' };
  }

  const idx = Object.fromEntries(header.map((key, i) => [key, i]).filter(([key]) => key));
  const transactions = [];
  const errors = [];

  for (const { cells, line } of lines.slice(1)) {
    const pick = (key) => (idx[key] == null ? '' : cells[idx[key]] ?? '');
    const rawType = String(pick('type')).trim();
    const rawMarket = String(pick('market')).trim();
    const tx = normalizeTransaction(
      {
        date: pick('date'),
        type: rawType,
        market: rawMarket || 'stock',
        code: pick('code'),
        name: pick('name'),
        shares: pick('shares'),
        price: pick('price'),
        fee: pick('fee'),
        amount: pick('amount'),
        note: pick('note'),
        id: `csv-${line}-${normalizeCode(pick('code'))}`,
      },
      line,
    );
    if (!tx) {
      errors.push(`第 ${line} 行：日期、类型、代码、份额或价格不完整`);
      continue;
    }
    transactions.push(tx);
    if (errors.length >= 5) break;
  }

  if (errors.length) return { ok: false, error: errors.join('；') };
  if (!transactions.length) return { ok: false, error: 'CSV 里没有可导入的交易' };
  return { ok: true, transactions };
}

function signature(tx) {
  return [tx.date, tx.type, tx.market, tx.code, tx.shares, tx.price, tx.fee, tx.amount].join('|');
}

/** 合并导入交易，按字段签名去重；保留原有价格与目标仓位。 */
export function mergeTransactions(ledger, incoming) {
  const base = normalizeLedger(ledger);
  const seen = new Set(base.transactions.map(signature));
  const additions = normalizeLedger({ transactions: incoming }).transactions.filter((tx) => {
    const key = signature(tx);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...base, transactions: [...base.transactions, ...additions] };
}

/** 校验整个账本是否出现超卖；导入、删除后调用。 */
export function validateLedger(ledger) {
  const base = normalizeLedger(ledger);
  const rows = base.transactions
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => (a.tx.date === b.tx.date ? a.index - b.index : a.tx.date < b.tx.date ? -1 : 1));
  const held = new Map();
  for (const { tx } of rows) {
    const shares = held.get(tx.code) || 0;
    if (tx.type === 'buy') held.set(tx.code, shares + tx.shares);
    else if (tx.type === 'sell') {
      if (tx.shares > shares + EPS) {
        return { ok: false, error: `${tx.date} 卖出 ${tx.code} 的份额超过当时持仓（${shares}）` };
      }
      held.set(tx.code, shares - tx.shares);
    }
  }
  return { ok: true };
}
