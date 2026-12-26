import { SUITS, SUIT_COLOR, SUIT_SYMBOL, tlRankValue, type Card } from '../cards.ts';
import { groupByRank } from './shared.ts';

export interface TienLenRules {
  allowInstantWin: boolean;
  doublePigChop: boolean;
  forbidLastPig: boolean;
  payout: 'rank' | 'winner' | 'cards';
  threeSpades: boolean;
  declarePigs: boolean;
  catchPigs: boolean;
  countKhap: boolean;
  pigScoring: 'color' | 'suit';
}

export function normalizeTienLenRules(value?: unknown): TienLenRules {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    allowInstantWin: data.allowInstantWin !== false,
    doublePigChop: data.doublePigChop === true,
    forbidLastPig: data.forbidLastPig === true,
    payout: data.payout === 'winner' || data.payout === 'cards' ? data.payout : 'rank',
    threeSpades: data.threeSpades === true,
    declarePigs: data.declarePigs === true,
    catchPigs: data.catchPigs === true && data.declarePigs !== true,
    countKhap: data.countKhap === true,
    pigScoring: data.pigScoring === 'suit' ? 'suit' : 'color',
  };
}

// Keep at least one non-pig until the last 2 is gone, so the next lead cannot deadlock.
export function blocksLastPig(hand: Card[], cards: Card[], rules?: TienLenRules) {
  return !!rules?.forbidLastPig && cards.length > 0 && hand.some(c => c.r === 2) &&
    hand.every(c => c.r === 2 || cards.some(played => played.id === c.id));
}

export function dealKhap(hand: Card[]) {
  return [...groupByRank(hand).values()].filter(group => group.length >= 3)
    .sort((a, b) => tlRankValue(b[0].r) - tlRankValue(a[0].r));
}

export function khapUnits(groups: Card[][] = []) {
  return groups.reduce((total, group) => total + group.length - 2, 0);
}

export function pigOptions(rules: TienLenRules) {
  return rules.pigScoring === 'suit'
    ? SUITS.map((id, i) => ({ id, label: '2' + SUIT_SYMBOL[id], units: i + 1, max: 1 }))
    : [{ id: 'black', label: 'đen', units: 1, max: 2 }, { id: 'red', label: 'đỏ', units: 2, max: 2 }];
}

export function pigKind(card: Card, rules: TienLenRules) {
  return rules.pigScoring === 'suit' ? card.s : SUIT_COLOR[card.s];
}

export function evaluatePigGuess(guess: string[], rules: TienLenRules, hand: Card[]) {
  const limit = rules.payout === 'cards' ? 4 : Math.min(4, hand.length);
  if (!Array.isArray(guess) || !guess.length || guess.length > limit) return null;
  let units = 0;
  let matched = true;
  let total = 0;
  const labels = [];
  for (const option of pigOptions(rules)) {
    const count = guess.filter(id => id === option.id).length;
    if (!count) continue;
    if (count > option.max) return null;
    total += count;
    units += count * option.units;
    labels.push(option.max === 1 ? option.label : count + ' heo ' + option.label);
    if (hand.filter(c => c.r === 2 && pigKind(c, rules) === option.id).length < count) matched = false;
  }
  return total === guess.length ? { units, matched, label: labels.join(' + ') } : null;
}

export function pigUnits(hand: Card[], rules: TienLenRules) {
  const options = pigOptions(rules);
  return hand.reduce((sum, card) => sum + (card.r === 2 ? options.find(o => o.id === pigKind(card, rules))!.units : 0), 0);
}
