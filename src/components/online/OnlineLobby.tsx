import { useState, type SubmitEvent } from 'react';
import type { OnlineSession } from '../../game/table/TableSession';
import { isGameId, GAME_LIST } from '../../game/engines/meta';
import { formatChips } from '../../game/components/utils';
import { arenaActions, arenaStore } from '../../state/arenaStore';
import { toast } from '../../game/components/fx';
import { WaitingRoom } from './WaitingRoom';

export function OnlineLobby({ appState, realtime }: OnlineSession) {
  const [name, setName] = useState(appState.profile.name);
  if (appState.currentRoom) return <WaitingRoom room={appState.currentRoom} realtime={realtime} />;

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

  function reconnect() {
    realtime.disconnect();
    realtime.connect();
  }

  function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const gameId = data.get('game');
    if (!isGameId(gameId)) return;
    const player = name.trim() || 'Bạn';
    arenaStore.dispatch(arenaActions.playerRenamed(player));
    realtime.createRoom({ gameId, name: player, betAmount: Number(data.get('bet')) || 100,
      tienLenRules: arenaStore.getState().tienLenRules, phomFish: arenaStore.getState().phomFish,
      phomProgressive: arenaStore.getState().phomProgressive, samInstantWin: arenaStore.getState().samInstantWin });
  }

  function joinCode(code: string) {
    if (code) realtime.joinRoom({ code, name: name.trim() || appState.profile.name });
  }

  function join(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    joinCode(String(new FormData(event.currentTarget).get('code') ?? '').trim().toUpperCase());
  }

  function saveUrl(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = String(new FormData(event.currentTarget).get('url') ?? '').trim();
    realtime.saveCustomUrl(url);
    reconnect();
    toast(url ? 'Đã lưu máy chủ WebSocket tùy chỉnh.' : 'Đã quay về máy chủ WebSocket mặc định.');
  }

  return <>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
      <div>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 30 }}>Phòng Online (WebSocket)</h1>
        <div className="ws-status-line" style={{ marginTop: 6 }}>
          <span className={`ws-dot ${statusDotClass}`} aria-hidden="true"></span>
          <span>{statusLabel} · {appState.wsEffectiveUrl || realtime.getEffectiveUrl()}</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn-ghost btn-sm" id="btn-ws-refresh" onClick={() => realtime.refreshRooms()}>Làm mới</button>
        <button type="button" className="btn-emerald btn-sm" id="btn-ws-reconnect" onClick={reconnect}>Kết nối lại</button>
      </div>
    </div>

    <div className="online-layout">
      <section className="panel">
        <h2>Tạo phòng mới</h2>
        <p className="panel-sub">Server giữ bài gốc chống gian lận và đồng bộ thời gian thực qua WebSocket.</p>
        <form id="form-create-room" onSubmit={create} className="form-stack">
          <label className="form-label">
            <span>Tên hiển thị</span>
            <input type="text" className="form-input" id="ws-name" value={name} onChange={e => setName(e.currentTarget.value)} maxLength={20} required />
          </label>
          <label className="form-label">
            <span>Thể loại bài</span>
            <select className="form-select" id="ws-game" name="game" defaultValue={appState.onlineCreateGameId}>
              {GAME_LIST.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.minPlayers}–{g.maxPlayers} người)</option>)}
            </select>
          </label>
          <label className="form-label">
            <span>Cược mỗi ván</span>
            <select className="form-select" id="ws-bet" name="bet" defaultValue="100">
              <option value="50">50 chip</option>
              <option value="100">100 chip</option>
              <option value="250">250 chip</option>
              <option value="500">500 chip</option>
            </select>
          </label>
          <button type="submit" className="btn-gold">Tạo phòng ngay</button>
        </form>

        <div className="divider-line"></div>

        <form id="form-join-room" onSubmit={join} className="form-stack">
          <label className="form-label">
            <span>Vào bằng mã phòng</span>
            <input type="text" className="form-input tabular-nums" id="ws-join-code" name="code" placeholder="Ví dụ: A7K9P2" maxLength={6} style={{ textTransform: 'uppercase' }} required />
          </label>
          <button type="submit" className="btn-ghost">Tham gia phòng</button>
        </form>

        <div className="divider-line"></div>

        <form id="form-ws-url" onSubmit={saveUrl} className="form-stack">
          <label className="form-label">
            <span>Máy chủ WebSocket tùy chỉnh (tùy chọn khi deploy tĩnh)</span>
            <input type="text" className="form-input tabular-nums" id="ws-custom-url" name="url" defaultValue={realtime.getSavedUrl()} placeholder="wss://ten-mien-cua-ban/ws" />
          </label>
          <button type="submit" className="btn-ghost btn-sm">Lưu &amp; kết nối</button>
        </form>
      </section>

      <section className="panel">
        <h2>Danh sách phòng đang mở</h2>
        <p className="panel-sub">Chọn phòng đang chờ để tham gia ngay hoặc tự tạo phòng riêng ở cột bên trái.</p>
        {appState.rooms.length === 0 ? (
          <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--ink-muted)', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
            Hiện chưa có phòng nào đang mở. Hãy tạo phòng mới để mời bạn bè cùng chơi!
          </div>
        ) : (
          <div className="rooms-list">
            {appState.rooms.map((rm) =>
              <div key={rm.code} className="room-row">
                <div>
                  <div>
                    <span className="room-code">{rm.code}</span>
                    <strong style={{ marginLeft: 10 }}>{rm.gameName}</strong>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                    Chủ phòng: {rm.hostName} · Cược {formatChips(rm.betAmount)} · {rm.playerCount}/{rm.maxPlayers} người · {rm.status === 'playing' ? 'Đang chơi' : 'Đang chờ'}
                  </div>
                </div>
                <button type="button" className="btn-emerald btn-sm" data-join-code={rm.code}
                  onClick={() => joinCode(rm.code)} disabled={rm.status === 'playing' || rm.playerCount >= rm.maxPlayers}>
                  Vào bàn
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  </>;
}
