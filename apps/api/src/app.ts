import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { existsSync } from 'node:fs';
import type { Bootstrap, Currency, Dashboard, Product, SyncResult } from '@pos/shared';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { transaction, notify } from './db.js';
import { authenticate, login, sessionFor, requireBranch, manager, mapUser, type Auth } from './auth.js';
import { AppError } from './errors.js';
import { signQuote, digest, canonical, verifyPassword } from './security.js';
import { orderSchema, productSchema, uuid } from './validation.js';
import { processOrder, getOrder, mapOrders, voidOrder } from './orders.js';
import type { EventHub } from './events.js';
import { localeMiddleware, localizedMessage } from './i18n.js';
import { loadPrintSettings, savePrintSettings, printSettingsSchema } from './print-settings.js';
import { mountKioskRoutes, mountKdsStaffRoutes } from './kds-kiosk.js';

const authOf = (req: Request) => req.auth as Auth;
const idParam = (req: Request) => uuid.parse(req.params.id);
export function createApp(pool: Db, config: Config, hub?: EventHub) {
  const app = express();
  app.disable('x-powered-by');
  // Set TRUST_PROXY_HOPS only to the actual number of trusted reverse-proxy hops.
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          // QZ Tray is reached only over its documented secure loopback ports.
          connectSrc: [
            "'self'",
            'wss://localhost:8181',
            'wss://localhost:8282',
            'wss://localhost:8383',
            'wss://localhost:8484',
          ],
          frameSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.secureCookies ? [] : null,
        },
      },
    })
  );
  // Negotiate before parsing JSON so malformed and oversized requests are localized too.
  app.use('/api', localeMiddleware);
  app.use('/api', express.json({ limit: '1mb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      if (req.get('X-POS-Request') !== '1') throw new AppError(403, 'CSRF', 'Thiếu mã xác nhận yêu cầu.');
      const origin = req.get('origin');
      if (origin && origin !== config.origin)
        throw new AppError(403, 'CSRF', 'Nguồn gửi yêu cầu không được phép.');
      if (req.get('sec-fetch-site') === 'cross-site')
        throw new AppError(403, 'CSRF', 'Yêu cầu khác nguồn bị từ chối.');
    }
    next();
  });
  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', time: new Date().toISOString() });
  });
  const loginLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: (_req: Request, res: Response) => ({
      error: {
        code: 'RATE_LIMIT',
        ...localizedMessage(res, 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.'),
      },
    }),
  });
  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    const body = z
      .object({ email: z.email().max(254), password: z.string().min(1).max(200) })
      .strict()
      .parse(req.body);
    res.json(await login(pool, body.email, body.password, res, config));
  });
  // Kiosk endpoints use revocable device tokens, never a staff session.
  mountKioskRoutes(app,pool);
  app.use('/api', authenticate(pool));
  // Staff KDS and cashier routes require authenticated users and branch membership.
  mountKdsStaffRoutes(app,pool);
  app.get('/api/auth/me', async (req, res) => res.json(await sessionFor(pool, authOf(req).user)));
  app.post('/api/auth/logout', async (req, res) => {
    await pool.query('DELETE FROM sessions WHERE token_hash=$1', [authOf(req).sessionHash]);
    res.clearCookie('pos_session', {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.secureCookies,
      path: '/',
    });
    res.status(204).end();
  });
  app.get('/api/bootstrap', async (req, res) => {
    const auth = authOf(req),
      branchId = uuid.parse(req.query.branchId);
    const data = await transaction(pool, async (tx) => {
      await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const branch = await requireBranch(tx, auth, branchId);
      const session = await sessionFor(tx, auth.user);
      const tenant = await tx.query('SELECT currency FROM tenants WHERE id=$1', [auth.user.tenantId]);
      const currency: Currency = tenant.rows[0].currency;
      const printSettings = await loadPrintSettings(tx, auth.user.tenantId, branchId);
      const now = Date.now(),
        expires = now + config.quoteHours * 3600000;
      const rows = await tx.query(
        `SELECT p.*,COALESCE(i.quantity,0) stock FROM products p LEFT JOIN inventory i ON i.product_id=p.id AND i.branch_id=$1 WHERE p.tenant_id=$2 ORDER BY p.category,p.name`,
        [branchId, auth.user.tenantId]
      );
      const products: Product[] = rows.rows.map((r) => ({
        id: r.id,
        sku: r.sku,
        name: r.name,
        category: r.category,
        price: Number(r.price),
        taxBps: r.tax_bps,
        emoji: r.emoji,
        color: r.color,
        active: r.active,
        version: r.version,
        stock: r.stock,
        quoteToken: signQuote(
          {
            tenantId: auth.user.tenantId,
            userId: auth.user.id,
            branchId,
            productId: r.id,
            currency,
            price: Number(r.price),
            taxBps: r.tax_bps,
            version: r.version,
            name: r.name,
            sku: r.sku,
            issuedAt: now,
            expiresAt: expires,
          },
          config.secret
        ),
      }));
      const tables = await tx.query(
        'SELECT id,branch_id AS "branchId",name,seats FROM dining_tables WHERE branch_id=$1 ORDER BY name',
        [branchId]
      );
      return {
        ...session,
        currency,
        printSettings,
        branch,
        products,
        tables: tables.rows,
        serverTime: new Date(now).toISOString(),
        offlineUntil: new Date(expires).toISOString(),
      } satisfies Bootstrap;
    });
    res.json(data);
  });
  app.get('/api/branches/:id/print-settings', async (req, res) => {
    const auth = authOf(req),
      branchId = idParam(req);
    await requireBranch(pool, auth, branchId);
    res.json(await loadPrintSettings(pool, auth.user.tenantId, branchId));
  });
  app.put('/api/branches/:id/print-settings', manager, async (req, res) => {
    res.json(await savePrintSettings(pool, authOf(req), idParam(req), printSettingsSchema.parse(req.body)));
  });
  app.post('/api/orders', async (req, res) => {
    const draft = orderSchema.parse(req.body);
    const result = await processOrder(pool, authOf(req), draft, config);
    res.status(result.duplicate ? 200 : 201).json(result);
  });
  const reconcileIpLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: (_req: Request, res: Response) => ({
      error: {
        code: 'RATE_LIMIT',
        ...localizedMessage(res, 'Quá nhiều lần xác nhận quản lý không thành công. Vui lòng thử lại sau.'),
      },
    }),
  });
  const reconcileUserLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 20,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => authOf(req).user.id,
    standardHeaders: false,
    legacyHeaders: false,
    message: (_req: Request, res: Response) => ({
      error: {
        code: 'RATE_LIMIT',
        ...localizedMessage(res, 'Tài khoản này đã vượt giới hạn xác nhận quản lý. Vui lòng thử lại sau.'),
      },
    }),
  });
  app.post('/api/orders/reconcile', reconcileIpLimiter, reconcileUserLimiter, async (req, res) => {
    const body = z
      .object({
        draft: orderSchema,
        reason: z.string().trim().min(5).max(500),
        managerEmail: z.email().max(254),
        managerPassword: z.string().min(1).max(200),
      })
      .strict()
      .parse(req.body);
    const auth = authOf(req);
    const found = await pool.query(
      "SELECT * FROM users WHERE tenant_id=$1 AND email=$2 AND active=true AND role IN ('admin','manager')",
      [auth.user.tenantId, body.managerEmail.toLowerCase()]
    );
    const fallback = 'scrypt:00000000000000000000000000000000:' + '0'.repeat(128);
    const valid = await verifyPassword(body.managerPassword, found.rows[0]?.password_hash ?? fallback);
    if (!valid || !found.rows[0])
      throw new AppError(403, 'MANAGER_AUTH_FAILED', 'Tài khoản quản lý hoặc mật khẩu không hợp lệ.');
    const approver: Auth = { user: mapUser(found.rows[0]), sessionHash: '', expiresAt: 0 };
    await requireBranch(pool, approver, body.draft.branchId);
    const result = await processOrder(pool, auth, body.draft, config, {
      managerId: approver.user.id,
      reason: body.reason,
    });
    res.status(result.duplicate ? 200 : 201).json(result);
  });
  app.post('/api/sync', async (req, res) => {
    const body = z
      .object({ orders: z.array(z.unknown()).min(1).max(20) })
      .strict()
      .parse(req.body);
    const results: SyncResult[] = [];
    for (const raw of body.orders) {
      let id = typeof raw === 'object' && raw && 'id' in raw ? String(raw.id) : '';
      try {
        const draft = orderSchema.parse(raw);
        id = draft.id;
        const result = await processOrder(pool, authOf(req), draft, config);
        results.push({ id, status: 'accepted', order: result.order });
      } catch (error) {
        if (error instanceof AppError)
          results.push({
            id,
            status: 'rejected',
            code: error.code,
            ...localizedMessage(res, error.message),
            retryable: error.retryable,
          });
        else if (error instanceof z.ZodError)
          results.push({
            id,
            status: 'rejected',
            code: 'VALIDATION',
            ...localizedMessage(res, 'Dữ liệu đơn không hợp lệ.'),
            retryable: false,
          });
        else {
          console.error('Sync database error:', (error as Error).message);
          results.push({
            id,
            status: 'rejected',
            code: 'SERVER_ERROR',
            ...localizedMessage(res, 'Máy chủ chưa xử lý được. Đơn vẫn nằm trong hàng đợi.'),
            retryable: true,
          });
        }
      }
    }
    res.json({ results, serverTime: new Date().toISOString() });
  });
  app.get('/api/orders', async (req, res) => {
    const auth = authOf(req),
      branchId = uuid.parse(req.query.branchId);
    await requireBranch(pool, auth, branchId);
    const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit);
    let cursor: { time: string; id: string } | null = null;
    if (req.query.cursor) {
      try {
        cursor = z
          .object({ time: z.iso.datetime(), id: uuid })
          .parse(JSON.parse(Buffer.from(String(req.query.cursor), 'base64url').toString()));
      } catch {
        throw new AppError(400, 'INVALID_CURSOR', 'Vị trí trang không hợp lệ.');
      }
    }
    const rows = await pool.query(
      `SELECT *,to_char(received_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time FROM orders WHERE tenant_id=$1 AND branch_id=$2 ${cursor ? 'AND (received_at,id)<($4::timestamptz,$5::uuid)' : ''} ORDER BY received_at DESC,id DESC LIMIT $3`,
      cursor
        ? [auth.user.tenantId, branchId, limit + 1, cursor.time, cursor.id]
        : [auth.user.tenantId, branchId, limit + 1]
    );
    const more = rows.rows.length > limit;
    const page = rows.rows.slice(0, limit);
    const last = page.at(-1);
    res.json({
      orders: await mapOrders(pool, page),
      nextCursor:
        more && last
          ? Buffer.from(JSON.stringify({ time: last.cursor_time, id: last.id })).toString('base64url')
          : null,
    });
  });
  app.get('/api/kitchen', async (req, res) => {
    const auth = authOf(req),
      branchId = uuid.parse(req.query.branchId);
    await requireBranch(pool, auth, branchId);
    const limit = z.coerce.number().int().min(1).max(100).default(100).parse(req.query.limit);
    let cursor: { time: string; id: string } | null = null;
    if (req.query.cursor) {
      try {
        cursor = z
          .object({ time: z.iso.datetime(), id: uuid })
          .parse(JSON.parse(Buffer.from(String(req.query.cursor), 'base64url').toString()));
      } catch {
        throw new AppError(400, 'INVALID_CURSOR', 'Vị trí hàng đợi bếp không hợp lệ.');
      }
    }
    const rows = await pool.query(
      `SELECT *,to_char(received_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time FROM orders
      WHERE tenant_id=$1 AND branch_id=$2 AND status='paid' AND kitchen_status<>'served'
      ${cursor ? 'AND (received_at,id)>($4::timestamptz,$5::uuid)' : ''} ORDER BY received_at ASC,id ASC LIMIT $3`,
      cursor
        ? [auth.user.tenantId, branchId, limit + 1, cursor.time, cursor.id]
        : [auth.user.tenantId, branchId, limit + 1]
    );
    const more = rows.rows.length > limit,
      page = rows.rows.slice(0, limit),
      last = page.at(-1);
    res.json({
      orders: await mapOrders(pool, page),
      nextCursor:
        more && last
          ? Buffer.from(JSON.stringify({ time: last.cursor_time, id: last.id })).toString('base64url')
          : null,
    });
  });
  app.get('/api/orders/:id', async (req, res) => {
    const auth = authOf(req);
    const order = await getOrder(pool, idParam(req), auth.user.tenantId);
    await requireBranch(pool, auth, order.branchId);
    res.json(order);
  });
  app.patch('/api/orders/:id/kitchen', async (req, res) => {
    const auth = authOf(req),
      id = idParam(req);
    const body = z
      .object({
        status: z.enum(['new', 'preparing', 'ready', 'served']),
        expectedVersion: z.number().int().positive(),
      })
      .strict()
      .parse(req.body);
    const result = await transaction(pool, async (tx) => {
      const rows = await tx.query('SELECT * FROM orders WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [
        id,
        auth.user.tenantId,
      ]);
      const row = rows.rows[0];
      if (!row) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
      await requireBranch(tx, auth, row.branch_id);
      if (row.version !== body.expectedVersion)
        throw new AppError(409, 'VERSION_CONFLICT', 'Đơn vừa thay đổi. Vui lòng tải lại.');
      if (row.status !== 'paid')
        throw new AppError(409, 'ORDER_VOIDED', 'Đơn đã hủy không thể chuyển trạng thái.');
      const steps = ['new', 'preparing', 'ready', 'served'];
      if (steps.indexOf(body.status) !== steps.indexOf(row.kitchen_status) + 1)
        throw new AppError(409, 'INVALID_TRANSITION', 'Chỉ được chuyển sang bước chế biến kế tiếp.');
      await tx.query('UPDATE orders SET kitchen_status=$2,version=version+1 WHERE id=$1', [id, body.status]);
      await tx.query(
        'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId, auth.user.id, 'order.kitchen', id, JSON.stringify({ status: body.status })]
      );
      await notify(tx, auth.user.tenantId, row.branch_id, 'order.kitchen');
      return getOrder(tx, id, auth.user.tenantId);
    });
    res.json(result);
  });
  app.post('/api/orders/:id/void', manager, async (req, res) => {
    const body = z
      .object({ reason: z.string().trim().min(3).max(500), expectedVersion: z.number().int().positive() })
      .strict()
      .parse(req.body);
    res.json(await voidOrder(pool, authOf(req), idParam(req), body.expectedVersion, body.reason));
  });
  app.post('/api/products', manager, async (req, res) => {
    const body = productSchema.parse(req.body),
      auth = authOf(req),
      id = randomUUID();
    await transaction(pool, async (tx) => {
      await tx.query(
        'INSERT INTO products(id,tenant_id,sku,name,category,price,tax_bps,emoji,color,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [
          id,
          auth.user.tenantId,
          body.sku,
          body.name,
          body.category,
          body.price,
          body.taxBps,
          body.emoji,
          body.color,
          body.active,
        ]
      );
      await tx.query(
        'INSERT INTO inventory(branch_id,product_id,tenant_id) SELECT id,$1,tenant_id FROM branches WHERE tenant_id=$2',
        [id, auth.user.tenantId]
      );
      await tx.query(
        'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId, auth.user.id, 'product.create', id, JSON.stringify(body)]
      );
      await notify(tx, auth.user.tenantId, null, 'product.changed');
    });
    res.status(201).json({ id });
  });
  app.patch('/api/products/:id', manager, async (req, res) => {
    const body = productSchema.extend({ expectedVersion: z.number().int().positive() }).parse(req.body),
      auth = authOf(req),
      id = idParam(req);
    await transaction(pool, async (tx) => {
      const changed = await tx.query(
        `UPDATE products SET sku=$3,name=$4,category=$5,price=$6,tax_bps=$7,emoji=$8,color=$9,active=$10,version=version+1,updated_at=now() WHERE id=$1 AND tenant_id=$2 AND version=$11 RETURNING id`,
        [
          id,
          auth.user.tenantId,
          body.sku,
          body.name,
          body.category,
          body.price,
          body.taxBps,
          body.emoji,
          body.color,
          body.active,
          body.expectedVersion,
        ]
      );
      if (!changed.rowCount)
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'Sản phẩm vừa thay đổi hoặc không tồn tại. Vui lòng tải lại.'
        );
      await tx.query(
        'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId, auth.user.id, 'product.update', id, JSON.stringify(body)]
      );
      await notify(tx, auth.user.tenantId, null, 'product.changed');
    });
    res.json({ id });
  });
  app.post('/api/inventory/adjust', manager, async (req, res) => {
    const body = z
      .object({
        branchId: uuid,
        productId: uuid,
        delta: z
          .number()
          .int()
          .min(-1000000)
          .max(1000000)
          .refine((x) => x !== 0),
        reason: z.string().trim().min(3).max(500),
        operationId: uuid,
      })
      .strict()
      .parse(req.body);
    const auth = authOf(req),
      hash = digest(canonical({ userId: auth.user.id, ...body }));
    const stock = await transaction(pool, async (tx) => {
      await requireBranch(tx, auth, body.branchId);
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [body.operationId]);
      const prior = await tx.query('SELECT * FROM stock_movements WHERE operation_id=$1', [body.operationId]);
      if (prior.rows[0]) {
        if (prior.rows[0].tenant_id !== auth.user.tenantId || prior.rows[0].payload_hash !== hash)
          throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Mã điều chỉnh đã được sử dụng cho dữ liệu khác.');
        return prior.rows[0].balance_after;
      }
      const p = await tx.query('SELECT 1 FROM products WHERE id=$1 AND tenant_id=$2', [
        body.productId,
        auth.user.tenantId,
      ]);
      if (!p.rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm.');
      await tx.query(
        'INSERT INTO inventory(branch_id,product_id,tenant_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
        [body.branchId, body.productId, auth.user.tenantId]
      );
      const r = await tx.query(
        'UPDATE inventory SET quantity=quantity+$3,updated_at=now() WHERE branch_id=$1 AND product_id=$2 RETURNING quantity',
        [body.branchId, body.productId, body.delta]
      );
      await tx.query(
        'INSERT INTO stock_movements(id,tenant_id,branch_id,product_id,user_id,operation_id,payload_hash,delta,balance_after,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [
          randomUUID(),
          auth.user.tenantId,
          body.branchId,
          body.productId,
          auth.user.id,
          body.operationId,
          hash,
          body.delta,
          r.rows[0].quantity,
          body.reason,
        ]
      );
      await tx.query(
        'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
        [auth.user.tenantId, auth.user.id, 'inventory.adjust', body.operationId, JSON.stringify(body)]
      );
      await notify(tx, auth.user.tenantId, body.branchId, 'inventory.changed');
      return r.rows[0].quantity;
    });
    res.json({ stock });
  });
  app.get('/api/dashboard', async (req, res) => {
    const auth = authOf(req),
      branchId = z.union([uuid, z.literal('all')]).parse(req.query.branchId);
    const data = await transaction(pool, async (tx) => {
      await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const session = await sessionFor(tx, auth.user);
      const tenant = await tx.query('SELECT currency FROM tenants WHERE id=$1', [auth.user.tenantId]);
      const currency: Currency = tenant.rows[0].currency;
      const printSettings = await loadPrintSettings(tx, auth.user.tenantId, branchId);
      const branchIds =
        branchId === 'all'
          ? session.branches.map((b) => b.id)
          : [(await requireBranch(tx, auth, branchId)).id];
      const where = `o.tenant_id=$1 AND o.branch_id=ANY($2::uuid[]) AND o.status='paid' AND o.received_at >= (date_trunc('day',now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') AND o.received_at < ((date_trunc('day',now() AT TIME ZONE 'Asia/Ho_Chi_Minh')+interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
      const args = [auth.user.tenantId, branchIds];
      const summary = await tx.query(
        `SELECT COALESCE(sum(total),0) sales,count(*) orders FROM orders o WHERE ${where}`,
        args
      );
      const payment = await tx.query(
        `SELECT payment_method method,COALESCE(sum(total),0) total,count(*) count FROM orders o WHERE ${where} GROUP BY payment_method`,
        args
      );
      const branches = await tx.query(
        `SELECT o.branch_id,COALESCE(sum(total),0) total,count(*) count FROM orders o WHERE ${where} GROUP BY o.branch_id`,
        args
      );
      const products = await tx.query(
        `SELECT i.name,sum(i.quantity) quantity,sum(i.line_total) total FROM order_items i JOIN orders o ON o.id=i.order_id WHERE ${where} GROUP BY i.product_id,i.name ORDER BY quantity DESC LIMIT 6`,
        args
      );
      const hourly = await tx.query(
        `SELECT EXTRACT(hour FROM o.received_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS "hour",sum(o.total) total FROM orders o WHERE ${where} GROUP BY 1 ORDER BY 1`,
        args
      );
      const low = await tx.query(
        'SELECT count(*) count FROM inventory i JOIN products p ON p.id=i.product_id WHERE i.tenant_id=$1 AND i.branch_id=ANY($2::uuid[]) AND i.quantity<5 AND p.active=true',
        args
      );
      const sales = Number(summary.rows[0].sales),
        totalOrders = Number(summary.rows[0].orders);
      return {
        sales,
        totalOrders,
        averageTicket: totalOrders ? Math.round(sales / totalOrders) : 0,
        lowStockCount: Number(low.rows[0].count),
        byPayment: payment.rows.map((r) => ({
          method: r.method,
          total: Number(r.total),
          count: Number(r.count),
        })),
        byBranch: session.branches
          .filter((b) => branchIds.includes(b.id))
          .map((b) => {
            const r = branches.rows.find((x) => x.branch_id === b.id);
            return {
              branchId: b.id,
              name: b.name,
              total: Number(r?.total ?? 0),
              count: Number(r?.count ?? 0),
            };
          }),
        topProducts: products.rows.map((r) => ({
          name: r.name,
          quantity: Number(r.quantity),
          total: Number(r.total),
        })),
        hourly: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          total: Number(hourly.rows.find((r) => Number(r.hour) === hour)?.total ?? 0),
        })),
      } satisfies Dashboard;
    });
    res.json(data);
  });
  app.get('/api/events', async (req, res) => {
    const branchId = uuid.parse(req.query.branchId),
      auth = authOf(req);
    await requireBranch(pool, auth, branchId);
    if (!hub)
      throw new AppError(
        503,
        'REALTIME_UNAVAILABLE',
        'Realtime chưa sẵn sàng; hệ thống vẫn tự tải lại dữ liệu.',
        true
      );
    hub.subscribe(req, res, auth, branchId);
  });
  app.use('/api', (_req, _res) => {
    throw new AppError(404, 'NOT_FOUND', 'API không tồn tại.');
  });
  if (existsSync(path.join(config.webDist, 'index.html'))) {
    app.use(
      express.static(config.webDist, {
        index: false,
        setHeaders: (res, file) => {
          if (file.endsWith('sw.js') || file.endsWith('index.html') || file.endsWith('manifest.webmanifest'))
            res.setHeader('Cache-Control', 'no-cache');
          else if (file.includes(`${path.sep}assets${path.sep}`))
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      })
    );
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(config.webDist, 'index.html')));
  }
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof AppError) {
      res.status(error.status).json({
        error: { code: error.code, ...localizedMessage(res, error.message), retryable: error.retryable },
      });
      return;
    }
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: { code: 'VALIDATION', ...localizedMessage(res, 'Dữ liệu không hợp lệ.') },
      });
      return;
    }
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      res
        .status(409)
        .json({ error: { code: 'DUPLICATE', ...localizedMessage(res, 'Mã hoặc dữ liệu đã tồn tại.') } });
      return;
    }
    if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
      res.status(413).json({
        error: {
          code: 'PAYLOAD_LIMIT',
          ...localizedMessage(
            res,
            'Dữ liệu gửi vượt giới hạn 1 MiB. Vui lòng giảm số đơn trong lượt đồng bộ.'
          ),
        },
      });
      return;
    }
    if (error instanceof SyntaxError && 'body' in error) {
      res
        .status(400)
        .json({ error: { code: 'INVALID_JSON', ...localizedMessage(res, 'Nội dung JSON không hợp lệ.') } });
      return;
    }
    console.error('Unhandled API error:', error);
    res.status(500).json({
      error: {
        code: 'SERVER_ERROR',
        ...localizedMessage(res, 'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.'),
        retryable: true,
      },
    });
  });
  return app;
}
