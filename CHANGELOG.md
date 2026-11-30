## 1.3.0-deploy — 23/11/2026 (CyberPanel / PostgreSQL / pgAdmin)

- Dong goi ma nguon POS 1.2.4; them pgAdmin 4:9.19 theo Docker Compose profile admin; PostgreSQL 17 giu nguyen volume cu.
- Them tai lieu va script trien khai len CyberPanel / OpenLiteSpeed cho pos.ptdtd.com, backup, SSH tunnel va kiem tra he thong.
- Khong thay doi nghiep vu POS, migration hay du lieu ban hang.

# Thay đổi phiên bản

## 1.2.0 — 22/11/2026

- AUD mặc định cho doanh nghiệp mới, lưu/tính cent nguyên; ô giá và tiền khách đưa nhập dollar thập phân.
- English mặc định khi chưa có lựa chọn; tiếp tục ba ngôn ngữ Việt/Anh/Trung giản thể.
- Migration giữ doanh nghiệp/đơn VND cũ nguyên giá trị, bổ sung tiền tệ ký trong quote và lưu trên đơn.
- Cài đặt mẫu phiếu theo chi nhánh: logo, thông tin cửa hàng, đầu/cuối phiếu, cỡ chữ, các trường bật/tắt và xem trước.
- Chọn máy in riêng cho thu ngân/pha chế/bếp; khổ 80/50 mm, vùng nội dung, số bản, cắt giấy.
- QZ Tray qua WSS localhost: OS queue USB/LAN/Wi-Fi, ảnh pixel hoặc ESC/POS raster; direct IP nội bộ với ESC/POS. Hộp thoại trình duyệt là phương án bổ sung.
- Phân món theo UUID tới pha chế/bếp; phiếu chuẩn bị không có giá. Lệnh in lưu bền trước gửi, phân biệt đã gửi với đã in, retry có xác nhận và dấu REPRINT.
- Tài liệu cài đặt/sử dụng PDF 8 trang và HTML offline; kiểm thử AUD, migration VND, phân quyền/cấu hình in và hàng đợi in.

## 1.1.0 — 22/11/2026

- Giao diện ba ngôn ngữ: tiếng Việt, tiếng Anh, tiếng Trung giản thể.
- Chọn ngôn ngữ trước khi đăng nhập và tại thanh công cụ ứng dụng; lưu lựa chọn trên thiết bị.
- Chuyển ngôn ngữ ngay trong phiên, không remount ứng dụng, không xóa giỏ và dữ liệu đang nhập.
- Dịch tất cả màn hình, thông báo, hộp thoại, nhãn phiếu in và thuộc tính hỗ trợ truy cập.
- Bản dịch đóng gói sẵn để chuyển ngôn ngữ offline; định dạng số/ngày theo locale, giữ VND và giờ Việt Nam.
- API hỗ trợ Accept-Language có trọng số, Content-Language, Vary và messageKey chuẩn cho lỗi.
- Giữ nguyên schema PostgreSQL, payload đơn, chữ ký bảng giá và cơ chế chống trùng của v1.0.
- Bổ sung kiểm thử chuyển ngôn ngữ, dữ liệu giỏ, ghi nhớ lựa chọn, thông báo đã lưu và tính bất biến đơn giữa các locale.

## 1.0.0 — 22/11/2026

POS web cơ bản: nhiều chi nhánh, PostgreSQL, offline outbox, SSE, quản lý món/kho/đơn, bếp, báo cáo, phân quyền và bộ cài Docker.


### v1.2.1 Windows launcher hotfix
- Added `.bat` alias for `.cmd` and outer directory wrappers for nested ZIP extraction.
- Added PowerShell preflight, optional Docker Desktop startup, Compose validation, and startup diagnostics.
- Kept all application code, database migrations, and existing data unchanged.

### v1.2.2 Docker Desktop bootstrap for Windows
- Corrected startup preflight to detect per-user and system-wide Docker Desktop installation paths.
- Automatically installs Docker Desktop through winget when Docker CLI is missing.
- Checks Windows x64, available RAM, WSL2 and attempts WSL setup when required.
- Uses native 64-bit Windows PowerShell even when invoked from an x86 PowerShell session.
- Leaves .env, PostgreSQL named volumes, source data and POS features unchanged.
- Installer may need network access, Windows UAC and a restart; Docker Desktop first-run agreement remains interactive.

## v1.2.4 - Windows Docker RAM check
- Fixed false-negative 7.9 GiB usable RAM detection for PCs with 8 GB physically installed.
- Windows startup wrappers now route to the new installer and preserve existing POS data.
