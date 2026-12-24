import { applyAction, autoArrangeBinh, canCoverPhomEaten, evaluateXiDachHand, validateBinhArrangement } from './engines.ts';
import { activeEaten } from './engines/phom.ts';
import { blocksLastPig } from './engines/tienlenRules.ts';
import { awaitingAction, phaseRule, GAME_RULES } from './rules.ts';
import { markSettled } from './lifecycle.ts';
import { finishTienLenTrick } from './engines/tienlen.ts';
import type { ActionResult, GameState, PlayerAction, Seat, TableState } from './gameTypes.ts';

export const FINISH_PAUSE_MS = 1200;

// Only the engine knows about preselected cards. Keep the public turn clock intact.
export function nextTurnEvent(game: GameState) {
  return game.gameId === 'tienlen' ? game.queuedPlayAt ?? game.turnEndsAt : game.turnEndsAt;
}

export function turnSeconds(gameId: TableState['gameId'], phase?: TableState['phase']) {
  return phaseRule({ gameId, phase: phase ?? GAME_RULES[gameId].opening })?.seconds ?? 0;
}

export function startTurn(game: TableState, now = Date.now()) {
  const rule = phaseRule(game);
  if (!rule) {
    game.turnEndsAt = undefined;
    markSettled(game, now);
    return;
  }
  if (rule.mode === 'decision') {
    // The short window may finish earlier than the original turn. Keep its
    // identifier distinct even if the last player passed with 5s remaining.
    const deadline = now + rule.seconds * 1000;
    game.turnEndsAt = deadline === game.turnEndsAt ? deadline + 1 : deadline;
    return;
  }
  // The deadline doubles as the turn identifier, even for consecutive instant plays.
  game.turnEndsAt = Math.max(now + rule.seconds * 1000, (game.turnEndsAt ?? 0) + 1);
}

export function canQueueCards(game: TableState, player: Seat) {
  if (game.phase !== 'playing' || game.fourPairsWindow || player.finishedRank || !player.hand.length || player.seat === game.currentTurn) return false;
  switch (game.gameId) {
    case 'tienlen': case 'sam': return true;
    case 'cate': return (game.cateTricks?.length ?? 0) <= 4 || !!player.tung;
    default: return false;
  }
}

export function queueCards(game: GameState, playerId: string, ids: string[]) {
  const p = game.players.find(p => p.id === playerId);
  if (!p || !canQueueCards(game, p)) return false;
  if (ids.length > 1 && game.gameId !== 'tienlen' && game.gameId !== 'sam') return false;
  if (ids.length > p.hand.length || new Set(ids).size !== ids.length || ids.some(id => !p.hand.some(c => c.id === id))) return false;
  if (game.gameId === 'tienlen' && blocksLastPig(p.hand, p.hand.filter(c => ids.includes(c.id)), game.tienLenRules)) return false;
  p.queuedCardIds = ids.length ? ids.slice() : undefined;
  return true;
}

function step(game: GameState, id: string, action: PlayerAction, now: number) {
  const { currentTurn, phase, street, turnStep, fourPairsWindow } = game;
  const result = applyAction(game, id, action, now);
  if (!result.ok) return result;
  if (action.type === 'watch_four_pairs') {
    if (fourPairsWindow && !game.fourPairsWindow) startTurn(game, now);
    return result;
  }
  if (game.gameId === 'tienlen') delete game.queuedPlayAt;
  const actor = game.players.find(p => p.id === id)!;
  actor.queuedCardIds = undefined;
  if (game.phase === 'gameover') {
    for (const p of game.players) p.queuedCardIds = undefined;
  }
  // Drawing and discarding, repeated hits, swaps and individual flips share one clock.
  if (game.currentTurn !== currentTurn || game.phase !== phase || game.street !== street ||
      (game.turnStep === 'draw_or_eat' && game.turnStep !== turnStep) ||
      action.type === 'play' || action.type === 'pass' || action.type === 'skip_sam') startTurn(game, now);
  return result;
}

export function playTurn(game: GameState, id: string, action: PlayerAction, now = Date.now()): ActionResult {
  const wasWaiting = game.fourPairsWindow;
  const result = step(game, id, action, now);
  if (!result.ok || (action.type === 'watch_four_pairs' && !wasWaiting)) return result;
  return consumeQueue(game, result, now);
}

function consumeQueue(game: GameState, result: ActionResult, now: number, resumed = false) {
  // Consume each private selection once. Always use the live engine to revalidate it.
  while (game.phase === 'playing' && !game.fourPairsWindow) {
    const p = game.players[game.currentTurn];
    const ids = p.queuedCardIds;
    if (!ids?.length) break;
    if (!resumed && game.gameId === 'tienlen' && game.lastPlayerIndex != null &&
        game.players[game.lastPlayerIndex].finishedRank != null) {
      game.queuedPlayAt = now + FINISH_PAUSE_MS;
      break;
    }
    p.queuedCardIds = undefined;
    const next = step(game, p.id, { type: 'play', cardIds: ids }, now);
    if (!next.ok) {
      if (resumed) startTurn(game, now);
      break;
    }
    resumed = false;
    result = next;
  }
  return result;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function fallback(game: GameState, seat: number): PlayerAction {
  const p = game.players[seat];
  switch (game.gameId) {
    case 'tienlen': case 'sam': {
      if (game.phase !== 'playing') return { type: game.gameId === 'sam' ? 'skip_sam' : 'skip_pigs' };
      if (game.lastCombo) return { type: 'pass' };
      const leads = game.gameId === 'tienlen' && game.tienLenRules.forbidLastPig
        ? p.hand.filter(c => !blocksLastPig(p.hand, [c], game.tienLenRules)) : p.hand;
      return { type: 'play', cardIds: [game.mustIncludeCardId ?? pick(leads).id] };
    }
    case 'phom': case 'tala': {
      if (game.turnStep === 'draw_or_eat') return { type: 'draw' };
      if (game.turnStep === 'send') return { type: 'finish_send' };
      const eaten = activeEaten(p);
      const legal = p.hand.filter(c => !eaten.some(e => e.id === c.id) &&
        canCoverPhomEaten(p.hand.filter(other => other.id !== c.id), eaten));
      const nonFish = game.gameId === 'phom' && game.fishCard ? legal.filter(c => c.r !== game.fishCard?.r) : legal;
      return { type: 'discard', cardId: pick(nonFish.length ? nonFish : legal).id };
    }
    case 'cate': {
      const cardId = pick(p.hand).id;
      return game.cateTricks.at(-1)!.length ? { type: 'discard', cardId } : { type: 'play', cardIds: [cardId] };
    }
    case 'lieng': case 'to': case 'poker': return { type: 'fold' };
    case 'xidach': {
      const ev = evaluateXiDachHand(p.hand);
      return { type: ev.type === 'normal' && ev.score < (p.isDealer ? 15 : 16) ? 'hit' : 'stand' };
    }
    case 'binh': {
      const hand = validateBinhArrangement(p.hand).isFoul ? autoArrangeBinh(p.hand) : p.hand;
      return { type: 'submit', cardIds: hand.map(c => c.id) };
    }
    case 'cao': return { type: 'reveal_all' };
  }
}

// Shared-screen play deals with one visible seat at a time. Online simultaneous games
// expire all unfinished seats together, regardless of who swapped or flipped last.
export function expireTurn(game: GameState, localSeat?: number, now = Date.now()) {
  if (game.gameId === 'tienlen' && game.queuedPlayAt != null && now >= game.queuedPlayAt) {
    delete game.queuedPlayAt;
    consumeQueue(game, { ok: true, sound: '' }, now, true);
    return [];
  }
  const deadline = game.turnEndsAt;
  if (!deadline || now < deadline || game.phase === 'gameover') return [];
  if (game.gameId === 'tienlen' && game.fourPairsWindow) {
    finishTienLenTrick(game);
    startTurn(game, now);
    consumeQueue(game, { ok: true, sound: '' }, now);
    return []; // A shared decision timeout never marks a seat as AFK.
  }
  const simultaneous = phaseRule(game)?.mode === 'simultaneous';
  const waiting = simultaneous ? game.players.filter(p => awaitingAction(p) &&
    (localSeat === undefined || p.seat === localSeat)) : [game.players[game.currentTurn]];
  for (const p of waiting) {
    do {
      const result = playTurn(game, p.id, fallback(game, p.seat), now);
      if (!result.ok) throw new Error(`Invalid timeout for ${game.gameId}: ${result.error}`);
    } while (!simultaneous && game.turnEndsAt === deadline && game.currentTurn === p.seat);
  }
  if (game.turnEndsAt === deadline) startTurn(game, now);
  if (!simultaneous && game.turnEndsAt && !game.fourPairsWindow) game.log = `${waiting[0].name} hết giờ. ${game.log}`;
  return waiting.map(p => p.id);
}
