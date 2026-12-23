import { RANK_LABEL, SUIT_SYMBOL, type Card, type Rank, type Suit } from '../../game/cards';

const PIP_LAYOUTS: Partial<Record<Rank, [number, number, boolean?][]>> = {
  2: [[50, 22], [50, 78, true]],
  3: [[50, 20], [50, 50], [50, 80, true]],
  4: [[28, 22], [72, 22], [28, 78, true], [72, 78, true]],
  5: [[28, 22], [72, 22], [50, 50], [28, 78, true], [72, 78, true]],
  6: [[28, 20], [72, 20], [28, 50], [72, 50], [28, 80, true], [72, 80, true]],
  7: [[28, 20], [72, 20], [50, 35], [28, 50], [72, 50], [28, 80, true], [72, 80, true]],
  8: [[28, 20], [72, 20], [50, 34], [28, 50], [72, 50], [50, 66, true], [28, 80, true], [72, 80, true]],
  9: [[28, 18], [72, 18], [28, 39], [72, 39], [50, 50], [28, 61, true], [72, 61, true], [28, 82, true], [72, 82, true]],
  10: [[28, 18], [72, 18], [50, 29], [28, 39], [72, 39], [28, 61, true], [72, 61, true], [50, 71, true], [28, 82, true], [72, 82, true]],
};

function SuitIcon({ suit }: { suit: Suit }) {
  if (suit === 'S') {
    return <svg viewBox="0 0 24 24" className="ace-svg" aria-hidden="true"><path fill="currentColor" d="M12 2.2C10.2 5.4 4.2 10 4.2 14.3c0 2.5 2 4.3 4.3 4.3 1.2 0 2.2-.5 2.9-1.2-.2 1.8-.9 3.3-2.1 4.4h5.4c-1.2-1.1-1.9-2.6-2.1-4.4.7.7 1.7 1.2 2.9 1.2 2.3 0 4.3-1.8 4.3-4.3 0-4.3-6-8.9-7.8-12.1z"/></svg>;
  }
  if (suit === 'H') {
    return <svg viewBox="0 0 24 24" className="ace-svg" aria-hidden="true"><path fill="currentColor" d="M12 20.8c-.4 0-8-5.4-8-11 0-2.9 2.2-5 4.8-5 1.5 0 2.6.8 3.2 1.9.6-1.1 1.7-1.9 3.2-1.9 2.6 0 4.8 2.1 4.8 5 0 5.6-7.6 11-8 11z"/></svg>;
  }
  if (suit === 'D') {
    return <svg viewBox="0 0 24 24" className="ace-svg" aria-hidden="true"><path fill="currentColor" d="M12 2.2l7.6 9.8L12 21.8 4.4 12z"/></svg>;
  }
  return <svg viewBox="0 0 24 24" className="ace-svg" aria-hidden="true"><path fill="currentColor" d="M12 2.6c-2.2 0-3.9 1.7-3.9 3.8 0 1 .4 1.9 1 2.6-.5-.2-1-.3-1.6-.3-2.2 0-3.9 1.7-3.9 3.8 0 2.1 1.7 3.8 3.9 3.8 1.5 0 2.7-.8 3.4-2-.2 2.4-.9 4.5-2.1 6.1h6.4c-1.2-1.6-1.9-3.7-2.1-6.1.7 1.2 1.9 2 3.4 2 2.2 0 3.9-1.7 3.9-3.8 0-2.1-1.7-3.8-3.9-3.8-.6 0-1.1.1-1.6.3.6-.7 1-1.6 1-2.6 0-2.1-1.7-3.8-3.9-3.8z"/></svg>;
}

function CourtArt({ rank, suit }: { rank: Rank; suit: Suit }) {
  const isRed = suit === 'H' || suit === 'D';
  const primary = isRed ? '#a31c24' : '#1b2024';
  const gold = '#c29b48';
  const title = rank === 11 ? 'J' : rank === 12 ? 'Q' : 'K';

  if (rank === 13) {
    return <div className="card-court">
      <svg viewBox="0 0 64 90" aria-hidden="true">
        <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke={gold} strokeWidth="1.2"/>
        <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke={primary} strokeOpacity="0.22" strokeWidth="0.8"/>
        <path d="M16 32 L21 19 L32 27 L43 19 L48 32 Z" fill={gold} stroke={primary} strokeWidth="1.2" strokeLinejoin="round"/>
        <circle cx="32" cy="18" r="2.2" fill={primary}/>
        <circle cx="20" cy="18" r="1.8" fill={primary}/>
        <circle cx="44" cy="18" r="1.8" fill={primary}/>
        <path d="M22 44 C22 36, 42 36, 42 44 L44 58 L20 58 Z" fill={primary} opacity="0.9"/>
        <path d="M26 44 L32 52 L38 44" fill="none" stroke={gold} strokeWidth="1.8"/>
        <text x="32" y="74" textAnchor="middle" fontFamily="Playfair Display, serif" fontSize="14" fontWeight="700" fill={primary}>{title}</text>
      </svg>
    </div>;
  }
  if (rank === 12) {
    return <div className="card-court">
      <svg viewBox="0 0 64 90" aria-hidden="true">
        <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke={gold} strokeWidth="1.2"/>
        <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke={primary} strokeOpacity="0.22" strokeWidth="0.8"/>
        <path d="M17 34 Q24 22 32 16 Q40 22 47 34 Z" fill={gold} stroke={primary} strokeWidth="1.2" strokeLinejoin="round"/>
        <ellipse cx="32" cy="48" rx="11" ry="13" fill="none" stroke={primary} strokeWidth="1.4"/>
        <path d="M32 38 C36 44, 36 52, 32 58 C28 52, 28 44, 32 38 Z" fill={primary}/>
        <path d="M25 49 C29 45, 35 45, 39 49" fill="none" stroke={gold} strokeWidth="1.6"/>
        <text x="32" y="74" textAnchor="middle" fontFamily="Playfair Display, serif" fontSize="14" fontWeight="700" fill={primary}>{title}</text>
      </svg>
    </div>;
  }
  return <div className="card-court">
    <svg viewBox="0 0 64 90" aria-hidden="true">
      <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke={gold} strokeWidth="1.2"/>
      <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke={primary} strokeOpacity="0.22" strokeWidth="0.8"/>
      <path d="M20 26 L44 26 L40 19 L24 19 Z" fill={primary}/>
      <path d="M32 19 L46 13" stroke={gold} strokeWidth="2" strokeLinecap="round"/>
      <path d="M21 36 L43 36 L43 50 C43 56, 32 62, 32 62 C32 62, 21 56, 21 50 Z" fill="none" stroke={primary} strokeWidth="1.6"/>
      <path d="M26 42 L38 54 M38 42 L26 54" stroke={gold} strokeWidth="1.8" strokeLinecap="round"/>
      <text x="32" y="75" textAnchor="middle" fontFamily="Playfair Display, serif" fontSize="14" fontWeight="700" fill={primary}>{title}</text>
    </svg>
  </div>;
}

export function FaceArt({ card, badge, compact }: { card: Card; badge?: string; compact?: boolean }) {
  if (compact) return <span className="card-corner card-corner-tl">
    <span className="card-rank">{RANK_LABEL[card.r]}</span>
    <span className="card-suit"><SuitIcon suit={card.s} /></span>
  </span>;
  const suit = SUIT_SYMBOL[card.s];
  const corner = <>
    <span className="card-rank">{RANK_LABEL[card.r]}</span>
    <span className="card-suit">{suit}</span>
  </>;
  return (
    <>
      <span className="card-corner card-corner-tl">{corner}</span>
      {card.r === 14 ? (
        <div className="card-ace"><SuitIcon suit={card.s} /></div>
      ) : card.r >= 11 ? (
        <CourtArt rank={card.r} suit={card.s} />
      ) : (
        <div className="card-pips">
          {PIP_LAYOUTS[card.r]?.map(([x, y, flip], i) => (
            <span key={i} className={flip ? 'pip is-flip' : 'pip'} style={{ left: x + '%', top: y + '%' }}>{suit}</span>
          ))}
        </div>
      )}
      <span className="card-corner card-corner-br">{corner}</span>
      <span className="card-sheen" aria-hidden="true" />
      {badge && <span className="card-mini-tag">{badge}</span>}
    </>
  );
}

export function BackArt() {
  return (
    <>
      <img src="/images/card-back.jpg?v=tet" alt="" className="card-back-img" referrerPolicy="no-referrer"
        onError={event => { event.currentTarget.hidden = true; }} />
      <span className="card-back-pattern" aria-hidden="true" />
    </>
  );
}
