import { arenaStore } from '../../state/arenaStore';
import type { TableState } from '../gameTypes';
import { ConnectionStatus, type Room, type RoomSummary } from '../network';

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
  gameState: TableState | null = null;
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
