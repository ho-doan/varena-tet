import type { Card } from './cards.ts';
import type { GameId } from './engines/meta.ts';
import { isCard, type GameOptions, type PlayerAction, type Seat, type TableCard, type TableState } from './gameTypes.ts';

type ActivePhase = Exclude<TableState['phase'], 'gameover'>;
type Setting = keyof Pick<GameOptions, 'tienLenRules' | 'samInstantWin' | 'phomFish' | 'phomProgressive'>;

export interface PhaseRule {
  actions: readonly PlayerAction['type'][];
  seconds: number;
  mode: 'turn' | 'simultaneous' | 'decision';
}

export interface TableRules {
  center: 'combination' | 'stock' | 'trick' | 'stake' | 'pot' | 'community';
  opponents: 'count' | 'firstHidden' | 'flipped';
  showdown: 'all' | 'contenders';
  seats: 'anchors' | 'ring';
  results: 'hand' | 'finish' | 'lastTrick' | 'rows';
  compare: 'always' | 'contested' | 'never';
  preview: 'fish' | 'lastPlay' | null;
}

export interface GameRules {
  cards: number;
  firstSeatCards?: number;
  communityCards?: number;
  opening: ActivePhase;
  phases: Partial<Record<ActivePhase, PhaseRule>>;
  settings: readonly Setting[];
  table: TableRules;
}

const turn = (...actions: PlayerAction['type'][]): PhaseRule => ({ actions, seconds: 15, mode: 'turn' });
const decision = (...actions: PlayerAction['type'][]): PhaseRule => ({ actions, seconds: 5, mode: 'decision' });
export const fourPairsDecision = decision('play', 'watch_four_pairs');
const standard: TableRules = {
  center: 'stake', opponents: 'count', showdown: 'all', seats: 'anchors', results: 'hand', compare: 'always', preview: null,
};
const climbing: TableRules = { ...standard, center: 'combination', results: 'finish', compare: 'never' };
const betting: GameRules = {
  cards: 3, opening: 'betting', phases: { betting: turn('call', 'raise', 'fold', 'allin') },
  settings: [], table: { ...standard, center: 'pot', showdown: 'contenders', compare: 'contested' },
};
const phom: GameRules = {
  cards: 9, firstSeatCards: 10, opening: 'playing', phases: { playing: turn('draw', 'eat', 'discard') },
  settings: ['phomFish', 'phomProgressive'], table: { ...standard, center: 'stock', preview: 'fish' },
};

// A new GameId must declare both its rules here and its engine in engines.ts.
export const GAME_RULES: Readonly<Record<GameId, GameRules>> = {
  tienlen: {
    cards: 13, opening: 'playing', settings: ['tienLenRules'],
    phases: {
      playing: turn('play', 'pass', 'watch_four_pairs'),
      declaring: decision('declare_pigs', 'skip_pigs'), catching: decision('catch_pigs', 'skip_pigs'),
    },
    table: { ...climbing, preview: 'lastPlay' },
  },
  sam: {
    cards: 10, opening: 'declaring', settings: ['samInstantWin'],
    phases: { declaring: turn('declare_sam', 'skip_sam'), playing: turn('play', 'pass') },
    table: climbing,
  },
  phom,
  tala: {
    ...phom, settings: ['phomProgressive'],
    phases: { playing: turn('draw', 'eat', 'discard', 'send', 'finish_send') },
    table: { ...phom.table, preview: null },
  },
  cate: {
    cards: 6, opening: 'playing', settings: [], phases: { playing: turn('play', 'discard') },
    table: { ...standard, center: 'trick', results: 'lastTrick', compare: 'never' },
  },
  binh: {
    cards: 13, opening: 'arranging', settings: [],
    phases: { arranging: { ...turn('swap', 'auto', 'submit'), seconds: 45, mode: 'simultaneous' } },
    table: { ...standard, results: 'rows' },
  },
  lieng: betting,
  cao: {
    cards: 3, opening: 'reveal', settings: [],
    phases: { reveal: { ...turn('flip_one', 'reveal_all'), mode: 'simultaneous' } },
    table: { ...standard, center: 'pot', opponents: 'flipped' },
  },
  to: { ...betting, cards: 2, table: { ...betting.table, opponents: 'firstHidden' } },
  poker: { ...betting, cards: 2, communityCards: 5, table: { ...betting.table, seats: 'ring', center: 'community' } },
  xidach: { cards: 2, opening: 'playing', settings: [], phases: { playing: turn('hit', 'stand') }, table: standard },
};

export function phaseRule(game: Pick<TableState, 'gameId' | 'phase' | 'fourPairsWindow'>) {
  if (game.phase === 'gameover') return;
  if (game.gameId === 'tienlen' && game.fourPairsWindow) return fourPairsDecision;
  return GAME_RULES[game.gameId].phases[game.phase];
}

export function awaitingAction(p: Seat) {
  return !p.submitted && !p.done;
}

export function initialHand(deck: Card[], id: GameId, seat: number) {
  const { cards, firstSeatCards = cards } = GAME_RULES[id];
  const start = seat ? firstSeatCards + (seat - 1) * cards : 0;
  return deck.slice(start, start + (seat ? cards : firstSeatCards));
}

export function needsComparison(game: TableState) {
  const compare = GAME_RULES[game.gameId].table.compare;
  return compare === 'always' || (compare === 'contested' && game.players.filter(p => !p.folded).length > 1);
}

export function revealAtShowdown(game: TableState, p: Seat) {
  return game.phase === 'gameover' && (GAME_RULES[game.gameId].table.showdown === 'all' ||
    (!p.folded && game.players.some(other => other.id !== p.id && !other.folded)));
}

export function publicSeatStatus(game: TableState, p: Seat) {
  if (game.phase !== 'gameover') {
    if (game.gameId === 'xidach') return p.stood ? 'Đã dằn' : p.isDealer ? 'Nhà Cái' : 'Đang rút';
    if (game.gameId === 'binh') return p.submitted ? 'Đã báo binh' : 'Đang xếp bài';
  }
  return p.statusText;
}

// Server snapshots and local display use exactly the same per-card visibility policy.
export function visibleHand(game: TableState, p: Seat, self: boolean, showdown = true): TableCard[] {
  const { opponents } = GAME_RULES[game.gameId].table;
  const show = self || (showdown && revealAtShowdown(game, p)) || (game.gameId === 'tienlen' && p.declaredPigs);
  if (!show && game.gameId === 'tienlen' && game.tienLenRules?.payout === 'cards') return [];
  return p.hand.map((card, i) => {
    const open = show || (opponents === 'firstHidden' && i > 0) || (opponents === 'flipped' && p.revealed?.[i]);
    return open && isCard(card) ? { ...card } : { hidden: true };
  });
}
