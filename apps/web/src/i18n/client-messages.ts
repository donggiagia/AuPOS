/** Canonical Vietnamese messages are retained in local records, independent of display language. */
export const clientMessages = {
  'Không thể hoàn tất thao tác.': {
    en: 'The operation could not be completed.',
    'zh-CN': '无法完成此操作。',
  },
  'Chi nhánh này chưa được tải về máy. Cần có mạng để mở lần đầu.': {
    en: 'This branch has not been downloaded to this device. Connect to the server to open it for the first time.',
    'zh-CN': '此设备尚未下载该门店的数据。首次打开需要联网。',
  },
  'Dữ liệu offline đã hết hạn 72 giờ. Kết nối lại để cập nhật bảng giá.': {
    en: 'The 72-hour offline data window has expired. Reconnect to update prices.',
    'zh-CN': '离线数据的72小时有效期已结束。请重新连接以更新价格。',
  },
  '{count} đơn cần kiểm tra. Mở mục Đồng bộ để xem chi tiết; dữ liệu vẫn được giữ trên máy.': {
    en: '{count} orders need review. Open Sync for details; the records are still saved on this device.',
    'zh-CN': '有{count}笔订单需要核查。请打开“同步”查看详情；数据仍保存在此设备上。',
  },
  'Còn đơn trên máy của {email}. Vui lòng đăng nhập đúng tài khoản để đồng bộ.': {
    en: 'This device has pending orders for {email}. Sign in with that account to sync them.',
    'zh-CN': '此设备上仍有{email}的待同步订单。请使用该账号登录以进行同步。',
  },
  'Chưa bật được chế độ offline: {detail}': {
    en: 'Offline mode could not be enabled: {detail}',
    'zh-CN': '无法启用离线模式：{detail}',
  },
  'Còn đơn chưa đồng bộ của {email}. Đăng nhập lại đúng tài khoản này để xử lý trước.': {
    en: 'There are unsynced orders for {email}. Sign in with that account to resolve them first.',
    'zh-CN': '{email}仍有未同步的订单。请先使用该账号登录并处理。',
  },
  'Còn đơn chưa đồng bộ hoặc cần xử lý. Hoàn tất đồng bộ trước khi đăng xuất.': {
    en: 'Some orders are unsynced or need review. Resolve them before signing out.',
    'zh-CN': '仍有未同步或需要核查的订单。请先完成处理再退出登录。',
  },
  'Cần có mạng để kết thúc phiên an toàn.': {
    en: 'Connect to the server to end this session securely.',
    'zh-CN': '请连接服务器以安全结束会话。',
  },
  'Bạn không được phân quyền chi nhánh này.': {
    en: 'You do not have access to this branch.',
    'zh-CN': '您没有访问此门店的权限。',
  },
  'Đang lưu đơn, vui lòng chờ.': { en: 'Saving the order. Please wait.', 'zh-CN': '正在保存订单，请稍候。' },
  'Vui lòng đăng nhập lại trước khi bán hàng.': {
    en: 'Please sign in again before making a sale.',
    'zh-CN': '请重新登录后再进行销售。',
  },
  'Chi nhánh đang được cập nhật. Vui lòng chờ tải xong.': {
    en: 'The branch is being updated. Please wait for it to finish loading.',
    'zh-CN': '正在更新门店数据，请等待加载完成。',
  },
  'Bảng giá offline đã hết hạn. Kết nối máy chủ để cập nhật.': {
    en: 'Offline prices have expired. Connect to the server to update them.',
    'zh-CN': '离线价格已过期。请连接服务器进行更新。',
  },
  'Chưa có món trong đơn.': { en: 'There are no items in this order.', 'zh-CN': '订单中尚无商品。' },
  'Đơn tối đa 100 món khác nhau; gộp số lượng của món trùng.': {
    en: 'An order can contain up to 100 different items. Combine quantities of duplicate items.',
    'zh-CN': '每笔订单最多包含100种不同商品。重复商品请合并数量。',
  },
  'Số lượng hoặc trạng thái món không hợp lệ.': {
    en: 'The item quantity or availability is invalid.',
    'zh-CN': '商品数量或状态无效。',
  },
  'Giỏ hàng thuộc chi nhánh khác. Chọn lại món.': {
    en: 'The cart belongs to another branch. Select the items again.',
    'zh-CN': '购物车属于其他门店。请重新选择商品。',
  },
  'Bảng giá trong giỏ không hợp lệ. Tải lại và chọn lại món.': {
    en: 'The cart contains invalid price data. Reload and select the items again.',
    'zh-CN': '购物车中的价格数据无效。请重新加载并选择商品。',
  },
  'Giỏ hàng thuộc tài khoản hoặc chi nhánh khác. Chọn lại món trước khi thu tiền.': {
    en: 'The cart belongs to another account or branch. Select the items again before collecting payment.',
    'zh-CN': '购物车属于其他账号或门店。请重新选择商品后再收款。',
  },
  'Giá trong giỏ đã hết hạn hoặc giờ máy chưa đúng. Kiểm tra giờ và chọn lại món để cập nhật giá.': {
    en: 'Cart prices have expired or the device clock is incorrect. Check the clock and select the items again to refresh prices.',
    'zh-CN': '购物车价格已过期或设备时间不正确。请检查时间并重新选择商品以更新价格。',
  },
  'Giá trong giỏ không khớp bảng giá đã nhận. Chọn lại món.': {
    en: 'Cart prices do not match the downloaded price list. Select the items again.',
    'zh-CN': '购物车价格与已下载的价目表不一致。请重新选择商品。',
  },
  'Khi offline chỉ ghi nhận thanh toán tiền mặt.': {
    en: 'Only cash payments can be recorded while offline.',
    'zh-CN': '离线时仅支持记录现金付款。',
  },
  'Hãy chọn bàn phục vụ.': { en: 'Please select a table.', 'zh-CN': '请选择餐桌。' },
  'Giá trị đơn vượt giới hạn cho phép.': {
    en: 'The order amount exceeds the allowed limit.',
    'zh-CN': '订单金额超出允许的上限。',
  },
  'Tiền khách đưa chưa đủ thanh toán.': {
    en: 'The amount received is less than the amount due.',
    'zh-CN': '实收金额不足以支付订单。',
  },
  'Đơn {receipt} đã lưu trên máy. Chưa cập nhật được trạng thái; không thu tiền hoặc lập lại đơn này. {detail}':
    {
      en: 'Order {receipt} is saved on this device. Its status could not be refreshed; do not collect payment or create this order again. {detail}',
      'zh-CN': '订单{receipt}已保存在此设备上，但暂时无法更新状态；请勿重复收款或重新创建该订单。{detail}',
    },
  'Thao tác quản lý cần kết nối máy chủ và phiên đăng nhập hợp lệ.': {
    en: 'Management actions require a server connection and a valid session.',
    'zh-CN': '管理操作需要连接服务器并保持有效登录。',
  },
  'Không tìm thấy đơn của tài khoản hiện tại.': {
    en: 'The order was not found for the current account.',
    'zh-CN': '未找到属于当前账号的订单。',
  },
  'Vui lòng đăng nhập lại để đồng bộ.': {
    en: 'Please sign in again to sync.',
    'zh-CN': '请重新登录以进行同步。',
  },
  'Cần kiểm tra đơn hàng.': { en: 'This order needs review.', 'zh-CN': '此订单需要核查。' },
  'Máy chủ chưa xác nhận đơn. Sẽ gửi lại cùng mã đơn.': {
    en: 'The server has not acknowledged this order. It will be retried with the same order ID.',
    'zh-CN': '服务器尚未确认此订单。系统将使用相同订单编号重试。',
  },
  'Lỗi đồng bộ.': { en: 'Sync failed.', 'zh-CN': '同步失败。' },
  'Máy chủ trả về lỗi {status}.': {
    en: 'The server returned error {status}.',
    'zh-CN': '服务器返回错误{status}。',
  },
  'Chưa kết nối được máy chủ. Đơn đã lưu trên máy sẽ tự đồng bộ khi kết nối trở lại.': {
    en: 'The server is unreachable. Orders saved on this device will sync when the connection returns.',
    'zh-CN': '暂时无法连接服务器。设备上已保存的订单将在恢复连接后自动同步。',
  },
  'Giao diện cần tải lại': { en: 'Please reload the app', 'zh-CN': '请重新加载应用' },
  'Các đơn đã lưu trong máy vẫn được giữ. Hãy tải lại để tiếp tục.': {
    en: 'Orders saved on this device are retained. Reload to continue.',
    'zh-CN': '已保存在此设备上的订单仍然保留。请重新加载以继续。',
  },
  'Tải lại POS AU': { en: 'Reload POS AU', 'zh-CN': '重新加载 POS AU' },
  'Đang mở POS AU…': { en: 'Opening POS AU…', 'zh-CN': '正在打开 POS AU…' },
  'POS AU · Không gián đoạn bán hàng': { en: 'POS AU · Keep sales moving', 'zh-CN': 'POS AU · 销售不中断' },
  'POS AU — Bán hàng, quản lý chi nhánh và đồng bộ offline.': {
    en: 'POS AU — Sales, branch management and offline sync.',
    'zh-CN': 'POS AU — 销售、门店管理与离线同步。',
  },
  'Đơn vị tiền trong giỏ không khớp bảng giá. Tải lại danh mục trước khi thu tiền.': {
    en: 'The cart currency does not match the price list. Reload the menu before taking payment.',
    'zh-CN': '购物车币种与价目表不一致。请在收款前重新加载菜单。',
  },
} as const satisfies Record<string, { en: string; 'zh-CN': string }>;
