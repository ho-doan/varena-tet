import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { GameId } from '../game/engines/meta';
import { ArenaView, PlayMode, DEFAULT_PROFILE, HISTORY_LIMIT, type ArenaState, type MatchResult } from './arena';
import {
  loadHistory, loadProfile, saveHistory, saveProfile, loadTienLenRules, saveTienLenRules, loadPhomFish, savePhomFish,
  loadPhomProgressive, savePhomProgressive,
  loadSamInstantWin, saveSamInstantWin,
} from './playerStorage';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules';

export const initialState: ArenaState = {
  samInstantWin: true,
  phomFish: false,
  phomProgressive: false,
  tienLenRules: normalizeTienLenRules(),
  mode: PlayMode.Bot,
  botCount: 3,
  betAmount: 100,
  view: ArenaView.Lobby,
  onlineCreateGameId: 'tienlen',
  profile: DEFAULT_PROFILE,
  history: [],
};

const arenaSlice = createSlice({
  name: 'arena',
  initialState,
  reducers: {
    samInstantWinChanged(state, { payload }: PayloadAction<boolean>) {
      state.samInstantWin = payload;
    },
    phomProgressiveChanged(state, { payload }: PayloadAction<boolean>) {
      state.phomProgressive = payload;
    },
    phomFishChanged(state, { payload }: PayloadAction<boolean>) {
      state.phomFish = payload;
    },
    tienLenRulesChanged(state, { payload }: PayloadAction<TienLenRules>) {
      state.tienLenRules = payload;
    },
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
    : { ...initialState, profile: loadProfile(), history: loadHistory(), tienLenRules: loadTienLenRules(),
        phomFish: loadPhomFish(), phomProgressive: loadPhomProgressive(), samInstantWin: loadSamInstantWin() },
});

let previousState = arenaStore.getState();
arenaStore.subscribe(() => {
  const state = arenaStore.getState();
  if (state.samInstantWin !== previousState.samInstantWin) saveSamInstantWin(state.samInstantWin);
  if (state.phomFish !== previousState.phomFish) savePhomFish(state.phomFish);
  if (state.phomProgressive !== previousState.phomProgressive) savePhomProgressive(state.phomProgressive);
  if (state.tienLenRules !== previousState.tienLenRules) saveTienLenRules(state.tienLenRules);
  if (state.profile !== previousState.profile) saveProfile(state.profile);
  if (state.history !== previousState.history) saveHistory(state.history);
  previousState = state;
});
