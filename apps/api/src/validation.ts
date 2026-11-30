import { z } from 'zod';
export const uuid = z.uuid();
export const orderSchema = z
  .object({
    id: uuid,
    currency: z.enum(['AUD', 'VND']).optional(),
    deviceId: z.string().min(1).max(100),
    branchId: uuid,
    createdAt: z.iso.datetime({ offset: true }),
    serviceType: z.enum(['dine_in', 'takeaway']),
    tableId: uuid.nullable(),
    customerName: z.string().max(120),
    notes: z.string().max(1000),
    paymentMethod: z.enum(['cash', 'card', 'transfer']),
    cashReceived: z.number().int().min(0).max(1000000000000),
    items: z
      .array(
        z
          .object({
            productId: uuid,
            quantity: z.number().int().min(1).max(999),
            quoteToken: z.string().min(20).max(4000),
          })
          .strict()
      )
      .min(1)
      .max(100),
    offline: z.boolean(),
  })
  .strict()
  .superRefine((order, ctx) => {
    if (new Set(order.items.map((x) => x.productId)).size !== order.items.length)
      ctx.addIssue({ code: 'custom', message: 'Mỗi sản phẩm chỉ xuất hiện một lần trong đơn.' });
    if (order.serviceType === 'dine_in' && !order.tableId)
      ctx.addIssue({ code: 'custom', message: 'Vui lòng chọn bàn.' });
    if (order.serviceType === 'takeaway' && order.tableId)
      ctx.addIssue({ code: 'custom', message: 'Đơn mang đi không có bàn.' });
  });
export const productSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[\p{L}\p{N}_-]+$/u),
    name: z.string().trim().min(1).max(150),
    category: z.string().trim().min(1).max(80),
    price: z.number().int().min(0).max(1000000000),
    taxBps: z.number().int().min(0).max(10000),
    emoji: z.string().min(1).max(12),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    active: z.boolean(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict();
