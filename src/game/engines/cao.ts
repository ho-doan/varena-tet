/**
 * Bài Cào (Ba Cây / Cào Rùa) game engine.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  liengSuitValue,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex } from './shared.ts';

export function evaluateCaoHand(cards: Card[]) {
  const isBaTay = cards.every((c) => c.r >= 11 && c.r <= 13);
  const high = cards.slice().sort((a, b) => b.r - a.r || liengSuitValue(b.s) - liengSuitValue(a.s))[0];
  if (isBaTay) {
    return { highCard: high, isBaTay: true, pts: 10, label: 'Ba Tây!', score: 100000 + high.r * 10 + liengSuitValue(high.s) };
  }
  const pts = cards.reduce((s, c) => s + (c.r >= 10 && c.r <= 13 ? 0 : c.r === 14 ? 1 : c.r), 0) % 10;
  return {
    highCard: high, isBaTay: false,
    pts,
    label: pts === 0 ? 'Bù (0 nút)' : `${pts} nút`,
    score: pts * 1000 + high.r * 10 + liengSuitValue(high.s),
  };
}

export function createCaoState(players: Player[], options: GameOptions): GameStates['cao'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.cao.defaultBet;
  const pStates: GameStates['cao']['players'] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    chips: (p.chips ?? 2000) - betAmount,
    isBot: Boolean(p.isBot),
    seat: idx,
    hand: initialHand(deck, 'cao', idx),
    revealed: [false, false, false],
    done: false,
    delta: -betAmount,
    statusText: 'Đang nặn bài',
  }));

  return {
    gameId: 'cao',
    phase: GAME_RULES['cao'].opening,
    betAmount,
    pot: betAmount * pStates.length,
    players: pStates,
    currentTurn: 0,
    log: 'Chạm từng lá để nặn bài hoặc nhấn Lật hết để so điểm!',
    results: null,
  };
}

export function applyCaoAction(state: GameStates['cao'], playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'reveal') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx === -1) return { ok: false, error: 'Không tìm thấy người chơi.' };
  const player = state.players[idx];

  if (player.done) return { ok: false, error: 'Bạn đã mở hết bài.' };

  if (action.type === 'flip_one') {
    const ci = Number(action.cardIndex);
    if (!Number.isInteger(ci) || ci < 0 || ci >= 3) {
      return { ok: false, error: 'Vị trí lá bài không hợp lệ.' };
    }
    if (player.revealed[ci]) {
      return { ok: false, error: 'Lá bài này đã được lật.' };
    }
    player.revealed[ci] = true;
    if (player.revealed.every(Boolean)) {
      player.done = true;
      player.statusText = evaluateCaoHand(player.hand).label;
    }
  } else if (action.type === 'reveal_all') {
    player.revealed = [true, true, true];
    player.done = true;
    player.statusText = evaluateCaoHand(player.hand).label;
  } else {
    return { ok: false, error: 'Hành động không hợp lệ.' };
  }

  if (state.players.every((p) => p.done)) {
    finalizeCao(state);
    return { ok: true, sound: 'win', finished: true };
  }
  return { ok: true, sound: 'flip' };
}

function finalizeCao(state: GameStates['cao']) {
  state.phase = 'gameover';
  const ranked = state.players.map((p) => {
    p.revealed = [true, true, true];
    const ev = evaluateCaoHand(p.hand);
    p.statusText = ev.label;
    return { p, ev };
  }).sort((a, b) => b.ev.score - a.ev.score);

  const winner = ranked[0];
  winner.p.chips += state.pot;
  winner.p.delta += state.pot;
  state.results = ranked.map((item, i) => ({
    playerId: item.p.id,
    name: item.p.name,
    rank: i + 1,
    handLabel: item.ev.label,
    delta: item.p.delta,
  }));
  state.log = `${winner.p.name} ôm trọn ${state.pot} chip với ${winner.ev.label}!`;
}
