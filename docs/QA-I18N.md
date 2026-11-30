# Kiểm chứng đa ngôn ngữ — POS AU v1.1

Ngày kiểm chứng: **22/11/2026**. Tài liệu này bổ sung [QA.md](QA.md), không thay thế kiểm chứng nghiệp vụ của bản trước.

## Ma trận kiểm tra

| Nhóm | Nội dung |
|---|---|
| Locale và bộ nhớ | Mặc định tiếng Việt; giá trị không hỗ trợ; ghi nhớ/lấy lại lựa chọn; cập nhật `html.lang`; storage event; lỗi truy cập storage. |
| Bản dịch | Mọi mục catalog có tiếng Anh và Trung không rỗng; tập placeholder khớp; chuỗi không xác định giữ nguyên. |
| Định dạng | VND ở cả ba ngôn ngữ; số theo locale; giờ Việt Nam không đổi. |
| Đăng nhập | Chọn Anh/Trung trước xác thực, kiểm tra nhãn rõ ràng, không xóa email/mật khẩu đang nhập. |
| Bán hàng offline | Chuyển Việt → Anh → Trung giữa giỏ hàng, giữ số lượng/token/khách/ghi chú, payload checkout không thêm locale. |
| Phiếu bán hàng | Nhãn phiếu cả ba ngôn ngữ; mã đơn, tên món, số tiền và ghi chú gốc giữ nguyên. |
| API thực | `Accept-Language` theo trọng số; phản hồi 401, validation và từng đơn sync có bản dịch; `code`/`messageKey` ổn định. |
| Chống trùng | Tạo đơn bằng request tiếng Anh, gửi lại request tiếng Trung vẫn cùng phiếu và chỉ trừ kho một lần. |

## Kết quả đã chạy

| Bộ kiểm thử | Kết quả | Môi trường |
|---|---:|---|
| API unit và lớp trình bày | **13/13 đạt** | Node/Express; gồm 8 ca i18n mới và 5 ca bảo vệ nghiệp vụ cũ. |
| Giao diện và lưu trữ hiện có | **15/15 đạt** | 8 ca luồng thu ngân; 7 ca IndexedDB/outbox. |
| Runtime đa ngôn ngữ | **9/9 đạt** | JSDOM; lưu ngôn ngữ, bản dịch, placeholder, cảnh báo cũ, định dạng. |
| Giao diện đa ngôn ngữ | **5/5 đạt** | React Testing Library với thành phần App thật; đăng nhập, giỏ offline và phiếu ba ngôn ngữ. |
| API tích hợp | **30/30 đạt** | PostgreSQL **17.12 thật**, hai tiến trình API; gồm 27 ca nghiệp vụ cũ và 3 ca ngôn ngữ mới. |
| Hook UI + API thật | **7/7 đạt** | React hook thật, HTTP/SSE/PostgreSQL thật; DOM và IndexedDB giả lập. |
| Cache Service Worker | **3/3 đạt** | Worker đã build chạy trong VM với mô phỏng cache; kiểm tra tài nguyên, truy cập offline và kích hoạt phiên bản. |

**Tổng cộng: 82 ca đạt.** TypeScript strict và build production cho front-end/back-end đều đạt. Lệnh `npm test` chạy 42 ca unit/UI/storage; 7 ca hook được bỏ qua trong lệnh này và đã chạy riêng với hệ thống PostgreSQL thật. Không tính trùng các ca i18n trong tổng số.

Lượt chạy API 30 ca mất khoảng **19,1 giây**, trong đó có 15 giây kiểm tra thu hồi phiên SSE. Đây là thời gian của bộ kiểm thử, không phải kết quả benchmark hoặc cam kết tốc độ xử lý POS.

Kiểm tra AST của giao diện không tìm thấy văn bản JSX/placeholder/aria/title tiếng Việt chưa được đưa vào cơ chế dịch, ngoài tên thương hiệu, phím tắt và dữ liệu nhóm món được giữ nguyên có chủ đích. Có **305 mục bản dịch giao diện** ở thời điểm kiểm chứng; kiểm thử catalog kiểm tra cả các chuỗi lỗi dùng chung.

Các ca giao diện sử dụng React Testing Library/JSDOM, không phải trình duyệt Chromium thật. Các ca API tích hợp chạy trên PostgreSQL thật qua harness riêng. Lượt hồi quy cuối cũng xác nhận tên truy cập của nút thanh toán giữ khoảng cách với phím F9 sau khi đưa nhãn vào cơ chế dịch.

## Chạy lại

```bash
npm run typecheck
npm test
npm run build
npm run test:sw
```

Sau khi cài gói `embedded-postgres` tùy chọn như hướng dẫn trong QA.md, có thể chạy trọn bộ API:

```bash
npm run test:system
```

Nếu chạy môi trường riêng, chỉ dùng database kiểm thử và xem các biến trong `tests/api.integration.mjs`. Không dùng cơ sở dữ liệu đang kinh doanh vì bộ kiểm thử tạo đơn/điều chỉnh tồn.

## Phạm vi chưa thay đổi

Chưa xác nhận trình duyệt Chromium hoặc Docker thực tế trong môi trường này. Giao diện Trung sử dụng font dự phòng có hỗ trợ CJK trên hệ điều hành; máy in/driver phải hỗ trợ ký tự Trung để bản in hiển thị đúng. Chuyển ngôn ngữ không thay thế bước nghiệm thu giao diện/in ấn trên thiết bị cửa hàng.
