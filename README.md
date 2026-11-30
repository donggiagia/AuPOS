> **POS AU pilot, handoff 28/11/2026.** Bản dùng để phát triển và kiểm thử với dữ liệu mẫu. Baseline còn lỗi TypeScript ở KDS và kiểm thử Chromium ở bước đăng nhập. Giữ `ENABLE_KIOSK_PILOT_CASH=false` và chỉ chạy migration trên database dùng thử.

> **TRIEN KHAI VPS:** xem [README-VPS-CYBERPANEL.md](README-VPS-CYBERPANEL.md) va [deploy/README.md](deploy/README.md). Bo dong goi 1.3.0-deploy bao gom PostgreSQL 17 va pgAdmin 4 (chi bat khi quan tri), khong lam thay doi ma nghiep vu POS 1.2.4.

# POS AU v1.2 — AUD, English mặc định, máy in nhiệt 80/50 mm

Bộ mã nguồn front-end + back-end có thể tự triển khai. Giao diện **English mặc định, tiếng Việt và tiếng Trung giản thể** dành cho quán cà phê/đồ ăn nhanh, hỗ trợ bán mang về và gắn số bàn. Luồng hiện tại **thu tiền → lưu đơn → in phiếu theo khu vực**; màn hình bếp trên thiết bị khác nhận đơn sau khi đồng bộ lên máy chủ.

Tham khảo phạm vi nghiệp vụ được [CUKCUK giới thiệu](https://www.cukcuk.com/): bán hàng, bếp/bar, tồn kho, quản lý chuỗi và báo cáo. POS AU là một triển khai riêng; không sao chép mã nguồn hay sử dụng dịch vụ của CUKCUK.

## Mới trong v1.2

- **AUD mặc định** cho doanh nghiệp mới; nhập giá theo dollar, lưu và tính bằng cent nguyên. Ví dụ nhập `3.50` thì API/database lưu `350`. Doanh nghiệp VND đã có dữ liệu được giữ nguyên VND khi nâng cấp.
- **Settings / Cài đặt**: mẫu phiếu theo chi nhánh, logo, thông tin cửa hàng, đầu/cuối phiếu, cỡ chữ, các trường hiển thị và bản xem trước trực tiếp.
- Ba khu vực máy in **thu ngân, pha chế, nhà bếp**; chọn riêng khổ **80 mm / 50 mm**, vùng nội dung, số bản và cắt giấy nếu máy hỗ trợ.
- **QZ Tray** kết nối máy in đã cài driver qua USB/LAN/Wi-Fi; hoặc gửi ESC/POS raster trực tiếp tới IP nội bộ. Có chế độ hộp thoại in trình duyệt. QZ giữ hộp thoại cấp phép thông thường, chưa kèm thiết lập chứng thư để in im lặng.
- Phân món đến pha chế/bếp theo UUID sản phẩm. Phiếu thu ngân có đủ món/tiền; phiếu chuẩn bị chỉ có món được phân, số lượng và ghi chú.
- Lưu lệnh in trước khi gửi, ngăn gửi trùng bản gốc trên cùng thiết bị; kết quả chưa rõ cần kiểm tra/thử lại thủ công; bản in bổ sung có dấu `REPRINT`.
- Hướng dẫn đầy đủ: [HTML đọc offline](docs/HUONG-DAN-POS-AU-v1.2.html). Kiểm chứng bản mới: [docs/QA-v1.2.md](docs/QA-v1.2.md).

## Đa ngôn ngữ và thị trường (v1.7 addendum)

| Ngôn ngữ | Mã | Tùy chọn hiển thị |
|---|---|---|
| Tiếng Việt | `vi` | Tiếng Việt |
| Tiếng Anh | `en` | English |
| Tiếng Trung giản thể | `zh-CN` | 简体中文 |

- Chọn ngôn ngữ ở màn hình đăng nhập hoặc thanh công cụ phía trên khi đang sử dụng.
- Đổi ngay nhãn, nút, thông báo, các màn hình quản lý và phiếu in; giữ giỏ hàng, thông tin đang nhập, phiên đăng nhập và hàng đợi offline.
- Ghi nhớ lựa chọn trên trình duyệt; mặc định **English** nếu chưa chọn. Lựa chọn tiếng Việt/Trung đã lưu được giữ lại. Nếu trình duyệt chặn lưu trữ, lựa chọn vẫn dùng được trong phiên hiện tại.
- EN/VI/Trung giản thể có bộ câu chữ sẵn có; thêm **61 lựa chọn ngôn ngữ/vùng và cờ PNG offline**. Các ngôn ngữ mới là **Preview**, chưa được dịch đầy đủ. Khi chọn, các nội dung đã dịch sẽ thay đổi ngay, phần thiếu trở về tiếng Anh. Không phụ thuộc dịch vụ dịch trực tuyến để đổi ngôn ngữ.
- API nhận `Accept-Language`, trả thông báo đúng ngôn ngữ và giữ `messageKey` chuẩn để lỗi đang lưu trên máy đổi theo giao diện.
- Định dạng ngày/số theo ngôn ngữ; tiền theo doanh nghiệp/đơn (**AUD mới, VND cũ**), không tự quy đổi tỷ giá. Múi giờ kinh doanh vẫn là `Asia/Ho_Chi_Minh`; chọn AUD không tự đổi múi giờ. Tên món, SKU, tên chi nhánh/khách và ghi chú giữ nguyên dữ liệu gốc.

Nâng cấp từ v1.0/v1.1: đồng bộ đơn chờ, sao lưu database, giữ `.env` và volume, thay mã nguồn rồi chạy `docker compose up -d --build --wait`. Migration `002_currency_print_settings.sql` tự bổ sung tiền tệ và cấu hình in, giữ lịch sử VND nguyên giá trị. Đóng tab POS cũ rồi mở lại để nhận giao diện mới; không xóa dữ liệu trình duyệt. Muốn mở sổ bán AUD từ hệ thống VND: tạo doanh nghiệp AUD mới và nhập bảng giá/tồn đầu được duyệt; không đổi nhãn tiền tệ của sổ cũ. Chi tiết trong [apps/api/README.md](apps/api/README.md).

## 1. Những gì đã có

| Nhóm | Chức năng đã lập trình |
|---|---|
| Bán hàng | Tìm tên/mã SKU có bỏ dấu, lọc nhóm, giỏ hàng, số lượng, mang về/tại bàn, ghi chú, khách hàng, tiền mặt/thẻ/chuyển khoản, tiền thừa, in phiếu 80/50 mm. |
| Cài đặt máy in | Mẫu phiếu và phân khu món theo chi nhánh; chọn máy in theo thiết bị; QZ/driver USB/LAN/Wi-Fi, ESC/POS IP, xem trước, test và hàng đợi in. |
| Nhiều chi nhánh | PostgreSQL tập trung; danh mục chung trong doanh nghiệp; tồn kho, bàn, đơn hàng và quyền người dùng theo chi nhánh. CLI mở thêm doanh nghiệp/chi nhánh/tài khoản. |
| Offline | Service Worker giữ giao diện; IndexedDB giữ bảng giá và hàng đợi đơn; vẫn bán tiền mặt và mở lại ứng dụng đã tải trước. |
| Đồng bộ | UUID từng đơn, gửi lại nguyên nội dung, chống ghi trùng; retry khi có mạng/mở lại cửa sổ/định kỳ; giữ đơn lỗi để kiểm tra. |
| Phê duyệt ngoại lệ | Quản lý nhập tài khoản riêng để duyệt đơn quá hạn bảng giá, không thay phiên thu ngân; nhật ký lưu người duyệt và lý do. |
| Cập nhật tức thì | SSE + PostgreSQL LISTEN/NOTIFY giữa các API replica; tải bù định kỳ 30 giây. |
| Bếp/pha chế | Hàng đợi riêng, ưu tiên đơn cũ; Mới → Đang làm → Sẵn sàng → Đã phục vụ; không bị mất phiếu do giới hạn lịch sử 50 đơn. |
| Kho và danh mục | Thêm/sửa/ngừng kinh doanh món; điều chỉnh tồn có lý do; nhật ký nhập/xuất; cảnh báo tồn âm/thấp; chống lặp thao tác kho. |
| Đơn và báo cáo | Lịch sử phân trang, tìm trong các trang đã tải, phiếu bán hàng, hủy có lý do; doanh thu đã ghi nhận hôm nay, thanh toán, món bán chạy, chi nhánh. |
| Bảo vệ dữ liệu | Cookie HttpOnly, mật khẩu scrypt, kiểm tra quyền tại API, chữ ký giá HMAC, SQL tham số hóa, transaction/row lock và kiểm tra phiên bản. |

Đây là phiên bản chạy được của các nghiệp vụ trên. Chưa bao gồm toàn bộ tính năng thương mại của CUKCUK: gọi món trước trả tiền, tách/gộp bàn, công thức nguyên liệu/BOM, mua hàng/chuyển kho, khuyến mãi/phân hạng thành viên, ca tiền mặt, công nợ, hoàn tiền một phần, hóa đơn điện tử hoặc tích hợp ngân hàng. Máy in cần nghiệm thu đúng model, driver và khổ giấy; không có cam kết tương thích mọi thiết bị.

## 2. Chạy thử nhanh trên Windows

1. Cài và mở **Docker Desktop** (Linux containers, Docker Engine + Compose v2), bảo đảm Docker đang hoạt động.
2. Giải nén cả thư mục `pos-au`, không mở riêng `index.html`.
3. Chạy `CHAY-THU-WINDOWS.cmd`.
4. Lần đầu tải image và thư viện cần Internet. Khi hoàn tất, mở **http://localhost:3100**.

Tệp lệnh sẽ tự tạo `.env` với khóa ngẫu nhiên, dựng API/giao diện/PostgreSQL và cài dữ liệu mẫu. Nếu `.env` đã có, cấu hình hiện tại được giữ nguyên. Dữ liệu database nằm trong Docker volume, còn sau khi khởi động lại.

| Tài khoản mẫu | Mật khẩu | Quyền |
|---|---|---|
| `admin@posau.local` | `PosAuDemo!2026` | Quản trị, cả 2 chi nhánh |
| `manager@posau.local` | `ManagerDemo!2026` | Quản lý theo chi nhánh được cấp |
| `cashier@posau.local` | `CashierDemo!2026` | Thu ngân chi nhánh đầu tiên |

Tài khoản trên chỉ được tạo khi chạy seed minh họa. Không dùng dữ liệu/tài khoản mẫu cho vận hành thật. Có thể tạo môi trường thật riêng với `SEED_DEMO=false` và cấp tài khoản qua CLI.

### Linux/macOS hoặc máy có Node.js

Yêu cầu **Node.js 22.12+**, Docker/Compose:

```bash
node scripts/setup.mjs --demo
docker compose up -d --build --wait
```

```bash
# Xem trạng thái / log
docker compose ps
docker compose logs --tail=100 app

# Dừng, vẫn giữ dữ liệu
docker compose down
```

Không dùng `docker compose down -v` nếu còn cần dữ liệu: tùy chọn `-v` xóa volume PostgreSQL.

## 3. Dùng nhiều chi nhánh thật

Các thiết bị truy cập **cùng một tên miền HTTPS** của máy chủ tập trung. Máy bán hàng không kết nối trực tiếp PostgreSQL. `localhost` trong cách chạy thử chỉ truy cập trên chính máy cài đặt.

| Thành phần | Thiết lập |
|---|---|
| Máy chủ | VPS/server có Docker; API + frontend cùng origin; PostgreSQL không công khai cổng ra Internet. |
| Tên miền | Ví dụ `https://pos.tencongty.vn`; cấu hình DNS và chứng chỉ TLS. |
| `.env` | `APP_ORIGIN=https://pos.tencongty.vn`, `COOKIE_SECURE=true`, `SEED_DEMO=false`. |
| Reverse proxy | Mẫu `scripts/nginx.example.conf`; tắt buffering SSE, chuyển tiếp đúng origin, timeout phù hợp. |
| Quyền | Tạo từng thu ngân/quản lý và chỉ cấp các chi nhánh cần thiết. |
| Thiết bị | Mỗi trình duyệt tải danh mục chi nhánh khi còn mạng; mở trang hoặc cài PWA để dùng. |

Service Worker/offline cần **HTTPS**, ngoại lệ cho `http://localhost` khi phát triển. Truy cập `http://192.168...` qua LAN thông thường không đủ điều kiện cho offline; triển khai tên miền HTTPS hoặc proxy HTTPS nội bộ.

### Tạo môi trường và mở thêm chi nhánh

CLI có quyền quản trị database, chỉ chạy trên máy chủ. Trên Linux/bash, nhập mật khẩu kín rồi chuyển vào container; dùng UUID thực do các lệnh trả về:

```bash
read -rs USER_PASSWORD
export USER_PASSWORD

docker compose exec -e USER_PASSWORD app npm run admin -w @pos/api -- create-tenant --name "Doanh nghiệp của tôi" --admin-email "admin@example.vn" --admin-name "Quản trị"

docker compose exec app npm run admin -w @pos/api -- add-branch --tenant-id TENANT_UUID --code CN01 --name "Chi nhánh 1" --address "Địa chỉ chi nhánh" --tables 12

docker compose exec -e USER_PASSWORD app npm run admin -w @pos/api -- add-user --tenant-id TENANT_UUID --email "thungan@example.vn" --name "Thu ngân 1" --role cashier --branch-ids BRANCH_UUID

unset USER_PASSWORD
```

Mỗi lệnh tạo tài khoản cần mật khẩu riêng; nhập lại biến trước khi tạo người tiếp theo. Mật khẩu tối thiểu 12 ký tự. Thêm chi nhánh không phải sửa mã nguồn. Chi tiết cấp quyền, đổi mật khẩu và vô hiệu hóa tại [apps/api/README.md](apps/api/README.md).

## 4. Offline hoạt động thế nào?

1. **Khi có mạng:** đăng nhập, chọn chi nhánh; tải giao diện, danh mục, chữ ký bảng giá và thời hạn 72 giờ. Chỉ báo “Sẵn sàng bán ngoại tuyến” xuất hiện sau khi giao diện và dữ liệu đã sẵn sàng.
2. **Khi mất mạng:** tạo đơn tiền mặt. Ứng dụng ghi cả nội dung đơn và phiếu vào IndexedDB trước khi thông báo thành công. Phiếu hiện “CHỜ ĐỒNG BỘ”, mã tạm được ánh xạ về cùng UUID đơn.
3. **Khi có mạng lại:** gửi các đơn chờ theo lô nhỏ; API xác thực quyền và chữ ký, tự tính tiền, ghi đơn + kho + audit trong một transaction.
4. **Nếu mất phản hồi:** máy gửi lại đúng UUID và nội dung; máy chủ trả phiếu đã có, không cộng doanh thu/trừ kho lặp.
5. **Nếu cần xử lý:** đơn giữ nguyên trong mục Đồng bộ. Quản lý có thể phê duyệt bảng giá hết hạn với mật khẩu riêng và lý do. Chữ ký bị sửa hoặc sai tiền không thể bỏ qua bằng bước duyệt này.

| Tình huống | Hành vi |
|---|---|
| Đóng/mở lại cùng trình duyệt khi offline | Có thể tiếp tục nếu giao diện và danh mục đã được tải trước, chưa quá hạn. Đơn đã thu tiền giữ trong IndexedDB. |
| Đăng nhập lần đầu khi offline | Không hỗ trợ; cần xác thực và nạp dữ liệu lần đầu qua mạng. |
| Đổi sang chi nhánh chưa nạp trên máy | Cần kết nối để tải danh mục/quyền/bàn. |
| Bảng giá quá 72 giờ | Không tạo thêm đơn offline; đơn đã tạo trong thời hạn nhưng gửi muộn được giữ để quản lý duyệt. |
| Phiên hết hạn | Yêu cầu đăng nhập lại đúng tài khoản; giữ nguyên đơn chờ. |
| Nhiều máy đều offline | Mỗi máy bán độc lập; chưa biết đơn/tồn/bếp của máy khác. Tồn hiển thị là ước tính. |
| Tồn âm khi các máy đồng bộ | Vẫn ghi nhận đơn đã thu tiền, cảnh báo để kiểm kê/đối soát. |
| Máy offline gửi bếp | Bếp trên thiết bị khác chỉ nhận khi đơn lên máy chủ. Cần quy trình gọi món/in phiếu tại quầy lúc mất mạng. |
| Đổi máy/xóa dữ liệu trình duyệt | Có nguy cơ mất dữ liệu chưa lên máy chủ; xuất bản sao JSON và đối soát trước. Bản sao dành cho kiểm tra/khôi phục có kiểm soát, chưa có chức năng nhập tự do trên UI. |

Đồng bộ chạy khi ứng dụng đang mở, trở lại foreground, có sự kiện có mạng và theo chu kỳ 30 giây. Không cam kết tự chạy sau khi đã đóng toàn bộ trình duyệt. Giỏ hàng **chưa thanh toán** hiện ở bộ nhớ giao diện; tải lại trang sẽ xóa giỏ chưa thanh toán, không xóa đơn đã lưu.

## 5. Cập nhật tức thì và truy xuất

- Giao diện thêm món, tính tiền, thay đổi số lượng ngay tại máy.
- Ghi online trả kết quả sau commit PostgreSQL; `LISTEN/NOTIFY` báo thay đổi cho các API replica, SSE báo các trình duyệt của đúng chi nhánh để nạp dữ liệu mới.
- Dữ liệu sự kiện chỉ là tín hiệu nhỏ; dữ liệu nghiệp vụ vẫn qua API có kiểm tra quyền. Tải bù 30 giây xử lý khoảng mất kết nối sự kiện.
- Truy vấn đơn dùng **keyset pagination**, có index công ty/chi nhánh/thời gian/mã. Bếp có index và hàng đợi riêng.
- Kho khóa dòng theo thứ tự sản phẩm, giảm nguy cơ deadlock; sửa món/bếp/hủy dùng `expectedVersion` để phát hiện người khác vừa sửa.
- PostgreSQL pool 20 kết nối/API và một kết nối LISTEN riêng; phải tính tổng pool theo số replica. Không đặt LISTEN sau PgBouncer transaction pooling.

Chưa có benchmark tải lớn hoặc cam kết thời gian phản hồi/số máy tối đa. Khi triển khai cần đo với quy mô menu, số hóa đơn, thiết bị và mạng thực tế. Bản hiện tại tải toàn bộ danh mục của doanh nghiệp cho chi nhánh; nếu danh mục hàng chục nghìn mã, bổ sung đồng bộ danh mục theo trang và tìm kiếm server.

## 6. Quy ước nghiệp vụ

- Tiền AUD lưu bằng **cent nguyên**; doanh nghiệp VND cũ dùng đồng nguyên. Đơn giá chưa thuế; thuế mỗi dòng làm tròn trước khi cộng. `taxBps=800` là 8%, dữ liệu mẫu bằng 0. Chưa có làm tròn tiền mặt tới 5 cent tự động. Cấu hình thuế theo thực tế của đơn vị sử dụng.
- Dashboard hiện tại là **doanh thu đã ghi nhận trên máy chủ trong ngày Việt Nam**, dùng `received_at`, loại đơn đã hủy. Đơn offline hôm trước đồng bộ hôm nay nằm trong số đã ghi nhận hôm nay; chưa phải báo cáo kế toán/chốt kỳ theo ngày bán.
- Thanh toán thẻ/chuyển khoản là **ghi nhận đã thu tiền do nhân viên xác nhận**, chưa có kết nối ngân hàng hoặc thanh toán trực tuyến.
- Phiếu in là **phiếu bán hàng**, chưa phải hóa đơn điện tử.
- Kho theo số lượng thành phẩm/món, không tự trừ nguyên liệu theo định lượng pha chế.
- Vai trò quản lý hiện có thể sửa thực đơn chung trong doanh nghiệp; phân quyền chi nhánh áp dụng cho đơn, tồn, bảng giá và báo cáo. Nếu cần quản lý thực đơn riêng từng chi nhánh, mở rộng mô hình giá/quyền.

## 7. Cấu trúc bộ mã

| Đường dẫn | Nội dung |
|---|---|
| `apps/web/src/App.tsx` | 8 màn hình POS; giao diện/modal/phiếu in. |
| `apps/web/src/components/PrintSettings.tsx`, `apps/web/src/printing/` | Cài đặt in, kết xuất Canvas, QZ và hàng đợi IndexedDB. |
| `apps/web/src/lib/` | API, tiền, IndexedDB, outbox, hook điều phối online/offline/realtime. |
| `apps/web/public/sw.js` | Cache giao diện; không cache API; Vite điền hash/assets lúc build. |
| `apps/api/src/` | Auth, nghiệp vụ, API, SSE, CLI, migration/seed. |
| `apps/api/migrations/` | Schema PostgreSQL, constraints, indexes. |
| `packages/shared/src/types.ts` | Hợp đồng kiểu dữ liệu front-end/back-end. |
| `tests/` | Kiểm thử tích hợp PostgreSQL, nhiều API và kịch bản trình duyệt. |
| `compose.yaml`, `Dockerfile`, `scripts/` | Cài đặt, HTTPS proxy, sao lưu và khởi động. |
| `docs/` | Kiến trúc, API, vận hành và kiểm chứng. |

## 8. Phát triển và kiểm thử

Nếu không dùng Docker: cần PostgreSQL 17 riêng, Node.js 22.12+, điền `DATABASE_URL` và khóa thật trong `.env`.

```bash
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Mở http://localhost:5173 khi phát triển. Script dev đặt origin phù hợp cho API3100. Service Worker chỉ bật ở bản build để tránh cache mã đang sửa. Kiểm tra offline bằng bản build/Compose:

```bash
npm run typecheck
npm test
npm run build
npm start
```

`npm start` chạy API và phục vụ `apps/web/dist`, origin mặc định http://localhost:3100. API dùng `.env` ở thư mục gốc. PostgreSQL trong Compose không mở cổng host; muốn npm dev kết nối database Compose thì cấu hình một override cổng **loopback** hoặc dùng PostgreSQL phát triển riêng.

Kiểm thử tích hợp cần database dùng riêng, không chạy trên dữ liệu thật. [docs/QA.md](docs/QA.md) ghi chính xác các bước đã chạy, kết quả và phần chưa kiểm chứng. Kịch bản trình duyệt là `tests/browser.mjs`, có kiểm tra mất mạng, tải lại, đồng bộ và mất phản hồi sau commit.

## 9. Vận hành

Xem [docs/OPERATIONS.md](docs/OPERATIONS.md) trước khi triển khai nhiều chi nhánh: cấu hình HTTPS, backup/khôi phục, tài khoản, khóa ký, giám sát, nâng cấp và xử lý đơn chưa đồng bộ. Không xóa database/IndexedDB hoặc đổi khóa HMAC giữa ca khi còn đơn chờ.

## Tham khảo chính thức

- [CUKCUK — phạm vi chức năng F&B](https://www.cukcuk.com/).
- [PostgreSQL 17 — NOTIFY](https://www.postgresql.org/docs/17/sql-notify.html): tín hiệu trong transaction chỉ được chuyển sau commit.
- [MDN — Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API): cache ứng dụng và yêu cầu secure context.
- [MDN — IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API): lưu dữ liệu có cấu trúc tại trình duyệt.


## Windows PowerShell startup fix (v1.2.1)

The ZIP includes `CHAY-THU-WINDOWS.cmd` and a `.bat` alias both in the outer folder and `pos-au/`. From PowerShell in either folder run ` .\CHAY-THU-WINDOWS.cmd ` (the ` .\ ` prefix is important), or double-click the `.bat` in Explorer. The launcher locates Docker Desktop, starts it if found, checks Compose, creates `.env` only on first run, builds services, opens the browser, and prints diagnostics if it fails. Existing `.env` and database volume are preserved. Do not use `docker compose down -v` unless deliberately deleting data.

## Windows auto-repair v1.2.2 (Docker CLI missing)

On a 64-bit Windows 10/11 PC, double-click `SUA-LOI-DOCKER-VA-CHAY-POS.cmd` or run `./SUA-LOI-DOCKER-VA-CHAY-POS.cmd` from PowerShell (use `.\` instead of `./` if preferred). It detects Docker Desktop under both `%ProgramFiles%` and `%LOCALAPPDATA%`, installs Docker Desktop using `winget` if necessary, checks the WSL2 prerequisites, starts Docker and launches POS AU. Finish Docker's first-run dialogs or restart Windows if requested; then rerun the launcher. This is not a remote installation to the user's PC.

See `HUONG-DAN-CAI-DOCKER.txt`. No database reset is performed.

## Windows v1.2.4 RAM preflight fix

If Windows 10 reports 7.9 GiB usable RAM with an 8 GiB physical module, the
installer now verifies physical modules using `Win32_PhysicalMemory` rather
than rejecting the system on usable-memory rounding. See
`HUONG-DAN-SUA-LOI-RAM.txt`.

## POS AU quốc tế — phần bổ sung cho Claude Code
Xem `docs/handoff/19_GLOBAL_I18N_MARKETS.md` và `20_I18N_RELEASE_GATE.md`. Kiểm tra `npm run i18n:check`, xuất danh mục `npm run i18n:export`. Không quảng cáo bản preview là bản dịch hoàn chỉnh, không đổi tiền tệ/GST khi đổi ngôn ngữ hiển thị.
