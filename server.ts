/**
 * Real-time authoritative WebSocket server for Sòng Bài 52.
 * Serves the pure HTML/CSS/JS static frontend (no React) + WebSocket room multiplayer on port 3000.
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GAME_META, createGameState, applyAction, sanitizeStateForPlayer } from './public/js/engines.js';
import { chooseBotAction } from './public/js/bots.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json());

// Serve pure static HTML/CSS/JS frontend
const distDir = path.join(__dirname, 'dist');
const publicDir = path.join(__dirname, 'public');
const srcAssetsDir = path.join(__dirname, 'src', 'assets');

if (fs.existsSync(srcAssetsDir)) {
  app.use('/src/assets', express.static(srcAssetsDir));
}
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}

interface RoomPlayer {
  id: string;
  name: string;
  chips: number;
  isBot: boolean;
  ready: boolean;
  ws: WebSocket | null;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  ts: number;
}

interface Room {
  code: string;
  gameId: string;
  hostId: string;
  betAmount: number;
  maxPlayers: number;
  players: RoomPlayer[];
  gameState: any | null;
  chat: ChatMessage[];
  botTimer: NodeJS.Timeout | null;
  createdAt: number;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, { playerId: string; roomCode: string | null }>();

function makeId(prefix = 'p') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function safeName(name: unknown): string {
  const clean = String(name ?? '').trim().slice(0, 20);
  return clean || 'Khách';
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getRoomSummary(room: Room) {
  const meta = GAME_META[room.gameId as keyof typeof GAME_META];
  return {
    code: room.code,
    gameId: room.gameId,
    gameName: meta ? meta.name : room.gameId,
    hostName: room.players.find((p) => p.id === room.hostId)?.name || 'Chủ phòng',
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
    betAmount: room.betAmount,
    status: room.gameState && room.gameState.phase !== 'gameover' ? 'playing' : 'waiting',
  };
}

function broadcastRoomList() {
  const list = Array.from(rooms.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 24)
    .map(getRoomSummary);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      sendJson(client, { type: 'room:list', rooms: list });
    }
  });
}

function broadcastRoomState(room: Room) {
  const playersInfo = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    chips: p.chips,
    isBot: p.isBot,
    ready: p.ready,
    connected: p.isBot || (p.ws !== null && p.ws.readyState === WebSocket.OPEN),
  }));

  for (const p of room.players) {
    if (p.isBot || !p.ws || p.ws.readyState !== WebSocket.OPEN) continue;
    sendJson(p.ws, {
      type: 'room:state',
      room: {
        code: room.code,
        gameId: room.gameId,
        hostId: room.hostId,
        betAmount: room.betAmount,
        maxPlayers: room.maxPlayers,
        players: playersInfo,
        chat: room.chat.slice(-25),
      },
      gameState: room.gameState ? sanitizeStateForPlayer(room.gameState, p.id) : null,
    });
  }
}

function syncChipsFromGame(room: Room) {
  if (!room.gameState) return;
  for (const gp of room.gameState.players) {
    const rp = room.players.find((x) => x.id === gp.id);
    if (rp) rp.chips = gp.chips;
  }
}

function clearBotTimer(room: Room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function scheduleBotTurn(room: Room) {
  clearBotTimer(room);
  if (!room.gameState || room.gameState.phase === 'gameover') return;

  let botPlayer: any = null;
  if (room.gameId === 'binh' && room.gameState.phase === 'arranging') {
    botPlayer = room.gameState.players.find((p: any) => p.isBot && !p.submitted);
  } else if (room.gameId === 'cao' && room.gameState.phase === 'reveal') {
    botPlayer = room.gameState.players.find((p: any) => p.isBot && !p.done);
  } else {
    const cur = room.gameState.players[room.gameState.currentTurn];
    if (cur && cur.isBot) botPlayer = cur;
  }

  if (!botPlayer) return;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.gameState || room.gameState.phase === 'gameover') return;
    const action = chooseBotAction(room.gameState, botPlayer.id);
    if (!action) return;
    const res = applyAction(room.gameState, botPlayer.id, action);
    if (res.ok) {
      syncChipsFromGame(room);
      broadcastRoomState(room);
      if (res.sound) {
        room.players.forEach((p) => sendJson(p.ws, { type: 'sfx', sound: res.sound }));
      }
      if (room.gameState.phase !== 'gameover') {
        scheduleBotTurn(room);
      } else {
        broadcastRoomList();
      }
    }
  }, 750);
}

function leaveCurrentRoom(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode) return;
  const room = rooms.get(meta.roomCode);
  meta.roomCode = null;
  if (!room) return;

  const idx = room.players.findIndex((p) => p.id === meta.playerId);
  if (idx !== -1) {
    room.players.splice(idx, 1);
  }

  const humansLeft = room.players.filter((p) => !p.isBot);
  if (humansLeft.length === 0) {
    clearBotTimer(room);
    rooms.delete(room.code);
  } else {
    if (!humansLeft.some((p) => p.id === room.hostId)) {
      room.hostId = humansLeft[0].id;
    }
    if (room.gameState && room.gameState.phase !== 'gameover') {
      // Stop active hand cleanly if a human leaves mid-round
      room.gameState = null;
    }
    broadcastRoomState(room);
  }
  broadcastRoomList();
}

// REST endpoints
app.get('/api/rooms', (_req, res) => {
  const list = Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary);
  res.json({ rooms: list });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Pure HTML fallback
app.get('*', (_req, res) => {
  const distIndex = path.join(distDir, 'index.html');
  const rootIndex = path.join(__dirname, 'index.html');
  if (fs.existsSync(rootIndex)) {
    res.sendFile(rootIndex);
  } else if (fs.existsSync(distIndex)) {
    res.sendFile(distIndex);
  } else {
    res.status(404).send('index.html not found');
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws: WebSocket) => {
  const playerId = makeId('u');
  socketMeta.set(ws, { playerId, roomCode: null });

  sendJson(ws, {
    type: 'welcome',
    playerId,
    rooms: Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary),
  });

  ws.on('message', (raw) => {
    let msg: any;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const meta = socketMeta.get(ws);
    if (!meta) return;

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong', ts: Date.now() });
      return;
    }

    if (msg.type === 'room:list') {
      sendJson(ws, {
        type: 'room:list',
        rooms: Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary),
      });
      return;
    }

    if (msg.type === 'room:create') {
      leaveCurrentRoom(ws);
      const gameId = GAME_META[msg.gameId as keyof typeof GAME_META] ? msg.gameId : 'tienlen';
      const gameMeta = GAME_META[gameId as keyof typeof GAME_META];
      const betAmount = Math.max(50, Math.min(5000, Number(msg.betAmount) || gameMeta.defaultBet));
      const code = makeRoomCode();
      const player: RoomPlayer = {
        id: meta.playerId,
        name: safeName(msg.name),
        chips: 2000,
        isBot: false,
        ready: true,
        ws,
      };
      const room: Room = {
        code,
        gameId,
        hostId: player.id,
        betAmount,
        maxPlayers: gameMeta.maxPlayers,
        players: [player],
        gameState: null,
        chat: [{ id: makeId('m'), sender: 'Hệ thống', text: `Phòng ${code} (${gameMeta.name}) đã sẵn sàng.`, ts: Date.now() }],
        botTimer: null,
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      meta.roomCode = code;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:join') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'error', error: `Không tìm thấy phòng ${code}.` });
        return;
      }
      if (room.players.length >= room.maxPlayers) {
        sendJson(ws, { type: 'error', error: 'Phòng đã đầy.' });
        return;
      }
      if (room.gameState && room.gameState.phase !== 'gameover') {
        sendJson(ws, { type: 'error', error: 'Ván đấu đang diễn ra, vui lòng chờ.' });
        return;
      }
      leaveCurrentRoom(ws);
      room.players.push({
        id: meta.playerId,
        name: safeName(msg.name),
        chips: 2000,
        isBot: false,
        ready: true,
        ws,
      });
      meta.roomCode = code;
      room.chat.push({ id: makeId('m'), sender: 'Hệ thống', text: `${safeName(msg.name)} đã vào phòng.`, ts: Date.now() });
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:leave') {
      leaveCurrentRoom(ws);
      sendJson(ws, { type: 'room:left' });
      return;
    }

    const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
    if (!room) return;

    if (msg.type === 'room:add_bot') {
      if (room.hostId !== meta.playerId) return;
      if (room.players.length >= room.maxPlayers) {
        sendJson(ws, { type: 'error', error: 'Bàn đã đủ người.' });
        return;
      }
      const botNames = ['Minh Quân', 'Bảo Ngọc', 'Hoàng Long', 'Thảo Vy', 'Quốc Anh'];
      const botCount = room.players.filter((p) => p.isBot).length;
      room.players.push({
        id: makeId('bot'),
        name: `Bot ${botNames[botCount % botNames.length]}`,
        chips: 2000,
        isBot: true,
        ready: true,
        ws: null,
      });
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:remove_bot') {
      if (room.hostId !== meta.playerId) return;
      const lastBotIdx = room.players.map((p) => p.isBot).lastIndexOf(true);
      if (lastBotIdx !== -1) {
        room.players.splice(lastBotIdx, 1);
        broadcastRoomState(room);
        broadcastRoomList();
      }
      return;
    }

    if (msg.type === 'room:change_game') {
      if (room.hostId !== meta.playerId) return;
      if (room.gameState && room.gameState.phase !== 'gameover') return;
      const nextGame = GAME_META[msg.gameId as keyof typeof GAME_META];
      if (!nextGame) return;
      room.gameId = nextGame.id;
      room.maxPlayers = nextGame.maxPlayers;
      room.betAmount = Math.max(50, Math.min(5000, Number(msg.betAmount) || nextGame.defaultBet));
      if (room.players.length > room.maxPlayers) {
        room.players = room.players.slice(0, room.maxPlayers);
      }
      room.gameState = null;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:start') {
      if (room.hostId !== meta.playerId) return;
      if (room.players.length < 2) {
        sendJson(ws, { type: 'error', error: 'Cần tối thiểu 2 người (hoặc thêm Bot) để bắt đầu.' });
        return;
      }
      clearBotTimer(room);
      room.players.forEach((p) => {
        if (p.chips < room.betAmount * 2) p.chips = 2000;
      });
      room.gameState = createGameState(room.gameId, room.players, {
        betAmount: room.betAmount,
        dealerIndex: room.players.length - 1,
      });
      broadcastRoomState(room);
      broadcastRoomList();
      room.players.forEach((p) => sendJson(p.ws, { type: 'sfx', sound: 'deal' }));
      scheduleBotTurn(room);
      return;
    }

    if (msg.type === 'game:action') {
      if (!room.gameState) return;
      const res = applyAction(room.gameState, meta.playerId, msg.action || {});
      if (!res.ok) {
        sendJson(ws, { type: 'error', error: res.error || 'Nước đi không hợp lệ.' });
        return;
      }
      syncChipsFromGame(room);
      broadcastRoomState(room);
      if (res.sound) {
        room.players.forEach((p) => sendJson(p.ws, { type: 'sfx', sound: res.sound }));
      }
      if (room.gameState.phase !== 'gameover') {
        scheduleBotTurn(room);
      } else {
        broadcastRoomList();
      }
      return;
    }

    if (msg.type === 'room:chat') {
      const text = String(msg.text ?? '').trim().slice(0, 140);
      if (!text) return;
      const sender = room.players.find((p) => p.id === meta.playerId)?.name || 'Khách';
      room.chat.push({ id: makeId('m'), sender, text, ts: Date.now() });
      if (room.chat.length > 40) room.chat.shift();
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'room:reaction') {
      const allowedReactions = new Set([
        'ball', 'firecracker', 'tomato', 'lixi', 'flower', 'beer', 'slipper', 'kiss',
        '😂', '👏', '🔥', '😮', '😎', '😭',
      ]);
      const reactionId = String(msg.reactionId || '').trim();
      if (!allowedReactions.has(reactionId)) return;
      const now = Date.now();
      const prev = (ws as any)._lastReactionTs || 0;
      if (now - prev < 350) return;
      (ws as any)._lastReactionTs = now;
      const sender = room.players.find((p) => p.id === meta.playerId);
      const targetId = msg.targetId ? String(msg.targetId) : null;
      const validTarget = targetId && room.players.some((p) => p.id === targetId) ? targetId : null;
      const payload = {
        type: 'room:reaction',
        fromId: meta.playerId,
        fromName: sender?.name || 'Khách',
        targetId: validTarget,
        reactionId,
        ts: now,
      };
      room.players.forEach((p) => {
        if (!p.isBot) sendJson(p.ws, payload);
      });
    }
  });

  ws.on('close', () => {
    leaveCurrentRoom(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Sòng Bài 52 running on http://localhost:${PORT} (WebSocket /ws)`);
});
