/**
 * Shared constants, badges, avatars, and game rules copy.
 */

export const STORAGE_PROFILE_KEY = 'songbai52_profile_v1';
export const STORAGE_HISTORY_KEY = 'songbai52_history_v1';

export const GAME_BADGE_MARK = {
  tienlen: { sym: '2♥', crimson: true },
  phom: { sym: '♣', crimson: false },
  binh: { sym: '♠', crimson: false },
  lieng: { sym: '♦', crimson: true },
  cao: { sym: '9', crimson: true },
  to: { sym: 'A♠', crimson: false },
  xidach: { sym: '21', crimson: false },
};

export const GAME_SHORT_TAG = {
  tienlen: 'Chặt heo',
  phom: 'Tá lả · Ù',
  binh: 'Xếp 3 chi',
  lieng: '3 lá tố',
  cao: 'Nặn so nút',
  to: '5 lá tố',
  xidach: '21 điểm',
};

export const AVATAR_FILES = [
  '/images/avatars/player.jpg',
  '/images/avatars/bot1.jpg',
  '/images/avatars/bot2.jpg',
  '/images/avatars/bot3.jpg',
  '/images/avatars/bot4.jpg',
];

export const EMOTE_LIST = ['😂', '👏', '🔥', '😮', '😎', '😭'];

export const REACTION_ITEMS = [
  { id: 'ball', label: 'Ném bóng', icon: '⚽', hitText: 'BỘP!', tone: 'fun', kind: 'bonk' },
  { id: 'firecracker', label: 'Ném pháo', icon: '🧨', hitText: 'BÙM!', tone: 'danger', kind: 'boom' },
  { id: 'tomato', label: 'Cà chua', icon: '🍅', hitText: 'BẸT!', tone: 'danger', kind: 'splat' },
  { id: 'lixi', label: 'Gửi lì xì', icon: '🧧', hitText: 'Lì xì!', tone: 'lucky', kind: 'lixi' },
  { id: 'flower', label: 'Hoa mai', icon: '🌼', hitText: 'Chúc Tết!', tone: 'lucky', kind: 'petal' },
  { id: 'beer', label: 'Cụng ly', icon: '🍻', hitText: 'Dzô 100%!', tone: 'fun', kind: 'cheer' },
  { id: 'slipper', label: 'Ném dép', icon: '🩴', hitText: 'CHÁT!', tone: 'danger', kind: 'bonk' },
  { id: 'kiss', label: 'Bắn tim', icon: '💖', hitText: 'Yêu thương!', tone: 'lucky', kind: 'heart' },
];

export const REACTION_MAP = Object.fromEntries(REACTION_ITEMS.map((item) => [item.id, item]));

export const RULES_TEXT = [
  {
    id: 'tienlen',
    title: 'Tiến Lên Miền Nam',
    body: 'Mỗi người 13 lá. Ván đầu, người có lá thấp nhất đi trước và phải đánh 3♠ nếu có, trừ khi bật Tới 3 bích. Ván sau người thắng mở bài. Nếu họ rời bàn, ưu tiên ghế kế tiếp theo chiều kim đồng hồ. Sảnh từ 3 lá và đôi thông không chứa 2.',
    extra: '3 đôi thông chặt 1 heo. Tứ quý chặt 1 heo, đôi heo hoặc 3 đôi thông. 4 đôi thông còn chặt được tứ quý và không cần đúng lượt. Cóng trả 3 cược. Nếu có hai nhà cóng khi người chặn về nhất, người đánh bị chặn đền 5 cược. Nếu có người chặn được nhưng bỏ lượt ở giữa, người đó đền thay.',
  },
  {
    id: 'phom',
    title: 'Phỏm (Tá Lả)',
    body: 'Người đi đầu cầm 10 lá, các người còn lại 9 lá. Mỗi lượt được bốc 1 lá từ nọc hoặc ăn lá rác đối phương vừa đánh nếu tạo thành phỏm, sau đó đánh bỏ 1 lá rác.',
    extra: 'Phỏm gồm 3+ lá đồng hạng hoặc 3+ lá đồng chất liên tiếp. Sau 4 vòng sẽ hạ phỏm tính điểm rác (thấp nhất thắng; Móm thua người có phỏm; Ù thắng ngay).',
  },
  {
    id: 'binh',
    title: 'Mậu Binh (Xập Xám)',
    body: 'Mỗi người xếp 13 lá thành 3 chi: Chi đầu (3 lá), Chi giữa (5 lá) và Chi cuối (5 lá) sao cho Chi cuối ≥ Chi giữa ≥ Chi đầu. Xếp sai sẽ bị Binh lủng.',
    extra: 'Nhấn 2 lá bất kỳ để đổi vị trí cho nhau hoặc nhấn Tự xếp để máy gợi ý bộ mạnh hợp lệ. Tới trắng: Sảnh rồng, Đồng màu 13 lá, Lục phé bôn.',
  },
  {
    id: 'lieng',
    title: 'Liêng',
    body: 'Mỗi người góp sàn và nhận 3 lá. Thứ tự bài từ cao xuống thấp: Sáp (3 lá giống nhau) > Liêng (3 lá liên tiếp) > Ảnh (J, Q, K) > Điểm (tổng nút chia 10 lấy dư).',
    extra: 'Người chơi lần lượt Chọn Úp bỏ, Xem/Theo, Tố thêm hoặc Tất tay. Người trụ lại cuối hoặc có bài cao nhất ăn trọn pot.',
  },
  {
    id: 'cao',
    title: 'Bài Cào (Cào Rùa)',
    body: 'Mỗi người nhận 3 lá úp. Ba Tây (J, Q, K) thắng mọi bộ điểm; các bài khác lấy tổng điểm hàng đơn vị (A = 1, 10/J/Q/K = 0). Cao nhất là 9 nút.',
    extra: 'Hỗ trợ chạm từng lá để nặn bài hồi hộp hoặc nhấn Lật hết để mở nhanh và so điểm ăn trọn pot.',
  },
  {
    id: 'to',
    title: 'Xì Tố (5 lá)',
    body: 'Chia 2 lá (1 úp, 1 ngửa) rồi lần lượt chia lá thứ 3, 4, 5 ngửa. Sau mỗi lần chia là một vòng tố; người có bộ lá ngửa cao nhất hành động trước.',
    extra: 'Thứ tự bộ 5 lá: Thùng phá sảnh > Tứ quý > Cù lũ > Thùng > Sảnh > Sám cô > Thú > Đôi > Mậu thầu.',
  },
  {
    id: 'xidach',
    title: 'Xì Dách',
    body: 'Mỗi người nhận 2 lá đối đầu Nhà Cái. Đặc biệt: Xì Bàng (A+A) > Xì Dách (A + 10/J/Q/K) > Ngũ Linh (5 lá ≤21 điểm) > điểm thường (16–21).',
    extra: 'Nhà Con cần ≥16 điểm mới được dằn bài; Nhà Cái cần ≥15 điểm. Rút quá 21 điểm là Quắc. Trong chế độ Bot, bạn có thể chọn Làm Cái.',
  },
];
