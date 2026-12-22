import { formatCardText, RANK_LABEL, type Card, type Rank } from '../game/cards';
import { isCard, type Seat, type TableState } from '../game/gameTypes';
import { formatScore } from '../game/components/utils';
import { needsComparison, scoreDetail } from '../game/showdown';
import { showPokerHand } from '../game/engines/poker';
import { evaluateCaoHand } from '../game/engines/cao';
import { evaluateLiengHand } from '../game/engines/lieng';
import { bestHoldem } from '../game/engines/poker';
import { evaluatePokerHand, type PokerEval } from '../game/engines/shared';

const order = 'So loại bài trước, rồi so lần lượt các hạng từ trái sang phải.';
const rules = {
  cao: 'Ba Tây cao nhất. Cộng điểm lấy hàng đơn vị. A tính 1, 10 và J Q K tính 0. Bằng nút thì so lá cao nhất, sau đó so chất ♦ > ♥ > ♣ > ♠.',
  lieng: 'Sáp > Liêng > Ảnh > điểm. Nếu ngang nhau, so lá cao rồi so chất ♦ > ♥ > ♣ > ♠.',
  to: order + ' Nếu vẫn bằng, so chất lá cao nhất ♥ > ♦ > ♣ > ♠.',
  poker: 'Chọn 5 lá mạnh nhất từ bài riêng và bài chung. ' + order + ' Không xét chất.',
  binh: 'So từng chi tương ứng. Chi cuối phải mạnh ít nhất bằng chi giữa, chi giữa ít nhất bằng chi đầu. ' + order,
  xidach: 'Mỗi nhà so với cái. Xì Bàng > Xì Dách > Ngũ Linh > bài thường > quắc. Cùng Ngũ Linh thì ít điểm hơn thắng. Bài đặc biệt thắng được nhân đôi.',
  phom: 'Ù đứng đầu, móm xếp sau người có phỏm. Cộng điểm bài rác, ít hơn xếp trước. Bằng điểm thì ưu tiên thứ tự chia bài.',
};

function Cards({ cards }: { cards: Card[] }) {
  return <span className="compare-cards">{cards.map(card =>
    <span key={card.id} data-red={card.s === 'H' || card.s === 'D'}>{formatCardText(card)}</span>)}</span>;
}

function handName(ev: PokerEval) {
  return ev.label + ' · ' + ev.kickers.map(n => RANK_LABEL[n as Rank]).join(' › ');
}

function Hand({ seat, game }: { seat: Seat; game: TableState }) {
  const cards = seat.hand.filter(isCard);
  if (seat.folded) return <small>Đã úp bỏ</small>;
  if (cards.length !== seat.hand.length || (game.gameId === 'poker' && !showPokerHand(game, seat))) return <small>Bài úp</small>;
  const label = game.results?.find(r => r.playerId === seat.id)?.handLabel ?? '';
  if (game.gameId === 'binh' && seat.chiEval) {
    const { top, mid, bot, isFoul } = seat.chiEval;
    const special = label.split(' (')[0];
    const foul = mid.score < top.score ? 'Chi giữa yếu hơn chi đầu' : 'Chi cuối yếu hơn chi giữa';
    return <>
      {label.includes(' (') ? <b>{special}</b> : isFoul && <b>Binh lủng · {foul}</b>}
      {[top, mid, bot].map((ev, i) => <div className="compare-line" key={i}>
        <small>{['Đầu', 'Giữa', 'Cuối'][i]} · {handName(ev)}</small>
        <Cards cards={cards.slice([0, 3, 8][i], [3, 8, 13][i])} />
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
  if (game.gameId === 'cao' || game.gameId === 'lieng') {
    const ev = game.gameId === 'cao' ? evaluateCaoHand(cards) : evaluateLiengHand(cards);
    const values = cards.map(c => c.r === 14 ? 1 : c.r >= 10 ? 0 : c.r);
    const sum = values.reduce<number>((a, b) => a + b, 0);
    detail = ev.label + (ev.pts != null && ev.pts < 10 ? ' · ' + values.join(' + ') + ' = ' + sum : '') +
      ' · Lá so ' + formatCardText(ev.highCard);
  } else if (game.gameId === 'poker') {
    const best = bestHoldem([...cards, ...(game.board ?? [])]);
    return <><div className="compare-line"><small>Bài riêng</small><Cards cards={cards} /></div>
      <div className="compare-line"><small>{handName(best)}</small><Cards cards={best.cards} /></div></>;
  } else if (game.gameId === 'to') {
    const ev = evaluatePokerHand(cards);
    detail = handName(ev) + ' · Lá cao ' + formatCardText(ev.highCard);
  }
  return <div className="compare-line"><small>{detail}</small><Cards cards={cards} /></div>;
}

export function Showdown({ game, viewerId }: { game: TableState; viewerId?: string }) {
  const compare = needsComparison(game);
  const rule = game.gameId === 'tala' ? rules.phom : rules[game.gameId as keyof typeof rules];
  return <section id="round-breakdown" aria-label="Chi tiết kết quả" tabIndex={0}
    className="round-scroll absolute inset-[5%] z-10 mx-auto max-w-3xl overflow-y-auto overscroll-contain rounded-xl bg-[#41090bea] p-3 text-sm text-(--ink-primary) sm:p-5 [&_small]:block [&_small]:text-(--ink-secondary)">
    <p className="m-0 text-center font-semibold text-(--brass-bright)">{game.log}</p>
    {!!game.board?.length && <div className="compare-line"><strong>Bài chung</strong><Cards cards={game.board} /></div>}
    {game.results?.map(row => {
      const seat = game.players.find(p => p.id === row.playerId)!;
      return <section className="compare-hand result-row" key={seat.id} data-self={seat.id === viewerId}>
        <div className="flex items-center justify-between gap-2">
          <strong className="min-w-0 wrap-anywhere">{row.rank !== 99 && game.gameId !== 'xidach' && row.rank + '. '}{row.name}{seat.id === viewerId && ' · Bạn'}</strong>
          <strong className={row.delta > 0 ? 'text-emerald-300' : row.delta < 0 ? 'text-red-300' : ''}>{formatScore(row.delta)}</strong>
        </div>
        {compare ? <Hand game={game} seat={seat} /> : <small>{row.handLabel}</small>}
        <small className="score-detail">{scoreDetail(game, row)}</small>
      </section>;
    })}
    {!!game.settlements?.length && <div className="round-settlements mt-3">
      {game.settlements.map((line, i) => <div key={i}>{line}</div>)}
    </div>}
    {!!game.chiComparisons?.length && <div className="chi-details mt-3">
      <strong>Đối chiếu từng cặp</strong>
      {game.chiComparisons.map((line, i) => <div key={i}>{line}</div>)}
    </div>}
    {rule && <p className="mb-0 text-xs text-(--ink-secondary)">{rule}</p>}
  </section>;
}
