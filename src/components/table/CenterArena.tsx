import { isCard, type PlayerAction, type TableState, type Viewer } from '../../game/gameTypes';
import { formatChips } from '../../game/components/utils';
import { RANK_LABEL, formatCardText } from '../../game/cards';
import { cateHigh } from '../../game/engines/cate';
import { SAM_UNITS } from '../../game/engines/sam';
import { selectPhomActions } from '../../game/table/selectors';
import { CardBack, CardFace } from '../cards/PlayingCard';
import { usePotEffects } from './TableEffects';
import { ChipStack } from '../icons/TableIcons';
import { POKER_STREETS } from '../../game/engines/poker';

interface Props {
  game: TableState;
  viewer?: Viewer;
  dispatch?: (action: PlayerAction) => void;
}

function CenterStage({ game, viewer, dispatch }: Props) {
  const potEffects = usePotEffects();
  if (game.gameId === 'sam' && game.phase === 'declaring') {
    return <div className="sam-call" role="status">
      <strong>Báo Sâm</strong>
      <span>Đánh hết bài mà không bị chặn để nhận {SAM_UNITS} cược mỗi nhà.</span>
      <span>Bị bắt phải đền {SAM_UNITS * (game.players.length - 1)} cược cho người bắt.</span>
    </div>;
  }
  if (game.gameId === 'tienlen' || game.gameId === 'sam') {
    if (game.phase === 'catching' || game.phase === 'declaring') {
      return <div className="center-cards" role="status" style={{ textAlign: 'center' }}>
        {game.phase === 'declaring' ? 'Tự khai thúi heo' : `Bắt thúi heo · Bắt sai đền ${formatChips(game.betAmount)} chip`}
      </div>;
    }
    const cards = game.lastCombo?.cards ?? [];
    const len = cards.length;
    return (
      <div className={`center-cards ${len >= 6 ? 'is-long' : ''}`} data-len={len} key={cards.map(c => c.id).join(',')}>
        {len ? <span className="trick-ripple" aria-hidden="true" /> : (
          <div style={{ fontSize: 13.5, color: 'rgba(255,244,218,0.72)' }}>Bàn trống — đánh tổ hợp mới</div>
        )}
        {cards.map((card, i) => (
          <CardFace key={card.id} card={card} delay={i * 32} zIndex={i + 1}
            tilt={(i - (len - 1) / 2) * (len >= 6 ? 1.4 : 3.2)} />
        ))}
      </div>
    );
  }

  if (game.gameId === 'cate') {
    const tricks = game.cateTricks!;
    const round = tricks.length;
    const trick = tricks.at(-1)!;
    const high = cateHigh(trick);
    const phase = round === 6 ? 'Lá cuối' : round === 5 ? 'Chưng bài' : `Vòng ${round}/4`;
    const instruction = high ? `${game.players[high.seat].name} · ${formatCardText(high.card)}`
      : game.phase === 'gameover' ? 'Thắng trắng' : round === 1 ? 'Giành tùng' : `${game.players[game.currentTurn].name} mở vòng`;
    return <>
      <div className="cate-round" id="cate-round">{phase} · {instruction}</div>
      <div className="center-cards cate-cards" key={round}>
        {!trick.length && game.phase !== 'gameover' && <span>{game.currentTurn === viewer?.seat ? 'Chọn một lá để đánh' : 'Chờ lá mở vòng'}</span>}
        {trick.map(({ seat, card, down }) => down || !isCard(card)
          ? <CardBack key={seat} />
          : <CardFace key={seat} card={card} extraClass={seat === high?.seat ? 'cate-high' : ''} delay={0} tilt={0} />)}
      </div>
      {!!high && game.phase === 'playing' && game.currentTurn === viewer?.seat &&
        <span className="cate-hint">Đè bằng lá lớn hơn cùng chất hoặc úp bài</span>}
    </>;
  }

  if (game.gameId === 'phom' || game.gameId === 'tala') {
    const { canDraw, canEat } = viewer ? selectPhomActions(game, viewer, 0) : { canDraw: false, canEat: false };
    const discard = game.lastDiscard;
    return (
      <div className="phom-center">
        {game.fishCard && (
          <div className="phom-pile phom-fish" title="Tính cá theo hạng, không phân biệt chất">
            <CardFace id="phom-fish-card" card={game.fishCard} size="sm" />
            <strong>Cá {RANK_LABEL[game.fishCard.r]}</strong>
          </div>
        )}
        <div className="phom-pile">
          <div className="phom-stock-stack">
            <CardBack id="center-draw-stock" disabled={!canDraw} onClick={() => dispatch?.({ type: 'draw' })} />
          </div>
          <span id="phom-stock-label">Nọc ({game.stockCount ?? game.stock?.length ?? 0} lá)</span>
        </div>
        <div className="phom-pile">
          <div id="phom-discard-slot">
            {discard
              ? <CardFace card={discard.card} id="center-eat-card" selected={canEat}
                  onClick={canEat ? () => dispatch?.({ type: 'eat' }) : undefined}
                  extraClass={canEat ? 'is-eatable-pulse' : ''} badge={canEat ? 'Lụm nè!' : ''} />
              : <div className="card card-md" style={{ opacity: 0.28, background: 'rgba(0,0,0,0.2)', border: '1px dashed var(--brass)' }} />}
          </div>
          <span id="phom-discard-label">{discard ? `Rác của ${game.players[discard.fromIndex].name}` : 'Lá vừa đánh'}</span>
        </div>
      </div>
    );
  }

  const street = game.street ?? 2;
  const pot = game.gameId === 'binh' ? `Mậu Binh · ${formatChips(game.betAmount)}/chi`
    : game.gameId === 'xidach' ? `Cược bàn ${formatChips(game.betAmount)}` : formatChips(game.pot ?? 0);
  const detail = game.gameId === 'to' ? `Vòng ${street - 1}/4 (${street} lá) · Mức tố vòng này: ${formatChips(game.currentBet ?? 0)}`
    : game.gameId === 'lieng' ? `Mức theo hiện tại: ${formatChips(game.currentBet ?? 0)} chip` : '';
  return <>
    {game.gameId === 'poker' && <>
      <strong className="poker-street">{POKER_STREETS[game.street!]} · Mức cược {formatChips(game.currentBet ?? 0)}</strong>
      <div id="poker-board" aria-label="Bài chung">
        {Array.from({ length: 5 }, (_, i) => game.board?.[i]
          ? <CardFace key={game.board[i].id} card={game.board[i]} delay={i < 3 ? i * 60 : 0} />
          : <span className="card card-sm poker-slot" key={i} aria-hidden="true" />)}
      </div>
    </>}
    <div ref={potEffects.ref} className={`pot-display tabular-nums${potEffects.bump ? ' is-bump' : ''}`}><ChipStack /><span id="center-pot-text">{pot}</span></div>
    {detail && <div id="center-pot-sub" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{detail}</div>}
  </>;
}

export function CenterArena(props: Props) {
  const { game } = props;
  const log = !props.viewer && game.gameId === 'cao' ? 'Đang chờ người chơi lật bài' :
    !props.viewer && game.gameId === 'binh' ? 'Đang chờ người chơi xếp bài' : game.log;
  return (
    <div className="center-arena" id="table-center">
      <div className="center-stage" id="center-stage"><CenterStage {...props} /></div>
      {game.gameId === 'sam' && game.phase === 'playing' && game.samCaller != null &&
        <p className="center-banner center-bomb">{game.players[game.samCaller].name} đã báo Sâm</p>}
      {game.bombEvent && <p className="center-banner center-bomb" id="center-bomb-banner">{game.bombEvent}</p>}
      <p className="center-banner" id="center-log-banner" hidden={!log}>{log}</p>
    </div>
  );
}
