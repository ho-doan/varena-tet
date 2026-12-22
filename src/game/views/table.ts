import { PlayMode } from '../../state/arena';
import { audio } from '../audio';
import { escapeHtml } from '../cards';
import { TET_LANTERN_SVG } from '../components/icons';
import { formatChips, setHtmlIfChanged } from '../components/utils';
import { GAME_META } from '../engines/meta';
import type { TableState } from '../gameTypes';
import type { TableContext } from '../table/TableSession';
import { patchCenterArena } from '../table/center';
import { bindTableStaticEvents, bindActionBarEvents } from '../table/events';
import { mapOpponentSeats, patchSeatsLayer } from '../table/seats';
import { computeIsMyTurn } from '../table/selectors';
import { patchViewerZone, renderActionBar } from '../table/viewer';

export function renderTable(appCtx: TableContext, gs: TableState) {
  const { appState, rootEl, realtime, getViewerPlayer, startLocalGame, toggleMute } = appCtx;
  const meta = GAME_META[gs.gameId];
  const viewer = getViewerPlayer();
  if (!viewer) return;
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  const isMyTurn = computeIsMyTurn(gs, viewer);
  const showAll = gs.phase === 'gameover';
  const modeLabel = appState.isOnlineGame
    ? `Phòng ${appState.currentRoom?.code || ''}`
    : appState.mode === PlayMode.LocalPair ? '2 người cùng máy' : 'Đấu Bot thông minh';

  const shellKey = `${gs.gameId}_${appState.isOnlineGame ? appState.currentRoom?.code : appState.mode}`;
  const shell = rootEl.querySelector<HTMLElement>('.table-shell');
  if (!shell || shell.dataset.shellKey !== shellKey) {
    rootEl.innerHTML = `
      <div class="table-shell" data-shell-key="${escapeHtml(shellKey)}">
        <div class="table-hud">
          <div class="hud-left">
            <button type="button" class="btn-ghost btn-sm" id="btn-back-lobby">← Rời bàn</button>
            <span class="hud-title">${escapeHtml(meta?.name || gs.gameId)}</span>
            <span class="hud-meta" id="hud-meta-text"></span>
          </div>
          <div class="hud-right" id="hud-right-actions"></div>
        </div>

        <section class="felt-table" id="felt-table" data-game-id="${escapeHtml(gs.gameId)}" data-player-count="${gs.players.length}" aria-label="Bàn chơi ${escapeHtml(meta?.name || '')}">
          <span class="tet-lantern tet-lantern-left" aria-hidden="true">${TET_LANTERN_SVG}</span>
          <span class="tet-lantern tet-lantern-right" aria-hidden="true">${TET_LANTERN_SVG}</span>
          <div class="table-watermark" aria-hidden="true">
            <span class="table-wm-tet">CHÚC MỪNG NĂM MỚI</span>
            <span class="table-wm-brand">SÒNG BÀI 52</span>
            <span class="table-wm-sub">${escapeHtml(meta?.name || '')}</span>
            <span class="table-wm-dir">↺</span>
          </div>
          <div class="privacy-veil" id="privacy-veil" hidden>
            <h3 id="veil-title"></h3>
            <p>Vui lòng chuyển máy cho người chơi này. Nhấn nút bên dưới để mở bài riêng.</p>
            <button type="button" class="btn-gold" id="btn-unlock-veil">Tôi sẵn sàng — Xem bài</button>
          </div>

          <div class="table-seats-layer" id="table-seats-layer"></div>
          <div class="reaction-pick-tip" id="reaction-pick-tip" hidden></div>
          <div class="center-arena" id="table-center">
            <div class="center-stage" id="center-stage"></div>
            <p class="center-banner center-bomb" id="center-bomb-banner" hidden></p>
            <p class="center-banner" id="center-log-banner"></p>
          </div>
          <div class="player-zone" id="table-player-zone">
            <div class="player-info-strip" id="player-info-strip"></div>
            <div class="player-phom-tray" id="player-phom-tray" hidden></div>
            <div class="player-cards-stage" id="player-cards-stage"></div>
          </div>
        </section>

        <div class="action-bar" id="table-action-bar"></div>

        ${appState.isOnlineGame && appState.currentRoom ? `
          <form class="mini-chat-strip" id="table-chat-form">
            <span style="color:var(--brass-bright);white-space:nowrap">Chat:</span>
            <span id="table-chat-last" style="color:var(--ink-secondary);max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>
            <input type="text" id="table-chat-input" placeholder="Nhắn nhanh…" maxlength="140" />
            <button type="submit" class="btn-emerald btn-sm">Gửi</button>
          </form>
        ` : ''}
      </div>
    `;
    bindTableStaticEvents(appCtx);
  }

  const metaEl = document.getElementById('hud-meta-text');
  const nextMeta = `${modeLabel} · Cược ${formatChips(gs.betAmount)} chip`;
  if (metaEl && metaEl.textContent !== nextMeta) metaEl.textContent = nextMeta;

  const hudRight = document.getElementById('hud-right-actions');
  const canDealerToggle = !appState.isOnlineGame && appState.mode === PlayMode.Bot && gs.gameId === 'xidach';
  const canRedeal = !appState.isOnlineGame || (appState.currentRoom?.hostId === realtime.playerId && gs.phase === 'gameover');
  const hudSig = `${canDealerToggle}_${appState.xidachAsDealer}_${canRedeal}_${audio.muted}`;
  if (setHtmlIfChanged(hudRight, hudSig, () => `
    <button type="button" class="icon-btn hud-mobile-only" id="btn-hud-mute" aria-label="Bật hoặc tắt âm thanh">
      <svg id="hud-icon-sound-on" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${audio.muted ? 'hidden' : ''}">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      </svg>
      <svg id="hud-icon-sound-off" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${audio.muted ? '' : 'hidden'}">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <line x1="23" y1="9" x2="17" y2="15"></line>
        <line x1="17" y1="9" x2="23" y2="15"></line>
      </svg>
    </button>
    ${canDealerToggle ? `
      <button type="button" class="btn-ghost btn-sm" id="btn-toggle-dealer">
        <span class="lbl-full">${appState.xidachAsDealer ? 'Đổi về Nhà Con' : 'Làm Nhà Cái'}</span>
        <span class="lbl-short">${appState.xidachAsDealer ? 'Làm Con' : 'Làm Cái'}</span>
      </button>
    ` : ''}
    ${canRedeal ? `<button type="button" class="btn-gold btn-sm" id="btn-redeal">Ván mới</button>` : ''}
  `)) {
    document.getElementById('btn-hud-mute')?.addEventListener('click', toggleMute);
    document.getElementById('btn-toggle-dealer')?.addEventListener('click', () => {
      appState.xidachAsDealer = !appState.xidachAsDealer;
      startLocalGame('xidach', PlayMode.Bot);
    });
    document.getElementById('btn-redeal')?.addEventListener('click', () => {
      if (appState.isOnlineGame) realtime.startGame();
      else startLocalGame(gs.gameId, appState.mode);
    });
  }

  const veil = document.getElementById('privacy-veil');
  const showVeil = appState.mode === PlayMode.LocalPair && !appState.isOnlineGame && appState.privacyLocked && gs.phase !== 'gameover';
  if (veil) {
    veil.hidden = !showVeil;
    if (showVeil) {
      const vt = document.getElementById('veil-title');
      const nextVt = `Đến lượt ${gs.players[appState.privacyNextSeat]?.name || 'người chơi tiếp theo'}`;
      if (vt && vt.textContent !== nextVt) vt.textContent = nextVt;
    }
  }

  const tableEl = document.getElementById('felt-table');
  if (tableEl) {
    if (tableEl.dataset.gameId !== gs.gameId) tableEl.dataset.gameId = gs.gameId;
    const pCount = String(gs.players.length);
    if (tableEl.dataset.playerCount !== pCount) tableEl.dataset.playerCount = pCount;
  }

  patchSeatsLayer(document.getElementById('table-seats-layer'), mapOpponentSeats(gs.players, viewerIdx), gs, showAll);
  patchCenterArena(appCtx, gs, viewer);
  patchViewerZone(appCtx, gs, viewer, isMyTurn, showAll);

  const actionEl = document.getElementById('table-action-bar');
  const actSig = [
    gs.gameId,
    gs.phase,
    isMyTurn ? 1 : 0,
    appState.selectedCardIds.size,
    gs.lastCombo ? 1 : 0,
    gs.turnStep || '',
    gs.lastDiscard?.card.id ?? '',
    viewer.eaten?.map((card) => card.id).join(',') ?? '',
    gs.currentBet ?? 0,
    viewer.chips,
    viewer.roundBet ?? 0,
    viewer.bet ?? 0,
    viewer.submitted ? 1 : 0,
    viewer.done ? 1 : 0,
    viewer.hand?.length ?? 0,
    viewer.isDealer ? 1 : 0,
    appState.tlSortBySuit ? 1 : 0,
    appState.isOnlineGame && appState.currentRoom?.hostId === realtime.playerId ? 1 : 0,
  ].join('|');
  if (setHtmlIfChanged(actionEl, actSig, () => renderActionBar(appState, realtime, gs, viewer, isMyTurn))) {
    bindActionBarEvents(appCtx);
  }

  const chatLastEl = document.getElementById('table-chat-last');
  if (chatLastEl && appState.currentRoom) {
    const last = (appState.currentRoom.chat || []).slice(-1)[0];
    const nextChat = last ? `${last.sender}: ${last.text}` : 'Gửi tin nhắn cho bàn chơi…';
    if (chatLastEl.textContent !== nextChat) chatLastEl.textContent = nextChat;
  }
}
