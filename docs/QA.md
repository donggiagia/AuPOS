# Kiểm chứng kỹ thuật

## Kết quả đã thực hiện

Ngày kiểm chứng: **22/11/2026**. API đã được chạy trên **PostgreSQL 17.12 thật**, với **hai tiến trình API độc lập** cùng kết nối một cơ sở dữ liệu thử nghiệm. Không dùng bộ giả lập SQL cho các kiểm thử tích hợp.

**27/27 kiểm thử tích hợp đạt, 0 bỏ qua, 0 lỗi.** Lượt kiểm chứng mất khoảng 19,1 giây; trong đó khoảng 15 giây chờ kiểm tra việc đóng kết nối SSE sau thu hồi phiên. Các số liệu này là thời gian chạy bộ kiểm thử trên môi trường phát triển, không phải cam kết hiệu năng hệ thống sản xuất.

| STT | Nội dung kiểm chứng | Kết quả |
|---:|---|---|
| 1 | Cookie đăng nhập HttpOnly, SameSite; chặn truy cập chưa xác thực | Đạt |
| 2 | Chặn thao tác ghi thiếu header ứng dụng hoặc có Origin không hợp lệ | Đạt |
| 3 | Thu ngân không đọc, báo cáo, đăng ký SSE hoặc bán ở chi nhánh ngoài phân quyền | Đạt |
| 4 | Thu ngân không sửa danh mục hoặc điều chỉnh tồn kho | Đạt |
| 5 | Sửa giá trong token có chữ ký bị từ chối; không thay đổi tồn | Đạt |
| 6 | Bảng giá gắn với đúng tài khoản và chi nhánh | Đạt |
| 7 | Máy chủ tính lại tiền hàng, thuế và tiền thối | Đạt |
| 8 | Gửi lại cùng mã đơn trả cùng số phiếu; trừ kho một lần | Đạt |
| 9 | Dùng lại mã đơn với nội dung khác trả xung đột | Đạt |
| 10 | Mười yêu cầu đồng thời cùng một đơn chỉ ghi một hóa đơn | Đạt |
| 11 | Nhiều đơn độc lập đồng thời không ghi đè mất biến động kho | Đạt |
| 12 | Đơn offline đã thu tiền vẫn ghi nhận khi tồn âm, có cảnh báo | Đạt |
| 13 | Một đơn lỗi trong lô đồng bộ không ngăn đơn hợp lệ | Đạt |
| 14 | Trạng thái bếp dùng kiểm tra phiên bản; thu ngân không hủy đơn | Đạt |
| 15 | Hủy cùng đơn đồng thời chỉ hoàn tồn một lần | Đạt |
| 16 | Điều chỉnh kho có mã thao tác chống lặp, phát hiện đổi số lượng khi gửi lại | Đạt |
| 17 | Sửa sản phẩm dùng phiên bản; bảng giá cũ còn hạn vẫn được tôn trọng | Đạt |
| 18 | Phân trang theo khóa không trùng mã giữa các trang; chặn cursor sai | Đạt |
| 19 | Dashboard khớp tổng đơn đã ghi nhận và chưa hủy theo ngày Việt Nam | Đạt |
| 20 | Không lộ hoặc sửa sản phẩm của đơn vị khác | Đạt |
| 21 | Phiên hết hạn chặn đồng bộ; đăng nhập lại cùng người dùng gửi được đơn gốc | Đạt |
| 22 | Đơn đã được máy chủ nhận vẫn gửi lại được sau hết hạn bảng giá | Đạt |
| 23 | Quản lý duyệt đơn offline quá hạn, giữ mã gốc, có nhật ký và không trừ kho lặp | Đạt |
| 24 | Phê duyệt quản lý không vượt qua kiểm tra chữ ký giá hoặc phân quyền chi nhánh | Đạt |
| 25 | Ghi dữ liệu từ API thứ hai phát sự kiện tới SSE trên API thứ nhất | Đạt |
| 26 | Kết nối SSE được đóng sau khi thu hồi phiên đăng nhập | Đạt |
| 27 | Bếp vẫn thấy đơn cũ chưa hoàn tất dù có hơn 50 đơn mới đã phục vụ; phân trang đầy đủ | Đạt |

Lượt chạy đầu tiên tìm thấy lỗi SQL trong dashboard do bí danh trùng từ khóa. Lỗi đã được sửa và kiểm tra lại toàn bộ bộ tích hợp nêu trên.

## Giao diện, dữ liệu cục bộ và cache

| Bộ kiểm tra | Kết quả | Phạm vi thực tế |
|---|---|---|
| Backend unit | 5/5 | scrypt, chữ ký giá, làm tròn VND, hash nội dung, validation. |
| React Testing Library | 8/8 | Luồng giỏ/thanh toán, offline chỉ tiền mặt, xác nhận chuyển khoản, phân quyền UI, đổi tài khoản/chi nhánh, tồn ước tính, đối soát quản lý. |
| IndexedDB/outbox unit | 7/7 | Lưu nguyên đơn, cô lập người dùng, chống ghi đè UUID, retry mất phản hồi, giữ lỗi review/401, tính tiền. Dùng fake-indexeddb. |
| Service Worker build harness | 3/3 | Asset có hash và tồn tại, navigation offline lấy HTML cùng phiên bản, không cache API/ngoại origin, dọn đúng cache khi kích hoạt. Dùng VM và cache giả lập. |
| Hook UI + API thật | 7/7 | Chạy hook React thật với HTTP/SSE và PostgreSQL17.12 thật, DOM/IndexedDB giả lập; online checkout, offline/remount/reconnect, phiên hết hạn/đăng nhập lại, cache/đổi chi nhánh và ba ca bảo vệ khi lỗi xảy ra sau khi ghi dữ liệu. |

Hook integration xác nhận đơn offline vẫn nằm trong IndexedDB sau khi hủy rồi khởi tạo lại hook; khi kết nối lại có đúng một đơn và một lần trừ kho trong PostgreSQL. API trả dữ liệu thật, không mock response nghiệp vụ. Chỉ môi trường DOM, IndexedDB và trạng thái mạng được mô phỏng; việc này **không thay thế kiểm thử tải lại trang bằng Service Worker trong trình duyệt thật**.

Ba ca bổ sung xác nhận: điều chỉnh kho đã được API xác nhận vẫn trả thành công khi bước làm mới mất mạng và chỉ có một biến động kho; token trong giỏ đã quá hạn hoặc thuộc chi nhánh khác bị chặn trước khi ghi đơn; lỗi đọc IndexedDB sau khi đơn đã lưu không khiến giao diện coi đó là một lần thanh toán mới thất bại. Tổng cộng **57 ca đạt** ở các bộ nêu trên; phần Chromium và chạy Docker thực tế vẫn chưa được kiểm chứng.

Để chạy unit/cache sau build:

```bash
npm run build
npm test
npm run test:sw
```

Hook integration mặc định bỏ qua nếu không có API thử nghiệm. Chạy cùng harness PostgreSQL:

```bash
BROWSER_TEST_SCRIPT="$(pwd)/tests/hook-runner.mjs" npm run test:system
```

Tên biến `BROWSER_TEST_SCRIPT` là hook mở rộng của harness; trong lệnh trên thực thi JSDOM integration, không chạy Chromium. Kịch bản Chromium riêng ở `tests/browser.mjs` và chưa được xác nhận đạt.

## Kiểm tra cài đặt và bản biên dịch

| Hạng mục | Phạm vi kiểm chứng | Kết quả |
|---|---|---|
| Dependency lock | Sao chép riêng manifest, chạy `npm ci` trong thư mục mới, không dùng `node_modules` cũ | Đạt |
| Build sạch | Sao chép mã nguồn vào bản cài dependency mới, biên dịch web và API | Đạt |
| Tạo cấu hình | Khóa ứng dụng 96 ký tự hex; mật khẩu DB 40 ký tự hex; URL khớp mật khẩu; quyền tệp `0600` | Đạt |
| Chạy lại setup | Không ghi đè cấu hình đã có | Đạt |
| API đã đóng gói | Chạy trực tiếp `apps/api/dist/server.js` với `NODE_ENV=production` và PostgreSQL thật | Đạt |
| Phục vụ ứng dụng | Health, đăng nhập, bootstrap 12 sản phẩm, HTML và `sw.js` với `Cache-Control: no-cache` | Đạt |
| Cấu hình container | Phân tích YAML, kiểm tra cú pháp shell và đối chiếu đường dẫn build/migration/entrypoint | Đạt ở mức kiểm tra cấu hình |

Runtime thực thi các kiểm tra này là **Node.js 24.22.3**. Docker không có trong môi trường kiểm chứng nên **chưa chạy `docker compose up` thực tế**. Các dependency build yêu cầu Node.js 22.12 trở lên trong nhánh 22; Dockerfile dùng nhánh Node 22 hiện hành.

Thử chạy Chromium thật bị chặn bởi giới hạn Unix socket của môi trường; bản headless tiêu chuẩn cũng chưa tải được do máy chủ phân phối bị từ chối truy cập. Do đó tài liệu này không xác nhận kiểm thử Chromium/Playwright đã đạt. Các tập lệnh trình duyệt được bàn giao để chạy trên máy triển khai có môi trường phù hợp.

## Cách chạy lại

### Với PostgreSQL và API thử nghiệm đang chạy

Chỉ dùng cơ sở dữ liệu thử nghiệm có tên chứa `test` hoặc `integration`; bộ kiểm thử sẽ tạo đơn, điều chỉnh tồn và hủy đơn. Không chạy trên dữ liệu kinh doanh.

```bash
TEST_DATABASE_URL=postgresql://postgres:YOUR_TEST_PASSWORD@localhost:5432/pos_au_integration \
API_BASE_URL=http://localhost:3101 \
SECOND_API_URL=http://localhost:3102 \
TEST_APP_SECRET=YOUR_ISOLATED_TEST_SECRET \
npm run test:integration
```

Hai API phải dùng cùng `DATABASE_URL` và `APP_SECRET`, đã chạy migration và nạp dữ liệu demo. `TEST_APP_SECRET` chỉ dùng để tạo token có thời hạn ngắn trong kiểm thử; không dùng khóa sản xuất. Nếu không đặt `SECOND_API_URL` hoặc `TEST_APP_SECRET`, các ca cần những cấu hình đó sẽ được đánh dấu bỏ qua, không được tính là đã kiểm chứng.

### Tự khởi động PostgreSQL và hai API

`tests/run-integration.mjs` tạo cụm PostgreSQL tạm, chạy migration/seed, khởi động hai API, chạy kiểm thử rồi dừng các tiến trình. Cần cài gói nhị phân PostgreSQL tùy chọn:

```bash
npm install --no-save embedded-postgres@17.12.0-beta.19
npm run test:system
```

Có thể trỏ `EMBEDDED_POSTGRES_MODULE` đến một bản cài `embedded-postgres/dist/index.js` sẵn có. Nhị phân kiểm thử không nằm trong gói sản phẩm và không cần cài khi triển khai bằng Docker Compose.

Để chạy thêm tập lệnh kiểm thử trình duyệt trong cùng môi trường mạng, đặt `BROWSER_TEST_SCRIPT` bằng đường dẫn tuyệt đối của tập lệnh. Harness truyền `APP_BASE_URL`, `API_BASE_URL`, `TEST_DATABASE_URL` và giữ máy chủ hoạt động cho tới khi tập lệnh kết thúc. `SKIP_API_TESTS=1` chỉ phục vụ việc lặp lại kiểm thử giao diện; không thay thế lượt tích hợp đầy đủ.

## Giới hạn của kết quả

- Các ca API kiểm chứng giao dịch, phân quyền, đồng bộ và tính nhất quán trên PostgreSQL. Kiểm thử giao diện/offline trong trình duyệt là tập riêng; xem kết quả bàn giao và tập lệnh trình duyệt nếu có.
- Chưa có kết quả thử tải nhiều giờ, nhiều nghìn thiết bị, khôi phục thảm họa hoặc kiểm thử xâm nhập độc lập. Cần xác định quy mô thực tế và thử tải trước vận hành diện rộng.
- Khi mất mạng, thiết bị không thể biết các đơn mới trên thiết bị khác. Phần mềm ghi nhận đơn đã thu tiền và cảnh báo tồn âm khi đồng bộ; không cam kết tồn toàn chuỗi chính xác trong thời gian bị chia cắt mạng.
- Điều chỉnh kho, thay đổi giá, chuyển trạng thái bếp và phê duyệt đối soát cần máy chủ. Đơn tiền mặt chờ đồng bộ vẫn nằm trên thiết bị; không xóa dữ liệu trình duyệt hoặc cài lại máy trước khi xử lý hàng đợi.
- Tín hiệu SSE được gửi sau giao dịch PostgreSQL commit. Nó yêu cầu trình duyệt tải lại dữ liệu, không thay thế dữ liệu nguồn trong PostgreSQL. Frontend còn tải lại định kỳ để hồi phục sau sự kiện bị bỏ lỡ.
- Danh mục sản phẩm dùng chung trong một đơn vị; quyền quản lý được phép sửa danh mục chung. Phân quyền tồn kho, đơn và báo cáo kiểm tra theo chi nhánh.
