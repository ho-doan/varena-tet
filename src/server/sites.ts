import { createArena, type Member, type Peer, type Room } from './arena.ts';

interface Statement {
  bind(...values: (string | number)[]): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database { prepare(sql: string): Statement }

interface Session {
  token: string;
  member: Member;
  seen: number;
  version: number;
  events: string[];
}
interface State {
  rooms: Room[];
  sessions: Session[];
}
interface Row { revision: number; state: string }
interface Exchange {
  token?: string;
  version?: number;
  command?: Record<string, unknown>;
}

const SESSION_MS = 35_000;
const MAX_CLIENTS = 48;
const MAX_STATE_BYTES = 900_000;

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Only transient effects are queued. Hands are always projected for the
// authenticated seat at delivery time, never stored in another user's inbox.
function peerFor(session: Session): Peer {
  return {
    readyState: 1,
    close() { session.seen = 0; },
    invalidate() { session.version++; },
    send(data) {
      session.events.push(data);
      if (session.events.length > 20) session.events.shift();
    },
  };
}

function exchange(state: State, request: Exchange) {
  const now = Date.now();
  const arena = createArena(true);
  const peers = new Map<Session, Peer>();
  for (const room of state.rooms) arena.rooms.set(room.code, room);
  for (const session of state.sessions) {
    const peer = peerFor(session);
    peers.set(session, peer);
    arena.attach(peer, session.member);
  }
  for (const [session, peer] of peers) {
    if (now - session.seen > SESSION_MS) {
      arena.disconnect(peer, session.seen + SESSION_MS);
      peers.delete(session);
    }
  }
  arena.sweep(now);

  let current: Session | undefined;
  if (!request.token) {
    if (peers.size >= MAX_CLIENTS) return reply({ error: 'Sảnh đã đầy.' }, 503);
    current = {
      token: crypto.randomUUID(), member: { playerId: '', roomCode: null },
      seen: now, version: 0, events: [],
    };
    const peer = peerFor(current);
    current.member = arena.connect(peer);
    peers.set(current, peer);
  } else {
    current = state.sessions.find(s => s.token === request.token);
    if (!current || !peers.has(current)) return reply({ error: 'Phiên đã hết hạn.' }, 401);
    const peer = peers.get(current)!;
    if (now - current.seen >= 10_000) current.seen = now;
    const cmd = request.command;
    if (cmd?.type === 'disconnect') {
      arena.disconnect(peer);
      peers.delete(current);
    } else {
      if (cmd) arena.receive(peer, cmd);
      if (request.version !== current.version) arena.snapshot(peer);
    }
  }
  const messages = current.events.splice(0).map(line => JSON.parse(line));
  state.rooms = [...arena.rooms.values()];
  state.sessions = [...peers.keys()].filter(s => s.seen > 0);
  return reply({ token: current.token, version: current.version, messages });
}

// Use a revision check so two Workers handling simultaneous moves cannot
// overwrite one another. Re-evaluate a losing move against the latest deal.
export async function serveArena(request: Request, db: Database) {
  if (request.method !== 'POST') return reply({ error: 'POST required' }, 405);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  if (Number(request.headers.get('content-length')) > 8192) return reply({}, 413);
  const raw = await request.text();
  if (raw.length > 8192) return reply({}, 413);
  let input: Exchange;
  try { input = JSON.parse(raw); } catch { return reply({}, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      (input.token !== undefined && typeof input.token !== 'string') ||
      (input.command !== undefined && (!input.token || typeof input.command?.type !== 'string'))) {
    return reply({}, 400);
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await db.prepare('SELECT revision, state FROM arena WHERE id = 1').first<Row>();
    const state: State = row ? JSON.parse(row.state) : { rooms: [], sessions: [] };
    const response = exchange(state, input);
    // Keep socket references request-local. Reattach by membership on each read.
    const data = JSON.stringify(state, (key, value) => key === 'ws' ? null : value);
    if (data === row?.state) return response;
    if (new TextEncoder().encode(data).length > MAX_STATE_BYTES) return reply({}, 503);
    const write = row
      ? db.prepare('UPDATE arena SET state = ?, revision = revision + 1 WHERE id = 1 AND revision = ?').bind(data, row.revision)
      : db.prepare('INSERT OR IGNORE INTO arena (id, revision, state) VALUES (1, 1, ?)').bind(data);
    if ((await write.run()).meta.changes === 1) return response;
  }
  return reply({ error: 'Hãy thử lại.' }, 503);
}
