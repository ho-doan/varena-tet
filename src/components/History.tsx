import { arenaStore, arenaActions } from '../state/arenaStore';
import { useArenaSelector } from '../state/hooks';
import { formatChips } from '../game/components/utils.ts';
import { toast } from '../game/components/fx.ts';

export function History() {
  const profile = useArenaSelector(state => state.profile);
  const history = useArenaSelector(state => state.history);

  function refillChips() {
    arenaStore.dispatch(arenaActions.chipsRefilled());
    toast('Đã đặt lại số dư về 2,000 chip.');
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 mb-1 text-3xl [font-family:var(--font-display)]">Lịch sử &amp; Thành tích</h1>
          <p className="m-0 text-(--ink-secondary)">
            Tài khoản: <strong className="text-(--ink-primary)">{profile.name}</strong> ·{' '}
            <span className="tabular-nums">{formatChips(profile.chips)} chip</span> ·{' '}
            {profile.wins} thắng / {profile.losses} thua
          </p>
        </div>
        <div className="flex gap-2.5">
          <button type="button" className="btn-ghost btn-sm" id="btn-refill-chips" onClick={refillChips}>
            Nạp lại 2,000 chip
          </button>
          <button type="button" className="btn-danger btn-sm" id="btn-clear-history"
            onClick={() => arenaStore.dispatch(arenaActions.historyCleared())}>
            Xóa lịch sử
          </button>
        </div>
      </div>
      <section className="panel overflow-hidden" style={{ padding: 0 }}>
        {history.length === 0 ? (
          <div className="px-6 py-10 text-center text-(--ink-muted)">Chưa có ván đấu nào được lưu.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Trò chơi</th><th>Chế độ</th><th>Người thắng</th><th>Chi tiết</th><th>Biến động</th>
                </tr>
              </thead>
              <tbody>
                {history.map(({ ts, gameName, mode, winner, summary, delta }, index) => (
                  <tr key={`${ts}-${index}`}>
                    <td><strong>{gameName}</strong></td>
                    <td>{mode}</td>
                    <td>{winner}</td>
                    <td className="text-(--ink-secondary)">{summary}</td>
                    <td className={`tabular-nums ${delta >= 0 ? 'text-win' : 'text-loss'}`}>
                      {delta === 0 ? '—' : `${delta > 0 ? '+' : ''}${formatChips(delta)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
