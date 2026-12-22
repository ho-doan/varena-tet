/**
 * Real-time authoritative WebSocket server for Tết Tụ Tập.
 * Serves the built Astro site and WebSocket room multiplayer on port 3000.
 */

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createArena } from './src/server/arena.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json());

app.use('/server', (_req, res) => { res.sendStatus(404); });
app.use(express.static(path.join(__dirname, 'dist')));

const arena = createArena();
const { rooms, getRoomSummary } = arena;
const lastPong = new WeakMap<WebSocket, number>();

// REST endpoints
app.get('/api/rooms', (_req, res) => {
  const list = Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary);
  res.json({ rooms: list });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

export const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

// Keep a dropped seat for reconnects. A network loss must never abort an active deal.
const heartbeat = setInterval(() => {
  const now = Date.now();
  for (const socket of wss.clients) {
    if (now - (lastPong.get(socket) ?? now) >= 9_000) socket.terminate();
    else if (socket.readyState === WebSocket.OPEN) socket.ping();
  }
  arena.sweep(now);
}, 3_000);
heartbeat.unref();
server.on('close', () => {
  clearInterval(heartbeat);
  arena.dispose();
});

wss.on('connection', (ws: WebSocket) => {
  lastPong.set(ws, Date.now());
  ws.on('error', () => ws.terminate());
  ws.on('pong', () => lastPong.set(ws, Date.now()));
  arena.connect(ws);
  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(String(raw));
      if (!value || typeof value !== 'object' || !('type' in value)) return;
      msg = value;
    } catch {
      return;
    }
    arena.receive(ws, msg);
  });

  ws.on('close', () => arena.disconnect(ws));
});

server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  const address = server.address();
  console.log(`Tết Tụ Tập running on http://localhost:${typeof address === 'object' && address ? address.port : PORT} (WebSocket /ws)`);
});
