import { useEffect, useRef, useState } from 'react';
import type { TableState } from '../../game/gameTypes';
import { reviewEndsAt } from '../../game/lifecycle';

// Only the original presentation has a deadline. Replay time is local to this
// viewer and is never copied into the authoritative round or sent to the room.
export function useResultReview(game: TableState | null, offset: number, close: () => void, release?: () => void) {
  const [details, setDetails] = useState(false);
  const [manual, setManual] = useState<{ round?: number; replayAt?: number }>();
  const [seconds, setSeconds] = useState(0);
  const active = game && manual?.round === game.settledAt ? manual : undefined;
  const deadline = game && !active ? reviewEndsAt(game) : undefined;
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (deadline == null) return;
    let timer: number;
    const tick = () => {
      const left = deadline - offset - Date.now();
      if (left <= 0) return closeRef.current();
      setSeconds(Math.ceil(left / 1000));
      timer = window.setTimeout(tick, Math.min(1000, left));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [deadline, offset]);

  function pin(showDetails: boolean, replayAt?: number) {
    if (!active) release?.();
    setManual({ round: game?.settledAt, replayAt });
    setDetails(showDetails);
  }

  const replayAt = active?.replayAt;
  return {
    details: !!active && details,
    seconds: deadline != null ? seconds : 0,
    toggle: () => pin(!(active && details)),
    open: () => pin(false),
    replay: () => pin(false, Date.now()),
    presentation: {
      animate: !active || replayAt != null,
      clockOffset: replayAt == null ? offset : 0,
      replayAt,
    },
  };
}
