// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Order, Product, Session } from '@pos/shared';
import type { PosContext } from './lib/use-pos';
import App from './App';
import { initializeLocale, setLocale, t } from './i18n/runtime';
import { setCurrency } from './lib/money';

let state: PosContext;
vi.mock('./lib/use-pos', () => ({ usePos: () => state }));
const product: Product = {
  id: 'product-i18n',
  sku: 'CF-I18N',
  name: 'Cà phê sữa đá',
  category: 'Cà phê',
  price: 35000,
  taxBps: 800,
  emoji: '☕',
  color: '#eee5da',
  active: true,
  version: 1,
  stock: 20,
  quoteToken: 'original-signed-quote-do-not-translate',
};
const receipt: Order = {
  id: 'order-i18n',
  receiptNo: 'AU-I18N-0001',
  branchId: 'branch-i18n',
  createdAt: '2026-11-22T03:00:00Z',
  receivedAt: '2026-11-22T03:00:00Z',
  serviceType: 'takeaway',
  tableId: null,
  tableName: null,
  customerName: 'Khách gốc',
  notes: 'Ít đá 原始备注',
  paymentMethod: 'cash',
  cashReceived: 100000,
  change: 24400,
  subtotal: 70000,
  tax: 5600,
  total: 75600,
  status: 'paid',
  kitchenStatus: 'new',
  version: 1,
  stockWarnings: [],
  items: [
    {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      quantity: 2,
      unitPrice: 35000,
      taxBps: 800,
      lineTotal: 75600,
    },
  ],
};
const noop = () => vi.fn().mockResolvedValue(undefined);
function makeState(): PosContext {
  const session: Session = {
    user: {
      id: 'user-i18n',
      tenantId: 'tenant-i18n',
      name: 'Nhân viên gốc',
      email: 'admin@posau.local',
      role: 'admin',
    },
    branches: [{ id: 'branch-i18n', name: 'Chi nhánh gốc', code: 'ORIG', address: 'Địa chỉ gốc' }],
  };
  return {
    loading: false,
    session,
    bootstrap: {
      ...session,
      branch: session.branches[0],
      products: [product],
      tables: [],
      serverTime: '2026-11-22T03:00:00Z',
      offlineUntil: '2099-01-01T00:00:00Z',
    },
    orders: [],
    kitchenOrders: [],
    localOrders: [],
    dashboard: null,
    online: true,
    syncing: false,
    lastSyncedAt: null,
    error: null,
    authRequired: false,
    offlineReady: true,
    hasMoreOrders: false,
    hasMoreKitchen: false,
    login: noop(),
    logout: noop(),
    selectBranch: noop(),
    refresh: noop(),
    checkout: vi.fn().mockResolvedValue(receipt),
    syncNow: noop(),
    exportPending: noop(),
    retryOrder: noop(),
    reconcileOrder: noop(),
    updateKitchen: noop(),
    voidOrder: noop(),
    saveProduct: noop(),
    adjustStock: noop(),
    loadDashboard: noop(),
    loadMoreOrders: noop(),
    loadMoreKitchen: noop(),
    clearError: vi.fn(),
  };
}
beforeEach(() => {
  localStorage.clear();
  initializeLocale();
  setLocale('vi');
  setCurrency('VND');
  state = makeState();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Language selection in real POS components', () => {
  it('switches the login form to English and Chinese before authentication without clearing typed credentials', async () => {
    state.session = null;
    state.bootstrap = null;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Ngôn ngữ' }));
    for (const autonym of ['Tiếng Việt', 'English', '简体中文'])
      expect(screen.getAllByRole('option', { name: new RegExp(autonym) }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ngôn ngữ' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'cashier@example.vn' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'MyPassword123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ngôn ngữ' }));
    fireEvent.click(screen.getByRole('option', { name: /English.*Australia/ }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveValue('MyPassword123!');
    expect(screen.getByDisplayValue('cashier@example.vn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    fireEvent.click(screen.getByRole('option', { name: /简体中文.*中国/ }));
    expect(screen.getByRole('button', { name: '登录' })).toBeInTheDocument();
    expect(screen.getByLabelText('密码')).toHaveValue('MyPassword123!');
    expect(document.documentElement.lang).toBe('zh-CN');
    fireEvent.click(screen.getByRole('button', { name: '登录' }));
    await waitFor(() => expect(state.login).toHaveBeenCalledWith('cashier@example.vn', 'MyPassword123!'));
  });

  it('keeps cart quantities, signed prices, customer data and notes unchanged while switching language offline', async () => {
    state.online = false;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cà phê sữa đá' }));
    fireEvent.change(screen.getByLabelText('Tên khách hàng'), { target: { value: 'Khách gốc' } });
    fireEvent.change(screen.getByLabelText('Ghi chú đơn hàng'), { target: { value: 'Ít đá 原始备注' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ngôn ngữ' }));
    fireEvent.click(screen.getByRole('option', { name: /English.*Australia/ }));
    expect(screen.getByRole('button', { name: 'Sales' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    fireEvent.click(screen.getByRole('option', { name: /简体中文.*中国/ }));
    expect(screen.getByRole('button', { name: '收银' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Khách gốc')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Ít đá 原始备注')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Chi nhánh gốc' })).toBeInTheDocument();
    fireEvent.click(document.querySelector('.checkout-button')!);
    const payment = screen.getByRole('dialog', { name: '结账' });
    const cash = payment.querySelector<HTMLInputElement>('input[type="number"]')!;
    expect(cash.value).toBe('75600');
    fireEvent.change(cash, { target: { value: '100000' } });
    fireEvent.click(within(payment).getByRole('button', { name: '确认已收款' }));
    await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
    expect(state.checkout).toHaveBeenCalledWith({
      items: [{ product, quantity: 2 }],
      serviceType: 'takeaway',
      tableId: null,
      customerName: 'Khách gốc',
      notes: 'Ít đá 原始备注',
      paymentMethod: 'cash',
      cashReceived: 100000,
    });
    const printed = await screen.findByRole('dialog', { name: '销售小票' });
    expect(printed).toHaveTextContent('AU-I18N-0001');
    expect(printed).toHaveTextContent('Cà phê sữa đá');
    expect(printed).toHaveTextContent('Ít đá 原始备注');
    expect(JSON.stringify(vi.mocked(state.checkout).mock.calls[0])).not.toContain('locale');
  });

  it.each([
    ['vi', 'Phiếu bán hàng'],
    ['en', 'Sales receipt'],
    ['zh-CN', '销售小票'],
  ] as const)(
    'renders receipt labels in %s while retaining original sales records',
    async (locale, title) => {
      setLocale(locale);
      state.orders = [receipt];
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: t('Đơn hàng') }));
      const orderRow = screen.getByText('AU-I18N-0001').closest('tr')!;
      const viewButton = within(orderRow).getByRole('button', {
        name: t('Xem phiếu {receiptNo}', { receiptNo: receipt.receiptNo }),
      });
      fireEvent.click(viewButton);
      const dialog = await screen.findByRole('dialog', { name: title });
      expect(dialog).toHaveTextContent(receipt.receiptNo);
      expect(dialog).toHaveTextContent(receipt.items[0].name);
      expect(dialog).toHaveTextContent(receipt.notes);
      expect(dialog.textContent).toMatch(/₫|VND/);
      expect(receipt.paymentMethod).toBe('cash');
      expect(receipt.total).toBe(75600);
    }
  );
});
