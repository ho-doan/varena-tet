import { useSyncExternalStore } from 'react';
import type { ArenaState } from './arena';
import { arenaStore, initialState } from './arenaStore';

// Hydrate from exactly the values used for the static HTML, then read browser state.
export function useArenaSelector<T>(select: (state: ArenaState) => T): T {
  return useSyncExternalStore(
    arenaStore.subscribe,
    () => select(arenaStore.getState()),
    () => select(initialState),
  );
}
