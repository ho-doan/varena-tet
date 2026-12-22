/**
 * Reusable round-result modal component.
 */

import { escapeHtml } from '../cards.ts';
import { GAME_META } from '../engines.ts';
import { formatChips } from './utils.ts';

import type { TableContext } from '../table/TableSession';

export function showEndModal(ctx: TableContext) {
  const { appState, realtime, modalRootEl, modalContentEl, startLocalGame } = ctx;
  const gs = appState.gameState;
  if (!gs || !gs.results || !modalRootEl || !modalContentEl) return;
  const meta = GAME_META[gs.gameId];
  const isHostOnline = appState.isOnlineGame && appState.currentRoom?.hostId === realtime.playerId;

  const extraChi = gs.gameId === 'binh' && gs.chiComparisons?.length
    ? `<div style="margin-top:10px;font-size:12.5px;color:var(--ink-secondary);line-height:1.6">
        ${gs.chiComparisons.map((line) => `<div>${escapeHtml(line)}</div>`).join('')}
      </div>`
    : '';

  modalContentEl.innerHTML = `
    <h2>Kết quả ván ${escapeHtml(meta?.name || '')}</h2>
    <p class="panel-sub" style="margin-bottom:8px">${escapeHtml(gs.log)}</p>
    <div class="modal-results">
      ${gs.results.map((r, i) => `
        <div class="result-row ${i === 0 ? 'is-first' : ''}">
          <div>
            <strong>${i + 1}. ${escapeHtml(r.name)}</strong>
            <div style="font-size:12.5px;color:var(--ink-secondary)">${escapeHtml(r.handLabel)}</div>
          </div>
          <span class="tabular-nums ${r.delta >= 0 ? 'text-win' : 'text-loss'}">
            ${r.delta >= 0 ? '+' : ''}${formatChips(r.delta)}
          </span>
        </div>
      `).join('')}
    </div>
    ${extraChi}
    <div class="modal-actions">
      <button type="button" class="btn-ghost" id="modal-close-review">Xem lại bài</button>
      ${appState.isOnlineGame
        ? (isHostOnline
            ? `<button type="button" class="btn-gold" id="modal-play-again">Ván mới</button>`
            : `<span style="font-size:13px;color:var(--ink-muted)">Chờ chủ phòng mở ván mới…</span>`)
        : `<button type="button" class="btn-gold" id="modal-play-again">Chơi lại</button>`
      }
    </div>
  `;
  modalRootEl.hidden = false;

  document.getElementById('modal-close-review')?.addEventListener('click', () => closeModal(modalRootEl));
  document.getElementById('modal-play-again')?.addEventListener('click', () => {
    closeModal(modalRootEl);
    if (appState.isOnlineGame) realtime.startGame();
    else startLocalGame(gs.gameId, appState.mode);
  });
}

export function closeModal(modalRootEl: HTMLElement) {
  if (modalRootEl) modalRootEl.hidden = true;
}
