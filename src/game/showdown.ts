import type { TableState, PlayerResult } from './gameTypes.ts';

export { needsComparison } from './rules.ts';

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
    const extraLabel = game.gameId === 'phom' && game.fishCard ? 'Ăn bài và cá' : 'Ăn bài';
    return `${reason} · ${signed(row.baseDelta / game.betAmount)} × ${stake}` + (extra ? ` · ${extraLabel} ${signed(extra)}` : '');
  }
  if (game.gameId === 'cate') return `${signed(row.delta / game.betAmount)} × ${stake} lộc`;
  return '';
}

export function historyWinner(game: Pick<TableState, 'gameId' | 'results'>) {
  const rows = game.results ?? [];
  if (!rows.length) return '—';
  if (rows.every(row => row.rank === 1 && row.delta === 0)) return 'Hòa';
  return rows.filter(row => row.rank === 1).map(row => row.name).join(', ') || '—';
}

// Animate net changes only. Rankings and balances remain authoritative in the engine.
export function roundAwards(game: Pick<TableState, 'gameId' | 'results'>) {
  const results = game.results ?? [];
  const pot = results.reduce((sum, row) => sum + Math.max(0, row.delta), 0);
  const separateWins = game.gameId === 'xidach' || game.gameId === 'poker';
  return results.map(row => ({
    row,
    winner: pot > 0 && (separateWins ? row.delta > 0 : row.rank === 1),
    coins: pot && row.delta ? Math.max(1, Math.round(14 * Math.abs(row.delta) / pot)) : 0,
  }));
}
