# Báo cáo kiểm tra — POS AU 1.3.0-deploy

Ngày: 23/11/2026.

## Đã kiểm tra trong môi trường xây dựng

- Bộ mã nguồn nguồn: mở và giữ nguyên POS AU v1.2.4, bổ sung dịch vụ pgAdmin vào `compose.yaml`.
- Cú pháp 7 shell scripts: `bash -n` thành công.
- YAML Compose: PyYAML parse thành công, có `db`, `app`, `pgadmin`; volume `pos_data`, `pgadmin_data`; database không publish port; pgAdmin host `127.0.0.1:5050` và profile `admin`.
- Shell `02-configure.sh` thực chạy trong thư mục tạm: tạo bí mật bằng OpenSSL, quyền `.env` = 600, `APP_ORIGIN` đúng, không ghi đè `.env` khi chạy lần thứ hai.
- `node --test tests/deploy-config.test.mjs tests/service-worker.test.mjs`: **10/10 PASS**.
- ZIP được xác minh file quan trọng, integrity, không chứa `.env` hoặc `node_modules`.

## Chưa kiểm tra được trong môi trường xây dựng

- Chưa có Docker daemon để chạy `docker compose config --quiet`, tải image, build thực tế, khởi động PostgreSQL/pgAdmin hoặc POS UI qua HTTPS.
- npm registry không tải xong đầy đủ dependencies trong môi trường kiểm tra, nên kiểm thử TypeScript/build React+API của mã nguồn nền không được xác nhận lại ở vòng này. Gói phát hành giữ nguyên mã ứng dụng v1.2.4; chỉ bổ sung phần triển khai.
- Chưa thử trên VPS 192.0.2.10, chưa chỉnh CyberPanel/OpenLiteSpeed, chưa kiểm tra SSL/Bitvise tunnel/driver máy in thật.

## Bước kiểm tra bắt buộc ngay sau upload VPS

```bash
cd /home/example.com/pos
docker compose config --quiet
bash deploy/03-deploy.sh
bash deploy/04-check.sh
docker compose --profile admin up -d pgadmin
curl -I http://127.0.0.1:5050/login
```

Sau proxy/SSL, gọi `curl -i https://pos.example.com/api/health`; kiểm thử đăng nhập, phân quyền, đồng bộ offline, SSE, in hóa đơn và backup/restore.

**Chưa xác thực tuân thủ GST/ABN/tax invoice và múi giờ Australia trong nghiệp vụ v1.2.4; chỉ dùng thử nghiệm/đánh giá trước khi nghiệm thu sản xuất.**
