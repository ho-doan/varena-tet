/**
 * Real-time WebSocket multiplayer client for Sòng Bài 52.
 * Auto-detects same-origin /ws, supports custom server URL for static deployments (e.g. ChatGPT Sites).
 */

const WS_URL_KEY = 'songbai52_ws_url';

export class RealtimeClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.playerId = null;
    this.status = 'disconnected'; // disconnected | connecting | connected
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.manualClose = false;
    this.rooms = [];
  }

  getSavedUrl() {
    try {
      return localStorage.getItem(WS_URL_KEY) || '';
    } catch {
      return '';
    }
  }

  saveCustomUrl(url) {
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
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  setStatus(status) {
    this.status = status;
    this.handlers.onStatus?.(status, this.getEffectiveUrl());
  }

  connect() {
    this.manualClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.clearTimers();
    this.setStatus('connecting');

    let socket;
    try {
      socket = new WebSocket(this.getEffectiveUrl());
    } catch {
      this.setStatus('disconnected');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.setStatus('connected');
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    socket.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === 'welcome') {
        this.playerId = msg.playerId;
        this.rooms = msg.rooms || [];
        this.handlers.onWelcome?.(msg);
        return;
      }
      if (msg.type === 'room:list') {
        this.rooms = msg.rooms || [];
        this.handlers.onRoomList?.(this.rooms);
        return;
      }
      if (msg.type === 'room:state') {
        this.handlers.onRoomState?.(msg.room, msg.gameState);
        return;
      }
      if (msg.type === 'room:left') {
        this.handlers.onRoomLeft?.();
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
      this.setStatus('disconnected');
      if (!this.manualClose) this.scheduleReconnect();
    };

    socket.onerror = () => {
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
    this.setStatus('disconnected');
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

  send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.handlers.onError?.('Chưa kết nối tới máy chủ WebSocket.');
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  refreshRooms() {
    this.send({ type: 'room:list' });
  }

  createRoom({ gameId, name, betAmount }) {
    return this.send({ type: 'room:create', gameId, name, betAmount });
  }

  joinRoom({ code, name }) {
    return this.send({ type: 'room:join', code, name });
  }

  leaveRoom() {
    return this.send({ type: 'room:leave' });
  }

  addBot() {
    return this.send({ type: 'room:add_bot' });
  }

  removeBot() {
    return this.send({ type: 'room:remove_bot' });
  }

  changeGame(gameId, betAmount) {
    return this.send({ type: 'room:change_game', gameId, betAmount });
  }

  startGame() {
    return this.send({ type: 'room:start' });
  }

  sendAction(action) {
    return this.send({ type: 'game:action', action });
  }

  sendChat(text) {
    return this.send({ type: 'room:chat', text });
  }

  sendReaction(reactionId, targetId = null) {
    return this.send({ type: 'room:reaction', reactionId, targetId });
  }
}
