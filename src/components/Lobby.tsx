import { useState, type SubmitEvent } from 'react';
import { accountState, arenaActions, arenaStore } from '../state/arenaStore';
import { signOut } from '../state/accounts';
import { useArenaSelector } from '../state/hooks';
import { AVATAR_FILES, isAvatar } from '../game/components/constants';
import type { OnlineSession } from '../game/table/TableSession';
import { formatChips } from '../game/components/utils';
import type { RoomSummary } from '../game/network';
import { GAME_META } from '../game/engines/meta';
import { FestivalDialog } from './FestivalDialog';
import { HoaMaiBranch } from './icons/Decorations';

function TablePreview({ room }: { room: RoomSummary }) {
  const count = room.maxPlayers;
  return <span className="spring-preview" aria-hidden="true">
    <span className="spring-felt">
      <span className="spring-mark">{room.playerCount} / {count}</span>
      {Array.from({ length: count }, (_, i) => {
        const player = room.seats.find(p => p.position === i);
        const angle = i * 2 * Math.PI / count;
        return <span key={i} className="preview-seat" data-position-number={i + 1}
          data-state={!player ? 'empty' : !player.connected ? 'afk' : player.isBot ? 'bot' : player.ready ? 'ready' : 'taken'}
          title={player ? `Ghế ${i + 1} · ${player.name}` : `Ghế ${i + 1} trống`}
          style={{ left: (50 - 50 * Math.sin(angle)).toFixed(3) + '%', top: (50 + 50 * Math.cos(angle)).toFixed(3) + '%' }}>
          <b>{i + 1}</b><span>{player?.name ?? 'Trống'}</span>
        </span>;
      })}
    </span>
  </span>;
}

interface Props { session: OnlineSession | null; onLocal(): void }

export function Lobby({ session, onLocal }: Props) {
  const [localOnly, setLocalOnly] = useState(false);
  const [settings, setSettings] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const realtime = session?.realtime;
  const connected = realtime?.status === 'connected';
  const rooms = connected && session ? session.appState.rooms : [];
  const profile = useArenaSelector(state => state.profile);
  const name = draft ?? profile.name;

  function saveName() {
    if (draft === null) return;
    arenaStore.dispatch(arenaActions.playerRenamed(draft));
    realtime?.announce(arenaStore.getState().profile);
    setDraft(null);
  }

  function openRoom() {
    if (!connected || localOnly) return onLocal();
    const { tienLenRules, phomFish, phomProgressive, samInstantWin, betAmount } = arenaStore.getState();
    realtime.createRoom({ gameId: 'tienlen', name: name.trim() || 'Bạn', betAmount,
      tienLenRules, phomFish, phomProgressive, samInstantWin });
  }

  function join(code: string) {
    if (connected && code) realtime.joinRoom({ code, name: name.trim() || 'Bạn' });
  }

  function saveUrl(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!realtime) return;
    realtime.saveCustomUrl(String(new FormData(event.currentTarget).get('url') ?? '').trim());
    realtime.disconnect();
    realtime.connect();
    setSettings(false);
  }

  const people = connected ? realtime.people : [];
  const status = connected ? 'Đã kết nối' : realtime?.status === 'disconnected' ? 'Mất kết nối' : 'Đang kết nối…';
  return <div id="lobby-view">
    <div className="spring-heading">
      <h1>Sảnh Xuân</h1>
      <form id="form-join-room" onSubmit={e => {
        e.preventDefault();
        join(String(new FormData(e.currentTarget).get('code') ?? '').trim().toUpperCase());
      }}>
        <input className="form-input" id="ws-join-code" name="code" aria-label="Mã bàn" placeholder="Mã bàn" maxLength={6} required />
        <button type="submit" className="btn-ghost btn-sm" disabled={!connected}>Vào xem</button>
      </form>
      <button className="btn-gold" type="button" id="open-table" onClick={openRoom}>
        <span aria-hidden="true">＋</span>{connected && !localOnly ? 'Tạo bàn' : 'Tạo bàn tại máy'}
      </button>
    </div>
    <div className="spring-layout">
      <section className="spring-tables" aria-label="Danh sách bàn">
        {!rooms.length && <div className="spring-empty">
          <span className="spring-corner" aria-hidden="true"><HoaMaiBranch /></span>
          <h2>{connected ? 'Chưa có bàn nào' : status}</h2>
          <p>{connected ? 'Tạo bàn khai xuân, rủ bạn bè hoặc gọi bot chơi cùng.' : 'Bạn vẫn có thể tạo bàn tại máy.'}</p>
        </div>}
        {rooms.map(r => <button type="button" key={r.code} className="spring-table" data-join-code={r.code}
          onClick={() => join(r.code)} aria-label={`Vào xem ${r.gameName}, bàn ${r.code}, ${r.playerCount}/${r.maxPlayers} ghế. ${r.seats.map(p => `Ghế ${p.position + 1} ${p.name}`).join(', ')}`}>
          <span className="spring-card-top">
            <span className="room-code">{r.code}</span>
            <span className="spring-state" data-playing={r.status === 'playing'}>{r.status === 'playing' ? 'Đang chơi' : 'Đang chờ'}</span>
          </span>
          <TablePreview room={r} />
          <strong>{r.gameName}</strong>
          <span className="spring-host">{r.hostName} · {formatChips(r.betAmount)} lộc</span>
          <span className="spring-occupants">{r.seats.map(p => `${p.position + 1}. ${p.name}${p.connected ? '' : ' (AFK)'}`).join(' · ') || 'Chưa ai ngồi'}</span>
          <span className="spring-card-base"><span>{r.watchers} đứng xem</span><b>Ghé xem →</b></span>
        </button>)}
      </section>
      <aside className="spring-people">
        <div className="spring-people-top">
          <label htmlFor="ws-name">Tên của bạn</label>
          <button type="button" className="spring-status" onClick={() => setSettings(true)}
            aria-label="Cài đặt kết nối" title={status}>
            <span className={`ws-dot${connected ? ' is-online' : ''}`} />{status}
          </button>
        </div>
        <div className="spring-profile">
          <img src={AVATAR_FILES[profile.avatar]} alt="Nhân vật của bạn" width="42" height="42" />
          <input type="text" id="ws-name" className="form-input" value={name} maxLength={20}
            onChange={event => setDraft(event.currentTarget.value)} onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </div>
        <button type="button" className="spring-status spring-logout" onClick={() => {
          signOut();
          arenaStore.dispatch(arenaActions.accountChanged(accountState(null)));
        }}>Đăng xuất</button>
        {connected && <label className="spring-local"><input type="checkbox" id="open-local" checked={localOnly}
          onChange={e => setLocalOnly(e.target.checked)} /> Chỉ chơi tại máy</label>}
        <h2>Đang online <span>{people.length}</span></h2>
        <div className="spring-roster">
          {people.map(person => {
            const table = rooms.find(r => r.code === person.code);
            const self = person.id === realtime?.playerId;
            return <button type="button" key={person.id} disabled={!table} data-person={person.id}
              onClick={() => table && join(table.code)} className="spring-person">
              <span className="spring-avatar" aria-hidden="true">{isAvatar(person.avatar)
                ? <img src={AVATAR_FILES[person.avatar]} alt="" width="33" height="33" />
                : person.name.trim().slice(0, 1).toUpperCase()}</span>
              <span><strong>{person.name}{self && person.name !== 'Bạn' && ' (bạn)'}</strong>
                <small>{table ? `${GAME_META[table.gameId]?.name ?? table.gameName} · ${table.code}` : 'Ở sảnh'}</small></span>
              {table && <b aria-hidden="true">→</b>}
            </button>;
          })}
        </div>
      </aside>
    </div>
    {settings && <FestivalDialog title="Kết nối bàn chung" onClose={() => setSettings(false)}>
      <form id="form-ws-url" className="form-stack" onSubmit={saveUrl}>
        <label className="form-label">Máy chủ WebSocket
          <input className="form-input" name="url" type="url" pattern="wss?://.+" defaultValue={realtime?.getSavedUrl()} placeholder="Để trống để dùng mặc định" />
        </label>
        <button type="submit" className="btn-gold">Lưu và kết nối lại</button>
      </form>
    </FestivalDialog>}
  </div>;
}
