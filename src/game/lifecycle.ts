import { GAME_META, type GameId } from './engines/meta.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, TableState } from './gameTypes.ts';
import { GAME_RULES, needsComparison, phaseRule, type GameRules } from './rules.ts';

export interface RoundLifecycle<G extends GameId> {
  readonly rules: GameRules;
  deal(players: Player[], options: GameOptions): GameStates[G];
  act(state: GameStates[G], playerId: string, action: PlayerAction, now?: number): ActionResult;
}

// Hooks implement the game-specific moves. Every entry point, including bots
// and timeout actions, goes through the same validation and round clock.
export function defineRound<G extends GameId>(
  id: G,
  deal: (players: Player[], options: GameOptions) => GameStates[G],
  act: (state: GameStates[G], playerId: string, action: PlayerAction) => ActionResult,
): RoundLifecycle<G> {
  return {
    rules: GAME_RULES[id],
    deal(players, options) {
      const { minPlayers, maxPlayers } = GAME_META[id];
      if (players.length < minPlayers || players.length > maxPlayers) {
        throw new RangeError(`${id} requires ${minPlayers} to ${maxPlayers} players`);
      }
      const game = deal(players, options);
      for (const seat of game.players) {
        const avatar = players.find(p => p.id === seat.id)?.avatar;
        if (avatar !== undefined) seat.avatar = avatar;
      }
      startRound(game, Date.now());
      return game;
    },
    act(game, playerId, action, now = Date.now()) {
      if (game.phase === 'gameover') return { ok: false, error: 'Ván đấu đã kết thúc.' };
      if (game.gameId !== id || !phaseRule(game)?.actions.includes(action.type)) {
        return { ok: false, error: 'Hành động không hợp lệ trong giai đoạn này.' };
      }
      const result = act(game, playerId, action);
      if (result.ok) {
        delete game.dealEndsAt;
        markSettled(game, now);
      }
      return result;
    },
  };
}

export type RoundStage = 'waiting' | 'dealing' | 'playing' | 'resolving' | 'showdown' | 'settlement' | 'gameover';
export const FIRST_REVIEW_MS = 8000;
export function reviewEndsAt(game: TableState) {
  return game.phase === 'gameover' && game.settledAt != null ? game.settledAt + FIRST_REVIEW_MS : undefined;
}
export interface RoundView {
  stage: RoundStage;
  until?: number;
  preview?: 'fish' | 'lastPlay' | 'hands';
}

// Each deal creates a fresh state. The engine posts the score atomically, then
// viewers follow the same clock, including after a reconnect or a repeated snapshot.
export function markSettled(game: TableState, now: number) {
  if (game.phase === 'gameover') game.settledAt ??= now;
}

export function dealDelay(id: GameId, index: number) {
  return index * (GAME_RULES[id].table.opponents === 'flipped' ? 70 : 34);
}

export function startRound(game: TableState, now: number) {
  if (game.phase === 'gameover') return markSettled(game, now);
  // The final card finishes its CSS animation 420 ms after it starts.
  const last = Math.max(...game.players.map(p => p.hand.length)) - 1;
  game.dealEndsAt = now + 420 + dealDelay(game.gameId, last);
}

export function roundView(game: TableState | null, now: number): RoundView {
  if (!game) return { stage: 'waiting' };
  if (game.phase !== 'gameover') {
    if (game.dealEndsAt != null && now < game.dealEndsAt) return { stage: 'dealing', until: game.dealEndsAt };
    return { stage: phaseRule(game)?.mode === 'decision' ? 'resolving' : 'playing' };
  }
  if (game.settledAt == null) return { stage: 'gameover' };
  const { preview } = GAME_RULES[game.gameId].table;
  const fish = preview === 'fish' && game.fishCard;
  const lastPlay = preview === 'lastPlay' && game.lastCombo && game.lastPlayerIndex != null &&
    (game.closingChop || (!game.players.some(p => p.declaredPigs || p.pigCall) && !game.pigTargets?.length));
  const reveal = fish ? 'fish' : lastPlay ? 'lastPlay' : needsComparison(game) ? 'hands' : undefined;
  const revealMs = reveal === 'fish' ? 2800 : reveal === 'lastPlay' ? 1800 : reveal === 'hands' ? 900 : 0;
  const payoutAt = game.settledAt + revealMs;
  if (reveal && now < payoutAt) return { stage: 'showdown', preview: reveal, until: payoutAt };
  if (now < payoutAt + 1800) return { stage: 'settlement', until: payoutAt + 1800 };
  return { stage: 'gameover' };
}
