/* ============================================================
 * 单位与量纲数据
 * ------------------------------------------------------------
 * factor 的含义：1 个该单位 = factor 个基准单位。
 * 每个类别附带 dimension（量纲）与 source（定义依据）。
 * 温度是仿射变换，单独用 toBase / fromBase 描述。
 * ============================================================ */

export const CATEGORIES = [
  {
    id: 'length',
    name: '长度',
    icon: 'length',
    dim: 'L',
    base: 'm',
    baseName: '米',
    source:
      '米是 SI 基本单位：定义为光在真空中 1/299 792 458 秒内传播的距离（1983 年 CGPM）。' +
      '英制长度由 1959 年《国际码与磅协定》锚定到米，1 in ≡ 25.4 mm 为精确定义值。',
    units: [
      { id: 'm', name: '米', symbol: 'm', factor: 1, note: 'SI 基本单位' },
      { id: 'km', name: '千米', symbol: 'km', factor: 1000 },
      { id: 'dm', name: '分米', symbol: 'dm', factor: 0.1 },
      { id: 'cm', name: '厘米', symbol: 'cm', factor: 0.01 },
      { id: 'mm', name: '毫米', symbol: 'mm', factor: 0.001 },
      { id: 'um', name: '微米', symbol: 'µm', factor: 1e-6 },
      { id: 'nm', name: '纳米', symbol: 'nm', factor: 1e-9 },
      { id: 'in', name: '英寸', symbol: 'in', factor: 0.0254, note: '1 in ≡ 25.4 mm（精确定义）' },
      { id: 'ft', name: '英尺', symbol: 'ft', factor: 0.3048, note: '1 ft = 12 in' },
      { id: 'yd', name: '码', symbol: 'yd', factor: 0.9144, note: '1 yd = 3 ft' },
      { id: 'mi', name: '英里', symbol: 'mi', factor: 1609.344, note: '1 mi = 5280 ft' },
      { id: 'nmi', name: '海里', symbol: 'nmi', factor: 1852, note: '1 nmi ≡ 1852 m（国际海里）' },
      { id: 'li', name: '里', symbol: '里', factor: 500, note: '市制：1 里 = 500 m' },
      { id: 'chi', name: '尺', symbol: '尺', factor: 1 / 3, note: '市制：1 尺 = 1/3 m' },
      { id: 'cun', name: '寸', symbol: '寸', factor: 1 / 30, note: '1 寸 = 1/10 尺' },
      { id: 'zhang', name: '丈', symbol: '丈', factor: 10 / 3, note: '市制：1 丈 = 10 尺' },
      { id: 'fathom', name: '英寻', symbol: 'ftm', factor: 1.8288, note: '1 ftm = 6 ft' },
      { id: 'mil', name: '密耳', symbol: 'mil', factor: 0.0000254, note: '1 mil = 0.001 in' },
      { id: 'au', name: '天文单位', symbol: 'AU', factor: 1.495978707e11, note: 'IAU 2012 定义值' },
      { id: 'ly', name: '光年', symbol: 'ly', factor: 9.4607304725808e15, note: '儒略年 × c' },
    ],
    ladder: { unit: 'm', steps: ['km', 'm', 'mm', 'µm', 'nm'] },
  },
  {
    id: 'mass',
    name: '质量',
    icon: 'mass',
    dim: 'M',
    base: 'kg',
    baseName: '千克',
    source:
      '千克自 2019 年国际单位制修订后由普朗克常数定义：h = 6.626 070 15×10⁻³⁴ J·s。' +
      '1 lb ≡ 0.453 592 37 kg 为 1959 年协定的精确定义值。',
    units: [
      { id: 'kg', name: '千克', symbol: 'kg', factor: 1, note: 'SI 基本单位' },
      { id: 'g', name: '克', symbol: 'g', factor: 0.001 },
      { id: 'mg', name: '毫克', symbol: 'mg', factor: 1e-6 },
      { id: 'ug', name: '微克', symbol: 'µg', factor: 1e-9 },
      { id: 't', name: '吨', symbol: 't', factor: 1000 },
      { id: 'lb', name: '磅', symbol: 'lb', factor: 0.45359237, note: '1 lb ≡ 0.453 592 37 kg' },
      { id: 'oz', name: '盎司', symbol: 'oz', factor: 0.028349523125, note: '1 oz = 1/16 lb' },
      { id: 'st', name: '英石', symbol: 'st', factor: 6.35029318, note: '1 st = 14 lb' },
      { id: 'ct', name: '克拉', symbol: 'ct', factor: 0.0002, note: '1 ct ≡ 0.2 g' },
      { id: 'jin', name: '斤', symbol: '斤', factor: 0.5, note: '市制：1 斤 = 500 g' },
      { id: 'liang', name: '两', symbol: '两', factor: 0.05, note: '1 两 = 1/10 斤' },
      { id: 'qian', name: '钱', symbol: '钱', factor: 0.005, note: '1 钱 = 1/10 两' },
      { id: 'quintal', name: '公担', symbol: 'q', factor: 100, note: '1 q = 100 kg' },
      { id: 'cwt', name: '英担', symbol: 'cwt', factor: 50.80234544, note: '1 cwt = 112 lb' },
      { id: 'grain', name: '格令', symbol: 'gr', factor: 0.00006479891, note: '1 gr = 64.798 91 mg' },
      { id: 'uston', name: '短吨', symbol: 'short ton', factor: 907.18474, note: '2000 lb' },
      { id: 'ukton', name: '长吨', symbol: 'long ton', factor: 1016.0469088, note: '2240 lb' },
    ],
    ladder: { unit: 'g', steps: ['t', 'kg', 'g', 'mg', 'µg'] },
  },
  {
    id: 'area',
    name: '面积',
    icon: 'area',
    dim: 'L²',
    base: 'm²',
    baseName: '平方米',
    source: '面积由长度单位平方导出，量纲为 L²。市制面积单位由市制长度平方得到：1 亩 = 2000/3 m²。',
    units: [
      { id: 'm2', name: '平方米', symbol: 'm²', factor: 1 },
      { id: 'km2', name: '平方千米', symbol: 'km²', factor: 1e6 },
      { id: 'cm2', name: '平方厘米', symbol: 'cm²', factor: 1e-4 },
      { id: 'mm2', name: '平方毫米', symbol: 'mm²', factor: 1e-6 },
      { id: 'dm2', name: '平方分米', symbol: 'dm²', factor: 0.01 },
      { id: 'ha', name: '公顷', symbol: 'ha', factor: 1e4, note: '1 ha = 10 000 m²' },
      { id: 'are', name: '公亩', symbol: 'a', factor: 100, note: '1 a = 100 m²' },
      { id: 'mu', name: '亩', symbol: '亩', factor: 2000 / 3, note: '1 亩 = 666.67 m²' },
      { id: 'ping', name: '坪', symbol: '坪', factor: 3.3057851239669422, note: '36 平方尺' },
      { id: 'acre', name: '英亩', symbol: 'acre', factor: 4046.8564224, note: '4840 yd²' },
      { id: 'ft2', name: '平方英尺', symbol: 'ft²', factor: 0.09290304 },
      { id: 'in2', name: '平方英寸', symbol: 'in²', factor: 0.00064516 },
      { id: 'yd2', name: '平方码', symbol: 'yd²', factor: 0.83612736 },
      { id: 'mi2', name: '平方英里', symbol: 'mi²', factor: 2589988.110336 },
    ],
  },
  {
    id: 'volume',
    name: '体积',
    icon: 'volume',
    dim: 'L³',
    base: 'L',
    baseName: '升',
    source:
      '升是接受使用的非 SI 单位：1 L = 1 dm³ = 10⁻³ m³（1964 年 CGPM 恢复定义）。' +
      '美制加仑 1 gal ≡ 3.785 411 784 L，英制加仑 1 gal ≡ 4.546 09 L。',
    units: [
      { id: 'L', name: '升', symbol: 'L', factor: 1 },
      { id: 'mL', name: '毫升', symbol: 'mL', factor: 0.001 },
      { id: 'm3', name: '立方米', symbol: 'm³', factor: 1000 },
      { id: 'cm3', name: '立方厘米', symbol: 'cm³', factor: 0.001 },
      { id: 'mm3', name: '立方毫米', symbol: 'mm³', factor: 1e-6 },
      { id: 'ft3', name: '立方英尺', symbol: 'ft³', factor: 28.316846592 },
      { id: 'yd3', name: '立方码', symbol: 'yd³', factor: 764.554857984 },
      { id: 'in3', name: '立方英寸', symbol: 'in³', factor: 0.016387064 },
      { id: 'galus', name: '美制加仑', symbol: 'gal', factor: 3.785411784 },
      { id: 'qtus', name: '美制夸脱', symbol: 'qt', factor: 0.946352946 },
      { id: 'ptus', name: '美制品脱', symbol: 'pt', factor: 0.473176473 },
      { id: 'cup', name: '美制杯', symbol: 'cup', factor: 0.2365882365 },
      { id: 'floz', name: '美制液盎司', symbol: 'fl oz', factor: 0.0295735295625 },
      { id: 'tbsp', name: '美制汤匙', symbol: 'tbsp', factor: 0.01478676478125 },
      { id: 'tsp', name: '美制茶匙', symbol: 'tsp', factor: 0.00492892159375 },
      { id: 'galuk', name: '英制加仑', symbol: 'gal (UK)', factor: 4.54609 },
      { id: 'qtuk', name: '英制夸脱', symbol: 'qt (UK)', factor: 1.1365225 },
      { id: 'ptuk', name: '英制品脱', symbol: 'pt (UK)', factor: 0.56826125 },
    ],
    ladder: { unit: 'L', steps: ['m³', 'L', 'mL', 'µL'] },
  },
  {
    id: 'temperature',
    name: '温度',
    icon: 'temperature',
    dim: 'Θ',
    base: '°C',
    baseName: '摄氏度',
    affine: true,
    source:
      '开尔文由玻尔兹曼常数 k = 1.380 649×10⁻²³ J/K 定义（2019）。摄氏与开尔文为平移关系：' +
      't/°C = T/K − 273.15。华氏：t/°F = 1.8·(t/°C) + 32。仿射变换必须用「先缩放、再平移」，不能只用比例因子。',
    units: [
      { id: 'C', name: '摄氏度', symbol: '°C', factor: 1 },
      { id: 'F', name: '华氏度', symbol: '°F', factor: 1.8 },
      { id: 'K', name: '开尔文', symbol: 'K', factor: 1 },
      { id: 'R', name: '兰氏度', symbol: '°R', factor: 1.8 },
    ],
    toBase: {
      C: (v) => v,
      F: (v) => (v - 32) / 1.8,
      K: (v) => v - 273.15,
      R: (v) => v / 1.8 - 273.15,
    },
    fromBase: {
      C: (v) => v,
      F: (v) => v * 1.8 + 32,
      K: (v) => v + 273.15,
      R: (v) => (v + 273.15) * 1.8,
    },
  },
  {
    id: 'speed',
    name: '速度',
    icon: 'speed',
    dim: 'L·T⁻¹',
    base: 'm/s',
    baseName: '米每秒',
    source: '速度由长度除以时间导出，量纲 L·T⁻¹。1 km/h = 1000 m / 3600 s = 0.2777… m/s。',
    units: [
      { id: 'ms', name: '米每秒', symbol: 'm/s', factor: 1 },
      { id: 'kmh', name: '千米每小时', symbol: 'km/h', factor: 1000 / 3600 },
      { id: 'mph', name: '英里每小时', symbol: 'mph', factor: 0.44704, note: '1 mph ≡ 0.447 04 m/s' },
      { id: 'kn', name: '节', symbol: 'kn', factor: 1852 / 3600, note: '1 kn = 1 nmi/h' },
      { id: 'fts', name: '英尺每秒', symbol: 'ft/s', factor: 0.3048 },
      { id: 'mach', name: '马赫', symbol: 'Mach', factor: 340.3, note: '15 °C 海平面声速近似' },
      { id: 'c', name: '光速', symbol: 'c', factor: 299792458, note: '精确定义值' },
    ],
  },
  {
    id: 'pressure',
    name: '压力',
    icon: 'pressure',
    dim: 'M·L⁻¹·T⁻²',
    base: 'Pa',
    baseName: '帕斯卡',
    source:
      '1 Pa = 1 N/m²，量纲 M·L⁻¹·T⁻²。1 atm ≡ 101 325 Pa 为定义值；' +
      '1 mmHg = 133.322 387 415 Pa（0 °C 水银柱）；1 psi = 6894.757 293 168 Pa。',
    units: [
      { id: 'Pa', name: '帕斯卡', symbol: 'Pa', factor: 1 },
      { id: 'kPa', name: '千帕', symbol: 'kPa', factor: 1000 },
      { id: 'MPa', name: '兆帕', symbol: 'MPa', factor: 1e6 },
      { id: 'bar', name: '巴', symbol: 'bar', factor: 1e5, note: '1 bar = 100 kPa' },
      { id: 'mbar', name: '毫巴', symbol: 'mbar', factor: 100 },
      { id: 'hPa', name: '百帕', symbol: 'hPa', factor: 100, note: '常用天气气压单位' },
      { id: 'atm', name: '标准大气压', symbol: 'atm', factor: 101325, note: '定义值' },
      { id: 'mmHg', name: '毫米汞柱', symbol: 'mmHg', factor: 133.322387415 },
      { id: 'torr', name: '托', symbol: 'Torr', factor: 133.32236842105263, note: '1 Torr ≈ 1 mmHg' },
      { id: 'inHg', name: '英寸汞柱', symbol: 'inHg', factor: 3386.389, note: '0 °C，1 inHg = 25.4 mmHg' },
      { id: 'psi', name: '磅每平方英寸', symbol: 'psi', factor: 6894.757293168 },
      { id: 'kgfcm2', name: '千克力每平方厘米', symbol: 'kgf/cm²', factor: 98066.5 },
    ],
  },
  {
    id: 'energy',
    name: '能量',
    icon: 'energy',
    dim: 'M·L²·T⁻²',
    base: 'J',
    baseName: '焦耳',
    source:
      '1 J = 1 N·m = 1 kg·m²/s²，量纲 M·L²·T⁻²。1 cal（热化学卡）≡ 4.184 J；' +
      '1 eV ≡ 1.602 176 634×10⁻¹⁹ J（元电荷定义值）；1 kWh = 3.6×10⁶ J。',
    units: [
      { id: 'J', name: '焦耳', symbol: 'J', factor: 1 },
      { id: 'kJ', name: '千焦', symbol: 'kJ', factor: 1000 },
      { id: 'MJ', name: '兆焦', symbol: 'MJ', factor: 1e6 },
      { id: 'cal', name: '卡', symbol: 'cal', factor: 4.184 },
      { id: 'kcal', name: '千卡', symbol: 'kcal', factor: 4184, note: '常说的「大卡」' },
      { id: 'Wh', name: '瓦时', symbol: 'Wh', factor: 3600 },
      { id: 'kWh', name: '千瓦时', symbol: 'kWh', factor: 3.6e6, note: '1 度电' },
      { id: 'MWh', name: '兆瓦时', symbol: 'MWh', factor: 3.6e9 },
      { id: 'eV', name: '电子伏', symbol: 'eV', factor: 1.602176634e-19 },
      { id: 'BTU', name: '英热单位', symbol: 'BTU', factor: 1055.05585262 },
      { id: 'ftlb', name: '英尺磅', symbol: 'ft·lb', factor: 1.3558179483314004 },
    ],
  },
  {
    id: 'power',
    name: '功率',
    icon: 'power',
    dim: 'M·L²·T⁻³',
    base: 'W',
    baseName: '瓦特',
    source: '1 W = 1 J/s，量纲 M·L²·T⁻³。机械马力 1 hp ≡ 745.699 871 582 W；公制马力 1 PS = 735.498 75 W。',
    units: [
      { id: 'W', name: '瓦特', symbol: 'W', factor: 1 },
      { id: 'mW', name: '毫瓦', symbol: 'mW', factor: 0.001 },
      { id: 'kW', name: '千瓦', symbol: 'kW', factor: 1000 },
      { id: 'MW', name: '兆瓦', symbol: 'MW', factor: 1e6 },
      { id: 'GW', name: '吉瓦', symbol: 'GW', factor: 1e9 },
      { id: 'hp', name: '机械马力', symbol: 'hp', factor: 745.6998715822702 },
      { id: 'PS', name: '公制马力', symbol: 'PS', factor: 735.49875 },
      { id: 'RT', name: '冷吨', symbol: 'RT', factor: 3516.8528420667, note: '1 RT = 12 000 BTU/h' },
      { id: 'bth', name: 'BTU/小时', symbol: 'BTU/h', factor: 0.2930710701722222 },
      { id: 'cals', name: '卡每秒', symbol: 'cal/s', factor: 4.184 },
    ],
  },
  {
    id: 'time',
    name: '时间',
    icon: 'time',
    dim: 'T',
    base: 's',
    baseName: '秒',
    source:
      '秒是 SI 基本单位：铯-133 原子基态两个超精细能级间跃迁辐射的 9 192 631 770 个周期的持续时间（1967/2019）。' +
      '年采用儒略年 365.25 d = 31 557 600 s。',
    units: [
      { id: 's', name: '秒', symbol: 's', factor: 1 },
      { id: 'ms', name: '毫秒', symbol: 'ms', factor: 1e-3 },
      { id: 'us', name: '微秒', symbol: 'µs', factor: 1e-6 },
      { id: 'ns', name: '纳秒', symbol: 'ns', factor: 1e-9 },
      { id: 'min', name: '分钟', symbol: 'min', factor: 60 },
      { id: 'h', name: '小时', symbol: 'h', factor: 3600 },
      { id: 'd', name: '天', symbol: 'd', factor: 86400 },
      { id: 'wk', name: '周', symbol: 'wk', factor: 604800 },
      { id: 'mo', name: '月（平均）', symbol: 'mo', factor: 2629800, note: '儒略年 / 12' },
      { id: 'yr', name: '年（儒略）', symbol: 'yr', factor: 31557600 },
    ],
    ladder: { unit: 's', steps: ['d', 'h', 'min', 's', 'ms', 'µs'] },
  },
  {
    id: 'angle',
    name: '角度',
    icon: 'angle',
    dim: '1（无量纲）',
    base: 'rad',
    baseName: '弧度',
    source:
      '弧度定义为弧长等于半径时所对的圆心角，1 圆周 = 2π rad，因此 1° = π/180 rad ≈ 0.017 453 3 rad。' +
      '角度是弧度制的无量纲导出量。',
    units: [
      { id: 'rad', name: '弧度', symbol: 'rad', factor: 1 },
      { id: 'deg', name: '度', symbol: '°', factor: Math.PI / 180 },
      { id: 'grad', name: '百分度', symbol: 'gon', factor: Math.PI / 200 },
      { id: 'turn', name: '转', symbol: 'turn', factor: Math.PI * 2 },
      { id: 'arcmin', name: '角分', symbol: '′', factor: Math.PI / 10800 },
      { id: 'arcsec', name: '角秒', symbol: '″', factor: Math.PI / 648000 },
      { id: 'mrad', name: '毫弧度', symbol: 'mrad', factor: 0.001 },
    ],
  },
  {
    id: 'data',
    name: '数据量',
    icon: 'data',
    dim: '信息',
    base: 'B',
    baseName: '字节',
    source:
      '1 B = 8 bit。十进制前缀按 SI：1 kB = 1000 B；二进制前缀按 IEC 60027-2：1 KiB = 1024 B。' +
      '操作系统显示的「GB」常指 GiB，这是容量标称差异的来源。',
    units: [
      { id: 'B', name: '字节', symbol: 'B', factor: 1 },
      { id: 'bit', name: '比特', symbol: 'bit', factor: 0.125 },
      { id: 'kbit', name: '千比特', symbol: 'kbit', factor: 125 },
      { id: 'Mbit', name: '兆比特', symbol: 'Mbit', factor: 125000 },
      { id: 'Gbit', name: '吉比特', symbol: 'Gbit', factor: 1.25e8 },
      { id: 'kB', name: '千字节', symbol: 'kB', factor: 1e3 },
      { id: 'KiB', name: '千比字节', symbol: 'KiB', factor: 1024 },
      { id: 'MB', name: '兆字节', symbol: 'MB', factor: 1e6 },
      { id: 'MiB', name: '兆比字节', symbol: 'MiB', factor: 1048576 },
      { id: 'GB', name: '吉字节', symbol: 'GB', factor: 1e9 },
      { id: 'GiB', name: '吉比字节', symbol: 'GiB', factor: 1073741824 },
      { id: 'TB', name: '太字节', symbol: 'TB', factor: 1e12 },
      { id: 'TiB', name: '太比字节', symbol: 'TiB', factor: 1099511627776 },
      { id: 'PB', name: '拍字节', symbol: 'PB', factor: 1e15 },
      { id: 'PiB', name: '拍比字节', symbol: 'PiB', factor: 1125899906842624 },
    ],
    ladder: { unit: 'B', steps: ['TB', 'GB', 'MB', 'kB', 'B'] },
  },
  {
    id: 'force',
    name: '力',
    icon: 'force',
    dim: 'M·L·T⁻²',
    base: 'N',
    baseName: '牛顿',
    source:
      '1 N = 1 kg·m/s²，量纲 M·L·T⁻²。1 kgf = 9.806 65 N（标准重力加速度定义值）；' +
      '1 lbf = 4.448 221 615 260 5 N。',
    units: [
      { id: 'N', name: '牛顿', symbol: 'N', factor: 1 },
      { id: 'kN', name: '千牛', symbol: 'kN', factor: 1000 },
      { id: 'dyn', name: '达因', symbol: 'dyn', factor: 1e-5 },
      { id: 'kgf', name: '千克力', symbol: 'kgf', factor: 9.80665 },
      { id: 'tf', name: '吨力', symbol: 'tf', factor: 9806.65, note: '1 tf = 1000 kgf' },
      { id: 'lbf', name: '磅力', symbol: 'lbf', factor: 4.4482216152605 },
      { id: 'ozf', name: '盎司力', symbol: 'ozf', factor: 0.27801385095378125, note: '1 ozf = 1/16 lbf' },
      { id: 'pdl', name: '磅达', symbol: 'pdl', factor: 0.138254954376 },
    ],
  },
  {
    id: 'frequency',
    name: '频率',
    icon: 'frequency',
    dim: 'T⁻¹',
    base: 'Hz',
    baseName: '赫兹',
    source: '1 Hz = 1 次/秒，量纲 T⁻¹。转速 1 rpm = 1/60 Hz。',
    units: [
      { id: 'Hz', name: '赫兹', symbol: 'Hz', factor: 1 },
      { id: 'kHz', name: '千赫', symbol: 'kHz', factor: 1000 },
      { id: 'MHz', name: '兆赫', symbol: 'MHz', factor: 1e6 },
      { id: 'GHz', name: '吉赫', symbol: 'GHz', factor: 1e9 },
      { id: 'THz', name: '太赫', symbol: 'THz', factor: 1e12 },
      { id: 'rpm', name: '转每分', symbol: 'rpm', factor: 1 / 60 },
    ],
  },
];

export const byId = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

/** 换算：value 单位 from → to（同类别） */
export function convert(cat, value, fromId, toId) {
  if (cat.affine) {
    const base = cat.toBase[fromId](value);
    return cat.fromBase[toId](base);
  }
  const f = cat.units.find((u) => u.id === fromId);
  const t = cat.units.find((u) => u.id === toId);
  if (!f || !t) return NaN;
  return (value * f.factor) / t.factor;
}

/** 换算因子：1 from = ? to */
export function factorOf(cat, fromId, toId) {
  if (cat.affine) return NaN;
  const f = cat.units.find((u) => u.id === fromId);
  const t = cat.units.find((u) => u.id === toId);
  if (!f || !t) return NaN;
  return f.factor / t.factor;
}

/** 单位的中文全称 */
export function unitName(cat, id) {
  return cat.units.find((u) => u.id === id)?.name ?? id;
}

export function unitSymbol(cat, id) {
  return cat.units.find((u) => u.id === id)?.symbol ?? id;
}

/* ---------------- SI 前缀 ---------------- */

export const SI_PREFIXES = [
  { p: 'Q', name: '昆', exp: 30 },
  { p: 'R', name: '容', exp: 27 },
  { p: 'Y', name: '尧', exp: 24 },
  { p: 'Z', name: '泽', exp: 21 },
  { p: 'E', name: '艾', exp: 18 },
  { p: 'P', name: '拍', exp: 15 },
  { p: 'T', name: '太', exp: 12 },
  { p: 'G', name: '吉', exp: 9 },
  { p: 'M', name: '兆', exp: 6 },
  { p: 'k', name: '千', exp: 3 },
  { p: 'h', name: '百', exp: 2 },
  { p: 'da', name: '十', exp: 1 },
  { p: '', name: '—', exp: 0 },
  { p: 'd', name: '分', exp: -1 },
  { p: 'c', name: '厘', exp: -2 },
  { p: 'm', name: '毫', exp: -3 },
  { p: 'µ', name: '微', exp: -6 },
  { p: 'n', name: '纳', exp: -9 },
  { p: 'p', name: '皮', exp: -12 },
  { p: 'f', name: '飞', exp: -15 },
];
