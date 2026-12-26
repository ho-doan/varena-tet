# Tết Tụ Tập

11 trò bài 52 lá với chế độ đấu Bot, hai người cùng máy và phòng Online. Xem [luật từng trò](LUAT_CHOI.md), gồm [Phỏm](LUAT_CHOI.md#phom), [Tá Lả](LUAT_CHOI.md#tala), [Cát Tê](LUAT_CHOI.md#cate), [Sâm Lốc](LUAT_CHOI.md#sam) và [Poker Texas Hold’em](LUAT_CHOI.md#poker).

## Chạy và build

Cần Node.js 22.12 trở lên và npm.

```sh
npm install
npm run dev
npm test
npm run check
npm run build
npm run preview
```

Astro dựng sẵn `GameApp` bằng React trong `dist/index.html`. Trình duyệt dùng `hydrateRoot` để gắn tương tác cho sảnh, bàn chơi, các hộp thoại luật và lịch sử. Hook `useArenaSelector` đọc Redux Toolkit qua `useSyncExternalStore` và dùng cùng trạng thái ban đầu khi dựng HTML và hydrate.

`src/state/arena.ts` định nghĩa màn hình, chế độ chơi, hồ sơ và lịch sử. `TableSession` quản lý dữ liệu ván đang chơi. `RealtimeClient` kết nối máy chủ. Các component trong `src/components/table/` dùng `useHandControls` để quản lý chọn bài, đổi bài, lật bài và mức tố. Khi đổi ván hoặc đổi người chơi cùng máy, React khởi tạo lại các thao tác này. Các engine trong `src/game/engines/` dùng chung bộ bài TypeScript với máy chủ.

Tailwind CSS được build cùng CSS giao diện của bàn chơi.

## Mở lì xì và vào sảnh

Lần đầu, chạm bao lì xì, nhập `TET2026`, chọn **Đăng ký**, nhập tên, mật khẩu từ 6 ký tự và chọn nhân vật. Khi mở lại trên cùng trình duyệt và địa chỉ web, app tự vào sảnh sau màn hình chào. **Đăng xuất** trong sảnh để đổi tài khoản. Bạn có thể chọn nhân vật khác khi đăng nhập lại.

- Tài khoản và phiên đăng nhập được lưu trong `localStorage`. Cần HTTPS hoặc localhost để dùng Web Crypto. Mật khẩu được lưu dưới dạng giá trị kiểm tra PBKDF2 kèm salt riêng. Xóa dữ liệu trang sẽ xóa tài khoản trên trình duyệt đó.
- Tài khoản đầu tiên kế thừa lịch sử cũ. Các tài khoản tiếp theo có hồ sơ, nhân vật và lịch sử riêng. Đổi tên hiển thị ở sảnh vẫn giữ nguyên tên đăng nhập.
- Đổi `PUBLIC_INVITE_KEY` trong `.env` rồi build lại nếu muốn thay mã mời. Mã này có trong frontend tĩnh và chỉ dùng cho màn chào. Máy chủ WebSocket không xác thực tài khoản hoặc mã mời.

## Sảnh Xuân

- Chạm sơ đồ bàn hoặc tên một người đang ở bàn để đứng xem. Nếu có mã, nhập mã rồi bấm **Vào xem**. Mục **Đang online** hiển thị tên công khai của những người đang kết nối và bàn hiện tại của họ.
- **Tạo bàn** đưa chủ bàn vào ghế 1 của bàn Tiến Lên. Bấm ⚙ **Cài đặt bàn** để đổi trò, mức lộc và luật. Người ngồi khác chỉ xem cài đặt. Trạng thái sẵn sàng nằm trên avatar. Chủ bàn chạm ghế trống để gọi bot vào đúng chỗ hoặc bấm **×** cạnh avatar để cho bot nghỉ trước ván.
- Muốn chơi riêng, tích **Chỉ chơi tại máy** rồi bấm **Tạo bàn tại máy**. Khi mất kết nối, nút này có sẵn. Có thể chọn **2 người cùng máy** để chuyền máy, mỗi người xem bài riêng.
- Nút hình sách mở **Luật chơi**, nút đồng hồ mở **Lịch sử**. Vào bàn, chạm avatar của mình để mở **Chat nhanh**. Tin mới hiện 5 giây trên avatar người gửi. Bấm **Lịch sử chat** cạnh **Kết quả** để xem lại 25 tin gần nhất.
- Mỗi người vào bàn với 0 lộc. Điểm được cộng hoặc trừ sau mỗi ván và có thể âm. Khi rời phòng rồi vào lại, bạn bắt đầu từ 0.

## Âm thanh bàn bài

Màn hình chào và sảnh phát **Nhịp xuân**, bản nhạc không lời viết riêng cho trò chơi với tiếng đàn gảy, sáo và trống mô phỏng. Nếu trình duyệt chặn tự phát, nhạc bắt đầu khi bạn chạm màn hình hoặc nhấn phím. Khi vào ván, nhạc chuyển dần sang **Bossa Antigua** trong 1,5 giây và nhỏ lại khi có lời thoại. Khi rời ván, nhạc xuân trở lại.

Nút loa điều khiển toàn bộ âm thanh từ màn hình chào. Trong sảnh, mở **Cài đặt hiệu ứng** để bật hoặc tắt riêng **Nhạc nền** và **Lời thoại khi đánh bài**. Tiến Lên, Sâm Lốc, Cát Tê, Phỏm và Tá Lả có lời thoại theo nước đi.

- Nhạc nền dùng [Bossa Antigua của Kevin MacLeod](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700069) theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đoạn nhạc được cắt để lặp, hạ một bán âm, giảm nhẹ tốc độ và chuyển sang MP3 mono.
- Chín câu thoại dùng giọng nữ miền Nam **Thùy Duyên** (`hcm-thuyduyen`) từ [bản dùng thử Viettel AI](https://viettelai.vn/chuyen-giong-noi). Các câu đã được tách, cân âm lượng và lưu trong `public/audio/thuy-duyen/`. Khi chơi, trình duyệt phát MP3 trực tiếp, không gửi nội dung ván bài đến dịch vụ giọng nói.

## Gợi ý bài

- Trong Tiến Lên, bật **Canh 4 đôi** trước khi người cuối bỏ lượt để có thêm 5 giây quyết định nếu bộ cuối có thể bị 4 đôi thông chặt hoặc đè. Có thể bật để đánh lừa đối thủ dù bạn không có 4 đôi thông. Bàn không hiển thị ai đang canh.
- Trong Tiến Lên và Sâm, chạm bóng đèn nhiều lần để xem các nước đánh khác nhau. Đổi cách sắp bài theo số hoặc chất vẫn giữ lựa chọn. Bấm **Đánh** khi đã chọn xong.
- Trong Mậu Binh, bấm **Tự xếp** để xem lần lượt tối đa 8 cách xếp hợp lệ. Máy ưu tiên 3 thùng hoặc 3 sảnh, sau đó xét loại bộ mạnh ở chi 1 rồi chi 2 và dành lá lẻ lớn cho chi 3 nếu chi này là mậu thầu. Ví dụ **2/5** là cách thứ hai trong năm cách. Xem hết sẽ quay lại cách đầu. Bạn vẫn có thể đổi hai lá trước khi báo binh.

## Xem bài và so điểm

- Tiến Lên và Sâm Lốc giữ bộ vừa đánh ở phía trước, bộ trước tối hơn và lộ góc hạng, chất. Khi bắt đầu vòng mới, bàn dọn cả hai bộ.
- Sau khi lật xong Bài Cào hoặc báo binh, giữa bàn hiện số người đã xong. Khi chỉ còn một người, bàn hiện tên người đang chờ.
- Cuối ván, chọn **So bài** hoặc **Chi tiết** cạnh nút chơi tiếp. Chọn **Xem bài** để trở lại bàn. Trong phòng online, **Ván tiếp** xác nhận đã xem xong. Chủ bàn thấy số người vẫn đang xem kết quả.
- Với Mậu Binh, bạn có **45 giây** để xếp bài. Bàn hiển thị chi 3, chi 2, chi 1 (3/5/5 lá) theo hàng dọc hoặc cạnh nhau khi xoay ngang. Hệ số bên cạnh tên bộ cho biết [số chi khi thắng](LUAT_CHOI.md#binh). Chọn hai người trong **So bài** để xem số chi của người bên trái khi so với người bên phải. Chọn tên bên kia để đổi góc nhìn. Người cùng số chi xếp đồng hạng. Mục **Đối chiếu tất cả các cặp** ở cuối bảng cho biết từng khoản thắng thua.

## Kết nối bàn chung

Chạy `npm start` để khởi động máy chủ Node.js ở cổng 3000. Máy chủ phục vụ bản build trong `dist/` và WebSocket ở `/ws`. Khi phát triển bằng `npm run dev`, Astro chuyển tiếp `/ws` và `/api` đến máy chủ này.

Khi host frontend tĩnh, chạy máy chủ WebSocket ở một host riêng và đặt `PUBLIC_WS_URL` trong `.env` trước khi build. Người chơi cũng có thể nhập URL `wss://…/ws` bằng cách chạm trạng thái kết nối cạnh **Tên của bạn**. URL đã lưu trên trình duyệt được ưu tiên. Đấu Bot và chơi hai người cùng máy chạy trực tiếp trong trình duyệt.

Chủ bàn tự ngồi khi tạo bàn và luôn sẵn sàng khi ngồi. Người vào sau đứng xem, có thể chạm ghế trống để ngồi rồi chọn **Sẵn sàng** hoặc **Tự động sẵn sàng**. Chủ bàn bấm **Bắt đầu** khi có ít nhất hai ghế sẵn sàng. Hết ván online, bấm **Ván tiếp** để chuẩn bị ngay tại chỗ. Có thể vào xem giữa ván hoặc khi bàn đầy. Xem [quy tắc chia bài](LUAT_CHOI.md#ghế-và-chia-bài-online) và [thời gian mỗi lượt](LUAT_CHOI.md#đồng-hồ-và-chọn-trước).

Khi mất mạng, giữ nguyên tab để tự nối lại. Máy chủ giữ thời hạn lượt và kiểm tra mã khôi phục riêng của từng thành viên. Khi cập nhật phiên bản, khởi động lại máy chủ WebSocket cùng với giao diện để cả hai dùng chung giao thức.

## Kiểm thử luật bài và phòng online

`npm test` chạy test luật, mô phỏng các bàn từ 2 người đến giới hạn từng game, kiểm tra phòng WebSocket trên localhost và chạy Playwright nếu được bật. Đặt `ARENA_ROUNDS=100` để chạy 100 ván mô phỏng cho từng tổ hợp game và số người. `npm run test:hands` duyệt các bộ 3 lá, 5 lá và tay Xì Dách 2–5 lá để kiểm tra bộ chấm điểm.

Để chạy 36 bàn trên trình duyệt, build trước và cài Chromium cùng FFmpeg của Playwright.

```sh
npm run build
npx playwright-core install chromium ffmpeg
```

Tạo tệp `.env.qa` tại root rồi chạy `npm test`.

```dotenv
ARENA_E2E=1
ARENA_RECORD=1
```

Có thể đặt `PLAYWRIGHT_CHANNEL=chrome` để dùng Chrome có sẵn. Lọc bằng `ARENA_GAMES=phom,to` hoặc `ARENA_SEATS=4`. Chạy trên máy chủ tạm tại `127.0.0.1` với cổng tự cấp. Không đặt `PUBLIC_WS_URL` khi build cho test local.

Mỗi ghế dùng một browser context riêng. Playwright thao tác qua giao diện, kiểm tra trạng thái từng người nhận, kết quả và chơi lại. Bàn tối đa 4 người cũng thử từ chối người thứ 5. Ảnh chia bài, ảnh kết quả, danh sách thao tác JSON và video WebM từ góc nhìn chủ bàn được lưu theo tên `build/playwright/<game>-<số người>`. Lần chạy tiếp theo ghi đè tệp trùng tên.

## ChatGPT Sites

Site **Tết Tụ Tập** (`tet-tu-tap`) chạy Worker và cơ sở dữ liệu D1 qua binding `DB` trong `.openai/hosting.json`. Lệnh `npm run build` tạo cả bản Astro cho Node và Worker độc lập `dist/server/index.js`. Khi đóng gói Sites, dùng Worker, manifest và migration trong `drizzle/`. Sites áp dụng migration khi xuất bản.

Trên Sites, để trống `PUBLIC_WS_URL` và ô máy chủ tùy chỉnh để dùng `/api/arena` cùng tên miền. Trình duyệt gửi thao tác ngay, sau đó lấy cập nhật qua HTTP mỗi 550 ms trong bàn hoặc 2,4 giây ở sảnh. Máy chủ xử lý lượt hết giờ và bot khi nhận yêu cầu. Dữ liệu phòng, tin nhắn gần đây và phiên chơi tạm thời được lưu trong D1. Tài khoản và mật khẩu không gửi lên máy chủ.

Bản Sites dùng chung một bản ghi trạng thái có kiểm tra phiên bản, giới hạn 48 phiên kết nối và 900 KB. Phiên không hoạt động hết hạn sau 35 giây, sau đó ghế được giữ thêm 90 giây để nối lại. Các bản ghi hết hạn được dọn khi có yêu cầu tiếp theo. Máy chủ Node dùng WebSocket và lưu phòng trong bộ nhớ riêng.

Sau khi build, chạy `node --experimental-strip-types tests/sites-smoke.mjs` để thử hai người chơi bằng Chrome với Worker và SQLite cục bộ. Kiểm tra `/api/health` để xác nhận Worker truy cập được D1 trên site đã xuất bản.
