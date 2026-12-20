/* ============================================================
 * data/coords.js — 大地坐标 / ECEF / 东北天 的纯函数模型
 * ------------------------------------------------------------
 * 大地坐标（LLA）：纬度 φ、经度 λ、大地高 h，单位「度 / 米」
 * ECEF：地心地固直角坐标 X / Y / Z，单位「米」
 * ENU：以某个大地坐标原点为基准的东 / 北 / 天，单位「米」
 *
 * 所有角度在接口上使用「度」，内部换算为弧度。
 * ============================================================ */

const DEG = Math.PI / 180;

/** 常用参考椭球：长半轴 a（米）与扁率倒数 1/f */
export const ELLIPSOIDS = {
  wgs84: { id: 'wgs84', name: 'WGS84', a: 6378137, invF: 298.257223563 },
  cgcs2000: { id: 'cgcs2000', name: 'CGCS2000', a: 6378137, invF: 298.257222101 },
  grs80: { id: 'grs80', name: 'GRS80', a: 6378137, invF: 298.257222101 },
  krasovsky: { id: 'krasovsky', name: '克拉索夫斯基 1940', a: 6378245, invF: 298.3 },
  intl1924: { id: 'intl1924', name: '国际 1924', a: 6378388, invF: 297 },
};

for (const ell of Object.values(ELLIPSOIDS)) {
  const f = 1 / ell.invF;
  ell.f = f;
  ell.b = ell.a * (1 - f);
  ell.e2 = f * (2 - f);
}

export const DEFAULT_ELLIPSOID = 'wgs84';

export function getEllipsoid(id) {
  return ELLIPSOIDS[id] || ELLIPSOIDS[DEFAULT_ELLIPSOID];
}

const finite = (n) => Number.isFinite(Number(n));

/** 大地坐标 → ECEF */
export function geodeticToEcef({ lat = 0, lon = 0, h = 0 } = {}, ell = ELLIPSOIDS.wgs84) {
  const phi = Number(lat) * DEG;
  const lam = Number(lon) * DEG;
  const hgt = Number(h) || 0;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);
  const N = ell.a / Math.sqrt(1 - ell.e2 * sinPhi * sinPhi);

  return {
    x: (N + hgt) * cosPhi * cosLam,
    y: (N + hgt) * cosPhi * sinLam,
    z: (N * (1 - ell.e2) + hgt) * sinPhi,
    N,
  };
}

/** ECEF → 大地坐标（迭代法，毫米级以下收敛） */
export function ecefToGeodetic({ x = 0, y = 0, z = 0 } = {}, ell = ELLIPSOIDS.wgs84) {
  const X = Number(x) || 0;
  const Y = Number(y) || 0;
  const Z = Number(z) || 0;
  const p = Math.hypot(X, Y);
  const lon = Math.atan2(Y, X);

  if (p < 1e-9) {
    // 极点附近：经度不定，纬度取 ±90°，高度沿极轴计算
    const lat = Z >= 0 ? Math.PI / 2 : -Math.PI / 2;
    return {
      lat: lat / DEG,
      lon: 0,
      h: Math.abs(Z) - ell.b,
      N: ell.a,
    };
  }

  let phi = Math.atan2(Z, p * (1 - ell.e2));
  let N = ell.a;
  let h = 0;

  for (let i = 0; i < 12; i++) {
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    N = ell.a / Math.sqrt(1 - ell.e2 * sinPhi * sinPhi);
    h = p / cosPhi - N;
    const next = Math.atan2(Z, p * (1 - (ell.e2 * N) / (N + h)));
    if (Math.abs(next - phi) < 1e-13) {
      phi = next;
      break;
    }
    phi = next;
  }

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  N = ell.a / Math.sqrt(1 - ell.e2 * sinPhi * sinPhi);
  h = p / cosPhi - N;

  return {
    lat: phi / DEG,
    lon: lon / DEG,
    h,
    N,
  };
}

/** 以 origin（大地坐标）为原点的 ENU 旋转矩阵 */
export function enuRotation(origin, ell = ELLIPSOIDS.wgs84) {
  const phi = Number(origin?.lat || 0) * DEG;
  const lam = Number(origin?.lon || 0) * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);
  return [
    [-sinLam, cosLam, 0],
    [-sinPhi * cosLam, -sinPhi * sinLam, cosPhi],
    [cosPhi * cosLam, cosPhi * sinLam, sinPhi],
  ];
}

/** ECEF → ENU，origin 是以大地坐标表示的原点 */
export function ecefToEnu({ x = 0, y = 0, z = 0 } = {}, origin, ell = ELLIPSOIDS.wgs84) {
  const o = geodeticToEcef(origin, ell);
  const dx = Number(x) - o.x;
  const dy = Number(y) - o.y;
  const dz = Number(z) - o.z;
  const phi = Number(origin?.lat || 0) * DEG;
  const lam = Number(origin?.lon || 0) * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);

  return {
    e: -sinLam * dx + cosLam * dy,
    n: -sinPhi * cosLam * dx - sinPhi * sinLam * dy + cosPhi * dz,
    u: cosPhi * cosLam * dx + cosPhi * sinLam * dy + sinPhi * dz,
  };
}

/** ENU → ECEF，origin 是以大地坐标表示的原点 */
export function enuToEcef({ e = 0, n = 0, u = 0 } = {}, origin, ell = ELLIPSOIDS.wgs84) {
  const o = geodeticToEcef(origin, ell);
  const E = Number(e) || 0;
  const N = Number(n) || 0;
  const U = Number(u) || 0;
  const phi = Number(origin?.lat || 0) * DEG;
  const lam = Number(origin?.lon || 0) * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);

  return {
    x: o.x - sinLam * E - sinPhi * cosLam * N + cosPhi * cosLam * U,
    y: o.y + cosLam * E - sinPhi * sinLam * N + cosPhi * sinLam * U,
    z: o.z + cosPhi * N + sinPhi * U,
  };
}

/** 大地坐标 → ENU */
export function geodeticToEnu(point, origin, ell = ELLIPSOIDS.wgs84) {
  return ecefToEnu(geodeticToEcef(point, ell), origin, ell);
}

/** ENU → 大地坐标 */
export function enuToGeodetic(enu, origin, ell = ELLIPSOIDS.wgs84) {
  return ecefToGeodetic(enuToEcef(enu, origin, ell), ell);
}

/** ENU 的极坐标描述：水平距离、斜距、方位角、俯仰角 */
export function enuToPolar({ e = 0, n = 0, u = 0 } = {}) {
  const E = Number(e) || 0;
  const N = Number(n) || 0;
  const U = Number(u) || 0;
  const horizontal = Math.hypot(E, N);
  const slant = Math.hypot(horizontal, U);
  const azimuth = horizontal < 1e-12 ? 0 : ((Math.atan2(E, N) / DEG) % 360 + 360) % 360;
  const elevation = slant < 1e-12 ? 0 : Math.atan2(U, horizontal) / DEG;
  return { horizontal, slant, azimuth, elevation };
}

/** 地心距 */
export function geocentricRadius({ x = 0, y = 0, z = 0 } = {}) {
  return Math.hypot(Number(x) || 0, Number(y) || 0, Number(z) || 0);
}

/**
 * 解析角度文本，支持：
 *   39.9075 / -116.4
 *   39°54′27.3″N / 116 23 27.6 E / 39:54:27.3
 * 返回「度」，无效时返回 NaN。
 */
export function parseAngle(raw) {
  if (raw == null) return NaN;
  let s = String(raw).trim().replace(/[−–]/g, '-');
  if (!s) return NaN;

  let sign = 1;
  const dirMatch = /([NSEWnsew])\s*$/.exec(s);
  let dir = '';
  if (dirMatch) {
    dir = dirMatch[1].toUpperCase();
    s = s.slice(0, dirMatch.index).trim();
  }

  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  s = s.replace(/[°度]/g, ' ').replace(/[′'分]/g, ' ').replace(/[″"秒]/g, ' ');
  const parts = s.split(/[\s:：]+/).filter(Boolean);
  if (!parts.length || parts.length > 3) return NaN;

  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) return NaN;

  const [d = 0, m = 0, sec = 0] = nums;
  if (m < 0 || sec < 0 || m >= 60 || sec >= 60) return NaN;

  if (dir === 'S' || dir === 'W') sign = -1;
  return sign * (Math.abs(d) + m / 60 + sec / 3600);
}

/** 角度 → 度分秒文本：39.9075, 'lat' → 39°54′27.00″N */
export function formatDms(deg, axis = 'lat') {
  if (!Number.isFinite(Number(deg))) return '—';
  const value = Number(deg);
  const hemi = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  let a = Math.abs(value);
  let d = Math.floor(a);
  const mFloat = (a - d) * 60;
  let m = Math.floor(mFloat);
  let sec = (mFloat - m) * 60;

  if (sec >= 59.995) {
    sec = 0;
    m += 1;
    if (m >= 60) {
      m = 0;
      d += 1;
    }
  }

  return `${d}°${String(m).padStart(2, '0')}′${sec.toFixed(2).padStart(5, '0')}″${hemi}`;
}

/** 角度 → 十进制度文本，带半球：39.907500°N */
export function formatAngle(deg, axis = 'lat', digits = 6) {
  if (!Number.isFinite(Number(deg))) return '—';
  const value = Number(deg);
  const hemi = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${Math.abs(value).toFixed(digits)}°${hemi}`;
}

/** 判断坐标是否在合法范围内 */
export function isValidGeodetic({ lat, lon, h } = {}) {
  return (
    finite(lat) &&
    finite(lon) &&
    finite(h) &&
    Math.abs(Number(lat)) <= 90 &&
    Math.abs(Number(lon)) <= 180
  );
}
