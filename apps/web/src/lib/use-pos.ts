import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Bootstrap,
  Currency,
  Dashboard,
  KitchenStatus,
  LocalOrder,
  Order,
  PaymentMethod,
  Product,
  ProductInput,
  ServiceType,
  Session,
} from '@pos/shared';
import { api, ApiError, post } from './api';
import * as storage from './storage';
import { flushOutbox } from './sync';
import { calculateTotals, setCurrency } from './money';

export interface CheckoutInput {
  items: { product: Product; quantity: number }[];
  serviceType: ServiceType;
  tableId: string | null;
  customerName: string;
  notes: string;
  paymentMethod: PaymentMethod;
  cashReceived: number;
}
export interface PosContext {
  loading: boolean;
  session: Session | null;
  bootstrap: Bootstrap | null;
  orders: Order[];
  localOrders: LocalOrder[];
  dashboard: Dashboard | null;
  online: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  authRequired: boolean;
  offlineReady: boolean;
  hasMoreOrders: boolean;
  kitchenOrders: Order[];
  hasMoreKitchen: boolean;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  selectBranch(id: string): Promise<void>;
  refresh(): Promise<void>;
  checkout(input: CheckoutInput): Promise<Order>;
  syncNow(): Promise<void>;
  exportPending(): Promise<void>;
  retryOrder(id: string): Promise<void>;
  reconcileOrder(id: string, managerEmail: string, managerPassword: string, reason: string): Promise<void>;
  updateKitchen(order: Order, status: KitchenStatus): Promise<void>;
  voidOrder(order: Order, reason: string): Promise<void>;
  saveProduct(input: ProductInput, id?: string): Promise<void>;
  adjustStock(productId: string, delta: number, reason: string): Promise<void>;
  loadDashboard(all: boolean): Promise<void>;
  loadMoreOrders(): Promise<void>;
  clearError(): void;
  loadMoreKitchen(): Promise<void>;
}

export function usePos(): PosContext {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [localOrders, setLocalOrders] = useState<LocalOrder[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [shellReady, setShellReady] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [kitchenOrders, setKitchenOrders] = useState<Order[]>([]);
  const [kitchenCursor, setKitchenCursor] = useState<string | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const branchRef = useRef<string | null>(null);
  const bootstrapRef = useRef(bootstrap);
  bootstrapRef.current = bootstrap;
  const authRef = useRef(authRequired);
  authRef.current = authRequired;
  const onlineRef = useRef(online);
  onlineRef.current = online;
  const busy = useRef(false);
  const checkoutBusy = useRef(false);
  const refreshGeneration = useRef(0);
  const dashboardAll = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      onlineRef.current = true;
    };
    const off = () => {
      setOnline(false);
      onlineRef.current = false;
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const report = useCallback((e: unknown) => {
    if (e instanceof ApiError) {
      if (e.status === 401) {
        setAuthRequired(true);
        authRef.current = true;
      }
      if (e.status === 0) {
        setOnline(false);
        onlineRef.current = false;
      }
    }
    setError(e instanceof Error ? e.message : 'Không thể hoàn tất thao tác.');
  }, []);

  const reloadLocal = useCallback(async (owner = sessionRef.current) => {
    if (owner) setLocalOrders(await storage.ownerOrders(owner));
    else setLocalOrders([]);
  }, []);

  const loadBranch = useCallback(async (owner: Session, branchId: string, preferNetwork = true) => {
    const generation = ++refreshGeneration.current;
    branchRef.current = branchId;
    await storage.setLastBranch(owner, branchId);
    const cached = await storage.getSnapshot(owner, branchId);
    if (generation !== refreshGeneration.current) return;
    if (cached) {
      setCurrency(cached.currency ?? 'VND');
      setBootstrap(cached);
    }
    else {
      setBootstrap(null);
      setOrders([]);
      setKitchenOrders([]);
    }
    if (!preferNetwork) {
      if (!cached) throw new Error('Chi nhánh này chưa được tải về máy. Cần có mạng để mở lần đầu.');
      if (Date.parse(cached.offlineUntil) < Date.now())
        throw new Error('Dữ liệu offline đã hết hạn 72 giờ. Kết nối lại để cập nhật bảng giá.');
      setOrders(
        (await storage.ownerOrders(owner, branchId))
          .filter((r) => r.syncStatus === 'synced')
          .map((r) => r.receipt)
      );
      setCursor(null);
      setKitchenOrders([]);
      setKitchenCursor(null);
      return;
    }
    const [snapshot, list, kitchen] = await Promise.all([
      api<Bootstrap>(`/bootstrap?branchId=${encodeURIComponent(branchId)}`),
      api<{ orders: Order[]; nextCursor: string | null }>(
        `/orders?branchId=${encodeURIComponent(branchId)}&limit=50`
      ),
      api<{ orders: Order[]; nextCursor: string | null }>(
        `/kitchen?branchId=${encodeURIComponent(branchId)}&limit=100`
      ),
    ]);
    await storage.saveSnapshot(snapshot);
    if (generation !== refreshGeneration.current || sessionRef.current?.user.id !== owner.user.id) return;
    setCurrency(snapshot.currency ?? 'VND');
    setBootstrap(snapshot);
    bootstrapRef.current = snapshot;
    setOrders(list.orders);
    setCursor(list.nextCursor);
    setKitchenOrders(kitchen.orders);
    setKitchenCursor(kitchen.nextCursor);
    setOnline(true);
    onlineRef.current = true;
  }, []);

  const loadDashboard = useCallback(
    async (all: boolean) => {
      dashboardAll.current = all;
      if (!sessionRef.current || !branchRef.current) return;
      const branchId = branchRef.current;
      try {
        const result = await api<Dashboard>(
          `/dashboard?branchId=${encodeURIComponent(all ? 'all' : branchId)}`
        );
        if (branchRef.current === branchId && dashboardAll.current === all) setDashboard(result);
      } catch (e) {
        report(e);
        throw e;
      }
    },
    [report]
  );

  const refresh = useCallback(async () => {
    const owner = sessionRef.current,
      branch = branchRef.current;
    if (!owner || !branch) return;
    try {
      await loadBranch(owner, branch, true);
      await reloadLocal(owner);
      await loadDashboard(dashboardAll.current);
    } catch (e) {
      report(e);
      throw e;
    }
  }, [loadBranch, reloadLocal, loadDashboard, report]);

  const syncNow = useCallback(
    async (force = true) => {
      const owner = sessionRef.current;
      if (!owner || busy.current || authRef.current) return;
      busy.current = true;
      setSyncing(true);
      try {
        await api('/health');
        setOnline(true);
        onlineRef.current = true;
        const result = await flushOutbox(owner, force);
        setLastSyncedAt(new Date().toISOString());
        if (result.rejected)
          setError(
            `${result.rejected} đơn cần kiểm tra. Mở mục Đồng bộ để xem chi tiết; dữ liệu vẫn được giữ trên máy.`
          );
        await refresh();
        channel.current?.postMessage({ type: 'updated' });
        await storage.pruneAcknowledged(owner);
      } catch (e) {
        report(e);
      } finally {
        try {
          await reloadLocal(owner);
        } catch (e) {
          report(e);
        }
        busy.current = false;
        setSyncing(false);
      }
    },
    [refresh, reloadLocal, report]
  );

  useEffect(() => {
    let live = true;
    const init = async () => {
      try {
        const cached = await storage.getSession();
        let owner: Session | null = cached ?? null;
        let reachable = navigator.onLine;
        let needAuth = false;
        if (reachable) {
          try {
            const fromServer = await api<Session>('/auth/me');
            if (
              cached &&
              cached.user.id !== fromServer.user.id &&
              (await storage.ownerOrders(cached)).some((o) => o.syncStatus !== 'synced')
            ) {
              owner = cached;
              needAuth = true;
              setError(
                `Còn đơn trên máy của ${cached.user.email}. Vui lòng đăng nhập đúng tài khoản để đồng bộ.`
              );
            } else owner = fromServer;
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) {
              needAuth = !!cached;
            } else {
              reachable = false;
            }
          }
        }
        if (!live) return;
        setOnline(reachable);
        onlineRef.current = reachable;
        if (owner) {
          setSession(owner);
          sessionRef.current = owner;
          setAuthRequired(needAuth);
          authRef.current = needAuth;
          await storage.putSession(owner);
          const preferred = await storage.lastBranch(owner);
          const branch = owner.branches.find((b) => b.id === preferred)?.id ?? owner.branches[0]?.id;
          if (branch) {
            try {
              await loadBranch(owner, branch, reachable && !needAuth);
            } catch (e) {
              if (live) report(e);
            }
          }
          await reloadLocal(owner);
        }
      } catch (e) {
        if (live) report(e);
      } finally {
        if (live) setLoading(false);
      }
    };
    void init();
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      void navigator.serviceWorker
        .register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (live) setShellReady(true);
        })
        .catch((e) => {
          if (live) report(new Error(`Chưa bật được chế độ offline: ${String(e)}`));
        });
    }
    return () => {
      live = false;
    };
  }, [loadBranch, reloadLocal, report]);

  useEffect(() => {
    if (!session || authRequired) return;
    const connected = () => {
      setOnline(true);
      onlineRef.current = true;
      void syncNow();
    };
    const disconnected = () => {
      setOnline(false);
      onlineRef.current = false;
    };
    const visible = () => {
      if (document.visibilityState === 'visible') void syncNow();
    };
    window.addEventListener('online', connected);
    window.addEventListener('offline', disconnected);
    document.addEventListener('visibilitychange', visible);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void syncNow(false);
    }, 30_000);
    const initial = setTimeout(() => {
      if (navigator.onLine) void syncNow();
    }, 250);
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel('pos-au-updates');
      channel.current = ch;
      ch.onmessage = (e) => {
        if (e.data?.type === 'logout') {
          setAuthRequired(true);
          authRef.current = true;
        } else {
          void reloadLocal();
          if (navigator.onLine) void refresh().catch(() => {});
        }
      };
    }
    return () => {
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', disconnected);
      document.removeEventListener('visibilitychange', visible);
      clearInterval(timer);
      clearTimeout(initial);
      channel.current?.close();
      channel.current = null;
    };
  }, [session?.user.id, authRequired, syncNow, reloadLocal, refresh]);

  useEffect(() => {
    if (!session || !bootstrap || !online || authRequired) return;
    const stream = new EventSource(`/api/events?branchId=${encodeURIComponent(bootstrap.branch.id)}`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const change = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void refresh().catch(() => {});
      }, 180);
    };
    stream.addEventListener('change', change);
    stream.addEventListener('ready', change);
    stream.addEventListener('auth-expired', () => {
      setAuthRequired(true);
      authRef.current = true;
      stream.close();
    });
    return () => {
      clearTimeout(timer);
      stream.close();
    };
  }, [session?.user.id, bootstrap?.branch.id, online, authRequired, refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const previous = sessionRef.current;
      if (previous && previous.user.email.toLowerCase() !== email.trim().toLowerCase()) {
        const unsynced = (await storage.ownerOrders(previous)).some((o) => o.syncStatus !== 'synced');
        if (unsynced)
          throw new Error(
            `Còn đơn chưa đồng bộ của ${previous.user.email}. Đăng nhập lại đúng tài khoản này để xử lý trước.`
          );
      }
      const owner = await post<Session>('/auth/login', { email, password });
      setSession(owner);
      sessionRef.current = owner;
      setAuthRequired(false);
      authRef.current = false;
      setOnline(true);
      onlineRef.current = true;
      setError(null);
      await storage.putSession(owner);
      const previousBranch = await storage.lastBranch(owner);
      const branch = owner.branches.find((b) => b.id === previousBranch)?.id ?? owner.branches[0]?.id;
      if (branch) await loadBranch(owner, branch);
      await reloadLocal(owner);
      void storage.requestPersistence().catch(() => false);
    },
    [loadBranch, reloadLocal]
  );

  const logout = useCallback(async () => {
    const owner = sessionRef.current;
    if (owner && (await storage.ownerOrders(owner)).some((o) => o.syncStatus !== 'synced'))
      throw new Error('Còn đơn chưa đồng bộ hoặc cần xử lý. Hoàn tất đồng bộ trước khi đăng xuất.');
    if (!onlineRef.current) throw new Error('Cần có mạng để kết thúc phiên an toàn.');
    await post('/auth/logout', {});
    channel.current?.postMessage({ type: 'logout' });
    await storage.putSession(null);
    setSession(null);
    sessionRef.current = null;
    setBootstrap(null);
    bootstrapRef.current = null;
    setCurrency('AUD');
    setOrders([]);
    setLocalOrders([]);
    setDashboard(null);
    setAuthRequired(false);
  }, []);

  const selectBranch = useCallback(
    async (id: string) => {
      const owner = sessionRef.current;
      if (!owner?.branches.some((b) => b.id === id))
        throw new Error('Bạn không được phân quyền chi nhánh này.');
      const previous = bootstrapRef.current;
      try {
        await loadBranch(owner, id, onlineRef.current && !authRef.current);
      } catch (e) {
        if (previous) {
          branchRef.current = previous.branch.id;
          bootstrapRef.current = previous;
          setCurrency(previous.currency ?? 'VND');
          setBootstrap(previous);
          await storage.setLastBranch(owner, previous.branch.id);
        }
        throw e;
      }
      setDashboard(null);
      if (onlineRef.current) await loadDashboard(dashboardAll.current).catch(report);
    },
    [loadBranch, loadDashboard, report]
  );

  const checkout = useCallback(
    async (input: CheckoutInput) => {
      if (checkoutBusy.current) throw new Error('Đang lưu đơn, vui lòng chờ.');
      checkoutBusy.current = true;
      try {
        const owner = sessionRef.current,
          snapshot = bootstrapRef.current;
        if (!owner || !snapshot || authRef.current)
          throw new Error('Vui lòng đăng nhập lại trước khi bán hàng.');
        if (snapshot.branch.id !== branchRef.current)
          throw new Error('Chi nhánh đang được cập nhật. Vui lòng chờ tải xong.');
        const currency: Currency = snapshot.currency ?? 'VND';
        if (Date.parse(snapshot.offlineUntil) <= Date.now())
          throw new Error('Bảng giá offline đã hết hạn. Kết nối máy chủ để cập nhật.');
        if (!input.items.length) throw new Error('Chưa có món trong đơn.');
        if (
          input.items.length > 100 ||
          new Set(input.items.map((i) => i.product.id)).size !== input.items.length
        )
          throw new Error('Đơn tối đa 100 món khác nhau; gộp số lượng của món trùng.');
        if (
          input.items.some(
            (i) => !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 999 || !i.product.active
          )
        )
          throw new Error('Số lượng hoặc trạng thái món không hợp lệ.');
        if (input.items.some((i) => !snapshot.products.some((p) => p.id === i.product.id)))
          throw new Error('Giỏ hàng thuộc chi nhánh khác. Chọn lại món.');
        // Local preflight catches stale carts/branch switches before recording payment.
        // This is not signature verification: only the API holds and checks the HMAC key.
        for (const line of input.items) {
          let quote: {
            tenantId: string;
            userId: string;
            branchId: string;
            productId: string;
            issuedAt: number;
            expiresAt: number;
            price: number;
            taxBps: number;
            currency?: Currency;
          };
          try {
            const encoded = line.product.quoteToken.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
            const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
            quote = JSON.parse(new TextDecoder().decode(bytes));
          } catch {
            throw new Error('Bảng giá trong giỏ không hợp lệ. Tải lại và chọn lại món.');
          }
          if (
            quote.tenantId !== owner.user.tenantId ||
            quote.userId !== owner.user.id ||
            quote.branchId !== snapshot.branch.id ||
            quote.productId !== line.product.id
          )
            throw new Error('Giỏ hàng thuộc tài khoản hoặc chi nhánh khác. Chọn lại món trước khi thu tiền.');
          if (
            !Number.isFinite(quote.expiresAt) ||
            Date.now() > quote.expiresAt ||
            Date.now() < quote.issuedAt - 300_000
          )
            throw new Error(
              'Giá trong giỏ đã hết hạn hoặc giờ máy chưa đúng. Kiểm tra giờ và chọn lại món để cập nhật giá.'
            );
          if (quote.price !== line.product.price || quote.taxBps !== line.product.taxBps)
            throw new Error('Giá trong giỏ không khớp bảng giá đã nhận. Chọn lại món.');
          if ((quote.currency ?? 'VND') !== currency)
            throw new Error('Đơn vị tiền trong giỏ không khớp bảng giá. Tải lại danh mục trước khi thu tiền.');
        }
        if (!onlineRef.current && input.paymentMethod !== 'cash')
          throw new Error('Khi offline chỉ ghi nhận thanh toán tiền mặt.');
        if (input.serviceType === 'dine_in' && !snapshot.tables.some((t) => t.id === input.tableId))
          throw new Error('Hãy chọn bàn phục vụ.');
        const totals = calculateTotals(input.items);
        if (!Number.isSafeInteger(totals.total) || totals.total > 100_000_000_000)
          throw new Error('Giá trị đơn vượt giới hạn cho phép.');
        if (
          input.paymentMethod === 'cash' &&
          (!Number.isSafeInteger(input.cashReceived) || input.cashReceived < totals.total)
        )
          throw new Error('Tiền khách đưa chưa đủ thanh toán.');
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const cashReceived = input.paymentMethod === 'cash' ? input.cashReceived : totals.total;
        const draft = {
          id,
          deviceId: await storage.deviceId(),
          branchId: snapshot.branch.id,
          currency,
          createdAt: now,
          serviceType: input.serviceType,
          tableId: input.serviceType === 'dine_in' ? input.tableId : null,
          customerName: input.customerName.trim(),
          notes: input.notes.trim(),
          paymentMethod: input.paymentMethod,
          cashReceived,
          items: input.items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            quoteToken: i.product.quoteToken,
          })),
          offline: !onlineRef.current,
        };
        const receipt: Order = {
          ...draft,
          receiptNo: `TAM-${id.slice(0, 8).toUpperCase()}`,
          receivedAt: now,
          tableName: snapshot.tables.find((t) => t.id === draft.tableId)?.name ?? null,
          ...totals,
          change: cashReceived - totals.total,
          status: 'paid',
          kitchenStatus: 'new',
          version: 1,
          stockWarnings: [],
          items: input.items.map((i) => ({
            productId: i.product.id,
            name: i.product.name,
            sku: i.product.sku,
            quantity: i.quantity,
            unitPrice: i.product.price,
            taxBps: i.product.taxBps,
            lineTotal:
              i.product.price * i.quantity +
              Math.round((i.product.price * i.quantity * i.product.taxBps) / 10000),
          })),
        };
        await storage.insertOrder({
          id,
          userId: owner.user.id,
          tenantId: owner.user.tenantId,
          branchId: snapshot.branch.id,
          draft,
          receipt,
          syncStatus: 'pending',
          attempts: 0,
          nextRetryAt: 0,
        });
        // After durable insert, never leave the paid cart open as a failed new checkout.
        try {
          await reloadLocal(owner);
          channel.current?.postMessage({ type: 'updated' });
          if (onlineRef.current) await syncNow();
          return (await storage.getOrder(id))?.receipt ?? receipt;
        } catch (e) {
          report(
            new Error(
              `Đơn ${receipt.receiptNo} đã lưu trên máy. Chưa cập nhật được trạng thái; không thu tiền hoặc lập lại đơn này. ${e instanceof Error ? e.message : ''}`
            )
          );
          return receipt;
        }
      } finally {
        checkoutBusy.current = false;
      }
    },
    [reloadLocal, syncNow, report]
  );

  const requireOnline = () => {
    if (!onlineRef.current || authRef.current)
      throw new Error('Thao tác quản lý cần kết nối máy chủ và phiên đăng nhập hợp lệ.');
  };
  const updateKitchen = async (order: Order, status: KitchenStatus) => {
    requireOnline();
    try {
      await api(`/orders/${order.id}/kitchen`, {
        method: 'PATCH',
        body: JSON.stringify({ status, expectedVersion: order.version }),
      });
      await refresh();
    } catch (e) {
      report(e);
      throw e;
    }
  };
  const voidOrder = async (order: Order, reason: string) => {
    requireOnline();
    try {
      await post(`/orders/${order.id}/void`, { reason, expectedVersion: order.version });
      await refresh();
    } catch (e) {
      report(e);
      throw e;
    }
  };
  const saveProduct = async (input: ProductInput, id?: string) => {
    requireOnline();
    try {
      await api(id ? `/products/${id}` : '/products', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(input),
      });
      await refresh();
    } catch (e) {
      report(e);
      throw e;
    }
  };
  const adjustStock = async (productId: string, delta: number, reason: string) => {
    requireOnline();
    const owner = sessionRef.current!;
    const branchId = branchRef.current!;
    const operation = await storage.adjustmentOperation(owner, branchId, productId, delta, reason);
    try {
      await post('/inventory/adjust', { branchId, productId, delta, reason, operationId: operation.id });
    } catch (e) {
      // A prior attempt may have committed even if this retry now gets 401/403/429.
      // Keep the operation id for all failures; remove only after a confirmed success.
      report(e);
      throw e;
    }
    // Once the POST is acknowledged, a failed refresh must not prompt another stock adjustment.
    await storage.acknowledgeAdjustment(operation.key).catch(report);
    await refresh().catch(report);
  };
  const exportPending = async () => {
    const owner = sessionRef.current;
    if (!owner) return;
    const data = (await storage.ownerOrders(owner)).filter((o) => o.syncStatus !== 'synced');
    const blob = new Blob(
      [
        JSON.stringify(
          { format: 'pos-au-pending-v1', exportedAt: new Date().toISOString(), orders: data },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `POS-AU-don-cho-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const retryOrder = async (id: string) => {
    const row = await storage.getOrder(id),
      owner = sessionRef.current;
    if (!row || row.userId !== owner?.user.id || row.tenantId !== owner.user.tenantId)
      throw new Error('Không tìm thấy đơn của tài khoản hiện tại.');
    if (row.syncStatus === 'synced') return;
    await storage.putOrder({ ...row, syncStatus: 'pending', nextRetryAt: 0, error: undefined });
    await syncNow();
  };
  const reconcileOrder = async (
    id: string,
    managerEmail: string,
    managerPassword: string,
    reason: string
  ) => {
    requireOnline();
    const row = await storage.getOrder(id),
      owner = sessionRef.current;
    if (!row || row.userId !== owner?.user.id || row.tenantId !== owner.user.tenantId)
      throw new Error('Không tìm thấy đơn của tài khoản hiện tại.');
    const result = await post<{ order: Order }>('/orders/reconcile', {
      draft: row.draft,
      managerEmail,
      managerPassword,
      reason,
    });
    await storage.putOrder({
      ...row,
      receipt: result.order,
      syncStatus: 'synced',
      nextRetryAt: 0,
      error: undefined,
    });
    await refresh();
    channel.current?.postMessage({ type: 'updated' });
  };
  const loadMoreOrders = async () => {
    if (!cursor || !branchRef.current) return;
    const branchId = branchRef.current;
    const result = await api<{ orders: Order[]; nextCursor: string | null }>(
      `/orders?branchId=${encodeURIComponent(branchId)}&limit=50&cursor=${encodeURIComponent(cursor)}`
    );
    if (branchRef.current !== branchId) return;
    setOrders((existing) => [...new Map([...existing, ...result.orders].map((o) => [o.id, o])).values()]);
    setCursor(result.nextCursor);
  };
  const loadMoreKitchen = async () => {
    if (!kitchenCursor || !branchRef.current) return;
    const branchId = branchRef.current;
    const result = await api<{ orders: Order[]; nextCursor: string | null }>(
      `/kitchen?branchId=${encodeURIComponent(branchId)}&limit=100&cursor=${encodeURIComponent(kitchenCursor)}`
    );
    if (branchRef.current !== branchId) return;
    setKitchenOrders((existing) => [
      ...new Map([...existing, ...result.orders].map((o) => [o.id, o])).values(),
    ]);
    setKitchenCursor(result.nextCursor);
  };
  return {
    loading,
    session,
    bootstrap,
    orders,
    localOrders,
    dashboard,
    online,
    syncing,
    lastSyncedAt,
    error,
    authRequired,
    offlineReady: shellReady && !!bootstrap && Date.parse(bootstrap.offlineUntil) > Date.now(),
    hasMoreOrders: !!cursor,
    kitchenOrders,
    hasMoreKitchen: !!kitchenCursor,
    loadMoreKitchen,
    login,
    logout,
    selectBranch,
    refresh,
    checkout,
    syncNow,
    exportPending,
    retryOrder,
    reconcileOrder,
    updateKitchen,
    voidOrder,
    saveProduct,
    adjustStock,
    loadDashboard,
    loadMoreOrders,
    clearError: () => setError(null),
  };
}
