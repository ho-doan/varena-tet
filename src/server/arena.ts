/** Shared authoritative room rules. Node pushes updates, Sites pulls snapshots on demand. */
import { GAME_RULES, phaseRule } from '../game/rules.ts';
import { reviewEndsAt } from '../game/lifecycle.ts';
import { BOT_NAMES, isGameId, type GameId } from '../game/engines/meta.ts';
import { isPlayerAction, tableScore, type GameState } from '../game/gameTypes.ts';
import { GAME_META, dealAtTable, sanitizeStateForPlayer } from '../game/engines.ts';
import { expireTurn, nextTurnEvent, playTurn, queueCards, startTurn } from '../game/turns.ts';
import { nextPokerDealer } from '../game/engines/poker.ts';
import { chooseBotAction, nextBot } from '../game/bots.ts';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules.ts';
import { tienLenOpeningOrder } from '../game/engines/tienlen.ts';
import { isAvatar } from '../game/components/constants.ts';

export interface Peer {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  invalidate?(): void;
}

export interface Member {
  playerId: string;
  name?: string;
  avatar?: number;
  roomCode: string | null;
  lastReactionTs?: number;
}

interface RoomPlayer {
  id: string;
  name: string;
  avatar?: number;
  chips: number;
  isBot: boolean;
  ready: boolean;
  autoReady: boolean;
  reviewing?: boolean;
  position: number | null;
  ws: Peer | null;
  resumeKey?: string;
  afk?: boolean;
  disconnectedAt?: number;
}

interface ChatMessage {
  id: string;
  senderId?: string;
  sender: string;
  text: string;
  ts: number;
}

export interface Room {
  phomFish: boolean;
  phomProgressive: boolean;
  samInstantWin: boolean;
  tienLenOpeningOrder?: string[];
  tienLenRules: TienLenRules;
  code: string;
  gameId: GameId;
  hostId: string;
  betAmount: number;
  maxPlayers: number;
  players: RoomPlayer[];
  gameState: GameState | null;
  deal: number;
  chat: ChatMessage[];
  botDue?: number;
  botTimer: NodeJS.Timeout | null;
  turnTimer?: NodeJS.Timeout;
  createdAt: number;
}

export function createArena(pull = false) {
  const clients = new Set<Peer>();
  const rooms = new Map<string, Room>();
  const socketMeta = new WeakMap<Peer, Member>();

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

  function sendJson(ws: Peer | null, payload: unknown) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function occupied(room: Room) {
    return room.players.filter(p => p.position !== null).sort((a, b) => a.position! - b.position!);
  }

  function online(p: RoomPlayer) {
    return p.isBot || (!p.afk && p.ws?.readyState === 1);
  }

  function getRoomSummary(room: Room) {
    const meta = GAME_META[room.gameId];
    const seats = occupied(room).map(p => ({
      position: p.position, name: p.name, isBot: p.isBot, ready: p.id === room.hostId || p.ready, connected: online(p),
    }));
    return {
      code: room.code,
      gameId: room.gameId,
      gameName: meta ? meta.name : room.gameId,
      hostName: room.players.find((p) => p.id === room.hostId)?.name || 'Chủ phòng',
      playerCount: seats.length,
      seats,
      watchers: room.players.length - seats.length,
      maxPlayers: room.maxPlayers,
      betAmount: room.betAmount,
      status: room.gameState && room.gameState.phase !== 'gameover' ? 'playing' : 'waiting',
    };
  }

  function lobbySnapshot() {
    const people = [];
    for (const client of clients) {
      const meta = socketMeta.get(client);
      if (!meta || client.readyState !== 1) continue;
      const member = meta.roomCode ? rooms.get(meta.roomCode)?.players.find(p => p.ws === client) : null;
      if (meta.roomCode ? !member || !online(member) : !meta.name) continue;
      people.push({ id: meta.playerId, name: member?.name ?? meta.name, avatar: meta.avatar, code: meta.roomCode });
    }
    return { type: 'room:list', people, rooms: Array.from(rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary) };
  }

  let lastLobby = '';
  function broadcastRoomList() {
    if (pull) {
      for (const client of clients) if (!socketMeta.get(client)?.roomCode) client.invalidate?.();
      return;
    }
    const json = JSON.stringify(lobbySnapshot());
    if (json === lastLobby) return;
    lastLobby = json;
    for (const socket of clients) {
      if (socket.readyState === 1 && !socketMeta.get(socket)?.roomCode) socket.send(json);
    }
  }

  function broadcastRoomState(room: Room, only?: Peer, snapshot = false) {
    const playersInfo = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      chips: p.chips,
      isBot: p.isBot,
      ready: p.position !== null && (p.id === room.hostId || p.ready),
      position: p.position,
      autoReady: p.autoReady,
      reviewing: !!p.reviewing,
      connected: online(p),
    }));

    for (const p of room.players) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1 || (only && only !== p.ws)) continue;
      if (pull && !snapshot) {
        p.ws.invalidate?.();
        continue;
      }
      sendJson(p.ws, {
        type: 'room:state',
        resumeKey: p.resumeKey ??= crypto.randomUUID(),
        serverTime: Date.now(),
        room: {
          deal: room.deal,
          phomFish: GAME_RULES[room.gameId].settings.includes('phomFish') && room.phomFish,
          phomProgressive: room.phomProgressive,
          samInstantWin: room.samInstantWin,
          tienLenRules: room.tienLenRules,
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

  function settleTableScores(room: Room) {
    // Repeated snapshots and aborted hands cannot count a payout twice.
    if (room.gameState?.phase !== 'gameover') return;
    room.tienLenOpeningOrder = tienLenOpeningOrder(room.gameState);
    for (const gp of room.gameState.players) {
      const rp = room.players.find((x) => x.id === gp.id);
      if (rp) {
        rp.chips = tableScore(gp, room.gameState);
        rp.reviewing = !rp.isBot && rp.position !== null && online(rp);
      }
    }
  }

  function clearBotTimer(room: Room) {
    room.botDue = undefined;
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  function isGameOver(game: GameState) {
    return game.phase === 'gameover';
  }

  function clearTurnTimer(room: Room) {
    clearTimeout(room.turnTimer);
    room.turnTimer = undefined;
  }

  function expireReview(room: Room, now: number) {
    const game = room.gameState;
    if (game?.phase !== 'gameover' || !room.players.some(p => p.reviewing) ||
        now < (reviewEndsAt(game) ?? 0)) return false;
    for (const p of room.players) p.reviewing = false;
    broadcastRoomState(room);
    return true;
  }

  function expireRoom(room: Room, now = Date.now()) {
    const game = room.gameState;
    if (!game) return false;
    if (game.phase === 'gameover') return expireReview(room, now);
    if (now < (nextTurnEvent(game) ?? Infinity)) return false;
    const wasWaiting = game.fourPairsWindow;
    const queued = game.gameId === 'tienlen' && game.queuedPlayAt != null;
    const previousCombo = game.lastCombo;
    const optional = phaseRule(game)?.mode === 'decision';
    const expired = expireTurn(game, undefined, now);
    for (const p of room.players) {
      if (!optional && !p.isBot && expired.includes(p.id)) p.afk = true;
    }
    const sound = queued ? (game.lastCombo !== previousCombo ? 'play' : '') : wasWaiting ? '' : 'pass';
    publishTurn(room, isGameOver(game) ? 'win' : sound);
    return true;
  }

  function scheduleDeadline(room: Room) {
    clearTurnTimer(room);
    const game = room.gameState;
    if (pull || !game) return;
    const deadline = game.phase === 'gameover'
      ? room.players.some(p => p.reviewing) && reviewEndsAt(game)
      : nextTurnEvent(game);
    if (!deadline) return;
    room.turnTimer = setTimeout(() => {
      if (room.gameState === game && !expireRoom(room)) scheduleDeadline(room);
    }, Math.max(0, deadline - Date.now())).unref();
  }

  function publishTurn(room: Room, sound: string) {
    settleTableScores(room);
    scheduleDeadline(room);
    broadcastRoomState(room);
    if (sound) room.players.forEach(p => sendJson(p.ws, { type: 'sfx', sound }));
    scheduleBotTurn(room);
    broadcastRoomList();
  }

  function scheduleBotTurn(room: Room, due = false) {
    clearBotTimer(room);
    if (!room.gameState || room.gameState.phase === 'gameover' || room.gameState.fourPairsWindow) return;

    const botPlayer = nextBot(room.gameState);
    if (!botPlayer) return;

    if (pull && !due) {
      room.botDue = Date.now() + 750;
      return;
    }
    const play = () => {
      room.botTimer = null;
      if (!room.gameState || room.gameState.phase === 'gameover' || expireRoom(room)) return;
      const action = chooseBotAction(room.gameState, botPlayer.id);
      if (!action) return;
      const res = playTurn(room.gameState, botPlayer.id, action);
      if (res.ok) publishTurn(room, res.sound);
    };
    if (due) play();
    else room.botTimer = setTimeout(play, 750);
  }

  function leaveCurrentRoom(ws: Peer) {
    const meta = socketMeta.get(ws);
    if (!meta || !meta.roomCode) return;
    const room = rooms.get(meta.roomCode);
    meta.roomCode = null;
    if (!room) return;

    removeSeat(room, meta.playerId);
  }

  function removeSeat(room: Room, playerId: string) {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx !== -1) {
      room.players.splice(idx, 1);
    }

    const humansLeft = room.players.filter((p) => !p.isBot);
    if (humansLeft.length === 0) {
      clearBotTimer(room);
      clearTurnTimer(room);
      rooms.delete(room.code);
    } else {
      if (!humansLeft.some((p) => p.id === room.hostId)) {
        room.hostId = humansLeft[0].id;
      }
      if (room.gameState && room.gameState.phase !== 'gameover' && room.gameState.players.some(p => p.id === playerId)) {
        clearBotTimer(room);
        clearTurnTimer(room);
        room.gameState = null;
      }
      broadcastRoomState(room);
    }
    broadcastRoomList();
  }

  function sweep(now: number) {
    for (const room of rooms.values()) {
      if (pull && !expireRoom(room, now) && room.botDue && room.botDue <= now) scheduleBotTurn(room, true);
      const humans = room.players.filter(p => !p.isBot);
      const stale = humans.filter(p => p.disconnectedAt && now - p.disconnectedAt >= 90_000);
      if (!stale.length) continue;
      if (humans.length === stale.length) {
        clearBotTimer(room);
        clearTurnTimer(room);
        rooms.delete(room.code);
        broadcastRoomList();
      } else if (!room.gameState || isGameOver(room.gameState)) {
        for (const p of stale) removeSeat(room, p.id);
      }
    }
  }

  function dispose() {
    for (const room of rooms.values()) {
      clearTurnTimer(room);
      clearBotTimer(room);
    }
  }

  function attach(ws: Peer, member: Member) {
    clients.add(ws);
    socketMeta.set(ws, member);
    const room = member.roomCode && rooms.get(member.roomCode);
    if (room) {
      const player = room.players.find(p => p.id === member.playerId);
      if (player) player.ws = ws;
    }
  }

  function connect(ws: Peer) {
    const playerId = makeId('u');
    const member = { playerId, roomCode: null };
    attach(ws, member);
    sendJson(ws, {
      type: 'welcome',
      playerId,
      rooms: Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt).map(getRoomSummary),
    });
    return member;
  }

  function receive(ws: Peer, msg: Record<string, unknown>) {
    const meta = socketMeta.get(ws);
    if (!meta) return;

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong', ts: Date.now() });
      return;
    }

    if (msg.type === 'room:resume' && !meta.roomCode) {
      const room = rooms.get(String(msg.code));
      const p = room?.players.find(p => p.id === msg.playerId && !p.isBot);
      if (!room || !p?.resumeKey || p.resumeKey !== msg.resumeKey) {
        sendJson(ws, { type: 'room:left', playerId: meta.playerId });
        return;
      }
      if (p.ws && p.ws !== ws) {
        const old = socketMeta.get(p.ws);
        if (old) old.roomCode = null;
        p.ws.close();
      }
      meta.playerId = p.id;
      meta.name = p.name;
      meta.avatar = p.avatar;
      meta.roomCode = room.code;
      p.ws = ws;
      p.afk = false;
      p.disconnectedAt = undefined;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'lobby:hello' && !meta.roomCode) {
      meta.name = safeName(msg.name);
      meta.avatar = isAvatar(msg.avatar) ? msg.avatar : undefined;
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:list') {
      sendJson(ws, lobbySnapshot());
      return;
    }

    if (msg.type === 'room:create') {
      leaveCurrentRoom(ws);
      const gameId = isGameId(msg.gameId) ? msg.gameId : 'tienlen';
      const gameMeta = GAME_META[gameId];
      const betAmount = Math.max(50, Math.min(5000, Number(msg.betAmount) || gameMeta.defaultBet));
      const code = makeRoomCode();
      const player: RoomPlayer = {
        id: meta.playerId,
        avatar: meta.avatar,
        name: safeName(msg.name),
        chips: 0,
        isBot: false,
        position: 0, ready: false, autoReady: false,
        ws,
      };
      const room: Room = {
        phomFish: msg.phomFish === true,
        phomProgressive: msg.phomProgressive === true,
        samInstantWin: msg.samInstantWin !== false,
        tienLenRules: normalizeTienLenRules(msg.tienLenRules),
        code,
        gameId,
        hostId: player.id,
        betAmount,
        maxPlayers: gameMeta.maxPlayers,
        players: [player],
        deal: 0,
        gameState: null,
        chat: [{ id: makeId('m'), sender: 'Hệ thống', text: `Phòng ${code} (${gameMeta.name}) đã sẵn sàng.`, ts: Date.now() }],
        botTimer: null,
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      meta.name = player.name;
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
      if (meta.roomCode === code) return;
      leaveCurrentRoom(ws);
      meta.name = safeName(msg.name);
      room.players.push({
        id: meta.playerId,
        avatar: meta.avatar,
        name: safeName(msg.name),
        chips: 0,
        isBot: false,
        position: null, ready: false, autoReady: false,
        ws,
      });
      meta.roomCode = code;
      room.chat = room.chat.slice(-39);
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

    const member = room.players.find(p => p.ws === ws);
    if (!member) return;
    const playing = room.gameState && !isGameOver(room.gameState) ? room.gameState : null;
    const participating = playing?.players.some(p => p.id === member.id);
    const changesSettings = typeof msg.type === 'string' && ['room:change_game', 'room:tienlen_rules',
      'room:phom_fish', 'room:phom_progressive', 'room:sam_instant_win'].includes(msg.type);
    if (playing && (changesSettings || (typeof msg.type === 'string' &&
        ['room:start', 'room:kick', 'room:add_bot', 'room:remove_bot'].includes(msg.type)))) {
      sendJson(ws, { type: 'error', error: 'Ván đấu đang diễn ra, vui lòng chờ.' });
      return;
    }
    if (changesSettings && member.position === null) {
      sendJson(ws, { type: 'error', error: 'Hãy chọn ghế trước khi đổi cài đặt bàn.' });
      return;
    }

    if (msg.type === 'room:reviewed') {
      if (member.reviewing && room.deal === msg.deal) {
        member.reviewing = false;
        broadcastRoomState(room);
      }
      return;
    }
    if (msg.type === 'room:start' || msg.type === 'room:change_game') {
      expireReview(room, Date.now());
      if (occupied(room).some(p => p.reviewing && online(p))) {
        sendJson(ws, { type: 'error', error: 'Chờ người chơi xem xong bảng điểm.' });
        return;
      }
    }
    if (msg.type === 'room:seat') {
      const position = msg.position;
      if (participating || (position !== null && (typeof position !== 'number' || !Number.isInteger(position) ||
          position < 0 || position >= room.maxPlayers || room.players.some(p => p.position === position)))) {
        sendJson(ws, { type: 'error', error: 'Không thể chọn ghế này.' });
        return;
      }
      member.position = position;
      member.reviewing = false;
      member.ready = member.autoReady = false;
      member.afk = false;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:ready') {
      if (member.position === null || typeof msg.ready !== 'boolean' || typeof msg.autoReady !== 'boolean') {
        sendJson(ws, { type: 'error', error: 'Hãy chọn ghế trước khi sẵn sàng.' });
        return;
      }
      member.autoReady = msg.autoReady;
      member.ready = msg.ready || msg.autoReady;
      member.afk = false;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:kick') {
      const target = room.players.find(p => p.id === msg.playerId);
      if (member.id !== room.hostId || !target || target === member) {
        sendJson(ws, { type: 'error', error: 'Chỉ chủ phòng được đuổi thành viên khác.' });
        return;
      }
      const targetMeta = target.ws && socketMeta.get(target.ws);
      if (targetMeta) targetMeta.roomCode = null;
      sendJson(target.ws, { type: 'room:left', kicked: true });
      removeSeat(room, target.id);
      return;
    }

    if (msg.type === 'room:phom_fish' || msg.type === 'room:phom_progressive') {
      if (msg.type === 'room:phom_fish' && !GAME_RULES[room.gameId].settings.includes('phomFish')) {
        sendJson(ws, { type: 'error', error: 'Chỉ bàn Phỏm được bật tính cá.' });
        return;
      }
      if (room.hostId !== meta.playerId || !GAME_RULES[room.gameId].settings.includes('phomProgressive') || typeof msg.enabled !== 'boolean') {
        sendJson(ws, { type: 'error', error: 'Chỉ chủ phòng Phỏm hoặc Tá Lả được đổi tùy chọn này.' });
        return;
      }
      if (msg.type === 'room:phom_fish') room.phomFish = msg.enabled;
      else room.phomProgressive = msg.enabled;
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'room:sam_instant_win') {
      if (room.hostId !== meta.playerId || !GAME_RULES[room.gameId].settings.includes('samInstantWin') || typeof msg.enabled !== 'boolean') {
        sendJson(ws, { type: 'error', error: 'Chỉ chủ phòng Sâm Lốc được đổi luật tới trắng.' });
        return;
      }
      room.samInstantWin = msg.enabled;
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'room:tienlen_rules') {
      if (room.hostId !== meta.playerId || !GAME_RULES[room.gameId].settings.includes('tienLenRules')) {
        sendJson(ws, { type: 'error', error: 'Chỉ chủ phòng Tiến Lên được đổi luật.' });
        return;
      }
      room.tienLenRules = normalizeTienLenRules(msg.tienLenRules);
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'room:add_bot') {
      if (room.hostId !== meta.playerId) return;
      const position = Array.from({ length: room.maxPlayers }, (_, i) => i).find(i =>
        (msg.position === undefined || msg.position === i) && !room.players.some(p => p.position === i));
      if (position === undefined) {
        sendJson(ws, { type: 'error', error: 'Ghế này không còn trống.' });
        return;
      }
      const botName = BOT_NAMES.find(name => !room.players.some(p => p.isBot && p.name === 'Bot ' + name));
      room.players.push({
        id: makeId('bot'),
        name: `Bot ${botName}`,
        chips: 0,
        isBot: true,
        position, ready: true, autoReady: true,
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
      if (!isGameId(msg.gameId)) return;
      const nextGame = GAME_META[msg.gameId];
      const seated = occupied(room);
      if (seated.length > nextGame.maxPlayers) {
        sendJson(ws, { type: 'error', error: `${nextGame.name} chỉ hỗ trợ tối đa ${nextGame.maxPlayers} người.` });
        return;
      }
      if (room.gameId !== nextGame.id) room.tienLenOpeningOrder = undefined;
      if (seated.some(p => p.position! >= nextGame.maxPlayers)) seated.forEach((p, i) => { p.position = i; });
      for (const p of room.players) p.reviewing = false;
      room.gameId = nextGame.id;
      room.maxPlayers = nextGame.maxPlayers;
      room.betAmount = Math.max(50, Math.min(5000, Number(msg.betAmount) || nextGame.defaultBet));
      room.gameState = null;
      broadcastRoomState(room);
      broadcastRoomList();
      return;
    }

    if (msg.type === 'room:start') {
      if (room.hostId !== meta.playerId) return;
      if (room.gameId === 'xidach' && member.position === null) {
        sendJson(ws, { type: 'error', error: 'Chủ bàn cần chọn ghế để làm cái.' });
        return;
      }
      // The host just sent the start command, even if their last turn timed out.
      const ready = occupied(room).filter(p => p === member || (p.ready && online(p)));
      if (ready.length < 2) {
        sendJson(ws, { type: 'error', error: 'Cần ít nhất 2 ghế sẵn sàng để chia bài.' });
        return;
      }
      member.afk = false;
      clearBotTimer(room);
      room.deal++;
      for (const p of room.players) p.reviewing = false;
      ready.forEach((p) => {
        p.ready = p.autoReady;
      });
      room.gameState = dealAtTable(room.gameId, ready, {
        samInstantWin: room.samInstantWin,
        samOpenerId: room.gameState?.gameId === 'sam' ? room.gameState.results?.[0]?.playerId : undefined,
        cateOpenerId: room.gameState?.gameId === 'cate' ? room.gameState.results?.[0]?.playerId : undefined,
        phomFish: room.phomFish,
        phomProgressive: room.phomProgressive,
        tienLenOpeningOrder: room.tienLenOpeningOrder,
        tienLenRules: room.tienLenRules,
        betAmount: room.betAmount,
        dealerIndex: room.gameId === 'poker' ? nextPokerDealer(room.gameState, ready)
          : room.gameId === 'xidach' ? ready.indexOf(member) : ready.length - 1,
      });
      startTurn(room.gameState);
      publishTurn(room, 'deal');
      broadcastRoomList();
      return;
    }

    if ((msg.type === 'game:queue' || msg.type === 'game:action') && !participating) {
      sendJson(ws, { type: 'error', error: 'Bạn không tham gia ván này.' });
      return;
    }

    if (msg.type === 'game:queue') {
      const game = room.gameState;
      if (!game || expireRoom(room)) return;
      if ((msg.turnEndsAt === undefined || msg.turnEndsAt === game.turnEndsAt) &&
          Array.isArray(msg.cardIds) && msg.cardIds.every(id => typeof id === 'string') &&
          queueCards(game, meta.playerId, msg.cardIds)) {
        const wasAfk = member.afk;
        member.afk = false;
        broadcastRoomState(room, wasAfk ? undefined : ws);
        if (wasAfk) broadcastRoomList();
      } else broadcastRoomState(room, ws);
      return;
    }

    if (msg.type === 'game:action') {
      if (!room.gameState || expireRoom(room)) return;
      if (msg.turnEndsAt !== undefined && msg.turnEndsAt !== room.gameState.turnEndsAt) {
        broadcastRoomState(room, ws);
        return;
      }
      if (!isPlayerAction(msg.action)) {
        sendJson(ws, { type: 'error', error: 'Hành động không hợp lệ.' });
        return;
      }
      const wasWaiting = room.gameState.fourPairsWindow;
      const res = playTurn(room.gameState, meta.playerId, msg.action);
      if (!res.ok) {
        sendJson(ws, { type: 'error', error: res.error || 'Nước đi không hợp lệ.' });
        return;
      }
      if (msg.action.type === 'watch_four_pairs' && (!wasWaiting || room.gameState.fourPairsWindow)) {
        // A private toggle must neither notify opponents nor postpone a bot.
        broadcastRoomState(room, ws);
        return;
      }
      member.afk = false;
      publishTurn(room, res.sound);
      return;
    }

    if (msg.type === 'room:chat') {
      const text = String(msg.text ?? '').trim().slice(0, 140);
      if (!text) return;
      member.afk = false;
      room.chat.push({ id: makeId('m'), senderId: member.id, sender: member.name, text, ts: Date.now() });
      if (room.chat.length > 40) room.chat.shift();
      broadcastRoomState(room);
      broadcastRoomList();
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
      const prev = meta.lastReactionTs || 0;
      if (now - prev < 350) return;
      meta.lastReactionTs = now;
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
  }

  function disconnect(ws: Peer, at = Date.now()) {
    clients.delete(ws);
    const meta = socketMeta.get(ws);
    const room = meta?.roomCode && rooms.get(meta.roomCode);
    if (!room) return broadcastRoomList();
    const player = room.players.find(p => p.ws === ws);
    if (!player) return;
    player.ws = null;
    player.reviewing = false;
    player.disconnectedAt = at;
    broadcastRoomState(room);
    broadcastRoomList();
  }

  function snapshot(ws: Peer) {
    const code = socketMeta.get(ws)?.roomCode;
    const room = code && rooms.get(code);
    if (room) broadcastRoomState(room, ws, true);
    else sendJson(ws, lobbySnapshot());
  }

  return { rooms, connect, attach, receive, snapshot, disconnect, sweep, dispose, getRoomSummary };
}
