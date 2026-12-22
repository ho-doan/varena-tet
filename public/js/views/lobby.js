/**
 * Lobby View — decluttered Tết banner, compact mode toolbar, and 7 Lì Xì game tiles.
 */

import { escapeHtml } from '../cards.js';
import { GAME_LIST } from '../engines.js';
import { GAME_BADGE_MARK, GAME_SHORT_TAG } from '../components/constants.js';
import { HOA_MAI_BRANCH_SVG } from '../components/icons.js';
import { saveProfile } from '../components/utils.js';
import { playSound } from '../components/fx.js';

export function renderLobby(ctx) {
  const { rootEl, appState, realtime, render, startLocalGame } = ctx;

  rootEl.innerHTML = `
    <section class="tet-banner">
      <span class="tet-branch-decor" aria-hidden="true">${HOA_MAI_BRANCH_SVG}</span>
      <div class="tet-banner-copy">
        <h1 class="tet-banner-title">Chúc Mừng Năm Mới 2026</h1>
        <p class="tet-banner-sub">An khang thịnh vượng · Chọn bàn khai xuân</p>
      </div>
      <div class="tet-banner-thumb" aria-hidden="true">
        <img src="/images/hero-table.jpg?v=tet" alt="" referrerpolicy="no-referrer" />
      </div>
    </section>

    <section class="lobby-toolbar" aria-label="Cấu hình bàn chơi">
      <div class="segmented" role="tablist" aria-label="Chọn chế độ chơi">
        <button type="button" class="seg-btn ${appState.mode === 'bot' ? 'is-active' : ''}" data-mode="bot">Bot</button>
        <button type="button" class="seg-btn ${appState.mode === 'local2' ? 'is-active' : ''}" data-mode="local2">2 người</button>
        <button type="button" class="seg-btn ${appState.mode === 'online' ? 'is-active' : ''}" data-mode="online">Online</button>
      </div>

      <div class="setup-fields">
        <label class="inline-field">
          <span>Tên</span>
          <input type="text" id="input-player-name" value="${escapeHtml(appState.profile.name)}" maxlength="20" placeholder="Tên bạn" />
        </label>
        ${appState.mode === 'bot' ? `
          <label class="inline-field">
            <span>Bot</span>
            <select id="select-bot-count">
              <option value="1" ${appState.botCount === 1 ? 'selected' : ''}>1</option>
              <option value="2" ${appState.botCount === 2 ? 'selected' : ''}>2</option>
              <option value="3" ${appState.botCount === 3 ? 'selected' : ''}>3</option>
            </select>
          </label>
        ` : ''}
        <label class="inline-field">
          <span>Cược</span>
          <select id="select-bet">
            <option value="50" ${appState.betAmount === 50 ? 'selected' : ''}>50</option>
            <option value="100" ${appState.betAmount === 100 ? 'selected' : ''}>100</option>
            <option value="250" ${appState.betAmount === 250 ? 'selected' : ''}>250</option>
            <option value="500" ${appState.betAmount === 500 ? 'selected' : ''}>500</option>
          </select>
        </label>
      </div>
    </section>

    <section class="games-grid" aria-label="Danh sách 7 game bài">
      ${GAME_LIST.map((g) => {
        const badge = GAME_BADGE_MARK[g.id];
        return `
          <button type="button" class="game-tile" data-launch-game="${g.id}">
            <div class="game-tile-seal ${badge.crimson ? 'is-crimson' : ''}" aria-hidden="true">${badge.sym}</div>
            <div class="game-tile-text">
              <span class="game-tile-name">${escapeHtml(g.name)}</span>
              <span class="game-tile-sub">${escapeHtml(GAME_SHORT_TAG[g.id] || '')}</span>
            </div>
            <span class="game-tile-go" aria-hidden="true">Chơi</span>
          </button>
        `;
      }).join('')}
    </section>
  `;

  rootEl.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.mode = btn.dataset.mode;
      playSound('select');
      render();
    });
  });

  document.getElementById('input-player-name')?.addEventListener('change', (e) => {
    appState.profile.name = e.target.value.trim().slice(0, 20) || 'Bạn';
    saveProfile(appState.profile);
  });

  document.getElementById('select-bot-count')?.addEventListener('change', (e) => {
    appState.botCount = Number(e.target.value) || 3;
  });

  document.getElementById('select-bet')?.addEventListener('change', (e) => {
    appState.betAmount = Number(e.target.value) || 100;
  });

  rootEl.querySelectorAll('[data-launch-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gameId = btn.dataset.launchGame;
      if (appState.mode === 'online') {
        appState.onlineCreateGameId = gameId;
        appState.view = 'online';
        realtime.connect();
        render();
      } else {
        startLocalGame(gameId, appState.mode);
      }
    });
  });
}
