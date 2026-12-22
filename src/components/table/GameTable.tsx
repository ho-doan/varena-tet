import { useEffect, useState } from 'react';
import { PlayMode } from '../../state/arena';
import { GAME_META } from '../../game/engines/meta';
import { REACTION_MAP } from '../../game/components/constants';
import { formatChips } from '../../game/components/utils';
import { mapOpponentSeats } from '../../game/table/seats';
import type { TableFrame } from '../../game/table/TableSession';
import { Lantern } from '../icons/TableIcons';
import { ActionBar } from './ActionBar';
import { PlayerSeat } from './PlayerSeat';
import { CenterArena } from './CenterArena';
import { ViewerHand } from './ViewerHand';
import { EmoteDock, SeatMenu, type Menu } from './Reactions';
import { TableEffects, useTableShake } from './TableEffects';
import { useHandControls } from './useHandControls';

interface GameTableProps {
  frame: TableFrame;
  muted: boolean;
}

export function GameTable(props: GameTableProps) {
  return (
    <TableEffects>
      <TableLayout key={props.frame.viewer.id} {...props} />
    </TableEffects>
  );
}

function TableLayout({ frame, muted }: GameTableProps) {
  const shaking = useTableShake();
  const { game, viewer, ctx } = frame;
  const { appState, realtime } = ctx;
  const room = appState.isOnlineGame ? appState.currentRoom : null;
  const name = GAME_META[game.gameId].name;
  const mode = room ? `Phòng ${room.code}` : appState.mode === PlayMode.LocalPair ? '2 người cùng máy' : 'Đấu Bot thông minh';
  const controls = useHandControls(frame);
  const [menu, setMenu] = useState<Menu>(null);
  const opponents = mapOpponentSeats(game.players, viewer.seat, game.gameId === 'tala');
  const last = room?.chat?.at(-1);
  const locked = appState.mode === PlayMode.LocalPair && appState.privacyLocked && game.phase !== 'gameover';
  const replay = !room || (room.hostId === realtime.playerId && game.phase === 'gameover') ? ctx.replay : undefined;

  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('.emote-dock,.seat-box,.seat-react-popover')) return;
      setMenu(null);
    };
    document.addEventListener('click', dismiss);
    return () => document.removeEventListener('click', dismiss);
  }, [menu]);

  function send(id: string, target?: string) {
    setMenu(null);
    ctx.sendReaction(id, target);
  }

  return (
    <div className="table-shell">
      <div className="table-hud">
        <div className="hud-left">
          <button type="button" className="btn-ghost btn-sm" id="btn-back-lobby" onClick={ctx.leave}>← Rời bàn</button>
          <span className="hud-title">{name}</span>
          <span className="hud-meta" id="hud-meta-text">{mode} · Cược {formatChips(game.betAmount)} chip</span>
        </div>
        <div className="hud-right" id="hud-right-actions">
          <button type="button" className="icon-btn hud-mobile-only" id="btn-hud-mute" onClick={ctx.toggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d={muted ? 'M23 9L17 15M17 9L23 15' : 'M15.54 8.46a5 5 0 0 1 0 7.07'} />
            </svg>
          </button>
          {appState.mode === PlayMode.Bot && game.gameId === 'xidach' && (
            <button type="button" className="btn-ghost btn-sm" id="btn-toggle-dealer" onClick={ctx.toggleDealer}>
              <span className="lbl-full">{appState.xidachAsDealer ? 'Đổi về Nhà Con' : 'Làm Nhà Cái'}</span>
              <span className="lbl-short">{appState.xidachAsDealer ? 'Làm Con' : 'Làm Cái'}</span>
            </button>
          )}
          {replay && <button type="button" className="btn-gold btn-sm" id="btn-redeal" onClick={replay}>Ván mới</button>}
        </div>
      </div>
      <section className={`felt-table${shaking ? ' is-shaking' : ''}${menu?.type === 'target' ? ' is-picking-target' : ''}`} id="felt-table"
        data-game-id={game.gameId} data-player-count={game.players.length} aria-label={`Bàn chơi ${name}`}>
        <span className="tet-lantern tet-lantern-left" aria-hidden="true"><Lantern /></span>
        <span className="tet-lantern tet-lantern-right" aria-hidden="true"><Lantern /></span>
        <div className="table-watermark" aria-hidden="true">
          <span className="table-wm-tet">CHÚC MỪNG NĂM MỚI</span>
          <span className="table-wm-brand">SÒNG BÀI 52</span>
          <span className="table-wm-sub">{name}</span>
          <span className="table-wm-dir">↺</span>
        </div>
        {locked && <div className="privacy-veil" id="privacy-veil">
          <h3 id="veil-title">Đến lượt {viewer.name}</h3>
          <p>Vui lòng chuyển máy cho người chơi này. Nhấn nút bên dưới để mở bài riêng.</p>
          <button type="button" className="btn-gold" id="btn-unlock-veil" onClick={ctx.unlock}>Tôi sẵn sàng — Xem bài</button>
        </div>}
        <div className="table-seats-layer" id="table-seats-layer">
          {opponents.map(({ player, anchor }) => (
            <PlayerSeat key={player.id} player={player} anchor={anchor} game={game} onPick={(seat, element) => {
              if (menu?.type === 'target') send(menu.item, seat.id);
              else setMenu({ type: 'seat', seat, rect: element.getBoundingClientRect() });
            }} />
          ))}
        </div>
        {menu?.type === 'target' && <div className="reaction-pick-tip" id="reaction-pick-tip">
          Chọn đối thủ để {REACTION_MAP[menu.item].label.toLowerCase()} (chạm nền để hủy)
        </div>}
        {!locked && <>
          <CenterArena game={game} viewer={viewer} dispatch={ctx.dispatchPlayerAction} />
          <ViewerHand frame={frame} controls={controls}>
            <EmoteDock open={menu?.type === 'dock'} onToggle={() => setMenu(menu ? null : { type: 'dock' })}
              onEmote={send} onPick={id => {
                if (opponents.length === 1) send(id, opponents[0].player.id);
                else setMenu({ type: 'target', item: id });
              }} />
          </ViewerHand>
        </>}
      </section>
      <div className="action-bar" id="table-action-bar">
        {!locked && <ActionBar frame={frame} controls={controls} replay={replay} />}
      </div>
      {room && <form className="mini-chat-strip" id="table-chat-form" onSubmit={e => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get('text') ?? '').trim();
        if (text) realtime.sendChat(text);
        e.currentTarget.reset();
      }}>
        <span style={{ color: 'var(--brass-bright)', whiteSpace: 'nowrap' }}>Chat:</span>
        <span id="table-chat-last" style={{ color: 'var(--ink-secondary)', maxWidth: '46%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {last ? `${last.sender}: ${last.text}` : 'Gửi tin nhắn cho bàn chơi…'}
        </span>
        <input name="text" type="text" id="table-chat-input" placeholder="Nhắn nhanh…" maxLength={140} />
        <button type="submit" className="btn-emerald btn-sm">Gửi</button>
      </form>}
      {menu?.type === 'seat' && <SeatMenu menu={menu} onClose={() => setMenu(null)} onPick={id => send(id, menu.seat.id)} />}
    </div>
  );
}
