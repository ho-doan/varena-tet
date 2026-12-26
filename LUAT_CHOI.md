# Luật chơi và các điểm cần rà soát của 11 trò bài

Xem [đối chiếu luật 11 trò](RA_SOAT_LUAT_CHOI.md) để tra nguồn, các lỗi đã sửa và những khác biệt giữa các phiên bản. Các ô chưa đánh dấu là những điểm còn cần chốt.

**Quy ước** · B là mức cược của bàn, mặc định 100 chip. N là số người trong ván. Các khoản thắng, thua ghi theo **lãi/lỗ ròng**, trừ khi nói rõ là tổng quỹ cược (pot). Ghế đầu là phần tử đầu tiên trong danh sách người chơi.

| Trò | Người | Bài mỗi người | Cách phân thắng thua | Điểm đáng xem trước |
|---|---:|---|---|---|
| [Tiến Lên miền Nam](#tienlen) | 2–4 | 13 lá | Theo hạng, nhất ăn tất hoặc đếm lá | [Cài đặt bàn](#cai-dat-tien-len), cóng ×3, đền ×5, khạp và heo |
| [Sâm Lốc](#sam) | 2–5 | 10 lá | Hết bài, báo Sâm thành công, bắt Sâm hoặc tới trắng | Đếm lá, cóng, thúi heo và đền khi để nhà sau về 1 lá |
| [Phỏm](#phom) | 2–4 | 10 lá cho người đầu, còn lại 9 | Ù hoặc ít điểm rác nhất | [Tính cá](#ca-phom) và [Ăn tăng dần](#an-tang-dan) |
| [Tá Lả](#tala) | 2–4 | Như Phỏm | Ù hoặc ít điểm rác nhất sau khi gửi | Ăn chốt, chuyển bài, tái lượt và gửi khi hạ |
| [Cát Tê](#cate) | 2–6 | 6 lá | Thắng trắng, thắng 4 vòng đầu hoặc thắng lá cuối | Chết tùng, chưng bài, mỗi nhà thua trả 1B |
| [Mậu Binh](#binh) | 2–4 | 13 lá | So từng cặp, cộng số chi | Hai bộ đặc biệt cùng mức thưởng |
| [Liêng](#lieng) | 2–5 | 3 lá | Một vòng tố, so bài theo từng pot | J–Q–K là Liêng, dễ nhầm với Ảnh |
| [Bài Cào](#cao) | 2–5 | 3 lá | Một người lấy cả pot | Bằng nút vẫn phân thắng bằng lá cao |
| [Xì Tố](#to) | 2–4 | 2 lá rồi chia tới 5 | Tối đa 4 vòng tố, so từng pot | Đã tái hiện mất chip khi cả hai người tranh pot phụ cùng bỏ |
| [Poker Texas Hold’em](#poker) | 2–9 | 2 lá riêng, 5 lá chung | Bộ 5 lá mạnh nhất, hòa chia pot | Cược lớn bằng B, cược nhỏ bằng nửa B |
| [Xì Dách](#xidach) | 2–5 | 2 đến 5 lá | Mỗi nhà con so riêng với nhà cái | Cùng quắc thì hòa, cả ba bộ đặc biệt đều ăn gấp đôi |

## Danh sách ưu tiên

| Mức | Việc cần làm | Căn cứ |
|---|---|---|
| 1 · Đã sửa | Xử lý pot phụ khi chỉ còn một người tranh | [Ván Xì Tố 800 chip](#pot-trong) phân phối đủ 800 chip |
| 2 · Đã sửa | Mô tả Ảnh trong Liêng và cách chia pot | [Mục Luật](src/game/components/constants.ts) đã bổ sung ví dụ và cách xét pot phụ |
| 2 · Kết quả | Hiển thị riêng tiền thu từng pot | Xem từng pot và người nhận trong Chi tiết |

## Quy tắc chung

- Dùng một bộ 52 lá, không Joker, xáo mới khi tạo ván. Khi cần so chất, Tiến Lên và Xì Tố dùng **♠ < ♣ < ♦ < ♥**. Liêng và Cào dùng **♠ < ♣ < ♥ < ♦**. Mậu Binh không xét chất để phá hòa.
- Bàn tại máy chơi với 1–8 bot tùy giới hạn từng trò hoặc 2 người cùng máy. Phòng online có thể thêm bot đến giới hạn từng trò. Cả hai giao diện cho chọn B bằng 50, 100, 250 hoặc 500. Máy chủ chấp nhận khoảng 50–5.000.
- Mọi người và bot đều vào bàn với 0 lộc. Kết thúc mỗi ván, bàn cộng lãi hoặc trừ lỗ vào tổng của từng người. Điểm có thể âm. Rời phòng rồi vào lại thì bắt đầu từ 0. Đổi ghế hoặc kết nối lại trong cùng phiên vẫn giữ điểm.
- Trong Liêng, Xì Tố và Poker, mỗi người có 2.000 chip để cược trong từng ván, hoặc 2B nếu mức này cao hơn. Người đang âm điểm vẫn được tố và tất tay. Ván hòa không tăng số trận thắng hay thua.
- Chủ phòng online bắt đầu ván, đổi trò, thêm hoặc bỏ bot khi bàn đang chờ. Nếu chủ phòng rời, người thật đầu tiên còn lại tiếp quản.
- Khi đang chơi online, bài trên tay đối thủ được che, trừ lá ngửa Xì Tố và lá Cào đã lật. Hết ván, máy chủ gửi toàn bộ bài trừ Poker. Poker chỉ lật bài của những người còn tranh pot khi phải so bài.

Nguồn chung gồm [bộ bài](src/game/cards.ts), [giới hạn bàn](src/game/engines/meta.ts), [trạng thái gửi cho người chơi](src/game/engines.ts), [ván cục bộ](src/game/app.ts), [hồ sơ](src/state/arenaStore.ts) và [phòng online](server.ts).

### Ghế và chia bài online

Từ Sảnh Xuân, chạm sơ đồ bàn hoặc tên người đang ở bàn để vào xem. Bấm **Tạo bàn** để ngồi ngay ghế 1 của bàn mới. Chủ bàn mở ⚙ **Cài đặt bàn** để đổi trò, mức lộc và luật. Một lộc tương ứng một chip. Chạm avatar của mình để mở **Chat nhanh** và chọn một câu hoặc tự viết. Tin nhắn hiện trên avatar người gửi trong 5 giây. Bấm **Lịch sử chat** cạnh **Kết quả** để đọc lại.

- Chủ bàn luôn sẵn sàng khi ngồi và chỉ cần bấm **Bắt đầu**. Người vào sau **đứng xem** và có thể chạm ghế trống để ngồi. Có thể vào xem khi đang chơi hoặc đã kín ghế. Khi đã ngồi, chủ bàn chạm ghế trống khác để gọi bot vào đúng vị trí trước ván. Bấm **×** cạnh avatar để bỏ bot. Khi khách **Đứng lên** hoặc đổi ghế, cả hai lựa chọn sẵn sàng đều bị xóa.
- **Sẵn sàng** có hiệu lực cho một lần chia. **Tự động sẵn sàng** áp dụng từ ván tới và giữ qua các ván sau. Bỏ dấu chọn tự động vẫn giữ lần sẵn sàng hiện tại. **Hủy sẵn sàng** tắt cả hai. Bot luôn sẵn sàng.
- Khi có ít nhất hai ghế online sẵn sàng, chủ bàn bấm **Bắt đầu**. Chủ bàn có thể đứng xem. Chỉ các ghế đủ điều kiện nhận bài, theo thứ tự ghế. Ghế chưa sẵn sàng vẫn được giữ chỗ, chỉ thấy bài công khai và không chịu tiền cược. Người ngồi giữa ván có thể sẵn sàng cho ván kế.
- Khi chưa chia hoặc đã hết ván, chủ bàn có thể đuổi bất kỳ thành viên nào khác. Người bị đuổi về sảnh và được vào lại ngay, bắt đầu ở trạng thái đứng xem.
- Người xem rời phòng không ảnh hưởng đến ván. Nếu người đang có bài chủ động rời, ván bị hủy và phòng giữ số dư đã chốt trước đó. Mất mạng tạm thời vẫn giữ bài và đồng hồ. Cùng tab sẽ tự kết nối lại. Máy chủ dọn ghế mất kết nối từ 90 giây khi bàn chờ hoặc hết ván và dọn cả phòng nếu tất cả người thật đều mất kết nối từ 90 giây.

### Xem kết quả và chuyển ván

Lần trình diễn đầu tự đóng **8 giây** sau khi chốt ván, tính cả lúc hiện bài và chia lộc. Bàn online có thể chia sớm khi đủ ghế sẵn sàng và mọi người vừa chơi đã xem xong. Bot, người đứng xem và người mất kết nối không giữ bàn. Hết giờ chỉ đưa bạn về bàn chờ.

Bấm **So bài**, **Chi tiết** hoặc **Diễn lại** để xem lâu hơn. Từ bàn chờ, bấm **Kết quả** để mở lại ván vừa xong. Khi xem lại, bạn có thể tự đóng hoặc chờ bàn chuyển ván. Chủ bàn vẫn chia được ván tiếp theo. Xem lại không tính tiền lần nữa.

### Đồng hồ và chọn trước

Mậu Binh có **45 giây** để xếp bài. Các trò khác có **15 giây** mỗi lượt. Thao tác liên tiếp trong cùng lượt không đặt lại đồng hồ. Chơi hai người cùng máy vẫn tính giờ khi đang che bài. Khi chơi online, hết giờ hoặc mất kết nối sẽ hiện **AFK**. Kết nối lại, gửi tin nhắn, chọn ghế, xác nhận sẵn sàng, chọn trước hoặc đi bài hợp lệ sẽ hiện **Online**.

Riêng Tiến Lên, mỗi lượt tự khai hoặc bắt heo có **5 giây**. Hết giờ ở các lượt tùy chọn này sẽ tự bỏ qua và không đánh dấu AFK.

Tiến Lên, Sâm Lốc và Cát Tê cho chọn bài trước khi tới lượt. Người khác không thấy lựa chọn này. Có thể đổi hoặc **Hủy chọn** khi đang chờ. Đến lượt, game tự đánh nếu còn hợp lệ. Nếu không, lựa chọn bị xóa và người chơi có đủ 15 giây để đi bài. Phỏm và Tá Lả không cho chọn trước.

Riêng Tiến Lên, khi một người vừa đánh hết bài, bàn giữ bộ vừa đánh **1,2 giây** trước khi tự đánh bộ mà người kế tiếp đã chọn. Ví dụ, bạn vẫn thấy đôi K của người vừa về nhất trước khi đôi A đã chọn của bạn được đánh ra.

| Trò | Khi hết giờ |
| --- | --- |
| Tiến Lên, Sâm Lốc | Bỏ lượt nếu có thể. Khi phải mở lượt, đánh ngẫu nhiên một lá hợp lệ, ưu tiên lá bắt buộc. Bỏ qua khai hoặc bắt heo và báo Sâm. |
| Phỏm, Tá Lả | Bốc từ nọc nếu còn phải bốc, rồi đánh ngẫu nhiên một lá hợp lệ. Đã bốc hoặc ăn thì chỉ đánh. Giữ các lá ăn và phỏm bắt buộc. Nếu đang gửi bài thì kết thúc gửi. |
| Cát Tê | Úp một lá ngẫu nhiên khi có thể, đánh ngửa một lá nếu phải mở vòng. |
| Liêng, Xì Tố, Poker | Bỏ bài. |
| Xì Dách | Rút đến khi được phép dằn rồi dằn. |
| Mậu Binh | Báo binh theo cách xếp hiện tại, tự xếp lại nếu lủng. |
| Bài Cào | Lật hết bài còn úp. |

Khi xếp Mậu Binh hoặc lật Bài Cào đồng thời, mọi người dùng chung hạn lượt. Khi chuyền máy, mỗi người có 45 giây riêng với Mậu Binh và 15 giây riêng với Bài Cào. Xem [mã xử lý lượt](src/game/turns.ts).

<a id="tienlen"></a>
## 1. Tiến Lên miền Nam

### Mở ván, đánh và chặt bài

- Ván đầu, người giữ lá thấp nhất trong số bài đã chia mở ván. Nếu có 3♠, nước đầu phải chứa 3♠ trừ khi bật **Tới 3 bích**.
- **Ván sau người thắng ván trước đi đầu**, không bắt buộc đánh 3♠. Nếu họ rời bàn thì tìm người còn chơi kế tiếp theo chiều kim đồng hồ từ vị trí cũ. Từ ghế dưới màn hình, xét ghế bên trái trước.
- Hạng từ nhỏ đến lớn là 3, 4, …, 10, J, Q, K, A, 2. Cùng hạng so chất ♠ < ♣ < ♦ < ♥. Có thể đánh lá lẻ, đôi, sám, tứ quý, sảnh từ 3 lá, 3 hoặc 4 đôi thông. Sảnh và đôi thông phải liên tiếp, không chứa 2.
- Thông thường phải chặn cùng loại, cùng số lá và lá cao nhất mạnh hơn. Người mở vòng không được bỏ. Khi các đối thủ đều bỏ, người vừa đánh mở vòng tiếp. Nếu họ đã hết bài, chuyển quyền mở cho ghế kế tiếp còn chơi.
- **4 đôi thông được chặt ngoài lượt**, kể cả đã bỏ trong vòng đó, miễn bộ trên bàn vẫn còn và chặt được. Không thể tự chặt bài của mình. Ví dụ A đánh 2♥, đang đến lượt B, C có thể chặt ngay bằng 4 đôi thông.
- **Canh 4 đôi** áp dụng cho vòng hiện tại. Ai còn chơi cũng có thể bật hoặc tắt trước khi người cuối bỏ lượt, kể cả đã bỏ lượt hoặc không có 4 đôi thông. Nếu có đối thủ đang canh và bộ cuối là một heo, đôi heo, 3 đôi thông, tứ quý hoặc 4 đôi thông, bàn giữ bộ đó thêm tối đa **5 giây**. Thông báo chung không nêu tên hay số người canh.
- Trong 5 giây chung, người canh có bộ hợp lệ được bấm **Chặt ngay**. Ai cũng có thể canh giả rồi bấm **Không chặt**. Nếu còn chơi, hết giờ hoặc mọi người từ chối thì người giữ cái mở vòng mới. Nếu có người chặt, máy xử lý bộ hợp lệ đầu tiên và tính điểm như bình thường. Canh tự tắt sau quyết định hoặc khi sang vòng mới.
- **Canh nước cuối ván** cũng có 5 giây, kể cả khi chỉ còn hai người hoặc bàn dừng ở hạng nhất. Người đã hết bài giữ nguyên hạng. Sau khi chặt, tính tiền chặt và số bài còn lại rồi mới xét thúi, khai hoặc bắt heo. Nếu tất cả từ chối hoặc hết giờ, tính theo bài đang giữ. Người đã bị xử cóng không còn quyền chặt.

| Bộ đánh ra | Có thể chặt | Người bị chặt trả ngay |
|---|---|---:|
| 3 đôi thông | Một heo hoặc 3 đôi thông thấp hơn | 1B |
| Tứ quý | Một heo, đôi heo, 3 đôi thông hoặc tứ quý thấp hơn | 2B |
| 4 đôi thông | Một heo, đôi heo, 3 đôi thông hoặc tứ quý | 3B |
| Đôi heo lớn | Đôi heo nhỏ hơn | 2B khi bật chặt đôi heo chồng, mặc định 0 |

Bốn đôi thông đè bốn đôi thông nhỏ hơn không thu tiền. Mỗi lần chặt tính riêng. Ví dụ A đánh đôi heo đen, B chồng đôi heo đỏ, C chặt B bằng tứ quý. Khi bật chồng đôi heo, A trả B 2B và B trả C 2B. Giá heo thúi không làm thay đổi hai khoản này.

<a id="cai-dat-tien-len"></a>
### Cài đặt Tiến Lên

Trong **Cài đặt bàn**, chọn **Tiến Lên**, chỉnh các tùy chọn rồi bấm **Lưu luật**. Bật **Đếm lá** sẽ bật luôn **Nhất ăn tất**. Tắt **Đếm lá** vẫn giữ **Nhất ăn tất**. Tắt **Nhất ăn tất** sẽ tắt cả hai và quay về tính theo hạng. Bàn tại máy lưu mặc định trong trình duyệt. Phòng online lấy cài đặt của người tạo. Trước khi chia bài, chủ bàn có thể sửa và khách đã ngồi có thể xem. Mỗi ván giữ nguyên luật từ khi chia.

| Cách tính tiền | Kết thúc đánh bài | Tiền cơ bản |
|---|---|---|
| Theo thứ hạng (mặc định) | Còn tối đa một người chưa có hạng | Theo bảng bên dưới |
| Nhất ăn tất | Ngay khi có người về nhất | Mỗi người thua trả đều 1B cho người nhất |
| Nhất ăn tất + Đếm lá | Ngay khi có người về nhất | Mỗi người trả riêng theo số lá còn trên tay, 1 lá = 1B. Khi chơi, người trong bàn và người đứng xem đều không thấy số lá còn lại của đối thủ. |

| Người | Nhất | Nhì | Ba | Tư |
|---:|---:|---:|---:|---:|
| 2 | +1B | −1B | — | — |
| 3 | +2B | 0 | −2B | — |
| 4 | +2B | +1B | −1B | −2B |

| Tùy chọn | Mặc định | Khi áp dụng |
|---|---|---|
| Cho phép tới trắng | Bật | Tắt thì mọi tay bài, kể cả 6 đôi, đều phải đánh tiếp. |
| Tới 3 bích | Tắt | Được giữ 3♠ khi mở ván. Chỉ người **về nhất bằng lá 3♠ đánh lẻ** được thêm 1B từ mỗi đối thủ. Đôi hay bộ chứa 3♠ không được thưởng. |
| Chặt đôi heo chồng | Tắt | Đôi heo lớn đè đôi heo nhỏ được 2B cố định như tứ quý. |
| Cấm về heo | Tắt | Phải đánh heo trước bộ cuối. Ví dụ còn đôi 9 và một heo thì không được đánh hết đôi 9 để lại heo. Luật áp dụng cả khi chọn trước, gợi ý, bot chơi hoặc hết giờ. |
| Tính khạp | Tắt | Đếm lúc chia, so số khạp rồi so khạp lớn nhất. Lật từng bộ theo ghế khi kết thúc. |
| Thúi heo (tự khai) | Tắt | Lật toàn bộ bài còn lại và trả tiền heo cho người có quyền bắt. |
| Bắt thúi heo | Tắt | Người về áp chót có 5 giây đoán heo của người bét. Bắt đúng thu giá heo đã đoán, sai đền đúng giá đó. |
| Giá heo thúi | Theo màu | Theo màu thì đen 1B, đỏ 2B. Theo chất thì 2♠ 1B, 2♣ 2B, 2♦ 3B, 2♥ 4B. Cộng theo từng lá. |

### Cóng và đền

Xét ngay khi người thứ nhất đánh hết bài. Ai còn nguyên 13 lá là **cóng**, kể cả đã bỏ lượt. Người cóng dừng chơi tại thời điểm đó.

- **Cóng thông thường** trả 3B cho người nhất, thay tiền thua cơ bản, kể cả ở chế độ tính lá. Nhà cóng không chịu thêm phạt thúi. Nếu chơi theo hạng, các ghế còn lại tiếp tục phân hạng khi cần.
- **Đền ×5** áp dụng ở bàn 4 người khi người về nhất vừa chặn bộ của người khác và hai nhà còn nguyên 13 lá. Mặc định người bị chặn đền. Nếu có người ở giữa chặn được bộ đó nhưng bỏ lượt, người bỏ lượt đền thay. Nếu cả hai đều có thể chặn nhưng bỏ lượt, người bỏ sau cùng đền. Chỉ một người trả tổng 5B cho người nhất, hai người khác được miễn. Không tính thêm tiền thua theo hạng, theo lá hay thúi.
- Chỉ xét lượt bỏ trước đúng bộ bị chặn ở nước về nhất. Khi một bộ mới được đánh ra hoặc vòng cũ kết thúc, xóa thông tin bỏ lượt trước đó. Người nhất tự mở vòng bằng nước cuối thì không có ai phải đền.
- Tiền chặt đã phát sinh, khạp và thưởng tới 3♠ là các khoản độc lập.

| Tình huống, B = 100 | Kết quả riêng phần cóng và đền |
|---|---|
| A đánh, B chặn và hết bài, C và D chưa đánh lá nào | A trả B 500, C và D không trả |
| A đánh, B có thể chặn nhưng bỏ, C chặn và hết bài, B và D cóng | **B trả C 500, A và D không trả** |
| A đánh, B không có bộ chặn hợp lệ, C chặn và hết bài, B và D cóng | A trả C 500, B và D không trả |
| A đánh, B chặn và hết bài, C đã đánh trước đó, chỉ D còn 13 lá | D trả B 300, A không đền, các nhà khác tính theo chế độ bàn |

### Tới trắng, khạp và tiền phạt còn lại

**Tới trắng** được xét lúc chia nếu đã bật. Các bộ đủ điều kiện gồm tứ quý 2, sảnh rồng đủ 13 hạng, ít nhất 5 đôi thông không có 2 hoặc ít nhất 6 đôi (tứ quý tính 2 đôi). Nếu nhiều người đạt, xét từ người mở ván rồi theo chiều kim đồng hồ. Mỗi đối thủ trả 4B, không xét cóng hay thúi. Vẫn tính khạp nếu bật.

**Khạp** đếm trên 13 lá ban đầu. Ba lá cùng hạng tính 1 khạp, tứ quý tính 2. Ví dụ ba lá 3 và tứ quý 7 là 3 khạp. Người có nhiều khạp nhất thu chênh lệch của từng nhà. Nếu đồng dẫn đầu, so khạp lớn nhất của từng người theo thứ tự Tiến Lên (2 cao nhất). Mỗi người thua khi so khạp lớn nhất trả 1B. Ví dụ 777 trả KKK 1B khi mỗi người có một khạp. Khi kết thúc, bàn lật cả những khạp đã đánh ra.

| Người | Số khạp | Thanh toán riêng tiền khạp, B = 100 |
|---|---:|---|
| A | 3 | Nhận 600 |
| B | 2 | Trả A 100 |
| C | 1 | Trả A 200 |
| D | 0 | Trả A 300 |

**Thúi heo** được giải quyết trước khi công khai bài. **Tự khai** và **Bắt thúi heo** loại trừ nhau. Bật cách này sẽ tắt cách kia. Tắt cả hai tùy chọn thì game tự trả tiền heo cho người áp chót trong số các nhà không cóng ở bàn theo hạng, hoặc người nhất ở bàn nhất ăn tất và tính lá. Nhà cóng được miễn.

1. Khi bật tự khai, từng người còn bài có thể **Lật bài khai heo**. Bàn theo hạng trả tiền tất cả heo cho người áp chót trong số những người không bị cóng. Bàn nhất ăn tất và tính lá dừng ở hạng nhất nên trả cho người nhất. Bỏ qua thì không trả tiền heo.
2. Khi bật bắt, người bét giữ bài úp. Người về áp chót (hạng 3 ở bàn 4 người đủ hạng) được bắt một lần. Nếu ván dừng ngay khi có người nhất, người nhất chọn một nhà còn bài và không cóng. Bỏ qua hoặc hết 5 giây thì ván kết thúc.
3. Chạm màu để chọn số lượng hoặc chọn từng chất rồi nhấn **Bắt heo**. Có đủ tất cả heo đã đoán thì ăn đúng giá đã chọn, thiếu bất kỳ con nào thì đền toàn bộ giá đã đoán. Ví dụ theo màu, đoán 1 heo đỏ khi người bét còn 2 heo đỏ thì ăn 2B. Đoán 2 heo đỏ thì ăn 4B nếu đúng, đền 4B nếu chỉ có 1. Heo chưa khai và không bị bắt không bị phạt.

**Thúi hàng** trả cho người nhất. Mỗi tứ quý khác 2 trả 2B. Chỉ tính chuỗi đôi thông dài nhất, 3 đôi trả 1B, từ 4 đôi trả 3B.

Đối chiếu [mã xử lý ván](src/game/engines/tienlen.ts), [mức phạt và khạp](src/game/engines/tienlenRules.ts) và [cài đặt](src/components/TienLenSettings.tsx).

<a id="phom"></a>
## 2. Phỏm

Trong Phỏm và Tá Lả, mỗi bộ hợp lệ được tô cùng màu trên tay. **Xếp bài** gom các bộ rồi xếp rác theo chất. **Xếp theo số** trả về thứ tự ban đầu. Bàn chọn các bộ không trùng lá, giữ các lá đã ăn trong phỏm và ưu tiên ít điểm rác nhất. Có thể xếp khi đang đợi lượt.

- Ghế đầu nhận 10 lá và đánh trước. Các ghế khác nhận 9 lá. Những lượt sau bốc một lá từ nọc hoặc ăn lá vừa đánh, sau đó bỏ một lá.
- Phỏm gồm 3–4 lá cùng hạng hoặc từ 3 lá đồng chất liên tiếp. A được đứng thấp hoặc cao. A–2–3 và Q–K–A hợp lệ, K–A–2 không hợp lệ.
- Chỉ được ăn nếu ghép thành phỏm. Mọi lá đã ăn phải cùng được bảo vệ bằng các phỏm không dùng trùng lá. Mỗi phỏm chỉ chứa tối đa một lá ăn. Có thể đổi cách ghép nếu vẫn giữ được các lá ăn trong những phỏm riêng. Không được đánh lại lá đã ăn hoặc làm mất khả năng ghép đó.
- Mặc định mỗi lần ăn, người đánh trả ngay 1B. Ăn lá thứ ba thì **ù đền ngay**, kể cả khi còn rác. Người đánh lá thứ ba trả thêm 3B × (N − 1) cho người ù. Các khoản ăn trước đó vẫn giữ. Ví dụ bàn 4 người, người bị ăn cả 3 lần mất tổng cộng 3B + 9B = 12B.
- Sau khi đánh, nếu bài còn lại không có rác thì **ù thường**. Mỗi đối thủ trả 3B. Nếu chưa ù, ván kết thúc khi mọi người đã hạ hoặc hết nọc.
- Trong 3 vòng đầu, khi một lá bị ăn, xét từ người ăn theo chiều đánh. Ghế đầu tiên dư lá chuyển lá rác gần nhất để bù. Nếu không có ai dư, chỗ đó còn trống. Khi đã có 3 lá rác trên bàn, người chơi đánh cây thứ 4 và công khai các phỏm. Phỏm không tái lượt khi bị ăn chốt. Rác còn trên tay vẫn úp cho tới lúc so điểm.
- Game tự chọn cách hạ ít điểm rác nhất và giữ đủ các lá đã ăn. Nếu cùng điểm thì chọn cách có nhiều phỏm hơn. A tính 1, J/Q/K tính 11/12/13, các lá khác theo số. Người có phỏm xếp trước người móm, ít điểm rác hơn thì thắng. Nếu bằng điểm hoặc cùng móm thì ai hạ trước thắng. Tá Lả giữ thứ tự hạ lần đầu khi tái.

| Người | Nhất | Nhì | Ba | Tư |
|---:|---:|---:|---:|---:|
| 2 | +1B | −1B | — | — |
| 3 | +2B | −1B | −1B | — |
| 4 | +3B | 0 | −1B | −2B |

Bảng trên áp dụng khi so điểm, cộng riêng tiền ăn. Móm không bị phạt thêm ngoài thứ hạng.

<a id="an-tang-dan"></a>
### Tùy chọn Ăn tăng dần

Trong **Cài đặt bàn** của **Phỏm / Tá Lả**, bật **Ăn tăng dần**. Khi chơi online, chỉ chủ phòng được đổi luật trước ván. Mặc định tùy chọn này tắt và độc lập với **Tính cá**.

Khi bật, đếm riêng số cây mỗi người đã ăn trong ván. Nếu B ăn ba cây của A ở bàn cược 100 chip, các khoản A trả B như sau.

| Lần B ăn | Tiền ăn | Tiền đền | Tổng A đã trả B |
|---|---:|---:|---:|
| 1 | 100 | 0 | 100 |
| 2 | 200 | 0 | 300 |
| 3 | 300 | 400 | 1.000 |

Ngay cây thứ ba, B ù đền. A trả thêm đúng 4 cược một lần. **C và D chỉ được miễn tiền ù.** Mỗi người vẫn nhận tiền các lá đã ăn và trả tiền các lá bị ăn. Tiền cá vẫn tính riêng.

Ví dụ trước khi B ù đền, D đã ăn hai cây của C. Nếu không có khoản nào khác, A mất 1.000 chip, B nhận 1.000 chip, C mất 300 chip và D nhận 300 chip. Quy tắc này áp dụng cho cả Phỏm và Tá Lả.

<a id="ca-phom"></a>
### Tùy chọn tính cá

Mặc định tắt. Bật **Tính cá** tại bàn chơi với bot hoặc trong **Cài đặt bàn** nếu bạn là chủ phòng. Trước khi chia mỗi ván, game bốc một lá công khai từ bộ bài 52 lá riêng. Bộ bài chơi vẫn có đủ 52 lá. Nếu bốc 5♥ thì mọi lá 5 đều là cá, bất kể chất.

**Chỉ khi đánh cá và bị ăn**, người đánh trả cho người ăn đúng **3 × B**. Mức này thay cho tiền ăn của lá đó, kể cả khi bật **Ăn tăng dần**. Nếu người sau bốc nọc, hai bên không mất hay nhận tiền ăn. Bot thường giữ cá, nhưng có thể đánh bớt để giảm điểm rác cao, chẳng hạn khi cầm hai K rác là cá.

Trước kết quả, bàn lật lá cá mẫu và các lá cá của từng người trong 2,8 giây. Có thể chạm để xem kết quả ngay. Đếm cả cá trong phỏm đã hạ và cá rác. Lá đã ăn tính một lần. Lá đã đánh ra không tính. Tiền cá cộng riêng với điểm rác, tiền ăn, ù và ù đền, không đổi thứ hạng Phỏm.

Người giữ nhiều cá nhất phải có ít nhất 2 cá mới được nhận. Mỗi người còn lại trả **(số cá của người thắng − 1) × B** cho từng người đồng thắng. Người đồng thắng không trả cho nhau.

| Số cá A / B / C / D | Kết quả tiền cá với B = 100 |
|---|---|
| 1 / 1 / 1 / 1 | Không ai trả tiền |
| 2 / 1 / 1 / 0 | B, C, D mỗi người trả A 100 |
| 3 / 1 / 0 / 0 | B, C, D mỗi người trả A 200 |
| 4 / 0 / 0 / 0 | B, C, D mỗi người trả A 300 |
| 2 / 2 / 0 / 0 | C và D mỗi người trả A 100 và B 100. A và B mỗi người nhận 200 |

Nếu chỉ có hai người và cả hai cùng giữ 2 cá thì không chuyển chip.

**Cần chốt** · [Mã Phỏm](src/game/engines/phom.ts) và [thao tác trên bàn](src/components/table/ActionBar.tsx)

- [ ] Có thêm tiền phạt móm hoặc đền khi đánh chốt cho người khác ù?
- [ ] Có xét ù đủ 10 lá ngay khi chia hoặc bốc? Hiện chỉ xét 0 rác sau khi đánh và trường hợp đặc biệt ăn lá thứ ba.
- [x] Ưu tiên người hạ trước khi bằng điểm hoặc cùng móm.

<a id="tala"></a>
## 3. Tá Lả

Tá Lả dùng cách chia, ghép phỏm, tính điểm và tùy chọn **Ăn tăng dần** của [Phỏm](#phom). Tá Lả không chơi cá. Chọn **Tá Lả** trong **Cài đặt bàn** để chơi có tái lượt và gửi bài.

### Ăn chốt và tái lượt

1. Khi A đánh cây thứ tư, hệ thống tự hạ các phỏm của A. Sau khi A gửi xong, B có thể ăn cây chốt nếu ghép được phỏm và ván chưa kết thúc.
2. Nếu B ăn chốt, tìm từ người ngay sau B theo chiều kim đồng hồ. Người đầu tiên có đủ 4 lá đã đánh trên bàn chuyển lá gần nhất sang chỗ trống của A. Người chuyển được tái lượt. Nếu chưa có ai khác đủ 4 lá, A được tái lượt.
3. B đánh xong mới chuyển lượt. Đi theo chiều kim đồng hồ, bỏ qua các ghế đã đủ lượt. Người tái có thể bốc hoặc ăn, đánh và gửi tiếp. Phỏm đã hạ được giữ nguyên. Nếu ghép hết bài rác khi bốc hoặc ăn ở lượt tái thì ù.

Ví dụ theo thứ tự A → B → C → D, B ăn chốt của A. Nếu C và D đã có 4 cây thì C chuyển 1 cây sang A và sau B sẽ đến C tái. Nếu C mới có 3 cây và D có 4 cây thì D chuyển. C đánh trước khi đến lượt tái của D.

### Gửi bài khi hạ

- Chỉ phỏm đã hạ mới công khai. Chọn **Gửi** để thêm một lá rác vào phỏm người khác sao cho bộ mới vẫn hợp lệ. Có thể gửi liên tiếp, hoặc chọn **Xong** để giữ rác còn lại. Nếu không có lá gửi được, lượt tự kết thúc.
- Ví dụ A đã hạ 4♥–5♥–6♥, B có thể gửi 7♥ rồi gửi tiếp 8♥. Hai lá này không còn tính điểm rác của B. Gửi hết bài rác thì ù.

## Cách so bài dùng chung cho Mậu Binh và Xì Tố

| Mạnh đến yếu | Điều kiện 5 lá | Khi cùng loại |
|---|---|---|
| Thùng phá sảnh | Liên tiếp, cùng chất | Đỉnh sảnh |
| Tứ quý | 4 lá cùng hạng | Hạng tứ quý rồi lá lẻ |
| Cù lũ | Một sám và một đôi | Sám rồi đôi |
| Thùng | 5 lá cùng chất | Từng lá từ cao xuống |
| Sảnh | 5 hạng liên tiếp | Đỉnh sảnh |
| Sám cô | 3 lá cùng hạng | Sám rồi các lá lẻ |
| Thú | Hai đôi | Đôi lớn, đôi nhỏ, lá lẻ |
| Đôi | Một đôi | Đôi rồi các lá lẻ |
| Mậu thầu | Không có bộ trên | Từng lá từ cao xuống |

A thường cao nhất. A–2–3–4–5 là sảnh đỉnh 5, 10–J–Q–K–A là sảnh đỉnh A. Thùng phá sảnh đỉnh A có tên riêng nhưng cùng nhóm thưởng. [Mã so bài](src/game/engines/shared.ts)

<a id="binh"></a>
## 4. Mậu Binh (Xập Xám)

Trong **45 giây**, xếp 13 lá sao cho **chi 1 ≥ chi 2 ≥ chi 3**. Trên bàn, đọc từ trên xuống hoặc từ trái sang phải theo thứ tự **chi 3 (3 lá), chi 2 (5 lá), chi 1 (5 lá)**. Chi 3 chỉ xét mậu thầu, đôi hoặc sám (xám). Chạm hai lá để đổi chỗ hoặc dùng **Tự xếp**. Báo binh xong thì khóa bài, chờ tất cả cùng báo.

**Tự xếp** xét các cách chia đủ 13 lá, bỏ cách xếp lủng và gộp các phương án chỉ khác chất hoặc lá phụ. Máy ưu tiên cách xếp thành 3 thùng hoặc 3 sảnh, sau đó xét loại bộ mạnh nhất cho chi 1, rồi chi 2, rồi chi 3. Nếu loại bộ của cả ba chi đều giống nhau, máy so hạng chính theo cùng thứ tự. Khi chi 3 là mậu thầu, máy dành các lá lẻ lớn nhất có thể cho chi này, chẳng hạn A–K–Q.

Nút **Tự xếp** hiển thị vị trí trong danh sách tối đa 8 phương án. Xem hết rồi bấm tiếp sẽ quay lại phương án đầu. Con số này chỉ mình bạn thấy.

**So từng cặp** theo thứ tự sau.

1. Xét bộ đặc biệt trước cả binh lủng. Lấy điều kiện đầu tiên thỏa trong bảng. Một bên có bộ đặc biệt thì ăn đúng số chi tương ứng. Nếu cả hai cùng có thì lấy chênh lệch thưởng, bằng thưởng thì hòa.
2. Nếu không có bộ đặc biệt, **binh lủng thua như sập cả 3 chi** trước từng đối thủ hợp lệ. Tính đủ ba chi theo bộ của đối thủ, kể cả thưởng, rồi cộng 3 chi sập một lần. Ví dụ đối thủ có cù lũ ở chi 2 và hai chi thường thì người lủng mất 1 + 4 + 1 + 3 = **9 chi**. Cả hai cùng lủng thì hòa 0 chi.
3. Hai bài hợp lệ so từng chi tương ứng, hòa không tính. Thắng cả 3 chi trước cùng một người được cộng thêm 3 chi. Tổng số chi qua mọi đối thủ nhân B ra số chip.

| Bộ đặc biệt theo thứ tự xét | Điều kiện | Chi |
|---|---|---:|
| Sảnh rồng cuốn | Đủ 13 hạng, cùng chất | 24 |
| Sảnh rồng | Đủ 13 hạng | 12 |
| Đồng màu | 13 lá cùng đỏ hoặc cùng đen | 6 |
| 5 đôi 1 sám | Một sám và 5 đôi khác hạng | 6 |
| 6 đôi (Lục phé bôn) | 6 đôi và một lá lẻ, tứ quý tính 2 đôi | 4 |
| 3 thùng | Từng chi gồm các lá cùng chất | 3 |
| 3 sảnh | Từng chi gồm các hạng liên tiếp, chi 3 có thể là A–2–3 hoặc Q–K–A | 3 |

**3 thùng** và **3 sảnh** xét theo cách xếp khi báo binh. Mỗi chi phải đủ 3, 5 và 5 lá theo thứ tự hiển thị. Thùng phá sảnh tính được cho cả hai bộ. Chi 3 chỉ tính thùng hoặc sảnh khi xét hai bộ đặc biệt này.

| Chi thắng | Thường | Sám | Cù lũ | Tứ quý | Thùng phá sảnh |
|---|---:|---:|---:|---:|---:|
| Chi 3 (3 lá) | 1 | 6 | — | — | — |
| Chi 2 (5 lá) | 1 | 1 | 4 | 16 | 20 |
| Chi 1 (5 lá) | 1 | 1 | 1 | 8 | 10 |

Mức thưởng thay cho 1 chi thường và chỉ tính cho bên thắng chi đó. Ví dụ, ở chi 1, thùng phá sảnh thắng tứ quý được 10 chi. Nếu thắng cả ba chi bằng sám ở chi 3, cù lũ ở chi 2 và tứ quý ở chi 1 thì được **6 + 4 + 8 + 3 = 21 chi**. Ở mức 100 lộc mỗi chi, bên thắng nhận 2.100 lộc từ đối thủ đó.

**Cần chốt** · [Mã Mậu Binh](src/game/engines/binh.ts)

- [ ] Có thêm thưởng sập cả làng? Hiện tiền sập tính riêng từng cặp.
- [ ] Giữ cách lấy chênh lệch khi gặp hai bộ đặc biệt hay phân bậc riêng? Đồng màu gặp 5 đôi 1 sám hiện hòa.
- [ ] Có cần thêm bước xác nhận khi người chơi chủ động báo một bài lủng?

## Cách tố và chia pot dùng chung cho Liêng và Xì Tố

- Mỗi người góp sàn 1B. Đúng lượt có thể úp bỏ, xem khi không thiếu tiền, theo phần còn thiếu, tố thêm hoặc tất tay. Úp bỏ mất quyền tranh pot và không lấy lại phần đã góp.
- Tố thêm từ 1B đến 8B theo bước B, tính trên mức cao nhất hiện tại. Trừ phần cần theo trước khi xác định số chip có thể tố thêm. Ví dụ còn 400, phải theo 300 thì chỉ được tố thêm 100 ở bàn 100. Có thể chọn Tất tay riêng. Nếu theo không đủ, người chơi góp hết và chuyển sang tất tay.
- Người úp bỏ hoặc thắng khi mọi đối thủ đã bỏ giữ kín cả ba lá.
- Bất cứ lần tăng nào làm mức cược vượt mức cũ, kể cả tất tay tăng ít hơn B, đều cho những người chưa bỏ và chưa tất tay hành động lại. Vòng kết thúc khi họ đều đã hành động và theo đủ. Nếu chỉ còn một người chưa bỏ thì kết thúc ván.
- Khi chia tiền, tách pot theo từng mốc đóng góp. Mỗi phần chỉ dành cho người chưa bỏ và đã góp tới mốc đó. Nếu nhiều người đồng hạng, chia đều phần nguyên và giao số dư cho ghế thắng đầu tiên. Lãi/lỗ bằng tiền nhận trừ tổng đã góp.
- Ví dụ A góp 100, B và C mỗi người góp 300. A có bài mạnh nhất, B mạnh hơn C. A lấy pot chính 300, B lấy pot phụ 400. Lãi/lỗ lần lượt là **+200, +100, −300**.

Đối chiếu [cách chia pot](src/game/engines/shared.ts), [giới hạn thanh tố](src/game/table/selectors.ts) và [nút thao tác](src/components/table/ActionBar.tsx).

<a id="lieng"></a>
## 5. Liêng

Mỗi người nhận 3 lá. Ghế đầu mở một vòng tố duy nhất, có thể tố lại nhiều lần. Tiền đã góp sàn được tính vào tổng cược của người chơi. Khi hết lượt tố, so theo thứ tự sau.

| Mạnh đến yếu | Cách nhận diện | Cách so |
|---|---|---|
| Sáp | 3 lá cùng hạng | 2 thấp nhất, A cao nhất |
| Liêng | 3 hạng liên tiếp, bất kỳ chất | A–2–3 thấp nhất, Q–K–A cao nhất. Cùng đỉnh so chất lá đỉnh, A–2–3 dùng chất lá 3 |
| Ảnh | Cả 3 lá thuộc J/Q/K và chưa thuộc hai nhóm trên | So hạng rồi chất của lá cao nhất |
| Điểm | Lấy hàng đơn vị của tổng, A = 1, 10/J/Q/K = 0 | 9 cao nhất, 0 là bù. Bằng điểm so hạng rồi chất của lá cao nhất, A cao |

**Ví dụ cần ghi rõ trên giao diện.** J–Q–K là Liêng, J–J–K là Ảnh, J–J–J là Sáp. K–A–2 không là Liêng. Chất rô cao hơn cơ.

**Cần chốt** · [Mã Liêng](src/game/engines/lieng.ts)

- [ ] Có luân phiên người mở, giới hạn số lần tố lại hoặc cho phép tất tay tăng nhỏ mở lại quyền tố?
- [x] Giao diện, bot và bộ xử lý dùng chung bước B và trần 8B cho nút Tố.
- [x] Mô tả Ảnh và thứ tự xét bộ, giải thích pot phụ khi tất tay.

<a id="cao"></a>
## 6. Bài Cào (Cào Rùa)

- Mỗi người góp 1B, nhận 3 lá úp. Có thể mở từng lá theo thứ tự tùy ý hoặc lật hết. Không được lật lại cùng một lá. Không có vòng tố. Khi tất cả đã mở đủ, game so bài.
- **Ba Tây** là bất kỳ 3 lá đều thuộc J/Q/K, kể cả trùng hạng. Ba Tây thắng 9 nút. Các bài khác cộng điểm lấy hàng đơn vị, A = 1, 2–9 theo số, 10/J/Q/K = 0. Cao nhất 9 nút, thấp nhất 0 (bù).
- Hai bên cùng Ba Tây hoặc cùng nút thì so lá cao nhất theo hạng 2 đến A, sau đó theo chất ♠ < ♣ < ♥ < ♦. Một người lấy toàn bộ N × B, lãi (N − 1) × B. Mỗi người còn lại mất 1B.
- Ví dụ J–Q–K là Ba Tây. Ba lá 9 tính 7 nút. Ba lá A tính 3 nút. Cào không cộng riêng thưởng sáp hay sảnh.

**Cần chốt** · [Mã Bài Cào](src/game/engines/cao.ts)

- [ ] Bằng nút nên chia pot, hòa hay giữ cách so lá lớn nhất? A đang tính 1 nút nhưng cao nhất khi phá hòa.
- [ ] Có cần thêm Cào Cái, sáp hoặc bộ đặc biệt khác? Hiện chỉ có một pot chung, không có nhà cái.

<a id="to"></a>
## 7. Xì Tố 5 lá

- Dùng đủ 52 lá. Mỗi người ban đầu nhận một lá úp và một lá ngửa. Chia tiếp từng lá ngửa thứ 3, 4, 5 cho người chưa bỏ, kể cả người đã tất tay.
- Tố khi có 2, 3, 4 và 5 lá. Mỗi vòng đặt lại phần cược trong vòng về 0. Tổng góp vẫn được giữ để chia pot. Người có bộ bài ngửa mạnh nhất trong nhóm còn quyền hành động mở vòng. Khi bằng điểm bộ ngửa, xét lá ngửa cao nhất và chất. Mức tố thêm áp dụng như Liêng, từ 1B đến 8B theo bước B. Bài ngửa vẫn công khai. Lá úp chỉ lật cho đối thủ khi người chơi còn tranh pot và có so bài.
- Cuối vòng, nếu còn nhiều người chưa bỏ nhưng tối đa một người còn có thể tố, game chia thẳng đến đủ 5 lá và so bài. Nếu chỉ còn một người chưa bỏ, ván kết thúc ngay.
- Khi ngửa bài, dùng bảng so 5 lá ở trên. Nếu bằng cả loại và các hạng phụ, so lá có hạng cao nhất rồi chất ♠ < ♣ < ♦ < ♥. Với sảnh A–2–3–4–5, đỉnh sảnh là 5 nhưng lá được lấy để so chất là A.

<a id="pot-trong"></a>
### Pot phụ khi chỉ còn một người tranh

Chạy trực tiếp `applyAction` trên ván ba người với B = 100, đặt A mở vòng đầu. A có 200 chip, B và C mỗi người có 2.000.

| Bước | Thao tác | Tổng A / B / C đã góp | Pot |
|---|---|---|---:|
| 1 | Góp sàn | 100 / 100 / 100 | 300 |
| 2 | A tất tay | 200 / 100 / 100 | 400 |
| 3 | B tố thêm 100, C theo | 200 / 300 / 300 | 800 |
| 4 | Sang vòng 3 lá, cả B và C lần lượt úp bỏ | 200 / 300 / 300 | 800 |

**Kết quả thực tế tại `577fbb8`** · A nhận 600 chip. Lãi/lỗ là +400, −300, −300. Tổng bằng **−200**. Hàm `distributeSidePots` bỏ qua phần 200 vì cả hai người đủ mức góp đều đã bỏ. Không có khoản phí nào được ghi nhận.

**Cần chốt** · [Mã Xì Tố](src/game/engines/to.ts) và [chia pot](src/game/engines/shared.ts)

- [x] Khi chỉ còn một người chưa tất tay và đã theo đủ, tự chia hết bài rồi so. Ở bước 4, ngay khi B hoặc C bỏ, người kia nhận pot phụ 200 chip và tranh pot chính 600 chip với A. [Kiểm thử](tests/regressions.test.ts) kiểm tra tổng lãi/lỗ bằng 0.
- [ ] Hai bộ bằng nhau nên chia pot hay so chất? Nếu so chất sảnh A–2–3–4–5, dùng lá 5 hay A?
- [ ] Có cần biến thể dùng bộ bài rút gọn? Nếu có, cần chốt hạng thấp nhất và thứ tự thùng so với cù lũ.

<a id="xidach"></a>
## 8. Xì Dách

**Chọn cái.** Khi chơi cùng máy, người thứ hai làm cái. Khi chơi online, chủ bàn chọn ghế và làm cái mỗi ván. Chơi với bot, mặc định bạn làm cái. Nút đổi vai bắt đầu ván mới. Mỗi người nhận 2 lá. Nhà con ngay sau cái đi trước, các nhà con còn lại lần lượt chơi xong rồi mới tới cái.

- Lá 2–9 theo số, 10/J/Q/K tính 10. Mỗi A có thể tính 1, 10 hoặc 11. Khi có dưới 5 lá, chọn tổng lớn nhất không quá 21. Với 5 lá, chọn tổng nhỏ nhất không quá 21. Nếu mọi tổng đều vượt 21 thì quắc.
- Bài thường phải đạt ít nhất 16 điểm với con và 15 với cái mới được dằn. Có Xì Bàng hoặc Xì Dách phải dằn, không được rút. Rút đến 5 lá hoặc quắc tự kết thúc lượt. Đủ 21 điểm thường với 3–4 lá vẫn có thể rút.
- Nhà cái xét tất cả nhà con sau khi dằn. Mỗi cặp thanh toán độc lập. Cái nhận tổng ngược dấu với các nhà con. Thắng bằng bộ đặc biệt được 2B, kể cả khi bên thắng là cái. Thắng bằng điểm thường được 1B.

| Mạnh đến yếu | Điều kiện | Nếu hai bên cùng loại |
|---|---|---|
| Xì Bàng | 2 lá A | Hòa |
| Xì Dách | 2 lá gồm A và một lá 10/J/Q/K | Hòa |
| Ngũ Linh | Đủ 5 lá, tổng ≤ 21 | Tổng nhỏ hơn thắng, bằng nhau hòa |
| Điểm thường | Không quắc, không thuộc bộ đặc biệt | Tổng lớn hơn thắng, bằng nhau hòa |
| Quắc | Mọi cách tính đều trên 21 | Cả hai quắc thì hòa |

Hòa không chuyển chip. Nếu chỉ có hai người và cả hai cùng 18 điểm, lịch sử ghi **Hòa**. Khi có nhiều nhà con, mỗi người so riêng với nhà cái. Ví dụ nhà cái có 19, con A có Xì Dách, con B có 17, con C có 19. A được 2B, B mất 1B, C hòa, cái mất ròng 1B.

**Cần chốt** · [Mã Xì Dách](src/game/engines/xidach.ts) và [quyền rút, dằn](src/game/table/selectors.ts)

- [ ] Có cho cái xét riêng từng con từ 15 điểm và tiếp tục rút hay chỉ xét đồng loạt như hiện tại?
- [ ] Có tự dằn ở 21 điểm thường, cho cái thắng khi cùng quắc hoặc đổi hệ số thưởng từng bộ đặc biệt?
- [ ] Có yêu cầu cái đủ chip trả tất cả con?

<a id="cate"></a>
## 9. Cát Tê (Sắc Tê)

Bàn 2–6 người, mỗi người 6 lá. Ghế đầu mở ván đầu. Người thắng ván trước mở ván tiếp theo nếu còn ở bàn. Thứ tự lá từ thấp lên cao là 2 đến 10, J, Q, K, A.

### Thắng trắng

Ngay khi chia bài, xét lần lượt **tứ quý**, **6 lá đồng chất**, **6 lá đều dưới 6**. Điều kiện cuối chỉ gồm các hạng 2, 3, 4 và 5. Nếu nhiều người có tứ quý, so hạng tứ quý, A lớn nhất. Nếu cùng thắng bằng bộ 6 lá cùng loại, ưu tiên người đến trước theo thứ tự đánh từ ghế mở ván.

### Đánh, úp và chưng

1. Người mở vòng chọn một lá ngửa. Mỗi người tiếp theo đánh một lá cùng chất và lớn hơn lá ngửa cao nhất hiện tại, hoặc úp một lá bất kỳ. Có thể chủ động úp dù có lá đè được. Đối thủ không thấy lá úp trong ván.
2. Trong 4 vòng đầu, mỗi vòng thắng được 1 tùng và quyền mở vòng kế tiếp. Hết vòng 4, ai chưa thắng vòng nào thì chết tùng. Nếu một người thắng cả 4 vòng, ván kết thúc ngay.
3. Vòng 5, người thắng vòng 4 chưng ngửa một trong hai lá và giữ kín lá còn lại cho vòng 6. Những người có tùng lần lượt đè hoặc úp như các vòng trước.
4. Vòng 6 tự lật lá cuối của các nhà còn chơi. Người thắng chưng mở trước. Chỉ xét các lá cùng chất với lá mở vòng 6, lá cao nhất thắng ván.

Ví dụ A thắng chưng bằng A♦ và mở lá cuối 8♣. B giữ 10♣, C giữ K♥. B thắng vì 10♣ lớn hơn 8♣ và K♥ khác chất.

**Thanh toán** · Mỗi người thua trả người thắng 1B, kể cả chết tùng hoặc ván có thắng trắng. Bàn 6 người cược 100 chip thì người thắng lãi 500 chip, 5 người còn lại mỗi người mất 100 chip.

**Cần chốt** · [Mã Cát Tê](src/game/engines/cate.ts)

- [ ] Khi nhiều người thắng trắng bằng bộ 6 lá cùng loại, có cần so thêm hạng lá thay vì dùng thứ tự đánh?
- [ ] Có bổ sung tùy chọn thưởng hoặc phạt riêng cho lá A, chết tùng và thắng trắng?

<a id="sam"></a>
## 10. Sâm Lốc

Mỗi người nhận 10 lá. Ở ván đầu, người có lá nhỏ nhất được hỏi báo Sâm trước. Nếu trùng hạng, ưu tiên ghế đầu tiên theo danh sách bàn. Ván sau ưu tiên người thắng ván trước nếu còn ở bàn.

### Tới trắng

**Sâm Lốc · Tới trắng** mặc định bật. Có thể tắt tại bàn chơi với bot hoặc trong **Cài đặt bàn** nếu là chủ phòng. Tắt tùy chọn này thì vẫn được báo Sâm.

Trước khi báo, xét theo thứ tự ưu tiên sau. Nếu cùng loại thì xét theo thứ tự hỏi báo Sâm.

1. Sảnh rồng gồm 10 lá liên tiếp.
2. Tứ quý heo.
3. 10 lá cùng màu đỏ hoặc cùng màu đen.
4. Ba hạng khác nhau, mỗi hạng có ít nhất 3 lá.
5. Năm đôi, tứ quý tính thành hai đôi.

### Báo Sâm và bắt Sâm

- Theo lượt, chọn **Báo Sâm** hoặc **Không báo**. Người đầu tiên báo giành quyền đi trước. Nếu không ai báo, người được hỏi đầu tiên mở ván.
- Người báo phải đánh hết bài mà không bị chặn. Chỉ cần chặn được một lần là bắt Sâm và kết thúc ván. Đối thủ được chặn cả bộ cuối của người báo.
- Không có người báo thì ai đánh hết bài trước thắng ngay, trừ trường hợp thúi heo cuối.

### Đánh và bỏ lượt

- Đánh lẻ, đôi, sám, tứ quý hoặc sảnh từ 3 lá. So hạng từ 3 đến A rồi đến 2, không so chất. Bộ chặn phải cùng loại, cùng số lá và lớn hơn. Riêng tứ quý chặt được 1 heo.
- A có thể đứng đầu hoặc cuối sảnh. A–2–3 nhỏ hơn 2–3–4. Q–K–A lớn nhất trong sảnh 3 lá. K–A–2 và đôi thông không hợp lệ.
- Người bỏ lượt đợi đến khi mở lượt mới. Nếu tất cả đối thủ đều bỏ, người đánh cuối cùng được mở lượt.
- Khi nhà ngay sau chỉ còn 1 lá, bàn tự báo. Nếu có nước hợp lệ ngăn họ về mà bỏ qua hoặc đánh nhỏ để họ về ngay, người giữ cửa trả thay cả bàn. Khi không thể chặn, mỗi nhà tự trả.

### Thanh toán

| Trường hợp | Cách tính |
|---|---|
| Về thường | Mỗi nhà trả người thắng 1B mỗi lá còn lại |
| Cóng | Còn nguyên 10 lá thì trả 15B thay cho 10B |
| Thúi heo | Cộng 5B mỗi lá 2 còn trên tay, kể cả cóng |
| Tứ quý chặt heo trong ván thường | Người đánh heo trả ngay 5B cho người chặt |
| Đền không chặn | Người giữ cửa trả toàn bộ tiền lá, cóng và thúi heo của các nhà thua. Tiền chặt đã phát sinh vẫn giữ |
| Báo Sâm thành công hoặc tới trắng | Mỗi đối thủ trả 20B. Không cộng tiền lá, cóng hay thúi heo |
| Bắt Sâm | Chỉ người báo trả người bắt 20B × (N − 1). Không cộng tiền chặt heo |
| Đánh hết bằng một hoặc nhiều lá 2 ngoài sảnh | Người đánh trả từng đối thủ 5B mỗi lá 2 trong bộ cuối |

Ví dụ cược 100 chip, A đánh 4 dù còn 9, B chỉ còn 8 và về ngay. C còn hai lá, trong đó có một heo. A đền phần mình 100 và phần C 700, tổng 800 chip cho B. Nếu A chỉ còn 7 thay cho 9 thì A trả 100, C trả 700.

**Cần chốt** · [Mã Sâm Lốc](src/game/engines/sam.ts)

- [ ] Có thay mức báo Sâm, tới trắng, cóng hoặc phạt heo theo luật bàn?
- [ ] Có cần phạt người không đánh lá lớn nhất khi vẫn không thể chặn được nhà sau?

<a id="poker"></a>

## 11. Poker Texas Hold’em No-Limit

### Chia bài và vòng cược

- Bàn 2–9 người, mỗi người có 2 lá riêng. Nút chia bài Ⓓ bắt đầu ở ghế tham gia đầu tiên và chuyển theo chiều kim đồng hồ qua từng ván.
- Hai ghế sau nút lần lượt đặt cược nhỏ (SB) bằng B/2 và cược lớn (BB) bằng B. Với B = 100 chip, hai mức là 50 và 100. Nếu B lẻ, SB làm tròn xuống. Nếu chỉ có hai người, người giữ nút đặt SB.
- **Pre-flop** bắt đầu từ ghế sau BB. Nếu chưa ai tố, BB vẫn được xem hoặc tố khi đến lượt. Ba vòng **Flop**, **Turn**, **River** lần lượt mở 3, 1 và 1 lá chung. Trước mỗi lần mở, bỏ một lá từ nọc. Từ Flop, người còn quyền cược đầu tiên sau nút đi trước.
- Mỗi lượt có 15 giây. Hết giờ tự úp bỏ. Có thể xem khi chưa cần thêm chip, theo, tố, tất tay hoặc úp bỏ. Thanh trượt hiển thị số chip **tố thêm** trên mức cược hiện tại. Tố lần đầu ít nhất 1 BB. Lần tố sau phải tăng ít nhất bằng lần tăng đủ mức gần nhất trong vòng.
- Tất tay có thể thấp hơn mức tố tối thiểu. Nếu số tăng chưa đủ một lần tố, người đã xem hoặc theo chỉ được theo thêm hoặc bỏ, trừ khi nhiều lần tất tay cộng lại đã tăng đủ mức để được tố lại.

### So bài và chia pot

- Nếu chỉ còn một người, họ nhận pot ngay và không phải lật bài. Khi không còn ai cần theo và chỉ còn tối đa một người có chip để cược, bàn tự mở đủ bài chung.
- Mỗi người còn tranh pot dùng 5 lá mạnh nhất trong 7 lá, có thể dùng 0, 1 hoặc 2 lá riêng. So từ cao xuống thấp theo thứ tự thùng phá sảnh, tứ quý, cù lũ, thùng, sảnh, sám cô, hai đôi, đôi và mậu thầu. A–2–3–4–5 là sảnh nhỏ nhất. Xét lá phụ nếu cần và không so chất.
- Hoàn phần cược không có ai theo. Mỗi người chỉ tranh phần pot tương ứng mức đã góp. Tiền của người bỏ bài vẫn nằm trong pot. Hòa chia đều từng pot, chip lẻ lần lượt về người đồng thắng sau nút theo chiều kim đồng hồ.
- Ví dụ A tất tay 200, B tất tay 400, C theo 400. Cả ba tranh pot chính 600. Chỉ B và C tranh pot phụ 400. Nếu A mạnh nhất rồi đến B, lãi lỗ lần lượt là A +400, B 0, C −400.

Xem [mã Poker](src/game/engines/poker.ts) và [kiểm thử các vòng cược, tất tay và chia pot](tests/regressions.test.ts).

## Cách kiểm tra lại khi đổi luật

- [Kiểm thử từng trò](tests/engines.test.ts) kiểm tra tổ hợp, hành động hợp lệ, phạt, thưởng và chia pot. [Kiểm thử hồi quy](tests/regressions.test.ts) kiểm tra lượt chơi, bài ẩn, giới hạn ghế và kết quả qua nhiều ván. Chạy bằng `npm test`.
- [Kiểm thử bộ chấm bài](tests/hands.test.ts) duyệt 22.100 tay 3 lá, 2.598.960 tay 5 lá và các tay Xì Dách 2–5 lá. Chạy bằng `npm run test:hands`. Việc duyệt bộ bài không bao phủ mọi chuỗi hành động và thanh toán.
- [Kiểm thử phòng](tests/rooms.test.ts) và [kiểm thử trình duyệt](tests/online.playwright.ts) bao phủ luồng online. Xem [README](README.md) để bật Playwright. Khi thay luật, đối chiếu cả [nội dung trang Luật](src/game/components/constants.ts) và [cách bot chọn nước đi](src/game/bots.ts).
