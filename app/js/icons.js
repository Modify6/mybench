/* ============================================================
 * icons.js — 内联 SVG 图标
 * ============================================================ */

export const icons = {
  home: `<path d="M4 10.7 12 4l8 6.7V19a1.4 1.4 0 0 1-1.4 1.4h-4.2v-5.7H9.6v5.7H5.4A1.4 1.4 0 0 1 4 19z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/>`,
  dev: `<path d="M9 6.4 3.6 12 9 17.6M15 6.4 20.4 12 15 17.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M13.4 4.8 10.6 19.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>`,
  life: `<rect x="3.4" y="3.4" width="7.2" height="7.2" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="13.4" y="3.4" width="7.2" height="7.2" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="3.4" y="13.4" width="7.2" height="7.2" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="13.4" y="13.4" width="7.2" height="7.2" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/>`,
  currency: `<path d="M4.5 8.5h13l-3.2-3.2M19.5 15.5h-13l3.2 3.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  units: `<path d="M3.2 9.2h17.6v5.6H3.2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/><path d="M7 9.2v2.4M10.6 9.2v3.4M14.2 9.2v2.4M17.8 9.2v3.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
  measure: `<circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  science: `<path d="M3 15.5c2.6 0 3.4-7 6-7s3.4 7 6 7 3.4-4.4 6-4.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/><path d="M3 19.5h18" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".35"/>`,
  invest: `<path d="M4 19V9.5M9.3 19V5.5M14.6 19v-6.5M19.9 19V7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4 15.2l5.3-4.4 5.3 2.6L19.9 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".55"/>`,
  discount: `<path d="M3.8 12.4V5.6a1.8 1.8 0 0 1 1.8-1.8h6.8l8 8-8.6 8.6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/><circle cx="8.4" cy="8.4" r="1.5" fill="currentColor"/><path d="M9.6 15.4l5.8-5.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  loan: `<rect x="2.6" y="6.2" width="18.8" height="11.6" rx="2.2" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="9.2" cy="10.7" r="1.15" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="14.8" cy="13.3" r="1.15" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M14.6 8.9 9.4 15.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
  dates: `<rect x="3.4" y="5.4" width="17.2" height="15.2" rx="2.6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M3.4 10.2h17.2M8.2 3.2v4.2M15.8 3.2v4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="15" r="1.35" fill="currentColor"/>`,
  coords: `<circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M3.6 12h16.8M12 3.6c2.1 2.3 3.2 5.2 3.2 8.4s-1.1 6.1-3.2 8.4c-2.1-2.3-3.2-5.2-3.2-8.4S9.9 5.9 12 3.6Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>`,

  brand: `<defs>
      <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#4ee0ff"/><stop offset=".5" stop-color="#8f7bff"/><stop offset="1" stop-color="#ff6ec7"/>
      </linearGradient>
      <linearGradient id="br" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#9fb4d8" stop-opacity=".5"/>
      </linearGradient>
    </defs>
    <path d="M20 4.5 34.5 30.5H5.5Z" fill="rgba(140,170,255,.08)" stroke="url(#bm)" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M1.5 19.5h16.5" stroke="url(#br)" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M21.5 20.5 39 13" stroke="#4ee0ff" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M21.5 21.6 39 20.6" stroke="#8f7bff" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M21.5 22.8 39 28.2" stroke="#ff6ec7" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="20" cy="21" r="1.6" fill="#fff"/>`,

  swap: `<path d="M7 4.5 4 7.5l3 3M4 7.5h11M17 19.5l3-3-3-3M20 16.5H9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  search: `<circle cx="11" cy="11" r="6.2" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M15.6 15.6 20 20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
  info: `<circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 11v5.4M12 8.1v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  refresh: `<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.4h-4.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  copy: `<rect x="8.4" y="8.4" width="10.2" height="10.2" rx="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M15.6 5.4H7.8a2.4 2.4 0 0 0-2.4 2.4v7.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/>`,
  share: `<circle cx="17.4" cy="6.4" r="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="6.6" cy="12" r="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="17.4" cy="17.6" r="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M8.8 10.9 15.2 7.6M8.8 13.1l6.4 3.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
};

export function svgIcon(name, cls = '') {
  const body = icons[name] || '';
  return `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${body}</svg>`;
}

export function brandSvg(cls = 'brand-mark') {
  return `<svg class="${cls}" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">${icons.brand}</svg>`;
}
