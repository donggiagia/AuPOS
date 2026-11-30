# Kiến trúc và quyết định kỹ thuật

## Thành phần

| Lớp | Công nghệ | Trách nhiệm |
|---|---|---|
| UI | React + TypeScript strict + Vite | Giao diện cảm ứng, tìm kiếm danh mục cục bộ, giỏ, phiếu, quản lý. |
| Offline | Service Worker + IndexedDB (`idb`) | Cache đúng phiên bản giao diện; snapshot có hạn; lưu đơn trước khi báo thành công. |
| API | Node.js + Express + Zod | Xác thực, phân quyền, xác minh giá, quy tắc tiền, transaction, pagination. |
| Database | PostgreSQL 17 + `pg` pool | Nguồn dữ liệu tập trung; khóa dòng, FK ghép, audit, ledger. |
| Realtime | SSE + LISTEN/NOTIFY | Thông báo sau commit giữa nhiều API replica và thiết bị. |
| Triển khai | Docker Compose + reverse proxy TLS | App/DB, healthcheck, persistent volume, HTTPS. |

## Ranh giới dữ liệu

`tenant_id` tách doanh nghiệp. `memberships(user_id,branch_id,tenant_id)` cấp quyền chi nhánh. Khóa ngoại ghép ngăn liên kết sản phẩm, người dùng hoặc chi nhánh khác tenant; mọi API nghiệp vụ kiểm tra tenant/quyền. Đây là enforcement ở API + constraints, **không phải PostgreSQL RLS**; không cấp SQL trực tiếp cho nhân viên.

Sản phẩm chung một tenant. Tồn kho có khóa `(branch_id,product_id)`. Bàn theo chi nhánh. Đơn giữ snapshot tên món, giá, thuế, tên bàn tại lúc bán để đổi danh mục không làm thay lịch sử.

Mã đơn UUID tạo trên máy. Số phiếu máy chủ sinh bằng sequence toàn hệ thống; sequence có thể có khoảng trống khi rollback, không dùng làm chứng từ kế toán liên tục. Mã tạm offline chỉ là nhãn hiển thị, UUID không đổi sau đồng bộ.

## Tính đúng khi gửi lại

Trong `processOrder`:

1. Kiểm tra quyền chi nhánh; khóa advisory transaction theo UUID.
2. Tìm UUID đã ghi. Nếu cùng tenant, cashier và hash nội dung, trả phiếu cũ ngay cả khi bảng giá nay đã hết hạn. Nếu khác nội dung, trả conflict.
3. Xác minh HMAC từng giá; kiểm tra sản phẩm/tenant/branch/cashier, số lượng, thời gian, tổng tiền và tiền nhận.
4. Khóa tồn theo UUID sản phẩm đã sắp xếp; ghi order, items, số tồn, stock movements, audit trong cùng transaction.
5. `pg_notify` phát tín hiệu sau commit; không gửi dữ liệu hóa đơn/mật khẩu qua notification.

Đây là cơ chế gửi có thể lặp ở mạng và bảo đảm **chỉ ghi nhận nghiệp vụ một lần cho cùng UUID/nội dung** tại database. Không tuyên bố mạng truyền exactly-once.

## Outbox

Một bản ghi IndexedDB chứa bản nháp gốc, phiếu, phạm vi tenant/user/branch, trạng thái, số lần thử, lần thử tiếp và lỗi. Transaction readwrite `durability: strict` hoàn tất trước UI thành công. Chỉ sửa trạng thái/phản hồi; không viết lại UUID, token giá hoặc cờ offline khi gửi lại.

| Trạng thái | Ý nghĩa | Chuyển tiếp |
|---|---|---|
| `pending` | Chưa có xác nhận thành công | Gửi lại nguyên bản; mạng/5xx giữ lại. |
| `synced` | Máy chủ đã trả phiếu | Có thể dọn bản lưu cũ sau thời gian giữ, bản trung tâm vẫn còn. |
| `review` | Lỗi nghiệp vụ không nên retry vô hạn | Hiện chi tiết; thử lại chủ động hoặc quản lý đối soát; không tự xóa. |

Web Locks hạn chế hai tab cùng gửi; UUID/hash phía server vẫn là lớp quyết định. BroadcastChannel báo tab cùng profile cập nhật. Đơn của tài khoản A không bị gửi dưới phiên tài khoản B. Khi còn pending/review, giao diện chặn đăng xuất/đổi người bán để tránh thất lạc hàng đợi.

Lô mặc định 5 đơn để nằm dưới giới hạn JSON 1 MiB cả với token giá dài. API giới hạn 20 đơn/lô và 100 dòng/đơn. Retry có backoff tối đa khoảng một phút; nút đồng bộ chủ động được phép thử ngay. Chu kỳ 30 giây là cơ chế khôi phục, không phải SLA realtime.

## Đồng bộ khác với đồng thời

Không có kết nối giữa các máy offline, nên không thể biết tồn khả dụng toàn chuỗi tại thời điểm đó. Thiết kế ưu tiên ghi nhận trung thực giao dịch đã thu tiền, cho phép tồn âm có cảnh báo; cần kiểm kê khi tất cả thiết bị gửi xong.

Giá HMAC là giá được server cấp, có hạn72h, gắn người bán/chi nhánh. Giá được chấp nhận trong thời hạn dù quản lý vừa đổi giá mới để không tự sửa số tiền đã thu offline. Sau hạn, quản lý xác thực riêng và ký duyệt nghiệp vụ; HMAC vẫn phải hợp lệ.

Sửa sản phẩm, chuyển bếp, hủy đơn dùng optimistic concurrency `expectedVersion`. API 409 yêu cầu tải lại; không âm thầm ghi đè thay đổi của người khác. Điều chỉnh kho dùng operation UUID bền vững trên máy cho cùng yêu cầu chưa nhận xác nhận.

## Cache phiên bản

Vite chèn danh sách asset có hash vào `sw.js`. Worker cache HTML và bundle cùng phiên bản, bỏ qua toàn bộ `/api/`. Bản cập nhật worker chờ đóng các cửa sổ cũ trước khi kích hoạt, tránh đang bán bằng HTML một phiên bản và JS một phiên bản khác. API thay đổi cần giữ tương thích với các client offline còn hoạt động; không xóa trường/API cũ ngay khi phát hành.

## Ranh giới đã chủ động giữ

- Báo cáo ngày theo ngày máy chủ nhận; có cả `created_at` gốc để mở rộng báo cáo ngày bán sau này.
- Không có gateway thanh toán, máy in trực tiếp hoặc hóa đơn điện tử. Giao diện không báo tự động thu ngân hàng.
- Bếp nhận sau thanh toán và sau sync; chưa có nhiều lượt gọi thêm trên cùng bill mở.
- Catalog tải full phù hợp menu quy mô vừa. Với hàng chục nghìn SKU cần thêm phân trang/delta sync/tìm kiếm server.
- Một PostgreSQL tập trung cần backup, WAL/PITR, HA theo yêu cầu vận hành thực; Compose không tự trở thành hệ thống HA.
