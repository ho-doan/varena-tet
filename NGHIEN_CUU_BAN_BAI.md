# Tết Tụ Tập – Từ lúc đè bài đến khi xem kết quả

Ngày 24/12/2026 · Web di động và máy tính

## Cập nhật sau khi triển khai

### Vòng đời chung của 11 trò

[RoundLifecycle](src/game/lifecycle.ts) quy định cách chia bài và nhận hành động của từng trò. [Danh sách 11 trò](src/game/engines.ts) nối hai thao tác này với [GameRules](src/game/rules.ts). Cả trình duyệt và máy chủ đều dùng các khai báo đó. [Luật bàn](LUAT_CHOI.md) mô tả chi tiết cách so bài và tính tiền.

| Giai đoạn | Điều gì xảy ra |
|---|---|
| Chờ bàn | Chọn trò, ghế và tùy chọn. Chủ bàn bắt đầu khi đủ người. |
| Chia | Tạo ván mới. Mỗi ghế nhận số lá đã khai báo. Có thể chơi ngay trong lúc chạy hiệu ứng chia. Tới trắng bỏ qua các lượt đánh. |
| Chơi | Xét hành động theo giai đoạn, sau đó bộ xử lý của trò kiểm tra lượt, bộ bài và điều kiện thắng. |
| Xử lý cuối lượt hoặc ván | Tiến Lên có thể chờ chặt, tự khai hoặc bắt heo. Nếu còn chơi thì quay lại lượt đánh. Báo Sâm đầu ván vẫn là bước mở đầu của Sâm. |
| So và hiện bài | Khi cần so bài, hiện bài hợp lệ trước 0,9 giây. Phỏm có cá hiện cá 2,8 giây. Tiến Lên có thể giữ bộ cuối 1,8 giây. Khi không có gì cần so hay trình diễn thì bỏ qua bước này. |
| Hiện tiền | Hiện số lộc và hiệu ứng thanh toán trong 1,8 giây. |
| Kết quả | Lần trình diễn đầu tự đóng sau 8 giây tính từ lúc chốt ván. Khi người chơi chủ động xem lại, kết quả giữ nguyên cho đến khi họ đóng hoặc bàn chuyển ván. |

**Thời điểm ghi điểm.** Bộ xử lý tính tiền một lần khi chốt ván. Máy chủ gửi mốc `settledAt` để người đang xem và người kết nối lại biết phần nào của kết quả đang diễn ra. Chạm bỏ qua, xem lại hoặc nhận lại dữ liệu không làm phát sinh thêm một lần thanh toán. Khi chơi cùng máy, trình duyệt giữ mốc giờ này.

**Ai giữ bàn khi kết thúc ván?** Trong 8 giây đầu, máy chủ chờ những người vừa chơi còn ngồi tại bàn và đang online. Khoảng này gồm cả thời gian lật bài, hiện cá hoặc bộ cuối và chia lộc. Đóng kết quả, chuyển sang xem chi tiết, diễn lại, đứng lên hoặc mất kết nối đều giải phóng phần chờ của người đó. Khi hết người phải chờ, chủ bàn có thể chia ngay nếu đủ ghế sẵn sàng. Người đứng xem và bot không giữ bàn.

**Xem lại.** Nút **Kết quả** ở bàn chờ mở thẳng bảng kết quả. Nút **Diễn lại** phát lại các bước trình diễn trên máy người xem. Cả hai dùng kết quả ván đã chốt, không đặt lại hạn 8 giây. [Đồng hồ chung](src/game/lifecycle.ts) · [Chế độ xem](src/components/table/useResultReview.ts) · [Kiểm tra tại máy chủ](src/server/arena.ts)

**Nước về đích ở Tiến Lên.** Nếu An về nhất bằng đôi K và Bình đã chọn đôi A, bàn giữ đôi K trong 1,2 giây rồi kiểm tra lại đôi A trước khi tự đánh. Nếu Bình đã chọn đôi Q, lựa chọn bị xóa và Bình có đủ 15 giây đi bài. Nếu ván kết thúc bằng một lần chặt bốn đôi thông, bàn hiện tên người chặt và người bị chặt. [Xử lý chọn trước](src/game/turns.ts)

| Trò | Lá lúc chia mỗi ghế | Giữa bàn | Đối thủ khi đang chơi | Khi kết thúc |
|---|---:|---|---|---|
| Tiến Lên | 13 | Bộ vừa đánh | Số lá, bài đã về hoặc tự khai | Bộ cuối, khạp và bài còn lại theo luật bàn |
| Sâm Lốc | 10 | Bộ vừa đánh | Số lá | Bộ cuối và bài còn lại |
| Phỏm | 9, ghế đầu 10 | Nọc, lá đánh, cá nếu bật | Số lá, bài rác và phỏm đã hạ | Cá nếu bật, phỏm và điểm rác |
| Tá Lả | 9, ghế đầu 10 | Nọc, lá đánh | Số lá, bài rác và phỏm đã hạ | Phỏm, bài gửi và điểm rác |
| Cát Tê | 6 | Vòng đánh | Số lá, lượt úp hoặc ngửa | Vòng cuối, giữ úp lá đã úp trên bàn |
| Mậu Binh | 13 | Cược mỗi chi | Số lá, tình trạng báo binh | Ba chi 3–5–5 |
| Liêng | 3 | Pot | Số lá | Chỉ mở bài người còn so |
| Bài Cào | 3 | Pot | Mở từng lá đã lật | Ba lá và điểm |
| Xì Tố | 2, sau đó thêm tối đa 3 | Pot và mức tố | Lá đầu úp, các lá khác ngửa | Chỉ mở lá úp của người còn so |
| Poker | 2 | Pot và tối đa 5 lá chung | Số lá, ghế theo vòng tròn | Chỉ mở bài người còn so |
| Xì Dách | 2, có thể rút thêm | Cược bàn | Số lá | So từng nhà con với cái |

### Hành động theo giai đoạn

Mỗi dòng dưới đây tương ứng một hoặc nhiều khai báo `PhaseRule`. Máy chủ kiểm tra loại hành động trước khi chuyển cho trò. Có tên trong danh sách vẫn phải thỏa điều kiện cụ thể của lượt. Ví dụ, nút Ăn chỉ sáng khi ghép được phỏm hợp lệ.

| Trò và giai đoạn | Hành động | Thời gian |
|---|---|---|
| Tiến Lên | Đánh, bỏ, bật hoặc tắt canh 4 đôi | 15 giây mỗi lượt |
| Tiến Lên khi đang canh | Chặt bằng 4 đôi thông hoặc từ chối | 5 giây chung |
| Tiến Lên khi xét heo | Tự khai hoặc bỏ qua, sau đó bắt hoặc bỏ qua nếu bật luật tương ứng | 5 giây mỗi quyết định |
| Sâm Lốc | Báo hoặc bỏ báo, sau đó đánh hoặc bỏ lượt | 15 giây mỗi lượt |
| Phỏm | Bốc hoặc ăn, đánh | 15 giây cho cả lượt |
| Tá Lả | Như Phỏm, thêm gửi và kết thúc gửi | 15 giây cho cả lượt |
| Cát Tê | Đánh ngửa hoặc úp | 15 giây mỗi lượt |
| Mậu Binh | Đổi chỗ, tự xếp, báo binh | 45 giây đồng thời |
| Bài Cào | Lật một lá hoặc lật hết | 15 giây đồng thời |
| Liêng, Xì Tố, Poker | Xem hoặc theo, tố, tất tay, úp bỏ | 15 giây mỗi lượt |
| Xì Dách | Rút hoặc dằn | 15 giây mỗi lượt |

Khi hai người chuyền máy, Mậu Binh và Bài Cào cấp riêng thời gian cho từng ghế. Bàn online dùng chung hạn chót cho các ghế hành động đồng thời. [Đồng hồ và hành động khi hết giờ](src/game/turns.ts)

**Chọn nơi sửa.** Đổi hành động hoặc thời gian ở `PhaseRule`. Đổi số lá ban đầu và tùy chọn ở `GameRules`. Đổi bố trí, phần bài công khai và kiểu kết quả ở `TableRules`. Hàm `visibleHand` thực thi quyền xem bài cho cả bàn tại máy và dữ liệu gửi qua mạng. Với thay đổi về sức mạnh bộ, phạt hoặc chia tiền, sửa bộ xử lý riêng trong [engines](src/game/engines/) và thêm ván mẫu trong [kiểm thử luật](tests/engines.test.ts). [Kiểm thử dùng chung](tests/regressions.test.ts) kiểm tra cả 11 trò.

**Khi xoay ngang**, Tiến Lên và Sâm xếp hạng và chất của bộ trước cạnh nhau trong dải cao 24 px. Bộ mới ở trước, có hình chất lớn và tên người vừa đánh khi không có thông báo chặt hoặc báo Sâm. Tay bài trên điện thoại đặt hạng và chất vào phần còn lộ của từng lá. [Bộ vừa đánh](src/components/table/CenterArena.tsx) · [Kiểu lá và kích thước](src/styles/game.css)

**Khi xếp Mậu Binh**, ba chi nằm cạnh nhau trên màn hình ngang thấp. Màn dọc vẫn dùng ba hàng. Thứ tự từ trái sang phải hoặc từ trên xuống là chi 3, chi 2, chi 1. Mỗi lá có một hạng và một hình chất SVG. Đổi chỗ bằng hai lần chạm. Khi xem kết quả bàn bốn người ở màn ngang, ghế trái và phải xếp bài thành ba hàng 3/5/5. Ghế trên và dưới trải 13 lá thành ba nhóm trên một hàng. [Màn xếp](src/components/table/ViewerHand.tsx) · [Màn kết quả](src/components/RoundResult.tsx)

### Kích thước đo trước và sau khi sửa

Bàn bốn người, Chrome headless bật giả lập cảm ứng. Mỗi lần đo giữ nguyên ván khi đổi kích thước. Số liệu trước và sau lấy từ hai lần chia khác nhau, cùng loại lượt đánh. Đơn vị là CSS px, làm tròn một chữ số. Cột cuối đo khung chữ trước khi sửa và khung SVG sau khi sửa. Hình vẽ bên trong có thể nhỏ hơn khung.

| Vị trí | Màn hình | Rộng lá trước → sau | Cao ô chất trước → sau |
| --- | --- | ---: | ---: |
| Tiến Lên, lá vừa đánh | 812 × 375 | 33,8 → 50,0 | 7,5 → 31,5 |
| Tiến Lên, lá vừa đánh | 844 × 320 | 28,8 → 31,4 | 6,7 → 19,8 |
| Binh, lá đầu chi 3 | 812 × 375 | 24,3 → 50,4 | 6,5 → 34,3 |
| Binh, lá đầu chi 3 | 844 × 320 | 20,1 → 51,2 | 5,3 → 34,8 |
| Binh, lá đầu chi 3 | 375 × 812 | 44,0 → 47,0 | 9,0 → 31,9 |
| Binh, lá đầu chi 3 | 320 × 568 | 34,5 → 39,4 | 7,3 → 26,8 |

[Kiểm thử trình duyệt](tests/online.playwright.ts) kiểm tra đổi lá khi xoay máy, vùng chạm của cả 13 lá, chất của bộ trước và bộ mới, đồng hồ, kết quả theo từng ghế và so cặp theo hai chiều. Đã chạy [kiểm thử co giãn](tests/responsive.playwright.ts) riêng cho Tiến Lên, Sâm và Binh. Mỗi trò qua 1.296 kích thước từ 250 đến 2.000 px mỗi chiều, bước 50 px. Phép thử này kiểm tra tràn khung, ghế chồng nhau và vùng chạm tay bài lúc chia. Ảnh đo cục bộ nằm trong `build/research-ui/before-mobile/` và `build/research-ui/check-mobile/`. Cần thử tiếp trên Safari iPhone thật với thanh địa chỉ mở, vùng khuyết màn hình và thao tác bằng ngón tay.

### Đối chiếu cách tính chi

Có hai thang thưởng khác nhau cho cùng sáu trường hợp. [Bảng thưởng của bs.fyi](https://bs.fyi/vi/mau-binh/rules) khớp thang cũ. [Bảng tính chi trong hướng dẫn Mậu Binh trên van2017](https://www.van2017.com/game-bai/mau-binh/) khớp ba mốc được yêu cầu là 6, 8 và 10. Bàn dùng thang thứ hai cho các chi thắng.

| Vị trí | Bộ thắng | Cũ | Áp dụng |
| --- | --- | ---: | ---: |
| Chi 3, 3 lá | Xám (sám cô) | 3 | 6 |
| Chi 2, 5 lá | Cù lũ | 2 | 4 |
| Chi 2 | Tứ quý | 8 | 16 |
| Chi 2 | Thùng phá sảnh | 10 | 20 |
| Chi 1, 5 lá | Tứ quý | 4 | 8 |
| Chi 1 | Thùng phá sảnh | 5 | 10 |

Hệ số hiện bên tên bộ khi xếp hợp lệ. Ví dụ, thắng chi 2 bằng cù lũ ăn 4 chi. Cù lũ ở chi 1 chỉ ăn 1 chi. Nếu thua thì trả theo bộ thắng của đối phương, hòa tính 0. Thắng cả ba chi được cộng thêm 3 chi một lần cho cặp đó. Các biến thể như ba thùng, ba sảnh, nhân đôi tiền sập hoặc thưởng sập làng chưa áp dụng. Tới trắng và lủng vẫn theo [luật của bàn](LUAT_CHOI.md#binh). [Các ca kiểm thử tính chi](tests/engines.test.ts)

**Binh lủng tính như sập cả 3 chi.** Màn **So bài** nêu tên người lủng, hiện số chi theo từng bộ của bên hợp lệ và tách riêng khoản sập 3 chi. Một người lủng gặp đối thủ có ba chi thường sẽ mất 6 chi. Nếu đối thủ có sám ở chi 3, cù lũ ở chi 2 và tứ quý ở chi 1 thì mất 6 + 4 + 8 + 3 = 21 chi. Hai bên lủng hòa nhau. Tới trắng vẫn xét trước.

**Thời gian xếp là 45 giây.** Mọi người cùng xếp dùng chung hạn lượt. Khi chuyền máy, mỗi người có 45 giây. Đổi lá, tự xếp và báo binh sớm không gia hạn lượt cho người còn lại. Những trò khác vẫn có 15 giây. [Đồng hồ](src/game/turns.ts) · [Kiểm thử hết giờ](tests/regressions.test.ts)

### Tiến Lên · Canh 4 đôi

Nút **Canh 4 đôi** chỉ áp dụng cho vòng hiện tại. Người chơi có thể bật sau khi bỏ lượt, kể cả khi trên tay còn ít hơn 8 lá. [Máy chủ](src/server/arena.ts) chỉ xác nhận thao tác với người bật. Khi mọi người bỏ lượt, [luật Tiến Lên](src/game/engines/tienlen.ts) xét bộ công khai trên bàn và yêu cầu canh của đối thủ để mở 5 giây chung. Bàn vẫn hiện bộ bài cùng dòng “Đang cân nhắc chặt 4 đôi thông…”. Trong thời gian này, bài chọn trước và bot đều chờ. Hết giờ canh không đánh dấu ai vắng mặt.

Ví dụ A đánh 2♥. B còn 3 lá, bỏ lượt rồi bật canh giả. C có 4 đôi thông, cũng bật canh rồi bỏ lượt. B có thể chọn **Không chặt**. C vẫn được **Chặt ngay** trong thời gian còn lại. Với mức cược 100, A mất 300, C nhận 300, B không mất điểm.

### Khi bấm gợi ý nhiều lần

- **Tiến Lên và Sâm.** Mỗi lần bấm chọn một bộ khác trong cùng lượt. [Cách xếp thứ tự](src/game/engines/playHints.ts) ưu tiên nước về ngay, phòng người kế tiếp còn một lá và tính số bộ ít nhất còn lại nếu mình được liên tục mở lượt. Ví dụ khi cần đè 3♦, tay có 4♠ 4♦ 4♥ 5♠ 6♠ 7♠ 8♠ 10♣ thì gợi ý 10♣ trước để giữ sám 4 và sảnh 5–8. Không dùng bài úp của đối thủ.
- **Tránh trùng.** Sâm không so chất nên mỗi bộ cùng hạng chỉ cần một đại diện. Tiến Lên ưu tiên đổi hạng hoặc loại bộ trước khi đổi chất lá cao nhất. Bộ cùng loại, độ dài và sức mạnh chỉ hiện một lần trong vòng gợi ý. [Các ca kiểm thử](tests/engines.test.ts) đối chiếu kết quả tìm bộ với 8.191 tập con khác rỗng của một tay 13 lá.
- **Mậu Binh.** [Tự xếp](src/game/engines/binh.ts) xét 286 cách chọn chi 3. Với mỗi cách, 10 lá còn lại chia được thành 126 cặp nhóm năm lá nếu gộp hai thứ tự đổi chỗ. Nhóm mạnh hơn vào chi 1. Trong 36.036 cách chia, máy loại bài lủng và gộp các cách cùng bộ chính ở cả ba chi.
  - Máy chọn loại bộ mạnh nhất cho chi 1 (5 lá). Trong các cách còn lại, máy làm tương tự cho chi 2 (5 lá), rồi chi 3 (3 lá). Thứ tự từ mạnh đến yếu là thùng phá sảnh, tứ quý, cù lũ, thùng, sảnh, sám cô, thú, đôi và mậu thầu. Ví dụ nếu có thể giữ thùng phá sảnh ở chi 1 hoặc tách ra làm hai cù lũ, máy giữ thùng phá sảnh ở gợi ý đầu tiên.
  - Khi loại bộ ở cả ba chi đều bằng nhau, máy so hạng chính lần lượt từ chi 1 đến chi 3. Nếu chi 3 là mậu thầu, máy dành ba lá lẻ lớn nhất có thể cho chi này trước khi so lá phụ của hai chi 5 lá. Ví dụ với thú 8–5, đôi 2 và bảy lá lẻ A, K, Q, J, 9, 6, 3, chi 3 nhận A–K–Q. Các cách chỉ đổi lá lẻ giữa những bộ này được gộp thành một gợi ý.
  - Máy chỉ đề xuất thêm một cách nếu có ít nhất một chi mạnh hơn khi so với từng cách đã chọn. Người chơi có thể xem tối đa 8 phương án trong 45 giây. Kết quả còn phụ thuộc bài đối thủ.

## Ghi chép ban đầu và các đề xuất còn lại

Các quan sát, liên kết theo số dòng và tên chi “Đầu, Giữa, Cuối” dưới đây thuộc bản đối chiếu `060bfe8`. Ba tên cũ tương ứng với chi 3, chi 2, chi 1 hiện nay. Từ bản `f85971e`, bàn đã có tiến độ chờ Cào và Binh, nút so bài, dữ liệu từng cặp và đồng hạng.

**Ưu tiên giữ nguyên vị trí người chơi và giải thích ngay điều vừa xảy ra.** Khi đánh, người chơi cần nhận ra bộ mới và chất của lá vừa bị đè. Khi đã xong phần mình, họ cần biết còn chờ ai. Khi nhận kết quả, họ cần thấy lộc thay đổi bao nhiêu và mở được đúng phép so dẫn tới con số đó.

| Tình huống | Đề xuất hiển thị ngay | Khi cần xem thêm |
| --- | --- | --- |
| Bình đè 3♠ bằng 3♦ | 3♦ sáng ở trước, 3♠ phía sau còn đọc được chất. Ghi “Bình · 3♦” sát bộ mới. | Giữ dấu lượt ở ghế người kế tiếp. |
| An đã lật xong Bài Cào | “3/4 đã lật · Chờ Dũng” thay hướng dẫn lật. | Đồng hồ hiện có vẫn chạy theo hạn lượt. |
| An so Mậu Binh với Chi | Ba hàng Đầu, Giữa, Cuối. Mỗi hàng ghi kết quả theo góc nhìn của An. | Chọn đối thủ khác tại ghế hoặc mở tất cả các cặp. |
| Kết thúc ván | “Bạn −100 lộc · −1 chi” cạnh ghế của mình. | **So bài** mở chi tiết, **Xem bài** trở lại bàn, **Ván tiếp** kết thúc lượt xem online. |

Các câu trên là mẫu giao diện đề xuất. Số liệu quan sát được ghi ở phần đo bên dưới. Nguồn tham khảo dùng để so cách trình bày, luật và tiền lộc vẫn theo [luật của Tết Tụ Tập](LUAT_CHOI.md) và [mã tính kết quả](src/game/engines/).

## Khi đang chơi, bộ nào cần đè?

### Đối chiếu ảnh từ nhà phát hành

Các ảnh dưới đây cho thấy bố cục ở từng thời điểm. Ảnh tĩnh và ảnh quảng bá không xác nhận thứ tự chuyển cảnh, thời lượng hiệu ứng hay tốc độ đọc của người chơi.

| Nguồn | Chi tiết nhìn thấy | Đề xuất thử trên bàn Tết Tụ Tập |
| --- | --- | --- |
| [Sâm Lốc – Sảnh Offline](https://play.google.com/store/apps/details?id=samloc.xamloc.sam.xam.offline&hl=en) | [Ảnh 2](https://play-lh.googleusercontent.com/eTAdECzHXB8jnLC9_7AhcIxNfL4d64JnDe3H6plQkpY6GMK4Ar47SEYnmx0xNOJrqSbaVDaQnw8xnxJnL7Jk=w600) cho thấy 5–6–7 tối màu, lộ khoảng nửa trên sau Q–K–A sáng. [Ảnh 3](https://play-lh.googleusercontent.com/cT9OVw0AEwpsIOzlTePSToaAYtkEL4MABvvUb_0uo-e-Zka0w_AHhUOsR8b_db9QvKokJuo47BDRxuJ-N9Kb=w600) và [ảnh 4](https://play-lh.googleusercontent.com/qMcnwxgUHlgIm_GKVXC8HzxgxYO7iAEc8aMWMYnf06S47HaAmrzIqK8hoKxnCH7pZSdAioA3uQnBfX3pu8dK3A=w600) giữ cùng bố cục khi đôi J đè đôi 9 và 5♥ đè 4♥. | Cố định vị trí bộ mới. Đưa bộ trước lên trên, giảm độ sáng, để lộ cả hạng và chất. Khi có người bỏ lượt, giữ nguyên hai bộ. |
| [Tiến Lên Miền Nam – Son Dev](https://play.google.com/store/apps/details?id=com.fiveplay.tlmn&hl=en) | Nhãn tổ hợp nằm phía trên bài ở cả [ảnh đôi 2](https://play-lh.googleusercontent.com/JrRJKIQTVVFiLCETlkoLsaKDj4KpZlC5ywFdoh6-emxORKtexaLHNdCuFKJKVVBl988X30RZxJttqILeJ3TOqoc=w600) và [ảnh sảnh dài](https://play-lh.googleusercontent.com/qfhmUzrlUsYBIsMJPBBoUE1ahdDYnpy0wEZ5jG58tEYVJm9CUf2CTzXAifLs0Vjkhg8y6NWbmfYPlMG-q0qTx2k=w600). Đây là ảnh quảng bá. | Với lượt chặt, đặt dòng ngắn như “An · Tứ quý 9 chặt 2♥” ngoài vùng lá bài. Lấy tên và bộ từ lượt đánh, tránh gán bộ cho người đang đến lượt. |
| [CardzMania – Big Two](https://www.cardzmania.com/BigTwo) | [Ảnh bàn dọc](https://www.cardzmania.com/res/images/pngs/BigTwo.png) có nhiều lá xoay chéo ở giữa, tay bài xếp thẳng dưới cùng. Mục *How to Play* mô tả dọn chồng khi mọi người khác đều bỏ. | Trên màn hẹp, giới hạn góc xoay ở bộ hiện tại để đọc được lá 10. Dọn hai bộ cùng lúc khi mở vòng mới theo trạng thái của từng trò. |
| [Phỏm – Offline Game Studio](https://play.google.com/store/apps/details?id=com.game.talaNew&hl=en) | [Ảnh 3](https://play-lh.googleusercontent.com/MubriWQA1tOWpYdoVQwFgPpuNsikOyvReS7Ou4m49Va-hKn--UCXBu9SQsqZkR9jYLttifZNMUnBjwmcfW7nyg=w600) đặt số lá còn lại trên nọc giữa bàn và các nhóm bài cạnh từng ghế. [Ảnh 2](https://play-lh.googleusercontent.com/pB6LDtp32VYDzcwQ-YKIfeh-ln0tTb9P5l1jfhYhPeFCo0YWNtdz6-mOTe2u_1dMdnQrB2VS4xOyxfxTTaveRw=w600) cho thấy số tiền nằm đè lên bộ ba 8 bên trái và bộ K–Q–J bên phải. | Giữ nọc, lá có thể ăn và các phỏm theo ghế ở vùng riêng. Khi tính điểm, chừa chỗ cho mức cộng trừ bên cạnh tên để người chơi còn đối chiếu bài. |

### Chỗ cần sửa trước khi tăng mức chồng bài

[PlayedCards và CenterStage](src/components/table/CenterArena.tsx#L19-L59) đã vẽ tối đa hai bộ cho Tiến Lên và Sâm. Bộ trước có `opacity: 0.8` và lề dưới âm bằng 0,8 lần chiều rộng lá. [Tiến Lên](src/game/engines/tienlen.ts#L409-L412) và [Sâm](src/game/engines/sam.ts#L187-L189) đã xóa bộ hiện tại và lịch sử khi mở vòng mới. Có thể giữ cách xác định hai bộ này.

Rủi ro nằm ở [góc in hạng và chất](src/styles/game.css#L1775-L1804). Vì [hai ký hiệu xếp dọc](src/components/cards/CardArt.tsx#L75-L84), chỉ giữ một tỷ lệ lộ cố định sẽ cho kết quả khác nhau khi xoay máy. Đã đo cùng lượt **3♦ đè 3♠** trong Chrome bằng khoảng cách giữa mép trên hai lá và vị trí đáy của `.card-corner-tl .card-suit` tính từ đỉnh lá trước.

| Màn hình | Rộng một lá | Chiều cao lộ ra | Đáy ô chất | Khoảng dư |
| --- | ---: | ---: | ---: | ---: |
| 375 × 812 | 47,36 px | 29,22 px | 27,28 px | +1,94 px |
| 812 × 375 | 33,75 px | 20,81 px | 27,13 px | **−6,32 px** |

Số âm cho biết ô ký hiệu giao với lá mới theo trục dọc. Ảnh ngang cho thấy phần dưới của ♠ bị che, trong khi ảnh dọc vẫn đọc được. Đây là phép đo khung DOM, không phải số pixel mực bị che. Khi xoay ngang, [dòng mô tả lượt](src/components/table/CenterArena.tsx#L152-L168) cũng bị ẩn trên màn nhỏ. Vì thế cần giữ dấu người vừa đánh ngay cạnh bộ mới, kể cả khi người kế tiếp đã đến lượt.

**Đề xuất thử nghiệm**

1. Ưu tiên cho thấy đầy đủ góc trái của từng lá trong bộ mới. Đo khoảng cách ngang tối thiểu theo bề rộng thực của “10” cộng lề. Khi thiếu chỗ, bỏ góc xoay và dùng kiểu lá gọn trước khi thu nhỏ cả hàng.
2. Nếu đủ chiều cao, cho bộ trước lộ tối thiểu đến hết ký hiệu chất. Nếu thiếu, thay riêng bộ trước bằng một dòng như “Trước · Bình · 9♣ 9♥”. Giữ bộ mới ở nguyên vị trí khi chuyển giữa một và hai lớp.
3. Thử trên điện thoại dọc và ngang với một lá, đôi đồng hạng khác chất trong Tiến Lên, sảnh dài chứa 10, tứ quý chặt heo, bỏ lượt rồi mở vòng mới. Kiểm tra người xem có chỉ đúng bộ phải đè, người vừa đánh và người đang đến lượt. Với [Phỏm/Tá Lả](src/components/table/CenterArena.tsx#L92-L124), chỉ lá rác mới nhất được nhận thao tác ăn khi hợp lệ.

**Kết quả thử ngay trong trình duyệt.** Với lượt đơn 3♦ đè 3♠ ở ván khác, đặt mức lộ tối thiểu 30 px giúp ô ♠ còn dư 2,88 px trên màn ngang và 2,72 px trên màn dọc. Mức 30 px chỉ phù hợp với kiểu chữ và hai kích thước đã thử. Khi triển khai, có thể lấy giá trị lớn hơn giữa mức lộ cũ và chiều cao thực từ đầu lá đến hết chất cộng khoảng đệm 2–3 px, giới hạn trong chiều cao lá. Nếu hai hàng vượt vùng giữa bàn, dùng dòng “Trước” ở trên.

Với [Cát Tê](src/components/table/CenterArena.tsx#L61-L89), giữ đủ lá của vòng theo thứ tự đánh, đánh dấu lá ngửa đang thắng và chủ lá, giữ kín lá úp. Trong lúc chờ mở vòng mới, giữ nhãn “Bài vòng trước”. Chỉ dùng bố cục hai bộ cho trò có một bộ đích để đè.

## Từ lúc chờ đến lúc biết kết quả

### Tham khảo từ hai video và hai giao diện web

| Nguồn sơ cấp | Quan sát có thể kiểm tra | Cách áp dụng đề xuất |
| --- | --- | --- |
| [Nintendo – Daifugō / President](https://www.youtube.com/watch?v=LiEw_Ozh6tA) | [Khung xem trước 2](https://i.ytimg.com/vi/LiEw_Ozh6tA/hq2.jpg) cho thấy một lá ở tay dưới nhô cao và sáng hơn phần còn lại. Các lá giữa bàn nằm thành cụm riêng. | Khi chọn trước, nhấc lá đang chọn ở tay. Chỉ đưa bài ra giữa bàn sau khi lượt được chấp nhận, tránh nhầm với bộ vừa đánh. [Luật chọn trước](LUAT_CHOI.md#đồng-hồ-và-chọn-trước). |
| [Nintendo – Blackjack](https://www.youtube.com/watch?v=rvYZ94y60To) | [Khung 2](https://i.ytimg.com/vi/rvYZ94y60To/hq2.jpg) và [khung 3](https://i.ytimg.com/vi/rvYZ94y60To/hq3.jpg) cho thấy các tay ở vị trí tách biệt. Ở khung 3, phép tính “16 + 4 = 20” nằm ngay dưới tay liên quan. | Gắn phép tính Bài Cào hoặc so với nhà cái vào đúng tay. Giữ giữa bàn cho thông tin chung. |
| [Board Game Arena Studio – mô tả trạng thái](https://en.doc.boardgamearena.com/Your_game_state_machine%3A_states.inc.php#descriptionmyturn) | Tài liệu phân biệt thông báo cho người còn hành động và thông báo chung, kể cả khi nhiều người cùng được thao tác. | Người chưa xong thấy hành động. Người đã xong và người xem thấy tiến độ. |
| [CardGames.io – Cribbage](https://cardgames.io/cribbage/) | Màn điểm có cột lá, loại tổ hợp, điểm và nút chuyển người. Cuối ván có hai lối xem lại bảng điểm và các lá trên bàn. | Dùng nút chữ để chuyển giữa bàn và phép so. Mỗi dòng giải thích một khoản cộng trừ kèm lá liên quan. |

[Danh mục Nintendo](https://www.nintendo.com/jp/switch/as7ta/games/index.html) và [dữ liệu video của hãng](https://www.nintendo.com/jp/switch/as7ta/common/js/games_data.js) xác định hai clip trên. Chỉ đối chiếu các khung xem trước công khai của YouTube. Không suy ra thời gian chuyển cảnh hay quy tắc tính điểm Việt Nam từ các clip này.

### Chờ ai, chờ việc gì?

Trong bản ghi Bài Cào lúc **00:08,5**, An đã lật đủ 3 lá, thấy “2 nút” và nút **Lật hết** bị vô hiệu hóa. Giữa bàn vẫn hướng dẫn lật, trong khi chỉ Dũng còn bài úp. Ở Mậu Binh khoảng **00:12**, đã có ba người xác nhận nhưng dòng giữa chỉ báo “Chi đã báo binh”. Ngay sau đó giao diện hiện kết quả. Hai tình huống khớp với [thông báo giữa bàn](src/components/table/CenterArena.tsx#L151-L168) và [các nút hành động](src/components/table/ActionBar.tsx#L114-L133).

| Điều kiện | Nội dung đề xuất | Căn cứ |
| --- | --- | --- |
| Mình còn thao tác | “Lật 2 lá còn lại” hoặc “Xếp 3 chi rồi báo binh”. Giữ nút đang dùng. | [Bài Cào](src/game/engines/cao.ts#L64-L89), [Mậu Binh](src/game/engines/binh.ts#L115-L163) |
| Mình xong hoặc đang xem | Đếm người xong trên tổng số người tham gia ván. Hiện “2/4 đã xếp” rồi “3/4 đã xếp · Chờ Dũng”. Thêm dấu ✓ cạnh ghế đã xong. | [Dữ liệu công khai `submitted`, `done` và cách ẩn bài](src/game/engines.ts#L179-L230) |
| Đã nhận kết quả | Hiện luôn lộc ròng và lý do. Nếu cần giải thích thêm thì mở **So bài**. Không đặt bộ đếm “Đang tính điểm” giả. | Hai engine trên chốt ván khi người cuối hoàn tất. [GameTable](src/components/table/GameTable.tsx#L165-L172) chuyển sang kết quả ở `gameover`. |
| Đã về phòng, người khác còn xem | Chủ bàn thấy “Còn 2 người xem kết quả”. Chỉ đếm ghế đang kết nối có `reviewing`. Người đang xem dùng **Ván tiếp** để về phòng. | [Máy chủ đặt cờ](src/server/arena.ts#L195-L210), [điều kiện cho phép bắt đầu](src/server/arena.ts#L506-L518), [xử lý Ván tiếp](src/game/app.ts#L416-L421), [RoomTable](src/components/online/RoomTable.tsx#L208-L213) |

Giữ hạn lượt của máy chủ. Khi mất kết nối, ưu tiên trạng thái kết nối lại như [GameTable hiện có](src/components/table/GameTable.tsx#L201-L205). Với chế độ chuyền máy, giữ màn che riêng tư. Không đưa tên người đang chờ và kết quả riêng lên màn hình che.

## So điểm và kết quả

### Mậu Binh trên điện thoại dọc

[Màn xếp](src/components/table/ViewerHand.tsx#L76-L90) và [màn chi tiết](src/components/Showdown.tsx#L35-L49) đều chia 3/5/5. [Màn kết quả tại ghế](src/components/RoundResult.tsx#L26-L82) lại dùng một hàng cho 13 lá. Khi An đứng thứ ba ở màn 375 × 812, màn chi tiết mở từ hạng nhất nên chi cuối của An nằm ngoài khung nhìn ban đầu.

| Bàn bốn người | Rộng lá | Bước ngang giữa hai lá | Cỡ chữ hạng |
| --- | ---: | ---: | ---: |
| 375 × 812 hiện tại | 24,44 px | 10,27 px | 8,25 px |
| 375 × 812 thử ba hàng 3/5/5 | 28,05 px | 28,05 px | 13 px |
| 812 × 375 hiện tại | 38,11 px | 16,00 px | 12,53 px |
| 1366 × 768 hiện tại | 62,38 px | 26,19 px | 15,60 px |

**Chọn bố cục theo chỗ trống của ghế.** Với màn dọc như mẫu, căn giữa hàng đầu ba lá, hai hàng sau mỗi hàng năm lá, cách hàng 2 px. Dùng mặt bài gọn chỉ gồm hạng và chất vì hình trên A, J, Q, K có thể chạm ký hiệu khi lá hẹp. Màn ngang thấp giữ một hàng, đánh dấu ranh giới sau lá 3 và 8 hoặc chỉ mở lớn chi được chọn. Các phép đo màn ngang và desktop là mốc hiện tại, chưa thử hai phương án này.

**Cho chọn cặp để so.** Trên bàn bốn người có sáu cặp, trong đó ba cặp liên quan trực tiếp đến mình. Khi bấm **So bài**, ghim tổng lộc của mình và cho chọn tên đối thủ. Đặt các chi cùng loại cạnh nhau. Người xem chọn hai ghế, không mặc định một ghế là “Bạn”.

Ví dụ rút từ bài đang hiển thị của An và Chi trong lần đo đầu, tính theo [quy tắc từng cặp](src/game/engines/binh.ts#L168-L247).

| Chi | An (bạn) | Chi | Chênh lệch của An |
| --- | --- | --- | ---: |
| Đầu | Mậu thầu 10 | Mậu thầu 9 | +1 |
| Giữa | Đôi 7 | Thú J và 3 | −1 |
| Cuối | Đôi K | Cù lũ Q và A | −1 |
| **Riêng cặp này** | | | **−1 chi** |

Đặt tổng cả bàn ở dòng riêng. Khi có thưởng, sập ba chi, tới trắng hoặc binh lủng, hiển thị lý do và số chi thực tế theo [engine](src/game/engines/binh.ts#L176-L266). Dữ liệu [`chiComparisons`](src/game/engines.ts#L163-L177) hiện là các chuỗi mô tả. Bản đầu có thể đưa nguyên các dòng so cặp lên gần đầu phần chi tiết. Để chọn cặp và đảo góc nhìn chính xác, cần trả thêm ID hai ghế, điểm từng chi, thưởng và tổng có dấu từ engine. Tránh tách tên hoặc dấu cộng trừ từ câu văn.

**Đồng điểm.** Trong một ván khác, An, Bình và Chi cùng +1 chi, Dũng −3 chi. Chỉ An có vương miện. [Mã Mậu Binh](src/game/engines/binh.ts#L244-L267) xếp hạng liên tiếp theo thứ tự sau khi sắp xếp, [mã trao vương miện](src/game/showdown.ts#L35-L44) chọn hạng 1. Khi nhiều người cùng dẫn đầu về chi, đề xuất ghi “Đồng dẫn đầu” cho các ghế đó hoặc chỉ hiện số chi và lộc. Giữ nguyên số lộc đã tính.

### Thông tin quan trọng nhất của từng trò

| Trò | Giữ trên bàn | Mở khi bấm **So bài** hoặc **Chi tiết** |
| --- | --- | --- |
| [Bài Cào](src/game/engines/cao.ts#L14-L28) | “Chi 9 nút · Bạn 2 nút”. Khi bằng nút, đánh dấu lá phân thắng. | Ví dụ ở ván đo, 8♠ + 4♠ + 7♦ = 19 → 9 nút. Ba Tây dùng nhãn riêng. |
| [Xì Dách](src/game/showdown.ts#L19-L24) | Mỗi ghế so với cái, ghi thắng, thua hoặc hòa. | Nhà cái thấy từng khoản đối ứng. Không dùng một hạng nhất chung để giải thích mọi ghế. |
| [Phỏm, Tá Lả](src/components/Showdown.tsx#L48-L58) | Tách phỏm và rác, ghi điểm rác hoặc Ù, Móm. | [Tách khoản theo hạng và khoản phụ](src/game/showdown.ts#L25-L31). Hiển thị các dòng ăn, cá hoặc gửi theo dữ liệu ván khi có. |
| [Poker](src/game/engines/poker.ts#L159-L198) | Giữ bài chung. Khi được phép so, làm nổi năm lá tốt nhất của ghế được chọn. | Hiện pot chính, pot phụ, đã góp, nhận và lộc ròng. Tôn trọng [điều kiện mở bài](src/game/engines/poker.ts#L11-L13). |
| [Liêng và Xì Tố](src/components/Showdown.tsx#L55-L74) | Nêu loại bài và yếu tố quyết định khi có đối thủ cùng so. | Nếu chỉ còn một người, bỏ bước so và ghi lý do thắng theo [điều kiện so bài](src/game/showdown.ts#L3-L6). |
| [Tiến Lên, Sâm](src/components/RoundResult.tsx#L54-L65) | Giữ hạng, bộ về nếu còn dữ liệu, số lộc ròng. | Mở [các khoản phát sinh](src/components/Showdown.tsx#L91-L102) như chặt hoặc thúi khi ván có ghi nhận. |

### Chuyển từ so bài sang ván tiếp

1. **Ngay khi có kết quả**, giữ ghế, bài và lộc có dấu. Đặt lý do chính sát số lộc. Bàn đông giữ vùng giữa cho bài chung hoặc lá quyết định, tránh phủ bảng xếp hạng lên các tay.
2. **Khi xem kỹ**, đặt nút chữ **So bài** hoặc **Chi tiết** cạnh **Ván tiếp**. Hiện tại [nút kết quả là biểu tượng trên thanh đầu](src/components/table/GameTable.tsx#L144-L150), còn [nút trở lại bàn nằm ở đáy](src/components/table/GameTable.tsx#L201-L205). Khi đóng chi tiết, trả về đúng ghế và không phát lại hiệu ứng.
3. **Khi chuyển lộc**, ưu tiên đọc số. [Hiệu ứng hiện tại](src/components/RoundResult.tsx#L86-L151) gom xu vào giữa rồi phát ra các ghế. Trong bản ghi Cào khoảng 00:10,5, xu chạy qua bài người thắng. Thử cho xu kết thúc ở mép nhãn lộc và nằm dưới lớp chữ. Giữ chế độ giảm chuyển động, cho phép mở chi tiết hoặc tiếp tục ngay.

## Thứ tự triển khai và cách kiểm tra

| Ưu tiên đề xuất | Thay đổi | Điều kiện đạt |
| --- | --- | --- |
| 1 | Chừa đủ góc lá trước ở Tiến Lên và Sâm. Thay hướng dẫn đã hết hiệu lực bằng số người còn chờ ở Cào và Binh. | Đọc được hạng và chất ở hai hướng màn hình. Khi mình đã xong, không còn lời nhắc lật hoặc xếp. Khi có kết quả, không phát sinh thời gian chờ bắt buộc. |
| 2 | Chia 3/5/5 ở ghế đủ cao, dùng mặt gọn, đưa nút xem chi tiết xuống dưới, xử lý đồng dẫn đầu. | Bàn bốn người đọc đủ 13 lá mỗi ghế, kể cả 10 và các lá hình. Không che tên, lộc, nút hay vương miện. Kiểm tra cả tên dài, số âm và hòa. |
| 3 | Chọn đối thủ để so chi, giải thích tiền theo từng trò, giảm hiệu ứng che bài. | Tổng các cặp khớp số chi, tổng lộc các ghế khớp kết quả máy chủ. Khi xem lại hoặc kết nối lại, không cộng lần hai hay lộ bài úp. |

**Thử với người chơi.** Cho xem hai phiên bản theo thứ tự đảo giữa các người thử. Hỏi lần lượt “Bạn phải đè bộ nào?”, “Còn chờ ai?”, “Chi nào làm bạn thua?” và “Bạn vừa được hay mất bao nhiêu lộc?”. Đo thời gian trả lời đúng, số lần chạm và số lần nhầm người hoặc nhầm chất. Chỉ kết luận về khả năng đọc sau khi có kết quả này.

### Phạm vi và bằng chứng

- Tiến Lên giữ bộ về trên bàn 1,8 giây trước khi hiện kết quả trực tiếp. Có thể chạm để xem kết quả ngay. Nếu bàn đang khai hoặc bắt heo, bộ về nằm giữa bàn trong lúc người chơi quyết định. Khi bật tính khạp, kết quả lật các bộ ban đầu theo ghế. Mục **Chi tiết** tách bộ về, khạp và bài còn lại.
- Phỏm và Tá Lả tô màu riêng từng phỏm trên tay. **Xếp bài** gom bộ theo phương án ít điểm rác nhất có chứa các lá đã ăn. Xếp lại giữ nguyên lá đang chọn.
- Kiểm tra chạm bằng Chromium ở 390 × 844 và 844 × 390. Trước khi sửa, vùng trong suốt dưới lá nhấc lên nhận nhầm thao tác trên lá liền trước. Sau khi giới hạn vùng chạm theo mặt bài, cả 8 lượt thử ở mép vừa lộ và 104 lượt chạm trên mặt bài đều chọn đúng. Chưa kiểm tra trên iPhone thật.

- Dùng bản build Astro riêng và kịch bản rút từ [kiểm thử phòng online](tests/online.playwright.ts#L150-L336). Chạy Chrome headless với bốn phiên người chơi trên localhost, góc nhìn chủ bàn, lấy ảnh sau khi bố cục ổn định. Đo khung bằng `getBoundingClientRect()`, chữ bằng `getComputedStyle()`, đơn vị CSS px. Chỉ thử CSS và cách trình bày ở phiên trình duyệt tạm.
- Các lượt chạy hoàn tất gồm Tiến Lên 67 thao tác, Mậu Binh 9 và Cào 5. Lần đầu Tiến Lên ở màn dọc, Playwright bấm tâm lá 4♣ thì lá 5♥ chồng lên nhận điểm chạm. Đổi thao tác kiểm tra sang góc lộ (7, 11 px tính từ góc trên trái) thì hoàn tất. Cần kiểm tra vùng chạm bằng ngón tay trên máy thật. Đây là vấn đề ở tay người chơi, độc lập với phần che chất giữa bàn.
- Tệp cục bộ của lần đo nằm trong `build/research-ui/` và [không được Git lưu](.gitignore). Dùng `overlap2-812.png` và `trial/overlap2-812.png` để so cùng kiểu lượt ở hai ván. Dùng `compact/before.png` và `compact/after.png` để so cùng ván Mậu Binh. Các mốc thời gian lấy từ `cao-4.webm` và `binh-4.webm`. Trường hợp ba người đồng điểm nằm trong `compare/binh-4.json`. Chia bài ngẫu nhiên nên ván chạy lại có thể khác.
- Đã đo ba trò ở bàn bốn người. Các biến thể còn lại dựa trên mã và nguồn tham khảo. Chưa đo trên thiết bị cảm ứng thật, chưa kiểm tra hết số ghế hoặc thực hiện thử nghiệm với người chơi.
