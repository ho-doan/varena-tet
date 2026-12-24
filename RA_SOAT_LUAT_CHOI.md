# Đối chiếu luật 11 trò bài

Đợt rà soát ngày 24/12/2026 tập trung vào lượt chơi, điều kiện kết thúc, so bộ và thanh toán. [Luật của bàn](LUAT_CHOI.md) ghi các lựa chọn đang áp dụng. Hướng dẫn của từng nhà phát hành là nguồn đối chiếu cho phiên bản của họ. Các mức cược, cách so chất và thưởng đặc biệt khác nhau giữa các nhóm chơi.

## Các tình huống đã sửa và kiểm tra

| Trò | Trước khi sửa | Kết quả cần giữ |
|---|---|---|
| Tiến Lên | Đồng số khạp cùng chia, người nhất luôn nhận tiền tự khai | So số khạp rồi xét khạp lớn nhất. Theo hạng, người áp chót nhận tiền tự khai và có 5 giây bắt người bét chưa khai |
| Tiến Lên | Khi người thứ hai đánh hết bằng heo, bàn có thể bỏ qua canh 4 đôi | Người đã canh vẫn được chặt nếu ván còn tiếp tục |
| Phỏm | Lá bị ăn vẫn chiếm một lượt, phỏm chưa công khai khi đánh cây thứ tư | Bù lá trong 3 vòng đầu, hạ công khai khi đánh chốt. Bị ăn chốt không tái. Nếu chơi cá, lật cá theo ghế trước bảng điểm |
| Tá Lả | Cài đặt Phỏm có thể bật tính cá ở Tá Lả | Chỉ giữ Ăn tăng dần, gửi và tái. Không có lá cá hay tiền cá |
| Xì Tố | Pot 800 chỉ phân phối 600 trong một trường hợp tất tay | Trả đủ pot chính 600 và pot phụ 200 |
| Xì Dách | Nhảy về ghế 0 dù chưa đến lượt | Đi tiếp từ ghế vừa dằn và để nhà cái rút cuối |
| Poker | Người đã xem vẫn được tố lại sau mức tất tay nhỏ | Chỉ mở lại quyền tố khi mức tăng cộng dồn đạt mức tối thiểu |

Các ca kiểm tra nằm trong [kiểm thử bộ luật](tests/engines.test.ts), [kiểm thử hồi quy](tests/regressions.test.ts), [kiểm thử phòng](tests/rooms.test.ts) và [kiểm thử giao diện](tests/online.playwright.ts). Các tình huống dưới đây là những điểm đã đối chiếu. Những ô còn mở trong [luật bàn](LUAT_CHOI.md) vẫn cần thống nhất nếu muốn đổi biến thể.

## Phạm vi kiểm thử

- Đã chạy 50 ván cho mỗi cấu hình số ghế của 11 trò, tổng cộng 2.200 ván. Tất cả ván kết thúc, tổng chip không đổi, số dư từng ghế khớp kết quả. Có thể chạy lại trong PowerShell bằng hai lệnh dưới đây.

```powershell
$env:ARENA_ROUNDS = '50'
node --experimental-strip-types --test-name-pattern="Every supported table" tests/regressions.test.ts
```

- Kiểm tra riêng 300 ván Phỏm và 300 ván Tá Lả với 2–4 người, bật cờ cá khi khởi tạo cả hai trò. Chỉ Phỏm có cá. Qua từng lượt, đủ 52 lá khác nhau trong nọc, bài rác, bài trên tay và phỏm đã hạ. Không có lượt đánh chốt khi vẫn còn người chưa đủ 3 cây.
- `npm.cmd run test:hands` đã duyệt 22.100 bộ ba lá, 2.598.960 bộ năm lá và các tay Xì Dách từ 2 đến 5 lá theo [bộ kiểm thử tổ hợp](tests/hands.test.ts). Các phép thử kiểm tra quy tắc đang áp dụng, không quyết định thay người chơi về biến thể.
- Đã thử các tình huống kết ván và nhận chạm trên Chromium mô phỏng điện thoại, chưa đo trên thiết bị iOS thật.

## Đối chiếu từng trò

### Phỏm

[ZingPlay](https://play.zing.vn/detail-games/chi-tiet.tu-lo-kho.85.html) mô tả việc hạ ở cây thứ tư, móm khi không có phỏm và việc chuyển lá làm thay đổi thời điểm hạ. [Bộ luật Phỏm](src/game/engines/phom.ts) xét số lá đang có trên bàn trong ba vòng đầu. Nếu B ăn lá của A, xét từ B theo chiều đánh, ghế đầu tiên dư một lá chuyển lá rác gần nhất để bù cho A. Nếu chưa ai dư, A còn thiếu một lá. Khi có ba lá trước mặt, đánh cây tiếp theo sẽ công khai bộ và giữ kín rác. Ăn cây chốt không làm người đã hạ được đánh lại.

**Cá là tùy chọn riêng của bàn Phỏm.** Lá mẫu thuộc bộ riêng. Lá cùng hạng trong phỏm và rác đều được tính đúng một lần. Ví dụ A đã hạ 5♠–5♣–5♥, B còn 5♦, cá mẫu là 5♥. A giữ 3 cá và nhận 2 cược từ mỗi người còn lại. Cách tính đầy đủ ở [bảng tính cá](LUAT_CHOI.md#ca-phom).

### Tá Lả

[Sảnh Rồng](https://sanhrong.info/game-phom/luat-choi) giải thích tái và gửi trong phiên bản Phỏm của họ. Bàn này dành hai cơ chế đó cho [Tá Lả](LUAT_CHOI.md#tala). Khi bị ăn chốt, người đầu tiên đủ bốn lá sau người ăn chuyển một lá để bù và được tái. Nếu không có ghế nào như vậy, người bị ăn chốt được tái. Phỏm đã hạ vẫn nằm trên bàn. Trong cả hai trò, bàn xếp các bộ không trùng lá và giữ đủ những lá đã ăn trong bộ hợp lệ.

**Đã sửa cho cả Phỏm và Tá Lả.** Mỗi lá ăn phải nằm trong một phỏm riêng theo [VinaGames](https://vinagames.com/phom.php). Có 3♥–4♥ rồi ăn 5♥ thì không thể chỉ nối thêm 6♥ bằng cách ăn. Nếu có thể tách thành hai phỏm hợp lệ vẫn được ăn. Theo [GameVH](https://www.gamevh.net/cms/static/guide_0.jsp), khi bằng điểm hoặc cùng móm thì người hạ trước thắng. Thử hai người cùng 21 điểm sau khi chuyển lá, ghế thứ hai hạ trước và thắng.

### Tiến Lên miền Nam

[GameVH](https://gamevh.net/cms/static/guide_1.jsp) xếp 4 đôi thông trên tứ quý và 3 đôi thông. [Pagat](https://www.pagat.com/climbing/thirteen.html) mô tả một biến thể cho phép dùng hàng chặt heo dù đã bỏ lượt. Bàn này chỉ cho 4 đôi thông chặt ngoài lượt và có thêm quyền canh 5 giây. Mức phạt, khạp và cách khai hoặc bắt heo theo [luật của bàn](LUAT_CHOI.md#tienlen).

**Lỗi đã tái hiện và sửa trong [xử lý cuối vòng](src/game/engines/tienlen.ts).** Ở bàn theo hạng, A đánh hết bằng 2♠, B bật canh rồi bỏ, C bỏ, D đánh hết bằng 2♥. B và C vẫn còn bài. Trước khi sửa, trò chơi mở vòng mới ngay vì không còn ai được chặn theo lượt. B đánh 33–44–55–66 bị tính là mở vòng và D không mất tiền. Nay bàn giữ 2♥ cho B quyết định. Chặt đúng thì D trả B 3 cược. Không chặt thì B mở vòng mới.

**Khi ván sắp kết thúc**, người đã canh vẫn có 5 giây để chặt. A về bằng 2♥, B còn bốn đôi thông và một lá lẻ. Bàn hai người cược 100, B chặt thì nhận 300 và trả 100 vì về bét. B bỏ qua thì mất 100 và thêm 300 vì thúi hàng. Tiền thúi heo tự động theo cùng người nhận với tự khai. Tiền thúi hàng vẫn trả cho người nhất.

### Sâm Lốc

[GameVH](https://www.gamevh.net/cms/static/guide_sam.jsp) và [mã Sâm](src/game/engines/sam.ts) cùng chia 10 lá, so hạng không so chất, cho người báo đi đầu và xử thua ngay khi bị chặn. Báo thành công thu 20 cược mỗi nhà. Người bị bắt đền người bắt 20 cược nhân số đối thủ.

**Biến thể.** Thử trực tiếp bộ nhận diện cho thấy A–2–3 và 2–3–4 hợp lệ, K–A–2 bị từ chối. [GameVH](https://www.gamevh.net/cms/static/guide_sam.jsp) loại cả ba và thu 15 cược cho mỗi heo thúi. [Luật bàn](LUAT_CHOI.md#sam) cho phép hai sảnh đầu, tính 5 cược mỗi heo thúi và chỉ bắt đền khi người giữ cửa có nước ngăn được lá về. Giữ các quy tắc này khi rà phần báo một lá.

### Cát Tê

[GameVH](https://gamevh.net/cms/static/guide_catte.jsp) và [mã Cát Tê](src/game/engines/cate.ts) cùng loại người chưa có tùng sau vòng 4, xử thắng ngay khi chỉ một người có tùng và so lá cuối sau vòng chưng. Cả hai ưu tiên tứ quý, kế đến 6 lá đồng chất rồi 6 lá đều dưới 6.

**Đã sửa so tứ quý.** Nếu A mở ván có tứ quý 6 và B có tứ quý K, B thắng kể cả khi A có lá phụ là Át. Với hai bộ 6 lá cùng loại, [luật bàn](LUAT_CHOI.md#cate) vẫn ưu tiên thứ tự đánh, còn [GameVH](https://gamevh.net/cms/static/guide_catte.jsp) so lá cao nhất. Bàn hiện thu 1 cược mỗi nhà thua.

### Mậu Binh

[Pagat](https://www.pagat.com/partition/pusoy.html) mô tả cách chia 5–5–3 và so từng chi giữa từng cặp. Chi 3 chỉ xét mậu thầu, đôi hoặc sám. Thưởng đặc biệt tùy nhóm chơi. [Mã Mậu Binh](src/game/engines/binh.ts) áp dụng [bảng thưởng đã chốt](LUAT_CHOI.md#binh). Thử trực tiếp sám 3 ở chi 3, cù 4 với đôi 6 ở chi 2 và tứ quý 9 ở chi 1 cho lần lượt 6, 4 và 8 chi. Nếu thắng cả ba thì cộng 3 chi sập, tổng 21. Binh lủng gặp bài thường hợp lệ cũng thua theo cách đó.

**Biến thể.** [Pagat](https://www.pagat.com/partition/pusoy.html) có bảng đặc biệt tính cả ba sảnh hoặc ba thùng. Với 3♠–4♠–5♠, 6♥ đến 10♥ và 10♣ đến A♣, mã hiện tính ba chi thường, hai thùng phá sảnh khi thắng lần lượt được 20 và 10 chi ở chi 2 và chi 1. Không tự thêm thưởng ba thùng hoặc ba sảnh vì sẽ đổi cả điều kiện thắng lẫn tiền.

### Liêng

Liêng và Xì Tố dùng chung [cách giới hạn mức tố và lật bài](src/game/engines/betting.ts). Khi cần theo 300 và chỉ còn 400 ở bàn 100, người chơi có thể tố thêm 100. Trần tố thêm là 8 cược, nút Tất tay riêng. Người đã bỏ và người thắng do cả bàn bỏ đều giữ kín lá riêng.

- [Bộ chấm Liêng](src/game/engines/lieng.ts) xếp sáp trên liêng, rồi đến ảnh và điểm. J–Q–K là liêng, J–J–K là ảnh. A–2–3 thấp nhất, Q–K–A cao nhất. Các ví dụ này khớp với [hướng dẫn Liêng của BGVN](https://boardgamevui.com/lieng/huong-dan/).
- **Biến thể.** [Bàn hiện tại](src/game/cards.ts) xếp chất ♦ > ♥ > ♣ > ♠. [BGVN](https://boardgamevui.com/lieng/huong-dan/) xếp ♠ trên ♣, còn [Liêng – Cào Tố](https://play.google.com/store/apps/details?hl=vi&id=com.bailieng) xếp ♥ trên ♦. Không có căn cứ đổi chất chỉ dựa trên một phiên bản.
- **Đã sửa hướng dẫn chia pot.** Theo [cách chia pot](src/game/engines/shared.ts) và [hướng dẫn tất tay](https://boardgamevui.com/lieng/huong-dan/), người thắng pot chính chỉ tranh đến mức đã góp. Nếu A, B, C góp lần lượt 100, 300, 300 và bài A > B > C thì A nhận 300, B nhận 400. [Hướng dẫn trên bàn](src/game/components/constants.ts) đã bổ sung cách xét pot phụ và ví dụ phân biệt Ảnh với Liêng.

### Bài Cào

- [Mã Cào](src/game/engines/cao.ts) lấy hàng đơn vị của tổng ba lá, A tính 1, Ba Tây thắng 9 nút. [Cào Rùa](https://play.google.com/store/apps/details?hl=vi&id=com.baicao) cũng mô tả cách tính nút và góp chung một pot.
- **Biến thể.** Ba lá 9 được 7 nút trên bàn này. [Cào Rùa](https://play.google.com/store/apps/details?hl=vi&id=com.baicao) và [Ba Cào của BGVN](https://boardgamevui.com/bacao/huong-dan/) đều có bộ ba cùng hạng mạnh hơn Ba Tây, nhưng một bên chia lại khi hòa điểm còn bên kia xét chất trước hạng. [Luật bàn hiện tại](LUAT_CHOI.md#cao) chỉ thưởng Ba Tây và xét hạng rồi chất khi hòa. Thêm sáp hoặc đổi cách phá hòa sẽ thay đổi người thắng.

### Xì Tố

- **Đã sửa lỗi mất 200 chip.** Tái hiện [ca pot phụ](LUAT_CHOI.md#pot-trong) bằng ba ghế có 200, 2.000, 2.000 chip, mức bàn 100. A tất tay, B tố thêm 100, C theo. Ở vòng kế cả hai ghế còn chip đều có thể lần lượt bỏ, khiến tổng lãi lỗ bằng −200. Sau khi sửa [xử lý lượt Xì Tố](src/game/engines/to.ts), ngay khi chỉ còn một người có chip và người đó đã theo đủ, bàn chia nốt rồi so bài. Chạy lại cho thấy pot chính 600 và pot phụ 200 đều được trả. Quy tắc dừng cược này phù hợp với [Poker TDA, mục Face Up for All-Ins](https://www.pokertda.com/view-poker-tda-rules/).
- **Biến thể.** Một lá úp, bốn lá ngửa và người có bộ ngửa mạnh nhất mở vòng khớp với [Five Card Stud của Pagat](https://www.pagat.com/poker/variants/5stud.html). [GameVH](https://cdn.gamevh.net/cms/static/guide_xito.jsp) dùng 32 lá từ 7 đến A. Bàn hiện tại dùng 52 lá và có quy ước riêng về chất để phá hòa.

### Xì Dách

- **Đã sửa thứ tự rút.** Cho bốn ghế 0–3 đủ điểm dằn, chỉ định ghế 1 làm cái. [Mã chuyển lượt](src/game/engines/xidach.ts) trước đây chạy 2 → 0 → 3 → 1. Thứ tự đúng khi đi tiếp từ ghế hiện tại là 2 → 3 → 0 → 1. Ca này kiểm tra trực tiếp bộ xử lý ván vì giao diện thường chọn cái ở đầu hoặc cuối bàn.
- **Biến thể.** Ngưỡng dằn của con là 16 và của cái là 15, phù hợp với [hướng dẫn Xì Dách của BGVN](https://boardgamevui.com/xidach/huong-dan/). Bản đó giới hạn giá trị A theo số lá, trả ba cược cho hai A và cho cái thắng khi cùng quắc. [Luật bàn này](LUAT_CHOI.md#xidach) cho A linh hoạt 1, 10 hoặc 11, trả hai cược cho hai A và hòa khi cùng quắc. Ví dụ A–4–6 được 21 trên bàn hiện tại, còn theo cách giới hạn A ở ba lá thì được 20.

### Poker Texas Hold’em

- [Bộ xử lý Hold’em](src/game/engines/poker.ts) cho chọn năm lá tốt nhất từ hai lá riêng và năm lá chung, kể cả dùng cả năm lá chung. Thứ tự mở bài 3–1–1 và bốn vòng cược khớp [PokerStars](https://www.pokerstars.com/poker/learn/lesson/texas-holdem-rules/).
- **Đã sửa quyền tố lại.** Với BB 100, cả bàn theo đủ trước flop. B xem, C tất tay 50, A theo 50. Trước khi sửa, B vẫn có thể tố thêm 100 vì mức đã góp trong vòng là 0. Theo [Poker TDA, mục Re-Opening the Bet](https://www.pokertda.com/view-poker-tda-rules/), B đã hành động và mức tăng cộng dồn chưa đủ một lần cược tối thiểu. B chỉ có thể theo hoặc bỏ. Kiểm tra cùng các [ca hồi quy về tất tay](tests/regressions.test.ts).
