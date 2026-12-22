import type { Card } from './cards';
import type { GameId } from './engines/meta';

export interface Player {
  id: string;
  name: string;
  chips: number;
  isBot: boolean;
}

export interface Seat extends Player {
  hand: (Card | { hidden: true })[];
  delta: number;
  submitted?: boolean;
  done?: boolean;
  isDealer?: boolean;
  bet?: number;
  roundBet?: number;
}

interface PlayerResult {
  playerId: string;
  name: string;
  delta: number;
  handLabel: string;
}

// Common fields consumed by the table for both local and server-projected games.
export interface TableState {
  gameId: GameId;
  players: Seat[];
  phase: 'playing' | 'betting' | 'arranging' | 'reveal' | 'gameover';
  betAmount: number;
  currentTurn: number;
  log: string;
  results?: PlayerResult[] | null;
  currentBet?: number;
  pot?: number;
  lastCombo?: unknown;
  turnStep?: string | null;
  bombEvent?: string | null;
}

export type PlayerAction =
  | { type: 'play' | 'submit'; cardIds: string[] }
  | { type: 'discard'; cardId: string }
  | { type: 'swap'; i: number; j: number }
  | { type: 'raise'; amount: number }
  | { type: 'flip_one'; cardIndex: number }
  | { type: 'pass' | 'draw' | 'eat' | 'auto' | 'reveal_all' | 'fold' | 'call' | 'allin' | 'hit' | 'stand' };
