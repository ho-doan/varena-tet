/** Browser controller for the existing game tables and realtime rooms. */

import { needsComparison } from './showdown.ts';
import { audio } from './audio.ts';
import { nextPokerDealer } from './engines/poker.ts';
import { GAME_META, createGameState } from './engines.ts';
import { expireTurn, playTurn, queueCards, startTurn } from './turns.ts';
import { chooseBotAction, interruptingBot } from './bots.ts';
import type { GameId } from './engines/meta';
import { isViewer, type Player, type PlayerAction, type TableState } from './gameTypes';
import { RealtimeClient, type Room } from './network';
import { TableSession, type TableFrame, type RoundSummary, type OnlineSession } from './table/TableSession';
import { emitEffect, playSound, emitResultEffect, toast } from './components/fx.ts';
import { REACTION_MAP } from './components/constants.ts';
import { ArenaView, PlayMode } from '../state/arena';
import { arenaActions, arenaStore } from '../state/arenaStore.ts';
import { computeIsMyTurn } from './table/selectors';
import { tienLenOpeningOrder } from './engines/tienlen';

interface GameEvents {
  onOnline(rooms: OnlineSession | null): void;
  onTable(frame: TableFrame | null): void;
  onMutedChange(muted: boolean): void;
  onResult(result: RoundSummary | null): void;
}

export function mountGame(events: GameEvents) {
  const { onOnline, onTable, onMutedChange, onResult } = events;
  const appState = new TableSession();
  let localOpeningOrder: string[] = [];
  let localPlayers: Room['players'] = [];
  const closeModal = () => onResult(null);
  let turnTimer: ReturnType<typeof setTimeout> | undefined;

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
      if (appState.view === ArenaView.Lobby || appState.isOnlineGame) render();
    },
    onWelcome: (msg) => {
      appState.rooms = msg.rooms || [];
      realtime.announce(appState.profile);
      if (appState.view === ArenaView.Lobby) render();
    },
    onRoomList: (rooms) => {
      appState.rooms = rooms || [];
      if (appState.view === ArenaView.Lobby && !appState.currentRoom) render();
    },
    onRoomState: (room, gameState) => {
      const previous = appState.currentRoom;
      const newRound = previous?.code !== room.code || previous.deal !== room.deal;
      const finished = gameState?.phase === 'gameover';
      const firstResult = finished && (newRound || appState.gameState?.phase !== 'gameover');
      const dealt = gameState?.players.some(p => p.id === realtime.playerId);
      appState.currentRoom = room;
      appState.watching = gameState;
      if (gameState && dealt && (!finished || appState.isOnlineGame || newRound)) {
        if (appState.mode !== PlayMode.Online) arenaStore.dispatch(arenaActions.modeChanged(PlayMode.Online));
        appState.isOnlineGame = true;
        appState.gameState = gameState;
        if (newRound || appState.view !== ArenaView.Table) {
          arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Table));
          appState.recordedEndKey = null;
          appState.round++;
          appState.lastBombKey = '';
        }
        render();
        notifyTable(gameState);
        if (firstResult) {
          recordIfNeeded(gameState, true);
          showEndModal();
        } else if (!finished) {
          closeModal();
        }
      } else {
        if (appState.isOnlineGame) returnToRoom();
        else render();
      }
    },
    onRoomLeft: () => {
      realtime.announce(appState.profile);
      appState.currentRoom = null;
      appState.watching = null;
      if (appState.isOnlineGame) returnToRoom();
      else render();
    },
    onReaction: (msg) => {
      if (!appState.currentRoom) return;
      playReactionVisual(msg.reactionId, msg.fromId, msg.targetId);
    },
    onSfx: (sound) => {
      if (sound !== 'win' && sound !== 'lose') playSound(sound);
    },
    onError: (err) => {
      playSound('error');
      toast(err || 'Có lỗi xảy ra.', true);
    },
  }, arenaStore.getState().account);

  function toggleMute() {
    const muted = audio.toggleMute();
    onMutedChange(muted);
    toast(muted ? 'Đã tắt âm thanh.' : 'Đã bật âm thanh.');
  }

  function getViewerPlayer() {
    const gs = appState.gameState;
    if (!gs) return null;
    const viewer = appState.isOnlineGame
      ? gs.players.find((p) => p.id === realtime.playerId)
      : gs.players[appState.activeLocalSeat];
    return viewer && isViewer(viewer) ? viewer : null;
  }

  function notifyTable(game: TableState) {
    if (game.bombEvent && game.bombEvent !== appState.lastBombKey) {
      appState.lastBombKey = game.bombEvent;
      emitEffect({ kind: 'callout', text: game.bombEvent, tone: 'danger', fireworks: !appState.isOnlineGame });
    }
    if (!appState.isOnlineGame && !needsComparison(game)) emitResultEffect(game, getViewerPlayer()?.id);
  }

  function playReactionVisual(reactionId: string, fromId: string, targetId: string | null) {
    emitEffect({ kind: 'reaction', reactionId, fromId, targetId });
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
        const round = appState.round;
        setTimeout(() => {
          if (listeners.signal.aborted || appState.view !== ArenaView.Table || appState.round !== round || !appState.gameState) return;
          playReactionVisual(reply, targetId, viewer.id);
        }, 950 + Math.floor(Math.random() * 500));
      }
    }
  }

  function recordIfNeeded(gs: TableState, isOnline: boolean) {
    const key = `${gs.gameId}_${gs.log}_${gs.players.map((p) => p.delta).join(',')}`;
    if (appState.recordedEndKey === key) return;
    appState.recordedEndKey = key;
    if (!isOnline) localOpeningOrder = tienLenOpeningOrder(gs);

    const meta = GAME_META[gs.gameId];
    const viewerId = isOnline ? realtime.playerId : 'human';
    const room = appState.currentRoom;
    const dealId = isOnline && room ? JSON.stringify([room.code, room.deal, viewerId]) : undefined;
    if (dealId && arenaStore.getState().history.some(match => match.dealId === dealId)) return;
    const myRow = gs.results?.find((r) => r.playerId === viewerId) || gs.results?.[0];
    const isLocal2 = appState.mode === PlayMode.LocalPair;

    arenaStore.dispatch(arenaActions.matchRecorded({
      affectsProfile: !isLocal2 && Boolean(myRow),
      match: {
        dealId,
        ts: Date.now(),
        gameName: meta ? meta.name : gs.gameId,
        mode: isOnline ? 'Bàn chung' : isLocal2 ? '2 người cùng máy' : 'Đấu Bot',
        winner: gs.results?.[0]?.name || '—',
        summary: myRow ? myRow.handLabel : gs.log,
        delta: isLocal2 ? 0 : (myRow?.delta || 0),
      },
    }));
  }

  function startLocalGame(gameId: GameId, mode = appState.mode) {
    clearBotTimer();
    clearTimeout(turnTimer);
    closeModal();
    const meta = GAME_META[gameId];
    if (!meta) return;

    arenaStore.dispatch(arenaActions.modeChanged(mode));
    appState.isOnlineGame = false;
    appState.recordedEndKey = null;
    appState.privacyLocked = false;

    if (appState.profile.chips < appState.betAmount * 2) {
      arenaStore.dispatch(arenaActions.chipsRefilled());
      toast('Lì xì thêm 2.000 lộc, chơi tiếp thôi!');
    }

    let players: Player[] = [];
    let dealerIndex = null;

    if (mode === PlayMode.LocalPair) {
      players = [
        { id: 'local_p1', name: 'Người chơi 1', avatar: appState.profile.avatar, chips: 2000, isBot: false },
        { id: 'local_p2', name: 'Người chơi 2', chips: 2000, isBot: false },
      ];
      dealerIndex = 1;
    } else {
      players = localPlayers.map(p => ({ ...p, chips: p.isBot ? 2000 : appState.profile.chips }));
      const human = players.findIndex(p => !p.isBot);
      dealerIndex = gameId === 'xidach' ? (appState.xidachAsDealer ? human : (human + players.length - 1) % players.length) : players.length - 1;
    }

    if (gameId !== 'tienlen') localOpeningOrder = [];
    const state = createGameState(gameId, players, {
      samInstantWin: arenaStore.getState().samInstantWin,
      samOpenerId: appState.gameState?.gameId === 'sam' ? appState.gameState.results?.[0]?.playerId : undefined,
      cateOpenerId: appState.gameState?.gameId === 'cate' ? appState.gameState.results?.[0]?.playerId : undefined,
      phomFish: arenaStore.getState().phomFish,
      phomProgressive: arenaStore.getState().phomProgressive,
      tienLenOpeningOrder: localOpeningOrder,
      tienLenRules: arenaStore.getState().tienLenRules,
      betAmount: appState.betAmount,
      dealerIndex: gameId === 'poker' ? nextPokerDealer(appState.gameState, players) : dealerIndex,
    });
    startTurn(state);
    appState.gameState = state;
    arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Table));
    appState.round++;
    appState.lastBombKey = '';
    if (mode === PlayMode.LocalPair) {
      appState.activeLocalSeat = (gameId === 'binh' || gameId === 'cao') ? 0 : state.currentTurn;
      appState.privacyLocked = true;
    } else {
      appState.activeLocalSeat = players.findIndex(p => !p.isBot);
    }

    playSound('deal');
    render();
    if (state.phase === 'gameover') {
      appState.privacyLocked = false;
      recordIfNeeded(state, false);
      showEndModal();
    } else if (mode === PlayMode.Bot) scheduleLocalBotTurn();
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
      appState.privacyLocked = true;
      if (gs.gameId === 'binh' || gs.gameId === 'cao') startTurn(gs);
    }
  }

  function expireLocal() {
    const gs = appState.gameState;
    if (!gs || 'stockCount' in gs || appState.isOnlineGame || appState.view !== ArenaView.Table ||
        !gs.turnEndsAt || Date.now() < gs.turnEndsAt) return false;
    const seat = appState.activeLocalSeat;
    const expired = expireTurn(gs, appState.mode === PlayMode.LocalPair ? seat : undefined);
    if (!expired.length) return false;
    clearBotTimer();
    if (gs.phase === 'gameover') {
      appState.privacyLocked = false;
      recordIfNeeded(gs, false);
    } else maybeHandOffLocal2(seat);
    render();
    notifyTable(gs);
    if (gs.phase === 'gameover') showEndModal();
    else if (appState.mode === PlayMode.Bot) scheduleLocalBotTurn();
    return true;
  }

  function preselect(cardIds: string[]) {
    const game = appState.gameState;
    const viewer = getViewerPlayer();
    if (!game || !viewer) return;
    if (appState.isOnlineGame) realtime.queueCards(cardIds);
    else if (!('stockCount' in game) && !expireLocal() && queueCards(game, viewer.id, cardIds)) render();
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

    if ('stockCount' in gs || expireLocal()) return;
    const prevSeat = appState.activeLocalSeat;
    const previousPot = gs.pot ?? 0;
    const res = playTurn(gs, viewer.id, action);
    if (!res.ok) {
      playSound('error');
      toast(res.error || 'Nước đi không hợp lệ.', true);
      return;
    }
    if (res.sound && !(isGameOver(gs) && needsComparison(gs))) playSound(res.sound);

    if (gs.phase === 'gameover') recordIfNeeded(gs, false);
    else maybeHandOffLocal2(prevSeat);

    render();
    notifyTable(gs);
    if (action.type === 'raise' || action.type === 'call' || action.type === 'allin') {
      emitEffect({ kind: 'chips', amount: Math.max(0, (gs.pot ?? 0) - previousPot) });
    }

    if (gs.phase === 'gameover') {
      if (needsComparison(gs)) showEndModal();
      else setTimeout(showEndModal, 280);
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
      const cur = interruptingBot(gs) ?? gs.players[gs.currentTurn];
      if (cur && cur.isBot) botPlayer = cur;
    }
    if (!botPlayer) return;

    appState.botTimer = setTimeout(() => {
      appState.botTimer = null;
      if (appState.gameState !== gs || gs.phase === 'gameover' || expireLocal()) return;
      const action = chooseBotAction(gs, botPlayer.id);
      if (!action) return;
      const res = playTurn(gs, botPlayer.id, action);
      if (res.ok && res.sound && !(isGameOver(gs) && needsComparison(gs))) playSound(res.sound);

      if (isGameOver(gs)) {
        recordIfNeeded(gs, false);
        render();
        notifyTable(gs);
        if (needsComparison(gs)) showEndModal();
        else setTimeout(showEndModal, 340);
      } else {
        render();
        notifyTable(gs);
        scheduleLocalBotTurn();
      }
    }, 720);
  }

  function returnToRoom() {
    appState.isOnlineGame = false;
    appState.gameState = null;
    closeModal();
    arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
    render();
  }

  function finishReview() {
    const room = appState.currentRoom;
    if (appState.isOnlineGame && room?.players.some(p => p.id === realtime.playerId && p.reviewing)) {
      realtime.finishReview(room.deal);
    }
  }

  function showEndModal() {
    const game = appState.gameState;
    if (listeners.signal.aborted || appState.view !== ArenaView.Table || game?.phase !== 'gameover' || !game.results) return;
    const online = appState.isOnlineGame;
    onResult({
      game, online, onClose: () => { finishReview(); closeModal(); },
      viewerId: appState.mode === PlayMode.LocalPair ? undefined : getViewerPlayer()?.id,
      onReplay: appCtx.replay,
    });
  }

  function render() {
    if (listeners.signal.aborted) return;
    const inTable = appState.view === ArenaView.Table;

    if (inTable && !appState.gameState) {
      arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
      render();
      return;
    }
    const game = appState.gameState;
    const viewer = inTable ? getViewerPlayer() : null;
    clearTimeout(turnTimer);
    if (inTable && game?.turnEndsAt && !appState.isOnlineGame) {
      turnTimer = setTimeout(() => {
        if (!expireLocal()) render();
      }, Math.max(0, game.turnEndsAt - Date.now()));
    }
    onOnline(inTable ? null : { appState, realtime, closeLocal });
    onTable(game && viewer ? {
      ctx: appCtx, game, viewer, isMyTurn: computeIsMyTurn(game, viewer),
      round: appState.round, deal: appState.round !== lastDealtRound,
    } : null);
    if (viewer && !appState.privacyLocked) lastDealtRound = appState.round;
  }

  let lastDealtRound = 0;
  const appCtx = {
    appState, realtime, closeLocal, getViewerPlayer, dispatchPlayerAction, preselect, showEndModal, sendReaction, toggleMute,
    leave() {
      clearBotTimer();
      closeModal();
      if (appState.isOnlineGame) realtime.leaveRoom();
      else {
        appState.gameState = null;
        arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
        render();
      }
    },
    replay() {
      if (appState.isOnlineGame) {
        finishReview();
        return returnToRoom();
      }
      const game = appState.gameState;
      if (!game) return;
      if (game.phase === 'gameover' && appState.mode === PlayMode.Bot && localPlayers.some(p => !p.autoReady)) {
        appState.localSetup = {
          gameId: game.gameId,
          players: localPlayers.map(p => ({ ...p, ready: p.autoReady, chips: p.isBot ? 2000 : appState.profile.chips })),
        };
        closeModal();
        arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
        render();
        return;
      }
      startLocalGame(game.gameId, appState.mode);
    },
    toggleDealer() {
      appState.xidachAsDealer = !appState.xidachAsDealer;
      startLocalGame('xidach', PlayMode.Bot);
    },
    unlock() {
      appState.privacyLocked = false;
      playSound('flip');
      render();
    },
  };

  function closeLocal() {
    appState.localSetup = null;
    appState.gameState = null;
    render();
  }

  function launchGame(gameId: GameId, players?: Room['players']) {
    appState.localSetup = null;
    localPlayers = players ?? [];
    startLocalGame(gameId, players ? PlayMode.Bot : PlayMode.LocalPair);
  }

  function dispose() {
    listeners.abort();
    clearTimeout(turnTimer);
    clearBotTimer();
    realtime.disconnect();
    closeModal();
  }

  onMutedChange(audio.muted);
  realtime.connect();
  render();
  return { launchGame, toggleMute, dispose };
}
