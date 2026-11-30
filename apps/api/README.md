# POS AU API — ghi chú vận hành

## Cấu hình

| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL. Dùng tài khoản riêng cho ứng dụng. |
| `APP_SECRET` | Ít nhất 32 ký tự ngẫu nhiên; khóa HMAC bảng giá. Giữ ổn định để đơn offline cũ còn xác minh được. |
| `PORT` | Mặc định `3100`. |
| `APP_ORIGIN` | Origin của trình duyệt, ví dụ `https://pos.example.vn`; mặc định `http://localhost:3100`. |
| `COOKIE_SECURE` | `true` với HTTPS; `false` chỉ khi thử localhost. Production mặc định `true`. |
| `WEB_DIST` | Đường dẫn tuyệt đối tới `apps/web/dist`; mặc định `../web/dist` tính từ thư mục `apps/api`. |
| `TRUST_PROXY_HOPS` | Chỉ cấu hình đúng số reverse proxy đáng tin cậy; mặc định không tin proxy. |

`npm run db:migrate -w @pos/api` áp dụng SQL migration có khóa chống chạy đồng thời. `npm run db:seed -w @pos/api` tạo dữ liệu minh họa, không xóa dữ liệu hiện có. Không tự seed khi API khởi động. Các tài khoản seed nằm trong README chính; phải thay mật khẩu hoặc vô hiệu hóa trước khi dùng thật.

## Tạo công ty và mở thêm chi nhánh

CLI chạy trên máy chủ có quyền truy cập PostgreSQL; đây là công cụ quản trị hệ thống, không mở ra Internet. Tên trường tùy chọn có dấu gạch ngang. Dùng giá trị UUID thực trả về từ lệnh trước.

```bash
# Đặt USER_PASSWORD bằng cơ chế secret của máy chủ, không ghi trong mã nguồn.
# Trên Linux có thể nhập kín: read -rs USER_PASSWORD; export USER_PASSWORD
npm run admin -w @pos/api -- create-tenant --name "Công ty của tôi" --admin-email "admin@example.vn" --admin-name "Quản trị" --currency AUD
npm run admin -w @pos/api -- add-branch --tenant-id TENANT_UUID --code CN01 --name "Chi nhánh 1" --address "Địa chỉ" --tables 12
npm run admin -w @pos/api -- add-user --tenant-id TENANT_UUID --email "thungan@example.vn" --name "Thu ngân" --role cashier --branch-ids BRANCH_UUID
npm run admin -w @pos/api -- grant-branch --user-id USER_UUID --branch-id BRANCH_UUID
npm run admin -w @pos/api -- set-password --user-id USER_UUID
npm run admin -w @pos/api -- disable-user --user-id USER_UUID
```

- `create-tenant --currency AUD` tạo doanh nghiệp dùng cent AUD; `AUD` là mặc định nếu bỏ tùy chọn. `--currency VND` chỉ dùng khi chủ động cần đơn vị VND. Không có lệnh đổi tiền tệ cho doanh nghiệp đang có giao dịch.
- `create-tenant`, `add-user`, `set-password` đọc mật khẩu từ `USER_PASSWORD`, tối thiểu 12 ký tự; không xuất mật khẩu ra log.
- `add-branch` tạo tồn đầu bằng 0 cho danh mục có sẵn, tạo số bàn từ 0 đến 200, cấp chi nhánh cho các quản trị viên cùng công ty. Các vai trò khác cần `grant-branch` rõ ràng.
- `add-user --branch-ids` nhận nhiều UUID phân cách bằng dấu phẩy; quyền phải thuộc cùng công ty. Không giới hạn hệ thống ở 2 chi nhánh mẫu.
- `set-password` và `disable-user` thu hồi mọi phiên hiện tại của người dùng.
- Khóa ngoại ghép ngăn gán nhân viên, sản phẩm hoặc bàn sang công ty/chi nhánh khác.

## Quy tắc tiền và đồng bộ

Doanh nghiệp mới mặc định **AUD**. Giá, tiền khách đưa, tiền thừa và tổng tiền đều lưu bằng **số nguyên cent**: `350` = AUD 3.50, `1050` = AUD 10.50. API không nhận số tiền dạng `3.50`; giao diện chuyển từ số tiền người dùng nhập sang cent. Doanh nghiệp VND cũ giữ số nguyên đồng. Giá chưa bao gồm thuế. Thuế khai báo bằng basis point: `800` tương đương 8%; dữ liệu mẫu dùng `0`. Thuế mỗi dòng được làm tròn số nguyên trước khi cộng tổng. Đây là cấu hình nghiệp vụ, không phải xác định nghĩa vụ thuế của doanh nghiệp.

Bảng giá có chữ ký HMAC, ràng buộc tài khoản, công ty, chi nhánh, sản phẩm, phiên bản, tiền tệ, giá và thuế; thời hạn 72 giờ. API kiểm tra chữ ký và tự tính tiền. Đơn đã được ghi nhận được trả lại theo UUID + hash nội dung trước khi kiểm tra hạn bảng giá, nên retry không trừ kho lần hai. Nội dung retry phải giống nguyên bản, gồm cả `offline`, `createdAt`, `cashReceived`, `currency` nếu có, và token giá. Draft/quote cũ không có `currency` được hiểu là VND; không được tự thêm trường vào đơn đã lưu vì sẽ đổi hash. Đơn AUD mới phải ghi `currency: "AUD"`; API từ chối draft hoặc quote khác tiền tệ với doanh nghiệp.

Các giao dịch đơn hàng, dòng món, tồn kho, nhật ký kho và nhật ký kiểm toán cùng nằm trong một transaction. Tồn kho bị khóa theo thứ tự mã sản phẩm. Tồn âm được cho phép và cảnh báo để không làm mất đơn đã thu tiền offline; cần đối soát sau khi mọi máy đồng bộ.

### Nâng cấp dữ liệu VND từ v1.0/v1.1

Migration `002_currency_print_settings.sql` đánh dấu các doanh nghiệp và đơn có sẵn là **VND**, giữ nguyên giá trị, nội dung ký và hash. Sau migration, doanh nghiệp tạo mới mặc định **AUD**. Seed chạy lại không sửa giá hoặc lịch sử sẵn có; menu mẫu AUD mới có giá cent, ví dụ 350 = AUD 3.50.

Để bắt đầu kinh doanh bằng AUD sau một hệ thống VND đã có dữ liệu: đồng bộ/đối soát hết đơn cũ, giữ doanh nghiệp VND để tra cứu, tạo doanh nghiệp AUD mới bằng CLI rồi nhập danh mục với **bảng giá AUD đã được phê duyệt** và số dư tồn đầu. Email tài khoản mới phải khác email đang tồn tại. Không dùng SQL đổi `tenants.currency` và không thay nhãn VND thành AUD trên dữ liệu cũ. Phiên bản này không thực hiện quy đổi tỷ giá hoặc chuyển sổ kế toán tự động.

### Cấu hình phiếu in và tuyến món

- `GET /api/branches/:id/print-settings`: tài khoản có quyền chi nhánh đọc mẫu và tuyến món; giá trị mặc định chưa lưu có `version: 0`.
- `PUT /api/branches/:id/print-settings`: quản lý/admin có quyền chi nhánh gửi `{ expectedVersion, template, routing }`; phiên bản tăng sau mỗi lần lưu, lỗi 409 nếu máy khác đã sửa.
- `template`: tên doanh nghiệp, địa chỉ, điện thoại, số đăng ký thuế tự khai báo, đầu/cuối phiếu, logo PNG/JPEG nhúng, các công tắc hiển thị và cỡ chữ 10–18. Logo giới hạn khoảng 150 KB sau giải mã; không nhận SVG hoặc URL từ xa.
- `routing`: ánh xạ UUID sản phẩm sang `bar`, `kitchen` hoặc `none`. API kiểm tra mọi sản phẩm thuộc cùng doanh nghiệp; không lưu tên hiển thị thay UUID.
- Thiết bị đích, tên hàng đợi Windows/macOS/Linux, khổ giấy, địa chỉ IP/cổng máy in là cấu hình cục bộ của máy bán hàng. Mẫu và tuyến món lưu PostgreSQL theo chi nhánh, được trả trong bootstrap để cache offline.
- Lưu cấu hình ghi audit và phát `settings.changed` sau commit. Cấu hình mẫu cần kết nối máy chủ khi lưu.

API trả lỗi theo `Accept-Language`, mặc định **English** nếu không có lựa chọn hỗ trợ. `messageKey` luôn giữ khóa gốc ổn định cho giao diện.

### Đối soát đơn quá hạn

`POST /api/orders/reconcile` yêu cầu phiên đăng nhập của thu ngân gốc và body:

```json
{
  "draft": "OrderDraft nguyên bản, không sửa nội dung",
  "managerEmail": "manager@example.vn",
  "managerPassword": "Nhập tại thời điểm duyệt",
  "reason": "Lý do đối soát đơn đã thu tiền"
}
```

`draft` thực tế phải là object theo `OrderDraft`, không phải chuỗi minh họa trên. Hệ thống xác thực lại quản lý/admin còn hoạt động, cùng công ty, có quyền chi nhánh; không đổi phiên thu ngân. Chỉ bỏ điều kiện *đã quá hạn tại thời điểm nhận*: chữ ký, tài khoản, chi nhánh, giá, số lượng, số tiền và thời gian tạo nằm trong cửa sổ bảng giá vẫn được kiểm tra. Ghi `order.reconcile` trong `audit_logs` với người duyệt, thu ngân gốc và lý do. Không lưu mật khẩu quản lý. Cùng UUID tiếp tục bảo đảm chống trùng.

Sai chữ ký, thiếu tiền, dữ liệu bị thay hoặc sai tài khoản không được hợp thức hóa bằng duyệt quá hạn; xuất bản sao và kiểm tra nghiệp vụ. Không sửa/xóa bản ghi gốc chỉ để ép đồng bộ.

## Truy vấn và cập nhật

- `/api/kitchen` có hàng đợi riêng: chỉ đơn đang phục vụ, xếp đơn cũ trước, tối đa 100 đơn/trang và cursor để tải tiếp; không phụ thuộc 50 đơn gần nhất trong lịch sử.
- `/api/orders` dùng phân trang keyset, tối đa 100 đơn/trang. Cursor giữ độ chính xác microsecond của PostgreSQL.
- Dashboard tính các đơn *đã đồng bộ/ghi nhận máy chủ trong ngày* theo `received_at`, múi giờ `Asia/Ho_Chi_Minh`; loại đơn đã hủy. Đơn offline của ngày trước ghi nhận hôm nay sẽ vào doanh thu đã đồng bộ hôm nay. Chưa phải sổ kế toán chốt kỳ.
- Sửa món, chuyển bếp và hủy đơn dùng `expectedVersion`; trả 409 khi máy khác đã sửa.
- Điều chỉnh tồn có `operationId`; retry nguyên yêu cầu và cùng UUID để tránh ghi nhận hai lần.
- SSE chỉ gửi tín hiệu thay đổi nhỏ; dữ liệu được tải lại từ API có phân quyền. PostgreSQL `LISTEN/NOTIFY` chuyển tín hiệu giữa nhiều API replica sau commit. Trình duyệt phải refresh định kỳ để bù khoảng gián đoạn notification.
- SSE kiểm tra phiên/nhân viên/quyền chi nhánh định kỳ 15 giây, kiểm tra hết hạn trước mỗi notification. Reverse proxy cần tắt buffering với `/api/events`, tăng read timeout; không cache `/api/*`.

## Phạm vi bảo mật và vận hành

Session là cookie HttpOnly/SameSite Strict; database lưu hash token thay vì token gốc. API ghi cần `X-POS-Request: 1` và đúng `Origin` khi trình duyệt gửi. Mật khẩu dùng scrypt có salt. Login và duyệt quản lý có giới hạn thử sai. Câu SQL dùng tham số. Chưa dùng Redis cho rate limit: khi nhiều API replica, cấu hình thêm giới hạn ở gateway dùng chung.

Ứng dụng dùng một database PostgreSQL chung, tối đa 20 connection/API replica và thêm một connection LISTEN. Cần tính tổng pool theo `max_connections`. Không đặt kết nối LISTEN sau transaction-pooling PgBouncer; dùng direct/session pooling. Backup/WAL/restore, TLS, secret rotation có kế hoạch và giám sát phải cấu hình trên hạ tầng thực tế.

Đổi `APP_SECRET` tức thời làm token giá offline cũ không còn xác minh được; thực hiện bảo trì sau khi các máy đã đồng bộ, hoặc bổ sung keyring/versioned signing keys trước khi cần xoay khóa không gián đoạn.
