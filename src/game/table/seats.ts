/**
 * Table Opponent Seats — counter-clockwise polar oval anchors and zero-flicker DOM patching.
 */

import { isCard, type Seat, type TableCard, type TableState } from '../gameTypes';
import type { Card } from '../cards';
import { escapeHtml, renderCardFaceHtml, renderCardBackHtml } from '../cards.ts';
import { COIN_SVG } from '../components/icons.ts';
import { formatChips, getAvatarUrl, getSeatStamp } from '../components/utils.ts';

export function mapOpponentSeats(players: Seat[], viewerIdx: number) {
  const n = players.length;
  const order = [];
  for (let i = 1; i < n; i++) {
    order.push(players[(viewerIdx + i) % n]);
  }
  if (n === 2) {
    return [{ player: order[0], anchor: 'top' }];
  }
  if (n === 3) {
    return [
      { player: order[0], anchor: 'right-high' },
      { player: order[1], anchor: 'left-high' },
    ];
  }
  if (n === 4) {
    return [
      { player: order[0], anchor: 'right' },
      { player: order[1], anchor: 'top' },
      { player: order[2], anchor: 'left' },
    ];
  }
  if (n === 5) {
    return [
      { player: order[0], anchor: 'right' },
      { player: order[1], anchor: 'top-right' },
      { player: order[2], anchor: 'top-left' },
      { player: order[3], anchor: 'left' },
    ];
  }
  return [
    { player: order[0], anchor: 'right-low' },
    { player: order[1], anchor: 'right-high' },
    { player: order[2], anchor: 'top' },
    { player: order[3], anchor: 'left-high' },
    { player: order[4], anchor: 'left-low' },
  ];
}

export function getOpponentDisplayCards(op: Seat, gs: TableState, showAll: boolean): TableCard[] {
  const hand = op.hand || [];
  if (showAll) return hand.map((c) => (!isCard(c) ? { hidden: true } : c));
  if (gs.gameId === 'to') {
    // Xì Tố: card 0 is always secret hole card; cards 1+ are face-up
    return hand.map((c, i) => (i === 0 || !isCard(c) ? { hidden: true } : c));
  }
  if (gs.gameId === 'cao') {
    // Bài Cào: reveal only cards already flipped by player/bot
    return hand.map((c, i) => (op.revealed?.[i] && isCard(c) ? c : { hidden: true }));
  }
  return hand.map(() => ({ hidden: true }));
}

function renderOpponentCardsHtml(op: Seat, gs: TableState, showAll: boolean) {
  const cards = getOpponentDisplayCards(op, gs, showAll);
  if (showAll && gs.gameId === 'binh' && cards.length === 13 && cards.every(isCard)) {
    const row = (slice: Card[], lbl: string) => `
      <div class="seat-binh-row">
        <span class="seat-binh-lbl">${lbl}</span>
        <div class="seat-binh-cards">${slice.map((c) => renderCardFaceHtml(c, { size: 'sm' })).join('')}</div>
      </div>`;
    return `<div class="seat-binh-grid">${row(cards.slice(0, 3), 'Đ')}${row(cards.slice(3, 8), 'G')}${row(cards.slice(8, 13), 'C')}</div>`;
  }
  return cards.map((c) => (
    !isCard(c) ? renderCardBackHtml({ size: 'sm' }) : renderCardFaceHtml(c, { size: 'sm' })
  )).join('');
}

function renderPhomTableCardsHtml(op: Seat, showAll: boolean) {
  const discs = op.discards || [];
  const eaten = op.eaten || [];
  const melds = showAll && Array.isArray(op.melds) ? op.melds : [];
  const parts = [];
  if (eaten.length > 0 && melds.length === 0) {
    parts.push(`<div class="seat-eaten" title="Bài đã ăn">${eaten.map((c) => renderCardFaceHtml(c, { size: 'sm', extraClass: 'is-eaten-card' })).join('')}</div>`);
  }
  if (discs.length > 0) {
    parts.push(`<div class="seat-discards" title="Bài đã đánh">${discs.map((c) => renderCardFaceHtml(c, { size: 'sm' })).join('')}</div>`);
  }
  if (melds.length > 0) {
    parts.push(`<div class="seat-melds" title="Phỏm đã hạ">${melds.map((m) => `<div class="meld-group">${m.map((c) => renderCardFaceHtml(c, { size: 'sm', extraClass: 'is-meld-card' })).join('')}</div>`).join('')}</div>`);
  }
  return parts.join('');
}

function buildSeatCardsSig(op: Seat, gs: TableState, showAll: boolean) {
  return getOpponentDisplayCards(op, gs, showAll).map((c) => (!isCard(c) ? '?' : c.id)).join(',');
}

function buildPhomExtraSig(op: Seat, showAll: boolean) {
  const d = (op.discards || []).map((c) => c.id).join(',');
  const e = (op.eaten || []).map((c) => c.id).join(',');
  const m = showAll && op.melds ? op.melds.map((g) => g.map((c) => c.id).join('-')).join('/') : '';
  return `${d}|${e}|${m}`;
}

function renderOpponentSeat(op: Seat, gs: TableState, showAll: boolean, anchor = 'top') {
  const opIdx = gs.players.findIndex((p) => p.id === op.id);
  const isTurn = gs.phase !== 'gameover' && gs.gameId !== 'binh' && gs.gameId !== 'cao' && gs.currentTurn === opIdx;
  const openCards = showAll || gs.gameId === 'to' || gs.gameId === 'cao';
  const cardsToShow = op.hand || [];
  const cardCount = op.handCount ?? cardsToShow.length;
  const cardsSig = openCards ? `${gs.gameId}|${showAll ? 1 : 0}|${buildSeatCardsSig(op, gs, showAll)}` : '';
  const cardsHtml = openCards ? renderOpponentCardsHtml(op, gs, showAll) : '';

  const phomExtraSig = gs.gameId === 'phom' ? buildPhomExtraSig(op, showAll) : '';
  const phomExtraContent = gs.gameId === 'phom' ? renderPhomTableCardsHtml(op, showAll) : '';
  const phomExtraHtml = gs.gameId === 'phom'
    ? `<div class="seat-phom-extra" data-phom-sig="${phomExtraSig}" ${phomExtraContent ? '' : 'hidden'}>${phomExtraContent}</div>`
    : '';

  const statusDisplay = op.statusText || (isTurn ? 'Đang suy nghĩ…' : '');
  const stamp = getSeatStamp(op);
  const avatarUrl = getAvatarUrl(op, opIdx);

  return `
    <div class="seat-box is-reactable ${isTurn ? 'is-turn' : ''} ${op.folded ? 'is-folded' : ''}" data-seat-id="${escapeHtml(op.id)}" data-anchor="${escapeHtml(anchor)}" role="button" tabindex="0" aria-label="Tương tác với ${escapeHtml(op.name)}" title="Chạm để ném vật phẩm hoặc gửi lì xì">
      <div class="seat-main">
        <div class="seat-avatar-wrap">
          <div class="seat-turn-ring" aria-hidden="true"></div>
          <img class="seat-avatar" src="${avatarUrl}" alt="" draggable="false" />
          <span class="seat-dealer-badge" ${op.isDealer ? '' : 'hidden'}>CÁI</span>
          <span class="seat-react-hint" aria-hidden="true">🧧</span>
          <span class="seat-count-badge" ${!openCards && cardCount > 0 ? '' : 'hidden'}>
            <span class="seat-count-num tabular-nums">${cardCount}</span>
          </span>
        </div>
        <div class="seat-info">
          <span class="seat-name">${escapeHtml(op.name)}</span>
          <span class="seat-chips tabular-nums">${COIN_SVG}<span class="seat-chips-val">${formatChips(op.chips)}</span></span>
          <span class="seat-status" ${statusDisplay ? '' : 'hidden'}>${escapeHtml(statusDisplay)}</span>
        </div>
      </div>
      <div class="seat-cards-row is-open ${showAll && gs.gameId === 'binh' ? 'is-binh-showdown' : ''}" data-cards-sig="${cardsSig}" ${openCards ? '' : 'hidden'}>${cardsHtml}</div>
      ${phomExtraHtml}
      <span class="seat-stamp" data-tone="${stamp ? stamp.tone : 'muted'}" ${stamp ? '' : 'hidden'}>${stamp ? escapeHtml(stamp.text) : ''}</span>
    </div>
  `;
}

export function patchSeatsLayer(layerEl: HTMLElement | null, assignments: ReturnType<typeof mapOpponentSeats>, gs: TableState, showAll: boolean) {
  if (!layerEl) return;
  const sig = assignments.map(({ player: op, anchor }) => {
    const opIdx = gs.players.findIndex((p) => p.id === op.id);
    const isTurn = gs.phase !== 'gameover' && gs.gameId !== 'binh' && gs.gameId !== 'cao' && gs.currentTurn === opIdx;
    const cardsSig = buildSeatCardsSig(op, gs, showAll);
    const phomSig = gs.gameId === 'phom' ? buildPhomExtraSig(op, showAll) : '';
    return `${op.id}@${anchor}|${op.name}|${op.isDealer ? 1 : 0}|${op.finishedRank || 0}|${op.chips}|${isTurn ? 1 : 0}|${op.folded ? 1 : 0}|${op.statusText}|${op.handCount}|${cardsSig}|${phomSig}|${showAll ? 1 : 0}`;
  }).join(';;');

  if (layerEl.dataset.sig === sig) return;
  layerEl.dataset.sig = sig;

  if (assignments.length === 0) {
    if (layerEl.innerHTML !== '') layerEl.innerHTML = '';
    return;
  }

  const existingKeys = Array.from(layerEl.querySelectorAll<HTMLElement>('.seat-box')).map((n) => `${n.dataset.seatId}@${n.dataset.anchor}`).join(',');
  const nextKeys = assignments.map(({ player, anchor }) => `${player.id}@${anchor}`).join(',');
  if (existingKeys !== nextKeys) {
    layerEl.innerHTML = assignments.map(({ player, anchor }) => renderOpponentSeat(player, gs, showAll, anchor)).join('');
    return;
  }

  assignments.forEach(({ player: op }) => {
    const box = layerEl.querySelector<HTMLElement>(`.seat-box[data-seat-id="${op.id}"]`);
    if (!box) return;
    const opIdx = gs.players.findIndex((p) => p.id === op.id);
    const isTurn = gs.phase !== 'gameover' && gs.gameId !== 'binh' && gs.gameId !== 'cao' && gs.currentTurn === opIdx;
    box.classList.toggle('is-turn', isTurn);
    box.classList.toggle('is-folded', Boolean(op.folded));

    const nameEl = box.querySelector<HTMLElement>('.seat-name');
    if (nameEl && nameEl.textContent !== op.name) nameEl.textContent = op.name;

    const dealerBadge = box.querySelector<HTMLElement>('.seat-dealer-badge');
    if (dealerBadge) dealerBadge.hidden = !op.isDealer;

    const chipsValEl = box.querySelector<HTMLElement>('.seat-chips-val');
    const nextChips = formatChips(op.chips);
    if (chipsValEl && chipsValEl.textContent !== nextChips) chipsValEl.textContent = nextChips;

    const statusEl = box.querySelector<HTMLElement>('.seat-status');
    const statusDisplay = op.statusText || (isTurn ? 'Đang suy nghĩ…' : '');
    if (statusEl) {
      if (statusEl.textContent !== statusDisplay) statusEl.textContent = statusDisplay;
      statusEl.hidden = !statusDisplay;
    }

    const openCards = showAll || gs.gameId === 'to' || gs.gameId === 'cao';
    const cardCount = op.handCount ?? (op.hand || []).length;
    const countBadge = box.querySelector<HTMLElement>('.seat-count-badge');
    if (countBadge) {
      const showCount = !openCards && cardCount > 0;
      countBadge.hidden = !showCount;
      const numEl = countBadge.querySelector<HTMLElement>('.seat-count-num');
      const nextNum = String(cardCount);
      if (numEl && numEl.textContent !== nextNum) numEl.textContent = nextNum;
    }

    const stamp = getSeatStamp(op);
    const stampEl = box.querySelector<HTMLElement>('.seat-stamp');
    if (stampEl) {
      stampEl.hidden = !stamp;
      if (stamp) {
        if (stampEl.textContent !== stamp.text) stampEl.textContent = stamp.text;
        stampEl.dataset.tone = stamp.tone;
      }
    }

    const cardsEl = box.querySelector<HTMLElement>('.seat-cards-row');
    if (cardsEl) {
      cardsEl.hidden = !openCards;
      cardsEl.classList.toggle('is-binh-showdown', showAll && gs.gameId === 'binh');
      if (openCards) {
        const nextCardsSig = `${gs.gameId}|${showAll ? 1 : 0}|${buildSeatCardsSig(op, gs, showAll)}`;
        if (cardsEl.dataset.cardsSig !== nextCardsSig) {
          cardsEl.dataset.cardsSig = nextCardsSig;
          cardsEl.innerHTML = renderOpponentCardsHtml(op, gs, showAll);
        }
      }
    }

    if (gs.gameId === 'phom') {
      const extraEl = box.querySelector<HTMLElement>('.seat-phom-extra');
      const extraSig = buildPhomExtraSig(op, showAll);
      if (extraEl && extraEl.dataset.phomSig !== extraSig) {
        extraEl.dataset.phomSig = extraSig;
        const html = renderPhomTableCardsHtml(op, showAll);
        extraEl.innerHTML = html;
        extraEl.hidden = !html;
      }
    }
  });
}
