import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlayMode } from '../../state/arena';
import { GAME_META, type GameId } from '../../game/engines/meta';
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
import { QuickChat } from '../online/QuickChat';
import { TableEffects, useTableShake } from './TableEffects';
import { useHandControls } from './useHandControls';
import { ConnectionStatus } from '../../game/network';
import { TURN_MS } from '../../game/turns';

export function TurnClock({ deadline, mine }: { deadline: number; mine: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil(Math.min(TURN_MS, deadline - now) / 1000));
  return <span role="timer" id="turn-clock" className={`turn-clock${mine ? ' mine' : ''}${seconds <= 5 ? ' urgent' : ''}`}
    aria-label={`Lượt còn ${seconds} giây`}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" opacity=".22" />
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" pathLength="15"
        strokeDasharray={`${seconds} 15`} transform="rotate(-90 12 12)" />
    </svg>{seconds}s
  </span>;
}

interface GameTableProps {
  gameId: GameId;
  frame: TableFrame | null;
  muted: boolean;
  hud: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  chat: ReactNode;
  sendChat(text: string): void;
  watching: boolean;
}

export function GameTable(props: GameTableProps) {
  return <TableEffects><TableLayout {...props} /></TableEffects>;
}

function TableLayout({ frame, muted, gameId, hud, children, actions, chat, sendChat, watching }: GameTableProps) {
  const shaking = useTableShake();
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const name = GAME_META[gameId].name;
  const phase = frame ? 'playing' : watching ? 'watching' : 'ready';
  return <div className="table-shell" data-table-phase={phase}>
    <div className="table-hud" ref={setHeader}>{!frame && hud}</div>
    <section className={`felt-table${shaking ? ' is-shaking' : ''}`} id="felt-table"
      data-game-id={gameId} data-player-count={frame?.game.players.length} aria-label={`Bàn chơi ${name}`}>
      <span className="tet-lantern tet-lantern-left" aria-hidden="true"><Lantern /></span>
      <span className="tet-lantern tet-lantern-right" aria-hidden="true"><Lantern /></span>
      <div className="table-watermark" aria-hidden="true">
        <span className="table-wm-tet">CHÚC MỪNG NĂM MỚI</span>
        <span className="table-wm-brand">TẾT TỤ TẬP</span>
        <span className="table-wm-sub">{name}</span>
        <span className="table-wm-dir">↺</span>
      </div>
      {frame ? header && bar && <ActiveHand key={`${frame.round}-${frame.viewer.id}`} frame={frame}
        muted={muted} header={header} bar={bar} chat={chat} sendChat={sendChat} /> : children}
    </section>
    <div className="action-bar" id="table-action-bar" ref={setBar}>{!frame && actions}</div>
  </div>;
}

// Only the hand controls reset on a new deal or private handoff. The table stays mounted.
function ActiveHand({ frame, muted, header, bar, chat, sendChat }: {
  frame: TableFrame; muted: boolean; header: HTMLDivElement; bar: HTMLDivElement;
  chat: ReactNode; sendChat(text: string): void;
}) {
  const { game, viewer, ctx } = frame;
  const { appState, realtime } = ctx;
  const room = appState.isOnlineGame ? appState.currentRoom : null;
  const disconnected = !!room && realtime.status !== ConnectionStatus.Connected;
  const present = (id: string) => room?.players.find(p => p.id === id)?.connected;
  const name = GAME_META[game.gameId].name;
  const mode = room ? `Bàn ${room.code}` : appState.mode === PlayMode.LocalPair ? '2 người cùng máy' : 'Chơi cùng bot';
  const controls = useHandControls(frame, disconnected);
  const [menu, setMenu] = useState<Menu>(null);
  const opponents = mapOpponentSeats(game.players, viewer.seat, game.gameId === 'tala' || game.gameId === 'poker');
  const locked = appState.mode === PlayMode.LocalPair && appState.privacyLocked && game.phase !== 'gameover';
  const replay = !room || game.phase === 'gameover' ? ctx.replay : undefined;

  useEffect(() => {
    if (!menu || menu.type === 'dock') return;
    const dismiss = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('.seat-box,.seat-react-popover')) return;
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
    <>
      {createPortal(<>
        <div className="hud-left">
          <button type="button" className="btn-ghost btn-sm" id="btn-back-lobby" onClick={ctx.leave}>← Rời bàn</button>
          <span className="hud-title">{name}</span>
          <span className="hud-meta" id="hud-meta-text">{mode} · {formatChips(game.betAmount)} lộc</span>
        </div>
        {game.turnEndsAt && game.phase !== 'gameover' && <TurnClock
          deadline={game.turnEndsAt - (room ? realtime.clockOffset : 0)} mine={frame.isMyTurn} />}
        <div className="hud-right" id="hud-right-actions">
          {chat}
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
      </>, header)}
        {locked && <div className="privacy-veil" id="privacy-veil">
          <h3 id="veil-title">Đến lượt {viewer.name}</h3>
          <p>Vui lòng chuyển máy cho người chơi này. Nhấn nút bên dưới để mở bài riêng.</p>
          <button type="button" className="btn-gold" id="btn-unlock-veil" onClick={ctx.unlock}>Tôi sẵn sàng — Xem bài</button>
        </div>}
        <div className="table-seats-layer" id="table-seats-layer">
          {opponents.map(({ player, anchor }) => (
            <PlayerSeat key={player.id} player={player} anchor={anchor} game={game}
              connected={player.isBot ? undefined : present(player.id)} onPick={(seat, element) => {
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
          <ViewerHand frame={frame} controls={controls} onChat={() => setMenu({ type: 'dock' })}>
            {room && <span className="player-presence" data-online={!disconnected && present(viewer.id)}>
              {disconnected ? 'Đang kết nối lại…' : present(viewer.id) ? 'Online' : 'AFK'}
            </span>}
          </ViewerHand>
          {menu?.type === 'dock' && <QuickChat send={sendChat} onClose={() => setMenu(null)}>
            <EmoteDock onEmote={send} onPick={id => {
              if (opponents.length === 1) send(id, opponents[0].player.id);
              else setMenu({ type: 'target', item: id });
            }} />
          </QuickChat>}
        </>}
      {createPortal(disconnected ? <span role="status">Mất kết nối · Đang giữ ghế và kết nối lại…</span>
        : !locked && <ActionBar frame={frame} controls={controls} replay={replay} />, bar)}
      {menu?.type === 'seat' && createPortal(<SeatMenu menu={menu} onClose={() => setMenu(null)} onPick={id => send(id, menu.seat.id)} />, document.body)}
    </>
  );
}
