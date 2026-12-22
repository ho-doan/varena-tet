import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeck } from '../src/game/cards.ts';
import { chooseBotAction } from '../src/game/bots.ts';
import {
  GAME_LIST, applyAction, canCoverPhomEaten, createGameState, findBestPhomPartition,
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

test('Every engine enforces its advertised seat limits before dealing', () => {
  for (const game of GAME_LIST) {
    for (const n of [game.minPlayers - 1, game.maxPlayers + 1]) {
      assert.throws(() => createGameState(game.id, players(n)), RangeError, game.id);
    }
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
          const actor = state.gameId === 'binh' ? state.players.find(p => !p.submitted)
            : state.gameId === 'cao' ? state.players.find(p => !p.done) : state.players[state.currentTurn];
          assert.ok(actor && !actor.folded && !actor.allIn && !actor.stood && !actor.finishedRank, label);
          const action = chooseBotAction(state, actor.id);
          assert.ok(action, label);
          const result = applyAction(state, actor.id, action);
          assert.ok(result.ok, label + ' ' + JSON.stringify(result));
        }
        assert.equal(state.results?.length, n, label);
        assert.equal(state.players.reduce((sum, p) => sum + p.chips, 0), 2000 * n, label);
        for (const p of state.players) {
          assert.equal(p.chips, 2000 + p.delta, label);
          assert.equal(state.results?.find(row => row.playerId === p.id)?.delta, p.delta, label);
        }
      }
    }
  }
});
