import { useEffect, useState } from 'react';
import type { TableState } from '../../game/gameTypes';
import { roundView } from '../../game/lifecycle';

export function useRoundView(game: TableState | null, clockOffset: number) {
  const [, refresh] = useState(0);
  const view = roundView(game, Date.now() + clockOffset);
  useEffect(() => {
    if (view.until == null) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.max(0, view.until - clockOffset - Date.now()) + 1);
    return () => window.clearTimeout(timer);
  }, [view.until, clockOffset]);
  return view;
}
