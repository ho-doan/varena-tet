import { sortCardsBySuit, sortCardsTienLen } from '../cards.ts';
import type { Seat, TableState, Viewer } from '../gameTypes.ts';
import { activeEaten } from '../engines/phom.ts';
import { bestHoldem, pokerOptions } from '../engines/poker.ts';
import {
  canEatForPhom,
  evaluateCaoHand,
  evaluateLiengHand,
  evaluatePokerHand,
  evaluateXiDachHand,
} from '../engines.ts';

export function computeIsMyTurn(gs: TableState | null, viewer: Seat | null) {
  if (!gs || !viewer || gs.phase === 'gameover') return false;
  if (gs.gameId === 'binh' && gs.phase === 'arranging') return !viewer.submitted;
  if (gs.gameId === 'cao' && gs.phase === 'reveal') return !viewer.done;
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  return gs.currentTurn === viewerIdx;
}

export function selectPhomActions(gs: TableState, viewer: Viewer, selectedCount: number) {
  const isMyTurn = (gs.gameId === 'phom' || gs.gameId === 'tala') && computeIsMyTurn(gs, viewer);
  const canDraw = isMyTurn && gs.turnStep === 'draw_or_eat';
  const canEat = canDraw && canEatForPhom(viewer.hand, gs.lastDiscard?.card ?? null, activeEaten(viewer));
  const canDiscard = isMyTurn && gs.turnStep === 'discard' && selectedCount === 1;
  return { canDraw, canEat, canDiscard };
}

export function selectBet(gs: TableState, viewer: Viewer, raiseAmount: number) {
  if (gs.gameId === 'poker') {
    const { call, minRaise, maxRaise, canAllIn } = pokerOptions(gs, viewer);
    return {
      callCost: Math.min(call, viewer.chips), minRaise, maxRaise: Math.max(minRaise, maxRaise),
      raiseVal: Math.max(minRaise, Math.min(maxRaise, raiseAmount)), canRaise: maxRaise >= minRaise, canAllIn,
    };
  }
  const callCost = gs.gameId === 'to'
    ? Math.max(0, (gs.currentBet ?? 0) - (viewer.roundBet || 0))
    : Math.max(0, (gs.currentBet ?? 0) - (viewer.bet || 0));
  const maxRaise = Math.max(gs.betAmount, Math.min(viewer.chips, gs.betAmount * 8));
  const raiseVal = Math.max(gs.betAmount, Math.min(maxRaise, raiseAmount || gs.betAmount));
  return { callCost, maxRaise, raiseVal, minRaise: gs.betAmount, canRaise: viewer.chips > callCost, canAllIn: viewer.chips > 0 };
}

export function selectXiDachActions(viewer: Viewer, isMyTurn: boolean) {
  const ev = evaluateXiDachHand(viewer.hand);
  const minStand = viewer.isDealer ? 15 : 16;
  const canStand = isMyTurn && (ev.type !== 'normal' || ev.score >= minStand);
  const canHit = isMyTurn && ev.type !== 'bust' && ev.type !== 'xibang' && ev.type !== 'xidach' && viewer.hand.length < 5;
  return { ev, minStand, canStand, canHit };
}

export function selectHand(gs: TableState, viewer: Viewer, isMyTurn: boolean, sortBySuit: boolean) {
  const myHand = viewer.hand;
  let displayHand = myHand;
  if (gs.gameId === 'tienlen' || gs.gameId === 'sam') {
    displayHand = sortBySuit ? sortCardsBySuit(myHand) : sortCardsTienLen(myHand);
  }

  let handSummary = '';
  if (gs.gameId === 'lieng' && myHand.length === 3) {
    handSummary = evaluateLiengHand(myHand).label;
  } else if (gs.gameId === 'cao' && myHand.length === 3 && viewer.revealed?.every(Boolean)) {
    handSummary = evaluateCaoHand(myHand).label;
  } else if (gs.gameId === 'poker') {
    handSummary = viewer.folded ? 'Đã úp bỏ' : bestHoldem([...myHand, ...gs.board!]).label;
  } else if (gs.gameId === 'to' && myHand.length >= 2) {
    handSummary = evaluatePokerHand(myHand).label;
  } else if (gs.gameId === 'xidach' && myHand.length >= 2) {
    handSummary = evaluateXiDachHand(myHand).label;
  } else if (gs.gameId === 'sam' && gs.phase === 'playing') {
    const next = gs.players[(viewer.seat + 1) % gs.players.length];
    handSummary = isMyTurn && !next.passed && next.hand.length === 1 ? 'Nhà sau còn 1 lá' : '';
  } else if (gs.gameId === 'cate') {
    handSummary = viewer.statusText || '0 tùng';
  } else if (gs.gameId === 'phom' || gs.gameId === 'tala') {
    handSummary = gs.turnStep === 'send' && isMyTurn ? 'Gửi bài hoặc kết thúc lượt'
      : gs.turnStep === 'draw_or_eat' && isMyTurn
      ? 'Hãy bốc bài hoặc ăn bài'
      : gs.turnStep === 'discard' && isMyTurn ? 'Chọn 1 lá rác để đánh' : '';
  }
  return { displayHand, handSummary };
}
