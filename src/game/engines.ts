/**
 * Unified barrel & dispatcher for Vietnamese 52-card game engines.
 * Pure ESM TypeScript — runs identically in browser and Node.js WebSocket server.
 */

import type { ActionResult, GameOptions, GameState, GameStates, OnlineState, Player, PlayerAction } from './gameTypes.ts';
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
import { visibleHand } from './rules.ts';
import { defineRound, type RoundLifecycle } from './lifecycle.ts';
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

export const ROUND_LIFECYCLES: { readonly [G in GameId]: RoundLifecycle<G> } = {
  tienlen: defineRound('tienlen', createTienLenState, applyTienLenAction),
  sam: defineRound('sam', createSamState, applySamAction),
  phom: defineRound('phom', (p, o) => createPhomState(p, o, 'phom'), applyPhomAction),
  tala: defineRound('tala', (p, o) => createPhomState(p, o, 'tala'), applyPhomAction),
  cate: defineRound('cate', createCateState, applyCateAction),
  binh: defineRound('binh', createBinhState, applyBinhAction),
  lieng: defineRound('lieng', createLiengState, applyLiengAction),
  cao: defineRound('cao', createCaoState, applyCaoAction),
  to: defineRound('to', createToState, applyToAction),
  poker: defineRound('poker', createPokerState, applyPokerAction),
  xidach: defineRound('xidach', createXiDachState, applyXiDachAction),
};

/** A negative table total must never prevent a player from calling or going all-in. */
export function dealAtTable(gameId: GameId, players: Player[], options: GameOptions & { betAmount: number }) {
  const betting = ROUND_LIFECYCLES[gameId].rules.opening === 'betting';
  const seats = betting ? players.map(({ id, name, avatar, isBot }) => ({
    id, name, avatar, isBot, chips: Math.max(2000, options.betAmount * 2),
  })) : players;
  const game = createGameState(gameId, seats, options);
  for (const seat of game.players) {
    seat.openingScore = players[seat.seat].chips;
  }
  return game;
}

export function createGameState<G extends GameId>(gameId: G, players: Player[], options: GameOptions = {}): GameStates[G] {
  return ROUND_LIFECYCLES[gameId].deal(players, options);
}

function runAction<G extends GameId>(id: G, state: GameStates[G], player: string, action: PlayerAction, now?: number) {
  return ROUND_LIFECYCLES[id].act(state, player, action, now);
}

export function applyAction(state: GameState, playerId: string, action: PlayerAction, now?: number): ActionResult {
  return runAction(state.gameId, state, playerId, action, now);
}

/**
 * Produces a safe snapshot for a specific viewer so online opponents cannot peek at hidden cards.
 */
export function sanitizeStateForPlayer(state: GameState, viewerId: string): OnlineState {
  const showAll = state.phase === 'gameover';
  const clone: OnlineState = {
    turnEndsAt: state.turnEndsAt,
    dealEndsAt: state.dealEndsAt,
    settledAt: state.settledAt,
    ...(state.gameId === 'poker' && { board: state.board.map(card => ({ ...card })), minRaise: state.minRaise }),
    ...(state.gameId === 'sam' && { samInstantWin: state.samInstantWin, samCaller: state.samCaller }),
    ...(state.gameId === 'tienlen' && {
      closingChop: state.closingChop,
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
      hand: visibleHand(state, p, isSelf),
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
