import { formatChips } from '../../game/components/utils';
import { selectBet, selectPhomActions, selectXiDachActions } from '../../game/table/selectors';
import type { TableFrame } from '../../game/table/TableSession';
import type { HandControls } from './useHandControls';
import { canInterruptTienLen, classifyTienLenCombo, findFourPairsInterrupt } from '../../game/engines/tienlen';
import { pigUnits } from '../../game/engines/tienlenRules';
import { talaSends } from '../../game/engines/phom';
import { formatCardText } from '../../game/cards';
import { canPlayCate } from '../../game/engines/cate';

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

  if (controls.queueable && selected.length && !(gs.gameId === 'tienlen' && selected.length === 8 &&
      canInterruptTienLen(gs, viewer.seat, classifyTienLenCombo(viewer.hand.filter(c => selected.includes(c.id)))))) {
    return <>
      <span className="queued-hint">Tự đánh {selected.length} lá khi đến lượt nếu hợp lệ</span>
      <button type="button" id="btn-cancel-queue" className="btn-ghost" onClick={controls.cancelQueue}>Hủy chọn</button>
    </>;
  }

  if (gs.gameId === 'sam' && gs.phase === 'declaring') {
    if (!isMyTurn) return <span>{gs.log}</span>;
    return <>
      <button type="button" id="btn-sam-declare" className="btn-gold" onClick={() => dispatch({ type: 'declare_sam' })}>Báo Sâm</button>
      <button type="button" id="btn-sam-skip" className="btn-ghost" onClick={() => dispatch({ type: 'skip_sam' })}>Không báo</button>
    </>;
  }

  if (gs.gameId === 'tienlen' || gs.gameId === 'sam') {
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
    const interrupt = gs.gameId === 'tienlen' && !isMyTurn && findFourPairsInterrupt(gs, viewer);
    const canPlay = isMyTurn || (gs.gameId === 'tienlen' && selected.length === 8 &&
      canInterruptTienLen(gs, viewer.seat, classifyTienLenCombo(viewer.hand.filter(c => selected.includes(c.id)))));
    const catching = gs.gameId === 'sam' && gs.samCaller != null && gs.samCaller !== viewer.seat;
    if (interrupt && !selected.length) {
      return <button type="button" className="btn-gold" onClick={() =>
        dispatch({ type: 'play', cardIds: interrupt.cards.map(c => c.id) })}>Chặt ngay · 4 đôi thông</button>;
    }
    return <>
      <button type="button" className="btn-gold" id="btn-tl-play" onClick={() => dispatch({ type: 'play', cardIds: selected })} disabled={!canPlay || selected.length === 0}>
        <span className="lbl-full">{catching ? 'Bắt Sâm' : 'Đánh bài'} ({selected.length})</span>
        <span className="lbl-short">{catching ? 'Bắt Sâm' : 'Đánh'} ({selected.length})</span>
      </button>
      <button type="button" className="btn-ghost" id="btn-tl-pass" title="Bỏ lượt" onClick={() => dispatch({ type: 'pass' })} disabled={!isMyTurn || !gs.lastCombo}>Nhường nha</button>
      <button type="button" className="btn-emerald" id="btn-tl-hint" onClick={controls.hint} disabled={!isMyTurn}>Gợi ý</button>
      <button type="button" className="btn-ghost" id="btn-tl-sort" onClick={controls.sort}>
        <span className="lbl-full">{bySuit ? 'Xếp theo số' : 'Xếp theo chất'}</span>
        <span className="lbl-short">{bySuit ? 'Xếp số' : 'Xếp chất'}</span>
      </button>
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
    const chot = gs.gameId === 'tala' && gs.lastDiscard && gs.players[gs.lastDiscard.fromIndex].discardCount === 4;
    const lay = gs.gameId === 'tala' && viewer.discardCount === 3;
    return <>
      <button type="button" className="btn-emerald" id="btn-phom-eat" onClick={() => dispatch({ type: 'eat' })} disabled={!canEat}>
        {chot ? 'Lụm chốt' : 'Lụm'}{gs.phomProgressive && canEat ? ` ×${(viewer.eaten?.length ?? 0) + 1}` : ''}
      </button>
      <button type="button" className="btn-ghost" id="btn-phom-draw" title="Bốc nọc" onClick={() => dispatch({ type: 'draw' })} disabled={!canDraw}>Bốc hên</button>
      <button type="button" className="btn-gold" id="btn-phom-discard" onClick={() => dispatch({ type: 'discard', cardId: selected[0] })} disabled={!canDiscard}>
        <span className="lbl-full">{lay ? 'Đánh chốt và hạ' : 'Đánh lá đã chọn'}</span>
        <span className="lbl-short">{lay ? 'Đánh chốt' : 'Đánh bài'}</span>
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
      <button type="button" className="btn-gold" id="btn-cao-reveal" title="Lật hết" onClick={controls.revealAll} disabled={viewer.done || controls.revealing}>Lật hết, chơi luôn!</button>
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
        <input type="range" id="raise-slider" aria-label="Mức tố" onChange={e => setRaiseAmount(e.currentTarget.valueAsNumber)} min={minRaise} max={maxRaise} step={gs.gameId === 'poker' ? 1 : gs.betAmount} value={raiseVal} disabled={!isMyTurn || !canRaise} />
        <span className="tabular-nums" id="raise-readout" style={{ fontSize: 13, color: 'var(--brass-bright)', minWidth: 62 }}>
          {gs.gameId === 'poker' ? canRaise ? '+' + formatChips(raiseVal) : '—' : formatChips(raiseVal)}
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
