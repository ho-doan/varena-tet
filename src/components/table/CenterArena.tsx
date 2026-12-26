import { GAME_RULES } from '../../game/rules';
import { Fragment, type CSSProperties } from 'react';
import { isCard, type PlayerAction, type TableState, type Viewer } from '../../game/gameTypes';
import { formatChips } from '../../game/components/utils';
import { RANK_LABEL, formatCardText, type Card } from '../../game/cards';
import { cateHigh } from '../../game/engines/cate';
import { SAM_UNITS } from '../../game/engines/sam';
import { selectPhomActions, tablePrompt } from '../../game/table/selectors';
import { CardBack, CardFace } from '../cards/PlayingCard';
import { usePotEffects } from './TableEffects';
import { ChipStack } from '../icons/TableIcons';
import { POKER_STREETS } from '../../game/engines/poker';

interface Props {
  game: TableState;
  viewer?: Viewer;
  dispatch?: (action: PlayerAction) => void;
}

function PlayedCards({ cards, previous = false }: { cards: Card[]; previous?: boolean }) {
  const gaps = cards.length - 1;
  const sizing = {
    '--face': `min(var(--trick-size), (100cqi - 8px) / ${1 + .66 * gaps})`,
    '--step': gaps ? `min(.8 * var(--face), (100cqi - 8px - var(--face)) / ${gaps})` : 'var(--face)',
  } as CSSProperties;
  return <div className={`relative isolate grid auto-cols-(--step) grid-flow-col pr-[calc(var(--face)-var(--step))] ${
    previous ? 'trick-previous brightness-75' : 'trick-current'}`}
    role="group" aria-label={previous ? 'Bộ trước' : 'Bộ vừa đánh'}
    style={sizing} data-len={cards.length}>
    {!previous && <span className="trick-ripple" aria-hidden="true" />}
    {cards.map((card, i) => <CardFace key={card.id} card={card} compact zIndex={i + 1}
      delay={previous ? undefined : i * 32} tilt={0} />)}
  </div>;
}

function CenterStage({ game, viewer, dispatch }: Props) {
  const potEffects = usePotEffects();
  const { table, communityCards } = GAME_RULES[game.gameId];
  if (game.gameId === 'sam' && game.phase === 'declaring') {
    return <div className="grid max-w-80 gap-1 text-center text-sm" role="status">
      <strong className="text-(--brass-bright)">Báo Sâm</strong>
      <span>Thắng +{SAM_UNITS} cược mỗi nhà · Bị bắt −{SAM_UNITS * (game.players.length - 1)} cược</span>
    </div>;
  }
  if (table.center === 'combination') {
    if (game.phase === 'catching' || game.phase === 'declaring') {
      const mine = game.currentTurn === viewer?.seat;
      const [targetId, another] = game.pigTargets ?? [];
      const target = !another && game.players.find(p => p.id === targetId);
      return <div className="grid w-full justify-items-center gap-1 text-center" role="status">
        {game.lastCombo && <div className="trick-stack @container grid w-full justify-items-center [--trick-size:clamp(28px,8dvh,64px)]!">
          <PlayedCards cards={game.lastCombo.cards} />
        </div>}
        <strong className="text-(--brass-bright)">{mine ? (game.phase === 'declaring' ? 'Tự khai heo' :
          target ? `Bắt heo · ${target.name}${game.tienLenRules?.payout === 'cards' ? '' : ` úp ${target.hand.length} lá`}` : 'Bắt heo') : game.log}</strong>
        {mine && game.phase === 'catching' && <small className="landscape:max-lg:sr-only">
          {game.tienLenRules?.pigScoring === 'suit' ? 'Chọn chất' : 'Chạm màu để chọn số heo'} · Sai đền theo giá đã chọn
        </small>}
        {game.lastCombo && game.lastPlayerIndex != null && <small className="landscape:max-lg:sr-only">{game.players[game.lastPlayerIndex].name} về bằng {game.lastCombo.label}</small>}
      </div>;
    }
    if (!game.lastCombo) return null;
    const previous = game.trickHistory?.at(-2);
    const playedBy = game.trickHistory?.at(-1)?.playerName;
    const cards = game.lastCombo.cards;
    return <div className="trick-stack @container relative grid w-full items-start justify-items-center">
      {previous && <PlayedCards cards={previous.combo.cards} previous />}
      <PlayedCards cards={cards} key={cards.map(c => c.id).join(',')} />
      {playedBy && !game.fourPairsWindow && !game.bombEvent && game.samCaller == null &&
        <span className="trick-player" title={playedBy}>{playedBy}</span>}
    </div>;
  }

  if (table.center === 'trick') {
    const tricks = game.cateTricks!;
    const round = tricks.length;
    const trick = tricks.at(-1)!;
    // The last play closes the trick immediately. Keep it visible until the next lead.
    const previous = !trick.length && round > 1;
    const shown = previous ? tricks[round - 2] : trick;
    const high = cateHigh(shown);
    const phase = round === 5 ? 'Chưng bài' : `Vòng ${round}/4`;
    const instruction = !previous && high ? `${game.players[high.seat].name} · ${formatCardText(high.card)}`
      : round === 5 ? '1 ngửa, 1 úp' : round === 1 ? 'Giành tùng' : `${game.players[game.currentTurn].name} mở vòng`;
    return <>
      <div className="cate-round max-lg:landscape:py-0! max-lg:landscape:text-base!" id="cate-round">{phase} · {instruction}</div>
      {previous && <small className="cate-hint">Bài vòng {round - 1}</small>}
      <div className="center-cards cate-cards" role="group" aria-label={previous ? 'Bài vòng trước' : 'Bài đang đánh'} key={previous ? round - 1 : round}>
        {!shown.length && <span className="landscape:max-lg:sr-only">{game.currentTurn === viewer?.seat ? 'Chọn một lá để đánh' : 'Chờ lá mở vòng'}</span>}
        {shown.map(({ seat, card, down }) => <Fragment key={seat}>
          {down || !isCard(card) ? <CardBack /> :
            <CardFace card={card} extraClass={seat === high?.seat ? 'cate-high' : ''} delay={0} tilt={0} />}
          {round === 5 && !previous && seat === high?.seat && <div className="cate-reserve" role="img"
            aria-label={`Lá cuối của ${game.players[seat].name} đang úp`}>
            <CardBack /><span>Lá cuối</span>
          </div>}
        </Fragment>)}
      </div>
      {!!trick.length && game.currentTurn === viewer?.seat &&
        <span className="cate-hint landscape:max-lg:sr-only">Đè bằng lá lớn hơn cùng chất hoặc úp bài</span>}
    </>;
  }

  if (table.center === 'stock') {
    const { canDraw, canEat } = viewer ? selectPhomActions(game, viewer, 0) : { canDraw: false, canEat: false };
    const discard = game.lastDiscard;
    return (
      <div className={`phom-center flex flex-wrap items-center justify-center text-(--ink-secondary) text-xs
        [&_.card-md]:w-[min(4.5rem,9dvh)]! [&_.card-md]:h-[min(6.375rem,12.75dvh)]!
        max-md:text-[.6875rem] [&>.phom-pile]:grid [&>.phom-pile]:justify-items-center [&>.phom-pile]:gap-[min(.25rem,.5dvh)]
        ${game.fishCard ? 'gap-[clamp(.5rem,2vw,1.375rem)] landscape:gap-x-5' : 'gap-5 lg:gap-8'}`}>
        {game.fishCard && (
          <div className="phom-pile phom-fish" title="Tính cá theo hạng, không phân biệt chất">
            <CardFace id="phom-fish-card" card={game.fishCard} size="sm" />
            <strong className="text-(--brass-bright)">Cá {RANK_LABEL[game.fishCard.r]}</strong>
          </div>
        )}
        <div className="phom-pile">
          <div className="phom-stock-stack">
            <CardBack id="center-draw-stock" disabled={!canDraw} onClick={() => dispatch?.({ type: 'draw' })} />
          </div>
          <span id="phom-stock-label">Nọc ({game.stockCount ?? game.stock?.length ?? 0} lá)</span>
        </div>
        <div className="phom-pile">
          <div id="phom-discard-slot" className="relative isolate">
            {discard && game.previousDiscard && <CardFace card={game.previousDiscard}
              extraClass="previous-discard pointer-events-none absolute! inset-0 -z-10 -translate-x-1/4 -translate-y-[38%] -rotate-6 opacity-80 landscape:-translate-x-[44%] landscape:translate-y-0" />}
            {discard
              ? <CardFace card={discard.card} id="center-eat-card"
                  onClick={canEat ? () => dispatch?.({ type: 'eat' }) : undefined}
                  extraClass={canEat ? 'is-eatable-pulse' : ''} />
              : <div className="card card-md border border-dashed border-(--brass) bg-black/20 opacity-30" />}
          </div>
          <span id="phom-discard-label">{discard ? game.players[discard.fromIndex].name : 'Rác'}</span>
        </div>
      </div>
    );
  }

  const street = game.street ?? 2;
  const pot = table.results === 'rows' ? `Mậu Binh · ${formatChips(game.betAmount)}/chi`
    : table.center === 'stake' ? `Cược bàn ${formatChips(game.betAmount)}` : formatChips(game.pot ?? 0);
  const detail = game.gameId === 'to' ? `Vòng ${street - 1}/4 (${street} lá) · Mức tố vòng này: ${formatChips(game.currentBet ?? 0)}`
    : game.gameId === 'lieng' ? `Mức theo hiện tại: ${formatChips(game.currentBet ?? 0)} chip` : '';
  const potDisplay = <div ref={potEffects.ref} className={`pot-display tabular-nums max-w-full ${potEffects.bump ? 'is-bump' : ''}
    ${game.gameId === 'poker' ? 'max-lg:gap-1! max-lg:px-1! max-lg:py-0! max-lg:text-xs!' : ''}`}><ChipStack /><span id="center-pot-text">{pot}</span></div>;
  if (table.center === 'community') return <>
    <div className="flex items-center justify-center gap-1 text-center sm:gap-3">
      <strong className="poker-street text-xs text-(--brass-bright) sm:text-sm">{POKER_STREETS[game.street!]} · {formatChips(game.currentBet ?? 0)}</strong>
      {potDisplay}
    </div>
    <div id="poker-board" aria-label="Bài chung" className="@container flex w-full justify-center gap-[1.5%] [&>.card]:aspect-5/7 [&>.card]:h-auto! [&>.card]:w-[min(18.8cqi,10dvh,4.8rem)]! max-sm:[&_.card-pips]:hidden max-sm:[&_.card-corner-tl]:top-0.5! max-sm:[&_.card-corner-tl]:left-0.5! max-sm:[&_.card-corner-br]:hidden">
      {Array.from({ length: communityCards ?? 0 }, (_, i) => game.board?.[i]
        ? <CardFace key={game.board[i].id} card={game.board[i]} delay={i < 3 ? i * 60 : 0} />
        : <span className="card card-sm poker-slot" key={i} aria-hidden="true" />)}
    </div>
  </>;
  return <>
    {potDisplay}
    {detail && <div id="center-pot-sub" className="text-[clamp(10px,2.6vw,13px)] text-(--ink-secondary)">{detail}</div>}
  </>;
}

export function CenterArena(props: Props) {
  const { game } = props;
  const reviewing = game.gameId === 'tienlen' && (game.phase === 'declaring' || game.phase === 'catching');
  const hasVisiblePlay = game.phase === 'playing' && (game.lastCombo || game.lastDiscard);
  const log = reviewing ? '' : tablePrompt(game, props.viewer);
  return (
    <div className={`center-arena relative z-2 flex min-h-0 flex-auto flex-col items-center justify-center gap-2 ${game.gameId === 'poker' && props.viewer
      ? 'w-[40%]! max-w-[28rem] px-0! max-lg:gap-1! max-lg:[&_.center-stage]:gap-1!' : 'w-full'}`} id="table-center">
      <div className="center-stage flex w-full min-w-0 text-center wrap-anywhere flex-col items-center justify-center gap-2 empty:hidden" id="center-stage"><CenterStage {...props} /></div>
      {game.gameId === 'sam' && game.phase === 'playing' && game.samCaller != null &&
        <p className="center-banner center-bomb">{game.players[game.samCaller].name} đã báo Sâm</p>}
      {game.bombEvent && <p className="center-banner center-bomb" id="center-bomb-banner">{game.bombEvent}</p>}
      {log && log !== game.bombEvent && <p role="status" className={`center-banner wrap-anywhere ${game.fourPairsWindow ? 'center-bomb' : game.gameId === 'poker' ? 'max-lg:sr-only!' : hasVisiblePlay || game.gameId === 'cate'
        ? 'landscape:max-lg:sr-only!' : ''}`} id="center-log-banner">{log}</p>}
    </div>
  );
}
