/**
 * Shared formatting, DOM diffing, avatar, stamp, and localStorage helpers.
 */

import { AVATAR_FILES, STORAGE_PROFILE_KEY, STORAGE_HISTORY_KEY } from './constants.js';

export function formatChips(num) {
  return Number(num || 0).toLocaleString('vi-VN');
}

export function getAvatarUrl(player, fallbackIdx = 0) {
  if (!player) return AVATAR_FILES[0];
  if (player.id === 'human' || player.id === 'local_p1') return '/images/avatars/player.jpg';
  if (player.id === 'local_p2') return '/images/avatars/bot2.jpg';
  const name = String(player.name || '');
  if (name.includes('Minh Quân')) return '/images/avatars/bot1.jpg';
  if (name.includes('Bảo Ngọc')) return '/images/avatars/bot2.jpg';
  if (name.includes('Hoàng Long')) return '/images/avatars/bot3.jpg';
  if (name.includes('Thảo Vy')) return '/images/avatars/bot4.jpg';
  const idMatch = String(player.id || '').match(/(\d+)/);
  if (idMatch) return AVATAR_FILES[1 + (Number(idMatch[1]) % 4)];
  return AVATAR_FILES[Math.abs(fallbackIdx) % AVATAR_FILES.length];
}

export function getSeatStamp(op) {
  if (op.finishedRank) return { text: `HẠNG #${op.finishedRank}`, tone: 'win' };
  if (op.folded) return { text: 'ÚP BỎ', tone: 'danger' };
  const s = String(op.statusText || '');
  if (/Bỏ lượt/i.test(s)) return { text: 'BỎ LƯỢT', tone: 'muted' };
  if (/Quắc|Binh lủng|Móm/i.test(s)) {
    return { text: s.match(/Quắc|Binh lủng|Móm/i)[0].toUpperCase(), tone: 'danger' };
  }
  if (/Xì Bàng|Xì Dách|Ngũ Linh|Tới trắng|Sáp|Liêng|Ù/i.test(s)) {
    return { text: s.match(/Xì Bàng|Xì Dách|Ngũ Linh|Tới trắng|Sáp|Liêng|Ù/i)[0].toUpperCase(), tone: 'win' };
  }
  return null;
}

export function setHtmlIfChanged(el, sig, buildHtml) {
  if (!el) return false;
  if (el.dataset.sig === sig) return false;
  el.dataset.sig = sig;
  el.innerHTML = buildHtml();
  return true;
}

export function computeIsMyTurn(gs, viewer) {
  if (!gs || !viewer || gs.phase === 'gameover') return false;
  if (gs.gameId === 'binh' && gs.phase === 'arranging') return !viewer.submitted;
  if (gs.gameId === 'cao' && gs.phase === 'reveal') return !viewer.done;
  const viewerIdx = gs.players.findIndex((p) => p.id === viewer.id);
  return gs.currentTurn === viewerIdx;
}

export function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PROFILE_KEY) || '{}');
    return {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 20) : 'Bạn',
      chips: Number.isFinite(raw.chips) && raw.chips >= 0 ? raw.chips : 2000,
      wins: Number.isFinite(raw.wins) ? raw.wins : 0,
      losses: Number.isFinite(raw.losses) ? raw.losses : 0,
    };
  } catch {
    return { name: 'Bạn', chips: 2000, wins: 0, losses: 0 };
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
  } catch { /* ignore */ }
}

export function loadHistory() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function saveHistory(history) {
  try {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
  } catch { /* ignore */ }
}

export function clearStoredHistory() {
  try {
    localStorage.removeItem(STORAGE_HISTORY_KEY);
  } catch { /* ignore */ }
}

export function syncSelectionActionButtons(appState, viewer) {
  const gs = appState.gameState;
  const isMyTurn = computeIsMyTurn(gs, viewer);
  const count = appState.selectedCardIds.size;
  const playBtn = document.getElementById('btn-tl-play');
  if (playBtn) {
    const full = playBtn.querySelector('.lbl-full');
    const short = playBtn.querySelector('.lbl-short');
    if (full) full.textContent = `Đánh bài (${count})`;
    if (short) short.textContent = `Đánh (${count})`;
    if (!full && !short) playBtn.textContent = `Đánh bài (${count})`;
    playBtn.disabled = !isMyTurn || count === 0;
  }
  const discBtn = document.getElementById('btn-phom-discard');
  if (discBtn) {
    discBtn.disabled = !(isMyTurn && gs?.turnStep === 'discard' && count === 1);
  }
}
