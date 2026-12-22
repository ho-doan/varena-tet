/**
 * Table Viewer Zone & Action Bar — player badge, Phỏm tray, Mậu Binh 3-chi,
 * Bài Cào 3D flip slots, standard hands, and tactile 3D action buttons.
 */

import {
  sortCardsTienLen,
  sortCardsBySuit,
  escapeHtml,
  renderCardFaceHtml,
  renderFlipCardHtml,
} from '../cards.js';
import {
  canEatForPhom,
  validateBinhArrangement,
  evaluateLiengHand,
  evaluateCaoHand,
  evaluatePokerHand,
  evaluateXiDachHand,
} from '../engines.js';
import { EMOTE_LIST, REACTION_ITEMS } from '../components/constants.js';
import { COIN_SVG } from '../components/icons.js';
import { formatChips, getAvatarUrl, setHtmlIfChanged } from '../components/utils.js';
import { bindViewerZoneEvents } from './events.js';

function buildEmoteDockHtml() {
  return `
    <div class="emote-dock">
      <button type="button" class="emote-trigger" id="btn-emote-toggle" aria-label="Gửi biểu cảm hoặc ném vật phẩm" title="Biểu cảm & Tương tác">🧨</button>
      <div class="emote-popover" id="emote-popover" hidden>
        <div class="emote-row-emoji">
          ${EMOTE_LIST.map((em) => `<button type="button" class="emote-emoji-btn" data-emote="${em}" title="Biểu cảm">${em}</button>`).join('')}
        </div>
        <div class="emote-divider" role="separator"></div>
        <div class="emote-row-label">Chạm để ném / tặng đối thủ</div>
        <div class="emote-grid-throws">
          ${REACTION_ITEMS.map((item) => `
            <button type="button" class="emote-throw-btn" data-throw="${item.id}" title="${escapeHtml(item.label)}">
              <span class="emote-throw-ico">${item.icon}</span>
              <span class="emote-throw-lbl">${escapeHtml(item.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function wireEmoteDock(ctx, infoEl) {
  const { appState, sendReaction } = ctx;
  const toggle = infoEl.querySelector('#btn-emote-toggle');
  const pop = infoEl.querySelector('#emote-popover');
  toggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const seatPop = document.getElementById('seat-react-popover');
    if (seatPop) seatPop.hidden = true;
    if (pop) pop.hidden = !pop.hidden;
  });
  pop?.querySelectorAll('[data-emote]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const em = btn.dataset.emote;
      pop.hidden = true;
      sendReaction?.(em, null);
    });
  });
  pop?.querySelectorAll('[data-throw]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const reactionId = btn.dataset.throw;
      pop.hidden = true;
      const opponents = Array.from(document.querySelectorAll('#table-seats-layer .seat-box[data-seat-id]'));
      if (opponents.length === 1) {
        sendReaction?.(reactionId, opponents[0].dataset.seatId);
      } else if (opponents.length > 1) {
        appState.pendingReactionId = reactionId;
        const table = document.getElementById('felt-table');
        table?.classList.add('is-picking-target');
        const tip = document.getElementById('reaction-pick-tip');
        if (tip) {
          const meta = REACTION_ITEMS.find((x) => x.id === reactionId);
          tip.textContent = `Chọn đối thủ để ${meta ? meta.label.toLowerCase() : 'gửi'} (chạm nền để hủy)`;
          tip.hidden = false;
        }
      }
    });
  });
}

export function patchViewerZone(ctx, gs, viewer, isMyTurn, showAll) {
  const { appState, realtime } = ctx;
  const infoEl = document.getElementById('player-info-strip');
  const stageEl = document.getElementById('player-cards-stage');
  if (!infoEl || !stageEl) return;

  const myHand = (viewer.hand || []).filter((c) => !c.hidden);
  patchPhomTray(gs, viewer, showAll);

  if (gs.gameId === 'binh' && myHand.length === 13) {
    patchBinhViewer(ctx, gs, viewer, myHand, infoEl, stageEl, showAll);
    return;
  }

  let displayHand = myHand;
  if (gs.gameId === 'tienlen') {
    displayHand = appState.tlSortBySuit ? sortCardsBySuit(myHand) : sortCardsTienLen(myHand);
  }

  let handSummary = '';
  if (gs.gameId === 'lieng' && myHand.length === 3) {
    handSummary = evaluateLiengHand(myHand).label;
  } else if (gs.gameId === 'cao' && myHand.length === 3 && viewer.revealed?.every(Boolean)) {
    handSummary = evaluateCaoHand(myHand).label;
  } else if (gs.gameId === 'to' && myHand.length >= 2) {
    handSummary = evaluatePokerHand(myHand).label;
  } else if (gs.gameId === 'xidach' && myHand.length >= 2) {
    handSummary = evaluateXiDachHand(myHand).label;
  } else if (gs.gameId === 'phom') {
    handSummary = gs.turnStep === 'draw_or_eat' && isMyTurn
      ? 'Hãy bốc bài hoặc ăn bài'
      : gs.turnStep === 'discard' && isMyTurn ? 'Chọn 1 lá rác để đánh' : '';
  }

  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  const infoSig = `${viewer.id}|${viewer.name}|${viewer.isDealer ? 1 : 0}|${viewer.chips}|${handSummary}|${isMyTurn ? 1 : 0}`;
  if (setHtmlIfChanged(infoEl, infoSig, () => `
    <div class="player-badge-pill ${isMyTurn ? 'is-turn' : ''}">
      <span class="mini-avatar-wrap ${isMyTurn ? 'is-turn' : ''}">
        <span class="seat-turn-ring" aria-hidden="true"></span>
        <img class="mini-avatar" src="${getAvatarUrl(viewer, viewerIdx)}" alt="" draggable="false" />
      </span>
      <strong>${escapeHtml(viewer.name)}${viewer.isDealer ? ' (Cái)' : ''}</strong>
      <span class="seat-chips tabular-nums">${COIN_SVG}${formatChips(viewer.chips)}</span>
    </div>
    ${handSummary ? `<span class="player-hand-label">${escapeHtml(handSummary)}</span>` : ''}
    ${isMyTurn ? `<span class="player-turn-label">Lượt bạn</span>` : ''}
    ${buildEmoteDockHtml()}
  `)) {
    wireEmoteDock(ctx, infoEl);
  }

  const cardOrderSig = displayHand.map((c) => c.id).join(',');
  const cardsStageSig = [
    gs.gameId,
    viewer.id,
    showAll ? 1 : 0,
    appState.tlSortBySuit ? 1 : 0,
    appState.dealAnimPending ? 'DEAL' : '',
    cardOrderSig,
  ].join('|');

  if (stageEl.dataset.sig !== cardsStageSig) {
    stageEl.dataset.sig = cardsStageSig;
    const animateDeal = appState.dealAnimPending;
    const handClass = displayHand.length <= 5 ? 'is-spread' : displayHand.length >= 11 ? 'is-compact' : '';
    const eatenIds = gs.gameId === 'phom' ? new Set((viewer.eaten || []).map((c) => c.id)) : null;
    const cardsHtml = displayHand.map((c, idx) => {
      if (gs.gameId === 'cao') {
        const flipped = showAll || Boolean(viewer.revealed?.[idx]);
        return renderFlipCardHtml(c, {
          size: 'lg',
          flipped,
          interactive: !flipped && !showAll,
          label: `Lật lá thứ ${idx + 1}`,
          dataAttrs: `data-cao-flip="${idx}"`,
          animate: animateDeal,
          dealDelay: idx * 70,
        });
      }
      const isSel = appState.selectedCardIds.has(c.id);
      const isEaten = Boolean(eatenIds && eatenIds.has(c.id));
      const interactive = !showAll && (gs.gameId === 'tienlen' || gs.gameId === 'phom');
      const isHoleCard = gs.gameId === 'to' && idx === 0 && !showAll;
      return renderCardFaceHtml(c, {
        size: displayHand.length >= 10 ? 'md' : 'lg',
        interactive,
        selected: isSel,
        extraClass: isEaten ? 'is-eaten-card' : '',
        badge: isHoleCard ? 'Lá úp' : isEaten ? 'Đã ăn' : '',
        animate: animateDeal,
        dealDelay: idx * 34,
        zIndex: idx + 1,
      });
    }).join('');

    if (animateDeal) appState.dealAnimPending = false;
    stageEl.innerHTML = `
      <div class="player-hand-wrap">
        <div class="player-hand ${handClass}">
          ${cardsHtml}
        </div>
      </div>
    `;
    bindViewerZoneEvents(ctx, gs.gameId);
  } else if (gs.gameId === 'cao') {
    stageEl.querySelectorAll('[data-cao-flip]').forEach((el) => {
      const idx = Number(el.dataset.caoFlip);
      const flipped = showAll || Boolean(viewer.revealed?.[idx]);
      el.classList.toggle('is-flipped', flipped);
      el.classList.toggle('is-interactive', !flipped && !showAll);
      el.disabled = flipped || showAll;
    });
  } else if (gs.gameId === 'tienlen' || gs.gameId === 'phom') {
    stageEl.querySelectorAll('.player-hand .card[data-card-id]').forEach((el) => {
      const sel = appState.selectedCardIds.has(el.dataset.cardId);
      if (el.classList.contains('is-selected') !== sel) {
        el.classList.toggle('is-selected', sel);
        el.setAttribute('aria-pressed', sel ? 'true' : 'false');
      }
    });
  }
}

function patchPhomTray(gs, viewer, showAll) {
  const phomTrayEl = document.getElementById('player-phom-tray');
  if (!phomTrayEl) return;
  if (gs.gameId !== 'phom') {
    phomTrayEl.hidden = true;
    return;
  }
  const myDiscs = viewer.discards || [];
  const myEaten = viewer.eaten || [];
  const myMelds = showAll && Array.isArray(viewer.melds) ? viewer.melds : [];
  const traySig = `${myDiscs.map((c) => c.id).join(',')}|${myEaten.map((c) => c.id).join(',')}|${myMelds.map((g) => g.map((c) => c.id).join('-')).join('/')}`;
  if (myDiscs.length || myEaten.length || myMelds.length) {
    phomTrayEl.hidden = false;
    setHtmlIfChanged(phomTrayEl, traySig, () => `
      ${myMelds.length ? `
        <div class="phom-tray-group">
          <span class="phom-tray-lbl">Phỏm:</span>
          ${myMelds.map((m) => `<div class="meld-group">${m.map((c) => renderCardFaceHtml(c, { size: 'sm', extraClass: 'is-meld-card' })).join('')}</div>`).join('')}
        </div>
      ` : ''}
      ${myEaten.length && !myMelds.length ? `
        <div class="phom-tray-group">
          <span class="phom-tray-lbl">Đã ăn:</span>
          <div class="phom-tray-cards">${myEaten.map((c) => renderCardFaceHtml(c, { size: 'sm', extraClass: 'is-eaten-card' })).join('')}</div>
        </div>
      ` : ''}
      ${myDiscs.length ? `
        <div class="phom-tray-group">
          <span class="phom-tray-lbl">Đã đánh:</span>
          <div class="phom-tray-cards">${myDiscs.map((c) => renderCardFaceHtml(c, { size: 'sm' })).join('')}</div>
        </div>
      ` : ''}
    `);
  } else {
    phomTrayEl.hidden = true;
  }
}

function patchBinhViewer(ctx, gs, viewer, myHand, infoEl, stageEl, showAll) {
  const { appState } = ctx;
  const evalRes = validateBinhArrangement(myHand);
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  const infoSig = `binh|${viewer.id}|${viewer.name}|${viewer.chips}|${evalRes.isFoul ? 1 : 0}`;
  if (setHtmlIfChanged(infoEl, infoSig, () => `
    <div class="player-badge-pill">
      <span class="mini-avatar-wrap"><img class="mini-avatar" src="${getAvatarUrl(viewer, viewerIdx)}" alt="" draggable="false" /></span>
      <strong>${escapeHtml(viewer.name)}</strong>
      <span class="seat-chips tabular-nums">${COIN_SVG}${formatChips(viewer.chips)}</span>
    </div>
    ${evalRes.isFoul ? `<span class="binh-foul-note">Binh lủng!</span>` : `<span style="color:var(--emerald-win);font-weight:600">Hợp lệ</span>`}
    ${buildEmoteDockHtml()}
  `)) {
    wireEmoteDock(ctx, infoEl);
  }

  const orderSig = `binh|${viewer.id}|${showAll ? 1 : 0}|${viewer.submitted ? 1 : 0}|${myHand.map((c) => c.id).join(',')}`;
  if (stageEl.dataset.sig !== orderSig) {
    stageEl.dataset.sig = orderSig;
    const renderChi = (cards, offset, title, label, key) => `
      <div class="binh-chi-row ${evalRes.isFoul ? 'is-foul' : ''}">
        <div class="binh-chi-meta">
          <strong>${title}</strong>
          <span data-binh-label="${key}">${escapeHtml(label)}</span>
        </div>
        <div class="binh-chi-cards">
          ${cards.map((c, idx) => renderCardFaceHtml(c, {
            size: 'md',
            interactive: !viewer.submitted && !showAll,
            selected: appState.binhSwapIdx === offset + idx,
            dataAttrs: `data-binh-idx="${offset + idx}"`,
          })).join('')}
        </div>
      </div>
    `;
    stageEl.innerHTML = `
      <div class="binh-board ${showAll ? 'is-showdown' : ''}">
        ${renderChi(myHand.slice(0, 3), 0, 'Chi đầu (3)', evalRes.top.label, 'top')}
        ${renderChi(myHand.slice(3, 8), 3, 'Chi giữa (5)', evalRes.mid.label, 'mid')}
        ${renderChi(myHand.slice(8, 13), 8, 'Chi cuối (5)', evalRes.bot.label, 'bot')}
      </div>
    `;
    bindViewerZoneEvents(ctx, gs.gameId);
  } else {
    stageEl.querySelector('.binh-board')?.classList.toggle('is-showdown', showAll);
    stageEl.querySelectorAll('[data-binh-idx]').forEach((el) => {
      const sel = appState.binhSwapIdx === Number(el.dataset.binhIdx);
      el.classList.toggle('is-selected', sel);
      el.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
    stageEl.querySelectorAll('.binh-chi-row').forEach((row) => {
      row.classList.toggle('is-foul', evalRes.isFoul);
    });
    const topLbl = stageEl.querySelector('[data-binh-label="top"]');
    const midLbl = stageEl.querySelector('[data-binh-label="mid"]');
    const botLbl = stageEl.querySelector('[data-binh-label="bot"]');
    if (topLbl && topLbl.textContent !== evalRes.top.label) topLbl.textContent = evalRes.top.label;
    if (midLbl && midLbl.textContent !== evalRes.mid.label) midLbl.textContent = evalRes.mid.label;
    if (botLbl && botLbl.textContent !== evalRes.bot.label) botLbl.textContent = evalRes.bot.label;
  }
}

export function renderActionBar(appState, realtime, gs, viewer, isMyTurn) {
  if (gs.phase === 'gameover') {
    const canRestart = !appState.isOnlineGame || appState.currentRoom?.hostId === realtime.playerId;
    return `
      <span style="color:var(--ink-secondary);font-size:13.5px">${escapeHtml(gs.log)}</span>
      <button type="button" class="btn-ghost btn-sm" id="btn-show-summary">Xem bảng điểm</button>
      ${canRestart ? `<button type="button" class="btn-gold btn-sm" id="btn-bar-redeal">Ván mới</button>` : ''}
    `;
  }

  if (gs.gameId === 'tienlen') {
    return `
      <button type="button" class="btn-gold" id="btn-tl-play" ${!isMyTurn || appState.selectedCardIds.size === 0 ? 'disabled' : ''}>
        <span class="lbl-full">Đánh bài (${appState.selectedCardIds.size})</span>
        <span class="lbl-short">Đánh (${appState.selectedCardIds.size})</span>
      </button>
      <button type="button" class="btn-ghost" id="btn-tl-pass" ${!isMyTurn || !gs.lastCombo ? 'disabled' : ''}>Bỏ lượt</button>
      <button type="button" class="btn-emerald" id="btn-tl-hint" ${!isMyTurn ? 'disabled' : ''}>Gợi ý</button>
      <button type="button" class="btn-ghost" id="btn-tl-sort">
        <span class="lbl-full">${appState.tlSortBySuit ? 'Xếp theo số' : 'Xếp theo chất'}</span>
        <span class="lbl-short">${appState.tlSortBySuit ? 'Xếp số' : 'Xếp chất'}</span>
      </button>
    `;
  }

  if (gs.gameId === 'phom') {
    const canDraw = isMyTurn && gs.turnStep === 'draw_or_eat';
    const canEat = canDraw && gs.lastDiscard && canEatForPhom(viewer.hand.filter((c) => !c.hidden), gs.lastDiscard.card, viewer.eaten || []);
    const canDiscard = isMyTurn && gs.turnStep === 'discard' && appState.selectedCardIds.size === 1;
    return `
      <button type="button" class="btn-emerald" id="btn-phom-eat" ${!canEat ? 'disabled' : ''}>Ăn bài</button>
      <button type="button" class="btn-ghost" id="btn-phom-draw" ${!canDraw ? 'disabled' : ''}>Bốc nọc</button>
      <button type="button" class="btn-gold" id="btn-phom-discard" ${!canDiscard ? 'disabled' : ''}>
        <span class="lbl-full">Đánh lá đã chọn</span>
        <span class="lbl-short">Đánh bài</span>
      </button>
    `;
  }

  if (gs.gameId === 'binh') {
    return `
      <button type="button" class="btn-emerald" id="btn-binh-auto" ${viewer.submitted ? 'disabled' : ''}>
        <span class="lbl-full">Tự xếp gợi ý</span>
        <span class="lbl-short">Tự xếp</span>
      </button>
      <button type="button" class="btn-gold" id="btn-binh-submit" ${viewer.submitted ? 'disabled' : ''}>
        ${viewer.submitted ? 'Đã báo binh…' : 'Báo binh xong'}
      </button>
    `;
  }

  if (gs.gameId === 'cao') {
    return `
      <span class="action-hint-mobile-hide" style="font-size:13px;color:var(--ink-secondary)">Chạm từng lá úp để nặn bài</span>
      <button type="button" class="btn-gold" id="btn-cao-reveal" ${viewer.done ? 'disabled' : ''}>Lật hết</button>
    `;
  }

  if (gs.gameId === 'lieng' || gs.gameId === 'to') {
    const callCost = gs.gameId === 'to'
      ? Math.max(0, gs.currentBet - (viewer.roundBet || 0))
      : Math.max(0, gs.currentBet - (viewer.bet || 0));
    const maxRaise = Math.max(gs.betAmount, Math.min(viewer.chips, gs.betAmount * 8));
    const raiseVal = Math.max(gs.betAmount, Math.min(maxRaise, appState.raiseAmount || gs.betAmount));
    return `
      <button type="button" class="btn-danger" id="btn-bet-fold" ${!isMyTurn ? 'disabled' : ''}>Úp bỏ</button>
      <button type="button" class="btn-ghost" id="btn-bet-call" ${!isMyTurn ? 'disabled' : ''}>
        ${callCost === 0 ? 'Xem bài' : `Theo (${formatChips(callCost)})`}
      </button>
      <div class="raise-group">
        <input type="range" id="raise-slider" min="${gs.betAmount}" max="${maxRaise}" step="${gs.betAmount}" value="${raiseVal}" ${!isMyTurn || viewer.chips <= callCost ? 'disabled' : ''} />
        <span class="tabular-nums" id="raise-readout" style="font-size:13px;color:var(--brass-bright);min-width:62px">${formatChips(raiseVal)}</span>
      </div>
      <button type="button" class="btn-gold" id="btn-bet-raise" ${!isMyTurn || viewer.chips <= callCost ? 'disabled' : ''}>Tố</button>
      <button type="button" class="btn-emerald" id="btn-bet-allin" ${!isMyTurn || viewer.chips <= 0 ? 'disabled' : ''}>Tất tay</button>
    `;
  }

  if (gs.gameId === 'xidach') {
    const ev = evaluateXiDachHand(viewer.hand.filter((c) => !c.hidden));
    const minStand = viewer.isDealer ? 15 : 16;
    const canStand = isMyTurn && (ev.type !== 'normal' || ev.score >= minStand);
    const canHit = isMyTurn && ev.type !== 'bust' && ev.type !== 'xibang' && ev.type !== 'xidach' && viewer.hand.length < 5;
    return `
      <button type="button" class="btn-gold" id="btn-xd-hit" ${!canHit ? 'disabled' : ''}>Rút bài</button>
      <button type="button" class="btn-emerald" id="btn-xd-stand" ${!canStand ? 'disabled' : ''}>Dằn bài</button>
      ${isMyTurn && !canStand && ev.type === 'normal' ? `<span style="font-size:12.5px;color:var(--ink-secondary)">Cần ≥${minStand} điểm để dằn</span>` : ''}
    `;
  }

  return '';
}
