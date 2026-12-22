import type { GameId } from '../engines/meta';
import type { GameState, OnlineState, PlayerAction, Viewer } from '../gameTypes';
import type { RealtimeClient } from '../network';
import type { PlayMode } from '../../state/arena';
import { arenaStore } from '../../state/arenaStore';
import { ConnectionStatus, type Room, type RoomSummary } from '../network';

export interface TableContext {
  rootEl: HTMLElement;
  modalRootEl: HTMLElement;
  modalContentEl: HTMLElement;
  appState: TableSession;
  realtime: RealtimeClient;
  render(): void;
  toggleMute(): void;
  startLocalGame(gameId: GameId, mode?: PlayMode): void;
  getViewerPlayer(): Viewer | null;
  dispatchPlayerAction(action: PlayerAction): void;
  clearBotTimer(): void;
  closeModal(): void;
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
  tlSortBySuit = false;
  isOnlineGame = false;
  gameState: GameState | OnlineState | null = null;
  selectedCardIds = new Set<string>();
  binhSwapIdx: number | null = null;
  raiseAmount = 100;
  botTimer: ReturnType<typeof setTimeout> | null = null;
  recordedEndKey: string | null = null;
  dealAnimPending = false;
  lastComboKey = '';
  lastPot = 0;
  lastBombKey = '';

  activeLocalSeat = 0;
  privacyLocked = false;
  privacyNextSeat = 0;
  pendingReactionId: string | null = null;
  lastReactionSentAt = 0;

  wsStatus = ConnectionStatus.Disconnected;
  wsEffectiveUrl = '';
  rooms: RoomSummary[] = [];
  currentRoom: Room | null = null;
}
