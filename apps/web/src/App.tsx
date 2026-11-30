import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type {
  Currency,
  KitchenStatus,
  LocalOrder,
  Order,
  PaymentMethod,
  Product,
  ProductInput,
  ServiceType,
} from '@pos/shared';
import { usePos } from './lib/use-pos';
import { formatMoneyInput, parseMoneyInput } from './lib/money';
import { defaultPrintSettings } from '@pos/shared/printing';
import { PrintSettings, ReceiptPrintPanel } from './components/PrintSettings';
import { Icon, ProductArt, type IconName } from './components/Icons';
import { Modal } from './components/Modal';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { useI18n } from './i18n/react';
import './styles.css';

type View = 'pos' | 'orders' | 'kitchen' | 'inventory' | 'products' | 'dashboard' | 'sync' | 'settings';
type Pos = ReturnType<typeof usePos>;
type CartItem = { product: Product; quantity: number };
const ALL_CATEGORY = '__pos_all__';
const paymentLabels: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  card: 'Thẻ',
  transfer: 'Chuyển khoản',
};
const kitchenLabels: Record<KitchenStatus, string> = {
  new: 'Mới nhận',
  preparing: 'Đang làm',
  ready: 'Sẵn sàng',
  served: 'Đã phục vụ',
};
const viewTitles: Record<View, string> = {
  pos: 'Bán hàng',
  orders: 'Đơn hàng',
  kitchen: 'Bếp & pha chế',
  inventory: 'Tồn kho',
  products: 'Thực đơn',
  dashboard: 'Tổng quan',
  sync: 'Đồng bộ dữ liệu',
  settings: 'Cài đặt',
};
const roleLabels = { admin: 'Quản trị hệ thống', manager: 'Quản lý', cashier: 'Thu ngân' };

function Brand({ light = false }: { light?: boolean }) {
  const { t } = useI18n();

  return (
    <div className={`brand ${light ? 'brand-light' : ''}`}>
      <span className="brand-mark">
        <span />
        <span />
        <span />
      </span>
      <div>
        POS<span className="brand-au"> AU</span>
        <small>{t('Gọn việc bán hàng')}</small>
      </div>
    </div>
  );
}

function Empty({
  icon = 'receipt',
  title,
  text,
  children,
}: {
  icon?: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={30} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

function Login({ pos }: { pos: Pos }) {
  const { t } = useI18n();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await pos.login(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đăng nhập.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="login-page">
      <section className="login-story">
        <Brand light />
        <div className="login-intro">
          <span className="eyebrow light">{t('MỘT KHÔNG GIAN. MỌI CHI NHÁNH.')}</span>
          <h1>
            {t('Bán hàng liền mạch.')}
            <br />
            <em>{t('Quản lý thảnh thơi.')}</em>
          </h1>
          <p>
            {t('Từ ly cà phê đầu tiên đến đơn hàng cuối ngày,')}
            <br />
            {t('mọi hoạt động luôn trong tầm tay.')}
          </p>
          <div className="login-art">
            <ProductArt name="Cà phê sữa" category="Cà phê" />
            <span className="floating-pill">
              <Icon name="check" size={16} /> {t('Mỗi đơn hàng đều được lưu')}
            </span>
          </div>
        </div>
        <p className="login-foot">{t('POS AU · Nền tảng bán hàng đa chi nhánh')}</p>
      </section>
      <section className="login-form-side">
        <div className="login-form">
          <LanguageSwitcher className="login-language" />
          <span className="overline">{t('CHÀO MỪNG TRỞ LẠI')}</span>
          <h2>{t('Bắt đầu ngày mới')}</h2>
          <p>{t('Đăng nhập vào không gian làm việc của bạn.')}</p>
          {pos.authRequired && (
            <div className="notice warning">
              <Icon name="lock" />
              <span>
                {t('Phiên làm việc cần xác thực lại. Các đơn chờ đồng bộ vẫn được giữ trên máy này.')}
              </span>
            </div>
          )}
          <form onSubmit={submit}>
            <label>
              {t('Email')}
              <input
                type="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('tenban@cuahang.vn')}
                autoComplete="username"
                required
              />
            </label>
            <label>
              {t('Mật khẩu')}
              <input
                type="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Nhập mật khẩu')}
                autoComplete="current-password"
                minLength={8}
                required
              />
            </label>
            {(error || pos.error) && (
              <div className="form-error" role="alert">
                {t(error || pos.error || '')}
              </div>
            )}
            <button className="button primary login-submit" disabled={busy || !pos.online} type="submit">
              {busy ? t('Đang đăng nhập…') : t('Đăng nhập')}
              <Icon name="arrow" />
            </button>
          </form>
          <div className="login-help">
            <Icon name="lock" size={16} />
            <span>
              {t('Sử dụng tài khoản do quản trị viên cấp.')}
              <br />
              {t('Lần đăng nhập đầu tiên cần kết nối Internet.')}
            </span>
          </div>
          {!pos.online && (
            <p className="form-error">{t('Chưa kết nối được máy chủ. Vui lòng kiểm tra mạng.')}</p>
          )}
        </div>
        <span className="login-footer">{t('Được xây dựng cho nhịp làm việc của bạn.')}</span>
      </section>
    </main>
  );
}

export default function App() {
  const { t, money, number } = useI18n();

  const pos = usePos();
  const [view, setView] = useState<View>('pos');
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(ALL_CATEGORY);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [serviceType, setServiceType] = useState<ServiceType>('takeaway');
  const [tableId, setTableId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const lastOwner = useRef<string | null>(null);
  const canManage = pos.session?.user.role !== 'cashier';
  const pending = pos.localOrders.filter((order) => order.syncStatus !== 'synced');
  const products = useMemo(() => projectedProducts(pos), [pos.bootstrap, pos.localOrders, pos.orders]);
  const hasLocalStock = pending.some((order) => order.branchId === pos.bootstrap?.branch.id);
  const categories = useMemo(
    () => [ALL_CATEGORY, ...new Set(products.filter((p) => p.active).map((p) => p.category))],
    [products]
  );
  const visibleProducts = useMemo(() => {
    const term = normalize(search);
    return products.filter(
      (p) =>
        p.active &&
        (category === ALL_CATEGORY || p.category === category) &&
        normalize(`${p.name} ${p.sku}`).includes(term)
    );
  }, [products, search, category]);
  const totals = useMemo(() => calculateCart(cart), [cart]);
  const totalQuantity = cart.reduce((sum, line) => sum + line.quantity, 0);
  const inform = useCallback((message: string, error = false) => setToast({ message, error }), []);
  const handle = useCallback(
    async (action: () => Promise<unknown>, success?: string) => {
      try {
        await action();
        if (success) inform(success);
      } catch (e) {
        inform(e instanceof Error ? e.message : 'Không thực hiện được thao tác.', true);
      }
    },
    [inform]
  );
  const closeCheckout = useCallback(() => setCheckoutOpen(false), []);
  const closeReceipt = useCallback(() => setReceipt(null), []);
  const ownerKey = pos.session ? `${pos.session.user.tenantId}:${pos.session.user.id}` : null;
  useEffect(() => {
    if (lastOwner.current && lastOwner.current !== ownerKey) {
      setCart([]);
      setCustomerName('');
      setNotes('');
      setTableId(null);
      setServiceType('takeaway');
      setCheckoutOpen(false);
      setReceipt(null);
      setView('pos');
      setMobileNav(false);
    }
    lastOwner.current = ownerKey;
  }, [ownerKey]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setView('pos');
        window.requestAnimationFrame(() => searchRef.current?.focus());
      }
      if (
        e.key === 'F9' &&
        view === 'pos' &&
        cart.length &&
        !checkoutOpen &&
        (serviceType === 'takeaway' || tableId) &&
        (pos.online || pos.offlineReady)
      ) {
        e.preventDefault();
        setCheckoutOpen(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [view, cart.length, checkoutOpen, serviceType, tableId, pos.online, pos.offlineReady]);
  const addProduct = (product: Product) =>
    setCart((previous) => {
      const existing = previous.find((line) => line.product.id === product.id);
      if (existing?.quantity === 999) return previous;
      return existing
        ? previous.map((line) =>
            line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line
          )
        : [...previous, { product, quantity: 1 }];
    });
  const changeQuantity = (id: string, delta: number) =>
    setCart((previous) =>
      previous
        .map((line) =>
          line.product.id === id ? { ...line, quantity: Math.min(999, line.quantity + delta) } : line
        )
        .filter((line) => line.quantity > 0)
    );
  const changeBranch = async (id: string) => {
    if (cart.length && !window.confirm(t('Đổi chi nhánh sẽ xóa giỏ hàng chưa thanh toán. Tiếp tục?'))) return;
    try {
      await pos.selectBranch(id);
      setCart([]);
      setTableId(null);
      setCategory(ALL_CATEGORY);
      setSearch('');
    } catch (e) {
      inform(e instanceof Error ? e.message : 'Không thể đổi chi nhánh.', true);
    }
  };
  const completeCheckout = async (method: PaymentMethod, received: number) => {
    const order = await pos.checkout({
      items: cart,
      serviceType,
      tableId: serviceType === 'dine_in' ? tableId : null,
      customerName,
      notes,
      paymentMethod: method,
      cashReceived: received,
    });
    setCart([]);
    setCustomerName('');
    setNotes('');
    setTableId(null);
    setCheckoutOpen(false);
    setReceipt(order);
  };
  const nav: { key: View; title: string; icon: IconName; manager?: boolean }[] = [
    { key: 'pos', title: 'Bán hàng', icon: 'grid' },
    { key: 'orders', title: 'Đơn hàng', icon: 'receipt' },
    { key: 'kitchen', title: 'Bếp & pha chế', icon: 'chef' },
    { key: 'inventory', title: 'Tồn kho', icon: 'box' },
    { key: 'products', title: 'Thực đơn', icon: 'coffee', manager: true },
    { key: 'dashboard', title: 'Tổng quan', icon: 'chart', manager: true },
    { key: 'sync', title: 'Đồng bộ', icon: 'sync' },
    { key: 'settings', title: 'Cài đặt', icon: 'settings' },
  ];
  if (pos.loading)
    return (
      <main className="boot-screen">
        <Brand />
        <span className="loader" />
        <p>{t('Đang chuẩn bị không gian bán hàng…')}</p>
      </main>
    );
  if (!pos.session || pos.authRequired) return <Login pos={pos} />;
  return (
    <div className="app-shell">
      {mobileNav && (
        <button className="nav-scrim" aria-label={t('Đóng menu')} onClick={() => setMobileNav(false)} />
      )}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <Brand light />
        <span className="sidebar-label">{t('KHÔNG GIAN LÀM VIỆC')}</span>
        <nav aria-label={t('Điều hướng chính')}>
          {nav
            .filter((item) => !item.manager || canManage)
            .map((item) => (
              <button
                key={item.key}
                aria-label={t(item.title)}
                className={`nav-item ${view === item.key ? 'active' : ''}`}
                onClick={() => {
                  setView(item.key);
                  setMobileNav(false);
                }}
              >
                <Icon name={item.icon} />
                <span>{t(item.title)}</span>
                {item.key === 'sync' && pending.length > 0 && (
                  <b className="nav-count">{number(pending.length)}</b>
                )}
                {view === item.key && <i />}
              </button>
            ))}
        </nav>
        <div className="sidebar-note">
          <span className="sidebar-note-icon">
            <Icon name={pos.online ? 'wifi' : 'offline'} size={20} />
          </span>
          <strong>{pos.online ? t('Luôn sẵn sàng phục vụ') : t('Tiếp tục bán hàng')}</strong>
          <p>
            {pos.online
              ? t('Mọi chi nhánh, cùng một nhịp.')
              : t('Đơn được lưu an toàn trên máy và đồng bộ khi có mạng.')}
          </p>
        </div>
        <div className="sidebar-user">
          <span className="avatar">
            {pos.session.user.name
              .split(' ')
              .map((part) => part[0])
              .slice(-2)
              .join('')}
          </span>
          <div>
            <strong>{pos.session.user.name}</strong>
            <small>{t(roleLabels[pos.session.user.role])}</small>
          </div>
          <button
            className="icon-button"
            aria-label={t('Đăng xuất')}
            title={t('Đăng xuất')}
            onClick={() => handle(pos.logout)}
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>
      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              className="icon-button mobile-menu"
              aria-label={t('Mở menu')}
              onClick={() => setMobileNav(true)}
            >
              <Icon name="menu" />
            </button>
            <div>
              <div className="breadcrumb">
                {t('Không gian làm việc')} <span>/</span> {t(viewTitles[view])}
              </div>
              <h1>
                {t(viewTitles[view])}
                <span className="heading-dot">.</span>
              </h1>
            </div>
          </div>
          <div className="topbar-actions">
            <LanguageSwitcher />
            <span className={`connection ${pos.online ? 'connected' : 'disconnected'}`}>
              <span />
              {pos.online ? t('Đã kết nối') : t('Ngoại tuyến')}
            </span>
            <div className="branch-select">
              <Icon name="store" size={18} />
              <select
                aria-label={t('Chi nhánh')}
                value={pos.bootstrap?.branch.id ?? ''}
                onChange={(e) => void changeBranch(e.target.value)}
              >
                {pos.session.branches.map((branch) => (
                  <option value={branch.id} key={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              <Icon name="chevron" size={15} />
            </div>
          </div>
        </header>
        {pos.error && (
          <div className="global-error" role="alert">
            <Icon name="alert" size={18} />
            <span>{t(pos.error)}</span>
            <button className="icon-button" aria-label={t('Ẩn thông báo')} onClick={pos.clearError}>
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        {!pos.online && (
          <div className="offline-strip">
            <Icon name="offline" size={17} />
            <span>
              {pos.offlineReady
                ? t(
                    'Đang bán hàng ngoại tuyến. Chỉ nhận tiền mặt; tồn kho và trạng thái bàn có thể chưa cập nhật.'
                  )
                : t('Chưa sẵn sàng bán ngoại tuyến. Kết nối mạng để tải lại dữ liệu và phiên bán hàng.')}
            </span>
            <button onClick={() => setView('sync')}>
              {t('{count} đơn chờ đồng bộ', { count: number(pending.length) })}
              <Icon name="arrow" size={15} />
            </button>
          </div>
        )}
        {!pos.bootstrap ? (
          <Empty
            icon="store"
            title={t('Đang tải chi nhánh')}
            text={t('Kết nối máy chủ để tải thực đơn và dữ liệu bán hàng.')}
          >
            <button className="button primary" onClick={() => handle(pos.refresh)}>
              {t('Tải lại')}
            </button>
          </Empty>
        ) : (
          <>
            {view === 'pos' && (
              <div className="pos-layout">
                <section className="menu-panel">
                  <div className="menu-toolbar">
                    <div>
                      <h2>
                        {t('Thực đơn hôm nay')}{' '}
                        <span>{number(products.filter((product) => product.active).length)}</span>
                      </h2>
                      <p>{t('Chọn món và tạo đơn hàng mới.')}</p>
                    </div>
                    <div className="search-field">
                      <Icon name="search" size={19} />
                      <input
                        ref={searchRef}
                        aria-label={t('Tìm món hoặc mã sản phẩm')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('Tìm món, mã sản phẩm…')}
                      />
                      <kbd>F2</kbd>
                    </div>
                  </div>
                  <div className="category-tabs" role="group" aria-label={t('Danh mục món')}>
                    {categories.map((item) => (
                      <button
                        key={item}
                        className={category === item ? 'selected' : ''}
                        onClick={() => setCategory(item)}
                      >
                        {item === ALL_CATEGORY && <Icon name="grid" size={16} />}{' '}
                        {item === ALL_CATEGORY ? t('Tất cả') : item}
                      </button>
                    ))}
                  </div>
                  <div className="menu-caption">
                    <span>{t('{count} món sẵn sàng', { count: number(visibleProducts.length) })}</span>
                    <span>
                      <span className="tiny-dot" />
                      {hasLocalStock ? t('Tồn kho ước tính trên máy này') : t('Giá chưa gồm thuế nếu có')}
                    </span>
                  </div>
                  {visibleProducts.length ? (
                    <div className="product-grid">
                      {visibleProducts.map((product) => (
                        <button
                          key={product.id}
                          className="product-card"
                          onClick={() => addProduct(product)}
                          aria-label={t('Thêm {name}', { name: product.name })}
                        >
                          <div className="product-image" style={{ background: safeColor(product.color) }}>
                            <span className={`stock-pill ${product.stock <= 5 ? 'stock-low' : ''}`}>
                              {product.stock <= 0
                                ? t('Hết hàng · {stock}', { stock: number(product.stock) })
                                : t('Còn {stock}', { stock: number(product.stock) })}
                            </span>
                            <ProductArt name={product.name} category={product.category} />
                          </div>
                          <div className="product-info">
                            <span className="product-category">{product.category}</span>
                            <h3>{product.name}</h3>
                            <div className="product-bottom">
                              <strong>{money(product.price)}</strong>
                              <span className="add-product">
                                <Icon name="plus" size={17} />
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      icon="search"
                      title={t('Không tìm thấy món')}
                      text={t('Thử tên khác hoặc chọn danh mục Tất cả.')}
                    />
                  )}
                  <div className="menu-bottom-note">
                    <Icon name="lock" size={14} />
                    <span>{t('Đơn hàng được lưu trên thiết bị trước khi đồng bộ.')}</span>
                    <span>POS AU</span>
                  </div>
                </section>
                <aside className="cart-panel">
                  <div className="cart-title">
                    <div>
                      <span className="overline">{t('ĐƠN HÀNG HIỆN TẠI')}</span>
                      <h2>
                        {t('Đơn mới')} <span className="count-tag">{number(totalQuantity)}</span>
                      </h2>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={t('Xóa giỏ hàng')}
                      disabled={!cart.length}
                      onClick={() => {
                        if (window.confirm(t('Xóa toàn bộ món trong giỏ hàng?'))) setCart([]);
                      }}
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  </div>
                  <div className="service-tabs">
                    <button
                      className={serviceType === 'takeaway' ? 'selected' : ''}
                      onClick={() => setServiceType('takeaway')}
                    >
                      <Icon name="bag" size={17} />
                      {t('Mang về')}
                    </button>
                    <button
                      className={serviceType === 'dine_in' ? 'selected' : ''}
                      onClick={() => setServiceType('dine_in')}
                    >
                      <Icon name="table" size={17} />
                      {t('Tại bàn')}
                    </button>
                  </div>
                  {serviceType === 'dine_in' && (
                    <label className="table-field">
                      {t('Chọn bàn')}
                      <select value={tableId ?? ''} onChange={(e) => setTableId(e.target.value || null)}>
                        <option value="">{t('Chọn bàn phục vụ')}</option>
                        {pos.bootstrap.tables.map((table) => (
                          <option key={table.id} value={table.id}>
                            {table.name} · {t('{count} chỗ', { count: number(table.seats) })}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="cart-items">
                    {!cart.length ? (
                      <Empty
                        icon="bag"
                        title={t('Sẵn sàng cho đơn đầu tiên')}
                        text={t('Chạm vào món trong thực đơn để thêm vào đơn hàng.')}
                      />
                    ) : (
                      cart.map((line) => (
                        <div className="cart-item" key={line.product.id}>
                          <div className="cart-thumb" style={{ background: safeColor(line.product.color) }}>
                            <ProductArt name={line.product.name} category={line.product.category} compact />
                          </div>
                          <div className="cart-item-main">
                            <strong>{line.product.name}</strong>
                            <span>{money(line.product.price)}</span>
                            <div className="quantity-control">
                              <button
                                aria-label={t('Giảm {name}', { name: line.product.name })}
                                onClick={() => changeQuantity(line.product.id, -1)}
                              >
                                <Icon name="minus" size={13} />
                              </button>
                              <b>{number(line.quantity)}</b>
                              <button
                                aria-label={t('Tăng {name}', { name: line.product.name })}
                                disabled={line.quantity >= 999}
                                onClick={() => changeQuantity(line.product.id, 1)}
                              >
                                <Icon name="plus" size={13} />
                              </button>
                            </div>
                          </div>
                          <strong className="cart-line-total">
                            {money(line.product.price * line.quantity)}
                          </strong>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="cart-footer">
                    <div className="customer-field">
                      <Icon name="user" size={17} />
                      <input
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        maxLength={100}
                        aria-label={t('Tên khách hàng')}
                        placeholder={t('Tên khách hàng (không bắt buộc)')}
                      />
                    </div>
                    <textarea
                      className="order-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      maxLength={500}
                      aria-label={t('Ghi chú đơn hàng')}
                      placeholder={t('Ghi chú: ít đá, ít đường…')}
                      rows={2}
                    />
                    <div className="totals-row">
                      <span>{t('Tạm tính')}</span>
                      <span>{money(totals.subtotal)}</span>
                    </div>
                    <div className="totals-row">
                      <span>{t('Thuế')}</span>
                      <span>{money(totals.tax)}</span>
                    </div>
                    <div className="totals-row grand-total">
                      <strong>{t('Tổng thanh toán')}</strong>
                      <strong>{money(totals.total)}</strong>
                    </div>
                    <button
                      className="button primary checkout-button"
                      disabled={
                        !cart.length ||
                        (!pos.online && !pos.offlineReady) ||
                        (serviceType === 'dine_in' && !tableId)
                      }
                      onClick={() => setCheckoutOpen(true)}
                    >
                      <span>
                        {t('Thanh toán')} <kbd>F9</kbd>
                      </span>
                      <Icon name="arrow" />
                    </button>
                    <p className="checkout-note">
                      <Icon name="check" size={12} />
                      {t('Lưu đơn và chuyển đến bếp sau khi đồng bộ')}
                    </p>
                  </div>
                </aside>
              </div>
            )}
            {view === 'orders' && <OrdersView pos={pos} onReceipt={setReceipt} handle={handle} />}
            {view === 'kitchen' && <KitchenView pos={pos} handle={handle} />}
            {view === 'inventory' && <InventoryView pos={pos} canManage={canManage} inform={inform} />}
            {view === 'products' && canManage && <ProductsView pos={pos} inform={inform} />}
            {view === 'dashboard' && canManage && <DashboardView pos={pos} handle={handle} />}
            {view === 'sync' && <SyncView pos={pos} handle={handle} />}
            {view === 'settings' && (
              <PrintSettings
                key={`${pos.bootstrap.user.tenantId}:${pos.bootstrap.branch.id}`}
                bootstrap={pos.bootstrap}
                online={pos.online}
                onRefresh={pos.refresh}
              />
            )}
          </>
        )}
      </main>
      {checkoutOpen && (
        <CheckoutModal
          total={totals.total}
          currency={pos.bootstrap?.currency ?? 'VND'}
          count={totalQuantity}
          online={pos.online}
          onClose={closeCheckout}
          onSubmit={completeCheckout}
        />
      )}
      {receipt && (
        <ReceiptModal
          order={receipt}
          pos={pos}
          branchName={pos.session.branches.find((branch) => branch.id === receipt.branchId)?.name ?? ''}
          pending={
            pos.localOrders.find((local) => local.id === receipt.id)?.syncStatus !== 'synced' &&
            !pos.orders.some((order) => order.id === receipt.id)
          }
          review={pos.localOrders.find((local) => local.id === receipt.id)?.syncStatus === 'review'}
          onClose={closeReceipt}
        />
      )}
      {toast && (
        <div className={`toast ${toast.error ? 'toast-error' : ''}`} role={toast.error ? 'alert' : 'status'}>
          <Icon name={toast.error ? 'alert' : 'check'} size={18} />
          <span>{t(toast.message)}</span>
          <button className="icon-button" aria-label={t('Đóng thông báo')} onClick={() => setToast(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function CheckoutModal({
  total,
  currency,
  count,
  online,
  onClose,
  onSubmit,
}: {
  total: number;
  currency: Currency;
  count: number;
  online: boolean;
  onClose: () => void;
  onSubmit: (method: PaymentMethod, cash: number) => Promise<void>;
}) {
  const { t, money, number } = useI18n(currency);

  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cash, setCash] = useState(formatMoneyInput(total, currency));
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const received = parseMoneyInput(cash, currency);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (method === 'cash' && (received === null || received < total))
        throw new Error('Số tiền nhập không hợp lệ.');
      await onSubmit(method, method === 'cash' ? received! : total);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu đơn hàng.');
      setBusy(false);
    }
  };
  const cashOptions = [
    ...new Set([
      total,
      ...(currency === 'AUD'
        ? [500, 1000, 2000, 5000, 10000, Math.ceil(total / 10000) * 10000].filter((value) => value >= total)
        : [
            Math.ceil(total / 50000) * 50000,
            Math.ceil(total / 100000) * 100000,
            Math.ceil(total / 500000) * 500000,
          ]),
    ]),
  ].filter((value) => value > 0 && value <= 100000000);
  return (
    <Modal
      title={t('Thanh toán đơn hàng')}
      subtitle={t('{count} món · Kiểm tra số tiền trước khi xác nhận', { count: number(count) })}
      onClose={busy ? () => undefined : onClose}
    >
      <form onSubmit={submit}>
        <div className="payment-total">
          <span>{t('Khách cần thanh toán')}</span>
          <strong>{money(total)}</strong>
        </div>
        <div className="payment-methods">
          {(['cash', 'card', 'transfer'] as const).map((value) => (
            <button
              type="button"
              disabled={!online && value !== 'cash'}
              className={method === value ? 'selected' : ''}
              key={value}
              onClick={() => {
                setMethod(value);
                setConfirmed(false);
              }}
            >
              <Icon name={value === 'cash' ? 'cash' : value === 'card' ? 'card' : 'bank'} />
              {t(paymentLabels[value])}
            </button>
          ))}
        </div>
        {method === 'cash' ? (
          <>
            <label>
              {t('Tiền khách đưa')}
              <input
                type="number"
                min={formatMoneyInput(total, currency)}
                max={1000000000}
                step={currency === 'AUD' ? 0.01 : 1}
                value={cash}
                onChange={(e) => setCash(e.target.value)}
                required
                autoFocus
              />
            </label>
            <div className="cash-options">
              {cashOptions.map((value) => (
                <button type="button" key={value} onClick={() => setCash(formatMoneyInput(value, currency))}>
                  {money(value)}
                </button>
              ))}
            </div>
            <div className="change-row">
              <span>{t('Tiền trả lại')}</span>
              <strong>{money(Math.max(0, (received ?? 0) - total))}</strong>
            </div>
          </>
        ) : (
          <>
            <div className="notice">
              <Icon name="card" />
              <span>
                {t(
                  'Phần mềm ghi nhận phương thức thanh toán. Hãy kiểm tra giao dịch trên thiết bị thẻ hoặc ứng dụng ngân hàng.'
                )}
              </span>
            </div>
            <label className="checkbox-label">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              {t('Tôi đã kiểm tra và nhận đủ {amount}.', { amount: money(total) })}
            </label>
          </>
        )}
        {!online && (
          <div className="notice warning">
            <Icon name="offline" />
            <span>
              {t(
                'Đơn sẽ được lưu trên máy và tự đồng bộ khi có kết nối. Vui lòng giữ nguyên dữ liệu trình duyệt.'
              )}
            </span>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {t(error)}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            {t('Quay lại')}
          </button>
          <button
            type="submit"
            className="button primary"
            disabled={
              busy ||
              (method !== 'cash' && (!online || !confirmed)) ||
              (method === 'cash' &&
                (received === null || !Number.isSafeInteger(received) || received < total))
            }
          >
            {busy ? t('Đang lưu đơn…') : t('Xác nhận đã thu tiền')}
            <Icon name="check" size={18} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReceiptModal({
  order,
  pos,
  branchName,
  pending,
  review,
  onClose,
}: {
  order: Order;
  pos: Pos;
  branchName: string;
  pending: boolean;
  review: boolean;
  onClose: () => void;
}) {
  const { t, money, dateTime, number } = useI18n(order.currency ?? 'VND');

  return (
    <Modal
      title={t('Phiếu bán hàng')}
      subtitle={
        order.status === 'voided'
          ? t('Đơn này đã được hủy')
          : review
            ? t('Đơn lưu trên máy, cần kiểm tra đồng bộ')
            : pending
              ? t('Đơn đã lưu trên máy, đang chờ đồng bộ')
              : t('Máy chủ đã ghi nhận đơn hàng')
      }
      onClose={onClose}
      className="receipt-modal"
    >
      {order.stockWarnings.length > 0 && (
        <div className="notice warning receipt-stock-warning">
          <Icon name="alert" />
          <span>
            {t('Cần đối soát tồn kho:')} {order.stockWarnings.map((warning) => t(warning)).join('; ')}
          </span>
        </div>
      )}
      <ReceiptPrintPanel
        order={order}
        branchName={branchName}
        tenantId={pos.session?.user.tenantId ?? ''}
        cashierName={pos.session?.user.name ?? ''}
        settings={pos.bootstrap?.printSettings ?? defaultPrintSettings()}
        pending={pending}
      />
      <details className="receipt-text-details">
        <summary>{t('Chi tiết phiếu dạng văn bản')}</summary>
        <div className="receipt-print">
          <div className="receipt-brand">POS AU</div>
          <p className="receipt-branch">{branchName}</p>
          <h3>{t('PHIẾU BÁN HÀNG')}</h3>
          <div className="receipt-meta">
            <span>{t('Mã đơn')}</span>
            <b>{order.receiptNo}</b>
            <span>{t('Thời gian')}</span>
            <b>{dateTime(order.createdAt)}</b>
            <span>{t('Hình thức')}</span>
            <b>{order.serviceType === 'takeaway' ? t('Mang về') : order.tableName || t('Tại bàn')}</b>
            {order.customerName && (
              <>
                <span>{t('Khách hàng')}</span>
                <b>{order.customerName}</b>
              </>
            )}
          </div>
          <div className="receipt-lines">
            {order.items.map((item) => (
              <div className="receipt-line" key={item.productId}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {number(item.quantity)} × {money(item.unitPrice)}
                  </small>
                </div>
                <b>{money(item.unitPrice * item.quantity)}</b>
              </div>
            ))}
          </div>
          <div className="totals-row">
            <span>{t('Tạm tính')}</span>
            <span>{money(order.subtotal)}</span>
          </div>
          <div className="totals-row">
            <span>{t('Thuế')}</span>
            <span>{money(order.tax)}</span>
          </div>
          <div className="totals-row grand-total">
            <strong>{t('Tổng cộng')}</strong>
            <strong>{money(order.total, order.currency ?? 'VND')}</strong>
          </div>
          <div className="totals-row">
            <span>{t(paymentLabels[order.paymentMethod])}</span>
            <span>{money(order.cashReceived)}</span>
          </div>
          {order.paymentMethod === 'cash' && (
            <div className="totals-row">
              <span>{t('Tiền trả lại')}</span>
              <span>{money(order.change)}</span>
            </div>
          )}
          {order.notes && (
            <p className="receipt-notes">
              {t('Ghi chú:')} {order.notes}
            </p>
          )}
          {pending && (
            <p className="receipt-sync">
              {review ? t('ĐƠN CẦN KIỂM TRA ĐỒNG BỘ') : t('ĐƠN LƯU CỤC BỘ · CHỜ ĐỒNG BỘ')}
            </p>
          )}
          {order.status === 'voided' && <p className="receipt-sync">{t('ĐƠN ĐÃ HỦY')}</p>}
          <p className="receipt-thanks">{t('Cảm ơn bạn. Hẹn gặp lại!')}</p>
          <p className="receipt-disclaimer">{t('Phiếu bán hàng — chưa phải hóa đơn điện tử.')}</p>
        </div>
      </details>
      <div className="modal-actions">
        <button className="button primary" onClick={onClose}>
          {t('Hoàn tất')}
          <Icon name="check" size={18} />
        </button>
      </div>
    </Modal>
  );
}

function OrdersView({
  pos,
  onReceipt,
  handle,
}: {
  pos: Pos;
  onReceipt: (order: Order) => void;
  handle: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const { t, money, dateTime } = useI18n();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [voiding, setVoiding] = useState<Order | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const merged = useMemo(() => {
    const rows = new Map(
      pos.orders.map((order) => [order.id, { order, local: undefined as LocalOrder | undefined }])
    );
    for (const local of pos.localOrders.filter((order) => order.branchId === pos.bootstrap?.branch.id))
      if (!rows.has(local.id)) rows.set(local.id, { order: local.receipt, local });
    return [...rows.values()].sort((a, b) => b.order.createdAt.localeCompare(a.order.createdAt));
  }, [pos.orders, pos.localOrders, pos.bootstrap?.branch.id]);
  const visible = merged.filter(
    ({ order, local }) =>
      normalize(`${order.receiptNo} ${order.customerName} ${order.tableName ?? ''}`).includes(
        normalize(search)
      ) &&
      (filter === 'all' ||
        (filter === 'pending' ? local && local.syncStatus !== 'synced' : order.status === filter))
  );
  const closeVoid = useCallback(() => {
    if (!busy) {
      setVoiding(null);
      setReason('');
      setError('');
    }
  }, [busy]);
  const submitVoid = async (event: FormEvent) => {
    event.preventDefault();
    if (!voiding || busy) return;
    setBusy(true);
    setError('');
    try {
      await pos.voidOrder(voiding, reason);
      setVoiding(null);
      setReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể hủy đơn.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <h2>{t('Lịch sử đơn hàng')}</h2>
          <p>{t('Đơn đã đồng bộ và đơn được lưu trên thiết bị này.')}</p>
        </div>
        <button className="button secondary" onClick={() => handle(pos.refresh)}>
          <Icon name="sync" size={17} />
          {t('Làm mới')}
        </button>
      </div>
      <div className="list-toolbar">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            aria-label={t('Tìm đơn hàng')}
            placeholder={t('Mã đơn, tên khách, bàn…')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label={t('Lọc trạng thái đơn')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">{t('Tất cả trạng thái')}</option>
          <option value="paid">{t('Đã thanh toán')}</option>
          <option value="pending">{t('Chờ đồng bộ')}</option>
          <option value="voided">{t('Đã hủy')}</option>
        </select>
      </div>
      <div className="data-card table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Đơn hàng')}</th>
              <th>{t('Thời gian')}</th>
              <th>{t('Khách / Hình thức')}</th>
              <th>{t('Thanh toán')}</th>
              <th className="align-right">{t('Tổng tiền')}</th>
              <th>{t('Trạng thái')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map(({ order, local }) => (
              <tr key={order.id}>
                <td>
                  <button className="text-button order-link" onClick={() => onReceipt(order)}>
                    {order.receiptNo}
                  </button>
                </td>
                <td>{dateTime(order.createdAt)}</td>
                <td>
                  <strong>{order.customerName || t('Khách lẻ')}</strong>
                  <small>
                    {order.serviceType === 'takeaway' ? t('Mang về') : order.tableName || t('Tại bàn')}
                  </small>
                </td>
                <td>{t(paymentLabels[order.paymentMethod])}</td>
                <td className="align-right">
                  <strong>{money(order.total, order.currency ?? 'VND')}</strong>
                </td>
                <td>
                  <span
                    className={`status-tag ${order.status === 'voided' ? 'neutral' : local?.syncStatus === 'review' ? 'danger' : local && local.syncStatus !== 'synced' ? 'warning' : 'success'}`}
                  >
                    {order.status === 'voided'
                      ? t('Đã hủy')
                      : local?.syncStatus === 'review'
                        ? t('Cần xử lý')
                        : local && local.syncStatus !== 'synced'
                          ? t('Chờ đồng bộ')
                          : t('Đã thanh toán')}
                  </span>
                </td>
                <td>
                  <div className="row-actions">
                    <button
                      className="icon-button"
                      aria-label={t('Xem phiếu {receiptNo}', { receiptNo: order.receiptNo })}
                      onClick={() => onReceipt(order)}
                    >
                      <Icon name="receipt" size={18} />
                    </button>
                    {pos.session?.user.role !== 'cashier' &&
                      order.status === 'paid' &&
                      (!local || local.syncStatus === 'synced') && (
                        <button
                          className="icon-button danger-text"
                          disabled={!pos.online}
                          aria-label={t('Hủy đơn {receiptNo}', { receiptNo: order.receiptNo })}
                          onClick={() => setVoiding(order)}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <Empty
            title={t('Chưa có đơn phù hợp')}
            text={t('Đơn hàng mới sẽ xuất hiện ở đây ngay sau khi thanh toán.')}
          />
        )}
      </div>
      {pos.hasMoreOrders && (
        <div className="load-more">
          <button className="button secondary" onClick={() => handle(pos.loadMoreOrders)}>
            {t('Tải thêm đơn hàng')}
          </button>
        </div>
      )}
      {voiding && (
        <Modal
          title={t('Hủy đơn hàng')}
          subtitle={`${voiding.receiptNo} · ${money(voiding.total, voiding.currency ?? 'VND')}`}
          onClose={closeVoid}
        >
          <form onSubmit={submitVoid}>
            <div className="notice warning">
              <Icon name="alert" />
              <span>
                {t(
                  'Đơn sẽ bị loại khỏi doanh thu và số lượng bán sẽ được hoàn về tồn kho. Việc hoàn tiền cho khách cần được thực hiện riêng.'
                )}
              </span>
            </div>
            <label>
              {t('Lý do hủy')}
              <textarea
                value={reason}
                minLength={5}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                required
                placeholder={t('Nhập lý do để lưu vào nhật ký…')}
                rows={3}
              />
            </label>
            {error && <p className="form-error">{t(error)}</p>}
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={closeVoid} disabled={busy}>
                {t('Quay lại')}
              </button>
              <button className="button danger" disabled={busy || reason.trim().length < 5}>
                {busy ? t('Đang xử lý…') : t('Xác nhận hủy đơn')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function KitchenView({
  pos,
  handle,
}: {
  pos: Pos;
  handle: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const { t, dateTime, number } = useI18n();

  const [showServed, setShowServed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const states: KitchenStatus[] = showServed
    ? ['new', 'preparing', 'ready', 'served']
    : ['new', 'preparing', 'ready'];
  const orders = [
    ...pos.kitchenOrders,
    ...(showServed
      ? pos.orders.filter((order) => order.status === 'paid' && order.kitchenStatus === 'served')
      : []),
  ];
  const advance = async (order: Order) => {
    setBusy(order.id);
    const next: Record<KitchenStatus, KitchenStatus> = {
      new: 'preparing',
      preparing: 'ready',
      ready: 'served',
      served: 'served',
    };
    await handle(() => pos.updateKitchen(order, next[order.kitchenStatus]));
    setBusy(null);
  };
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <h2>{t('Mỗi món, đúng nhịp')}</h2>
          <p>{t('Hiển thị đơn đã thu tiền và đồng bộ lên máy chủ.')}</p>
        </div>
        <label className="checkbox-label compact-check">
          <input type="checkbox" checked={showServed} onChange={(e) => setShowServed(e.target.checked)} />
          {t('Hiện đã phục vụ gần đây')}
        </label>
      </div>
      {!pos.online && (
        <div className="notice warning">
          <Icon name="offline" />
          <span>
            {t('Đang xem dữ liệu đã tải. Cần có mạng để chuyển trạng thái và nhận đơn từ máy khác.')}
          </span>
        </div>
      )}
      <div className={`kitchen-board ${showServed ? 'four-columns' : ''}`}>
        {states.map((status) => (
          <section key={status} className={`kitchen-column kitchen-${status}`}>
            <h3>
              <span className="tiny-dot" />
              {t(kitchenLabels[status])}{' '}
              <span>{number(orders.filter((order) => order.kitchenStatus === status).length)}</span>
            </h3>
            <div className="kitchen-cards">
              {orders
                .filter((order) => order.kitchenStatus === status)
                .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
                .map((order) => (
                  <article className="kitchen-card" key={order.id}>
                    <div className="kitchen-card-head">
                      <strong>{order.tableName || t('Mang về')}</strong>
                      <span className={`service-tag ${order.serviceType === 'takeaway' ? 'takeaway' : ''}`}>
                        <Icon name={order.serviceType === 'takeaway' ? 'bag' : 'table'} size={14} />
                        {order.serviceType === 'takeaway' ? t('Mang về') : t('Tại bàn')}
                      </span>
                    </div>
                    <div className="kitchen-meta">
                      <span>{order.receiptNo}</span>
                      <span>
                        <Icon name="clock" size={13} />
                        {dateTime(order.receivedAt)}
                      </span>
                    </div>
                    <ul>
                      {order.items.map((item) => (
                        <li key={item.productId}>
                          <b>{number(item.quantity)}</b>
                          <span>{item.name}</span>
                        </li>
                      ))}
                    </ul>
                    {order.notes && <div className="kitchen-note">{order.notes}</div>}
                    {order.customerName && (
                      <p className="kitchen-customer">
                        {t('Khách:')} {order.customerName}
                      </p>
                    )}
                    {status !== 'served' && (
                      <button
                        className={`button ${status === 'ready' ? 'secondary' : 'primary'}`}
                        disabled={!pos.online || busy === order.id}
                        onClick={() => void advance(order)}
                      >
                        {busy === order.id
                          ? t('Đang cập nhật…')
                          : status === 'new'
                            ? t('Bắt đầu làm')
                            : status === 'preparing'
                              ? t('Món đã sẵn sàng')
                              : t('Đã phục vụ')}
                        <Icon name={status === 'ready' ? 'check' : 'arrow'} size={17} />
                      </button>
                    )}
                  </article>
                ))}
              {!orders.some((order) => order.kitchenStatus === status) && (
                <div className="kitchen-empty">{t('Chưa có đơn')}</div>
              )}
            </div>
          </section>
        ))}
      </div>
      {pos.hasMoreKitchen && (
        <div className="load-more">
          <button className="button secondary" onClick={() => handle(pos.loadMoreKitchen)}>
            {t('Tải thêm phiếu bếp')}
          </button>
        </div>
      )}
    </section>
  );
}

function InventoryView({
  pos,
  canManage,
  inform,
}: {
  pos: Pos;
  canManage: boolean;
  inform: (message: string, error?: boolean) => void;
}) {
  const { t, number } = useI18n();

  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const products = projectedProducts(pos);
  const estimated = pos.localOrders.some(
    (order) => order.branchId === pos.bootstrap?.branch.id && order.syncStatus !== 'synced'
  );
  const visible = products.filter(
    (product) =>
      normalize(`${product.name} ${product.sku}`).includes(normalize(search)) &&
      (!lowOnly || product.stock <= 5)
  );
  const close = useCallback(() => {
    if (!busy) {
      setEditing(null);
      setDelta('');
      setReason('');
      setError('');
    }
  }, [busy]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setError('');
    try {
      await pos.adjustStock(editing.id, Number(delta), reason);
      setEditing(null);
      setDelta('');
      setReason('');
      inform('Đã cập nhật tồn kho và lưu nhật ký.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không cập nhật được tồn kho.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <h2>{t('Tồn kho chi nhánh')}</h2>
          <p>
            {estimated
              ? t('Tồn ước tính: đã trừ các đơn chờ đồng bộ trên máy này.')
              : t('Theo dõi số lượng sản phẩm bán trực tiếp.')}
          </p>
        </div>
        <span className="subtle-pill">
          <Icon name="store" size={16} />
          {pos.bootstrap?.branch.name}
        </span>
      </div>
      <div className="stats-grid three">
        <Stat label={t('Sản phẩm theo dõi')} value={number(products.length)} icon="box" />
        <Stat
          label={t('Sắp hết hàng')}
          value={number(products.filter((p) => p.stock > 0 && p.stock <= 5).length)}
          icon="clock"
          accent="amber"
        />
        <Stat
          label={t('Cần kiểm tra')}
          value={number(products.filter((p) => p.stock <= 0).length)}
          icon="alert"
          accent="rose"
        />
      </div>
      <div className="list-toolbar">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            aria-label={t('Tìm sản phẩm tồn kho')}
            placeholder={t('Tìm tên hoặc mã sản phẩm…')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="checkbox-label compact-check">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          {t('Tồn ≤ 5')}
        </label>
      </div>
      <div className="data-card table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Sản phẩm')}</th>
              <th>{t('Mã SKU')}</th>
              <th>{t('Danh mục')}</th>
              <th className="align-right">{estimated ? t('Tồn ước tính') : t('Tồn hiện tại')}</th>
              <th>{t('Trạng thái')}</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {visible.map((product) => (
              <tr key={product.id}>
                <td>
                  <div className="table-product">
                    <span style={{ background: safeColor(product.color) }}>
                      <ProductArt name={product.name} category={product.category} compact />
                    </span>
                    <strong>{product.name}</strong>
                  </div>
                </td>
                <td className="muted">{product.sku}</td>
                <td>{product.category}</td>
                <td className="align-right">
                  <b className={product.stock <= 0 ? 'danger-text' : ''}>{number(product.stock)}</b>
                </td>
                <td>
                  <span
                    className={`status-tag ${product.stock <= 0 ? 'danger' : product.stock <= 5 ? 'warning' : 'success'}`}
                  >
                    {product.stock < 0
                      ? t('Tồn âm')
                      : product.stock === 0
                        ? t('Hết hàng')
                        : product.stock <= 5
                          ? t('Sắp hết')
                          : t('Đủ hàng')}
                  </span>
                </td>
                {canManage && (
                  <td className="align-right">
                    <button
                      className="button small secondary"
                      disabled={!pos.online}
                      onClick={() => setEditing(product)}
                    >
                      <Icon name="edit" size={14} />
                      {t('Điều chỉnh')}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <Empty
            icon="box"
            title={t('Không có sản phẩm phù hợp')}
            text={t('Thay đổi bộ lọc để xem tồn kho.')}
          />
        )}
      </div>
      <div className="notice muted-notice">
        <Icon name="alert" size={17} />
        <span>
          {t(
            'Đơn ngoại tuyến chưa đồng bộ có thể làm tồn kho thay đổi. Tồn âm được giữ lại để quản lý đối soát; bản này chưa quản lý định lượng nguyên liệu.'
          )}
        </span>
      </div>
      {editing && (
        <Modal
          title={t('Điều chỉnh tồn kho')}
          subtitle={t('{name} · Tồn hiện tại: {stock}', { name: editing.name, stock: number(editing.stock) })}
          onClose={close}
        >
          <form onSubmit={submit}>
            <label>
              {t('Số lượng tăng / giảm')}
              <input
                type="number"
                step={1}
                min={-1000000}
                max={1000000}
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                placeholder={t('Ví dụ: 20 để nhập, -5 để giảm')}
                required
              />
            </label>
            <label>
              {t('Lý do điều chỉnh')}
              <textarea
                rows={3}
                minLength={5}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('Nhập hàng, kiểm kê, hư hỏng…')}
                required
              />
            </label>
            {delta && (
              <div className="change-row">
                <span>{t('Tồn sau điều chỉnh')}</span>
                <strong>{number(editing.stock + Number(delta))}</strong>
              </div>
            )}
            {error && <p className="form-error">{t(error)}</p>}
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={close} disabled={busy}>
                {t('Hủy bỏ')}
              </button>
              <button
                className="button primary"
                disabled={
                  busy ||
                  !Number.isSafeInteger(Number(delta)) ||
                  Number(delta) === 0 ||
                  reason.trim().length < 5
                }
              >
                {busy ? t('Đang lưu…') : t('Lưu điều chỉnh')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function ProductsView({ pos, inform }: { pos: Pos; inform: (message: string, error?: boolean) => void }) {
  const { t, money, number } = useI18n();

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const products = (pos.bootstrap?.products ?? []).filter((product) =>
    normalize(`${product.name} ${product.sku}`).includes(normalize(search))
  );
  const save = async (input: ProductInput) => {
    await pos.saveProduct(input, editing === 'new' || !editing ? undefined : editing.id);
    setEditing(null);
    inform('Đã lưu thực đơn. Các chi nhánh sẽ nhận bản cập nhật.');
  };
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <h2>{t('Một thực đơn, mọi chi nhánh')}</h2>
          <p>{t('Giá và thông tin món được quản lý tập trung.')}</p>
        </div>
        <button className="button primary" disabled={!pos.online} onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} />
          {t('Thêm món mới')}
        </button>
      </div>
      <div className="list-toolbar">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            placeholder={t('Tìm món hoặc mã sản phẩm…')}
            aria-label={t('Tìm trong thực đơn')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="muted">{t('{count} sản phẩm', { count: number(products.length) })}</span>
      </div>
      <div className="data-card table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Tên món')}</th>
              <th>{t('Mã SKU')}</th>
              <th>{t('Danh mục')}</th>
              <th className="align-right">{t('Đơn giá')}</th>
              <th>{t('Thuế')}</th>
              <th>{t('Trạng thái')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>
                  <div className="table-product">
                    <span style={{ background: safeColor(product.color) }}>
                      <ProductArt name={product.name} category={product.category} compact />
                    </span>
                    <strong>{product.name}</strong>
                  </div>
                </td>
                <td className="muted">{product.sku}</td>
                <td>{product.category}</td>
                <td className="align-right">
                  <strong>{money(product.price)}</strong>
                </td>
                <td>{number(product.taxBps / 100)}%</td>
                <td>
                  <span className={`status-tag ${product.active ? 'success' : 'neutral'}`}>
                    {product.active ? t('Đang bán') : t('Ngừng bán')}
                  </span>
                </td>
                <td>
                  <button
                    className="icon-button"
                    aria-label={t('Sửa {name}', { name: product.name })}
                    disabled={!pos.online}
                    onClick={() => setEditing(product)}
                  >
                    <Icon name="edit" size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!products.length && (
          <Empty
            icon="coffee"
            title={t('Thêm món đầu tiên')}
            text={t('Tạo thực đơn để bắt đầu bán hàng ở các chi nhánh.')}
          />
        )}
      </div>
      <div className="notice muted-notice">
        <Icon name="clock" size={17} />
        <span>
          {t(
            'Đơn đã lưu ngoại tuyến giữ giá tại thời điểm tải dữ liệu trong thời hạn cho phép. Thay đổi thực đơn cần kết nối máy chủ.'
          )}
        </span>
      </div>
      {editing && (
        <ProductModal
          product={editing === 'new' ? null : editing}
          currency={pos.bootstrap?.currency ?? 'VND'}
          onClose={close}
          onSave={save}
        />
      )}
    </section>
  );
}

function ProductModal({
  product,
  currency,
  onClose,
  onSave,
}: {
  product: Product | null;
  currency: Currency;
  onClose: () => void;
  onSave: (input: ProductInput) => Promise<void>;
}) {
  const { t } = useI18n();

  const [data, setData] = useState({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? 'Cà phê',
    price: product ? formatMoneyInput(product.price, currency) : '',
    tax: String((product?.taxBps ?? 0) / 100),
    active: product?.active ?? true,
    color: product?.color ?? '#eee5da',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (key: keyof typeof data, value: string | boolean) =>
    setData((previous) => ({ ...previous, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const price = parseMoneyInput(data.price, currency);
      if (price === null) throw new Error('Số tiền nhập không hợp lệ.');
      await onSave({
        name: data.name.trim(),
        sku: data.sku.trim(),
        category: data.category.trim(),
        price,
        taxBps: Math.round(Number(data.tax) * 100),
        active: data.active,
        color: data.color,
        emoji: product?.emoji || '☕',
        ...(product ? { expectedVersion: product.version } : {}),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được món.');
      setBusy(false);
    }
  };
  return (
    <Modal
      title={product ? t('Chỉnh sửa món') : t('Thêm món mới')}
      subtitle={t('Áp dụng cho thực đơn của toàn bộ chi nhánh')}
      onClose={busy ? () => undefined : onClose}
    >
      <form onSubmit={submit}>
        <label>
          {t('Tên món')}
          <input
            value={data.name}
            onChange={(e) => update('name', e.target.value)}
            maxLength={120}
            required
            placeholder={t('Ví dụ: Cà phê sữa đá')}
          />
        </label>
        <div className="form-grid">
          <label>
            {t('Mã SKU')}
            <input
              value={data.sku}
              onChange={(e) => update('sku', e.target.value)}
              maxLength={40}
              required
              placeholder="CF-001"
            />
          </label>
          <label>
            {t('Danh mục')}
            <input
              value={data.category}
              onChange={(e) => update('category', e.target.value)}
              maxLength={60}
              required
              list="category-options"
            />
            <datalist id="category-options">
              <option>Cà phê</option>
              <option>Trà trái cây</option>
              <option>Bánh ngọt</option>
              <option>Đồ uống khác</option>
            </datalist>
          </label>
          <label>
            {t('Đơn giá ({currency})', { currency })}
            <input
              type="number"
              value={data.price}
              onChange={(e) => update('price', e.target.value)}
              min={0}
              max={currency === 'AUD' ? 10000000 : 1000000000}
              step={currency === 'AUD' ? 0.01 : 1}
              required
            />
          </label>
          <label>
            {t('Thuế (%)')}
            <input
              type="number"
              value={data.tax}
              onChange={(e) => update('tax', e.target.value)}
              min={0}
              max={100}
              step={0.01}
              required
            />
          </label>
        </div>
        <label>
          {t('Màu hiển thị')}
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(data.color) ? data.color : '#eee5da'}
            onChange={(e) => update('color', e.target.value)}
          />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" checked={data.active} onChange={(e) => update('active', e.target.checked)} />
          {t('Đang kinh doanh')}
        </label>
        {error && <p className="form-error">{t(error)}</p>}
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            {t('Hủy bỏ')}
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? t('Đang lưu…') : t('Lưu thông tin')}
            <Icon name="check" size={17} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Stat({
  label,
  value,
  icon,
  accent = 'green',
  note,
}: {
  label: string;
  value: string;
  icon: IconName;
  accent?: string;
  note?: string;
}) {
  return (
    <article className="stat-card">
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
      <span className={`stat-icon ${accent}`}>
        <Icon name={icon} size={21} />
      </span>
    </article>
  );
}

function DashboardView({
  pos,
  handle,
}: {
  pos: Pos;
  handle: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const { t, money, number } = useI18n();

  const [allBranches, setAllBranches] = useState(false);
  const loadDashboard = pos.loadDashboard;
  const branchId = pos.bootstrap?.branch.id;
  useEffect(() => {
    void handle(() => loadDashboard(allBranches));
  }, [allBranches, branchId, loadDashboard, handle]);
  const data = pos.dashboard;
  const maximum = Math.max(1, ...(data?.hourly.map((item) => item.total) ?? []));
  const paymentColors = ['#24533f', '#dc9a61', '#92a99c'];
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <span className="overline">{t('BỨC TRANH KINH DOANH')}</span>
          <h2>{t('Hôm nay, cửa hàng thế nào?')}</h2>
          <p>
            {t(
              'Doanh thu ghi nhận hôm nay theo giờ Việt Nam. Đơn ngoại tuyến tính vào ngày máy chủ nhận đơn.'
            )}
          </p>
        </div>
        <div className="dashboard-controls">
          <select
            aria-label={t('Phạm vi báo cáo')}
            value={allBranches ? 'all' : 'branch'}
            onChange={(e) => setAllBranches(e.target.value === 'all')}
          >
            <option value="branch">{t('Chi nhánh hiện tại')}</option>
            <option value="all">{t('Tất cả chi nhánh')}</option>
          </select>
          <button
            className="icon-button bordered"
            aria-label={t('Làm mới báo cáo')}
            disabled={!pos.online}
            onClick={() => handle(() => pos.loadDashboard(allBranches))}
          >
            <Icon name="sync" size={18} />
          </button>
        </div>
      </div>
      {data ? (
        <>
          <div className="stats-grid">
            <Stat
              label={t('Doanh thu ghi nhận hôm nay')}
              value={money(data.sales)}
              icon="chart"
              note={t('Không bao gồm đơn đã hủy')}
            />
            <Stat
              label={t('Đơn hàng')}
              value={number(data.totalOrders)}
              icon="receipt"
              accent="amber"
              note={t('Đã thanh toán và đồng bộ')}
            />
            <Stat
              label={t('Giá trị đơn trung bình')}
              value={money(data.averageTicket)}
              icon="cash"
              accent="blue"
            />
            <Stat
              label={t('Sản phẩm tồn thấp')}
              value={number(data.lowStockCount)}
              icon="box"
              accent="rose"
            />
          </div>
          <div className="dashboard-grid">
            <div className="data-card chart-card">
              <div className="card-heading">
                <h3>{t('Doanh thu theo giờ')}</h3>
                <span>{t('Hôm nay')}</span>
              </div>
              <div className="bar-chart" role="img" aria-label={t('Biểu đồ doanh thu theo giờ')}>
                <div className="bar-chart-grid">
                  <span>{money(maximum)}</span>
                  <span>{money(Math.round(maximum / 2))}</span>
                  <span>{money(0)}</span>
                </div>
                <div className="bars">
                  {Array.from({ length: 24 }, (_, hour) => {
                    const value = data.hourly.find((item) => item.hour === hour)?.total ?? 0;
                    return (
                      <div
                        className="bar-column"
                        key={hour}
                        title={t('{hour}h: {amount}', { hour: number(hour), amount: money(value) })}
                      >
                        <div className="bar-track">
                          <div style={{ height: `${Math.max(value ? 3 : 0, (value / maximum) * 100)}%` }} />
                        </div>
                        <span>{hour % 3 === 0 ? t('{hour}h', { hour: number(hour) }) : ''}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="data-card payment-card">
              <div className="card-heading">
                <h3>{t('Thanh toán')}</h3>
                <Icon name="cash" size={19} />
              </div>
              <div className="payment-sum">
                <span>{t('Tổng đã ghi nhận')}</span>
                <strong>{money(data.sales)}</strong>
              </div>
              <div className="payment-stacked">
                {data.byPayment.map((item, index) => (
                  <div
                    key={item.method}
                    style={{
                      width: `${data.sales ? (item.total / data.sales) * 100 : 0}%`,
                      background: paymentColors[index % paymentColors.length],
                    }}
                  />
                ))}
              </div>
              <div className="payment-legend">
                {data.byPayment.length ? (
                  data.byPayment.map((item, index) => (
                    <div key={item.method}>
                      <i style={{ background: paymentColors[index % paymentColors.length] }} />
                      <span>
                        {t(paymentLabels[item.method])}{' '}
                        <small>{t('{count} đơn hàng', { count: number(item.count) })}</small>
                      </span>
                      <strong>{money(item.total)}</strong>
                    </div>
                  ))
                ) : (
                  <p className="muted">{t('Chưa phát sinh giao dịch hôm nay.')}</p>
                )}
              </div>
            </div>
            <div className="data-card">
              <div className="card-heading">
                <h3>{t('Món bán chạy')}</h3>
                <span>{t('Theo số lượng')}</span>
              </div>
              {data.topProducts.length ? (
                <div className="top-products">
                  {data.topProducts.slice(0, 6).map((product, index) => (
                    <div key={product.name}>
                      <span className="rank">{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <strong>{product.name}</strong>
                        <small>{t('{count} món đã bán', { count: number(product.quantity) })}</small>
                      </div>
                      <b>{money(product.total)}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  icon="coffee"
                  title={t('Chưa có món bán ra')}
                  text={t('Các món được yêu thích sẽ xuất hiện tại đây.')}
                />
              )}
            </div>
            <div className="data-card">
              <div className="card-heading">
                <h3>{t('Hiệu quả chi nhánh')}</h3>
                <Icon name="store" size={19} />
              </div>
              <div className="branch-performance">
                {data.byBranch.map((branch) => (
                  <div key={branch.branchId}>
                    <div>
                      <strong>{branch.name}</strong>
                      <b>{money(branch.total)}</b>
                    </div>
                    <span>{t('{count} đơn hàng', { count: number(branch.count) })}</span>
                    <div className="progress-track">
                      <div style={{ width: `${data.sales ? (branch.total / data.sales) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        <Empty
          icon="chart"
          title={t('Chưa có dữ liệu báo cáo')}
          text={
            pos.online
              ? t('Báo cáo đang được tải từ máy chủ.')
              : t('Kết nối mạng để xem báo cáo các chi nhánh.')
          }
        />
      )}
    </section>
  );
}

function SyncView({
  pos,
  handle,
}: {
  pos: Pos;
  handle: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const { t, money, dateTime, number } = useI18n();

  const [reconciling, setReconciling] = useState<LocalOrder | null>(null);
  const closeReconcile = useCallback(() => setReconciling(null), []);
  const reconcile = async (email: string, password: string, reason: string) => {
    if (!reconciling) return;
    await pos.reconcileOrder(reconciling.id, email, password, reason);
    setReconciling(null);
  };
  const pending = pos.localOrders.filter((order) => order.syncStatus === 'pending');
  const review = pos.localOrders.filter((order) => order.syncStatus === 'review');
  const synced = pos.localOrders.filter((order) => order.syncStatus === 'synced');
  const issues = [...review, ...pending];
  return (
    <section className="page-content">
      <div className="section-heading">
        <div>
          <h2>{t('Dữ liệu luôn có đường về')}</h2>
          <p>{t('Kiểm tra các đơn hàng được lưu trên trình duyệt này.')}</p>
        </div>
        <div className="row-actions">
          <button
            className="button secondary"
            disabled={!issues.length}
            onClick={() => handle(pos.exportPending, 'Đã xuất bản sao các đơn chờ xử lý.')}
          >
            <Icon name="download" size={17} />
            {t('Xuất đơn chờ')}
          </button>
          <button
            className="button primary"
            disabled={!pos.online || pos.syncing}
            onClick={() => handle(pos.syncNow)}
          >
            <Icon name="sync" size={17} className={pos.syncing ? 'spinning' : ''} />
            {pos.syncing ? t('Đang đồng bộ…') : t('Đồng bộ ngay')}
          </button>
        </div>
      </div>
      <div className={`sync-hero ${pos.online ? '' : 'sync-hero-offline'}`}>
        <span className="sync-hero-icon">
          <Icon name={pos.online ? 'check' : 'offline'} size={32} />
        </span>
        <div>
          <h3>{pos.online ? t('Đã kết nối với máy chủ') : t('Đang làm việc ngoại tuyến')}</h3>
          <p>
            {pos.online
              ? t('Đơn được gửi tự động; mã đơn duy nhất giúp ngăn ghi nhận trùng.')
              : t('Giữ cửa sổ này hoặc mở lại trên cùng trình duyệt. Đơn sẽ được gửi khi kết nối trở lại.')}
          </p>
          <small>
            {pos.lastSyncedAt
              ? t('Cập nhật gần nhất: {time}', { time: dateTime(pos.lastSyncedAt) })
              : t('Chưa có lần đồng bộ trong phiên này.')}
          </small>
        </div>
        <span className={`status-tag ${pos.offlineReady ? 'success' : 'warning'}`}>
          {pos.offlineReady ? t('Sẵn sàng bán ngoại tuyến') : t('Cần tải dữ liệu ngoại tuyến')}
        </span>
      </div>
      <div className="stats-grid three">
        <Stat label={t('Chờ gửi lên máy chủ')} value={number(pending.length)} icon="sync" accent="amber" />
        <Stat label={t('Cần kiểm tra')} value={number(review.length)} icon="alert" accent="rose" />
        <Stat label={t('Đã đồng bộ trên máy')} value={number(synced.length)} icon="check" />
      </div>
      {issues.length ? (
        <div className="data-card table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Đơn hàng')}</th>
                <th>{t('Chi nhánh')}</th>
                <th className="align-right">{t('Tổng tiền')}</th>
                <th>{t('Trạng thái / Chi tiết')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {issues.map((local) => (
                <tr key={local.id}>
                  <td>
                    <strong>{local.receipt.receiptNo}</strong>
                    <small>{dateTime(local.draft.createdAt)}</small>
                  </td>
                  <td>
                    {pos.session?.branches.find((branch) => branch.id === local.branchId)?.name ??
                      local.branchId}
                  </td>
                  <td className="align-right">
                    <strong>{money(local.receipt.total, local.receipt.currency ?? 'VND')}</strong>
                  </td>
                  <td>
                    <span className={`status-tag ${local.syncStatus === 'review' ? 'danger' : 'warning'}`}>
                      {local.syncStatus === 'review' ? t('Cần xử lý') : t('Chờ đồng bộ')}
                    </span>
                    {local.error && <small className="sync-error-detail">{t(local.error)}</small>}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="button small secondary"
                        disabled={!pos.online || pos.syncing}
                        onClick={() => handle(() => pos.retryOrder(local.id))}
                      >
                        {t('Thử lại')}
                      </button>
                      {local.syncStatus === 'review' && (
                        <button
                          className="button small primary"
                          disabled={!pos.online || pos.syncing}
                          onClick={() => setReconciling(local)}
                        >
                          {t('Duyệt đối soát')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="data-card">
          <Empty
            icon="check"
            title={t('Tất cả đã được ghi nhận')}
            text={t('Hiện không có đơn chờ đồng bộ hoặc cần xử lý trên thiết bị này.')}
          />
        </div>
      )}
      <div className="sync-information">
        <article>
          <Icon name="lock" size={20} />
          <div>
            <h4>{t('Giữ dữ liệu trên thiết bị')}</h4>
            <p>
              {t(
                'Không xóa dữ liệu trình duyệt hoặc dùng cửa sổ ẩn danh khi còn đơn chưa đồng bộ. Xuất bản sao trước khi đổi máy.'
              )}
            </p>
          </div>
        </article>
        <article>
          <Icon name="clock" size={20} />
          <div>
            <h4>{t('Đồng bộ khi ứng dụng hoạt động')}</h4>
            <p>
              {t(
                'Hệ thống gửi lại khi có mạng, khi quay về cửa sổ này và theo chu kỳ. Máy khác nhận thay đổi sau khi máy chủ xác nhận.'
              )}
            </p>
          </div>
        </article>
      </div>
      {reconciling && <ReconcileModal order={reconciling} onClose={closeReconcile} onSubmit={reconcile} />}
    </section>
  );
}

function calculateCart(cart: CartItem[]) {
  return cart.reduce(
    (sum, line) => {
      const subtotal = line.product.price * line.quantity;
      const tax = Math.round((subtotal * line.product.taxBps) / 10000);
      return { subtotal: sum.subtotal + subtotal, tax: sum.tax + tax, total: sum.total + subtotal + tax };
    },
    { subtotal: 0, tax: 0, total: 0 }
  );
}
function normalize(value: string) {
  return value
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}
function safeColor(value: string) {
  return /^#[0-9a-f]{3,8}$/i.test(value) ? value : '#eee5da';
}

function projectedProducts(pos: Pos): Product[] {
  const pendingQuantity = new Map<string, number>();
  const known = new Set(pos.orders.map((order) => order.id));
  for (const row of pos.localOrders) {
    if (row.branchId !== pos.bootstrap?.branch.id || row.syncStatus === 'synced' || known.has(row.id))
      continue;
    for (const item of row.draft.items)
      pendingQuantity.set(item.productId, (pendingQuantity.get(item.productId) ?? 0) + item.quantity);
  }
  return (pos.bootstrap?.products ?? []).map((product) => ({
    ...product,
    stock: product.stock - (pendingQuantity.get(product.id) ?? 0),
  }));
}

function ReconcileModal({
  order,
  onClose,
  onSubmit,
}: {
  order: LocalOrder;
  onClose: () => void;
  onSubmit: (email: string, password: string, reason: string) => Promise<void>;
}) {
  const { t, money } = useI18n();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(email, password, reason);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể duyệt đối soát.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  };
  const close = useCallback(() => {
    if (!busy) {
      setPassword('');
      onClose();
    }
  }, [busy, onClose]);
  return (
    <Modal
      title={t('Duyệt đối soát đơn ngoại tuyến')}
      subtitle={`${order.receipt.receiptNo} · ${money(order.receipt.total, order.receipt.currency ?? 'VND')}`}
      onClose={close}
    >
      <form onSubmit={submit}>
        <div className="notice warning">
          <Icon name="alert" />
          <span>
            {t(
              'Quản lý xác minh khoản tiền đã nhận và chấp thuận bảng giá gốc của đơn. Danh tính người duyệt và lý do được lưu vào nhật ký; không thay đổi tài khoản thu ngân hiện tại.'
            )}
          </span>
        </div>
        {order.error && <p className="form-error">{t(order.error)}</p>}
        <label>
          {t('Email quản lý')}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            required
            placeholder={t('quanly@cuahang.vn')}
          />
        </label>
        <label>
          {t('Mật khẩu quản lý')}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            required
            minLength={8}
          />
        </label>
        <label>
          {t('Lý do duyệt')}
          <textarea
            rows={3}
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            placeholder={t('Đã kiểm tra tiền mặt và đối chiếu phiếu bán hàng…')}
          />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          {t('Tôi đã kiểm tra tiền thực thu và đồng ý ghi nhận giá gốc của đơn.')}
        </label>
        {error && (
          <p className="form-error" role="alert">
            {t(error)}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={close} disabled={busy}>
            {t('Quay lại')}
          </button>
          <button className="button primary" disabled={busy || !confirmed || reason.trim().length < 5}>
            {busy ? t('Đang xác minh…') : t('Xác nhận đối soát')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
