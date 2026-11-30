# Kiểm chứng POS AU v1.2 — AUD và máy in nhiệt

Ngày kiểm chứng: **22/11/2026**. Tài liệu này ghi kết quả bản bàn giao v1.2; `QA.md` và `QA-I18N.md` giữ lịch sử kiểm chứng các bản trước.

## Kết quả

| Nhóm | Đạt | Phạm vi |
|---|---:|---|
| API unit/presentation | 17/17 | Tiền cent, chữ ký/currency, validation, locale và cấu hình phiếu. |
| Web unit/React/storage/printing | 54/54 | 9 luồng thu ngân, 9 runtime i18n, 5 giao diện ngôn ngữ, 7 storage, 5 tiền, 13 engine in, 6 cài đặt in. |
| PostgreSQL + hai API instance | 39/39 | Ghi đơn/stock/idempotence/quyền/SSE; thêm AUD, cấu hình in, migration VND và replay draft cũ. |
| React hook + HTTP/SSE/PostgreSQL | 7/7 | Luồng online/offline thật ở lớp HTTP/database, DOM và IndexedDB giả lập. |
| Service Worker đã build | 3/3 | Cache HTML/CSS/JS (gồm QZ bundle), offline navigation và kích hoạt phiên bản. |
| **Tổng** | **120/120** | Không tính trùng các ca chạy lại. |

TypeScript strict và build production cho cả web/API: **đạt**. PostgreSQL kiểm chứng là **17.12**. `npm test` chạy 71 ca unit/React; 7 ca hook được bỏ qua ở lệnh này và đã chạy riêng trong harness có database/API thật.

## Các tình huống quan trọng

- Giá UI `3.50` được lưu 350 cent; tiền khách nhập `10.50` được gửi 1050 cent; từ chối phần lẻ nhỏ hơn cent, exponent và số không an toàn.
- Dữ liệu VND hiện hữu không đổi số tiền hoặc hash sau migration. Đơn thiếu trường currency từ bản cũ vẫn đồng bộ/replay hợp lệ trong doanh nghiệp VND.
- Quote/đơn/doanh nghiệp khác currency bị từ chối; retry cùng UUID không trừ kho lặp.
- Quản lý lưu template/routing với expectedVersion. Thu ngân không ghi cấu hình trung tâm nhưng được chọn máy in của thiết bị khi offline.
- Cấu hình ba khu vực và hai khổ giấy độc lập; đổi chi nhánh không lấy nhầm queue/IP; phản hồi lưu của chi nhánh cũ không ghi đè form mới.
- Bản gốc của lệnh in có khóa cố định theo tenant/branch/device/order/zone; double-click không tạo bản gốc thứ hai. In bổ sung cần Reprint.
- Lệnh chưa rõ kết quả chỉ retry có xác nhận. Các trạng thái `submitted` và `dialog_opened` không được gọi là đã in ra giấy.
- Món pha chế/bếp được lọc theo productId; phiếu chuẩn bị không có giá; tất cả món vẫn nằm trên phiếu thu ngân.
- Kết nối QZ chỉ WSS localhost trên cổng đã cho phép; IP raw chỉ IPv4 riêng; dữ liệu khách hàng được vẽ thành bitmap, không chèn thành mã HTML/ESC/POS.

## Kiểm tra hình ảnh và tài liệu

Đã chạy **hàm renderTicket của production** bằng Canvas native trên Node (`@napi-rs/canvas` trong môi trường QA), tạo sáu ảnh: ba ngôn ngữ × hai khổ 80/50 mm. Đã xem ảnh để kiểm tra chữ Việt/Trung, tên món/ghi chú dài, ngắt dòng và số tiền. Đây là kiểm tra bộ kết xuất raster, **không phải** nghiệm thu trình duyệt hoặc máy in.

Hướng dẫn PDF gồm **8 trang**, được render qua Poppler và kiểm tra bố cục; có bản HTML dùng offline. Các ảnh QA và dependency Canvas chỉ dùng trong môi trường kiểm chứng, không phải dependency runtime của ứng dụng.

## Giới hạn đã xác định

- UI kiểm bằng React Testing Library/JSDOM; QZ transport dùng mock. JSDOM không có Canvas mặc định nên một số ca App ghi cảnh báo `getContext` trong stderr; ứng dụng xử lý lỗi preview và các assertion đều đạt. Kiểm tra raster native riêng bổ sung phần hiển thị.
- Chưa chạy Docker Engine, Chromium thực tế, QZ Tray desktop hoặc máy in vật lý tại cửa hàng trong môi trường này.
- Cần kiểm tra driver đồ họa với pixel mode, lệnh ESC/POS GS v 0 và dao cắt với raw mode, font trên máy POS, khổ cuộn thực và địa chỉ mạng nội bộ.
- Giao thức gửi lệnh/spooler không bảo đảm exactly-once ở mức tờ giấy. Khi mất phản hồi phải kiểm tra máy in trước retry.
- Chưa benchmark tải lớn; chưa tự đổi múi giờ, tỷ giá hoặc quy tắc làm tròn tiền mặt 5 cent.

## Chạy lại

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:sw
```

Bộ tích hợp dùng database kiểm thử riêng (không chạy trên dữ liệu kinh doanh). Sau khi cài optional `embedded-postgres` theo `QA.md`:

```bash
npm run test:system
```

Đặt `BROWSER_TEST_SCRIPT` thành đường dẫn tuyệt đối tới `tests/hook-runner.mjs` để chạy thêm các ca hook trong cùng namespace/network/database. `tests/browser.mjs` là kịch bản Chromium riêng, chưa được tính trong 120 ca đạt.
