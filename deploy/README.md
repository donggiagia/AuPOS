> **Handoff update 2026-11-28:** active source is `pos-au/` from this package; original ZIP name below is historical. DO NOT use old unzip commands verbatim. Deploy only in authorized staging after P0 blockers are resolved. Correct domain is `pos.example.com`, path `/home/example.com/pos` outside `public_html`. See `docs/handoff/10_OVH_CYBERPANEL_DEPLOYMENT.md`.

# CÀI ĐẶT POS AU TRÊN VPS CYBERPANEL — pos.example.com

Ngày đóng gói: 23/11/2026. Dành cho hệ Linux họ RHEL 8/AlmaLinux 8, CyberPanel 2.3, OpenLiteSpeed, Docker Engine 29.x + Compose 5.x, VPS RAM ~4 GB.

## 0. Kiến trúc

Browser/chi nhánh -> **HTTPS 443, `pos.example.com`** -> OpenLiteSpeed (CyberPanel) -> **127.0.0.1:3100** -> container Node.js/React POS AU -> container **PostgreSQL 17** (chỉ Docker network).

**pgAdmin 4** (quản trị PostgreSQL) là container riêng thuộc profile `admin`: VPS **127.0.0.1:5050**, chỉ truy cập qua **SSH tunnel** từ máy quản trị. **KHÔNG** công khai cổng 5050/5432/3100 ra Internet. MariaDB và các website PHP hiện có không bị thay đổi bởi các script đóng gói này.

## 1. Trước khi triển khai

- Chụp **snapshot VPS và backup CyberPanel/MariaDB/website**; bảo đảm có thể khôi phục trước khi cấu hình OpenLiteSpeed.
- Kiểm tra CyberPanel đã được vá bảo mật; không cập nhật CyberPanel giữa chừng khi đang triển khai.
- Trỏ DNS A `pos.example.com` -> `192.0.2.10`; nếu VPS có IPv6, kiểm tra AAAA trỏ đúng, không để record cũ. Cấp SSL sau khi DNS hoạt động.
- Docker đã cài trên VPS và `systemctl is-active docker` trả `active`; `docker compose version` đã hoạt động. Không cần cài thêm Docker, Node.js hoặc PostgreSQL trực tiếp lên VPS.
- Đảm bảo cổng 3100 và 5050 đang trống. Kiểm tra bằng `ss -lnt`.

**Không đặt mã nguồn hoặc .env vào `/home/.../public_html`.**

## 2. Upload bộ ZIP bằng Bitvise SFTP hoặc WinSCP

1. Upload **`POS-AU-FINAL-CyberPanel-PostgreSQL17-pgAdmin.zip`** vào `/root/` của VPS.
2. Trên VPS, SSH bằng tài khoản có quyền root:

```bash
mkdir -p /opt
cd /opt
unzip -l /root/POS-AU-FINAL-CyberPanel-PostgreSQL17-pgAdmin.zip | head -30
# Chỉ cài mới vào thư mục trống; KHÔNG giải nén đè cài đặt đang có:
if [ -e /home/example.com/pos ]; then
  echo 'STOP: /home/example.com/pos already exists; read deploy/UPGRADE.md before changing it.'
else
  unzip -q /root/POS-AU-FINAL-CyberPanel-PostgreSQL17-pgAdmin.zip 'pos-au/*' -d /opt
fi
cd /home/example.com/pos
bash deploy/01-preflight.sh
```

## 3. Sinh cấu hình production (tự tạo mật khẩu)

```bash
cd /home/example.com/pos
bash deploy/02-configure.sh pos.example.com
```

Script sẽ **hỏi email quản trị pgAdmin** (email bạn thực sự sử dụng), tạo `.env` với APP_SECRET, DB_PASSWORD và PGADMIN_PASSWORD ngẫu nhiên (quyền 600). **KHÔNG gửi .env cho người khác.**

Cấu hình này đặt `APP_ORIGIN=https://pos.example.com`, `COOKIE_SECURE=true`, `BIND_ADDRESS=127.0.0.1`, `SEED_DEMO=false`; không đè file `.env` cũ. Không dùng tài khoản demo trên production.

```bash
cd /home/example.com/pos
docker compose config --quiet
bash deploy/03-deploy.sh
```

Lần chạy đầu tải image Node.js/PostgreSQL và thư viện npm; cần kết nối Internet. Script kiểm tra container, API nội bộ và PostgreSQL 17.

Sau đó thử thủ công:

```bash
cd /home/example.com/pos
docker compose ps
curl -i http://127.0.0.1:3100/api/health
docker compose exec -T db psql -U pos_au -d pos_au -c 'SHOW server_version;'
```

## 4. Tên miền, CyberPanel SSL, OpenLiteSpeed Reverse Proxy

- Trong CyberPanel: **Websites > Create Website** tạo `pos.example.com` (nếu đã có thì KHÔNG tạo trùng).
- Cấp chứng chỉ hợp lệ: **SSL > Manage SSL > Issue SSL**, sau khi DNS trỏ đúng. Bật HTTPS redirect.
- Trong **OpenLiteSpeed WebAdmin** của đúng Virtual Host `pos.example.com`: thêm `External App` loại `Web Server`, Name `pos_backend`, Address `127.0.0.1:3100`, `Response Buffering=No`; sau đó thêm `Proxy Context` với URI `/`, chọn `pos_backend`.
- Lưu, kiểm tra listener vhost đúng domain, graceful restart **OpenLiteSpeed**, không thay cấu hình của website khác.
- **Không cache `/api/*`, `/api/events`, HTML, service worker**; phải kiểm tra SSE liên tục. Giữ header Host và HTTPS để kiểm soát origin/cookie hoạt động.
- Chi tiết xem [`OPENLITESPEED.md`](OPENLITESPEED.md).

```bash
curl -i https://pos.example.com/api/health
```

Khi HTTP 200 và JSON status=ok, mở https://pos.example.com trên trình duyệt. Nếu 502, xem `docker compose logs --tail=100 app` và cấu hình proxy.

## 5. Tạo tài khoản và doanh nghiệp AUD

Phần mềm sản xuất **KHÔNG seed dữ liệu mẫu**. Tạo tài khoản quản trị bằng CLI nội bộ, không qua website:

```bash
cd /home/example.com/pos
read -rsp 'New POS admin password (12+ chars): ' USER_PASSWORD; echo
export USER_PASSWORD
docker compose exec -e USER_PASSWORD app npm run admin -w @pos/api -- create-tenant \
  --name 'POS AU Store' --admin-email 'YOUR_REAL_EMAIL' \
  --admin-name 'Administrator' --currency AUD
unset USER_PASSWORD
```

Thay `YOUR_REAL_EMAIL`, lưu `tenantId` xuất ra. Tạo chi nhánh:

```bash
docker compose exec app npm run admin -w @pos/api -- add-branch \
  --tenant-id YOUR_TENANT_UUID --code CN01 --name 'Main branch' --tables 12
```

Thay UUID bằng ID được trả về. Thêm chi nhánh khác với code `CN02`, `CN03` và cấu hình phân quyền nhân viên. Trong UI: đổi ngôn ngữ English/Việt/中文, nhập thực đơn/giá AUD, cấu hình in 80/50 mm và phân tuyến thu ngân/pha chế/bếp.

## 6. Bật pgAdmin 4 khi cần quản lý PostgreSQL

```bash
cd /home/example.com/pos
bash deploy/06-pgadmin-start.sh
```

Từ **máy Windows của bạn**, chạy SSH tunnel (hoặc cấu hình C2S trong Bitvise):

```powershell
ssh -N -L 5050:127.0.0.1:5050 root@192.0.2.10
```

Giữ kết nối SSH rồi mở `http://localhost:5050` trên **máy Windows**. Dùng `PGADMIN_EMAIL` và `PGADMIN_PASSWORD` trong `.env` trên VPS, không chia sẻ mật khẩu. pgAdmin nạp sẵn server `POS AU PostgreSQL 17`, Host `db`, Port `5432`, database `pos_au`, Username `pos_au`; đăng ký kết nối lần đầu sẽ yêu cầu mật khẩu `DB_PASSWORD` từ `.env`.

Khi xong:

```bash
bash deploy/07-pgadmin-stop.sh
```

Phải đóng SSH tunnel. Nếu muốn dùng `dbadmin.example.com` công khai, **KHÔNG** mở trực tiếp trước khi bổ sung VPN/IP allowlist/MFA/reverse proxy có bảo vệ. Xem [`PGADMIN.md`](PGADMIN.md).

## 7. Kiểm tra, backup, nâng cấp

```bash
cd /home/example.com/pos
bash deploy/04-check.sh
bash deploy/05-backup.sh
```

- Sao lưu tự động theo lịch, lưu **bản sao mã hóa ngoài VPS**, thử restore định kỳ.
- **Không chạy `docker compose down -v`** vì có thể xóa volume PostgreSQL.
- Không thay `APP_SECRET` khi còn phiếu offline trên máy bán hàng chưa đồng bộ.
- Nếu nâng cấp một hệ thống đang chạy, đọc [`UPGRADE.md`](UPGRADE.md) thay vì giải nén đè.
- RAM 4 GB chỉ phù hợp thử nghiệm/ít giao dịch; pgAdmin chạy khi cần. Theo dõi `docker stats --no-stream`, `free -h`, swap/I/O, disk.

## 8. LƯU Ý BẮT BUỘC TRƯỚC VẬN HÀNH THẬT Ở AUSTRALIA

**Bản nghiệp vụ POS AU kế thừa 1.2.4 còn cố định `Asia/Ho_Chi_Minh` cho báo cáo và phiếu in.** Mặc định AUD và English **không tự làm đúng múi giờ Australia**. Cần kiểm thử/chỉnh múi giờ theo chi nhánh trước khi dùng báo cáo tài chính thực tế. **GST, ABN và tax invoice cũng chưa được kiểm chứng tuân thủ** theo trường hợp doanh nghiệp, và chưa có tích hợp ngân hàng/hóa đơn điện tử.

Phải nghiệm thu offline/đồng bộ, phân quyền chi nhánh, dữ liệu phiếu bán hàng, in nhiệt 50/80 mm trên máy thực, sao lưu/khôi phục, tải đồng thời và chính sách bảo mật trước khi sử dụng thật.

## Nguồn chính thức

- https://docs.docker.com/compose/how-tos/profiles/
- https://www.pgadmin.org/docs/pgadmin4/latest/container_deployment.html
- https://docs.openlitespeed.org/config/reverseproxy/
