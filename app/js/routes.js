/* ============================================================
 * routes.js — hash 路由解析（纯函数，可独立自检）
 * ------------------------------------------------------------
 * 输出 { id, params }；旧版 #/discount 等链接统一折叠到生活容器。
 * 不依赖 DOM 或视图，main.js 与 Node 自检共用。
 * ============================================================ */

export const DEFAULT_TAB = 'home';

/** 旧版独立页面，现在统一由 #/life?tool=... 承载 */
export const LEGACY_LIFE_IDS = ['discount', 'loan', 'dates', 'coords'];

const LIFE_ALIAS = new Set(LEGACY_LIFE_IDS);

/**
 * 解析 location.hash 或任意 `#/...` 字符串。
 * @param {string} hash
 * @param {Iterable<string>} validIds 允许的 Tab / 路由 id
 * @param {string} [fallback]
 */
export function parseRoute(hash, validIds, fallback = DEFAULT_TAB) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [idPart, query = ''] = raw.split('?');
  const params = {};
  if (query) {
    for (const [k, v] of new URLSearchParams(query)) params[k] = v;
  }

  if (LIFE_ALIAS.has(idPart)) {
    params.tool = idPart;
    return { id: 'life', params };
  }

  const ids = validIds instanceof Set ? validIds : new Set(validIds);
  return { id: ids.has(idPart) ? idPart : fallback, params };
}

/** 由路由 id 与参数生成规范 hash。 */
export function routeHash(id, params = {}) {
  const qs = new URLSearchParams(params).toString();
  return `#/${id}${qs ? `?${qs}` : ''}`;
}
