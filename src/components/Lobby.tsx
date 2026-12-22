import { useState, type SubmitEvent } from 'react';
import { accountState, arenaActions, arenaStore } from '../state/arenaStore';
import { signOut } from '../state/accounts';
import { useArenaSelector } from '../state/hooks';
import { AVATAR_FILES, isAvatar } from '../game/components/constants';
import type { OnlineSession } from '../game/table/TableSession';
import type { RoomSummary } from '../game/network';
import { seatPoint } from '../game/table/seats';
import { GAME_META } from '../game/engines/meta';
import { FestivalDialog } from './FestivalDialog';
import { HoaMaiBranch } from './icons/Decorations';
import { TableIcon } from './icons/TableIcons';

const seatColors = {
  empty: 'border-dashed border-[#fecb89] bg-[#651b17] text-[#f4d3ae]',
  bot: 'border-[#edac8c] bg-[#86424c] text-[#ffefbe]',
  ready: 'border-[#e6ffde] bg-[#a0f2bc] text-[#073728]',
  afk: 'border-[#c8baba] bg-[#796569] text-white',
  taken: 'border-[#fff3b1] bg-[#ffd883] text-[#47160c]',
};

function TablePreview({ room }: { room: RoomSummary }) {
  const count = room.maxPlayers;
  return <span className="grid h-24 w-full place-items-center @min-[10rem]:h-28" aria-hidden="true">
    <span className="spring-felt relative grid h-2/3 w-3/4 place-items-center rounded-[50%]">
      <span className="font-mono text-xs font-semibold text-[#fff4c2] @min-[10rem]:text-sm">{room.playerCount}/{count}</span>
      {Array.from({ length: count }, (_, i) => {
        const player = room.seats.find(p => p.position === i);
        const { left, top } = seatPoint(i, count);
        const state = !player ? 'empty' : !player.connected ? 'afk' : player.isBot ? 'bot' : player.ready ? 'ready' : 'taken';
        const showName = player && count <= 4;
        return <span key={i} data-position-number={i + 1} data-state={state}
          className={`absolute flex size-[min(16cqi,1.1rem)] @min-[10rem]:size-[1.2rem] -translate-1/2 items-center justify-center gap-1 rounded-full border text-[clamp(8px,9cqi,11px)] shadow-sm ${seatColors[state]} ${showName ? '@min-[10rem]:h-auto @min-[10rem]:min-h-5 @min-[10rem]:w-[46%] @min-[10rem]:px-1' : ''}`}
          title={player ? `Ghế ${i + 1} · ${player.name}` : `Ghế ${i + 1} trống`}
          style={{ left, top }}>
          <b>{i + 1}</b><span className={showName ? '@max-[10rem]:sr-only text-[.625rem] leading-tight wrap-anywhere text-center' : 'sr-only'}>{player?.name ?? 'Trống'}</span>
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
    <div className="mt-1 mb-3 flex flex-wrap items-center gap-2 md:mb-5 md:gap-3">
      <h1 className="m-0 mr-auto font-[family-name:var(--font-display)] text-2xl text-(--brass-bright) md:text-[clamp(1.8rem,3.2vw,2.5rem)]">Sảnh Xuân</h1>
      <form id="form-join-room" className="flex items-center gap-1.5 max-sm:order-3 max-sm:w-full" onSubmit={e => {
        e.preventDefault();
        join(String(new FormData(e.currentTarget).get('code') ?? '').trim().toUpperCase());
      }}>
        <input className="form-input w-32 min-w-0 tracking-widest uppercase placeholder:tracking-normal placeholder:normal-case max-sm:flex-1" id="ws-join-code" name="code" aria-label="Mã bàn" placeholder="Mã bàn" maxLength={6} required />
        <button type="submit" className="btn-ghost btn-sm" disabled={!connected}>Vào xem</button>
      </form>
      <button className="btn-gold max-sm:px-3! max-sm:text-sm!" type="button" id="open-table" onClick={openRoom}>
        <span aria-hidden="true">＋</span>{connected && !localOnly ? 'Tạo bàn' : 'Tạo bàn tại máy'}
      </button>
    </div>
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_17rem] md:gap-5">
      <section className="grid grid-cols-2 gap-2 min-[410px]:grid-cols-[repeat(auto-fill,minmax(10.75rem,1fr))] md:gap-3" aria-label="Danh sách bàn">
        {!rooms.length && <div className="spring-empty">
          <span className="spring-corner" aria-hidden="true"><HoaMaiBranch /></span>
          <h2>{connected ? 'Chưa có bàn nào' : status}</h2>
          <p>{connected ? 'Tạo bàn khai xuân, rủ bạn bè hoặc gọi bot chơi cùng.' : 'Bạn vẫn có thể tạo bàn tại máy.'}</p>
        </div>}
        {rooms.map(r => <button type="button" key={r.code} data-join-code={r.code} onClick={() => join(r.code)}
          className="spring-table @container flex min-w-0 flex-col gap-1 rounded-2xl p-[min(5%,8px)] text-left transition hover:-translate-y-0.5 hover:border-[#ffe49f]! sm:p-2.5"
          aria-label={`Vào xem ${r.gameName}, bàn ${r.code}, ${r.playerCount}/${r.maxPlayers} ghế. ${r.seats.map(p => `Ghế ${p.position + 1} ${p.name}`).join(', ')}`}>
          <span className="flex w-full items-center justify-between gap-1">
            <strong className="font-[family-name:var(--font-display)] text-[clamp(10px,10cqi,16px)] leading-tight text-[#ffedc5] @min-[10rem]:text-lg">{r.gameName}</strong>
            <span className="shrink-0 text-[clamp(8px,7.5cqi,11px)] text-[#91e6b4] data-[playing=true]:text-[#ffd395] @min-[10rem]:text-xs"
              data-playing={r.status === 'playing'}>{r.status === 'playing' ? 'Đang chơi' : 'Đang chờ'}</span>
          </span>
          <TablePreview room={r} />
          <span className="flex w-full items-center gap-1 text-[clamp(9px,7.5cqi,12px)]">
            <b className="font-mono text-(--brass-bright)">{r.code}</b>
            <span className="min-w-0 flex-1 text-right text-[clamp(10px,7cqi,12px)] wrap-anywhere" title={`Chủ bàn ${r.hostName}`}>♛ {r.hostName}</span>
            {r.watchers > 0 && <span className="flex items-center gap-0.5 [&>svg]:size-3.5" title={`${r.watchers} đứng xem`}><TableIcon name="watchers" />{r.watchers}</span>}
          </span>
        </button>)}
      </section>
      <aside className="spring-people row-start-1 rounded-2xl px-4 py-2.5 md:row-auto md:p-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <label htmlFor="ws-name">Tên của bạn</label>
          <button type="button" className="spring-status" onClick={() => setSettings(true)}
            aria-label="Cài đặt kết nối" title={status}>
            <span className={`ws-dot${connected ? ' is-online' : ''}`} />{status}
          </button>
        </div>
        <div className="spring-profile">
          <img src={AVATAR_FILES[profile.avatar]} alt="Nhân vật của bạn" width="42" height="42" />
          <input type="text" id="ws-name" className="form-input min-w-0 flex-1" value={name} maxLength={20}
            onChange={event => setDraft(event.currentTarget.value)} onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </div>
        <button type="button" className="spring-status spring-logout" onClick={() => {
          signOut();
          arenaStore.dispatch(arenaActions.accountChanged(accountState(null)));
        }}>Đăng xuất</button>
        {connected && <label className="spring-local"><input type="checkbox" id="open-local" checked={localOnly}
          onChange={e => setLocalOnly(e.target.checked)} /> Chỉ chơi tại máy</label>}
        <h2 className="mt-2 flex items-center gap-2 text-base md:mt-5 md:text-xl">Đang online <span className="font-mono text-sm text-[#a2e6ae]">{people.length}</span></h2>
        <div className="mt-1 grid max-h-28 grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-1 overflow-y-auto md:mt-3 md:block md:max-h-[65vh]">
          {people.map(person => {
            const table = rooms.find(r => r.code === person.code);
            const self = person.id === realtime?.playerId;
            return <button type="button" key={person.id} disabled={!table} data-person={person.id}
              onClick={() => table && join(table.code)} className="spring-person flex w-full min-w-0 items-center gap-1.5 border-0 bg-transparent px-0 py-1.5 text-left text-sm md:gap-3 md:border-t md:border-t-[#ffefba23] md:px-1 md:py-3">
              <span className="spring-avatar relative grid size-7 shrink-0 place-items-center md:size-9" aria-hidden="true">{isAvatar(person.avatar)
                ? <img src={AVATAR_FILES[person.avatar]} className="size-full" alt="" width="33" height="33" />
                : person.name.trim().slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0 flex-1"><strong className="block wrap-anywhere">{person.name}{self && person.name !== 'Bạn' && ' (bạn)'}</strong>
                <small className="mt-0.5 block wrap-anywhere text-(--ink-secondary)">{table ? `${GAME_META[table.gameId]?.name ?? table.gameName} · ${table.code}` : 'Ở sảnh'}</small></span>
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
