import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  clearStoredHistory,
  loadHistory,
  loadProfile,
  saveHistory,
  saveProfile,
} from '../game/components/utils.js';

export type ArenaView = 'lobby' | 'table' | 'online' | 'rules' | 'history';
export type PlayMode = 'bot' | 'local2' | 'online';

interface MatchResult {
  ts: number;
  gameName: string;
  mode: string;
  winner: string;
  summary: string;
  delta: number;
}

interface ArenaState {
  view: ArenaView;
  mode: PlayMode;
  botCount: number;
  betAmount: number;
  onlineCreateGameId: string;
  profile: ReturnType<typeof loadProfile>;
  history: MatchResult[];
}

export const lobbyDefaults = {
  mode: 'bot',
  botCount: 3,
  betAmount: 100,
} as const;

const initialState: ArenaState = {
  ...lobbyDefaults,
  view: 'lobby',
  onlineCreateGameId: 'tienlen',
  profile: loadProfile(),
  history: loadHistory(),
};

const arenaSlice = createSlice({
  name: 'arena',
  initialState,
  reducers: {
    viewChanged(state, { payload }: PayloadAction<ArenaView>) {
      state.view = payload;
    },
    modeChanged(state, { payload }: PayloadAction<PlayMode>) {
      state.mode = payload;
    },
    botCountChanged(state, { payload }: PayloadAction<number>) {
      state.botCount = payload;
    },
    betChanged(state, { payload }: PayloadAction<number>) {
      state.betAmount = payload;
    },
    onlineGameSelected(state, { payload }: PayloadAction<string>) {
      state.onlineCreateGameId = payload;
      state.view = 'online';
    },
    playerRenamed(state, { payload }: PayloadAction<string>) {
      state.profile.name = payload.trim().slice(0, 20) || 'Bạn';
    },
    chipsRefilled(state) {
      state.profile.chips = 2000;
    },
    matchRecorded(
      state,
      { payload }: PayloadAction<{ match: MatchResult; affectsProfile: boolean }>,
    ) {
      const { match, affectsProfile } = payload;
      if (affectsProfile) {
        state.profile.chips = Math.max(0, state.profile.chips + match.delta);
        if (match.delta >= 0) state.profile.wins += 1;
        else state.profile.losses += 1;
      }
      state.history = [match, ...state.history].slice(0, 40);
    },
    historyCleared(state) {
      state.history = [];
    },
  },
});

export const arenaActions = arenaSlice.actions;
export const arenaStore = configureStore({ reducer: arenaSlice.reducer });

let previousState = arenaStore.getState();
arenaStore.subscribe(() => {
  const state = arenaStore.getState();
  if (state.profile !== previousState.profile) saveProfile(state.profile);
  if (state.history !== previousState.history) {
    if (state.history.length) saveHistory(state.history);
    else clearStoredHistory();
  }
  previousState = state;
});
