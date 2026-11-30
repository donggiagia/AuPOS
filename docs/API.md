# API POS AU

Base URL cùng origin với giao diện: `/api`. JSON UTF-8, giới hạn request1MiB. Cookie `pos_session` HttpOnly. Yêu cầu ghi gửi `X-POS-Request: 1`; trình duyệt phải có Origin đúng `APP_ORIGIN`. Không bật CORS công khai.

| Method | Endpoint | Quyền / nội dung |
|---|---|---|
| GET | `/health` | Kiểm tra database; không cần đăng nhập. |
| POST | `/auth/login` | `{email,password}` → `{user,branches}` + session cookie. |
| GET | `/auth/me` | Phiên hiện tại + chi nhánh được phép. |
| POST | `/auth/logout` | Thu hồi phiên. |
| GET | `/bootstrap?branchId=UUID` | Snapshot danh mục/tồn/bàn, token giá, `offlineUntil`, `currency`, `printSettings`, user, branches. |
| GET | `/branches/UUID/print-settings` | Cấu hình mẫu phiếu/tuyến món của chi nhánh được cấp quyền. |
| PUT | `/branches/UUID/print-settings` | Quản lý/admin; `{expectedVersion,template,routing}`; trả cấu hình có version mới. |
| POST | `/orders` | `OrderDraft` → `{order,duplicate,stockWarnings}`. |
| POST | `/sync` | `{orders: OrderDraft[]}` → kết quả riêng từng đơn + serverTime. |
| POST | `/orders/reconcile` | `{draft,managerEmail,managerPassword,reason}`; giữ phiên thu ngân, duyệt bảng giá hết hạn. |
| GET | `/orders?branchId=UUID&limit=50&cursor=...` | `{orders,nextCursor}`, mới trước; tối đa100/trang. |
| GET | `/orders/UUID` | Một đơn sau kiểm tra quyền chi nhánh. |
| GET | `/kitchen?branchId=UUID&limit=100&cursor=...` | Hàng đợi chỉ đơn đang phục vụ, cũ trước, phân trang. |
| PATCH | `/orders/UUID/kitchen` | `{status,expectedVersion}`; chuyển đúng bước kế tiếp. |
| POST | `/orders/UUID/void` | Quản lý/admin; `{reason,expectedVersion}`; hoàn tồn một lần. |
| POST | `/products` | Quản lý/admin; `ProductInput`; tạo tồn0 tại các chi nhánh. |
| PATCH | `/products/UUID` | `ProductInput` + `expectedVersion`; danh mục chung tenant. |
| POST | `/inventory/adjust` | Quản lý/admin; `{branchId,productId,delta,reason,operationId}`. |
| GET | `/dashboard?branchId=UUID hoặc all` | Chỉ phạm vi được cấp; doanh thu đã ghi nhận hôm nay. |
| GET | `/events?branchId=UUID` | SSE `ready`/`change`; dùng cookie cùng origin. |

### Dữ liệu đơn

Kiểu dữ liệu chính xác ở `packages/shared/src/types.ts`; ví dụ cấu trúc dưới đây cần thay UUID/token bằng giá trị thật do bootstrap trả về:

```json
{
  "id": "UUID-MOI-CHO-DON",
  "deviceId": "UUID-CUA-THIET-BI",
  "branchId": "UUID-CHI-NHANH",
  "currency": "AUD",
  "createdAt": "2026-11-22T10:00:00.000Z",
  "serviceType": "takeaway",
  "tableId": null,
  "customerName": "Khách lẻ",
  "notes": "Ít đá",
  "paymentMethod": "cash",
  "cashReceived": 1000,
  "items": [{"productId": "UUID-MON", "quantity": 1, "quoteToken": "TOKEN-TU-BOOTSTRAP"}],
  "offline": true
}
```

Giá trị `cashReceived: 1000` là **AUD 10.00**. Mọi giá/tổng tiền AUD là cent nguyên. Máy chủ tính subtotal, tax, total/change từ token hợp lệ, có kiểm tra tiền tệ của doanh nghiệp/đơn/token. `offline` thể hiện nguồn lập đơn, không được dùng để bỏ qua xác thực. Retry luôn giữ toàn bộ object nguyên bản. Đơn/quote cũ thiếu `currency` được hiểu là VND, không tự thêm trường khi gửi lại vì sẽ thay hash.

### Lỗi

```json
{"error":{"code":"VERSION_CONFLICT","message":"This order was updated on another device. Please reload.","messageKey":"Đơn vừa được cập nhật ở máy khác. Vui lòng tải lại."}}
```

| HTTP | Xử lý client |
|---|---|
| 400 | Dữ liệu không hợp lệ; giữ đơn chờ để kiểm tra. |
| 401 | Đăng nhập lại; không xóa outbox. |
| 403 | Không đủ quyền/chữ ký/CSRF; hiển thị lỗi, không tự vượt quyền. |
| 409 | Xung đột UUID/nội dung/phiên bản; không đổi UUID để ép ghi lại cùng giao dịch. |
| 413 | Request quá lớn; giảm kích thước lô. |
| 429 | Quá nhiều lần thử xác thực; chờ rồi thử lại. |
| 5xx/mất mạng | Chưa biết chắc trạng thái ghi; gửi lại cùng UUID/nội dung. |

Kết quả `/sync` có `status: accepted|rejected`, `retryable`, `code`, `message`, `messageKey`. API nhận `Accept-Language`; mặc định English và trả `Content-Language`. Kiểm tra **từng phần tử** ngay cả khi HTTP 200; HTTP 200 chỉ nghĩa là máy chủ xử lý lô.
