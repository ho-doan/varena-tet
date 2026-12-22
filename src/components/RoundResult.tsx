import { useLayoutEffect, useRef, useState } from 'react';
import { GAME_META } from '../game/engines/meta';
import { formatChips } from '../game/components/utils';
import { playSound } from '../game/components/fx';
import { needsComparison, scoreDetail } from '../game/showdown';
import type { RoundSummary } from '../game/table/TableSession';
import { Showdown } from './Showdown';
import '../styles/round.css';

export function RoundResult({ game, viewerId, online, onReplay, onClose }: RoundSummary) {
  const dialog = useRef<HTMLDialogElement>(null);
  const compare = needsComparison(game);
  const [scoring, setScoring] = useState(!compare);
  const played = useRef(false);
  const name = GAME_META[game.gameId].name;
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    dialog.current?.querySelector('button')?.focus();
    if (scoring && compare && !played.current) {
      const row = game.results?.find(r => r.playerId === viewerId);
      playSound(row?.delta ? row.delta > 0 ? 'win' : 'lose' : 'flip');
      played.current = true;
    }
  }, [scoring, compare, viewerId]);

  return <dialog id="modal-root" ref={dialog} className="modal-panel round-panel" aria-labelledby="result-title"
    onCancel={e => { e.preventDefault(); if (scoring) onClose(); }}>
    <h2 id="result-title">{scoring ? 'Kết quả ván ' : 'So bài · '}{name}</h2>
    <div className="round-scroll" id="modal-content" key={String(scoring)}>
      {!scoring ? <Showdown game={game} viewerId={viewerId} /> : <>
        <p className="panel-sub">{game.log}</p>
        <small>Mức bàn · {formatChips(game.betAmount)} lộc</small>
        <div className="modal-results">
          {game.results?.map(row => (
            <div key={row.playerId} className={'result-row' + (row.delta > 0 ? ' is-first' : '')}>
              <div>
                <strong>{row.rank !== 99 && game.gameId !== 'xidach' && row.rank + '. '}{row.name}{row.playerId === viewerId && ' · Bạn'}</strong>
                <small>{row.handLabel}</small>
                <small className="score-detail">{scoreDetail(game, row)}</small>
              </div>
              <strong className={row.delta > 0 ? 'text-win' : row.delta < 0 ? 'text-loss' : ''}>
                {row.delta > 0 && '+'}{formatChips(row.delta)}
              </strong>
            </div>
          ))}
        </div>
        {!!game.settlements?.length && <div className="round-settlements">
          {game.settlements.map((line, i) => <div key={i}>{line}</div>)}
        </div>}
        {!!game.chiComparisons?.length && <div className="chi-details">
          <strong>Đối chiếu từng cặp</strong>
          {game.chiComparisons.map((line, i) => <div key={i}>{line}</div>)}
        </div>}
      </>}
    </div>
    <div className="modal-actions">
      {scoring ? <>
        {compare && <button className="btn-ghost" onClick={() => setScoring(false)}>So lại bài</button>}
        <button className="btn-ghost" id="modal-close-review" onClick={onClose}>{compare ? 'Về bàn' : 'Xem lại bài'}</button>
        {onReplay && <button className="btn-gold" id="modal-play-again" onClick={onReplay}>{online ? 'Ván tiếp' : 'Chơi lại'}</button>}
      </> : <button className="btn-gold" id="btn-show-score" onClick={() => setScoring(true)}>Xem bảng điểm</button>}
    </div>
  </dialog>;
}
