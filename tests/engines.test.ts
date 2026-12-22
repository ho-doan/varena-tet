/**
 * Comprehensive unit tests for all 7 Vietnamese 52-card game engines.
 * Run via: npm test
 */

import { SUITS, RANKS, type Card } from '../src/game/cards.ts';
import { isPlayerAction, isViewer, type GameState, type GameStates } from '../src/game/gameTypes.ts';
import { getOpponentDisplayCards, mapOpponentSeats } from '../src/game/table/seats.ts';
import { selectPhomActions, selectBet } from '../src/game/table/selectors.ts';
import { isGameId } from '../src/game/engines/meta.ts';
import test from 'node:test';
import { countKhap, normalizeTienLenRules, type TienLenRules } from '../src/game/engines/tienlenRules.ts';
import { tienLenOpeningOrder } from '../src/game/engines/tienlen.ts';
import assert from 'node:assert/strict';

import {
  GAME_LIST,
  createGameState,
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
  game.khapCounts = game.players.map(p => countKhap(p.hand));
  return game;
}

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
  assert.deepEqual(g.khapCounts, [3, 2, 1, 0]);
  g.players.forEach(p => { p.hand = p.hand.slice(-1); });
  assert.equal(applyAction(g, 'p3', { type: 'play', cardIds: ['9C'] }).ok, false);
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['4D'] }).ok);
  assert.deepEqual(g.players.map(p => p.delta), [900, -200, -300, -400]);
  assert.equal(g.settlements.filter(x => x.startsWith('Khạp')).length, 3);
  assertZeroSum(g);
});

test('Tiến Lên: declare before catching, protect hidden cards, charge correct and false calls once', () => {
  const g = tienLenDeal(['3C', '2H', '2S 2D', '8D'], { payout: 'winner', declarePigs: true, catchPigs: true, pigScoring: 'suit' });
  assert.ok(applyAction(g, 'p0', { type: 'play', cardIds: ['3C'] }).ok);
  assert.equal(g.phase, 'declaring');
  const view = sanitizeStateForPlayer(g, 'p0');
  assert.deepEqual(view.players[1].hand, [{ hidden: true }]);
  assert.ok(!('khapCounts' in view) && !view.results);
  assert.ok(applyAction(g, 'p1', { type: 'declare_pigs' }).ok);
  assert.ok(applyAction(g, 'p2', { type: 'skip_pigs' }).ok);
  assert.equal(applyAction(g, 'p3', { type: 'declare_pigs' }).ok, false);
  assert.ok(applyAction(g, 'p3', { type: 'skip_pigs' }).ok);
  assert.equal(g.phase, 'catching');
  assert.equal(applyAction(g, 'p0', { type: 'catch_pigs', targetId: 'p1' }).ok, false);
  assert.ok(applyAction(g, 'p0', { type: 'catch_pigs', targetId: 'p2' }).ok);
  assert.equal(applyAction(g, 'p1', { type: 'catch_pigs', targetId: 'p2' }).ok, false);
  assert.ok(applyAction(g, 'p1', { type: 'catch_pigs', targetId: 'p3' }).ok);
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.players.map(p => p.delta), [1100, -600, -500, 0]);
  assertZeroSum(g);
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

test('Tiến Lên: thối 2 & thối tứ quý penalty applied zero-sum on gameover', () => {
  // A random deal can end immediately, before the last play under test.
  const gs: GameStates['tienlen'] = {
    gameId: 'tienlen', phase: 'playing', betAmount: 100, currentTurn: 0,
    tienLenRules: normalizeTienLenRules(), khapCounts: [], pigQueue: [], pigTargets: [], settlements: [],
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
  // Hand has 5H, 6H, 7H (already ate 7H), plus 9D. Discarding 8H makes [5H,6H,7H,8H] (valid 4-card meld).
  assert.equal(canEatForPhom(cards('5H', '6H', '7H', '9D'), c('8H'), cards('7H')), true);
  // Hand has 4H, 5H, 6H (ate 5H), plus 9S. Discarding 5C cannot coexist with keeping 5H in a separate meld!
  assert.equal(canEatForPhom(cards('4H', '5H', '6H', '9S'), c('5C'), cards('5H')), false);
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

test('Phỏm: discardCount keeps 4 rounds even when a player discard is eaten', () => {
  const gs = createGameState('phom', makePlayers(2), { betAmount: 100 });
  gs.players[0].hand = cards('7H', '2S', '4C', '6D', '9S', '10C', 'JD', 'QH', 'KS', '3D');
  gs.players[1].hand = cards('7S', '7C', '3H', '5D', '8S', '9C', '10D', 'JH', 'QS');
  // P0 discards 7H -> P1 eats 7H -> P0.discards visually shrinks back to 0, but P0 HAS taken 1 discard turn!
  assert.equal(applyAction(gs, 'p0', { type: 'discard', cardId: '7H' }).ok, true);
  assert.equal(applyAction(gs, 'p1', { type: 'eat' }).ok, true);
  assert.equal(gs.players[0].discards.length, 0);
  assert.equal(gs.players[0].discardCount, 1);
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
  gs.players[0].special = { name: 'Sảnh rồng', bonus: 12 };
  gs.players[1].hand = cards('2S', '2C', '3S', '3C', '4S', '4C', '5S', '5C', '6S', '6C', '7S', '7C', '9D');
  gs.players[1].special = { name: 'Lục phé bôn', bonus: 4 };
  applyAction(gs, 'p0', { type: 'submit' });
  applyAction(gs, 'p1', { type: 'submit' });
  assert.equal(gs.phase, 'gameover');
  assert.equal(gs.players[0].delta > gs.players[1].delta, true, 'Sảnh rồng must beat Lục phé bôn');
  assertZeroSum(gs, 'Mậu Binh special vs special');
});

test('Mậu Binh: chi bonuses (Tứ quý chi giữa = 8 chi, TPS chi cuối = 5 chi)', () => {
  const gs = createGameState('binh', makePlayers(2), { betAmount: 100 });
  gs.players[0].special = null;
  gs.players[1].special = null;
  gs.players[0].hand = cards(
    '2C', '9H', 'AH',
    '8S', '8C', '8D', '8H', 'KC',
    '3D', '4D', '5D', '6D', '7D',
  );
  gs.players[1].hand = cards(
    '3C', '5H', 'KH',
    '2S', '2D', '4H', '9C', 'AC',
    '7S', '7C', '10S', '10D', 'QS',
  );
  applyAction(gs, 'p0', { type: 'submit' });
  applyAction(gs, 'p1', { type: 'submit' });
  // P0 wins top (+1), mid tứ quý (+8), bot TPS (+5), sập hầm (+3) = +17 chi!
  assert.ok(gs.results);
  assert.equal(gs.results[0].units, 17);
  assertZeroSum(gs, 'Mậu Binh chi bonuses');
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

test('All 7 engines complete end-to-end with bots and preserve hidden-card privacy', () => {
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

test('Table never renders the local opponent hole card before showdown', () => {
  const game = createGameState('to', makePlayers(3));
  const [other] = mapOpponentSeats(game.players, 1);
  assert.equal(other.player.id, 'p2');
  const visible = getOpponentDisplayCards(other.player, game, false);
  assert.deepEqual(visible[0], { hidden: true });
  assert.deepEqual(visible[1], other.player.hand[1]);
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
