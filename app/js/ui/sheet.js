/* ============================================================
 * sheet.js — 底部选择面板（货币 / 单位通用）
 * ============================================================ */

import { h } from '../util.js';
import { svgIcon } from '../icons.js';

let active = null;
let sheetSeq = 0;
let lastPointerTarget = null;
let lastPointerAt = 0;

document.addEventListener(
  'pointerdown',
  (e) => {
    lastPointerTarget = e.target instanceof HTMLElement ? e.target : null;
    lastPointerAt = performance.now();
  },
  true,
);

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement,
  );
}

export function closeSheet() {
  if (!active) return;
  const { overlay, onKey, trigger } = active;
  active = null;
  document.removeEventListener('keydown', onKey);
  overlay.classList.remove('open');
  document.body.style.overflow = '';
  setTimeout(() => overlay.remove(), 280);
  if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
    try {
      trigger.focus({ preventScroll: true });
    } catch {
      /* 触发元素可能已被视图重建，忽略 */
    }
  }
}

/**
 * @param {object} opt
 * @param {string} opt.title
 * @param {string} [opt.sub]
 * @param {string} [opt.placeholder]
 * @param {Array<{key:string,label:string,sub?:string,lead?:string,active?:boolean}>} opt.items
 * @param {(key:string)=>void} opt.onPick
 * @param {boolean} [opt.searchable]
 */
export function openSheet({ title, sub = '', placeholder = '搜索…', items, onPick, searchable = true }) {
  closeSheet();

  const pointerFresh = performance.now() - lastPointerAt < 1500;
  let trigger = null;
  if (pointerFresh && lastPointerTarget?.isConnected) {
    const candidate = lastPointerTarget.closest?.('button, [role="button"], [tabindex]');
    if (candidate && !candidate.closest('.sheet')) trigger = candidate;
  }
  if (!trigger) {
    const focused = document.activeElement;
    trigger = focused instanceof HTMLElement && focused !== document.body ? focused : null;
  }
  const titleId = `sheet-title-${++sheetSeq}`;
  const overlay = h('div', { class: 'sheet-overlay' });
  const list = h('div', { class: 'sheet-list' });

  const draw = (q = '') => {
    const query = q.trim().toLowerCase();
    list.innerHTML = '';
    const shown = items.filter(
      (it) =>
        !query ||
        it.label.toLowerCase().includes(query) ||
        (it.sub || '').toLowerCase().includes(query) ||
        it.key.toLowerCase().includes(query),
    );
    if (!shown.length) {
      list.append(h('div', { class: 'empty', text: '没有匹配项' }));
      return;
    }
    for (const it of shown) {
      list.append(
        h(
          'button',
          {
            class: 'sheet-item' + (it.active ? ' active' : ''),
            type: 'button',
            onclick: () => {
              onPick(it.key);
              closeSheet();
            },
          },
          h('span', { class: 'si-lead', text: it.lead || '' }),
          h(
            'span',
            { class: 'si-main' },
            h('span', { class: 'si-label', text: it.label }),
            it.sub ? h('span', { class: 'si-sub', text: it.sub }) : null,
          ),
          h('span', { class: 'si-check', html: it.active ? svgIcon('check') : '' }),
        ),
      );
    }
  };

  const search = searchable
    ? h('input', {
        class: 'sheet-input',
        type: 'search',
        placeholder,
        autocomplete: 'off',
        'aria-label': '搜索选项',
        oninput: (e) => draw(e.target.value),
      })
    : null;

  const panel = h(
    'div',
    {
      class: 'sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      tabindex: '-1',
    },
    h('div', { class: 'sheet-grab' }),
    h(
      'div',
      { class: 'sheet-hd' },
      h('div', {}, h('h3', { class: 'sheet-title', id: titleId, text: title }), sub ? h('p', { class: 'sheet-sub', text: sub }) : null),
      h('button', { class: 'sheet-x', type: 'button', 'aria-label': '关闭', html: svgIcon('close'), onclick: closeSheet }),
    ),
    searchable ? h('div', { class: 'sheet-search' }, h('span', { class: 'ss-ico', html: svgIcon('search') }), search) : null,
    list,
  );

  overlay.append(panel);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeSheet();
  });

  document.body.append(overlay);
  document.body.style.overflow = 'hidden';
  draw('');

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSheet();
      return;
    }
    if (e.key !== 'Tab') return;
    const itemsInPanel = focusables(panel);
    if (!itemsInPanel.length) {
      e.preventDefault();
      panel.focus({ preventScroll: true });
      return;
    }
    const firstEl = itemsInPanel[0];
    const lastEl = itemsInPanel[itemsInPanel.length - 1];
    const current = document.activeElement;
    const outside = !panel.contains(current);
    if (e.shiftKey && (current === firstEl || outside)) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && (current === lastEl || outside)) {
      e.preventDefault();
      firstEl.focus();
    }
  };
  document.addEventListener('keydown', onKey);

  active = { overlay, onKey, trigger };
  requestAnimationFrame(() => {
    overlay.classList.add('open');
    if (searchable && items.length > 8) search.focus({ preventScroll: true });
    else panel.focus({ preventScroll: true });
  });
}
