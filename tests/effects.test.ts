import assert from 'node:assert/strict';
import test from 'node:test';
import { roundAwards } from '../src/game/showdown.ts';
import { emitEffect, subscribeEffects, toast, type Effect } from '../src/game/components/fx.ts';
import { TableAudio, voiceCue } from '../src/game/tableAudio.ts';

test('Vietnamese lines follow public card plays, passes, chops and captures only', () => {
  const playing = { phase: 'playing' } as const;
  const single: Parameters<typeof voiceCue>[0] = { ...playing, gameId: 'tienlen', lastCombo: {
    type: 'single', label: '3', length: 1, highVal: 3, cards: [],
  } };
  assert.equal(voiceCue(single, 'play'), 'play');
  assert.equal(voiceCue(single, 'bomb'), 'chop');
  assert.equal(voiceCue({ ...single, phase: 'catching' }, 'play'), null);
  assert.equal(voiceCue({ ...playing, gameId: 'sam' }, 'pass'), 'pass');
  assert.equal(voiceCue({ ...playing, gameId: 'sam' }, 'play'), null);
  assert.equal(voiceCue({ ...playing, gameId: 'tala' }, 'chip'), 'eat');
  assert.equal(voiceCue({ ...playing, gameId: 'phom', turnStep: 'discard' }, 'play'), null);
  assert.equal(voiceCue({ ...playing, gameId: 'phom', turnStep: 'draw_or_eat' }, 'play'), 'play');
  assert.equal(voiceCue({ gameId: 'binh', phase: 'arranging' }, 'play'), null);
  assert.equal(voiceCue({ gameId: 'poker', phase: 'betting' }, 'chip'), null);
});

test('welcome and lobby share one loop, then crossfade in both directions', async t => {
  const starts: string[] = [];
  const stops: number[] = [];
  const ramps: number[][] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => ({ ok: true, arrayBuffer: async () => url }));
  const ctx = {
    currentTime: 2,
    createGain: () => ({
      context: ctx, connect() {}, disconnect() {},
      gain: { value: 1, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {},
        linearRampToValueAtTime(value: number, time: number) { ramps.push([value, time]); } },
    }),
    createBufferSource: () => ({
      buffer: '', connect: (gain: GainNode) => gain, onended() {},
      start() { starts.push(this.buffer); },
      stop(time: number) { stops.push(time); this.onended(); },
    }),
    decodeAudioData: async (url: string) => url,
  };
  const audio = new TableAudio();
  async function scene(atTable: boolean, time: number) {
    ctx.currentTime = time;
    audio.sync(ctx as unknown as AudioContext, atTable);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  await scene(false, 2);
  await scene(false, 5);
  await scene(true, 8);
  await scene(false, 12);
  assert.deepEqual(starts, ['/audio/nhip-xuan.mp3', '/audio/bossa-antigua.mp3', '/audio/nhip-xuan.mp3']);
  assert.deepEqual(stops, [9.5, 13.5]);
  assert.deepEqual(ramps, [[1, 3.5], [0, 9.5], [1, 9.5], [0, 13.5], [1, 13.5]]);
});

test('leaving the table while music and speech load cancels both pending starts', async t => {
  let release!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', () => pending);
  let starts = 0;
  const node = { connect() { return this; }, gain: { setTargetAtTime() {} } };
  const ctx = {
    currentTime: 1, state: 'running',
    createGain: () => node,
    createBufferSource: () => ({ ...node, buffer: null, start() { starts++; } }),
    decodeAudioData: async () => ({}),
  } as unknown as AudioContext;
  const table = new TableAudio();
  table.sync(ctx, true);
  table.speak('play');
  table.sync(null, false);
  release({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) } as Response);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(starts, 0);
});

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
