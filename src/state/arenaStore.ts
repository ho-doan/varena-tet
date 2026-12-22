import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ArenaView, PlayMode, DEFAULT_PROFILE, HISTORY_LIMIT, type ArenaState, type MatchResult } from './arena';
import {
  loadHistory, loadProfile, saveHistory, saveProfile, loadTienLenRules, saveTienLenRules, loadPhomFish, savePhomFish,
  loadPhomProgressive, savePhomProgressive,
  loadSamInstantWin, saveSamInstantWin,
} from './playerStorage';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules';
import { restoreAccount } from './accounts';

export const initialState: ArenaState = {
  account: null,
  samInstantWin: true,
  phomFish: false,
  phomProgressive: false,
  tienLenRules: normalizeTienLenRules(),
  mode: PlayMode.Bot,
  betAmount: 100,
  view: ArenaView.Lobby,
  profile: DEFAULT_PROFILE,
  history: [],
};

const arenaSlice = createSlice({
  name: 'arena',
  initialState,
  reducers: {
    accountChanged(state, { payload }: PayloadAction<Pick<ArenaState, 'account' | 'profile' | 'history'>>) {
      Object.assign(state, payload);
    },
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
    betChanged(state, { payload }: PayloadAction<number>) {
      state.betAmount = payload;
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
export function accountState(account: string | null) {
  return {
    account,
    profile: account ? loadProfile(account) : DEFAULT_PROFILE,
    history: account ? loadHistory(account) : [],
  };
}

export const arenaStore = configureStore({
  reducer: arenaSlice.reducer,
  preloadedState: typeof window === 'undefined'
    ? initialState
    : { ...initialState, ...accountState(restoreAccount()), tienLenRules: loadTienLenRules(),
        phomFish: loadPhomFish(), phomProgressive: loadPhomProgressive(), samInstantWin: loadSamInstantWin() },
});

let previousState = arenaStore.getState();
arenaStore.subscribe(() => {
  const state = arenaStore.getState();
  if (state.samInstantWin !== previousState.samInstantWin) saveSamInstantWin(state.samInstantWin);
  if (state.phomFish !== previousState.phomFish) savePhomFish(state.phomFish);
  if (state.phomProgressive !== previousState.phomProgressive) savePhomProgressive(state.phomProgressive);
  if (state.tienLenRules !== previousState.tienLenRules) saveTienLenRules(state.tienLenRules);
  if (state.account && state.profile !== previousState.profile) saveProfile(state.account, state.profile);
  if (state.account && state.history !== previousState.history) saveHistory(state.account, state.history);
  previousState = state;
});
