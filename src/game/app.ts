/** Browser controller for the existing game tables and realtime rooms. */

import { audio } from './audio.ts';
import { GAME_META, createGameState, applyAction } from './engines.ts';
import { chooseBotAction } from './bots.ts';
import type { GameId } from './engines/meta';
import { isViewer, type Player, type PlayerAction, type TableState } from './gameTypes';
import { RealtimeClient } from './network';
import { TableSession } from './table/TableSession';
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
} from './components/fx.ts';
import { REACTION_MAP } from './components/constants.ts';
import { showEndModal as openEndModal, closeModal as hideModal } from './components/modal.ts';
import { ArenaView, PlayMode } from '../state/arena';
import { arenaActions, arenaStore } from '../state/arenaStore.ts';
import { renderOnline } from './views/online.ts';
import { renderTable } from './views/table';

export function mountGame(rootEl: HTMLElement, onMutedChange: (muted: boolean) => void) {
  const modalRootEl = document.getElementById('modal-root');
  const modalContentEl = document.getElementById('modal-content');

  if (!modalRootEl || !modalContentEl) throw new Error('Missing game modal');

  initFx({
    rootEl,
    petalsLayerEl: document.getElementById('tet-petals-layer'),
    fxLayerEl: document.getElementById('fx-layer'),
    toastLayerEl: document.getElementById('toast-layer'),
  });

  const appState = new TableSession();

  const closeModal = () => hideModal(modalRootEl);

  const clearBotTimer = () => {
    if (appState.botTimer) {
      clearTimeout(appState.botTimer);
      appState.botTimer = null;
    }
  };

  const listeners = new AbortController();
  const realtime = new RealtimeClient({
    onStatus: (status, url) => {
      if (listeners.signal.aborted) return;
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
        if (appState.mode !== PlayMode.Online) arenaStore.dispatch(arenaActions.modeChanged(PlayMode.Online));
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
          showEndModal();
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

  function toggleMute() {
    const muted = audio.toggleMute();
    onMutedChange(muted);
    document.getElementById('hud-icon-sound-on')?.classList.toggle('hidden', muted);
    document.getElementById('hud-icon-sound-off')?.classList.toggle('hidden', !muted);
    toast(muted ? 'Đã tắt âm thanh.' : 'Đã bật âm thanh.');
  }

  function getViewerPlayer() {
    const gs = appState.gameState;
    if (!gs) return null;
    const viewer = appState.isOnlineGame
      ? gs.players.find((p) => p.id === realtime.playerId)
      : gs.players[appState.mode === PlayMode.LocalPair ? appState.activeLocalSeat : 0];
    return viewer && isViewer(viewer) ? viewer : null;
  }

  function getPlayerAnchorEl(playerId: string) {
    const viewer = getViewerPlayer();
    if (viewer && playerId === viewer.id) {
      return document.getElementById('player-info-strip');
    }
    return document.querySelector(`#table-seats-layer .seat-box[data-seat-id="${playerId}"]`);
  }

  function playReactionVisual(reactionId: string, fromId: string, targetId: string | null) {
    const fromEl = getPlayerAnchorEl(fromId);
    const toEl = targetId ? getPlayerAnchorEl(targetId) : null;
    if (REACTION_MAP[reactionId]) {
      fxThrowReaction(reactionId, fromEl, toEl || fromEl);
    } else {
      fxEmote(reactionId, fromEl || toEl);
      playSound('select', true);
    }
  }

  function sendReaction(reactionId: string, targetId: string | null = null) {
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
          if (listeners.signal.aborted || appState.view !== ArenaView.Table || !appState.gameState) return;
          playReactionVisual(reply, targetId, viewer.id);
        }, 950 + Math.floor(Math.random() * 500));
      }
    }
  }

  function recordIfNeeded(gs: TableState, isOnline: boolean) {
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

  function startLocalGame(gameId: GameId, mode = appState.mode) {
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

    let players: Player[] = [];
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

    const state = createGameState(gameId, players, {
      betAmount: appState.betAmount,
      dealerIndex,
    });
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

  function maybeHandOffLocal2(prevSeat: number) {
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

  function dispatchPlayerAction(action: PlayerAction) {
    const gs = appState.gameState;
    if (!gs) return;
    const viewer = getViewerPlayer();
    if (!viewer) return;

    if (appState.isOnlineGame) {
      realtime.sendAction(action);
      return;
    }

    if ('stockCount' in gs) return;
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
        if (gs.pot !== undefined && gs.pot > appState.lastPot) fxChipFloat(gs.pot - appState.lastPot, potEl);
        appState.lastPot = gs.pot ?? 0;
      }
    }

    if (gs.phase === 'gameover') {
      setTimeout(showEndModal, gs.gameId === 'cao' ? 520 : 280);
    } else if (appState.mode === PlayMode.Bot) {
      scheduleLocalBotTurn();
    }
  }

  // Each engine updates the existing match when applying an action.
  function isGameOver(game: TableState) {
    return game.phase === 'gameover';
  }

  function scheduleLocalBotTurn() {
    clearBotTimer();
    const gs = appState.gameState;
    if (!gs || 'stockCount' in gs || appState.isOnlineGame || appState.mode !== PlayMode.Bot || gs.phase === 'gameover') return;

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
      if (appState.gameState !== gs || gs.phase === 'gameover') return;
      const action = chooseBotAction(gs, botPlayer.id);
      if (!action) return;
      const res = applyAction(gs, botPlayer.id, action);
      if (res.ok && res.sound) playSound(res.sound);

      if (isGameOver(gs)) {
        recordIfNeeded(gs, false);
        render();
        triggerSpecialEffects(gs, appState, realtime);
        setTimeout(showEndModal, 340);
      } else {
        render();
        triggerSpecialEffects(gs, appState, realtime);
        scheduleLocalBotTurn();
      }
    }, 720);
  }

  function showEndModal() {
    if (!listeners.signal.aborted && appState.view === ArenaView.Table && appState.gameState?.phase === 'gameover') {
      openEndModal(appCtx);
    }
  }

  function render() {
    const inTable = appState.view === ArenaView.Table;
    const wasTable = document.body.classList.contains('is-table-mode');
    document.documentElement.classList.toggle('is-table-mode', inTable);
    document.body.classList.toggle('is-table-mode', inTable);
    if (inTable && !wasTable) window.scrollTo(0, 0);

    if (inTable && !appState.gameState) {
      arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
      render();
      return;
    }
    if (inTable && appState.gameState) renderTable(appCtx, appState.gameState);
    else if (appState.view === ArenaView.Online) renderOnline(appCtx);
    else rootEl.replaceChildren();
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
    toggleMute,
  };

  function navigate(view: ArenaView) {
    clearBotTimer();
    closeModal();
    arenaStore.dispatch(arenaActions.viewChanged(view));
    if (view === ArenaView.Online) realtime.connect();
    render();
  }

  function launchGame(gameId: GameId) {
    if (appState.mode === PlayMode.Online) {
      arenaStore.dispatch(arenaActions.onlineGameSelected(gameId));
      realtime.connect();
      render();
    } else {
      startLocalGame(gameId, appState.mode);
    }
  }

  modalRootEl.addEventListener('click', (e) => {
    if (e.target === modalRootEl) closeModal();
  }, { signal: listeners.signal });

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
  }, { signal: listeners.signal });

  function dispose() {
    listeners.abort();
    clearBotTimer();
    realtime.disconnect();
    closeModal();
    document.documentElement.classList.remove('is-table-mode');
    document.body.classList.remove('is-table-mode');
  }

  onMutedChange(audio.muted);
  initTetPetals();
  render();
  return { navigate, launchGame, toggleMute, dispose };
}
