import type { CatePlay, Seat, TableCard, TableState } from '../gameTypes.ts';
import { GAME_RULES, visibleHand } from '../rules.ts';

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
  return visibleHand(gs, op, false, showAll);
}

export function resultCards(game: TableState, seat: Seat, self: boolean): TableCard[] {
  const { results } = GAME_RULES[game.gameId].table;
  if (results === 'lastTrick') return getCateResultCards(seat, game.cateTricks ?? []);
  if (results === 'finish') {
    if (seat.finishCards) return seat.finishCards;
    if (!seat.hand.length && seat.seat === game.lastPlayerIndex && game.lastCombo) return game.lastCombo.cards;
  }
  return visibleHand(game, seat, self);
}
