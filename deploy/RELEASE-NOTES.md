# POS AU 1.3.0-deploy — Bản đóng gói CyberPanel/PostgreSQL/pgAdmin

**Nguồn nghiệp vụ:** POS AU v1.2.4 (AUD mặc định, tiếng Anh mặc định; hỗ trợ Việt/Trung; nhiều chi nhánh, offline sync, in nhiệt 50/80mm và phân khu thu ngân/pha chế/bếp). Không làm thay đổi hợp đồng API hoặc migration SQL nghiệp vụ POS.

**Bổ sung:**

- Docker Compose có thêm dịch vụ **pgAdmin 4 9.19**, profile `admin` bật/tắt theo nhu cầu; volume riêng, chỉ bind 127.0.0.1:5050.
- `deploy/pgadmin-servers.json` nạp thông tin kết nối PostgreSQL 17 nội bộ (không chứa mật khẩu).
- Script preflight (chỉ đọc), tạo `.env` production, khởi động, kiểm tra API/database, sao lưu, bật/tắt pgAdmin.
- Hướng dẫn upload VPS qua Bitvise/WinSCP, DNS và reverse proxy OpenLiteSpeed, CyberPanel SSL, SSH tunnel pgAdmin, backup/nâng cấp không mất dữ liệu.
- Không cài trực tiếp PostgreSQL lên Linux; Docker sẽ tải `postgres:17-alpine` khi chạy.

**Chưa làm / chưa xác thực:** chưa chạy trên VPS thật, chưa kiểm tra CyberPanel UI trực tiếp, chưa thử máy in vật lý hoặc kiểm thử hiệu năng theo số lượng chi nhánh. Múi giờ nghiệp vụ bản v1.2.4 vẫn theo Asia/Ho_Chi_Minh; GST/ABN/tax invoice chưa được xác thực tuân thủ tại Australia. PgAdmin mặc định chỉ dùng nội bộ qua SSH tunnel, **không** tạo public dbadmin.example.com.
