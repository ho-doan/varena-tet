/** Shared 52-card deck primitives and formatters for Node and the browser. */
export const SUITS = ['S', 'C', 'D', 'H'] as const; // ♠ < ♣ < ♦ < ♥ (Tiến Lên order)
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const; // 11=J, 12=Q, 13=K, 14=A

export type Suit = typeof SUITS[number];
export type Rank = typeof RANKS[number];

export interface Card {
  readonly r: Rank;
  readonly s: Suit;
  readonly id: string;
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
