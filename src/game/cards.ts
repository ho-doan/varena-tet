/**
 * Shared 52-card deck primitives, formatters, and crisp HTML/SVG card renderer.
 * Works identically in browser (pure ESM) and Node.js (server-authoritative engine).
 *
 * Interactive cards use a stationary .card outer button (stable hit area + strict z-index)
 * with a GPU-accelerated inner .card-inner surface that lifts smoothly when selected,
 * preventing lifted cards from occluding neighboring cards or causing mis-taps.
 */

export const SUITS = ['S', 'C', 'D', 'H'] as const; // ♠ < ♣ < ♦ < ♥ (Tiến Lên order)
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const; // 11=J, 12=Q, 13=K, 14=A

export type Suit = typeof SUITS[number];
export type Rank = typeof RANKS[number];

export interface Card {
  readonly r: Rank;
  readonly s: Suit;
  readonly id: string;
}

interface CardOptions {
  size?: string;
  interactive?: boolean;
  dataAttrs?: string;
  animate?: boolean;
  dealDelay?: number;
}

interface CardBackOptions extends CardOptions {
  label?: string;
  extraClass?: string;
  animClass?: string;
  zIndex?: number;
}

interface CardFaceOptions extends CardOptions {
  selected?: boolean;
  playable?: boolean;
  badge?: string;
  extraClass?: string;
  animClass?: string;
  zIndex?: number;
  tilt?: number;
}

interface FlipCardOptions extends CardOptions {
  label?: string;
  flipped?: boolean;
}

export const SUIT_SYMBOL = {
  S: '♠',
  C: '♣',
  D: '♦',
  H: '♥',
};

export const SUIT_NAME = {
  S: 'Bích',
  C: 'Tép',
  D: 'Rô',
  H: 'Cơ',
};

export const SUIT_COLOR = {
  S: 'black',
  C: 'black',
  D: 'red',
  H: 'red',
};

export const RANK_LABEL = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export function tlRankValue(rank: Rank) {
  return rank === 2 ? 12 : rank - 3;
}

export function suitValue(suit: Suit) {
  return SUITS.indexOf(suit);
}

export function liengSuitValue(suit: Suit) {
  return ['S', 'C', 'H', 'D'].indexOf(suit);
}

export function tlCardValue(card: Card) {
  return tlRankValue(card.r) * 4 + suitValue(card.s);
}

export function stdCardValue(card: Card) {
  return card.r * 4 + suitValue(card.s);
}

export function cardId(card: Pick<Card, 'r' | 's'>) {
  return `${card.r}${card.s}`;
}

export function createDeck() {
  const deck: Card[] = [];
  for (const s of SUITS) {
    for (const r of RANKS) {
      deck.push({ r, s, id: `${r}${s}` });
    }
  }
  return deck;
}

export function shuffleDeck(deck: readonly Card[]) {
  const arr = deck.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortCardsTienLen(cards: readonly Card[]) {
  return cards.slice().sort((a, b) => tlCardValue(a) - tlCardValue(b));
}

export function sortCardsBySuit(cards: readonly Card[]) {
  return cards.slice().sort((a, b) => {
    const ds = suitValue(a.s) - suitValue(b.s);
    if (ds !== 0) return ds;
    return a.r - b.r;
  });
}

export function sortCardsStandard(cards: readonly Card[]) {
  return cards.slice().sort((a, b) => {
    if (a.r !== b.r) return a.r - b.r;
    return suitValue(a.s) - suitValue(b.s);
  });
}

export function formatCardText(card: Card) {
  return `${RANK_LABEL[card.r]}${SUIT_SYMBOL[card.s]}`;
}

export function escapeHtml(str: unknown) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function renderSuitSvg(suit: Suit, className = '') {
  if (suit === 'S') {
    return `<svg viewBox="0 0 24 24" class="${className}" aria-hidden="true"><path fill="currentColor" d="M12 2.2C10.2 5.4 4.2 10 4.2 14.3c0 2.5 2 4.3 4.3 4.3 1.2 0 2.2-.5 2.9-1.2-.2 1.8-.9 3.3-2.1 4.4h5.4c-1.2-1.1-1.9-2.6-2.1-4.4.7.7 1.7 1.2 2.9 1.2 2.3 0 4.3-1.8 4.3-4.3 0-4.3-6-8.9-7.8-12.1z"/></svg>`;
  }
  if (suit === 'H') {
    return `<svg viewBox="0 0 24 24" class="${className}" aria-hidden="true"><path fill="currentColor" d="M12 20.8c-.4 0-8-5.4-8-11 0-2.9 2.2-5 4.8-5 1.5 0 2.6.8 3.2 1.9.6-1.1 1.7-1.9 3.2-1.9 2.6 0 4.8 2.1 4.8 5 0 5.6-7.6 11-8 11z"/></svg>`;
  }
  if (suit === 'D') {
    return `<svg viewBox="0 0 24 24" class="${className}" aria-hidden="true"><path fill="currentColor" d="M12 2.2l7.6 9.8L12 21.8 4.4 12z"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" class="${className}" aria-hidden="true"><path fill="currentColor" d="M12 2.6c-2.2 0-3.9 1.7-3.9 3.8 0 1 .4 1.9 1 2.6-.5-.2-1-.3-1.6-.3-2.2 0-3.9 1.7-3.9 3.8 0 2.1 1.7 3.8 3.9 3.8 1.5 0 2.7-.8 3.4-2-.2 2.4-.9 4.5-2.1 6.1h6.4c-1.2-1.6-1.9-3.7-2.1-6.1.7 1.2 1.9 2 3.4 2 2.2 0 3.9-1.7 3.9-3.8 0-2.1-1.7-3.8-3.9-3.8-.6 0-1.1.1-1.6.3.6-.7 1-1.6 1-2.6 0-2.1-1.7-3.8-3.9-3.8z"/></svg>`;
}

function renderCourtArt(rank: Rank, suit: Suit) {
  const isRed = suit === 'H' || suit === 'D';
  const primary = isRed ? '#a31c24' : '#1b2024';
  const gold = '#c29b48';
  const title = rank === 11 ? 'J' : rank === 12 ? 'Q' : 'K';

  if (rank === 13) {
    return `<div class="card-court">
      <svg viewBox="0 0 64 90" aria-hidden="true">
        <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke="${gold}" stroke-width="1.2"/>
        <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke="${primary}" stroke-opacity="0.22" stroke-width="0.8"/>
        <path d="M16 32 L21 19 L32 27 L43 19 L48 32 Z" fill="${gold}" stroke="${primary}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="32" cy="18" r="2.2" fill="${primary}"/>
        <circle cx="20" cy="18" r="1.8" fill="${primary}"/>
        <circle cx="44" cy="18" r="1.8" fill="${primary}"/>
        <path d="M22 44 C22 36, 42 36, 42 44 L44 58 L20 58 Z" fill="${primary}" opacity="0.9"/>
        <path d="M26 44 L32 52 L38 44" fill="none" stroke="${gold}" stroke-width="1.8"/>
        <text x="32" y="74" text-anchor="middle" font-family="Playfair Display, serif" font-size="14" font-weight="700" fill="${primary}">${title}</text>
      </svg>
    </div>`;
  }
  if (rank === 12) {
    return `<div class="card-court">
      <svg viewBox="0 0 64 90" aria-hidden="true">
        <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke="${gold}" stroke-width="1.2"/>
        <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke="${primary}" stroke-opacity="0.22" stroke-width="0.8"/>
        <path d="M17 34 Q24 22 32 16 Q40 22 47 34 Z" fill="${gold}" stroke="${primary}" stroke-width="1.2" stroke-linejoin="round"/>
        <ellipse cx="32" cy="48" rx="11" ry="13" fill="none" stroke="${primary}" stroke-width="1.4"/>
        <path d="M32 38 C36 44, 36 52, 32 58 C28 52, 28 44, 32 38 Z" fill="${primary}"/>
        <path d="M25 49 C29 45, 35 45, 39 49" fill="none" stroke="${gold}" stroke-width="1.6"/>
        <text x="32" y="74" text-anchor="middle" font-family="Playfair Display, serif" font-size="14" font-weight="700" fill="${primary}">${title}</text>
      </svg>
    </div>`;
  }
  return `<div class="card-court">
    <svg viewBox="0 0 64 90" aria-hidden="true">
      <rect x="4" y="4" width="56" height="82" rx="4" fill="none" stroke="${gold}" stroke-width="1.2"/>
      <rect x="7" y="7" width="50" height="76" rx="2" fill="none" stroke="${primary}" stroke-opacity="0.22" stroke-width="0.8"/>
      <path d="M20 26 L44 26 L40 19 L24 19 Z" fill="${primary}"/>
      <path d="M32 19 L46 13" stroke="${gold}" stroke-width="2" stroke-linecap="round"/>
      <path d="M21 36 L43 36 L43 50 C43 56, 32 62, 32 62 C32 62, 21 56, 21 50 Z" fill="none" stroke="${primary}" stroke-width="1.6"/>
      <path d="M26 42 L38 54 M38 42 L26 54" stroke="${gold}" stroke-width="1.8" stroke-linecap="round"/>
      <text x="32" y="75" text-anchor="middle" font-family="Playfair Display, serif" font-size="14" font-weight="700" fill="${primary}">${title}</text>
    </svg>
  </div>`;
}

function buildFaceContent(card: Card, badge = '') {
  const label = RANK_LABEL[card.r];
  const sym = SUIT_SYMBOL[card.s];
  let centerHtml = '';
  if (card.r === 14) {
    centerHtml = `<div class="card-ace">${renderSuitSvg(card.s, 'ace-svg')}</div>`;
  } else if (card.r >= 11 && card.r <= 13) {
    centerHtml = renderCourtArt(card.r, card.s);
  } else {
    const pips = PIP_LAYOUTS[card.r] || [[50, 50]];
    centerHtml = `<div class="card-pips">${pips.map(([x, y, flip]) =>
      `<span class="pip ${flip ? 'is-flip' : ''}" style="left:${x}%;top:${y}%">${sym}</span>`
    ).join('')}</div>`;
  }
  return `
    <span class="card-corner card-corner-tl">
      <span class="card-rank">${label}</span>
      <span class="card-suit">${sym}</span>
    </span>
    ${centerHtml}
    <span class="card-corner card-corner-br">
      <span class="card-rank">${label}</span>
      <span class="card-suit">${sym}</span>
    </span>
    <span class="card-sheen" aria-hidden="true"></span>
    ${badge ? `<span class="card-mini-tag">${escapeHtml(badge)}</span>` : ''}
  `;
}

function buildBackContent() {
  return `
    <img src="/images/card-back.jpg?v=tet" alt="" class="card-back-img" referrerpolicy="no-referrer" onerror="this.style.display='none'" />
    <span class="card-back-pattern" aria-hidden="true"></span>
  `;
}

export function renderCardFaceHtml(card: Card, opts: CardFaceOptions = {}) {
  const {
    selected = false,
    playable = true,
    size = 'md',
    interactive = false,
    badge = '',
    extraClass = '',
    dealDelay = 0,
    animate = false,
    animClass = 'anim-deal',
    zIndex = null,
    tilt = null,
    dataAttrs = '',
  } = opts;

  const colorClass = SUIT_COLOR[card.s] === 'red' ? 'is-red' : 'is-black';
  const label = RANK_LABEL[card.r];
  const cls = [
    'card',
    `card-${size}`,
    colorClass,
    selected ? 'is-selected' : '',
    !playable ? 'is-dimmed' : '',
    interactive ? 'is-interactive' : '',
    animate ? animClass : '',
    extraClass,
  ].filter(Boolean).join(' ');

  const styles = [];
  if (animate && dealDelay) styles.push(`--deal-delay:${dealDelay}ms`);
  if (zIndex !== null) styles.push(`z-index:${zIndex}`);
  if (tilt !== null) styles.push(`--tilt:${tilt}deg`);
  const styleAttr = styles.length ? `style="${styles.join(';')}"` : '';

  const tag = interactive ? 'button' : 'div';
  const btnType = interactive ? 'type="button"' : '';
  const aria = interactive
    ? `aria-label="${label} ${SUIT_NAME[card.s]}" aria-pressed="${selected ? 'true' : 'false'}"`
    : `aria-label="${label} ${SUIT_NAME[card.s]}"`;

  return `<${tag} ${btnType} class="${cls}" data-card-id="${card.id}" ${aria} ${styleAttr} ${dataAttrs}>
    <span class="card-inner">
      ${buildFaceContent(card, badge)}
    </span>
  </${tag}>`;
}

export function renderCardBackHtml(opts: CardBackOptions = {}) {
  const {
    size = 'md',
    extraClass = '',
    dealDelay = 0,
    animate = false,
    animClass = 'anim-deal',
    zIndex = null,
    interactive = false,
    label = 'Lật bài',
    dataAttrs = '',
  } = opts;

  const cls = [
    'card',
    'card-back',
    `card-${size}`,
    interactive ? 'is-interactive' : '',
    animate ? animClass : '',
    extraClass,
  ].filter(Boolean).join(' ');

  const styles = [];
  if (animate && dealDelay) styles.push(`--deal-delay:${dealDelay}ms`);
  if (zIndex !== null) styles.push(`z-index:${zIndex}`);
  const styleAttr = styles.length ? `style="${styles.join(';')}"` : '';

  const tag = interactive ? 'button' : 'div';
  const btnType = interactive ? 'type="button"' : '';
  const aria = interactive ? `aria-label="${escapeHtml(label)}"` : 'aria-hidden="true"';

  return `<${tag} ${btnType} class="${cls}" ${aria} ${styleAttr} ${dataAttrs}>
    <span class="card-inner card-inner-back">
      ${buildBackContent()}
    </span>
  </${tag}>`;
}

/**
 * 3D flippable card for Bài Cào "Nặn bài" and dramatic reveals.
 */
export function renderFlipCardHtml(card: Card, opts: FlipCardOptions = {}) {
  const {
    flipped = false,
    size = 'lg',
    interactive = false,
    label = 'Lật bài',
    dataAttrs = '',
    animate = false,
    dealDelay = 0,
  } = opts;

  const colorClass = SUIT_COLOR[card.s] === 'red' ? 'is-red' : 'is-black';
  const cls = [
    'card-flip-slot',
    `card-${size}`,
    flipped ? 'is-flipped' : '',
    interactive ? 'is-interactive' : '',
    animate ? 'anim-deal' : '',
  ].filter(Boolean).join(' ');
  const styleAttr = animate && dealDelay ? `style="--deal-delay:${dealDelay}ms"` : '';
  const tag = interactive ? 'button' : 'div';
  const btnType = interactive ? 'type="button"' : '';

  return `<${tag} ${btnType} class="${cls}" aria-label="${escapeHtml(label)}" ${styleAttr} ${dataAttrs}>
    <span class="card-flip-rotor">
      <span class="card-flip-face card-flip-back card-back">${buildBackContent()}</span>
      <span class="card-flip-face card-flip-front ${colorClass}">${buildFaceContent(card)}</span>
    </span>
  </${tag}>`;
}
