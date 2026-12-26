import { GAME_RULES, phaseRule, publicSeatStatus } from '../../game/rules';
import { isCard, type Seat, type TableState } from '../../game/gameTypes';
import { getOpponentDisplayCards, seatPoint } from '../../game/table/seats';
import { formatScore, getAvatarUrl, getSeatStamp } from '../../game/components/utils';
import { tableScore } from '../../game/gameTypes';
import { CardBack, CardFace } from '../cards/PlayingCard';
import { usePlayerEffects } from './TableEffects';
import { CoinIcon } from '../icons/TableIcons';

export function PhomCards({ seat, mine = false }: { seat: Seat; mine?: boolean }) {
  const { discards = [], eaten = [], melds = [] } = seat;
  if (!discards.length && !eaten.length && !melds.length) return null;
  const group = mine ? 'phom-tray-group' : '';
  return (
    <div id={mine ? 'player-phom-tray' : undefined} className={mine ? 'player-phom-tray' : 'seat-phom-extra'}>
      {!!melds.length && <div className={mine ? group : 'seat-melds'}>
        {mine && <span className="phom-tray-lbl">Phỏm:</span>}
        {melds.map((meld, i) => <div className="meld-group" key={i}>
          {meld.map(card => <CardFace key={card.id} card={card} extraClass="is-meld-card" size="sm" />)}
        </div>)}
      </div>}
      {(!mine || !melds.length) && !!eaten.length && <div className={mine ? group : 'seat-eaten'} title="Bài đã ăn">
        {mine && <span className="phom-tray-lbl">Đã ăn:</span>}
        <div className={mine ? 'phom-tray-cards' : 'contents'}>
          {eaten.map(card => <CardFace key={card.id} size="sm" card={card} extraClass="is-eaten-card" />)}
        </div>
      </div>}
      {!!discards.length && <div className={mine ? group : 'seat-discards'} title="Bài đã đánh">
        {mine && <span className="phom-tray-lbl">Đã đánh:</span>}
        <div className={mine ? 'phom-tray-cards' : 'contents'}>
          {discards.map(card => <CardFace key={card.id} size="sm" card={card} />)}
        </div>
      </div>}
    </div>
  );
}

interface SeatProps {
  game: TableState;
  player: Seat;
  anchor: string;
  offset: number;
  connected?: boolean;
  onPick: (player: Seat, element: HTMLElement) => void;
}

function OpponentHand({ player, game }: Pick<SeatProps, 'player' | 'game'>) {
  const cards = player.finishCards ?? getOpponentDisplayCards(player, game, game.phase === 'gameover');
  if (GAME_RULES[game.gameId].table.results === 'rows' && cards.length === GAME_RULES[game.gameId].cards && cards.every(isCard)) {
    return <div className="seat-binh-grid">
      {[cards.slice(0, 3), cards.slice(3, 8), cards.slice(8)].map((row, i) => (
        <div className="seat-binh-row" key={i}>
          <span className="seat-binh-lbl">{3 - i}</span>
          <div className="seat-binh-cards">
            {row.map(card => <CardFace key={card.id} card={card} size="sm" />)}
          </div>
        </div>
      ))}
    </div>;
  }
  return <>{cards.map((card, i) => isCard(card)
    ? <CardFace key={card.id} card={card} size="sm" />
    : <CardBack key={i} size="sm" />)}</>;
}

export function PlayerSeat({ player, anchor, offset, game, connected, onPick }: SeatProps) {
  const effects = usePlayerEffects(player.id);
  const { table } = GAME_RULES[game.gameId];
  const showAll = game.phase === 'gameover';
  const hideCount = game.gameId === 'tienlen' && game.tienLenRules?.payout === 'cards';
  const open = showAll || table.opponents !== 'count' || (!!player.finishCards && player.seat !== game.lastPlayerIndex) ||
    !!player.declaredPigs || (!hideCount && game.phase === 'catching' && game.pigTargets?.includes(player.id));
  const isTurn = !showAll && !game.fourPairsWindow && phaseRule(game)?.mode !== 'simultaneous' && game.players[game.currentTurn]?.id === player.id;
  const count = player.handCount ?? player.hand.length;
  const status = publicSeatStatus(game, player) || (isTurn ? 'Đang suy nghĩ…' : '');
  const stamp = getSeatStamp(player, status);
  const ready = (game.gameId === 'binh' && player.submitted) || (game.gameId === 'cao' && player.done);
  const poker = table.seats === 'ring';
  const tablePosition = poker ? seatPoint(offset, game.players.length) : undefined;
  return (
    <div ref={effects.ref} style={tablePosition}
      className={`seat-box is-reactable ${poker ? 'w-[min(19%,11rem)]! min-w-0! rounded-xl! p-1! md:p-1.5!' : ''} ${effects.className} ${isTurn ? 'is-turn' : ''} ${player.folded ? 'is-folded' : ''}`}
      role="button" tabIndex={0} aria-label={`Tương tác với ${player.name}`} title="Chạm để ném vật phẩm hoặc gửi lì xì"
      data-seat-id={player.id} data-anchor={poker ? `ring-${offset}` : anchor} onClick={e => onPick(player, e.currentTarget)}
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onPick(player, e.currentTarget);
      }}>
      <div className={poker ? 'seat-main justify-center gap-1! max-md:flex-col!' : 'seat-main'}>
        <div className={poker ? 'seat-avatar-wrap size-[clamp(1.75rem,5dvh,2.75rem)]! landscape:max-lg:hidden!' : 'seat-avatar-wrap'}>
          <div className="seat-turn-ring" aria-hidden="true" />
          <img className="seat-avatar" data-chat-avatar={player.id} src={getAvatarUrl(player, player.seat)} alt="" draggable={false} />
          {ready && <span className="absolute -top-1 -left-1 z-10 grid size-4 place-items-center rounded-full border border-amber-200 bg-emerald-900 text-[11px] leading-none font-bold text-amber-100"
            title="Đã xong">✓</span>}
          {player.isDealer && <span className="seat-dealer-badge">CÁI</span>}
          <span className="seat-react-hint" aria-hidden="true">🧧</span>
          {!open && !hideCount && !poker && count > 0 && <span className="seat-count-badge"><span className="seat-count-num tabular-nums">{count}</span></span>}
        </div>
        <div className={`seat-info max-w-full wrap-anywhere [&>*]:max-w-full [&_*]:leading-tight!
          ${poker ? 'gap-0! max-md:items-center! [&_*]:text-[clamp(9px,1.25vw,13px)]!' : ''}`}>
          <div className="flex min-w-0 items-center gap-1">
            <span className="seat-name max-md:text-center max-md:text-[clamp(9px,2.6vw,11px)]!">{game.gameId === 'poker' && player.seat === game.dealerIndex && 'Ⓓ '}{player.name}</span>
            {connected !== undefined && <span className="player-presence" data-online={connected} title={connected ? 'Online' : 'AFK'}>
              {!connected && 'AFK'}
            </span>}
          </div>
          <span className="seat-chips tabular-nums"><CoinIcon /><span className="seat-chips-val">{formatScore(tableScore(player, game))}</span></span>
          {status && <span className="seat-status">{status}</span>}
        </div>
      </div>
      {open && <div className={`seat-cards-row is-open w-full min-w-0 [&>.card]:min-w-0 [&>.card]:max-w-[45%] [&>.card]:shrink! [&>.card]:aspect-[5/7] [&>.card]:h-auto! [&>.card+.card]:-ml-[min(18%,14px)]! ${game.gameId === 'binh' ? 'is-binh-showdown' : ''}`}>
        <OpponentHand game={game} player={player} />
      </div>}
      {table.center === 'stock' && <PhomCards seat={player} />}
      {stamp && <span className="seat-stamp" data-tone={stamp.tone}>{stamp.text}</span>}
    </div>
  );
}
