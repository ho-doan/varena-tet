import type { TableState } from '../gameTypes';
import { audio } from '../audio.ts';
import { formatChips } from './utils.ts';

export function playSound(name: string, arg?: boolean | string) {
  switch (name) {
    case 'deal': audio.playDeal(); break;
    case 'select': audio.playCardSelect(arg !== false); break;
    case 'play': audio.playCardPlay(); break;
    case 'flip': audio.playFlip(); break;
    case 'chip': audio.playChip(); break;
    case 'pass': audio.playPass(); break;
    case 'bomb': audio.playBomb(); break;
    case 'turn': audio.playTurn(); break;
    case 'win': audio.playWin(); break;
    case 'lose': audio.playLose(); break;
    case 'error': audio.playError(); break;
    case 'reaction': if (typeof arg === 'string') audio.playReaction(arg); break;
    default: break;
  }
}

// Effects carry game data only. The mounted React tree owns positioning and lifetimes.
export type Effect =
  | { kind: 'toast'; text: string; isError: boolean }
  | { kind: 'chips'; amount: number }
  | { kind: 'reaction'; reactionId: string; fromId: string; targetId: string | null }
  | { kind: 'callout'; text: string; tone: 'win' | 'danger'; fireworks: boolean };

const effects = new Set<(effect: Effect) => void>();

export function subscribeEffects(listener: (effect: Effect) => void) {
  effects.add(listener);
  return () => { effects.delete(listener); };
}

export function emitEffect(effect: Effect) {
  effects.forEach(listener => listener(effect));
}

export function toast(text: string, isError = false) {
  emitEffect({ kind: 'toast', text, isError });
}

export function emitResultEffect(game: Pick<TableState, 'phase' | 'results'>, viewerId: string | undefined) {
  if (game.phase !== 'gameover') return;
  const me = game.results?.find(row => row.playerId === viewerId);
  if (!me) return;
  if (me.delta > 0) {
    emitEffect({ kind: 'callout', text: me.handLabel + ' · +' + formatChips(me.delta), tone: 'win', fireworks: true });
  } else if (/Quắc|Binh lủng/i.test(me.handLabel)) {
    emitEffect({ kind: 'callout', text: me.handLabel, tone: 'danger', fireworks: false });
  }
}
