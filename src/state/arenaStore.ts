import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { GameId } from '../game/engines/meta';
import { ArenaView, PlayMode, DEFAULT_PROFILE, HISTORY_LIMIT, type ArenaState, type MatchResult } from './arena';
import { loadHistory, loadProfile, saveHistory, saveProfile } from './playerStorage';

export const lobbyDefaults = {
  mode: PlayMode.Bot,
  botCount: 3,
  betAmount: 100,
};

export const initialState: ArenaState = {
  ...lobbyDefaults,
  view: ArenaView.Lobby,
  onlineCreateGameId: 'tienlen',
  profile: DEFAULT_PROFILE,
  history: [],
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
    onlineGameSelected(state, { payload }: PayloadAction<GameId>) {
      state.onlineCreateGameId = payload;
      state.view = ArenaView.Online;
    },
    playerRenamed(state, { payload }: PayloadAction<string>) {
      state.profile.name = payload.trim().slice(0, 20) || 'Bạn';
    },
    chipsRefilled(state) {
      state.profile.chips = DEFAULT_PROFILE.chips;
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
      state.history = [match, ...state.history].slice(0, HISTORY_LIMIT);
    },
    historyCleared(state) {
      state.history = [];
    },
  },
});

export const arenaActions = arenaSlice.actions;
export const arenaStore = configureStore({
  reducer: arenaSlice.reducer,
  preloadedState: typeof window === 'undefined'
    ? initialState
    : { ...initialState, profile: loadProfile(), history: loadHistory() },
});

let previousState = arenaStore.getState();
arenaStore.subscribe(() => {
  const state = arenaStore.getState();
  if (state.profile !== previousState.profile) saveProfile(state.profile);
  if (state.history !== previousState.history) saveHistory(state.history);
  previousState = state;
});
