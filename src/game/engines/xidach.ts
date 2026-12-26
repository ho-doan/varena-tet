/**
 * Xì Dách (Vietnamese Blackjack) game engine.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import { createDeck, shuffleDeck } from '../cards.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex, nextIndex } from './shared.ts';

export function evaluateXiDachHand(cards: Card[]) {
  const n = cards.length;
  if (n === 2) {
    const aces = cards.filter((c) => c.r === 14).length;
    const tens = cards.filter((c) => c.r >= 10 && c.r <= 13).length;
    if (aces === 2) return { type: 'xibang', score: 21, label: 'Xì Bàng!', rank: 5 };
    if (aces === 1 && tens === 1) return { type: 'xidach', score: 21, label: 'Xì Dách!', rank: 4 };
  }

  let base = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 14) aces++;
    else if (c.r >= 10) base += 10;
    else base += c.r;
  }

  const possible = [base];
  for (let i = 0; i < aces; i++) {
    const next = [];
    for (const v of possible) {
      next.push(v + 1, v + 10, v + 11);
    }
    possible.length = 0;
    possible.push(...new Set(next));
  }
  const under = possible.filter((v) => v <= 21);
  // For Ngũ Linh (5 cards), lower total wins, so choose the smallest valid sum <= 21
  const best = under.length
    ? (n === 5 ? Math.min(...under) : Math.max(...under))
    : Math.min(...possible);

  if (best > 21) return { type: 'bust', score: best, label: `Quắc (${best})`, rank: 0 };
  if (n === 5) return { type: 'ngulinh', score: best, label: `Ngũ Linh (${best})`, rank: 3 };
  return { type: 'normal', score: best, label: `${best} điểm`, rank: 2 };
}

type XiDachEval = ReturnType<typeof evaluateXiDachHand>;

export function xiDachActions(player: { hand: Card[]; isDealer?: boolean; stood?: boolean }) {
  const ev = evaluateXiDachHand(player.hand);
  const minStand = player.isDealer ? 15 : 16;
  const canHit = !player.stood && ev.type === 'normal' && player.hand.length < 5;
  const canStand = !player.stood && (ev.type !== 'normal' || ev.score >= minStand);
  return { ev, minStand, canHit, canStand };
}

function compareXiDach(conEval: XiDachEval, caiEval: XiDachEval) {
  if (conEval.type === 'bust' && caiEval.type === 'bust') return 0;
  if (conEval.type === 'bust') return -1;
  if (caiEval.type === 'bust') return 1;
  if (conEval.rank !== caiEval.rank) return conEval.rank > caiEval.rank ? 1 : -1;
  if (conEval.type === 'ngulinh') {
    return conEval.score < caiEval.score ? 1 : conEval.score > caiEval.score ? -1 : 0;
  }
  return conEval.score > caiEval.score ? 1 : conEval.score < caiEval.score ? -1 : 0;
}

export function createXiDachState(players: Player[], options: GameOptions): GameStates['xidach'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.xidach.defaultBet;
  const dealerIndex = options.dealerIndex ?? (players.length - 1);
  let offset = 0;
  const pStates: GameStates['xidach']['players'] = players.map((p, idx) => {
    const hand = initialHand(deck, 'xidach', idx);
    offset += hand.length;
    const isDealer = idx === dealerIndex;
    return {
      id: p.id,
      name: p.name,
      chips: p.chips ?? 2000,
      isBot: Boolean(p.isBot),
      seat: idx,
      isDealer,
      hand,
      stood: false,
      checked: false,
      delta: 0,
      statusText: isDealer ? 'Nhà Cái' : 'Đang rút',
    };
  });

  const firstCon = nextIndex(pStates.length, dealerIndex, (i) => i !== dealerIndex);
  return {
    gameId: 'xidach',
    phase: GAME_RULES['xidach'].opening,
    betAmount,
    dealerIndex,
    deck: deck.slice(offset),
    players: pStates,
    currentTurn: firstCon,
    log: `${pStates[dealerIndex].name} làm Nhà Cái. ${pStates[firstCon].name} rút bài trước.`,
    results: null,
  };
}

export function applyXiDachAction(state: GameStates['xidach'], playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const player = state.players[idx];
  const { ev, minStand, canHit, canStand } = xiDachActions(player);
  if (player.stood) return { ok: false, error: 'Bạn đã dằn bài.' };

  if (action.type === 'hit') {
    if (!canHit) {
      if (ev.type === 'bust') return { ok: false, error: 'Bạn đã quắc rồi.' };
      if (player.hand.length >= 5) return { ok: false, error: 'Đã đủ 5 lá bài.' };
      return { ok: false, error: `Bạn đang có ${ev.label}, hãy nhấn Dằn bài.` };
    }
    const card = state.deck.pop();
    if (!card) return { ok: false, error: 'Đã hết bài để rút.' };
    player.hand.push(card);
    const nextEv = evaluateXiDachHand(player.hand);
    player.statusText = nextEv.label;
    state.log = `${player.name} rút thêm 1 lá.`;

    if (nextEv.type === 'bust' || player.hand.length === 5) {
      player.stood = true;
      const finished = advanceXiDachTurn(state);
      return { ok: true, sound: nextEv.type === 'bust' ? 'lose' : 'play', finished };
    }
    return { ok: true, sound: 'flip' };
  }

  if (action.type === 'stand') {
    if (!canStand) {
      return { ok: false, error: `${player.isDealer ? 'Nhà Cái' : 'Nhà Con'} cần ít nhất ${minStand} điểm để dằn bài.` };
    }
    player.stood = true;
    player.statusText = ev.type === 'normal' ? 'Dằn bài' : ev.label;
    state.log = `${player.name} dằn bài.`;
    const finished = advanceXiDachTurn(state);
    return { ok: true, sound: 'pass', finished };
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function advanceXiDachTurn(state: GameStates['xidach']) {
  const nextCon = nextIndex(state.players.length, state.currentTurn, i => i !== state.dealerIndex && !state.players[i].stood);
  if (nextCon !== state.currentTurn) {
    state.currentTurn = nextCon;
    return false;
  }
  const dealer = state.players[state.dealerIndex];
  if (!dealer.stood) {
    state.currentTurn = state.dealerIndex;
    state.log = `Tới lượt Nhà Cái (${dealer.name}) rút bài và xét bài!`;
    return false;
  }
  finalizeXiDach(state);
  return true;
}

function finalizeXiDach(state: GameStates['xidach']) {
  state.phase = 'gameover';
  const dealer = state.players[state.dealerIndex];
  const dEv = evaluateXiDachHand(dealer.hand);
  dealer.statusText = `Cái · ${dEv.label}`;
  let dealerNet = 0;

  const results = state.players.map((p) => {
    const ev = evaluateXiDachHand(p.hand);
    if (p.isDealer) return { playerId: p.id, name: `${p.name} (Cái)`, rank: 1, handLabel: dEv.label, delta: 0, isDealer: true };
    const cmp = compareXiDach(ev, dEv);
    const mult = cmp > 0 && (ev.type === 'xibang' || ev.type === 'xidach' || ev.type === 'ngulinh') ? 2
      : cmp < 0 && (dEv.type === 'xibang' || dEv.type === 'xidach' || dEv.type === 'ngulinh') ? 2
        : 1;
    const delta = cmp * state.betAmount * mult;
    p.chips += delta;
    p.delta = delta;
    dealerNet -= delta;
    p.statusText = cmp > 0 ? `Thắng · ${ev.label}` : cmp < 0 ? `Thua · ${ev.label}` : `Hòa · ${ev.label}`;
    return {
      playerId: p.id,
      name: p.name,
      rank: cmp > 0 ? 1 : cmp === 0 ? 2 : 3,
      handLabel: ev.label,
      delta,
    };
  });

  dealer.chips += dealerNet;
  dealer.delta = dealerNet;
  const dRow = results.find((r) => r.isDealer);
  if (dRow) dRow.delta = dealerNet;

  state.results = results.sort((a, b) => b.delta - a.delta);
  state.results.forEach((r, i, rows) => {
    r.rank = i && rows[i - 1].delta === r.delta ? rows[i - 1].rank : i + 1;
  });
  state.log = `Xét bài xong! Nhà Cái ${dealer.name}: ${dEv.label} (${dealerNet >= 0 ? '+' : ''}${dealerNet}).`;
}
