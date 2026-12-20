/* ============================================================
 * views/home.js — 全部工具总览
 * ------------------------------------------------------------
 * 顶部是置顶与最近使用，下面按换算 / 计算 / 生活分组平铺全部工具。
 * 每个入口都是普通 hash 链接，由 main.js 统一路由。
 * ============================================================ */

import { h, haptic, toast } from '../util.js';
import { pageHead, card } from '../ui/kit.js';
import { svgIcon } from '../icons.js';
import {
  TOOL_GROUPS,
  TOOLS,
  toolsByGroup,
  toolEntry,
  readRecentTools,
  readPinnedTools,
  togglePinned,
} from '../data/tools.js';

function toolCard(entry, { compact = false, pinned = false, onPin = null } = {}) {
  const link = h(
    'a',
    {
      class: `home-tool${compact ? ' compact' : ''}`,
      href: entry.href,
      'aria-label': `${entry.name}：${entry.desc}`,
    },
    h('span', { class: 'home-tool-ic', html: svgIcon(entry.icon) }),
    h(
      'span',
      { class: 'home-tool-main' },
      h('span', { class: 'home-tool-name', text: entry.name }),
      compact ? null : h('span', { class: 'home-tool-desc', text: entry.desc }),
    ),
  );

  if (compact) return link;

  const pinBtn = h(
    'button',
    {
      class: `home-pin${pinned ? ' on' : ''}`,
      type: 'button',
      'aria-label': `${pinned ? '取消置顶' : '置顶'} ${entry.name}`,
      'aria-pressed': String(pinned),
      title: pinned ? '取消置顶' : '置顶',
      onclick: (e) => {
        e.preventDefault();
        e.stopPropagation();
        onPin?.(entry);
      },
    },
    pinned ? '★' : '☆',
  );

  return h('div', { class: 'home-tile' }, link, pinBtn);
}

export function render(root) {
  const build = () => {
    root.innerHTML = '';
    const recent = readRecentTools();
    const pinned = readPinnedTools();

    const onPin = (entry) => {
      const result = togglePinned(entry.key);
      if (!result) return;
      if (result === 'full') {
        toast('最多置顶 8 个工具，先取消一个吧', 2600);
        return;
      }
      haptic(5);
      toast(result === 'on' ? `已置顶「${entry.name}」` : `已取消置顶「${entry.name}」`, 1500);
      build();
    };

    const apply = (entries, opts) => entries.map((entry) => toolCard(entry, { ...opts, onPin }));

    const pinnedCard = pinned.length
      ? card(
          { title: '置顶', note: `${pinned.length} 个`, delay: 0 },
          h('div', { class: 'home-grid' }, ...apply(pinned, { pinned: true })),
        )
      : null;

    const recentCard = recent.length
      ? card(
          { title: '最近使用', note: `${recent.length} 个`, delay: 0 },
          h('div', { class: 'home-recent' }, ...apply(recent, { compact: true })),
        )
      : card(
          { title: '最近使用', note: '打开工具后会出现在这里', delay: 0 },
          h('p', { class: 'small home-empty', text: `还没有使用记录。下面按分组列出了全部 ${TOOLS.length} 个工具，点任意一个开始。` }),
        );

    const groups = TOOL_GROUPS.map((group) =>
      card(
        { title: group.label, note: `${toolsByGroup(group.id).length} 个 · ${group.desc}`, delay: 1 },
        h(
          'div',
          { class: 'home-grid' },
          ...apply(toolsByGroup(group.id).map(toolEntry), {}),
        ),
      ),
    );

    root.append(
      pageHead({
        kicker: 'MyBench · 万物工作台',
        title: '你拥有的<em>全部工具</em>',
        desc: `${TOOLS.length} 个离线工具，按换算、计算与生活分组。点卡片右下角的 ☆ 可置顶；置顶与最近使用都只保存在本机。`,
      }),
      ...(pinnedCard ? [pinnedCard] : []),
      recentCard,
      ...groups,
      card(
        { title: '始终离线', note: `${TOOLS.length} 个工具 · 0 个请求`, delay: 1 },
        h(
          'p',
          { class: 'small' },
          '没有账号、没有上传、没有统计脚本。汇率快照与单位因子随安装包内置，计算全部在浏览器或 WebView 内完成；断网也能使用。',
        ),
      ),
    );
  };

  build();
  return () => {};
}
