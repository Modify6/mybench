/* ============================================================
 * data/loan.js — 贷款 / 月供 / 利息 纯计算
 * ------------------------------------------------------------
 * 所有函数只做数学，不碰 DOM，方便在自检里直接跑。
 * 金额单位统一为「元」，利率为「年化百分比」，期限内部折算成「月」。
 * ============================================================ */

export const LOAN_METHODS = [
  { id: 'equalPayment', name: '等额本息', note: '每月还款相同，前期利息多' },
  { id: 'equalPrincipal', name: '等额本金', note: '每月本金相同，月供递减' },
];

export function isLoanMethod(id) {
  return LOAN_METHODS.some((m) => m.id === id);
}

/** 年化百分比 → 月利率（小数） */
export function monthlyRate(annualPercent) {
  const r = Number(annualPercent);
  return Number.isFinite(r) && r > 0 ? r / 100 / 12 : 0;
}

/** 年 → 月，最少 1 期 */
export function toMonths(years) {
  const y = Number(years);
  if (!Number.isFinite(y) || y <= 0) return 1;
  return Math.max(1, Math.round(y * 12));
}

/** 有效数字保护，避免 NaN 流进结果 */
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const positive = (v) => Math.max(0, num(v));

/** 等额本息：每月还款额固定 */
export function equalPaymentSchedule({ principal, annualRate, months }) {
  const P = positive(principal);
  const n = Math.max(1, Math.round(num(months, 1)));
  const i = monthlyRate(annualRate);

  let monthly = 0;
  if (P > 0) {
    if (i === 0) monthly = P / n;
    else {
      const f = Math.pow(1 + i, n);
      monthly = (P * i * f) / (f - 1);
    }
  }

  const schedule = [];
  let balance = P;
  let totalInterest = 0;

  for (let k = 1; k <= n; k += 1) {
    const interest = balance * i;
    let principalPart = monthly - interest;
    let payment = monthly;

    /* 最后一期把浮点尾差一次性还清 */
    if (k === n) {
      principalPart = balance;
      payment = balance + interest;
    }

    balance = Math.max(0, balance - principalPart);
    totalInterest += interest;
    schedule.push({ period: k, payment, principal: principalPart, interest, balance });
  }

  return {
    method: 'equalPayment',
    principal: P,
    months: n,
    rate: i,
    monthlyPayment: monthly,
    firstPayment: schedule[0]?.payment ?? 0,
    lastPayment: schedule[n - 1]?.payment ?? 0,
    totalPayment: P + totalInterest,
    totalInterest,
    schedule,
  };
}

/** 等额本金：每月本金固定，利息随剩余本金递减 */
export function equalPrincipalSchedule({ principal, annualRate, months }) {
  const P = positive(principal);
  const n = Math.max(1, Math.round(num(months, 1)));
  const i = monthlyRate(annualRate);
  const perPrincipal = P / n;

  const schedule = [];
  let balance = P;
  let totalInterest = 0;

  for (let k = 1; k <= n; k += 1) {
    const interest = balance * i;
    const principalPart = k === n ? balance : Math.min(perPrincipal, balance);
    const payment = principalPart + interest;

    balance = Math.max(0, balance - principalPart);
    totalInterest += interest;
    schedule.push({ period: k, payment, principal: principalPart, interest, balance });
  }

  return {
    method: 'equalPrincipal',
    principal: P,
    months: n,
    rate: i,
    monthlyPayment: schedule[0]?.payment ?? 0,
    firstPayment: schedule[0]?.payment ?? 0,
    lastPayment: schedule[n - 1]?.payment ?? 0,
    totalPayment: P + totalInterest,
    totalInterest,
    schedule,
  };
}

/** 统一入口：给定金额、利率、期限、还款方式，返回完整摊还表 */
export function loanSummary({ principal, annualRate, years, months, method }) {
  const n = months != null ? Math.max(1, Math.round(num(months, 1))) : toMonths(years);
  const input = { principal, annualRate, months: n };
  return method === 'equalPrincipal' ? equalPrincipalSchedule(input) : equalPaymentSchedule(input);
}

/**
 * 反推可贷额度：已知月供 / 首月月供、利率、期限、还款方式
 * - 等额本息：P = M·(1+i)ⁿ − 1 / (i·(1+i)ⁿ)
 * - 等额本金：首月月供 M = P/n + P·i  →  P = M ÷ (1/n + i)
 */
export function reverseLoan({ payment, annualRate, years, months, method }) {
  const M = positive(payment);
  const n = months != null ? Math.max(1, Math.round(num(months, 1))) : toMonths(years);
  const i = monthlyRate(annualRate);

  let principal = 0;
  if (method === 'equalPrincipal') {
    const denom = 1 / n + i;
    principal = denom > 0 ? M / denom : 0;
  } else if (i === 0) {
    principal = M * n;
  } else {
    const f = Math.pow(1 + i, n);
    principal = (M * (f - 1)) / (i * f);
  }

  const summary = method === 'equalPrincipal'
    ? equalPrincipalSchedule({ principal, annualRate, months: n })
    : equalPaymentSchedule({ principal, annualRate, months: n });

  return { ...summary, reverse: true, monthlyGiven: M };
}

/**
 * 提前还款：先按原计划还到第 k 期，再一次性还 A，之后二选一
 * - shorten：月供基本不变，缩短剩余期限
 * - reduce ：剩余期限不变，降低月供
 * 返回原计划、提前还款后的余额、节省利息与节省期数。
 */
export function prepayLoan({
  principal,
  annualRate,
  years,
  months,
  method,
  paidPeriods = 0,
  prepayAmount = 0,
  strategy = 'shorten',
}) {
  const base = loanSummary({ principal, annualRate, years, months, method });
  const n = base.months;
  const i = base.rate;
  const paid = Math.min(Math.max(0, Math.round(num(paidPeriods, 0))), n);
  const paidRows = base.schedule.slice(0, paid);
  const interestPaid = paidRows.reduce((a, r) => a + r.interest, 0);
  const balanceBefore = paid === 0 ? base.principal : base.schedule[paid - 1].balance;
  const amount = Math.min(positive(prepayAmount), balanceBefore);
  const balanceAfter = Math.max(0, balanceBefore - amount);
  const remainingTerm = n - paid;
  const plan = strategy === 'reduce' ? 'reduce' : 'shorten';
  const closed = balanceAfter <= 0.005 || remainingTerm <= 0 || paid >= n;

  let remaining = {
    months: 0,
    monthlyPayment: 0,
    firstPayment: 0,
    lastPayment: 0,
    totalPayment: 0,
    totalInterest: 0,
    schedule: [],
  };

  if (amount === 0) {
    const tail = base.schedule.slice(paid);
    remaining = {
      months: tail.length,
      monthlyPayment:
        method === 'equalPrincipal' ? tail[0]?.payment ?? 0 : base.monthlyPayment,
      firstPayment: tail[0]?.payment ?? 0,
      lastPayment: tail[tail.length - 1]?.payment ?? 0,
      totalPayment: tail.reduce((a, r) => a + r.payment, 0),
      totalInterest: tail.reduce((a, r) => a + r.interest, 0),
      schedule: tail,
    };
    return {
      base,
      paidPeriods: paid,
      prepayAmount: 0,
      requestedAmount: 0,
      balanceBefore,
      balanceAfter: balanceBefore,
      strategy: plan,
      closed,
      remaining,
      newTotalMonths: closed ? paid : n,
      interestPaid,
      totalInterest: base.totalInterest,
      savedInterest: 0,
      savedMonths: 0,
      newMonthly: remaining.monthlyPayment,
    };
  }

  if (!closed) {
    let n2;
    if (plan === 'shorten') {
      if (method === 'equalPrincipal') {
        /* 保持原来的「每月本金」不变 */
        const per = base.principal / n;
        n2 = Math.ceil(balanceAfter / per);
      } else if (i === 0) {
        n2 = Math.ceil(balanceAfter / base.monthlyPayment);
      } else {
        /* B' = M · [1 − (1+i)^-n'] / i  →  n' = −ln(1 − B'·i/M) / ln(1+i) */
        const raw = -Math.log(1 - (balanceAfter * i) / base.monthlyPayment) / Math.log(1 + i);
        n2 = Math.ceil(raw);
      }
    } else {
      n2 = remainingTerm;
    }
    n2 = Math.max(1, Math.min(n2, remainingTerm));

    remaining = method === 'equalPrincipal'
      ? equalPrincipalSchedule({ principal: balanceAfter, annualRate, months: n2 })
      : equalPaymentSchedule({ principal: balanceAfter, annualRate, months: n2 });
    remaining.months = n2;
  }

  const totalInterest = interestPaid + remaining.totalInterest;
  const newTotalMonths = closed ? paid : paid + remaining.months;

  return {
    base,
    paidPeriods: paid,
    prepayAmount: amount,
    requestedAmount: positive(prepayAmount),
    balanceBefore,
    balanceAfter,
    strategy: plan,
    closed,
    remaining,
    newTotalMonths,
    interestPaid,
    totalInterest,
    savedInterest: Math.max(0, base.totalInterest - totalInterest),
    savedMonths: Math.max(0, n - newTotalMonths),
    newMonthly:
      method === 'equalPrincipal' ? remaining.firstPayment : remaining.monthlyPayment,
  };
}

/** 组合贷：公积金 + 商贷分别按同一期限与还款方式计算，再合并 */
export function comboLoan({
  cpfPrincipal,
  cpfRate,
  commercialPrincipal,
  commercialRate,
  years,
  months,
  method,
}) {
  const n = months != null ? Math.max(1, Math.round(num(months, 1))) : toMonths(years);
  const parts = [
    { key: 'cpf', name: '公积金', principal: positive(cpfPrincipal), annualRate: positive(cpfRate) },
    {
      key: 'commercial',
      name: '商贷',
      principal: positive(commercialPrincipal),
      annualRate: positive(commercialRate),
    },
  ]
    .filter((p) => p.principal > 0)
    .map((p) => ({
      ...p,
      summary: loanSummary({ principal: p.principal, annualRate: p.annualRate, months: n, method }),
    }));

  const principal = parts.reduce((a, p) => a + p.principal, 0);
  const totalInterest = parts.reduce((a, p) => a + p.summary.totalInterest, 0);
  const totalPayment = principal + totalInterest;
  const monthlyPayment = parts.reduce((a, p) => a + p.summary.monthlyPayment, 0);
  const firstPayment = parts.reduce((a, p) => a + p.summary.firstPayment, 0);
  const lastPayment = parts.reduce((a, p) => a + p.summary.lastPayment, 0);
  const blendedRate =
    principal > 0
      ? parts.reduce((a, p) => a + p.principal * p.annualRate, 0) / principal
      : 0;

  return {
    method: method === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment',
    months: n,
    parts,
    principal,
    monthlyPayment,
    firstPayment,
    lastPayment,
    totalInterest,
    totalPayment,
    blendedRate,
    interestRatio: totalPayment > 0 ? totalInterest / totalPayment : 0,
  };
}

/**
 * 复利 / 存款：按每年 n 次复利，折算成等效月利率逐月滚存；
 * 可选每月追加 C（期末投入）。零利率时退化为「本金 + 追加」。
 */
export function compoundDeposit({ principal, annualRate, years, freq = 12, monthly = 0 }) {
  const P = positive(principal);
  const r = positive(annualRate) / 100;
  const t = positive(years);
  const m = Math.max(1, Math.round(t * 12));
  const n = Math.max(1, Math.round(num(freq, 12)));
  const C = positive(monthly);
  const im = r > 0 ? Math.pow(1 + r / n, n / 12) - 1 : 0;

  let balance = P;
  let totalContrib = 0;
  let totalInterest = 0;
  let yearInterest = 0;
  let yearContrib = 0;
  const schedule = [];

  for (let k = 1; k <= m; k += 1) {
    const interest = balance * im;
    balance += interest;
    totalInterest += interest;
    yearInterest += interest;
    if (C > 0) {
      balance += C;
      totalContrib += C;
      yearContrib += C;
    }
    if (k % 12 === 0 || k === m) {
      schedule.push({
        year: Math.ceil(k / 12),
        balance,
        interest: yearInterest,
        contributions: yearContrib,
      });
      yearInterest = 0;
      yearContrib = 0;
    }
  }

  return {
    principal: P,
    annualRate: positive(annualRate),
    years: m / 12,
    months: m,
    freq: n,
    monthly: C,
    monthlyRate: im,
    futureValue: balance,
    totalInterest,
    totalContrib,
    effectiveAnnualRate: Math.pow(1 + r / n, n) - 1,
    growth: P + totalContrib > 0 ? balance / (P + totalContrib) : 0,
    schedule,
  };
}

/** 利率敏感度：同一笔贷款在 ±0.5% 区间内的月供与总利息 */
export function rateScenarios({
  principal,
  annualRate,
  months,
  method,
  deltas = [-0.5, -0.25, 0, 0.25, 0.5],
}) {
  const base = positive(annualRate);
  return deltas
    .map((d) => base + d)
    .filter((r) => r >= 0 && r <= 100)
    .map((r) => ({
      annualRate: r,
      summary: loanSummary({ principal, annualRate: r, months, method }),
    }));
}

/** 同一笔提前还款在不同时点的省息对比 */
export function prepayTiming({
  principal,
  annualRate,
  months,
  method,
  prepayAmount,
  strategy = 'shorten',
  points = [12, 36, 60, 120],
}) {
  const n = Math.max(1, Math.round(num(months, 1)));
  const valid = [
    ...new Set(
      points
        .filter((p) => Number.isFinite(Number(p)) && Number(p) >= 0 && Number(p) < n)
        .map((p) => Math.round(Number(p))),
    ),
  ].sort((a, b) => a - b);

  return valid.map((paidPeriods) => ({
    paidPeriods,
    ...prepayLoan({
      principal,
      annualRate,
      months: n,
      method,
      paidPeriods,
      prepayAmount,
      strategy,
    }),
  }));
}

/** 存款反推：想达到目标本息，每月需追加多少（期末追加） */
export function reverseDeposit({ target, annualRate, years, freq = 12, principal = 0 }) {
  const n = Math.max(1, Math.round(num(freq, 12)));
  const r = positive(annualRate) / 100;
  const m = Math.max(1, Math.round(positive(years) * 12));
  const im = r > 0 ? Math.pow(1 + r / n, n / 12) - 1 : 0;
  const P = positive(principal);
  const F = positive(target);
  const growth = Math.pow(1 + im, m);
  const gap = F - P * growth;
  const requiredMonthly =
    gap <= 0 ? 0 : im > 0 ? (gap * im) / (growth - 1) : gap / m;

  return {
    target: F,
    principal: P,
    annualRate: positive(annualRate),
    years: m / 12,
    months: m,
    freq: n,
    monthlyRate: im,
    requiredMonthly: Math.max(0, requiredMonthly),
    needed: Math.max(0, gap),
  };
}

/** 按年累计利息（用于曲线） */
export function cumulativeInterest(schedule) {
  let running = 0;
  return yearlySchedule(schedule).map((y) => {
    running += y.interest;
    return { year: y.year, interest: y.interest, cumulative: running };
  });
}

/** 按月摊还表 → 按年汇总（1–12 期为第 1 年） */
export function yearlySchedule(schedule) {
  const years = [];
  for (const row of schedule) {
    const y = Math.ceil(row.period / 12);
    let bucket = years[y - 1];
    if (!bucket) {
      bucket = { year: y, payment: 0, principal: 0, interest: 0, balance: row.balance };
      years[y - 1] = bucket;
    }
    bucket.payment += row.payment;
    bucket.principal += row.principal;
    bucket.interest += row.interest;
    bucket.balance = row.balance;
  }
  return years;
}

/** CSV 单元格转义：包含逗号、引号或换行时加引号 */
function csvCell(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * 还款计划导出为 CSV（不含 BOM，调用方自行添加）。
 * @param {{schedule: Array}} summary 贷款结果
 * @param {'year'|'month'} mode 汇总粒度
 */
export function scheduleCsv(summary, mode = 'year') {
  const schedule = Array.isArray(summary?.schedule) ? summary.schedule : [];
  const money = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n.toFixed(2) : '0.00';
  };
  const rows = [];
  if (mode === 'month') {
    rows.push(['期数', '月供', '本金', '利息', '剩余本金']);
    for (const r of schedule) {
      rows.push([r.period, money(r.payment), money(r.principal), money(r.interest), money(r.balance)]);
    }
  } else {
    rows.push(['年份', '还款', '本金', '利息', '年末剩余本金']);
    for (const y of yearlySchedule(schedule)) {
      rows.push([`第 ${y.year} 年`, money(y.payment), money(y.principal), money(y.interest), money(y.balance)]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** 把月供/总额等换算成「万」用于大额展示 */
export function inWan(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n / 10000 : 0;
}
