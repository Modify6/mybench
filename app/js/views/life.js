/* ============================================================
 * views/life.js — 生活工具容器
 * ------------------------------------------------------------
 * 折扣 / 贷款 / 日期 / 坐标共用底部「生活」入口，
 * 顶部用分段控件切换，避免继续增加底部 Tab。
 * ============================================================ */

import { h, store, haptic } from '../util.js';
import { recordRecentTool } from '../data/tools.js';
import * as discountView from './discount.js';
import * as loanView from './loan.js';
import * as datesView from './dates.js';
import * as coordsView from './coords.js';

const TOOLS = [
  { id: 'discount', label: '折扣', view: discountView },
  { id: 'loan', label: '贷款', view: loanView },
  { id: 'dates', label: '日期', view: datesView },
  { id: 'coords', label: '坐标', view: coordsView },
];

const IDS = new Set(TOOLS.map((t) => t.id));
const STORE_KEY = 'life.tool';

export function render(root, params = {}) {
  root.innerHTML = '';

  const stored = String(store.get(STORE_KEY, 'discount') || 'discount');
  let active = IDS.has(params.tool) ? params.tool : IDS.has(stored) ? stored : 'discount';
  let cleanup = null;
  let initialParams = params;

  const host = h('div', { class: 'life-host' });
  const bar = h('div', { class: 'seg life-seg', role: 'tablist', 'aria-label': '生活工具' });

  const drawBar = () => {
    bar.replaceChildren(
      ...TOOLS.map((t) =>
        h('button', {
          class: 'seg-btn' + (t.id === active ? ' active' : ''),
          type: 'button',
          role: 'tab',
          'aria-selected': String(t.id === active),
          text: t.label,
          onclick: () => {
            if (t.id === active) return;
            active = t.id;
            initialParams = {};
            store.set(STORE_KEY, active);
            drawBar();
            drawTool();
            history.replaceState({ tab: 'life' }, '', `#/life?tool=${active}`);
            haptic(6);
          },
        }),
      ),
    );
  };

  const drawTool = () => {
    if (typeof cleanup === 'function') {
      try {
        cleanup();
      } catch {
        /* 单个工具清理失败不应阻塞切换 */
      }
    }
    cleanup = null;
    host.innerHTML = '';
    const tool = TOOLS.find((t) => t.id === active) || TOOLS[0];
    recordRecentTool(active);
    cleanup = tool.view.render(host, initialParams) || null;
  };

  store.set(STORE_KEY, active);
  drawBar();
  drawTool();

  root.append(bar, host);

  return () => {
    if (typeof cleanup === 'function') {
      try {
        cleanup();
      } catch {
        /* 忽略 */
      }
    }
  };
}
