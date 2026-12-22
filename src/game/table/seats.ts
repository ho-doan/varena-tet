import { isCard, type Seat, type TableCard, type TableState } from '../gameTypes.ts';
import { showPokerHand } from '../engines/poker.ts';

export function mapOpponentSeats(players: Seat[], viewerIdx: number, clockwise = false) {
  const n = players.length;
  const order = [];
  for (let i = 1; i < n; i++) {
    order.push(players[(viewerIdx + i) % n]);
  }
  // Anchors below start on the right. Clockwise from the bottom starts on the left.
  if (n > 6) return order.map((player, i) => ({ player, anchor: `ring-${i}` }));
  if (clockwise) order.reverse();
  if (n === 2) {
    return [{ player: order[0], anchor: 'top' }];
  }
  if (n === 3) {
    return [
      { player: order[0], anchor: 'right-high' },
      { player: order[1], anchor: 'left-high' },
    ];
  }
  if (n === 4) {
    return [
      { player: order[0], anchor: 'right' },
      { player: order[1], anchor: 'top' },
      { player: order[2], anchor: 'left' },
    ];
  }
  if (n === 5) {
    return [
      { player: order[0], anchor: 'right' },
      { player: order[1], anchor: 'top-right' },
      { player: order[2], anchor: 'top-left' },
      { player: order[3], anchor: 'left' },
    ];
  }
  return [
    { player: order[0], anchor: 'right-low' },
    { player: order[1], anchor: 'right-high' },
    { player: order[2], anchor: 'top' },
    { player: order[3], anchor: 'left-high' },
    { player: order[4], anchor: 'left-low' },
  ];
}

export function getOpponentDisplayCards(op: Seat, gs: TableState, showAll: boolean): TableCard[] {
  const hand = op.hand || [];
  if (gs.gameId === 'poker' && !showPokerHand(gs, op)) return hand.map(() => ({ hidden: true }));
  if (showAll) return hand.map((c) => (!isCard(c) ? { hidden: true } : c));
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
