/**
 * Mậu Binh (Xập Xám) game engine.
 */

import { GAME_RULES, initialHand } from '../rules.ts';
import type { ActionResult, BinhPair, BinhSpecial, GameOptions, GameStates, Player, PlayerAction } from '../gameTypes.ts';
import type { Card } from '../cards.ts';
import {
  createDeck,
  shuffleDeck,
  sortCardsStandard,
} from '../cards.ts';
import type { PokerEval } from './shared.ts';
import { GAME_META } from './meta.ts';
import {
  findPlayerIndex,
  cardCountsByRank,
  evaluatePokerHand,
  comparePokerEval,
} from './shared.ts';

export const BINH_ROWS = [
  { key: 'top', name: 'Chi 3', label: 'Chi 3 (3 lá)', start: 0, end: 3 },
  { key: 'mid', name: 'Chi 2', label: 'Chi 2 (5 lá)', start: 3, end: 8 },
  { key: 'bot', name: 'Chi 1', label: 'Chi 1 (5 lá)', start: 8, end: 13 },
] as const;

type BinhRow = typeof BINH_ROWS[number]['key'];

// Categories from evaluatePokerHand. Each value replaces the ordinary one unit.
const rewards: Record<BinhRow, Partial<Record<number, number>>> = {
  top: { 3: 6 },
  mid: { 6: 4, 7: 16, 8: 20 },
  bot: { 7: 8, 8: 10 },
};

export function binhWinUnits(row: BinhRow, hand: PokerEval) {
  return rewards[row][hand.cat] ?? 1;
}

export function validateBinhArrangement(cards: Card[]) {
  const top = evaluatePokerHand(cards.slice(0, 3));
  const mid = evaluatePokerHand(cards.slice(3, 8));
  const bot = evaluatePokerHand(cards.slice(8, 13));
  const isFoul = bot.score < mid.score || mid.score < top.score;
  return { top, mid, bot, isFoul };
}

// Only the three-chi bonuses use a three-card run or flush in chi 3.
function threeChiSpecial(top: Card[], mid: PokerEval, bot: PokerEval) {
  if ([mid, bot].every(row => row.cat === 5 || row.cat === 8) && top.every(c => c.s === top[0].s)) {
    return { name: '3 thùng', bonus: 3, topLabel: 'Thùng' };
  }
  if ([mid, bot].every(row => row.cat === 4 || row.cat === 8)) {
    const [low, middle, high] = top.map(c => c.r).sort((a, b) => a - b);
    if ((low + 1 === middle && middle + 1 === high) || (low === 2 && middle === 3 && high === 14)) {
      return { name: '3 sảnh', bonus: 3, topLabel: 'Sảnh' };
    }
  }
  return null;
}

export function checkBinhSpecial(cards: Card[], rows?: ReturnType<typeof validateBinhArrangement>): BinhSpecial | null {
  if (cards.length !== 13) return null;
  const counts = cardCountsByRank(cards);
  const suits = cards.map((c) => c.s);
  const allSameSuit = suits.every((s) => s === suits[0]);
  const allRed = suits.every((s) => s === 'H' || s === 'D');
  const allBlack = suits.every((s) => s === 'S' || s === 'C');
  if (counts.size === 13 && allSameSuit) return { name: 'Sảnh rồng cuốn', bonus: 24 };
  if (counts.size === 13) return { name: 'Sảnh rồng', bonus: 12 };
  if (allRed || allBlack) return { name: 'Đồng màu 13 lá', bonus: 6 };
  const vals = Array.from(counts.values());
  const pairs = vals.reduce((total, n) => total + Math.floor(n / 2), 0);
  if (vals.includes(3) && vals.filter(n => n === 2).length === 5) return { name: '5 đôi 1 sám', bonus: 6 };
  if (pairs === 6) return { name: '6 đôi (Lục phé bôn)', bonus: 4 };
  const { mid, bot } = rows ?? validateBinhArrangement(cards);
  return threeChiSpecial(cards.slice(0, 3), mid, bot);
}

// Suits and spare kickers don't make a different suggestion. Keep both ranks
// of two pair and full houses, and the high card of straights and flushes.
function rowSignature(ev: PokerEval) {
  // Keep just the best distribution of loose cards for the same made hands.
  if (ev.cat === 0) return 0;
  return (ev.cat * 15 + ev.kickers[0]) * 15 + (ev.cat === 2 || ev.cat === 6 ? ev.kickers[1] : 0);
}

// Evaluate each of the 286 triples and 1,287 five-card hands once. A bit
// identifies a card in the sorted deal, so the same split is stable after swaps.
export function binhArrangements(hand: Card[]) {
  if (hand.length !== 13) return [];
  const cards = sortCardsStandard(hand);
  const all = (1 << cards.length) - 1;
  const triples: number[] = [];
  const hands: PokerEval[] = [];
  const take = (mask: number) => cards.filter((_, i) => mask & (1 << i));
  for (let mask = 1; mask <= all; mask++) {
    const group = take(mask);
    if (group.length !== 3 && group.length !== 5) continue;
    if (group.length === 3) triples.push(mask);
    hands[mask] = evaluatePokerHand(group);
  }

  type Choice = { top: number; mid: number; bot: number };
  // Compare categories in chi 1 → 2 → 3 order, then the ranks making each
  // hand. Both pairs define two pair. A full house is led by its triple.
  const mainRank = hands.map(ev => ev.cat === 0 ? 0
    : ev.kickers[0] * 15 + (ev.cat === 2 ? ev.kickers[1] : 0));
  function compareChoices(a: Choice, b: Choice) {
    const topA = hands[a.top], topB = hands[b.top];
    return hands[b.bot].cat - hands[a.bot].cat
      || hands[b.mid].cat - hands[a.mid].cat
      || topB.cat - topA.cat
      || mainRank[b.bot] - mainRank[a.bot]
      || mainRank[b.mid] - mainRank[a.mid]
      // A high-card chi 3 gets the largest spare cards before any kickers.
      || (topA.cat === 0 ? topB.score - topA.score : mainRank[b.top] - mainRank[a.top])
      || hands[b.bot].score - hands[a.bot].score
      || hands[b.mid].score - hands[a.mid].score
      || topB.score - topA.score;
  }

  const choices = new Map<number, Choice>();
  let special: Choice | undefined;
  const signatures = hands.map(rowSignature);
  const base = 9 * 15 * 15; // Nine categories, up to two ranks per row.
  for (const top of triples) {
    const rest = all ^ top;
    // The stronger half must go in chi 1. Inspect each unordered pair once.
    for (let half = (rest - 1) & rest; half > (rest ^ half); half = (half - 1) & rest) {
      const other = rest ^ half;
      if (!hands[half] || !hands[other]) continue;
      const mid = hands[half].score <= hands[other].score ? half : other;
      const bot = rest ^ mid;
      if (hands[top].score > hands[mid].score) continue;
      const key = (signatures[top] * base + signatures[mid]) * base + signatures[bot];
      const candidate = { top, mid, bot };
      if (hands[mid].cat >= 4 && threeChiSpecial(take(top), hands[mid], hands[bot]) &&
          (!special || compareChoices(candidate, special) < 0)) {
        special = candidate;
      }
      const previous = choices.get(key);
      if (!previous || compareChoices(candidate, previous) < 0) choices.set(key, candidate);
    }
  }
  const shortlist: Choice[] = special ? [special] : [];
  for (const candidate of [...choices.values()].sort(compareChoices)) {
    // Don't propose weakening a row without improving at least one other row.
    if (shortlist.some(better => BINH_ROWS.every(({ key }) =>
      hands[better[key]].score >= hands[candidate[key]].score))) continue;
    shortlist.push(candidate);
    if (shortlist.length === 8) break;
  }
  return shortlist.map(({ top, mid, bot }) => [...take(top), ...take(mid), ...take(bot)]);
}

export function autoArrangeBinh(hand: Card[]) {
  return binhArrangements(hand)[0] ?? hand.slice();
}

// A seat belongs to a single deal. Keep its shortlist out of saved games
// and public snapshots. Recomputing after a restore yields the same order.
const arrangementCache = new WeakMap<GameStates['binh']['players'][number], Card[][]>();

export function createBinhState(players: Player[], options: GameOptions): GameStates['binh'] {
  const deck = shuffleDeck(createDeck());
  const betAmount = options.betAmount || GAME_META.binh.defaultBet;
  const pStates: GameStates['binh']['players'] = players.map((p, idx) => {
    const hand = sortCardsStandard(initialHand(deck, 'binh', idx));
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
    phase: GAME_RULES['binh'].opening,
    betAmount,
    players: pStates,
    currentTurn: 0,
    log: 'Xếp 13 lá sao cho chi 1 ≥ chi 2 ≥ chi 3.',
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
    const options = arrangementCache.get(player) ?? binhArrangements(player.hand);
    if (!options.length) return { ok: false, error: 'Không có cách xếp hợp lệ.' };
    arrangementCache.set(player, options);
    let index = (player.binhHint?.position ?? 0) % options.length;
    if (!player.binhHint && options.length > 1) {
      const current = validateBinhArrangement(player.hand);
      const best = validateBinhArrangement(options[0]);
      if (!current.isFoul && BINH_ROWS.every(({ key }) => current[key].score === best[key].score)) index = 1;
    }
    player.hand = options[index].slice();
    player.special = checkBinhSpecial(player.hand);
    player.binhHint = { position: index + 1, total: options.length };
    return { ok: true, sound: 'play' };
  }

  if (action.type === 'swap') {
    const { i, j } = action;
    if (i < 0 || i >= 13 || j < 0 || j >= 13 || i === j) return { ok: false, error: 'Vị trí đổi bài không hợp lệ.' };
    player.binhHint = undefined;
    const tmp = player.hand[i];
    player.hand[i] = player.hand[j];
    player.hand[j] = tmp;
    player.special = checkBinhSpecial(player.hand);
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
    player.binhHint = undefined;
    player.submitted = true;
    player.chiEval = validateBinhArrangement(player.hand);
    player.special = checkBinhSpecial(player.hand, player.chiEval);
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
      // A foul forfeits every row. Use the same bonuses and sweep as a normal win.
      const foul = A.chiEval.isFoul ? A : B.chiEval.isFoul ? B : null;
      const lines: string[] = [];
      if (foul) lines.push(`${foul.name} binh lủng, thua cả 3 chi`);
      const signed = (n: number) => n > 0 ? '+' + n : String(n);
      const compareChi = ({ name, key }: typeof BINH_ROWS[number]) => {
        const ea = A.chiEval![key];
        const eb = B.chiEval![key];
        const cmp = foul === A ? -1 : foul === B ? 1 : comparePokerEval(ea, eb);
        const units = cmp > 0 ? binhWinUnits(key, ea) : cmp < 0 ? -binhWinUnits(key, eb) : 0;
        const detail = foul ? (cmp > 0 ? ea.label : eb.label)
          : `${ea.label} ${cmp > 0 ? '>' : cmp < 0 ? '<' : '='} ${eb.label}`;
        lines.push(`${name} · ${detail} · ${signed(units)} chi`);
        return units;
      };
      const rows: BinhPair['rows'] = [compareChi(BINH_ROWS[0]), compareChi(BINH_ROWS[1]), compareChi(BINH_ROWS[2])];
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
