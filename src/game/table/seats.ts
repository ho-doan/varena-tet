import { isCard, type CatePlay, type Seat, type TableCard, type TableState } from '../gameTypes.ts';
import { showPokerHand } from '../engines/poker.ts';

// Starting at six o'clock, increasing seat numbers go left, up, then right.
// Translate by the same fraction of each seat's size to keep it inside the felt.
export function seatPoint(index: number, count: number) {
  const angle = 2 * Math.PI * index / count;
  const x = (50 - 50 * Math.sin(angle)).toFixed(3);
  const y = (50 + 50 * Math.cos(angle)).toFixed(3);
  return { left: x + '%', top: y + '%', translate: `-${x}% -${y}%` };
}

const anchors: Record<number, string[]> = {
  2: ['top'],
  3: ['left-high', 'right-high'],
  4: ['left', 'top', 'right'],
  5: ['left', 'top-left', 'top-right', 'right'],
  6: ['left-low', 'left-high', 'top', 'right-high', 'right-low'],
};

export function mapOpponentSeats(players: Seat[], viewerIdx: number) {
  const count = players.length;
  return Array.from({ length: count - 1 }, (_, i) => ({
    player: players[(viewerIdx + i + 1) % count],
    anchor: anchors[count]?.[i] ?? `ring-${i}`,
  }));
}

// A sweep ends on trick four. An instant win has no plays to show.
export function getCateResultCards(seat: Seat, tricks: CatePlay[][]): TableCard[] {
  const last = tricks.at(-1);
  if (!last?.length) return seat.hand;
  const play = last.find(p => p.seat === seat.seat);
  if (!play) return [];
  return [play.down ? { hidden: true } : play.card];
}

export function getOpponentDisplayCards(op: Seat, gs: TableState, showAll: boolean): TableCard[] {
  const hand = op.hand || [];
  if (gs.gameId === 'poker' && !showPokerHand(gs, op)) return hand.map(() => ({ hidden: true }));
  if (showAll || op.declaredPigs) return hand.map((c) => (!isCard(c) ? { hidden: true } : c));
  if (gs.gameId === 'to') {
    // Xì Tố: card 0 is always secret hole card; cards 1+ are face-up
    return hand.map((c, i) => (i === 0 || !isCard(c) ? { hidden: true } : c));
  }
  if (gs.gameId === 'cao') {
    // Bài Cào: reveal only cards already flipped by player/bot
    return hand.map((c, i) => (op.revealed?.[i] && isCard(c) ? c : { hidden: true }));
  }
  return hand.map(() => ({ hidden: true }));
}
