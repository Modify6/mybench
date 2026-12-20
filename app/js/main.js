/* ============================================================
 * main.js — 应用外壳与路由
 * ============================================================ */

import { h, $ } from './util.js';
import { svgIcon, brandSvg } from './icons.js';
import { openSearch } from './ui/search.js';
import { recordRecentTool } from './data/tools.js';
import { parseRoute, routeHash } from './routes.js';
import * as homeView from './views/home.js';
import * as currencyView from './views/currency.js';
import * as unitsView from './views/units.js';
import * as measureView from './views/measure.js';
import * as scienceView from './views/science.js';
import * as investView from './views/invest.js';
import * as devView from './views/dev.js';
import * as lifeView from './views/life.js';

const TABS = [
  { id: 'home', label: '首页', icon: 'home', view: homeView, title: '全部工具' },
  { id: 'currency', label: '汇率', icon: 'currency', view: currencyView, title: '汇率换算' },
  { id: 'units', label: '单位', icon: 'units', view: unitsView, title: '单位换算' },
  { id: 'science', label: '科学', icon: 'science', view: scienceView, title: '科学计算' },
  { id: 'dev', label: '开发', icon: 'dev', view: devView, title: '开发工具' },
  { id: 'life', label: '生活', icon: 'life', view: lifeView, title: '生活工具' },
  { id: 'measure', label: '测量', icon: 'measure', view: measureView, title: '测量工具', hidden: true, owner: 'home' },
  { id: 'invest', label: '投资', icon: 'invest', view: investView, title: '投资账本', hidden: true, owner: 'home' },
];

const TAB_IDS = new Set(TABS.map((t) => t.id));

const viewEl = $('#view');
const tabbarEl = $('#tabbar');

let currentId = null;
let cleanup = null;

function buildTabs() {
  tabbarEl.replaceChildren(
    ...TABS.filter((t) => !t.hidden).map((t) =>
      h(
        'button',
        {
          class: 'tab',
          type: 'button',
          dataset: { id: t.id },
          'aria-label': t.label,
          onclick: () => navigate(t.id),
        },
        h('span', { class: 'tab-ico', html: svgIcon(t.icon) }),
        h('span', { class: 'tab-label', text: t.label }),
      ),
    ),
  );
}

function markActive() {
  const activeId = TABS.find((t) => t.id === currentId)?.owner || currentId;
  for (const btn of tabbarEl.children) {
    btn.classList.toggle('active', btn.dataset.id === activeId);
  }
}

function navigate(id, { push = true, animate = true, params = {} } = {}) {
  const tab = TABS.find((t) => t.id === id) || TABS[0];
  const keys = Object.keys(params);
  const hasParams = keys.length > 0;
  if (currentId === tab.id && !hasParams) {
    markActive();
    if (push && location.hash.includes('?')) history.replaceState({ tab: tab.id }, '', `#/${tab.id}`);
    return;
  }

  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch {
      /* 视图清理失败不应阻塞导航 */
    }
  }
  cleanup = null;
  currentId = tab.id;

  viewEl.innerHTML = '';
  if (animate) {
    viewEl.classList.remove('view-enter');
    void viewEl.offsetWidth;
    viewEl.classList.add('view-enter');
  }

  try {
    cleanup = tab.view.render(viewEl, params) || null;
  } catch (err) {
    console.error(err);
    viewEl.append(
      h('div', { class: 'card' }, h('div', { class: 'card-title' }, '渲染失败'), h('p', { class: 'hint mt-12', text: String(err.message || err) })),
    );
  }

  markActive();
  window.scrollTo(0, 0);
  document.title = `${tab.title} · MyBench`;

  if (!['home', 'dev', 'life'].includes(tab.id)) {
    recordRecentTool(tab.id);
  }

  const target = routeHash(tab.id, params);
  if (push && location.hash !== target) {
    history.pushState({ tab: tab.id }, '', target);
  }
}

function readRoute() {
  return parseRoute(location.hash, TAB_IDS);
}

/* 全局搜索 */
function launchSearch() {
  openSearch({
    onOpen: (tab, params = {}) => navigate(tab, { params }),
    trigger: $('#search-btn'),
  });
}

$('#search-btn')?.addEventListener('click', launchSearch);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
    e.preventDefault();
    launchSearch();
  }
});

/* 品牌标识 */
const brand = $('.brand');
if (brand) brand.insertAdjacentHTML('afterbegin', brandSvg());

buildTabs();
const first = readRoute();
navigate(first.id, { push: false, params: first.params });

window.addEventListener('hashchange', () => {
  const route = readRoute();
  if (route.id !== currentId || Object.keys(route.params).length) navigate(route.id, { push: false, params: route.params });
});

window.addEventListener('popstate', () => {
  const route = readRoute();
  navigate(route.id, { push: false, params: route.params });
});

/* PWA：仅在 http(s) 下注册，file:// 打开时自动跳过 */
let updateBar = null;

function showUpdateBar() {
  if (updateBar || !document.body) return;
  updateBar = h(
    'div',
    { class: 'update-bar', role: 'status', 'aria-live': 'polite' },
    h('span', { class: 'update-dot' }),
    h('span', { class: 'update-text', text: '新版本已就绪' }),
    h('button', { class: 'btn primary sm', type: 'button', onclick: () => location.reload() }, '刷新'),
    h('button', {
      class: 'update-x',
      type: 'button',
      'aria-label': '稍后再说',
      text: '✕',
      onclick: () => {
        updateBar?.classList.remove('show');
        const el = updateBar;
        updateBar = null;
        setTimeout(() => el?.remove(), 260);
      },
    }),
  );
  document.body.append(updateBar);
  requestAnimationFrame(() => updateBar.classList.add('show'));
}

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', async () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let registration = null;
    try {
      registration = await navigator.serviceWorker.register('./sw.js');
    } catch {
      /* 离线缓存不可用时应用仍可正常使用 */
      return;
    }

    const watch = (worker) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && hadController) showUpdateBar();
      });
    };

    if (registration.waiting && hadController) showUpdateBar();
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) showUpdateBar();
    });
  });
}

/* 防止双击缩放（部分安卓浏览器） */
let lastTouch = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    if (now - lastTouch < 300) e.preventDefault();
    lastTouch = now;
  },
  { passive: false },
);
