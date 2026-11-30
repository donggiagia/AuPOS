# QUY TRÌNH NÂNG CẤP — bảo toàn PostgreSQL và đơn offline

**Tuyệt đối không giải nén ghi đè hệ thống đang chạy khi chưa sao lưu.** Gói cài mới không tự cập nhật VPS; với bản POS AU v1.2.x đang có:

1. Đảm bảo tất cả thiết bị POS đã đồng bộ hết đơn offline, không còn đơn `pending/review` chưa đối soát.
2. Tạo snapshot VPS, sao lưu database: `cd /home/example.com/pos && bash deploy/05-backup.sh` (hoặc `sh scripts/backup.sh` trên phiên bản cũ). Tải backup ra nơi an toàn và kiểm tra restore trên môi trường riêng.
3. Lưu bản sao quyền hạn chế của `/home/example.com/pos/.env`, **không tạo `.env` mới**. Kiểm tra toàn bộ giá trị cấu hình đang dùng trước khi thay compose.
4. Lưu trạng thái `docker compose ps`, `docker volume ls`, `docker compose config` (không công bố công khai file config vì chứa secrets) và Docker named volumes.
5. Sao chép mã mới vào thư mục staging khác. So sánh migration SQL và compose. **Không đổi `name: pos-au`/volume `pos_data`/DB_PASSWORD** khi nâng cấp.
6. Bản 1.3.0-deploy bổ sung các biến `PGADMIN_EMAIL`, `PGADMIN_PASSWORD`, `PGADMIN_PORT`; hãy thêm giá trị ngẫu nhiên vào `.env` hiện tại, không đổi APP_SECRET hay DB_PASSWORD. Ví dụ tạo mật khẩu `openssl rand -hex 24`.
7. Sau khi xác minh file mới và đường dẫn `deploy/pgadmin-servers.json`, chạy `docker compose config --quiet` rồi `docker compose up -d --build --wait db app`. Mặc định pgAdmin không chạy.
8. Kiểm tra API nội bộ, DNS/HTTPS, bán offline/online, dữ liệu tồn và báo cáo. Dừng/ngắt pgAdmin sau quản trị.

**Không dùng `docker compose down -v` hoặc `docker volume prune`**, không dùng demo seed, không reset secret. Nếu chưa rõ đường dẫn volume trên VPS, dừng và kiểm tra trước khi thực hiện.
