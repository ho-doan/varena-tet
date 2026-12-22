import { useId } from 'react';

const paths = {
  leave: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  watchers: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  results: 'M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4v1a5 5 0 0 0 4 5m8-6h4v1a5 5 0 0 1-4 5m-4 2v6m-5 0h10',
  chat: 'M21 15a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3zM8 8h8m-8 5h5',
  replay: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  hint: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 4h4',
  sort: 'M6 20V4L3 7m3-3 3 3m4-2h8m-8 5h6m-6 5h4m-4 5h2',
  copy: 'M8 8h12v13H8zM4 16V3h12',
};

export function TableIcon({ name }: { name: keyof typeof paths }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

/**
 * Reusable inline SVG icons and Tết decorative artwork.
 */

export const CoinIcon = () => <svg className="coin-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#d99a1e" stroke="#fef08a" strokeWidth="1.4"/><circle cx="10" cy="10" r="6" fill="none" stroke="#854d0e" strokeWidth="1"/><path d="M10 6.5l1.3 2.4 2.7.5-1.9 2 .4 2.7-2.5-1.2-2.5 1.2.4-2.7-1.9-2 2.7-.5z" fill="#fef08a"/></svg>;

export const ChipStack = () => <svg className="chip-stack-icon" viewBox="0 0 26 24" width="20" height="18" aria-hidden="true"><ellipse cx="13" cy="18" rx="10" ry="4.5" fill="#9c6c18" stroke="#f5d57a" strokeWidth="1"/><ellipse cx="13" cy="14.5" rx="10" ry="4.5" fill="#c99324" stroke="#fef08a" strokeWidth="1"/><ellipse cx="13" cy="11" rx="10" ry="4.5" fill="#b92b27" stroke="#f5d57a" strokeWidth="1"/><ellipse cx="13" cy="7.5" rx="10" ry="4.5" fill="#e5b84b" stroke="#fff7cc" strokeWidth="1.2"/><ellipse cx="13" cy="7.5" rx="5.5" ry="2.4" fill="none" stroke="#854d0e" strokeWidth="0.9"/></svg>;

export function Lantern() {
  const gradient = useId();
  return <svg viewBox="0 0 40 62" width="32" height="50" aria-hidden="true">
  <line x1="20" y1="0" x2="20" y2="9" stroke="#fde047" strokeWidth="2"/>
  <rect x="13" y="8" width="14" height="4" rx="1.5" fill="#d9a13b" stroke="#fef08a" strokeWidth="0.6"/>
  <ellipse cx="20" cy="27" rx="15" ry="16" fill={`url(#${gradient})`}/>
  <path d="M12 13 C7 22 7 32 12 41 M28 13 C33 22 33 32 28 41 M20 11 L20 43" fill="none" stroke="#fde047" strokeOpacity="0.62" strokeWidth="1"/>
  <circle cx="20" cy="27" r="4.5" fill="#fde047" fillOpacity="0.92"/>
  <rect x="13" y="42" width="14" height="4" rx="1.5" fill="#d9a13b" stroke="#fef08a" strokeWidth="0.6"/>
  <line x1="17" y1="46" x2="15" y2="59" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round"/>
  <line x1="20" y1="46" x2="20" y2="61" stroke="#fde047" strokeWidth="2" strokeLinecap="round"/>
  <line x1="23" y1="46" x2="25" y2="59" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round"/>
  <defs>
    <radialGradient id={gradient} cx="42%" cy="38%" r="65%">
      <stop offset="0%" stopColor="#ff8a5b"/>
      <stop offset="52%" stopColor="#dc2626"/>
      <stop offset="100%" stopColor="#7f1d1d"/>
    </radialGradient>
  </defs>
</svg>;
}
