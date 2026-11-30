"""Build the bundled offline user guide. Optional authoring dependency: reportlab."""
from pathlib import Path
from html import escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'docs'
FONT_DIR = Path('/usr/share/fonts/truetype/dejavu')
pdfmetrics.registerFont(TTFont('Guide', str(FONT_DIR / 'DejaVuSans.ttf')))
pdfmetrics.registerFont(TTFont('GuideBold', str(FONT_DIR / 'DejaVuSans-Bold.ttf')))
pdfmetrics.registerFontFamily('Guide', normal='Guide', bold='GuideBold', italic='Guide', boldItalic='GuideBold')
NAVY = colors.HexColor('#132c3a')
TEAL = colors.HexColor('#087f78')
STYLES = {
 'title': ParagraphStyle('title',fontName='GuideBold',fontSize=24,leading=31,textColor=NAVY,spaceAfter=15),
 'h2': ParagraphStyle('h2',fontName='GuideBold',fontSize=13,leading=18,textColor=TEAL,spaceBefore=12,spaceAfter=7),
 'p': ParagraphStyle('p',fontName='Guide',fontSize=10,leading=15,textColor=NAVY,spaceAfter=7),
 'small': ParagraphStyle('small',fontName='Guide',fontSize=8.5,leading=12,textColor=NAVY,spaceAfter=5),
 'cell': ParagraphStyle('cell',fontName='Guide',fontSize=8.8,leading=12.6,textColor=NAVY),
 'code': ParagraphStyle('code',fontName='Guide',fontSize=8.5,leading=13,backColor=colors.HexColor('#eef4f5'),borderPadding=8,spaceBefore=4,spaceAfter=10),
}

# Text and tables are shared by the PDF and the self-contained HTML manual.
PAGES = [
('01 / CÀI ĐẶT', 'POS AU v1.2', [
 ('p','Hướng dẫn cài đặt, sử dụng và máy in nhiệt. Phiên bản 22/11/2026. Mặc định cho hệ thống mới: AUD và English. Giao diện có thêm tiếng Việt và tiếng Trung giản thể.'),
 ('h2','Cài mới trên Windows'),
 ('p','1. Cài và mở Docker Desktop ở chế độ Linux containers. Giải nén toàn bộ gói dự án, giữ nguyên cấu trúc thư mục pos-au.'),
 ('p','2. Chạy CHAY-THU-WINDOWS.cmd. Lần đầu cần Internet để tải image và thư viện. Tệp lệnh tạo cấu hình, dựng PostgreSQL/API/giao diện và nạp dữ liệu mẫu.'),
 ('p','3. Khi dịch vụ sẵn sàng, mở http://localhost:3100 trên chính máy cài đặt. Chọn ngôn ngữ tại màn hình đăng nhập. Không mở trực tiếp index.html.'),
 ('table',[['Tài khoản mẫu','Mật khẩu','Vai trò'],['admin@posau.local','PosAuDemo!2026','Quản trị'],['manager@posau.local','ManagerDemo!2026','Quản lý'],['cashier@posau.local','CashierDemo!2026','Thu ngân']]),
 ('p','Tài khoản mẫu dùng cho chạy thử. Khi vận hành, tạo tài khoản riêng và dùng SEED_DEMO=false. Hướng dẫn tạo doanh nghiệp/chi nhánh/tài khoản nằm trong README.md và apps/api/README.md.'),
 ('h2','Máy có Node.js / Linux / macOS'),
 ('code','node scripts/setup.mjs --demo\ndocker compose up -d --build --wait'),
 ('p','Yêu cầu Node.js 22.12+ nếu chạy các lệnh Node trực tiếp. Nếu phát triển không dùng Docker, cần PostgreSQL 17, npm ci, npm run db:migrate, npm run db:seed, rồi npm run dev. Mở http://localhost:5173; kiểm thử offline bằng bản build, không dùng Vite dev.'),
 ('h2','Nhiều chi nhánh'),
 ('p','Các máy truy cập cùng tên miền HTTPS. Cấu hình APP_ORIGIN, COOKIE_SECURE=true và reverse proxy theo scripts/nginx.example.conf. PostgreSQL không cần công khai ra Internet. localhost chỉ dùng trên chính máy cài; địa chỉ LAN dùng HTTP thông thường không đủ điều kiện để Service Worker chạy offline.'),
 ]),
('02 / THAO TÁC BÁN HÀNG', 'Bán hàng bằng AUD', [
 ('h2','Quy ước tiền và ngôn ngữ'),
 ('p','Hệ thống mới dùng AUD. Người dùng nhập giá 3.50 hoặc tiền khách đưa 10.50; phần mềm lưu lần lượt 350 và 1050 cent. Phần hiển thị luôn ghi AUD để tránh nhầm với đồng dollar khác. Đổi ngôn ngữ không đổi đơn vị tiền.'),
 ('p','Trình duyệt chưa có lựa chọn ngôn ngữ mặc định English. Lựa chọn đã lưu được giữ lại; đổi tại màn hình đăng nhập hoặc thanh công cụ. Tên món, tên khách và ghi chú là dữ liệu gốc, không tự dịch.'),
 ('h2','Một giao dịch thông thường'),
 ('p','1. Đăng nhập, chọn đúng chi nhánh. Trong Sales/Bán hàng, tìm tên hoặc SKU, bấm món để thêm vào giỏ; tăng/giảm số lượng.'),
 ('p','2. Chọn Takeaway/Mang về hoặc Dine in/Tại bàn và số bàn. Nhập khách hàng, ghi chú nếu cần.'),
 ('p','3. Bấm Checkout/Thanh toán hoặc F9. Chọn phương thức thu tiền. Với tiền mặt, nhập số AUD khách đưa; kiểm tra tiền thừa trước khi xác nhận đã thu.'),
 ('p','4. Sau khi đơn được lưu, mở phần in trên phiếu: chọn khu vực thu ngân hoặc bấm in phiếu pha chế/nhà bếp. Lệnh in được lưu riêng; lỗi máy in không làm mất đơn đã thu tiền.'),
 ('h2','Bán hàng khi mất Internet'),
 ('p','Đăng nhập và tải chi nhánh khi còn mạng; kiểm tra chỉ báo sẵn sàng ngoại tuyến. Khi mất Internet, ứng dụng đã tải trước vẫn nhận đơn tiền mặt và lưu trên thiết bị. Phiếu ghi Pending sync/Chờ đồng bộ. Khi có mạng lại và ứng dụng đang mở, đơn tự gửi lên máy chủ.'),
 ('p','QZ Tray và máy in USB vẫn có thể hoạt động khi mất Internet. In qua LAN/Wi-Fi cần mạng nội bộ giữa máy POS và máy in còn hoạt động. Máy bếp trên website khác chỉ nhận đơn sau khi đồng bộ lên máy chủ; phiếu in nội bộ là kênh tác nghiệp trong lúc mất Internet.'),
 ('table',[['Tình huống','Cách xử lý'],['Bảng giá đã quá 72 giờ','Kết nối lại để tải bảng giá trước khi lập thêm đơn.'],['Đơn nằm trong mục Sync/Đồng bộ','Kiểm tra trạng thái; không lập lại đơn đã thu tiền.'],['Đóng/mở ứng dụng','Đơn đã lưu còn trong IndexedDB; giỏ chưa thanh toán không được giữ qua tải lại trang.'],['Thẻ/chuyển khoản','Nhân viên xác nhận đã thu; chưa có kết nối ngân hàng tự kiểm tra thanh toán.']]),
 ]),
('03 / MẪU PHIẾU', 'Tùy chỉnh phiếu bán hàng', [
 ('p','Mở Settings/Cài đặt > Receipt template/Mẫu phiếu. Quản lý hoặc quản trị được lưu mẫu phiếu và tuyến món lên máy chủ theo chi nhánh. Thu ngân được chọn máy in của thiết bị.'),
 ('table',[['Nội dung','Thao tác'],['Thông tin cửa hàng','Tên, địa chỉ, điện thoại, mã số thuế/ABN theo thông tin doanh nghiệp.'],['Logo','Chọn PNG/JPEG tối đa 100 KB trên giao diện. Không dùng SVG hoặc URL ảnh ngoài.'],['Đầu và cuối phiếu','Nhập lời chào, nội dung đầu phiếu và lời cảm ơn cuối phiếu.'],['Hiển thị','Bật/tắt logo, địa chỉ, điện thoại, mã số thuế, khách hàng, ghi chú, dòng thuế và người in.'],['Cỡ chữ','Chọn từ 10 đến 18 point; kiểm tra bản xem trước, đặc biệt với giấy 50 mm.']]),
 ('p','Bản xem trước thay đổi khi nhập liệu. Bấm Save branch settings/Lưu cấu hình chi nhánh để ghi vào PostgreSQL. Mẫu đã tải được lưu trong bộ nhớ offline. Khi offline vẫn xem/in được; việc lưu thay đổi mẫu chung cần kết nối.'),
 ('p','Nếu báo xung đột phiên bản, có người vừa sửa cùng cấu hình. Tải cấu hình mới nhất, kiểm tra rồi nhập lại phần cần đổi. Không ghi đè dữ liệu chi nhánh khác khi đổi chi nhánh trong lúc đang lưu.'),
 ('h2','Phân món vào khu vực chuẩn bị'),
 ('p','Trong Item routing/Phân khu món, gán mỗi món vào Beverage counter/Quầy pha chế, Kitchen/Nhà bếp hoặc None/Không phân khu. Sau đó lưu cấu hình chi nhánh.'),
 ('table',[['Khu vực','Nội dung phiếu'],['Cashier counter / Thu ngân','Toàn bộ món, số lượng, đơn giá, tổng tiền, phương thức thu và tiền thừa.'],['Beverage counter / Pha chế','Chỉ món được gán pha chế; số lượng, bàn, khách và ghi chú; không in giá.'],['Kitchen / Nhà bếp','Chỉ món được gán nhà bếp; số lượng, bàn, khách và ghi chú; không in giá.']]),
 ('p','Món chưa phân khu không tự xuất hiện trên phiếu bếp/pha chế. Tuyến dùng mã định danh sản phẩm nên đổi tên món hoặc ngôn ngữ không đổi tuyến. Dữ liệu bản in đã xếp hàng giữ mẫu và tuyến tại thời điểm tạo lệnh.'),
 ('p','Nhãn Printed by/Người in là người đang thao tác in; không dùng để suy ra nhân viên đã lập đơn gốc. Phiếu này là phiếu bán hàng của ứng dụng, chưa tích hợp phát hành hóa đơn điện tử.'),
 ]),
('04 / MÁY IN', 'USB, LAN và Wi-Fi', [
 ('h2','Thiết lập trên từng máy POS'),
 ('p','1. Cài driver đúng model máy in; in trang thử từ hệ điều hành. Với USB, cắm vào máy chạy POS. Với LAN/Wi-Fi, máy POS và máy in phải truy cập được nhau trong mạng cửa hàng.'),
 ('p','2. Tải QZ Tray từ https://qz.io/download, cài và mở QZ Tray trên máy POS. Tích hợp hiện tại giữ hộp thoại cấp phép QZ; chấp nhận yêu cầu do trang POS của bạn tạo. Không kèm chứng thư để bỏ hộp thoại và in hoàn toàn tự động.'),
 ('p','3. Vào Settings > Station printers. Bấm Connect and find printers. Với từng khu vực, bật sử dụng, chọn OS printer (USB / LAN / Wi-Fi), chọn đúng tên máy in, khổ giấy, vùng nội dung và số bản.'),
 ('p','4. Chọn Pixel image khi dùng driver đồ họa của hãng. Driver chỉ nhận lệnh raw cần chọn ESC/POS raster và máy phải hỗ trợ lệnh raster GS v 0. Bấm Save device printers rồi Print station test.'),
 ('table',[['Khu vực ví dụ','Kết nối ví dụ','Khổ / nội dung'],['Thu ngân','USB, queue RECEIPT-CASHIER','80 mm / 72 mm'],['Pha chế','LAN, queue BAR hoặc IP nội bộ','50 mm / 44 mm'],['Nhà bếp','Wi-Fi, queue KITCHEN hoặc IP','80 mm / 72 mm']]),
 ('h2','In trực tiếp theo IP'),
 ('p','Chọn Direct network ESC/POS, nhập IPv4 nội bộ của máy in và cổng (thường 9100; kiểm tra cấu hình máy). Kết nối vẫn đi qua QZ Tray trên máy POS. Chỉ dùng cho thiết bị hỗ trợ ESC/POS raster; không gửi lệnh này tới máy in dùng ngôn ngữ khác. Nên giữ IP máy in ổn định trong cấu hình mạng cửa hàng.'),
 ('h2','Khổ 80 mm và 50 mm'),
 ('p','Ứng dụng có hai bố cục danh nghĩa 80 mm và 50 mm; vùng nội dung mặc định 72 mm và 44 mm. Có thể giảm vùng nội dung nếu chữ bị cắt mép. Đặt khổ giấy trong driver theo giấy và model thực. Máy dùng cuộn 58 mm không trở thành máy 50 mm: chọn khổ thực trong driver và căn vùng nội dung bằng bản in thử.'),
 ('p','Tùy chọn cắt giấy gửi lệnh cắt trong chế độ ESC/POS; chế độ pixel phụ thuộc driver. Chỉ bật khi máy có dao cắt và hỗ trợ lệnh. Tên queue/IP được lưu riêng theo thiết bị + doanh nghiệp + chi nhánh, không ép các máy khác dùng cùng USB queue.'),
 ]),
('05 / GỬI VÀ IN LẠI', 'Kiểm soát lệnh in', [
 ('h2','In từ phiếu bán hàng'),
 ('p','Chọn Print station/Khu vực in và bấm Print selected station. Hoặc bấm Print beverage and kitchen tickets để gửi tới hai khu vực đã bật và có món được gán. Không có tự in lại khi đồng bộ đơn hoặc khi tải lại danh sách đơn.'),
 ('p','Nếu chưa dùng QZ, chọn Browser print dialog. Trình duyệt mở hộp thoại; người vận hành chọn máy in và giấy. Chế độ này không tự chọn máy in hoặc xác nhận đã ra giấy.'),
 ('table',[['Trạng thái','Ý nghĩa và thao tác'],['Queued / Chờ gửi','Lệnh đã lưu tại máy. Có thể gửi lại sau khi kiểm tra kết nối.'],['Sending / Đang gửi','Đang gửi hoặc chờ cấp phép QZ. Không bấm nhiều lần.'],['Submitted / Đã gửi','Spooler/QZ đã nhận yêu cầu; kiểm tra giấy tại máy in. Không phải xác nhận vật lý.'],['Print dialog opened','Đã mở hộp thoại; ứng dụng không biết bạn in hay hủy.'],['Needs review / Cần kiểm tra','Kết quả chưa chắc chắn hoặc có lỗi. Kiểm tra giấy trước khi thử lại.']]),
 ('h2','Thử lại và bản in lại'),
 ('p','Trong Print jobs/Lệnh in, chọn Check and retry/Kiểm tra và thử lại cho lệnh cần xử lý. Xác nhận sau khi kiểm tra giấy. Mất phản hồi có thể xảy ra sau khi máy đã nhận lệnh, nên gửi lại có khả năng tạo thêm một bản.'),
 ('p','Khi cần bản thứ hai của phiếu đã gửi, bật Reprint/Bản in lại rồi gửi. Bản mới được đánh dấu REPRINT/BẢN IN LẠI. Ứng dụng ngăn thao tác gửi trùng bản gốc trên cùng thiết bị; không thể bảo đảm chỉ ra đúng một tờ ở mọi máy in hoặc giữa nhiều thiết bị khác nhau.'),
 ('p','Lệnh gửi bị treo sau khi tab đóng được xem xét thử lại sau thời gian chờ 5 phút. Không tự động gửi lại những lệnh có kết quả chưa rõ. Hàng đợi nằm trên thiết bị; giữ dữ liệu trình duyệt khi còn lệnh cần xử lý.'),
 ('h2','Cuối ca'),
 ('p','Kiểm tra Sync không còn đơn cần đối soát và Print jobs không còn lệnh cần xử lý. Đối chiếu phiếu bếp/pha chế với món đã chuẩn bị. Lỗi in được xử lý trên lệnh in, không tạo lại hóa đơn đã thu tiền.'),
 ]),
('06 / NÂNG CẤP', 'Giữ nguyên dữ liệu cũ', [
 ('h2','Cập nhật từ v1.0 hoặc v1.1'),
 ('p','1. Đồng bộ/đối soát hết đơn chờ trên từng thiết bị. Sao lưu PostgreSQL và giữ cấu hình đang chạy. Kịch bản sao lưu có trong scripts/backup.sh.'),
 ('p','2. Thay mã nguồn mới, giữ .env và volume PostgreSQL. Chạy lệnh dưới đây. Bộ khởi động tự áp dụng migration 002_currency_print_settings.sql trước khi chạy API.'),
 ('code','docker compose up -d --build --wait'),
 ('p','3. Kiểm tra dịch vụ; đóng các tab POS cũ rồi mở lại để Service Worker kích hoạt phiên bản mới. Giữ dữ liệu trình duyệt, không xóa database hoặc volume để nâng cấp.'),
 ('h2','Dữ liệu VND và mặc định AUD'),
 ('p','Doanh nghiệp mới được tạo bằng AUD. Doanh nghiệp, danh mục và hóa đơn đã có từ bản VND được giữ nguyên VND. Ví dụ giá cũ 35.000 VND vẫn là 35.000 VND; không bị diễn giải thành AUD 350.00 hoặc AUD 35,000.00.'),
 ('p','Để bắt đầu một sổ bán hàng AUD khi đã có sổ VND: lưu sổ VND để tra cứu, tạo doanh nghiệp AUD mới, nhập bảng giá AUD đã được phê duyệt và tồn đầu. Không sửa trực tiếp nhãn tiền tệ trong SQL. Bản này không tự quy đổi tỷ giá hoặc chuyển sổ kế toán.'),
 ('p','CLI tạo doanh nghiệp dùng tùy chọn --currency AUD (mặc định). Cú pháp đầy đủ, nhập mật khẩu qua biến môi trường và tạo chi nhánh/tài khoản có trong apps/api/README.md. Email tài khoản mới phải khác email đang tồn tại.'),
 ('h2','Quy ước kỹ thuật cần biết'),
 ('table',[['Nội dung','Quy ước hiện tại'],['Tiền AUD','Lưu cent nguyên; API 350 nghĩa là AUD 3.50; ô nhập UI dùng đơn vị AUD.'],['Tiền VND cũ','Lưu đồng nguyên; đơn cũ giữ currency VND và UUID/hash.'],['Thuế','Giá chưa thuế, cấu hình theo món; làm tròn thuế từng dòng tới đơn vị tiền nhỏ nhất.'],['Tiền mặt','Chưa áp dụng quy tắc làm tròn tiền mặt tới 5 cent tự động.'],['Múi giờ báo cáo','Giữ Asia/Ho_Chi_Minh của dự án; chọn AUD không tự đổi múi giờ.'],['Ngôn ngữ','English khi chưa có lựa chọn; giữ ngôn ngữ từng thiết bị đã chọn.']]),
 ]),
('07 / XỬ LÝ SỰ CỐ', 'Kiểm tra tại cửa hàng', [
 ('table',[['Hiện tượng','Kiểm tra / xử lý'],['Không tìm thấy máy in','Mở QZ Tray; cấp phép kết nối đúng trang; kiểm tra driver và tên queue hệ điều hành.'],['QZ không kết nối','Kiểm tra QZ đang chạy và chứng thư localhost được cài đúng theo hướng dẫn QZ; giữ kết nối WSS an toàn.'],['IP không in','Kiểm tra IP nội bộ/cổng, kết nối LAN/Wi-Fi và hỗ trợ ESC/POS. Có thể dùng queue driver thay direct IP.'],['In ký tự lạ','Chọn Pixel image với driver đồ họa hoặc ESC/POS raster nếu máy tương thích; tránh driver text-only với ảnh pixel.'],['Mất chữ Việt/Trung','Cài font có glyph phù hợp trên máy POS, ví dụ Noto Sans/Noto Sans CJK hoặc font hệ điều hành tương đương; xem lại preview.'],['Bị cắt mép / rất nhỏ','Kiểm tra paperwidth/driver, contentwidth, cỡ chữ và autoscaling; in thử cả dòng dài, tổng tiền và ghi chú.'],['Pha chế/bếp không có món','Kiểm tra Item routing và khu vực đã bật trên thiết bị; món chưa phân khu sẽ không vào phiếu chuẩn bị.'],['Không cắt giấy','Kiểm tra dao cắt, chế độ ESC/POS và lệnh hỗ trợ; với pixel, kiểm tra thiết lập cắt của driver.'],['Có thể đã in nhưng báo lỗi','Kiểm tra giấy trước; dùng thử lại có xác nhận hoặc Reprint, không tạo lại đơn bán hàng.']]),
 ('h2','Nghiệm thu trước khi đưa vào ca thật'),
 ('p','In một phiếu 80 mm và một phiếu 50 mm trên đúng model/driver; kiểm tra tên dài, tiếng Việt/Trung, logo, tiền AUD có 2 chữ số lẻ, ghi chú và cắt giấy. Tạo đơn gồm một món pha chế và một món bếp; mỗi khu vực phải nhận đúng món, thu ngân nhận đủ đơn.'),
 ('p','Thử mất Internet trong khi LAN còn hoạt động; bán tiền mặt và in phiếu chờ đồng bộ. Kết nối lại, kiểm tra chỉ có một đơn và một lần trừ kho. Thử hết giấy/ngắt máy in rồi xử lý lệnh in theo trạng thái thực.'),
 ('h2','Nguồn kỹ thuật và giới hạn'),
 ('small','Tài liệu QZ: https://qz.io/docs/getting-started ; https://qz.io/docs/pixel ; https://qz.io/docs/raw ; https://qz.io/docs/signing . Tham chiếu ngày 22/11/2026.'),
 ('small','Bộ mã có kiểm thử phần mềm, PostgreSQL và bộ gửi lệnh giả lập. Khả năng ra giấy, kích thước, dao cắt và driver phải được xác nhận trên thiết bị thực. Không tuyên bố tương thích mọi model chỉ dựa vào tên cổng USB/LAN/Wi-Fi.'),
 ]),
('08 / ENGLISH QUICK REFERENCE', 'Install. Configure. Print.', [
 ('h2','Installation and defaults'),
 ('p','Extract the complete project. Start Docker Desktop and run CHAY-THU-WINDOWS.cmd, then open http://localhost:3100. For other supported hosts, run node scripts/setup.mjs --demo followed by docker compose up -d --build --wait. Use HTTPS for multi-branch deployment and offline support.'),
 ('p','New businesses default to AUD. Enter major amounts such as 3.50; the API/database store 350 cents. English is the default when no language preference exists. Existing Vietnamese/Chinese choices remain saved. Existing VND businesses and orders remain VND after an upgrade.'),
 ('h2','Printer setup'),
 ('p','Install the correct printer driver and QZ Tray on the POS computer. Open Settings > Station printers. Enable Cashier counter, Beverage counter and/or Kitchen. Choose an installed OS printer for USB/LAN/Wi-Fi, or use a private IP and port for a compatible ESC/POS printer. Connect and find printers, save the device configuration, then print a test ticket.'),
 ('p','Choose 80 mm or 50 mm paper layout. Default content widths are 72 mm and 44 mm. Match the actual paper roll and driver page setting. Pixel mode needs a graphics-capable driver; raw mode needs ESC/POS raster support. QZ authorization prompts remain enabled.'),
 ('h2','Receipt design and routing'),
 ('p','Managers can edit the business details, logo, header/footer, font size and visibility options under Receipt template. Save branch settings online. Under Item routing, assign each product to Beverage counter, Kitchen or None. Preparation tickets contain routed items and quantities without prices.'),
 ('h2','Daily use'),
 ('p','Complete payment first. From the sales receipt, select the print station or send beverage/kitchen tickets. Pending print jobs are stored locally. Printing remains available offline if the app, template and QZ are ready and the local printer connection is available.'),
 ('p','Submitted means the request was accepted, not that paper was physically printed. Check the printer before retrying an uncertain job. Use Reprint for an additional copy; the new ticket is marked. Synchronizing an offline sale does not automatically print it again.'),
 ('h2','Upgrade and support files'),
 ('p','Synchronize pending orders, back up PostgreSQL, preserve .env and database volumes, then rebuild with Docker Compose. Close old POS tabs to activate the new app version. See README.md, apps/api/README.md, docs/OPERATIONS.md and docs/QA-v1.2.md for technical details and the verified test scope.'),
 ]),
]

def paragraph(text, style='p'):
 return Paragraph(escape(text).replace('\n','<br/>'), STYLES[style])

def footer(canvas, doc):
 canvas.saveState()
 w,h=A4
 canvas.setFillColor(TEAL);canvas.rect(0,h-9,w,9,fill=1,stroke=0)
 canvas.setFont('Guide',8);canvas.setFillColor(colors.HexColor('#607683'))
 canvas.drawString(44,30,'POS AU v1.2 | Installation & user guide | 22/11/2026')
 canvas.drawRightString(w-44,30,str(doc.page))
 canvas.restoreState()

story=[];html_pages=[]
for idx,(eyebrow,title,blocks) in enumerate(PAGES):
 if idx: story.append(PageBreak())
 story.extend([paragraph(eyebrow,'small'),paragraph(title,'title')])
 hparts=[f'<div class="eyebrow">{escape(eyebrow)}</div>',f'<h1>{escape(title)}</h1>']
 for kind,value in blocks:
  if kind=='table':
   n=len(value[0]);widths=[507/n]*n
   if n==2:widths=[157,350]
   if n==3:widths=[187,175,145]
   table=Table([[paragraph(str(cell),'cell') for cell in row] for row in value],colWidths=widths,repeatRows=1,hAlign='LEFT')
   table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#dcefed')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.HexColor('#f3f7f8'),colors.white]),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('LINEBELOW',(0,0),(-1,0),.7,TEAL)]))
   story.extend([table,Spacer(1,8)])
   hparts.append('<table>'+''.join('<tr>'+''.join(f'<td>{escape(str(c))}</td>' for c in row)+'</tr>' for row in value)+'</table>')
  else:
   story.append(paragraph(value,kind))
   tag={'p':'p','small':'p','h2':'h2','code':'pre'}[kind]
   hparts.append(f'<{tag}>{escape(value)}</{tag}>')
 html_pages.append('<section>'+''.join(hparts)+'</section>')
pdf=OUTPUT/'HUONG-DAN-POS-AU-v1.2.pdf'
SimpleDocTemplate(str(pdf),pagesize=A4,leftMargin=44,rightMargin=44,topMargin=35,bottomMargin=48,title='POS AU v1.2 - Installation and User Guide',author='POS AU',pageCompression=1).build(story,onFirstPage=footer,onLaterPages=footer)
html='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>POS AU v1.2 - User guide</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#132c3a;background:#eef4f5;margin:0}section{background:white;max-width:900px;margin:24px auto;padding:36px;box-shadow:0 5px 30px #132c3a12;border-top:6px solid #087f78}h1{font-size:32px;margin:10px 0}h2{font-size:22px;color:#087f78}table{width:100%;border-collapse:collapse;font-size:14px}td{padding:10px;border-bottom:1px solid #e0eaed;vertical-align:top}tr:first-child{background:#dcefed;font-weight:700}tr:nth-child(even){background:#f3f7f8}pre{background:#eef4f5;padding:15px;white-space:pre-wrap}.eyebrow{color:#607683;font-size:13px;letter-spacing:1px}@media print{body{background:white}section{box-shadow:none;break-after:page;margin:0;padding:0;max-width:none}section:last-child{break-after:auto}}</style><body>'+''.join(html_pages)+'</body></html>'
(OUTPUT/'HUONG-DAN-POS-AU-v1.2.html').write_text(html,encoding='utf-8')
print(pdf)
