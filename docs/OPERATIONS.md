# Triển khai và vận hành POS AU

## Triển khai ban đầu

1. Tạo môi trường riêng, chạy setup không `--demo`; kiểm tra khóa và thông tin kết nối.
2. Khởi động Compose; migration có advisory lock, hỗ trợ nhiều replica khởi động cùng lúc.
3. Tạo tenant, tài khoản quản trị, chi nhánh; nhập thực đơn và tồn đầu đúng thực tế.
4. Cấp tài khoản cá nhân cho từng thu ngân; không dùng chung admin tại quầy.
5. Cấu hình HTTPS, origin, cookie Secure và proxy theo mẫu. Thử login/SSE trên từng mạng chi nhánh.
6. Tải ứng dụng/danh mục từng máy, bán thử online/offline; khôi phục kết nối và đối chiếu kho/phiếu.
7. Chốt quy trình backup, xử lý tồn âm và đơn review; thử khôi phục vào database khác trước vận hành.

## Sao lưu

Tại thư mục dự án trên Linux/bash:

```bash
sh scripts/backup.sh
```

Script chạy `pg_dump -Fc` vào `backups/`. Đây là lệnh sao lưu thủ công; cần thiết lập lịch và giữ bản sao ngoài máy chủ trên hạ tầng vận hành. Backup chứa dữ liệu kinh doanh, phải phân quyền và mã hóa nơi lưu.

Ví dụ khôi phục để kiểm chứng vào database mới, không ghi đè database đang hoạt động:

```bash
docker compose exec -T db createdb -U pos_au pos_au_restore_test
docker compose exec -T db pg_restore -U pos_au -d pos_au_restore_test --no-owner < backups/TEN_BAN_SAO.dump
docker compose exec -T db psql -U pos_au -d pos_au_restore_test -c "SELECT count(*) FROM orders;"
```

Chọn đúng tên tệp trước khi chạy. Với yêu cầu khôi phục đến từng thời điểm, cấu hình lưu WAL/PITR ở PostgreSQL hoặc dùng dịch vụ PostgreSQL có quản lý; Compose hiện chưa cung cấp PITR/HA tự động.

## Mất mạng và máy hỏng

- Cho thu ngân tiếp tục tiền mặt khi chỉ báo offline đã sẵn sàng. Không xóa cache/storage, không dùng cửa sổ ẩn danh.
- Đơn lưu trên trình duyệt gốc. Chuyển sang trình duyệt/profile khác không tự mang theo hàng đợi.
- Khi mạng trở lại, giữ app mở đến khi không còn pending/review. Không chỉ nhìn biểu tượng Wi-Fi; kết nối đến máy chủ mới là điều kiện đồng bộ.
- Nếu API phản hồi không rõ đã ghi hay chưa, thử lại cùng UUID. Không lập đơn mới thay cho cùng lần thu tiền.
- Xuất bản sao JSON khi có sự cố; file có chữ ký giá và dữ liệu bán hàng, cần lưu nội bộ. UI chưa có import tùy ý để tránh phát lại đơn dưới sai tài khoản.
- Nếu bản ghi dữ liệu bị sửa/sai chữ ký/sai tiền, duyệt quản lý cũng không bỏ qua kiểm tra. Đối chiếu phiếu, kho và lần thu tiền với quản trị hệ thống.

## Giá và tài khoản

- Bảng giá đã ký có hạn72h. Giữ máy có mạng đầu mỗi ca để cập nhật giá/quyền.
- Máy đang offline không nhận việc thu hồi quyền ngay; server kiểm tra lại khi đồng bộ và không tự cho phép giao dịch trái quyền. Cần thu hồi thiết bị vật lý khi ngừng nhân sự.
- Phiên cookie có hạn7ngày; API kiểm tra phiên trên mỗi request. SSE rà soát quyền15giây; không coi stream còn mở là quyền truy cập dữ liệu mới.
- `APP_SECRET` phải giữ ổn định: thay ngay sẽ làm mất khả năng xác minh token của đơn offline cũ. Nếu cần xoay khóa, đồng bộ hết trước hoặc mở rộng keyring/version khóa.
- Quản lý duyệt quá hạn dùng tài khoản của họ; mật khẩu chỉ dùng tại request và không ghi vào audit.

## Nâng cấp

- Sao lưu database; bảo đảm các máy còn offline dùng được API tương thích.
- `docker compose up -d --build --wait` dựng phiên bản mới, migration có khóa. Chỉ thêm migration mới cho phiên bản đã đưa vào dùng, không sửa SQL cũ đã áp dụng.
- Giao diện mới dùng service worker chờ đến khi cửa sổ cũ đóng. Đồng bộ xong, đóng các tab POS rồi mở lại để nhận phiên bản mới.
- Chưa có migration rollback tự động; khôi phục phải theo kế hoạch đã kiểm thử, không restore trực tiếp khi vẫn có giao dịch ghi.

## Giám sát tối thiểu

| Kiểm tra | Mục đích |
|---|---|
| `/api/health` + container health | Phát hiện app/database không truy cập được. |
| Tỷ lệ pending/review theo thiết bị | Phát hiện máy không đồng bộ hoặc sai dữ liệu. Hiện xem từ UI thiết bị; chưa có telemetry tập trung. |
| Log5xx, HTTP429, pool wait | Sự cố truy vấn, giới hạn xác thực và thiếu connection. |
| Tồn âm và nhật ký kho | Đối soát bán offline hoặc chỉnh tồn. |
| Backup đã thành công + thử restore | Xác nhận phục hồi được, không chỉ có tệp backup. |
| Dung lượng đĩa, WAL, index, độ trễ query | Tránh hết ổ và suy giảm truy vấn. |

Nếu chạy nhiều API replica, giới hạn thử đăng nhập hiện ở từng process; thêm rate limiting ở gateway dùng chung. LISTEN phải dùng kết nối PostgreSQL trực tiếp/session pooling. Không phơi cổng5432 ra Internet. App mặc định bind port3100 ở loopback của host, reverse proxy cùng host nhận HTTPS.

## Giới hạn cần nghiệm thu tại cơ sở

In phiếu có QZ Tray (queue driver USB/LAN/Wi-Fi hoặc ESC/POS raster qua IP nội bộ) và hộp thoại trình duyệt. Tùy chỉnh 80/50 mm và vùng nội dung; máy có dao cắt/lệnh hỗ trợ mới dùng tùy chọn cắt ESC/POS. Bản QZ tích hợp giữ hộp thoại cấp phép, chưa có chứng thư in im lặng; chưa mở két tự động. Kiểm tra khổ giấy thật, driver, font Việt/Trung, mạng nội bộ và bản in từng khu vực trước khi dùng. Trạng thái submitted chỉ là đã gửi yêu cầu, không chứng minh đã ra giấy. Không tự retry lệnh in chưa rõ kết quả.

Chưa tích hợp hóa đơn điện tử và xác nhận tiền từ ngân hàng. Kiểm thử tải, khôi phục backup, mạng chi nhánh và quyền truy cập thật là các bước nghiệm thu hạ tầng, chưa được thay thế bởi bộ unit/integration test. Hướng dẫn chi tiết nằm trong `HUONG-DAN-POS-AU-v1.2.html` và `HUONG-DAN-POS-AU-v1.2.html` tại thư mục này.
