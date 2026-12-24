import { GAME_RULES, initialHand } from '../rules.ts';
import { createDeck, formatCardText, shuffleDeck, sortCardsStandard, type Card } from '../cards.ts';
import { isCard, type ActionResult, type CatePlay, type GameOptions, type GameStates, type Player, type PlayerAction } from '../gameTypes.ts';
import { GAME_META } from './meta.ts';
import { cardCountsByRank, nextIndex } from './shared.ts';

type CateState = GameStates['cate'];

// Highest priority first. An exact tie goes to the first seat in opening order.
const specials = ['Tứ quý', '6 lá đồng chất', '6 lá dưới 6'] as const;

export function cateInstantWin(hand: Card[]) {
  if (hand.length !== 6) return;
  if ([...cardCountsByRank(hand).values()].includes(4)) return specials[0];
  if (hand.every(card => card.s === hand[0].s)) return specials[1];
  if (hand.every(card => card.r < 6)) return specials[2];
}

export function cateHigh(trick: CatePlay[]) {
  let high: { seat: number; card: Card } | undefined;
  for (const { seat, card, down } of trick) {
    if (down || !isCard(card)) continue;
    if (!high || (card.s === high.card.s && card.r > high.card.r)) high = { seat, card };
  }
  return high;
}

export function canPlayCate(trick: CatePlay[], card: Card) {
  const high = cateHigh(trick);
  return !high || (card.s === high.card.s && card.r > high.card.r);
}

function finishCate(state: CateState, winner: number, reason: string): ActionResult {
  state.phase = 'gameover';
  state.currentTurn = winner;
  state.log = `${state.players[winner].name} thắng · ${reason}`;
  state.results = state.players.map(p => {
    const won = p.seat === winner;
    p.delta = state.betAmount * (won ? state.players.length - 1 : -1);
    p.chips += p.delta;
    p.statusText = won ? reason : p.statusText || 'Thua';
    return { playerId: p.id, name: p.name, rank: won ? 1 : 2, delta: p.delta, handLabel: p.statusText };
  }).sort((a, b) => a.rank - b.rank);
  return { ok: true, sound: 'win', finished: true };
}

export function createCateState(players: Player[], options: GameOptions): CateState {
  const deck = shuffleDeck(createDeck());
  const first = Math.max(0, players.findIndex(p => p.id === options.cateOpenerId));
  const state: CateState = {
    gameId: 'cate',
    phase: GAME_RULES['cate'].opening,
    betAmount: options.betAmount ?? GAME_META.cate.defaultBet,
    players: players.map((p, seat) => ({
      id: p.id, name: p.name, chips: p.chips, isBot: p.isBot, seat,
      hand: sortCardsStandard(initialHand(deck, 'cate', seat)),
      tung: 0, delta: 0, statusText: '',
    })),
    currentTurn: first,
    cateTricks: [[]],
    log: `${players[first].name} mở vòng đầu.`,
    results: null,
  };
  const order = [...state.players.slice(first), ...state.players.slice(0, first)];
  const candidates = order.map(p => {
    const win = cateInstantWin(p.hand);
    const quad = win === 'Tứ quý' ? [...cardCountsByRank(p.hand)].find(([, count]) => count === 4)?.[0] : undefined;
    return { seat: p.seat, win, rank: quad ?? 0 };
  });
  for (const special of specials) {
    const winner = candidates.filter(p => p.win === special).sort((a, b) => b.rank - a.rank)[0];
    if (winner) {
      finishCate(state, winner.seat, `Thắng trắng · ${special}`);
      break;
    }
  }
  return state;
}

function closeCateTrick(state: CateState): ActionResult {
  const { cateTricks, players } = state;
  const round = cateTricks.length;
  const high = cateHigh(cateTricks.at(-1)!)!;
  const leader = players[high.seat];
  const label = round === 5 ? 'Chưng' : `Vòng ${round}`;
  const summary = `${label} · ${leader.name} thắng với ${formatCardText(high.card)}`;
  (state.settlements ??= []).push(summary);

  if (round <= 4) {
    leader.tung++;
    leader.statusText = `${leader.tung} tùng`;
    if (round === 4) {
      for (const p of players) {
        if (!p.tung) p.statusText = 'Chết tùng';
      }
      if (players.every(p => p === leader || !p.tung)) return finishCate(state, high.seat, 'Thắng cả 4 vòng');
    }
    cateTricks.push([]);
    state.currentTurn = high.seat;
    state.log = round === 4 ? `${leader.name} được chưng bài.` : summary;
    return { ok: true, sound: 'play' };
  }

  // No choices remain after chưng. Reveal each survivor's last card in lead order.
  const last: CatePlay[] = [];
  for (let i = 0; i < players.length; i++) {
    const p = players[(high.seat + i) % players.length];
    if (p.tung) last.push({ seat: p.seat, card: p.hand.pop()!, down: false });
  }
  cateTricks.push(last);
  const final = cateHigh(last)!;
  state.settlements.push(`Lá cuối · ${players[final.seat].name} thắng với ${formatCardText(final.card)}`);
  return finishCate(state, final.seat, `Tới bằng ${formatCardText(final.card)}`);
}

export function applyCateAction(state: CateState, playerId: string, action: PlayerAction): ActionResult {
  if (state.phase !== 'playing') return { ok: false, error: 'Ván đã kết thúc.' };
  const player = state.players[state.currentTurn];
  if (player.id !== playerId) return { ok: false, error: 'Chưa đến lượt của bạn.' };
  const down = action.type === 'discard';
  const id = down ? action.cardId : action.type === 'play' && action.cardIds.length === 1 ? action.cardIds[0] : null;
  const card = player.hand.find(c => c.id === id);
  if (!card) return { ok: false, error: 'Hãy chọn đúng một lá trên tay.' };
  const trick = state.cateTricks.at(-1)!;
  if (down && !trick.length) return { ok: false, error: 'Phải mở vòng bằng một lá ngửa.' };
  if (!down && !canPlayCate(trick, card)) return { ok: false, error: 'Hãy đánh lá lớn hơn cùng chất hoặc úp bài.' };

  player.hand = player.hand.filter(c => c !== card);
  trick.push({ seat: player.seat, card, down });
  const next = nextIndex(state.players.length, player.seat, i => state.cateTricks.length <= 4 || state.players[i].tung > 0);
  if (next === trick[0].seat) return closeCateTrick(state);
  state.currentTurn = next;
  state.log = down ? `${player.name} úp 1 lá.` : `${player.name} đánh ${formatCardText(card)}.`;
  return { ok: true, sound: 'play' };
}
