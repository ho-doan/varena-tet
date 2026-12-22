import { formatChips } from '../../game/components/utils';
import { selectBet, selectPhomActions, selectXiDachActions } from '../../game/table/selectors';
import type { TableFrame } from '../../game/table/TableSession';
import type { HandControls } from './useHandControls';
import { canInterruptTienLen, classifyTienLenCombo, findFourPairsInterrupt } from '../../game/engines/tienlen';
import { pigUnits } from '../../game/engines/tienlenRules';

export function ActionBar({ frame, controls, replay }: {
  frame: TableFrame;
  controls: HandControls;
  replay?: () => void;
}) {
  const { game: gs, viewer, isMyTurn, ctx } = frame;
  const { dispatchPlayerAction: dispatch, showEndModal } = ctx;
  const { selected, bySuit, raiseAmount, setRaiseAmount } = controls;
  if (gs.phase === 'gameover') {
    return <>
      <span style={{ color: 'var(--ink-secondary)', fontSize: 13.5 }}>{gs.log}</span>
      <button type="button" className="btn-ghost btn-sm" id="btn-show-summary" onClick={showEndModal}>Xem bảng điểm</button>
      {replay && <button type="button" className="btn-gold btn-sm" id="btn-bar-redeal" onClick={replay}>Ván mới</button>}
    </>;
  }

  if (gs.gameId === 'tienlen') {
    if (gs.phase === 'declaring' || gs.phase === 'catching') {
      if (!isMyTurn) return <span>{gs.log}</span>;
      const units = pigUnits(viewer.hand, gs.tienLenRules!);
      return <>
        {gs.phase === 'declaring'
          ? <button type="button" id="btn-tl-declare" className="btn-gold" disabled={!units} onClick={() => dispatch({ type: 'declare_pigs' })}>
              {units ? `Khai heo (−${formatChips(units * gs.betAmount)})` : 'Không có heo'}
            </button>
          : gs.players.filter(p => p.id !== viewer.id && gs.pigTargets?.includes(p.id)).map(p =>
              <button key={p.id} type="button" data-catch={p.id} className="btn-gold" onClick={() => dispatch({ type: 'catch_pigs', targetId: p.id })}>
                Bắt <span className="tl-catch-name">{p.name}</span>
              </button>)}
        <button type="button" id="btn-tl-skip" className="btn-ghost" onClick={() => dispatch({ type: 'skip_pigs' })}>Bỏ qua</button>
      </>;
    }
    const interrupt = !isMyTurn && findFourPairsInterrupt(gs, viewer);
    const canPlay = isMyTurn || (selected.length === 8 &&
      canInterruptTienLen(gs, viewer.seat, classifyTienLenCombo(viewer.hand.filter(c => selected.includes(c.id)))));
    if (interrupt && !selected.length) {
      return <button type="button" className="btn-gold" onClick={() =>
        dispatch({ type: 'play', cardIds: interrupt.cards.map(c => c.id) })}>Chặt ngay · 4 đôi thông</button>;
    }
    return <>
      <button type="button" className="btn-gold" id="btn-tl-play" onClick={() => dispatch({ type: 'play', cardIds: selected })} disabled={!canPlay || selected.length === 0}>
        <span className="lbl-full">Đánh bài ({selected.length})</span>
        <span className="lbl-short">Đánh ({selected.length})</span>
      </button>
      <button type="button" className="btn-ghost" id="btn-tl-pass" onClick={() => dispatch({ type: 'pass' })} disabled={!isMyTurn || !gs.lastCombo}>Bỏ lượt</button>
      <button type="button" className="btn-emerald" id="btn-tl-hint" onClick={controls.hint} disabled={!isMyTurn}>Gợi ý</button>
      <button type="button" className="btn-ghost" id="btn-tl-sort" onClick={controls.sort}>
        <span className="lbl-full">{bySuit ? 'Xếp theo số' : 'Xếp theo chất'}</span>
        <span className="lbl-short">{bySuit ? 'Xếp số' : 'Xếp chất'}</span>
      </button>
    </>;
  }

  if (gs.gameId === 'phom') {
    const { canDraw, canEat, canDiscard } = selectPhomActions(gs, viewer, selected.length);
    return <>
      <button type="button" className="btn-emerald" id="btn-phom-eat" onClick={() => dispatch({ type: 'eat' })} disabled={!canEat}>Ăn bài</button>
      <button type="button" className="btn-ghost" id="btn-phom-draw" onClick={() => dispatch({ type: 'draw' })} disabled={!canDraw}>Bốc nọc</button>
      <button type="button" className="btn-gold" id="btn-phom-discard" onClick={() => dispatch({ type: 'discard', cardId: selected[0] })} disabled={!canDiscard}>
        <span className="lbl-full">Đánh lá đã chọn</span>
        <span className="lbl-short">Đánh bài</span>
      </button>
    </>;
  }

  if (gs.gameId === 'binh') {
    return <>
      <button type="button" className="btn-emerald" id="btn-binh-auto" onClick={() => dispatch({ type: 'auto' })} disabled={viewer.submitted}>
        <span className="lbl-full">Tự xếp gợi ý</span>
        <span className="lbl-short">Tự xếp</span>
      </button>
      <button type="button" className="btn-gold" id="btn-binh-submit" onClick={() => dispatch({ type: 'submit', cardIds: viewer.hand.map(card => card.id) })} disabled={viewer.submitted}>
        {viewer.submitted ? 'Đã báo binh…' : 'Báo binh xong'}
      </button>
    </>;
  }

  if (gs.gameId === 'cao') {
    return <>
      <span className="action-hint-mobile-hide" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>Chạm từng lá úp để nặn bài</span>
      <button type="button" className="btn-gold" id="btn-cao-reveal" onClick={controls.revealAll} disabled={viewer.done || controls.revealing}>Lật hết</button>
    </>;
  }

  if (gs.gameId === 'lieng' || gs.gameId === 'to') {
    const { callCost, maxRaise, raiseVal } = selectBet(gs, viewer, raiseAmount);
    return <>
      <button type="button" className="btn-danger" id="btn-bet-fold" onClick={() => dispatch({ type: 'fold' })} disabled={!isMyTurn}>Úp bỏ</button>
      <button type="button" className="btn-ghost" id="btn-bet-call" onClick={() => dispatch({ type: 'call' })} disabled={!isMyTurn}>
        {callCost === 0 ? 'Xem bài' : `Theo (${formatChips(callCost)})`}
      </button>
      <div className="raise-group">
        <input type="range" id="raise-slider" aria-label="Mức tố" onChange={e => setRaiseAmount(e.currentTarget.valueAsNumber)} min={gs.betAmount} max={maxRaise} step={gs.betAmount} value={raiseVal} disabled={!isMyTurn || viewer.chips <= callCost} />
        <span className="tabular-nums" id="raise-readout" style={{ fontSize: 13, color: 'var(--brass-bright)', minWidth: 62 }}>{formatChips(raiseVal)}</span>
      </div>
      <button type="button" className="btn-gold" id="btn-bet-raise" onClick={() => dispatch({ type: 'raise', amount: raiseVal })} disabled={!isMyTurn || viewer.chips <= callCost}>Tố</button>
      <button type="button" className="btn-emerald" id="btn-bet-allin" onClick={() => dispatch({ type: 'allin' })} disabled={!isMyTurn || viewer.chips <= 0}>Tất tay</button>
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
