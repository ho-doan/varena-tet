import { GAME_RULES } from '../../game/rules';
import { useRoundView } from './useRoundView';
import { useResultReview } from './useResultReview';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlayMode } from '../../state/arena';
import { GAME_META, type GameId } from '../../game/engines/meta';
import { REACTION_MAP } from '../../game/components/constants';
import { formatChips } from '../../game/components/utils';
import { mapOpponentSeats } from '../../game/table/seats';
import type { TableFrame } from '../../game/table/TableSession';
import { Lantern, TableIcon } from '../icons/TableIcons';
import { ResultToggle, RoundResult } from '../RoundResult';
import { ActionBar } from './ActionBar';
import { PlayerSeat } from './PlayerSeat';
import { CenterArena } from './CenterArena';
import { ViewerHand } from './ViewerHand';
import { EmoteDock, SeatMenu, type Menu } from './Reactions';
import { QuickChat } from '../online/QuickChat';
import { TableEffects, useTableShake } from './TableEffects';
import { useHandControls } from './useHandControls';
import { ConnectionStatus } from '../../game/network';
import { turnSeconds } from '../../game/turns';
import type { TableState } from '../../game/gameTypes';
import { FOUR_PAIRS_SECONDS } from '../../game/engines/tienlen';

export function TurnClock({ gameId, phase, deadline, mine, fourPairsWindow }: { gameId: GameId; phase?: TableState['phase']; deadline: number; mine: boolean; fourPairsWindow?: boolean }) {
  const duration = fourPairsWindow ? FOUR_PAIRS_SECONDS : turnSeconds(gameId, phase);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.min(duration, Math.ceil((deadline - now) / 1000)));
  return <span role="timer" id="turn-clock" className={`turn-clock${mine ? ' mine' : ''}${seconds <= 5 ? ' urgent' : ''}`}
    aria-label={`Lượt còn ${seconds} giây`}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" opacity=".22" />
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" pathLength={duration}
        strokeDasharray={`${seconds} ${duration}`} transform="rotate(-90 12 12)" />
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
  const finished = frame?.game.phase === 'gameover';
  const view = useRoundView(finished ? null : frame?.game ?? null,
    frame?.ctx.appState.isOnlineGame ? frame.ctx.realtime.clockOffset : 0);
  const phase = finished ? 'finished' : frame ? 'playing' : watching ? 'watching' : 'ready';
  const layout = !frame || finished ? 'gap-0! px-2! py-1.5!'
    : gameId === 'poker' ? 'gap-1! px-1! pb-1! pt-[min(6rem,14dvh)]! portrait:pt-24!'
    : 'pt-[clamp(6.25rem,14dvh,8.25rem)]';
  // Fit the original seat ring to the space left by the HUD and actions.
  const fit = phase === 'ready'
    ? `[--min-w:352px] landscape:max-lg:[--min-w:540px] landscape:max-lg:[--min-h:242px]
       ${gameId === 'poker' ? '[--min-h:470px]' : '[--min-h:320px]'}`
    : `[--min-w:770px] [--min-h:600px] phone-table:[--min-w:360px] low-table:[--min-w:560px]
       ${GAME_RULES[gameId].table.center === 'combination'
         ? 'phone-table:[--min-h:368px] low-table:[--min-h:266px]'
         : GAME_RULES[gameId].table.results === 'rows' && phase === 'playing'
           ? 'phone-table:[--min-h:480px] low-table:[--min-h:238px]'
           : 'phone-table:[--min-h:560px] low-table:[--min-h:380px]'}`;
  return <div className="table-shell flex h-full min-h-0 flex-col gap-2" data-table-phase={phase}>
    <div className="table-hud shrink-0 max-sm:px-[2%]! max-sm:[&_.hud-left]:min-w-0
      max-sm:[&_.hud-title]:text-[clamp(11px,4vw,14px)]! max-sm:[&_.hud-title]:whitespace-normal! max-sm:[&_.hud-title]:leading-tight
      max-sm:[&_.hud-right]:shrink-0 max-[360px]:gap-1! max-[360px]:[&_.icon-btn]:size-[26px]!
      max-[360px]:[&_.hud-right]:gap-1! max-[360px]:[&_.turn-clock]:min-w-0! max-[360px]:[&_.turn-clock_svg]:size-[12px]!" ref={setHeader}>{!frame && hud}</div>
    <div className="flex min-h-0 flex-1 [container-type:size]">
      <section className={`felt-table min-h-0 flex-1 ${layout} ${fit} [zoom:min(1,100cqi/var(--min-w),100cqh/var(--min-h))] ${shaking ? 'is-shaking' : ''}`} id="felt-table"
        data-game-id={gameId} data-player-count={frame?.game.players.length}
        data-round-stage={finished || watching ? undefined : view.stage}
        aria-label={`Bàn chơi ${GAME_META[gameId].name}`}>
        <span className="tet-lantern tet-lantern-left" aria-hidden="true"><Lantern /></span>
        <span className="tet-lantern tet-lantern-right" aria-hidden="true"><Lantern /></span>
        <div className="table-watermark" aria-hidden="true">
          <span className="table-wm-tet">CHÚC MỪNG NĂM MỚI</span>
          <span className="table-wm-brand">TẾT TỤ TẬP</span>
          <span className="table-wm-dir">↺</span>
        </div>
        {frame ? header && bar && <ActiveHand key={`${frame.round}-${frame.viewer.id}`} frame={frame}
          muted={muted} header={header} bar={bar} chat={chat} sendChat={sendChat} /> : children}
      </section>
    </div>
    <div className={`action-bar shrink-0 max-sm:gap-1! max-sm:[&>button]:whitespace-normal! max-sm:[&>button]:px-[1%]!
      [@media(max-height:350px)]:py-1! [@media(max-height:350px)]:[&>button]:min-h-[30px]!
      max-sm:[&>span]:text-center max-sm:[&>span]:text-[11px] max-sm:[&>button]:min-w-0!
      landscape:max-sm:has-[.raise-group]:[zoom:min(1,96vw/430px)]
      ${frame ? '' : 'flex-wrap! max-sm:p-1! max-sm:[&>button]:min-h-9! max-sm:[&>button]:text-xs!'}`} id="table-action-bar" ref={setBar}>{!frame && actions}</div>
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
  const opponents = mapOpponentSeats(game.players, viewer.seat);
  const finished = game.phase === 'gameover';
  const review = useResultReview(finished ? game : null, room ? realtime.clockOffset : 0,
    () => ctx.closeResult(game), ctx.finishReview);
  useEffect(() => { if (finished) setMenu(null); }, [finished]);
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
        <div className="hud-left [&>.icon-btn]:shrink-0">
          <button type="button" className="icon-btn" id="btn-back-lobby" title="Rời bàn" aria-label="Rời bàn" onClick={ctx.leave}><TableIcon name="leave" /></button>
          <span className="hud-title">{name}</span>
          <span className="hud-meta" id="hud-meta-text">{mode} · {formatChips(game.betAmount)} lộc</span>
        </div>
        {game.turnEndsAt && game.phase !== 'gameover' && <TurnClock gameId={game.gameId} phase={game.phase} fourPairsWindow={game.fourPairsWindow}
          deadline={game.turnEndsAt - (room ? realtime.clockOffset : 0)} mine={frame.isMyTurn} />}
        <div className="hud-right" id="hud-right-actions">
          {chat}
          <button type="button" className="icon-btn" id="btn-hud-mute" onClick={ctx.toggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d={muted ? 'M23 9L17 15M17 9L23 15' : 'M15.54 8.46a5 5 0 0 1 0 7.07'} />
            </svg>
          </button>
          {appState.mode === PlayMode.Bot && game.gameId === 'xidach' && (
            <button type="button" className="btn-ghost btn-sm max-sm:px-1! max-sm:text-[10px]! max-[320px]:min-w-0! max-[320px]:max-w-[38px] max-[320px]:whitespace-normal! max-sm:[&_.lbl-full]:hidden max-sm:[&_.lbl-short]:inline!" id="btn-toggle-dealer" onClick={ctx.toggleDealer}>
              <span className="lbl-full">{appState.xidachAsDealer ? 'Đổi về Nhà Con' : 'Làm Nhà Cái'}</span>
              <span className="lbl-short">{appState.xidachAsDealer ? 'Làm Con' : 'Làm Cái'}</span>
            </button>
          )}
          {replay && game.phase !== 'gameover' && !(game.gameId === 'tienlen' && game.phase !== 'playing') && <button type="button" className="icon-btn" id="btn-redeal"
            title="Ván mới" aria-label="Ván mới" onClick={replay}><TableIcon name="replay" /></button>}
        </div>
      </>, header)}
        {finished ? <RoundResult game={game} viewerId={appState.mode === PlayMode.LocalPair ? undefined : viewer.id}
          bottomSeat={viewer.seat} key={review.presentation.replayAt ?? 'first'} {...review.presentation}
          details={review.details} onChat={() => setMenu({ type: 'dock' })} /> : <>
          {locked && <div className="privacy-veil overflow-y-auto justify-center-safe! px-[4%]! [&>button]:max-w-full [&>button]:whitespace-normal!" id="privacy-veil">
            <h3 id="veil-title">Đến lượt {viewer.name}</h3>
            <p>Vui lòng chuyển máy cho người chơi này. Nhấn nút bên dưới để mở bài riêng.</p>
            <button type="button" className="btn-gold" id="btn-unlock-veil" onClick={ctx.unlock}>Tôi sẵn sàng — Xem bài</button>
          </div>}
          <div className={`table-seats-layer ${GAME_RULES[game.gameId].table.seats === 'ring' ? 'inset-x-2! top-1! bottom-[min(10rem,17dvh)]! portrait:bottom-[min(11rem,20dvh)]!' : ''}`} id="table-seats-layer">
            {opponents.map(({ player, anchor }, index) => (
              <PlayerSeat key={player.id} player={player} anchor={anchor} offset={index + 1} game={game}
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
              {room && !disconnected && <span className="player-presence" data-online={present(viewer.id)} title={present(viewer.id) ? 'Online' : 'AFK'}>
                {!present(viewer.id) && 'AFK'}
              </span>}
            </ViewerHand>
          </>}
        </>}
        {menu?.type === 'dock' && <QuickChat send={sendChat} onClose={() => setMenu(null)}>
            <EmoteDock onEmote={send} onPick={id => {
              if (opponents.length === 1) send(id, opponents[0].player.id);
              else setMenu({ type: 'target', item: id });
            }} />
        </QuickChat>}
      {createPortal(disconnected ? <span role="status">Mất kết nối · Đang giữ ghế và kết nối lại…</span>
        : finished ? <>
          <ResultToggle game={game} details={review.details} onToggle={review.toggle} />
          <button type="button" className="btn-ghost btn-sm" id="btn-replay-result" onClick={review.replay}>Diễn lại</button>
          <button type="button" className="btn-gold btn-sm" id="btn-bar-redeal" onClick={ctx.replay}>
            {appState.mode === PlayMode.LocalPair ? 'Ván mới' : 'Về bàn'}{review.seconds > 0 && ` · ${review.seconds}s`}
          </button>
        </> : !locked && <ActionBar frame={frame} controls={controls} />, bar)}
      {menu?.type === 'seat' && createPortal(<SeatMenu menu={menu} onClose={() => setMenu(null)} onPick={id => send(id, menu.seat.id)} />, document.body)}
    </>
  );
}
