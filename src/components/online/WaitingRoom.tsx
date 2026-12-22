import { useEffect, useRef, type SubmitEvent } from 'react';
import { GAME_LIST, GAME_META, isGameId } from '../../game/engines/meta';
import type { Room, RealtimeClient } from '../../game/network';
import { formatChips } from '../../game/components/utils';
import { toast } from '../../game/components/fx';
import { TienLenSettings } from '../TienLenSettings';
import { PhomSettings } from '../PhomSettings';
import { SamSettings } from '../SamSettings';

export function WaitingRoom({ room: r, realtime }: { room: Room; realtime: RealtimeClient }) {
  const isHost = r.hostId === realtime.playerId;
  const meta = GAME_META[r.gameId];
  const log = useRef<HTMLDivElement>(null);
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

  return <>
    <section className="panel" style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h2>Phòng <span className="room-code">{r.code}</span> — {meta?.name || r.gameId}</h2>
          <p className="panel-sub" style={{ margin: 0 }}>Cược bàn {formatChips(r.betAmount)} chip · {r.players.length}/{r.maxPlayers} người chơi</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {r.gameId === 'tienlen' && <TienLenSettings rules={r.tienLenRules}
            onSave={isHost ? value => realtime.setTienLenRules(value) : undefined} />}
          {r.gameId === 'sam' && <SamSettings enabled={r.samInstantWin}
            onChange={isHost ? value => realtime.setSamInstantWin(value) : undefined} />}
          {(r.gameId === 'phom' || r.gameId === 'tala') && <PhomSettings fish={r.phomFish} progressive={r.phomProgressive}
            onFish={isHost ? value => realtime.setPhomFish(value) : undefined}
            onProgressive={isHost ? value => realtime.setPhomProgressive(value) : undefined} />}
          <button type="button" className="btn-ghost btn-sm" id="btn-copy-room" onClick={copyCode}>Sao chép mã</button>
          <button type="button" className="btn-danger btn-sm" id="btn-leave-room" onClick={() => realtime.leaveRoom()}>Rời phòng</button>
        </div>
      </div>
    </section>

    <div className="room-waiting-grid">
      <section className="panel">
        <h3>Danh sách bàn chơi</h3>
        <p className="panel-sub">Gửi mã phòng <strong>{r.code}</strong> cho bạn bè hoặc thêm Bot để đủ người.</p>

        <div className="rooms-list" style={{ marginBottom: 18 }}>
          {r.players.map((p) =>
            <div className="room-row" key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)', marginLeft: 8 }}>
                  {p.id === r.hostId ? 'Chủ phòng' : p.isBot ? 'Bot thông minh' : 'Người chơi'}
                </span>
              </div>
              <span className="tabular-nums" style={{ color: 'var(--brass-bright)' }}>{formatChips(p.chips)} chip</span>
            </div>
          )}
        </div>

        {isHost ? (<>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 14 }}>
            <select id="room-change-game" aria-label="Thể loại bài" value={r.gameId}
              onChange={event => {
                const id = event.currentTarget.value;
                if (isGameId(id)) realtime.changeGame(id, r.betAmount);
              }} className="form-select" style={{ width: 'auto' }}>
              {GAME_LIST.map((g) => <option key={g.id} value={g.id} disabled={r.players.length > g.maxPlayers}>{g.name}</option>)}
            </select>
            <button type="button" className="btn-ghost btn-sm" id="btn-add-bot" onClick={() => realtime.addBot()} disabled={r.players.length >= r.maxPlayers}>Thêm Bot</button>
            <button type="button" className="btn-ghost btn-sm" id="btn-remove-bot" onClick={() => realtime.removeBot()} disabled={!r.players.some((p) => p.isBot)}>Bớt Bot</button>
          </div>
          <button type="button" className="btn-gold" id="btn-start-online" onClick={() => realtime.startGame()} disabled={r.players.length < 2}>
            Bắt đầu ván đấu ({r.players.length}/{r.maxPlayers})
          </button>
        </>) : (
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: 0 }}>Đang chờ chủ phòng bắt đầu ván đấu…</p>
        )}
      </section>

      <section className="panel">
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
