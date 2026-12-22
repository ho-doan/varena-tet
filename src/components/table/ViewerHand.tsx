import type { CSSProperties, ReactNode } from 'react';
import { formatScore, getAvatarUrl } from '../../game/components/utils';
import { tableScore } from '../../game/gameTypes';
import { validateBinhArrangement } from '../../game/engines/binh';
import { canBeatSam, classifySam } from '../../game/engines/sam';
import type { TableFrame } from '../../game/table/TableSession';
import { selectHand } from '../../game/table/selectors';
import { CardFace, FlipCard } from '../cards/PlayingCard';
import { CoinIcon } from '../icons/TableIcons';
import { usePlayerEffects } from './TableEffects';
import { PhomCards } from './PlayerSeat';
import type { HandControls } from './useHandControls';

const rows = [
  { key: 'top', label: 'Chi đầu (3)', start: 0, end: 3 },
  { key: 'mid', label: 'Chi giữa (5)', start: 3, end: 8 },
  { key: 'bot', label: 'Chi cuối (5)', start: 8, end: 13 },
] as const;

interface Props {
  frame: TableFrame;
  controls: HandControls;
  onChat(): void;
  children: ReactNode;
}

export function ViewerHand({ frame, controls, children, onChat }: Props) {
  const { game, viewer, isMyTurn, deal } = frame;
  const effects = usePlayerEffects(viewer.id);
  const showAll = game.phase === 'gameover';
  const { displayHand, handSummary } = selectHand(game, viewer, isMyTurn, controls.bySuit);
  const samSelection = game.gameId === 'sam' && game.phase === 'playing' && controls.selected.length
    ? viewer.hand.filter(c => controls.selected.includes(c.id)) : null;
  const samCombo = samSelection && classifySam(samSelection);
  const samLabel = !samSelection ? '' : !samCombo ? 'Bộ không hợp lệ'
    : !canBeatSam(samCombo, game.lastCombo ?? null) ? 'Chưa đủ lớn'
    : samSelection.length === viewer.hand.length && samSelection.every(c => c.r === 2) && (game.samCaller ?? viewer.seat) === viewer.seat
      ? 'Thúi heo cuối!' : samCombo.label;
  const binh = game.gameId === 'binh' && viewer.hand.length === 13 ? validateBinhArrangement(viewer.hand) : null;
  const poker = game.gameId === 'poker';
  const phom = game.gameId === 'phom' || game.gameId === 'tala';
  const canSelect = controls.queueable || (game.phase === 'playing' && isMyTurn &&
    (game.gameId === 'tienlen' || game.gameId === 'sam' || game.gameId === 'cate' || (phom && game.turnStep !== 'send')));
  // Reserve a whole last card and at least 32% of every other face for tapping.
  const gaps = Math.max(0, displayHand.length - 1);
  const stageWidth = poker ? 'w-[42%]' : binh || game.gameId === 'cate' || game.players.length === 2
    ? 'w-full' : 'w-full min-[681px]:w-[calc(100%+var(--seat-gutter))] low-table:w-[148%]';
  const sizing = {
    '--face': `min(${poker ? '5.5rem, max(40px, 14dvh), 18vw' : gaps < 8 ? '5.5rem, max(48px, 17dvh)' : '4.5rem, max(42px, 15dvh)'}, 98cqi / ${1 + gaps * .32})`,
    '--step': `min(${gaps < 5 ? 1.12 : .65} * var(--face), (98cqi - var(--face)) / ${Math.max(1, gaps)})`,
  } as CSSProperties;
  const turn = isMyTurn && !binh;
  return (
    <div id="table-player-zone" className="player-zone relative z-4 flex w-full min-w-0 shrink-0 flex-col items-center gap-1.5">
      <div ref={effects.ref} className={`player-info-strip flex w-full flex-wrap items-center justify-center gap-2.5 ${effects.className}`} id="player-info-strip">
        <button type="button" className={`player-badge-pill min-w-0 max-w-full ${turn ? 'is-turn' : ''}`}
          title="Chat nhanh" aria-label="Chat nhanh" aria-haspopup="dialog" onClick={onChat}>
          <span className={`mini-avatar-wrap ${turn ? 'is-turn' : ''}`}>
            <span className="seat-turn-ring" aria-hidden="true" />
            <img className="mini-avatar" data-chat-avatar={viewer.id} src={getAvatarUrl(viewer, viewer.seat)} alt="" draggable={false} />
          </span>
          <strong className="text-[clamp(10px,3vw,1em)] leading-tight wrap-anywhere">{game.gameId === 'poker' && viewer.seat === game.dealerIndex && 'Ⓓ '}{viewer.name}{viewer.isDealer && ' (Cái)'}</strong>
          <span className="seat-chips tabular-nums"><CoinIcon />{formatScore(tableScore(viewer, game))}</span>
        </button>
        {binh && (binh.isFoul
          ? <span className="binh-foul-note">Binh lủng!</span>
          : <span style={{ color: 'var(--emerald-win)', fontWeight: 600 }}>Hợp lệ</span>)}
        {(samLabel || handSummary) && <span className={poker ? 'player-hand-label max-lg:sr-only' : 'player-hand-label'}>{samLabel || handSummary}</span>}
        {turn && <span className="font-semibold text-(--brass-bright)">Lượt bạn</span>}
        {children}
      </div>
      {phom && <PhomCards seat={viewer} showAll={showAll || game.gameId === 'tala'} mine />}
      <div className={`@container flex flex-col items-center ${stageWidth}`} id="player-cards-stage"
        ref={node => { if (node) node.inert = controls.disconnected; }}>
        {binh ? (
          <div className={`binh-board ${showAll ? 'is-showdown' : ''}`}>
            {rows.map(row => (
              <div key={row.key} className={`binh-chi-row min-w-0 ${binh.isFoul ? 'is-foul' : ''}`}>
                <div className="binh-chi-meta"><strong>{row.label}</strong>
                  <span data-binh-label={row.key}>{binh[row.key].label}</span>
                </div>
                <div className="binh-chi-cards @container min-w-0 gap-[2%]!
                  [&>.card]:h-auto! [&>.card]:w-[min(18.4cqi,clamp(32px,7.5dvh,54px))]! [&>.card]:aspect-[12/17]">
                  {viewer.hand.slice(row.start, row.end).map((card, i) => (
                    <CardFace key={card.id} card={card} binhIndex={row.start + i} selected={controls.swapIndex === row.start + i}
                      onClick={viewer.submitted || showAll ? undefined : () => controls.swap(row.start + i)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={sizing} className={`player-hand isolate grid grid-flow-col grid-cols-(--face) auto-cols-(--step) justify-items-end
            [&>*]:w-(--face)! [&>*]:h-auto! [&>*]:aspect-[12/17] [&_.card-rank]:text-[clamp(10px,calc(var(--face)*.23),18px)]!
            [&_.card-suit]:text-[clamp(9px,calc(var(--face)*.2),14px)]! [&_.pip]:text-[calc(var(--face)*.2)]!
            ${poker ? 'py-1' : 'pt-[clamp(16px,4dvh,2.25rem)] pb-[min(1dvh,.75rem)]'}`}>
            {displayHand.map((card, i) => {
              if (game.gameId === 'cao') return (
                <FlipCard key={card.id} card={card} index={i} delay={deal ? i * 70 : undefined}
                  flipped={showAll || !!viewer.revealed?.[i] || controls.flipping.includes(i)} onFlip={controls.flip} />
              );
              const eaten = viewer.eaten?.some(c => c.id === card.id);
              const hole = game.gameId === 'to' && i === 0 && !showAll;
              return <CardFace key={card.id} card={card} size={displayHand.length >= 9 ? 'md' : 'lg'}
                extraClass={eaten ? 'is-eaten-card' : ''} badge={hole ? 'Lá úp' : eaten ? 'Đã ăn' : ''}
                delay={deal ? i * 34 : undefined} zIndex={i + 1} selected={controls.selected.includes(card.id)}
                onClick={canSelect ? () => controls.select(card.id) : undefined} />;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
