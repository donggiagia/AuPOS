# Cấu hình OpenLiteSpeed cho POS AU — CyberPanel

**Domain:** `pos.example.com`; **backend POS:** `127.0.0.1:3100` (HTTP nội bộ); **Internet:** HTTPS 443 qua OpenLiteSpeed. Không cài Nginx trên 80/443 khi VPS đã có OpenLiteSpeed.

1. DNS A `pos` -> `192.0.2.10` (xác nhận lại IP thật trước khi cấu hình). Tạo website/subdomain trong CyberPanel, cấp SSL khi DNS đã truyền.
2. Mở OLS WebAdmin **qua SSH tunnel hoặc IP quản trị an toàn**, chọn **đúng virtual host** tương ứng `pos.example.com` (tên vhost vật lý có thể không trùng domain).
3. **External App > Add > Web Server**: `Name=pos_backend`, `Address=127.0.0.1:3100`, `Max Connections=100`, `Initial Request Timeout=120`, `Retry Timeout=0`, `Response Buffering=No`.
4. **Context > Add > Proxy**: `URI=/`, `Web Server=pos_backend`. Đặt cấu hình này đúng Virtual Host của `pos.example.com`, không sửa context `www` hoặc virtual host của website khác.
5. Listener HTTPS phải map đúng domain vào virtual host; cấu hình SSL vẫn do CyberPanel quản lý. Save, apply và thực hiện graceful restart OLS. Tắt cache cho `/api/*`, SSE `/api/events` và service worker; không thêm redirect làm thay đổi Origin/Host của API.
6. Kiểm tra:

```bash
curl -i http://127.0.0.1:3100/api/health
curl -i https://pos.example.com/api/health
```

Nếu local API 200 nhưng domain 404/502: lỗi proxy/vhost/SSL, không phải PostgreSQL. Nếu không nhận updates tức thì, kiểm tra `Response Buffering=No`, giữ kết nối lâu (`SSE`), tránh CDN cache. Nếu login không ổn, xác minh APP_ORIGIN, COOKIE_SECURE và header Host/X-Forwarded-Proto.

**Không public pgAdmin theo mặc định.** Có thể thiết lập `dbadmin.example.com` sau khi triển khai VPN / giới hạn IP / SSO-MFA; giữ host 5050 chỉ loopback.

Nguồn: https://docs.openlitespeed.org/config/reverseproxy/
