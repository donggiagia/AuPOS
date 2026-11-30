# pgAdmin 4 — Quản trị PostgreSQL 17 cho POS AU

## Khởi động

```bash
cd /home/example.com/pos
bash deploy/06-pgadmin-start.sh
curl -I http://127.0.0.1:5050/login
```

pgAdmin sử dụng Docker image `dpage/pgadmin4:9.19`. Nó lưu cài đặt riêng trong Docker volume `pgadmin_data`, chỉ bind `127.0.0.1:5050` của VPS, không mở cho Internet. Máy chủ PostgreSQL riêng trong `db` nội bộ; cổng 5432 không published. **MariaDB trong CyberPanel không liên quan.**

## Truy cập bằng Windows qua SSH tunnel

Có OpenSSH trên Windows:

```powershell
ssh -N -L 5050:127.0.0.1:5050 root@192.0.2.10
```

Hoặc Bitvise: SSH client > C2S port forwarding > listen interface `127.0.0.1`, listen port `5050`, destination host `127.0.0.1`, destination port `5050`, login SSH VPS; giữ phiên làm việc đang hoạt động. Trên Windows mở **http://localhost:5050**.

Trên VPS, **đọc riêng** `PGADMIN_EMAIL` và `PGADMIN_PASSWORD` từ `/home/example.com/pos/.env` bằng trình soạn thảo quyền root; không dán vào chat, log hoặc tài liệu công khai. Đăng nhập vào pgAdmin. Danh sách server được import `POS AU PostgreSQL 17`; nếu không thấy, chọn Register > Server thủ công:

| Field | Value |
|---|---|
| Host name/address | `db` |
| Port | `5432` |
| Maintenance database | `pos_au` |
| Username | `pos_au` |
| Password | `DB_PASSWORD` trong `.env` |

**LƯU Ý AN TOÀN:** `pos_au` hiện là PostgreSQL bootstrap superuser theo cấu hình Docker. Dùng tài khoản này chỉ khi quản trị và qua SSH tunnel; với các app mới, tạo database + role riêng quyền tối thiểu. Không lưu password tùy tiện trong máy công cộng.

## Các thao tác

- Databases > pos_au > Schemas > public > Tables: xem bảng.
- Query Tool: viết `SELECT ...` để kiểm tra; backup trước mọi câu lệnh UPDATE/DELETE.
- Backup/Restore: sử dụng thêm script `deploy/05-backup.sh` tại VPS; không chỉ dựa vào tệp tải qua browser.
- Khi xong, trên VPS `bash deploy/07-pgadmin-stop.sh` để tiết kiệm RAM; POS/PostgreSQL vẫn hoạt động.

## Nếu phát triển nhiều app

Có thể dùng **một PostgreSQL instance với database/role riêng** khi cần tiết kiệm RAM, nhưng mỗi app cần credential riêng và chính sách backup tương ứng. Chia sẻ container database POS với app mới đồng nghĩa POS chịu rủi ro vòng đời/hiệu năng của app đó. Với nhiều app production, nên chuyển PostgreSQL sang Docker Compose service độc lập hoặc máy chủ quản trị riêng (backup/migrate có kiểm soát) thay vì tùy tiện nối các app vào volume POS.

Không dùng `docker compose down -v` để tắt pgAdmin vì sẽ gây xóa volume dữ liệu.

Nguồn: https://www.pgadmin.org/docs/pgadmin4/latest/container_deployment.html
