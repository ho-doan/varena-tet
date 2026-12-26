/**
 * Smart AI Bot controllers for Vietnamese 52-card games.
 * Shared between client-side Bot mode and Node.js WebSocket server bot seats.
 */

import { awaitingAction, phaseRule } from './rules.ts';
import type { GameState, GameStates, PlayerAction } from './gameTypes.ts';
import { bestHoldem, pokerOptions } from './engines/poker.ts';
import { fixedBetOptions } from './engines/betting.ts';
import {
  findValidTienLenPlays,
  canEatForPhom,
  canCoverPhomEaten,
  findBestPhomPartition,
  autoArrangeBinh,
  evaluateLiengHand,
  evaluatePokerHand,
} from './engines.ts';
import { xiDachActions } from './engines/xidach.ts';
import { tlRankValue } from './cards.ts';
import { findFourPairsInterrupt } from './engines/tienlen.ts';
import { pigKind, pigOptions } from './engines/tienlenRules.ts';
import { activeEaten, phomCardPoint, talaSends } from './engines/phom.ts';
import { canPlayCate } from './engines/cate.ts';
import { samPlays, suggestSam } from './engines/sam.ts';

export function nextBot(state: GameState) {
  if (state.phase === 'gameover' || state.fourPairsWindow) return;
  if (state.gameId === 'tienlen' && state.queuedPlayAt != null) return;
  if (phaseRule(state)?.mode === 'simultaneous') return state.players.find(p => p.isBot && awaitingAction(p));
  const actor = interruptingBot(state) ?? state.players[state.currentTurn];
  return actor?.isBot ? actor : undefined;
}

export function interruptingBot(state: GameState) {
  if (state.gameId !== 'tienlen' || state.phase !== 'playing' || !state.lastCombo) return;
  return state.players.find(p => p.isBot && p.seat !== state.currentTurn && findFourPairsInterrupt(state, p));
}

export function chooseBotAction(state: GameState, botId: string): PlayerAction | null {
  const index = state.players.findIndex((p) => p.id === botId);
  if (index < 0) return null;

  switch (state.gameId) {
    case 'tienlen': return botTienLen(state, state.players[index]);
    case 'sam': {
      const player = state.players[index];
      if (state.phase === 'declaring') {
        const best = samPlays(player.hand, null)[0];
        const strong = best.length >= 9 || (best.length >= 7 && best.highVal >= 13 &&
          player.hand.filter(c => c.r === 2).length >= 2);
        return { type: strong ? 'declare_sam' : 'skip_sam' };
      }
      const play = suggestSam(state, player);
      return play ? { type: 'play', cardIds: play.cards.map(c => c.id) } : { type: 'pass' };
    }
    case 'phom': case 'tala': return botPhom(state, state.players[index]);
    case 'cate': {
      const hand = state.players[index].hand;
      const trick = state.cateTricks.at(-1)!;
      const legal = hand.filter(card => canPlayCate(trick, card));
      // Lead high to secure a tùng, follow cheaply and save the stronger last card.
      const card = trick.length || state.cateTricks.length === 5 ? legal[0] : legal.at(-1);
      return card ? { type: 'play', cardIds: [card.id] } : { type: 'discard', cardId: hand[0].id };
    }
    case 'binh': return botBinh(state.players[index]);
    case 'lieng':
    case 'to': {
      const move = state.gameId === 'to' ? botTo(state, state.players[index]) : botLieng(state, state.players[index]);
      if (move.type !== 'raise') return move;
      const { canRaise, raiseVal } = fixedBetOptions(state, state.players[index], move.amount);
      return canRaise ? { type: 'raise', amount: raiseVal } : { type: 'call' };
    }
    case 'cao': return { type: 'reveal_all' };
    case 'poker': {
      const p = state.players[index];
      const { minRaise, maxRaise, call } = pokerOptions(state, p);
      const ev = bestHoldem([...p.hand, ...state.board]);
      const strong = state.street ? ev.cat >= 2 : ev.cat === 1 || p.hand.every(c => c.r >= 12);
      if (strong && maxRaise >= minRaise && Math.random() < 0.28) {
        return { type: 'raise', amount: Math.min(maxRaise, Math.max(minRaise, Math.floor(state.pot / 2))) };
      }
      if (!strong && call && (call > state.pot / 3 || (!ev.cat && ev.highCard.r < 12)) && Math.random() < 0.6) {
        return { type: 'fold' };
      }
      return { type: 'call' };
    }
    case 'xidach': return botXiDach(state.players[index]);
    default: return null;
  }
}

function botTienLen(state: GameStates['tienlen'], player: GameStates['tienlen']['players'][number]): PlayerAction {
  if (state.phase === 'declaring') {
    return { type: player.hand.some(c => c.r === 2) ? 'declare_pigs' : 'skip_pigs' };
  }
  if (state.phase === 'catching') {
    const candidates = state.players.filter(p => p !== player && state.pigTargets.includes(p.id));
    const blind = state.tienLenRules.payout === 'cards';
    const target = blind ? candidates[0] : candidates.sort((a, b) => b.hand.length - a.hand.length)[0];
    // Use public hand sizes and known cards only.
    const seen = [...state.playedCards, ...player.hand, ...state.players.filter(p => p.declaredPigs).flatMap(p => p.hand)]
      .filter(c => c.r === 2).map(c => pigKind(c, state.tienLenRules));
    const choices = pigOptions(state.tienLenRules).filter(o => seen.filter(id => id === o.id).length < o.max);
    if (target && choices.length && (blind || target.hand.length >= 5 || (state.players.length === 4 && candidates.length === 1))) {
      const guess = choices[Math.floor(Math.random() * choices.length)].id;
      return { type: 'catch_pigs', targetId: target.id, guess: [guess] };
    }
    return { type: 'skip_pigs' };
  }
  if (state.currentTurn !== player.seat) {
    const interrupt = findFourPairsInterrupt(state, player);
    if (interrupt) return { type: 'play', cardIds: interrupt.cards.map(c => c.id) };
  }
  const plays = findValidTienLenPlays(player.hand, state.lastCombo, state.mustIncludeCardId, state.tienLenRules);
  if (plays.length === 0) return { type: 'pass' };

  // Prefer finishing immediately
  const winningPlay = plays.find((p) => p.length === player.hand.length);
  if (winningPlay) {
    return { type: 'play', cardIds: winningPlay.cards.map((c) => c.id) };
  }

  // Opponent minimum hand count (urgency check)
  const minOppCards = Math.min(
    ...state.players.filter((p) => p.id !== player.id && p.finishedRank === null).map((p) => p.hand.length)
  );

  // Leading a new trick: favor shedding longer low combos (straights/pairs/triples) before low singles
  if (!state.lastCombo) {
    const scored = plays.map((combo) => {
      const avgRank = combo.cards.reduce((s, c) => s + tlRankValue(c.r), 0) / combo.length;
      const usesTwo = combo.cards.some((c) => c.r === 2);
      const isBomb = combo.type === 'four' || combo.type === '3pairs' || combo.type === '4pairs';
      let score = -avgRank * 3 + combo.length * 4.5;
      if (usesTwo) score -= 24;
      if (state.tienLenRules.threeSpades && combo.cards.some(c => c.id === '3S')) score -= 35;
      if (isBomb) score -= 30;
      if (minOppCards <= 2 && combo.length === 1) score += avgRank * 2.5;
      return { combo, score };
    }).sort((a, b) => b.score - a.score);
    return { type: 'play', cardIds: scored[0].combo.cards.map((c) => c.id) };
  }

  // Responding to a play: pick weakest winning combo, avoid wasting 2s or bombs unless opponent close to winning
  const isOppUrgent = minOppCards <= 3;
  const isCurrentTwo = state.lastCombo.type === 'single' && state.lastCombo.cards[0].r === 2;
  const best = plays.map((combo) => {
    const isBomb = combo.type === 'four' || combo.type === '3pairs' || combo.type === '4pairs';
    const usesTwo = combo.cards.some((c) => c.r === 2);
    let penalty = combo.highVal;
    if (usesTwo && !isOppUrgent && player.hand.length > 4) penalty += 35;
    if (isBomb && !isCurrentTwo && !isOppUrgent) penalty += 80;
    return { combo, penalty };
  }).sort((a, b) => a.penalty - b.penalty)[0];

  // Pass strategically if only high 2 / bomb available while still holding many cards
  if (!isOppUrgent && player.hand.length > 5) {
    const onlyTwo = best.combo.cards.some((c) => c.r === 2) && state.lastCombo.highVal < 40;
    if (onlyTwo && Math.random() < 0.55) return { type: 'pass' };
  }

  return { type: 'play', cardIds: best.combo.cards.map((c) => c.id) };
}

function botPhom(state: GameStates['phom' | 'tala'], player: GameStates['phom']['players'][number]): PlayerAction {
  if (state.turnStep === 'send') return talaSends(state, player)[0] ?? { type: 'finish_send' };
  const eaten = activeEaten(player);
  if (state.turnStep === 'draw_or_eat') {
    if (state.lastDiscard && canEatForPhom(player.hand, state.lastDiscard.card, eaten)) {
      return { type: 'eat' };
    }
    return { type: 'draw' };
  }

  // Discard step: keep cards belonging to melds or connectors/pairs; drop highest isolated rác
  const part = findBestPhomPartition(player.hand, eaten);
  const eatenIds = new Set(eaten.map((c) => c.id));
  const protectedIds = new Set([...part.melds.flat().map((c) => c.id), ...eatenIds]);
  const candidates = player.hand.filter((c) => {
    if (eatenIds.has(c.id)) return false;
    if (eaten.length > 0) {
      const rem = player.hand.filter((x) => x.id !== c.id);
      return canCoverPhomEaten(rem, eaten);
    }
    return true;
  });
  const pool = candidates.filter((c) => !protectedIds.has(c.id));
  let list = pool.length ? pool : candidates;
  if (state.gameId === 'phom' && state.fishCard) {
    const fish = state.fishCard;
    const nonFish = list.filter(c => c.r !== fish.r);
    const looseFish = pool.filter(c => c.r === fish.r);
    // Only risk a high pair (e.g. two kings) or a high final discard when it saves the most points.
    if (looseFish.length && phomCardPoint(fish) >= 11 && (looseFish.length >= 2 || player.discardCount >= 3) &&
        nonFish.every(c => phomCardPoint(c) < phomCardPoint(fish))) {
      return { type: 'discard', cardId: looseFish[0].id };
    }
    if (nonFish.length) list = nonFish;
  }

  const scored = list.map((c) => {
    let utility = 0;
    // Pairs / connectors help form future phỏm
    for (const o of player.hand) {
      if (o.id === c.id) continue;
      if (o.r === c.r) utility += 14;
      if (o.s === c.s && Math.abs(o.r - c.r) === 1) utility += 11;
      if (o.s === c.s && Math.abs(o.r - c.r) === 2) utility += 6;
    }
    const pts = phomCardPoint(c);
    return { c, discardScore: pts - utility * 0.7 };
  }).sort((a, b) => b.discardScore - a.discardScore);

  return { type: 'discard', cardId: scored[0].c.id };
}

function botBinh(player: GameStates['binh']['players'][number]): PlayerAction {
  const arranged = autoArrangeBinh(player.hand);
  return { type: 'submit', cardIds: arranged.map((c) => c.id) };
}

function botLieng(state: GameStates['lieng'], player: GameStates['lieng']['players'][number]): PlayerAction {
  const ev = evaluateLiengHand(player.hand);
  const callCost = Math.max(0, state.currentBet - player.bet);
  const rng = Math.random();

  if (ev.cat >= 2) {
    // Sáp or Liêng — aggressive raise or all-in
    if (player.chips > state.betAmount * 4 && rng < 0.7) {
      return { type: 'raise', amount: state.betAmount * (ev.cat === 3 ? 3 : 2) };
    }
    return rng < 0.35 ? { type: 'allin' } : { type: 'call' };
  }
  if (ev.cat === 1 || (ev.pts ?? 0) >= 8) {
    if (callCost === 0 || (callCost <= state.betAmount * 3 && rng < 0.45)) {
      return rng < 0.38 ? { type: 'raise', amount: state.betAmount * 2 } : { type: 'call' };
    }
    return { type: 'call' };
  }
  if ((ev.pts ?? 0) >= 5) {
    if (callCost === 0) return rng < 0.16 ? { type: 'raise', amount: state.betAmount } : { type: 'call' };
    if (callCost <= state.betAmount * 2) return { type: 'call' };
    return rng < 0.4 ? { type: 'call' } : { type: 'fold' };
  }
  // Weak hand: check if free, occasional bluff, otherwise fold to raises
  if (callCost === 0) return rng < 0.12 ? { type: 'raise', amount: state.betAmount } : { type: 'call' };
  if (callCost <= state.betAmount && rng < 0.25) return { type: 'call' };
  return { type: 'fold' };
}

function botTo(state: GameStates['to'], player: GameStates['to']['players'][number]): PlayerAction {
  const ev = evaluatePokerHand(player.hand);
  const callCost = Math.max(0, state.currentBet - player.roundBet);
  const rng = Math.random();

  if (ev.cat >= 3) {
    return rng < 0.65 && player.chips > state.betAmount ? { type: 'raise', amount: state.betAmount * 2 } : { type: 'call' };
  }
  if (ev.cat >= 1) {
    if (callCost <= state.betAmount * 3) {
      return callCost === 0 && rng < 0.4 ? { type: 'raise', amount: state.betAmount } : { type: 'call' };
    }
    return rng < 0.55 ? { type: 'call' } : { type: 'fold' };
  }
  // High card / draw potential early
  if (callCost === 0) return rng < 0.15 ? { type: 'raise', amount: state.betAmount } : { type: 'call' };
  if (state.street <= 3 && callCost <= state.betAmount && rng < 0.45) return { type: 'call' };
  return { type: 'fold' };
}

function botXiDach(player: GameStates['xidach']['players'][number]): PlayerAction {
  const { ev, canHit, canStand } = xiDachActions(player);
  if (!canHit) return { type: 'stand' };
  if (!canStand) return { type: 'hit' };
  if (ev.score >= 18) return { type: 'stand' };
  // 16 or 17: smart probability hit
  if (ev.score === 16) return Math.random() < (player.isDealer ? 0.45 : 0.35) ? { type: 'hit' } : { type: 'stand' };
  return Math.random() < 0.15 ? { type: 'hit' } : { type: 'stand' };
}
