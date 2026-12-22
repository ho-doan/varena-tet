/**
 * Table Center Arena — zero-flicker patching for Tiến Lên plays, Phỏm stock/discard, and pot displays.
 */

import type { TableContext } from '../table/TableSession';
import type { TableState, Viewer } from '../gameTypes';
import { renderCardFaceHtml, renderCardBackHtml } from '../cards.ts';
import { selectPhomActions } from './selectors';
import { CHIP_STACK_SVG } from '../components/icons.ts';
import { formatChips, setHtmlIfChanged } from '../components/utils.ts';

export function patchCenterArena(ctx: TableContext, gs: TableState, viewer: Viewer) {
  const { appState, getViewerPlayer, dispatchPlayerAction } = ctx;
  const stageEl = document.getElementById('center-stage');
  const bombEl = document.getElementById('center-bomb-banner');
  const logEl = document.getElementById('center-log-banner');

  if (logEl) {
    const nextLog = gs.log || '';
    if (logEl.textContent !== nextLog) logEl.textContent = nextLog;
    logEl.hidden = !nextLog;
  }

  if (bombEl) {
    const showBomb = gs.gameId === 'tienlen' && Boolean(gs.bombEvent);
    bombEl.hidden = !showBomb;
    if (showBomb && bombEl.textContent !== gs.bombEvent) {
      bombEl.textContent = gs.bombEvent ?? '';
    }
  }

  if (!stageEl) return;

  if (gs.gameId === 'tienlen') {
    const comboKey = gs.lastCombo ? `${gs.lastPlayerIndex}_${gs.lastCombo.cards.map((c) => c.id).join(',')}` : '';
    const stageSig = `tl|${comboKey || 'EMPTY'}`;
    if (stageEl.dataset.sig !== stageSig) {
      stageEl.dataset.sig = stageSig;
      const isNewPlay = Boolean(comboKey && comboKey !== appState.lastComboKey);
      appState.lastComboKey = comboKey;
      const comboLen = gs.lastCombo?.cards?.length || 0;
      const longClass = comboLen >= 6 ? 'is-long' : '';
      const cardsHtml = gs.lastCombo
        ? gs.lastCombo.cards.map((c, i) => {
            const spread = comboLen >= 6
              ? (i - (comboLen - 1) / 2) * 1.4
              : (i - (comboLen - 1) / 2) * 3.2;
            return renderCardFaceHtml(c, {
              size: 'md',
              animate: isNewPlay,
              animClass: 'anim-play',
              dealDelay: i * 32,
              tilt: spread,
              zIndex: i + 1,
            });
          }).join('')
        : `<div style="font-size:13.5px;color:rgba(255,244,218,0.72)">Bàn trống — đánh tổ hợp mới</div>`;
      stageEl.innerHTML = `<div class="center-cards ${longClass}" data-len="${comboLen}">${isNewPlay ? `<span class="trick-ripple" aria-hidden="true"></span>` : ''}${cardsHtml}</div>`;
    }
    return;
  }

  if (gs.gameId === 'phom') {
    const { canDraw, canEat } = selectPhomActions(gs, viewer, appState.selectedCardIds.size);
    const topDisc = gs.lastDiscard?.card || null;
    const fromName = gs.lastDiscard ? (gs.players[gs.lastDiscard.fromIndex]?.name || '') : '';
    const stockLen = gs.stockCount ?? (gs.stock ? gs.stock.length : 0);

    if (stageEl.dataset.sig !== 'phom_shell') {
      stageEl.dataset.sig = 'phom_shell';
      stageEl.innerHTML = `
        <div class="phom-center">
          <div class="phom-pile">
            <div class="phom-stock-stack">
              ${renderCardBackHtml({
                size: 'md',
                interactive: true,
                label: 'Bốc bài từ nọc',
                dataAttrs: 'id="center-draw-stock"',
              })}
            </div>
            <span id="phom-stock-label">Nọc (${stockLen} lá)</span>
          </div>
          <div class="phom-pile">
            <div id="phom-discard-slot"></div>
            <span id="phom-discard-label">Lá vừa đánh</span>
          </div>
        </div>
      `;
      document.getElementById('center-draw-stock')?.addEventListener('click', () => {
        const liveGs = appState.gameState;
        const liveViewer = getViewerPlayer();
        if (liveGs && liveViewer && selectPhomActions(liveGs, liveViewer, appState.selectedCardIds.size).canDraw) {
          dispatchPlayerAction({ type: 'draw' });
        }
      });
    }

    const stockBtn = document.getElementById('center-draw-stock');
    if (stockBtn instanceof HTMLButtonElement) {
      stockBtn.classList.toggle('is-interactive', canDraw);
      stockBtn.disabled = !canDraw;
    }
    const stockLbl = document.getElementById('phom-stock-label');
    const nextStockLbl = `Nọc (${stockLen} lá)`;
    if (stockLbl && stockLbl.textContent !== nextStockLbl) stockLbl.textContent = nextStockLbl;

    const discLbl = document.getElementById('phom-discard-label');
    const nextDiscLbl = fromName ? `Rác của ${fromName}` : 'Lá vừa đánh';
    if (discLbl && discLbl.textContent !== nextDiscLbl) discLbl.textContent = nextDiscLbl;

    const discSlot = document.getElementById('phom-discard-slot');
    const discSig = `${topDisc?.id || 'NONE'}|${canEat ? 1 : 0}`;
    if (setHtmlIfChanged(discSlot, discSig, () => (
      topDisc
        ? renderCardFaceHtml(topDisc, {
            size: 'md',
            interactive: canEat,
            selected: canEat,
            extraClass: canEat ? 'is-eatable-pulse' : '',
            badge: canEat ? 'Ăn được' : '',
            dataAttrs: 'id="center-eat-card"',
          })
        : `<div class="card card-md" style="opacity:0.28;background:rgba(0,0,0,0.2);border:1px dashed var(--brass);border-radius:7px"></div>`
    ))) {
      document.getElementById('center-eat-card')?.addEventListener('click', () => {
        const liveGs = appState.gameState;
        const liveViewer = getViewerPlayer();
        if (liveGs && liveViewer && selectPhomActions(liveGs, liveViewer, appState.selectedCardIds.size).canEat) {
          dispatchPlayerAction({ type: 'eat' });
        }
      });
    }
    return;
  }

  const potShellSig = `pot_${gs.gameId}`;
  if (stageEl.dataset.sig !== potShellSig) {
    stageEl.dataset.sig = potShellSig;
    stageEl.innerHTML = `
      <div class="pot-display tabular-nums">${CHIP_STACK_SVG}<span id="center-pot-text"></span></div>
      <div id="center-pot-sub" style="font-size:13px;color:var(--ink-secondary)"></div>
    `;
  }
  const potTextEl = document.getElementById('center-pot-text');
  const potSubEl = document.getElementById('center-pot-sub');
  let nextPot = '';
  let nextSub = '';
  if (gs.gameId === 'lieng' || gs.gameId === 'cao' || gs.gameId === 'to') {
    nextPot = `${formatChips(gs.pot ?? 0)}`;
    if (gs.gameId === 'to') {
      nextSub = `Vòng ${(gs.street ?? 2) - 1}/4 (${gs.street ?? 2} lá) · Mức tố vòng này: ${formatChips(gs.currentBet ?? 0)}`;
    } else if (gs.gameId === 'lieng') {
      nextSub = `Mức theo hiện tại: ${formatChips(gs.currentBet ?? 0)} chip`;
    }
  } else if (gs.gameId === 'xidach') {
    nextPot = `Cược bàn ${formatChips(gs.betAmount)}`;
  } else if (gs.gameId === 'binh') {
    nextPot = `Mậu Binh · ${formatChips(gs.betAmount)}/chi`;
  }
  if (potTextEl && potTextEl.textContent !== nextPot) potTextEl.textContent = nextPot;
  if (potSubEl) {
    potSubEl.hidden = !nextSub;
    if (potSubEl.textContent !== nextSub) potSubEl.textContent = nextSub;
  }
}
