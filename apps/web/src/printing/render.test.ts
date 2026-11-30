// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Order } from '@pos/shared';
import { defaultPrintSettings } from '@pos/shared/printing';
import {
  defaultDevicePrintSettings,
  isPrivatePrinterHost,
  validatePrinterConfig,
  loadDevicePrintSettings,
  saveDevicePrintSettings,
} from './settings';
import { encodeEscPosRaster, routeItems, ticketRows, wrapText, formatTicketMoney } from './render';
import type { RenderOptions } from './types';

export const exampleOrder: Order = {
  id: 'order-print',
  receiptNo: 'AU-PRINT-1',
  branchId: 'branch-print',
  currency: 'AUD',
  createdAt: '2026-11-22T03:00:00Z',
  receivedAt: '2026-11-22T03:00:00Z',
  serviceType: 'dine_in',
  tableId: 'table-1',
  tableName: 'Table 01',
  customerName: 'Nguyễn 张',
  notes: 'Ít đá / 少冰',
  paymentMethod: 'cash',
  cashReceived: 2000,
  change: 570,
  subtotal: 1300,
  tax: 130,
  total: 1430,
  status: 'paid',
  kitchenStatus: 'new',
  version: 1,
  stockWarnings: [],
  items: [
    {
      productId: 'drink',
      name: 'Cà phê 咖啡',
      sku: 'CF01',
      quantity: 2,
      unitPrice: 350,
      taxBps: 1000,
      lineTotal: 770,
    },
    {
      productId: 'food',
      name: 'Bánh mì',
      sku: 'BM01',
      quantity: 1,
      unitPrice: 600,
      taxBps: 1000,
      lineTotal: 660,
    },
  ],
};
export function exampleOptions(): RenderOptions {
  return {
    zone: 'cashier',
    template: defaultPrintSettings().template,
    routing: { drink: 'bar', food: 'kitchen' },
    locale: 'en',
    branchName: 'Original branch',
    cashierName: 'Original cashier',
    printer: defaultDevicePrintSettings().zones.cashier,
  };
}
describe('Thermal ticket content and device settings', () => {
  it('routes product IDs exclusively and never puts cashier prices on preparation tickets', () => {
    const opts = exampleOptions();
    expect(routeItems(exampleOrder, 'bar', opts.routing).map((item) => item.productId)).toEqual(['drink']);
    expect(routeItems(exampleOrder, 'kitchen', opts.routing).map((item) => item.productId)).toEqual(['food']);
    expect(routeItems(exampleOrder, 'cashier', opts.routing)).toHaveLength(2);
    const bar = ticketRows(exampleOrder, { ...opts, zone: 'bar' })
      .map((row) => row.text)
      .join('\n');
    expect(bar).toContain('BAR TICKET');
    expect(bar).toContain('Cà phê 咖啡');
    expect(bar).not.toContain('Bánh mì');
    expect(bar).not.toContain('AUD');
    expect(bar).toContain('少冰');
    expect(() => ticketRows(exampleOrder, { ...opts, zone: 'bar', routing: {} })).toThrow('Không có món');
  });
  it('formats AUD cents and preserves legacy VND rather than relabelling old receipts', () => {
    expect(formatTicketMoney(350, 'en', 'AUD')).toContain('3.50');
    const rows = ticketRows(exampleOrder, exampleOptions())
      .map((row) => row.text)
      .join('\n');
    expect(rows).toContain('AUD');
    expect(rows).toContain('14.30');
    expect(rows).toContain('5.70');
    const legacy = ticketRows({ ...exampleOrder, currency: undefined }, exampleOptions())
      .map((row) => row.text)
      .join('\n');
    expect(legacy).toContain('VND');
    expect(legacy).not.toContain('AUD');
  });
  it('shows reprint, pending and void markers while keeping injected-looking data as plain text', () => {
    const rows = ticketRows(
      { ...exampleOrder, status: 'voided', notes: '<img src=x onerror=alert(1)>' },
      { ...exampleOptions(), reprint: true, pending: true }
    );
    const text = rows.map((r) => r.text).join('\n');
    expect(text).toContain('REPRINT');
    expect(text).toContain('PENDING SYNC');
    expect(text).toContain('VOIDED ORDER');
    expect(text).toContain('<img src=x onerror=alert(1)>');
    expect(
      ticketRows(exampleOrder, { ...exampleOptions(), locale: 'zh-CN' })
        .map((r) => r.text)
        .join('\n')
    ).toContain('销售小票');
  });
  it('wraps long Latin, CJK and combining characters to bounded widths without losing content', () => {
    const measure = (s: string) =>
      Array.from(new Intl.Segmenter('vi', { granularity: 'grapheme' }).segment(s)).length;
    for (const source of [
      'ABCDEFGHIJKLMN',
      '厨房制作单加冰少糖少冰',
      'a\u0301b\u0301c\u0301d\u0301e\u0301',
    ]) {
      const lines = wrapText(source, 4, measure);
      expect(lines.every((line) => measure(line) <= 4)).toBe(true);
      expect(lines.join('')).toBe(source);
    }
  });
  it('encodes correct monochrome raster byte widths and optional cutter without sending text commands', () => {
    const rgba = new Uint8Array(10 * 2 * 4).fill(255);
    // First pixel black, last pixel black; transparent black should remain white.
    rgba.set([0, 0, 0, 255], 0);
    rgba.set([0, 0, 0, 255], 9 * 4);
    rgba.set([0, 0, 0, 0], 10 * 4);
    const bytes = encodeEscPosRaster(10, 2, rgba, true);
    expect(Array.from(bytes.slice(5, 13))).toEqual([29, 118, 48, 0, 2, 0, 2, 0]);
    expect(Array.from(bytes.slice(13, 17))).toEqual([128, 64, 0, 0]);
    expect(Array.from(bytes.slice(-3))).toEqual([29, 86, 1]);
    expect(Array.from(encodeEscPosRaster(10, 2, rgba, false).slice(-3))).toEqual([27, 100, 4]);
    expect(() => encodeEscPosRaster(10, 2, new Uint8Array(1))).toThrow();
  });
  it('persists printer mappings per tenant, branch and device; validates widths and local network targets', () => {
    localStorage.clear();
    const scope = { tenantId: 'tenant-a', branchId: 'branch-a', deviceId: 'device-a' };
    const config = defaultDevicePrintSettings();
    config.zones.cashier.paperWidth = 50;
    config.zones.cashier.contentWidth = 44;
    saveDevicePrintSettings(scope, config);
    expect(loadDevicePrintSettings(scope).zones.cashier.paperWidth).toBe(50);
    expect(loadDevicePrintSettings({ ...scope, branchId: 'branch-b' }).zones.cashier.paperWidth).toBe(80);
    expect(loadDevicePrintSettings({ ...scope, tenantId: 'tenant-b' }).zones.cashier.paperWidth).toBe(80);
    expect(() => validatePrinterConfig({ ...config.zones.cashier, contentWidth: 72 })).toThrow();
    for (const ip of ['10.0.0.25', '172.16.1.3', '192.168.1.50']) expect(isPrivatePrinterHost(ip)).toBe(true);
    for (const ip of [
      '127.0.0.1',
      '8.8.8.8',
      '169.254.169.254',
      '192.168.01.5',
      'example.com',
      '192.168.1.256',
    ])
      expect(isPrivatePrinterHost(ip)).toBe(false);
    expect(() =>
      validatePrinterConfig({ ...config.zones.cashier, mode: 'network', host: '8.8.8.8' })
    ).toThrow();
  });
});
