import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeck, type Card } from '../src/game/cards.ts';
import {
  classifyTienLenCombo, evaluateCaoHand, evaluateLiengHand, evaluatePokerHand,
  evaluateXiDachHand, isPhomMeld,
} from '../src/game/engines.ts';

const deck = createDeck();

function enumerate(size: number, visit: (hand: Card[]) => void) {
  const hand: Card[] = [];
  function deal(start: number) {
    if (hand.length === size) return visit(hand);
    for (let i = start; i <= deck.length - (size - hand.length); i++) {
      hand.push(deck[i]);
      deal(i + 1);
      hand.pop();
    }
  }
  deal(0);
}

test('All 22,100 three-card hands for Cào, Liêng, Tiến Lên and Phỏm', () => {
  const lieng = [0, 0, 0, 0];
  let faces = 0, triples = 0, straights = 0, melds = 0;
  enumerate(3, cards => {
    const expected = cards.reduce((n, c) => n + (c.r === 14 ? 1 : Math.min(10, c.r)), 0) % 10;
    const cao = evaluateCaoHand(cards);
    const ev = evaluateLiengHand(cards);
    if (cao.isBaTay) faces++;
    else assert.equal(cao.pts, expected);
    lieng[ev.cat]++;
    if (ev.cat === 0) assert.equal(ev.pts, expected);
    const type = classifyTienLenCombo(cards)?.type;
    if (type === 'triple') triples++;
    if (type === 'straight') straights++;
    if (isPhomMeld(cards)) melds++;
  });
  assert.equal(faces, 220); // choose 3 from 12 face cards
  assert.deepEqual(lieng, [21136, 144, 768, 52]);
  assert.equal(triples, 13 * 4);
  assert.equal(straights, 10 * 4 ** 3);
  assert.equal(melds, 13 * 4 + 12 * 4);
});

test('All 2,598,960 five-card hands for Xì Tố and Mậu Binh produce 7,462 distinct strengths', () => {
  const histogram = Array<number>(9).fill(0);
  const scores = new Set<number>();
  enumerate(5, cards => {
    const result = evaluatePokerHand(cards);
    histogram[result.cat]++;
    scores.add(result.score);
  });
  assert.deepEqual(histogram, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  assert.equal(scores.size, 7462);
});

test('Xì Dách: every 2–5 card hand respects natural hands, aces and Ngũ Linh', () => {
  let count = 0;
  for (const size of [2, 3, 4, 5]) enumerate(size, cards => {
    count++;
    const result = evaluateXiDachHand(cards);
    let low = 0, aces = 0;
    for (const c of cards) {
      low += c.r === 14 ? 1 : Math.min(10, c.r);
      if (c.r === 14) aces++;
    }
    if (size === 2 && aces === 2) return assert.equal(result.type, 'xibang');
    if (size === 2 && aces === 1 && low === 11) return assert.equal(result.type, 'xidach');
    if (low > 21) return assert.equal(result.type, 'bust');
    assert.equal(result.type, size === 5 ? 'ngulinh' : 'normal');
    let best = low;
    // Starting with every ace worth 1, select how many count as 10 or 11.
    if (size < 5) {
      for (let tens = 0; tens <= aces; tens++) {
        for (let elevens = 0; elevens + tens <= aces; elevens++) {
          const value = low + tens * 9 + elevens * 10;
          if (value <= 21) best = Math.max(best, value);
        }
      }
    }
    assert.equal(result.score, best);
  });
  assert.equal(count, 2893111);
});
