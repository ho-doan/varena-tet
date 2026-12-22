/**
 * Online Multiplayer View — WebSocket room directory, create/join forms, and waiting room.
 */

import type { TableSession } from '../table/TableSession';
import type { RealtimeClient } from '../network';
import { escapeHtml } from '../cards.ts';
import { isGameId } from '../engines/meta';
import { GAME_META, GAME_LIST } from '../engines.ts';
import { formatChips } from '../components/utils.ts';
import { arenaActions, arenaStore } from '../../state/arenaStore.ts';
import { toast } from '../components/fx.ts';

function inputValue(id: string) {
  const element = document.getElementById(id);
  return element instanceof HTMLInputElement || element instanceof HTMLSelectElement ? element.value : '';
}

export function renderOnline(ctx: { rootEl: HTMLElement; appState: TableSession; realtime: RealtimeClient }) {
  const { rootEl, appState, realtime } = ctx;

  const statusLabel = appState.wsStatus === 'connected'
    ? 'Đã kết nối máy chủ WebSocket'
    : appState.wsStatus === 'connecting'
      ? 'Đang kết nối WebSocket…'
      : 'Chưa kết nối máy chủ WebSocket';

  const statusDotClass = appState.wsStatus === 'connected'
    ? 'is-online'
    : appState.wsStatus === 'connecting'
      ? 'is-connecting'
      : '';

  if (appState.currentRoom) {
    renderWaitingRoom(rootEl, appState, realtime);
    return;
  }

  rootEl.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px">
      <div>
        <h1 style="margin:0;font-family:var(--font-display);font-size:30px">Phòng Online (WebSocket)</h1>
        <div class="ws-status-line" style="margin-top:6px">
          <span class="ws-dot ${statusDotClass}" aria-hidden="true"></span>
          <span>${statusLabel} · ${escapeHtml(appState.wsEffectiveUrl || realtime.getEffectiveUrl())}</span>
        </div>
      </div>
      <div style="display:flex;gap:10px">
        <button type="button" class="btn-ghost btn-sm" id="btn-ws-refresh">Làm mới</button>
        <button type="button" class="btn-emerald btn-sm" id="btn-ws-reconnect">Kết nối lại</button>
      </div>
    </div>

    <div class="online-layout">
      <section class="panel">
        <h2>Tạo phòng mới</h2>
        <p class="panel-sub">Server giữ bài gốc chống gian lận và đồng bộ thời gian thực qua WebSocket.</p>
        <form id="form-create-room" class="form-stack">
          <label class="form-label">
            <span>Tên hiển thị</span>
            <input type="text" class="form-input" id="ws-name" value="${escapeHtml(appState.profile.name)}" maxlength="20" required />
          </label>
          <label class="form-label">
            <span>Thể loại bài</span>
            <select class="form-select" id="ws-game">
              ${GAME_LIST.map((g) => `<option value="${g.id}" ${g.id === appState.onlineCreateGameId ? 'selected' : ''}>${escapeHtml(g.name)} (${g.minPlayers}–${g.maxPlayers} người)</option>`).join('')}
            </select>
          </label>
          <label class="form-label">
            <span>Cược mỗi ván</span>
            <select class="form-select" id="ws-bet">
              <option value="50">50 chip</option>
              <option value="100" selected>100 chip</option>
              <option value="250">250 chip</option>
              <option value="500">500 chip</option>
            </select>
          </label>
          <button type="submit" class="btn-gold">Tạo phòng ngay</button>
        </form>

        <div class="divider-line"></div>

        <form id="form-join-room" class="form-stack">
          <label class="form-label">
            <span>Vào bằng mã phòng</span>
            <input type="text" class="form-input tabular-nums" id="ws-join-code" placeholder="Ví dụ: A7K9P2" maxlength="6" style="text-transform:uppercase" required />
          </label>
          <button type="submit" class="btn-ghost">Tham gia phòng</button>
        </form>

        <div class="divider-line"></div>

        <form id="form-ws-url" class="form-stack">
          <label class="form-label">
            <span>Máy chủ WebSocket tùy chỉnh (tùy chọn khi deploy tĩnh)</span>
            <input type="text" class="form-input tabular-nums" id="ws-custom-url" value="${escapeHtml(realtime.getSavedUrl())}" placeholder="wss://ten-mien-cua-ban/ws" />
          </label>
          <button type="submit" class="btn-ghost btn-sm">Lưu &amp; kết nối</button>
        </form>
      </section>

      <section class="panel">
        <h2>Danh sách phòng đang mở</h2>
        <p class="panel-sub">Chọn phòng đang chờ để tham gia ngay hoặc tự tạo phòng riêng ở cột bên trái.</p>
        ${appState.rooms.length === 0 ? `
          <div style="padding:36px 20px;text-align:center;color:var(--ink-muted);border:1px dashed var(--border-subtle);border-radius:var(--radius-sm)">
            Hiện chưa có phòng nào đang mở. Hãy tạo phòng mới để mời bạn bè cùng chơi!
          </div>
        ` : `
          <div class="rooms-list">
            ${appState.rooms.map((rm) => `
              <div class="room-row">
                <div>
                  <div>
                    <span class="room-code">${escapeHtml(rm.code)}</span>
                    <strong style="margin-left:10px">${escapeHtml(rm.gameName)}</strong>
                  </div>
                  <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px">
                    Chủ phòng: ${escapeHtml(rm.hostName)} · Cược ${formatChips(rm.betAmount)} · ${rm.playerCount}/${rm.maxPlayers} người · ${rm.status === 'playing' ? 'Đang chơi' : 'Đang chờ'}
                  </div>
                </div>
                <button type="button" class="btn-emerald btn-sm" data-join-code="${escapeHtml(rm.code)}" ${rm.status === 'playing' || rm.playerCount >= rm.maxPlayers ? 'disabled' : ''}>
                  Vào bàn
                </button>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    </div>
  `;

  document.getElementById('btn-ws-refresh')?.addEventListener('click', () => realtime.refreshRooms());
  document.getElementById('btn-ws-reconnect')?.addEventListener('click', () => {
    realtime.disconnect();
    realtime.connect();
  });

  document.getElementById('form-create-room')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inputValue('ws-name').trim() || 'Bạn';
    const gameId = inputValue('ws-game');
    if (!isGameId(gameId)) return;
    const betAmount = Number(inputValue('ws-bet')) || 100;
    arenaStore.dispatch(arenaActions.playerRenamed(name));
    realtime.createRoom({ gameId, name, betAmount });
  });

  document.getElementById('form-join-room')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = inputValue('ws-join-code').trim().toUpperCase();
    const name = inputValue('ws-name').trim() || appState.profile.name;
    if (code) realtime.joinRoom({ code, name });
  });

  document.getElementById('form-ws-url')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = inputValue('ws-custom-url').trim();
    realtime.saveCustomUrl(url);
    realtime.disconnect();
    realtime.connect();
    toast(url ? 'Đã lưu máy chủ WebSocket tùy chỉnh.' : 'Đã quay về máy chủ WebSocket mặc định.');
  });

  rootEl.querySelectorAll<HTMLElement>('[data-join-code]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.joinCode) realtime.joinRoom({ code: btn.dataset.joinCode, name: appState.profile.name });
    });
  });
}

function renderWaitingRoom(rootEl: HTMLElement, appState: TableSession, realtime: RealtimeClient) {
  const r = appState.currentRoom;
  if (!r) return;
  const isHost = r.hostId === realtime.playerId;
  const meta = GAME_META[r.gameId];

  rootEl.innerHTML = `
    <section class="panel" style="margin-bottom:18px">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px">
        <div>
          <h2>Phòng <span class="room-code">${escapeHtml(r.code)}</span> — ${escapeHtml(meta?.name || r.gameId)}</h2>
          <p class="panel-sub" style="margin:0">Cược bàn ${formatChips(r.betAmount)} chip · ${r.players.length}/${r.maxPlayers} người chơi</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn-ghost btn-sm" id="btn-copy-room">Sao chép mã</button>
          <button type="button" class="btn-danger btn-sm" id="btn-leave-room">Rời phòng</button>
        </div>
      </div>
    </section>

    <div class="room-waiting-grid">
      <section class="panel">
        <h3>Danh sách bàn chơi</h3>
        <p class="panel-sub">Gửi mã phòng <strong>${escapeHtml(r.code)}</strong> cho bạn bè hoặc thêm Bot để đủ người.</p>

        <div class="rooms-list" style="margin-bottom:18px">
          ${r.players.map((p) => `
            <div class="room-row">
              <div>
                <strong>${escapeHtml(p.name)}</strong>
                <span style="font-size:12px;color:var(--ink-muted);margin-left:8px">
                  ${p.id === r.hostId ? 'Chủ phòng' : p.isBot ? 'Bot thông minh' : 'Người chơi'}
                </span>
              </div>
              <span class="tabular-nums" style="color:var(--brass-bright)">${formatChips(p.chips)} chip</span>
            </div>
          `).join('')}
        </div>

        ${isHost ? `
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px">
            <select id="room-change-game" class="form-select" style="width:auto">
              ${GAME_LIST.map((g) => `<option value="${g.id}" ${g.id === r.gameId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn-ghost btn-sm" id="btn-add-bot" ${r.players.length >= r.maxPlayers ? 'disabled' : ''}>Thêm Bot</button>
            <button type="button" class="btn-ghost btn-sm" id="btn-remove-bot" ${!r.players.some((p) => p.isBot) ? 'disabled' : ''}>Bớt Bot</button>
          </div>
          <button type="button" class="btn-gold" id="btn-start-online" ${r.players.length < 2 ? 'disabled' : ''}>
            Bắt đầu ván đấu (${r.players.length}/${r.maxPlayers})
          </button>
        ` : `
          <p style="font-size:13.5px;color:var(--ink-secondary);margin:0">Đang chờ chủ phòng bắt đầu ván đấu…</p>
        `}
      </section>

      <section class="panel">
        <h3>Trò chuyện phòng</h3>
        <div class="chat-box">
          <div class="chat-messages" id="waiting-chat-log">
            ${(r.chat || []).map((m) => `<div><strong style="color:var(--brass-bright)">${escapeHtml(m.sender)}:</strong> ${escapeHtml(m.text)}</div>`).join('')}
          </div>
          <form class="chat-form" id="waiting-chat-form">
            <input type="text" id="waiting-chat-input" placeholder="Nhập tin nhắn…" maxlength="140" />
            <button type="submit" class="btn-emerald btn-sm">Gửi</button>
          </form>
        </div>
      </section>
    </div>
  `;

  document.getElementById('btn-copy-room')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(r.code).then(() => toast(`Đã sao chép mã phòng ${r.code}.`)).catch(() => toast(`Mã phòng: ${r.code}`));
  });
  document.getElementById('btn-leave-room')?.addEventListener('click', () => realtime.leaveRoom());
  document.getElementById('btn-add-bot')?.addEventListener('click', () => realtime.addBot());
  document.getElementById('btn-remove-bot')?.addEventListener('click', () => realtime.removeBot());
  document.getElementById('btn-start-online')?.addEventListener('click', () => realtime.startGame());
  document.getElementById('room-change-game')?.addEventListener('change', (e) => {
    if (e.target instanceof HTMLSelectElement && isGameId(e.target.value)) {
      realtime.changeGame(e.target.value, r.betAmount);
    }
  });
  document.getElementById('waiting-chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('waiting-chat-input');
    if (input instanceof HTMLInputElement && input.value.trim()) {
      realtime.sendChat(input.value.trim());
      input.value = '';
    }
  });
  const chatLog = document.getElementById('waiting-chat-log');
  if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
}
