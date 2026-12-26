import type { GameId } from './engines/meta.ts';
import type { Card } from './cards.ts';
import type { validateBinhArrangement } from './engines/binh.ts';
import type { TienLenRules } from './engines/tienlenRules.ts';

export interface TienLenCombo {
  type: 'single' | 'pair' | 'triple' | 'four' | 'straight' | '3pairs' | '4pairs';
  label: string;
  length: number;
  highVal: number;
  cards: Card[];
}

export type TableCard = Card | { hidden: true };
export interface CatePlay {
  seat: number;
  card: TableCard;
  down: boolean;
}
export function isCard(card: TableCard): card is Card {
  return !('hidden' in card);
}

export interface Player {
  id: string;
  name: string;
  avatar?: number;
  chips: number;
  isBot: boolean;
}

export interface BinhSpecial {
  name: string;
  bonus: number;
  topLabel?: string;
}

export interface Seat extends Player {
  /** Signed table total before this deal. Betting chips belong to this deal only. */
  openingScore?: number;
  queuedCardIds?: string[];
  watchFourPairs?: boolean;
  khap?: Card[][];
  finishCards?: Card[];
  declaredPigs?: boolean;
  pigCall?: string;
  hand: TableCard[];
  seat: number;
  handCount?: number;
  statusText: string;
  passed?: boolean;
  finishedRank?: number | null;
  folded?: boolean;
  allIn?: boolean;
  revealed?: boolean[] | null;
  stood?: boolean;
  discards?: Card[];
  discardCount?: number;
  tung?: number;
  eaten?: Card[];
  melds?: Card[][];
  deadwood?: number;
  chiEval?: ReturnType<typeof validateBinhArrangement> | null;
  special?: BinhSpecial | null;
  delta: number;
  submitted?: boolean;
  binhHint?: { position: number; total: number };
  done?: boolean;
  isDealer?: boolean;
  bet?: number;
  roundBet?: number;
  acted?: boolean;
}

export interface Viewer extends Seat {
  hand: Card[];
}

export function tableScore(player: Seat, game: TableState) {
  return (player.openingScore ?? 0) + (game.phase === 'gameover' ? player.delta : 0);
}

export function isViewer(seat: Seat): seat is Viewer {
  return seat.hand.every(isCard);
}

// Signed from the first seat's perspective. Special hands and double fouls skip individual rows.
export interface BinhPair {
  first: string;
  second: string;
  units: number;
  rows?: [number, number, number];
  sweep?: number;
}

export interface PlayerResult {
  rank: number;
  units?: number;
  baseDelta?: number;
  isDealer?: boolean;
  playerId: string;
  name: string;
  delta: number;
  handLabel: string;
}

// Common fields consumed by the table for both local and server-projected games.
export interface TableState {
  closingChop?: { by: number; over: number };
  dealEndsAt?: number;
  settledAt?: number;
  turnEndsAt?: number;
  fourPairsWindow?: boolean;
  gameId: GameId;
  players: Seat[];
  phase: 'playing' | 'betting' | 'arranging' | 'reveal' | 'declaring' | 'catching' | 'gameover';
  tienLenRules?: TienLenRules;
  samInstantWin?: boolean;
  samCaller?: number | null;
  pigTargets?: string[];
  settlements?: string[];
  betAmount: number;
  currentTurn: number;
  log: string;
  results?: PlayerResult[] | null;
  currentBet?: number;
  pot?: number;
  lastCombo?: TienLenCombo | null;
  lastPlayerIndex?: number | null;
  mustIncludeCardId?: string | null;
  trickHistory?: { playerId: string; playerName: string; combo: TienLenCombo }[];
  cateTricks?: CatePlay[][];
  turnStep?: 'discard' | 'draw_or_eat' | 'send' | null;
  phomProgressive?: boolean;
  lastDiscard?: { card: Card; fromIndex: number } | null;
  previousDiscard?: Card;
  stockCount?: number;
  fishCard?: Card;
  stock?: Card[];
  street?: number | null;
  board?: Card[];
  minRaise?: number;
  dealerIndex?: number | null;
  chiComparisons?: string[];
  binhPairs?: BinhPair[];
  bombEvent?: string | null;
}

export type PlayerAction =
  | { type: 'watch_four_pairs'; enabled: boolean }
  | { type: 'declare_sam' | 'skip_sam' }
  | { type: 'declare_pigs' | 'skip_pigs' }
  | { type: 'catch_pigs'; targetId: string; guess: string[] }
  | { type: 'play'; cardIds: string[] }
  | { type: 'submit'; cardIds?: string[] }
  | { type: 'discard'; cardId: string }
  | { type: 'send'; cardId: string; targetId: string; meldIndex: number }
  | { type: 'finish_send' }
  | { type: 'swap'; i: number; j: number }
  | { type: 'raise'; amount: number }
  | { type: 'flip_one'; cardIndex: number }
  | { type: 'pass' | 'draw' | 'eat' | 'auto' | 'reveal_all' | 'fold' | 'call' | 'allin' | 'hit' | 'stand' };

function isCardIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string');
}

export function isPlayerAction(value: unknown): value is PlayerAction {
  if (!value || typeof value !== 'object' || !('type' in value)) return false;
  switch (value.type) {
    case 'watch_four_pairs': return 'enabled' in value && typeof value.enabled === 'boolean';
    case 'catch_pigs': return 'targetId' in value && typeof value.targetId === 'string'
      && 'guess' in value && isCardIds(value.guess) && value.guess.length > 0 && value.guess.length <= 4;
    case 'declare_pigs': case 'skip_pigs': return true;
    case 'declare_sam': case 'skip_sam': return true;
    case 'play': return 'cardIds' in value && isCardIds(value.cardIds);
    case 'submit': return !('cardIds' in value) || isCardIds(value.cardIds);
    case 'discard': return 'cardId' in value && typeof value.cardId === 'string';
    case 'send': return 'cardId' in value && typeof value.cardId === 'string'
      && 'targetId' in value && typeof value.targetId === 'string'
      && 'meldIndex' in value && Number.isInteger(value.meldIndex);
    case 'finish_send': return true;
    case 'swap': return 'i' in value && 'j' in value && Number.isInteger(value.i) && Number.isInteger(value.j);
    case 'raise': return 'amount' in value && Number.isFinite(value.amount);
    case 'flip_one': return 'cardIndex' in value && Number.isInteger(value.cardIndex);
    case 'pass': case 'draw': case 'eat': case 'auto': case 'reveal_all':
    case 'fold': case 'call': case 'allin': case 'hit': case 'stand':
      return true;
    default: return false;
  }
}

export interface GameOptions {
  samInstantWin?: boolean;
  samOpenerId?: string;
  phomFish?: boolean;
  phomProgressive?: boolean;
  tienLenRules?: Partial<TienLenRules>;
  cateOpenerId?: string;
  tienLenOpeningOrder?: string[];
  betAmount?: number;
  dealerIndex?: number;
}

export type ActionResult =
  | { ok: true; sound: string; finished?: boolean }
  | { ok: false; error: string };

// Only the local engine and the room server hold complete hands and undealt cards.
interface Match<G extends GameId, Fields extends object> extends TableState {
  gameId: G;
  players: (Viewer & Fields)[];
  results: PlayerResult[] | null;
}

interface BettingSeat {
  bet: number;
  folded: boolean;
  allIn: boolean;
  acted: boolean;
}

type PhomMatch<G extends 'phom' | 'tala'> = Match<G, {
  discards: Card[];
  discardCount: number;
  eaten: Card[];
  melds: Card[][];
  deadwood: number;
  isMom: boolean;
  isU: boolean;
}> & {
  layOrder?: number[];
  stock: Card[];
  turnStep: NonNullable<TableState['turnStep']>;
  lastDiscard: { card: Card; fromIndex: number } | null;
};

export interface GameStates {
  sam: Match<'sam', { passed: boolean }> & {
    samInstantWin: boolean;
    samCaller: number | null;
    opener: number;
    lastCombo: TienLenCombo | null;
    lastPlayerIndex: number | null;
    settlements: string[];
    playedCards: Card[];
    samLiable?: number;
  };
  tienlen: Match<'tienlen', { passed: boolean; finishedRank: number | null }> & {
    queuedPlayAt?: number;
    tienLenRules: TienLenRules;
    wonWithThreeSpades?: boolean;
    congSeats?: number[];
    liableSeat?: number;
    skippedBlocker?: number;
    pigQueue: number[];
    pigTargets: string[];
    settlements: string[];
    mustIncludeCardId: string | null;
    lastCombo: TienLenCombo | null;
    lastPlayerIndex: number | null;
    trickHistory: NonNullable<TableState['trickHistory']>;
    playedCards: Card[];
    finishOrder: string[];
    roundNumber: number;
    bombEvent: string | null;
  };
  phom: PhomMatch<'phom'>;
  tala: PhomMatch<'tala'>;
  cate: Match<'cate', { tung: number }> & {
    cateTricks: CatePlay[][];
  };
  binh: Match<'binh', {
    submitted: boolean;
    special: BinhSpecial | null;
    chiEval: ReturnType<typeof validateBinhArrangement> | null;
  }> & { chiComparisons: string[] };
  lieng: Match<'lieng', BettingSeat> & { pot: number; currentBet: number };
  cao: Match<'cao', { revealed: boolean[]; done: boolean }> & { pot: number };
  to: Match<'to', BettingSeat & { roundBet: number }> & {
    street: number;
    deck: Card[];
    pot: number;
    currentBet: number;
  };
  poker: Match<'poker', BettingSeat & { roundBet: number }> & {
    dealerIndex: number;
    board: Card[];
    deck: Card[];
    street: number;
    pot: number;
    currentBet: number;
    minRaise: number;
  };
  xidach: Match<'xidach', { isDealer: boolean; stood: boolean; checked: boolean }> & {
    deck: Card[];
    dealerIndex: number;
  };
}

export type GameState = GameStates[GameId];
export interface OnlineState extends Omit<TableState, 'stock'> {
  stock?: never;
  stockCount: number;
}
