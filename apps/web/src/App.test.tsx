// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocalOrder, Order, Product } from '@pos/shared';
import type { PosContext } from './lib/use-pos';
import App from './App';
import { setLocale } from './i18n/runtime';
import { setCurrency } from './lib/money';

let state: PosContext;
vi.mock('./lib/use-pos', () => ({ usePos: () => state }));

const product: Product = {
  id: 'product-1',
  name: 'Cà phê sữa đá',
  sku: 'CF01',
  category: 'Cà phê',
  price: 35000,
  taxBps: 800,
  emoji: '☕',
  color: '#eee5da',
  stock: 20,
  active: true,
  version: 1,
  quoteToken: 'signed-original-price',
};
const order: Order = {
  id: 'order-1',
  receiptNo: 'AU-001',
  branchId: 'branch-1',
  createdAt: '2026-11-22T03:00:00Z',
  receivedAt: '2026-11-22T03:00:00Z',
  serviceType: 'takeaway',
  tableId: null,
  tableName: null,
  customerName: '',
  notes: '',
  paymentMethod: 'cash',
  cashReceived: 100000,
  change: 24400,
  subtotal: 70000,
  tax: 5600,
  total: 75600,
  status: 'paid',
  kitchenStatus: 'new',
  version: 1,
  items: [
    {
      productId: 'product-1',
      name: product.name,
      sku: product.sku,
      quantity: 2,
      unitPrice: 35000,
      taxBps: 800,
      lineTotal: 75600,
    },
  ],
  stockWarnings: [],
};
const noop = () => vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  setLocale('vi');
  setCurrency('VND');
  const session: PosContext['session'] = {
    user: {
      id: 'user-1',
      name: 'Quản lý AU',
      email: 'admin@posau.local',
      role: 'admin',
      tenantId: 'tenant-1',
    },
    branches: [
      { id: 'branch-1', name: 'Chi nhánh Quận 1', code: 'Q1', address: 'Địa chỉ mẫu' },
      { id: 'branch-2', name: 'Chi nhánh Thủ Đức', code: 'TD', address: 'Địa chỉ mẫu 2' },
    ],
  };
  state = {
    loading: false,
    session,
    bootstrap: {
      ...session,
      branch: session.branches[0],
      products: [product],
      tables: [{ id: 'table-1', branchId: 'branch-1', name: 'Bàn 01', seats: 4 }],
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
    loadMoreKitchen: noop(),
    login: noop(),
    logout: noop(),
    selectBranch: noop(),
    refresh: noop(),
    checkout: vi.fn().mockResolvedValue(order),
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
    clearError: vi.fn(),
  };
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Cashier checkout safeguards', () => {
  it('converts AUD decimal cash to integer cents without altering the signed unit price', async () => {
    const audProduct = { ...product, price: 350, taxBps: 1000 };
    state.bootstrap = { ...state.bootstrap!, currency: 'AUD', products: [audProduct] };
    setCurrency('AUD');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán F9/ }));
    const dialog = screen.getByRole('dialog', { name: 'Thanh toán đơn hàng' });
    fireEvent.change(within(dialog).getByLabelText('Tiền khách đưa'), { target: { value: '10.50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận đã thu tiền' }));
    await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
    expect(vi.mocked(state.checkout).mock.calls[0][0].cashReceived).toBe(1050);
    expect(vi.mocked(state.checkout).mock.calls[0][0].items).toEqual([{product:audProduct,quantity:2}]);
  });
  it('sends cart quantities with the original signed price and integer cash amount', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tăng Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán F9/ }));
    const dialog = screen.getByRole('dialog', { name: 'Thanh toán đơn hàng' });
    fireEvent.change(within(dialog).getByLabelText('Tiền khách đưa'), { target: { value: '100000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận đã thu tiền' }));
    await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
    expect(state.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ product, quantity: 2 }],
        paymentMethod: 'cash',
        cashReceived: 100000,
        serviceType: 'takeaway',
        tableId: null,
      })
    );
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Phiếu bán hàng' })).toBeInTheDocument());
    expect(screen.getByText('Phiếu bán hàng — chưa phải hóa đơn điện tử.')).toBeInTheDocument();
  });

  it('blocks card and transfer offline and cannot confirm insufficient cash', () => {
    state.online = false;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán F9/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Thẻ' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Chuyển khoản' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Tiền khách đưa'), { target: { value: '35000' } });
    expect(within(dialog).getByRole('button', { name: 'Xác nhận đã thu tiền' })).toBeDisabled();
    expect(state.checkout).not.toHaveBeenCalled();
  });

  it('requires manual confirmation of a bank transfer before recording payment', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán F9/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chuyển khoản' }));
    expect(within(dialog).getByRole('button', { name: 'Xác nhận đã thu tiền' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox'));
    expect(within(dialog).getByRole('button', { name: 'Xác nhận đã thu tiền' })).toBeEnabled();
  });

  it('retains the cart if changing branch fails', async () => {
    state.selectBranch = vi.fn().mockRejectedValue(new Error('Chi nhánh chưa tải ngoại tuyến.'));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Chi nhánh' }), { target: { value: 'branch-2' } });
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Chi nhánh chưa tải ngoại tuyến.')
    );
    expect(screen.getByRole('button', { name: 'Giảm Cà phê sữa đá' })).toBeInTheDocument();
  });

  it('hides management navigation for cashier accounts', () => {
    state.session!.user.role = 'cashier';
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).queryByRole('button', { name: 'Thực đơn' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: 'Tổng quan' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Bán hàng' })).toBeInTheDocument();
  });

  it('clears an unsubmitted cart when the signed-in account changes', async () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cà phê sữa đá' }));
    expect(screen.getByRole('button', { name: 'Giảm Cà phê sữa đá' })).toBeInTheDocument();
    state = {
      ...state,
      session: { ...state.session!, user: { ...state.session!.user, id: 'different-cashier' } },
    };
    view.rerender(<App />);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Giảm Cà phê sữa đá' })).not.toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: /Thanh toán F9/ })).toBeDisabled();
  });

  it('shows estimated stock after subtracting unsynced local sales', () => {
    state.localOrders = [
      {
        id: order.id,
        userId: 'user-1',
        tenantId: 'tenant-1',
        branchId: order.branchId,
        receipt: order,
        syncStatus: 'pending',
        attempts: 0,
        nextRetryAt: 0,
        draft: {
          id: order.id,
          deviceId: 'device-1',
          branchId: order.branchId,
          createdAt: order.createdAt,
          serviceType: 'takeaway',
          tableId: null,
          customerName: '',
          notes: '',
          paymentMethod: 'cash',
          cashReceived: order.cashReceived,
          offline: true,
          items: [{ productId: product.id, quantity: 2, quoteToken: product.quoteToken }],
        },
      } satisfies LocalOrder,
    ];
    render(<App />);
    expect(screen.getByText('Còn 18')).toBeInTheDocument();
    expect(screen.getByText('Tồn kho ước tính trên máy này')).toBeInTheDocument();
  });

  it('requires manager approval of original cash and price before reconciling a rejected order', async () => {
    state.localOrders = [
      {
        id: order.id,
        userId: 'user-1',
        tenantId: 'tenant-1',
        branchId: order.branchId,
        receipt: order,
        syncStatus: 'review',
        attempts: 1,
        nextRetryAt: 0,
        error: 'Bảng giá đã hết hạn.',
        draft: {
          id: order.id,
          deviceId: 'device-1',
          branchId: order.branchId,
          createdAt: order.createdAt,
          serviceType: 'takeaway',
          tableId: null,
          customerName: '',
          notes: '',
          paymentMethod: 'cash',
          cashReceived: order.cashReceived,
          offline: true,
          items: [{ productId: product.id, quantity: 2, quoteToken: product.quoteToken }],
        },
      } satisfies LocalOrder,
    ];
    render(<App />);
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Đồng bộ/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt đối soát' }));
    const dialog = screen.getByRole('dialog', { name: 'Duyệt đối soát đơn ngoại tuyến' });
    fireEvent.change(within(dialog).getByLabelText('Email quản lý'), {
      target: { value: 'manager@example.test' },
    });
    fireEvent.change(within(dialog).getByLabelText('Mật khẩu quản lý'), {
      target: { value: 'ManagerSecret123!' },
    });
    fireEvent.change(within(dialog).getByLabelText('Lý do duyệt'), {
      target: { value: 'Đã kiểm tiền mặt và phiếu gốc' },
    });
    expect(within(dialog).getByRole('button', { name: 'Xác nhận đối soát' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận đối soát' }));
    await waitFor(() =>
      expect(state.reconcileOrder).toHaveBeenCalledWith(
        order.id,
        'manager@example.test',
        'ManagerSecret123!',
        'Đã kiểm tiền mặt và phiếu gốc'
      )
    );
    await waitFor(() => expect(screen.queryByLabelText('Mật khẩu quản lý')).not.toBeInTheDocument());
    expect(state.login).not.toHaveBeenCalled();
  });
});
