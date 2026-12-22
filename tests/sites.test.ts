import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { serveArena, type Database } from '../src/server/sites.ts';

function localDB(sqlite: DatabaseSync): Database {
  sqlite.exec(readFileSync('drizzle/0000_arena.sql', 'utf8'));
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      let params: (string | number)[] = [];
      return {
        bind(...values) { params = values; return this; },
        async first<T>() { return (stmt.get(...params) as T | undefined) ?? null; },
        async run() { return { meta: { changes: Number(stmt.run(...params).changes) } }; },
      };
    },
  };
}

test('Sites persists rooms across requests, handles competing seats and keeps private hands separate', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = localDB(sqlite);
  const send = (payload: object) => serveArena(new Request('https://arena.test/api/arena', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), db);
  const revision = () => sqlite.prepare('SELECT revision FROM arena').get()?.revision;
  async function client(name: string, avatar: number) {
    const opening = await (await send({})).json();
    const id = opening.messages[0].playerId;
    let version = opening.version;
    async function move(command?: object, type = 'room:state') {
      const response = await send({ token: opening.token, command, version });
      assert.equal(response.status, 200);
      const data = await response.json();
      version = data.version;
      return data.messages.find((m: { type: string }) => m.type === type);
    }
    await move({ type: 'lobby:hello', name, avatar }, 'room:list');
    return { id, move, token: opening.token };
  }

  const a = await client('An', 2);
  const b = await client('Bình', 3);
  const c = await client('Chi', 4);
  const created = await a.move({ type: 'room:create', name: 'An', gameId: 'cao' });
  const code = created.room.code;
  assert.equal((await b.move(undefined, 'room:list')).rooms[0].code, code);
  assert.equal((await send({ token: a.id, command: { type: 'room:leave' } })).status, 401);
  await Promise.all([b.move({ type: 'room:join', name: 'Bình', code }), c.move({ type: 'room:join', name: 'Chi', code })]);
  const seat = { type: 'room:seat', position: 1 };
  const races = await Promise.all([b.move(seat, 'error'), c.move(seat, 'error')]);
  assert.equal(races.filter(Boolean).length, 1);
  const [guest, spectator] = races[0] ? [c, b] : [b, c];
  const ready = { type: 'room:ready', ready: true, autoReady: false };
  await Promise.all([a.move(ready), guest.move(ready)]);
  const start = await a.move({ type: 'room:start' });
  assert.equal(start.gameState.players[0].avatar, 2);
  assert.ok(start.gameState.players[0].hand[0].id);
  assert.deepEqual(start.gameState.players[1].hand[0], { hidden: true });
  const view = await guest.move();
  assert.deepEqual(view.gameState.players[0].hand[0], { hidden: true });
  assert.ok(view.gameState.players[1].hand[0].id);
  const watching = await spectator.move();
  assert.deepEqual(watching.gameState.players[1].hand[0], { hidden: true });
  assert.ok(!JSON.stringify(watching).includes(start.resumeKey));
  const unchanged = revision();
  assert.equal(await spectator.move(), undefined);
  assert.equal(revision(), unchanged);
  await guest.move({ type: 'room:chat', text: 'Chào!' });
  assert.equal((await a.move()).room.chat.at(-1).text, 'Chào!');
  await a.move({ type: 'disconnect' });
  const back = await client('An', 2);
  const resumed = await back.move({ type: 'room:resume', playerId: a.id, code, resumeKey: start.resumeKey });
  assert.deepEqual(resumed.gameState.players[0].hand, start.gameState.players[0].hand);
  const reveal = { type: 'game:action', action: { type: 'reveal_all' } };
  await back.move(reveal);
  assert.equal((await guest.move(reveal)).gameState.phase, 'gameover');
  for (const player of [back, spectator, guest]) await player.move({ type: 'room:leave' });
  assert.deepEqual((await guest.move({ type: 'room:list' }, 'room:list')).rooms, []);
});
