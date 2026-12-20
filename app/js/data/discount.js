/* ============================================================
 * data/discount.js — 折扣 / 满减的纯函数模型
 * ------------------------------------------------------------
 * 中文折扣约定：
 *   7 折      = 支付原价的 70%（优惠 30%）
 *   最高减 80 = 优惠金额封顶 80 元
 *
 * 成交价 = 原价 − min(原价 × (1 − 折扣), 最高减)
 * 临界价 = 最高减 ÷ (1 − 折扣)
 * ============================================================ */

const clamp01 = (n) => Math.min(1, Math.max(0, n));

/** 把「7」「7.5」这样的折数转成支付比例 0.7 / 0.75 */
export function zheToRate(zhe) {
  const n = Number(zhe);
  if (!Number.isFinite(n)) return NaN;
  return clamp01(n / 10);
}

/** 把支付比例还原成中文折数：0.7 → 7折 */
export function formatZhe(rate) {
  if (!Number.isFinite(rate)) return '—';
  const z = Number((rate * 10).toFixed(2));
  return `${z}折`;
}

/**
 * 单笔折扣计算。
 * @param {{price:number, rate:number, cap?:number}} input
 *        rate 是支付比例（7 折 = 0.7），cap 是最高优惠金额，0 表示不封顶。
 * @returns {{
 *   price:number, rate:number, cap:number,
 *   nominal:number, discount:number, payable:number,
 *   effectiveRate:number, effectiveZhe:number,
 *   savingPct:number, threshold:number,
 *   capped:boolean, gap:number, overflow:number
 * }}
 */
export function calcDiscount({ price = 0, rate = 1, cap = 0 } = {}) {
  const p = Math.max(0, Number(price) || 0);
  const r = clamp01(Number(rate));
  const c = Math.max(0, Number(cap) || 0);

  const nominal = p * (1 - r);
  const discount = c > 0 ? Math.min(nominal, c) : nominal;
  const payable = Math.max(0, p - discount);
  const effectiveRate = p > 0 ? payable / p : 0;
  const threshold = c > 0 && r < 1 ? c / (1 - r) : Infinity;
  const capped = c > 0 && nominal >= c - 1e-9;
  const gap = Number.isFinite(threshold) ? Math.max(0, threshold - p) : 0;
  const overflow = Number.isFinite(threshold) ? Math.max(0, p - threshold) : 0;

  return {
    price: p,
    rate: r,
    cap: c,
    nominal,
    discount,
    payable,
    effectiveRate,
    effectiveZhe: effectiveRate * 10,
    savingPct: p > 0 ? (discount / p) * 100 : 0,
    threshold,
    capped,
    gap,
    overflow,
  };
}

/**
 * 一条「折扣 + 封顶」规则的最佳下单点。
 * 在临界价上，优惠刚好拿满，同时仍保持名义折扣率。
 * @returns {{valid:boolean, threshold:number, payable:number, saving:number}}
 */
export function bestOrder({ rate = 1, cap = 0 } = {}) {
  const r = clamp01(Number(rate));
  const c = Math.max(0, Number(cap) || 0);
  if (!(c > 0) || r >= 1) {
    return { valid: false, threshold: Infinity, payable: Infinity, saving: 0 };
  }
  const threshold = c / (1 - r);
  return { valid: true, threshold, payable: threshold * r, saving: c };
}

/**
 * 已知实付金额，反推商品原价。
 *
 * 成交价函数 f(p) = p − min(p × (1 − r), c) 在 p ≥ 0 上严格单调递增，
 * 所以给定实付金额，原价唯一：
 *   - 实付 ≤ 临界成交价 c × r / (1 − r)：优惠未封顶，原价 = 实付 ÷ r
 *   - 实付 ≥ 临界成交价：优惠已封顶，原价 = 实付 + c
 * 两段在临界点重合，因此反推没有歧义。
 *
 * @param {{payable:number, rate:number, cap?:number}} input
 * @returns {{
 *   payable:number, rate:number, cap:number, price:number,
 *   threshold:number, boundary:number, nominal:number, discount:number,
 *   effectiveRate:number, capped:boolean, valid:boolean
 * }}
 */
export function reverseDiscount({ payable = 0, rate = 1, cap = 0 } = {}) {
  const p = Math.max(0, Number(payable) || 0);
  const r = clamp01(Number(rate));
  const c = Math.max(0, Number(cap) || 0);

  const threshold = c > 0 && r < 1 ? c / (1 - r) : Infinity;
  const boundary = Number.isFinite(threshold) ? threshold * r : Infinity;

  let price;
  let capped = false;

  if (r <= 0) {
    // 0 折时实付恒为 0，任何原价都成立，无法反推唯一原价
    price = p === 0 ? 0 : NaN;
  } else if (r >= 1) {
    // 10 折没有优惠，原价等于实付
    price = p;
  } else if (c > 0 && Number.isFinite(boundary) && p >= boundary - 1e-9) {
    price = p + c;
    capped = true;
  } else {
    price = p / r;
  }

  const valid = Number.isFinite(price);
  const discount = valid ? Math.max(0, price - p) : 0;

  return {
    payable: p,
    rate: r,
    cap: c,
    price,
    threshold,
    boundary,
    nominal: valid ? price * (1 - r) : 0,
    discount,
    effectiveRate: valid && price > 0 ? p / price : 0,
    capped,
    valid,
  };
}

/**
 * 在同一个原价下比较多条规则。
 * @param {number} price
 * @param {Array<{id:string,name?:string,rate:number,cap?:number}>} rules
 */
export function compareDiscounts(price, rules = []) {
  const rows = rules.map((rule) => ({
    ...rule,
    result: calcDiscount({ price, rate: rule.rate, cap: rule.cap }),
  }));
  const min = rows.length ? Math.min(...rows.map((r) => r.result.payable)) : 0;
  return rows.map((r) => ({ ...r, best: rows.length > 0 && Math.abs(r.result.payable - min) < 1e-9 }));
}

/**
 * 从多行文本里解析折扣规则，支持三种常见写法：
 *   6折 减20
 *   6 20
 *   | 6折，最多减20 | 减40% | 20元 | ... |   （直接粘贴表格行）
 * 表头、分隔行和空行会被跳过。
 * @param {string} text
 * @param {number} limit
 * @returns {Array<{name:string, zhe:number, cap:number}>}
 */
export function parseRuleLines(text, limit = 10) {
  const out = [];
  const lines = String(text ?? '').split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[\s|:—–-]+$/.test(line)) continue;

    const hasZhe = /\d+(?:\.\d+)?\s*折/.test(line);
    if (!hasZhe && /折扣规则|优惠比例|最多减|最低原价|实付|规则|折扣|封顶/.test(line)) continue;

    const zheMatch = /(\d+(?:\.\d+)?)\s*折/.exec(line);
    const capMatch = /(?:最多减|最高减|封顶|减)\s*(\d+(?:\.\d+)?)/.exec(line);

    let zhe = zheMatch ? Number(zheMatch[1]) : NaN;
    let cap = capMatch ? Number(capMatch[1]) : NaN;

    const nums = (line.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!Number.isFinite(zhe) && nums.length) zhe = nums[0];
    if (!Number.isFinite(cap)) {
      const rest = nums.filter((n) => n !== zhe);
      if (rest.length) cap = rest[0];
    }

    if (!Number.isFinite(zhe) || zhe < 0 || zhe > 10) continue;
    if (!Number.isFinite(cap) || cap < 0) cap = 0;

    const cells = line.split('|').map((s) => s.trim()).filter(Boolean);
    const first = cells[0] || line;
    const cleaned = first
      .replace(/\d+(?:\.\d+)?\s*折?/g, '')
      .replace(/最多减|最高减|封顶|减|元/g, '')
      .replace(/[，,、]/g, ' ')
      .trim()
      .slice(0, 16);
    const name = /[\u4e00-\u9fa5A-Za-z]/.test(cleaned) ? cleaned : `${zhe}折减${cap}`;

    out.push({ name, zhe, cap });
    if (out.length >= limit) break;
  }

  return out;
}
