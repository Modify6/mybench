/* ============================================================
 * data/fees.js — 手续费 / 点差的正向与反向计算
 * ------------------------------------------------------------
 * 所有金额都在「源货币」一侧扣固定费，再乘以交叉汇率，
 * 最后按百分比扣除点差。反向计算是同一公式的代数解：
 *
 *   net = (amount − fixed) × cross × (1 − pct)
 *   amount = net ÷ (cross × (1 − pct)) + fixed
 *
 * 保持纯函数，便于自检与实际界面共用同一套公式。
 * ============================================================ */

const pctOf = (v) => Math.min(100, Math.max(0, Number(v) || 0));
const positive = (v) => Math.max(0, Number(v) || 0);

/**
 * 正算：已知汇出金额，求名义到账、实际到账、有效汇率与汇兑成本。
 * @param {{amount:number,cross:number,pct?:number,fixed?:number}} input
 */
export function feeForward({ amount, cross, pct = 0, fixed = 0 }) {
  const a = positive(amount);
  const x = Number(cross) || 0;
  const p = pctOf(pct);
  const f = positive(fixed);

  const gross = a * x;
  const net = Math.max(0, a - f) * x * (1 - p / 100);
  return {
    gross,
    net,
    effRate: a > 0 ? net / a : 0,
    cost: gross > 0 ? (1 - net / gross) * 100 : 0,
  };
}

/**
 * 反算：已知希望到账的净额，求需要汇出的金额。
 * 当手续费率为 100% 或汇率无效时返回 Infinity，交由界面显示为「—」。
 * @param {{net:number,cross:number,pct?:number,fixed?:number}} input
 */
export function feeReverse({ net, cross, pct = 0, fixed = 0 }) {
  const n = positive(net);
  const x = Number(cross) || 0;
  const p = pctOf(pct);
  const f = positive(fixed);
  const keep = 1 - p / 100;

  if (!(x > 0) || keep <= 0) {
    return { required: Infinity, gross: Infinity, effRate: 0, cost: 100 };
  }

  const required = n / (x * keep) + f;
  const gross = required * x;
  return {
    required,
    gross,
    effRate: required > 0 ? n / required : 0,
    cost: gross > 0 ? (1 - n / gross) * 100 : 0,
  };
}
