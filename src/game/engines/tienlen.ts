/**
 * Tiến Lên Miền Nam game engine.
 */

import { GAME_RULES, initialHand, fourPairsDecision } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, TableState, TienLenCombo, Viewer } from '../gameTypes.ts';
import { blocksLastPig, dealKhap, evaluatePigGuess, khapUnits, normalizeTienLenRules, pigUnits, type TienLenRules } from './tienlenRules.ts';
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
import { rankPlayHints } from './playHints.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex, groupByRank, nextIndex, removeCardsByIds } from './shared.ts';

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

function fourPairsTarget(current: TienLenCombo) {
  return current.type === '3pairs' || current.type === 'four' || current.type === '4pairs' ||
    ((current.type === 'single' || current.type === 'pair') && current.cards[0].r === 2);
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
  if (challenger.type === '4pairs') return fourPairsTarget(current);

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
  if (counts.size === 13) return 'Sảnh rồng (3–2)';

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

export function canInterruptTienLen(state: TableState, seat: number, combo: TienLenCombo | null) {
  return state.gameId === 'tienlen' && state.phase === 'playing' && !!state.lastCombo &&
    (!state.fourPairsWindow || state.players[seat]?.watchFourPairs) &&
    state.lastPlayerIndex !== seat && !state.players[seat]?.finishedRank &&
    combo?.type === '4pairs' && canBeatTienLen(combo, state.lastCombo);
}

export function findFourPairsInterrupt(state: TableState, player: { seat: number; hand: Card[] }) {
  if (!state.lastCombo || player.hand.length < 8 || state.lastPlayerIndex === player.seat) return;
  return findValidTienLenPlays(player.hand, state.lastCombo, null, state.tienLenRules).find(combo => canInterruptTienLen(state, player.seat, combo));
}

function leftoverBombs(hand: Card[]) {
  if (!hand || hand.length === 0) return { mult: 0, labels: [] };
  const labels = [];
  let mult = 0;
  const counts = new Map<Rank, number>();
  for (const c of hand) {
    counts.set(c.r, (counts.get(c.r) || 0) + 1);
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

export function findValidTienLenPlays(hand: Card[], lastCombo: TienLenCombo | null, mustIncludeCardId: string | null = null, rules?: TienLenRules) {
  const results: TienLenCombo[] = [];
  function add(cards: Card[]) {
    if (mustIncludeCardId && !cards.some(c => c.id === mustIncludeCardId)) return;
    const combo = classifyTienLenCombo(cards);
    if (combo && canBeatTienLen(combo, lastCombo) && !blocksLastPig(hand, cards, rules)) results.push(combo);
  }

  // Enumerate each same-rank subset once, including all six pairs in a quad.
  const singles: Card[][][] = [];
  const pairs: Card[][][] = [];
  for (const group of groupByRank(sortCardsTienLen(hand)).values()) {
    const rank = tlRankValue(group[0].r);
    singles[rank] = [];
    pairs[rank] = [];
    for (let mask = 1; mask < 1 << group.length; mask++) {
      const set = group.filter((_, i) => mask & (1 << i));
      add(set);
      if (set.length === 1) singles[rank].push(set);
      if (set.length === 2) pairs[rank].push(set);
    }
  }

  // A different suit can win the trick, satisfy the forced opener or leave
  // a stronger follow-up. Extend all choices, stopping before rank 2.
  function extend(groups: Card[][][], rank: number, prefix: Card[], limit: number) {
    if (rank >= 12) return;
    for (const part of groups[rank] ?? []) {
      const run = prefix.concat(part);
      if (run.length >= 3 * part.length) add(run);
      if (run.length < limit) extend(groups, rank + 1, run, limit);
    }
  }
  for (let rank = 0; rank <= 9; rank++) {
    if (!lastCombo || lastCombo.type === 'straight') extend(singles, rank, [], lastCombo?.length ?? 12);
    if (!lastCombo || lastCombo.type === '3pairs' || lastCombo.type === '4pairs' ||
        lastCombo.type === 'four' || lastCombo.cards[0].r === 2) extend(pairs, rank, [], 8);
  }
  return results.sort((a, b) => a.length - b.length || a.highVal - b.highVal);
}

export function tienLenHints(state: TableState, player: Viewer) {
  const plays = findValidTienLenPlays(player.hand, state.lastCombo ?? null, state.mustIncludeCardId, state.tienLenRules);
  const next = nextIndex(state.players.length, player.seat, i => !state.players[i].passed && !state.players[i].finishedRank);
  const guard = next !== player.seat && state.players[next].hand.length === 1;
  if (plays.length <= 1) return plays;
  const leads = state.lastCombo || state.mustIncludeCardId || state.tienLenRules?.forbidLastPig
    ? findValidTienLenPlays(player.hand, null) : plays;
  const ranked = rankPlayHints(player.hand, plays, leads, guard);
  // Show different rank patterns before cycling through stronger suits.
  const seen = new Set<string>();
  const first: TienLenCombo[] = [];
  const variants: TienLenCombo[] = [];
  for (const play of ranked) {
    const ranks = play.cards.map(c => c.r).join(',');
    (seen.has(ranks) ? variants : first).push(play);
    seen.add(ranks);
  }
  return first.concat(variants);
}

// The next higher seat is on the right of the bottom player. Clockwise goes left.
function clockwiseFrom(players: Player[], first: number) {
  const n = players.length;
  return players.map((_, offset) => (first + n - offset) % n);
}

export function tienLenOpeningOrder(state: TableState) {
  if (state.gameId !== 'tienlen' || state.phase !== 'gameover') return [];
  const first = state.players.findIndex(p => p.id === state.results?.[0]?.playerId);
  return first < 0 ? [] : clockwiseFrom(state.players, first).map(i => state.players[i].id);
}

export function createTienLenState(players: Player[], options: GameOptions): GameStates['tienlen'] {
  const tienLenRules = normalizeTienLenRules(options.tienLenRules);
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.tienlen.defaultBet;
  const pStates: GameStates['tienlen']['players'] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    chips: p.chips ?? 2000,
    isBot: Boolean(p.isBot),
    seat: idx,
    hand: sortCardsTienLen(initialHand(deck, 'tienlen', idx)),
    passed: false,
    finishedRank: null,
    delta: 0,
    statusText: '',
  }));

  let starter = 0;
  let lowestVal = Infinity;
  let mustInclude = null;
  pStates.forEach((p, idx) => {
    if (tienLenRules.countKhap) p.khap = dealKhap(p.hand);
    for (const c of p.hand) {
      const v = tlCardValue(c);
      if (v < lowestVal) {
        lowestVal = v;
        starter = idx;
        mustInclude = c.id;
      }
    }
  });
  const returning = options.tienLenOpeningOrder?.find(id => players.some(p => p.id === id));
  if (returning) starter = players.findIndex(p => p.id === returning);
  const isFirstTurn3Spade = !returning && mustInclude === '3S';

  const state: GameStates['tienlen'] = {
    tienLenRules,
    pigQueue: [],
    pigTargets: [],
    settlements: [],
    gameId: 'tienlen',
    phase: GAME_RULES['tienlen'].opening,
    betAmount,
    players: pStates,
    currentTurn: starter,
    mustIncludeCardId: isFirstTurn3Spade && !tienLenRules.threeSpades ? '3S' : null,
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
  const instantWinnerIdx = tienLenRules.allowInstantWin
    ? clockwiseFrom(players, starter).find(i => checkTienLenInstantWin(pStates[i].hand)) : undefined;
  if (instantWinnerIdx !== undefined) {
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
    settleKhap(state);
    for (const row of state.results) row.delta = pStates.find(p => p.id === row.playerId)!.delta;
  }

  return state;
}

export const FOUR_PAIRS_SECONDS = fourPairsDecision.seconds;

function readyToSettle(state: Match) {
  return state.finishOrder.length > 0 && (state.tienLenRules.payout !== 'rank' ||
    state.players.filter(p => p.finishedRank === null).length <= 1);
}

function settleRemaining(state: Match) {
  for (const p of state.players) {
    p.queuedCardIds = undefined;
    if (p.finishedRank !== null) continue;
    p.finishedRank = state.tienLenRules.payout === 'rank' ? state.finishOrder.length + 1 : 2;
    state.finishOrder.push(p.id);
    p.statusText = p.hand.length ? 'Còn bài' : 'Hết bài';
  }
  for (const seat of state.congSeats ?? []) state.finishOrder.push(state.players[seat].id);
  return startSettlement(state);
}

function closeOrWaitForChop(state: Match): ActionResult | undefined {
  // Only public cards and explicit opt-ins can open the window.
  if (state.lastCombo && fourPairsTarget(state.lastCombo) && state.players.some(p =>
    p.watchFourPairs && p.seat !== state.lastPlayerIndex && !p.finishedRank)) {
    delete state.players[state.lastPlayerIndex!].watchFourPairs;
    state.fourPairsWindow = true;
    state.log = 'Đang cân nhắc chặt 4 đôi thông…';
  } else {
    return finishTienLenTrick(state);
  }
}

function clearWatch(state: Match) {
  delete state.fourPairsWindow;
  for (const p of state.players) delete p.watchFourPairs;
}

export function finishTienLenTrick(state: Match): ActionResult | undefined {
  if (readyToSettle(state)) return settleRemaining(state);
  let leader = state.lastPlayerIndex!;
  if (state.players[leader].finishedRank !== null) {
    leader = nextIndex(state.players.length, leader, i => state.players[i].finishedRank === null);
  }
  clearWatch(state);
  for (const p of state.players) {
    p.passed = false;
    if (p.statusText === 'Bỏ lượt') p.statusText = '';
  }
  state.lastCombo = null;
  state.lastPlayerIndex = null;
  state.skippedBlocker = undefined;
  state.trickHistory = [];
  state.currentTurn = leader;
  state.log = `Vòng mới — ${state.players[leader].name} ra bài.`;
}

export function applyTienLenAction(state: GameStates['tienlen'], playerId: string, action: PlayerAction): ActionResult {
  const idx = findPlayerIndex(state, playerId);
  if (idx === -1) return { ok: false, error: 'Không tìm thấy người chơi.' };
  if (state.phase === 'declaring' || state.phase === 'catching') return reviewPigs(state, idx, action);
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const player = state.players[idx];
  if (player.finishedRank !== null) return { ok: false, error: 'Bạn đã về.' };
  if (action.type === 'watch_four_pairs') {
    if (state.fourPairsWindow && (action.enabled || !player.watchFourPairs)) {
      return { ok: false, error: 'Đã hết thời gian bật theo dõi.' };
    }
    if (action.enabled) player.watchFourPairs = true;
    else delete player.watchFourPairs;
    if (state.fourPairsWindow && !state.players.some(p => p.watchFourPairs)) {
      return finishTienLenTrick(state) ?? { ok: true, sound: '' };
    }
    return { ok: true, sound: '' };
  }
  if ((idx !== state.currentTurn || state.fourPairsWindow) && action.type !== 'play') {
    return { ok: false, error: 'Chưa đến lượt của bạn.' };
  }

  if (action.type === 'pass') {
    if (!state.lastCombo || state.lastPlayerIndex === null) return { ok: false, error: 'Bạn đang giữ cái, phải đánh ít nhất 1 lá.' };
    // Only an untouched player can be liable for declining a block in a two-cóng finish.
    if (state.players.length === 4 && !state.finishOrder.length && player.hand.length === 13 &&
        findValidTienLenPlays(player.hand, state.lastCombo, null, state.tienLenRules).length) {
      state.skippedBlocker = idx;
    }
    state.bombEvent = null;
    player.passed = true;
    player.statusText = 'Bỏ lượt';
    state.log = `${player.name} bỏ lượt.`;

    const nextIdx = nextIndex(state.players.length, idx, (i) => {
      const p = state.players[i];
      return p.finishedRank === null && !p.passed;
    });

    // If the last player went out, even a single remaining challenger may still respond.
    if (nextIdx === state.lastPlayerIndex || nextIdx === idx) {
      closeOrWaitForChop(state);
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
    if (blocksLastPig(player.hand, removed, state.tienLenRules)) {
      return { ok: false, error: 'Bàn này cấm để heo cuối.' };
    }
    if ((idx !== state.currentTurn || state.fourPairsWindow) && !canInterruptTienLen(state, idx, combo)) {
      return { ok: false, error: 'Ngoài lượt chỉ được chặt bằng 4 đôi thông.' };
    }

    if (state.mustIncludeCardId && !combo.cards.some((c) => c.id === state.mustIncludeCardId)) {
      return { ok: false, error: 'Lượt đầu tiên phải có lá 3♠.' };
    }

    if (!canBeatTienLen(combo, state.lastCombo)) {
      return { ok: false, error: 'Bài đánh ra không chặn được bài trên bàn.' };
    }

    const finalChop = state.fourPairsWindow && readyToSettle(state);
    if (state.fourPairsWindow) clearWatch(state);
    state.bombEvent = null;
    player.passed = false;
    const doublePigChop = state.tienLenRules.doublePigChop && combo.type === 'pair' && combo.cards[0].r === 2 &&
      state.lastCombo?.type === 'pair' && state.lastCombo.cards[0].r === 2;
    const isBomb = doublePigChop || state.lastCombo && (
      (combo.type === '3pairs' || combo.type === 'four' || combo.type === '4pairs') &&
      ((state.lastCombo.type === 'single' && state.lastCombo.cards[0].r === 2) ||
       (state.lastCombo.type === 'pair' && state.lastCombo.cards[0].r === 2) ||
       state.lastCombo.type === '3pairs' ||
       state.lastCombo.type === 'four')
    );

    if (isBomb && state.lastCombo && state.lastPlayerIndex !== null) {
      const victim = state.players[state.lastPlayerIndex];
      const penalty = state.betAmount * (combo.type === '4pairs' ? 3 : combo.type === 'four' || doublePigChop ? 2 : 1);
      transfer(state, victim, player, penalty, 'Chặt ' + state.lastCombo.label);
      state.bombEvent = `${player.name} chặt ${state.lastCombo.label} của ${victim.name} (+${penalty})!`;
      state.log = state.bombEvent;
    } else {
      state.log = `${player.name} đánh ${combo.label}.`;
    }

    const beatenSeat = state.lastPlayerIndex;
    const skippedBlocker = state.skippedBlocker;
    state.skippedBlocker = undefined;
    player.hand = remaining;
    player.statusText = combo.label;
    state.mustIncludeCardId = null;
    state.lastCombo = combo;
    state.lastPlayerIndex = idx;
    state.trickHistory.push({ playerId: player.id, playerName: player.name, combo });
    if (state.trickHistory.length > 4) state.trickHistory.shift();
    state.playedCards.push(...combo.cards);

    // A closing chop changes penalties and remaining cards, never the original finish.
    if (finalChop) {
      if (beatenSeat !== null) state.closingChop = { by: idx, over: beatenSeat };
      if (!remaining.length) player.finishCards = combo.cards;
      return settleRemaining(state);
    }

    if (player.hand.length === 0) {
      player.finishCards = combo.cards;
      delete player.watchFourPairs;
      player.finishedRank = state.finishOrder.length + 1;
      state.finishOrder.push(player.id);
      player.statusText = player.finishedRank === 1 ? 'Về nhất!' : `Về thứ ${player.finishedRank}`;
      state.log = `${player.name} đã hết bài (${player.statusText})!`;

      if (player.finishedRank === 1) {
        state.wonWithThreeSpades = state.tienLenRules.threeSpades && combo.type === 'single' && removed[0].id === '3S';
        // Freeze untouched hands when the first player finishes, before playing for lower ranks.
        const untouched = state.players.filter(p => p.hand.length === 13);
        state.congSeats = untouched.map(p => p.seat);
        if (state.players.length === 4 && untouched.length === 2 && beatenSeat !== null) {
          state.liableSeat = skippedBlocker ?? beatenSeat;
        }
        for (const p of untouched) {
          delete p.watchFourPairs;
          p.finishedRank = state.players.length - untouched.length + 1;
          p.statusText = 'Cóng';
        }
      }
      if (readyToSettle(state)) return closeOrWaitForChop(state) ?? { ok: true, sound: 'play' };
    }

    const nextIdx = nextIndex(state.players.length, idx, (i) => state.players[i].finishedRank === null && !state.players[i].passed);
    if (nextIdx === idx) {
      closeOrWaitForChop(state);
    } else {
      state.currentTurn = nextIdx;
    }

    return { ok: true, sound: isBomb ? 'bomb' : 'play' };
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

type Match = GameStates['tienlen'];
type Seat = Match['players'][number];

function transfer(state: Match, from: Seat, to: Seat, amount: number, reason: string) {
  if (!amount) return;
  from.delta -= amount;
  from.chips -= amount;
  to.delta += amount;
  to.chips += amount;
  state.settlements.push(`${reason} · ${from.name} → ${to.name} · ${amount} chip`);
}

function settleKhap(state: Match) {
  if (!state.tienLenRules.countKhap) return;
  const contenders = state.players.filter(p => p.khap?.length);
  if (!contenders.length) return;
  const high = (p: Seat) => p.khap![0][0].r;
  const winner = contenders.sort((a, b) => khapUnits(b.khap) - khapUnits(a.khap)
    || tlRankValue(high(b)) - tlRankValue(high(a)))[0];
  const max = khapUnits(winner.khap);
  for (const p of state.players) {
    if (p === winner) continue;
    const diff = max - khapUnits(p.khap);
    const reason = diff ? `${max} − ${max - diff}` : `${RANK_LABEL[high(winner)]} > ${RANK_LABEL[high(p)]}`;
    transfer(state, p, winner, (diff || 1) * state.betAmount, `Khạp (${reason})`);
  }
}

function startSettlement(state: Match): ActionResult {
  clearWatch(state);
  if (state.liableSeat !== undefined) {
    finalizeTienLen(state);
    return { ok: true, sound: 'win', finished: true };
  }
  const remaining = state.players.filter(p => p.hand.length && !state.congSeats?.includes(p.seat));
  if (state.tienLenRules.declarePigs || state.tienLenRules.catchPigs) state.pigTargets = remaining.map(p => p.id);
  if (state.tienLenRules.declarePigs) {
    state.phase = 'declaring';
    state.pigQueue = remaining.map(p => p.seat);
  }
  return advanceReview(state);
}

// The same seat receives a declaration and has the right to catch.
function pigRecipient(state: Match) {
  const order = state.finishOrder.map(id => state.players[findPlayerIndex(state, id)])
    .filter(p => !state.congSeats?.includes(p.seat));
  return state.tienLenRules.payout === 'rank' ? order.at(-2) : order[0];
}

function advanceReview(state: Match): ActionResult {
  if (!state.pigQueue.length && state.phase === 'playing' && state.tienLenRules.catchPigs) {
    state.phase = 'catching';
    const caller = pigRecipient(state);
    state.pigQueue = caller && state.pigTargets.length ? [caller.seat] : [];
  }
  if (!state.pigQueue.length) {
    finalizeTienLen(state);
    return { ok: true, sound: 'win', finished: true };
  }
  state.bombEvent = null;
  state.currentTurn = state.pigQueue[0];
  const verb = state.phase === 'declaring' ? 'khai heo' : 'bắt thúi heo';
  state.log = `Đến lượt ${state.players[state.currentTurn].name} ${verb}.`;
  return { ok: true, sound: 'play' };
}

function reviewPigs(state: Match, idx: number, action: PlayerAction): ActionResult {
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const actor = state.players[idx];
  if (state.phase === 'declaring' && action.type === 'declare_pigs') {
    const amount = pigUnits(actor.hand, state.tienLenRules) * state.betAmount;
    if (!amount) return { ok: false, error: 'Bạn không còn heo để khai.' };
    const recipient = pigRecipient(state);
    if (!recipient || recipient === actor) return { ok: false, error: 'Không có người nhận tiền heo.' };
    transfer(state, actor, recipient, amount, 'Tự khai thúi heo');
    actor.declaredPigs = true;
    actor.statusText = 'Đã tự khai heo';
    state.pigTargets = state.pigTargets.filter(id => id !== actor.id);
  } else if (state.phase === 'catching' && action.type === 'catch_pigs') {
    if (action.targetId === actor.id || !state.pigTargets.includes(action.targetId)) {
      return { ok: false, error: 'Không thể bắt người này.' };
    }
    const target = state.players[findPlayerIndex(state, action.targetId)];
    const call = evaluatePigGuess(action.guess, state.tienLenRules, target.hand);
    if (!call) return { ok: false, error: 'Số heo, màu hoặc chất không hợp lệ.' };
    const amount = call.units * state.betAmount;
    target.pigCall = `${actor.name} đoán ${call.label} · ${call.matched ? 'Đúng' : 'Sai'}`;
    if (call.matched) transfer(state, target, actor, amount, 'Bắt thúi heo · ' + call.label);
    else transfer(state, actor, target, amount, 'Đền bắt sai · ' + call.label);
    state.pigTargets = state.pigTargets.filter(id => id !== target.id);
  } else if (action.type !== 'skip_pigs') {
    return { ok: false, error: 'Hãy hoàn tất lượt kiểm tra heo.' };
  }
  state.pigQueue.shift();
  return advanceReview(state);
}

function finalizeTienLen(state: Match) {
  state.phase = 'gameover';
  const { players, tienLenRules: rules, betAmount: bet } = state;
  const ranked = state.finishOrder.map(id => players[findPlayerIndex(state, id)]);
  const winner = ranked[0];
  const payouts = players.length === 2 ? [1, -1] : players.length === 3 ? [2, 0, -2] : [2, 1, -1, -2];
  // Replace each untouched player's normal loss. Preserve the other ranked players' payouts.
  if (rules.payout === 'rank' && state.liableSeat === undefined) {
    ranked.forEach((p, i) => {
      if (!state.congSeats?.includes(p.seat)) return;
      payouts[0] += payouts[i] + 3;
      payouts[i] = -3;
    });
  }
  const labels = ranked.map((p, i) => {
    const notes = [p.hand.length ? `Còn ${p.hand.length} lá` : 'Hết bài'];
    const cong = state.congSeats?.includes(p.seat);
    if (state.liableSeat !== undefined) {
      if (p.seat === state.liableSeat) {
        const reason = cong ? 'Đền ×5 vì bỏ lượt khi có thể chặn' : 'Đền cóng ×5';
        transfer(state, p, winner, 5 * bet, reason);
        notes.push(reason);
      } else if (cong) notes.push('Cóng · miễn trả');
    } else if (rules.payout === 'rank') {
      p.chips += payouts[i] * bet;
      p.delta += payouts[i] * bet;
      notes.push(cong ? 'Cóng ×3' : `Hạng ${i + 1} (${payouts[i] * bet})`);
    } else if (cong) {
      notes.push('Cóng ×3');
      transfer(state, p, winner, 3 * bet, 'Cóng ×3');
    } else if (i) {
      const byCards = rules.payout === 'cards';
      transfer(state, p, winner, byCards ? p.hand.length * bet : bet,
        byCards ? `Đếm lá · ${p.hand.length} lá ×1` : 'Nhất ăn tất');
    }
    if (state.wonWithThreeSpades) {
      if (i) transfer(state, p, winner, bet, 'Tới 3♠');
      else notes.push('Tới 3♠');
    }
    if (rules.countKhap) notes.push(`${khapUnits(p.khap)} khạp`);
    if (p.declaredPigs) notes.push('Tự khai heo');
    if (p.pigCall) notes.push(p.pigCall);
    if (i && !cong && state.liableSeat === undefined) {
      if (!rules.declarePigs && !rules.catchPigs && p.hand.some(c => c.r === 2)) {
        const label = 'Thối ' + p.hand.filter(c => c.r === 2).map(c => formatCardText(c)).join(', ');
        transfer(state, p, pigRecipient(state) ?? winner, pigUnits(p.hand, rules) * bet, label);
        notes.push(label);
      }
      const thoi = leftoverBombs(p.hand);
      if (thoi.mult) {
        const label = `Thối ${thoi.labels.join(', ')}`;
        transfer(state, p, winner, thoi.mult * bet, label);
        notes.push(label);
      }
    }
    return notes.join(' · ');
  });
  settleKhap(state);
  state.results = ranked.map((p, i) => ({
    playerId: p.id, name: p.name, rank: p.finishedRank!, handLabel: labels[i], delta: p.delta,
  }));
  state.log = state.liableSeat !== undefined
    ? `${players[state.liableSeat].name} đền 5 cược cho ${winner.name}. Hai người còn lại được miễn.`
    : state.wonWithThreeSpades ? `${winner.name} về nhất bằng 3♠!` : `${winner.name} giành hạng Nhất.`;
}
