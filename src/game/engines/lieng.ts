/**
 * Liêng game engine.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  liengSuitValue,
  RANK_LABEL,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { fixedBetOptions } from './betting.ts';
import { findPlayerIndex, nextIndex, distributeSidePots } from './shared.ts';

export function evaluateLiengHand(cards: Card[]) {
  const sorted = cards.slice().sort((a, b) => b.r - a.r || liengSuitValue(b.s) - liengSuitValue(a.s));
  const ranks = sorted.map((c) => c.r).sort((a, b) => a - b);
  const high = sorted[0];

  if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
    return { cat: 3, label: `Sáp ${RANK_LABEL[ranks[0]]}`, score: 3e6 + ranks[0] * 1000, highCard: high };
  }

  const isNormalRun = ranks[1] === ranks[0] + 1 && ranks[2] === ranks[1] + 1;
  const isLowAceRun = ranks[0] === 2 && ranks[1] === 3 && ranks[2] === 14;
  if (isNormalRun || isLowAceRun) {
    const highRank = isLowAceRun ? 3 : ranks[2];
    const tieCard = isLowAceRun ? sorted.find((c) => c.r === 3)! : high;
    return {
      cat: 2,
      label: `Liêng ${RANK_LABEL[isLowAceRun ? 14 : ranks[0]]}–${RANK_LABEL[highRank]}`,
      score: 2e6 + highRank * 1000 + liengSuitValue(tieCard.s),
      highCard: tieCard,
    };
  }

  if (sorted.every((c) => c.r >= 11 && c.r <= 13)) {
    return { cat: 1, label: 'Ảnh (3 Tây)', score: 1e6 + high.r * 100 + liengSuitValue(high.s), highCard: high };
  }

  const pts = sorted.reduce((s, c) => s + (c.r >= 10 && c.r <= 13 ? 0 : c.r === 14 ? 1 : c.r), 0) % 10;
  return {
    cat: 0,
    pts,
    label: pts === 0 ? 'Bù (0 điểm)' : `${pts} điểm`,
    score: pts * 10000 + high.r * 10 + liengSuitValue(high.s),
    highCard: high,
  };
}

export function createLiengState(players: Player[], options: GameOptions): GameStates['lieng'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.lieng.defaultBet;
  const pStates: GameStates['lieng']['players'] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    chips: (p.chips ?? 2000) - betAmount,
    isBot: Boolean(p.isBot),
    seat: idx,
    hand: initialHand(deck, 'lieng', idx),
    bet: betAmount,
    folded: false,
    allIn: false,
    acted: false,
    delta: -betAmount,
    statusText: `Góp ${betAmount}`,
  }));

  return {
    gameId: 'lieng',
    phase: GAME_RULES['lieng'].opening,
    betAmount,
    pot: betAmount * pStates.length,
    currentBet: betAmount,
    players: pStates,
    currentTurn: 0,
    log: `Mỗi người góp sàn ${betAmount}. Bắt đầu vòng tố!`,
    results: null,
  };
}

export function applyLiengAction(state: GameStates['lieng'], playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'betting') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const player = state.players[idx];

  if (action.type === 'fold') {
    player.folded = true;
    player.acted = true;
    player.statusText = 'Úp bỏ';
    state.log = `${player.name} úp bỏ.`;
  } else if (action.type === 'call') {
    const need = Math.min(state.currentBet - player.bet, Math.max(0, player.chips));
    player.chips -= need;
    player.bet += need;
    player.delta -= need;
    state.pot += need;
    if (player.chips === 0) player.allIn = true;
    player.acted = true;
    player.statusText = need === 0 ? 'Xem bài' : `Theo (${player.bet})`;
    state.log = `${player.name} ${need === 0 ? 'xem bài' : `theo ${need}`}.`;
  } else if (action.type === 'raise') {
    const { canRaise, raiseVal: raiseBy } = fixedBetOptions(state, player, action.amount);
    if (!canRaise || raiseBy !== action.amount) return { ok: false, error: 'Tố thêm từ 1 đến 8 cược tròn trong số chip còn lại sau khi theo.' };
    const target = state.currentBet + raiseBy;
    const need = Math.min(target - player.bet, Math.max(0, player.chips));
    player.chips -= need;
    player.bet += need;
    player.delta -= need;
    state.pot += need;
    if (player.bet > state.currentBet) {
      state.currentBet = player.bet;
      state.players.forEach((p, i) => {
        if (i !== idx && !p.folded && !p.allIn) p.acted = false;
      });
    }
    if (player.chips === 0) player.allIn = true;
    player.acted = true;
    player.statusText = `${player.allIn ? 'Tất tay' : 'Tố'} (+${raiseBy})`;
    state.log = `${player.name} tố thêm ${raiseBy}${player.allIn ? ' (tất tay)' : ''}.`;
  } else if (action.type === 'allin') {
    const need = Math.max(0, player.chips);
    player.chips = 0;
    player.bet += need;
    player.delta -= need;
    state.pot += need;
    player.allIn = true;
    if (player.bet > state.currentBet) {
      state.currentBet = player.bet;
      state.players.forEach((p, i) => {
        if (i !== idx && !p.folded && !p.allIn) p.acted = false;
      });
    }
    player.acted = true;
    player.statusText = 'Tất tay!';
    state.log = `${player.name} tất tay (${player.bet})!`;
  } else {
    return { ok: false, error: 'Hành động không hợp lệ.' };
  }

  const remaining = state.players.filter((p) => !p.folded);
  if (remaining.length === 1) {
    finalizeLieng(state);
    return { ok: true, sound: 'win', finished: true };
  }

  const canAct = state.players.filter((p) => !p.folded && !p.allIn && (!p.acted || p.bet < state.currentBet));
  if (canAct.length === 0) {
    finalizeLieng(state);
    return { ok: true, sound: 'win', finished: true };
  }

  state.currentTurn = nextIndex(state.players.length, idx, (i) => {
    const p = state.players[i];
    return !p.folded && !p.allIn && (!p.acted || p.bet < state.currentBet);
  });
  return { ok: true, sound: action.type === 'fold' ? 'pass' : 'chip' };
}

function finalizeLieng(state: GameStates['lieng']) {
  state.phase = 'gameover';
  const { evals, settlements } = distributeSidePots(
    state.players,
    evaluateLiengHand,
    (a, b) => a.score - b.score,
  );
  const contenders = state.players
    .flatMap((p, idx) => evals[idx] ? [{ p, eval: evals[idx] }] : [])
    .sort((a, b) => b.eval.score - a.eval.score);

  state.settlements = settlements;
  state.results = state.players.map((p) => {
    const ev = evaluateLiengHand(p.hand);
    return {
      playerId: p.id,
      name: p.name,
      rank: p.folded ? 99 : contenders.findIndex((c) => c.p.id === p.id) + 1,
      handLabel: p.folded ? 'Đã úp bỏ' : contenders.length === 1 ? 'Các nhà khác đã bỏ' : ev.label,
      delta: p.delta,
    };
  }).sort((a, b) => a.rank - b.rank);

  state.log = contenders.length === 1 ? `${contenders[0].p.name} lấy pot vì các nhà khác đã bỏ.` : settlements[0];
}
