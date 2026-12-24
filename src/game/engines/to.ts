/**
 * Xì Tố (5-card Hong Kong Poker) game engine.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import {
  createDeck,
  shuffleDeck,
  stdCardValue,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { fixedBetOptions } from './betting.ts';
import {
  findPlayerIndex,
  nextIndex,
  evaluatePokerHand,
  comparePokerEval,
  distributeSidePots,
} from './shared.ts';

export function createToState(players: Player[], options: GameOptions): GameStates['to'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.to.defaultBet;
  let offset = 0;
  const pStates: GameStates['to']['players'] = players.map((p, idx) => {
    const hand = initialHand(deck, 'to', idx);
    offset += hand.length;
    return {
      id: p.id,
      name: p.name,
      chips: (p.chips ?? 2000) - betAmount,
      isBot: Boolean(p.isBot),
      seat: idx,
      hand, // hand[0] is hole (face down), hand[1..] face up
      bet: betAmount,
      roundBet: 0,
      folded: false,
      allIn: false,
      acted: false,
      delta: -betAmount,
      statusText: `Góp ${betAmount}`,
    };
  });

  const deckRest = deck.slice(offset);
  const state: GameStates['to'] = {
    gameId: 'to',
    phase: GAME_RULES['to'].opening,
    street: 2,
    betAmount,
    pot: betAmount * pStates.length,
    currentBet: 0,
    deck: deckRest,
    players: pStates,
    currentTurn: 0,
    log: 'Vòng 1 (2 lá). Người có lá ngửa cao nhất tố trước.',
    results: null,
  };
  state.currentTurn = pickToStarter(state);
  return state;
}

function pickToStarter(state: GameStates['to']) {
  let bestIdx = 0;
  let bestScore = -1;
  state.players.forEach((p, idx) => {
    if (p.folded || p.allIn) return;
    const vis = p.hand.slice(1);
    const ev = evaluatePokerHand(vis);
    const tie = vis.length ? stdCardValue(ev.highCard) : 0;
    const total = ev.score + tie / 1000;
    if (total > bestScore) {
      bestScore = total;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

export function applyToAction(state: GameStates['to'], playerId: string, action: PlayerAction): ActionResult {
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
    const need = Math.min(state.currentBet - player.roundBet, Math.max(0, player.chips));
    player.chips -= need;
    player.bet += need;
    player.roundBet += need;
    player.delta -= need;
    state.pot += need;
    if (player.chips === 0) player.allIn = true;
    player.acted = true;
    player.statusText = need === 0 ? 'Xem' : `Theo (${need})`;
    state.log = `${player.name} ${need === 0 ? 'xem bài' : `theo ${need}`}.`;
  } else if (action.type === 'raise') {
    const { canRaise, raiseVal: raiseBy } = fixedBetOptions(state, player, action.amount);
    if (!canRaise || raiseBy !== action.amount) return { ok: false, error: 'Tố thêm từ 1 đến 8 cược tròn trong số chip còn lại sau khi theo.' };
    const target = state.currentBet + raiseBy;
    const need = Math.min(target - player.roundBet, Math.max(0, player.chips));
    player.chips -= need;
    player.bet += need;
    player.roundBet += need;
    player.delta -= need;
    state.pot += need;
    if (player.roundBet > state.currentBet) {
      state.currentBet = player.roundBet;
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
    player.roundBet += need;
    player.delta -= need;
    state.pot += need;
    player.allIn = true;
    if (player.roundBet > state.currentBet) {
      state.currentBet = player.roundBet;
      state.players.forEach((p, i) => {
        if (i !== idx && !p.folded && !p.allIn) p.acted = false;
      });
    }
    player.acted = true;
    player.statusText = 'Tất tay!';
    state.log = `${player.name} tất tay!`;
  } else {
    return { ok: false, error: 'Hành động không hợp lệ.' };
  }

  const remaining = state.players.filter((p) => !p.folded);
  if (remaining.length === 1) {
    finalizeTo(state);
    return { ok: true, sound: 'win', finished: true };
  }

  const active = remaining.filter(p => !p.allIn);
  // A lone stack can still owe a call, but cannot bet or fold against itself.
  if (active.every(p => p.roundBet >= state.currentBet && (p.acted || active.length === 1))) {
    if (state.street >= 5) {
      finalizeTo(state);
      return { ok: true, sound: 'win', finished: true };
    }
    state.street += 1;
    state.currentBet = 0;
    state.players.forEach((p) => {
      p.roundBet = 0;
      p.acted = false;
      if (!p.folded) {
        p.hand.push(state.deck.pop()!);
        if (!p.allIn) p.statusText = '';
      }
    });
    if (active.length <= 1) {
      while (state.street < 5) {
        state.street += 1;
        state.players.forEach((p) => {
          if (!p.folded) p.hand.push(state.deck.pop()!);
        });
      }
      finalizeTo(state);
      return { ok: true, sound: 'win', finished: true };
    }
    state.currentTurn = pickToStarter(state);
    state.log = `Chia lá thứ ${state.street}. ${state.players[state.currentTurn].name} tố trước.`;
    return { ok: true, sound: 'play' };
  }

  state.currentTurn = nextIndex(state.players.length, idx, (i) => {
    const p = state.players[i];
    return !p.folded && !p.allIn && (!p.acted || p.roundBet < state.currentBet);
  });
  return { ok: true, sound: action.type === 'fold' ? 'pass' : 'chip' };
}

function finalizeTo(state: GameStates['to']) {
  state.phase = 'gameover';
  const { evals, settlements } = distributeSidePots(
    state.players,
    evaluatePokerHand,
    (a, b) => comparePokerEval(a, b, true),
  );
  const contenders = state.players
    .flatMap((p, idx) => evals[idx] ? [{ p, ev: evals[idx] }] : [])
    .sort((a, b) => comparePokerEval(b.ev, a.ev, true));

  state.settlements = settlements;
  state.results = state.players.map((p) => {
    const ev = evaluatePokerHand(p.hand);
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
