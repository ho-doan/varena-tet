import type { GameState, OnlineState, TableState, PlayerAction, Viewer } from '../gameTypes';
import type { RealtimeClient } from '../network';
import { arenaStore } from '../../state/arenaStore';
import { ConnectionStatus, type Room, type RoomSummary } from '../network';

export interface TableFrame {
  ctx: TableContext;
  game: TableState;
  viewer: Viewer;
  isMyTurn: boolean;
  round: number;
  deal: boolean;
}

interface TableContext {
  appState: TableSession;
  realtime: RealtimeClient;
  leave(): void;
  replay(): void;
  toggleDealer(): void;
  unlock(): void;
  toggleMute(): void;
  getViewerPlayer(): Viewer | null;
  dispatchPlayerAction(action: PlayerAction): void;
  showEndModal(): void;
  sendReaction(reactionId: string, targetId?: string | null): void;
}

// Each mounted game owns its mutable match, card selection and browser timers.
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
  lastPot = 0;
  lastBombKey = '';

  activeLocalSeat = 0;
  privacyLocked = false;
  lastReactionSentAt = 0;

  wsStatus = ConnectionStatus.Disconnected;
  wsEffectiveUrl = '';
  rooms: RoomSummary[] = [];
  currentRoom: Room | null = null;
}
