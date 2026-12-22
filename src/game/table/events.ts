/**
 * Table Event Bindings — static shell actions, card selection/swap/flip, and action bar handlers.
 */

import type { TableContext, TableSession } from '../table/TableSession';
import type { GameId } from '../engines/meta';
import { ArenaView } from '../../state/arena';
import { arenaActions, arenaStore } from '../../state/arenaStore.ts';

import { escapeHtml } from '../cards.ts';
import { findValidTienLenPlays } from '../engines.ts';
import { REACTION_ITEMS } from '../components/constants.ts';
import { formatChips, syncSelectionActionButtons } from '../components/utils.ts';
import { playSound, toast } from '../components/fx.ts';

function closeSeatReactionMenu() {
  const pop = document.getElementById('seat-react-popover');
  if (pop) pop.hidden = true;
}

function clearTargetPickMode(appState: TableSession) {
  appState.pendingReactionId = null;
  document.getElementById('felt-table')?.classList.remove('is-picking-target');
  const tip = document.getElementById('reaction-pick-tip');
  if (tip) tip.hidden = true;
}

function openSeatReactionMenu(ctx: TableContext, seatEl: HTMLElement) {
  const { appState, sendReaction } = ctx;
  const targetId = seatEl.dataset.seatId;
  if (!targetId) return;
  const gs = appState.gameState;
  const targetName = gs?.players?.find((p) => p.id === targetId)?.name || 'Đối thủ';

  let pop = document.getElementById('seat-react-popover');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'seat-react-popover';
    pop.className = 'seat-react-popover';
    pop.hidden = true;
    document.body.appendChild(pop);
  }

  pop.innerHTML = `
    <div class="seat-react-head">
      <span>Tương tác với <strong>${escapeHtml(targetName)}</strong></span>
      <button type="button" class="seat-react-close" aria-label="Đóng">×</button>
    </div>
    <div class="seat-react-grid">
      ${REACTION_ITEMS.map((item) => `
        <button type="button" class="seat-react-btn" data-seat-react="${item.id}" title="${escapeHtml(item.label)}">
          <span class="emote-throw-ico">${item.icon}</span>
          <span class="emote-throw-lbl">${escapeHtml(item.label)}</span>
        </button>
      `).join('')}
    </div>
  `;

  pop.hidden = false;
  const sr = seatEl.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  let left = sr.left + sr.width / 2 - pr.width / 2;
  let top = sr.bottom + 8;
  if (top + pr.height > window.innerHeight - 10) {
    top = Math.max(10, sr.top - pr.height - 8);
  }
  left = Math.max(8, Math.min(window.innerWidth - pr.width - 8, left));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;

  pop.querySelector<HTMLElement>('.seat-react-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSeatReactionMenu();
  });
  pop.querySelectorAll<HTMLElement>('[data-seat-react]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const reactionId = btn.dataset.seatReact;
      if (!reactionId) return;
      closeSeatReactionMenu();
      sendReaction?.(reactionId, targetId);
    });
  });
  pop.onclick = (e) => e.stopPropagation();
}

export function bindTableStaticEvents(ctx: TableContext) {
  const { appState, realtime, clearBotTimer, closeModal, render, sendReaction } = ctx;

  document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
    clearBotTimer();
    closeModal();
    closeSeatReactionMenu();
    clearTargetPickMode(appState);
    if (appState.isOnlineGame) {
      realtime.leaveRoom();
    } else {
      arenaStore.dispatch(arenaActions.viewChanged(ArenaView.Lobby));
      appState.gameState = null;
      render();
    }
  });

  document.getElementById('btn-unlock-veil')?.addEventListener('click', () => {
    appState.privacyLocked = false;
    playSound('flip');
    render();
  });

  document.getElementById('table-chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('table-chat-input');
    if (input instanceof HTMLInputElement && input.value.trim()) {
      realtime.sendChat(input.value.trim());
      input.value = '';
    }
  });

  const seatsLayer = document.getElementById('table-seats-layer');
  seatsLayer?.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const seatEl = e.target.closest<HTMLElement>('.seat-box[data-seat-id]');
    if (!seatEl) return;
    e.stopPropagation();
    const emotePop = document.getElementById('emote-popover');
    if (emotePop) emotePop.hidden = true;

    if (appState.pendingReactionId) {
      const rid = appState.pendingReactionId;
      clearTargetPickMode(appState);
      sendReaction?.(rid, seatEl.dataset.seatId);
      return;
    }
    openSeatReactionMenu(ctx, seatEl);
  });

  seatsLayer?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!(e.target instanceof Element)) return;
    const seatEl = e.target.closest<HTMLElement>('.seat-box[data-seat-id]');
    if (!seatEl) return;
    e.preventDefault();
    e.stopPropagation();
    openSeatReactionMenu(ctx, seatEl);
  });
}

export function bindViewerZoneEvents(ctx: TableContext, gameId: GameId) {
  const { rootEl, appState, getViewerPlayer, dispatchPlayerAction } = ctx;

  if (gameId === 'tienlen' || gameId === 'phom') {
    rootEl.querySelectorAll<HTMLElement>('#player-cards-stage .card[data-card-id]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = el.dataset.cardId;
        if (!cid) return;
        let lifting = true;
        if (gameId === 'phom') {
          if (appState.selectedCardIds.has(cid)) {
            appState.selectedCardIds.clear();
            el.classList.remove('is-selected');
            el.setAttribute('aria-pressed', 'false');
            lifting = false;
          } else {
            rootEl.querySelectorAll<HTMLElement>('#player-cards-stage .card.is-selected').forEach((prev) => {
              prev.classList.remove('is-selected');
              prev.setAttribute('aria-pressed', 'false');
            });
            appState.selectedCardIds.clear();
            appState.selectedCardIds.add(cid);
            el.classList.add('is-selected');
            el.setAttribute('aria-pressed', 'true');
            lifting = true;
          }
        } else {
          if (appState.selectedCardIds.has(cid)) {
            appState.selectedCardIds.delete(cid);
            el.classList.remove('is-selected');
            el.setAttribute('aria-pressed', 'false');
            lifting = false;
          } else {
            appState.selectedCardIds.add(cid);
            el.classList.add('is-selected');
            el.setAttribute('aria-pressed', 'true');
            lifting = true;
          }
        }
        playSound('select', lifting);
        syncSelectionActionButtons(appState, getViewerPlayer());
      });
    });
  }

  if (gameId === 'binh') {
    rootEl.querySelectorAll<HTMLElement>('#player-cards-stage [data-binh-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.binhIdx);
        if (appState.binhSwapIdx === null) {
          appState.binhSwapIdx = idx;
          el.classList.add('is-selected');
          el.setAttribute('aria-pressed', 'true');
          playSound('select', true);
        } else if (appState.binhSwapIdx === idx) {
          appState.binhSwapIdx = null;
          el.classList.remove('is-selected');
          el.setAttribute('aria-pressed', 'false');
          playSound('select', false);
        } else {
          const i = appState.binhSwapIdx;
          appState.binhSwapIdx = null;
          dispatchPlayerAction({ type: 'swap', i, j: idx });
        }
      });
    });
  }

  if (gameId === 'cao') {
    rootEl.querySelectorAll<HTMLElement>('#player-cards-stage [data-cao-flip]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.classList.contains('is-flipped')) return;
        const cardIndex = Number(el.dataset.caoFlip);
        el.classList.add('is-flipped');
        el.classList.remove('is-interactive');
        el.toggleAttribute('disabled', true);
        playSound('flip');
        setTimeout(() => {
          dispatchPlayerAction({ type: 'flip_one', cardIndex });
        }, 420);
      });
    });
  }
}

export function bindActionBarEvents(ctx: TableContext) {
  const {
    rootEl,
    appState,
    realtime,
    getViewerPlayer,
    dispatchPlayerAction,
    startLocalGame,
    showEndModal,
    render,
  } = ctx;

  document.getElementById('btn-bar-redeal')?.addEventListener('click', () => {
    const liveGs = appState.gameState;
    if (appState.isOnlineGame) realtime.startGame();
    else if (liveGs) startLocalGame(liveGs.gameId, appState.mode);
  });
  document.getElementById('btn-show-summary')?.addEventListener('click', showEndModal);

  document.getElementById('btn-tl-play')?.addEventListener('click', () => {
    dispatchPlayerAction({ type: 'play', cardIds: Array.from(appState.selectedCardIds) });
  });
  document.getElementById('btn-tl-pass')?.addEventListener('click', () => {
    dispatchPlayerAction({ type: 'pass' });
  });
  document.getElementById('btn-tl-sort')?.addEventListener('click', () => {
    appState.tlSortBySuit = !appState.tlSortBySuit;
    playSound('select', true);
    render();
  });
  document.getElementById('btn-tl-hint')?.addEventListener('click', () => {
    const liveGs = appState.gameState;
    const liveViewer = getViewerPlayer();
    if (!liveGs || !liveViewer) return;
    const valid = findValidTienLenPlays(liveViewer.hand, liveGs.lastCombo ?? null, liveGs.mustIncludeCardId);
    if (!valid.length) {
      toast('Không có bộ bài chặn được — hãy nhấn Bỏ lượt.', true);
      return;
    }
    appState.selectedCardIds = new Set(valid[0].cards.map((c) => c.id));
    rootEl.querySelectorAll<HTMLElement>('#player-cards-stage .card[data-card-id]').forEach((el) => {
      const sel = appState.selectedCardIds.has(el.dataset.cardId ?? '');
      el.classList.toggle('is-selected', sel);
      el.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    syncSelectionActionButtons(appState, liveViewer);
    playSound('select', true);
    toast(`Gợi ý: ${valid[0].label}`);
  });

  document.getElementById('btn-phom-draw')?.addEventListener('click', () => dispatchPlayerAction({ type: 'draw' }));
  document.getElementById('btn-phom-eat')?.addEventListener('click', () => dispatchPlayerAction({ type: 'eat' }));
  document.getElementById('btn-phom-discard')?.addEventListener('click', () => {
    const cid = Array.from(appState.selectedCardIds)[0];
    if (cid) dispatchPlayerAction({ type: 'discard', cardId: cid });
  });

  document.getElementById('btn-binh-auto')?.addEventListener('click', () => dispatchPlayerAction({ type: 'auto' }));
  document.getElementById('btn-binh-submit')?.addEventListener('click', () => {
    const liveViewer = getViewerPlayer();
    if (!liveViewer) return;
    dispatchPlayerAction({ type: 'submit', cardIds: liveViewer.hand.map((c) => c.id) });
  });

  document.getElementById('btn-cao-reveal')?.addEventListener('click', () => {
    rootEl.querySelectorAll<HTMLElement>('#player-cards-stage [data-cao-flip]').forEach((el, i) => {
      setTimeout(() => {
        el.classList.add('is-flipped');
        el.classList.remove('is-interactive');
        el.toggleAttribute('disabled', true);
      }, i * 110);
    });
    playSound('flip');
    setTimeout(() => {
      dispatchPlayerAction({ type: 'reveal_all' });
    }, 520);
  });

  const slider = document.querySelector<HTMLInputElement>('#raise-slider');
  const readout = document.getElementById('raise-readout');
  slider?.addEventListener('input', () => {
    const liveGs = appState.gameState;
    appState.raiseAmount = Number(slider.value) || liveGs?.betAmount || 100;
    if (readout) readout.textContent = formatChips(appState.raiseAmount);
  });
  document.getElementById('btn-bet-fold')?.addEventListener('click', () => dispatchPlayerAction({ type: 'fold' }));
  document.getElementById('btn-bet-call')?.addEventListener('click', () => dispatchPlayerAction({ type: 'call' }));
  document.getElementById('btn-bet-raise')?.addEventListener('click', () => {
    const liveGs = appState.gameState;
    dispatchPlayerAction({ type: 'raise', amount: appState.raiseAmount || liveGs?.betAmount || 100 });
  });
  document.getElementById('btn-bet-allin')?.addEventListener('click', () => dispatchPlayerAction({ type: 'allin' }));

  document.getElementById('btn-xd-hit')?.addEventListener('click', () => dispatchPlayerAction({ type: 'hit' }));
  document.getElementById('btn-xd-stand')?.addEventListener('click', () => dispatchPlayerAction({ type: 'stand' }));
}
