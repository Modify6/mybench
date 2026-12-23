/* ============================================================
 * selfcheck.mjs — 数据与核心算法自检（零依赖）
 * 用法: node tools/selfcheck.mjs   （或 npm run check）
 * ============================================================ */

import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const APP = join(ROOT, 'app');
const load = (p) => import(pathToFileURL(join(APP, p)).href);

let pass = 0;
const failures = [];

function ok(name, cond, detail = '') {
  if (cond) {
    pass++;
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

/* 为 Node 提供最小 localStorage，让快照历史的读写逻辑也能被自检覆盖 */
if (typeof globalThis.window === 'undefined') {
  const mem = new Map();
  globalThis.localStorage = {
    get length() {
      return mem.size;
    },
    key: (i) => [...mem.keys()][i] ?? null,
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => void mem.set(k, String(v)),
    removeItem: (k) => void mem.delete(k),
    clear: () => mem.clear(),
  };
  globalThis.window = globalThis;
}

/* ---------------- 汇率 ---------------- */
{
  const { RATES, META, MAJORS, QUICK, rate, explain, sanitizeSaved, SAVED_GROUPS } = await load('js/data/currencies.js');
  const codes = Object.keys(RATES);

  ok('汇率：货币数量 ≥ 40', codes.length >= 40, `实际 ${codes.length}`);
  ok('汇率：全部为正有限数', codes.every((c) => isFinite(RATES[c]) && RATES[c] > 0));
  ok('汇率：META 覆盖全部货币', codes.every((c) => META[c] && META[c].name));
  ok('汇率：MAJORS / QUICK 均有效', [...MAJORS, ...QUICK].every((c) => RATES[c] != null));
  ok('汇率：USD 自反为 1', rate('USD', 'USD') === 1);

  let symmetric = true;
  for (const a of codes) {
    for (const b of codes) {
      if (!near(rate(a, b) * rate(b, a), 1, 1e-12)) symmetric = false;
    }
  }
  ok('汇率：任意两币种互为倒数', symmetric);

  const ex = explain(1000, 'CNY', 'JPY');
  ok('汇率：交叉推导结果正确', near(ex.cross, RATES.JPY / RATES.CNY, 1e-12));
  ok('汇率：推导步骤完整', ex.viaUSD === true && ex.steps.length === 4);

  const direct = explain(10, 'USD', 'CNY');
  ok('汇率：USD 直读路径', direct.viaUSD === false && near(direct.cross, RATES.CNY, 1e-12));

  const saved = sanitizeSaved([
    { amount: 100, from: 'inr', to: 'cny', group: '旅行', label: '印度采购' },
    { amount: '100', from: 'INR', to: 'CNY', group: '旅行', label: '印度采购' },
    { amount: 100, from: 'INR', to: 'CNY', group: '海淘', label: '印度刷卡' },
    { amount: 0, from: 'CNY', to: 'USD' },
    { amount: -5, from: 'CNY', to: 'USD' },
    { amount: 'abc', from: 'CNY', to: 'USD' },
    { amount: 50, from: 'USD', to: 'USD' },
    { amount: 50, from: 'CNY', to: 'ZZZ' },
    { amount: 200, from: 'USD', to: 'JPY', group: '不存在' },
    null,
    { from: 'CNY', to: 'USD' },
  ]);
  ok(
    '我的换算：同一货币对可保存多组，仅完全重复被去掉',
    saved.length === 3 &&
      saved[0].amount === 100 &&
      saved[0].from === 'INR' &&
      saved[0].group === '旅行' &&
      saved[1].label === '印度刷卡' &&
      saved[1].group === '海淘' &&
      saved[2].amount === 200 &&
      saved[2].group === '常用',
  );
  ok(
    '我的换算：同方向不同金额分别保留',
    sanitizeSaved([
      { amount: 100, from: 'INR', to: 'CNY' },
      { amount: 200, from: 'INR', to: 'CNY' },
    ]).length === 2,
  );
  ok(
    '我的换算：完全相同的条目只保留一条',
    sanitizeSaved([
      { amount: 100, from: 'INR', to: 'CNY', label: '同名', group: '旅行' },
      { amount: 100, from: 'INR', to: 'CNY', label: '同名', group: '旅行' },
    ]).length === 1,
  );
  ok('我的换算：名称截断到 24 字', sanitizeSaved([{ amount: 1, from: 'CNY', to: 'USD', label: 'x'.repeat(40) }])[0].label.length === 24);
  ok('我的换算：按上限截断', sanitizeSaved([{ amount: 1, from: 'CNY', to: 'USD' }, { amount: 2, from: 'CNY', to: 'USD' }], 1).length === 1);
  ok('我的换算：非数组返回空', sanitizeSaved(null).length === 0);
  ok('我的换算：分类白名单完整', SAVED_GROUPS.length === 5 && SAVED_GROUPS[0] === '常用');
}

/* ---------------- 自制快照解析 ---------------- */
{
  const { parseSnapshot } = await load('js/data/snapshot.js');

  const csv = '# date: 2026-12-01\nUSD,1\nCNY,7.12\nEUR,0.92\n';
  const parsed = parseSnapshot(csv, 'rates.csv');
  ok('快照：CSV 解析成功', parsed.ok === true, parsed.error || '');
  if (parsed.ok) {
    ok('快照：CSV 货币数量', parsed.count === 3, `实际 ${parsed.count}`);
    ok('快照：CSV 日期识别', parsed.date === '2026-12-01', parsed.date);
    ok('快照：CSV 数值正确', near(parsed.rates.CNY, 7.12) && near(parsed.rates.EUR, 0.92));
  }

  const normalized = parseSnapshot('USD,2\nCNY,14.24\n');
  ok('快照：USD 非 1 时自动归一化', normalized.ok && near(normalized.rates.USD, 1) && near(normalized.rates.CNY, 7.12));

  const missing = parseSnapshot('CNY,7.12\nEUR,0.92\n');
  ok('快照：缺少 USD 被拒绝', missing.ok === false);

  const badRate = parseSnapshot('USD,1\nCNY,-3\n');
  ok('快照：负汇率被拒绝', badRate.ok === false);

  const tooFew = parseSnapshot('USD,1\n');
  ok('快照：少于两种货币被拒绝', tooFew.ok === false);

  const json = parseSnapshot('{ "date": "2026-11-30", "rates": { "USD": 1, "CNY": 7.0, "JPY": 150 } }', 'x.json');
  ok('快照：JSON 解析成功', json.ok && json.count === 3 && json.date === '2026-11-30');

  const arr = parseSnapshot('[{"code":"USD","rate":1},{"code":"CNY","rate":7}]');
  ok('快照：JSON 数组形式', arr.ok && near(arr.rates.CNY, 7));

  const header = parseSnapshot('code,rate\nUSD,1\nCNY,7.12\n');
  ok('快照：CSV 表头被跳过', header.ok && header.count === 2);

  const nameCol = parseSnapshot('USD,美元,1\nCNY,人民币,7.12\n');
  ok('快照：三列（代码/名称/数值）', nameCol.ok && near(nameCol.rates.CNY, 7.12));

  const thousands = parseSnapshot('USD,1\nIDR,"16,382"\n');
  ok('快照：引号千分位', thousands.ok && near(thousands.rates.IDR, 16382));

  ok('快照：空文件被拒绝', parseSnapshot('   ').ok === false);
  ok('快照：日期也可从文件名推断', parseSnapshot('USD,1\nCNY,7.12\n', 'rates-2026-12-02.csv').ok === true &&
    parseSnapshot('USD,1\nCNY,7.12\n', 'rates-2026-12-02.csv').date === '2026-12-02');
}

/* ---------------- 快照历史与对比 ---------------- */
{
  const snap = await load('js/data/snapshot.js');

  const initial = snap.listSnapshots();
  ok(
    '历史：内置快照自动入库',
    initial.some((s) => s.builtin && s.date === snap.snapshotInfo().date),
    JSON.stringify(initial),
  );
  ok('历史：当前使用的快照可识别', Boolean(snap.activeSnapshotId()));

  const first = snap.saveSnapshot({ date: '2026-12-01', label: '测试快照', rates: { USD: 1, CNY: 7.7, EUR: 0.95 } });
  ok('历史：新快照可保存', first.ok === true && first.duplicate === false, JSON.stringify(first));

  const dup = snap.saveSnapshot({ date: '2026-12-02', label: '重复快照', rates: { USD: 1, CNY: 7.7, EUR: 0.95 } });
  ok('历史：相同汇率不重复保存', dup.ok === true && dup.duplicate === true, JSON.stringify(dup));

  const baseEntry = snap.getSnapshot(initial.find((s) => s.builtin).id);
  const quoteEntry = snap.getSnapshot(first.id);
  ok('历史：完整汇率可读取', Boolean(baseEntry?.rates?.CNY && quoteEntry?.rates?.CNY));

  const same = snap.compareSnapshots(baseEntry.id, baseEntry.id);
  ok('历史：同一份快照不产生变动', same.ok === true && same.usdChanges.every((x) => near(x.pct, 0, 1e-12)));

  const two = snap.compareSnapshots(baseEntry.id, quoteEntry.id);
  ok('历史：两份快照可对比', two.ok === true && two.usdChanges.length > 0, two.ok ? '' : two.error);

  ok('历史：删除后数量减少', (() => {
    const before = snap.listSnapshots().length;
    snap.removeSnapshot(quoteEntry.id);
    return snap.listSnapshots().length === before - 1;
  })());

  ok('历史：内置基线不可删除', (() => {
    const builtinId = initial.find((s) => s.builtin).id;
    const res = snap.removeSnapshot(builtinId);
    return res.removed === false && res.reason === 'builtin' && Boolean(snap.getSnapshot(builtinId));
  })());

  ok('历史：按 id 精确删除，不影响其他快照', (() => {
    const a = snap.saveSnapshot({ date: '2026-10-01', rates: { USD: 1, CNY: 7.2, EUR: 0.91 } });
    const b = snap.saveSnapshot({ date: '2026-10-02', rates: { USD: 1, CNY: 7.3, EUR: 0.92 } });
    if (!a.ok || !b.ok) return false;
    const res = snap.removeSnapshot(a.id);
    return res.removed === true && !snap.getSnapshot(a.id) && Boolean(snap.getSnapshot(b.id));
  })());

  ok('历史：轨迹按日期升序且汇率有效', (() => {
    const series = snap.snapshotSeries('CNY', 'USD');
    if (series.length < 2) return false;
    const dates = series.map((s) => s.date);
    return dates.every((d, i) => d === [...dates].sort((x, y) => x.localeCompare(y))[i]) &&
      series.every((s) => Number.isFinite(s.rate) && s.rate > 0);
  })());

  ok('历史：轨迹汇率为目标 ÷ 源', (() => {
    return snap.snapshotSeries('CNY', 'USD').every((s) => {
      const e = snap.getSnapshot(s.id);
      return near(s.rate, e.rates.USD / e.rates.CNY, 1e-12);
    });
  })());

  ok('历史：轨迹跳过缺少该货币的快照', snap.snapshotSeries('CNY', 'ZZZ').length === 0);

  for (let i = 0; i < 10; i++) {
    snap.saveSnapshot({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, label: `第 ${i + 1} 份`, rates: { USD: 1, CNY: 7 + i / 10, EUR: 0.9 + i / 100 } });
  }
  ok('历史：最多保留 8 份', snap.listSnapshots().length <= 8, `实际 ${snap.listSnapshots().length}`);
  ok('历史：淘汰时保留内置基线', snap.listSnapshots().some((s) => s.builtin === true));

  ok('历史：清空后只保留内置基线', (() => {
    snap.clearHistory();
    const left = snap.listSnapshots();
    return left.length === 1 && left[0].builtin === true;
  })());
}

/* ---------------- 多快照矩阵 ---------------- */
{
  const snap = await load('js/data/snapshot.js');
  snap.clearHistory();

  const a = snap.saveSnapshot({ date: '2026-01-01', label: 'A', rates: { USD: 1, CNY: 7, EUR: 0.9, JPY: 140 } });
  const b = snap.saveSnapshot({ date: '2026-02-01', label: 'B', rates: { USD: 1, CNY: 7.7, EUR: 0.95, JPY: 150 } });
  const c = snap.saveSnapshot({ date: '2026-03-01', label: 'C', rates: { USD: 1, CNY: 8.4, EUR: 1, JPY: 160 } });
  ok('矩阵：三份快照可保存', a.ok && b.ok && c.ok);

  const manual = snap.saveSnapshot({ date: '2026-06-01', label: '手动', rates: { USD: 1, CNY: '7.5', EUR: 0, X1: 9 } });
  const manualSaved = manual.ok ? snap.getSnapshot(manual.id) : null;
  ok(
    '历史：手动快照清洗无效数值',
    Boolean(manualSaved) && near(manualSaved.rates.CNY, 7.5) && !manualSaved.rates.EUR && !manualSaved.rates.X1,
  );
  const dup = snap.saveSnapshot({ date: '2026-06-02', label: '重复', rates: { USD: 1, CNY: 7.5 } });
  ok('历史：重复快照不会重复保存', dup.ok && dup.duplicate === true && dup.id === manual.id);

  const m = snap.compareMatrix(a.id, [b.id, c.id], 'USD');
  ok('矩阵：三份快照全部参与', m.ok === true && m.snapshots.length === 3, m.ok ? '' : m.error);
  ok('矩阵：快照按日期升序', m.ok && m.snapshots.map((s) => s.date).join(',') === '2026-01-01,2026-02-01,2026-03-01');
  ok('矩阵：基准索引正确', m.ok && m.baseIndex === 0 && m.baseCurrency === 'USD');

  const cny = m.ok ? m.rows.find((r) => r.code === 'CNY') : null;
  ok('矩阵：汇率按计价货币换算', Boolean(cny) && near(cny.values[0], 7) && near(cny.values[1], 7.7) && near(cny.values[2], 8.4));
  ok('矩阵：变化相对基准快照', Boolean(cny) && near(cny.pct[0], 0) && near(cny.pct[1], 10) && near(cny.pct[2], 20));

  const mCny = snap.compareMatrix(b.id, [a.id, c.id], 'CNY');
  const usd = mCny.ok ? mCny.rows.find((r) => r.code === 'USD') : null;
  ok('矩阵：可切换计价货币', mCny.ok && mCny.baseIndex === 1 && mCny.baseCurrency === 'CNY');
  ok('矩阵：反向计价变化正确', Boolean(usd) && near(usd.pct[0], 10, 1e-9) && near(usd.pct[2], -8.3333333333, 1e-8));

  const d = snap.saveSnapshot({ date: '2026-04-01', label: 'D', rates: { USD: 1, CNY: 8 } });
  const partial = snap.compareMatrix(a.id, [d.id], 'USD');
  ok('矩阵：缺少的货币被排除', partial.ok && partial.currencies.includes('CNY') && !partial.currencies.includes('EUR') && !partial.rows.some((r) => r.code === 'EUR'));

  const fallback = snap.compareMatrix(a.id, [b.id], 'GBP');
  ok('矩阵：计价货币不存在时回退 USD', fallback.ok && fallback.baseCurrency === 'USD');
  ok('矩阵：单份快照被拒绝', snap.compareMatrix(a.id, [], 'USD').ok === false);

  ok('矩阵：轨迹可按快照集合过滤', snap.snapshotSeries('CNY', 'USD', [a.id, b.id]).length === 2);
  ok('矩阵：过滤后汇率仍为目标 ÷ 源', snap.snapshotSeries('CNY', 'USD', [a.id, b.id]).every((s) => {
    const e = snap.getSnapshot(s.id);
    return near(s.rate, e.rates.USD / e.rates.CNY, 1e-12);
  }));

  const backup = snap.exportHistory();
  ok(
    '备份：导出结构与内容正确',
    backup.app === 'MyBench' &&
      backup.kind === 'fx-snapshot-backup' &&
      backup.snapshots.length >= 1 &&
      backup.snapshots.every((s) => s.rates && !s.builtin),
  );
  snap.clearHistory();
  const restored = snap.importHistory(backup);
  ok(
    '备份：恢复后可继续对比',
    restored.ok === true && restored.added === backup.snapshots.length && restored.count === backup.snapshots.length + 1,
    restored.ok ? `added=${restored.added} count=${restored.count}` : restored.error,
  );
  const again = snap.importHistory(backup);
  ok('备份：重复恢复被跳过', again.ok === true && again.added === 0 && again.skipped === backup.snapshots.length);
  ok('备份：无法识别的格式被拒绝', snap.importHistory({ foo: 1 }).ok === false);
}

/* ---------------- 手续费正算 / 反算 ---------------- */
{
  const { feeForward, feeReverse } = await load('js/data/fees.js');

  const fw = feeForward({ amount: 1000, cross: 7, pct: 0.5, fixed: 10 });
  ok('手续费：名义到账', near(fw.gross, 7000));
  ok('手续费：先扣固定费再乘汇率', near(fw.net, (1000 - 10) * 7 * 0.995));
  ok('手续费：有效汇率', near(fw.effRate, fw.net / 1000));
  ok('手续费：汇兑成本', near(fw.cost, (1 - fw.net / fw.gross) * 100));

  const rv = feeReverse({ net: fw.net, cross: 7, pct: 0.5, fixed: 10 });
  ok('手续费：反算回到原汇出金额', near(rv.required, 1000, 1e-12), String(rv.required));

  const zero = feeForward({ amount: 100, cross: 3, pct: 0, fixed: 0 });
  ok('手续费：零费率等于直接换算', near(zero.net, 300) && near(zero.cost, 0));

  const impossible = feeReverse({ net: 100, cross: 7, pct: 100, fixed: 0 });
  ok('手续费：100% 费率无法反算', impossible.required === Infinity);
}

/* ---------------- 折扣 / 满减 ---------------- */
{
  const { calcDiscount, bestOrder, compareDiscounts, reverseDiscount, zheToRate, formatZhe, parseRuleLines } = await load('js/data/discount.js');

  ok('折扣：7 折 = 支付 70%', near(zheToRate(7), 0.7));
  ok('折扣：7.5 折 = 支付 75%', near(zheToRate(7.5), 0.75));
  ok('折扣：0.7 折 = 支付 7%', near(zheToRate(0.7), 0.07));
  ok('折扣：折数展示', formatZhe(0.7) === '7折' && formatZhe(0.75) === '7.5折');

  const plain = calcDiscount({ price: 32, rate: 0.7, cap: 80 });
  ok('折扣：未触顶成交价', near(plain.payable, 22.4) && near(plain.discount, 9.6));
  ok('折扣：未触顶实际折扣', near(plain.effectiveRate, 0.7) && plain.capped === false);

  const capped = calcDiscount({ price: 300, rate: 0.7, cap: 80 });
  ok('折扣：触顶只减上限', near(capped.discount, 80) && near(capped.payable, 220) && capped.capped === true);
  ok('折扣：触顶后实际折扣变差', capped.effectiveRate > 0.7);

  const exact = calcDiscount({ price: 80 / 0.3, rate: 0.7, cap: 80 });
  ok('折扣：临界价优惠刚好拿满', near(exact.discount, 80) && near(exact.payable, 80 / 0.3 - 80));

  const best = bestOrder({ rate: 0.7, cap: 80 });
  ok('折扣：最佳下单原价 = 上限 ÷ (1 − 折扣)', best.valid && near(best.threshold, 80 / 0.3));
  ok('折扣：最佳下单成交价', best.valid && near(best.payable, (80 / 0.3) * 0.7));

  const noCap = calcDiscount({ price: 100, rate: 0.8, cap: 0 });
  ok('折扣：不封顶按名义折扣', near(noCap.discount, 20) && near(noCap.payable, 80));

  const rows = compareDiscounts(32, [
    { rate: 0.7, cap: 80 },
    { rate: 0.6, cap: 60 },
  ]);
  ok('折扣：方案对比成交价', near(rows[0].result.payable, 22.4) && near(rows[1].result.payable, 19.2));
  ok('折扣：方案对比标出最省', rows[1].best === true && rows[0].best === false);

  const tie = compareDiscounts(200, [
    { rate: 0.7, cap: 80 },
    { rate: 0.6, cap: 60 },
  ]);
  ok('折扣：成交价相同时并列最省', tie.every((r) => r.best === true));

  const zero = calcDiscount({ price: 0, rate: 0.7, cap: 80 });
  ok('折扣：零原价不产生负数', zero.payable === 0 && zero.discount === 0);

  const rev = reverseDiscount({ payable: 32, rate: 0.7, cap: 80 });
  ok('折扣：未触顶反推原价', near(rev.price, 32 / 0.7) && rev.capped === false);
  ok('折扣：反推后成交价一致', near(calcDiscount({ price: rev.price, rate: 0.7, cap: 80 }).payable, 32));
  ok('折扣：反推后换 6 折减 60', near(calcDiscount({ price: rev.price, rate: 0.6, cap: 60 }).payable, 32 / 0.7 * 0.6));

  const revCapped = reverseDiscount({ payable: 200, rate: 0.7, cap: 80 });
  ok('折扣：已触顶反推原价', near(revCapped.price, 280) && revCapped.capped === true);
  ok('折扣：临界点反推唯一', near(reverseDiscount({ payable: (80 / 0.3) * 0.7, rate: 0.7, cap: 80 }).price, 80 / 0.3));
  ok('折扣：不封顶反推', near(reverseDiscount({ payable: 80, rate: 0.8, cap: 0 }).price, 100));

  const coupon = reverseDiscount({ payable: 23.33, rate: 0.69, cap: 50 });
  ok('折扣：6.9 折减 50 反推原价', near(coupon.price, 23.33 / 0.69) && coupon.capped === false);
  const five = calcDiscount({ price: coupon.price, rate: 0.5, cap: 15 });
  ok('折扣：换 5 折减 15 触顶', near(five.payable, 23.33 / 0.69 - 15) && five.capped === true);
  const eight = calcDiscount({ price: coupon.price, rate: 0.8, cap: 100 });
  ok('折扣：换 8 折减 100 不触顶', near(eight.payable, (23.33 / 0.69) * 0.8) && eight.capped === false);
  const nine = calcDiscount({ price: coupon.price, rate: 0.9, cap: 100 });
  ok('折扣：换 9 折减 100 不触顶', near(nine.payable, (23.33 / 0.69) * 0.9) && nine.capped === false);

  const roundtrip = [10, 50, 150, 266.67, 500].every((p) => {
    const fwd = calcDiscount({ price: p, rate: 0.7, cap: 80 });
    return near(reverseDiscount({ payable: fwd.payable, rate: 0.7, cap: 80 }).price, p);
  });
  ok('折扣：正算反算往返一致', roundtrip);
  ok('折扣：0 折无法反推', reverseDiscount({ payable: 10, rate: 0, cap: 0 }).valid === false);

  const parsed = parseRuleLines('6折 减20\n7折，最多减80\n| 8折，最多减100 | 减20% | 100元 | 500元 | 400元 |');
  ok('折扣：批量解析行数', parsed.length === 3, String(parsed.length));
  ok(
    '折扣：批量解析折扣与封顶',
    parsed[0]?.zhe === 6 && parsed[0]?.cap === 20 && parsed[1]?.cap === 80 && parsed[2]?.cap === 100,
    JSON.stringify(parsed),
  );
  ok('折扣：批量解析跳过表头', parseRuleLines('折扣规则\t优惠比例\t最多减\n6折，最多减20').length === 1);
  ok('折扣：批量解析生成名称', parsed.every((r) => typeof r.name === 'string' && r.name.length > 0));
  ok('折扣：批量解析尊重上限', parseRuleLines('6折 减20\n7折 减30\n8折 减40', 2).length === 2);
}

/* ---------------- 贷款 / 月供 / 利息 ---------------- */
{
  const {
    monthlyRate,
    toMonths,
    loanSummary,
    reverseLoan,
    rateScenarios,
    equalPaymentSchedule,
    equalPrincipalSchedule,
    yearlySchedule,
    scheduleCsv,
    cumulativeInterest,
    prepayLoan,
    prepayTiming,
    comboLoan,
    compoundDeposit,
    reverseDeposit,
  } = await load('js/data/loan.js');

  ok('贷款：年利率转月利率', near(monthlyRate(3.1), 0.031 / 12));
  ok('贷款：30 年 = 360 期', toMonths(30) === 360);
  ok('贷款：期限按四舍五入取整', toMonths(20.5) === 246);

  const rs = rateScenarios({ principal: 1000000, annualRate: 3.1, months: 360, method: 'equalPayment' });
  ok('利率敏感度：默认 5 档', rs.length === 5);
  ok('利率敏感度：档位为 ±0.5/±0.25', near(rs[0].annualRate, 2.6) && near(rs[1].annualRate, 2.85) && near(rs[2].annualRate, 3.1) && near(rs[4].annualRate, 3.6));
  ok('利率敏感度：利率越高月供越高', rs.every((r, i) => i === 0 || r.summary.monthlyPayment > rs[i - 1].summary.monthlyPayment));
  ok('利率敏感度：当前档月供等于基准', near(rs[2].summary.monthlyPayment, 4270.1576, 1e-4));
  const rsZero = rateScenarios({ principal: 100000, annualRate: 0, months: 120, method: 'equalPayment' });
  ok('利率敏感度：零利率不出现负利率', rsZero.length === 3 && rsZero[0].annualRate === 0);

  const P = 1000000;
  const ep = equalPaymentSchedule({ principal: P, annualRate: 3.1, months: 360 });
  ok('贷款：等额本息期数正确', ep.schedule.length === 360);
  ok('贷款：等额本息每期月供相同', ep.schedule.every((r) => near(r.payment, ep.monthlyPayment, 1e-9)));
  ok('贷款：等额本息本金合计回到贷款额', near(ep.schedule.reduce((a, r) => a + r.principal, 0), P, 1e-6));
  ok('贷款：等额本息利息合计 = 总还款 − 本金', near(ep.totalInterest, ep.totalPayment - P, 1e-9));
  ok('贷款：等额本息最后一期结清', near(ep.schedule.at(-1).balance, 0, 1e-9));
  ok('贷款：等额本息每期利息 = 剩余本金 × 月利率', ep.schedule.every((r, idx) => {
    const prev = idx === 0 ? P : ep.schedule[idx - 1].balance;
    return near(r.interest, prev * monthlyRate(3.1), 1e-9);
  }));

  const ap = equalPrincipalSchedule({ principal: P, annualRate: 3.1, months: 360 });
  const per = P / 360;
  ok('贷款：等额本金每月本金固定', ap.schedule.slice(0, -1).every((r) => near(r.principal, per, 1e-9)));
  ok('贷款：等额本金首月 = 本金 + 全额利息', near(ap.firstPayment, per + P * monthlyRate(3.1), 1e-9));
  ok('贷款：等额本金月供递减', ap.schedule.every((r, i) => i === 0 || r.payment < ap.schedule[i - 1].payment));
  ok('贷款：等额本金总利息解析式', near(ap.totalInterest, P * monthlyRate(3.1) * (360 + 1) / 2, 1e-9));
  ok('贷款：等额本金最后一期结清', near(ap.schedule.at(-1).balance, 0, 1e-9));
  ok('贷款：等额本金总利息少于等额本息', ap.totalInterest < ep.totalInterest);

  const rev = reverseLoan({ payment: ep.monthlyPayment, annualRate: 3.1, months: 360, method: 'equalPayment' });
  ok('贷款：等额本息反推回到本金', near(rev.principal, P, 1e-9));
  ok('贷款：反推后月供一致', near(rev.monthlyPayment, ep.monthlyPayment, 1e-9));

  const revAp = reverseLoan({ payment: ap.firstPayment, annualRate: 3.1, months: 360, method: 'equalPrincipal' });
  ok('贷款：等额本金按首月反推本金', near(revAp.principal, P, 1e-9));

  const zeroRate = loanSummary({ principal: 120000, annualRate: 0, months: 12, method: 'equalPayment' });
  ok('贷款：零利率 = 本金平均分摊', near(zeroRate.monthlyPayment, 10000) && near(zeroRate.totalInterest, 0));
  ok('贷款：零利率反推', near(reverseLoan({ payment: 10000, annualRate: 0, months: 12 }).principal, 120000));

  const zeroPrincipal = loanSummary({ principal: 0, annualRate: 3.1, months: 120 });
  ok('贷款：零本金不产生负数', zeroPrincipal.totalPayment === 0 && zeroPrincipal.totalInterest === 0);

  const ys = yearlySchedule(ep.schedule);
  ok('贷款：按年汇总为 30 年', ys.length === 30);
  ok('贷款：按年还款额合计一致', near(ys.reduce((a, y) => a + y.payment, 0), ep.totalPayment, 1e-6));
  ok('贷款：按年最后一期余额归零', near(ys.at(-1).balance, 0, 1e-9));

  const ci = cumulativeInterest(ep.schedule);
  ok('贷款：累计利息逐年递增', ci.length === 30 && ci.every((r, idx) => idx === 0 || r.cumulative > ci[idx - 1].cumulative));
  ok('贷款：累计利息终值等于总利息', near(ci.at(-1).cumulative, ep.totalInterest, 1e-9));

  const csvYear = scheduleCsv(ep, 'year').split('\r\n');
  ok('贷款 CSV：按年表头与行数', csvYear[0] === '年份,还款,本金,利息,年末剩余本金' && csvYear.length === 31);
  ok('贷款 CSV：按年首行与汇总一致', csvYear[1].startsWith('第 1 年,') && csvYear[1].includes(ys[0].payment.toFixed(2)));
  const csvMonth = scheduleCsv(ep, 'month').split('\r\n');
  ok('贷款 CSV：按月表头与行数', csvMonth[0] === '期数,月供,本金,利息,剩余本金' && csvMonth.length === 361);
  ok('贷款 CSV：按月末行余额归零', csvMonth.at(-1).endsWith(',0.00'));
  ok('贷款 CSV：空计划仅保留表头', scheduleCsv({}, 'year') === '年份,还款,本金,利息,年末剩余本金');

  const ppShort = prepayLoan({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPayment',
    paidPeriods: 60,
    prepayAmount: 200000,
    strategy: 'shorten',
  });
  ok('提前还款：余额扣减正确', near(ppShort.balanceAfter, ppShort.balanceBefore - 200000, 1e-9));
  ok('提前还款：缩短期限少还期数', ppShort.savedMonths > 0 && ppShort.newTotalMonths < 360);
  ok('提前还款：缩短期限省利息', ppShort.savedInterest > 0);
  ok('提前还款：缩短期限月供基本不变', Math.abs(ppShort.newMonthly - ep.monthlyPayment) < 10);

  const ppReduce = prepayLoan({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPayment',
    paidPeriods: 60,
    prepayAmount: 200000,
    strategy: 'reduce',
  });
  ok('提前还款：降低月供期限不变', ppReduce.newTotalMonths === 360 && ppReduce.savedMonths === 0);
  ok('提前还款：降低月供月供下降', ppReduce.newMonthly < ep.monthlyPayment);
  ok('提前还款：两种方式都省利息', ppReduce.savedInterest > 0 && ppShort.savedInterest > ppReduce.savedInterest);

  const ppTiming = prepayTiming({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPayment',
    prepayAmount: 200000,
    strategy: 'shorten',
    points: [12, 60, 120, 60],
  });
  ok('提前时点：去重并按时间排序', ppTiming.length === 3 && ppTiming[0].paidPeriods === 12 && ppTiming[2].paidPeriods === 120);
  ok('提前时点：越早省息越多', ppTiming[0].savedInterest > ppTiming[1].savedInterest && ppTiming[1].savedInterest > ppTiming[2].savedInterest);
  ok('提前时点：越早剩余期限越短', ppTiming[0].newTotalMonths < ppTiming[2].newTotalMonths);

  const ppAp = prepayLoan({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPrincipal',
    paidPeriods: 60,
    prepayAmount: 200000,
    strategy: 'shorten',
  });
  ok('提前还款：等额本金缩短期限', ppAp.savedMonths > 0 && ppAp.newTotalMonths < 360);
  ok('提前还款：等额本金省利息', ppAp.savedInterest > 0);

  const ppClose = prepayLoan({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPayment',
    paidPeriods: 60,
    prepayAmount: 5000000,
    strategy: 'reduce',
  });
  ok('提前还款：超额还款直接结清', ppClose.closed && ppClose.balanceAfter === 0);
  ok('提前还款：结清后不再计息', ppClose.remaining.totalInterest === 0);

  const ppZero = prepayLoan({
    principal: P,
    annualRate: 3.1,
    months: 360,
    method: 'equalPayment',
    paidPeriods: 10,
    prepayAmount: 0,
    strategy: 'shorten',
  });
  ok('提前还款：金额为 0 时不省利息', ppZero.savedInterest === 0 && ppZero.newTotalMonths === 360);

  const combo = comboLoan({
    cpfPrincipal: 600000,
    cpfRate: 2.85,
    commercialPrincipal: 400000,
    commercialRate: 3.1,
    years: 30,
    method: 'equalPayment',
  });
  ok('组合贷：本金合并', near(combo.principal, 1000000));
  ok('组合贷：月供等于两部分之和', near(combo.monthlyPayment, combo.parts.reduce((a, p) => a + p.summary.monthlyPayment, 0)));
  ok('组合贷：总利息等于两部分之和', near(combo.totalInterest, combo.parts.reduce((a, p) => a + p.summary.totalInterest, 0)));
  ok('组合贷：综合利率按本金加权', near(combo.blendedRate, 2.95));
  ok('组合贷：单边为零仍可计算', comboLoan({ cpfPrincipal: 0, commercialPrincipal: 400000, commercialRate: 3.1, years: 30 }).parts.length === 1);

  const dep = compoundDeposit({ principal: 100000, annualRate: 3, years: 10, freq: 12, monthly: 0 });
  ok('存款：按月复利终值', near(dep.futureValue, 100000 * Math.pow(1.0025, 120), 1e-9));
  ok('存款：有效年利率', near(dep.effectiveAnnualRate, Math.pow(1.0025, 12) - 1, 1e-12));
  ok('存款：利息 = 终值 − 本金', near(dep.totalInterest, dep.futureValue - 100000, 1e-9));
  ok('存款：按年表长度', dep.schedule.length === 10);
  const depYear = compoundDeposit({ principal: 100000, annualRate: 3, years: 10, freq: 1, monthly: 0 });
  ok('存款：年复利低于月复利', depYear.futureValue < dep.futureValue);
  const depMonthly = compoundDeposit({ principal: 0, annualRate: 3, years: 10, freq: 12, monthly: 1000 });
  ok('存款：零本金也能定投', depMonthly.futureValue > 120000 && depMonthly.totalContrib === 120000);
  ok('存款：零利率只累计本金', near(compoundDeposit({ principal: 5000, annualRate: 0, years: 1, freq: 12 }).futureValue, 5000));

  const revDep = reverseDeposit({ target: 1000000, annualRate: 3, years: 10, freq: 12, principal: 100000 });
  const revDepCheck = compoundDeposit({
    principal: 100000,
    annualRate: 3,
    years: 10,
    freq: 12,
    monthly: revDep.requiredMonthly,
  });
  ok('存款反推：月存为正', revDep.requiredMonthly > 0);
  ok('存款反推：套回正算命中目标', near(revDepCheck.futureValue, 1000000, 0.01));
  ok('存款反推：缺口 = 目标 − 本金终值', near(revDep.needed, 1000000 - 100000 * Math.pow(1.0025, 120), 1e-9));
  const revDepZero = reverseDeposit({ target: 120000, annualRate: 0, years: 10, freq: 12, principal: 0 });
  ok('存款反推：零利率按月均摊', near(revDepZero.requiredMonthly, 1000));
  const revDepDone = reverseDeposit({ target: 50000, annualRate: 3, years: 10, freq: 12, principal: 100000 });
  ok('存款反推：已有本金足够时不再追加', revDepDone.requiredMonthly === 0);

  const {
    parseDate,
    addDays,
    addMonths,
    addWorkdays,
    addDateUnit,
    daysBetween,
    countWeekdays,
    diffParts,
    ageOn,
    weekdayName,
    tripDays,
    tripEstimate,
    weekInfo,
    todayISO,
    zodiacOfYear,
    zodiacCycle,
  } = await load('js/data/dates.js');

  ok('日期：严格解析合法日期', !!parseDate('2024-02-29') && !!parseDate('2024-12-31'));
  ok('日期：拒绝非法日期', parseDate('2023-02-29') === null && parseDate('2024-13-01') === null && parseDate('2024-1-1') === null);
  ok('日期：今天格式为 YYYY-MM-DD', /^\d{4}-\d{2}-\d{2}$/.test(todayISO()));
  ok('日期：跨年加一天', addDays('2024-12-31', 1) === '2025-01-01');
  ok('日期：跨年减一天', addDays('2024-01-01', -1) === '2023-12-31');
  ok('日期：月末加月夹到闰年二月', addMonths('2024-01-31', 1) === '2024-02-29' && addMonths('2023-01-31', 1) === '2023-02-28');
  ok('日期：月末减月保留月末', addMonths('2024-01-31', -1) === '2023-12-31');
  ok('日期：星期名称', weekdayName('2024-01-01') === '周一' && weekdayName('2024-01-07') === '周日');
  ok('日期：自然日差', daysBetween('2024-01-01', '2024-12-31') === 365 && daysBetween('2024-12-31', '2024-01-01') === -365);
  ok('日期：半开区间工作日数', countWeekdays('2024-01-01', '2024-01-08') === 5 && countWeekdays('2024-01-06', '2024-01-08') === 0);
  ok('日期：周五加一个工作日到周一', addWorkdays('2024-01-05', 1) === '2024-01-08');
  ok('日期：周一减一个工作日到周五', addWorkdays('2024-01-08', -1) === '2024-01-05');
  ok('日期：加五个工作日跨周末', addWorkdays('2024-01-01', 5) === '2024-01-08');
  const dp1 = diffParts('2024-01-31', '2024-03-01');
  ok('日期：月末差拆分为 1 个月 1 天', dp1.years === 0 && dp1.months === 1 && dp1.days === 1 && dp1.totalDays === 30);
  const dp2 = diffParts('2000-02-29', '2023-03-01');
  ok('日期：闰日生日拆分', dp2.years === 23 && dp2.months === 0 && dp2.days === 1);
  const dp3 = diffParts('2020-02-29', '2021-02-28');
  ok('日期：闰日到平年月末记满一年', dp3.years === 1 && dp3.months === 0 && dp3.days === 0);
  ok('日期：反向差值带符号', diffParts('2024-03-01', '2024-01-31').sign === -1);
  const age = ageOn('1995-06-15', '2026-12-06');
  ok('日期：年龄拆分', age.ageYears === 31 && age.months === 5 && age.days === 21);
  ok('日期：下一个生日', age.nextBirthday === '2027-06-15' && age.nextWeekday === '周二');
  const ageToday = ageOn('2000-01-01', '2026-01-01');
  ok('日期：生日当天倒计时为零', ageToday.daysToBirthday === 0 && ageToday.nextBirthday === '2026-01-01');
  ok('日期：出生日期晚于参考日', ageOn('2030-01-01', '2026-01-01').future === true);
  const wi = weekInfo('2024-01-01');
  ok('日期：年内天数与 ISO 周', wi.dayOfYear === 1 && wi.isoWeek === 1 && wi.weekday === 1 && wi.quarter === 1);
  ok('日期：按工作日推算跨月', addDateUnit('2026-12-07', 30, 'workday') === '2027-01-18');
  ok('日期：超出 1–9999 年的加减返回 null', addDateUnit('9999-12-31', 1, 'day') === null && addDateUnit('0001-01-01', -1, 'day') === null && addDateUnit('2026-12-07', 100000, 'year') === null);

  const z2024 = zodiacOfYear(2024);
  const z2025 = zodiacOfYear(2025);
  const z2026 = zodiacOfYear(2026);
  ok('生肖：2024 龙 / 2025 蛇 / 2026 马', z2024.name === '龙' && z2025.name === '蛇' && z2026.name === '马');
  ok('生肖：干支与年份对应', z2024.ganzhi === '甲辰' && z2025.ganzhi === '乙巳' && z2026.ganzhi === '丙午');
  ok('生肖：2000 为庚辰龙年', zodiacOfYear(2000).ganzhi === '庚辰' && zodiacOfYear(2000).index === 4);
  ok('生肖：1900 为庚子鼠年', zodiacOfYear(1900).ganzhi === '庚子' && zodiacOfYear(1900).index === 0);
  const zc = zodiacCycle(2026);
  ok('生肖：一轮固定 12 年且从鼠年开始', zc.length === 12 && zc[0].name === '鼠' && zc[11].name === '猪');
  ok('生肖：轮次覆盖选中年份', zc[0].year === 2020 && zc[6].year === 2026 && zc[6].name === '马' && zc.every((z, i) => i === 0 || z.year === zc[i - 1].year + 1));

  const trip1 = tripDays('2026-12-07', '2026-12-11');
  ok('出差：首尾都算 5 天 4 晚', trip1.valid && trip1.days === 5 && trip1.nights === 4);
  ok('出差：工作日与周末分别为 5 / 0', trip1.workdays === 5 && trip1.weekends === 0);
  const trip2 = tripDays('2026-12-11', '2026-12-14');
  ok('出差：跨周末 4 天 2 个工作日', trip2.days === 4 && trip2.nights === 3 && trip2.workdays === 2 && trip2.weekends === 2);
  const trip3 = tripDays('2026-12-07', '2026-12-07');
  ok('出差：当天往返为 1 天 0 晚', trip3.days === 1 && trip3.nights === 0);
  const trip4 = tripDays('2026-12-11', '2026-12-07');
  ok('出差：返回早于出发判为无效', trip4.valid === false);
  const trip5 = tripDays('2026-12-07', '2026-12-11', 'half');
  ok('出差：首尾半天按 4 天计', trip5.valid && trip5.days === 4 && trip5.half === true);
  ok('出差：半天模式仍是 4 晚 5 个工作日', trip5.nights === 4 && trip5.workdays === 5);
  const trip6 = tripDays('2026-12-07', '2026-12-07', 'half');
  ok('出差：半天模式同日往返按 1 天', trip6.days === 1 && trip6.nights === 0);

  const te1 = tripEstimate(trip1, 100, 350);
  ok('出差补贴：日补按天数、住宿按晚数', te1.dayPay === 500 && te1.hotelPay === 1400 && te1.total === 1900);
  const te2 = tripEstimate(trip1, 0, 0);
  ok('出差补贴：标准为 0 时合计为 0', te2.total === 0);
  const te3 = tripEstimate(trip1, 100, 350, 800);
  ok('出差补贴：交通费计入合计', te3.transport === 800 && te3.total === 2700);
  const te4 = tripEstimate(trip2, 100, 350, 0, 'workday');
  ok('出差补贴：按工作日计费只用工作日', te4.paidDays === 2 && te4.dayPay === 200 && te4.byWorkday === true);
  ok('出差补贴：无效行程不估算', tripEstimate(trip4, 100, 350) === null);
}

/* ---------------- 坐标 / 椭球 / 东北天 ---------------- */
{
  const {
    ELLIPSOIDS,
    geodeticToEcef,
    ecefToGeodetic,
    geodeticToEnu,
    enuToGeodetic,
    enuToPolar,
    geocentricRadius,
    parseAngle,
    formatDms,
    formatAngle,
    isValidGeodetic,
  } = await load('js/data/coords.js');

  const wgs = ELLIPSOIDS.wgs84;
  ok('坐标：WGS84 长半轴', near(wgs.a, 6378137, 1e-12));
  ok('坐标：WGS84 短半轴', near(wgs.b, 6356752.314245, 1e-6), String(wgs.b));
  ok('坐标：WGS84 第一偏心率平方', near(wgs.e2, 0.00669437999014, 1e-12));

  const eq = geodeticToEcef({ lat: 0, lon: 0, h: 0 }, wgs);
  ok('坐标：赤道本初子午线', near(eq.x, wgs.a, 1e-9) && near(eq.y, 0, 1e-9) && near(eq.z, 0, 1e-9));

  const pole = geodeticToEcef({ lat: 90, lon: 0, h: 0 }, wgs);
  ok('坐标：北极点', near(pole.z, wgs.b, 1e-6) && near(pole.x, 0, 1e-6));

  const p = { lat: 39.9042, lon: 116.4074, h: 50 };
  const e = geodeticToEcef(p, wgs);
  const back = ecefToGeodetic(e, wgs);
  ok(
    '坐标：北京往返一致',
    near(back.lat, p.lat, 1e-12) && near(back.lon, p.lon, 1e-12) && near(back.h, p.h, 1e-6),
    JSON.stringify(back),
  );
  ok('坐标：地心距等于 XYZ 模长', near(geocentricRadius(e), Math.hypot(e.x, e.y, e.z), 1e-12));

  const o = { lat: 39.9042, lon: 116.4074, h: 50 };
  const enu0 = geodeticToEnu(o, o, wgs);
  ok('坐标：原点 ENU 为零', near(enu0.e, 0, 1e-9) && near(enu0.n, 0, 1e-9) && near(enu0.u, 0, 1e-9));

  const north = geodeticToEnu({ lat: o.lat + 0.01, lon: o.lon, h: o.h }, o, wgs);
  ok('坐标：正北方向 N > 0 且 E ≈ 0', north.n > 1100 && Math.abs(north.e) < 1e-6, JSON.stringify(north));

  const rt = enuToGeodetic(north, o, wgs);
  ok(
    '坐标：ENU 往返一致',
    near(rt.lat, o.lat + 0.01, 1e-10) && near(rt.lon, o.lon, 1e-10) && near(rt.h, o.h, 1e-6),
    JSON.stringify(rt),
  );

  const kmNorth = enuToGeodetic({ e: 0, n: 1000, u: 0 }, o, wgs);
  const kmBack = geodeticToEnu(kmNorth, o, wgs);
  ok(
    '坐标：小课堂正北 1 km 示例',
    near(kmBack.n, 1000, 1e-6) &&
      Math.abs(kmBack.e) < 1e-6 &&
      near(kmNorth.lat - o.lat, 0.009, 1e-3),
    JSON.stringify(kmBack),
  );

  const polar = enuToPolar({ e: 3, n: 4, u: 12 });
  ok(
    '坐标：ENU 极坐标',
    near(polar.horizontal, 5) &&
      near(polar.slant, 13) &&
      near(polar.azimuth, (Math.atan2(3, 4) * 180) / Math.PI) &&
      near(polar.elevation, (Math.atan2(12, 5) * 180) / Math.PI),
  );

  ok('坐标：十进制度解析', near(parseAngle('39.9075'), 39.9075) && near(parseAngle('-116.4'), -116.4));
  ok(
    '坐标：度分秒解析',
    near(parseAngle('39°54′27″N'), 39.9075, 1e-12) && near(parseAngle('116 23 27.6 E'), 116.391, 1e-12),
    String(parseAngle('39°54′27″N')),
  );
  ok('坐标：南纬西经为负', parseAngle('39°54′27″S') < 0 && parseAngle('116°23′27.6″W') < 0);
  ok(
    '坐标：角度格式化',
    formatDms(39.9075, 'lat') === '39°54′27.00″N' && formatAngle(-116.391, 'lon', 3) === '116.391°W',
    formatDms(39.9075, 'lat'),
  );
  ok(
    '坐标：范围校验',
    isValidGeodetic({ lat: 39, lon: 116, h: 0 }) &&
      !isValidGeodetic({ lat: 91, lon: 0, h: 0 }) &&
      !isValidGeodetic({ lat: 0, lon: 181, h: 0 }),
  );

  const cgcs = ELLIPSOIDS.cgcs2000;
  const diff = Math.abs(geodeticToEcef(p, wgs).x - geodeticToEcef(p, cgcs).x);
  ok('坐标：WGS84 与 CGCS2000 差异在毫米级', diff < 0.01, `${diff} m`);
}

/* ---------------- 汇率对比数学 ---------------- */
{
  const { compareRates, pairChange } = await load('js/data/snapshot.js');

  const a = { USD: 1, CNY: 7, EUR: 0.9, JPY: 150 };
  const b = { USD: 1, CNY: 7.7, EUR: 0.9, JPY: 165 };
  const { common, usdChanges } = compareRates(a, b);

  ok('对比：共同货币数量', common.length === 4, `实际 ${common.length}`);
  const cny = usdChanges.find((x) => x.code === 'CNY');
  ok('对比：CNY 相对美元贬值 9.09%', near(cny.pct, (7 / 7.7 - 1) * 100, 1e-12), String(cny?.pct));
  const eur = usdChanges.find((x) => x.code === 'EUR');
  ok('对比：汇率未变的货币为 0%', near(eur.pct, 0, 1e-12));
  ok('对比：结果不含美元自身', !usdChanges.some((x) => x.code === 'USD'));
  ok('对比：非正汇率被排除', (() => {
    const r = compareRates({ USD: 1, CNY: 0 }, { USD: 1, CNY: 7 });
    return r.common.length === 1 && !r.common.includes('CNY');
  })());

  const usdToCny = pairChange({ rates: a }, { rates: b }, 'USD', 'CNY');
  ok('对比：USD→CNY 升值 10%', near(usdToCny.pct, 10, 1e-12), String(usdToCny?.pct));
  const cnyToUsd = pairChange({ rates: a }, { rates: b }, 'CNY', 'USD');
  ok('对比：CNY→USD 为负变动', cnyToUsd.pct < 0 && near(cnyToUsd.pct, ((1 / 7.7) / (1 / 7) - 1) * 100, 1e-12));
  ok('对比：缺少货币返回 null', pairChange({ rates: a }, { rates: b }, 'CNY', 'GBP') === null);
}

/* ---------------- 单位 ---------------- */
{
  const { CATEGORIES, byId, convert, factorOf, SI_PREFIXES } = await load('js/data/units.js');

  ok('单位：类别数量为 14', CATEGORIES.length === 14, `实际 ${CATEGORIES.length}`);
  ok('单位：类别 id 唯一', new Set(CATEGORIES.map((c) => c.id)).size === CATEGORIES.length);
  ok('单位：SI 前缀降序且指数唯一', SI_PREFIXES.every((p, i) => i === 0 || p.exp < SI_PREFIXES[i - 1].exp));

  let totalUnits = 0;
  let baseOk = true;
  let factorOk = true;
  let roundTripOk = true;
  let reciprocalOk = true;

  for (const c of CATEGORIES) {
    totalUnits += c.units.length;
    if (!c.units.some((u) => u.symbol === c.base)) baseOk = false;
    for (const u of c.units) {
      if (!u.id || !u.symbol || !isFinite(u.factor) || u.factor <= 0) factorOk = false;
    }
    // 任意两个单位往返换算
    for (const a of c.units) {
      for (const b of c.units) {
        const v = 12.345;
        const out = convert(c, v, a.id, b.id);
        const back = convert(c, out, b.id, a.id);
        if (!near(back, v, 1e-10)) roundTripOk = false;
      }
    }
    if (!c.affine) {
      for (const a of c.units) {
        for (const b of c.units) {
          if (!near(factorOf(c, a.id, b.id) * factorOf(c, b.id, a.id), 1, 1e-12)) reciprocalOk = false;
        }
      }
    }
  }

  ok('单位：总量 ≥ 150', totalUnits >= 150, `实际 ${totalUnits}`);
  ok('单位：每个类别的基准单位存在', baseOk);
  ok('单位：因子均为正有限数', factorOk);
  ok('单位：任意单位往返换算可还原', roundTripOk);
  ok('单位：线性因子互为倒数', reciprocalOk);

  ok('单位：1 丈 = 10 尺', near(convert(byId.length, 1, 'zhang', 'chi'), 10, 1e-12));
  ok('单位：1 tf = 1000 kgf', near(convert(byId.force, 1, 'tf', 'kgf'), 1000, 1e-12));
  ok('单位：1 PB = 1000 TB', near(convert(byId.data, 1, 'PB', 'TB'), 1000, 1e-12));
  ok('单位：1 汤匙 = 3 茶匙', near(convert(byId.volume, 1, 'tbsp', 'tsp'), 3, 1e-12));
  ok('单位：1 hPa = 100 Pa', near(convert(byId.pressure, 1, 'hPa', 'Pa'), 100, 1e-12));

  const t = byId.temperature;
  ok('温度：0 °C = 32 °F', near(convert(t, 0, 'C', 'F'), 32, 1e-12));
  ok('温度：100 °C = 212 °F', near(convert(t, 100, 'C', 'F'), 212, 1e-12));
  ok('温度：0 °C = 273.15 K', near(convert(t, 0, 'C', 'K'), 273.15, 1e-12));
  ok('温度：−40 °C = −40 °F', near(convert(t, -40, 'C', 'F'), -40, 1e-12));
  ok('温度：0 K = −273.15 °C', near(convert(t, 0, 'K', 'C'), -273.15, 1e-12));
  ok('温度：仿射变换无单一比例因子', Number.isNaN(factorOf(t, 'C', 'F')));

  const len = byId.length;
  ok('长度：1 ft = 0.3048 m', near(convert(len, 1, 'ft', 'm'), 0.3048, 1e-12));
  ok('长度：1 mi = 1609.344 m', near(convert(len, 1, 'mi', 'm'), 1609.344, 1e-12));
}

/* ---------------- 开发工具 ---------------- */
{
  const dev = await load('js/data/dev.js');

  ok('开发：工具数量为 9', dev.DEV_TOOLS.length === 9, `实际 ${dev.DEV_TOOLS.length}`);
  ok('开发：工具 id 唯一', new Set(dev.DEV_TOOLS.map((t) => t.id)).size === dev.DEV_TOOLS.length);
  ok('开发：0x 前缀自动识别', dev.parseInteger('0xff', 0) === 255n);
  ok('开发：负二进制解析', dev.parseInteger('-0b1010', 0) === -10n);
  ok('开发：十六进制格式化', dev.formatInteger(255n, 16) === 'FF');
  ok('开发：AND 位运算', dev.bitOp(12n, 10n, 'AND') === 8n);
  ok('开发：左移 1<<4', dev.bitOp(1n, 4n, 'SHL') === 16n);
  ok('开发：非法数字给出错误', (() => {
    try {
      dev.parseInteger('12z', 10);
      return false;
    } catch {
      return true;
    }
  })());

  const pretty = dev.jsonTransform('{"a":1,"b":[2,3]}', 'pretty');
  ok('JSON：格式化成功', pretty.ok && pretty.out.includes('\n  "a": 1'));
  ok('JSON：压缩结果', dev.jsonTransform('{ "a": 1 }', 'minify').out === '{"a":1}');
  const sorted = dev.jsonTransform('{"b":1,"a":{"d":2,"c":3}}', 'sort');
  ok('JSON：递归键排序', sorted.ok && Object.keys(JSON.parse(sorted.out).a).join(',') === 'c,d');
  ok('JSON：非法输入返回错误', dev.jsonTransform('{a:1}', 'pretty').ok === false);

  const b64 = dev.base64Encode('你好 👋');
  ok('编码：Base64 中文往返', dev.base64Decode(b64) === '你好 👋');
  ok('编码：URL 往返', decodeURIComponent(encodeURIComponent('a b&c=中')) === 'a b&c=中');

  const names = dev.caseVariants('helloWorld demo');
  const pick = (id) => names.find((n) => n.id === id)?.value;
  ok('命名：camelCase', pick('camel') === 'helloWorldDemo');
  ok('命名：snake_case', pick('snake') === 'hello_world_demo');
  ok('命名：kebab-case', pick('kebab') === 'hello-world-demo');
  const ts = dev.parseTimestamp('1700000000', 'auto');
  ok('时间：秒自动识别', ts === 1700000000000);
  ok('时间：ISO 输出', dev.timestampInfo(ts).iso === '2023-11-14T22:13:20.000Z');
  ok('时间：非法日期报错', (() => {
    try {
      dev.parseTimestamp('not-a-date', 'auto');
      return false;
    } catch {
      return true;
    }
  })());

  const re = dev.runRegex('a+', 'g', 'aa b aaa');
  ok('正则：命中数量', re.ok && re.matches.length === 2);
  ok('正则：非法模式返回错误', dev.runRegex('(', '', 'x').ok === false);
  ok('UUID：v4 格式', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(dev.uuidV4()));

  const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const jwtHeader = b64u({ alg: 'HS256', typ: 'JWT' });
  const jwtPayload = b64u({ sub: 'u1', name: '中文', iat: 1700000000, exp: 1700003600 });
  const decoded = dev.decodeJwt(`${jwtHeader}.${jwtPayload}.sig`, 1700000000 * 1000);
  ok(
    'JWT：解出 Header / Payload',
    decoded.alg === 'HS256' && decoded.typ === 'JWT' && decoded.payload.name === '中文' && decoded.signature === 'sig',
  );
  ok('JWT：未过期判定与剩余秒数', decoded.expired === false && decoded.secondsLeft === 3600);
  ok('JWT：过期判定', dev.decodeJwt(`${jwtHeader}.${jwtPayload}.sig`, 1700003600 * 1000).expired === true);
  ok('JWT：nbf 未生效判定', dev.decodeJwt(`${jwtHeader}.${b64u({ nbf: 1700000100 })}.`, 1700000000 * 1000).notYetValid === true);
  ok('JWT：容忍 Bearer 前缀与空签名', dev.decodeJwt(`Bearer ${jwtHeader}.${jwtPayload}.`, 1700000000 * 1000).payload.sub === 'u1');
  ok('JWT：非法段数报错', (() => {
    try {
      dev.decodeJwt('abc.def', 0);
      return false;
    } catch {
      return true;
    }
  })());
  ok('JWT：非 JSON 载荷报错', (() => {
    try {
      dev.decodeJwt(`${jwtHeader}.${Buffer.from('not-json').toString('base64url')}.sig`, 0);
      return false;
    } catch {
      return true;
    }
  })());
}

/* ---------------- 表达式 ---------------- */
{
  const { compile, tryCompile } = await load('js/expr.js');

  ok('表达式：隐式乘法 2x', near(compile('2x')({ x: 3 }), 6));
  ok('表达式：常量 π 与变量相邻 πx', near(compile('πx')({ x: 2 }), Math.PI * 2));
  ok('表达式：幂运算右结合 2^3^2', compile('2^3^2')() === 512);
  ok('表达式：−x² 按 −(x²) 解析', compile('-x^2')({ x: 3 }) === -9);
  ok('表达式：函数调用 sin(0)', compile('sin(0)')() === 0);
  ok('表达式：括号隐式乘法 2(x+1)', compile('2(x+1)')({ x: 2 }) === 6);
  ok('表达式：1/0 返回 Infinity 而不抛错', compile('1/0')() === Infinity);

  const unknown = tryCompile('y + 1');
  ok('表达式：未知变量给出错误', Boolean(unknown.error), JSON.stringify(unknown));
  const bareFn = tryCompile('sin');
  ok('表达式：裸函数名给出错误', Boolean(bareFn.error), JSON.stringify(bareFn));
  const good = tryCompile('sqrt(x)');
  ok('表达式：合法表达式可编译', Boolean(good.fn) && near(good.fn({ x: 9 }), 3));
}

/* ---------------- 数值输入与全局搜索 ---------------- */
{
  const { parseNumeric } = await load('js/expr.js');

  ok('输入：算式 1000*1.05', near(parseNumeric('1000*1.05'), 1050));
  ok('输入：千分位 1,234.5', near(parseNumeric('1,234.5'), 1234.5));
  ok('输入：分数 1/3', near(parseNumeric('1/3'), 1 / 3, 1e-15));
  ok('输入：全角符号 2×3', near(parseNumeric('2×3'), 6));
  ok('输入：非法输入返回 NaN', Number.isNaN(parseNumeric('abc')));
  ok('输入：空串返回 NaN', Number.isNaN(parseNumeric('   ')));
  ok('输入：指数 1e3', near(parseNumeric('1e3'), 1000));
}
{
  const { buildSearchIndex } = await load('js/ui/search.js');
  const { RATES } = await load('js/data/currencies.js');
  const { CATEGORIES } = await load('js/data/units.js');
  const { DEV_TOOLS } = await load('js/data/dev.js');
  const { FORMULAS } = await load('js/data/formulas.js');

  const idx = buildSearchIndex();
  const keys = new Set(idx.map((i) => i.key));
  const unitCount = CATEGORIES.reduce((n, c) => n + c.units.length, 0);

  ok('搜索：五类条目齐全', ['tool', 'dev', 'currency', 'unit', 'formula'].every((t) => idx.some((i) => i.type === t)));
  ok('搜索：每种货币都有条目', Object.keys(RATES).every((c) => keys.has(`currency:${c}`)));
  ok('搜索：每个单位都有条目', idx.filter((i) => i.type === 'unit').length === unitCount, `${idx.filter((i) => i.type === 'unit').length}/${unitCount}`);
  ok('搜索：每个开发工具都有条目', DEV_TOOLS.every((t) => keys.has(`dev:${t.id}`)));
  ok('搜索：每个公式都有条目', FORMULAS.every((f) => keys.has(`formula:${f.id}`)));
  ok('搜索：条目标签与跳转目标完整', idx.every((i) => i.label && i.tab && i.key));
  ok('搜索：坐标工具可搜索', keys.has('tool:coords'));
  ok('搜索：贷款工具可搜索', keys.has('tool:loan'));
  ok('搜索：投资工具可搜索', keys.has('tool:invest'));
}
{
  const { TOOLS, TOOL_GROUPS, TOOL_BY_ID, toolHref, toolEntry, resolveToolEntry, PINNED_MAX } = await load('js/data/tools.js');
  const ids = TOOLS.map((t) => t.id);

  ok('工具注册表：共 10 个工具', TOOLS.length === 10);
  ok('工具注册表：id 唯一', new Set(ids).size === TOOLS.length);
  ok('工具注册表：名称与图标齐全', TOOLS.every((t) => t.name && t.short && t.desc && t.icon));
  ok('工具注册表：每个工具都归属已知分组', TOOLS.every((t) => TOOL_GROUPS.some((g) => g.id === t.group)));
  ok('工具注册表：每个工具都有 hash 跳转', TOOLS.every((t) => /^#\/[a-z]+/.test(toolHref(t))));
  ok(
    '工具注册表：生活四件套折叠到 life',
    ['discount', 'loan', 'dates', 'coords'].every((id) => TOOL_BY_ID.get(id)?.route === 'life'),
  );
  ok('工具注册表：开发工具独立路由', TOOL_BY_ID.get('dev')?.route === 'dev');
  ok('工具注册表：投资工具使用隐藏路由', TOOL_BY_ID.get('invest')?.route === 'invest');
  ok('工具注册表：每个工具入口都有链接', TOOLS.every((t) => toolEntry(t).href.startsWith('#/')));
  ok('工具注册表：开发子工具可解析', resolveToolEntry('dev:uuid')?.href === '#/dev?tool=uuid');
  ok('工具注册表：顶层工具可解析', resolveToolEntry('currency')?.href === '#/currency');
  ok('工具注册表：未知条目返回空', resolveToolEntry('nope') === null && resolveToolEntry('dev:nope') === null);
  ok('工具注册表：置顶容量为 8', PINNED_MAX === 8);
}
{
  const { parseRoute, routeHash, DEFAULT_TAB, LEGACY_LIFE_IDS } = await load('js/routes.js');
  const ids = new Set(['home', 'currency', 'units', 'science', 'dev', 'life', 'measure', 'invest']);
  const p = (hash) => parseRoute(hash, ids);

  ok('路由：默认入口为首页', DEFAULT_TAB === 'home');
  ok('路由：空 hash 落到首页', p('').id === 'home');
  ok('路由：井号根落到首页', p('#/').id === 'home');
  ok('路由：无斜杠 hash 可解析', p('#currency').id === 'currency');
  ok('路由：未知路由回退首页', p('#/wat?x=1').id === 'home' && p('#/wat?x=1').params.x === '1');
  ok('路由：查询参数原样保留', (() => {
    const r = p('#/currency?from=CNY&to=JPY');
    return r.id === 'currency' && r.params.from === 'CNY' && r.params.to === 'JPY';
  })());
  ok('路由：参数解码与加号空格', (() => {
    const r = p('#/units?cat=length&note=a%20b&q=x+y');
    return r.params.note === 'a b' && r.params.q === 'x y';
  })());
  ok('路由：重复参数以后值为准', p('#/units?x=1&x=2').params.x === '2');
  ok('路由：开发子工具参数', p('#/dev?tool=uuid').id === 'dev' && p('#/dev?tool=uuid').params.tool === 'uuid');
  ok('路由：生活工具参数', p('#/life?tool=loan').id === 'life' && p('#/life?tool=loan').params.tool === 'loan');
  ok('路由：旧链接折叠到生活容器', (() => {
    return LEGACY_LIFE_IDS.every((id) => {
      const r = p(`#/${id}?a=1`);
      return r.id === 'life' && r.params.tool === id && r.params.a === '1';
    });
  })());
  ok('路由：旧折扣链接保留金额参数', (() => {
    const r = p('#/discount?price=32&zhe=6&cap=60');
    return r.id === 'life' && r.params.tool === 'discount' && r.params.price === '32' && r.params.zhe === '6';
  })());
  ok('路由：隐藏测量路由有效', p('#/measure').id === 'measure');
  ok('路由：隐藏投资路由与 tab 参数有效', p('#/invest?tab=dca').id === 'invest' && p('#/invest?tab=dca').params.tab === 'dca');
  ok('路由：routeHash 生成规范链接', routeHash('home') === '#/home' && routeHash('dev', { tool: 'uuid' }) === '#/dev?tool=uuid');
  ok('路由：routeHash 与 parseRoute 往返一致', (() => {
    const hash = routeHash('life', { tool: 'loan', q: 'a b' });
    const r = p(hash);
    return hash === '#/life?tool=loan&q=a+b' && r.id === 'life' && r.params.q === 'a b';
  })());
}

/* ---------------- 投资账本 / 定投 / 再平衡 ---------------- */
{
  const inv = await load('js/data/invest.js');

  ok('投资：日期校验接受闰日', inv.isValidISODate('2024-02-29'));
  ok('投资：日期校验拒绝非法日期', !inv.isValidISODate('2023-02-29') && !inv.isValidISODate('2024-13-01'));

  const tx = (date, type, shares, price, fee = 0, amount = 0) => ({
    date, type, market: 'fund', code: '000001', name: '示例基金', shares, price, fee, amount,
  });

  const base = inv.normalizeLedger({
    transactions: [
      tx('2024-01-01', 'buy', 1000, 1, 0),
      tx('2024-06-01', '买入', 1000, 1.2, 0),
      tx('2024-12-01', '分红', 0, 0, 0, 50),
      tx('2025-01-01', 'sell', 500, 1.5, 0),
      { date: '坏日期', type: 'buy', code: 'X', shares: 1, price: 1 },
      { date: '2024-01-01', type: 'buy', code: '', shares: 1, price: 1 },
    ],
  });
  ok('投资：账本过滤坏行', base.transactions.length === 4, `实际 ${base.transactions.length}`);
  ok('投资：中文类型归一化', base.transactions[1].type === 'buy' && base.transactions[2].type === 'dividend');

  let ledger = inv.setPrice(base, '000001', 1.4, '2025-01-02');
  const sum = inv.portfolioSummary(ledger, '2025-01-02');
  ok('投资：持仓份额与成本', near(sum.positions[0].shares, 1500) && near(sum.positions[0].cost, 1650));
  ok('投资：平均成本', near(sum.positions[0].avgCost, 1.1));
  ok('投资：市值与未实现盈亏', near(sum.totalMarketValue, 2100) && near(sum.unrealized, 450));
  ok('投资：已实现盈亏与分红', near(sum.realized, 200) && near(sum.dividends, 50));
  ok('投资：总盈亏 = 已实现 + 分红 + 未实现', near(sum.totalPnl, 700));
  ok('投资：持仓占比为 100%', near(sum.positions[0].weight, 100));
  ok('投资：XIRR 可计算且为正', Number.isFinite(sum.xirr) && sum.xirr > 0, String(sum.xirr));

  const soldAll = inv.addTransaction(ledger, tx('2025-02-01', 'sell', 1500, 1.5, 0));
  ok('投资：卖出全部持仓成功', soldAll.ok && soldAll.ledger.transactions.length === 5);
  const soldSum = inv.portfolioSummary(soldAll.ledger, '2025-02-01');
  ok('投资：清仓后无持仓', soldSum.positions.length === 0 && near(soldSum.totalMarketValue, 0));
  ok('投资：清仓后已实现盈亏累计', near(soldSum.realized, 800) && near(soldSum.totalPnl, 850));

  const oversell = inv.addTransaction(ledger, tx('2025-02-01', 'sell', 2000, 1.5));
  ok('投资：拒绝超卖', !oversell.ok && /超过当前持仓/.test(oversell.error));

  ok('投资：XIRR 对单边现金流返回 null', inv.xirrPercent([{ date: '2024-01-01', amount: -100 }]) === null);
  const x = inv.xirrPercent([
    { date: '2024-01-01', amount: -1000 },
    { date: '2025-01-01', amount: 1100 },
  ]);
  ok('投资：XIRR 接近 10%', x > 9 && x < 11, String(x));

  const flat = inv.dcaProjection({ monthly: 1000, years: 1, annualRate: 0, feeRate: 0 });
  ok('定投：零收益等于累计投入', near(flat.balance, 12000) && near(flat.contributed, 12000) && near(flat.gain, 0));
  ok('定投：年度节点为 1 个', flat.rows.length === 1 && near(flat.rows[0].year, 1));
  const growth = inv.dcaProjection({ monthly: 1000, years: 1, annualRate: 12, feeRate: 0 });
  const annuity = 1000 * ((1.01 ** 12 - 1) / 0.01);
  ok('定投：月末复利公式可复算', near(growth.balance, annuity, 1e-6), `${growth.balance} vs ${annuity}`);
  const fee = inv.dcaProjection({ monthly: 1000, years: 1, annualRate: 0, feeRate: 1 });
  ok('定投：申购费从每期扣除', near(fee.balance, 11880) && near(fee.paidFees, 120));

  const plan = inv.rebalancePlan(
    [
      { code: 'A', name: '甲', marketValue: 600 },
      { code: 'B', name: '乙', marketValue: 400 },
    ],
    { A: 50, B: 50 },
    5,
  );
  ok('再平衡：目标合计有效', plan.valid && near(plan.targetTotal, 100));
  ok('再平衡：卖出超配资产', plan.rows[0].action === 'sell' && near(plan.rows[0].amount, 100));
  ok('再平衡：买入低配资产', plan.rows[1].action === 'buy' && near(plan.rows[1].amount, 100));
  ok('再平衡：换手金额合计', near(plan.buyTotal, 100) && near(plan.sellTotal, 100) && near(plan.turnover, 200));
  ok('再平衡：阈值内建议持有', inv.rebalancePlan([{ code: 'A', marketValue: 51 }, { code: 'B', marketValue: 49 }], { A: 50, B: 50 }, 5).rows.every((r) => r.action === 'hold'));
  ok('再平衡：目标超过 100% 标记无效', !inv.rebalancePlan([{ code: 'A', marketValue: 50 }, { code: 'B', marketValue: 50 }], { A: 100, B: 100 }).valid);

  const csv = inv.transactionsToCsv(ledger.transactions);
  ok('投资 CSV：包含稳定表头', csv.startsWith('date,type,market,code,name,shares,price,fee,amount,note'));
  const parsed = inv.parseLedgerCsv(csv);
  ok('投资 CSV：导出后可再次导入', parsed.ok && parsed.transactions.length === 4);
  ok('投资 CSV：往返保留份额与价格', parsed.ok && near(parsed.transactions[0].shares, 1000) && near(parsed.transactions[1].price, 1.2));
  const chinese = inv.parseLedgerCsv('日期,类型,代码,名称,份额,净值,手续费\n2024-01-01,买入,000002,示例,100,2.5,0.25');
  ok('投资 CSV：接受中文表头', chinese.ok && chinese.transactions[0].code === '000002' && near(chinese.transactions[0].fee, 0.25));
  ok('投资 CSV：缺少必要表头时报错', !inv.parseLedgerCsv('foo,bar\n1,2').ok);
  ok('投资 CSV：引号与逗号可解析', (() => {
    const r = inv.parseLedgerCsv('date,type,code,name,shares,price\n2024-01-01,buy,000003,"甲,乙",100,1');
    return r.ok && r.transactions[0].name === '甲,乙';
  })());
  const merged = inv.mergeTransactions(ledger, parsed.transactions);
  ok('投资 CSV：合并时按签名去重', merged.transactions.length === ledger.transactions.length);
  ok('投资：超卖账本校验', !inv.validateLedger({ transactions: [tx('2024-01-01', 'buy', 10, 1), tx('2024-01-02', 'sell', 20, 1)] }).ok);
  ok('投资：未超卖账本校验通过', inv.validateLedger(ledger).ok);
}

/* ---------------- 版本号单一来源 ---------------- */
{
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(await readFile(join(ROOT, 'package-lock.json'), 'utf8'));
  const sw = await readFile(join(APP, 'sw.js'), 'utf8');
  const versionJs = await readFile(join(APP, 'js/version.js'), 'utf8');
  const gradle = await readFile(join(ROOT, 'android/app/build.gradle'), 'utf8');
  const version = String(pkg.version || '');
  const parts = version.split('.').map(Number);
  const versionCode = parts[0] * 1000000 + parts[1] * 1000 + parts[2];

  ok('版本：package.json 使用语义化版本', /^\d+\.\d+\.\d+$/.test(version));
  ok('版本：package-lock 与 package.json 一致', lock.version === version && lock.packages?.['']?.version === version);
  ok('版本：Service Worker 缓存名与版本一致', sw.includes(`const VERSION = 'mybench-v${version}';`));
  ok('版本：APP_VERSION 与 package.json 一致', versionJs.includes(`APP_VERSION = '${version}'`));
  ok('版本：Android versionName 与 package.json 一致', gradle.includes(`versionName "${version}"`));
  ok('版本：Android versionCode 与语义化版本一致', gradle.includes(`versionCode ${versionCode}`));
}

/* ---------------- PWA 资产一致性 ---------------- */
{
  const manifest = JSON.parse(await readFile(join(APP, 'manifest.webmanifest'), 'utf8'));
  const sw = await readFile(join(APP, 'sw.js'), 'utf8');
  const coreBlock = /const CORE = \[([\s\S]*?)\];/.exec(sw)?.[1] || '';
  const core = [...coreBlock.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  const coreSet = new Set(core);

  const icons = manifest.icons.map((i) => i.src.replace(/^\.\//, ''));
  ok('PWA：manifest 引用的图标都在缓存清单', icons.every((p) => coreSet.has(p)), icons.filter((p) => !coreSet.has(p)).join(', '));
  ok('PWA：样式与入口在缓存清单', ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js'].every((p) => p === 'sw.js' || coreSet.has(p)));

  const tabs = ['home', 'currency', 'units', 'science', 'dev', 'life'];
  const shortcuts = Array.isArray(manifest.shortcuts) ? manifest.shortcuts : [];
  ok('PWA：四个常用快捷方式齐全', shortcuts.length === 4);
  ok(
    'PWA：快捷方式指向有效 hash 路由',
    shortcuts.every((s) => tabs.some((t) => String(s.url || '').includes(`#/${t}`))),
  );

  ok('PWA：manifest 有稳定 id', manifest.id === './index.html');
  const shots = Array.isArray(manifest.screenshots) ? manifest.screenshots : [];
  ok(
    'PWA：安装页截图已声明',
    shots.length >= 1 && shots.every((s) => s.src && /^\d+x\d+$/.test(s.sizes || '') && s.type),
  );
  ok('PWA：安装页首图展示首页全部工具', shots[0]?.src === 'screenshots/home.jpg');
  for (const s of shots) {
    const info = await stat(join(APP, s.src)).catch(() => null);
    if (!info?.isFile()) failures.push(`PWA：截图缺失 ${s.src}`);
  }

  const html = await readFile(join(APP, 'index.html'), 'utf8');
  ok('PWA：允许双指缩放', !/user-scalable=no|maximum-scale=1/.test(html));

  const walk = async (dir) => {
    const out = [];
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, ent.name);
      if (ent.isDirectory()) out.push(...(await walk(p)));
      else if (ent.name.endsWith('.js')) out.push(p);
    }
    return out;
  };
  const jsFiles = (await walk(join(APP, 'js'))).map((p) => relative(APP, p).replace(/\\/g, '/'));
  const missing = jsFiles.filter((p) => !coreSet.has(p));
  ok('PWA：所有脚本都在缓存清单', missing.length === 0, missing.join(', '));

  for (const p of [...icons, ...jsFiles]) {
    const info = await stat(join(APP, p)).catch(() => null);
    if (!info?.isFile()) failures.push(`PWA：文件缺失 ${p}`);
  }
  pass++;
}

/* ---------------- README 自检数量与实测一致 ---------------- */
{
  const readme = await readFile(join(ROOT, 'README.md'), 'utf8');
  const claimed = /(\d+)\s*项自检/.exec(readme)?.[1];
  if (String(pass) !== claimed) {
    failures.push(`README 自检数量与实测不一致：README ${claimed ?? '未声明'}，实际 ${pass}`);
  }
}

/* ---------------- 汇总 ---------------- */
console.log('');
console.log(`  MyBench 自检 — ${pass} 项通过，${failures.length} 项失败`);
if (failures.length) {
  console.log('');
  for (const f of failures) console.log(`  ✗ ${f}`);
  console.log('');
  process.exitCode = 1;
} else {
  console.log('  ✓ 数据、换算、表达式与离线资产均一致');
  console.log('');
}
