import { GAME_RULES } from '../../game/rules';
import { dealDelay } from '../../game/lifecycle';
import type { CSSProperties, ReactNode } from 'react';
import { formatScore, getAvatarUrl } from '../../game/components/utils';
import { tableScore } from '../../game/gameTypes';
import { BINH_ROWS, binhWinUnits, validateBinhArrangement } from '../../game/engines/binh';
import { canBeatSam, classifySam } from '../../game/engines/sam';
import type { TableFrame } from '../../game/table/TableSession';
import { selectHand } from '../../game/table/selectors';
import { CardFace, FlipCard } from '../cards/PlayingCard';
import { CoinIcon } from '../icons/TableIcons';
import { usePlayerEffects } from './TableEffects';
import { PhomCards } from './PlayerSeat';
import type { HandControls } from './useHandControls';

interface Props {
  frame: TableFrame;
  controls: HandControls;
  onChat(): void;
  children: ReactNode;
}

export function ViewerHand({ frame, controls, children, onChat }: Props) {
  const { game, viewer, isMyTurn, deal } = frame;
  const effects = usePlayerEffects(viewer.id);
  const { table, cards } = GAME_RULES[game.gameId];
  const showAll = game.phase === 'gameover';
  const { displayHand, handSummary, meldGroups } = selectHand(game, viewer, isMyTurn, controls.sortOrder === 'group');
  const samSelection = game.gameId === 'sam' && game.phase === 'playing' && controls.selected.length
    ? viewer.hand.filter(c => controls.selected.includes(c.id)) : null;
  const samCombo = samSelection && classifySam(samSelection);
  const samLabel = !samSelection ? '' : !samCombo ? 'Bộ không hợp lệ'
    : !canBeatSam(samCombo, game.lastCombo ?? null) ? 'Chưa đủ lớn'
    : samSelection.length === viewer.hand.length && samSelection.every(c => c.r === 2) && (game.samCaller ?? viewer.seat) === viewer.seat
      ? 'Thúi heo cuối!' : samCombo.label;
  const binh = table.results === 'rows' && viewer.hand.length === cards ? validateBinhArrangement(viewer.hand) : null;
  const special = binh && viewer.special;
  const poker = table.center === 'community';
  const phom = table.center === 'stock';
  const canSelect = controls.queueable || (game.phase === 'playing' && isMyTurn &&
    (table.center === 'combination' || table.center === 'trick' || (phom && game.turnStep !== 'send')));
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
        {special ? <span className="font-semibold text-(--brass-bright)">{special.name} · {special.bonus} chi</span>
          : binh && (binh.isFoul
          ? <span className="binh-foul-note">Binh lủng!</span>
          : <span style={{ color: 'var(--emerald-win)', fontWeight: 600 }}>Hợp lệ</span>)}
        {(samLabel || handSummary) && <span className={poker ? 'player-hand-label max-lg:sr-only' : 'player-hand-label'}>{samLabel || handSummary}</span>}
        {turn && <span className="font-semibold text-(--brass-bright)">Lượt bạn</span>}
        {children}
      </div>
      {phom && <PhomCards seat={viewer} mine />}
      <div className={`@container flex flex-col items-center ${stageWidth}`} id="player-cards-stage"
        ref={node => { if (node) node.inert = controls.disconnected; }}>
        {binh ? (
          <div className="binh-board">
            {BINH_ROWS.map(row => {
              const hand = binh[row.key];
              const units = binhWinUnits(row.key, hand);
              return <div key={row.key} className={`binh-chi-row min-w-0 ${!special && binh.isFoul ? 'is-foul' : ''}`}>
                <div className="binh-chi-meta">
                  <strong>{row.name}</strong>
                  <span data-binh-label={row.key}>{row.key === 'top' ? special?.topLabel ?? hand.label : hand.label}</span>
                  {!special && !binh.isFoul && units > 1 && <b aria-label={`Thắng chi này được ${units} chi`}>×{units}</b>}
                </div>
                <div className="binh-chi-cards min-w-0">
                  {viewer.hand.slice(row.start, row.end).map((card, i) => (
                    <CardFace key={card.id} card={card} compact binhIndex={row.start + i} selected={controls.swapIndex === row.start + i}
                      onClick={viewer.submitted || showAll ? undefined : () => controls.swap(row.start + i)} />
                  ))}
                </div>
              </div>;
            })}
          </div>
        ) : (
          <div style={sizing} className={`player-hand isolate grid grid-flow-col grid-cols-(--face) auto-cols-(--step) justify-items-end
            [&>*]:w-(--face)! [&>*]:h-auto! [&>*]:aspect-[12/17] [&_.pip]:text-[calc(var(--face)*.2)]!
            ${poker ? 'py-1' : 'pt-[clamp(16px,4dvh,2.25rem)] pb-[min(1dvh,.75rem)]'}`}>
            {displayHand.map((card, i) => {
              if (table.opponents === 'flipped') return (
                <FlipCard key={card.id} card={card} index={i} delay={deal ? dealDelay(game.gameId, i) : undefined}
                  flipped={showAll || !!viewer.revealed?.[i] || controls.flipping.includes(i)} onFlip={controls.flip} />
              );
              const eaten = viewer.eaten?.some(c => c.id === card.id);
              const hole = table.opponents === 'firstHidden' && i === 0 && !showAll;
              return <CardFace key={card.id} card={card} size={displayHand.length >= 9 ? 'md' : 'lg'}
                meldGroup={meldGroups.get(card.id)} extraClass={eaten ? 'is-eaten-card' : ''} badge={hole ? 'Lá úp' : eaten ? 'Đã ăn' : ''}
                delay={deal && !controls.sortOrder ? dealDelay(game.gameId, i) : undefined} zIndex={i + 1} selected={controls.selected.includes(card.id)}
                onClick={canSelect ? () => controls.select(card.id) : undefined} />;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
