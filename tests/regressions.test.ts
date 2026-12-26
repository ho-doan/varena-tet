import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeck } from '../src/game/cards.ts';
import { bestHoldem, nextPokerDealer, pokerOptions } from '../src/game/engines/poker.ts';
import { chooseBotAction } from '../src/game/bots.ts';
import { tablePrompt } from '../src/game/table/selectors.ts';
import { historyWinner, roundAwards } from '../src/game/showdown.ts';
import { GAME_RULES, phaseRule } from '../src/game/rules.ts';
import { roundView } from '../src/game/lifecycle.ts';
import { getOpponentDisplayCards } from '../src/game/table/seats.ts';
import { expireTurn, playTurn, queueCards, startTurn } from '../src/game/turns.ts';
import {
  GAME_LIST, ROUND_LIFECYCLES, applyAction, canCoverPhomEaten, createGameState, findBestPhomPartition,
  sanitizeStateForPlayer, validateBinhArrangement,
} from '../src/game/engines.ts';

const players = (n: number) => Array.from({ length: n }, (_, seat) => ({
  id: String(seat), name: 'Player ' + seat, isBot: false, chips: 2000,
}));
const deck = createDeck();
const hand = (ids: string) => ids.split(' ').map(id => {
  const card = deck.find(c => c.id === id);
  assert.ok(card, id);
  return card;
});

test('Tiến Lên shows the finishing kings before rechecking the next private selection', () => {
  for (const valid of [true, false]) {
    const g = createGameState('tienlen', players(3), { tienLenRules: { allowInstantWin: false } });
    assert.ok(g.gameId === 'tienlen');
    g.currentTurn = 0;
    g.mustIncludeCardId = null;
    g.players[0].hand = hand('13D 13H');
    g.players[1].hand = hand(valid ? '14S 14C' : '12S 12C');
    g.players[2].hand = hand('3C 4S 5S');
    queueCards(g, '1', g.players[1].hand.map(c => c.id));
    assert.ok(playTurn(g, '0', { type: 'play', cardIds: ['13D', '13H'] }, 500).ok);
    assert.equal(g.queuedPlayAt, 1700);
    assert.ok(!('queuedPlayAt' in sanitizeStateForPlayer(g, '2')));
    assert.deepEqual(expireTurn(g, undefined, 1699), []);
    assert.deepEqual(g.finishOrder, ['0']);
    assert.equal(g.lastCombo?.cards[0].r, 13);
    assert.deepEqual(expireTurn(g, undefined, 1700), []);
    assert.equal(g.queuedPlayAt, undefined);
    assert.equal(g.players[1].queuedCardIds, undefined);
    assert.equal(g.lastCombo?.cards[0].r, valid ? 14 : 13);
    assert.equal(g.phase, valid ? 'gameover' : 'playing');
    if (valid) assert.deepEqual(g.finishOrder, ['0', '1', '2']);
    else {
      assert.equal(g.currentTurn, 1);
      assert.equal(g.turnEndsAt, 16700);
    }
  }
});

test('Xì Dách records equal 18s as a draw in the results and history', () => {
  const g = createGameState('xidach', players(2));
  g.players[0].hand = hand('10H 8S');
  g.players[1].hand = hand('11S 8C');
  for (const id of ['0', '1']) assert.ok(playTurn(g, id, { type: 'stand' }).ok);
  assert.deepEqual(g.results?.map(r => [r.rank, r.delta]), [[1, 0], [1, 0]]);
  assert.equal(historyWinner(g), 'Hòa');
});

test('Every game registers a deal, permitted actions and the same public hand online and locally', () => {
  const counts = { tienlen: 13, sam: 10, phom: 9, tala: 9, cate: 6, binh: 13, lieng: 3, cao: 3, to: 2, poker: 2, xidach: 2 };
  assert.deepEqual(Object.keys(ROUND_LIFECYCLES).sort(), Object.keys(counts).sort());
  for (const { id, maxPlayers } of GAME_LIST) {
    const rules = ROUND_LIFECYCLES[id].rules;
    assert.equal(rules, GAME_RULES[id]);
    assert.ok(rules.phases[rules.opening]?.actions.length);
    const g = createGameState(id, players(maxPlayers), { phomFish: true });
    const observer = sanitizeStateForPlayer(g, 'spectator');
    assert.equal(!!observer.fishCard, id === 'phom');
    for (const p of g.players) {
      const count = p.seat === 0 && (id === 'phom' || id === 'tala') ? 10 : counts[id];
      assert.equal(p.hand.length, count, id);
      assert.deepEqual(observer.players[p.seat].hand, getOpponentDisplayCards(p, g, true));
      assert.deepEqual(sanitizeStateForPlayer(g, p.id).players[p.seat].hand, p.hand);
    }
    if (g.phase === 'gameover') {
      assert.ok(g.settledAt && !g.dealEndsAt);
      continue;
    }
    assert.equal(g.phase, rules.opening);
    assert.equal(roundView(observer, g.dealEndsAt! - 1).stage, 'dealing');
    assert.equal(roundView(observer, g.dealEndsAt!).stage, 'playing');
    assert.equal(phaseRule(g)?.seconds, id === 'binh' ? 45 : 15);
    const before = structuredClone(g);
    const invalid = id === 'xidach' ? { type: 'pass' } as const : { type: 'hit' } as const;
    assert.equal(applyAction(g, g.players[g.currentTurn].id, invalid).ok, false);
    assert.deepEqual(g, before);
  }
});

test('One clock covers closing decisions, showdown, payout, reconnect and a fresh deal', () => {
  assert.equal(roundView(null, 0).stage, 'waiting');
  const g = createGameState('tienlen', players(2), { tienLenRules: { allowInstantWin: false } });
  g.currentTurn = 0;
  g.mustIncludeCardId = null;
  g.players[0].hand = hand('2H');
  g.players[1].hand = hand('5S');
  assert.ok(playTurn(g, '1', { type: 'watch_four_pairs', enabled: true }, 500).ok);
  assert.ok(playTurn(g, '0', { type: 'play', cardIds: ['2H'] }, 1000).ok);
  assert.equal(roundView(g, 2000).stage, 'resolving');
  assert.equal(phaseRule(g)?.seconds, 5);
  assert.equal(g.settledAt, undefined);
  expireTurn(g, undefined, 6000);
  assert.equal(g.settledAt, 6000);
  assert.deepEqual(roundView(g, 7000), { stage: 'showdown', preview: 'lastPlay', until: 7800 });
  const rejoined = sanitizeStateForPlayer(g, '1');
  assert.equal(roundView(rejoined, 7800).stage, 'settlement');
  assert.equal(roundView(rejoined, 9600).stage, 'gameover');
  const results = structuredClone(g.results);
  assert.equal(playTurn(g, '1', { type: 'pass' }, 10000).ok, false);
  startTurn(g, 10100);
  assert.equal(g.settledAt, 6000);
  assert.deepEqual(g.results, results);
  const next = createGameState('tienlen', players(2), { tienLenRules: { allowInstantWin: false } });
  assert.equal(next.settledAt, undefined);
  assert.equal(next.results, null);
});

test('Showdown timing follows the rules for fish, hands and uncontested pots', () => {
  for (const id of ['phom', 'tala', 'lieng'] as const) {
    const game = createGameState(id, players(2), { phomFish: true });
    if (id === 'lieng') {
      assert.ok(playTurn(game, game.players[game.currentTurn].id, { type: 'fold' }, 100).ok);
      assert.equal(roundView(game, 100).stage, 'settlement');
    } else {
      game.phase = 'gameover';
      startTurn(game, 100);
      const open = roundView(sanitizeStateForPlayer(game, '0'), 100);
      assert.equal(open.preview, id === 'phom' ? 'fish' : 'hands');
      assert.equal(open.until, id === 'phom' ? 2900 : 1000);
      assert.equal(roundView(game, open.until!).stage, 'settlement');
    }
  }
});

test('Hold’em rotates the button and deals 2 private cards, then 3/1/1 public cards', () => {
  for (let n = 2; n <= 9; n++) {
    const g = createGameState('poker', players(n));
    const sb = n === 2 ? 0 : 1, bb = sb + 1;
    assert.equal(g.players[sb].roundBet, 50);
    assert.equal(g.players[bb].roundBet, 100);
    assert.equal(g.currentTurn, (bb + 1) % n);
    assert.equal(g.pot, 150);
    assert.ok(g.players.every(p => p.hand.length === 2));
    for (const [street, length] of [0, 3, 4, 5].entries()) {
      assert.equal(g.street, street);
      assert.equal(g.board.length, length);
      if (street) assert.equal(g.currentTurn, 1);
      const publicView = sanitizeStateForPlayer(g, 'watcher');
      assert.deepEqual(publicView.board, g.board);
      assert.ok(publicView.players.every(p => p.hand.every(c => 'hidden' in c)));
      assert.ok(!('deck' in publicView));
      for (let i = 0; i < n; i++) {
        assert.equal(g.street, street);
        assert.ok(applyAction(g, g.players[g.currentTurn].id, { type: 'call' }).ok);
      }
    }
    assert.equal(g.phase, 'gameover');
    assert.equal(new Set([...g.board, ...g.players.flatMap(p => p.hand)].map(c => c.id)).size, n * 2 + 5);
    assert.equal(nextPokerDealer(g, players(n)), 1);
    assert.equal(g.players.reduce((sum, p) => sum + p.delta, 0), 0);
  }
});

test('Hold’em chooses the best five with zero, one or two hole cards, and compares kickers', () => {
  const royal = hand('10H 11H 12H 13H 14H');
  assert.equal(bestHoldem([...hand('2D 3C'), ...royal]).score, bestHoldem(royal).score);
  assert.equal(bestHoldem(hand('2S 3H 4H 5C 7D 14C')).score, bestHoldem(hand('14C 2S 3H 4H 5C')).score);
  assert.equal(bestHoldem(hand('13C 13H 13S 2D 2H 2S 3D')).label, 'Cù lũ K');
  assert.ok(bestHoldem(hand('14C 13C 3H 3C 9C 8S 4C')).score > bestHoldem(hand('14S 12S 3H 3C 9C 8S 4C')).score);
});

test('A short flop all-in after a check does not reopen raising', () => {
  const seats = players(3);
  seats[2].chips = 150;
  const game = createGameState('poker', seats, { betAmount: 100, dealerIndex: 0 });
  for (const id of ['0', '1', '2', '1']) assert.ok(applyAction(game, id, { type: 'call' }).ok);
  assert.ok(applyAction(game, '2', { type: 'allin' }).ok);
  assert.ok(applyAction(game, '0', { type: 'call' }).ok);
  assert.equal(game.currentBet, 50);
  assert.ok(!applyAction(game, '1', { type: 'raise', amount: 100 }).ok);
  assert.ok(applyAction(game, '1', { type: 'call' }).ok);
});

test('Xì Dách rotates clockwise past seat zero with the dealer last', () => {
  const game = createGameState('xidach', players(4), { dealerIndex: 1 });
  game.players.forEach((p, i) => { p.hand = hand(['8H 9H', '8S 9S', '8C 9C', '8D 9D'][i]); });
  for (const seat of [2, 3, 0, 1]) {
    assert.equal(game.currentTurn, seat);
    assert.ok(applyAction(game, String(seat), { type: 'stand' }).ok);
  }
  assert.equal(game.phase, 'gameover');
});

test('Hold’em short all-in does not reopen action and a full raise sets the next minimum', () => {
  const seats = players(3);
  seats[1].chips = 150;
  const g = createGameState('poker', seats);
  assert.ok(!applyAction(g, '0', { type: 'raise', amount: 99 }).ok);
  assert.ok(applyAction(g, '0', { type: 'call' }).ok);
  assert.ok(applyAction(g, '1', { type: 'allin' }).ok);
  assert.ok(applyAction(g, '2', { type: 'call' }).ok);
  assert.equal(g.currentBet, 150);
  assert.equal(pokerOptions(g, g.players[0]).maxRaise, 0);
  assert.ok(!applyAction(g, '0', { type: 'allin' }).ok);
  assert.ok(applyAction(g, '0', { type: 'call' }).ok);
  assert.equal(g.currentTurn, 2);
  assert.ok(applyAction(g, '2', { type: 'raise', amount: 300 }).ok);
  assert.equal(g.minRaise, 300);
  assert.ok(!applyAction(g, '0', { type: 'raise', amount: 250 }).ok);
  assert.ok(applyAction(g, '0', { type: 'fold' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(g.pot, 450);
});

test('Hold’em settles the main and side pots separately and refunds unmatched chips', () => {
  const seats = players(3);
  seats[0].chips = 200;
  seats[1].chips = 400;
  const g = createGameState('poker', seats);
  g.players[0].hand = hand('14S 14C');
  g.players[1].hand = hand('13D 13H');
  g.players[2].hand = hand('12C 12D');
  g.deck = hand('9D 11D 8C 10H 2S 3H 6D 5C');
  assert.ok(applyAction(g, '0', { type: 'allin' }).ok);
  assert.ok(applyAction(g, '1', { type: 'allin' }).ok);
  assert.ok(applyAction(g, '2', { type: 'call' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(g.board.length, 5);
  assert.equal(g.settlements?.length, 2);
  assert.deepEqual(g.players.map(p => p.delta), [400, 0, -400]);
  const headsUp = createGameState('poker', players(2));
  startTurn(headsUp, 0);
  expireTurn(headsUp, undefined, 15000);
  assert.equal(headsUp.board.length, 0);
  assert.deepEqual(headsUp.players.map(p => p.delta), [-50, 50]);
  assert.ok(sanitizeStateForPlayer(headsUp, 'watcher').players.every(p => p.hand.every(c => 'hidden' in c)));
});

test('Hold’em plays the board and awards the odd chip clockwise after the button', () => {
  const g = createGameState('poker', players(3), { betAmount: 102 });
  g.deck = hand('14H 2S 13H 3S 10H 11H 12H 4S');
  assert.ok(applyAction(g, '0', { type: 'call' }).ok);
  assert.ok(applyAction(g, '1', { type: 'fold' }).ok);
  for (let i = 0; i < 7; i++) assert.ok(applyAction(g, String(g.currentTurn), { type: 'call' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.players.map(p => p.delta), [25, -51, 26]);
  assert.deepEqual(g.results?.map(r => r.rank), [1, 1, 99]);
  assert.deepEqual(sanitizeStateForPlayer(g, 'watcher').players.map(p => 'hidden' in p.hand[0]), [false, true, false]);
});

test('Every engine enforces its advertised seat limits before dealing', () => {
  for (const game of GAME_LIST) {
    for (const n of [game.minPlayers - 1, game.maxPlayers + 1]) {
      assert.throws(() => createGameState(game.id, players(n)), RangeError, game.id);
    }
  }
});

test('A passive table finishes in every game, with 45 seconds for Binh and 15 seconds for other turns', t => {
  let seed = 95;
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const meta of GAME_LIST) {
    const game = createGameState(meta.id, players(meta.maxPlayers), {
      samInstantWin: false, tienLenRules: { allowInstantWin: false, declarePigs: true, catchPigs: true },
    });
    startTurn(game, 100);
    const duration = meta.id === 'binh' ? 45000 : 15000;
    assert.equal(game.turnEndsAt, 100 + duration, meta.id);
    let steps = 0;
    while (game.phase !== 'gameover') {
      assert.ok(++steps <= 350, meta.id);
      const deadline: number = game.turnEndsAt!;
      assert.deepEqual(expireTurn(game, undefined, deadline - 1), []);
      assert.ok(expireTurn(game, undefined, deadline).length > 0, meta.id);
      if (game.turnEndsAt) assert.equal(game.turnEndsAt, deadline + duration, meta.id);
    }
    assert.equal(game.turnEndsAt, undefined);
    assert.equal(game.results?.length, meta.maxPlayers);
    assert.equal(game.players.reduce((sum, p) => sum + p.delta, 0), 0, meta.id);
  }
});

test('Only unfinished seats expire in simultaneous games. Partial actions do not extend the clock', () => {
  const g = createGameState('cao', players(3));
  startTurn(g, 0);
  assert.ok(playTurn(g, '0', { type: 'flip_one', cardIndex: 0 }, 9000).ok);
  assert.ok(playTurn(g, '1', { type: 'reveal_all' }, 11000).ok);
  assert.equal(g.turnEndsAt, 15000);
  assert.deepEqual(expireTurn(g, undefined, 15000), ['0', '2']);
  assert.equal(g.phase, 'gameover');
  const binh = createGameState('binh', players(2));
  startTurn(binh, 0);
  assert.ok(playTurn(binh, '0', { type: 'swap', i: 0, j: 1 }, 14000).ok);
  assert.deepEqual(expireTurn(binh, 0, 15000), []);
  assert.ok(playTurn(binh, '0', { type: 'auto' }, 43000).ok);
  assert.equal(binh.turnEndsAt, 45000);
  assert.deepEqual(expireTurn(binh, 0, 44999), []);
  assert.deepEqual(expireTurn(binh, 0, 45000), ['0']);
  assert.equal(binh.players[1].submitted, false);
  assert.equal(binh.turnEndsAt, 90000);
  assert.deepEqual(expireTurn(binh, 1, 90000), ['1']);
  assert.equal(binh.phase, 'gameover');

  const shared = createGameState('binh', players(3));
  startTurn(shared, 0);
  assert.ok(playTurn(shared, '1', { type: 'submit' }, 16000).ok);
  assert.equal(sanitizeStateForPlayer(shared, '2').turnEndsAt, 45000);
  assert.deepEqual(expireTurn(shared, undefined, 45000), ['0', '2']);
  assert.equal(shared.phase, 'gameover');
});

test('Phỏm and Tá Lả never queue. Expiry draws once, protects eaten melds and only discards legal cards', t => {
  for (const id of ['phom', 'tala'] as const) {
    const g = createGameState(id, players(2));
    g.players[1].hand = hand('3S 3C 3D 4S 7D 8H 10C 12S 13H');
    g.players[1].eaten = hand('3S');
    g.players[0].hand = hand('2S 5C 6C 7S 8C 9H 10H 11S 12C 13S');
    g.stock = hand('14H 9D 11C');
    startTurn(g, 0);
    assert.ok(!queueCards(g, '1', ['4S']));
    assert.ok(playTurn(g, '0', { type: 'discard', cardId: '2S' }, 1000).ok);
    assert.equal(g.turnEndsAt, 16000);
    const partial = structuredClone(g);
    assert.ok(playTurn(partial, '1', { type: 'draw' }, 15000).ok);
    assert.equal(partial.turnEndsAt, 16000);
    const random = t.mock.method(Math, 'random', () => 0);
    const withFish = structuredClone(partial);
    withFish.fishCard = hand('4H')[0];
    assert.deepEqual(expireTurn(withFish, undefined, 16000), ['1']);
    assert.equal(withFish.players[1].hand.some(c => c.id === '4S'), id === 'phom');
    for (const state of [g, partial]) {
      assert.deepEqual(expireTurn(state, undefined, 16000), ['1']);
      assert.equal(state.currentTurn, 0);
      assert.equal(state.stock.length, 2);
      assert.equal(state.players[1].hand.length, 9);
      assert.equal(state.players[1].discards[0].id, '4S');
      assert.ok(canCoverPhomEaten(state.players[1].hand, state.players[1].eaten));
    }
    random.mock.restore();
  }
});

test('Timed passes, folds, Cát Tê covers and forced Xì Dách draws never require another manual action', () => {
  for (const id of ['lieng', 'to'] as const) {
    const g = createGameState(id, players(3));
    startTurn(g, 0);
    const actor = g.players[g.currentTurn];
    expireTurn(g, undefined, 15000);
    assert.equal(actor.folded, true);
  }
  const xi = createGameState('xidach', players(2), { dealerIndex: 1 });
  xi.players[0].hand = hand('3S 4D');
  xi.deck = hand('2D 9C');
  startTurn(xi, 0);
  expireTurn(xi, undefined, 15000);
  assert.equal(xi.players[0].hand.length, 3);
  assert.equal(xi.players[0].stood, true);
  assert.equal(xi.currentTurn, 1);
  const cate = createGameState('cate', players(3));
  cate.phase = 'playing';
  cate.currentTurn = 0;
  startTurn(cate, 0);
  expireTurn(cate, undefined, 15000);
  expireTurn(cate, undefined, 30000);
  assert.deepEqual(cate.cateTricks[0].map(p => p.down), [false, true]);
  const tl = createGameState('tienlen', players(3), { tienLenRules: { allowInstantWin: false } });
  tl.currentTurn = 0;
  tl.players[0].hand = hand('3S 7S');
  tl.mustIncludeCardId = '3S';
  startTurn(tl, 0);
  expireTurn(tl, undefined, 15000);
  assert.equal(tl.lastCombo?.cards[0].id, '3S');
  expireTurn(tl, undefined, 30000);
  assert.equal(tl.players[1].passed, true);
});

test('Queued plays are private, one-shot and checked against the actual lead, including chains', () => {
  for (const gameId of ['tienlen', 'sam', 'cate'] as const) {
    const game = createGameState(gameId, players(3), { samInstantWin: false, tienLenRules: { allowInstantWin: false } });
    game.currentTurn = 0;
    game.phase = 'playing';
    game.mustIncludeCardId = null;
    game.players[0].hand = hand('4C 10C 3S');
    game.players[1].hand = hand('5C 8C 6S');
    game.players[2].hand = hand('9C 7C 4D');
    startTurn(game, 0);
    assert.ok(!queueCards(game, '0', ['4C']));
    assert.ok(!queueCards(game, '1', ['9C']));
    assert.ok(!queueCards(game, '1', ['5C', '5C']));
    assert.ok(queueCards(game, '1', ['5C']));
    assert.equal(sanitizeStateForPlayer(game, '0').players[1].queuedCardIds, undefined);
    assert.deepEqual(sanitizeStateForPlayer(game, '1').players[1].queuedCardIds, ['5C']);
    const invalid = structuredClone(game);
    assert.ok(playTurn(invalid, '0', { type: 'play', cardIds: ['10C'] }, 100).ok);
    assert.equal(invalid.currentTurn, 1);
    assert.equal(invalid.players[1].queuedCardIds, undefined);
    assert.equal(invalid.players[1].hand.length, 3);
    assert.equal(invalid.turnEndsAt, 15100);
    assert.ok(queueCards(game, '2', ['9C']));
    assert.ok(playTurn(game, '0', { type: 'play', cardIds: ['4C'] }, 100).ok);
    assert.ok(game.players.every(p => p.hand.length === 2 && !p.queuedCardIds));
    assert.equal(game.currentTurn, gameId === 'cate' ? 2 : 0);
  }
});

test('Tiến Lên: every remaining seat can respond after a player goes out', () => {
  const game = createGameState('tienlen', players(3));
  Object.assign(game, { phase: 'playing', currentTurn: 0, mustIncludeCardId: null });
  for (const p of game.players) p.finishedRank = null;
  game.players[0].hand = hand('4S');
  game.players[1].hand = hand('3C 8H');
  game.players[2].hand = hand('5S 7H');
  assert.ok(applyAction(game, '0', { type: 'play', cardIds: ['4S'] }).ok);
  assert.ok(applyAction(game, '1', { type: 'pass' }).ok);
  assert.equal(game.currentTurn, 2);
  assert.equal(game.lastCombo?.cards[0].id, '4S');
  assert.ok(applyAction(game, '2', { type: 'pass' }).ok);
  assert.equal(game.currentTurn, 1);
  assert.equal(game.lastCombo, null);
  assert.deepEqual(game.trickHistory, []);
});

test('Phỏm: the final partition must protect eaten cards even if a competing meld scores more', () => {
  const cards = hand('7H 7C 7D 8H 9H 2S 4C 11D 13S');
  assert.equal(canCoverPhomEaten(cards, hand('5S')), false);
  const game = createGameState('phom', players(2));
  game.currentTurn = 0;
  game.players[0].hand = [...cards, ...hand('6S')];
  game.players[0].eaten = hand('7C');
  game.players[0].discardCount = 3;
  game.players[1].discardCount = 4;
  assert.ok(applyAction(game, '0', { type: 'discard', cardId: '6S' }).ok);
  assert.equal(game.phase, 'gameover');
  assert.ok(game.players[0].melds.flat().some(c => c.id === '7C'));
  assert.equal(game.players[0].deadwood, 47);
});

test('Phỏm: ten consecutive cards can be fully covered without overlap', () => {
  const result = findBestPhomPartition(hand('14H 2H 3H 4H 5H 6H 7H 8H 9H 10H'));
  assert.equal(result.points, 0);
  assert.equal(new Set(result.melds.flat()).size, 10);
});

test('Xì Tố: the last live stack cannot abandon an uncontested 200-chip side pot', () => {
  const seats = players(3);
  seats[0].chips = 200;
  const g = createGameState('to', seats, { betAmount: 100 });
  g.currentTurn = 0;
  assert.ok(applyAction(g, '0', { type: 'allin' }).ok);
  assert.ok(applyAction(g, '1', { type: 'raise', amount: 100 }).ok);
  assert.ok(applyAction(g, '2', { type: 'call' }).ok);
  assert.equal(g.pot, 800);
  assert.equal(g.street, 3);
  const folded = g.currentTurn;
  assert.ok(applyAction(g, String(folded), { type: 'fold' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(g.street, 5);
  assert.ok(!applyAction(g, String(3 - folded), { type: 'fold' }).ok);
  assert.equal(g.players.reduce((total, p) => total + p.delta, 0), 0);
  assert.ok(g.players[3 - folded].delta >= -100);
});

test('Xì Tố: a short stack with the highest visible cards cannot open the next street after all-in', () => {
  const seats = players(3);
  seats[0].chips = 200;
  const game = createGameState('to', seats);
  game.players[0].hand = hand('4D 14H');
  game.players[1].hand = hand('5D 2C');
  game.players[2].hand = hand('6D 3C');
  game.deck = hand('9S 8S 14S');
  game.currentTurn = 0;
  assert.ok(applyAction(game, '0', { type: 'allin' }).ok);
  assert.ok(applyAction(game, '1', { type: 'call' }).ok);
  assert.ok(applyAction(game, '2', { type: 'call' }).ok);
  assert.equal(game.street, 3);
  assert.equal(game.currentTurn, 2);
});

test('Xì Dách: drawing and standing do not reveal private hand scores through status text', () => {
  const game = createGameState('xidach', players(3));
  game.players[0].hand = hand('4S 5C');
  game.deck = hand('8S');
  assert.ok(applyAction(game, '0', { type: 'hit' }).ok);
  assert.match(sanitizeStateForPlayer(game, '0').players[0].statusText!, /17/);
  assert.doesNotMatch(sanitizeStateForPlayer(game, '1').players[0].statusText!, /17/);
  game.players[0].hand = hand('14S 14C');
  assert.ok(applyAction(game, '0', { type: 'stand' }).ok);
  assert.doesNotMatch(sanitizeStateForPlayer(game, '1').players[0].statusText!, /Xì Bàng/);
});

test('Cào and Binh show outstanding players only when waiting, and never expose pending comparisons', () => {
  for (const id of ['cao', 'binh'] as const) {
    const game = createGameState(id, players(4));
    const finish = () => ({ type: id === 'cao' ? 'reveal_all' as const : 'submit' as const });
    const verb = id === 'cao' ? 'lật' : 'xếp';
    assert.equal(tablePrompt(game), `0/4 đã ${verb}`);
    for (const p of game.players.slice(0, 3)) assert.ok(applyAction(game, p.id, finish()).ok);
    const view = sanitizeStateForPlayer(game, '0');
    assert.equal(tablePrompt(view, view.players[0]), `3/4 đã ${verb} · Chờ Player 3`);
    assert.equal(tablePrompt(view), tablePrompt(view, view.players[0]));
    assert.doesNotMatch(tablePrompt(view, view.players[3]), /Chờ/);
    assert.equal(view.binhPairs, undefined);
    assert.deepEqual(view.chiComparisons, []);
    assert.ok(applyAction(game, '3', finish()).ok);
    assert.equal(tablePrompt(game), game.log);
    const final = sanitizeStateForPlayer(game, 'watcher');
    if (id === 'binh') {
      assert.equal(final.binhPairs?.length, 6);
      for (const row of final.results!) {
        const units: number = final.binhPairs!.reduce((sum, p) => sum +
          (p.first === row.playerId ? p.units : p.second === row.playerId ? -p.units : 0), 0);
        assert.equal(row.units, units);
        assert.equal(units * final.betAmount, row.delta);
      }
    }
  }
});

test('Mậu Binh gives equal leaders the same rank without changing payouts', () => {
  const game = createGameState('binh', players(3), { betAmount: 100 });
  const deals = [
    hand('2H 2D 3H 4D 5H 6D 7H 8D 9H 10D 11H 12D 13H'),
    hand('2S 2C 3S 4C 5S 6C 7S 8C 9S 10C 11S 12C 13S'),
    hand('3C 5D 13D 4S 4H 6H 9C 14C 7S 7D 10S 10H 12S'),
  ];
  for (const p of game.players) {
    p.hand = deals[p.seat];
    assert.ok(applyAction(game, p.id, { type: 'submit' }).ok);
  }
  assert.deepEqual(game.results?.map(r => [r.rank, r.delta]), [[1, 600], [1, 600], [3, -1200]]);
  assert.deepEqual(roundAwards(game).map(a => a.winner), [true, true, false]);
  assert.match(game.log, /đồng dẫn đầu/);
});

test('Mậu Binh: one foul pays each opponent a full sweep including their winning bonuses', () => {
  const game = createGameState('binh', players(3), { betAmount: 100 });
  const deals = [
    hand('3C 5H 13H 2S 2D 4H 9C 14C 7S 7C 10S 10D 12S'),
    // Three aces would win chi 3, but the weaker chi 2 invalidates all rows.
    hand('14S 14D 14H 2C 3S 4S 5C 9D 3D 4D 5D 7D 9H'),
    hand('6C 6D 6H 8C 8D 8H 13C 13D 11S 11C 11D 11H 12D'),
  ];
  for (const [i, p] of game.players.entries()) {
    p.hand = deals[i];
    p.special = null;
    assert.equal(validateBinhArrangement(p.hand).isFoul, i === 1);
    assert.ok(applyAction(game, p.id, { type: 'submit' }).ok);
  }
  const view = sanitizeStateForPlayer(game, '1');
  assert.deepEqual(view.binhPairs, [
    { first: '0', second: '1', rows: [1, 1, 1], sweep: 3, units: 6 },
    { first: '0', second: '2', rows: [-6, -4, -8], sweep: -3, units: -21 },
    { first: '1', second: '2', rows: [-6, -4, -8], sweep: -3, units: -21 },
  ]);
  assert.match(view.chiComparisons![2], /Player 1 binh lủng/);
  assert.deepEqual(view.players.map(p => p.delta), [-1500, -2700, 4200]);
});

test('Mậu Binh: a special hand still settles before a foul, without a second sweep', () => {
  const game = createGameState('binh', players(2));
  game.players[0].hand = hand('2S 3S 4S 5S 6S 7S 8S 9S 10C 11S 12S 13S 14D');
  game.players[1].hand = hand('14H 14C 14S 2C 3D 5C 7H 9D 2D 4C 6H 8D 10S');
  for (const p of game.players) assert.ok(applyAction(game, p.id, { type: 'submit' }).ok);
  assert.equal(game.binhPairs?.[0].units, 12);
  assert.equal(game.binhPairs?.[0].sweep, undefined);
});

test('Mậu Binh: two fouls cannot win chips from each other by comparing invalid rows', () => {
  const game = createGameState('binh', players(2));
  const deals = [
    hand('14H 14C 14S 2C 3D 5C 7H 9D 2D 4C 6H 8D 10S'),
    hand('13H 13C 13S 3C 4D 6C 8H 10D 3H 5S 7C 9H 11S'),
  ];
  for (const [i, p] of game.players.entries()) {
    p.hand = deals[i];
    p.special = null;
    assert.ok(validateBinhArrangement(p.hand).isFoul);
    assert.ok(applyAction(game, p.id, { type: 'submit' }).ok);
  }
  assert.deepEqual(game.players.map(p => p.delta), [0, 0]);
  assert.equal(game.binhPairs?.[0].units, 0);
  assert.equal(game.binhPairs?.[0].rows, undefined);
  assert.ok(roundAwards(game).every(a => !a.winner));
});

test('Every supported table finishes with unique cards and balanced, consistent payouts', t => {
  let seed = 20261222;
  t.mock.method(Math, 'random', () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
  const rounds = Number(process.env.ARENA_ROUNDS || 5);
  for (const game of GAME_LIST) {
    for (let n = game.minPlayers; n <= game.maxPlayers; n++) {
      for (let r = 0; r < rounds; r++) {
        const label = `${game.id} × ${n}, round ${r}, seed ${seed}`;
        const state = createGameState(game.id, players(n));
        const ids = state.players.flatMap(p => p.hand.map(c => c.id));
        assert.equal(new Set(ids).size, ids.length, label);
        let moves = 0;
        while (state.phase !== 'gameover') {
          assert.ok(++moves <= 200, label);
          assert.equal(state.settledAt, undefined, label);
          const actor = state.gameId === 'binh' ? state.players.find(p => !p.submitted)
            : state.gameId === 'cao' ? state.players.find(p => !p.done) : state.players[state.currentTurn];
          assert.ok(actor && !actor.folded && !actor.allIn && !actor.stood && !actor.finishedRank, label);
          const action = chooseBotAction(state, actor.id);
          assert.ok(action, label);
          assert.ok(phaseRule(state)?.actions.includes(action.type), label);
          const result = applyAction(state, actor.id, action);
          assert.ok(result.ok, label + ' ' + JSON.stringify(result));
        }
        assert.equal(state.results?.length, n, label);
        assert.equal(phaseRule(state), undefined, label);
        assert.ok(state.settledAt != null, label);
        assert.equal(roundView(state, state.settledAt + 5000).stage, 'gameover', label);
        const reconnected = sanitizeStateForPlayer(state, 'spectator');
        assert.deepEqual(roundView(reconnected, state.settledAt), roundView(state, state.settledAt), label);
        assert.equal(state.players.reduce((sum, p) => sum + p.chips, 0), 2000 * n, label);
        for (const p of state.players) {
          assert.equal(p.chips, 2000 + p.delta, label);
          assert.equal(state.results?.find(row => row.playerId === p.id)?.delta, p.delta, label);
        }
      }
    }
  }
});
