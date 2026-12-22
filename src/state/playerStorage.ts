import { STORAGE_HISTORY_KEY, STORAGE_PROFILE_KEY, isAvatar } from '../game/components/constants.ts';
import { playerKey } from './accounts';
import { DEFAULT_PROFILE, HISTORY_LIMIT, type MatchResult, type PlayerProfile } from './arena';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules';

const rulesKey = 'songbai52_tienlen_v1';
const samKey = 'songbai52_sam_instant_win_v1';
export const loadSamInstantWin = () => read(samKey) !== false;
export const saveSamInstantWin = (enabled: boolean) => saveOption(samKey, enabled);
const fishKey = 'songbai52_phom_fish_v1';
const progressiveKey = 'songbai52_phom_progressive_v1';
export const loadPhomProgressive = () => read(progressiveKey) === true;
export const loadPhomFish = () => read(fishKey) === true;
export const savePhomFish = (enabled: boolean) => saveOption(fishKey, enabled);
export const savePhomProgressive = (enabled: boolean) => saveOption(progressiveKey, enabled);
function saveOption(key: string, enabled: boolean) {
  try {
    localStorage.setItem(key, JSON.stringify(enabled));
  } catch {
    // Keep the option in Redux when storage is unavailable.
  }
}

export const loadTienLenRules = () => normalizeTienLenRules(read(rulesKey));
export function saveTienLenRules(rules: TienLenRules) {
  try {
    localStorage.setItem(rulesKey, JSON.stringify(rules));
  } catch {
    // The current session still retains the rules.
  }
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMatchResult(value: unknown): value is MatchResult {
  return isRecord(value)
    && typeof value.ts === 'number'
    && typeof value.gameName === 'string'
    && typeof value.mode === 'string'
    && typeof value.winner === 'string'
    && typeof value.summary === 'string'
    && typeof value.delta === 'number';
}

export function loadProfile(account: string): PlayerProfile {
  const raw = read(playerKey(STORAGE_PROFILE_KEY, account));
  if (!isRecord(raw)) return DEFAULT_PROFILE;
  return {
    avatar: isAvatar(raw.avatar) ? raw.avatar : 0,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 20) : DEFAULT_PROFILE.name,
    chips: typeof raw.chips === 'number' && Number.isFinite(raw.chips) && raw.chips >= 0 ? raw.chips : DEFAULT_PROFILE.chips,
    wins: typeof raw.wins === 'number' && Number.isFinite(raw.wins) ? raw.wins : 0,
    losses: typeof raw.losses === 'number' && Number.isFinite(raw.losses) ? raw.losses : 0,
  };
}

export function loadHistory(account: string): MatchResult[] {
  const raw = read(playerKey(STORAGE_HISTORY_KEY, account));
  return Array.isArray(raw) ? raw.filter(isMatchResult).slice(0, HISTORY_LIMIT) : [];
}

export function saveProfile(account: string, profile: PlayerProfile) {
  try {
    localStorage.setItem(playerKey(STORAGE_PROFILE_KEY, account), JSON.stringify(profile));
  } catch {
    // Keep the session playable when browser storage is unavailable.
  }
}

export function saveHistory(account: string, history: MatchResult[]) {
  try {
    const key = playerKey(STORAGE_HISTORY_KEY, account);
    if (history.length) localStorage.setItem(key, JSON.stringify(history));
    else localStorage.removeItem(key);
  } catch {
    // The current history remains available in Redux.
  }
}
