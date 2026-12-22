/**
 * Shared state helpers and 5-card poker hand evaluator used across game engines.
 */

import type { TableState, Viewer } from '../gameTypes.ts';
import type { Card, Rank } from '../cards.ts';
import { suitValue, stdCardValue, RANK_LABEL } from '../cards.ts';

export function findPlayerIndex(state: TableState, playerId: string) {
  return state.players.findIndex((p) => p.id === playerId);
}

export function activePlayerCount(state: TableState) {
  return state.players.filter((p) => !p.folded && !p.finishedRank).length;
}

export function nextIndex(len: number, from: number, predicate?: (index: number) => boolean) {
  for (let i = 1; i <= len; i++) {
    const idx = (from + i) % len;
    if (!predicate || predicate(idx)) return idx;
  }
  return from;
}

export function removeCardsByIds(hand: Card[], ids: string[]) {
  const idSet = new Set(ids);
  const removed = [];
  const remaining = [];
  for (const c of hand) {
    if (idSet.has(c.id)) {
      removed.push(c);
      idSet.delete(c.id);
    } else {
      remaining.push(c);
    }
  }
  return { removed, remaining };
}

export function cardCountsByRank(cards: Card[]) {
  const map = new Map<Rank, number>();
  for (const c of cards) {
    map.set(c.r, (map.get(c.r) || 0) + 1);
  }
  return map;
}

export function groupByRank(cards: Card[]) {
  const map = new Map<Rank, Card[]>();
  for (const c of cards) {
    if (!map.has(c.r)) map.set(c.r, []);
    map.get(c.r)!.push(c);
  }
  return map;
}

export function evaluatePokerHand(cards: Card[]) {
  const n = cards.length;
  const sorted = cards.slice().sort((a, b) => b.r - a.r || suitValue(b.s) - suitValue(a.s));
  const ranks = sorted.map((c) => c.r);
  const suits = sorted.map((c) => c.s);
  const counts = cardCountsByRank(sorted);
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const isFlush = n === 5 && suits.every((s) => s === suits[0]);
  let isStraight = false;
  let straightHigh = 0;
  if (n === 5 && counts.size === 5) {
    if (ranks[0] - ranks[4] === 4) {
      isStraight = true;
      straightHigh = ranks[0];
    } else if (ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  let cat = 0;
  let label = 'Mậu thầu';
  let kickers: number[] = ranks;

  if (isStraight && isFlush) {
    cat = 8;
    label = straightHigh === 14 ? 'Thùng phá sảnh lớn' : 'Thùng phá sảnh';
    kickers = [straightHigh];
  } else if (groups[0][1] === 4) {
    cat = 7;
    label = `Tứ quý ${RANK_LABEL[groups[0][0]]}`;
    kickers = [groups[0][0], groups[1]?.[0] || 0];
  } else if (n === 5 && groups[0][1] === 3 && groups[1][1] === 2) {
    cat = 6;
    label = `Cù lũ ${RANK_LABEL[groups[0][0]]}`;
    kickers = [groups[0][0], groups[1][0]];
  } else if (isFlush) {
    cat = 5;
    label = 'Thùng';
    kickers = ranks;
  } else if (isStraight) {
    cat = 4;
    label = 'Sảnh';
    kickers = [straightHigh];
  } else if (groups[0][1] === 3) {
    cat = 3;
    label = `Sám cô ${RANK_LABEL[groups[0][0]]}`;
    kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])];
  } else if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
    cat = 2;
    const p1 = groups[0][0];
    const p2 = groups[1][0];
    label = `Thú ${RANK_LABEL[p1]}–${RANK_LABEL[p2]}`;
    kickers = [p1, p2, groups[2]?.[0] || 0];
  } else if (groups[0][1] === 2) {
    cat = 1;
    label = `Đôi ${RANK_LABEL[groups[0][0]]}`;
    kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])];
  } else {
    cat = 0;
    label = `Mậu thầu ${RANK_LABEL[ranks[0]]}`;
  }

  // Numerical score for fast comparison (padded 5 kickers)
  let score = cat * 1e10;
  for (let i = 0; i < 5; i++) {
    score += (kickers[i] || 0) * Math.pow(15, 4 - i);
  }
  return { cat, label, kickers, score, highCard: sorted[0] };
}

export type PokerEval = ReturnType<typeof evaluatePokerHand>;

export function comparePokerEval(a: PokerEval, b: PokerEval, tieBySuit = false) {
  if (a.score !== b.score) return a.score > b.score ? 1 : -1;
  if (tieBySuit && a.highCard && b.highCard) {
    return stdCardValue(a.highCard) - stdCardValue(b.highCard);
  }
  return 0;
}

/**
 * Distributes main pot and side pots across tiered stakes so short-stack all-ins
 * can only win up to what they contributed against each opponent. Guaranteed zero-sum.
 */
export function distributeSidePots<T>(
  players: (Viewer & { bet: number; folded: boolean })[],
  evalFn: (cards: Card[]) => T,
  compareFn: (a: T, b: T) => number,
) {
  const contribs = players.map((p) => Math.max(0, Number(p.bet) || 0));
  const levels = Array.from(new Set(contribs.filter((v) => v > 0))).sort((a, b) => a - b);
  const evals = players.map((p) => (p.folded ? null : evalFn(p.hand)));
  const winnings = new Array<number>(players.length).fill(0);

  const settlements: string[] = [];
  let prev = 0;
  for (const level of levels) {
    const slice = level - prev;
    let potChunk = 0;
    const eligible = [];
    for (let i = 0; i < players.length; i++) {
      if (contribs[i] >= level) {
        potChunk += slice;
        if (!players[i].folded) eligible.push(i);
      } else if (contribs[i] > prev) {
        potChunk += contribs[i] - prev;
      }
    }
    prev = level;
    if (potChunk <= 0 || eligible.length === 0) continue;

    let best = [eligible[0]];
    for (let k = 1; k < eligible.length; k++) {
      const idx = eligible[k];
      const cmp = compareFn(evals[idx]!, evals[best[0]]!);
      if (cmp > 0) best = [idx];
      else if (cmp === 0) best.push(idx);
    }
    const share = Math.floor(potChunk / best.length);
    const rem = potChunk - share * best.length;
    const label = slice === potChunk ? 'Hoàn lại' : settlements.length ? 'Pot phụ ' + settlements.length : 'Pot chính';
    settlements.push(`${label} · ${potChunk} lộc → ${best.map(i => players[i].name).join(', ')}`);
    best.forEach((idx, bi) => {
      winnings[idx] += share + (bi === 0 ? rem : 0);
    });
  }

  for (let i = 0; i < players.length; i++) {
    if (winnings[i] > 0) {
      players[i].chips += winnings[i];
      players[i].delta += winnings[i];
    }
  }
  return { winnings, evals, settlements };
}
