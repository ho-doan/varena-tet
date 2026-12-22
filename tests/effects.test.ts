import assert from 'node:assert/strict';
import test from 'node:test';
import { roundAwards } from '../src/game/showdown.ts';
import { emitEffect, subscribeEffects, toast, type Effect } from '../src/game/components/fx.ts';

test('table events carry seat IDs and stop reaching a detached listener', t => {
  const received: Effect[] = [];
  const unsubscribe = subscribeEffects(effect => received.push(effect));
  t.after(unsubscribe);
  const reaction = { kind: 'reaction', reactionId: 'lixi', fromId: 'p1', targetId: 'p2' } as const;
  emitEffect(reaction);
  unsubscribe();
  emitEffect({ kind: 'chips', amount: 150 });
  toast('Disconnected', true);
  assert.deepEqual(received, [reaction]);
});

test('Round awards follow net payouts without changing scores or crowning a draw', () => {
  const results = [200, 100, -300, 0].map((delta, i) => ({
    delta, rank: i + 1, name: String(i), playerId: String(i), handLabel: '',
  }));
  const ranked = roundAwards({ gameId: 'tienlen', results });
  assert.deepEqual(ranked.map(a => a.winner), [true, false, false, false]);
  assert.deepEqual(ranked.map(a => a.coins), [9, 5, 14, 0]);
  const winners = roundAwards({ gameId: 'poker', results }).filter(a => a.winner);
  assert.equal(winners.length, 2);
  assert.deepEqual(results.map(r => r.delta), [200, 100, -300, 0]);
  assert.ok(roundAwards({ gameId: 'xidach', results: results.map(r => ({ ...r, delta: 0 })) })
    .every(a => !a.winner && !a.coins));
});
