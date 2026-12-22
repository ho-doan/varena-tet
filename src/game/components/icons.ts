/**
 * Reusable inline SVG icons and Tết decorative artwork.
 */

export const COIN_SVG = `<svg class="coin-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#d99a1e" stroke="#fef08a" stroke-width="1.4"/><circle cx="10" cy="10" r="6" fill="none" stroke="#854d0e" stroke-width="1"/><path d="M10 6.5l1.3 2.4 2.7.5-1.9 2 .4 2.7-2.5-1.2-2.5 1.2.4-2.7-1.9-2 2.7-.5z" fill="#fef08a"/></svg>`;

export const CHIP_STACK_SVG = `<svg class="chip-stack-icon" viewBox="0 0 26 24" width="20" height="18" aria-hidden="true"><ellipse cx="13" cy="18" rx="10" ry="4.5" fill="#9c6c18" stroke="#f5d57a" stroke-width="1"/><ellipse cx="13" cy="14.5" rx="10" ry="4.5" fill="#c99324" stroke="#fef08a" stroke-width="1"/><ellipse cx="13" cy="11" rx="10" ry="4.5" fill="#b92b27" stroke="#f5d57a" stroke-width="1"/><ellipse cx="13" cy="7.5" rx="10" ry="4.5" fill="#e5b84b" stroke="#fff7cc" stroke-width="1.2"/><ellipse cx="13" cy="7.5" rx="5.5" ry="2.4" fill="none" stroke="#854d0e" stroke-width="0.9"/></svg>`;

export const TET_LANTERN_SVG = `<svg viewBox="0 0 40 62" width="32" height="50" aria-hidden="true">
  <line x1="20" y1="0" x2="20" y2="9" stroke="#fde047" stroke-width="2"/>
  <rect x="13" y="8" width="14" height="4" rx="1.5" fill="#d9a13b" stroke="#fef08a" stroke-width="0.6"/>
  <ellipse cx="20" cy="27" rx="15" ry="16" fill="url(#lanternRed)"/>
  <path d="M12 13 C7 22 7 32 12 41 M28 13 C33 22 33 32 28 41 M20 11 L20 43" fill="none" stroke="#fde047" stroke-opacity="0.62" stroke-width="1"/>
  <circle cx="20" cy="27" r="4.5" fill="#fde047" fill-opacity="0.92"/>
  <rect x="13" y="42" width="14" height="4" rx="1.5" fill="#d9a13b" stroke="#fef08a" stroke-width="0.6"/>
  <line x1="17" y1="46" x2="15" y2="59" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>
  <line x1="20" y1="46" x2="20" y2="61" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
  <line x1="23" y1="46" x2="25" y2="59" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>
  <defs>
    <radialGradient id="lanternRed" cx="42%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#ff8a5b"/>
      <stop offset="52%" stop-color="#dc2626"/>
      <stop offset="100%" stop-color="#7f1d1d"/>
    </radialGradient>
  </defs>
</svg>`;

export const HOA_MAI_BRANCH_SVG = `<svg viewBox="0 0 180 96" aria-hidden="true">
  <path d="M-8 10 Q48 22 92 48 Q128 68 172 58" fill="none" stroke="#5c2810" stroke-width="4" stroke-linecap="round"/>
  <path d="M44 26 Q56 50 42 74" fill="none" stroke="#5c2810" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M98 50 Q124 32 146 20" fill="none" stroke="#5c2810" stroke-width="2.2" stroke-linecap="round"/>
  <g transform="translate(36,24)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(78,38) scale(1.18)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(132,30) scale(0.95)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(46,66) scale(0.85)"><circle r="5" cy="-7" fill="#fda4af"/><circle r="5" cx="7" cy="-2" fill="#fb7185"/><circle r="5" cx="4" cy="6" fill="#fda4af"/><circle r="5" cx="-4" cy="6" fill="#fb7185"/><circle r="5" cx="-7" cy="-2" fill="#fda4af"/><circle r="3" fill="#be123c"/></g>
  <g transform="translate(154,58) scale(0.9)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
</svg>`;

export const BLOSSOM_PETAL_SVG = (isPeach: boolean) => `<svg viewBox="0 0 28 28" width="100%" height="100%" aria-hidden="true">
  <circle cx="14" cy="7" r="5" fill="${isPeach ? '#fda4af' : '#fef08a'}"/>
  <circle cx="20.6" cy="11.8" r="5" fill="${isPeach ? '#fb7185' : '#facc15'}"/>
  <circle cx="18.1" cy="19.6" r="5" fill="${isPeach ? '#fda4af' : '#fde047'}"/>
  <circle cx="9.9" cy="19.6" r="5" fill="${isPeach ? '#fb7185' : '#facc15'}"/>
  <circle cx="7.4" cy="11.8" r="5" fill="${isPeach ? '#fda4af' : '#fef08a'}"/>
  <circle cx="14" cy="14" r="3.4" fill="${isPeach ? '#be123c' : '#b45309'}"/>
</svg>`;
