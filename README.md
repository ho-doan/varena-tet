# Vietcard Arena — Sòng Bài 52

Bảy trò bài 52 lá với chế độ đấu Bot, hai người cùng máy và phòng Online.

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

Astro dựng sẵn `GameApp` bằng React trong `dist/index.html`. Trình duyệt dùng `hydrateRoot` để gắn tương tác cho sảnh, bàn chơi, phòng online, thanh điều hướng, luật và lịch sử. Hook `useArenaSelector` đọc Redux Toolkit qua `useSyncExternalStore` và dùng cùng trạng thái ban đầu khi dựng HTML và hydrate.

`src/state/arena.ts` định nghĩa màn hình, chế độ chơi, hồ sơ và lịch sử. `TableSession` quản lý dữ liệu ván đang chơi. `RealtimeClient` kết nối máy chủ. Các component trong `src/components/table/` dùng `useHandControls` để quản lý chọn bài, đổi bài, lật bài và mức tố. Khi đổi ván hoặc đổi người chơi cùng máy, React khởi tạo lại các thao tác này. Các engine trong `src/game/engines/` dùng chung bộ bài TypeScript với máy chủ.

Hồ sơ và lịch sử dùng các khóa `localStorage` hiện có. Tailwind CSS được build cùng CSS giao diện của bàn chơi.

## Chơi Online

Chạy `npm start` để khởi động máy chủ Node.js ở cổng 3000. Máy chủ phục vụ bản build trong `dist/` và WebSocket ở `/ws`. Khi phát triển bằng `npm run dev`, Astro chuyển tiếp `/ws` và `/api` đến máy chủ này.

Khi host frontend tĩnh, chạy máy chủ WebSocket ở một host riêng và đặt `PUBLIC_WS_URL` trong `.env` trước khi build. Người chơi cũng có thể nhập URL `wss://…/ws` trong tab **Online**. URL đã lưu trên trình duyệt được ưu tiên. Đấu Bot và chơi hai người cùng máy chạy trực tiếp trong trình duyệt.

## ChatGPT Sites

Site **Sòng Bài 52** (`vietcard-arena`) dùng `.openai/hosting.json` với thư mục static `dist`. Build bằng `npm run build`, sau đó dùng quy trình đóng gói và publish của ChatGPT Sites cho project đã đăng ký. Bản static chỉ cần nội dung `dist/` và manifest khi đóng gói.
