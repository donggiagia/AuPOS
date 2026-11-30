/** Presentation keys used by the print engine; merged by the application i18n catalog. */
export const printMessages = {
  'PHIẾU THU NGÂN': { en: 'SALES RECEIPT', 'zh-CN': '销售小票' },
  'PHIẾU PHA CHẾ': { en: 'BAR TICKET', 'zh-CN': '吧台制作单' },
  'PHIẾU NHÀ BẾP': { en: 'KITCHEN TICKET', 'zh-CN': '厨房制作单' },
  'BẢN IN LẠI': { en: 'REPRINT', 'zh-CN': '重印' },
  'CHỜ ĐỒNG BỘ': { en: 'PENDING SYNC', 'zh-CN': '待同步' },
  'Đơn đã hủy': { en: 'VOIDED ORDER', 'zh-CN': '已取消订单' },
  'Mã số thuế': { en: 'Tax / business ID', 'zh-CN': '税号／商业登记号' },
  'Số phiếu': { en: 'Receipt', 'zh-CN': '票号' },
  'Ngày bán': { en: 'Sale date', 'zh-CN': '销售日期' },
  'Thu ngân': { en: 'Cashier', 'zh-CN': '收银员' },
  'Nhân viên in phiếu': { en: 'Printed by', 'zh-CN': '打印操作员' },
  'Khách hàng': { en: 'Customer', 'zh-CN': '顾客' },
  'Tại bàn': { en: 'Dine in', 'zh-CN': '堂食' },
  'Mang về': { en: 'Takeaway', 'zh-CN': '外带' },
  'Tạm tính': { en: 'Subtotal', 'zh-CN': '小计' },
  Thuế: { en: 'Tax', 'zh-CN': '税额' },
  'Tổng cộng': { en: 'TOTAL', 'zh-CN': '合计' },
  'Tiền khách đưa': { en: 'Tendered', 'zh-CN': '实收金额' },
  'Tiền thừa': { en: 'Change', 'zh-CN': '找零' },
  'Phương thức thanh toán': { en: 'Payment', 'zh-CN': '支付方式' },
  'Tiền mặt': { en: 'Cash', 'zh-CN': '现金' },
  Thẻ: { en: 'Card', 'zh-CN': '银行卡' },
  'Chuyển khoản': { en: 'Bank transfer', 'zh-CN': '银行转账' },
  'Ghi chú': { en: 'Notes', 'zh-CN': '备注' },
  'Phạm vi máy in không hợp lệ.': { en: 'Invalid printer scope.', 'zh-CN': '打印机范围无效。' },
  'Cấu hình máy in không hợp lệ.': { en: 'Invalid printer settings.', 'zh-CN': '打印机设置无效。' },
  'Vui lòng chọn máy in đã cài trên máy tính.': {
    en: 'Select an installed system printer.',
    'zh-CN': '请选择电脑上已安装的打印机。',
  },
  'Máy in mạng cần địa chỉ IPv4 nội bộ hợp lệ.': {
    en: 'Enter a valid private IPv4 address for the network printer.',
    'zh-CN': '请输入网络打印机的有效内网 IPv4 地址。',
  },
  'Không lưu được máy in trên thiết bị. Vui lòng kiểm tra quyền lưu trữ.': {
    en: 'Printer settings could not be saved on this device. Check storage permissions.',
    'zh-CN': '无法在此设备保存打印机设置，请检查存储权限。',
  },
  'Không có món cho khu vực in đã chọn.': {
    en: 'No items are routed to this printing station.',
    'zh-CN': '没有分配到该打印区域的商品。',
  },
  'Không tạo được hình ảnh phiếu in.': {
    en: 'The receipt image could not be rendered.',
    'zh-CN': '无法生成小票图像。',
  },
  'Phiếu quá dài. Hãy giảm cỡ chữ hoặc chia đơn.': {
    en: 'The ticket is too long. Reduce the font size or split the order.',
    'zh-CN': '小票过长，请缩小字号或拆分订单。',
  },
  'Logo không hợp lệ. Chọn ảnh PNG hoặc JPEG nhỏ hơn 150 KB.': {
    en: 'Invalid logo. Select a PNG or JPEG under 150 KB.',
    'zh-CN': '标志图像无效，请选择小于 150 KB 的 PNG 或 JPEG。',
  },
  'Không kết nối được QZ Tray. Mở QZ Tray và cho phép kết nối POS.': {
    en: 'Could not connect to QZ Tray. Start QZ Tray and approve the POS connection.',
    'zh-CN': '无法连接 QZ Tray，请启动 QZ Tray 并允许 POS 连接。',
  },
  'Chưa xác nhận được lệnh in. Kiểm tra máy in trước khi thử lại để tránh in trùng.': {
    en: 'Print submission is uncertain. Check the printer before retrying to avoid duplicates.',
    'zh-CN': '无法确认打印任务是否提交，请先检查打印机，以免重复打印。',
  },
  'Không tìm thấy lệnh in.': { en: 'Print job not found.', 'zh-CN': '未找到打印任务。' },
  'Lệnh in đang được gửi. Kiểm tra máy in trước khi xử lý lại.': {
    en: 'This print job is being submitted. Check the printer before attempting recovery.',
    'zh-CN': '该打印任务正在提交，请先检查打印机再处理。',
  },
  'Không thể tự gửi lại lệnh in chưa rõ kết quả.': {
    en: 'An uncertain print job requires a manual retry.',
    'zh-CN': '结果不明的打印任务需要手动重试。',
  },
  'Lệnh in đã gửi. Sử dụng In lại nếu cần một bản khác.': {
    en: 'This job was submitted. Use Reprint if another copy is required.',
    'zh-CN': '该任务已提交，如需另一份请使用重印。',
  },
  'Không thể mở hộp thoại in. Kiểm tra quyền cửa sổ in của trình duyệt.': {
    en: 'Could not open the print dialog. Check browser printing permissions.',
    'zh-CN': '无法打开打印对话框，请检查浏览器打印权限。',
  },
  'Phiếu không thuộc chi nhánh đã chọn.': {
    en: 'The ticket does not belong to the selected branch.',
    'zh-CN': '该小票不属于所选分店。',
  },
} as const;
