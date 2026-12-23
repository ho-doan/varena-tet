import type { Card } from '../cards.ts';
import type { TienLenCombo } from '../gameTypes.ts';

// Estimate how many leads it takes to empty the remaining hand, without
// assuming anything about opponents' hidden cards. Suits don't affect leads.
export function rankPlayHints(
  hand: Card[], plays: TienLenCombo[], leads: TienLenCombo[], guard: boolean,
) {
  if (plays.length <= 1) return plays;
  // Reuse rank patterns even when the particular suit used to generate
  // a straight or pair is already gone. Each recursion removes real copies.
  const patterns = new Map<string, number[]>();
  for (const play of leads) {
    const ranks = play.cards.map(c => c.r);
    patterns.set(ranks.join(','), ranks);
  }
  const memo = new Map<string, number>();
  function turns(ranks: number[]): number {
    if (ranks.length <= 1) return ranks.length;
    const key = ranks.join(',');
    const cached = memo.get(key);
    if (cached != null) return cached;
    // Every partition has exactly one group containing the first card.
    let best = ranks.length;
    for (const group of patterns.values()) {
      if (group.length > ranks.length || !group.includes(ranks[0])) continue;
      const rest = ranks.slice();
      for (const rank of group) {
        const index = rest.indexOf(rank);
        if (index < 0) break;
        rest.splice(index, 1);
      }
      if (rest.length + group.length !== ranks.length) continue;
      best = Math.min(best, 1 + turns(rest));
      if (best === 1) break;
    }
    memo.set(key, best);
    return best;
  }

  // Equal-strength combinations use the same ranks. Keep one representative
  // after applying the table's legality checks, including the forced opener.
  const unique = new Map<string, TienLenCombo>();
  for (const play of plays) {
    const key = [play.type, play.length, play.highVal].join('/');
    if (!unique.has(key)) unique.set(key, play);
  }
  return [...unique.values()].map(play => ({
    play,
    cost: turns(hand.filter(c => !play.cards.includes(c)).map(c => c.r)),
  })).sort((a, b) => {
    if (!a.cost || !b.cost) return a.cost - b.cost;
    if (guard) {
      if (a.play.length === 1 && b.play.length === 1) return b.play.highVal - a.play.highVal;
      if (a.play.length === 1 || b.play.length === 1) return b.play.length - a.play.length;
    }
    return a.cost - b.cost || b.play.length - a.play.length || a.play.highVal - b.play.highVal;
  }).map(entry => entry.play);
}
