import { useState } from 'react';
import { formatCardText, RANK_LABEL, type Card, type Rank } from '../game/cards';
import { isCard, type Seat, type TableState } from '../game/gameTypes';
import { formatScore } from '../game/components/utils';
import { needsComparison, scoreDetail } from '../game/showdown';
import { bestHoldem } from '../game/engines/poker';
import { revealAtShowdown } from '../game/rules';
import { evaluateCaoHand } from '../game/engines/cao';
import { BINH_ROWS } from '../game/engines/binh';
import { evaluateLiengHand } from '../game/engines/lieng';
import { evaluatePokerHand, type PokerEval } from '../game/engines/shared';

const order = 'So loại bài trước, rồi so lần lượt các hạng từ trái sang phải.';
const rules = {
  cao: 'Ba Tây cao nhất. Cộng điểm lấy hàng đơn vị. A tính 1, 10 và J Q K tính 0. Bằng nút thì so lá cao nhất, sau đó so chất ♦ > ♥ > ♣ > ♠.',
  lieng: 'Sáp > Liêng > Ảnh > điểm. Nếu ngang nhau, so lá cao rồi so chất ♦ > ♥ > ♣ > ♠.',
  to: order + ' Nếu vẫn bằng, so chất lá cao nhất ♥ > ♦ > ♣ > ♠.',
  poker: 'Chọn 5 lá mạnh nhất từ bài riêng và bài chung. ' + order + ' Không xét chất.',
  binh: 'So từng chi tương ứng. Chi 1 ≥ chi 2 ≥ chi 3. ' + order,
  xidach: 'Mỗi nhà so với cái. Xì Bàng > Xì Dách > Ngũ Linh > bài thường > quắc. Cùng Ngũ Linh thì ít điểm hơn thắng. Bài đặc biệt thắng được nhân đôi.',
  phom: 'Ù đứng đầu, móm xếp sau người có phỏm. Cộng điểm bài rác, ít hơn xếp trước. Bằng điểm thì ưu tiên thứ tự chia bài.',
};

function Cards({ cards, highlight }: { cards: Card[]; highlight?: Card[] }) {
  return <span className="compare-cards">{cards.map(card =>
    <span key={card.id} data-highlight={highlight?.some(c => c.id === card.id)}
      data-red={card.s === 'H' || card.s === 'D'}>{formatCardText(card)}</span>)}</span>;
}

function handName(ev: PokerEval) {
  return ev.label + ' · ' + ev.kickers.map(n => RANK_LABEL[n as Rank]).join(' › ');
}

function BinhComparison({ game, viewerId }: { game: TableState; viewerId?: string }) {
  const { players, binhPairs } = game;
  const [leftId, setLeft] = useState(viewerId);
  const [rightId, setRight] = useState<string>();
  const left = players.find(p => p.id === leftId) ?? players[0];
  const right = players.find(p => p.id === rightId) ?? players.find(p => p !== left)!;
  const index = binhPairs?.findIndex(p => (p.first === left.id && p.second === right.id) ||
    (p.first === right.id && p.second === left.id)) ?? -1;
  const pair = binhPairs?.[index];
  if (!pair) return null;
  const foul = pair.rows && [left, right].find(seat => seat.chiEval?.isFoul);
  const sign = pair.first === left.id ? 1 : -1;
  const points = (n: number) => <strong className={n > 0 ? 'text-emerald-300' : n < 0 ? 'text-red-300' : 'text-amber-100'}>
    {formatScore(n)} chi
  </strong>;
  function picker(seat: Seat, other: Seat, select: (id: string) => void, swap: (id: string) => void) {
    return <select aria-label={seat === left ? 'Người tính chi' : 'Đối thủ'} value={seat.id} onChange={e => {
      if (e.target.value === other.id) swap(seat.id);
      select(e.target.value);
    }}>
      {players.map(p => <option key={p.id} value={p.id}>
        {players.some(other => other.id !== p.id && other.name === p.name) && `Ghế ${p.seat + 1} · `}
        {p.name}{p.id === viewerId ? ' (Bạn)' : ''}
      </option>)}
    </select>;
  }
  return <section className="binh-duel" aria-label="So từng chi">
    <div className="duel-line">
      {picker(left, right, setLeft, setRight)}
      <span>với</span>
      {picker(right, left, setRight, setLeft)}
    </div>
    {foul && <p className="text-red-300">{foul.name} binh lủng, thua cả 3 chi</p>}
    {pair.rows ? BINH_ROWS.map(({ name, key, start, end }, i) => {
      const hand = (seat: Seat) => <div>
        <small>{seat.chiEval?.[key].label}</small>
        <Cards cards={seat.hand.slice(start, end).filter(isCard)} />
      </div>;
      return <div className="duel-line" key={key}>
        {hand(left)}
        <div><small>{name}</small>{points(sign * pair.rows![i])}</div>
        {hand(right)}
      </div>;
    }) : <p>{game.chiComparisons?.[index]}</p>}
    {!!pair.sweep && <div>Sập cả 3 chi · {points(sign * pair.sweep)}</div>}
    <div className="mt-2 border-t border-amber-100/20 pt-2 wrap-anywhere" role="status">
      {left.name} so với {right.name} · {points(sign * pair.units)}
      <small>Tổng của {left.name} cả bàn · {formatScore(left.delta)} lộc</small>
    </div>
  </section>;
}

function Hand({ seat, game }: { seat: Seat; game: TableState }) {
  const cards = seat.hand.filter(isCard);
  if (seat.folded) return <small>Đã úp bỏ</small>;
  if (cards.length !== seat.hand.length || !revealAtShowdown(game, seat)) return <small>Bài úp</small>;
  const label = game.results?.find(r => r.playerId === seat.id)?.handLabel ?? '';
  if (game.gameId === 'binh' && seat.chiEval) {
    const { top, mid, isFoul } = seat.chiEval;
    const special = seat.special;
    const foul = mid.score < top.score ? 'Chi 2 yếu hơn chi 3' : 'Chi 1 yếu hơn chi 2';
    return <>
      {special ? <b>{special.name}</b> : isFoul && <b>Binh lủng · {foul}</b>}
      {BINH_ROWS.map(({ name, key, start, end }) => <div className="compare-line" key={key}>
        <small>{name} · {key === 'top' && special?.topLabel ? special.topLabel : handName(seat.chiEval![key])}</small>
        <Cards cards={cards.slice(start, end)} />
      </div>)}
    </>;
  }
  if (game.gameId === 'phom' || game.gameId === 'tala') {
    const melds = seat.melds ?? [];
    const used = new Set(melds.flat().map(c => c.id));
    return <>
      {melds.map((meld, i) => <div key={i} className="compare-line"><small>Phỏm {i + 1}</small><Cards cards={meld} /></div>)}
      <div className="compare-line"><small>{label.startsWith('Ù') ? label : !melds.length ? 'Móm' : 'Rác'} · {seat.deadwood} điểm</small>
        <Cards cards={cards.filter(c => !used.has(c.id))} /></div>
    </>;
  }
  let detail = label;
  let highlight: Card[] | undefined;
  if (game.gameId === 'cao' || game.gameId === 'lieng') {
    const ev = game.gameId === 'cao' ? evaluateCaoHand(cards) : evaluateLiengHand(cards);
    const values = cards.map(c => c.r === 14 ? 1 : c.r >= 10 ? 0 : c.r);
    const sum = values.reduce<number>((a, b) => a + b, 0);
    const tied = game.results?.some(row => row.playerId !== seat.id && row.handLabel === label);
    if (tied) highlight = [ev.highCard];
    detail = (ev.pts != null && ev.pts < 10 ? values.join(' + ') + ' = ' + sum + ' → ' : '') +
      ev.label + (tied ? ' · Lá so ' + formatCardText(ev.highCard) : '');
  } else if (game.gameId === 'poker') {
    const best = bestHoldem([...cards, ...(game.board ?? [])]);
    return <><div className="compare-line"><small>Bài riêng</small><Cards cards={cards} highlight={best.cards} /></div>
      <div className="compare-line"><small>{handName(best)}</small><Cards cards={best.cards} /></div></>;
  } else if (game.gameId === 'to') {
    const ev = evaluatePokerHand(cards);
    detail = handName(ev) + ' · Lá cao ' + formatCardText(ev.highCard);
  }
  return <div className="compare-line"><small>{detail}</small><Cards cards={cards} highlight={highlight} /></div>;
}

export function Showdown({ game, viewerId }: { game: TableState; viewerId?: string }) {
  const compare = needsComparison(game);
  const rule = game.gameId === 'tala' ? rules.phom : rules[game.gameId as keyof typeof rules];
  return <section id="round-breakdown" aria-label="Chi tiết kết quả" tabIndex={0}
    className="round-scroll absolute inset-[5%] z-10 mx-auto max-w-3xl overflow-y-auto overscroll-contain rounded-xl bg-[#41090bea] p-3 text-sm text-(--ink-primary) sm:p-5 [&_small]:block [&_small]:text-(--ink-secondary)">
    <p className="m-0 text-center font-semibold text-(--brass-bright)">{game.log}</p>
    {game.gameId === 'phom' && game.fishCard && <div className="compare-line">
      <strong>Cá {formatCardText(game.fishCard)}</strong>
      <Cards cards={game.players.flatMap(p => p.hand.filter(isCard)).filter(c => c.r === game.fishCard!.r)} />
    </div>}
    {!!game.binhPairs?.length && <BinhComparison game={game} viewerId={viewerId} />}
    {!!game.board?.length && <div className="compare-line"><strong>Bài chung</strong><Cards cards={game.board} /></div>}
    {game.results?.map(row => {
      const seat = game.players.find(p => p.id === row.playerId)!;
      return <section className="compare-hand result-row" key={seat.id} data-self={seat.id === viewerId}>
        <div className="flex items-center justify-between gap-2">
          <strong className="min-w-0 wrap-anywhere">{row.rank !== 99 && game.gameId !== 'xidach' && row.rank + '. '}{row.name}{seat.id === viewerId && ' · Bạn'}</strong>
          <strong className={row.delta > 0 ? 'text-emerald-300' : row.delta < 0 ? 'text-red-300' : ''}>{formatScore(row.delta)}</strong>
        </div>
        {compare ? <Hand game={game} seat={seat} /> : <small>{row.handLabel}</small>}
        {game.gameId === 'tienlen' && <>
          {seat.finishCards && <div className="compare-line"><small>Bộ về</small><Cards cards={seat.finishCards} /></div>}
          {seat.khap?.map(group => <div key={group[0].r} className="compare-line">
            <small>{group.length === 4 ? 'Tứ quý · 2 khạp' : 'Khạp'}</small><Cards cards={group} />
          </div>)}
          {!!seat.hand.length && <div className="compare-line"><small>Bài còn lại</small><Cards cards={seat.hand.filter(isCard)} /></div>}
        </>}
        <small className="score-detail">{scoreDetail(game, row)}</small>
      </section>;
    })}
    {!!game.settlements?.length && <div className="round-settlements mt-3">
      {game.settlements.map((line, i) => <div key={i}>{line}</div>)}
    </div>}
    {!!game.chiComparisons?.length && <details className="chi-details mt-3">
      <summary className="cursor-pointer font-semibold">Đối chiếu tất cả các cặp</summary>
      {game.chiComparisons.map((line, i) => <div key={i}>{line}</div>)}
    </details>}
    {rule && <p className="mb-0 text-xs text-(--ink-secondary)">{rule}</p>}
  </section>;
}
