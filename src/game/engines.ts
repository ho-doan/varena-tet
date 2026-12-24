/**
 * Unified barrel & dispatcher for Vietnamese 52-card game engines.
 * Pure ESM TypeScript — runs identically in browser and Node.js WebSocket server.
 */

import type { ActionResult, GameOptions, GameState, GameStates, OnlineState, Player, PlayerAction, TableCard } from './gameTypes.ts';
import type { GameId } from './engines/meta.ts';
import { GAME_META, GAME_LIST } from './engines/meta.ts';
import { evaluatePokerHand, comparePokerEval } from './engines/shared.ts';
import {
  classifyTienLenCombo,
  canBeatTienLen,
  checkTienLenInstantWin,
  findValidTienLenPlays,
  createTienLenState,
  applyTienLenAction,
} from './engines/tienlen.ts';
import {
  isPhomMeld,
  canEatForPhom,
  canCoverPhomEaten,
  findBestPhomPartition,
  createPhomState,
  applyPhomAction,
} from './engines/phom.ts';
import {
  validateBinhArrangement,
  autoArrangeBinh,
  createBinhState,
  applyBinhAction,
} from './engines/binh.ts';
import {
  evaluateLiengHand,
  createLiengState,
  applyLiengAction,
} from './engines/lieng.ts';
import {
  evaluateCaoHand,
  createCaoState,
  applyCaoAction,
} from './engines/cao.ts';
import { createToState, applyToAction } from './engines/to.ts';
import { createPokerState, applyPokerAction } from './engines/poker.ts';
import { revealAtShowdown } from './engines/betting.ts';
import { createCateState, applyCateAction } from './engines/cate.ts';
import { createSamState, applySamAction } from './engines/sam.ts';
import {
  evaluateXiDachHand,
  createXiDachState,
  applyXiDachAction,
} from './engines/xidach.ts';

export {
  GAME_META,
  GAME_LIST,
  evaluatePokerHand,
  comparePokerEval,
  classifyTienLenCombo,
  canBeatTienLen,
  checkTienLenInstantWin,
  findValidTienLenPlays,
  isPhomMeld,
  canEatForPhom,
  canCoverPhomEaten,
  findBestPhomPartition,
  validateBinhArrangement,
  autoArrangeBinh,
  evaluateLiengHand,
  evaluateCaoHand,
  evaluateXiDachHand,
};

/** A negative table total must never prevent a player from calling or going all-in. */
export function dealAtTable(gameId: GameId, players: Player[], options: GameOptions & { betAmount: number }) {
  const betting = gameId === 'poker' || gameId === 'lieng' || gameId === 'to';
  const seats = betting ? players.map(({ id, name, avatar, isBot }) => ({
    id, name, avatar, isBot, chips: Math.max(2000, options.betAmount * 2),
  })) : players;
  const game = createGameState(gameId, seats, options);
  for (const seat of game.players) {
    seat.openingScore = players[seat.seat].chips;
  }
  return game;
}

export function createGameState<G extends GameId>(gameId: G, players: Player[], options?: GameOptions): GameStates[G];
export function createGameState(gameId: GameId, players: Player[], options: GameOptions = {}): GameState {
  const { minPlayers, maxPlayers } = GAME_META[gameId];
  if (players.length < minPlayers || players.length > maxPlayers) {
    throw new RangeError(`${gameId} requires ${minPlayers} to ${maxPlayers} players`);
  }
  const state = dealGame(gameId, players, options);
  for (const seat of state.players) {
    const avatar = players.find(p => p.id === seat.id)?.avatar;
    if (avatar !== undefined) seat.avatar = avatar;
  }
  return state;
}

function dealGame(gameId: GameId, players: Player[], options: GameOptions): GameState {
  switch (gameId) {
    case 'tienlen': return createTienLenState(players, options);
    case 'sam': return createSamState(players, options);
    case 'phom': case 'tala': return createPhomState(players, options, gameId);
    case 'cate': return createCateState(players, options);
    case 'binh': return createBinhState(players, options);
    case 'lieng': return createLiengState(players, options);
    case 'cao': return createCaoState(players, options);
    case 'to': return createToState(players, options);
    case 'poker': return createPokerState(players, options);
    case 'xidach': return createXiDachState(players, options);
    default: throw new Error(`Unknown gameId: ${gameId}`);
  }
}

export function applyAction(state: GameState, playerId: string, action: PlayerAction): ActionResult {
  switch (state.gameId) {
    case 'tienlen': return applyTienLenAction(state, playerId, action);
    case 'sam': return applySamAction(state, playerId, action);
    case 'phom': case 'tala': return applyPhomAction(state, playerId, action);
    case 'cate': return applyCateAction(state, playerId, action);
    case 'binh': return applyBinhAction(state, playerId, action);
    case 'lieng': return applyLiengAction(state, playerId, action);
    case 'cao': return applyCaoAction(state, playerId, action);
    case 'to': return applyToAction(state, playerId, action);
    case 'poker': return applyPokerAction(state, playerId, action);
    case 'xidach': return applyXiDachAction(state, playerId, action);
    default: return { ok: false, error: 'Game không hỗ trợ.' };
  }
}

/**
 * Produces a safe snapshot for a specific viewer so online opponents cannot peek at hidden cards.
 */
export function sanitizeStateForPlayer(state: GameState, viewerId: string): OnlineState {
  const showAll = state.phase === 'gameover';
  const clone: OnlineState = {
    turnEndsAt: state.turnEndsAt,
    ...(state.gameId === 'poker' && { board: state.board.map(card => ({ ...card })), minRaise: state.minRaise }),
    ...(state.gameId === 'sam' && { samInstantWin: state.samInstantWin, samCaller: state.samCaller }),
    ...(state.gameId === 'tienlen' && {
      fourPairsWindow: state.fourPairsWindow,
      tienLenRules: state.tienLenRules,
      pigTargets: state.pigTargets.slice(),
    }),
    ...((state.gameId === 'phom' || state.gameId === 'tala') && {
      phomProgressive: state.phomProgressive,
      previousDiscard: state.previousDiscard,
      ...(state.gameId === 'phom' && state.fishCard && { fishCard: state.fishCard }),
    }),
    ...(state.gameId === 'cate' && {
      cateTricks: state.cateTricks.map(trick => trick.map(play => ({
        ...play,
        card: play.down && !showAll && state.players[play.seat].id !== viewerId
          ? { hidden: true as const } : { ...play.card },
      }))),
    }),
    ...(showAll && state.settlements && { settlements: state.settlements }),
    players: [],
    gameId: state.gameId,
    phase: state.phase,
    betAmount: state.betAmount,
    currentTurn: state.currentTurn,
    pot: state.pot ?? 0,
    currentBet: state.currentBet ?? 0,
    log: state.log,
    results: state.results,
    lastCombo: state.lastCombo ?? null,
    lastPlayerIndex: state.lastPlayerIndex ?? null,
    mustIncludeCardId: state.mustIncludeCardId ?? null,
    trickHistory: state.trickHistory ?? [],
    bombEvent: state.bombEvent ?? null,
    turnStep: state.turnStep ?? null,
    stockCount: state.stock ? state.stock.length : 0,
    lastDiscard: state.lastDiscard ?? null,
    chiComparisons: showAll ? state.chiComparisons ?? [] : [],
    ...(showAll && state.gameId === 'binh' && { binhPairs: state.binhPairs }),
    street: state.street ?? null,
    dealerIndex: state.dealerIndex ?? null,
  };

  clone.players = state.players.map((p) => {
    const isSelf = p.id === viewerId;
    let visibleHand: TableCard[];
    if (isSelf || (state.gameId === 'tienlen' && p.declaredPigs) || revealAtShowdown(state, p)) {
      visibleHand = p.hand.map((c) => ({ ...c }));
    } else if (state.gameId === 'to') {
      // In Xì Tố, card 0 is hidden hole card; cards 1+ are face-up
      visibleHand = p.hand.map((c, i) => (i === 0 ? { hidden: true } : { ...c }));
    } else if (state.gameId === 'cao') {
      visibleHand = p.hand.map((c, i) => (p.revealed && p.revealed[i] ? { ...c } : { hidden: true }));
    } else {
      visibleHand = p.hand.map(() => ({ hidden: true }));
    }

    // A private evaluation can also leak through status text while cards are face down.
    let statusText = p.statusText;
    if (!showAll && !isSelf) {
      if (state.gameId === 'xidach') statusText = p.stood ? 'Đã dằn' : p.isDealer ? 'Nhà Cái' : 'Đang rút';
      if (state.gameId === 'binh') statusText = p.submitted ? 'Đã báo binh' : 'Đang xếp bài';
    }
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      chips: p.chips,
      openingScore: p.openingScore,
      isBot: p.isBot,
      seat: p.seat,
      hand: visibleHand,
      ...(p.finishCards && { finishCards: p.finishCards }),
      ...(p.declaredPigs && { declaredPigs: true }),
      ...(showAll && p.pigCall && { pigCall: p.pigCall }),
      ...(showAll && p.khap?.length && { khap: p.khap }),
      ...(isSelf && p.queuedCardIds && { queuedCardIds: p.queuedCardIds.slice() }),
      ...(isSelf && p.watchFourPairs && { watchFourPairs: true }),
      handCount: p.hand.length,
      passed: p.passed ?? false,
      folded: p.folded ?? false,
      allIn: p.allIn ?? false,
      bet: p.bet ?? 0,
      roundBet: p.roundBet ?? 0,
      ...(state.gameId === 'poker' && { acted: p.acted }),
      delta: p.delta ?? 0,
      statusText,
      finishedRank: p.finishedRank ?? null,
      discards: p.discards ? p.discards.map((c) => ({ ...c })) : [],
      ...((state.gameId === 'tala' || state.gameId === 'phom') && { discardCount: p.discardCount }),
      ...(state.gameId === 'cate' && { tung: p.tung }),
      eaten: p.eaten ? p.eaten.map((c) => ({ ...c })) : [],
      melds: (showAll || state.gameId === 'tala' || state.gameId === 'phom') && p.melds ? p.melds.map(meld => meld.slice()) : [],
      deadwood: p.deadwood ?? 0,
      submitted: p.submitted ?? false,
      ...(isSelf && p.binhHint && { binhHint: { ...p.binhHint } }),
      chiEval: showAll ? p.chiEval : (isSelf && p.hand.length === 13 && state.gameId === 'binh' ? validateBinhArrangement(p.hand) : null),
      revealed: p.revealed ? p.revealed.slice() : null,
      done: p.done ?? false,
      isDealer: p.isDealer ?? false,
      stood: p.stood ?? false,
    };
  });

  return clone;
}
