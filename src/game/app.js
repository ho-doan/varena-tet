/** Browser controller for the existing game tables and realtime rooms. */

import { escapeHtml } from './cards.ts';
import { audio } from './audio.ts';
import { GAME_META, createGameState, applyAction } from './engines.js';
import { chooseBotAction } from './bots.js';
import { RealtimeClient } from './network.ts';
import { TET_LANTERN_SVG } from './components/icons.js';
import {
  formatChips,
  setHtmlIfChanged,
  computeIsMyTurn,
} from './components/utils.js';
import {
  initFx,
  playSound,
  fxCallout,
  fxShake,
  fxChipFloat,
  fxEmote,
  fxThrowReaction,
  initTetPetals,
  triggerSpecialEffects,
  toast,
} from './components/fx.js';
import { REACTION_MAP } from './components/constants.js';
import { showEndModal as openEndModal, closeModal as hideModal } from './components/modal.js';
import { ArenaView, PlayMode } from '../state/arena';
import { arenaActions, arenaStore } from '../state/arenaStore.ts';
import { bindLobby } from './bindLobby.ts';
import { renderOnline } from './views/online.js';
import { renderRules, renderHistory } from './views/info.js';
import { mapOpponentSeats, patchSeatsLayer } from './table/seats.js';
import { patchCenterArena } from './table/center.js';
import { patchViewerZone, renderActionBar } from './table/viewer.js';
import { bindTableStaticEvents, bindActionBarEvents } from './table/events.js';

const rootEl = document.getElementById('app-root');
const mainEl = rootEl.parentElement;
const lobbyEl = document.getElementById('lobby-view');
const headerChipsEl = document.getElementById('header-chips');
const modalRootEl = document.getElementById('modal-root');
const modalContentEl = document.getElementById('modal-content');

initFx({
  rootEl,
  petalsLayerEl: document.getElementById('tet-petals-layer'),
  fxLayerEl: document.getElementById('fx-layer'),
  toastLayerEl: document.getElementById('toast-layer'),
});

const appState = {
  get view() { return arenaStore.getState().view; },
  get mode() { return arenaStore.getState().mode; },
  get botCount() { return arenaStore.getState().botCount; },
  get betAmount() { return arenaStore.getState().betAmount; },
  get profile() { return arenaStore.getState().profile; },
  get history() { return arenaStore.getState().history; },
  get onlineCreateGameId() { return arenaStore.getState().onlineCreateGameId; },
  xidachAsDealer: false,
  tlSortBySuit: false,

  isOnlineGame: false,
  gameState: null,
  selectedCardIds: new Set(),
  binhSwapIdx: null,
  raiseAmount: 100,
  botTimer: null,
  recordedEndKey: null,
  dealAnimPending: false,
  lastComboKey: '',
  lastPot: 0,
  lastBombKey: '',

  activeLocalSeat: 0,
  privacyLocked: false,
  privacyNextSeat: 0,
  pendingReactionId: null,
  lastReactionSentAt: 0,

  wsStatus: 'disconnected',
  wsEffectiveUrl: '',
  rooms: [],
  currentRoom: null,
};

const closeModal = () => hideModal(modalRootEl);

const clearBotTimer = () => {
  if (appState.botTimer) {
    clearTimeout(appState.botTimer);
    appState.botTimer = null;
  }
};

const realtime = new RealtimeClient({
  onStatus: (status, url) => {
    appState.wsStatus = status;
    appState.wsEffectiveUrl = url;
    if (appState.view === ArenaView.Online) render();
  },
  onWelcome: (msg) => {
    appState.rooms = msg.rooms || [];
    if (appState.view === ArenaView.Online) render();
  },
  onRoomList: (rooms) => {
    appState.rooms = rooms || [];
    if (appState.view === ArenaView.Online && !appState.currentRoom) render();
  },
  onRoomState: (room, gameState) => {
    appState.currentRoom = room;
    if (gameState) {
      const wasActive = appState.isOnlineGame && appState.view === ArenaView.Table;
      appState.isOnlineGame = true;
      appState.gameState = gameState;
      appState.raiseAmount = Math.max(gameState.betAmount, appState.raiseAmount || gameState.betAmount);
      if (appState.view !== ArenaView.Table) {
        arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Table));
        appState.selectedCardIds.clear();
        appState.binhSwapIdx = null;
        appState.recordedEndKey = null;
        appState.dealAnimPending = true;
        appState.lastComboKey = '';
        appState.lastBombKey = '';
      }
      render();
      if (gameState.bombEvent && gameState.bombEvent !== appState.lastBombKey) {
        appState.lastBombKey = gameState.bombEvent;
        fxShake();
        fxCallout(gameState.bombEvent, 'danger');
      }
      if (gameState.phase === 'gameover') {
        recordIfNeeded(gameState, true);
        if (wasActive || appState.view === ArenaView.Table) showEndModal();
      } else {
        closeModal();
      }
    } else {
      appState.isOnlineGame = false;
      appState.gameState = null;
      closeModal();
      if (appState.view === ArenaView.Table) arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Online));
      render();
    }
  },
  onRoomLeft: () => {
    appState.currentRoom = null;
    appState.isOnlineGame = false;
    appState.gameState = null;
    closeModal();
    if (appState.view === ArenaView.Table) arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Online));
    render();
  },
  onReaction: (msg) => {
    if (appState.view !== ArenaView.Table) return;
    playReactionVisual(msg.reactionId, msg.fromId, msg.targetId);
  },
  onSfx: (sound) => playSound(sound),
  onError: (err) => {
    playSound('error');
    toast(err || 'Có lỗi xảy ra.', true);
  },
});

function updateHeaderUI() {
  headerChipsEl.textContent = `${formatChips(appState.profile.chips)} chip`;
  document.querySelectorAll('.nav-link').forEach((btn) => {
    const active = btn.dataset.view === appState.view || (appState.view === ArenaView.Table && appState.isOnlineGame && btn.dataset.view === ArenaView.Online);
    btn.classList.toggle('is-active', active);
  });
  for (const prefix of ['', 'hud-']) {
    document.getElementById(`${prefix}icon-sound-on`)?.classList.toggle('hidden', audio.muted);
    document.getElementById(`${prefix}icon-sound-off`)?.classList.toggle('hidden', !audio.muted);
  }
}

function getViewerPlayer() {
  const gs = appState.gameState;
  if (!gs) return null;
  if (appState.isOnlineGame) {
    return gs.players.find((p) => p.id === realtime.playerId) || gs.players[0];
  }
  if (appState.mode === PlayMode.LocalPair) {
    return gs.players[appState.activeLocalSeat] || gs.players[0];
  }
  return gs.players[0];
}

function getPlayerAnchorEl(playerId) {
  const viewer = getViewerPlayer();
  if (viewer && playerId === viewer.id) {
    return document.getElementById('player-info-strip');
  }
  return document.querySelector(`#table-seats-layer .seat-box[data-seat-id="${playerId}"]`);
}

function playReactionVisual(reactionId, fromId, targetId) {
  const fromEl = getPlayerAnchorEl(fromId);
  const toEl = targetId ? getPlayerAnchorEl(targetId) : null;
  if (REACTION_MAP[reactionId]) {
    fxThrowReaction(reactionId, fromEl, toEl || fromEl);
  } else {
    fxEmote(reactionId, fromEl || toEl);
    playSound('select', true);
  }
}

function sendReaction(reactionId, targetId = null) {
  const now = Date.now();
  if (now - appState.lastReactionSentAt < 300) return;
  appState.lastReactionSentAt = now;

  const viewer = getViewerPlayer();
  if (!viewer) return;

  if (appState.isOnlineGame && appState.currentRoom) {
    realtime.sendReaction(reactionId, targetId);
    return;
  }

  playReactionVisual(reactionId, viewer.id, targetId);

  // Playful bot reaction back occasionally in Bot mode
  if (appState.mode === PlayMode.Bot && targetId && targetId.startsWith('bot_') && REACTION_MAP[reactionId]) {
    if (Math.random() < 0.6) {
      const replyPool = REACTION_MAP[reactionId].tone === 'lucky'
        ? ['lixi', 'flower', 'beer', 'kiss']
        : ['tomato', 'slipper', 'firecracker', 'ball'];
      const reply = replyPool[Math.floor(Math.random() * replyPool.length)];
      setTimeout(() => {
        if (appState.view !== ArenaView.Table || !appState.gameState) return;
        playReactionVisual(reply, targetId, viewer.id);
      }, 950 + Math.floor(Math.random() * 500));
    }
  }
}

function recordIfNeeded(gs, isOnline) {
  const key = `${gs.gameId}_${gs.log}_${gs.players.map((p) => p.delta).join(',')}`;
  if (appState.recordedEndKey === key) return;
  appState.recordedEndKey = key;

  const meta = GAME_META[gs.gameId];
  const viewerId = isOnline ? realtime.playerId : 'human';
  const myRow = gs.results?.find((r) => r.playerId === viewerId) || gs.results?.[0];
  const isLocal2 = appState.mode === PlayMode.LocalPair;

  arenaStore.dispatch(arenaActions.matchRecorded({
    affectsProfile: !isLocal2 && Boolean(myRow),
    match: {
      ts: Date.now(),
      gameName: meta ? meta.name : gs.gameId,
      mode: isOnline ? 'Online WS' : isLocal2 ? '2 người cùng máy' : 'Đấu Bot',
      winner: gs.results?.[0]?.name || '—',
      summary: myRow ? myRow.handLabel : gs.log,
      delta: isLocal2 ? 0 : (myRow?.delta || 0),
    },
  }));
}

function startLocalGame(gameId, mode = appState.mode) {
  clearBotTimer();
  closeModal();
  const meta = GAME_META[gameId];
  if (!meta) return;

  arenaStore.dispatch(arenaActions.modeChanged(mode));
  appState.isOnlineGame = false;
  appState.selectedCardIds.clear();
  appState.binhSwapIdx = null;
  appState.recordedEndKey = null;
  appState.privacyLocked = false;
  appState.raiseAmount = appState.betAmount;

  if (appState.profile.chips < appState.betAmount * 2) {
    arenaStore.dispatch(arenaActions.chipsRefilled());
    toast('Đã cấp lại 2,000 chip miễn phí để tiếp tục chơi.');
  }

  let players = [];
  let dealerIndex = null;

  if (mode === PlayMode.LocalPair) {
    players = [
      { id: 'local_p1', name: 'Người chơi 1', chips: 2000, isBot: false },
      { id: 'local_p2', name: 'Người chơi 2', chips: 2000, isBot: false },
    ];
    dealerIndex = 1;
  } else {
    const total = Math.max(meta.minPlayers, Math.min(meta.maxPlayers, 1 + appState.botCount));
    const botNames = ['Minh Quân', 'Bảo Ngọc', 'Hoàng Long', 'Thảo Vy'];
    players.push({ id: 'human', name: appState.profile.name, chips: appState.profile.chips, isBot: false });
    for (let i = 0; i < total - 1; i++) {
      players.push({ id: `bot_${i}`, name: `Bot ${botNames[i % botNames.length]}`, chips: 2000, isBot: true });
    }
    dealerIndex = gameId === 'xidach' ? (appState.xidachAsDealer ? 0 : players.length - 1) : players.length - 1;
  }

  const state = createGameState(gameId, players, { betAmount: appState.betAmount, dealerIndex });
  appState.gameState = state;
  arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Table));
  appState.dealAnimPending = true;
  appState.lastComboKey = '';
  appState.lastBombKey = '';
  appState.lastPot = state.pot || 0;
  if (mode === PlayMode.LocalPair) {
    appState.activeLocalSeat = (gameId === 'binh' || gameId === 'cao') ? 0 : state.currentTurn;
    appState.privacyLocked = true;
    appState.privacyNextSeat = appState.activeLocalSeat;
  } else {
    appState.activeLocalSeat = 0;
  }

  playSound('deal');
  render();
  if (mode === PlayMode.Bot) scheduleLocalBotTurn();
}

function maybeHandOffLocal2(prevSeat) {
  if (appState.mode !== PlayMode.LocalPair || appState.isOnlineGame) return;
  const gs = appState.gameState;
  if (!gs || gs.phase === 'gameover') return;

  let nextSeat = gs.currentTurn;
  if (gs.gameId === 'binh' && gs.phase === 'arranging') {
    const waiting = gs.players.findIndex((p) => !p.submitted);
    if (waiting !== -1) nextSeat = waiting;
  } else if (gs.gameId === 'cao' && gs.phase === 'reveal') {
    const waiting = gs.players.findIndex((p) => !p.done);
    if (waiting !== -1) nextSeat = waiting;
  }

  if (nextSeat !== prevSeat && nextSeat !== appState.activeLocalSeat) {
    appState.activeLocalSeat = nextSeat;
    appState.selectedCardIds.clear();
    appState.binhSwapIdx = null;
    appState.privacyNextSeat = nextSeat;
    appState.privacyLocked = true;
  }
}

function dispatchPlayerAction(action) {
  const gs = appState.gameState;
  if (!gs) return;
  const viewer = getViewerPlayer();
  if (!viewer) return;

  if (appState.isOnlineGame) {
    realtime.sendAction(action);
    return;
  }

  const prevSeat = appState.activeLocalSeat;
  const res = applyAction(gs, viewer.id, action);
  if (!res.ok) {
    playSound('error');
    toast(res.error || 'Nước đi không hợp lệ.', true);
    return;
  }
  if (res.sound) playSound(res.sound);

  if (action.type === 'play' || action.type === 'discard' || action.type === 'submit') {
    appState.selectedCardIds.clear();
    appState.binhSwapIdx = null;
  }

  if (gs.phase === 'gameover') recordIfNeeded(gs, false);
  else maybeHandOffLocal2(prevSeat);

  render();
  triggerSpecialEffects(gs, appState, realtime);
  if (action.type === 'raise' || action.type === 'call' || action.type === 'allin') {
    const potEl = rootEl.querySelector('.pot-display');
    if (potEl) {
      potEl.classList.add('is-bump');
      if (gs.pot > appState.lastPot) fxChipFloat(gs.pot - appState.lastPot, potEl);
      appState.lastPot = gs.pot;
    }
  }

  if (gs.phase === 'gameover') {
    setTimeout(showEndModal, gs.gameId === 'cao' ? 520 : 280);
  } else if (appState.mode === PlayMode.Bot) {
    scheduleLocalBotTurn();
  }
}

function scheduleLocalBotTurn() {
  clearBotTimer();
  const gs = appState.gameState;
  if (!gs || appState.isOnlineGame || appState.mode !== PlayMode.Bot || gs.phase === 'gameover') return;

  let botPlayer = null;
  if (gs.gameId === 'binh' && gs.phase === 'arranging') {
    botPlayer = gs.players.find((p) => p.isBot && !p.submitted);
  } else if (gs.gameId === 'cao' && gs.phase === 'reveal') {
    botPlayer = gs.players.find((p) => p.isBot && !p.done);
  } else {
    const cur = gs.players[gs.currentTurn];
    if (cur && cur.isBot) botPlayer = cur;
  }
  if (!botPlayer) return;

  appState.botTimer = setTimeout(() => {
    appState.botTimer = null;
    if (!appState.gameState || appState.gameState.phase === 'gameover') return;
    const action = chooseBotAction(appState.gameState, botPlayer.id);
    if (!action) return;
    const res = applyAction(appState.gameState, botPlayer.id, action);
    if (res.ok && res.sound) playSound(res.sound);

    if (appState.gameState.phase === 'gameover') {
      recordIfNeeded(appState.gameState, false);
      render();
      triggerSpecialEffects(appState.gameState, appState, realtime);
      setTimeout(showEndModal, 340);
    } else {
      render();
      triggerSpecialEffects(appState.gameState, appState, realtime);
      scheduleLocalBotTurn();
    }
  }, 720);
}

const showEndModal = () => openEndModal(appCtx);

function render() {
  updateHeaderUI();
  const inLobby = appState.view === ArenaView.Lobby;
  const inTable = appState.view === ArenaView.Table;
  const wasTable = document.body.classList.contains('is-table-mode');
  mainEl.classList.toggle('is-table-mode', inTable);
  document.documentElement.classList.toggle('is-table-mode', inTable);
  document.body.classList.toggle('is-table-mode', inTable);
  if (inTable && !wasTable) window.scrollTo(0, 0);

  lobbyEl.hidden = !inLobby;
  rootEl.hidden = inLobby;
  if (inLobby) rootEl.replaceChildren();
  else if (inTable) renderTable();
  else if (appState.view === ArenaView.Online) renderOnline(appCtx);
  else if (appState.view === ArenaView.Rules) renderRules(appCtx);
  else if (appState.view === ArenaView.History) renderHistory(appCtx);
}

function renderTable() {
  const gs = appState.gameState;
  if (!gs) {
    arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
    render();
    return;
  }

  const meta = GAME_META[gs.gameId];
  const viewer = getViewerPlayer();
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  const isMyTurn = computeIsMyTurn(gs, viewer);
  const showAll = gs.phase === 'gameover';
  const modeLabel = appState.isOnlineGame
    ? `Phòng ${appState.currentRoom?.code || ''}`
    : appState.mode === PlayMode.LocalPair ? '2 người cùng máy' : 'Đấu Bot thông minh';

  const shellKey = `${gs.gameId}_${appState.isOnlineGame ? appState.currentRoom?.code : appState.mode}`;
  let shell = rootEl.querySelector('.table-shell');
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
    shell = rootEl.querySelector('.table-shell');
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
    document.getElementById('btn-hud-mute')?.addEventListener('click', () => {
      const muted = audio.toggleMute();
      updateHeaderUI();
      toast(muted ? 'Đã tắt âm thanh.' : 'Đã bật âm thanh.');
    });
    document.getElementById('btn-toggle-dealer')?.addEventListener('click', () => {
      appState.xidachAsDealer = !appState.xidachAsDealer;
      startLocalGame('xidach', 'bot');
    });
    document.getElementById('btn-redeal')?.addEventListener('click', () => {
      if (appState.isOnlineGame) realtime.startGame();
      else startLocalGame(appState.gameState.gameId, appState.mode);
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
  patchCenterArena(appCtx, gs, viewer, isMyTurn);
  patchViewerZone(appCtx, gs, viewer, isMyTurn, showAll);

  const actionEl = document.getElementById('table-action-bar');
  const actSig = [
    gs.gameId,
    gs.phase,
    isMyTurn ? 1 : 0,
    appState.selectedCardIds.size,
    gs.lastCombo ? 1 : 0,
    gs.turnStep || '',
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

const appCtx = {
  rootEl,
  modalRootEl,
  modalContentEl,
  appState,
  realtime,
  render,
  startLocalGame,
  getViewerPlayer,
  dispatchPlayerAction,
  clearBotTimer,
  closeModal,
  showEndModal,
  sendReaction,
};

// Topbar wiring & global dismiss handlers
document.getElementById('nav-home')?.addEventListener('click', () => {
  clearBotTimer();
  closeModal();
  arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
  render();
});

document.querySelectorAll('.nav-link').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.view;
    if (next !== ArenaView.Lobby && next !== ArenaView.Online && next !== ArenaView.Rules && next !== ArenaView.History) return;
    if (next === ArenaView.Online) realtime.connect();
    clearBotTimer();
    closeModal();
    arenaStore.dispatch(arenaActions.viewChanged(next));
    render();
  });
});

document.getElementById('btn-mute')?.addEventListener('click', () => {
  const muted = audio.toggleMute();
  updateHeaderUI();
  toast(muted ? 'Đã tắt âm thanh.' : 'Đã bật âm thanh.');
});

modalRootEl.addEventListener('click', (e) => {
  if (e.target === modalRootEl) closeModal();
});

document.addEventListener('click', () => {
  const pop = document.getElementById('emote-popover');
  if (pop && !pop.hidden) pop.hidden = true;
  const seatPop = document.getElementById('seat-react-popover');
  if (seatPop && !seatPop.hidden) seatPop.hidden = true;
  if (appState.pendingReactionId) {
    appState.pendingReactionId = null;
    document.getElementById('felt-table')?.classList.remove('is-picking-target');
    const tip = document.getElementById('reaction-pick-tip');
    if (tip) tip.hidden = true;
  }
});

bindLobby(lobbyEl, (gameId, mode) => {
  if (mode === PlayMode.Online) {
    arenaStore.dispatch(arenaActions.onlineGameSelected(gameId));
    realtime.connect();
    render();
  } else {
    startLocalGame(gameId, mode);
  }
});

initTetPetals();
render();
