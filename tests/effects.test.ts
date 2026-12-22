import assert from 'node:assert/strict';
import test from 'node:test';
import { emitEffect, emitResultEffect, subscribeEffects, toast, type Effect } from '../src/game/components/fx.ts';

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

test('only the current viewer receives their result after the game ends', t => {
  const received: Effect[] = [];
  t.after(subscribeEffects(effect => received.push(effect)));
  const results = [
    { rank: 1, name: 'A', playerId: 'p1', delta: 100, handLabel: 'Xì dách' },
    { rank: 2, name: 'B', playerId: 'p2', delta: -100, handLabel: 'Quắc' },
  ];
  emitResultEffect({ phase: 'playing', results }, 'p1');
  emitResultEffect({ phase: 'gameover', results }, undefined);
  emitResultEffect({ phase: 'gameover', results }, 'p2');
  emitResultEffect({ phase: 'gameover', results }, 'p1');
  assert.deepEqual(received, [
    { kind: 'callout', text: 'Quắc', tone: 'danger', fireworks: false },
    { kind: 'callout', text: 'Xì dách · +100', tone: 'win', fireworks: true },
  ]);
});
