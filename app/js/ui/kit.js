/* ============================================================
 * kit.js — 视图通用积木
 * ============================================================ */

import { h, copyText, shareText, toast, haptic } from '../util.js';
import { svgIcon } from '../icons.js';

export function pageHead({ kicker, title, desc }) {
  return h(
    'div',
    { class: 'page-head' },
    h('div', { class: 'kicker', text: kicker }),
    h('h1', { class: 'page-title', html: title }),
    desc ? h('p', { class: 'page-desc', text: desc }) : null,
  );
}

export function card({ title, note, noteType = '', delay = 0, glow = false, badge, badgeType = '', className = '' }, ...kids) {
  return h(
    'section',
    { class: `card ${glow ? 'glow' : ''} ${className}`.trim(), style: { '--d': delay } },
    title
      ? h(
          'div',
          { class: 'card-hd' },
          h('div', { class: 'card-title' }, h('span', { class: 'tick' }), title),
          badge
            ? h('span', { class: `badge ${badgeType}`.trim() }, badge)
            : note
              ? h('span', { class: `card-note ${noteType}`.trim(), text: note })
              : null,
        )
      : null,
    ...kids,
  );
}

export function notice(text, type = 'info', icon = 'info') {
  return h(
    'div',
    { class: `notice ${type === 'info' ? 'info' : ''}` },
    h('span', { class: 'ni', html: svgIcon(icon) }),
    h('span', { text }),
  );
}

export function metric(k, v, unit = '') {
  return h(
    'div',
    { class: 'metric' },
    h('div', { class: 'metric-k', text: k }),
    h('div', { class: 'metric-v' }, v, unit ? h('small', { text: '\u00A0' + unit }) : null),
  );
}

export function defList(rows) {
  return h(
    'dl',
    { class: 'defs' },
    ...rows.map(([k, v]) => h('div', { class: 'def' }, h('dt', { text: k }), h('dd', { html: v }))),
  );
}

/**
 * 结果操作条：复制 / 分享当前结果与推导。
 * @param {() => string} payload 生成纯文本内容
 * @param {string} [title] 分享标题
 */
export function resultActions(payload, title = 'MyBench') {
  const run = async (mode) => {
    let text = '';
    try {
      text = String(payload() || '');
    } catch {
      text = '';
    }
    if (!text) return;

    if (mode === 'copy') {
      const ok = await copyText(text);
      toast(ok ? '已复制结果' : '复制失败，请长按选择文本', ok ? 1600 : 3200);
      if (ok) haptic(6);
      return;
    }

    const res = await shareText({ title, text });
    if (res === 'copied') toast('系统分享不可用，已复制到剪贴板', 2600);
    else if (res === 'failed') toast('分享失败，请长按选择文本', 3000);
    if (res !== 'cancel') haptic(6);
  };

  return h(
    'div',
    { class: 'result-actions' },
    h(
      'button',
      { class: 'btn sm ghost', type: 'button', onclick: () => run('copy'), 'aria-label': '复制结果' },
      h('span', { class: 'ra-ico', html: svgIcon('copy') }),
      '复制',
    ),
    h(
      'button',
      { class: 'btn sm ghost', type: 'button', onclick: () => run('share'), 'aria-label': '分享结果' },
      h('span', { class: 'ra-ico', html: svgIcon('share') }),
      '分享',
    ),
  );
}
