import type { TableState, PlayerResult } from './gameTypes.ts';

export function needsComparison(game: TableState) {
  if (['lieng', 'to', 'poker'].includes(game.gameId)) return game.players.filter(p => !p.folded).length > 1;
  return ['cao', 'binh', 'xidach', 'phom', 'tala'].includes(game.gameId);
}

const amount = (n: number) => n.toLocaleString('vi-VN');
const signed = (n: number) => (n > 0 ? '+' : '') + amount(n);

export function scoreDetail(game: TableState, row: PlayerResult) {
  const stake = amount(game.betAmount);
  const seat = game.players.find(p => p.id === row.playerId);
  if (row.units != null && game.gameId === 'binh') return `${signed(row.units)} chi × ${stake} lộc`;
  if (['cao', 'lieng', 'to', 'poker'].includes(game.gameId)) {
    const paid = game.gameId === 'cao' ? game.betAmount : seat?.bet ?? 0;
    return `Nhận ${amount(row.delta + paid)} − đã góp ${amount(paid)}`;
  }
  if (game.gameId === 'xidach') {
    if (row.isDealer) return game.results?.filter(r => !r.isDealer).map(r => r.name + ' ' + signed(-r.delta)).join(' · ');
    const dealer = game.results?.find(r => r.isDealer);
    const result = row.delta === 0 ? 'Hòa' : row.delta > 0 ? 'Thắng' : 'Thua';
    return `${result} cái (${dealer?.handLabel}) · ${Math.abs(row.delta / game.betAmount)} × ${stake}`;
  }
  if (row.baseDelta != null) {
    const extra = row.delta - row.baseDelta;
    const reason = game.results?.some(r => r.handLabel.startsWith('Ù')) ? 'Ù' : 'Hạng ' + row.rank;
    return `${reason} · ${signed(row.baseDelta / game.betAmount)} × ${stake}` + (extra ? ` · Ăn bài và cá ${signed(extra)}` : '');
  }
  if (game.gameId === 'cate') return `${signed(row.delta / game.betAmount)} × ${stake} lộc`;
  return '';
}
