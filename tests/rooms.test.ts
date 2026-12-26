import assert from 'node:assert/strict';
import { on, once } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createArena, type Peer } from '../src/server/arena.ts';
import { GAME_LIST } from '../src/game/engines/meta.ts';
import { chooseBotAction } from '../src/game/bots.ts';
import { createDeck } from '../src/game/cards.ts';

interface Response {
  type: string;
  error?: string;
  room: { code: string; deal: number; players: { id: string; chips: number; position: number | null; ready: boolean; autoReady: boolean }[] };
  gameState: { phase: string; players: { id: string; openingScore: number; delta: number; hand: { hidden?: boolean }[] }[] } | null;
}

async function request(client: WebSocket, command: object, type = 'room:state', matches: (msg: Response) => boolean = () => true): Promise<Response> {
  const signal = AbortSignal.timeout(3000);
  const messages = on(client, 'message', { signal });
  client.send(JSON.stringify(command));
  for await (const [raw] of messages) {
    const message = JSON.parse(String(raw));
    if ('type' in command && command.type === 'room:start' && message.type === 'room:state' && !message.gameState) continue;
    if (message.type === type && matches(message)) return message;
    if (message.type === 'error') assert.fail(message.error);
  }
  throw new Error('Missing response for ' + JSON.stringify(command));
}

test('Xì Dách: the seated host is dealer even when the room has gaps between seats', t => {
  const arena = createArena(true);
  t.after(() => arena.dispose());
  const peer = (): Peer => ({ readyState: 1, close() {}, send() {} });
  const host = peer(), guest = peer();
  const owner = arena.connect(host);
  arena.connect(guest);
  arena.receive(host, { type: 'room:create', gameId: 'xidach' });
  const room = arena.rooms.get(owner.roomCode!)!;
  arena.receive(host, { type: 'room:seat', position: 2 });
  arena.receive(guest, { type: 'room:join', code: room.code });
  arena.receive(guest, { type: 'room:seat', position: 0 });
  arena.receive(guest, { type: 'room:ready', ready: true, autoReady: false });
  arena.receive(host, { type: 'room:add_bot', position: 4 });
  arena.receive(host, { type: 'room:start' });
  const game = room.gameState!;
  assert.equal(game.gameId, 'xidach');
  assert.equal(game.dealerIndex, 1);
  assert.equal(game.players[1].id, owner.playerId);
  assert.deepEqual(game.players.map(p => p.isDealer), [false, true, false]);
  assert.equal(game.currentTurn, 2);
});

test('Tiến Lên room: a bluff is private, delays the queued lead and expires without AFK', t => {
  const arena = createArena(true);
  t.after(() => arena.dispose());
  const events: string[] = [];
  const peer = (name: string): Peer => ({
    readyState: 1, close() {},
    invalidate() { events.push(name); },
    send(data) {
      const message = JSON.parse(data);
      if (message.type === 'error') assert.fail(message.error);
      events.push(name);
    },
  });
  const host = peer('host'), guest = peer('guest');
  const owner = arena.connect(host);
  arena.connect(guest);
  arena.receive(host, { type: 'room:create', gameId: 'tienlen' });
  const room = arena.rooms.get(owner.roomCode!)!;
  arena.receive(guest, { type: 'room:join', code: room.code });
  arena.receive(guest, { type: 'room:seat', position: 1 });
  arena.receive(guest, { type: 'room:ready', ready: true, autoReady: false });
  room.tienLenRules.allowInstantWin = false;
  arena.receive(host, { type: 'room:start' });
  const game = room.gameState!;
  assert.ok(game.gameId === 'tienlen');
  game.currentTurn = 0;
  game.mustIncludeCardId = null;
  const deck = createDeck();
  game.players[0].hand = deck.filter(c => ['2H', '7C', '9D'].includes(c.id));
  game.players[1].hand = deck.filter(c => c.id === '3S');
  arena.receive(host, { type: 'game:action', action: { type: 'play', cardIds: ['2H'] } });
  arena.receive(host, { type: 'game:queue', cardIds: ['7C'] });
  events.length = 0;
  arena.receive(guest, { type: 'game:action', action: { type: 'watch_four_pairs', enabled: true } });
  assert.deepEqual(events, ['guest']);
  arena.receive(guest, { type: 'game:action', action: { type: 'pass' } });
  assert.ok(game.fourPairsWindow);
  assert.equal(game.lastCombo?.cards[0].id, '2H');
  game.turnEndsAt = Date.now() - 1;
  arena.sweep(Date.now());
  assert.ok(!game.fourPairsWindow);
  assert.equal(game.lastCombo?.cards[0].id, '7C');
  assert.equal(game.players[0].queuedCardIds, undefined);
  assert.equal(game.currentTurn, 1);
  assert.ok(room.players.every(p => !p.afk));
});

for (const release of ['timeout', 'spectate', 'disconnect', 'reviewed']) {
  test(`Tiến Lên holds the next deal only for the first presentation until ${release}`, t => {
    const arena = createArena(true);
    t.after(() => arena.dispose());
    const errors: string[] = [];
    const peer = (): Peer => ({
      readyState: 1, close() {},
      send(data) {
        const message = JSON.parse(data);
        if (message.type === 'error') errors.push(message.error);
      },
    });
    const host = peer(), guest = peer();
    const owner = arena.connect(host);
    const other = arena.connect(guest);
    arena.receive(host, { type: 'room:create', gameId: 'tienlen' });
    const room = arena.rooms.get(owner.roomCode!)!;
    room.tienLenRules.allowInstantWin = false;
    arena.receive(guest, { type: 'room:join', code: room.code });
    arena.receive(guest, { type: 'room:seat', position: 1 });
    arena.receive(guest, { type: 'room:ready', ready: true, autoReady: true });
    arena.receive(host, { type: 'room:add_bot', position: 2 });
    arena.receive(host, { type: 'room:start' });
    const game = room.gameState!;
    assert.ok(game.gameId === 'tienlen');
    game.currentTurn = 0;
    game.mustIncludeCardId = null;
    game.players[0].hand = createDeck().filter(c => ['13D', '13H'].includes(c.id));
    game.players[1].hand = createDeck().filter(c => ['14S', '14C'].includes(c.id));
    game.players[2].hand = createDeck().filter(c => c.id === '6S');
    arena.receive(guest, { type: 'game:queue', cardIds: ['14S', '14C'] });
    arena.receive(host, { type: 'game:action', action: { type: 'play', cardIds: ['13D', '13H'] } });
    const due = game.queuedPlayAt!;
    assert.ok(due);
    arena.sweep(due - 1);
    assert.equal(game.phase, 'playing');
    assert.equal(game.lastCombo?.cards[0].r, 13);
    arena.sweep(due);
    assert.equal(game.phase, 'gameover');
    assert.equal(game.settledAt, due);
    assert.equal(game.lastCombo?.cards[0].r, 14);
    assert.ok(room.players.every(p => !p.afk && p.reviewing === !p.isBot));
    arena.receive(host, { type: 'room:reviewed', deal: 1 });
    arena.receive(guest, { type: 'room:reviewed', deal: 0 });
    const player = room.players.find(p => p.id === other.playerId)!;
    arena.sweep(game.settledAt! + 7999);
    assert.equal(player.reviewing, true);
    arena.receive(host, { type: 'room:start' });
    assert.equal(room.deal, 1);
    assert.deepEqual(errors, ['Chờ người chơi xem xong bảng điểm.']);
    if (release === 'timeout') arena.sweep(game.settledAt! + 8000);
    if (release === 'spectate') arena.receive(guest, { type: 'room:seat', position: null });
    if (release === 'disconnect') arena.disconnect(guest);
    if (release === 'reviewed') arena.receive(guest, { type: 'room:reviewed', deal: 1 });
    assert.equal(player.reviewing, false);
    arena.receive(host, { type: 'room:start' });
    assert.equal(room.deal, 2, errors.join(', '));
  });
}

for (const { id } of GAME_LIST) for (const guestReady of [false, true]) {
  test(`${id}: a timed-out host can play again with a ${guestReady ? 'ready' : 'waiting'} guest`, t => {
    const arena = createArena(true);
    t.after(() => arena.dispose());
    const peer = (): Peer => ({
      readyState: 1, close() {},
      send(data) {
        const message = JSON.parse(data);
        if (message.type === 'error') assert.fail(message.error);
      },
    });
    const host = peer(), guest = peer();
    const owner = arena.connect(host);
    const other = arena.connect(guest);
    arena.receive(host, { type: 'room:create', gameId: id });
    const room = arena.rooms.get(owner.roomCode!)!;
    arena.receive(guest, { type: 'room:join', code: room.code });
    arena.receive(guest, { type: 'room:seat', position: 1 });
    for (const position of [2, 3]) arena.receive(host, { type: 'room:add_bot', position });
    const bots = room.players.filter(p => p.isBot).map(p => p.id);
    // Both deals must give the host a turn, without an instant win.
    let seed = 20261222;
    t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    arena.receive(host, { type: 'room:start' });
    const first = room.gameState!;
    assert.notEqual(first.phase, 'gameover');
    assert.deepEqual(first.players.map(p => p.id), [owner.playerId, ...bots]);
    for (let i = 0; first.phase !== 'gameover' && i < 400; i++) {
      first.turnEndsAt = Date.now() - 1;
      arena.sweep(Date.now());
    }
    assert.equal(first.phase, 'gameover');
    assert.equal(room.players[0].afk, true);
    arena.receive(host, { type: 'room:reviewed', deal: room.deal });
    if (guestReady) arena.receive(guest, { type: 'room:ready', ready: true, autoReady: false });
    arena.receive(host, { type: 'room:start' });
    const expected = guestReady ? [owner.playerId, other.playerId, ...bots] : [owner.playerId, ...bots];
    const next = room.gameState!;
    assert.notEqual(next.phase, 'gameover');
    assert.deepEqual(next.players.map(p => p.id), expected);
    assert.equal(room.players[0].afk, false);
    assert.ok(next.players[0].hand.length);
    for (let i = 0; i < 50 && next.phase !== 'gameover'; i++) {
      const actor = id === 'cao' || id === 'binh' ? next.players[0] : next.players[next.currentTurn];
      if (actor.isBot) {
        assert.ok(room.botDue);
        arena.sweep(room.botDue);
        continue;
      }
      const action = chooseBotAction(next, actor.id);
      assert.ok(action);
      const before = structuredClone(next);
      const client = actor.id === owner.playerId ? host : guest;
      arena.receive(client, { type: 'game:action', action, turnEndsAt: next.turnEndsAt });
      assert.notDeepEqual(next, before);
      if (client === host) return;
    }
    assert.fail('The host did not act in the next round');
  });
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
  const { room: { code, players: [owner] } } = await request(host, { type: 'room:create', gameId: 'lieng' });
  assert.equal(owner.position, 0);
  assert.equal(owner.ready, true);
  assert.equal(owner.chips, 0);
  await request(host, { type: 'room:seat', position: null });
  const unseated = await request(host, { type: 'room:change_game', gameId: 'cao' }, 'error');
  assert.match(unseated.error!, /chọn ghế/);
  const ready = { type: 'room:ready', ready: true, autoReady: true };
  await request(host, ready, 'error');
  await request(host, { type: 'room:start' }, 'error');
  for (const player of clients.slice(1)) await request(player, { type: 'room:join', code });
  await request(host, { type: 'room:seat', position: 0 });
  await request(clients[1], { type: 'room:seat', position: 0 }, 'error');
  await request(clients[1], { type: 'room:seat', position: 1.5 }, 'error');
  await request(clients[1], { type: 'room:kick', playerId: owner.id }, 'error');
  for (let i = 1; i < clients.length; i++) {
    await request(clients[i], { type: 'room:seat', position: i });
    await request(clients[i], ready);
  }
  await request(host, { type: 'room:change_game', gameId: 'to' }, 'error');
  const started = await request(host, { type: 'room:start' });
  assert.equal(started.room.players.length, 5);
  assert.ok(started.room.players.every(player => !('resumeKey' in player)));
  assert.equal(started.gameState?.phase, 'betting');
  await request(host, { type: 'room:kick', playerId: started.room.players[1].id }, 'error');
  await request(host, { type: 'room:seat', position: null }, 'error');
  for (const type of ['room:start', 'room:add_bot', 'room:remove_bot', 'room:change_game', 'room:tienlen_rules', 'room:phom_fish', 'room:phom_progressive', 'room:sam_instant_win']) {
    const reply = await request(host, { type, gameId: 'cao' }, 'error');
    assert.match(reply.error!, /đang diễn ra/);
  }
  await request(clients[1], { type: 'game:action', action: { type: 'call' } }, 'error');
  await request(host, { type: 'game:action', action: { type: 'raise', amount: 200 } });
  await request(clients[4], { type: 'room:leave' }, 'room:left');
  await request(clients[4], {
    type: 'room:resume', code, playerId: started.room.players[0].id, resumeKey: 'wrong-key',
  }, 'room:left');
  const waiting = await request(host, { type: 'room:change_game', gameId: 'to' });
  assert.equal(waiting.gameState, null);
  assert.deepEqual(waiting.room.players.map(p => p.chips), [0, 0, 0, 0]);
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
  await request(host, { type: 'room:phom_fish', enabled: true }, 'error');
  const disabled = await request(clients[1], { type: 'room:phom_progressive', enabled: true }, 'error');
  assert.match(disabled.error!, /chủ phòng/);
  await request(host, { type: 'room:phom_progressive', enabled: true });
  await request(clients[1], { ...ready, ready: false, autoReady: false });
  await request(clients[2], { ...ready, autoReady: false });
  await request(clients[3], { type: 'room:seat', position: null });
  const deal = await request(host, { type: 'room:start' });
  assert.deepEqual(deal.gameState?.players.map(p => p.id), [owner.id, started.room.players[2].id]);
  assert.equal(deal.room.players[0].ready, true);
  assert.equal(deal.room.players[2].ready, false);
  const spectator = await request(clients[4], { type: 'room:join', code });
  assert.ok(spectator.gameState?.players.every(p => p.hand.every(c => c.hidden)));
  await request(clients[1], { type: 'game:action', action: { type: 'draw' } }, 'error');
  await request(clients[4], { type: 'room:leave' }, 'room:left');
  const midRound = await request(host, { type: 'room:phom_progressive', enabled: false }, 'error');
  assert.match(midRound.error!, /đang diễn ra/);

  // A fresh table starts at zero, even for people who played together in a different room.
  const [newHost, guest] = clients.slice(3);
  await request(newHost, { type: 'room:leave' }, 'room:left');
  const fresh = await request(newHost, { type: 'room:create', gameId: 'cao', betAmount: 100 });
  await request(guest, { type: 'room:join', code: fresh.room.code });
  await request(guest, { type: 'room:seat', position: 1 });
  await request(newHost, { type: 'room:start' }, 'error');
  await request(guest, ready);
  let scores = [0, 0];
  for (let round = 0; round < 2; round++) {
    const start = await request(newHost, { type: 'room:start' }, 'room:state', msg => msg.gameState?.phase === 'reveal');
    assert.deepEqual(start.room.players.map(p => p.chips), scores);
    assert.deepEqual(start.gameState!.players.map(p => p.openingScore), scores);
    const reveal = { type: 'game:action', action: { type: 'reveal_all' } };
    const partial = await request(newHost, reveal);
    assert.deepEqual(partial.room.players.map(p => p.chips), scores);
    // The guest can still receive the host's reveal before its own action is processed.
    const end = await request(guest, reveal, 'room:state', msg => msg.gameState?.phase === 'gameover');
    assert.equal(end.gameState!.phase, 'gameover');
    scores = end.gameState!.players.map((seat, i) => scores[i] + seat.delta);
    assert.deepEqual(end.room.players.map(p => p.chips), scores);
    assert.equal(scores[0] + scores[1], 0);
    if (!round) assert.equal(Math.abs(scores[0]), 100);
    const reviewed = { type: 'room:reviewed', deal: end.room.deal };
    await request(newHost, reviewed);
    await request(guest, reviewed);
  }
  await request(guest, { type: 'room:leave' }, 'room:left');
  const back = await request(guest, { type: 'room:join', code: fresh.room.code });
  assert.deepEqual(back.room.players.map(p => p.chips), [scores[0], 0]);
});
