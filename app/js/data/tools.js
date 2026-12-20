/* ============================================================
 * data/tools.js — 工具注册表与「最近使用」
 * ------------------------------------------------------------
 * 首页、底部导航、全局搜索共享同一份工具元数据，
 * 避免名称、分组与跳转地址在多处漂移。
 * ============================================================ */

import { store } from '../util.js';
import { DEV_TOOLS } from './dev.js';

export const TOOL_GROUPS = [
  { id: 'convert', label: '换算', desc: '货币与物理量' },
  { id: 'compute', label: '计算', desc: '科学、投资、开发与测量' },
  { id: 'life', label: '生活', desc: '折扣、贷款、日期与坐标' },
];

export const TOOLS = [
  {
    id: 'currency',
    group: 'convert',
    name: '汇率换算',
    short: '汇率',
    desc: '41 种货币、交叉汇率与手续费反算',
    icon: 'currency',
    route: 'currency',
    params: {},
    search: '货币 汇率 交叉 换算 currency exchange rate fx',
  },
  {
    id: 'units',
    group: 'convert',
    name: '单位换算',
    short: '单位',
    desc: '159 个单位、14 个类别的因子溯源',
    icon: 'units',
    route: 'units',
    params: {},
    search: '单位 长度 质量 面积 体积 温度 速度 unit',
  },
  {
    id: 'science',
    group: 'compute',
    name: '科学计算',
    short: '科学',
    desc: '函数绘图、12 个公式与量纲分析',
    icon: 'science',
    route: 'science',
    params: {},
    search: '科学 绘图 公式 量纲 表达式 science formula',
  },
  {
    id: 'invest',
    group: 'compute',
    name: '投资账本',
    short: '投资',
    desc: '基金股票持仓、盈亏、定投与再平衡',
    icon: 'invest',
    route: 'invest',
    params: {},
    search: '投资 基金 股票 持仓 盈亏 成本 定投 再平衡 组合 portfolio fund stock invest',
  },
  {
    id: 'dev',
    group: 'compute',
    name: '开发工具',
    short: '开发',
    desc: '进制、JSON、编码、哈希、正则等 8 件',
    icon: 'dev',
    route: 'dev',
    params: {},
    search: '开发 程序员 进制 json base64 hash regex uuid 时间戳 命名 developer',
  },
  {
    id: 'measure',
    group: 'compute',
    name: '测量工具',
    short: '测量',
    desc: '标尺、水平仪与仰角测距',
    icon: 'measure',
    route: 'measure',
    params: {},
    search: '测量 标尺 水平仪 测距 measure ruler level',
  },
  {
    id: 'discount',
    group: 'life',
    name: '折扣计算',
    short: '折扣',
    desc: '打折、满减、凑单与方案对比',
    icon: 'discount',
    route: 'life',
    params: { tool: 'discount' },
    search: '折扣 打折 满减 优惠 券 凑单 discount',
  },
  {
    id: 'loan',
    group: 'life',
    name: '贷款计算',
    short: '贷款',
    desc: '月供、总利息与提前还款',
    icon: 'loan',
    route: 'life',
    params: { tool: 'loan' },
    search: '贷款 月供 利息 等额本息 等额本金 loan mortgage',
  },
  {
    id: 'dates',
    group: 'life',
    name: '日期计算',
    short: '日期',
    desc: '日期间隔、工作日与年龄生日',
    icon: 'dates',
    route: 'life',
    params: { tool: 'dates' },
    search: '日期 天数 工作日 年龄 生肖 date days',
  },
  {
    id: 'coords',
    group: 'life',
    name: '坐标转换',
    short: '坐标',
    desc: 'WGS84、ECEF 与东北天互转',
    icon: 'coords',
    route: 'life',
    params: { tool: 'coords' },
    search: '坐标 经纬度 ECEF 东北天 WGS84 coords gps',
  },
];

export const TOOL_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));

/** 生成工具链接，例如 #/life?tool=loan */
export function toolHref(tool) {
  const params = new URLSearchParams(tool.params || {});
  const qs = params.toString();
  return `#/${tool.route}${qs ? `?${qs}` : ''}`;
}

export function toolsByGroup(groupId) {
  return TOOLS.filter((t) => t.group === groupId);
}

/* ---------------- 可打开条目（含开发子工具） ---------------- */

const DEV_BY_ID = new Map(DEV_TOOLS.map((t) => [t.id, t]));

/** 把顶层工具转换成统一入口，供首页、置顶与最近使用复用。 */
export function toolEntry(tool) {
  return {
    key: tool.id,
    kind: 'tool',
    name: tool.name,
    desc: tool.desc,
    icon: tool.icon,
    group: tool.group,
    href: toolHref(tool),
  };
}

/**
 * 解析一个「最近使用 / 置顶」键。
 * 支持顶层工具 id（currency）与开发子工具（dev:uuid）。
 */
export function resolveToolEntry(key) {
  if (typeof key !== 'string' || !key) return null;
  if (key.startsWith('dev:')) {
    const dev = DEV_BY_ID.get(key.slice(4));
    if (!dev) return null;
    return {
      key,
      kind: 'dev',
      name: dev.name,
      desc: dev.desc,
      icon: 'dev',
      group: 'compute',
      href: `#/dev?tool=${dev.id}`,
    };
  }
  const tool = TOOL_BY_ID.get(key);
  return tool ? toolEntry(tool) : null;
}

/* ---------------- 最近使用 ---------------- */

export const RECENT_KEY = 'home.recent';
const RECENT_LIMIT = 6;

function readKeys(key, limit) {
  const saved = store.get(key, []);
  if (!Array.isArray(saved)) return [];
  const seen = new Set();
  const out = [];
  for (const id of saved) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const entry = resolveToolEntry(id);
    if (!entry) continue;
    seen.add(id);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}

/** 读取最近使用的条目（最近在前，过滤已下线的工具）。 */
export function readRecentTools() {
  return readKeys(RECENT_KEY, RECENT_LIMIT);
}

/** 记录一次工具打开；未知 id 会被忽略。 */
export function recordRecentTool(id) {
  if (!resolveToolEntry(id)) return;
  const next = [id, ...readRecentTools().map((t) => t.key).filter((x) => x !== id)].slice(0, RECENT_LIMIT);
  store.set(RECENT_KEY, next);
}

/* ---------------- 置顶 ---------------- */

export const PINNED_KEY = 'home.pinned';
const PINNED_LIMIT = 8;

/** 读取置顶条目，保持用户添加顺序。 */
export function readPinnedTools() {
  return readKeys(PINNED_KEY, PINNED_LIMIT);
}

/**
 * 切换置顶状态。
 * @returns {'on'|'off'|'full'|null} null 表示未知条目
 */
export function togglePinned(id) {
  if (!resolveToolEntry(id)) return null;
  const current = readPinnedTools().map((t) => t.key);
  if (current.includes(id)) {
    store.set(PINNED_KEY, current.filter((x) => x !== id));
    return 'off';
  }
  if (current.length >= PINNED_LIMIT) return 'full';
  store.set(PINNED_KEY, [...current, id]);
  return 'on';
}

/** 给自检使用：置顶容量上限。 */
export const PINNED_MAX = PINNED_LIMIT;
