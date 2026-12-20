/* ============================================================
 * data/formulas.js — 公式定义（无 DOM 依赖）
 * ------------------------------------------------------------
 * 供科学视图与全局搜索共用，避免 UI 模块反向依赖视图。
 * ============================================================ */

import { fmt } from '../util.js';

const R_CONST = 8.314462618;
const G = 9.80665;

export const FORMULAS = [
  {
    id: 'ohm', name: '欧姆定律', f: 'U = I · R',
    vars: [{ k: 'I', sym: 'I', name: '电流', unit: 'A', def: 2 }, { k: 'R', sym: 'R', name: '电阻', unit: 'Ω', def: 10 }],
    out: { sym: 'U', name: '电压', unit: 'V' },
    run: (v) => v.I * v.R,
    steps: (v, r) => [['原理', 'U = I · R'], ['代入', `U = ${v.I} × ${v.R}`], ['单位', 'A × Ω = V'], ['结果', `U = ${fmt(r, 6)} V`]],
    note: '欧姆定律只对线性电阻成立；温度升高时金属电阻率上升，I–U 关系会偏离直线。',
  },
  {
    id: 'power', name: '电功率', f: 'P = U · I',
    vars: [{ k: 'U', sym: 'U', name: '电压', unit: 'V', def: 220 }, { k: 'I', sym: 'I', name: '电流', unit: 'A', def: 0.5 }],
    out: { sym: 'P', name: '功率', unit: 'W' },
    run: (v) => v.U * v.I,
    steps: (v, r) => [['原理', 'P = U · I'], ['代入', `P = ${v.U} × ${v.I}`], ['单位', 'V × A = W'], ['结果', `P = ${fmt(r, 6)} W`]],
    note: '直流或纯电阻交流电路成立。含电感/电容的交流电路需乘以功率因数 cos φ。',
  },
  {
    id: 'kinetic', name: '动能', f: 'Eₖ = ½ m v²',
    vars: [{ k: 'm', sym: 'm', name: '质量', unit: 'kg', def: 70 }, { k: 'v', sym: 'v', name: '速度', unit: 'm/s', def: 10 }],
    out: { sym: 'Eₖ', name: '动能', unit: 'J' },
    run: (v) => 0.5 * v.m * v.v * v.v,
    steps: (v, r) => [['原理', 'Eₖ = ½ · m · v²'], ['代入', `Eₖ = 0.5 × ${v.m} × ${v.v}²`], ['单位', 'kg × (m/s)² = J'], ['结果', `Eₖ = ${fmt(r, 6)} J`]],
    note: '经典力学近似，仅当 v ≪ c 时成立。动能随速度平方增长，速度翻倍则能量变为四倍。',
  },
  {
    id: 'potential', name: '重力势能', f: 'Eₚ = m g h',
    vars: [{ k: 'm', sym: 'm', name: '质量', unit: 'kg', def: 70 }, { k: 'h', sym: 'h', name: '高度', unit: 'm', def: 10 }],
    out: { sym: 'Eₚ', name: '势能', unit: 'J' },
    run: (v) => v.m * G * v.h,
    steps: (v, r) => [['原理', 'Eₚ = m · g · h'], ['代入', `Eₚ = ${v.m} × 9.80665 × ${v.h}`], ['单位', 'kg × m/s² × m = J'], ['结果', `Eₚ = ${fmt(r, 6)} J`]],
    note: `取标准重力加速度 g = ${G} m/s²。高度差远小于地球半径时，g 可视为常量。`,
  },
  {
    id: 'fall', name: '自由落体', f: 'h = ½ g t²',
    vars: [{ k: 't', sym: 't', name: '下落时间', unit: 's', def: 2 }],
    out: { sym: 'h', name: '下落距离', unit: 'm' },
    run: (v) => 0.5 * G * v.t * v.t,
    steps: (v, r) => [['原理', 'h = ½ · g · t²'], ['代入', `h = 0.5 × 9.80665 × ${v.t}²`], ['单位', 'm/s² × s² = m'], ['结果', `h = ${fmt(r, 6)} m`]],
    note: '忽略空气阻力，初速度为 0。现实中空气阻力会让实际下落距离偏小，速度越快偏差越大。',
  },
  {
    id: 'circle', name: '圆面积', f: 'A = π r²',
    vars: [{ k: 'r', sym: 'r', name: '半径', unit: 'm', def: 1 }],
    out: { sym: 'A', name: '面积', unit: 'm²' },
    run: (v) => Math.PI * v.r * v.r,
    steps: (v, r) => [['原理', 'A = π · r²'], ['代入', `A = π × ${v.r}²`], ['单位', 'm²'], ['结果', `A = ${fmt(r, 6)} m²`]],
    note: 'π 取双精度浮点值 3.141592653589793。半径翻倍时面积变为四倍，这是平方关系的直接体现。',
  },
  {
    id: 'sphere', name: '球体积', f: 'V = 4/3 π r³',
    vars: [{ k: 'r', sym: 'r', name: '半径', unit: 'm', def: 1 }],
    out: { sym: 'V', name: '体积', unit: 'm³' },
    run: (v) => (4 / 3) * Math.PI * Math.pow(v.r, 3),
    steps: (v, r) => [['原理', 'V = 4/3 · π · r³'], ['代入', `V = ${fmt(4 / 3, 8)} × π × ${v.r}³`], ['单位', 'm³'], ['结果', `V = ${fmt(r, 6)} m³`]],
    note: '由积分 ∫₀ʳ 4πt² dt 得到。半径翻倍时体积变为八倍。',
  },
  {
    id: 'compound', name: '复利', f: 'A = P · (1 + r/n)^(n·t)',
    vars: [
      { k: 'P', sym: 'P', name: '本金', unit: '元', def: 10000 },
      { k: 'r', sym: 'r', name: '年利率', unit: '%', def: 3 },
      { k: 'n', sym: 'n', name: '年复利次数', unit: '次', def: 12 },
      { k: 't', sym: 't', name: '年限', unit: '年', def: 10 },
    ],
    out: { sym: 'A', name: '本息合计', unit: '元' },
    run: (v) => v.P * Math.pow(1 + v.r / 100 / v.n, v.n * v.t),
    steps: (v, r) => [
      ['原理', 'A = P · (1 + r/n)^(n·t)'],
      ['代入', `A = ${v.P} × (1 + ${v.r}/100/${v.n})^(${v.n}×${v.t})`],
      ['化简', `A = ${v.P} × (1 + ${fmt(v.r / 100 / v.n, 6)})^${v.n * v.t}`],
      ['结果', `A = ${fmt(r, 8)} 元`],
    ],
    note: 'n → ∞ 时收敛到连续复利 A = P·e^(rt)。这里 r 以百分数输入，计算时除以 100。',
  },
  {
    id: 'gas', name: '理想气体', f: 'P = n R T / V',
    vars: [
      { k: 'n', sym: 'n', name: '物质的量', unit: 'mol', def: 1 },
      { k: 'T', sym: 'T', name: '温度', unit: 'K', def: 298.15 },
      { k: 'V', sym: 'V', name: '体积', unit: 'm³', def: 0.024 },
    ],
    out: { sym: 'P', name: '压强', unit: 'Pa' },
    run: (v) => (v.n * R_CONST * v.T) / v.V,
    steps: (v, r) => [
      ['原理', 'P = n · R · T / V'],
      ['代入', `P = ${v.n} × ${R_CONST} × ${v.T} / ${v.V}`],
      ['单位', 'mol × J/(mol·K) × K / m³ = Pa'],
      ['结果', `P = ${fmt(r, 6)} Pa`],
    ],
    note: `R = ${R_CONST} J/(mol·K)。理想气体模型忽略分子体积与相互作用，低压高温时最接近真实气体。`,
  },
  {
    id: 'wave', name: '波长', f: 'λ = v / f',
    vars: [{ k: 'v', sym: 'v', name: '波速', unit: 'm/s', def: 343 }, { k: 'f', sym: 'f', name: '频率', unit: 'Hz', def: 440 }],
    out: { sym: 'λ', name: '波长', unit: 'm' },
    run: (v) => v.v / v.f,
    steps: (v, r) => [['原理', 'λ = v / f'], ['代入', `λ = ${v.v} / ${v.f}`], ['单位', '(m/s) / (1/s) = m'], ['结果', `λ = ${fmt(r, 6)} m`]],
    note: '波速由介质决定，频率由波源决定。频率不变时，介质中波速越低波长越短。',
  },
  {
    id: 'pythagoras', name: '勾股定理', f: 'c = √(a² + b²)',
    vars: [{ k: 'a', sym: 'a', name: '直角边 a', unit: 'm', def: 3 }, { k: 'b', sym: 'b', name: '直角边 b', unit: 'm', def: 4 }],
    out: { sym: 'c', name: '斜边', unit: 'm' },
    run: (v) => Math.hypot(v.a, v.b),
    steps: (v, r) => [['原理', 'c² = a² + b²'], ['代入', `c = √(${v.a}² + ${v.b}²)`], ['展开', `c = √(${v.a * v.a} + ${v.b * v.b})`], ['结果', `c = ${fmt(r, 6)} m`]],
    note: '欧氏平面几何成立。球面或非欧空间中两点最短路径不再满足此关系。',
  },
  {
    id: 'pendulum', name: '单摆周期', f: 'T = 2π √(L/g)',
    vars: [{ k: 'L', sym: 'L', name: '摆长', unit: 'm', def: 1 }],
    out: { sym: 'T', name: '周期', unit: 's' },
    run: (v) => 2 * Math.PI * Math.sqrt(v.L / G),
    steps: (v, r) => [['原理', 'T = 2π · √(L/g)'], ['代入', `T = 2π × √(${v.L} / 9.80665)`], ['中间值', `√(L/g) = ${fmt(Math.sqrt(v.L / G), 8)} s`], ['结果', `T = ${fmt(r, 6)} s`]],
    note: '小角度近似（摆角 < 5°）。摆角增大时真实周期略微变长，与振幅有关。',
  },
];
