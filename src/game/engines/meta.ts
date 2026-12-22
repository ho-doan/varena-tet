/**
 * Metadata registry for Vietnamese 52-card games.
 */

export interface GameMetadata {
  id: string;
  name: string;
  subtitle: string;
  minPlayers: number;
  maxPlayers: number;
  defaultBet: number;
  description: string;
}

export const GAME_META = {
  tienlen: {
    id: 'tienlen',
    name: 'Tiến Lên',
    subtitle: 'Miền Nam · Chặt heo',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBet: 100,
    description: 'Sát phạt 13 lá kinh điển với sảnh, đôi thông, tứ quý và luật chặt heo.',
  },
  sam: {
    id: 'sam',
    name: 'Sâm Lốc',
    subtitle: '10 lá · Báo Sâm',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBet: 100,
    description: 'Báo Sâm, chặn đối thủ và đánh hết 10 lá. Tính điểm theo số lá còn lại.',
  },
  phom: {
    id: 'phom',
    name: 'Phỏm',
    subtitle: 'Hạ phỏm · Ù',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBet: 100,
    description: 'Ăn bài tạo phỏm, lọc rác 4 vòng, hạ phỏm so điểm và săn Ù tròn.',
  },
  tala: {
    id: 'tala',
    name: 'Tá Lả',
    subtitle: 'Tái vòng · Gửi bài',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBet: 100,
    description: 'Ăn chốt để tái vòng, hạ phỏm và gửi bài rác vào phỏm đã hạ.',
  },
  cate: {
    id: 'cate',
    name: 'Cát Tê',
    subtitle: '6 lá · Chưng bài',
    minPlayers: 2,
    maxPlayers: 6,
    defaultBet: 100,
    description: 'Giành tùng trong 4 vòng đầu, chưng bài và tranh lá cuối.',
  },
  binh: {
    id: 'binh',
    name: 'Mậu Binh',
    subtitle: 'Xập Xám · Xếp 3 chi',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBet: 100,
    description: 'Sắp xếp 13 lá thành 3 chi mạnh dần, so chi tính sập và thưởng tới trắng.',
  },
  lieng: {
    id: 'lieng',
    name: 'Liêng',
    subtitle: '3 lá · Tố & tất tay',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBet: 100,
    description: 'Đấu trí 3 lá tốc độ cao với Sáp, Liêng, Ảnh và các vòng tố nghẹt thở.',
  },
  cao: {
    id: 'cao',
    name: 'Bài Cào',
    subtitle: '3 lá · Nặn & so điểm',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBet: 100,
    description: 'Từng lá lật hồi hộp, Ba Tây vượt 9 nút, hỗ trợ Cào Rùa ăn hết pot.',
  },
  to: {
    id: 'to',
    name: 'Xì Tố',
    subtitle: '5 lá · Tố theo vòng',
    minPlayers: 2,
    maxPlayers: 4,
    defaultBet: 100,
    description: 'Một lá úp, bốn lá ngửa qua từng vòng tố kịch tính đến Thùng phá sảnh.',
  },
  poker: {
    id: 'poker',
    name: 'Poker',
    subtitle: 'Texas Hold’em · No-Limit',
    minPlayers: 2,
    maxPlayers: 9,
    defaultBet: 100,
    description: 'Hai lá riêng, năm lá chung. Tố không giới hạn và chọn bộ 5 lá mạnh nhất.',
  },
  xidach: {
    id: 'xidach',
    name: 'Xì Dách',
    subtitle: 'Cái & Con · 21 điểm',
    minPlayers: 2,
    maxPlayers: 5,
    defaultBet: 100,
    description: 'Rút bài sát 21 điểm, săn Xì Bàng, Xì Dách và Ngũ Linh đối đầu Nhà Cái.',
  },
} as const satisfies Record<string, GameMetadata>;

export type GameId = keyof typeof GAME_META;
export function isGameId(value: unknown): value is GameId {
  return typeof value === 'string' && Object.hasOwn(GAME_META, value);
}

export const GAME_LIST = Object.values(GAME_META);
export const BOT_NAMES = ['Minh Quân', 'Bảo Ngọc', 'Hoàng Long', 'Thảo Vy', 'Quốc Anh', 'Gia Hân', 'Anh Tú', 'Ngọc Lan', 'Tuấn Kiệt'];
