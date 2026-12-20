/* ============================================================
 * 内置离线汇率快照
 * ------------------------------------------------------------
 * 数值含义：1 USD 可兑换的该货币数量。
 * 数据为静态参考快照，仅用于演示换算逻辑，不构成交易依据。
 * ============================================================ */

export const SNAPSHOT = {
  base: 'USD',
  date: '2026-12-09',
  label: '内置离线快照',
  note:
    '汇率随时波动，本快照取自 2026 年 12 月 9 日的公开中间价（ExchangeRate-API），' +
    '仅用于展示换算算法，不可用于实际交易、结算或财务决策。',
  precision: 6,
};

/** 1 USD = ? （货币代码 → 数量） */
export const RATES = {
  USD: 1,
  EUR: 0.920685,
  CNY: 6.68494,
  JPY: 160.662,
  GBP: 0.768903,
  HKD: 7.83155,
  KRW: 1318.9,
  TWD: 32.9665,
  SGD: 1.29313,
  AUD: 1.52106,
  CAD: 1.42507,
  CHF: 0.855539,
  NZD: 1.84881,
  SEK: 10.3492,
  NOK: 9.86472,
  DKK: 6.88761,
  PLN: 4.09836,
  CZK: 22.5422,
  HUF: 339.325,
  RUB: 83.5443,
  TRY: 51.0787,
  INR: 92.674,
  THB: 33.8517,
  MYR: 4.14325,
  IDR: 18370,
  PHP: 64.1826,
  VND: 26005.8,
  AED: 3.6725,
  SAR: 3.75,
  QAR: 3.64,
  ILS: 3.26747,
  EGP: 53.9759,
  ZAR: 17.4299,
  NGN: 1364.29,
  KES: 130.184,
  BRL: 5.72925,
  MXN: 19.8809,
  ARS: 1619.08,
  CLP: 1028.82,
  COP: 3509.31,
  PEN: 3.47153,
};

/** 展示用元信息 */
export const META = {
  USD: { name: '美元', symbol: '$', flag: '🇺🇸', region: '美国' },
  EUR: { name: '欧元', symbol: '€', flag: '🇪🇺', region: '欧元区' },
  CNY: { name: '人民币', symbol: '¥', flag: '🇨🇳', region: '中国' },
  JPY: { name: '日元', symbol: '¥', flag: '🇯🇵', region: '日本' },
  GBP: { name: '英镑', symbol: '£', flag: '🇬🇧', region: '英国' },
  HKD: { name: '港元', symbol: 'HK$', flag: '🇭🇰', region: '中国香港' },
  KRW: { name: '韩元', symbol: '₩', flag: '🇰🇷', region: '韩国' },
  TWD: { name: '新台币', symbol: 'NT$', flag: '🇹🇼', region: '中国台湾' },
  SGD: { name: '新加坡元', symbol: 'S$', flag: '🇸🇬', region: '新加坡' },
  AUD: { name: '澳元', symbol: 'A$', flag: '🇦🇺', region: '澳大利亚' },
  CAD: { name: '加元', symbol: 'C$', flag: '🇨🇦', region: '加拿大' },
  CHF: { name: '瑞士法郎', symbol: 'Fr', flag: '🇨🇭', region: '瑞士' },
  NZD: { name: '新西兰元', symbol: 'NZ$', flag: '🇳🇿', region: '新西兰' },
  SEK: { name: '瑞典克朗', symbol: 'kr', flag: '🇸🇪', region: '瑞典' },
  NOK: { name: '挪威克朗', symbol: 'kr', flag: '🇳🇴', region: '挪威' },
  DKK: { name: '丹麦克朗', symbol: 'kr', flag: '🇩🇰', region: '丹麦' },
  PLN: { name: '波兰兹罗提', symbol: 'zł', flag: '🇵🇱', region: '波兰' },
  CZK: { name: '捷克克朗', symbol: 'Kč', flag: '🇨🇿', region: '捷克' },
  HUF: { name: '匈牙利福林', symbol: 'Ft', flag: '🇭🇺', region: '匈牙利' },
  RUB: { name: '俄罗斯卢布', symbol: '₽', flag: '🇷🇺', region: '俄罗斯' },
  TRY: { name: '土耳其里拉', symbol: '₺', flag: '🇹🇷', region: '土耳其' },
  INR: { name: '印度卢比', symbol: '₹', flag: '🇮🇳', region: '印度' },
  THB: { name: '泰铢', symbol: '฿', flag: '🇹🇭', region: '泰国' },
  MYR: { name: '马来西亚林吉特', symbol: 'RM', flag: '🇲🇾', region: '马来西亚' },
  IDR: { name: '印尼盾', symbol: 'Rp', flag: '🇮🇩', region: '印度尼西亚' },
  PHP: { name: '菲律宾比索', symbol: '₱', flag: '🇵🇭', region: '菲律宾' },
  VND: { name: '越南盾', symbol: '₫', flag: '🇻🇳', region: '越南' },
  AED: { name: '阿联酋迪拉姆', symbol: 'د.إ', flag: '🇦🇪', region: '阿联酋' },
  SAR: { name: '沙特里亚尔', symbol: '﷼', flag: '🇸🇦', region: '沙特' },
  QAR: { name: '卡塔尔里亚尔', symbol: 'ر.ق', flag: '🇶🇦', region: '卡塔尔' },
  ILS: { name: '以色列新谢克尔', symbol: '₪', flag: '🇮🇱', region: '以色列' },
  EGP: { name: '埃及镑', symbol: 'E£', flag: '🇪🇬', region: '埃及' },
  ZAR: { name: '南非兰特', symbol: 'R', flag: '🇿🇦', region: '南非' },
  NGN: { name: '尼日利亚奈拉', symbol: '₦', flag: '🇳🇬', region: '尼日利亚' },
  KES: { name: '肯尼亚先令', symbol: 'KSh', flag: '🇰🇪', region: '肯尼亚' },
  BRL: { name: '巴西雷亚尔', symbol: 'R$', flag: '🇧🇷', region: '巴西' },
  MXN: { name: '墨西哥比索', symbol: 'MX$', flag: '🇲🇽', region: '墨西哥' },
  ARS: { name: '阿根廷比索', symbol: 'AR$', flag: '🇦🇷', region: '阿根廷' },
  CLP: { name: '智利比索', symbol: 'CL$', flag: '🇨🇱', region: '智利' },
  COP: { name: '哥伦比亚比索', symbol: 'CO$', flag: '🇨🇴', region: '哥伦比亚' },
  PEN: { name: '秘鲁索尔', symbol: 'S/', flag: '🇵🇪', region: '秘鲁' },
};

/** 首页/矩阵展示的主要货币 */
export const MAJORS = ['USD', 'CNY', 'EUR', 'JPY', 'GBP', 'HKD', 'KRW', 'AUD'];

/** 常用快捷选择 */
export const QUICK = ['CNY', 'USD', 'EUR', 'JPY', 'GBP', 'HKD'];

/** 保存换算的分类；顺序即展示顺序 */
export const SAVED_GROUPS = ['常用', '旅行', '海淘', '工作', '其他'];

/** 最多保存多少组换算，兼顾持续积累与本地存储体积 */
export const MAX_SAVED = 60;

/**
 * 清洗保存的换算：校验金额与币种、统一分类与名称。
 * 同一货币对可以保存多组；只有金额、方向、名称和分类都相同时才视为重复。
 * @param {Array<{amount:number,from:string,to:string,label?:string,group?:string}>} list
 * @param {number} max
 * @returns {Array<{amount:number,from:string,to:string,label:string,group:string}>}
 */
export function sanitizeSaved(list, max = MAX_SAVED) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(list)) return out;
  for (const item of list) {
    if (out.length >= max) break;
    if (!item || typeof item !== 'object') continue;
    const from = String(item.from || '').toUpperCase();
    const to = String(item.to || '').toUpperCase();
    if (from === to || !RATES[from] || !RATES[to]) continue;
    const amount = Number(item.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const group = SAVED_GROUPS.includes(item.group) ? item.group : '常用';
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 24) : '';
    const key = `${from}>${to}>${amount}>${label}>${group}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ amount, from, to, label, group });
  }
  return out;
}

/** 1 单位 from = ? 单位 to */
export function rate(from, to) {
  const a = RATES[from];
  const b = RATES[to];
  if (!a || !b) return NaN;
  return b / a;
}

/** 计算依据：分解为「锚定基准 → 交叉」两步 */
export function explain(amount, from, to) {
  const rf = RATES[from];
  const rt = RATES[to];
  const cross = rt / rf;
  const result = amount * cross;
  const viaUSD = from !== 'USD' && to !== 'USD';
  return {
    amount,
    from,
    to,
    rf,
    rt,
    cross,
    result,
    viaUSD,
    steps: viaUSD
      ? [
          { k: '锚定', t: `快照以美元为基准：1 USD = ${rf} ${from}` },
          { k: '锚定', t: `同表查得：1 USD = ${rt} ${to}` },
          { k: '消元', t: `两式相除消去 USD：1 ${from} = ${rt} ÷ ${rf} = ${cross.toFixed(6)} ${to}` },
          { k: '求值', t: `${amount} ${from} × ${cross.toFixed(6)} = ${result.toFixed(4)} ${to}` },
        ]
      : [
          { k: '锚定', t: `快照基准货币即美元：1 USD = ${RATES[from === 'USD' ? to : from]} ${from === 'USD' ? to : from}` },
          { k: '直取', t: `1 ${from} = ${cross.toFixed(6)} ${to}（直接由基准表读取）` },
          { k: '求值', t: `${amount} ${from} × ${cross.toFixed(6)} = ${result.toFixed(4)} ${to}` },
        ],
  };
}
