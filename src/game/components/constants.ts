/**
 * Shared constants, badges, avatars, and game rules copy.
 */

export const STORAGE_PROFILE_KEY = 'songbai52_profile_v1';
export const STORAGE_HISTORY_KEY = 'songbai52_history_v1';

export const GAME_BADGE_MARK = {
  tienlen: { sym: '2♥', crimson: true },
  sam: { sym: '10♣', crimson: false },
  phom: { sym: '♣', crimson: false },
  tala: { sym: '3♥', crimson: true },
  cate: { sym: '6♠', crimson: false },
  binh: { sym: '♠', crimson: false },
  lieng: { sym: '♦', crimson: true },
  cao: { sym: '9', crimson: true },
  to: { sym: 'A♠', crimson: false },
  poker: { sym: 'A♥', crimson: true },
  xidach: { sym: '21', crimson: false },
};

export const GAME_SHORT_TAG = {
  tienlen: 'Chặt heo',
  sam: '10 lá · Báo Sâm',
  phom: 'Hạ phỏm · Ù',
  tala: 'Tái vòng · Gửi bài',
  cate: '6 lá · Chưng bài',
  binh: 'Xếp 3 chi',
  lieng: '3 lá tố',
  cao: 'Nặn so nút',
  to: '5 lá tố',
  poker: 'Texas Hold’em · No-Limit',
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
    id: 'sam',
    title: 'Sâm Lốc',
    body: '2–5 người, mỗi người 10 lá. Đánh lẻ, đôi, sám, tứ quý hoặc sảnh từ 3 lá. So hạng, không xét chất. A–2–3 nhỏ nhất, Q–K–A lớn nhất trong sảnh 3 lá. Tứ quý chặt 1 heo. Bỏ lượt thì đợi đến lượt mới.',
    extra: 'Báo Sâm thành công ăn 20 cược mỗi nhà. Nếu bị chặn, người báo đền người bắt 20 cược nhân số đối thủ. Ván thường tính 1 cược mỗi lá, cóng 15, thúi heo hoặc bị chặt 5 mỗi lá. Để nhà sau về 1 lá khi có thể chặn thì đền thay cả bàn. Có thể tắt Tới trắng ở sảnh.',
  },
  {
    id: 'phom',
    title: 'Phỏm',
    body: 'Người đi đầu cầm 10 lá, mỗi người còn lại 9 lá. Bốc hoặc ăn rồi đánh 1 lá. Mặc định mỗi cây ăn được 1 cược. Khi bật Ăn tăng dần, ba cây ăn lần lượt tính ×1, ×2, ×3 và người bị ăn cây thứ ba đền thêm 4 cược. Các nhà khác chỉ được miễn tiền ù. Mọi lá đã ăn hoặc bị ăn vẫn tính tiền.',
    extra: 'Phỏm gồm từ 3 lá đồng hạng hoặc đồng chất liên tiếp. Ù thắng ngay. Sau 4 vòng, ít điểm rác nhất thắng, móm xếp sau. Khi bật Tính cá, bốc một lá từ bộ riêng trước khi chia. Cuối ván, ai giữ nhiều lá cùng hạng cá nhất từ 2 lá trở lên được mỗi nhà khác trả (số cá − 1) cược. Nếu hai người cùng giữ 2 cá, các nhà còn lại trả cho cả hai.',
  },
  {
    id: 'tala',
    title: 'Tá Lả',
    body: 'Dùng luật và tùy chọn của Phỏm. Khi đánh cây thứ tư, bạn tự động hạ phỏm. Chọn Gửi để ghép từng lá rác hợp lệ vào phỏm người khác đã hạ hoặc chọn Xong. Gửi hết rác thì ù.',
    extra: 'Nếu B ăn chốt của A, tìm người đầu tiên đã đánh đủ 4 cây sau B theo chiều kim đồng hồ. Người đó chuyển cây vừa đánh sang A và được tái lượt. Nếu chưa ai khác đủ 4 cây, A tái lượt.',
  },
  {
    id: 'cate',
    title: 'Cát Tê (Sắc Tê)',
    body: '2–6 người, mỗi người 6 lá. Đánh lá lớn hơn cùng chất hoặc úp một lá. A cao nhất, 2 thấp nhất. Người thắng vòng được 1 tùng và mở vòng sau. Hết vòng 4, ai chưa có tùng bị loại. Nếu chỉ một người có tùng, người đó thắng ngay.',
    extra: 'Vòng 5 chưng bài. Người thắng chưng mở lá cuối, lá cao nhất cùng chất với lá mở thắng ván. Tứ quý, 6 lá đồng chất hoặc cả 6 lá dưới 6 được thắng trắng. Mỗi nhà thua trả 1 cược.',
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
    id: 'poker',
    title: 'Poker · Texas Hold’em No-Limit',
    body: '2–9 người, mỗi người 2 lá riêng. Cược lớn bằng mức cược bàn, cược nhỏ bằng một nửa. Qua 4 vòng cược, bàn mở lần lượt 3, 1 rồi 1 lá chung. Có thể xem, theo, tố, tất tay hoặc bỏ bài.',
    extra: 'Chọn 5 lá mạnh nhất trong 7 lá, có thể dùng cả 5 lá chung. So hạng và lá phụ, không so chất. Hòa chia đều, tất tay ít chip chỉ được tranh phần pot đã góp tương ứng. Hết 15 giây tự bỏ bài.',
  },
  {
    id: 'xidach',
    title: 'Xì Dách',
    body: 'Mỗi người nhận 2 lá đối đầu Nhà Cái. Đặc biệt: Xì Bàng (A+A) > Xì Dách (A + 10/J/Q/K) > Ngũ Linh (5 lá ≤21 điểm) > điểm thường (16–21).',
    extra: 'Nhà Con cần ≥16 điểm mới được dằn bài; Nhà Cái cần ≥15 điểm. Rút quá 21 điểm là Quắc. Trong chế độ Bot, bạn có thể chọn Làm Cái.',
  },
];
