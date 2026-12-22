/**
 * Real-time WebSocket multiplayer client for Tết Tụ Tập.
 * Auto-detects same-origin /ws, supports custom server URL for static deployments (e.g. ChatGPT Sites).
 */

import type { GameId } from './engines/meta';
import type { TienLenRules } from './engines/tienlenRules';
import type { Player, PlayerAction, OnlineState } from './gameTypes';
import { ArenaHttp } from './arenaHttp';

const WS_URL_KEY = 'songbai52_ws_url';

export enum ConnectionStatus {
  Disconnected = 'disconnected',
  Connecting = 'connecting',
  Connected = 'connected',
}

interface RoomInfo {
  code: string;
  gameId: GameId;
  betAmount: number;
  maxPlayers: number;
}

export interface RoomSummary extends RoomInfo {
  seats: { position: number; name: string; isBot: boolean; ready: boolean; connected: boolean }[];
  watchers: number;
  gameName: string;
  hostName: string;
  playerCount: number;
  status: 'waiting' | 'playing';
}

export interface Room extends RoomInfo {
  deal: number;
  phomFish: boolean;
  phomProgressive: boolean;
  samInstantWin: boolean;
  tienLenRules: TienLenRules;
  hostId: string;
  players: (Player & { position: number | null; ready: boolean; autoReady: boolean; reviewing?: boolean; connected: boolean })[];
  chat: { id: string; senderId?: string; sender: string; text: string; ts: number }[];
}

export interface OnlinePerson {
  id: string;
  name: string;
  avatar?: number;
  code: string | null;
}

interface WelcomeMessage {
  type: 'welcome';
  playerId: string;
  rooms: RoomSummary[];
}

interface ReactionMessage {
  type: 'room:reaction';
  fromId: string;
  targetId: string | null;
  reactionId: string;
}

type ServerMessage =
  | WelcomeMessage
  | ReactionMessage
  | { type: 'room:list'; rooms: RoomSummary[]; people: OnlinePerson[] }
  | { type: 'room:state'; room: Room; gameState: OnlineState | null; resumeKey: string; serverTime: number }
  | { type: 'room:left'; playerId?: string; kicked?: boolean }
  | { type: 'pong' }
  | { type: 'sfx'; sound: string }
  | { type: 'error'; error: string };

interface RealtimeHandlers {
  onStatus?(status: ConnectionStatus, url: string): void;
  onWelcome?(msg: WelcomeMessage): void;
  onRoomList?(rooms: RoomSummary[]): void;
  onRoomState?(room: Room, game: OnlineState | null): void;
  onRoomLeft?(): void;
  onReaction?(msg: ReactionMessage): void;
  onSfx?(sound: string): void;
  onError?(message: string): void;
}

interface SeatTicket { code: string; playerId: string; resumeKey: string; url: string }

export class RealtimeClient {
  private readonly handlers: RealtimeHandlers;
  private ws: WebSocket | ArenaHttp | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private manualClose = false;
  private resume: SeatTicket | null = null;
  private readonly account: string | null;
  private turnEndsAt?: number;
  clockOffset = 0;
  playerId: string | null = null;
  status = ConnectionStatus.Disconnected;
  rooms: RoomSummary[] = [];
  people: OnlinePerson[] = [];

  constructor(handlers: RealtimeHandlers = {}, account: string | null = null) {
    this.handlers = handlers;
    this.account = account;
  }

  private seatKey(url: string) {
    return 'arena_seat_v1:' + JSON.stringify([this.account, url]);
  }

  private restoreSeat(url: string) {
    if (this.resume?.url === url) return;
    this.resume = null;
    if (!this.account) return;
    try {
      const ticket = JSON.parse(localStorage.getItem(this.seatKey(url)) ?? 'null');
      if (ticket?.url === url && [ticket.code, ticket.playerId, ticket.resumeKey].every(v => typeof v === 'string' && v)) {
        this.resume = ticket;
      }
    } catch { /* Browser storage unavailable. */ }
  }

  private saveSeat(ticket: SeatTicket | null) {
    const old = this.resume;
    if (ticket && old && old.url === ticket.url && old.code === ticket.code &&
        old.playerId === ticket.playerId && old.resumeKey === ticket.resumeKey) return;
    this.resume = ticket;
    if (!this.account) return;
    try {
      if (ticket) localStorage.setItem(this.seatKey(ticket.url), JSON.stringify(ticket));
      else if (old) localStorage.removeItem(this.seatKey(old.url));
    } catch { /* In-memory reconnect still works. */ }
  }

  getSavedUrl() {
    try {
      return localStorage.getItem(WS_URL_KEY) || '';
    } catch {
      return '';
    }
  }

  saveCustomUrl(url: string) {
    try {
      const clean = String(url || '').trim();
      if (clean) localStorage.setItem(WS_URL_KEY, clean);
      else localStorage.removeItem(WS_URL_KEY);
    } catch {
      // ignore
    }
  }

  getEffectiveUrl() {
    const configuredUrl = this.getSavedUrl() || import.meta.env?.PUBLIC_WS_URL?.trim();
    if (configuredUrl) return configuredUrl;
    if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
    if (document.querySelector('meta[name="arena-api"]')) return location.origin + '/api/arena';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.handlers.onStatus?.(status, this.getEffectiveUrl());
  }

  connect() {
    this.manualClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.clearTimers();
    this.setStatus(ConnectionStatus.Connecting);

    let socket;
    try {
      const url = this.getEffectiveUrl();
      socket = url === location.origin + '/api/arena' ? new ArenaHttp(url) : new WebSocket(url);
    } catch {
      this.setStatus(ConnectionStatus.Disconnected);
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;
    this.restoreSeat(socket.url);

    if (socket instanceof WebSocket) socket.onopen = () => {
      if (this.ws !== socket) return;
      let lastReply = Date.now();
      socket.addEventListener('message', () => { lastReply = Date.now(); });
      this.pingTimer = setInterval(() => {
        if (this.ws !== socket || socket.readyState !== WebSocket.OPEN) return;
        if (Date.now() - lastReply >= 9_000) {
          this.clearTimers();
          this.ws = null;
          socket.close();
          this.setStatus(ConnectionStatus.Disconnected);
          this.scheduleReconnect();
        } else {
          socket.send(JSON.stringify({ type: 'ping' }));
        }
      }, 3000);
    };

    socket.onmessage = (ev: { data: string }) => {
      if (this.ws !== socket) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'welcome') {
        this.rooms = msg.rooms || [];
        if (this.resume?.url === socket.url) {
          const { code, playerId, resumeKey } = this.resume;
          this.playerId = playerId;
          this.send({ type: 'room:resume', code, playerId, resumeKey });
          return;
        }
        this.resume = null;
        this.playerId = msg.playerId;
        this.setStatus(ConnectionStatus.Connected);
        this.handlers.onWelcome?.(msg);
        return;
      }
      if (msg.type === 'room:list') {
        this.people = msg.people ?? [];
        this.rooms = msg.rooms || [];
        this.handlers.onRoomList?.(this.rooms);
        return;
      }
      if (msg.type === 'room:state') {
        const entering = this.resume?.code !== msg.room.code;
        if (this.playerId && msg.resumeKey) {
          this.saveSeat({ playerId: this.playerId, code: msg.room.code, resumeKey: msg.resumeKey, url: socket.url });
        }
        this.turnEndsAt = msg.gameState?.turnEndsAt;
        this.clockOffset = msg.serverTime ? msg.serverTime - Date.now() : 0;
        if (this.status !== ConnectionStatus.Connected) this.setStatus(ConnectionStatus.Connected);
        // Older servers initially leave the creator standing. Only claim a seat on first entry.
        if (entering && msg.room.hostId === this.playerId && msg.room.players.length === 1 &&
            msg.room.players[0].position === null && !msg.room.deal && this.chooseSeat(0)) return;
        this.handlers.onRoomState?.(msg.room, msg.gameState);
        return;
      }
      if (msg.type === 'room:left') {
        if (msg.playerId) this.playerId = msg.playerId;
        this.saveSeat(null);
        this.turnEndsAt = undefined;
        if (this.status !== ConnectionStatus.Connected) this.setStatus(ConnectionStatus.Connected);
        this.handlers.onRoomLeft?.();
        this.refreshRooms();
        if (msg.kicked) this.handlers.onError?.('Bạn đã bị chủ bàn đưa ra sảnh. Bạn có thể vào lại để xem.');
        return;
      }
      if (msg.type === 'room:reaction') {
        this.handlers.onReaction?.(msg);
        return;
      }
      if (msg.type === 'sfx') {
        this.handlers.onSfx?.(msg.sound);
        return;
      }
      if (msg.type === 'error') {
        this.handlers.onError?.(msg.error);
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.clearTimers();
      this.setStatus(ConnectionStatus.Disconnected);
      if (!this.manualClose) this.scheduleReconnect();
    };

    if (socket instanceof WebSocket) socket.onerror = () => {
      // onclose handles retry
    };
  }

  disconnect() {
    this.manualClose = true;
    this.clearTimers();
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    this.setStatus(ConnectionStatus.Disconnected);
  }

  scheduleReconnect() {
    if (this.reconnectTimer || this.manualClose) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }

  clearTimers() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
  }

  private send(payload: { type: string; [key: string]: unknown }) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.handlers.onError?.('Chưa kết nối tới máy chủ WebSocket.');
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  announce({ name, avatar }: Pick<Player, 'name' | 'avatar'>) {
    if (this.status === ConnectionStatus.Connected) this.send({ type: 'lobby:hello', name, avatar });
  }

  refreshRooms() {
    this.send({ type: 'room:list' });
  }

  createRoom(options: Pick<Room, 'gameId' | 'betAmount' | 'tienLenRules' | 'phomFish' | 'phomProgressive' | 'samInstantWin'> & { name: string }) {
    return this.send({ type: 'room:create', ...options });
  }

  setSamInstantWin(enabled: boolean) {
    return this.send({ type: 'room:sam_instant_win', enabled });
  }

  setTienLenRules(tienLenRules: TienLenRules) {
    return this.send({ type: 'room:tienlen_rules', tienLenRules });
  }

  setPhomProgressive(enabled: boolean) {
    return this.send({ type: 'room:phom_progressive', enabled });
  }

  setPhomFish(enabled: boolean) {
    return this.send({ type: 'room:phom_fish', enabled });
  }

  joinRoom({ code, name }: { code: string; name: string }) {
    return this.send({ type: 'room:join', code, name });
  }

  leaveRoom() {
    this.saveSeat(null);
    if (this.status !== ConnectionStatus.Connected) {
      this.handlers.onRoomLeft?.();
      return true;
    }
    return this.send({ type: 'room:leave' });
  }

  chooseSeat(position: number | null) {
    return this.send({ type: 'room:seat', position });
  }

  setReady(ready: boolean, autoReady: boolean) {
    return this.send({ type: 'room:ready', ready, autoReady });
  }

  kick(playerId: string) {
    return this.send({ type: 'room:kick', playerId });
  }

  addBot(position?: number) {
    return this.send({ type: 'room:add_bot', position });
  }

  removeBot() {
    return this.send({ type: 'room:remove_bot' });
  }

  changeGame(gameId: GameId, betAmount: number) {
    return this.send({ type: 'room:change_game', gameId, betAmount });
  }

  finishReview(deal: number) {
    return this.send({ type: 'room:reviewed', deal });
  }

  startGame() {
    return this.send({ type: 'room:start' });
  }

  sendAction(action: PlayerAction) {
    return this.send({ type: 'game:action', action, turnEndsAt: this.turnEndsAt });
  }

  queueCards(cardIds: string[]) {
    return this.send({ type: 'game:queue', cardIds, turnEndsAt: this.turnEndsAt });
  }

  sendChat(text: string) {
    return this.send({ type: 'room:chat', text });
  }

  sendReaction(reactionId: string, targetId: string | null = null) {
    return this.send({ type: 'room:reaction', reactionId, targetId });
  }
}
