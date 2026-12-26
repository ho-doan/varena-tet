import { GAME_RULES } from '../../game/rules';
import { useResultReview } from '../table/useResultReview';
import { useEffect, useState } from 'react';
import { seatPoint } from '../../game/table/seats';
import { GAME_LIST, GAME_META, isGameId } from '../../game/engines/meta';
import type { Room, RealtimeClient } from '../../game/network';
import { formatChips, formatScore, getAvatarUrl } from '../../game/components/utils';
import { toast } from '../../game/components/fx';
import { TienLenSettings } from '../TienLenSettings';
import { PhomSettings } from '../PhomSettings';
import { SamSettings } from '../SamSettings';
import { CenterArena } from '../table/CenterArena';
import type { TableFrame } from '../../game/table/TableSession';
import { GameTable, TurnClock } from '../table/GameTable';
import { isCard, type TableState } from '../../game/gameTypes';
import { formatCardText } from '../../game/cards';
import { ChatHistory, QuickChat } from './QuickChat';
import { createPortal } from 'react-dom';
import { ResultToggle, RoundResult } from '../RoundResult';
import { SeatMenu, type Menu } from '../table/Reactions';
import { usePlayerEffects } from '../table/TableEffects';
import { emitEffect } from '../../game/components/fx';
import { FestivalDialog } from '../FestivalDialog';
import { TableIcon } from '../icons/TableIcons';

type Command = 'chooseSeat' | 'setReady' | 'kick' | 'addBot' | 'changeGame' | 'startGame' | 'leaveRoom'
  | 'setTienLenRules' | 'setPhomProgressive' | 'setPhomFish' | 'setSamInstantWin';
export type RoomControls = Pick<RealtimeClient, 'status' | 'playerId' | 'clockOffset' | 'sendChat'>
  & Partial<Pick<RealtimeClient, 'sendReaction'>>
  & { [K in Command]: (...args: Parameters<RealtimeClient[K]>) => void };

function RoomAvatar({ player, onPick, onChat }: {
  player: Room['players'][number];
  onPick?: (rect: DOMRect) => void;
  onChat?: () => void;
}) {
  const { ref, className } = usePlayerEffects(player.id);
  const avatar = <img data-chat-avatar={player.id} src={getAvatarUrl(player, player.position ?? 0)}
    className="size-[clamp(2rem,5.5dvh,3.2rem)] rounded-full border-2 border-(--brass) object-cover" alt="" width="48" height="48" draggable={false} />;
  return <div ref={ref} className={className}>
    {onChat ? <button type="button" className="block rounded-full border-0 bg-transparent p-0"
      aria-label="Chat nhanh" title="Chat nhanh" aria-haspopup="dialog" onClick={onChat}>{avatar}</button>
      : onPick ? <button type="button" className="seat-interact" aria-label={'Tương tác với ' + player.name}
      onClick={e => onPick(e.currentTarget.getBoundingClientRect())}>{avatar}</button> : avatar}
  </div>;
}

export function RoomTable({ room: r, realtime, game, startPair, frame, muted }: {
  frame: TableFrame | null; muted: boolean;
  room: Room; realtime: RoomControls; game: TableState | null; startPair?: () => void;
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
  const reviewing = seated.filter(p => p.reviewing && connected(p)).length;
  const ready = seated.filter(p => isHost && p === me
    ? realtime.status === 'connected'
    : (p.id === r.hostId || p.ready) && connected(p)).length;
  const meta = GAME_META[r.gameId];
  const { settings } = GAME_RULES[r.gameId];
  const [panel, setPanel] = useState<'people' | 'chat' | null>(null);
  const [watchedDeal, setWatchedDeal] = useState<number | null>(null);
  // A spectator who saw the deal also sees the reveal. New arrivals land in the waiting room.
  const watchingHand = !frame && !!live;
  useEffect(() => {
    setWatchedDeal(watchingHand ? r.deal : null);
  }, [r.deal, !!frame]);
  const reviewingHand = !frame && game?.phase === 'gameover' && watchedDeal === r.deal;
  const review = useResultReview(game?.phase === 'gameover' && !frame ? game : null, realtime.clockOffset,
    () => setWatchedDeal(null));
  const chatHistory = <ChatHistory chat={r.chat} players={startPair && frame ? frame.game.players : r.players}
    clockOffset={realtime.clockOffset} />;
  const sendChat = (text: string) => realtime.sendChat(text);
  const [menu, setMenu] = useState<Extract<Menu, { type: 'seat' }> | null>(null);
  const target = menu && seated.find(p => p.id === menu.seat.id);
  useEffect(() => {
    if (!menu) return;
    function dismiss(event: Event) {
      if (event.target instanceof Element && !event.target.closest('.seat-react-popover, .seat-interact')) setMenu(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenu(null);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    setMenu(null);
    setSettingsOpen(false);
    setPanel(null);
  }, [r.deal, frame?.round]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(r.code);
      toast('Đã sao chép mã phòng ' + r.code + '.');
    } catch {
      toast('Mã phòng: ' + r.code);
    }
  }

  function spot(position: number) {
    return seatPoint(position - (me?.position ?? 0), r.maxPlayers);
  }

  const crowded = r.maxPlayers > 6;
  const seatClass = `absolute flex flex-col items-center justify-center gap-1 text-center text-sm max-sm:text-xs
    landscape:max-lg:w-[20%] landscape:max-lg:flex-row ${crowded ? 'w-[min(20%,11rem)]' : 'w-[min(25%,11rem)]'}`;
  const statusClass = 'panel-sub z-2 my-1! text-center text-sm! max-sm:text-xs!';

  function member(p: Room['players'][number]) {
    const playing = live?.players.find(player => player.id === p.id);
    const exposed = playing?.hand.filter(isCard).map(formatCardText);
    const discards = playing?.discards?.map(formatCardText);
    const eaten = playing?.eaten?.map(formatCardText);
    const melds = playing?.melds?.map(meld => meld.map(formatCardText).join(' '));
    const active = playing && live && !live.fourPairsWindow && playing.seat === live.currentTurn && !['cao', 'binh'].includes(live.gameId);
    const isReady = p.ready && connected(p);
    const atTable = p.position !== null;
    return <div className={`room-member ${atTable ? seatClass : 'flex items-center gap-2 rounded-lg bg-black/20 p-3'}`}
      data-seat-position={p.position} data-mine={me === p} data-active={!!active} key={p.id}
      style={p.position !== null ? spot(p.position) : undefined}>
      <div className="room-avatar relative grid shrink-0 justify-items-center gap-0.5">
        {atTable && p.id !== r.hostId && !playing && <span data-ready={isReady} title={isReady ? 'Sẵn sàng' : 'Chưa sẵn sàng'}
          className="seat-ready rounded-full bg-[#772f20] px-1.5 text-xs font-semibold text-[#ffe3ae] data-[ready=true]:bg-[#135139] data-[ready=true]:text-[#b4f7cc]
            max-lg:absolute max-lg:top-0 max-lg:left-0 max-lg:z-1 max-lg:size-2.5 max-lg:border max-lg:border-white max-lg:p-0 max-lg:data-[ready=true]:bg-emerald-400">
          <span className="max-lg:sr-only">{isReady ? (p.autoReady && !p.isBot ? 'Tự sẵn sàng' : 'Sẵn sàng') : 'Chưa sẵn sàng'}</span>
        </span>}
        <RoomAvatar player={p} onChat={p === me && atTable ? () => setPanel('chat') : undefined}
          onPick={!live && atTable && p !== me
          ? rect => setMenu({ type: 'seat', seat: p, rect }) : undefined} />
      </div>
      {atTable ? <div className="seat-caption @container min-w-0 w-full rounded-xl border border-[#e9ab6177] bg-[#420d12f5] px-[3%] py-0.5
        leading-tight wrap-anywhere [&_strong]:block [&_strong]:text-[clamp(9px,12cqi,14px)] [&_small]:block [&_small]:text-[clamp(9px,10cqi,11px)] [&_small]:text-(--ink-secondary)" title={p.name}>
        <strong>{p.id === r.hostId && <span aria-label="Chủ bàn">♛ </span>}{p.name}</strong>
        {playing ? <small>{active ? 'Đến lượt' : live?.tienLenRules?.payout === 'cards' ? 'Đang chơi' : playing.hand.length + ' lá'} · {formatScore(p.chips)}</small> : <small>{p.isBot ? 'Bot' : <span className="player-presence" data-online={connected(p)}>
          <span className={crowded ? 'max-lg:sr-only' : 'landscape:max-lg:sr-only'}>{connected(p) ? (me === p ? 'Bạn' : 'Online') : 'AFK'}</span>
        </span>} · {formatScore(p.chips)} lộc</small>}
        {playing && <span className="public-cards">{[playing.statusText, exposed?.join(' '),
          discards?.length && 'Rác ' + discards.join(' '), eaten?.length && 'Ăn ' + eaten.join(' '), melds?.join(' / ')].filter(Boolean).join(' · ')}</span>}
      </div> : <div className="member-details">
        <strong>{p.name}{me === p && p.name !== 'Bạn' && ' (bạn)'}</strong>
        <div>{p.id === r.hostId && 'Chủ bàn · '}{p.isBot ? 'Bot' :
          <span className="player-presence" data-online={connected(p)}>{connected(p) ? 'Online' : 'AFK'}</span>}
        </div>
      </div>}
      {canManage && me !== p && <button type="button" className={`seat-kick ${atTable ? 'absolute top-0 right-0 grid size-6 place-items-center rounded-full bg-[#621218] p-0 text-lg leading-none lg:size-7 landscape:max-lg:size-5' : 'rounded-lg bg-red-900/50 p-2 text-sm'}`} aria-label={`Đuổi ${p.name}`}
        title={p.isBot ? 'Cho nghỉ' : 'Đuổi ' + p.name}
        onClick={() => realtime.kick(p.id)}>{atTable ? '×' : 'Đuổi'}</button>}
    </div>;
  }

  function start() {
    // An older room server may still require the seated host's ready flag.
    if (isHost && me?.position != null && (!me.ready || !me.connected)) realtime.setReady(true, false);
    realtime.startGame();
  }

  const hud = <>
    <div className="hud-left room-info">
      <button type="button" className="icon-btn" id="btn-leave-room" aria-label="Rời bàn" title="Rời bàn" onClick={() => realtime.leaveRoom()}><TableIcon name="leave" /></button>
      <span className="hud-title">{meta.name}</span>
      {live && <span className="hud-meta">{r.code} · {formatChips(r.betAmount)} lộc</span>}
    </div>
    {live?.turnEndsAt && <TurnClock gameId={live.gameId} phase={live.phase} fourPairsWindow={live.fourPairsWindow} deadline={live.turnEndsAt - realtime.clockOffset} mine={false} />}
    <div className="hud-right">
      {game?.phase === 'gameover' && <button className="icon-btn waiting-results" type="button"
        aria-label="Kết quả" title="Kết quả" aria-pressed={reviewingHand} onClick={() => {
          if (reviewingHand) review.toggle();
          else {
            review.open();
            setWatchedDeal(r.deal);
          }
        }}><TableIcon name="results" /></button>}
      {chatHistory}
      {!!watching.length && <button type="button" className="btn-ghost btn-sm" aria-label="Người đứng xem" title="Người đứng xem"
        onClick={() => setPanel('people')}><TableIcon name="watchers" /> {watching.length}</button>}
      {hasSeat && <button type="button" className="icon-btn" id="btn-room-settings" aria-label="Cài đặt bàn"
        title="Cài đặt bàn" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 2h4l.6 2.5 2.2 1.3 2.5-.7 2 3.5-1.9 1.8v3.2l1.9 1.8-2 3.5-2.5-.7-2.2 1.3L14 22h-4l-.6-2.5-2.2-1.3-2.5.7-2-3.5 1.9-1.8v-3.2L2.7 8.6l2-3.5 2.5.7 2.2-1.3z" />
          <circle cx="12" cy="12" r="3.4" />
        </svg>
      </button>}
    </div>
  </>;

  return <GameTable gameId={r.gameId} frame={frame} muted={muted} watching={!!live}
    hud={hud}
    chat={chatHistory} sendChat={sendChat}
    actions={reviewingHand ? <>
      <ResultToggle game={game} details={review.details} onToggle={review.toggle} />
      <button type="button" className="btn-ghost btn-sm" id="btn-replay-result" onClick={review.replay}>Diễn lại</button>
      <button type="button" className="btn-gold btn-sm" id="btn-return-room" onClick={() => setWatchedDeal(null)}>
        Về bàn{review.seconds > 0 && ` · ${review.seconds}s`}
      </button>
    </> : <>
      {!hasSeat && me && <div className="room-avatar relative grid shrink-0 justify-items-center gap-0.5"><RoomAvatar player={me} onChat={() => setPanel('chat')} /></div>}
      {hasSeat && !isHost && <>
        <button type="button" className={me.ready && connected(me) ? 'btn-ghost' : 'btn-emerald'} id="btn-ready"
          onClick={() => realtime.setReady(!(me.ready && connected(me)), me.autoReady && !connected(me))}>
          {me.ready && connected(me) ? 'Hủy sẵn sàng' : 'Sẵn sàng'}
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1 text-sm max-sm:text-xs"><input id="auto-ready" type="checkbox" checked={me.autoReady}
          onChange={event => realtime.setReady(true, event.currentTarget.checked)} /> Tự sẵn sàng</label>
      </>}
      {hasSeat && <button type="button" className="btn-ghost btn-sm" id="btn-stand-up" onClick={() => realtime.chooseSeat(null)}>Đứng lên</button>}
      {canManage ? (hasSeat || !startPair) && (
        <button type="button" className="btn-gold" id="btn-start-online" onClick={start}
          disabled={reviewing > 0 || ready < 2 || (r.gameId === 'xidach' && !hasSeat)}>
          {reviewing ? `Còn ${reviewing} người xem kết quả` : r.gameId === 'xidach' && !hasSeat ? 'Chọn ghế để làm cái' : 'Bắt đầu · ' + ready}
        </button>
      ) : !live && (
        <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: 0 }}>Chờ chủ bàn…</p>
      )}
    </>}>
    {reviewingHand ? <RoundResult game={game} viewerId={me?.id} bottomSeat={game.players.find(p => p.id === me?.id)?.seat}
      details={review.details} key={review.presentation.replayAt ?? 'first'} {...review.presentation} /> : <>
    <div className="seat-grid room-felt relative z-3 w-full flex-1 @container text-[#fff0c6]" data-seats={r.maxPlayers}>
      <div className="room-felt-mark absolute top-1/2 left-1/2 grid w-[38%] min-w-0 -translate-1/2 justify-items-center gap-1.5 text-center text-(--ink-secondary)">
        {live ? <div id="watch-table" className="w-full min-w-0 max-md:[zoom:.68] max-md:[&_.center-banner]:p-1! max-md:[&_.center-banner]:text-base! [&_.center-cards]:max-w-full"><CenterArena game={live} /></div> : <>
          {startPair ? <button type="button" className="btn-ghost btn-sm max-w-full px-[4%]! text-[clamp(10px,3.5cqi,13px)]! whitespace-normal!" id="start-pair" onClick={startPair}>2 người cùng máy</button>
            : <button type="button" className="btn-ghost btn-sm max-w-full px-[4%]! max-sm:gap-0.5! max-sm:[&_svg]:size-3" id="btn-copy-room" title="Chép mã mời bạn" onClick={copyCode}>
              <span className="room-code font-mono text-base font-semibold tracking-wider text-(--brass-bright) max-sm:text-[clamp(9px,3.5cqi,12px)]">{r.code}</span><TableIcon name="copy" />
            </button>}
          <small className="text-xs max-sm:text-[.67rem]">{formatChips(r.betAmount)} lộc · {seated.length}/{r.maxPlayers} ghế</small>
        </>}
      </div>
      {Array.from({ length: r.maxPlayers }, (_, i) => {
        const p = seated.find(p => p.position === i);
        return p ? member(p) :
          <button type="button" className={`seat-open group border-0 bg-transparent p-0 font-semibold ${seatClass}`} key={i} data-position={i} style={spot(i)}
            onClick={() => inviteBot ? realtime.addBot(i) : realtime.chooseSeat(i)}>
            <span aria-hidden="true" className="grid size-[clamp(2rem,6dvh,3.875rem)] shrink-0 place-items-center rounded-full border-2 border-dashed border-[#ffde9b] bg-[#48120fe6] text-2xl shadow-lg group-hover:border-solid group-hover:bg-[#8d3024]">＋</span>
            <span>{inviteBot ? 'Gọi bot' : 'Ngồi'} ghế {i + 1}</span>
          </button>;
      })}
    </div>
    {realtime.status !== 'connected' ? <p className={statusClass} role="status">Đang kết nối lại…</p>
      : !hasSeat && <p className={statusClass} role="status">{seated.length === r.maxPlayers ? 'Bàn đã đủ ghế.' : 'Bạn đang đứng xem'}</p>}
    </>}
    {hasSeat && settingsOpen && <FestivalDialog title="Cài đặt bàn" onClose={() => setSettingsOpen(false)}>
      <div className="room-settings flex flex-wrap items-end gap-3 max-sm:[&_.form-select]:px-2! max-sm:[&_.form-select]:text-sm!" id="room-settings">
        <label className="min-w-0 flex-auto max-sm:basis-full">Trò chơi<select id="room-change-game" disabled={!canManage} aria-label="Thể loại bài" value={r.gameId}
          onChange={event => {
            const id = event.currentTarget.value;
            if (isGameId(id)) realtime.changeGame(id, r.betAmount);
          }} className="form-select">
          {GAME_LIST.map(g => <option key={g.id} value={g.id} disabled={seated.length > g.maxPlayers}>{g.name} · {g.minPlayers}–{g.maxPlayers} người</option>)}
        </select></label>
        <label className="min-w-0 flex-auto max-sm:basis-full">Lộc mỗi ván<select id="room-bet" disabled={!canManage} className="form-select" value={r.betAmount}
          onChange={event => realtime.changeGame(r.gameId, Number(event.currentTarget.value))}>
          {Array.from(new Set([50, 100, 250, 500, r.betAmount])).map(n => <option key={n} value={n}>{n}</option>)}
        </select></label>
        {settings.includes('tienLenRules') && <div className="room-rules w-full min-w-0">
          <TienLenSettings key={r.hostId} rules={r.tienLenRules} onClose={() => setSettingsOpen(false)}
            onSave={canManage ? value => realtime.setTienLenRules(value) : undefined} />
        </div>}
        {settings.includes('samInstantWin') && <SamSettings enabled={r.samInstantWin}
          onChange={canManage ? value => realtime.setSamInstantWin(value) : undefined} />}
        {settings.includes('phomProgressive') && <PhomSettings fish={settings.includes('phomFish') ? r.phomFish : undefined} progressive={r.phomProgressive}
          onFish={canManage && settings.includes('phomFish') ? value => realtime.setPhomFish(value) : undefined}
          onProgressive={canManage ? value => realtime.setPhomProgressive(value) : undefined} />}
        {!settings.includes('tienLenRules') && <button type="button" className="btn-gold btn-sm" onClick={() => setSettingsOpen(false)}>Xong</button>}
      </div>
    </FestivalDialog>}
    {panel === 'people' && <FestivalDialog title="Người đứng xem" onClose={() => setPanel(null)}>
      <div className="room-watchers">{watching.map(member)}</div>
    </FestivalDialog>}
    {!frame && !live && menu && target && createPortal(<SeatMenu menu={menu} onClose={() => setMenu(null)}
      onPick={id => {
        setMenu(null);
        if (realtime.sendReaction) realtime.sendReaction(id, target.id);
        else if (me) emitEffect({ kind: 'reaction', reactionId: id, fromId: me.id, targetId: target.id });
      }} />, document.body)}
    {panel === 'chat' && <QuickChat send={sendChat} onClose={() => setPanel(null)} />}
  </GameTable>;
}
