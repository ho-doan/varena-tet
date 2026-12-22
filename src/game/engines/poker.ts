import { createDeck, formatCardText, shuffleDeck, type Card } from '../cards.ts';
import type { ActionResult, GameOptions, GameStates, Player, PlayerAction, Seat, TableState } from '../gameTypes.ts';
import { evaluatePokerHand, nextIndex } from './shared.ts';
import { GAME_META } from './meta.ts';

type Hand = GameStates['poker'];
type PlayerSeat = Hand['players'][number];

export const POKER_STREETS = ['Pre-flop', 'Flop', 'Turn', 'River'];

export function showPokerHand(game: TableState, p: Seat) {
  return game.phase === 'gameover' && !p.folded && game.players.some(q => !q.folded && q.id !== p.id);
}

export function bestHoldem(cards: Card[]) {
  let best: (ReturnType<typeof evaluatePokerHand> & { cards: Card[] }) | undefined;
  // Remove cards in index order, visiting each possible five exactly once.
  function visit(pool: Card[], start: number) {
    if (pool.length <= 5) {
      const ev = evaluatePokerHand(pool);
      if (!best || ev.score > best.score) best = { ...ev, cards: pool };
      return;
    }
    for (let i = start; i <= 5; i++) {
      visit(pool.filter((_, k) => k !== i), i);
    }
  }
  visit(cards, 0);
  return best!;
}

export function nextPokerDealer(previous: TableState | null, players: Player[]) {
  if (previous?.gameId !== 'poker' || previous.dealerIndex == null) return 0;
  const dealer = previous.players[previous.dealerIndex];
  const current = players.findIndex(p => p.id === dealer.id);
  if (current >= 0) return (current + 1) % players.length;
  for (let i = 1; i < previous.players.length; i++) {
    const next = previous.players[(previous.dealerIndex + i) % previous.players.length];
    const index = players.findIndex(p => p.id === next.id);
    if (index >= 0) return index;
  }
  return 0;
}

function pay(game: Hand, p: PlayerSeat, amount: number) {
  const paid = Math.min(amount, p.chips);
  p.chips -= paid;
  p.bet += paid;
  p.roundBet += paid;
  p.delta -= paid;
  game.pot += paid;
  p.allIn = p.chips === 0;
}

export function createPokerState(players: Player[], options: GameOptions): Hand {
  const deck = shuffleDeck(createDeck());
  const betAmount = Math.floor(options.betAmount || GAME_META.poker.defaultBet);
  const n = players.length;
  const dealerIndex = (options.dealerIndex ?? 0) % n;
  const small = n === 2 ? dealerIndex : (dealerIndex + 1) % n;
  const big = (small + 1) % n;
  const game: Hand = {
    gameId: 'poker', phase: 'betting', dealerIndex, betAmount, pot: 0, street: 0,
    board: [], deck, minRaise: betAmount, currentBet: betAmount,
    currentTurn: (big + 1) % n, results: null, log: '',
    players: players.map(({ id, name, isBot, chips }, seat) => ({
      id, name, isBot, chips, seat, hand: [deck.pop()!, deck.pop()!], delta: 0,
      folded: false, acted: false, allIn: chips === 0, bet: 0, roundBet: 0, statusText: '',
    })),
  };
  const sb = game.players[small], bb = game.players[big];
  pay(game, sb, Math.floor(betAmount / 2));
  pay(game, bb, betAmount);
  sb.statusText = `SB · ${sb.bet}`;
  bb.statusText = `BB · ${bb.bet}`;
  game.log = `${sb.name} đặt SB ${sb.bet} · ${bb.name} đặt BB ${bb.bet}`;
  advance(game, big);
  return game;
}

export function pokerOptions(game: TableState, p: Seat) {
  const call = Math.max(0, (game.currentBet ?? 0) - (p.roundBet ?? 0));
  const minRaise = game.minRaise ?? game.betAmount;
  // Several short all-ins can cumulatively reopen the action for an earlier caller.
  const reopen = !p.acted || !p.roundBet || call >= minRaise;
  const opponent = game.players.some(q => q.id !== p.id && !q.folded && !q.allIn);
  const maxRaise = reopen && opponent ? Math.max(0, p.chips - call) : 0;
  return { call, minRaise, maxRaise, canAllIn: p.chips > 0 && (maxRaise > 0 || p.chips <= call) };
}

export function applyPokerAction(game: Hand, id: string, action: PlayerAction): ActionResult {
  const p = game.players[game.currentTurn];
  if (game.phase !== 'betting' || p.id !== id || p.folded || p.allIn) return { ok: false, error: 'Không phải lượt của bạn.' };
  const { call, minRaise, maxRaise, canAllIn } = pokerOptions(game, p);
  if (action.type === 'fold') {
    p.folded = true;
    p.statusText = 'Úp bỏ';
  } else if (action.type === 'call' || action.type === 'raise' || action.type === 'allin') {
    if (action.type === 'allin' && !canAllIn) return { ok: false, error: 'Bạn chỉ có thể theo hoặc bỏ bài.' };
    const extra = action.type === 'raise' ? action.amount : 0;
    if (action.type === 'raise' && (!Number.isSafeInteger(extra) || extra < minRaise || extra > maxRaise)) {
      return { ok: false, error: 'Mức tố không hợp lệ. Dùng Tất tay nếu không đủ mức tố tối thiểu.' };
    }
    pay(game, p, action.type === 'allin' ? p.chips : call + extra);
    const increase = p.roundBet - game.currentBet;
    if (increase > 0) {
      game.currentBet = p.roundBet;
      game.minRaise = Math.max(minRaise, increase);
    }
    p.statusText = p.allIn ? `Tất tay ${p.roundBet}` : increase > 0 ? `Tố lên ${p.roundBet}` : call ? `Theo ${call}` : 'Xem';
  } else return { ok: false, error: 'Hành động không hợp lệ.' };
  p.acted = true;
  game.log = `${p.name} · ${p.statusText}`;
  advance(game, p.seat);
  return game.phase !== 'betting' ? { ok: true, sound: 'win', finished: true }
    : { ok: true, sound: p.folded ? 'pass' : 'chip' };
}

function reveal(game: Hand) {
  game.deck.pop(); // Burn a card before each street.
  game.street++;
  game.board.push(...game.deck.splice(game.street === 1 ? -3 : -1));
}

function advance(game: Hand, from: number) {
  const remaining = game.players.filter(p => !p.folded);
  if (remaining.length === 1) return settle(game, remaining);
  const active = remaining.filter(p => !p.allIn);
  const owesCall = active.length === 1 && remaining.some(p => p.roundBet > active[0].roundBet);
  if (active.length < 2 && !owesCall) {
    while (game.street < 3) reveal(game);
    return settle(game, remaining);
  }
  const needsAction = (p: PlayerSeat) => !p.folded && !p.allIn && (!p.acted || p.roundBet < game.currentBet);
  if (active.some(needsAction)) {
    game.currentTurn = nextIndex(game.players.length, from, i => needsAction(game.players[i]));
    return;
  }
  if (game.street === 3) return settle(game, remaining);
  reveal(game);
  game.currentBet = 0;
  game.minRaise = game.betAmount;
  for (const p of game.players) {
    p.roundBet = 0;
    p.acted = false;
    if (!p.folded && !p.allIn) p.statusText = '';
  }
  game.currentTurn = nextIndex(game.players.length, game.dealerIndex, i => needsAction(game.players[i]));
  game.log = `${POKER_STREETS[game.street]} · ${game.players[game.currentTurn].name} đi trước`;
}

function settle(game: Hand, remaining: PlayerSeat[]) {
  game.phase = 'gameover';
  const lines: string[] = [];
  const [largest, second] = game.players.slice().sort((a, b) => b.bet - a.bet);
  const refund = largest.bet - second.bet;
  if (refund) {
    largest.chips += refund;
    largest.delta += refund;
    largest.bet -= refund;
    largest.roundBet -= refund;
    game.pot -= refund;
  }
  const values = new Map(remaining.map(p => [p, bestHoldem([...p.hand, ...game.board])]));
  const score = (p: PlayerSeat) => values.get(p)!.score;
  const sorted = remaining.slice().sort((a, b) => score(b) - score(a));
  // Folded chips fund the pots but only live all-in amounts create a new side pot.
  const cuts = [...new Set(remaining.map(p => p.bet))].sort((a, b) => a - b);
  let previous = 0;
  const distance = (p: PlayerSeat) => (p.seat - game.dealerIndex - 1 + game.players.length) % game.players.length;
  for (const cap of cuts) {
    const top = cap === cuts.at(-1);
    const amount = game.players.reduce((sum, p) => sum + Math.max(0, (top ? p.bet : Math.min(cap, p.bet)) - previous), 0);
    previous = cap;
    if (!amount) continue;
    const eligible = sorted.filter(p => p.bet >= cap);
    const winners = eligible.filter(p => score(p) === score(eligible[0])).sort((a, b) => distance(a) - distance(b));
    const share = Math.floor(amount / winners.length);
    winners.forEach((p, i) => {
      const prize = share + Number(i < amount % winners.length);
      p.delta += prize;
      p.chips += prize;
    });
    const label = lines.length ? `Pot phụ ${lines.length}` : 'Pot chính';
    lines.push(`${label} · ${amount} chip → ${winners.map(p => p.name).join(', ')}`);
  }
  game.settlements = lines;
  game.results = game.players.map(p => {
    const value = values.get(p);
    return {
      playerId: p.id, name: p.name, delta: p.delta,
      rank: p.folded ? 99 : sorted.findIndex(q => score(q) === score(p)) + 1,
      handLabel: !value ? 'Đã úp bỏ' : remaining.length === 1 ? 'Các nhà khác đã bỏ'
        : `${value.label} · ${value.cards.map(formatCardText).join(' ')}`,
    };
  }).sort((a, b) => a.rank - b.rank);
  game.log = lines[0];
}
