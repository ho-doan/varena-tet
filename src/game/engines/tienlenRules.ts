import type { Card } from '../cards.ts';
import { cardCountsByRank } from './shared.ts';

export interface TienLenRules {
  allowInstantWin: boolean;
  doublePigChop: boolean;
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
    payout: data.payout === 'winner' || data.payout === 'cards' ? data.payout : 'rank',
    threeSpades: data.threeSpades === true,
    declarePigs: data.declarePigs === true,
    catchPigs: data.catchPigs === true,
    countKhap: data.countKhap === true,
    pigScoring: data.pigScoring === 'suit' ? 'suit' : 'color',
  };
}

export function countKhap(hand: Card[]) {
  let total = 0;
  for (const count of cardCountsByRank(hand).values()) {
    if (count >= 3) total += count - 2;
  }
  return total;
}

export function pigUnits(hand: Card[], rules: TienLenRules) {
  const rates = rules.pigScoring === 'suit' ? { S: 1, C: 2, D: 3, H: 4 } : { S: 1, C: 1, D: 2, H: 2 };
  return hand.reduce((sum, card) => sum + (card.r === 2 ? rates[card.s] : 0), 0);
}
