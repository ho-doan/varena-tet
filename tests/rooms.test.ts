import assert from 'node:assert/strict';
import { on, once } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';

interface Response {
  type: string;
  error?: string;
  room: { code: string; players: { chips: number }[] };
  gameState: { phase: string } | null;
}

async function request(client: WebSocket, command: object, type = 'room:state'): Promise<Response> {
  const signal = AbortSignal.timeout(3000);
  const messages = on(client, 'message', { signal });
  client.send(JSON.stringify(command));
  for await (const [raw] of messages) {
    const message = JSON.parse(String(raw));
    if (message.type === type) return message;
    if (message.type === 'error') assert.fail(message.error);
  }
  throw new Error('Missing response for ' + JSON.stringify(command));
}

test('Room changes preserve seats, active rounds and balances on disconnect', async t => {
  process.env.HOST = '127.0.0.1';
  process.env.PORT = '0';
  const { server } = await import('../server.ts');
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const clients: WebSocket[] = [];
  t.after(() => {
    clients.forEach(c => c.terminate());
    server.close();
  });
  for (let seat = 0; seat < 5; seat++) {
    const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    clients.push(client);
    await once(client, 'open');
  }
  const [host] = clients;
  const { room: { code } } = await request(host, { type: 'room:create', gameId: 'lieng' });
  await request(host, { type: 'room:start' }, 'error');
  for (const player of clients.slice(1)) await request(player, { type: 'room:join', code });
  await request(host, { type: 'room:change_game', gameId: 'to' }, 'error');
  const started = await request(host, { type: 'room:start' });
  assert.equal(started.room.players.length, 5);
  assert.equal(started.gameState?.phase, 'betting');
  for (const type of ['room:start', 'room:add_bot', 'room:remove_bot', 'room:change_game', 'room:tienlen_rules', 'room:phom_fish', 'room:phom_progressive', 'room:sam_instant_win']) {
    const reply = await request(host, { type, gameId: 'cao' }, 'error');
    assert.match(reply.error!, /đang diễn ra/);
  }
  await request(clients[1], { type: 'game:action', action: { type: 'call' } }, 'error');
  await request(host, { type: 'game:action', action: { type: 'raise', amount: 200 } });
  await request(clients[4], { type: 'room:leave' }, 'room:left');
  const waiting = await request(host, { type: 'room:change_game', gameId: 'to' });
  assert.equal(waiting.gameState, null);
  assert.deepEqual(waiting.room.players.map(p => p.chips), [2000, 2000, 2000, 2000]);
  await request(host, { type: 'room:change_game', gameId: 'tienlen' });
  const rejected = await request(clients[1], { type: 'room:tienlen_rules', tienLenRules: { payout: 'cards' } }, 'error');
  assert.match(rejected.error!, /chủ phòng/);
  await request(host, { type: 'room:change_game', gameId: 'phom' });
  const denied = await request(clients[1], { type: 'room:phom_fish', enabled: true }, 'error');
  assert.match(denied.error!, /chủ phòng/);
  await request(host, { type: 'room:sam_instant_win', enabled: false }, 'error');
  await request(host, { type: 'room:change_game', gameId: 'sam' });
  await request(clients[1], { type: 'room:sam_instant_win', enabled: false }, 'error');
  await request(host, { type: 'room:sam_instant_win', enabled: 'false' }, 'error');
  await request(host, { type: 'room:sam_instant_win', enabled: false });
  await request(host, { type: 'room:change_game', gameId: 'tala' });
  const disabled = await request(clients[1], { type: 'room:phom_progressive', enabled: true }, 'error');
  assert.match(disabled.error!, /chủ phòng/);
  await request(host, { type: 'room:phom_progressive', enabled: true });
  await request(host, { type: 'room:start' });
  const midRound = await request(host, { type: 'room:phom_progressive', enabled: false }, 'error');
  assert.match(midRound.error!, /đang diễn ra/);
});
