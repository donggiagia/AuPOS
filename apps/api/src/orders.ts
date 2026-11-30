import { randomUUID } from 'node:crypto';
import type { Order, OrderDraft, OrderItem, OrderResult } from '@pos/shared';
import type { Db, Tx } from './db.js';
import { transaction, notify } from './db.js';
import type { Config } from './config.js';
import { requireBranch, type Auth } from './auth.js';
import { AppError } from './errors.js';
import { canonical, digest, priceLines, verifyQuote } from './security.js';
import { addTicket } from './kitchen-core.js';

export async function mapOrders(db: Db | Tx, rows: Record<string, unknown>[]): Promise<Order[]> {
  if (!rows.length) return [];
  const items = await db.query('SELECT * FROM order_items WHERE order_id=ANY($1::uuid[]) ORDER BY name', [
    rows.map((r) => r.id),
  ]);
  const byOrder = new Map<string, OrderItem[]>();
  for (const item of items.rows) {
    const list = byOrder.get(item.order_id) ?? [];
    list.push({
      productId: item.product_id,
      name: item.name,
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      taxBps: item.tax_bps,
      lineTotal: Number(item.line_total),
    });
    byOrder.set(item.order_id, list);
  }
  return rows.map((r) => ({
    id: String(r.id),
    currency: r.currency === 'AUD' ? 'AUD' : 'VND',
    receiptNo: String(r.receipt_no),
    branchId: String(r.branch_id),
    createdAt: new Date(r.created_at as string).toISOString(),
    receivedAt: new Date(r.received_at as string).toISOString(),
    serviceType: r.service_type as Order['serviceType'],
    tableId: r.table_id ? String(r.table_id) : null,
    tableName: r.table_name ? String(r.table_name) : null,
    customerName: String(r.customer_name),
    notes: String(r.notes),
    paymentMethod: r.payment_method as Order['paymentMethod'],
    cashReceived: Number(r.cash_received),
    change: Number(r.change),
    subtotal: Number(r.subtotal),
    tax: Number(r.tax),
    total: Number(r.total),
    status: r.status as Order['status'],
    kitchenStatus: r.kitchen_status as Order['kitchenStatus'],
    version: Number(r.version),
    items: byOrder.get(String(r.id)) ?? [],
    stockWarnings: r.stock_warnings as string[],
  }));
}
export async function getOrder(db: Db | Tx, id: string, tenantId: string): Promise<Order> {
  const rows = await db.query('SELECT * FROM orders WHERE id=$1 AND tenant_id=$2', [id, tenantId]);
  if (!rows.rows[0]) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
  return (await mapOrders(db, rows.rows))[0];
}
export async function processOrder(
  pool: Db,
  auth: Auth,
  draft: OrderDraft,
  config: Config,
  approval?: { managerId: string; reason: string }
): Promise<OrderResult> {
  const hash = digest(canonical({ userId: auth.user.id, draft }));
  return transaction(pool, async (tx) => {
    // Serialize retries across API replicas before checking the unique order id.
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [draft.id]);
    const prior = await tx.query('SELECT * FROM orders WHERE id=$1', [draft.id]);
    if (prior.rows[0]) {
      const r = prior.rows[0];
      if (r.tenant_id !== auth.user.tenantId || r.user_id !== auth.user.id || r.payload_hash !== hash)
        throw new AppError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'Mã đơn đã tồn tại với nội dung hoặc tài khoản khác.'
        );
      await requireBranch(tx, auth, r.branch_id);
      const order = (await mapOrders(tx, [r]))[0];
      return { order, duplicate: true, stockWarnings: order.stockWarnings };
    }
    const branch = await requireBranch(tx, auth, draft.branchId);
    const tenant = await tx.query('SELECT currency FROM tenants WHERE id=$1', [auth.user.tenantId]);
    const currency = draft.currency ?? 'VND';
    if (currency !== tenant.rows[0].currency)
      throw new AppError(
        409,
        'CURRENCY_MISMATCH',
        'Tiền tệ của đơn không khớp doanh nghiệp. Giữ đơn để đối soát, không đổi nhãn tiền tệ.'
      );
    const now = Date.now(),
      clientTime = new Date(draft.createdAt).getTime();
    if (clientTime > now + 5 * 60000 || (!approval && clientTime < now - config.quoteHours * 3600000))
      throw new AppError(
        409,
        'TIME_REVIEW',
        'Thời gian đơn nằm ngoài cửa sổ đồng bộ. Giữ đơn để quản lý đối soát.'
      );
    if (draft.offline && draft.paymentMethod !== 'cash')
      throw new AppError(422, 'OFFLINE_CASH_ONLY', 'Chế độ offline chỉ hỗ trợ thu tiền mặt.');
    const quotes = draft.items.map((item) => {
      const q = verifyQuote(item.quoteToken, config.secret, now, !!approval);
      if ((q.currency ?? 'VND') !== currency)
        throw new AppError(
          422,
          'QUOTE_CURRENCY',
          'Tiền tệ của bảng giá không khớp đơn hàng. Vui lòng tải lại bảng giá.'
        );
      if (
        q.tenantId !== auth.user.tenantId ||
        q.userId !== auth.user.id ||
        q.branchId !== draft.branchId ||
        q.productId !== item.productId
      )
        throw new AppError(
          422,
          'QUOTE_SCOPE',
          'Bảng giá không thuộc tài khoản, chi nhánh hoặc sản phẩm này.'
        );
      if (clientTime < q.issuedAt - 5 * 60000 || clientTime > q.expiresAt)
        throw new AppError(409, 'TIME_REVIEW', 'Thời gian đơn không phù hợp bảng giá đã lưu.');
      return q;
    });
    const totals = priceLines(
      draft.items.map((i, idx) => ({
        price: quotes[idx].price,
        taxBps: quotes[idx].taxBps,
        quantity: i.quantity,
      }))
    );
    if (draft.paymentMethod === 'cash' && draft.cashReceived < totals.total)
      throw new AppError(422, 'INSUFFICIENT_CASH', 'Số tiền khách đưa chưa đủ thanh toán.');
    const cashReceived = draft.paymentMethod === 'cash' ? draft.cashReceived : totals.total;
    let tableName: string | null = null;
    if (draft.tableId) {
      const table = await tx.query('SELECT name FROM dining_tables WHERE id=$1 AND branch_id=$2', [
        draft.tableId,
        draft.branchId,
      ]);
      if (!table.rows[0]) throw new AppError(422, 'INVALID_TABLE', 'Bàn không thuộc chi nhánh đã chọn.');
      tableName = table.rows[0].name;
    }
    const stockWarnings: string[] = [];
    const balances = new Map<string, number>();
    // Lock products in a deterministic order so concurrent baskets cannot deadlock.
    for (const item of [...draft.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
      const p = await tx.query('SELECT id,name,active FROM products WHERE id=$1 AND tenant_id=$2', [
        item.productId,
        auth.user.tenantId,
      ]);
      if (!p.rows[0]) throw new AppError(422, 'PRODUCT_NOT_FOUND', 'Sản phẩm không còn tồn tại.');
      if (!p.rows[0].active)
        stockWarnings.push(`${p.rows[0].name}: đã ngừng kinh doanh; đơn offline cần đối soát.`);
      await tx.query(
        'INSERT INTO inventory(branch_id,product_id,tenant_id,quantity) VALUES($1,$2,$3,0) ON CONFLICT DO NOTHING',
        [draft.branchId, item.productId, auth.user.tenantId]
      );
      const stock = await tx.query(
        'SELECT quantity FROM inventory WHERE branch_id=$1 AND product_id=$2 FOR UPDATE',
        [draft.branchId, item.productId]
      );
      const balance = stock.rows[0].quantity - item.quantity;
      await tx.query(
        'UPDATE inventory SET quantity=$3,updated_at=now() WHERE branch_id=$1 AND product_id=$2',
        [draft.branchId, item.productId, balance]
      );
      balances.set(item.productId, balance);
      if (balance < 0) stockWarnings.push(`${p.rows[0].name}: tồn kho ${balance}; cần kiểm kê.`);
    }
    const seq = await tx.query("SELECT nextval('receipt_numbers') AS n");
    const receiptNo = `AU-${branch.code}-${String(seq.rows[0].n).padStart(7, '0')}`;
    await tx.query(
      `INSERT INTO orders(id,tenant_id,branch_id,user_id,device_id,payload_hash,receipt_no,created_at,service_type,table_id,table_name,customer_name,notes,payment_method,cash_received,change,subtotal,tax,total,offline,stock_warnings,currency)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
      [
        draft.id,
        auth.user.tenantId,
        draft.branchId,
        auth.user.id,
        draft.deviceId,
        hash,
        receiptNo,
        draft.createdAt,
        draft.serviceType,
        draft.tableId,
        tableName,
        draft.customerName,
        draft.notes,
        draft.paymentMethod,
        cashReceived,
        cashReceived - totals.total,
        totals.subtotal,
        totals.tax,
        totals.total,
        draft.offline,
        JSON.stringify(stockWarnings),
        currency,
      ]
    );
    for (let i = 0; i < draft.items.length; i++) {
      const item = draft.items[i],
        q = quotes[i];
      await tx.query(
        'INSERT INTO order_items(order_id,tenant_id,product_id,name,sku,quantity,unit_price,tax_bps,line_total) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [
          draft.id,
          auth.user.tenantId,
          item.productId,
          q.name,
          q.sku,
          item.quantity,
          q.price,
          q.taxBps,
          totals.lines[i],
        ]
      );
      await tx.query(
        'INSERT INTO stock_movements(id,tenant_id,branch_id,product_id,user_id,order_id,delta,balance_after,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [
          randomUUID(),
          auth.user.tenantId,
          draft.branchId,
          item.productId,
          auth.user.id,
          draft.id,
          -item.quantity,
          balances.get(item.productId),
          'sale',
        ]
      );
    }
    // KDS ticket is created in the SAME transaction as the paid POS order.
    await addTicket(tx,{ tenantId:auth.user.tenantId,branchId:draft.branchId,source:'pos',
      sourceId:draft.id,displayNo:receiptNo,serviceType:draft.serviceType,
      items:draft.items.map((item,idx)=>({productId:item.productId,name:quotes[idx].name,quantity:item.quantity})) });
    await tx.query(
      'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
      [
        auth.user.tenantId,
        auth.user.id,
        'order.create',
        draft.id,
        JSON.stringify({ offline: draft.offline, total: totals.total }),
      ]
    );
    if (approval)
      await tx.query(
        'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [
          auth.user.tenantId,
          approval.managerId,
          'order.reconcile',
          draft.id,
          JSON.stringify({ reason: approval.reason, originalCashierId: auth.user.id, total: totals.total }),
        ]
      );
    await notify(tx, auth.user.tenantId, draft.branchId, 'order.created');
    return { order: await getOrder(tx, draft.id, auth.user.tenantId), duplicate: false, stockWarnings };
  });
}
export async function voidOrder(pool: Db, auth: Auth, id: string, expectedVersion: number, reason: string) {
  return transaction(pool, async (tx) => {
    const rows = await tx.query('SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [
      id,
      auth.user.tenantId,
    ]);
    const row = rows.rows[0];
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
    await requireBranch(tx, auth, row.branch_id);
    if (row.version !== expectedVersion)
      throw new AppError(409, 'VERSION_CONFLICT', 'Đơn vừa được cập nhật ở máy khác. Vui lòng tải lại.');
    if (row.status === 'voided') throw new AppError(409, 'ALREADY_VOIDED', 'Đơn này đã được hủy.');
    const items = await tx.query('SELECT * FROM order_items WHERE order_id=$1 ORDER BY product_id', [id]);
    for (const item of items.rows) {
      const balance = await tx.query(
        'UPDATE inventory SET quantity=quantity+$3,updated_at=now() WHERE branch_id=$1 AND product_id=$2 RETURNING quantity',
        [row.branch_id, item.product_id, item.quantity]
      );
      await tx.query(
        'INSERT INTO stock_movements(id,tenant_id,branch_id,product_id,user_id,order_id,delta,balance_after,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [
          randomUUID(),
          auth.user.tenantId,
          row.branch_id,
          item.product_id,
          auth.user.id,
          id,
          item.quantity,
          balance.rows[0].quantity,
          'void: ' + reason,
        ]
      );
    }
    await tx.query("UPDATE orders SET status='voided',version=version+1,void_reason=$2 WHERE id=$1", [
      id,
      reason,
    ]);
    // Do not leave a voided order active on a kitchen display.
    await tx.query("UPDATE kds_tickets SET cancelled_at=now() WHERE source='pos' AND source_id=$1",[id]);
    await tx.query(
      'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
      [auth.user.tenantId, auth.user.id, 'order.void', id, JSON.stringify({ reason })]
    );
    await notify(tx, auth.user.tenantId, row.branch_id, 'order.voided');
    return getOrder(tx, id, auth.user.tenantId);
  });
}
