import { useState } from 'react';
import { formatChips } from '../../game/components/utils';
import { selectBet, selectPhomActions, selectXiDachActions } from '../../game/table/selectors';
import type { TableFrame } from '../../game/table/TableSession';
import type { HandControls } from './useHandControls';
import { canInterruptTienLen, classifyTienLenCombo, findFourPairsInterrupt, FOUR_PAIRS_SECONDS } from '../../game/engines/tienlen';
import { pigOptions, pigUnits } from '../../game/engines/tienlenRules';
import { talaSends } from '../../game/engines/phom';
import { formatCardText } from '../../game/cards';
import { canPlayCate } from '../../game/engines/cate';
import { TableIcon } from '../icons/TableIcons';

interface ActionProps { frame: TableFrame; controls: HandControls }

function PigCatch({ frame }: Pick<ActionProps, 'frame'>) {
  const { game, viewer, ctx } = frame;
  const targets = game.players.filter(p => p.id !== viewer.id && game.pigTargets?.includes(p.id));
  const [targetId, setTarget] = useState(targets[0]?.id);
  const target = targets.find(p => p.id === targetId) ?? targets[0];
  const [guess, setGuess] = useState<string[]>([]);
  const options = pigOptions(game.tienLenRules!);
  const units = options.reduce((sum, o) => sum + o.units * guess.filter(id => id === o.id).length, 0);
  return <>
    {targets.length > 1 && <select aria-label="Người bị bắt" value={target.id} className="max-w-[20%] rounded bg-red-950 p-1 text-sm"
      onChange={e => { setTarget(e.target.value); setGuess([]); }}>
      {targets.map(p => <option key={p.id} value={p.id}>{p.name}{game.tienLenRules?.payout !== 'cards' && ` · ${p.hand.length} lá`}</option>)}
    </select>}
    {options.map(o => {
      const count = guess.filter(id => id === o.id).length;
      const full = guess.length >= (game.tienLenRules?.payout === 'cards' ? 4 : target.hand.length);
      return <button type="button" key={o.id} data-pig={o.id} aria-pressed={count > 0}
        className={count ? 'btn-emerald' : 'btn-ghost'} disabled={full && !count}
        onClick={() => setGuess(count === o.max || full ? guess.filter(id => id !== o.id) : [...guess, o.id])}>
        {o.max === 1 ? o.label : `${o.label === 'đỏ' ? 'Đỏ' : 'Đen'} ×${count}`}
      </button>;
    })}
    <button type="button" data-catch={target.id} className="btn-gold flex-col !gap-0 max-sm:flex-[1.6]!" disabled={!units}
      onClick={() => ctx.dispatchPlayerAction({ type: 'catch_pigs', targetId: target.id, guess })}>
      Bắt heo{!!units && <small>±{formatChips(units * game.betAmount)}</small>}
    </button>
  </>;
}

export function ActionBar({ frame, controls }: ActionProps) {
  const { game, viewer, ctx } = frame;
  if (game.gameId === 'phom' || game.gameId === 'tala') return <>
    <ActionButtons frame={frame} controls={controls} />
    <button type="button" id="btn-phom-sort" className="btn-ghost" aria-pressed={controls.sortOrder === 'group'} onClick={controls.sort}>
      <TableIcon name="sort" />{controls.sortOrder === 'group' ? 'Xếp theo số' : 'Xếp bài'}
    </button>
  </>;
  if (game.gameId !== 'tienlen' || game.phase !== 'playing') {
    return <ActionButtons frame={frame} controls={controls} />;
  }
  const watching = !!viewer.watchFourPairs;
  const toggle = () => ctx.dispatchPlayerAction({ type: 'watch_four_pairs', enabled: !watching });
  if (game.fourPairsWindow) {
    if (!watching) return <span>Chờ quyết định chặt…</span>;
    const combo = findFourPairsInterrupt(game, viewer);
    return <>
      {combo && <button type="button" id="btn-tl-chop" className="btn-gold" onClick={() =>
        ctx.dispatchPlayerAction({ type: 'play', cardIds: combo.cards.map(c => c.id) })}>Chặt ngay · 4 đôi thông</button>}
      <button type="button" id="btn-tl-decline" className="btn-ghost" onClick={toggle}>Không chặt</button>
    </>;
  }
  return <>
    <ActionButtons frame={frame} controls={controls} />
    {!viewer.finishedRank && <button type="button" id="btn-tl-watch" aria-pressed={watching}
      title={`Giữ bài trên bàn thêm ${FOUR_PAIRS_SECONDS} giây cuối vòng. Có thể bật dù không có 4 đôi thông.`}
      className={`${watching ? 'btn-emerald' : 'btn-ghost'} max-sm:leading-tight! max-sm:flex-[1.3]!`}
      onClick={toggle}>{watching ? '✓ Đang canh' : 'Canh 4 đôi'}</button>}
  </>;
}

function ActionButtons({ frame, controls }: ActionProps) {
  const { game: gs, viewer, isMyTurn, ctx } = frame;
  const { dispatchPlayerAction: dispatch } = ctx;
  const { selected, sortOrder, raiseAmount, setRaiseAmount } = controls;
  const canInterrupt = gs.gameId === 'tienlen' && !isMyTurn && selected.length === 8 && !controls.blockedByPig &&
    canInterruptTienLen(gs, viewer.seat, classifyTienLenCombo(viewer.hand.filter(c => selected.includes(c.id))));
  if (controls.queueable && selected.length && !canInterrupt) {
    return <>
      <span className="queued-hint" role="status">{controls.blockedByPig ? 'Cấm về heo' : `Đã chọn trước ${selected.length} lá`}</span>
      <button type="button" id="btn-cancel-queue" className="btn-ghost" onClick={controls.cancelQueue}>Hủy chọn</button>
    </>;
  }

  if (gs.gameId === 'sam' && gs.phase === 'declaring') {
    if (!isMyTurn) return null;
    return <>
      <button type="button" id="btn-sam-declare" className="btn-gold" onClick={() => dispatch({ type: 'declare_sam' })}>Báo Sâm</button>
      <button type="button" id="btn-sam-skip" className="btn-ghost" onClick={() => dispatch({ type: 'skip_sam' })}>Không báo</button>
    </>;
  }

  if (gs.gameId === 'tienlen' || gs.gameId === 'sam') {
    if (gs.phase === 'declaring' || gs.phase === 'catching') {
      if (!isMyTurn) return null;
      const units = pigUnits(viewer.hand, gs.tienLenRules!);
      return <>
        {gs.phase === 'declaring'
          ? <button type="button" id="btn-tl-declare" className="btn-gold" disabled={!units} onClick={() => dispatch({ type: 'declare_pigs' })}>
              {units ? `Lật bài khai heo (−${formatChips(units * gs.betAmount)})` : 'Không có heo'}
            </button>
          : <PigCatch frame={frame} />}
        <button type="button" id="btn-tl-skip" className="btn-ghost" onClick={() => dispatch({ type: 'skip_pigs' })}>Bỏ qua</button>
      </>;
    }
    const interrupt = gs.gameId === 'tienlen' && !isMyTurn && !selected.length && findFourPairsInterrupt(gs, viewer);
    const sortLabel = sortOrder === 'group' ? 'Xếp theo số' : 'Xếp theo chất';
    const catching = gs.gameId === 'sam' && gs.samCaller != null && gs.samCaller !== viewer.seat;
    if (interrupt) {
      return <button type="button" className="btn-gold" onClick={() =>
        dispatch({ type: 'play', cardIds: interrupt.cards.map(c => c.id) })}>Chặt ngay · 4 đôi thông</button>;
    }
    return <>
      <button type="button" className="btn-gold" id="btn-tl-play" onClick={() => dispatch({ type: 'play', cardIds: selected })}
        disabled={controls.blockedByPig || !selected.length || (!isMyTurn && !canInterrupt)}>
        <span>{controls.blockedByPig ? 'Cấm về heo' : catching ? 'Bắt Sâm' : 'Đánh'}{!controls.blockedByPig && selected.length > 1 && ` (${selected.length})`}</span>
      </button>
      {gs.lastCombo && <button type="button" className="btn-ghost" id="btn-tl-pass" onClick={() => dispatch({ type: 'pass' })} disabled={!isMyTurn}>Bỏ lượt</button>}
      <button type="button" className="btn-emerald" id="btn-tl-hint" aria-label="Gợi ý" title="Gợi ý" onClick={controls.hint} disabled={!isMyTurn}>
        <TableIcon name="hint" />
        {controls.hintProgress && <span className="text-[12px] tabular-nums">{controls.hintProgress}</span>}
      </button>
      <button type="button" className="btn-ghost" id="btn-tl-sort" aria-label={sortLabel} title={sortLabel} onClick={controls.sort}><TableIcon name="sort" /></button>
    </>;
  }

  if (gs.gameId === 'cate') {
    const trick = gs.cateTricks!.at(-1)!;
    const card = viewer.hand.find(c => c.id === selected[0]);
    const opening = !trick.length;
    const label = opening ? (gs.cateTricks!.length === 5 ? 'Chưng bài' : 'Mở vòng') : 'Đè bài';
    if (!isMyTurn) return <span>{controls.queueable ? 'Có thể chọn trước 1 lá để đánh' : 'Bạn đã chết tùng'} · Đang chờ {gs.players[gs.currentTurn].name}</span>;
    return <>
      <button type="button" id="btn-cate-play" className="btn-gold" disabled={!card || !canPlayCate(trick, card)}
        onClick={() => dispatch({ type: 'play', cardIds: selected })}>{label}</button>
      <button type="button" id="btn-cate-down" className="btn-ghost" disabled={opening || !card}
        onClick={() => dispatch({ type: 'discard', cardId: selected[0] })}>Úp bài</button>
    </>;
  }

  if (gs.gameId === 'phom' || gs.gameId === 'tala') {
    if (gs.turnStep === 'send') {
      if (!isMyTurn) return <span>{gs.players[gs.currentTurn].name} đang gửi bài…</span>;
      return <>
        {talaSends(gs, viewer).map(action => {
          const target = gs.players.find(p => p.id === action.targetId)!;
          const card = viewer.hand.find(c => c.id === action.cardId)!;
          const meld = target.melds![action.meldIndex];
          return <button key={JSON.stringify(action)} type="button" className="btn-emerald" data-send-card={card.id}
            onClick={() => dispatch(action)}>
            Gửi {formatCardText(card)} → {target.name} ({meld.map(c => formatCardText(c)).join(' ')})
          </button>;
        })}
        <button type="button" id="btn-finish-send" className="btn-ghost" onClick={() => dispatch({ type: 'finish_send' })}>Xong</button>
      </>;
    }
    const { canDraw, canEat, canDiscard } = selectPhomActions(gs, viewer, selected.length);
    const chot = gs.lastDiscard && gs.players[gs.lastDiscard.fromIndex].discardCount === 4;
    const lay = viewer.discardCount === 3;
    if (!isMyTurn) return null;
    const fish = gs.gameId === 'phom' && gs.fishCard && gs.lastDiscard?.card.r === gs.fishCard.r;
    const units = fish ? 3 : gs.phomProgressive ? (viewer.eaten?.length ?? 0) + 1 : 1;
    return canDraw ? <>
      {canEat && <button type="button" className="btn-emerald" id="btn-phom-eat" onClick={() => dispatch({ type: 'eat' })}>
        {chot ? 'Ăn chốt' : 'Ăn'}{units > 1 && ` ×${units}`}
      </button>}
      <button type="button" className="btn-ghost" id="btn-phom-draw" onClick={() => dispatch({ type: 'draw' })}>Bốc nọc</button>
    </> : <button type="button" className="btn-gold" id="btn-phom-discard" onClick={() => dispatch({ type: 'discard', cardId: selected[0] })} disabled={!canDiscard}>
      {lay ? 'Đánh chốt và hạ' : 'Đánh bài'}
    </button>;
  }

  if ((gs.gameId === 'binh' && viewer.submitted) || (gs.gameId === 'cao' && viewer.done)) {
    return <span className="mx-auto py-2 text-sm font-semibold text-emerald-200">
      ✓ {gs.gameId === 'binh' ? 'Bạn đã xếp xong' : 'Bạn đã lật hết bài'}
    </span>;
  }
  if (gs.gameId === 'binh') {
    return <>
      <button type="button" className="btn-emerald" id="btn-binh-auto" onClick={controls.arrange} disabled={viewer.binhHint?.total === 1}>
        <span className="lbl-full">Tự xếp gợi ý</span>
        <span className="lbl-short">Tự xếp</span>
        {viewer.binhHint && <span>{viewer.binhHint.position}/{viewer.binhHint.total}</span>}
      </button>
      <button type="button" className="btn-gold" id="btn-binh-submit" onClick={() => dispatch({ type: 'submit', cardIds: viewer.hand.map(card => card.id) })}>
        Báo binh xong
      </button>
    </>;
  }

  if (gs.gameId === 'cao') {
    return <>
      <span className="action-hint-mobile-hide" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>Chạm từng lá úp để nặn bài</span>
      <button type="button" className="btn-gold" id="btn-cao-reveal" title="Lật hết" onClick={controls.revealAll} disabled={controls.revealing}>Lật hết</button>
    </>;
  }

  if (gs.gameId === 'lieng' || gs.gameId === 'to' || gs.gameId === 'poker') {
    const { callCost, minRaise, maxRaise, raiseVal, canRaise, canAllIn } = selectBet(gs, viewer, raiseAmount);
    return <>
      <button type="button" className="btn-danger" id="btn-bet-fold" onClick={() => dispatch({ type: 'fold' })} disabled={!isMyTurn}>Úp bỏ</button>
      <button type="button" className="btn-ghost" id="btn-bet-call" onClick={() => dispatch({ type: 'call' })} disabled={!isMyTurn}>
        {callCost === 0 ? 'Xem bài' : `Theo (${formatChips(callCost)})`}
      </button>
      <div className="raise-group">
        <input type="range" className="min-w-0" id="raise-slider" aria-label="Mức tố" onChange={e => setRaiseAmount(e.currentTarget.valueAsNumber)} min={minRaise} max={maxRaise} step={gs.gameId === 'poker' ? 1 : gs.betAmount} value={raiseVal} disabled={!isMyTurn || !canRaise} />
        <span className="tabular-nums" id="raise-readout" style={{ fontSize: 13, color: 'var(--brass-bright)', minWidth: 62 }}>
          {canRaise ? '+' + formatChips(raiseVal) : '—'}
        </span>
      </div>
      <button type="button" className="btn-gold" id="btn-bet-raise" onClick={() => dispatch({ type: 'raise', amount: raiseVal })} disabled={!isMyTurn || !canRaise}>Tố</button>
      <button type="button" className="btn-emerald" id="btn-bet-allin" title={`Tất tay ${formatChips(viewer.chips)} chip`}
        onClick={() => dispatch({ type: 'allin' })} disabled={!isMyTurn || !canAllIn}>Tất tay</button>
    </>;
  }

  if (gs.gameId === 'xidach') {
    const { ev, minStand, canStand, canHit } = selectXiDachActions(viewer, isMyTurn);
    return <>
      <button type="button" className="btn-gold" id="btn-xd-hit" onClick={() => dispatch({ type: 'hit' })} disabled={!canHit}>Rút bài</button>
      <button type="button" className="btn-emerald" id="btn-xd-stand" onClick={() => dispatch({ type: 'stand' })} disabled={!canStand}>Dằn bài</button>
      {isMyTurn && !canStand && ev.type === 'normal' && <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>Cần ≥{minStand} điểm để dằn</span>}
    </>;
  }

  return null;
}
