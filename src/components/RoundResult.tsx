import { useEffect, useRef } from 'react';
import { GAME_META } from '../game/engines/meta';
import { formatChips } from '../game/components/utils';
import type { RoundSummary } from '../game/table/TableSession';

export function RoundResult({ game, online, onReplay, onClose }: RoundSummary) {
  const review = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    review.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  return (
    <div id="modal-root" className="modal-backdrop"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="result-title" id="modal-content">
        <h2 id="result-title">Kết quả ván {GAME_META[game.gameId].name}</h2>
        <p className="panel-sub" style={{ marginBottom: 8 }}>{game.log}</p>
        <div className="modal-results">
          {game.results?.map((row, i) => (
            <div key={row.playerId} className={i === 0 ? 'result-row is-first' : 'result-row'}>
              <div>
                <strong>{game.gameId === 'tienlen' || game.gameId === 'cate' ? row.rank : i + 1}. {row.name}</strong>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{row.handLabel}</div>
              </div>
              <span className={`tabular-nums ${row.delta >= 0 ? 'text-win' : 'text-loss'}`}>
                {row.delta >= 0 ? '+' : ''}{formatChips(row.delta)}
              </span>
            </div>
          ))}
        </div>
        {!!game.settlements?.length && (
          <div className="round-settlements">
            {game.settlements.map((line, i) => <div key={i}>{line}</div>)}
          </div>
        )}
        {game.gameId === 'binh' && !!game.chiComparisons?.length && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
            {game.chiComparisons.map((line, i) => <div key={i}>{line}</div>)}
          </div>
        )}
        <div className="modal-actions">
          <button ref={review} type="button" className="btn-ghost" id="modal-close-review" onClick={onClose}>Xem lại bài</button>
          {onReplay
            ? <button type="button" className="btn-gold" id="modal-play-again" onClick={onReplay}>{online ? 'Ván mới' : 'Chơi lại'}</button>
            : <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Chờ chủ phòng mở ván mới…</span>}
        </div>
      </div>
    </div>
  );
}
