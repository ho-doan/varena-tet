/**
 * Phỏm (Tá Lả) game engine.
 */

import {
  createDeck,
  shuffleDeck,
  sortCardsStandard,
  formatCardText,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex, removeCardsByIds, groupByRank } from './shared.js';

export function isPhomMeld(cards) {
  if (!cards || cards.length < 3) return false;
  const sameRank = cards.every((c) => c.r === cards[0].r);
  if (sameRank && cards.length <= 4) return true;
  const sameSuit = cards.every((c) => c.s === cards[0].s);
  if (sameSuit) {
    const ranks = cards.map((c) => c.r).sort((a, b) => a - b);
    const checkRun = (rs) => {
      for (let i = 1; i < rs.length; i++) {
        if (rs[i] !== rs[i - 1] + 1) return false;
      }
      return true;
    };
    if (checkRun(ranks)) return true;
    const lowAce = ranks.map((r) => (r === 14 ? 1 : r)).sort((a, b) => a - b);
    if (checkRun(lowAce)) return true;
  }
  return false;
}

export function canEatForPhom(hand, card, eatenCards = []) {
  if (!card) return false;
  const sameRank = hand.filter((c) => c.r === card.r);
  const sameSuit = hand.filter((c) => c.s === card.s).map((c) => c.r);
  const r = card.r;
  const check = (vals, t) =>
    (vals.includes(t - 2) && vals.includes(t - 1)) ||
    (vals.includes(t - 1) && vals.includes(t + 1)) ||
    (vals.includes(t + 1) && vals.includes(t + 2));
  const formsBasicMeld = sameRank.length >= 2 ||
    check(sameSuit, r) ||
    ((r === 14 || r <= 3) && check(sameSuit.map((x) => (x === 14 ? 1 : x)), r === 14 ? 1 : r));
  if (!formsBasicMeld) return false;

  if (eatenCards && eatenCards.length > 0) {
    return canCoverPhomEaten([...hand, card], [...eatenCards, card]);
  }
  return true;
}

/**
 * Checks whether there exists a disjoint set of valid melds in `cards` that covers all `requiredCards`.
 */
export function canCoverPhomEaten(cards, requiredCards) {
  if (!requiredCards || !requiredCards.length) return true;
  const requiredIds = new Set(requiredCards.map((c) => c.id));
  const melds = collectCandidateMelds(cards);
  const relevant = melds.filter((m) => m.some((c) => requiredIds.has(c.id)));
  const cardIdxMap = new Map(cards.map((c, i) => [c.id, i]));
  const reqIndices = requiredCards.map((c) => cardIdxMap.get(c.id)).filter((x) => x !== undefined);
  let targetMask = 0;
  for (const ri of reqIndices) targetMask |= (1 << ri);

  function search(startIdx, usedMask, coveredMask) {
    if ((coveredMask & targetMask) === targetMask) return true;
    for (let i = startIdx; i < relevant.length; i++) {
      const m = relevant[i];
      let mask = 0;
      let overlap = false;
      for (const c of m) {
        const bit = 1 << cardIdxMap.get(c.id);
        if (usedMask & bit) { overlap = true; break; }
        mask |= bit;
      }
      if (!overlap && ((mask & targetMask) & ~coveredMask) !== 0) {
        if (search(i + 1, usedMask | mask, coveredMask | mask)) return true;
      }
    }
    return false;
  }
  return search(0, 0, 0);
}

function collectCandidateMelds(cards) {
  const melds = [];
  const byRank = groupByRank(cards);
  for (const grp of byRank.values()) {
    if (grp.length >= 3) {
      melds.push(grp.slice(0, 3));
      if (grp.length === 4) {
        melds.push(grp.slice(0, 4));
        for (let i = 0; i < 4; i++) melds.push(grp.filter((_, k) => k !== i));
      }
    }
  }
  for (const suit of ['S', 'C', 'D', 'H']) {
    const sCards = cards.filter((c) => c.s === suit);
    const addRuns = (arr, rankFn) => {
      const sorted = arr.slice().sort((a, b) => rankFn(a) - rankFn(b));
      for (let i = 0; i < sorted.length; i++) {
        const run = [sorted[i]];
        for (let j = i + 1; j < sorted.length; j++) {
          if (rankFn(sorted[j]) === rankFn(run[run.length - 1]) + 1) {
            run.push(sorted[j]);
            if (run.length >= 3) melds.push(run.slice());
          } else {
            break;
          }
        }
      }
    };
    addRuns(sCards, (c) => c.r);
    if (sCards.some((c) => c.r === 14)) addRuns(sCards, (c) => (c.r === 14 ? 1 : c.r));
  }
  const unique = [];
  const seen = new Set();
  for (const m of melds) {
    const k = m.map((c) => c.id).sort().join(',');
    if (!seen.has(k)) { seen.add(k); unique.push(m); }
  }
  return unique;
}

function phomCardPoint(card) {
  if (card.r === 14) return 1;
  if (card.r >= 11) return card.r;
  return card.r;
}

export function findBestPhomPartition(hand) {
  const cards = sortCardsStandard(hand);
  const melds = [];

  const byRank = groupByRank(cards);
  for (const grp of byRank.values()) {
    if (grp.length >= 3) {
      melds.push(grp.slice(0, 3));
      if (grp.length === 4) {
        melds.push(grp.slice(0, 4));
        for (let i = 0; i < 4; i++) {
          melds.push(grp.filter((_, k) => k !== i));
        }
      }
    }
  }

  for (const suit of ['S', 'C', 'D', 'H']) {
    const sCards = cards.filter((c) => c.s === suit);
    const addRuns = (arr, rankFn) => {
      const sorted = arr.slice().sort((a, b) => rankFn(a) - rankFn(b));
      for (let i = 0; i < sorted.length; i++) {
        const run = [sorted[i]];
        for (let j = i + 1; j < sorted.length; j++) {
          if (rankFn(sorted[j]) === rankFn(run[run.length - 1]) + 1) {
            run.push(sorted[j]);
            if (run.length >= 3) melds.push(run.slice());
          } else {
            break;
          }
        }
      }
    };
    addRuns(sCards, (c) => c.r);
    if (sCards.some((c) => c.r === 14)) {
      addRuns(sCards, (c) => (c.r === 14 ? 1 : c.r));
    }
  }

  const unique = [];
  const seen = new Set();
  for (const m of melds) {
    const k = m.map((c) => c.id).sort().join(',');
    if (!seen.has(k)) { seen.add(k); unique.push(m); }
  }

  let bestDeadwood = cards.reduce((s, c) => s + phomCardPoint(c), 0);
  let bestMelds = [];

  function dfs(idx, usedMask, chosen, chosenPoints) {
    const totalPts = cards.reduce((s, c) => s + phomCardPoint(c), 0);
    const dw = totalPts - chosenPoints;
    if (dw < bestDeadwood || (dw === bestDeadwood && chosen.length > bestMelds.length)) {
      bestDeadwood = dw;
      bestMelds = chosen.slice();
    }
    if (idx >= unique.length || bestDeadwood === 0) return;

    for (let i = idx; i < unique.length; i++) {
      const m = unique[i];
      let overlap = false;
      let mask = 0;
      let pts = 0;
      for (const c of m) {
        const ci = cards.findIndex((x) => x.id === c.id);
        const bit = 1 << ci;
        if (usedMask & bit) { overlap = true; break; }
        mask |= bit;
        pts += phomCardPoint(c);
      }
      if (!overlap) {
        chosen.push(m);
        dfs(i + 1, usedMask | mask, chosen, chosenPoints + pts);
        chosen.pop();
      }
    }
  }

  if (unique.length <= 24) {
    dfs(0, 0, [], 0);
  } else {
    const used = new Set();
    const sortedMelds = unique.slice().sort((a, b) =>
      b.reduce((s, c) => s + phomCardPoint(c), 0) - a.reduce((s, c) => s + phomCardPoint(c), 0)
    );
    for (const m of sortedMelds) {
      if (m.every((c) => !used.has(c.id))) {
        bestMelds.push(m);
        m.forEach((c) => used.add(c.id));
      }
    }
    bestDeadwood = cards.filter((c) => !used.has(c.id)).reduce((s, c) => s + phomCardPoint(c), 0);
  }

  const usedIds = new Set(bestMelds.flat().map((c) => c.id));
  const deadwoodCards = cards.filter((c) => !usedIds.has(c.id));
  return {
    melds: bestMelds,
    deadwoodCards,
    points: bestDeadwood,
    isU: bestDeadwood === 0 && bestMelds.length > 0,
    isMom: bestMelds.length === 0,
  };
}

export function createPhomState(players, options) {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.phom.defaultBet;
  let offset = 0;
  const pStates = players.map((p, idx) => {
    const count = idx === 0 ? 10 : 9;
    const hand = sortCardsStandard(deck.slice(offset, offset + count));
    offset += count;
    return {
      id: p.id,
      name: p.name,
      chips: p.chips ?? 2000,
      isBot: Boolean(p.isBot),
      seat: idx,
      hand,
      discards: [],
      discardCount: 0,
      eaten: [],
      melds: [],
      deadwood: 0,
      delta: 0,
      statusText: idx === 0 ? 'Đánh lá đầu' : '',
      isMom: false,
      isU: false,
    };
  });

  const stock = deck.slice(offset);
  return {
    gameId: 'phom',
    phase: 'playing',
    turnStep: 'discard',
    betAmount,
    players: pStates,
    stock,
    currentTurn: 0,
    lastDiscard: null,
    log: `${pStates[0].name} giữ 10 lá, hãy đánh 1 lá rác để bắt đầu.`,
    results: null,
  };
}

export function applyPhomAction(state, playerId, action) {
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const player = state.players[idx];

  if (action.type === 'draw') {
    if (state.turnStep !== 'draw_or_eat') return { ok: false, error: 'Bạn cần đánh bài trước.' };
    if (state.stock.length === 0) {
      finalizePhom(state, null);
      return { ok: true, sound: 'win', finished: true };
    }
    const card = state.stock.pop();
    player.hand = sortCardsStandard([...player.hand, card]);
    state.turnStep = 'discard';
    state.log = `${player.name} bốc 1 lá từ nọc.`;
    return { ok: true, sound: 'play' };
  }

  if (action.type === 'eat') {
    if (state.turnStep !== 'draw_or_eat') return { ok: false, error: 'Không thể ăn bài lúc này.' };
    if (!state.lastDiscard) return { ok: false, error: 'Không có bài để ăn.' };
    const { card, fromIndex } = state.lastDiscard;
    if (!canEatForPhom(player.hand, card, player.eaten)) {
      return { ok: false, error: `Lá ${formatCardText(card)} không tạo được phỏm hợp lệ với bài trên tay.` };
    }
    const discP = state.players[fromIndex];
    discP.discards.pop();
    const eatPenalty = state.betAmount;
    discP.chips -= eatPenalty;
    discP.delta -= eatPenalty;
    player.chips += eatPenalty;
    player.delta += eatPenalty;

    player.hand = sortCardsStandard([...player.hand, card]);
    player.eaten.push(card);
    state.lastDiscard = null;
    state.turnStep = 'discard';
    state.log = `${player.name} ăn ${formatCardText(card)} của ${discP.name} (+${eatPenalty})!`;

    // Ăn 3 cây = Ù đền ngay!
    if (player.eaten.length >= 3) {
      finalizePhom(state, idx, fromIndex);
      return { ok: true, sound: 'win', finished: true };
    }
    return { ok: true, sound: 'chip' };
  }

  if (action.type === 'discard') {
    if (state.turnStep !== 'discard') return { ok: false, error: 'Hãy bốc bài hoặc ăn bài trước.' };
    const cardIdToDiscard = action.cardId;
    if (!cardIdToDiscard) return { ok: false, error: 'Hãy chọn 1 lá để đánh.' };
    const { removed, remaining } = removeCardsByIds(player.hand, [cardIdToDiscard]);
    if (removed.length !== 1) return { ok: false, error: 'Lá bài không có trên tay.' };

    const discarded = removed[0];
    if (player.eaten.some((c) => c.id === discarded.id)) {
      return { ok: false, error: 'Không được đánh lại lá vừa ăn.' };
    }
    if (player.eaten.length > 0 && !canCoverPhomEaten(remaining, player.eaten)) {
      return { ok: false, error: 'Không thể xé phỏm chứa lá đã ăn.' };
    }

    player.hand = remaining;
    player.discards.push(discarded);
    player.discardCount = (player.discardCount || 0) + 1;
    state.lastDiscard = { card: discarded, fromIndex: idx };
    state.log = `${player.name} đánh ${formatCardText(discarded)}.`;

    const evalRes = findBestPhomPartition(player.hand);
    if (evalRes.isU) {
      finalizePhom(state, idx, null);
      return { ok: true, sound: 'win', finished: true };
    }

    if (state.players.every((p) => (p.discardCount ?? p.discards.length) >= 4) || state.stock.length === 0) {
      finalizePhom(state, null, null);
      return { ok: true, sound: 'win', finished: true };
    }

    state.currentTurn = (idx + 1) % state.players.length;
    state.turnStep = 'draw_or_eat';
    return { ok: true, sound: 'play' };
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function finalizePhom(state, uWinnerIdx, denPlayerIdx = null) {
  state.phase = 'gameover';
  const scored = state.players.map((p, idx) => {
    const res = findBestPhomPartition(p.hand);
    p.melds = res.melds;
    p.deadwood = res.points;
    p.isU = uWinnerIdx === idx || res.isU;
    p.isMom = !p.isU && res.isMom;
    return { p, idx, res };
  });

  if (uWinnerIdx !== null) {
    const winner = state.players[uWinnerIdx];
    const perPlayerLoss = state.betAmount * 3;
    const totalGain = perPlayerLoss * (state.players.length - 1);
    const results = scored.map(({ p, idx }) => {
      if (idx === uWinnerIdx) {
        p.chips += totalGain;
        p.delta += totalGain;
        p.statusText = denPlayerIdx !== null ? 'Ù đền!' : 'Ù!';
        return {
          playerId: p.id,
          name: p.name,
          rank: 1,
          handLabel: denPlayerIdx !== null ? 'Ù đền (ăn 3 cây)' : 'Ù tròn (0đ)',
          delta: p.delta,
        };
      }
      if (denPlayerIdx !== null) {
        if (idx === denPlayerIdx) {
          p.chips -= totalGain;
          p.delta -= totalGain;
          p.statusText = 'Đền làng';
          return { playerId: p.id, name: p.name, rank: 2, handLabel: `Đền làng (-${totalGain})`, delta: p.delta };
        }
        p.statusText = 'Thoát đền';
        return { playerId: p.id, name: p.name, rank: 2, handLabel: 'Thoát đền', delta: p.delta };
      }
      p.chips -= perPlayerLoss;
      p.delta -= perPlayerLoss;
      p.statusText = p.isMom ? 'Móm' : `${p.deadwood} điểm`;
      return { playerId: p.id, name: p.name, rank: 2, handLabel: p.statusText, delta: p.delta };
    });
    state.results = results.sort((a, b) => a.rank - b.rank);
    state.log = denPlayerIdx !== null
      ? `${winner.name} Ù đền — ${state.players[denPlayerIdx].name} đền cả làng!`
      : `${winner.name} Ù tròn rực rỡ!`;
    return;
  }

  scored.sort((a, b) => {
    if (a.p.isMom !== b.p.isMom) return a.p.isMom ? 1 : -1;
    if (a.p.deadwood !== b.p.deadwood) return a.p.deadwood - b.p.deadwood;
    return a.idx - b.idx;
  });

  const n = scored.length;
  const payouts = n === 2 ? [1, -1] : n === 3 ? [2, -1, -1] : [3, 0, -1, -2];
  state.results = scored.map(({ p }, rankIdx) => {
    const change = (payouts[rankIdx] ?? 0) * state.betAmount;
    p.chips += change;
    p.delta += change;
    p.statusText = p.isMom ? 'Móm' : `${p.deadwood} điểm`;
    return {
      playerId: p.id,
      name: p.name,
      rank: rankIdx + 1,
      handLabel: p.isMom ? 'Móm (không phỏm)' : `${p.deadwood} điểm · ${p.melds.length} phỏm`,
      delta: p.delta,
    };
  });
  state.log = `Hạ phỏm! ${state.results[0].name} thắng với ${state.results[0].handLabel}.`;
}
