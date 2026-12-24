import { GAME_RULES, initialHand } from '../rules.ts';
import { createDeck, shuffleDeck, sortCardsTienLen, tlRankValue, formatCardText, RANK_LABEL, SUIT_COLOR, type Card } from '../cards.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, TableState, TienLenCombo, Viewer } from '../gameTypes.ts';
import { rankPlayHints } from './playHints.ts';
import { GAME_META } from './meta.ts';
import { cardCountsByRank, groupByRank, nextIndex, removeCardsByIds } from './shared.ts';

type SamState = GameStates['sam'];
export const SAM_UNITS = 20;
const PIG = 5;
const CONG = 15;

// Singles and sets use 3 … A, 2. Runs use A low or high, with no wrap from K to 2.
export function classifySam(cards: Card[]): TienLenCombo | null {
  const length = cards.length;
  if (!length || length > 10) return null;
  const first = cards[0];
  if (length <= 4 && cards.every(c => c.r === first.r)) {
    const type = (['single', 'pair', 'triple', 'four'] as const)[length - 1];
    const label = length === 1 ? formatCardText(first)
      : `${['', '', 'Đôi', 'Sám', 'Tứ quý'][length]} ${RANK_LABEL[first.r]}`;
    return { type, label, length, highVal: tlRankValue(first.r), cards: sortCardsTienLen(cards) };
  }
  if (length < 3) return null;
  const lowAce = cards.some(c => c.r === 2);
  const rank = (card: Card) => lowAce && card.r === 14 ? 1 : card.r;
  const sorted = [...cards].sort((a, b) => rank(a) - rank(b));
  if (sorted.some((c, i) => i > 0 && rank(c) !== rank(sorted[i - 1]) + 1)) return null;
  const last = sorted[length - 1];
  return { type: 'straight', length, cards: sorted, highVal: last.r,
    label: `Sảnh ${RANK_LABEL[sorted[0].r]}–${RANK_LABEL[last.r]}` };
}

export function canBeatSam(play: TienLenCombo | null, last: TienLenCombo | null) {
  if (!play) return false;
  if (!last) return true;
  if (play.type === 'four' && last.type === 'single' && last.cards[0].r === 2) return true;
  return play.type === last.type && play.length === last.length && play.highVal > last.highVal;
}

// Suits never break a tie, so one representative of each rank suffices for hints.
export function samPlays(hand: Card[], last: TienLenCombo | null) {
  const groups = groupByRank(hand);
  const plays: TienLenCombo[] = [];
  const add = (cards: Card[]) => {
    const play = classifySam(cards);
    if (play && canBeatSam(play, last)) plays.push(play);
  };
  for (const group of groups.values()) {
    for (let n = 1; n <= group.length; n++) add(group.slice(0, n));
  }
  if (!last || last.type === 'straight') {
    const unique = [...groups.values()].map(g => g[0]).sort((a, b) => a.r - b.r);
    if (groups.has(14) && groups.has(2)) unique.unshift(groups.get(14)![0]);
    for (let i = 0; i < unique.length; i++) {
      for (let n = 3; i + n <= unique.length; n++) {
        if (unique[i + n - 1].r !== unique[i + n - 2].r + 1) break;
        if (!last || n === last.length) add(unique.slice(i, i + n));
      }
    }
  }
  return plays.sort((a, b) => b.length - a.length || a.highVal - b.highVal);
}

const instantHands = ['Sảnh rồng', 'Tứ quý heo', '10 lá cùng màu', '3 sám', '5 đôi'] as const;

export function samInstantHand(hand: Card[]) {
  if (hand.length !== 10) return;
  const counts = cardCountsByRank(hand);
  if (classifySam(hand)?.type === 'straight') return instantHands[0];
  if (counts.get(2) === 4) return instantHands[1];
  if (hand.every(c => SUIT_COLOR[c.s] === SUIT_COLOR[hand[0].s])) return instantHands[2];
  if ([...counts.values()].filter(n => n >= 3).length >= 3) return instantHands[3];
  if ([...counts.values()].every(n => n % 2 === 0)) return instantHands[4];
}

export function createSamState(players: Player[], options: GameOptions): SamState {
  const deck = shuffleDeck(createDeck());
  const seats = players.map(({ id, name, chips, isBot }, seat) => ({
    id, name, chips, isBot, seat, hand: sortCardsTienLen(initialHand(deck, 'sam', seat)),
    passed: false, delta: 0, statusText: '',
  }));
  const opener = seats.find(p => p.id === options.samOpenerId) ??
    seats.reduce((a, b) => tlRankValue(a.hand[0].r) <= tlRankValue(b.hand[0].r) ? a : b);
  const state: SamState = {
    gameId: 'sam', phase: GAME_RULES['sam'].opening, players: seats, currentTurn: opener.seat, opener: opener.seat,
    betAmount: options.betAmount ?? GAME_META.sam.defaultBet, samInstantWin: options.samInstantWin ?? true,
    samCaller: null, lastCombo: null, lastPlayerIndex: null, trickHistory: [], playedCards: [], settlements: [],
    log: `${opener.name} có báo Sâm không?`, results: null,
  };
  if (state.samInstantWin) {
    const order = [...seats.slice(opener.seat), ...seats.slice(0, opener.seat)];
    const candidates = order.map(p => ({ seat: p.seat, special: samInstantHand(p.hand) }));
    for (const special of instantHands) {
      const winner = candidates.find(p => p.special === special);
      if (winner) {
        finishSam(state, winner.seat, 'instant', special);
        break;
      }
    }
  }
  return state;
}

export function suggestSam(state: TableState, player: Viewer) {
  return samHints(state, player)[0];
}

export function samHints(state: TableState, player: Viewer) {
  const plays = samPlays(player.hand, state.lastCombo ?? null);
  const next = state.players[(player.seat + 1) % state.players.length];
  const guard = next.hand.length === 1 && !next.passed;
  // Avoid keeping only twos. When defending against one card, lead a set or the highest single.
  const safe = plays.filter(play => play.length === player.hand.length ||
    player.hand.some(c => c.r !== 2 && !play.cards.includes(c)));
  const choices = safe.length ? safe : plays;
  return rankPlayHints(player.hand, choices, state.lastCombo ? samPlays(player.hand, null) : plays, guard);
}

function transfer(state: SamState, from: number, to: number, units: number, reason: string) {
  const payer = state.players[from];
  const receiver = state.players[to];
  const amount = state.betAmount * units;
  payer.chips -= amount;
  payer.delta -= amount;
  receiver.chips += amount;
  receiver.delta += amount;
  state.settlements.push(`${reason} · ${payer.name} → ${receiver.name} · ${amount} chip`);
}

type SamFinish = 'normal' | 'instant' | 'success' | 'caught' | 'lastPig';

function finishSam(state: SamState, seat: number, kind: SamFinish, special = ''): ActionResult {
  const { players, samCaller } = state;
  state.phase = 'gameover';
  state.currentTurn = seat;
  const lead = players[seat];
  const others = players.filter(p => p.seat !== seat);
  const labels = players.map(p => `Còn ${p.hand.length} lá`);

  if (kind === 'caught') {
    labels[seat] = 'Bắt Sâm';
    labels[samCaller!] = 'Đền Sâm';
    transfer(state, samCaller!, seat, SAM_UNITS * others.length, 'Đền Sâm');
  } else if (kind === 'instant' || kind === 'success') {
    labels[seat] = kind === 'instant' ? `Tới trắng · ${special}` : 'Báo Sâm thành công';
    for (const p of others) transfer(state, p.seat, seat, SAM_UNITS, labels[seat]);
  } else if (kind === 'lastPig') {
    labels[seat] = 'Thúi heo cuối';
    for (const p of others) {
      labels[p.seat] = 'Ăn heo cuối';
      transfer(state, seat, p.seat, PIG * state.lastCombo!.length, 'Thúi heo cuối');
    }
  } else {
    labels[seat] = 'Về nhất';
    const liable = state.samLiable;
    for (const p of others) {
      const pigs = p.hand.filter(c => c.r === 2).length;
      const cong = p.hand.length === 10;
      const units = (cong ? CONG : p.hand.length) + pigs * PIG;
      const detail = (cong ? 'Cóng' : `${p.hand.length} lá`) + (pigs ? ` + ${pigs} heo` : '');
      labels[p.seat] = liable === undefined ? detail : p.seat === liable ? 'Đền không chặn' : 'Miễn đền';
      transfer(state, liable ?? p.seat, seat, units, liable === undefined ? detail : `Đền phần ${p.name} · ${detail}`);
    }
  }
  state.log = `${lead.name} · ${labels[seat]}`;
  state.results = players.map(p => {
    p.statusText = labels[p.seat];
    const won = kind === 'lastPig' ? p.seat !== seat : p.seat === seat;
    return { playerId: p.id, name: p.name, rank: won ? 1 : 2, handLabel: p.statusText, delta: p.delta };
  }).sort((a, b) => a.rank - b.rank);
  return { ok: true, sound: 'win', finished: true };
}

function advanceSam(state: SamState, oldCombo: TienLenCombo | null, previousHand: Card[]): ActionResult {
  const { players, currentTurn, lastPlayerIndex } = state;
  const next = nextIndex(players.length, currentTurn, i => !players[i].passed);
  const player = players[currentTurn];
  const passed = player.passed;
  const following = players[next];
  // Check the immediately preceding decision only. Never project this private inference online.
  state.samLiable = undefined;
  if (state.samCaller === null && next === (currentTurn + 1) % players.length && following.hand.length === 1) {
    const lastRank = tlRankValue(following.hand[0].r);
    const couldStop = samPlays(previousHand, oldCombo).some(play =>
      play.type !== 'single' || play.highVal >= lastRank || (passed && next === lastPlayerIndex));
    if (couldStop) state.samLiable = currentTurn;
  }
  state.currentTurn = next;
  if (next === lastPlayerIndex) {
    if (state.samCaller === next && !following.hand.length) return finishSam(state, next, 'success');
    state.lastCombo = null;
    state.lastPlayerIndex = null;
    state.trickHistory = [];
    for (const p of players) {
      p.passed = false;
      p.statusText = p.hand.length === 1 ? 'Còn 1 lá' : '';
    }
    state.log = `${following.name} mở lượt mới.`;
  }
  return { ok: true, sound: passed ? 'pass' : 'play' };
}

export function applySamAction(state: SamState, playerId: string, action: PlayerAction): ActionResult {
  if (state.phase === 'gameover') return { ok: false, error: 'Ván đã kết thúc.' };
  const { players, currentTurn: seat, lastCombo, lastPlayerIndex } = state;
  const player = players[seat];
  if (player.id !== playerId) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  if (state.phase === 'declaring') {
    if (action.type === 'declare_sam') {
      state.samCaller = seat;
      state.phase = 'playing';
      state.log = `${player.name} báo Sâm và được đi trước.`;
    } else if (action.type === 'skip_sam') {
      state.currentTurn = (seat + 1) % players.length;
      if (state.currentTurn === state.opener) state.phase = 'playing';
      const name = players[state.currentTurn].name;
      state.log = state.phase === 'playing' ? `${name} đánh trước.` : `${name} có báo Sâm không?`;
    } else return { ok: false, error: 'Hãy chọn báo Sâm hoặc bỏ qua.' };
    return { ok: true, sound: 'play' };
  }
  if (action.type === 'pass') {
    if (!lastCombo) return { ok: false, error: 'Người mở lượt phải đánh bài.' };
    player.passed = true;
    player.statusText = 'Bỏ lượt';
    state.log = `${player.name} bỏ lượt.`;
    return advanceSam(state, lastCombo, player.hand);
  }
  if (action.type !== 'play' || !action.cardIds.length) return { ok: false, error: 'Hãy chọn bài để đánh.' };
  const previousHand = player.hand;
  const { removed, remaining } = removeCardsByIds(previousHand, action.cardIds);
  if (removed.length !== action.cardIds.length) return { ok: false, error: 'Lá bài trùng hoặc không có trên tay.' };
  const combo = classifySam(removed);
  if (!combo || !canBeatSam(combo, lastCombo)) return { ok: false, error: 'Bộ bài không hợp lệ hoặc chưa đủ lớn.' };
  player.hand = remaining;
  state.playedCards.push(...removed);
  state.lastCombo = combo;
  state.trickHistory = [...(state.trickHistory ?? []).slice(-1), { playerId: player.id, playerName: player.name, combo }];
  state.lastPlayerIndex = seat;
  player.statusText = remaining.length === 1 ? 'Còn 1 lá' : '';
  state.log = `${player.name} đánh ${combo.label}.`;
  if (state.samCaller !== null && state.samCaller !== seat) return finishSam(state, seat, 'caught');
  if (combo.type === 'four' && lastCombo?.type === 'single' && lastPlayerIndex !== null) {
    transfer(state, lastPlayerIndex, seat, PIG, 'Tứ quý chặt heo');
    state.log = `${player.name} chặt heo của ${players[lastPlayerIndex].name}.`;
  }
  if (!remaining.length) {
    if (removed.every(c => c.r === 2)) return finishSam(state, seat, 'lastPig');
    if (state.samCaller === null) return finishSam(state, seat, 'normal');
    state.log = `${player.name} đánh bộ cuối. Các nhà còn quyền bắt Sâm.`;
  }
  return advanceSam(state, lastCombo, previousHand);
}
