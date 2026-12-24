/**
 * Shared rules for Phỏm and Tá Lả.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, TableState, Viewer } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  sortCardsStandard,
  formatCardText,
} from '../cards.ts';
import { GAME_META } from './meta.ts';
import { findPlayerIndex, removeCardsByIds, groupByRank } from './shared.ts';

export function isPhomMeld(cards: Card[]) {
  if (!cards || cards.length < 3) return false;
  const sameRank = cards.every((c) => c.r === cards[0].r);
  if (sameRank && cards.length <= 4) return true;
  const sameSuit = cards.every((c) => c.s === cards[0].s);
  if (sameSuit) {
    const ranks = cards.map((c) => c.r).sort((a, b) => a - b);
    const checkRun = (rs: number[]) => {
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

export function canEatForPhom(hand: Card[], card: Card | null, eatenCards: Card[] = []) {
  if (!card) return false;
  const sameRank = hand.filter((c) => c.r === card.r);
  const sameSuit = hand.filter((c) => c.s === card.s).map((c) => c.r);
  const r = card.r;
  const check = (vals: number[], t: number) =>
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
export function canCoverPhomEaten(cards: Card[], requiredCards: Card[]) {
  if (!requiredCards || !requiredCards.length) return true;
  const requiredIds = new Set(requiredCards.map((c) => c.id));
  const melds = collectCandidateMelds(cards, requiredCards);
  const relevant = melds.filter((m) => m.some((c) => requiredIds.has(c.id)));
  const cardIdxMap = new Map(cards.map((c, i) => [c.id, i]));
  const reqIndices = requiredCards.map((c) => cardIdxMap.get(c.id)).filter((x) => x !== undefined);
  if (reqIndices.length !== requiredIds.size) return false;
  let targetMask = 0;
  for (const ri of reqIndices) targetMask |= (1 << ri);

  function search(startIdx: number, usedMask: number, coveredMask: number): boolean {
    if ((coveredMask & targetMask) === targetMask) return true;
    for (let i = startIdx; i < relevant.length; i++) {
      const m = relevant[i];
      let mask = 0;
      let overlap = false;
      for (const c of m) {
        const bit = 1 << cardIdxMap.get(c.id)!;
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

function collectCandidateMelds(cards: Card[], eaten: Card[]) {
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
    const addRuns = (arr: Card[], rankFn: (card: Card) => number) => {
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
  const unique: Card[][] = [];
  const seen = new Set<string>();
  const protectedIds = new Set(eaten.map(c => c.id));
  for (const m of melds) {
    // A run may be split or rearranged, but each eat needs its own meld.
    if (protectedIds.size > 1 && m.filter(c => protectedIds.has(c.id)).length > 1) continue;
    const k = m.map((c) => c.id).sort().join(',');
    if (!seen.has(k)) { seen.add(k); unique.push(m); }
  }
  return unique;
}

export function phomCardPoint(card: Card) {
  return card.r === 14 ? 1 : card.r;
}

export function findBestPhomPartition(hand: Card[], eaten: Card[] = []) {
  const cards = sortCardsStandard(hand);
  const bits = new Map(cards.map((card, i) => [card.id, 1 << i]));
  const maskOf = (group: Card[]) => group.reduce((mask, c) => mask | bits.get(c.id)!, 0);
  const required = maskOf(eaten);

  // At most 10 cards. For each subset keep the most melds covering exactly that subset.
  const partitions = new Map<number, Card[][]>([[0, []]]);
  for (const meld of collectCandidateMelds(cards, eaten)) {
    const mask = maskOf(meld);
    for (const [used, chosen] of partitions) {
      if (used & mask) continue;
      const combined = used | mask;
      if ((partitions.get(combined)?.length ?? 0) <= chosen.length) {
        partitions.set(combined, [...chosen, meld]);
      }
    }
  }

  let bestDeadwood = Infinity;
  let bestMelds: Card[][] = [];
  for (const [used, melds] of partitions) {
    if ((used & required) !== required) continue;
    const points = cards.reduce((sum, c, i) => sum + (used & (1 << i) ? 0 : phomCardPoint(c)), 0);
    if (points < bestDeadwood || (points === bestDeadwood && melds.length > bestMelds.length)) {
      bestDeadwood = points;
      bestMelds = melds;
    }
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

type PhomState = GameStates['phom' | 'tala'];

export function createPhomState<G extends 'phom' | 'tala'>(players: Player[], options: GameOptions, gameId: G): GameStates[G];
export function createPhomState(players: Player[], options: GameOptions): GameStates['phom'];
export function createPhomState(players: Player[], options: GameOptions, gameId: PhomState['gameId'] = 'phom'): PhomState {
  // The marker comes from an independent deck, so all four suits remain playable.
  const fishDeck = GAME_RULES[gameId].settings.includes('phomFish') && options.phomFish ? createDeck() : null;
  const fishCard = fishDeck?.[Math.floor(Math.random() * fishDeck.length)];
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META[gameId].defaultBet;
  let offset = 0;
  const pStates: GameStates['phom']['players'] = players.map((p, idx) => {
    const hand = sortCardsStandard(initialHand(deck, gameId, idx));
    offset += hand.length;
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
    gameId,
    phomProgressive: options.phomProgressive === true,
    fishCard,
    phase: GAME_RULES[gameId].opening,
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

// Eaten cards in exposed melds are already protected on a replay turn.
export function activeEaten(player: Viewer) {
  const laid = new Set(player.melds?.flat().map(c => c.id));
  return (player.eaten ?? []).filter(c => !laid.has(c.id));
}

export function talaSends(state: TableState, player: Viewer) {
  const choices: Extract<PlayerAction, { type: 'send' }>[] = [];
  if (state.gameId !== 'tala' || state.turnStep !== 'send' || player.seat !== state.currentTurn) return choices;
  for (const target of state.players) {
    if (target.id === player.id) continue;
    target.melds?.forEach((meld, meldIndex) => {
      for (const card of player.hand) {
        if (isPhomMeld([...meld, card])) {
          choices.push({ type: 'send', cardId: card.id, targetId: target.id, meldIndex });
        }
      }
    });
  }
  return choices;
}

// Before the final round the first seat with an extra discard fills the gap.
// If nobody has one, the eater starts the next pass around the table.
function replaceEarlyDiscard(state: PhomState, from: number) {
  const source = state.players[from];
  source.discardCount = source.discards.length;
  for (let step = 0; step < state.players.length; step++) {
    const donor = state.players[(state.currentTurn + step) % state.players.length];
    if (donor.discardCount >= 4 || donor.discards.length <= source.discards.length) continue;
    const replacement = donor.discards.pop()!;
    donor.discardCount = donor.discards.length;
    source.discards.push(replacement);
    source.discardCount++;
    state.log += ` ${donor.name} chuyển ${formatCardText(replacement)} cho ${source.name}.`;
    break;
  }
}

function replayChot(state: PhomState, from: number) {
  const { players, currentTurn } = state;
  const source = players[from];
  // The first completed seat clockwise after the eater supplies the replacement.
  for (let step = 1; step < players.length; step++) {
    const donor = players[(currentTurn + step) % players.length];
    if (donor === source || donor.discards.length !== 4) continue;
    const replacement = donor.discards.pop()!;
    source.discards.push(replacement);
    donor.discardCount--;
    donor.statusText = 'Chờ tái lượt';
    return `${donor.name} chuyển ${formatCardText(replacement)} cho ${source.name} và được tái lượt.`;
  }
  source.discardCount--;
  source.statusText = 'Chờ tái lượt';
  return `${source.name} được tái lượt.`;
}

function replayWin(state: PhomState) {
  const player = state.players[state.currentTurn];
  return state.gameId === 'tala' && player.melds.length > 0
    && findBestPhomPartition(player.hand, activeEaten(player)).isU;
}

function advancePhom(state: PhomState): ActionResult {
  const { players, currentTurn } = state;
  if (state.stock.length) {
    for (let step = 1; step <= players.length; step++) {
      const next = (currentTurn + step) % players.length;
      if (players[next].discardCount >= 4) continue;
      state.currentTurn = next;
      state.turnStep = 'draw_or_eat';
      return { ok: true, sound: 'play' };
    }
  }
  finalizePhom(state, null);
  return { ok: true, sound: 'win', finished: true };
}

export function applyPhomAction(state: PhomState, playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx !== state.currentTurn) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const player = state.players[idx];

  if (state.gameId === 'tala' && state.turnStep === 'send') {
    if (action.type === 'finish_send') return advancePhom(state);
    if (action.type !== 'send' || !talaSends(state, player).some(choice =>
      choice.cardId === action.cardId && choice.targetId === action.targetId && choice.meldIndex === action.meldIndex)) {
      return { ok: false, error: 'Hãy gửi lá rác vào phỏm hợp lệ hoặc kết thúc lượt.' };
    }
    const target = state.players.find(p => p.id === action.targetId)!;
    const { removed: [card], remaining } = removeCardsByIds(player.hand, [action.cardId]);
    player.hand = remaining;
    target.melds[action.meldIndex] = sortCardsStandard([...target.melds[action.meldIndex], card]);
    state.log = `${player.name} gửi ${formatCardText(card)} vào phỏm của ${target.name}.`;
    if (!remaining.length) {
      finalizePhom(state, idx);
      return { ok: true, sound: 'win', finished: true };
    }
    return talaSends(state, player).length ? { ok: true, sound: 'play' } : advancePhom(state);
  }

  if (action.type === 'draw') {
    if (state.turnStep !== 'draw_or_eat') return { ok: false, error: 'Bạn cần đánh bài trước.' };
    if (state.stock.length === 0) {
      finalizePhom(state, null);
      return { ok: true, sound: 'win', finished: true };
    }
    const card = state.stock.pop()!;
    player.hand = sortCardsStandard([...player.hand, card]);
    if (replayWin(state)) {
      finalizePhom(state, idx);
      return { ok: true, sound: 'win', finished: true };
    }
    state.turnStep = 'discard';
    state.log = `${player.name} bốc 1 lá từ nọc.`;
    return { ok: true, sound: 'play' };
  }

  if (action.type === 'eat') {
    if (state.turnStep !== 'draw_or_eat') return { ok: false, error: 'Không thể ăn bài lúc này.' };
    if (!state.lastDiscard) return { ok: false, error: 'Không có bài để ăn.' };
    const { card, fromIndex } = state.lastDiscard;
    if (fromIndex === idx || !canEatForPhom(player.hand, card, activeEaten(player))) {
      return { ok: false, error: `Lá ${formatCardText(card)} không tạo được phỏm hợp lệ với bài trên tay.` };
    }
    const discP = state.players[fromIndex];
    discP.discards.pop();
    const eatNumber = player.eaten.length + 1;
    const isFish = state.gameId === 'phom' && state.fishCard?.r === card.r;
    const eatPenalty = state.betAmount * (isFish ? 3 : state.phomProgressive ? eatNumber : 1);
    discP.chips -= eatPenalty;
    discP.delta -= eatPenalty;
    player.chips += eatPenalty;
    player.delta += eatPenalty;

    player.hand = sortCardsStandard([...player.hand, card]);
    player.eaten.push(card);
    state.lastDiscard = null;
    state.turnStep = 'discard';
    state.log = `${player.name} ăn ${formatCardText(card)}${isFish ? ' (cá ×3)' : ''} của ${discP.name} (+${eatPenalty})!`;
    (state.settlements ??= []).push(`Ăn cây ${eatNumber}${isFish ? ' · Cá ×3' : ''} · ${discP.name} → ${player.name} · ${eatPenalty} chip`);

    // Ăn 3 cây = Ù đền ngay!
    if (player.eaten.length >= 3) {
      finalizePhom(state, idx, fromIndex);
      return { ok: true, sound: 'win', finished: true };
    }
    // On a replay the last two loose cards can form a protected meld with the eat.
    // No legal discard remains in that case.
    if (replayWin(state)) {
      finalizePhom(state, idx);
      return { ok: true, sound: 'win', finished: true };
    }
    if (discP.discardCount < 4) {
      replaceEarlyDiscard(state, fromIndex);
    } else if (state.gameId === 'tala') {
      const replay = replayChot(state, fromIndex);
      state.log += ' ' + replay;
      (state.settlements ??= []).push(`Ăn chốt · ${replay}`);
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
    if (!canCoverPhomEaten(remaining, activeEaten(player))) {
      return { ok: false, error: 'Không thể xé phỏm chứa lá đã ăn.' };
    }

    player.hand = remaining;
    player.statusText = '';
    player.discards.push(discarded);
    player.discardCount = (player.discardCount || 0) + 1;
    if (state.lastDiscard) state.previousDiscard = state.lastDiscard.card;
    state.lastDiscard = { card: discarded, fromIndex: idx };
    state.log = `${player.name} đánh ${formatCardText(discarded)}.`;

    const evalRes = findBestPhomPartition(player.hand, activeEaten(player));
    if (evalRes.isU) {
      finalizePhom(state, idx, null);
      return { ok: true, sound: 'win', finished: true };
    }

    if (player.discardCount === 4) {
      const order = state.layOrder ??= [];
      if (!order.includes(idx)) order.push(idx);
      player.melds.push(...evalRes.melds);
      player.hand = evalRes.deadwoodCards;
      player.statusText = player.melds.length ? 'Đã hạ' : 'Móm';
      state.log = `${player.name} hạ bài và đánh chốt ${formatCardText(discarded)}.`;
      if (state.gameId === 'tala') {
        state.turnStep = 'send';
        if (talaSends(state, player).length) return { ok: true, sound: 'play' };
      }
    }
    return advancePhom(state);
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function settlePhomFish(state: PhomState) {
  const { fishCard, players, betAmount } = state;
  if (state.gameId !== 'phom' || !fishCard) return;
  // Phỏm keeps melds in hand, including at showdown.
  const counts = players.map(p => p.hand.filter(card => card.r === fishCard.r).length);
  const settlements = state.settlements ??= [];
  const most = Math.max(...counts);
  const marker = `Cá ${formatCardText(fishCard)}`;
  if (most < 2) {
    settlements.push(`${marker} · Không ai giữ từ 2 cá.`);
    return;
  }
  const winners = players.filter(p => counts[p.seat] === most);
  const losers = players.filter(p => counts[p.seat] < most);
  const amount = (most - 1) * betAmount;
  const names = winners.map(p => p.name).join(' và ');
  settlements.push(`${marker} · ${names} ${winners.length > 1 ? 'mỗi người ' : ''}giữ ${most} cá.`);
  for (const loser of losers) {
    for (const winner of winners) {
      loser.chips -= amount;
      loser.delta -= amount;
      winner.chips += amount;
      winner.delta += amount;
      settlements.push(`${loser.name} → ${winner.name} · ${amount} chip`);
    }
  }
}

function finalizePhom(state: PhomState, uWinnerIdx: number | null, denPlayerIdx: number | null = null) {
  state.phase = 'gameover';
  // Phỏm has no sends or replays. Restore each exposed set once for scoring,
  // counting fish and showing the complete hand at showdown.
  if (state.gameId === 'phom') {
    for (const p of state.players) {
      if (!p.melds.length) continue;
      p.hand = sortCardsStandard([...p.hand, ...p.melds.flat()]);
      p.melds = [];
    }
  }
  settlePhomFish(state);
  const scored = state.players.map((p, idx) => {
    const res = findBestPhomPartition(p.hand, activeEaten(p));
    p.melds.push(...res.melds);
    if (state.gameId === 'tala') p.hand = res.deadwoodCards;
    p.deadwood = res.points;
    p.isU = uWinnerIdx === idx || res.isU;
    p.isMom = !p.isU && !p.melds.length;
    return { p, idx, res };
  });

  if (uWinnerIdx !== null) {
    const winner = state.players[uWinnerIdx];
    const perPlayerLoss = state.betAmount * 3;
    const progressiveDen = state.phomProgressive && denPlayerIdx !== null;
    const totalGain = progressiveDen ? 4 * state.betAmount : perPlayerLoss * (state.players.length - 1);
    if (progressiveDen) {
      (state.settlements ??= []).push(`Đền ×4 · ${state.players[denPlayerIdx].name} → ${winner.name} · ${totalGain} chip`);
    }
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
        // Only the ù payment is waived. Earlier eats and fish already contribute to delta.
        p.statusText = 'Miễn tiền ù';
        return { playerId: p.id, name: p.name, rank: 2, handLabel: p.statusText, delta: p.delta };
      }
      p.chips -= perPlayerLoss;
      p.delta -= perPlayerLoss;
      p.statusText = p.isMom ? 'Móm' : `${p.deadwood} điểm`;
      return { playerId: p.id, name: p.name, rank: 2, handLabel: p.statusText, delta: p.delta };
    });
    state.results = results.map((row, idx) => ({
      ...row,
      baseDelta: idx === uWinnerIdx ? totalGain : denPlayerIdx === null ? -perPlayerLoss : idx === denPlayerIdx ? -totalGain : 0,
    })).sort((a, b) => a.rank - b.rank);
    state.log = denPlayerIdx !== null
      ? `${winner.name} Ù đền — ${state.players[denPlayerIdx].name} đền cả làng!`
      : `${winner.name} Ù tròn rực rỡ!`;
    return;
  }

  const order = new Map(state.layOrder?.map((seat, i) => [seat, i]));
  scored.sort((a, b) => {
    if (a.p.isMom !== b.p.isMom) return a.p.isMom ? 1 : -1;
    if (!a.p.isMom && a.p.deadwood !== b.p.deadwood) return a.p.deadwood - b.p.deadwood;
    return (order.get(a.idx) ?? scored.length) - (order.get(b.idx) ?? scored.length);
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
      baseDelta: change,
      handLabel: p.isMom ? 'Móm (không phỏm)' : `${p.deadwood} điểm · ${p.melds.length} phỏm`,
      delta: p.delta,
    };
  });
  state.log = `Hạ phỏm! ${state.results[0].name} thắng với ${state.results[0].handLabel}.`;
}
