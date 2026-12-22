import { useEffect, useState } from 'react';
import { GAME_LIST, GAME_META, isGameId } from '../../game/engines/meta';
import type { Room, RealtimeClient } from '../../game/network';
import { formatChips, getAvatarUrl } from '../../game/components/utils';
import { toast } from '../../game/components/fx';
import { TienLenSettings } from '../TienLenSettings';
import { PhomSettings } from '../PhomSettings';
import { SamSettings } from '../SamSettings';
import { CenterArena } from '../table/CenterArena';
import { TableEffects } from '../table/TableEffects';
import { TurnClock } from '../table/GameTable';
import { isCard, type OnlineState } from '../../game/gameTypes';
import { formatCardText } from '../../game/cards';
import { QuickChat } from './QuickChat';
import { FestivalDialog } from '../FestivalDialog';

type Command = 'chooseSeat' | 'setReady' | 'kick' | 'addBot' | 'changeGame' | 'startGame' | 'leaveRoom'
  | 'setTienLenRules' | 'setPhomProgressive' | 'setPhomFish' | 'setSamInstantWin';
export type RoomControls = Pick<RealtimeClient, 'status' | 'playerId' | 'clockOffset'>
  & Partial<Pick<RealtimeClient, 'sendChat'>>
  & { [K in Command]: (...args: Parameters<RealtimeClient[K]>) => void };

export function WaitingRoom({ room: r, realtime, game, startPair }: {
  room: Room; realtime: RoomControls; game: OnlineState | null; startPair?: () => void;
}) {
  const isHost = r.hostId === realtime.playerId;
  const me = r.players.find(p => p.id === realtime.playerId);
  const seated = r.players.filter(p => p.position !== null);
  const watching = r.players.filter(p => p.position === null);
  const live = game && game.phase !== 'gameover' ? game : null;
  const canManage = isHost && !live;
  const hasSeat = me?.position != null;
  const inviteBot = canManage && hasSeat;
  const connected = (p: Room['players'][number]) => p.connected && (p.id !== realtime.playerId || realtime.status === 'connected');
  const ready = seated.filter(p => p.ready && connected(p)).length;
  const meta = GAME_META[r.gameId];
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    setSettingsOpen(false);
    if (live) window.scrollTo(0, 0);
  }, [r.deal]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(r.code);
      toast('Đã sao chép mã phòng ' + r.code + '.');
    } catch {
      toast('Mã phòng: ' + r.code);
    }
  }

  function member(p: Room['players'][number]) {
    const playing = live?.players.find(player => player.id === p.id);
    const exposed = playing?.hand.filter(isCard).map(formatCardText);
    const discards = playing?.discards?.map(formatCardText);
    const eaten = playing?.eaten?.map(formatCardText);
    const melds = playing?.melds?.map(meld => meld.map(formatCardText).join(' '));
    const active = playing && live && playing.seat === live.currentTurn && !['cao', 'binh'].includes(live.gameId);
    const isReady = p.ready && connected(p);
    const atTable = !live && p.position !== null;
    return <div className="room-member" data-mine={me === p} data-active={!!active} key={p.id}
      style={atTable ? { gridArea: 's' + p.position } : undefined}>
      <div className="room-avatar">
        {p.position !== null && !playing && <span className="seat-ready" data-ready={isReady}>
          {isReady ? (p.autoReady && !p.isBot ? 'Tự sẵn sàng' : 'Sẵn sàng') : 'Chưa sẵn sàng'}
        </span>}
        <img data-chat-avatar={p.id} src={getAvatarUrl(p, p.position ?? 0)} alt="" width="48" height="48" draggable={false} />
      </div>
      {atTable ? <div className="seat-caption" title={p.name}>
        <strong>{p.id === r.hostId && <span aria-label="Chủ bàn">♛ </span>}{p.name}</strong>
        <small>{p.isBot ? 'Bot' : <span className="player-presence" data-online={connected(p)}>
          {connected(p) ? (me === p ? 'Bạn' : 'Online') : 'AFK'}
        </span>} · {formatChips(p.chips)} lộc</small>
      </div> : <div className="member-details">
        <strong>{p.position !== null && <span className="seat-number">{p.position + 1}</span>}{p.name}{me === p && p.name !== 'Bạn' && ' (bạn)'}</strong>
        <div>{p.id === r.hostId && 'Chủ bàn · '}{p.isBot ? 'Bot' :
          <span className="player-presence" data-online={connected(p)}>{connected(p) ? 'Online' : 'AFK'}</span>}
          {p.position !== null && <> · {formatChips(playing?.chips ?? p.chips)} lộc</>}
        </div>
        {playing && <>
          <div>{active && 'Đến lượt · '}{playing.hand.length} lá {playing.statusText}</div>
          {!!exposed?.length && <div>{exposed.join(' ')}</div>}
          {!!discards?.length && <div>Rác · {discards.join(' ')}</div>}
          {!!eaten?.length && <div>Ăn · {eaten.join(' ')}</div>}
          {!!melds?.length && <div>Phỏm · {melds.join(' / ')}</div>}
        </>}
        {live && !playing && p.position !== null && <div>Chờ ván sau</div>}
      </div>}
      {canManage && me !== p && <button type="button" className="seat-kick" aria-label={`Đuổi ${p.name}`}
        title={p.isBot ? 'Cho nghỉ' : 'Đuổi ' + p.name}
        onClick={() => realtime.kick(p.id)}>{atTable ? '×' : 'Đuổi'}</button>}
    </div>;
  }

  return <>
    <section className="room-heading">
      <div className="room-heading-bar">
        {hasSeat && <div className="room-info">
          <h2>{startPair ? 'Bàn tại máy' : <>Bàn <span className="room-code">{r.code}</span></>} · {meta.name}</h2>
          <p className="panel-sub" style={{ margin: 0 }}>{formatChips(r.betAmount)} lộc · {seated.length}/{r.maxPlayers} ghế · {watching.length} đứng xem</p>
        </div>}
        <div className="room-tools">
          {hasSeat && <button type="button" className="icon-btn" id="btn-room-settings" aria-label="Cài đặt bàn"
            title="Cài đặt bàn" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 2h4l.6 2.5 2.2 1.3 2.5-.7 2 3.5-1.9 1.8v3.2l1.9 1.8-2 3.5-2.5-.7-2.2 1.3L14 22h-4l-.6-2.5-2.2-1.3-2.5.7-2-3.5 1.9-1.8v-3.2L2.7 8.6l2-3.5 2.5.7 2.2-1.3z" />
              <circle cx="12" cy="12" r="3.4" />
            </svg>
          </button>}
          {hasSeat && !startPair && <button type="button" className="btn-ghost btn-sm" id="btn-copy-room" onClick={copyCode}>Chép mã</button>}
          <button type="button" className="btn-danger btn-sm" id="btn-leave-room" onClick={() => realtime.leaveRoom()}>Về sảnh</button>
        </div>
      </div>
      {hasSeat && settingsOpen && <FestivalDialog title="Cài đặt bàn" onClose={() => setSettingsOpen(false)}>
        <div className="room-settings" id="room-settings">
          <label>Trò chơi<select id="room-change-game" disabled={!canManage} aria-label="Thể loại bài" value={r.gameId}
            onChange={event => {
              const id = event.currentTarget.value;
              if (isGameId(id)) realtime.changeGame(id, r.betAmount);
            }} className="form-select">
            {GAME_LIST.map(g => <option key={g.id} value={g.id} disabled={seated.length > g.maxPlayers}>{g.name} · {g.minPlayers}–{g.maxPlayers} người</option>)}
          </select></label>
          <label>Lộc mỗi ván<select id="room-bet" disabled={!canManage} className="form-select" value={r.betAmount}
            onChange={event => realtime.changeGame(r.gameId, Number(event.currentTarget.value))}>
            {Array.from(new Set([50, 100, 250, 500, r.betAmount])).map(n => <option key={n} value={n}>{n}</option>)}
          </select></label>
          {r.gameId === 'tienlen' && <details className="room-rules">
            <summary>Luật Tiến Lên</summary>
            <TienLenSettings key={r.hostId} rules={r.tienLenRules} onClose={() => setSettingsOpen(false)}
              onSave={canManage ? value => realtime.setTienLenRules(value) : undefined} />
          </details>}
          {r.gameId === 'sam' && <SamSettings enabled={r.samInstantWin}
            onChange={canManage ? value => realtime.setSamInstantWin(value) : undefined} />}
          {(r.gameId === 'phom' || r.gameId === 'tala') && <PhomSettings fish={r.phomFish} progressive={r.phomProgressive}
            onFish={canManage ? value => realtime.setPhomFish(value) : undefined}
            onProgressive={canManage ? value => realtime.setPhomProgressive(value) : undefined} />}
          <button type="button" className="btn-gold btn-sm" onClick={() => setSettingsOpen(false)}>Xong</button>
        </div>
      </FestivalDialog>}
    </section>

    <div className="room-waiting-grid">
      <section className={live ? 'panel' : 'room-board'}>
        {live && <div className="seat-actions">
          <h3>Đang xem ván đấu</h3>
          {live?.turnEndsAt && <TurnClock deadline={live.turnEndsAt - realtime.clockOffset} mine={false} />}
        </div>}
        {live && <div className="watch-table" id="watch-table"><TableEffects><CenterArena game={live} /></TableEffects></div>}
        <div className={live ? 'seat-grid' : 'seat-grid room-felt'} data-seats={r.maxPlayers}>
          {!live && <div className="room-felt-mark" aria-hidden="true"><span>❀</span>{hasSeat ? meta.name : 'Chọn ghế'}</div>}
          {Array.from({ length: r.maxPlayers }, (_, i) => {
            const p = seated.find(p => p.position === i);
            return p ? member(p) :
              <button type="button" className="seat-open" key={i} data-position={i} style={live ? undefined : { gridArea: 's' + i }}
                onClick={() => inviteBot ? realtime.addBot(i) : realtime.chooseSeat(i)}>
                <span aria-hidden="true">＋</span>{inviteBot ? 'Gọi bot' : 'Ngồi'} ghế {i + 1}
              </button>;
          })}
        </div>
        <p className="panel-sub" role="status">{realtime.status !== 'connected' ? 'Đang kết nối lại…' :
          !hasSeat ? (seated.length === r.maxPlayers ? 'Bạn đang đứng xem. Bàn đã đủ ghế.' : 'Bạn đang đứng xem. Chạm ghế trống để ngồi.') :
          inviteBot && seated.length < r.maxPlayers ? 'Chạm ghế trống để gọi bot.' :
          me.ready && connected(me) ? 'Bạn đã sẵn sàng cho ván tiếp theo.' : 'Bấm Sẵn sàng để được chia bài.'}</p>
        {hasSeat && <div className="seat-actions">
          <button type="button" className={me.ready && connected(me) ? 'btn-ghost' : 'btn-emerald'} id="btn-ready"
            onClick={() => realtime.setReady(!(me.ready && connected(me)), me.autoReady && !connected(me))}>
            {me.ready && connected(me) ? 'Hủy sẵn sàng' : 'Sẵn sàng'}
          </button>
          <label><input id="auto-ready" type="checkbox" checked={me.autoReady}
            onChange={event => realtime.setReady(true, event.currentTarget.checked)} /> Tự động sẵn sàng</label>
          <button type="button" className="btn-ghost btn-sm" id="btn-stand-up" onClick={() => realtime.chooseSeat(null)}>Đứng lên</button>
        </div>}
        {canManage ? (hasSeat || ready >= 2) && (
          <button type="button" className="btn-gold" id="btn-start-online" onClick={() => realtime.startGame()} disabled={ready < 2 || (!!startPair && !me?.ready)}>
            Bắt đầu · {ready} ghế sẵn sàng
          </button>
        ) : !live && (
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: 0 }}>Đang chờ chủ phòng bắt đầu ván đấu…</p>
        )}
        {!startPair && <QuickChat room={r} clockOffset={realtime.clockOffset} send={text => realtime.sendChat?.(text)} />}
        {!!watching.length && <div className="room-watchers"><h3>Đứng xem ({watching.length})</h3>
          {watching.map(member)}
        </div>}
      </section>

      {startPair ? <section className="panel">
        <h3>Chuyền máy cho nhau</h3>
        <p className="panel-sub">Chơi {meta.name} với người ngồi cạnh. Mỗi người xem bài riêng khi tới lượt mình.</p>
        <button type="button" className="btn-emerald" id="start-pair" onClick={startPair}>2 người cùng máy</button>
      </section> : game?.phase === 'gameover' && <section className="panel">
        <div className="waiting-results">
          <h3>Kết quả ván {r.deal}</h3>
          {game.results?.map(row => <div key={row.playerId}>
            {game.players.find(p => p.id === row.playerId)?.name} · {row.delta > 0 ? '+' : ''}{formatChips(row.delta)} chip
          </div>)}
        </div>
      </section>}
    </div>
  </>;
}
