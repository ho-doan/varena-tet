/**
 * Tiến Lên Miền Nam game engine.
 */

import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, TienLenCombo } from '../gameTypes.ts';
import type { Card, Rank } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  sortCardsTienLen,
  tlRankValue,
  tlCardValue,
  RANK_LABEL,
  formatCardText,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex, nextIndex, removeCardsByIds } from './shared.ts';

export function classifyTienLenCombo(cards: Card[]): TienLenCombo | null {
  if (!cards || cards.length === 0) return null;
  const sorted = sortCardsTienLen(cards);
  const n = sorted.length;
  const vals = sorted.map((c) => tlRankValue(c.r));
  const highest = sorted[n - 1];

  if (n === 1) {
    return { type: 'single', label: `Rác ${formatCardText(highest)}`, length: 1, highVal: tlCardValue(highest), cards: sorted };
  }
  if (n === 2) {
    if (vals[0] === vals[1]) {
      return { type: 'pair', label: `Đôi ${RANK_LABEL[highest.r]}`, length: 2, highVal: tlCardValue(highest), cards: sorted };
    }
    return null;
  }
  if (n === 3) {
    if (vals[0] === vals[1] && vals[1] === vals[2]) {
      return { type: 'triple', label: `Sám ${RANK_LABEL[highest.r]}`, length: 3, highVal: tlCardValue(highest), cards: sorted };
    }
  }
  if (n === 4) {
    if (vals.every((v) => v === vals[0])) {
      return { type: 'four', label: `Tứ quý ${RANK_LABEL[highest.r]}`, length: 4, highVal: tlCardValue(highest), cards: sorted };
    }
  }

  // Straight (sảnh): >=3 cards, consecutive ranks, NO 2 (tlRankValue 12)
  if (n >= 3 && vals.every((v) => v < 12)) {
    let isStraight = true;
    for (let i = 1; i < n; i++) {
      if (vals[i] !== vals[i - 1] + 1) {
        isStraight = false;
        break;
      }
    }
    if (isStraight) {
      return { type: 'straight', label: `Sảnh ${n} lá (${RANK_LABEL[sorted[0].r]}–${RANK_LABEL[highest.r]})`, length: n, highVal: tlCardValue(highest), cards: sorted };
    }
  }

  // Consecutive pairs (đôi thông): 3 đôi thông (6 cards) or 4 đôi thông (8 cards), NO 2
  if ((n === 6 || n === 8) && vals.every((v) => v < 12)) {
    let ok = true;
    for (let i = 0; i < n; i += 2) {
      if (vals[i] !== vals[i + 1]) { ok = false; break; }
      if (i >= 2 && vals[i] !== vals[i - 2] + 1) { ok = false; break; }
    }
    if (ok) {
      const pairs = n / 2;
      return {
        type: pairs === 3 ? '3pairs' : '4pairs',
        label: `${pairs} đôi thông`,
        length: n,
        highVal: tlCardValue(highest),
        cards: sorted,
      };
    }
  }

  return null;
}

export function canBeatTienLen(challenger: TienLenCombo | null, current: TienLenCombo | null) {
  if (!challenger) return false;
  if (!current) return true;

  if (challenger.type === current.type && challenger.length === current.length) {
    return challenger.highVal > current.highVal;
  }

  const isSingle2 = current.type === 'single' && current.cards[0].r === 2;
  const isPair2 = current.type === 'pair' && current.cards[0].r === 2;

  if (challenger.type === '3pairs') {
    if (isSingle2) return true;
  }
  if (challenger.type === 'four') {
    if (isSingle2 || isPair2 || current.type === '3pairs') return true;
  }
  if (challenger.type === '4pairs') {
    if (isSingle2 || isPair2 || current.type === '3pairs' || current.type === 'four') return true;
  }

  return false;
}

/**
 * Checks Vietnamese Tiến Lên Miền Nam instant-win (Tới trắng) hands.
 */
export function checkTienLenInstantWin(hand: Card[]) {
  if (!hand || hand.length !== 13) return null;
  const counts = new Map<Rank, number>();
  for (const c of hand) counts.set(c.r, (counts.get(c.r) || 0) + 1);
  if (counts.get(2) === 4) return 'Tứ quý Heo';
  if (counts.size === 13) return 'Sảnh rồng (3–A)';

  const pairRanks = Array.from(counts.entries())
    .filter(([r, cnt]) => r !== 2 && cnt >= 2)
    .map(([r]) => tlRankValue(r))
    .sort((a, b) => a - b);
  let run = 1;
  let maxRun = pairRanks.length ? 1 : 0;
  for (let i = 1; i < pairRanks.length; i++) {
    if (pairRanks[i] === pairRanks[i - 1] + 1) {
      run++;
      if (run > maxRun) maxRun = run;
    } else {
      run = 1;
    }
  }
  if (maxRun >= 5) return '5 đôi thông';

  const totalPairs = Array.from(counts.values()).reduce((s, cnt) => s + Math.floor(cnt / 2), 0);
  if (totalPairs >= 6) return '6 đôi';
  return null;
}

function calcTienLenThoiPenalty(hand: Card[]) {
  if (!hand || hand.length === 0) return { mult: 0, labels: [] };
  const labels = [];
  let mult = 0;
  const counts = new Map<Rank, number>();
  for (const c of hand) {
    counts.set(c.r, (counts.get(c.r) || 0) + 1);
    if (c.r === 2) {
      const isRed = c.s === 'D' || c.s === 'H';
      mult += isRed ? 2 : 1;
      labels.push(isRed ? 'heo đỏ' : 'heo đen');
    }
  }
  for (const [r, cnt] of counts.entries()) {
    if (r !== 2 && cnt === 4) {
      mult += 2;
      labels.push(`tứ quý ${RANK_LABEL[r]}`);
    }
  }
  const pairRanks = Array.from(counts.entries())
    .filter(([r, cnt]) => r !== 2 && cnt >= 2)
    .map(([r]) => tlRankValue(r))
    .sort((a, b) => a - b);
  let run = pairRanks.length ? 1 : 0;
  let maxRun = run;
  for (let i = 1; i < pairRanks.length; i++) {
    if (pairRanks[i] === pairRanks[i - 1] + 1) {
      run++;
      if (run > maxRun) maxRun = run;
    } else {
      run = 1;
    }
  }
  if (maxRun >= 4) {
    mult += 3;
    labels.push('4 đôi thông');
  } else if (maxRun === 3) {
    mult += 1;
    labels.push('3 đôi thông');
  }
  return { mult, labels };
}

export function findValidTienLenPlays(hand: Card[], lastCombo: TienLenCombo | null, mustIncludeCardId: string | null = null) {
  const sorted = sortCardsTienLen(hand);
  const results: TienLenCombo[] = [];
  const seen = new Set<string>();

  const addCombo = (cards: Card[]) => {
    const combo = classifyTienLenCombo(cards);
    if (!combo) return;
    if (mustIncludeCardId && !combo.cards.some((c) => c.id === mustIncludeCardId)) return;
    if (!canBeatTienLen(combo, lastCombo)) return;
    const key = combo.cards.map((c) => c.id).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    results.push(combo);
  };

  for (const c of sorted) addCombo([c]);

  const byRank = new Map<number, Card[]>();
  for (const c of sorted) {
    const rv = tlRankValue(c.r);
    if (!byRank.has(rv)) byRank.set(rv, []);
    byRank.get(rv)!.push(c);
  }

  for (const grp of byRank.values()) {
    if (grp.length >= 2) {
      addCombo([grp[0], grp[1]]);
      if (grp.length >= 3) addCombo([grp[0], grp[grp.length - 1]]);
    }
    if (grp.length >= 3) {
      addCombo([grp[0], grp[1], grp[2]]);
      if (grp.length === 4) addCombo([grp[0], grp[1], grp[3]]);
    }
    if (grp.length === 4) addCombo(grp.slice(0, 4));
  }

  const rankVals = Array.from(byRank.keys()).filter((v) => v < 12).sort((a, b) => a - b);
  for (let i = 0; i < rankVals.length; i++) {
    let run = [rankVals[i]];
    for (let j = i + 1; j < rankVals.length; j++) {
      if (rankVals[j] === run[run.length - 1] + 1) {
        run.push(rankVals[j]);
        if (run.length >= 3) {
          const base = run.map((rv) => byRank.get(rv)![0]);
          addCombo(base);
          const lastGrp = byRank.get(run[run.length - 1])!;
          if (lastGrp.length > 1) {
            const alt = base.slice(0, -1).concat(lastGrp[lastGrp.length - 1]);
            addCombo(alt);
          }
          if (mustIncludeCardId) {
            const forced = run.map((rv) => {
              const g = byRank.get(rv)!;
              return g.find((c) => c.id === mustIncludeCardId) || g[0];
            });
            addCombo(forced);
          }
        }
      } else {
        break;
      }
    }
  }

  const pairRanks = rankVals.filter((rv) => byRank.get(rv)!.length >= 2);
  for (let i = 0; i < pairRanks.length; i++) {
    let run = [pairRanks[i]];
    for (let j = i + 1; j < pairRanks.length; j++) {
      if (pairRanks[j] === run[run.length - 1] + 1) {
        run.push(pairRanks[j]);
        if (run.length === 3 || run.length === 4) {
          const cards = run.flatMap((rv) => byRank.get(rv)!.slice(0, 2));
          addCombo(cards);
        }
      } else {
        break;
      }
    }
  }

  return results.sort((a, b) => a.length - b.length || a.highVal - b.highVal);
}

export function createTienLenState(players: Player[], options: GameOptions): GameStates['tienlen'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.tienlen.defaultBet;
  const pStates: GameStates['tienlen']['players'] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    chips: p.chips ?? 2000,
    isBot: Boolean(p.isBot),
    seat: idx,
    hand: sortCardsTienLen(deck.slice(idx * 13, (idx + 1) * 13)),
    passed: false,
    finishedRank: null,
    delta: 0,
    statusText: '',
  }));

  let starter = 0;
  let lowestVal = Infinity;
  let mustInclude = null;
  pStates.forEach((p, idx) => {
    for (const c of p.hand) {
      const v = tlCardValue(c);
      if (v < lowestVal) {
        lowestVal = v;
        starter = idx;
        mustInclude = c.id;
      }
    }
  });
  const isFirstTurn3Spade = mustInclude === '3S';

  const state: GameStates['tienlen'] = {
    gameId: 'tienlen',
    phase: 'playing',
    betAmount,
    players: pStates,
    currentTurn: starter,
    mustIncludeCardId: isFirstTurn3Spade ? '3S' : null,
    lastCombo: null,
    lastPlayerIndex: null,
    trickHistory: [],
    playedCards: [],
    finishOrder: [],
    pot: 0,
    log: isFirstTurn3Spade
      ? `${pStates[starter].name} có 3♠ — đánh trước.`
      : `${pStates[starter].name} đánh trước.`,
    roundNumber: 1,
    results: null,
    bombEvent: null,
  };

  // Instant win (Tới trắng) check
  const instantWinnerIdx = pStates.findIndex((p) => Boolean(checkTienLenInstantWin(p.hand)));
  if (instantWinnerIdx !== -1) {
    const winner = pStates[instantWinnerIdx];
    const reason = checkTienLenInstantWin(winner.hand);
    state.phase = 'gameover';
    const perLoser = betAmount * 4;
    state.results = pStates.map((p, idx) => {
      if (idx === instantWinnerIdx) {
        const gain = perLoser * (pStates.length - 1);
        p.chips += gain;
        p.delta += gain;
        p.finishedRank = 1;
        p.statusText = `Tới trắng!`;
        return { playerId: p.id, name: p.name, rank: 1, handLabel: `Tới trắng (${reason})`, delta: p.delta };
      }
      p.chips -= perLoser;
      p.delta -= perLoser;
      p.finishedRank = 2;
      p.statusText = `Thua tới trắng`;
      return { playerId: p.id, name: p.name, rank: 2, handLabel: `Thua tới trắng`, delta: p.delta };
    }).sort((a, b) => a.rank - b.rank);
    state.log = `${winner.name} Tới trắng (${reason})!`;
  }

  return state;
}

export function applyTienLenAction(state: GameStates['tienlen'], playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx === -1) return { ok: false, error: 'Không tìm thấy người chơi.' };
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const player = state.players[idx];
  state.bombEvent = null;

  if (action.type === 'pass') {
    if (!state.lastCombo || state.lastPlayerIndex === null) return { ok: false, error: 'Bạn đang giữ cái, phải đánh ít nhất 1 lá.' };
    player.passed = true;
    player.statusText = 'Bỏ lượt';
    state.log = `${player.name} bỏ lượt.`;

    const nextIdx = nextIndex(state.players.length, idx, (i) => {
      const p = state.players[i];
      return p.finishedRank === null && !p.passed;
    });

    if (nextIdx === state.lastPlayerIndex || state.players.filter((p) => p.finishedRank === null && !p.passed).length <= 1) {
      let leader = state.lastPlayerIndex;
      if (state.players[leader].finishedRank !== null) {
        leader = nextIndex(state.players.length, leader, (i) => state.players[i].finishedRank === null);
      }
      state.players.forEach((p) => { p.passed = false; if (p.statusText === 'Bỏ lượt') p.statusText = ''; });
      state.lastCombo = null;
      state.lastPlayerIndex = null;
      state.trickHistory = [];
      state.currentTurn = leader;
      state.log = `Vòng mới — ${state.players[leader].name} ra bài.`;
    } else {
      state.currentTurn = nextIdx;
    }
    return { ok: true, sound: 'pass' };
  }

  if (action.type === 'play') {
    const ids = action.cardIds || [];
    if (!ids.length) return { ok: false, error: 'Hãy chọn bài để đánh.' };
    const { removed, remaining } = removeCardsByIds(player.hand, ids);
    if (removed.length !== ids.length) return { ok: false, error: 'Bài không hợp lệ.' };

    const combo = classifyTienLenCombo(removed);
    if (!combo) return { ok: false, error: 'Tổ hợp bài không hợp lệ.' };

    if (state.mustIncludeCardId && !combo.cards.some((c) => c.id === state.mustIncludeCardId)) {
      return { ok: false, error: 'Lượt đầu tiên phải có lá 3♠.' };
    }

    if (!canBeatTienLen(combo, state.lastCombo)) {
      return { ok: false, error: 'Bài đánh ra không chặn được bài trên bàn.' };
    }

    const isBomb = state.lastCombo && (
      (combo.type === '3pairs' || combo.type === 'four' || combo.type === '4pairs') &&
      ((state.lastCombo.type === 'single' && state.lastCombo.cards[0].r === 2) ||
       (state.lastCombo.type === 'pair' && state.lastCombo.cards[0].r === 2) ||
       state.lastCombo.type === '3pairs' ||
       state.lastCombo.type === 'four')
    );

    if (isBomb && state.lastCombo && state.lastPlayerIndex !== null) {
      const victim = state.players[state.lastPlayerIndex];
      const penalty = state.betAmount * (combo.type === '4pairs' ? 3 : combo.type === 'four' ? 2 : 1);
      victim.chips -= penalty;
      victim.delta -= penalty;
      player.chips += penalty;
      player.delta += penalty;
      state.bombEvent = `${player.name} chặt ${state.lastCombo.label} của ${victim.name} (+${penalty})!`;
      state.log = state.bombEvent;
    } else {
      state.log = `${player.name} đánh ${combo.label}.`;
    }

    player.hand = remaining;
    player.statusText = combo.label;
    state.mustIncludeCardId = null;
    state.lastCombo = combo;
    state.lastPlayerIndex = idx;
    state.trickHistory.push({ playerId: player.id, playerName: player.name, combo });
    if (state.trickHistory.length > 4) state.trickHistory.shift();
    state.playedCards.push(...combo.cards);

    if (player.hand.length === 0) {
      player.finishedRank = state.finishOrder.length + 1;
      state.finishOrder.push(player.id);
      player.statusText = player.finishedRank === 1 ? 'Về nhất!' : `Về thứ ${player.finishedRank}`;
      state.log = `${player.name} đã hết bài (${player.statusText})!`;

      const stillPlaying = state.players.filter((p) => p.finishedRank === null);
      if (stillPlaying.length <= 1) {
        if (stillPlaying.length === 1) {
          const lastP = stillPlaying[0];
          lastP.finishedRank = state.finishOrder.length + 1;
          state.finishOrder.push(lastP.id);
          lastP.statusText = 'Về bét';
        }
        finalizeTienLen(state);
        return { ok: true, sound: isBomb ? 'bomb' : 'win', finished: true };
      }
    }

    const nextIdx = nextIndex(state.players.length, idx, (i) => state.players[i].finishedRank === null && !state.players[i].passed);
    if (nextIdx === idx || (player.finishedRank !== null && state.players.filter((p) => p.finishedRank === null && !p.passed).length === 0)) {
      const leader = nextIndex(state.players.length, idx, (i) => state.players[i].finishedRank === null);
      state.players.forEach((p) => { p.passed = false; if (p.statusText === 'Bỏ lượt') p.statusText = ''; });
      state.lastCombo = null;
      state.lastPlayerIndex = null;
      state.currentTurn = leader;
    } else {
      state.currentTurn = nextIdx;
    }

    return { ok: true, sound: isBomb ? 'bomb' : 'play' };
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function finalizeTienLen(state: GameStates['tienlen']) {
  state.phase = 'gameover';
  const n = state.players.length;
  const payouts = n === 2 ? [1, -1] : n === 3 ? [2, 0, -2] : [2, 1, -1, -2];
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const winnerPlayer = byId.get(state.finishOrder[0]);
  const thoiNotes = new Map<string, string>();

  // Base finish payouts
  state.finishOrder.forEach((pid, rankIdx) => {
    const p = byId.get(pid)!;
    const mult = payouts[rankIdx] ?? 0;
    const change = mult * state.betAmount;
    p.chips += change;
    p.delta += change;
  });

  // Zero-sum thối 2 / thối hàng transfer from losers to rank-1 winner
  if (winnerPlayer) {
    state.finishOrder.slice(1).forEach((pid) => {
      const p = byId.get(pid)!;
      const thoi = calcTienLenThoiPenalty(p.hand);
      if (thoi.mult > 0) {
        const penalty = thoi.mult * state.betAmount;
        p.chips -= penalty;
        p.delta -= penalty;
        winnerPlayer.chips += penalty;
        winnerPlayer.delta += penalty;
        thoiNotes.set(p.id, `Thối ${thoi.labels.join(', ')}`);
      }
    });
  }

  const results = state.finishOrder.map((pid, rankIdx) => {
    const p = byId.get(pid)!;
    const baseLabel = p.hand.length ? `Còn ${p.hand.length} lá` : 'Hết bài';
    const thoiText = thoiNotes.get(p.id);
    return {
      playerId: p.id,
      name: p.name,
      rank: rankIdx + 1,
      handLabel: thoiText ? `${baseLabel} · ${thoiText}` : baseLabel,
      delta: p.delta,
    };
  });
  state.results = results;
  state.log = `Kết thúc ván! ${results[0].name} giành hạng Nhất.`;
}
