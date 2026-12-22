import { useEffect, useRef, type SubmitEvent } from 'react';
import { GAME_LIST, GAME_META, isGameId } from '../../game/engines/meta';
import type { Room, RealtimeClient } from '../../game/network';
import { formatChips } from '../../game/components/utils';
import { toast } from '../../game/components/fx';
import { TienLenSettings } from '../TienLenSettings';
import { PhomSettings } from '../PhomSettings';
import { SamSettings } from '../SamSettings';
import { CenterArena } from '../table/CenterArena';
import { TableEffects } from '../table/TableEffects';
import { TurnClock } from '../table/GameTable';
import { isCard, type OnlineState } from '../../game/gameTypes';
import { formatCardText } from '../../game/cards';

export function WaitingRoom({ room: r, realtime, game }: { room: Room; realtime: RealtimeClient; game: OnlineState | null }) {
  const isHost = r.hostId === realtime.playerId;
  const me = r.players.find(p => p.id === realtime.playerId);
  const seated = r.players.filter(p => p.position !== null);
  const watching = r.players.filter(p => p.position === null);
  const live = game && game.phase !== 'gameover' ? game : null;
  const canManage = isHost && !live;
  const connected = (p: Room['players'][number]) => p.connected && (p.id !== realtime.playerId || realtime.status === 'connected');
  const ready = seated.filter(p => p.ready && connected(p)).length;
  const meta = GAME_META[r.gameId];
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (live) window.scrollTo(0, 0);
  }, [r.deal]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [r.chat.at(-1)?.id]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(r.code);
      toast('Đã sao chép mã phòng ' + r.code + '.');
    } catch {
      toast('Mã phòng: ' + r.code);
    }
  }

  function chat(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('message') ?? '').trim();
    if (text) realtime.sendChat(text);
    event.currentTarget.reset();
  }

  function member(p: Room['players'][number]) {
    const playing = live?.players.find(player => player.id === p.id);
    const exposed = playing?.hand.filter(isCard).map(formatCardText);
    const discards = playing?.discards?.map(formatCardText);
    const eaten = playing?.eaten?.map(formatCardText);
    const melds = playing?.melds?.map(meld => meld.map(formatCardText).join(' '));
    const active = playing && live && playing.seat === live.currentTurn && !['cao', 'binh'].includes(live.gameId);
    return <div className="room-member" data-mine={me === p} data-active={!!active} key={p.id}>
      <div className="member-details">
        <strong>{p.position !== null && <span className="seat-number">{p.position + 1}</span>}{p.name}{me === p && ' (bạn)'}</strong>
        <div>{p.id === r.hostId && 'Chủ bàn · '}{p.isBot ? 'Bot' :
          <span className="player-presence" data-online={connected(p)}>{connected(p) ? 'Online' : 'AFK'}</span>}
          {p.position !== null && <> · {formatChips(playing?.chips ?? p.chips)} chip</>}
        </div>
        {playing ? <>
          <div>{active && 'Đến lượt · '}{playing.hand.length} lá {playing.statusText}</div>
          {!!exposed?.length && <div>{exposed.join(' ')}</div>}
          {!!discards?.length && <div>Rác · {discards.join(' ')}</div>}
          {!!eaten?.length && <div>Ăn · {eaten.join(' ')}</div>}
          {!!melds?.length && <div>Phỏm · {melds.join(' / ')}</div>}
        </> : p.position !== null && <span className="seat-ready" data-ready={p.ready && connected(p)}>
          {p.ready && connected(p) ? (p.autoReady && !p.isBot ? 'Tự sẵn sàng' : 'Sẵn sàng') : 'Chưa sẵn sàng'}
          {live && ' · Ván sau'}
        </span>}
      </div>
      {canManage && me !== p && <button type="button" className="seat-kick" aria-label={`Đuổi ${p.name}`}
        onClick={() => realtime.kick(p.id)}>Đuổi</button>}
    </div>;
  }

  return <>
    <section className="panel" style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h2>Phòng <span className="room-code">{r.code}</span> — {meta?.name || r.gameId}</h2>
          <p className="panel-sub" style={{ margin: 0 }}>Cược {formatChips(r.betAmount)} chip · {seated.length}/{r.maxPlayers} ghế · {watching.length} đứng xem</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {r.gameId === 'tienlen' && <TienLenSettings rules={r.tienLenRules}
            onSave={canManage ? value => realtime.setTienLenRules(value) : undefined} />}
          {r.gameId === 'sam' && <SamSettings enabled={r.samInstantWin}
            onChange={canManage ? value => realtime.setSamInstantWin(value) : undefined} />}
          {(r.gameId === 'phom' || r.gameId === 'tala') && <PhomSettings fish={r.phomFish} progressive={r.phomProgressive}
            onFish={canManage ? value => realtime.setPhomFish(value) : undefined}
            onProgressive={canManage ? value => realtime.setPhomProgressive(value) : undefined} />}
          <button type="button" className="btn-ghost btn-sm" id="btn-copy-room" onClick={copyCode}>Sao chép mã</button>
          <button type="button" className="btn-danger btn-sm" id="btn-leave-room" onClick={() => realtime.leaveRoom()}>Rời phòng</button>
        </div>
      </div>
    </section>

    <div className="room-waiting-grid">
      <section className="panel">
        <div className="seat-actions">
          <h3>{live ? 'Đang xem ván đấu' : 'Chỗ ngồi'}</h3>
          {live?.turnEndsAt && <TurnClock deadline={live.turnEndsAt - realtime.clockOffset} mine={false} />}
        </div>
        {live && <div className="watch-table" id="watch-table"><TableEffects><CenterArena game={live} /></TableEffects></div>}
        <p className="panel-sub" role="status">{realtime.status !== 'connected' ? 'Đang kết nối lại…' :
          me?.position == null ? (seated.length === r.maxPlayers ? 'Bạn đang đứng xem. Bàn đã đủ ghế.' : 'Bạn đang đứng xem. Chạm vào ghế trống để ngồi.') :
          me.ready && connected(me) ? 'Bạn đã sẵn sàng cho ván tiếp theo.' : 'Bạn đang giữ ghế. Bấm Sẵn sàng để được chia bài.'}</p>
        <div className="seat-grid">
          {Array.from({ length: r.maxPlayers }, (_, i) => {
            const p = seated.find(p => p.position === i);
            return p ? member(p) :
              <button type="button" className="seat-open" key={i} data-position={i} onClick={() => realtime.chooseSeat(i)}>
                <span aria-hidden="true">＋</span>Ngồi ghế {i + 1}
              </button>;
          })}
        </div>
        {me && me.position !== null && <div className="seat-actions">
          <button type="button" className={me.ready && connected(me) ? 'btn-ghost' : 'btn-emerald'} id="btn-ready"
            onClick={() => realtime.setReady(!(me.ready && connected(me)), me.autoReady && !connected(me))}>
            {me.ready && connected(me) ? 'Hủy sẵn sàng' : 'Sẵn sàng'}
          </button>
          <label><input id="auto-ready" type="checkbox" checked={me.autoReady}
            onChange={event => realtime.setReady(true, event.currentTarget.checked)} /> Tự động sẵn sàng</label>
          <button type="button" className="btn-ghost btn-sm" id="btn-stand-up" onClick={() => realtime.chooseSeat(null)}>Đứng lên</button>
        </div>}
        {canManage ? (<>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 14 }}>
            <select id="room-change-game" aria-label="Thể loại bài" value={r.gameId}
              onChange={event => {
                const id = event.currentTarget.value;
                if (isGameId(id)) realtime.changeGame(id, r.betAmount);
              }} className="form-select" style={{ width: 'auto' }}>
              {GAME_LIST.map((g) => <option key={g.id} value={g.id} disabled={seated.length > g.maxPlayers}>{g.name}</option>)}
            </select>
            <button type="button" className="btn-ghost btn-sm" id="btn-add-bot" onClick={() => realtime.addBot()} disabled={seated.length >= r.maxPlayers}>Thêm Bot</button>
            <button type="button" className="btn-ghost btn-sm" id="btn-remove-bot" onClick={() => realtime.removeBot()} disabled={!r.players.some((p) => p.isBot)}>Bớt Bot</button>
          </div>
          <button type="button" className="btn-gold" id="btn-start-online" onClick={() => realtime.startGame()} disabled={ready < 2}>
            Bắt đầu · {ready} ghế sẵn sàng
          </button>
        </>) : !live && (
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: 0 }}>Đang chờ chủ phòng bắt đầu ván đấu…</p>
        )}
        {!!watching.length && <div className="room-watchers"><h3>Đứng xem ({watching.length})</h3>
          {watching.map(member)}
        </div>}
      </section>

      <section className="panel">
        {game?.phase === 'gameover' && <div className="waiting-results">
          <h3>Kết quả ván {r.deal}</h3>
          {game.results?.map(row => <div key={row.playerId}>
            {game.players.find(p => p.id === row.playerId)?.name} · {row.delta > 0 ? '+' : ''}{formatChips(row.delta)} chip
          </div>)}
        </div>}
        <h3>Trò chuyện phòng</h3>
        <div className="chat-box">
          <div className="chat-messages" id="waiting-chat-log" ref={log}>
            {(r.chat || []).map((m) => <div key={m.id}><strong style={{ color: 'var(--brass-bright)' }}>{m.sender}:</strong> {m.text}</div>)}
          </div>
          <form className="chat-form" id="waiting-chat-form" onSubmit={chat}>
            <input type="text" id="waiting-chat-input" name="message" placeholder="Nhập tin nhắn…" maxLength={140} />
            <button type="submit" className="btn-emerald btn-sm">Gửi</button>
          </form>
        </div>
      </section>
    </div>
  </>;
}
