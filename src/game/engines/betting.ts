import type { Seat, TableState } from '../gameTypes.ts';

export function revealAtShowdown(game: TableState, p: Seat) {
  if (game.phase !== 'gameover') return false;
  if (game.gameId !== 'poker' && game.gameId !== 'to' && game.gameId !== 'lieng') return true;
  return !p.folded && game.players.some(q => !q.folded && q.id !== p.id);
}

// Liêng and Xì Tố express raises as whole table bets above the call.
export function fixedBetOptions(game: TableState, p: Seat, requested: number) {
  const paid = game.gameId === 'to' ? p.roundBet : p.bet;
  const call = Math.max(0, (game.currentBet ?? 0) - (paid ?? 0));
  const unit = game.betAmount;
  const steps = Math.min(8, Math.floor((p.chips - call) / unit));
  const maxRaise = Math.max(1, steps) * unit;
  const raiseVal = Math.min(maxRaise, Math.max(1, Math.floor(requested / unit)) * unit);
  return {
    callCost: Math.min(p.chips, call), minRaise: unit, maxRaise, raiseVal,
    canRaise: steps >= 1, canAllIn: p.chips > 0,
  };
}
