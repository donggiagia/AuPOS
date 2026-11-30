import { z } from 'zod';
import { defaultPrintSettings, type BranchPrintSettings } from '../../../packages/shared/src/printing.js';
import type { Db, Tx } from './db.js';
import { transaction, notify } from './db.js';
import { requireBranch, type Auth } from './auth.js';
import { AppError } from './errors.js';

const plainText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((text) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text));
export const receiptTemplateSchema = z
  .object({
    businessName: plainText(120),
    address: plainText(300),
    phone: plainText(60),
    taxNumber: plainText(80),
    header: plainText(500),
    footer: plainText(500),
    logoDataUrl: z
      .string()
      .max(205000)
      .refine(
        (value) => value === '' || /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
      ),
    showLogo: z.boolean(),
    showAddress: z.boolean(),
    showPhone: z.boolean(),
    showTaxNumber: z.boolean(),
    showCustomer: z.boolean(),
    showNotes: z.boolean(),
    showTax: z.boolean(),
    showCashier: z.boolean(),
    fontSize: z.number().int().min(10).max(18),
  })
  .strict();
export const printSettingsSchema = z
  .object({
    expectedVersion: z.number().int().min(0).max(2147483646),
    template: receiptTemplateSchema,
    routing: z
      .record(z.uuid(), z.enum(['bar', 'kitchen', 'none']))
      .refine((routes) => Object.keys(routes).length <= 20000),
  })
  .strict();

export async function loadPrintSettings(
  db: Db | Tx,
  tenantId: string,
  branchId: string
): Promise<BranchPrintSettings> {
  const result = await db.query(
    'SELECT version,template,routing FROM branch_print_settings WHERE branch_id=$1 AND tenant_id=$2',
    [branchId, tenantId]
  );
  return result.rows[0]
    ? { version: result.rows[0].version, template: result.rows[0].template, routing: result.rows[0].routing }
    : defaultPrintSettings();
}

export async function savePrintSettings(
  pool: Db,
  auth: Auth,
  branchId: string,
  body: z.infer<typeof printSettingsSchema>
): Promise<BranchPrintSettings> {
  return transaction(pool, async (tx) => {
    await requireBranch(tx, auth, branchId);
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['print-settings:' + branchId]);
    const current = await loadPrintSettings(tx, auth.user.tenantId, branchId);
    if (current.version !== body.expectedVersion)
      throw new AppError(409, 'VERSION_CONFLICT', 'Cài đặt in vừa thay đổi ở máy khác. Vui lòng tải lại.');
    const productIds = Object.keys(body.routing);
    if (productIds.length) {
      const products = await tx.query('SELECT id FROM products WHERE tenant_id=$1 AND id=ANY($2::uuid[])', [
        auth.user.tenantId,
        productIds,
      ]);
      if (products.rowCount !== productIds.length)
        throw new AppError(
          422,
          'PRINT_ROUTING_SCOPE',
          'Danh sách khu vực in có sản phẩm không thuộc doanh nghiệp.'
        );
    }
    const version = current.version + 1;
    await tx.query(
      `INSERT INTO branch_print_settings(branch_id,tenant_id,version,template,routing,updated_by)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(branch_id) DO UPDATE SET version=EXCLUDED.version,template=EXCLUDED.template,routing=EXCLUDED.routing,updated_by=EXCLUDED.updated_by,updated_at=now()`,
      [
        branchId,
        auth.user.tenantId,
        version,
        JSON.stringify(body.template),
        JSON.stringify(body.routing),
        auth.user.id,
      ]
    );
    await tx.query(
      'INSERT INTO audit_logs(tenant_id,user_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
      [
        auth.user.tenantId,
        auth.user.id,
        'branch.print-settings',
        branchId,
        JSON.stringify({ version, routingCount: productIds.length }),
      ]
    );
    await notify(tx, auth.user.tenantId, branchId, 'settings.changed');
    return { version, template: body.template, routing: body.routing };
  });
}
