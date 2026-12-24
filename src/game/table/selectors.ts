import { sortCardsBySuit, sortCardsTienLen } from '../cards.ts';
import type { Seat, TableState, Viewer } from '../gameTypes.ts';
import { activeEaten, findBestPhomPartition } from '../engines/phom.ts';
import { bestHoldem, pokerOptions } from '../engines/poker.ts';
import {
  canEatForPhom,
  evaluateCaoHand,
  evaluateLiengHand,
  evaluatePokerHand,
  evaluateXiDachHand,
} from '../engines.ts';

export function computeIsMyTurn(gs: TableState | null, viewer: Seat | null) {
  if (!gs || !viewer || gs.fourPairsWindow || gs.phase === 'gameover') return false;
  if (gs.gameId === 'binh' && gs.phase === 'arranging') return !viewer.submitted;
  if (gs.gameId === 'cao' && gs.phase === 'reveal') return !viewer.done;
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  return gs.currentTurn === viewerIdx;
}

export function tablePrompt(game: TableState, viewer?: Seat) {
  const flipping = game.gameId === 'cao' && game.phase === 'reveal';
  const arranging = game.gameId === 'binh' && game.phase === 'arranging';
  if (!flipping && !arranging) return game.log;
  if (viewer && computeIsMyTurn(game, viewer)) {
    if (arranging) return 'Xếp chi 1 ≥ chi 2 ≥ chi 3';
    const left = viewer.revealed?.filter(open => !open).length ?? viewer.hand.length;
    return left === 1 ? 'Lật lá cuối để so điểm' : `Chạm để lật ${left} lá hoặc chọn Lật hết`;
  }
  const waiting = game.players.filter(p => flipping ? !p.done : !p.submitted);
  const total = game.players.length;
  return `${total - waiting.length}/${total} đã ${flipping ? 'lật' : 'xếp'}` +
    (waiting.length === 1 ? ` · Chờ ${waiting[0].name}` : '');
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

export function selectHand(gs: TableState, viewer: Viewer, isMyTurn: boolean, grouped: boolean) {
  const myHand = viewer.hand;
  let displayHand = myHand;
  const meldGroups = new Map<string, number>();
  if (gs.gameId === 'phom' || gs.gameId === 'tala') {
    const { melds, deadwoodCards } = findBestPhomPartition(myHand, activeEaten(viewer));
    melds.forEach((meld, index) => meld.forEach(card => meldGroups.set(card.id, index + 1)));
    if (grouped) displayHand = [...melds.flat(), ...sortCardsBySuit(deadwoodCards)];
  }
  if (gs.gameId === 'tienlen' || gs.gameId === 'sam') {
    displayHand = grouped ? sortCardsBySuit(myHand) : sortCardsTienLen(myHand);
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
  }
  return { displayHand, handSummary, meldGroups };
}
