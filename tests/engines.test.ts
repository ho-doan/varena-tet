/**
 * Comprehensive unit tests for Vietnamese 52-card game engines.
 * Run via: npm test
 */

import { SUITS, RANKS, createDeck, type Card } from '../src/game/cards.ts';
import { isPlayerAction, isViewer, type GameState, type GameStates } from '../src/game/gameTypes.ts';
import { getCateResultCards, getOpponentDisplayCards, mapOpponentSeats, seatPoint } from '../src/game/table/seats.ts';
import { selectHand, selectPhomActions, selectBet, selectXiDachActions } from '../src/game/table/selectors.ts';
import { isGameId } from '../src/game/engines/meta.ts';
import test from 'node:test';
import { dealKhap, khapUnits, normalizeTienLenRules, type TienLenRules } from '../src/game/engines/tienlenRules.ts';
import { tienLenHints, tienLenOpeningOrder } from '../src/game/engines/tienlen.ts';
import { binhArrangements, checkBinhSpecial } from '../src/game/engines/binh.ts';
import assert from 'node:assert/strict';

import {
  GAME_LIST,
  createGameState,
  dealAtTable,
  applyAction,
  sanitizeStateForPlayer,
  classifyTienLenCombo,
  canBeatTienLen,
  checkTienLenInstantWin,
  findValidTienLenPlays,
  isPhomMeld,
  canEatForPhom,
  findBestPhomPartition,
  validateBinhArrangement,
  autoArrangeBinh,
  evaluatePokerHand,
  evaluateLiengHand,
  evaluateCaoHand,
  evaluateXiDachHand,
} from '../src/game/engines.ts';
import { chooseBotAction } from '../src/game/bots.ts';
import { expireTurn, playTurn, queueCards, startTurn } from '../src/game/turns.ts';
import { cateInstantWin } from '../src/game/engines/cate.ts';
import { canBeatSam, classifySam, samInstantHand, samHints, samPlays, suggestSam } from '../src/game/engines/sam.ts';

/** Helper to create card objects concisely: c('AS'), c('10H'), c('2D') */
function c(code: string): Card {
  const s = SUITS.find((suit) => suit === code.slice(-1));
  const rStr = code.slice(0, -1);
  const rMap: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };
  const r = RANKS.find((rank) => rank === (rMap[rStr] ?? Number(rStr)));
  assert.ok(r && s, `Invalid card ${code}`);
  return { r, s, id: `${r}${s}` };
}
const cards = (...codes: string[]) => codes.map(c);

function makePlayers(count: number, chips = 2000) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    chips,
    isBot: i > 0,
  }));
}

function assertZeroSum(state: GameState, msg = 'Chip deltas must sum to 0') {
  const sum = state.players.reduce((acc, p) => acc + p.delta, 0);
  assert.equal(sum, 0, `${msg} (got ${sum})`);
}

test('Liêng and Xì Tố cap raises after calling, in whole bets, on both sides', () => {
  for (const id of ['lieng', 'to'] as const) {
    const g = createGameState(id, makePlayers(3), { betAmount: 100 });
    const p = g.players[g.currentTurn];
    const initial = structuredClone(g);
    assert.equal(selectBet(g, p, 950).raiseVal, 800);
    assert.ok(applyAction(structuredClone(g), p.id, { type: 'raise', amount: 800 }).ok);
    assert.ok(applyAction(structuredClone(g), p.id, { type: 'allin' }).ok);
    for (const amount of [0, 50, 150, 900, 950]) {
      assert.equal(applyAction(g, p.id, { type: 'raise', amount }).ok, false);
      assert.deepEqual(g, initial);
    }
    assert.ok(applyAction(g, p.id, { type: 'raise', amount: 300 }).ok);
    const q = g.players[g.currentTurn];
    q.chips = 399;
    assert.equal(selectBet(g, q, 400).canRaise, false);
    q.chips = 400;
    const options = selectBet(g, q, 400);
    assert.equal(options.callCost, 300);
    assert.equal(options.maxRaise, 100);
    assert.equal(options.raiseVal, 100);
    assert.equal(applyAction(g, q.id, { type: 'raise', amount: 400 }).ok, false);
    const before = g.currentBet;
    assert.ok(applyAction(g, q.id, { type: 'raise', amount: 100 }).ok);
    assert.equal(g.currentBet - before, 100);
    assert.equal(q.allIn, true);
    assert.match(g.log, /tố thêm 100/);
  }
});

test('Liêng and Xì Tố protect private cards when opponents fold locally and online', () => {
  for (const id of ['lieng', 'to'] as const) {
    const g = createGameState(id, makePlayers(3));
    const folded = g.players[g.currentTurn];
    assert.ok(applyAction(g, folded.id, { type: 'fold' }).ok);
    const walk = structuredClone(g);
    assert.ok(applyAction(walk, walk.players[walk.currentTurn].id, { type: 'fold' }).ok);
    for (let i = 0; i < 10 && !g.results; i++)
      assert.ok(applyAction(g, g.players[g.currentTurn].id, { type: 'call' }).ok);
    for (const game of [walk, g]) {
      assert.equal(game.phase, 'gameover');
      const spectator = sanitizeStateForPlayer(game, 'observer');
      for (const p of game.players) {
        const show = game === g && !p.folded;
        const expected = p.hand.map((card, i) => show || (id === 'to' && i > 0) ? card : { hidden: true });
        assert.deepEqual(spectator.players[p.seat].hand, expected);
        assert.deepEqual(getOpponentDisplayCards(p, game, true), expected);
        assert.deepEqual(sanitizeStateForPlayer(game, p.id).players[p.seat].hand, p.hand);
      }
    }
  }
});

/* ============================================================================
 * 1. TIẾN LÊN MIỀN NAM
 * ========================================================================== */

function tienLenDeal(hands: string[], rules: Partial<TienLenRules> = {}) {
  const game = createGameState('tienlen', makePlayers(hands.length), {
    tienLenRules: { allowInstantWin: false, ...rules },
  });
  game.currentTurn = 0;
  game.mustIncludeCardId = null;
  game.players.forEach((p, i) => { p.hand = cards(...hands[i].split(' ')); });
  if (rules.countKhap) for (const p of game.players) p.khap = dealKhap(p.hand);
  return game;
}

test('Tiến Lên: counting cards hides opponents’ sizes until settlement and charges each remaining card once', () => {
  const g = tienLenDeal(['3C', '5H 7D', '9S 10C JH'], { payout: 'cards', catchPigs: true });
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3C'] }).ok);
  assert.equal(g.phase, 'catching');
  for (const id of ['p0', 'p1', 'observer']) {
    const view = sanitizeStateForPlayer(g, id);
    assert.deepEqual(view.players[2].hand, []);
    assert.equal(view.players[2].handCount, undefined);
    if (id === 'p1') assert.deepEqual(view.players[1].hand, g.players[1].hand);
  }
  assert.ok(applyAction(g, 'p0', { type: 'skip_pigs' }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [500, -200, -300]);
  assert.deepEqual(sanitizeStateForPlayer(g, 'observer').players[2].hand, g.players[2].hand);
});

test('Tiến Lên: optional last-pig ban covers a single, a set, a queue, hints, bots and timeouts', () => {
  assert.equal(normalizeTienLenRules().forbidLastPig, false);
  for (const hand of ['2S', '2S 2H', '2C 2H 2D', '2S 2C 2D 2H']) {
    const play = { type: 'play', cardIds: cards(...hand.split(' ')).map(c => c.id) } as const;
    const on = tienLenDeal([hand, '5C'], { forbidLastPig: true });
    const before = structuredClone(on);
    assert.equal(applyAction(on, 'p0', play).ok, false);
    assert.deepEqual(on, before);
    assert.ok(applyAction(tienLenDeal([hand, '5C']), 'p0', play).ok);
  }
  const g = tienLenDeal(['9S 9C 2H', '4S 2D'], { forbidLastPig: true });
  assert.equal(queueCards(g, 'p1', ['4S']), false);
  assert.ok(queueCards(g, 'p1', ['2D']));
  assert.ok(queueCards(g, 'p1', []));
  assert.equal(applyAction(g, 'p0', { type: 'play', cardIds: ['9S', '9C'] }).ok, false);
  const plays = findValidTienLenPlays(g.players[0].hand, null, null, g.tienLenRules);
  assert.ok(plays.length && plays.every(play => play.length === 1));
  g.players[0].hand = cards('9S', '2H');
  assert.deepEqual(chooseBotAction(g, 'p0'), { type: 'play', cardIds: ['2H'] });
  startTurn(g, 0);
  assert.deepEqual(expireTurn(g, undefined, 15000), ['p0']);
  assert.deepEqual(g.players[0].hand, cards('9S'));
  assert.ok(playTurn(g, 'p1', { type: 'pass' }).ok);
  assert.ok(playTurn(g, 'p0', { type: 'play', cardIds: ['9S'] }).ok);
  assert.equal(g.phase, 'gameover');
});

test('Tiến Lên: only the penultimate finisher can call within 5 seconds, even with bots', () => {
  const g = tienLenDeal(['3C', '4C', '2H'], { catchPigs: true });
  g.players[0].isBot = true;
  g.players[1].isBot = false;
  startTurn(g, 0);
  assert.ok(playTurn(g, 'p0', { type: 'play', cardIds: ['3C'] }, 1000).ok);
  assert.ok(playTurn(g, 'p1', { type: 'play', cardIds: ['4C'] }, 6000).ok);
  assert.equal(g.phase, 'catching');
  assert.equal(g.currentTurn, 1);
  assert.equal(g.turnEndsAt, 11000);
  assert.deepEqual(expireTurn(g, undefined, 10999), []);
  assert.ok(!g.results);
  assert.deepEqual(sanitizeStateForPlayer(g, 'p1').players[2].hand, [{ hidden: true }]);
  const expired = structuredClone(g);
  assert.deepEqual(expireTurn(expired, undefined, 11000), ['p1']);
  assert.equal(expired.phase, 'gameover');
  assert.equal(expired.turnEndsAt, undefined);
  assert.equal(expired.players[1].delta, 0);
  assert.ok(playTurn(g, 'p1', { type: 'catch_pigs', targetId: 'p2', guess: ['red'] }, 10999).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(g.players[1].delta, 200);
  assertZeroSum(g);

  const off = tienLenDeal(['3C', '2H']);
  assert.equal(off.tienLenRules.catchPigs, false);
  assert.ok(playTurn(off, 'p0', { type: 'play', cardIds: ['3C'] }).ok);
  assert.equal(off.phase, 'gameover');
});

test('Tiến Lên: four-pair window stays open when a second finisher beats the first after two passes', () => {
  const g = tienLenDeal(['2S', '3S 3C 4S 4C 5S 5C 6S 6C 7H', '8H', '2H']);
  assert.ok(playTurn(g, 'p1', { type: 'watch_four_pairs', enabled: true }).ok);
  assert.ok(playTurn(g, 'p0', { type: 'play', cardIds: ['2S'] }).ok);
  for (const id of ['p1', 'p2']) assert.ok(playTurn(g, id, { type: 'pass' }).ok);
  assert.ok(playTurn(g, 'p3', { type: 'play', cardIds: ['2H'] }).ok);
  assert.ok(g.fourPairsWindow);
  assert.ok(playTurn(g, 'p1', { type: 'play', cardIds: g.players[1].hand.slice(0, 8).map(c => c.id) }).ok);
  assert.equal(g.players[3].delta, -300);
  assertZeroSum(g);
});

test('Tiến Lên: watch the final pig before settling, without reopening the hand', () => {
  for (const payout of ['rank', 'winner', 'cards'] as const) {
    const g = tienLenDeal(['2H', '3S 3C 4S 4C 5S 5C 6S 6C 7H'], { payout });
    assert.ok(playTurn(g, 'p1', { type: 'watch_four_pairs', enabled: true }, 0).ok);
    assert.ok(playTurn(g, 'p0', { type: 'play', cardIds: ['2H'] }, 1000).ok);
    assert.equal(g.fourPairsWindow, true);
    assert.equal(g.turnEndsAt, 6000);
    assert.deepEqual(g.players.map(p => p.delta), [0, 0]);
    assert.equal(g.results, null);
    const expired = structuredClone(g);
    assert.deepEqual(expireTurn(expired, undefined, 6000), []);
    assert.equal(expired.phase, 'gameover');
    assert.equal(expired.turnEndsAt, undefined);
    assert.equal(expired.players[1].delta, payout === 'cards' ? -1200 : -400);
    const declined = structuredClone(g);
    assert.ok(playTurn(declined, 'p1', { type: 'watch_four_pairs', enabled: false }, 2000).ok);
    assert.deepEqual(declined.results, expired.results);
    assert.ok(playTurn(g, 'p1', { type: 'play', cardIds: g.players[1].hand.slice(0, 8).map(c => c.id) }, 3000).ok);
    assert.equal(g.phase, 'gameover');
    assert.deepEqual(g.finishOrder, ['p0', 'p1']);
    assert.deepEqual(g.players.map(p => p.delta), [-200, 200]);
    assert.deepEqual(sanitizeStateForPlayer(g, 'p0').closingChop, { by: 1, over: 0 });
    assert.ok(!g.settlements.some(s => s.includes('Thối')));
    assert.equal(g.turnEndsAt, undefined);
  }
});

test('Tiến Lên: final bluff expires into a fresh pig review, or a chop empties the last hand', () => {
  const g = tienLenDeal(['3C', '2H', '2D'], { catchPigs: true });
  assert.ok(playTurn(g, 'p0', { type: 'play', cardIds: ['3C'] }, 0).ok);
  assert.ok(playTurn(g, 'p2', { type: 'watch_four_pairs', enabled: true }, 1000).ok);
  assert.ok(playTurn(g, 'p1', { type: 'play', cardIds: ['2H'] }, 2000).ok);
  assert.ok(g.fourPairsWindow);
  expireTurn(g, undefined, 7000);
  assert.equal(g.phase, 'catching');
  assert.equal(g.currentTurn, 1);
  assert.equal(g.turnEndsAt, 12000);
  const h = tienLenDeal(['2H', '3S 3C 4S 4C 5S 5C 6S 6C', '7H'], { payout: 'winner' });
  assert.ok(playTurn(h, 'p1', { type: 'watch_four_pairs', enabled: true }).ok);
  assert.ok(playTurn(h, 'p0', { type: 'play', cardIds: ['2H'] }).ok);
  assert.ok(playTurn(h, 'p1', { type: 'play', cardIds: h.players[1].hand.map(c => c.id) }).ok);
  assert.equal(h.phase, 'gameover');
  assert.deepEqual(h.finishOrder, ['p0', 'p1', 'p2']);
  assert.deepEqual(h.results?.map(r => r.rank), [1, 2, 2]);
  assertZeroSum(h);
});

test('Tiến Lên: automatic pigs pay the penultimate seat separately from leftover bombs', () => {
  const g = tienLenDeal(['3S', '4C', '5H', '2H 8H 8C 8D 8S']);
  for (const [i, card] of ['3S', '4C', '5H'].entries())
    assert.ok(playTurn(g, 'p' + i, { type: 'play', cardIds: [card] }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [400, 100, 100, -600]);
  assertZeroSum(g);
});

test('Tiến Lên: the same six pairs win instantly only when allowed', t => {
  let seed = 27;
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const enabled = createGameState('tienlen', makePlayers(4));
  assert.equal(checkTienLenInstantWin(enabled.players[0].hand), '6 đôi');
  assert.equal(enabled.phase, 'gameover');
  seed = 27;
  const disabled = createGameState('tienlen', makePlayers(4), { tienLenRules: { allowInstantWin: false } });
  assert.deepEqual(disabled.players[0].hand, enabled.players[0].hand);
  assert.equal(disabled.phase, 'playing');
  assert.equal(disabled.mustIncludeCardId, '3S');
  assert.ok(disabled.players.every(p => !p.delta));
});

test('Tiến Lên: previous winner opens without 3♠, then clockwise survivors take priority', () => {
  const g = tienLenDeal(['4S', '5C', '6S', '9C'], { payout: 'winner' });
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['4S'] }).ok);
  const order = tienLenOpeningOrder(g);
  assert.deepEqual(order, ['p0', 'p3', 'p2', 'p1']);
  const options = { tienLenOpeningOrder: order, tienLenRules: { allowInstantWin: false } };
  const next = createGameState('tienlen', makePlayers(4), options);
  assert.equal(next.currentTurn, 0);
  assert.equal(next.mustIncludeCardId, null);
  const survivors = createGameState('tienlen', makePlayers(4).slice(1), options);
  assert.equal(survivors.players[survivors.currentTurn].id, 'p3');
  assert.equal(survivors.mustIncludeCardId, null);
});

test('Tiến Lên: a skipped legal block shifts the five-bet liability from A to B', () => {
  for (const payout of ['rank', 'winner', 'cards'] as const) {
    for (const scenario of ['direct', 'cannotBlock', 'canBlock']) {
      const b = scenario === 'canBlock' ? '3H 4H 5H 6H 7H 8H 9H 10H JH QH KH AH 2H'
        : '3H 4H 5H 6H 7H 8H 9H 10H JH QH 3C 4C 5C';
      const d = '3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD 2D';
      const direct = scenario === 'direct';
      const g = tienLenDeal(['KS 2S', ...(direct ? ['AS', b] : [b, 'AS']), d],
        { payout, declarePigs: true, catchPigs: true });
      assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['13S'] }).ok);
      if (!direct) {
        assert.ok(applyAction(g, 'p1', { type: 'pass' }).ok);
        assert.ok(!('skippedBlocker' in sanitizeStateForPlayer(g, 'p2')));
      }
      assert.ok(applyAction(g, direct ? 'p1' : 'p2', { type: 'play', cardIds: ['14S'] }).ok);
      assert.equal(g.phase, 'gameover');
      assert.equal(g.liableSeat, scenario === 'canBlock' ? 1 : 0);
      assert.deepEqual(g.players.map(p => p.delta), direct ? [-500, 500, 0, 0] :
        scenario === 'canBlock' ? [0, -500, 500, 0] : [-500, 0, 500, 0]);
      assert.equal(g.settlements.length, 1);
      assertZeroSum(g);
    }
  }
});

test('Tiến Lên: passing a beatable play cannot cause liability on a later play', () => {
  const g = tienLenDeal(['3S 5S 9S', '3H 4H 5H 6H 7H 8H 9H 10H JH QH KH AH 2H',
    '4S 6S', '3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD 2D']);
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3S'] }).ok);
  assert.ok(applyAction(g, 'p1', { type: 'pass' }).ok);
  assert.equal(g.skippedBlocker, 1);
  assert.ok(applyAction(g, 'p2', { type: 'play', cardIds: ['4S'] }).ok);
  assert.equal(g.skippedBlocker, undefined);
  assert.ok(applyAction(g, 'p3', { type: 'pass' }).ok);
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['5S'] }).ok);
  assert.ok(applyAction(g, 'p2', { type: 'play', cardIds: ['6S'] }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [-500, 0, 500, 0]);
});

test('Tiến Lên: one untouched seat pays three bets, no liability in any payout mode', () => {
  for (const payout of ['rank', 'winner', 'cards'] as const) {
    const g = tienLenDeal(['3S 7S', '4S 8S', '6S', '3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD 2D'], { payout });
    for (const [seat, card] of ['3S', '4S', '6S'].entries()) {
      assert.ok(applyAction(g, 'p' + seat, { type: 'play', cardIds: [card] }).ok);
    }
    assert.equal(g.liableSeat, undefined);
    if (payout === 'rank') {
      assert.equal(g.currentTurn, 0);
      assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['7S'] }).ok);
    }
    assert.equal(g.phase, 'gameover');
    assert.equal(g.players[3].delta, -300);
    assertZeroSum(g);
  }
});

test('Tiến Lên: only four pairs can interrupt, including after a pass', () => {
  const g = tienLenDeal(['2H 9S', '6H', '3S 3C 4S 4C 5S 5C 6S 6C 7D']);
  g.players[2].passed = true;
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['2H'] }).ok);
  const ids = g.players[2].hand.slice(0, 8).map(c => c.id);
  assert.equal(applyAction(g, 'p2', { type: 'play', cardIds: ids.slice(0, 6) }).ok, false);
  assert.equal(applyAction(g, 'p2', { type: 'pass' }).ok, false);
  assert.ok(applyAction(g, 'p2', { type: 'play', cardIds: ids }).ok);
  assert.equal(g.currentTurn, 0);
  assert.equal(g.players[2].passed, false);
  assert.deepEqual(g.players.map(p => p.delta), [-300, 0, 300]);
});

test('Tiến Lên: a private bluff survives a pass and gives five seconds without requiring eight cards', () => {
  const game = tienLenDeal(['2H 9S', '6H', '7D 8C']);
  const watch = { type: 'watch_four_pairs', enabled: true } as const;
  assert.ok(isPlayerAction(watch));
  assert.ok(!isPlayerAction({ type: watch.type, enabled: 'true' }));
  assert.ok(playTurn(game, 'p0', { type: 'play', cardIds: ['2H'] }, 1000).ok);
  assert.ok(playTurn(game, 'p1', { type: 'pass' }, 2000).ok);
  const before = sanitizeStateForPlayer(game, 'p2');
  assert.ok(playTurn(game, 'p1', watch, 2500).ok);
  assert.deepEqual(sanitizeStateForPlayer(game, 'p2'), before);
  assert.equal(sanitizeStateForPlayer(game, 'p1').players[1].watchFourPairs, true);
  assert.ok(playTurn(game, 'p2', { type: 'pass' }, 3000).ok);
  assert.equal(game.fourPairsWindow, true);
  assert.equal(game.turnEndsAt, 8000);
  assert.equal(game.lastCombo?.cards[0].id, '2H');
  const observer = sanitizeStateForPlayer(game, 'spectator');
  assert.equal(observer.fourPairsWindow, true);
  assert.ok(!observer.players.some(p => 'watchFourPairs' in p));
  assert.ok(!observer.log.includes('P1'));
  assert.equal(playTurn(game, 'p2', watch, 3100).ok, false);
  assert.equal(playTurn(game, 'p1', { type: 'play', cardIds: ['6H'] }, 4000).ok, false);
  assert.equal(queueCards(game, 'p0', ['9S']), false);
  expireTurn(game, undefined, 7999);
  assert.equal(game.fourPairsWindow, true);
  assert.deepEqual(expireTurn(game, undefined, 8000), []);
  assert.equal(game.turnEndsAt, 23000);
  assert.equal(game.currentTurn, 0);
  assert.equal(game.lastCombo, null);
  assert.ok(!game.fourPairsWindow && game.players.every(p => !p.watchFourPairs && !p.passed && !p.delta));
});

test('Tiến Lên: multiple watchers share one deadline, and only a valid four-pair play can collect', () => {
  for (const lead of ['2H', '2S 2H', '3S 3C 4S 4C 5S 5C', '6S 6C 6D 6H', '3S 3C 4S 4C 5S 5C 6S 6C']) {
    const game = tienLenDeal([lead + ' QD', 'AH', '7S 7C 8S 8C 9S 9C 10S 10C KH']);
    const watch = { type: 'watch_four_pairs', enabled: true } as const;
    assert.ok(playTurn(game, 'p0', { type: 'play', cardIds: lead.split(' ') }, 0).ok);
    for (const id of ['p1', 'p2']) {
      assert.ok(playTurn(game, id, watch, 1000).ok);
      assert.ok(playTurn(game, id, { type: 'pass' }, 2000).ok);
    }
    assert.ok(game.fourPairsWindow);
    const deadline = game.turnEndsAt;
    assert.ok(playTurn(game, 'p1', { ...watch, enabled: false }, 3500).ok);
    assert.equal(game.turnEndsAt, deadline);
    const ids = game.players[2].hand.slice(0, 8).map(c => c.id);
    assert.equal(playTurn(game, 'p2', { type: 'play', cardIds: ids.slice(0, 6) }, 3800).ok, false);
    assert.ok(playTurn(game, 'p2', { type: 'play', cardIds: ids }, 4000).ok);
    assert.equal(game.turnEndsAt, 19000);
    assert.ok(!game.fourPairsWindow && game.players.every(p => !p.watchFourPairs));
    const paid = lead.split(' ').length !== 8;
    assert.deepEqual(game.players.map(p => p.delta), paid ? [-300, 0, 300] : [0, 0, 0]);
    assert.equal(game.settlements.length, paid ? 1 : 0);
  }
});

test('Tiến Lên: watching is optional, expires each trick and never delays an ordinary play', () => {
  for (const [lead, watcher] of [['2H', 'p0'], ['9S', 'p1'], ['2H', 'p1']]) {
    const game = tienLenDeal([lead + ' 5S', '3D']);
    assert.ok(playTurn(game, watcher, { type: 'watch_four_pairs', enabled: true }, 0).ok);
    assert.ok(playTurn(game, 'p0', { type: 'play', cardIds: [lead] }, 1000).ok);
    assert.ok(playTurn(game, 'p1', { type: 'pass' }, 2000).ok);
    if (lead === '2H' && watcher === 'p1') {
      assert.ok(game.fourPairsWindow);
      assert.ok(playTurn(game, watcher, { type: 'watch_four_pairs', enabled: false }, 2500).ok);
      assert.equal(game.turnEndsAt, 17500);
    }
    assert.ok(!game.fourPairsWindow && game.players.every(p => !p.watchFourPairs));
    assert.equal(game.lastCombo, null);
    assert.equal(game.currentTurn, 0);
  }
});

test('Tiến Lên: a higher pair of twos charges exactly two bets only when enabled', () => {
  for (const doublePigChop of [false, true]) {
    const g = tienLenDeal(['2S 2C 5S', '2D 2H 7C', '9D'], { doublePigChop, pigScoring: 'suit' });
    assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['2S', '2C'] }).ok);
    assert.ok(applyAction(g, 'p1', { type: 'play', cardIds: ['2D', '2H'] }).ok);
    assert.deepEqual(g.players.map(p => p.delta), doublePigChop ? [-200, 200, 0] : [0, 0, 0]);
  }
});

test('Tiến Lên: equal losses, per-card scoring and single 3♠ bonus', () => {
  for (const payout of ['winner', 'cards'] as const) {
    const g = tienLenDeal(['3S', '4S', '5C 7H', '6C 8C 9D'], { payout, threeSpades: true });
    assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3S'] }).ok);
    assert.equal(g.phase, 'gameover');
    assert.deepEqual(g.players.map(p => p.delta), payout === 'cards' ? [900, -200, -300, -400] : [600, -200, -200, -200]);
    assertZeroSum(g);
  }
  const g = tienLenDeal(['3S 3D', '4S'], { payout: 'winner', threeSpades: true });
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3S', '3D'] }).ok);
  assert.equal(g.players[0].delta, 100);
});

test('Tiến Lên: khạp counts at deal, only the leader collects each difference', () => {
  const g = tienLenDeal(['3S 3C 3H 4S 4C 4H 4D', '5S 5C 5H 5D', '6S 6C 6H', '9C'], { countKhap: true, payout: 'winner' });
  assert.deepEqual(g.players.map(p => khapUnits(p.khap)), [3, 2, 1, 0]);
  g.players.forEach(p => { p.hand = p.hand.slice(-1); });
  assert.equal(applyAction(g, 'p3', { type: 'play', cardIds: ['9C'] }).ok, false);
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['4D'] }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [900, -200, -300, -400]);
  assert.equal(g.settlements.filter(x => x.startsWith('Khạp')).length, 3);
  assertZeroSum(g);
});

test('Tiến Lên: tied khạp pay the highest triple, reveal the original cards only at showdown', () => {
  const game = tienLenDeal(['7S 7C 7H', '13S 13C 13D', '2S 2C 2H', '9C'], { countKhap: true, payout: 'winner' });
  assert.ok(sanitizeStateForPlayer(game, 'p0').players.every(p => !p.khap));
  game.players[1].hand = cards('13S', '13C');
  game.currentTurn = 1;
  assert.ok(applyAction(game, 'p1', { type: 'play', cardIds: ['13S', '13C'] }).ok);
  const view = sanitizeStateForPlayer(game, 'p3');
  assert.deepEqual(view.players[1].khap, [cards('13S', '13C', '13D')]);
  assert.deepEqual(view.players[1].finishCards, cards('13S', '13C'));
  assert.equal(game.settlements.filter(line => line.startsWith('Khạp') && line.includes('→ ' + game.players[2].name)).length, 3);
  assertZeroSum(game);
});

test('Tiến Lên: legacy combined rules use declaration only and keep unclaimed hands hidden', () => {
  const g = tienLenDeal(['3C', '2H', '2S 2D', '8D'], { payout: 'winner', declarePigs: true, catchPigs: true, pigScoring: 'suit' });
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3C'] }).ok);
  assert.equal(g.phase, 'declaring');
  const view = sanitizeStateForPlayer(g, 'p0');
  assert.deepEqual(view.players[1].hand, [{ hidden: true }]);
  assert.ok(view.players.every(p => !p.khap) && !view.results);
  assert.ok(applyAction(g, 'p1', { type: 'declare_pigs' }).ok);
  const shown = sanitizeStateForPlayer(g, 'p0');
  assert.deepEqual(shown.players[1].hand, cards('2H'));
  assert.deepEqual(shown.players[2].hand, [{ hidden: true }, { hidden: true }]);
  assert.ok(applyAction(g, 'p2', { type: 'skip_pigs' }).ok);
  assert.equal(applyAction(g, 'p3', { type: 'declare_pigs' }).ok, false);
  assert.ok(applyAction(g, 'p3', { type: 'skip_pigs' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(g.tienLenRules.catchPigs, false);
  assert.deepEqual(g.players.map(p => p.delta), [700, -500, -100, -100]);
  assertZeroSum(g);
});

test('Tiến Lên: a declaration pays the actual penultimate player in rank mode, the winner at first-out tables', () => {
  const g = tienLenDeal(['3S', '5D', '2H 9D', '4C'], { declarePigs: true, catchPigs: true });
  for (const [i, id] of [[0, '3S'], [3, '4C'], [1, '5D']] as const) {
    g.currentTurn = i;
    assert.ok(playTurn(g, 'p' + i, { type: 'play', cardIds: [id] }).ok);
  }
  assert.equal(g.currentTurn, 2);
  assert.ok(playTurn(g, 'p2', { type: 'declare_pigs' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.players.map(p => p.delta), [200, 100, -400, 100]);
  assert.deepEqual(sanitizeStateForPlayer(g, 'p0').players[2].hand, cards('2H', '9D'));
  assertZeroSum(g);
  for (const payout of ['winner', 'cards'] as const) {
    const first = tienLenDeal(['3S', '4C', '2D'], { payout, declarePigs: true, catchPigs: true });
    assert.ok(playTurn(first, 'p0', { type: 'play', cardIds: ['3S'] }).ok);
    assert.ok(playTurn(first, 'p1', { type: 'skip_pigs' }).ok);
    assert.ok(playTurn(first, 'p2', { type: 'declare_pigs' }).ok);
    assert.equal(first.players[0].delta, 400);
    assertZeroSum(first);
  }
});

test('Tiến Lên: third place calls a quantity against the last hidden hand and risks exactly that price', () => {
  for (const [hand, guess, price] of [
    ['2H 2D', ['red'], 2], ['2H 2D', ['red', 'red'], 4], ['2H 9D', ['red', 'red'], -4],
    ['2S 2H', ['black', 'red'], 3], ['2H 9D', ['black'], -1], ['2H 2D', ['H', 'S'], -5],
  ] as const) {
    const g = tienLenDeal(['3S', '4C', '5D', hand], { catchPigs: true, pigScoring: guess[0] === 'H' ? 'suit' : 'color' });
    for (const [i, id] of ['3S', '4C', '5D'].entries()) assert.ok(playTurn(g, 'p' + i, { type: 'play', cardIds: [id] }).ok);
    assert.equal(g.phase, 'catching');
    assert.equal(g.currentTurn, 2);
    const view = sanitizeStateForPlayer(g, 'p2');
    assert.deepEqual(view.players[3].hand, [{ hidden: true }, { hidden: true }]);
    assert.deepEqual(view.players[0].finishCards, cards('3S'));
    const action = { type: 'catch_pigs' as const, targetId: 'p3', guess: [...guess] };
    assert.ok(!playTurn(g, 'p0', action).ok);
    assert.ok(playTurn(g, 'p2', action).ok);
    assert.equal(g.phase, 'gameover');
    assert.deepEqual(g.players.map(p => p.delta), [200, 100, -100 + price * 100, -200 - price * 100]);
    assertZeroSum(g);
  }
});

test('Phỏm and Tá Lả highlight disjoint melds and sort locally without dropping eaten cards', () => {
  for (const id of ['phom', 'tala'] as const) {
    const game = createGameState(id, makePlayers(2));
    const p = game.players[0];
    p.hand = cards('2S', '3S', '3H', '5D', '5S', '5C', '9H', '11S', '14S');
    p.eaten = cards('3S');
    const before = structuredClone(p);
    const { meldGroups, displayHand } = selectHand(game, p, false, true);
    assert.equal(meldGroups.size, 6);
    assert.deepEqual(displayHand.slice(0, 6).map(c => meldGroups.get(c.id)), [1, 1, 1, 2, 2, 2]);
    assert.equal(meldGroups.get('3S'), meldGroups.get('14S'));
    assert.deepEqual(selectHand(game, p, true, false).meldGroups, meldGroups);
    assert.deepEqual(p, before);
  }
});

test('Tiến Lên: combo classification covers singles, pairs, triples, straights, quads, and đôi thông', () => {
  assert.equal(classifyTienLenCombo(cards('3S'))?.type, 'single');
  assert.equal(classifyTienLenCombo(cards('7S', '7H'))?.type, 'pair');
  assert.equal(classifyTienLenCombo(cards('7S', '8H')), null);
  assert.equal(classifyTienLenCombo(cards('9S', '9C', '9D'))?.type, 'triple');
  assert.equal(classifyTienLenCombo(cards('AS', 'AC', 'AD', 'AH'))?.type, 'four');
  assert.equal(classifyTienLenCombo(cards('3S', '4C', '5D'))?.type, 'straight');
  // 2 cannot be in straight or đôi thông
  assert.equal(classifyTienLenCombo(cards('KS', 'AC', '2D')), null);
  assert.equal(classifyTienLenCombo(cards('2S', '3C', '4D')), null);
  assert.equal(classifyTienLenCombo(cards('3S', '3C', '4S', '4C', '5S', '5C'))?.type, '3pairs');
  assert.equal(classifyTienLenCombo(cards('3S', '3C', '4S', '4C', '5S', '5C', '6S', '6C'))?.type, '4pairs');
  assert.equal(classifyTienLenCombo(cards('KS', 'KC', 'AS', 'AC', '2S', '2C')), null);
});

test('Tiến Lên: chặt heo / bomb hierarchy', () => {
  const twoS = classifyTienLenCombo(cards('2S'));
  const twoH = classifyTienLenCombo(cards('2H'));
  const pair2 = classifyTienLenCombo(cards('2S', '2H'));
  const threePairs = classifyTienLenCombo(cards('3S', '3C', '4S', '4C', '5S', '5C'));
  const threePairsHigh = classifyTienLenCombo(cards('4S', '4C', '5S', '5C', '6S', '6C'));
  const four = classifyTienLenCombo(cards('7S', '7C', '7D', '7H'));
  const fourHigh = classifyTienLenCombo(cards('8S', '8C', '8D', '8H'));
  const fourPairs = classifyTienLenCombo(cards('3S', '3C', '4S', '4C', '5S', '5C', '6S', '6C'));

  assert.equal(canBeatTienLen(twoH, twoS), true);
  assert.equal(canBeatTienLen(twoS, twoH), false);
  // 3 đôi thông chặt 1 heo, KHÔNG chặt đôi heo hoặc tứ quý
  assert.equal(canBeatTienLen(threePairs, twoH), true);
  assert.equal(canBeatTienLen(threePairs, pair2), false);
  assert.equal(canBeatTienLen(threePairs, four), false);
  assert.equal(canBeatTienLen(threePairsHigh, threePairs), true);
  // Tứ quý chặt 1 heo, đôi heo, 3 đôi thông, tứ quý nhỏ hơn
  assert.equal(canBeatTienLen(four, twoH), true);
  assert.equal(canBeatTienLen(four, pair2), true);
  assert.equal(canBeatTienLen(four, threePairs), true);
  assert.equal(canBeatTienLen(fourHigh, four), true);
  // 4 đôi thông chặt 1 heo, đôi heo, 3 đôi thông, tứ quý
  assert.equal(canBeatTienLen(fourPairs, twoH), true);
  assert.equal(canBeatTienLen(fourPairs, pair2), true);
  assert.equal(canBeatTienLen(fourPairs, threePairs), true);
  assert.equal(canBeatTienLen(fourPairs, four), true);
});

test('Tiến Lên: first turn enforces 3♠ when dealt and zero-sum completion', () => {
  const gs = createGameState('tienlen', makePlayers(4), { betAmount: 100 });
  const starter = gs.players[gs.currentTurn];
  if (gs.mustIncludeCardId === '3S') {
    const non3S = starter.hand.find((card) => card.id !== '3S');
    assert.ok(non3S);
    const bad = applyAction(gs, starter.id, { type: 'play', cardIds: [non3S.id] });
    assert.equal(bad.ok, false);
    const passFirst = applyAction(gs, starter.id, { type: 'pass' });
    assert.equal(passFirst.ok, false);
  }
  let steps = 0;
  while (gs.phase !== 'gameover' && steps < 400) {
    const cur = gs.players[gs.currentTurn];
    const act = chooseBotAction(gs, cur.id);
    assert.ok(act, 'Bot must always produce a valid action');
    const res = applyAction(gs, cur.id, act);
    assert.equal(res.ok, true, `Action failed: ${res.ok ? '' : res.error}`);
    steps++;
  }
  assert.equal(gs.phase, 'gameover');
  assertZeroSum(gs, 'Tiến Lên');
});

test('Tiến Lên: findValidTienLenPlays respects mustIncludeCardId', () => {
  const hand = cards('3S', '3C', '4D', '5H', '9S');
  const plays = findValidTienLenPlays(hand, null, '3S');
  assert.ok(plays.length > 0);
  for (const p of plays) {
    assert.ok(p.cards.some((x) => x.id === '3S'), `Combo ${p.label} must include 3S`);
  }
});

test('Tiến Lên: complete combinations agree with all subsets, including alternate suits and forced leads', () => {
  const hand = cards('3S', '3C', '3D', '3H', '4C', '4H', '5S', '5C', '5H', '6C', '6D', '7H', '2D');
  const key = (cards: Card[]) => cards.map(c => c.id).join(',');
  const expected = new Set<string>();
  for (let mask = 1; mask < 1 << hand.length; mask++) {
    const combo = classifyTienLenCombo(hand.filter((_, i) => mask & (1 << i)));
    if (combo) expected.add(key(combo.cards));
  }
  const actual = findValidTienLenPlays(hand, null);
  assert.equal(actual.length, expected.size);
  assert.deepEqual(new Set(actual.map(p => key(p.cards))), expected);
  const forced = findValidTienLenPlays(hand, null, '3S');
  assert.deepEqual(forced, actual.filter(p => p.cards.some(c => c.id === '3S')));
  const previous = classifyTienLenCombo(cards('3S', '3C', '4S', '4D', '5S', '5D'));
  const replies = findValidTienLenPlays(cards('3D', '3H', '4C', '4H', '5C', '5H'), previous);
  assert.equal(replies[0]?.type, '3pairs');
});

test('Hints favor a clean finish, protect the remaining groups and cycle distinct strengths', () => {
  const g = tienLenDeal(['4S 4D 4H 5S 6S 7S 8S 10C', '3C 9D']);
  g.lastCombo = classifyTienLenCombo(cards('3D'));
  const hints = tienLenHints(g, g.players[0]);
  assert.equal(hints[0].cards[0].id, '10C'); // Leave a triple and a straight.
  assert.equal(new Set(hints.map(p => p.highVal)).size, hints.length);
  assert.ok(hints.every(p => canBeatTienLen(p, g.lastCombo)));
  assert.ok(hints.findIndex(p => p.cards[0].id === '4D') > hints.findIndex(p => p.cards[0].id === '8S'));
  const lead = tienLenDeal(['3S 3D 4D 5D 6D 2C', '7H 9C'], { forbidLastPig: true });
  lead.mustIncludeCardId = '3S';
  const options = tienLenHints(lead, lead.players[0]);
  assert.ok(options.length > 1);
  assert.ok(options.every(play => applyAction(structuredClone(lead), 'p0',
    { type: 'play', cardIds: play.cards.map(c => c.id) }).ok));
  const sam = samTable('AS 2S 3H 4C 5D', '6S 7D');
  startSam(sam);
  const choices = samHints(sam, sam.players[0]);
  assert.equal(choices[0].length, 5);
  assert.equal(new Set(choices.map(p => p.label)).size, choices.length);
  const unsafe = samTable('3H 3D 2C', '7D 8D');
  startSam(unsafe);
  assert.ok(!samHints(unsafe, unsafe.players[0]).some(p => p.type === 'pair'));
});

test('Tiến Lên: thối 2 & thối tứ quý penalty applied zero-sum on gameover', () => {
  // A random deal can end immediately, before the last play under test.
  const gs: GameStates['tienlen'] = {
    gameId: 'tienlen', phase: 'playing', betAmount: 100, currentTurn: 0,
    tienLenRules: normalizeTienLenRules(), pigQueue: [], pigTargets: [], settlements: [],
    log: '', results: null, lastCombo: null, lastPlayerIndex: null, mustIncludeCardId: null,
    trickHistory: [], playedCards: [], finishOrder: [], roundNumber: 1, bombEvent: null,
    players: makePlayers(2).map((player, seat) => ({
      ...player, seat, passed: false, finishedRank: null, delta: 0, statusText: '',
      hand: seat === 0 ? cards('KS') : cards('2H', '7S', '7C', '7D', '7H'),
    })),
  };
  const res = applyAction(gs, gs.players[0].id, { type: 'play', cardIds: ['13S'] });
  assert.equal(res.ok, true);
  assert.equal(gs.phase, 'gameover');
  // Base 1x (100) + heo đỏ 2x (200) + tứ quý 2x (200) = 500
  assert.equal(gs.players[0].delta, 500);
  assert.equal(gs.players[1].delta, -500);
  assert.ok(gs.results);
  assert.match(gs.results[1].handLabel, /Thối/i);
  assertZeroSum(gs, 'Tiến Lên thối');
});

test('Tiến Lên: Tới trắng (tứ quý 2, sảnh rồng, 5 đôi thông, 6 đôi) detected cleanly', () => {
  assert.equal(
    checkTienLenInstantWin(cards('2S', '2C', '2D', '2H', '3S', '4C', '5D', '6H', '7S', '8C', '9D', '10H', 'AS')),
    'Tứ quý Heo',
  );
  assert.equal(
    checkTienLenInstantWin(cards('3S', '4C', '5D', '6H', '7S', '8C', '9D', '10H', 'JS', 'QC', 'KD', 'AH', '2S')),
    'Sảnh rồng (3–2)',
  );
  assert.equal(
    checkTienLenInstantWin(cards('3S', '3C', '4S', '4C', '5S', '5C', '6S', '6C', '7S', '7C', '9D', 'JH', 'KS')),
    '5 đôi thông',
  );
  assert.equal(
    checkTienLenInstantWin(cards('3S', '3C', '5S', '5C', '7S', '7C', '9S', '9C', 'JS', 'JC', 'KS', 'KC', 'AD')),
    '6 đôi',
  );
  assert.equal(
    checkTienLenInstantWin(cards('3S', '4C', '5D', '7H', '8S', '9C', '10D', 'JH', 'QS', 'KC', 'AD', '2H', '3C')),
    null,
  );
});

/* ============================================================================
 * 2. PHỎM (TÁ LẢ)
 * ========================================================================== */

test('Phỏm: the optional fish comes from a separate deck and is public before play', t => {
  const off = createGameState('phom', makePlayers(4));
  assert.equal(off.fishCard, undefined);
  t.mock.method(Math, 'random', () => 3.5 / 52);
  const game = createGameState('phom', makePlayers(4), { phomFish: true });
  assert.deepEqual(game.fishCard, c('5S'));
  const deck = game.players.flatMap(p => p.hand).concat(game.stock);
  assert.equal(new Set(deck.map(c => c.id)).size, 52);
  assert.equal(deck.filter(c => c.r === 5).length, 4);
  for (const p of game.players) {
    const view = sanitizeStateForPlayer(game, p.id);
    assert.deepEqual(view.fishCard, game.fishCard);
    assert.equal(view.stockCount, 15);
    assert.ok(!view.stock && !view.settlements);
  }
});

test('Phỏm: each losing seat pays every top fish holder, preserving normal ranking', () => {
  const cases = [
    [[0, 0, 0, 0], [0, 0, 0, 0]],
    [[1, 1, 1, 1], [0, 0, 0, 0]],
    [[2, 1, 1, 0], [300, -100, -100, -100]],
    [[1, 3, 0, 0], [-200, 600, -200, -200]],
    [[0, 0, 4, 0], [-300, -300, 900, -300]],
    [[2, 2, 0, 0], [200, 200, -200, -200]],
    [[2, 2, 0], [100, 100, -200]],
    [[2, 2], [0, 0]],
  ];
  for (const [counts, expected] of cases) {
    const game = createGameState('phom', makePlayers(counts.length), { betAmount: 100 });
    const fish = cards('5S', '5C', '5D', '5H');
    const others = createDeck().filter(card => card.r !== 5);
    for (const p of game.players) {
      const n = counts[p.seat];
      p.hand = [...fish.splice(0, n), ...others.splice(0, 9 - n)];
    }
    game.stock = [];
    game.turnStep = 'draw_or_eat';
    const plain = structuredClone(game);
    game.fishCard = c('5H');
    for (const g of [plain, game]) {
      assert.ok(applyAction(g, 'p0', { type: 'draw' }).ok);
      assert.equal(g.phase, 'gameover');
      assertZeroSum(g);
      for (const p of g.players) {
        assert.equal(p.chips, 2000 + p.delta);
        assert.equal(g.results!.find(r => r.playerId === p.id)?.delta, p.delta);
      }
    }
    assert.deepEqual(game.players.map((p, i) => p.delta - plain.players[i].delta), expected);
    assert.deepEqual(game.results!.map(r => r.playerId), plain.results!.map(r => r.playerId));
    assert.deepEqual(sanitizeStateForPlayer(game, 'p1').settlements, game.settlements);
  }
});

test('Phỏm: an ù counts matching cards in melds, excluding the final discard', () => {
  const g = createGameState('phom', makePlayers(2), { betAmount: 250, phomFish: true });
  g.fishCard = c('5D');
  g.players[0].hand = cards('3S', '4S', '5S', '5C', '6C', '7C', '8S', '8D', '8H', '5H');
  g.players[1].hand = cards('5D', '3D', '2C', '3H', '7H', '10D', '9S', 'JS', 'KS');
  assert.ok(applyAction(g, 'p0', { type: 'discard', cardId: '5H' }).ok);
  assert.ok(g.players[0].isU);
  assert.deepEqual(g.players.map(p => p.delta), [1000, -1000]);
});

test('A signed table score carries over without limiting the betting stack', () => {
  const players = makePlayers(2, 0);
  players[0].chips = -500;
  players[1].chips = 500;
  for (const id of ['phom', 'lieng', 'to', 'poker'] as const) {
    const game = dealAtTable(id, players, { betAmount: 100 });
    assert.deepEqual(game.players.map(p => p.openingScore), [-500, 500]);
    if (id === 'phom') assert.deepEqual(game.players.map(p => p.chips), [-500, 500]);
    else assert.ok(game.players.every(p => p.chips > 0 && !p.allIn));
  }
  assert.deepEqual(players.map(p => p.chips), [-500, 500]);
});

test('A captured fish costs exactly three bets, including with progressive eats', () => {
  assert.equal(createGameState('tala', makePlayers(2), { phomFish: true }).fishCard, undefined);
  for (const game of ['phom', 'tala'] as const) {
    for (const phomProgressive of [true, false]) {
      for (const fish of ['8H', '5D', null]) {
        const g = createGameState(game, makePlayers(2), { betAmount: 250, phomProgressive });
        if (fish) g.fishCard = c(fish);
        g.turnStep = 'discard';
        g.currentTurn = 0;
        g.players[0].hand = cards('8S', '4C', '5H', '6S', 'JD', 'AD', 'QC', '9D', '3S', '7H');
        g.players[1].hand = cards('8H', '8D', '3C', '6H', 'KS', '2S', '10H', '5S', 'AC');
        assert.ok(applyAction(g, 'p0', { type: 'discard', cardId: c('8S').id }).ok);
        assert.deepEqual(g.players.map(p => p.delta), [0, 0]);
        const skipped = structuredClone(g);
        assert.ok(applyAction(skipped, 'p1', { type: 'draw' }).ok);
        assert.deepEqual(skipped.players.map(p => p.delta), [0, 0]);
        assert.ok(applyAction(g, 'p1', { type: 'eat' }).ok);
        const cost = game === 'phom' && fish === '8H' ? 750 : 250;
        assert.deepEqual(g.players.map(p => p.delta), [-cost, cost]);
        assert.equal(g.settlements?.[0].includes('Cá ×3'), game === 'phom' && fish === '8H');
      }
    }
  }
});

test('Phỏm bot keeps a fish unless high deadwood justifies discarding it', () => {
  const g = createGameState('phom', makePlayers(2));
  g.currentTurn = 1;
  g.turnStep = 'discard';
  g.fishCard = c('KH');
  g.players[1].hand = cards('KS', '5H', '3S', '6C', '6D', '6S', '2D', '4C', '9H', '9S');
  assert.notDeepEqual(chooseBotAction(g, 'p1'), { type: 'discard', cardId: c('KS').id });
  g.players[1].hand[1] = c('KD');
  const action = chooseBotAction(g, 'p1');
  assert.ok(action?.type === 'discard' && cards('KS', 'KD').some(c => c.id === action.cardId));
  g.fishCard = c('9D');
  g.players[1].discardCount = 3;
  g.players[1].hand = cards('4S', '5H', '3S', '6C', '6D', '6S', '2D', '4C', '9H', '9S');
  const last = chooseBotAction(g, 'p1');
  assert.ok(last?.type === 'discard' && !cards('9H', '9S').some(c => c.id === last.cardId));
});

test('Phỏm: the third eaten card counts once in a fish payout alongside ù đền', () => {
  const g = createGameState('phom', makePlayers(3), { phomFish: true, betAmount: 100 });
  g.fishCard = c('8H');
  g.turnStep = 'draw_or_eat';
  g.currentTurn = 1;
  g.players[0].hand = cards('4H', '6H', '7S', '9H', '9C', '9D', '10S', '10C', 'JD');
  g.players[1].hand = cards('3S', '3C', '3D', '5H', '5C', '5D', '8S', '8C', '2D');
  g.players[1].eaten = cards('3D', '5D');
  g.players[2].hand = cards('8D', '3H', '4D', '4S', '6D', '7D', '10D', 'JH', 'KD');
  g.players[0].discards = cards('8H');
  g.lastDiscard = { card: c('8H'), fromIndex: 0 };
  assert.ok(applyAction(g, 'p1', { type: 'eat' }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [-1100, 1300, -200]);
  assertZeroSum(g);
});

test('Phỏm and Tá Lả: three eats cost 1+2+3+4 with the option', () => {
  for (const gameId of ['phom', 'tala'] as const) {
    for (const phomProgressive of [true, false]) {
      const g = createGameState(gameId, makePlayers(4), { phomProgressive, betAmount: 100 });
      const [a, b] = g.players;
      b.hand = cards('3S', '3C', '5H', '5C', '8S', '8C', '2D', '6H', '9D');
      for (const [i, card] of cards('3D', '5D', '8H').entries()) {
        g.turnStep = 'draw_or_eat';
        g.currentTurn = 1;
        a.discards.push(card);
        a.discardCount++;
        g.lastDiscard = { card, fromIndex: 0 };
        assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
        const paid = (phomProgressive ? [1, 3, 10] : [1, 2, 12])[i] * 100;
        assert.deepEqual(g.players.map(p => p.delta), [-paid, paid, 0, 0]);
        if (i < 2) {
          assert.ok(applyAction(g, b.id, { type: 'discard', cardId: ['6H', '9D'][i] }).ok);
        }
      }
      assert.equal(g.phase, 'gameover');
      assert.equal(g.results?.[0].playerId, b.id);
      if (phomProgressive) assert.match(g.settlements!.at(-1)!, /Đền ×4.*400/);
    }
  }
});

test('Phỏm and Tá Lả: ù đền preserves both sides of earlier eats between the exempt seats', () => {
  for (const gameId of ['phom', 'tala'] as const) {
    for (const phomProgressive of [true, false]) {
      const g = createGameState(gameId, makePlayers(4), { phomProgressive, betAmount: 100 });
      const [a, b, third, fourth] = g.players;
      a.hand = cards('3D', '5D', '8H', '2H', '4H', '6C', '7D', '9H', 'JS', 'QD');
      b.hand = cards('3S', '3C', '5H', '5C', '8S', '8C', '2D', '6H', '9D');
      third.hand = cards('2C', '3H', '5S', '6D', 'QH', '8D', '9C', '10H', 'JD');
      fourth.hand = cards('7C', '7H', '4D', '4C', 'AS', 'KD', '2S', '6S', '10C');
      const draws = cards('10S', '4S', 'KH', '7S');
      const dealt = new Set([...g.players.flatMap(p => p.hand), ...draws].map(card => card.id));
      g.stock = [...createDeck().filter(card => !dealt.has(card.id)), ...draws];
      const discard = (id: string, card: string) =>
        assert.ok(applyAction(g, id, { type: 'discard', cardId: c(card).id }).ok);
      for (const [ab, bc, cd, da] of [['3D', '6H', '7S', 'AS'], ['5D', '9D', '4S', 'KD']]) {
        discard(a.id, ab);
        assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
        discard(b.id, bc);
        assert.ok(applyAction(g, third.id, { type: 'draw' }).ok);
        discard(third.id, cd);
        assert.ok(applyAction(g, fourth.id, { type: 'eat' }).ok);
        discard(fourth.id, da);
        assert.ok(applyAction(g, a.id, { type: 'draw' }).ok);
      }
      discard(a.id, '8H');
      assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
      assert.equal(g.phase, 'gameover');
      const expected = phomProgressive ? [-1000, 1000, -300, 300] : [-1200, 1200, -200, 200];
      for (const p of g.players) {
        const row = g.results!.find(r => r.playerId === p.id)!;
        assert.equal(row.delta, expected[p.seat]);
        assert.equal(p.chips, 2000 + row.delta);
        if (p === third || p === fourth) assert.equal(row.handLabel, 'Miễn tiền ù');
      }
      assertZeroSum(g);
    }
  }
});

test('Phỏm: eating an early discard transfers a spare card before anyone lays', () => {
  const g = createGameState('phom', makePlayers(3));
  const [a, b, c] = g.players;
  a.discards = cards('2C', '3D', '4H');
  b.discards = cards('3S', '4S', '7D');
  c.discards = cards('4C', '6C');
  g.players.forEach(p => { p.discardCount = p.discards.length; });
  g.lastDiscard = { fromIndex: 1, card: b.discards[2] };
  g.currentTurn = 2;
  g.turnStep = 'draw_or_eat';
  c.hand = cards('7S', '7C', '5H', '5D', '8S', '9C', '10D', 'JH', 'QS');
  assert.ok(applyAction(g, c.id, { type: 'eat' }).ok);
  assert.deepEqual(g.players.map(p => p.discardCount), [2, 3, 2]);
  assert.equal(b.discards.at(-1)!.id, '4H');
  assert.ok(applyAction(g, c.id, { type: 'discard', cardId: '12S' }).ok);
  assert.equal(g.currentTurn, 0);
  assert.ok(g.players.every(p => p.melds.length === 0));
});

test('Phỏm: the fourth discard exposes only melds, a captured chốt does not replay, fish count once', () => {
  const g = createGameState('phom', makePlayers(2), { betAmount: 100, phomFish: true });
  const [a, b] = g.players;
  g.fishCard = c('5H');
  a.hand = cards('5S', '5C', '5H', '2C', '4S', '7H', '9H', 'JD', 'KC', 'AD');
  b.hand = cards('7S', '7C', '5D', '8S', '9C', '10D', 'JH', 'QS', '3S');
  a.discards = cards('2S', '4D', '6C');
  b.discards = cards('2H', '4H', '6H');
  a.discardCount = b.discardCount = 3;
  assert.ok(applyAction(g, a.id, { type: 'discard', cardId: '7H' }).ok);
  const exposed = sanitizeStateForPlayer(g, b.id).players[0];
  assert.deepEqual(exposed.melds, [cards('5S', '5C', '5H')]);
  assert.ok(exposed.hand.length === 6 && exposed.hand.every(c => 'hidden' in c));
  assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
  assert.equal(a.discards.length, 3);
  assert.equal(a.discardCount, 4);
  assert.ok(applyAction(g, b.id, { type: 'discard', cardId: '12S' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(a.hand.length, 9);
  assert.equal(a.melds.length, 1);
  assert.ok(g.settlements?.some(line => line.includes('giữ 3 cá')));
  assertZeroSum(g);
});

test('Tá Lả: eating a chốt transfers one discard from the nearest completed seat clockwise', () => {
  for (const counts of [[4, 3, 4, 4], [4, 3, 3, 4], [4, 3, 3, 3]]) {
    const g = createGameState('tala', makePlayers(4));
    const [a, b, third, fourth] = g.players;
    a.discards = cards('2S', '4D', '6C', '7H');
    b.discards = cards('2H', '4H', '6H');
    third.discards = cards('2C', '4C', '3D', '9H').slice(0, counts[2]);
    fourth.discards = cards('2D', '4S', '3H', 'KH').slice(0, counts[3]);
    g.players.forEach((p, i) => { p.discardCount = counts[i]; });
    b.hand = cards('7S', '7C', '5H', '5D', '8S', '9C', '10D', 'JH', 'QS');
    g.lastDiscard = { card: c('7H'), fromIndex: 0 };
    g.currentTurn = 1;
    g.turnStep = 'draw_or_eat';
    assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
    const donor = counts[2] === 4 ? third : counts[3] === 4 ? fourth : a;
    assert.equal(donor.discardCount, 3);
    assert.equal(donor.discards.length, 3);
    assert.equal(a.discards.at(-1)?.id, donor === third ? '9H' : donor === fourth ? '13H' : '6C');
    assert.equal(g.currentTurn, 1);
    assert.ok(applyAction(g, b.id, { type: 'discard', cardId: '12S' }).ok);
    assert.equal(g.currentTurn, 2);
    assert.equal(g.turnStep, 'draw_or_eat');
    assert.equal(g.phase, 'playing');
    assertZeroSum(g);
  }
});

test('Tá Lả: a replay eat covering the last two cards wins without an impossible discard', () => {
  const g = createGameState('tala', makePlayers(2));
  const [a, b] = g.players;
  a.melds = [cards('8C', '9C', '10C'), cards('KS', 'KC', 'KD')];
  a.eaten = cards('8C');
  a.hand = cards('5C', '5D');
  a.discardCount = 3;
  b.discards = cards('2H', '4S', '6H', '5S');
  b.discardCount = 4;
  g.turnStep = 'draw_or_eat';
  g.lastDiscard = { card: c('5S'), fromIndex: 1 };
  assert.ok(applyAction(g, a.id, { type: 'eat' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(a.isU, true);
  assert.equal(a.melds.length, 3);
  assertZeroSum(g);
});

test('Tá Lả: exposed melds are public, sends are optional, validated and chainable on the final turn', () => {
  const g = createGameState('tala', makePlayers(2));
  const [a, b] = g.players;
  a.discardCount = b.discardCount = 3;
  a.hand = cards('4H', '5H', '6H', '3S', '3C', '3D', '2D', '8C', 'JS', 'KS');
  b.hand = cards('9S', '9D', '9C', '10S', '10D', '10C', '10H', '7H', '8H', 'QS');
  assert.ok(applyAction(g, a.id, { type: 'discard', cardId: '13S' }).ok);
  const view = sanitizeStateForPlayer(g, b.id);
  assert.equal(view.players[0].melds?.length, 2);
  assert.deepEqual(view.players[0].hand, Array(3).fill({ hidden: true }));
  g.turnStep = 'discard';
  assert.ok(applyAction(g, b.id, { type: 'discard', cardId: '12S' }).ok);
  assert.equal(g.turnStep, 'send');
  const skip = structuredClone(g);
  assert.ok(applyAction(skip, b.id, { type: 'finish_send' }).ok);
  assert.equal(skip.phase, 'gameover');
  assert.equal(skip.players[1].deadwood, 15);
  const meldIndex = a.melds.findIndex(m => m[0].s === 'H');
  const send = { type: 'send', cardId: '7H', targetId: a.id, meldIndex } as const;
  assert.ok(isPlayerAction(send));
  assert.ok(!isPlayerAction({ ...send, meldIndex: '0' }));
  assert.ok(!applyAction(g, a.id, send).ok);
  assert.ok(!applyAction(g, b.id, { ...send, targetId: b.id }).ok);
  assert.ok(!applyAction(g, b.id, { ...send, cardId: '8H' }).ok);
  assert.ok(!applyAction(g, b.id, { ...send, meldIndex: -1 }).ok);
  assert.ok(applyAction(g, b.id, send).ok);
  assert.ok(!applyAction(g, b.id, send).ok);
  assert.equal(g.turnStep, 'send');
  assert.ok(applyAction(g, b.id, { ...send, cardId: '8H' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.equal(a.melds[meldIndex].length, 5);
  assert.equal(b.deadwood, 0);
  assert.equal(b.isU, true);
  assertZeroSum(g);
});

test('Phỏm: meld validation and ace-low / ace-high runs', () => {
  assert.equal(isPhomMeld(cards('7S', '7C', '7D')), true);
  assert.equal(isPhomMeld(cards('7S', '7C', '7D', '7H')), true);
  assert.equal(isPhomMeld(cards('AS', '2S', '3S')), true);
  assert.equal(isPhomMeld(cards('QS', 'KS', 'AS')), true);
  assert.equal(isPhomMeld(cards('KS', 'AS', '2S')), false);
  assert.equal(isPhomMeld(cards('3S', '4S', '5H')), false);
  assert.equal(isPhomMeld(cards('3S', '4S')), false);
});

test('Phỏm: eating card respects already eaten cards (no conflicting shared meld)', () => {
  // Hand has 5H, 6H, 7S, 7D. Player already ate 7H (can only form 1 meld using 7H!).
  // Now 7C is discarded: can eat 7C because [7S,7D,7C] is valid and wait—where does 7H go? [5H,6H,7H]!
  assert.equal(canEatForPhom(cards('5H', '6H', '7H', '7S', '7D'), c('7C'), cards('7H')), true);
  // Extending the same run would put two eaten cards into one meld.
  assert.equal(canEatForPhom(cards('5H', '6H', '7H', '9D'), c('8H'), cards('7H')), false);
  // Hand has 4H, 5H, 6H (ate 5H), plus 9S. Discarding 5C cannot coexist with keeping 5H in a separate meld!
  assert.equal(canEatForPhom(cards('4H', '5H', '6H', '9S'), c('5C'), cards('5H')), false);
});

test('Phỏm and Tá Lả require separate melds when eating, discarding and scoring', () => {
  const eaten = cards('5H', '6H');
  const legal = cards('3H', '4H', '5H', '6H', '6C', '6D', '7H');
  const best = findBestPhomPartition(legal, eaten);
  assert.equal(best.melds.length, 2);
  assert.deepEqual(best.deadwoodCards, cards('7H'));
  for (const id of ['phom', 'tala'] as const) {
    const g = createGameState(id, makePlayers(2));
    const [a, b] = g.players;
    g.currentTurn = 1;
    g.turnStep = 'draw_or_eat';
    a.discards = cards('6H');
    g.lastDiscard = { card: c('6H'), fromIndex: 0 };
    b.hand = cards('3H', '4H', '5H', '2S', '5D', '8C', '9S', '10D', 'QC');
    b.eaten = cards('5H');
    assert.equal(applyAction(g, b.id, { type: 'eat' }).ok, false);
    assert.equal(b.delta, 0);
    b.hand = cards('3H', '4H', '5H', '6C', '6D', '7H', '9S', '10D', 'QC');
    assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
    assert.equal(applyAction(g, b.id, { type: 'discard', cardId: '6C' }).ok, false);
    assert.ok(applyAction(g, b.id, { type: 'discard', cardId: '7H' }).ok);
  }
});

test('Phỏm and Tá Lả break equal scores by actual lay order after an eat', () => {
  for (const id of ['phom', 'tala'] as const) {
    const g = createGameState(id, makePlayers(2), { betAmount: 100 });
    const [a, b] = g.players;
    a.hand = cards('5H', '8S', '8D', '8C', '10S', '10D', '10C', '3D', '6C', 'QS');
    b.hand = cards('3H', '4H', '9S', '9D', '9C', '3S', '6D', 'QC', '2H');
    const draws = cards('2S', '2C', '2D', '7S', '7C', '7D', '7H');
    const dealt = new Set([...a.hand, ...b.hand, ...draws].map(card => card.id));
    g.stock = [...createDeck().filter(card => !dealt.has(card.id)), ...draws.slice().reverse()];
    assert.ok(applyAction(g, a.id, { type: 'discard', cardId: '5H' }).ok);
    assert.ok(applyAction(g, b.id, { type: 'eat' }).ok);
    assert.ok(applyAction(g, b.id, { type: 'discard', cardId: '2H' }).ok);
    for (const [i, card] of draws.entries()) {
      const p = g.players[i % 2];
      assert.ok(applyAction(g, p.id, { type: 'draw' }).ok);
      assert.ok(applyAction(g, p.id, { type: 'discard', cardId: card.id }).ok);
    }
    assert.deepEqual(g.players.map(p => p.deadwood), [21, 21]);
    assert.equal(g.results?.[0].playerId, b.id);
    assert.deepEqual(g.players.map(p => p.delta), [-200, 200]);
  }
});

test('Phỏm and Tá Lả: two móm hands are ordered by first lay, including after replay', () => {
  for (const id of ['phom', 'tala'] as const) {
    const g = createGameState(id, makePlayers(2));
    const [a, b] = g.players;
    g.layOrder = [1];
    if (id === 'tala') g.layOrder.push(0);
    b.discardCount = 4;
    b.hand = cards('KS', 'QH', 'JC', '10D', '9S', '8H', '7C', '6D', '5S');
    a.discardCount = 3;
    a.hand = cards('2S', '2H', '3C', '3D', '4S', '4H', '5C', '5D', '6S', '7D');
    assert.ok(applyAction(g, a.id, { type: 'discard', cardId: '7D' }).ok);
    assert.ok(a.isMom && b.isMom && a.deadwood < b.deadwood);
    assert.deepEqual(g.layOrder, [1, 0]);
    assert.equal(g.results?.[0].playerId, b.id);
  }
});

test('Phỏm: partition detects Ù and Móm accurately', () => {
  const uHand = cards('3S', '3C', '3D', '5H', '6H', '7H', '9S', '9C', '9D');
  const uRes = findBestPhomPartition(uHand);
  assert.equal(uRes.isU, true);
  assert.equal(uRes.points, 0);
  assert.equal(uRes.melds.length, 3);

  const momHand = cards('2S', '4C', '6D', '8H', '10S', 'QC', 'KD', '3H', '7S');
  const momRes = findBestPhomPartition(momHand);
  assert.equal(momRes.isMom, true);
  assert.equal(momRes.melds.length, 0);
});

test('Phỏm: an early eat with no replacement leaves an open discard slot', () => {
  const gs = createGameState('phom', makePlayers(2), { betAmount: 100 });
  gs.players[0].hand = cards('7H', '2S', '4C', '6D', '9S', '10C', 'JD', 'QH', 'KS', '3D');
  gs.players[1].hand = cards('7S', '7C', '3H', '5D', '8S', '9C', '10D', 'JH', 'QS');
  assert.equal(applyAction(gs, 'p0', { type: 'discard', cardId: '7H' }).ok, true);
  assert.equal(applyAction(gs, 'p1', { type: 'eat' }).ok, true);
  assert.equal(gs.players[0].discards.length, 0);
  assert.equal(gs.players[0].discardCount, 0);
  // Cannot discard the eaten card back
  const illegalDiscard = applyAction(gs, 'p1', { type: 'discard', cardId: '7H' });
  assert.equal(illegalDiscard.ok, false);
});

test('Phỏm: eating 3rd card triggers immediate Ù đền zero-sum', () => {
  const gs = createGameState('phom', makePlayers(3), { betAmount: 100 });
  gs.turnStep = 'draw_or_eat';
  gs.currentTurn = 1;
  gs.players[1].hand = cards('3S', '3C', '3D', '5H', '5C', '5D', '8S', '8C', '2D');
  gs.players[1].eaten = cards('3D', '5D');
  gs.players[0].discards = cards('8H');
  gs.lastDiscard = { card: c('8H'), fromIndex: 0 };
  const res = applyAction(gs, 'p1', { type: 'eat' });
  assert.equal(res.ok, true);
  assert.equal(gs.phase, 'gameover');
  assert.equal(gs.players[1].isU, true);
  assert.match(gs.log, /đền/i);
  assertZeroSum(gs, 'Phỏm Ù đền');
});

test('Phỏm: auto-play finishes 4P game cleanly zero-sum', () => {
  const gs = createGameState('phom', makePlayers(4), { betAmount: 100 });
  let steps = 0;
  while (gs.phase !== 'gameover' && steps < 200) {
    const cur = gs.players[gs.currentTurn];
    const act = chooseBotAction(gs, cur.id);
    assert.ok(act);
    const res = applyAction(gs, cur.id, act);
    assert.equal(res.ok, true, `Phỏm failed: ${res.ok ? '' : res.error}`);
    steps++;
  }
  assert.equal(gs.phase, 'gameover');
  assertZeroSum(gs, 'Phỏm 4P');
});

/* ============================================================================
 * 3. MẬU BINH (XẬP XÁM)
 * ========================================================================== */

test('Mậu Binh: validates non-foul vs foul and duplicate cardId rejection', () => {
  const valid = cards(
    '2S', '5C', '9D',               // top: high card 9
    '4S', '4C', '8D', 'JH', 'KS',   // mid: pair 4
    '7S', '7C', '7D', 'QC', 'QS',   // bot: full house 7-Q
  );
  assert.equal(validateBinhArrangement(valid).isFoul, false);

  const foul = cards(
    'AS', 'AC', 'AD',               // top: triple A
    '4S', '4C', '8D', 'JH', 'KS',   // mid: pair 4
    '2S', '5C', '7D', '9H', 'JS',   // bot: high card J
  );
  assert.equal(validateBinhArrangement(foul).isFoul, true);

  // Duplicate card IDs in submit must be rejected (security/integrity bug fix)
  const gs = createGameState('binh', makePlayers(2), { betAmount: 100 });
  const dupId = gs.players[0].hand[0].id;
  const dupRes = applyAction(gs, 'p0', { type: 'submit', cardIds: Array(13).fill(dupId) });
  assert.equal(dupRes.ok, false);
});

test('Mậu Binh: special hands compare properly & higher special beats lower special', () => {
  const gs = createGameState('binh', makePlayers(2), { betAmount: 100 });
  // P0 = Sảnh rồng (13 distinct ranks), P1 = Lục phé bôn (6 pairs)
  gs.players[0].hand = cards('2S', '3C', '4D', '5H', '6S', '7C', '8D', '9H', '10S', 'JC', 'QD', 'KH', 'AS');
  gs.players[1].hand = cards('2S', '2C', '3S', '3C', '4S', '4C', '5S', '5C', '6S', '6C', '7S', '7C', '9D');
  applyAction(gs, 'p0', { type: 'submit' });
  applyAction(gs, 'p1', { type: 'submit' });
  assert.equal(gs.phase, 'gameover');
  assert.equal(gs.players[1].special?.name, '6 đôi (Lục phé bôn)');
  assert.equal(gs.players[0].delta > gs.players[1].delta, true, 'Sảnh rồng must beat Lục phé bôn');
  assert.equal(gs.binhPairs?.[0].units, 8);
  assert.equal(gs.binhPairs?.[0].rows, undefined);
  assertZeroSum(gs, 'Mậu Binh special vs special');
});

test('Mậu Binh: auto and manual submissions recognize three flushes or straights only in the chosen split', () => {
  for (const [name, deal] of [
    ['3 thùng', '2C 5C 8C 3H 4H 6H 9H QH 2S 4S 7S 10S AS'],
    ['3 sảnh', 'AS 2C 3D 4C 5H 6D 7S 8C 7H 8D 9S 10H JC'],
  ]) {
    const g = createGameState('binh', makePlayers(2), { betAmount: 100 });
    const hand = cards(...deal.split(' '));
    const player = g.players[0];
    player.hand = hand.slice().reverse();
    assert.ok(applyAction(g, player.id, { type: 'auto' }).ok);
    assert.equal(checkBinhSpecial(player.hand)?.name, name);
    assert.equal(sanitizeStateForPlayer(g, player.id).players[0].special?.name, name);
    assert.equal(sanitizeStateForPlayer(g, 'p1').players[0].special, undefined);
    assert.ok(applyAction(g, player.id, { type: 'swap', i: 0, j: 4 }).ok);
    assert.equal(checkBinhSpecial(player.hand), null);
    assert.equal(sanitizeStateForPlayer(g, player.id).players[0].special, undefined);
    assert.ok(applyAction(g, player.id, { type: 'submit', cardIds: hand.map(c => c.id) }).ok);
    g.players[1].hand = cards('3C', '5D', 'KH', '2D', '2H', '4D', '9C', 'AC', '7C', '7D', '10D', '10C', 'QS');
    assert.ok(applyAction(g, 'p1', { type: 'submit' }).ok);
    assert.equal(player.special?.name, name);
    assert.deepEqual(g.players.map(p => p.delta), [300, -300]);
    assert.equal(g.binhPairs?.[0].rows, undefined);
  }
});

test('Mậu Binh: a four of a kind counts as two of the six pairs', () => {
  const hand = cards('2S', '2C', '2D', '2H', '3S', '3C', '4S', '4C', '5D', '5H', '6S', '6C', '9D');
  assert.equal(checkBinhSpecial(hand)?.bonus, 4);
});

test('Mậu Binh: only the winning row earns its multiplier, then add the sweep once', () => {
  const ordinary = '3C 5H KH 2S 2D 4H 9C AC 7S 7C 10S 10D QS';
  const cases = [
    // Hands and signed comparisons follow display order, chi 3, 2, 1.
    { a: '2C 9H AH 8S 8C 8D 8H KC 3D 4D 5D 6D 7D', b: ordinary, rows: [1, 16, 10], sweep: 3 },
    { a: ordinary, b: '6C 6D 6H 8C 8D 8H 4C 4D JS JC JD JH AD', rows: [-6, -4, -8], sweep: -3 },
    // The smaller straight flush loses. The equal royal flushes cancel.
    { a: '2H 4H 8C 3D 4D 5D 6D 7D 10C JC QC KC AC',
      b: '2S 4S 8D 2C 3C 4C 5C 6C 10H JH QH KH AH', rows: [0, 20, 0], sweep: 0 },
    // A three of a kind in chi 2 and a full house in chi 1 pay ordinary units.
    { a: '2C 4S 5S 8C 8D 8H 9S 4D JS JC JD 6C 6H', b: ordinary, rows: [-1, 1, 1], sweep: 0 },
  ];
  for (const { a, b, rows, sweep } of cases) {
    const gs = createGameState('binh', makePlayers(2), { betAmount: 100 });
    assert.equal(new Set((a + ' ' + b).split(' ')).size, 26);
    gs.players.forEach((player, i) => {
      player.special = null;
      player.hand = cards(...(i ? b : a).split(' '));
      assert.ok(applyAction(gs, player.id, { type: 'submit' }).ok);
    });
    const units = rows.reduce((sum, n) => sum + n, sweep);
    assert.deepEqual(gs.binhPairs, [{ first: 'p0', second: 'p1', rows, sweep, units }]);
    assert.equal(gs.players[0].delta, units * 100);
    assertZeroSum(gs, 'Mậu Binh chi bonuses');
  }
});

test('Mậu Binh: auto builds chi 1 first, then chi 2, then chi 3', () => {
  // Breaking the straight flush could make two full houses (66644 and 22233).
  const run = cards('2S', '3S', '4S', '5S', '6S', '2D', '2H', '6C', '6H', '9H', '9S', '3D', '4C');
  const first = validateBinhArrangement(autoArrangeBinh(run));
  assert.deepEqual([first.bot.cat, first.mid.cat, first.top.cat], [8, 2, 1]);
  assert.deepEqual(first.mid.kickers.slice(0, 2), [9, 6]);

  const game = createGameState('binh', makePlayers(2));
  const me = game.players[0];
  me.hand = cards('2C', '2D', '5S', '5D', '5H', '8C', '8D', '8H', 'QS', 'QC', 'QH', 'KS', 'AD');
  me.special = null;
  assert.ok(applyAction(game, me.id, { type: 'auto' }).ok);
  const { top, mid, bot, isFoul } = validateBinhArrangement(me.hand);
  assert.ok(!isFoul);
  assert.deepEqual([top.cat, mid.cat, bot.cat], [0, 6, 6]);
  assert.deepEqual([mid.kickers[0], bot.kickers[0]], [8, 12]);
});

test('Mậu Binh: high-card chi 3 takes A K Q from the spare cards of both five-card rows', () => {
  const deal = cards('3C', '6H', '9S', '2S', '2D', 'JC', 'QH', 'KD', '5C', '5H', '8S', '8D', 'AS');
  const suggestions = binhArrangements(deal).map(validateBinhArrangement);
  assert.equal(suggestions[0].bot.cat, 2);
  const highCard = suggestions.filter(({ top }) => top.cat === 0);
  // Reassigning the pairs gives a new suggestion. Shuffling spare cards does not.
  assert.deepEqual(highCard.map(({ bot, mid }) => [...bot.kickers.slice(0, 2), mid.kickers[0]]),
    [[8, 5, 2], [8, 2, 5], [5, 2, 8]]);
  for (const { bot, mid, top, isFoul } of highCard) {
    assert.ok(!isFoul);
    assert.deepEqual([bot.cat, mid.cat], [2, 1]);
    assert.deepEqual(top.kickers, [14, 13, 12]);
  }
});

test('Mậu Binh: deterministic shortlist, full bonus rows, no repeats or disclosure before submit', () => {
  const gs = createGameState('binh', makePlayers(2));
  const player = gs.players[0];
  const deal = cards('6C','6D','6H','8C','8D','8H','4C','4D','JS','JC','JD','JH','AD');
  player.hand = deal.slice().reverse();
  player.special = null;
  const choices = binhArrangements(deal);
  assert.deepEqual(binhArrangements(player.hand), choices);
  assert.ok(choices.length >= 2);
  const best = validateBinhArrangement(choices[0]);
  assert.deepEqual([best.top.cat, best.mid.cat, best.bot.cat], [3, 6, 7]);
  const seen = new Set<string>();
  startTurn(gs, 0);
  for (let i = 0; i <= choices.length; i++) {
    assert.ok(playTurn(gs, 'p0', { type: 'auto' }, 1000 * i).ok);
    assert.equal(gs.turnEndsAt, 45000);
    const { top, mid, bot, isFoul } = validateBinhArrangement(player.hand);
    assert.ok(!isFoul);
    assert.deepEqual(new Set(player.hand.map(c => c.id)), new Set(deal.map(c => c.id)));
    const signature = [top, mid, bot].map(e => e.score).join('/');
    if (i < choices.length) assert.ok(!seen.has(signature));
    else assert.equal(signature, [...seen][0]);
    seen.add(signature);
    assert.deepEqual(sanitizeStateForPlayer(gs, 'p0').players[0].binhHint, player.binhHint);
    assert.equal(sanitizeStateForPlayer(gs, 'p1').players[0].binhHint, undefined);
    assert.deepEqual(player.hand, choices[i % choices.length]);
  }
  assert.ok(applyAction(gs, 'p0', { type: 'swap', i: 0, j: 1 }).ok);
  assert.equal(player.binhHint, undefined);
  assert.ok(applyAction(gs, 'p0', { type: 'auto' }).ok);
  assert.deepEqual(player.hand, choices[1]);
});

test('Mậu Binh: autoArrangeBinh avoids foul across 30 random hands', () => {
  for (let i = 0; i < 30; i++) {
    const gs = createGameState('binh', makePlayers(2), { betAmount: 100 });
    const arranged = autoArrangeBinh(gs.players[0].hand);
    assert.equal(arranged.length, 13);
    assert.equal(validateBinhArrangement(arranged).isFoul, false);
  }
});

/* ============================================================================
 * 4. LIÊNG
 * ========================================================================== */

test('Liêng: hand ranking (Sáp > Liêng QKA > Liêng A23 > Ảnh > Điểm)', () => {
  const sap2 = evaluateLiengHand(cards('2S', '2C', '2D'));
  const liengQKA = evaluateLiengHand(cards('QS', 'KC', 'AD'));
  const lieng234 = evaluateLiengHand(cards('2S', '3C', '4D'));
  const liengA23 = evaluateLiengHand(cards('AS', '2C', '3D'));
  const anh = evaluateLiengHand(cards('JS', 'JC', 'QD')); // non-consecutive 3 Tây -> Ảnh
  const liengJQk = evaluateLiengHand(cards('JS', 'QD', 'KH'));
  const ninePts = evaluateLiengHand(cards('4S', '5C', 'KD'));
  const bu = evaluateLiengHand(cards('2S', '8C', 'KD'));

  assert.ok(sap2.score > liengQKA.score);
  assert.ok(liengQKA.score > liengJQk.score);
  assert.ok(liengJQk.score > lieng234.score);
  assert.ok(liengQKA.score > lieng234.score);
  assert.ok(lieng234.score > liengA23.score);
  assert.ok(liengA23.score > anh.score);
  assert.ok(anh.score > ninePts.score);
  assert.ok(ninePts.score > bu.score);
  // Suit order in Liêng: Rô (D) > Cơ (H) > Tép (C) > Bích (S)
  assert.ok(evaluateLiengHand(cards('4S', '5S', 'KD')).score > evaluateLiengHand(cards('4S', '5S', 'KH')).score);
});

test('Liêng: short-stack all-in uses side pot settlement (zero-sum, no unfair jackpot)', () => {
  const players = [
    { id: 'p0', name: 'Short', chips: 200, isBot: false },
    { id: 'p1', name: 'Deep1', chips: 1000, isBot: true },
    { id: 'p2', name: 'Deep2', chips: 1000, isBot: true },
  ];
  const gs = createGameState('lieng', players, { betAmount: 100 });
  // Force hands: p0 = Sáp A (best), p1 = Sáp K (2nd), p2 = Bù (worst)
  gs.players[0].hand = cards('AS', 'AC', 'AD');
  gs.players[1].hand = cards('KS', 'KC', 'KD');
  gs.players[2].hand = cards('2S', '8C', '10D');
  // p0 all-in for total 200
  assert.equal(applyAction(gs, 'p0', { type: 'allin' }).ok, true);
  // p1 raises to 500
  assert.equal(applyAction(gs, 'p1', { type: 'raise', amount: 300 }).ok, true);
  // p2 calls 500
  assert.equal(applyAction(gs, 'p2', { type: 'call' }).ok, true);
  assert.equal(gs.phase, 'gameover');
  // Main pot = 200 * 3 = 600 -> p0 wins (net +400)
  // Side pot = 300 * 2 = 600 -> p1 wins (net +600 - 500 = +100)
  // p2 loses 500 (net -500)
  assert.equal(gs.players[0].delta, 400);
  assert.equal(gs.players[1].delta, 100);
  assert.equal(gs.players[2].delta, -500);
  assertZeroSum(gs, 'Liêng side pot');
});

/* ============================================================================
 * 5. BÀI CÀO
 * ========================================================================== */

test('Bài Cào: Ba Tây beats 9 nút, A=1, 10/J/Q/K=0, invalid flip_one rejected', () => {
  const baTay = evaluateCaoHand(cards('JS', 'QC', 'KD'));
  const nine = evaluateCaoHand(cards('AS', '8C', '10D'));
  const bu = evaluateCaoHand(cards('5S', '5C', 'QD'));
  assert.ok(baTay.isBaTay);
  assert.ok(baTay.score > nine.score);
  assert.equal(nine.pts, 9);
  assert.equal(bu.pts, 0);

  const gs = createGameState('cao', makePlayers(2), { betAmount: 100 });
  assert.equal(applyAction(gs, 'p0', { type: 'flip_one', cardIndex: 9 }).ok, false);
  assert.equal(applyAction(gs, 'p0', { type: 'flip_one', cardIndex: -1 }).ok, false);
  assert.equal(applyAction(gs, 'p0', { type: 'reveal_all' }).ok, true);
  assert.equal(applyAction(gs, 'p0', { type: 'flip_one', cardIndex: 0 }).ok, false);
  assert.equal(applyAction(gs, 'p1', { type: 'reveal_all' }).ok, true);
  assert.equal(gs.phase, 'gameover');
  assertZeroSum(gs, 'Bài Cào');
});

/* ============================================================================
 * 6. XÌ TỐ (5 LÁ)
 * ========================================================================== */

test('Xì Tố: evaluatePokerHand orders all 9 categories and wheel straight A-2-3-4-5', () => {
  const sf = evaluatePokerHand(cards('10S', 'JS', 'QS', 'KS', 'AS'));
  const four = evaluatePokerHand(cards('9S', '9C', '9D', '9H', '2S'));
  const fh = evaluatePokerHand(cards('8S', '8C', '8D', '3S', '3C'));
  const fl = evaluatePokerHand(cards('2H', '5H', '7H', '9H', 'KH'));
  const st = evaluatePokerHand(cards('AS', '2C', '3D', '4H', '5S'));
  const tr = evaluatePokerHand(cards('6S', '6C', '6D', '2H', 'KS'));
  const tp = evaluatePokerHand(cards('5S', '5C', '2D', '2H', 'AS'));
  const pa = evaluatePokerHand(cards('4S', '4C', '7D', '9H', 'KS'));
  const hc = evaluatePokerHand(cards('2S', '4C', '6D', '8H', 'AS'));
  assert.ok(sf.score > four.score);
  assert.ok(four.score > fh.score);
  assert.ok(fh.score > fl.score);
  assert.ok(fl.score > st.score);
  assert.ok(st.score > tr.score);
  assert.ok(tr.score > tp.score);
  assert.ok(tp.score > pa.score);
  assert.ok(pa.score > hc.score);
});

test('Xì Tố: short-stack all-in settles main & side pots fairly zero-sum', () => {
  const players = [
    { id: 'p0', name: 'Short', chips: 200, isBot: false },
    { id: 'p1', name: 'Deep1', chips: 1000, isBot: true },
    { id: 'p2', name: 'Deep2', chips: 1000, isBot: true },
  ];
  const gs = createGameState('to', players, { betAmount: 100 });
  gs.street = 5;
  gs.currentBet = 0;
  gs.currentTurn = 0;
  gs.players[0].hand = cards('AS', 'AC', 'AD', 'AH', '2S'); // quads A (best)
  gs.players[1].hand = cards('KS', 'KC', 'KD', 'KH', '2C'); // quads K (2nd)
  gs.players[2].hand = cards('2D', '4H', '6S', '8C', '10D'); // high card
  gs.players.forEach((p) => { p.acted = false; p.roundBet = 0; });
  assert.equal(applyAction(gs, 'p0', { type: 'allin' }).ok, true);
  assert.equal(applyAction(gs, 'p1', { type: 'raise', amount: 300 }).ok, true);
  assert.equal(applyAction(gs, 'p2', { type: 'call' }).ok, true);
  assert.equal(gs.phase, 'gameover');
  assert.equal(gs.players[0].delta, 400);
  assert.equal(gs.players[1].delta, 100);
  assert.equal(gs.players[2].delta, -500);
  assertZeroSum(gs, 'Xì Tố side pot');
});

test('Xì Tố: sanitizeStateForPlayer hides hole card (index 0) and reveals face-up cards', () => {
  const gs = createGameState('to', makePlayers(3), { betAmount: 100 });
  const snap = sanitizeStateForPlayer(gs, 'p0');
  assert.equal('hidden' in snap.players[0].hand[0], false);
  assert.equal('hidden' in snap.players[1].hand[0], true);
  assert.equal('hidden' in snap.players[1].hand[1], false);
});

/* ============================================================================
 * 7. XÌ DÁCH
 * ========================================================================== */

test('Xì Dách: Xì Bàng > Xì Dách > Ngũ Linh (smaller wins) > normal & Ace picks lowest for Ngũ Linh', () => {
  const xb = evaluateXiDachHand(cards('AS', 'AC'));
  const xd = evaluateXiDachHand(cards('AS', 'KC'));
  const nlLow = evaluateXiDachHand(cards('AS', '2C', '3D', '4H', '2S')); // A=1 -> 12 (NOT 21!)
  const nlHigh = evaluateXiDachHand(cards('3S', '4C', '5D', '4H', '5S')); // 21
  const n21 = evaluateXiDachHand(cards('7S', '7C', '7D'));
  const bust = evaluateXiDachHand(cards('10S', '8C', '5D'));

  assert.equal(xb.type, 'xibang');
  assert.equal(xd.type, 'xidach');
  assert.equal(nlLow.type, 'ngulinh');
  assert.equal(nlLow.score, 12, 'Ngũ Linh with Ace must pick smallest valid sum <= 21');
  assert.equal(nlHigh.score, 21);
  assert.ok(xb.rank > xd.rank);
  assert.ok(xd.rank > nlLow.rank);
  assert.ok(nlLow.rank > n21.rank);
  assert.equal(bust.type, 'bust');
});

test('Xì Dách: the dealer may stand at 15, the player must draw, and each hand settles separately', () => {
  const g = createGameState('xidach', makePlayers(4), { betAmount: 100, dealerIndex: 0 });
  const [dealer, low, natural, bust] = g.players;
  dealer.hand = cards('8C', '7D');
  low.hand = cards('8D', '7C');
  natural.hand = cards('AS', 'AD');
  bust.hand = cards('10C', '6S');
  g.deck = cards('9C', '2H');
  assert.equal(selectXiDachActions(low, true).canStand, false);
  assert.equal(applyAction(g, low.id, { type: 'stand' }).ok, false);
  assert.ok(applyAction(g, low.id, { type: 'hit' }).ok);
  assert.ok(applyAction(g, low.id, { type: 'stand' }).ok);
  assert.equal(selectXiDachActions(natural, true).canHit, false);
  assert.equal(applyAction(g, natural.id, { type: 'hit' }).ok, false);
  assert.ok(applyAction(g, natural.id, { type: 'stand' }).ok);
  assert.ok(applyAction(g, bust.id, { type: 'hit' }).ok);
  assert.equal(g.currentTurn, dealer.seat);
  assert.equal(selectXiDachActions(dealer, true).canStand, true);
  assert.ok(applyAction(g, dealer.id, { type: 'stand' }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [-200, 100, 200, -100]);
});

test('Xì Dách: blocks hitting when holding Xì Dách or Xì Bàng and settles zero-sum', () => {
  const gs = createGameState('xidach', makePlayers(2), { betAmount: 100, dealerIndex: 1 });
  gs.players[0].hand = cards('AS', 'KH'); // Xì Dách
  gs.players[1].hand = cards('10S', '8C'); // 18
  gs.currentTurn = 0;
  const badHit = applyAction(gs, 'p0', { type: 'hit' });
  assert.equal(badHit.ok, false);
  assert.equal(applyAction(gs, 'p0', { type: 'stand' }).ok, true);
  assert.equal(applyAction(gs, 'p1', { type: 'stand' }).ok, true);
  assert.equal(gs.phase, 'gameover');
  assert.equal(gs.players[0].delta, 200);
  assert.equal(gs.players[1].delta, -200);
  assertZeroSum(gs, 'Xì Dách');
});

function samTable(...hands: string[]) {
  const game = createGameState('sam', makePlayers(hands.length), {
    samInstantWin: false, samOpenerId: 'p0', betAmount: 100,
  });
  game.players.forEach((p, seat) => { p.hand = cards(...hands[seat].split(' ')); });
  return game;
}

function startSam(game: GameStates['sam']) {
  for (const p of game.players) assert.ok(applyAction(game, p.id, { type: 'skip_sam' }).ok);
  assert.equal(game.currentTurn, 0);
  assert.equal(game.phase, 'playing');
}

function samPlay(game: GameStates['sam'], seat: number, ...ids: string[]) {
  assert.ok(applyAction(game, 'p' + seat, { type: 'play', cardIds: cards(...ids).map(c => c.id) }).ok);
}

test('Sâm: equal ranks tie, runs can start with A or 2 and quads only chop a single two', () => {
  const combo = (...ids: string[]) => classifySam(cards(...ids));
  assert.ok(!canBeatSam(combo('9H'), combo('9S')));
  assert.ok(!canBeatSam(combo('5H', '5D'), combo('5S', '5C')));
  assert.ok(canBeatSam(combo('2S'), combo('AH')));
  assert.ok(canBeatSam(combo('2S', '3C', '4H'), combo('AS', '2H', '3D')));
  assert.ok(canBeatSam(combo('QS', 'KC', 'AH'), combo('JS', 'QH', 'KD')));
  assert.equal(combo('KS', 'AC', '2C'), null);
  assert.equal(combo('3C', '3S', '4H', '4S', '5D', '5H'), null);
  const quad = combo('3S', '3C', '3D', '3H');
  assert.ok(canBeatSam(quad, combo('2H')));
  assert.ok(!canBeatSam(quad, combo('2H', '2S')));
  assert.ok(!canBeatSam(combo('3S', '4C', '5H', '6S'), combo('AS', '2H', '3D')));
  const runs = samPlays(cards('3D', 'AH', '2C', '4D'), null).filter(x => x.type === 'straight');
  assert.equal(runs.length, 3);
});

test('Sâm: optional instant wins, opener, and one payment from each opponent', t => {
  assert.equal(samInstantHand(cards('2S','2C','2D','2H','7D','8C','9S','10C','JS','KC')), 'Tứ quý heo');
  assert.equal(samInstantHand(cards('3S','3C','4S','5C','7C','8C','9S','10C','JS','KC')), '10 lá cùng màu');
  assert.equal(samInstantHand(cards('3S','3C','3H','5C','5S','5D','8S','8C','8H','KC')), '3 sám');
  assert.equal(samInstantHand(cards('3S','3C','4S','4C','7D','7C','9S','9C','KH','KC')), '5 đôi');
  t.mock.method(Math, 'random', () => 0.99999);
  const g = createGameState('sam', makePlayers(3));
  assert.equal(g.phase, 'gameover');
  assert.match(g.results![0].handLabel, /Sảnh rồng/);
  assert.deepEqual(g.players.map(p => p.delta), [4000, -2000, -2000]);
  const off = createGameState('sam', makePlayers(3), { samInstantWin: false, samOpenerId: 'p2' });
  assert.equal(off.phase, 'declaring');
  assert.equal(off.currentTurn, 2);
  assert.ok(off.players.every(p => p.hand.length === 10 && p.delta === 0));
});

test('Sâm: declaring takes the lead, even the final set can be caught, others are exempt', () => {
  const g = samTable('9H 9S', '5H 5C', '6S 6D');
  assert.ok(!applyAction(g, 'p1', { type: 'declare_sam' }).ok);
  assert.ok(!applyAction(g, 'p0', { type: 'play', cardIds: ['9H'] }).ok);
  assert.ok(applyAction(g, 'p0', { type: 'skip_sam' }).ok);
  assert.ok(applyAction(g, 'p1', { type: 'declare_sam' }).ok);
  assert.equal(g.samCaller, 1);
  assert.ok(!applyAction(g, 'p1', { type: 'skip_sam' }).ok);
  samPlay(g, 1, '5H', '5C');
  assert.equal(g.phase, 'playing');
  assert.ok(!applyAction(g, 'p2', { type: 'play', cardIds: ['6D'] }).ok);
  samPlay(g, 2, '6S', '6D');
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.players.map(p => p.delta), [0, -4000, 4000]);
  assert.equal(g.results![0].playerId, 'p2');
  assert.ok(!applyAction(g, 'p0', { type: 'pass' }).ok);
});

test('Sâm: a declaration wins only after every opponent passes on each lead', () => {
  const g = samTable('AS KH', '5H 4C', '6S 6D');
  assert.ok(applyAction(g, 'p0', { type: 'declare_sam' }).ok);
  for (const id of ['AS', 'KH']) {
    samPlay(g, 0, id);
    for (const p of g.players.slice(1)) assert.ok(applyAction(g, p.id, { type: 'pass' }).ok);
  }
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.players.map(p => p.delta), [4000, -2000, -2000]);
});

test('Sâm: passing locks out a player for this trick, quads collect 5 and normal points stack', () => {
  const g = samTable('2D 3D', '4C 7C', '5S 5D 5H 5C 9D');
  startSam(g);
  assert.ok(!applyAction(g, 'p0', { type: 'pass' }).ok);
  assert.ok(!applyAction(g, 'p0', { type: 'play', cardIds: ['2D','2D'] }).ok);
  samPlay(g, 0, '2D');
  assert.ok(applyAction(g, 'p1', { type: 'pass' }).ok);
  samPlay(g, 2, '5S','5D','5H','5C');
  assert.deepEqual(g.players.map(p => p.delta), [-500, 0, 500]);
  assert.ok(applyAction(g, 'p0', { type: 'pass' }).ok);
  assert.equal(g.currentTurn, 2);
  assert.equal(g.lastCombo, null);
  assert.ok(g.players.every(p => !p.passed));
  samPlay(g, 2, '9D');
  assert.deepEqual(g.players.map(p => p.delta), [-600, -200, 800]);
});

test('Sâm: counting cards, cóng, unplayed twos and a last two balance exactly', () => {
  const g = samTable('8S', '2S 2D 3C 4H 5H 6D 7S 9H 10D JC', '2C 4S');
  startSam(g);
  samPlay(g, 0, '8S');
  assert.deepEqual(g.players.map(p => p.delta), [3200, -2500, -700]);
  const last = samTable('2H', '7C', '8S');
  startSam(last);
  samPlay(last, 0, '2H');
  assert.deepEqual(last.players.map(p => p.delta), [-1000, 500, 500]);
  assertZeroSum(last);
});

test('Sâm: failure to block a one-card exit shifts other losses only when blocking was possible', () => {
  for (const high of ['9S', '8S', '7S']) {
    const g = samTable('4D ' + high, '8C', '2C 5D');
    startSam(g);
    assert.equal(suggestSam(g, g.players[0])?.cards[0].id, high);
    samPlay(g, 0, '4D');
    const view = sanitizeStateForPlayer(g, 'p0');
    assert.ok(!('samLiable' in view));
    assert.deepEqual(view.players[1].hand, [{ hidden: true }]);
    samPlay(g, 1, '8C');
    assert.deepEqual(g.players.map(p => p.delta), high === '7S' ? [-100, 800, -700] : [-800, 800, 0]);
  }
  const skip = samTable('3S 6D', '4C 10D', '9C');
  startSam(skip);
  samPlay(skip, 0, '3S');
  assert.ok(applyAction(skip, 'p1', { type: 'pass' }).ok);
  samPlay(skip, 2, '9C');
  assert.deepEqual(skip.players.map(p => p.delta), [0, -300, 300]);
});

function cateTable() {
  const g = createGameState('cate', makePlayers(3));
  // Replace the random deal, including a possible instant win, with a fixed three-seat deal.
  g.phase = 'playing';
  g.results = null;
  g.currentTurn = 0;
  const hands = [
    cards('6S', '10H', 'KD', '8C', 'AD', '2H'),
    cards('7S', '9H', '3D', '9C', 'QD', 'KH'),
    cards('8S', 'AH', '6D', '3C', 'QC', '5S'),
  ];
  g.players.forEach((p, i) => Object.assign(p, { hand: hands[i], chips: 2000, delta: 0, statusText: '' }));
  return g;
}

test('Cát Tê: four kings beat four sixes even if the opener holds an ace kicker', t => {
  const deal = cards('6S', '6C', '6D', '6H', 'AS', 'AH', 'KS', 'KC', 'KD', 'KH', '2S', '3H');
  const deck = createDeck();
  const target = [...deal, ...deck.filter(c => !deal.some(d => d.id === c.id))];
  let i = deck.length - 1;
  t.mock.method(Math, 'random', () => {
    const j = deck.findIndex(c => c.id === target[i].id);
    [deck[i], deck[j]] = [deck[j], deck[i]];
    return (j + 0.5) / (i-- + 1);
  });
  const g = createGameState('cate', makePlayers(2), { cateOpenerId: 'p0', betAmount: 100 });
  assert.equal(g.results?.[0].playerId, 'p1');
  assert.deepEqual(g.players.map(p => p.delta), [-100, 100]);
});

test('Cát Tê: instant wins require six cards, with the opener breaking flush ties', t => {
  assert.equal(cateInstantWin(cards('AS', 'AC', 'AD', 'AH', '2S', '3D')), 'Tứ quý');
  assert.equal(cateInstantWin(cards('AS', '2S', '4S', '7S', 'JS', 'KS')), '6 lá đồng chất');
  assert.equal(cateInstantWin(cards('2S', '3H', '4C', '2D', '5S', '5C')), '6 lá dưới 6');
  assert.equal(cateInstantWin(cards('2S', '3H', '4C', '2D', '5S', '6C')), undefined);
  assert.equal(cateInstantWin(cards('2S', '2H', '2C', '2D')), undefined);
  t.mock.method(Math, 'random', () => 0.99999);
  const g = createGameState('cate', makePlayers(6), { cateOpenerId: 'p1', betAmount: 50 });
  assert.equal(g.phase, 'gameover');
  assert.equal(g.results?.[0].playerId, 'p1');
  assert.deepEqual(g.players.map(p => p.delta), [-50, 250, -50, -50, -50, -50]);
  assert.deepEqual(getCateResultCards(g.players[1], g.cateTricks), g.players[1].hand);
  assert.ok(!applyAction(g, 'p1', { type: 'discard', cardId: '8S' }).ok);
});

test('Cát Tê: cannot cover the lead or beat off suit, hidden discards stay private', () => {
  const g = cateTable();
  assert.ok(!applyAction(g, 'p1', { type: 'play', cardIds: ['7S'] }).ok);
  assert.ok(!applyAction(g, 'p0', { type: 'discard', cardId: '6S' }).ok);
  assert.ok(!applyAction(g, 'p0', { type: 'play', cardIds: ['6S', '8C'] }).ok);
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['6S'] }).ok);
  assert.ok(!applyAction(g, 'p1', { type: 'play', cardIds: ['13H'] }).ok);
  assert.ok(applyAction(g, 'p1', { type: 'discard', cardId: '7S' }).ok);
  const other = sanitizeStateForPlayer(g, 'p2');
  assert.deepEqual(other.cateTricks?.[0][1].card, { hidden: true });
  assert.deepEqual(sanitizeStateForPlayer(g, 'p1').cateTricks?.[0][1].card, c('7S'));
  assert.ok(!JSON.stringify(other).includes('7S'));
  assert.ok(applyAction(g, 'p2', { type: 'play', cardIds: ['8S'] }).ok);
  assert.equal(g.currentTurn, 2);
  assert.equal(g.players[2].tung, 1);
});

test('Cát Tê: dead seats skip chưng, the sixth trick follows the chưng winner’s last suit', () => {
  const g = cateTable();
  const play = (seat: number, card: string, down = false) => {
    const cardId = c(card).id;
    assert.ok(applyAction(g, 'p' + seat, down ? { type: 'discard', cardId } : { type: 'play', cardIds: [cardId] }).ok);
  };
  play(0, '6S'); play(1, '7S'); play(2, '8S', true);
  play(1, '9H'); play(2, 'AH', true); play(0, '10H');
  play(0, 'KD');
  assert.ok(!applyAction(g, 'p1', { type: 'play', cardIds: ['3D'] }).ok);
  play(1, '3D', true); play(2, '6D', true);
  play(0, '8C'); play(1, '9C'); play(2, '3C', true);
  assert.deepEqual(g.players.map(p => p.tung), [2, 2, 0]);
  assert.equal(g.players[2].statusText, 'Chết tùng');
  play(1, 'QD');
  assert.equal(g.currentTurn, 0);
  const opponent = sanitizeStateForPlayer(g, 'p0');
  assert.deepEqual(opponent.cateTricks![4][0].card, c('QD'));
  assert.deepEqual(opponent.players[1].hand, [{ hidden: true }]);
  assert.ok(!applyAction(g, 'p2', { type: 'discard', cardId: '5S' }).ok);
  const offSuit = structuredClone(g);
  offSuit.players[1].hand = cards('KC');
  assert.ok(applyAction(offSuit, 'p0', { type: 'play', cardIds: ['14D'] }).ok);
  assert.equal(offSuit.results?.[0].playerId, 'p0');
  play(0, 'AD');
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.cateTricks[5].map(p => p.card), cards('2H', 'KH'));
  assert.deepEqual(g.players.map(p => getCateResultCards(p, g.cateTricks)), [cards('2H'), cards('KH'), []]);
  assert.equal(g.results?.[0].playerId, 'p1');
  assert.deepEqual(g.players.map(p => p.delta), [-100, 200, -100]);
  assert.equal(g.settlements?.length, 6);
});

test('Cát Tê: taking all four early tricks ends the hand at one bet per opponent', () => {
  const g = cateTable();
  for (let round = 0; round < 4; round++) {
    for (const p of g.players) {
      const cardId = p.hand[0].id;
      assert.ok(applyAction(g, p.id, p.seat ? { type: 'discard', cardId } : { type: 'play', cardIds: [cardId] }).ok);
    }
  }
  assert.equal(g.phase, 'gameover');
  assert.equal(g.cateTricks.length, 4);
  assert.deepEqual(g.players.map(p => p.delta), [200, -100, -100]);
  assert.ok(g.players.every(p => p.hand.length === 2));
  assert.deepEqual(getCateResultCards(g.players[1], g.cateTricks), [{ hidden: true }]);
});

test('All engines complete end-to-end with bots and preserve hidden-card privacy', () => {
  for (const game of GAME_LIST) {
    const gs = createGameState(game.id, makePlayers(Math.min(4, game.maxPlayers)), { betAmount: 100 });
    let steps = 0;
    while (gs.phase !== 'gameover' && steps < 400) {
      const snap = sanitizeStateForPlayer(gs, 'p0');
      if (game.id !== 'to' && game.id !== 'cao') {
        for (const op of snap.players.slice(1)) {
          assert.ok(op.hand.every((x) => 'hidden' in x), `${game.id}: opponent hand must stay hidden`);
        }
      }
      let actor = null;
      if (game.id === 'binh' && gs.phase === 'arranging') actor = gs.players.find((p) => !p.submitted);
      else if (game.id === 'cao' && gs.phase === 'reveal') actor = gs.players.find((p) => !p.done);
      else actor = gs.players[gs.currentTurn];
      assert.ok(actor);
      const act = chooseBotAction(gs, actor.id);
      assert.ok(act, `${game.id}: bot must return action`);
      const res = applyAction(gs, actor.id, act);
      assert.equal(res.ok, true, `${game.id}: action failed (${res.ok ? '' : res.error})`);
      steps++;
    }
    assert.equal(gs.phase, 'gameover', `${game.id} must finish`);
    assertZeroSum(gs, game.id);
  }
});

test('Transport rejects malformed actions and unknown game IDs before dispatch', () => {
  assert.ok(isGameId('binh'));
  assert.equal(isGameId('constructor'), false);
  assert.ok(isPlayerAction({ type: 'submit' }));
  assert.ok(isPlayerAction({ type: 'play', cardIds: ['3S'] }));
  for (const message of [
    null, {}, { type: 'unknown' }, { type: 'play' },
    { type: 'submit', cardIds: [2] }, { type: 'discard', cardId: false },
    { type: 'swap', i: 1, j: 0.5 }, { type: 'raise', amount: '100' },
    { type: 'flip_one', cardIndex: null },
  ]) {
    assert.equal(isPlayerAction(message), false);
  }
});

test('A projected Phom hand exposes only the viewer cards and stock count', () => {
  const game = createGameState('phom', makePlayers(2));
  const snap = sanitizeStateForPlayer(game, 'p1');
  assert.ok(isViewer(snap.players[1]));
  assert.equal(isViewer(snap.players[0]), false);
  assert.equal('stock' in snap, false);
  assert.equal(snap.stockCount, game.stock.length);
  assert.deepEqual(snap.players[1].hand, game.players[1].hand);
  assert.notEqual(snap.players[1].hand, game.players[1].hand);
});

test('Phom table actions respect earlier melds and the current turn', () => {
  const gs = createGameState('phom', makePlayers(2));
  const viewer = gs.players[0];
  viewer.hand = cards('4H', '5H', '6H', '6S', '9S');
  viewer.eaten = cards('5H');
  gs.turnStep = 'draw_or_eat';
  gs.lastDiscard = { card: c('6C'), fromIndex: 1 };
  assert.equal(canEatForPhom(viewer.hand, gs.lastDiscard.card), true);
  assert.deepEqual(selectPhomActions(gs, viewer, 0), { canDraw: true, canEat: false, canDiscard: false });
  assert.equal(applyAction(gs, viewer.id, { type: 'eat' }).ok, false);
  gs.lastDiscard = { card: c('7H'), fromIndex: 1 };
  assert.equal(selectPhomActions(gs, viewer, 0).canEat, false);
  viewer.hand.push(...cards('8H', '9H'));
  assert.equal(selectPhomActions(gs, viewer, 0).canEat, true);
  gs.currentTurn = 1;
  assert.equal(selectPhomActions(gs, viewer, 0).canEat, false);
});

test('Bet controls use the current street for To and the total bet for Lieng', () => {
  const to = createGameState('to', makePlayers(2), { betAmount: 100 });
  const lieng = createGameState('lieng', makePlayers(2), { betAmount: 100 });
  to.currentBet = lieng.currentBet = 250;
  to.players[0].roundBet = 50;
  assert.equal(selectBet(to, to.players[0], 0).callCost, 200);
  assert.equal(selectBet(lieng, lieng.players[0], 0).callCost, 150);
});

test('Seats run clockwise from the viewer at every table size', () => {
  for (let count = 2; count <= 9; count++) {
    const game = createGameState('poker', makePlayers(count));
    for (const viewer of game.players) {
      const seats = mapOpponentSeats(game.players, viewer.seat);
      assert.deepEqual(seats.map(s => s.player.seat),
        Array.from({ length: count - 1 }, (_, i) => (viewer.seat + i + 1) % count));
      if (count <= 6) assert.equal(seats[0].anchor, count === 2 ? 'top' : count === 3 ? 'left-high' : count === 6 ? 'left-low' : 'left');
      for (const [i, { player }] of seats.entries()) {
        const point = seatPoint(player.seat - viewer.seat, count);
        const angle = Math.atan2(50 - parseFloat(point.left), parseFloat(point.top) - 50);
        const expected = 2 * Math.PI * (i + 1) / count;
        assert.ok(Math.abs(Math.sin(angle - expected)) < .001 && Math.cos(angle - expected) > 0);
      }
    }
  }
});

test('Table never renders the local opponent hole card before showdown', () => {
  const game = createGameState('to', makePlayers(3));
  const [other] = mapOpponentSeats(game.players, 1);
  assert.equal(other.player.id, 'p2');
  const visible = getOpponentDisplayCards(other.player, game, false);
  assert.deepEqual(visible[0], { hidden: true });
  assert.deepEqual(visible[1], other.player.hand[1]);
  assert.deepEqual(getOpponentDisplayCards(other.player, game, true), visible);
  game.phase = 'gameover';
  assert.deepEqual(getOpponentDisplayCards(other.player, game, true), other.player.hand);
});

test('Cao displays only flipped cards for local and projected opponents', () => {
  const game = createGameState('cao', makePlayers(2));
  const other = game.players[1];
  assert.ok(applyAction(game, other.id, { type: 'flip_one', cardIndex: 1 }).ok);
  const snapshot = sanitizeStateForPlayer(game, 'p0');
  const visible = [{ hidden: true }, other.hand[1], { hidden: true }];
  assert.deepEqual(getOpponentDisplayCards(other, game, false), visible);
  assert.deepEqual(getOpponentDisplayCards(snapshot.players[1], snapshot, false), visible);
});
