export const HoaMaiBranch = () => <svg viewBox="0 0 180 96" aria-hidden="true">
  <path d="M-8 10 Q48 22 92 48 Q128 68 172 58" fill="none" stroke="#5c2810" strokeWidth="4" strokeLinecap="round"/>
  <path d="M44 26 Q56 50 42 74" fill="none" stroke="#5c2810" strokeWidth="2.5" strokeLinecap="round"/>
  <path d="M98 50 Q124 32 146 20" fill="none" stroke="#5c2810" strokeWidth="2.2" strokeLinecap="round"/>
  <g transform="translate(36,24)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(78,38) scale(1.18)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(132,30) scale(0.95)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
  <g transform="translate(46,66) scale(0.85)"><circle r="5" cy="-7" fill="#fda4af"/><circle r="5" cx="7" cy="-2" fill="#fb7185"/><circle r="5" cx="4" cy="6" fill="#fda4af"/><circle r="5" cx="-4" cy="6" fill="#fb7185"/><circle r="5" cx="-7" cy="-2" fill="#fda4af"/><circle r="3" fill="#be123c"/></g>
  <g transform="translate(154,58) scale(0.9)"><circle r="5" cy="-7" fill="#fde047"/><circle r="5" cx="7" cy="-2" fill="#facc15"/><circle r="5" cx="4" cy="6" fill="#fde047"/><circle r="5" cx="-4" cy="6" fill="#facc15"/><circle r="5" cx="-7" cy="-2" fill="#fde047"/><circle r="3.2" fill="#b45309"/></g>
</svg>;

export const BlossomPetal = ({ isPeach }: { isPeach: boolean }) => <svg viewBox="0 0 28 28" width="100%" height="100%" aria-hidden="true">
  <circle cx="14" cy="7" r="5" fill={isPeach ? '#fda4af' : '#fef08a'}/>
  <circle cx="20.6" cy="11.8" r="5" fill={isPeach ? '#fb7185' : '#facc15'}/>
  <circle cx="18.1" cy="19.6" r="5" fill={isPeach ? '#fda4af' : '#fde047'}/>
  <circle cx="9.9" cy="19.6" r="5" fill={isPeach ? '#fb7185' : '#facc15'}/>
  <circle cx="7.4" cy="11.8" r="5" fill={isPeach ? '#fda4af' : '#fef08a'}/>
  <circle cx="14" cy="14" r="3.4" fill={isPeach ? '#be123c' : '#b45309'}/>
</svg>;
export const TomatoSplat = () => <svg viewBox="0 0 80 80" aria-hidden="true">
  <path d="M40 12c6 0 8 10 15 9 8-1 14 7 9 14-4 6 6 12 3 19-3 8-13 5-17 11-4 6-12 7-17 1-5-6-15-1-17-9-2-8 7-12 2-19-5-7 3-17 11-14 7 2 5-12 11-12z" fill="#dc2626" opacity="0.92"/>
  <circle cx="24" cy="20" r="3.5" fill="#ef4444"/>
  <circle cx="62" cy="54" r="3" fill="#dc2626"/>
  <circle cx="15" cy="56" r="2.6" fill="#b91c1c"/>
  <ellipse cx="35" cy="30" rx="6" ry="3.5" fill="#fca5a5" opacity="0.45" transform="rotate(-24 35 30)"/>
</svg>;
