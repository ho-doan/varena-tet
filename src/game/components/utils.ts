import type { Player, Seat } from '../gameTypes';
import { AVATAR_FILES, isAvatar } from './constants.ts';

export function formatChips(num: number) {
  return Number(num || 0).toLocaleString('vi-VN');
}

export function formatScore(score: number) {
  return (score > 0 ? '+' : '') + formatChips(score);
}

export function getAvatarUrl(player: Player, fallbackIdx = 0) {
  if (!player) return AVATAR_FILES[0];
  if (isAvatar(player.avatar)) return AVATAR_FILES[player.avatar];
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

export function getSeatStamp(op: Seat, status = op.statusText) {
  if (op.finishedRank) return { text: `HẠNG #${op.finishedRank}`, tone: 'win' };
  if (op.folded) return { text: 'ÚP BỎ', tone: 'danger' };
  const s = String(status || '');
  if (/Bỏ lượt/i.test(s)) return { text: 'BỎ LƯỢT', tone: 'muted' };
  if (/Quắc|Binh lủng|Móm/i.test(s)) {
    return { text: s.match(/Quắc|Binh lủng|Móm/i)![0].toUpperCase(), tone: 'danger' };
  }
  if (/Xì Bàng|Xì Dách|Ngũ Linh|Tới trắng|Sáp|Liêng|Ù/i.test(s)) {
    return { text: s.match(/Xì Bàng|Xì Dách|Ngũ Linh|Tới trắng|Sáp|Liêng|Ù/i)![0].toUpperCase(), tone: 'win' };
  }
  return null;
}
