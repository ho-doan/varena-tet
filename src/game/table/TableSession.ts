import type { GameState, OnlineState, TableState, PlayerAction, Viewer } from '../gameTypes';
import { arenaStore } from '../../state/arenaStore';
import { ConnectionStatus, type RealtimeClient, type Room, type RoomSummary } from '../network';

export interface RoundSummary {
  game: TableState;
  online: boolean;
  onReplay: () => void;
  onClose: () => void;
}

export interface OnlineSession {
  appState: TableSession;
  realtime: RealtimeClient;
}

export interface TableFrame {
  ctx: TableContext;
  game: TableState;
  viewer: Viewer;
  isMyTurn: boolean;
  round: number;
  deal: boolean;
}

interface TableContext extends OnlineSession {
  leave(): void;
  replay(): void;
  toggleDealer(): void;
  unlock(): void;
  toggleMute(): void;
  getViewerPlayer(): Viewer | null;
  dispatchPlayerAction(action: PlayerAction): void;
  preselect(cardIds: string[]): void;
  showEndModal(): void;
  sendReaction(reactionId: string, targetId?: string | null): void;
}

// React owns temporary UI state. This session owns the mutable match and bot timer.
export class TableSession {
  get view() { return arenaStore.getState().view; }
  get mode() { return arenaStore.getState().mode; }
  get botCount() { return arenaStore.getState().botCount; }
  get betAmount() { return arenaStore.getState().betAmount; }
  get profile() { return arenaStore.getState().profile; }
  get onlineCreateGameId() { return arenaStore.getState().onlineCreateGameId; }

  xidachAsDealer = false;
  isOnlineGame = false;
  gameState: GameState | OnlineState | null = null;
  botTimer: ReturnType<typeof setTimeout> | null = null;
  recordedEndKey: string | null = null;
  round = 0;
  lastBombKey = '';

  activeLocalSeat = 0;
  privacyLocked = false;
  lastReactionSentAt = 0;

  wsStatus = ConnectionStatus.Disconnected;
  wsEffectiveUrl = '';
  rooms: RoomSummary[] = [];
  currentRoom: Room | null = null;
  watching: OnlineState | null = null;
}
