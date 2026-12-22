import type { TienLenRules } from '../game/engines/tienlenRules';

export enum ArenaView {
  Lobby = 'lobby',
  Table = 'table',
}

export enum PlayMode {
  Bot = 'bot',
  LocalPair = 'local2',
  Online = 'online',
}

export interface PlayerProfile {
  name: string;
  avatar: number;
  chips: number;
  wins: number;
  losses: number;
}

export interface MatchResult {
  dealId?: string;
  ts: number;
  gameName: string;
  mode: string;
  winner: string;
  summary: string;
  delta: number;
}

export interface ArenaState {
  account: string | null;
  phomFish: boolean;
  phomProgressive: boolean;
  samInstantWin: boolean;
  tienLenRules: TienLenRules;
  view: ArenaView;
  mode: PlayMode;
  betAmount: number;
  profile: PlayerProfile;
  history: MatchResult[];
}

export const HISTORY_LIMIT = 40;
export const DEFAULT_PROFILE: PlayerProfile = { name: 'Bạn', avatar: 0, chips: 2000, wins: 0, losses: 0 };
