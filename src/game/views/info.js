/**
 * Rules & Match History Views.
 */

import { escapeHtml } from '../cards.ts';
import { RULES_TEXT } from '../components/constants.js';
import { formatChips } from '../components/utils.js';
import { arenaActions, arenaStore } from '../../state/arenaStore.ts';
import { toast } from '../components/fx.js';

export function renderRules({ rootEl }) {
  rootEl.innerHTML = `
    <div style="margin-bottom:22px">
      <h1 style="margin:0 0 6px;font-family:var(--font-display);font-size:30px">Luật chơi 7 game bài 52 lá</h1>
      <p style="margin:0;color:var(--ink-secondary)">Tóm tắt nhanh luật cơ bản để nhập cuộc ngay trên mọi bàn chơi.</p>
    </div>
    <div class="rules-grid">
      ${RULES_TEXT.map((r) => `
        <article class="rule-card">
          <h3>${escapeHtml(r.title)}</h3>
          <p>${escapeHtml(r.body)}</p>
          <p style="color:var(--ink-muted);margin-bottom:0">${escapeHtml(r.extra)}</p>
        </article>
      `).join('')}
    </div>
  `;
}

export function renderHistory(ctx) {
  const { rootEl, appState, render } = ctx;

  rootEl.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px">
      <div>
        <h1 style="margin:0 0 4px;font-family:var(--font-display);font-size:30px">Lịch sử &amp; Thành tích</h1>
        <p style="margin:0;color:var(--ink-secondary)">
          Tài khoản: <strong style="color:var(--ink-primary)">${escapeHtml(appState.profile.name)}</strong> ·
          <span class="tabular-nums">${formatChips(appState.profile.chips)} chip</span> ·
          ${appState.profile.wins} thắng / ${appState.profile.losses} thua
        </p>
      </div>
      <div style="display:flex;gap:10px">
        <button type="button" class="btn-ghost btn-sm" id="btn-refill-chips">Nạp lại 2,000 chip</button>
        <button type="button" class="btn-danger btn-sm" id="btn-clear-history">Xóa lịch sử</button>
      </div>
    </div>
    <section class="panel" style="padding:0;overflow:hidden">
      ${appState.history.length === 0 ? `
        <div style="padding:40px 24px;text-align:center;color:var(--ink-muted)">Chưa có ván đấu nào được lưu.</div>
      ` : `
        <div style="overflow-x:auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Trò chơi</th>
                <th>Chế độ</th>
                <th>Người thắng</th>
                <th>Chi tiết</th>
                <th>Biến động</th>
              </tr>
            </thead>
            <tbody>
              ${appState.history.map((h) => `
                <tr>
                  <td><strong>${escapeHtml(h.gameName)}</strong></td>
                  <td>${escapeHtml(h.mode)}</td>
                  <td>${escapeHtml(h.winner)}</td>
                  <td style="color:var(--ink-secondary)">${escapeHtml(h.summary)}</td>
                  <td class="tabular-nums ${h.delta >= 0 ? 'text-win' : 'text-loss'}">
                    ${h.delta === 0 ? '—' : `${h.delta > 0 ? '+' : ''}${formatChips(h.delta)}`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>
  `;

  document.getElementById('btn-refill-chips')?.addEventListener('click', () => {
    arenaStore.dispatch(arenaActions.chipsRefilled());
    toast('Đã đặt lại số dư về 2,000 chip.');
    render();
  });

  document.getElementById('btn-clear-history')?.addEventListener('click', () => {
    arenaStore.dispatch(arenaActions.historyCleared());
    render();
  });
}
