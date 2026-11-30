/** Canonical messages are Vietnamese; business data and stored order payloads are never translated. */
export type ApiLocale = 'vi' | 'en' | 'zh-CN';
export type ApiTranslation = { en: string; 'zh-CN': string };

export const apiMessages = {
  'Cài đặt in vừa thay đổi ở máy khác. Vui lòng tải lại.': {
    en: 'Print settings changed on another device. Please reload.',
    'zh-CN': '打印设置已在其他设备上更改，请重新加载。',
  },
  'Danh sách khu vực in có sản phẩm không thuộc doanh nghiệp.': {
    en: 'The print routing contains products outside this business.',
    'zh-CN': '打印区域分配包含不属于本企业的商品。',
  },
  'Tiền tệ của đơn không khớp doanh nghiệp. Giữ đơn để đối soát, không đổi nhãn tiền tệ.': {
    en: 'The order currency does not match this business. Keep the order for reconciliation; do not relabel its currency.',
    'zh-CN': '订单币种与本企业不一致。请保留订单以便核对，不要更改其币种标签。',
  },
  'Tiền tệ của bảng giá không khớp đơn hàng. Vui lòng tải lại bảng giá.': {
    en: 'The price quote currency does not match the order. Please reload the price list.',
    'zh-CN': '报价币种与订单不一致，请重新加载价目表。',
  },
  'Thiếu mã xác nhận yêu cầu.': {
    en: 'The request verification header is missing.',
    'zh-CN': '缺少请求验证标头。',
  },
  'Nguồn gửi yêu cầu không được phép.': {
    en: 'This request origin is not allowed.',
    'zh-CN': '不允许此请求来源。',
  },
  'Yêu cầu khác nguồn bị từ chối.': {
    en: 'Cross-site requests are not allowed.',
    'zh-CN': '不允许跨站请求。',
  },
  'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.': {
    en: 'Too many sign-in attempts. Please try again later.',
    'zh-CN': '登录尝试过多，请稍后重试。',
  },
  'Quá nhiều lần xác nhận quản lý không thành công. Vui lòng thử lại sau.': {
    en: 'Too many failed manager approval attempts. Please try again later.',
    'zh-CN': '主管审批验证失败次数过多，请稍后重试。',
  },
  'Tài khoản này đã vượt giới hạn xác nhận quản lý. Vui lòng thử lại sau.': {
    en: 'This account has reached the manager approval attempt limit. Please try again later.',
    'zh-CN': '此账户的主管审批验证次数已达上限，请稍后重试。',
  },
  'Tài khoản quản lý hoặc mật khẩu không hợp lệ.': {
    en: 'The manager account or password is invalid.',
    'zh-CN': '主管账户或密码无效。',
  },
  'Dữ liệu không hợp lệ.': {
    en: 'The submitted data is invalid.',
    'zh-CN': '提交的数据无效。',
  },
  'Dữ liệu đơn không hợp lệ.': {
    en: 'The order data is invalid.',
    'zh-CN': '订单数据无效。',
  },
  'Máy chủ chưa xử lý được. Đơn vẫn nằm trong hàng đợi.': {
    en: 'The server could not process this order. It remains in the sync queue.',
    'zh-CN': '服务器暂时无法处理此订单，订单仍保留在同步队列中。',
  },
  'Vị trí trang không hợp lệ.': {
    en: 'The page cursor is invalid.',
    'zh-CN': '分页位置无效。',
  },
  'Vị trí hàng đợi bếp không hợp lệ.': {
    en: 'The kitchen queue cursor is invalid.',
    'zh-CN': '厨房队列的分页位置无效。',
  },
  'Không tìm thấy đơn hàng.': {
    en: 'Order not found.',
    'zh-CN': '未找到订单。',
  },
  'Đơn vừa thay đổi. Vui lòng tải lại.': {
    en: 'This order has changed. Please refresh it.',
    'zh-CN': '此订单已更新，请刷新。',
  },
  'Đơn đã hủy không thể chuyển trạng thái.': {
    en: 'A voided order cannot change its kitchen status.',
    'zh-CN': '已作废的订单无法更改制作状态。',
  },
  'Chỉ được chuyển sang bước chế biến kế tiếp.': {
    en: 'Only the next preparation step is allowed.',
    'zh-CN': '只能进入下一制作步骤。',
  },
  'Sản phẩm vừa thay đổi hoặc không tồn tại. Vui lòng tải lại.': {
    en: 'The product has changed or no longer exists. Please refresh.',
    'zh-CN': '商品已更新或不存在，请刷新。',
  },
  'Mã điều chỉnh đã được sử dụng cho dữ liệu khác.': {
    en: 'This adjustment ID has already been used for different data.',
    'zh-CN': '此库存调整编号已用于其他数据。',
  },
  'Không tìm thấy sản phẩm.': {
    en: 'Product not found.',
    'zh-CN': '未找到商品。',
  },
  'Realtime chưa sẵn sàng; hệ thống vẫn tự tải lại dữ liệu.': {
    en: 'Live updates are unavailable; the application will still refresh data automatically.',
    'zh-CN': '实时更新暂不可用，应用仍会自动刷新数据。',
  },
  'API không tồn tại.': {
    en: 'API endpoint not found.',
    'zh-CN': '未找到 API 接口。',
  },
  'Mã hoặc dữ liệu đã tồn tại.': {
    en: 'This code or record already exists.',
    'zh-CN': '此编码或记录已存在。',
  },
  'Dữ liệu gửi vượt giới hạn 1 MiB. Vui lòng giảm số đơn trong lượt đồng bộ.': {
    en: 'The request exceeds the 1 MiB limit. Send fewer orders in this sync batch.',
    'zh-CN': '请求数据超过 1 MiB 限制，请减少本次同步的订单数量。',
  },
  'Nội dung JSON không hợp lệ.': {
    en: 'The JSON request body is invalid.',
    'zh-CN': 'JSON 请求内容无效。',
  },
  'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.': {
    en: 'The server could not process this request. Please try again.',
    'zh-CN': '服务器暂时无法处理此请求，请重试。',
  },
  'Bạn không có quyền thao tác tại chi nhánh này.': {
    en: 'You do not have permission to perform this action at this branch.',
    'zh-CN': '您无权在此门店执行此操作。',
  },
  'Email hoặc mật khẩu không đúng.': {
    en: 'The email or password is incorrect.',
    'zh-CN': '电子邮箱或密码错误。',
  },
  'Vui lòng đăng nhập để đồng bộ dữ liệu.': {
    en: 'Please sign in to synchronize data.',
    'zh-CN': '请先登录以同步数据。',
  },
  'Phiên đăng nhập đã hết hạn. Đơn chưa đồng bộ vẫn được giữ trên máy.': {
    en: 'Your session has expired. Unsynced orders are still saved on this device.',
    'zh-CN': '登录会话已过期，未同步的订单仍保存在此设备上。',
  },
  'Dữ liệu giá không hợp lệ.': {
    en: 'The price quote data is invalid.',
    'zh-CN': '报价数据无效。',
  },
  'Chữ ký bảng giá không hợp lệ.': {
    en: 'The price quote signature is invalid.',
    'zh-CN': '报价签名无效。',
  },
  'Không đọc được dữ liệu giá.': {
    en: 'The price quote could not be read.',
    'zh-CN': '无法读取报价数据。',
  },
  'Bảng giá đã quá hạn 72 giờ. Giữ đơn để quản lý đối soát, không thu tiền lại.': {
    en: 'The price quote has exceeded its 72-hour validity. Keep the order for manager reconciliation; do not charge the customer again.',
    'zh-CN': '报价已超过 72 小时有效期。请保留订单交由主管核对，勿再次向顾客收款。',
  },
  'Giá trị đơn vượt giới hạn cho phép.': {
    en: 'The order amount exceeds the permitted limit.',
    'zh-CN': '订单金额超过允许上限。',
  },
  'Mã đơn đã tồn tại với nội dung hoặc tài khoản khác.': {
    en: 'This order ID already exists with different data or a different account.',
    'zh-CN': '此订单编号已被其他数据或账户使用。',
  },
  'Thời gian đơn nằm ngoài cửa sổ đồng bộ. Giữ đơn để quản lý đối soát.': {
    en: 'The order time is outside the sync window. Keep the order for manager reconciliation.',
    'zh-CN': '订单时间超出同步有效期，请保留订单交由主管核对。',
  },
  'Chế độ offline chỉ hỗ trợ thu tiền mặt.': {
    en: 'Offline mode supports cash payments only.',
    'zh-CN': '离线模式仅支持现金收款。',
  },
  'Bảng giá không thuộc tài khoản, chi nhánh hoặc sản phẩm này.': {
    en: 'This price quote does not belong to the current account, branch, or product.',
    'zh-CN': '此报价不属于当前账户、门店或商品。',
  },
  'Thời gian đơn không phù hợp bảng giá đã lưu.': {
    en: 'The order time is outside the saved price quote validity period.',
    'zh-CN': '订单时间不在已保存报价的有效期内。',
  },
  'Số tiền khách đưa chưa đủ thanh toán.': {
    en: 'The cash received is less than the amount due.',
    'zh-CN': '顾客支付的现金不足。',
  },
  'Bàn không thuộc chi nhánh đã chọn.': {
    en: 'This table does not belong to the selected branch.',
    'zh-CN': '此餐桌不属于所选门店。',
  },
  'Sản phẩm không còn tồn tại.': {
    en: 'The product no longer exists.',
    'zh-CN': '该商品已不存在。',
  },
  'Đơn vừa được cập nhật ở máy khác. Vui lòng tải lại.': {
    en: 'This order was updated on another device. Please refresh it.',
    'zh-CN': '此订单已在其他设备上更新，请刷新。',
  },
  'Đơn này đã được hủy.': {
    en: 'This order has already been voided.',
    'zh-CN': '此订单已作废。',
  },
  'Mỗi sản phẩm chỉ xuất hiện một lần trong đơn.': {
    en: 'Each product may appear only once in an order.',
    'zh-CN': '每件商品在订单中只能出现一次。',
  },
  'Vui lòng chọn bàn.': {
    en: 'Please select a table.',
    'zh-CN': '请选择餐桌。',
  },
  'Đơn mang đi không có bàn.': {
    en: 'Takeaway orders cannot have a table.',
    'zh-CN': '外带订单不能指定餐桌。',
  },
  '{name}: đã ngừng kinh doanh; đơn offline cần đối soát.': {
    en: '{name}: no longer sold; the offline order needs reconciliation.',
    'zh-CN': '{name}：已停售，离线订单需要核对。',
  },
  '{name}: tồn kho {balance}; cần kiểm kê.': {
    en: '{name}: stock is {balance}; a stock count is required.',
    'zh-CN': '{name}：库存为 {balance}，需要盘点。',
  },
} as const satisfies Record<string, ApiTranslation>;

const knownMessages: Readonly<Record<string, ApiTranslation>> = apiMessages;
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templateMessages = Object.entries(apiMessages)
  .filter(([key]) => /\{\w+\}/.test(key))
  .map(([key, translations]) => {
    const names: string[] = [];
    let position = 0;
    let pattern = '^';
    for (const match of key.matchAll(/\{(\w+)\}/g)) {
      pattern += escapeRegex(key.slice(position, match.index)) + '([\\s\\S]+?)';
      names.push(match[1]);
      position = match.index! + match[0].length;
    }
    pattern += escapeRegex(key.slice(position)) + '$';
    return { names, pattern: new RegExp(pattern), translations };
  });

/** Translate presentation strings only. Unknown messages keep their original content. */
export function translateApiMessage(message: string, locale: ApiLocale): string {
  if (locale === 'vi') return message;
  const exact = knownMessages[message];
  if (exact) return exact[locale];
  for (const template of templateMessages) {
    const match = template.pattern.exec(message);
    if (!match) continue;
    const values = Object.fromEntries(template.names.map((name, index) => [name, match[index + 1]]));
    return template.translations[locale].replace(
      /\{(\w+)\}/g,
      (placeholder, name: string) => values[name] ?? placeholder
    );
  }
  return message;
}
