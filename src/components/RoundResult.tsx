import { GAME_RULES } from '../game/rules';
import { useRoundView } from './table/useRoundView';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { khapUnits } from '../game/engines/tienlenRules';
import { GAME_META } from '../game/engines/meta';
import { BINH_ROWS } from '../game/engines/binh';
import { formatScore, getAvatarUrl } from '../game/components/utils';
import { formatCardText, RANK_LABEL, SUIT_SYMBOL } from '../game/cards';
import { needsComparison, roundAwards } from '../game/showdown';
import { isCard, type Seat, type TableCard, type TableState } from '../game/gameTypes';
import { resultCards, seatPoint } from '../game/table/seats';
import { CardBack, CardFace } from './cards/PlayingCard';
import { CoinIcon } from './icons/TableIcons';
import { useMotion } from './MotionSettings';
import { usePlayerEffects } from './table/TableEffects';
import { Showdown } from './Showdown';
import '../styles/round.css';

export function ResultToggle({ game, details, onToggle }: { game: TableState; details: boolean; onToggle: () => void }) {
  return <button type="button" className="btn-ghost btn-sm" id="btn-show-summary" onClick={onToggle}
    aria-controls={details ? 'round-breakdown' : 'round-result'}>
    {details ? 'Xem bài' : needsComparison(game) ? 'So bài' : 'Chi tiết'}
  </button>;
}

function BinhCards({ cards }: { cards: TableCard[] }) {
  return <div className="binh-result">
    {BINH_ROWS.map(({ label, start, end }) =>
      <div key={label} role="group" aria-label={label}>
        {cards.slice(start, end).map((card, j) => isCard(card)
          ? <span key={card.id} data-card-id={card.id} data-red={card.s === 'H' || card.s === 'D'} aria-label={formatCardText(card)}>
              {RANK_LABEL[card.r]}<small>{SUIT_SYMBOL[card.s]}</small>
            </span>
          : <span key={j} aria-label="Bài úp">?</span>)}
      </div>)}
  </div>;
}

function Crown() {
  return <svg viewBox="0 0 40 30" className="block w-[clamp(1rem,14cqi,1.75rem)] drop-shadow-md" role="img"
    aria-label="Thắng ván" data-crown="">
    <path fill="#e39616" stroke="#ffed9a" strokeWidth="1.6" strokeLinejoin="round" d="M7 22 3 7l10 6 7-10 7 10 10-6-4 15Z" />
    <path fill="#ffe27a" d="m7 22 6-9 7 9 7-9 6 9zM20 3l-3 11 3 5 3-5z" />
    <path fill="#c4292f" stroke="#fff3ae" d="m20 10 3 4-3 4-3-4z" />
    <g fill="#ffed97"><circle cx="3" cy="6" r="2.5"/><circle cx="20" cy="3" r="2.5"/><circle cx="37" cy="6" r="2.5"/>
      <rect x="6" y="24" width="28" height="4" rx="2"/></g>
  </svg>;
}

function Cards({ cards }: { cards: TableCard[] }) {
  if (!cards.length) return null;
  const gaps = cards.length - 1;
  const sizing = {
    '--face': `min(5rem, 70cqh, 100cqi / ${1 + gaps * (gaps < 4 ? .7 : .42)})`,
    '--step': `min(1.05 * var(--face), (100cqi - var(--face)) / ${Math.max(1, gaps)})`,
  } as CSSProperties;
  return <div className="grid h-full w-full place-items-center [container-type:size]">
    <div style={sizing} className="isolate grid auto-cols-(--step) grid-flow-col pr-[calc(var(--face)-var(--step))]
      [&>.card]:h-[calc(1.4*var(--face))]! [&>.card]:w-(--face)! [&_.card-inner]:rounded-[min(.4rem,10%)]! [&_.card-corner-br]:right-[6%]! [&_.card-corner-br]:bottom-[4%]!
      [&_.card-rank]:text-[clamp(.55rem,calc(.25*var(--face)),1.1rem)]! [&_.card-suit]:text-[clamp(.5rem,calc(.2*var(--face)),.95rem)]!
      [&_.card-corner-tl]:top-[4%]! [&_.card-corner-tl]:left-[6%]! [&_.pip]:text-[calc(.2*var(--face))]!">
      {cards.map((card, i) => isCard(card) ? <CardFace key={card.id} card={card} size="md" /> : <CardBack key={i} size="md" />)}
    </div>
  </div>;
}

type Award = ReturnType<typeof roundAwards>[number];

function ResultSeat({ game, seat, award, bottomSeat, onChat, revealing }: {
  game: TableState; seat: Seat; award: Award; bottomSeat: number; revealing: boolean; onChat?: () => void;
}) {
  const { row } = award;
  const winner = !revealing && award.winner;
  const { table } = GAME_RULES[game.gameId];
  const { ref, className } = usePlayerEffects(seat.id);
  const count = game.players.length;
  const size = count > 6 ? 'h-[21%] w-[20%]'
    : count === 2 ? 'h-[39%] w-[86%]'
    : table.seats === 'ring' ? 'h-[30%] w-[29%]'
    : count === 3 ? 'h-[39%] w-[44%]'
    : table.results === 'rows' ? (seat.seat - bottomSeat) % 2 === 0
      ? 'h-[31%] w-[44%] landscape:h-[47%] landscape:w-[52%]'
      : 'h-[31%] w-[44%] landscape:h-[90%] landscape:w-[22%]'
    : count === 4 ? 'h-[30%] w-[31%] portrait:w-[44%]' : 'h-[29%] w-[29%]';
  // Local games keep private cards in memory even after a fold.
  const cards = resultCards(game, seat, !!onChat);
  const khap = seat.khap ?? [];
  const avatar = <img src={getAvatarUrl(seat, seat.seat)} data-chat-avatar={seat.id} alt=""
    className="block size-[min(22cqi,4.5dvh,2.8rem)] rounded-full border border-amber-200 object-cover" />;
  let label = row.handLabel;
  if (game.gameId === 'tienlen') {
    const basic = label.includes(' · Hạng ') ? 'Hạng ' + row.rank : label.replace(/ · \d+ khạp/, '');
    label = seat.declaredPigs ? 'Tự khai heo' : seat.pigCall || basic;
    if (khap.length) label += ' · ' + khapUnits(khap) + ' khạp';
  }
  const [hand, bestFive] = game.gameId === 'poker' ? label.split(' · ') : [label];
  return <div className={`absolute z-10 flex max-w-[40rem] flex-col items-center justify-center gap-1 text-center [container-type:size] ${size}`}
    data-result-seat={seat.id} data-winner={winner} style={seatPoint(seat.seat - bottomSeat, count)}>
    <div ref={ref} className={`result-badge relative grid max-w-full shrink-0 items-center rounded-xl border bg-[#300608ed] py-1 shadow-lg
      ${(winner && game.gameId === 'cate') || table.results === 'rows' ? 'mt-[min(8cqh,1rem)]' : ''}
      leading-tight ${winner ? 'border-amber-300 ring-2 ring-amber-300/25' : 'border-orange-100/25'} ${className}`}>
      {winner && <span className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-[80%]"><Crown /></span>}
      {onChat ? <button type="button" onClick={onChat} className="result-avatar rounded-full border-0 bg-transparent p-0"
        aria-label="Chat nhanh">{avatar}</button> : <span className="result-avatar">{avatar}</span>}
      <strong className="result-name truncate" title={row.name}>{row.name}</strong>
      <small className="result-hand line-clamp-2 text-balance text-(--ink-secondary)" title={row.handLabel}>
        {hand}{bestFive && <span className="@max-[6rem]:hidden @max-[15rem]:block">
          <span className="@max-[15rem]:hidden"> · </span>{bestFive}
        </span>}
      </small>
      <strong style={{ visibility: revealing ? 'hidden' : undefined }} data-payout={row.delta} className={`whitespace-nowrap tabular-nums ${row.delta > 0 ? 'text-emerald-300' : row.delta < 0 ? 'text-red-300' : 'text-amber-100'}`}>
        {formatScore(row.delta)}
      </strong>
    </div>
    {!!khap.length && <div className="flex min-h-0 w-full max-h-32 flex-1 flex-col gap-1 landscape:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 gap-1" aria-label="Khạp lúc chia">
        {khap.map(group => <div key={group[0].r} data-khap={group[0].r} className="min-w-0 flex-1"><Cards cards={group} /></div>)}
      </div>
      {(seat.declaredPigs || seat.pigCall) && <div aria-label="Bài còn lại" className="min-h-0 min-w-0 flex-1"><Cards cards={cards} /></div>}
    </div>}
    {table.results === 'rows'
      ? <div className="min-h-0 w-full flex-1 [container-type:size]"><BinhCards cards={cards} /></div>
      : !!cards.length && !khap.length &&
        <div className="min-h-0 min-w-0 w-full max-h-28 flex-1"><Cards cards={cards} /></div>}
  </div>;
}

// Coins move between the actual score badges and a shared pot. A fresh round mounts a new board.
function animatePayout(board: HTMLElement) {
  const bounds = board.getBoundingClientRect();
  const animations: Animation[] = [];
  const pile = board.querySelectorAll<HTMLElement>('[data-coin]');
  const payouts = board.querySelectorAll<HTMLElement>('[data-payout]');
  payouts.forEach((badge, index) => {
    const rect = badge.getBoundingClientRect();
    const x = rect.x + rect.width / 2 - bounds.x - bounds.width / 2;
    const y = rect.y + rect.height / 2 - bounds.y - bounds.height / 2;
    const collecting = Number(badge.dataset.payout) < 0;
    pile.forEach(coin => {
      if (Number(coin.dataset.coin) !== index) return;
      const i = Number(coin.dataset.order);
      const dx = Math.sin(i * 2.4 + index) * (6 + i);
      const dy = Math.cos(i * 2.4 + index) * 9;
      const move = (tx: number, ty: number, scale: number) => `translate(${tx}px,${ty}px) scale(${scale})`;
      const atSeat = { transform: move(x, y, .5), opacity: 0 };
      const inPot = { transform: move(dx, dy, 1), opacity: 1 };
      const arc = { transform: move(x * .5 + dx, y * .5 - 28 + dy, 1.2), opacity: 1 };
      animations.push(coin.animate(collecting
        ? [atSeat, arc, inPot, { ...inPot, opacity: 0 }]
        : [inPot, arc, atSeat], {
        delay: (collecting ? 120 : 870) + i * 23, duration: collecting ? 800 : 590, easing: 'ease-in-out',
      }));
    });
  });
  board.querySelectorAll('[data-crown]').forEach(crown => animations.push(crown.animate(
    [{ transform: 'translateY(-50%) scale(.5)', opacity: 0 }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
    { duration: 490, easing: 'ease-out' })));
  return () => animations.forEach(animation => animation.cancel());
}

function FishReveal({ game, close }: { game: TableState; close(): void }) {
  const marker = game.fishCard!;
  const rows = game.players.map(seat => ({
    seat, fish: seat.hand.filter(isCard).filter(card => card.r === marker.r),
  }));
  const most = Math.max(...rows.map(row => row.fish.length));
  return <button type="button" id="fish-reveal" data-round-stage="showdown" onClick={close}
    className="absolute inset-[4%] z-10 flex flex-col items-center justify-center gap-2 border-0 bg-transparent text-amber-100">
    <div className="flex h-[30%] w-full items-center justify-center gap-3">
      <div className="h-full w-20"><Cards cards={[marker]} /></div>
      <div className="grid gap-1 text-left">
        <strong className="text-lg">Cá {formatCardText(marker)}</strong>
        <span>{most < 2 ? 'Không ai giữ đủ 2 cá' : rows.every(row => row.fish.length === most)
          ? 'Hòa cá · Không chuyển điểm' : `${most} cá · ${most - 1} cược mỗi nhà thua`}</span>
      </div>
    </div>
    <div className="grid min-h-0 w-full max-w-3xl flex-1 auto-cols-fr grid-flow-col gap-2 portrait:grid-flow-row portrait:grid-cols-2 portrait:auto-rows-fr">
      {rows.map(({ seat, fish }) => <div key={seat.id} data-fish-seat={seat.id}
        className={`flex min-h-0 min-w-0 flex-col items-center justify-center rounded-xl border p-2 ${most >= 2 && fish.length === most ? 'border-amber-300 bg-amber-400/15' : 'border-white/20 bg-black/20'}`}>
        <strong className="max-w-full truncate">{seat.name} · {fish.length} cá</strong>
        {!!fish.length && <div className="mt-1 min-h-0 w-full max-h-28 flex-1"><Cards cards={fish} /></div>}
      </div>)}
    </div>
    <small>Chạm để xem kết quả</small>
  </button>;
}

export function RoundResult({ game, viewerId, bottomSeat = 0, details, onChat, animate = true, clockOffset = 0, replayAt }: {
  game: TableState; viewerId?: string; bottomSeat?: number; details: boolean; onChat?: () => void; animate?: boolean; clockOffset?: number; replayAt?: number;
}) {
  const { reduced } = useMotion();
  const board = useRef<HTMLDivElement>(null);
  const awards = roundAwards(game);
  const fish = game.gameId === 'phom' && game.fishCard;
  const [skipped, setSkipped] = useState(false);
  const presentation = replayAt == null ? game : { ...game, settledAt: replayAt };
  const view = useRoundView(animate ? presentation : null, clockOffset);
  const preview = animate && !details && !skipped ? view.preview : undefined;
  const paying = animate && !details && (view.stage === 'settlement' || (skipped && view.stage === 'showdown'));
  useLayoutEffect(() => {
    if (details) setSkipped(true);
  }, [details]);
  useLayoutEffect(() => {
    if (!reduced && paying && board.current) return animatePayout(board.current);
  }, [reduced, paying]);
  if (preview === 'fish' && fish) return <FishReveal game={game} close={() => setSkipped(true)} />;
  if (preview === 'lastPlay' && game.lastCombo && game.lastPlayerIndex != null) {
    const finisher = game.players[game.lastPlayerIndex];
    const chop = game.closingChop;
    return <button type="button" id="finish-play" data-round-stage="showdown" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 border-0 bg-transparent text-amber-100"
      onClick={() => setSkipped(true)}>
      <strong className="text-lg">{chop
        ? `${game.players[chop.by].name} chặt bài cuối của ${game.players[chop.over].name}`
        : `${finisher.name} · ${finisher.finishedRank === 1 ? 'Về nhất' : 'Về hạng ' + finisher.finishedRank}`}</strong>
      <span className="block h-[42%] w-[86%]"><Cards cards={game.lastCombo.cards} /></span>
      <strong>{game.lastCombo.label}</strong><small>Chạm để xem kết quả</small>
    </button>;
  }
  const middle = fish ? [fish] : game.board;
  const lastLead = game.cateTricks?.[5]?.[0];
  // With three or six seats the diagonal neighbours extend farther into the board.
  const boardWidth = [3, 6].includes(game.players.length) ? 'w-[30%]' : 'w-[38%]';
  return <>
    <div id={preview === 'hands' ? 'hand-reveal' : 'round-result'} data-round-stage={preview ? 'showdown' : paying ? 'settlement' : 'gameover'}
      role="region" aria-label={`${preview ? 'So bài' : 'Kết quả ván'} ${GAME_META[game.gameId].name}`} hidden={details}
      ref={board} className="absolute inset-[3%] z-10">
      {awards.map(award => {
        const seat = game.players.find(p => p.id === award.row.playerId)!;
        return <ResultSeat key={seat.id} seat={seat} game={game} award={award} revealing={preview === 'hands'} bottomSeat={bottomSeat}
          onChat={seat.id === viewerId ? onChat : undefined} />;
      })}
      <div role="status" className={`absolute z-10 top-1/2 left-1/2 h-[19%] ${boardWidth} -translate-1/2 text-center text-xs text-amber-100 sm:text-base`}>
        {middle?.length ? <Cards cards={middle} /> : lastLead && isCard(lastLead.card) ?
          <span className="grid h-full content-center leading-tight">Lá cuối<strong>Mở {formatCardText(lastLead.card)}</strong></span>
          : <span className={game.players.length === 2 ? 'grid h-full place-items-center overflow-hidden leading-tight' : 'sr-only'}>{game.log}</span>}
      </div>
      {!reduced && paying && awards.map(({ row, coins }, index) => Array.from({ length: coins }, (_, i) =>
        <span key={row.playerId + '-' + i} data-coin={index} data-order={i} aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-1 -mt-3 -ml-3 opacity-0 drop-shadow-md [&>svg]:size-6"><CoinIcon /></span>))}
    </div>
    {details && <Showdown game={game} viewerId={viewerId} />}
  </>;
}
