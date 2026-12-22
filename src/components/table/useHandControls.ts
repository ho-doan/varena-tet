import { useEffect, useRef, useState } from 'react';
import { playSound, toast } from '../../game/components/fx';
import { findValidTienLenPlays } from '../../game/engines';
import { blocksLastPig } from '../../game/engines/tienlenRules';
import { suggestSam } from '../../game/engines/sam';
import { canQueueCards } from '../../game/turns';
import type { TableFrame } from '../../game/table/TableSession';

export type HandControls = ReturnType<typeof useHandControls>;

export function useHandControls({ game, viewer, ctx }: TableFrame, disconnected: boolean) {
  const [selection, setSelection] = useState<string[]>([]);
  const [pending, setPending] = useState<{ ids: string[]; deadline?: number } | null>(null);
  const queueable = canQueueCards(game, viewer);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [bySuit, setBySuit] = useState(false);
  const [raiseAmount, setRaiseAmount] = useState(game.betAmount);
  const [flipping, setFlipping] = useState<number[]>([]);
  const [revealing, setRevealing] = useState(false);
  const timers = useRef(new Set<number>());
  const visible = queueable
    ? (pending && pending.deadline === game.turnEndsAt ? pending.ids : viewer.queuedCardIds ?? [])
    : selection;
  const selected = visible.filter(id => viewer.hand.some(card => card.id === id));
  const blocked = (ids: string[]) => game.gameId === 'tienlen' && blocksLastPig(
    viewer.hand, viewer.hand.filter(c => ids.includes(c.id)), game.tienLenRules);

  useEffect(() => {
    if (disconnected || !queueable || (pending && (pending.deadline !== game.turnEndsAt || pending.ids.join() === (viewer.queuedCardIds ?? []).join()))) setPending(null);
    if (queueable) setSelection(previous => previous.length ? [] : previous);
  }, [disconnected, pending, queueable, viewer.queuedCardIds, game.turnEndsAt]);

  function updateSelection(ids: string[]) {
    if (!queueable) return setSelection(ids);
    setPending({ ids, deadline: game.turnEndsAt });
    // Clear any earlier queue while keeping the invalid selection lifted for correction.
    ctx.preselect(blocked(ids) ? [] : ids);
  }

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(id => window.clearTimeout(id));
      pending.clear();
    };
  }, []);

  function later(action: () => void, delay: number) {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      if (ctx.getViewerPlayer()?.id === viewer.id && ctx.appState.gameState?.phase === 'reveal') action();
    }, delay);
    timers.current.add(timer);
  }

  function flip(index: number) {
    if (revealing || flipping.includes(index) || viewer.revealed?.[index]) return;
    setFlipping(current => [...current, index]);
    playSound('flip');
    later(() => ctx.dispatchPlayerAction({ type: 'flip_one', cardIndex: index }), 420);
  }

  function revealAll() {
    setRevealing(true);
    playSound('flip');
    viewer.hand.forEach((_, index) => later(() => setFlipping(current => [...current, index]), index * 110));
    later(() => ctx.dispatchPlayerAction({ type: 'reveal_all' }), 520);
  }

  function select(id: string) {
    const lifting = !selected.includes(id);
    playSound('select', lifting);
    if (!lifting) updateSelection(selected.filter(item => item !== id));
    else updateSelection(game.gameId === 'tienlen' || game.gameId === 'sam' ? [...selected, id] : [id]);
  }

  function swap(index: number) {
    if (swapIndex !== null && index !== swapIndex) {
      setSwapIndex(null);
      ctx.dispatchPlayerAction({ type: 'swap', i: swapIndex, j: index });
      return;
    }
    playSound('select', swapIndex === null);
    setSwapIndex(swapIndex === null ? index : null);
  }

  function hint() {
    const play = game.gameId === 'sam' ? suggestSam(game, viewer)
      : findValidTienLenPlays(viewer.hand, game.lastCombo ?? null, game.mustIncludeCardId, game.tienLenRules)[0];
    if (!play) return toast('Không có bài chặn.', true);
    setSelection(play.cards.map(card => card.id));
    playSound('select', true);
  }

  function sort() {
    playSound('select', true);
    setBySuit(value => !value);
  }

  return { selected, select, queueable, blockedByPig: blocked(selected), disconnected, cancelQueue: () => updateSelection([]), hint, bySuit, sort, swapIndex, swap, raiseAmount, setRaiseAmount,
    flipping, flip, revealing, revealAll };
}
