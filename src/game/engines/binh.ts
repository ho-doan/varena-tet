/**
 * Mậu Binh (Xập Xám) game engine.
 */

import type { ActionResult, BinhPair, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  sortCardsStandard,
  suitValue,
} from '../cards.ts';
import type { PokerEval } from './shared.ts';
import { GAME_META } from './meta.ts';
import {
  findPlayerIndex,
  cardCountsByRank,
  groupByRank,
  evaluatePokerHand,
  comparePokerEval,
} from './shared.ts';

export const BINH_ROWS = [
  { key: 'top', name: 'Đầu', label: 'Chi đầu (3)', start: 0, end: 3 },
  { key: 'mid', name: 'Giữa', label: 'Chi giữa (5)', start: 3, end: 8 },
  { key: 'bot', name: 'Cuối', label: 'Chi cuối (5)', start: 8, end: 13 },
] as const;

export function validateBinhArrangement(cards: Card[]) {
  const top = evaluatePokerHand(cards.slice(0, 3));
  const mid = evaluatePokerHand(cards.slice(3, 8));
  const bot = evaluatePokerHand(cards.slice(8, 13));
  const isFoul = bot.score < mid.score || mid.score < top.score;
  return { top, mid, bot, isFoul };
}

function checkBinhSpecial(cards: Card[]) {
  const counts = cardCountsByRank(cards);
  const suits = cards.map((c) => c.s);
  const allSameSuit = suits.every((s) => s === suits[0]);
  const allRed = suits.every((s) => s === 'H' || s === 'D');
  const allBlack = suits.every((s) => s === 'S' || s === 'C');
  if (counts.size === 13 && allSameSuit) return { name: 'Sảnh rồng cuốn', bonus: 24 };
  if (counts.size === 13) return { name: 'Sảnh rồng', bonus: 12 };
  if (allRed || allBlack) return { name: 'Đồng màu 13 lá', bonus: 6 };
  const vals = Array.from(counts.values());
  const pairs = vals.filter((v) => v >= 2).length;
  const triples = vals.filter((v) => v === 3).length;
  if (triples === 1 && pairs === 6) return { name: '5 đôi 1 sám', bonus: 6 };
  if (pairs === 6) return { name: 'Lục phé bôn', bonus: 4 };
  return null;
}

export function autoArrangeBinh(hand: Card[]) {
  let best = hand.slice();
  let bestScore = -Infinity;

  const evalArr = (arr: Card[]) => {
    const v = validateBinhArrangement(arr);
    if (v.isFoul) return -1e9;
    return v.bot.cat * 100 + v.mid.cat * 140 + v.top.cat * 220 + v.bot.score / 1e10 + v.mid.score / 1e10 + v.top.score / 1e10;
  };

  const desc = hand.slice().sort((a, b) => b.r - a.r || suitValue(b.s) - suitValue(a.s));
  const candidates = [desc];

  for (let i = 0; i < 80; i++) {
    const arr = shuffleDeck(hand);
    candidates.push(arr);
    const byRank = Array.from(groupByRank(arr).values()).sort((a, b) => b.length - a.length || b[0].r - a[0].r);
    const flat = byRank.flat();
    if (flat.length === 13) {
      const back = flat.slice(0, 5);
      const mid = flat.slice(5, 10);
      const top = flat.slice(10, 13);
      candidates.push([...top, ...mid, ...back]);
    }
  }

  for (const c of candidates) {
    const s = evalArr(c);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}

export function createBinhState(players: Player[], options: GameOptions): GameStates['binh'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.binh.defaultBet;
  const pStates: GameStates['binh']['players'] = players.map((p, idx) => {
    const hand = sortCardsStandard(deck.slice(idx * 13, (idx + 1) * 13));
    return {
      id: p.id,
      name: p.name,
      chips: p.chips ?? 2000,
      isBot: Boolean(p.isBot),
      seat: idx,
      hand,
      submitted: false,
      special: checkBinhSpecial(hand),
      chiEval: null,
      delta: 0,
      statusText: 'Đang xếp bài',
    };
  });

  return {
    gameId: 'binh',
    phase: 'arranging',
    betAmount,
    players: pStates,
    currentTurn: 0,
    log: 'Xếp 13 lá thành 3 chi: Chi cuối ≥ Chi giữa ≥ Chi đầu.',
    results: null,
    chiComparisons: [],
  };
}

export function applyBinhAction(state: GameStates['binh'], playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'arranging') return { ok: false, error: 'Ván đấu đã kết thúc.' };
  const idx = findPlayerIndex(state, playerId);
  if (idx === -1) return { ok: false, error: 'Không tìm thấy người chơi.' };
  const player = state.players[idx];
  if (player.submitted) return { ok: false, error: 'Bạn đã báo binh xong.' };

  if (action.type === 'auto') {
    player.hand = autoArrangeBinh(player.hand);
    return { ok: true, sound: 'play' };
  }

  if (action.type === 'swap') {
    const { i, j } = action;
    if (i < 0 || i >= 13 || j < 0 || j >= 13 || i === j) return { ok: false, error: 'Vị trí đổi bài không hợp lệ.' };
    const tmp = player.hand[i];
    player.hand[i] = player.hand[j];
    player.hand[j] = tmp;
    return { ok: true, sound: 'select' };
  }

  if (action.type === 'submit') {
    if (Array.isArray(action.cardIds)) {
      if (action.cardIds.length !== 13 || new Set(action.cardIds).size !== 13) {
        return { ok: false, error: 'Bộ bài xếp phải gồm đủ 13 lá không trùng lặp.' };
      }
      const idMap = new Map(player.hand.map((c) => [c.id, c]));
      const reordered = action.cardIds.map((id) => idMap.get(id)).filter((card) => card !== undefined);
      if (reordered.length !== 13) {
        return { ok: false, error: 'Lá bài không hợp lệ.' };
      }
      player.hand = reordered;
    }
    player.submitted = true;
    player.chiEval = validateBinhArrangement(player.hand);
    player.statusText = player.special
      ? player.special.name
      : player.chiEval.isFoul
        ? 'Binh lủng!'
        : 'Đã xếp xong';
    state.log = `${player.name} đã báo binh.`;

    if (state.players.every((p) => p.submitted)) {
      finalizeBinh(state);
      return { ok: true, sound: 'win', finished: true };
    }
    return { ok: true, sound: 'play' };
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function finalizeBinh(state: GameStates['binh']) {
  state.phase = 'gameover';
  const n = state.players.length;
  const chiUnits = new Array<number>(n).fill(0);
  const comparisons: string[] = [];
  const pairs: BinhPair[] = [];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const A = state.players[i];
      const B = state.players[j];
      const settle = (units: number, summary: string, rows?: BinhPair['rows'], sweep?: number) => {
        chiUnits[i] += units;
        chiUnits[j] -= units;
        comparisons.push(summary);
        pairs.push({ first: A.id, second: B.id, units, rows, sweep });
      };
      if (!A.chiEval || !B.chiEval) throw new Error('Missing submitted arrangement');
      if (A.special && B.special) {
        const specDiff = A.special.bonus - B.special.bonus;
        settle(specDiff, `${A.name} (${A.special.name}) vs ${B.name} (${B.special.name}): ${specDiff >= 0 ? '+' : ''}${specDiff} chi`);
        continue;
      }
      if (A.special && !B.special) {
        settle(A.special.bonus, `${A.name} tới trắng (${A.special.name}) thắng ${B.name} ${A.special.bonus} chi`);
        continue;
      }
      if (B.special && !A.special) {
        settle(-B.special.bonus, `${B.name} tới trắng (${B.special.name}) thắng ${A.name} ${B.special.bonus} chi`);
        continue;
      }
      if (A.chiEval.isFoul && B.chiEval.isFoul) {
        settle(0, `${A.name} và ${B.name} cùng binh lủng, hòa 0 chi`);
        continue;
      }
      if (A.chiEval.isFoul && !B.chiEval.isFoul) {
        settle(-6, `${A.name} binh lủng, thua ${B.name} 6 chi`);
        continue;
      }
      if (B.chiEval.isFoul && !A.chiEval.isFoul) {
        settle(6, `${B.name} binh lủng, thua ${A.name} 6 chi`);
        continue;
      }

      const lines: string[] = [];
      const signed = (n: number) => n > 0 ? '+' + n : String(n);
      const compareChi = (name: string, ea: PokerEval, eb: PokerEval, bonusA = 1, bonusB = 1) => {
        const cmp = comparePokerEval(ea, eb);
        const units = cmp > 0 ? bonusA : cmp < 0 ? -bonusB : 0;
        lines.push(`${name} · ${ea.label} ${cmp > 0 ? '>' : cmp < 0 ? '<' : '='} ${eb.label} · ${signed(units)} chi`);
        return units;
      };
      const midBonus = (ev: PokerEval) => (ev.cat === 8 ? 10 : ev.cat === 7 ? 8 : ev.cat === 6 ? 2 : 1);
      const botBonus = (ev: PokerEval) => (ev.cat === 8 ? 5 : ev.cat === 7 ? 4 : 1);
      const rows: BinhPair['rows'] = [
        compareChi('Đầu', A.chiEval.top, B.chiEval.top, A.chiEval.top.cat === 3 ? 3 : 1, B.chiEval.top.cat === 3 ? 3 : 1),
        compareChi('Giữa', A.chiEval.mid, B.chiEval.mid, midBonus(A.chiEval.mid), midBonus(B.chiEval.mid)),
        compareChi('Cuối', A.chiEval.bot, B.chiEval.bot, botBonus(A.chiEval.bot), botBonus(B.chiEval.bot)),
      ];
      const sweep = rows.every(n => n > 0) ? 3 : rows.every(n => n < 0) ? -3 : 0;
      if (sweep) lines.push(`Sập cả 3 chi · ${signed(sweep)} chi`);
      const diff = rows.reduce((total, n) => total + n, sweep);
      settle(diff, [`${A.name} so với ${B.name} · ${signed(diff)} chi cho ${A.name}`, ...lines].join('\n'), rows, sweep);
    }
  }

  state.chiComparisons = comparisons;
  state.binhPairs = pairs;
  state.results = state.players.map((p, idx) => {
    const delta = chiUnits[idx] * state.betAmount;
    p.chips += delta;
    p.delta = delta;
    const label = p.special
      ? `${p.special.name} (${chiUnits[idx] >= 0 ? '+' : ''}${chiUnits[idx]} chi)`
      : p.chiEval?.isFoul
        ? `Binh lủng (${chiUnits[idx]} chi)`
        : `${chiUnits[idx] >= 0 ? '+' : ''}${chiUnits[idx]} chi`;
    p.statusText = label;
    return {
      playerId: p.id,
      name: p.name,
      rank: 0,
      units: chiUnits[idx],
      handLabel: label,
      delta,
    };
  }).sort((a, b) => b.delta - a.delta);

  state.results.forEach((r, i, all) => {
    r.rank = i > 0 && all[i - 1].delta === r.delta ? all[i - 1].rank : i + 1;
  });
  const leaders = state.results.filter(r => r.rank === 1);
  state.log = leaders.length === n ? 'Cả bàn hòa điểm.'
    : leaders.length > 1 ? `${leaders.map(r => r.name).join(', ')} đồng dẫn đầu · +${leaders[0].units} chi`
    : `${leaders[0].name} dẫn đầu · ${leaders[0].handLabel}`;
}
