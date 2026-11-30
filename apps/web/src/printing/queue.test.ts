// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import type { Order } from '@pos/shared';
import { defaultPrintSettings } from '@pos/shared/printing';
import { defaultDevicePrintSettings } from './settings';
import { enqueueOrderPrint, listPrintJobs, retryPrintJob, submitPrintJob } from './queue';
import { renderTicket } from './render';
import { dispatchTicket } from './transport';
import type { CommonRenderOptions, RenderedTicket } from './types';
vi.mock('./render', async (original) => ({
  ...(await original<typeof import('./render')>()),
  renderTicket: vi.fn(),
}));
vi.mock('./transport', () => ({ dispatchTicket: vi.fn() }));
const scope = { tenantId: 'tenant', branchId: 'branch', deviceId: 'device' };
const order: Order = {
  id: 'sale',
  receiptNo: 'AU-1',
  branchId: 'branch',
  currency: 'AUD',
  createdAt: '2026-11-22T03:00:00Z',
  receivedAt: '2026-11-22T03:00:00Z',
  serviceType: 'takeaway',
  tableId: null,
  tableName: null,
  customerName: '',
  notes: '',
  paymentMethod: 'cash',
  cashReceived: 500,
  change: 150,
  subtotal: 350,
  tax: 0,
  total: 350,
  status: 'paid',
  kitchenStatus: 'new',
  version: 1,
  stockWarnings: [],
  items: [
    {
      productId: 'coffee',
      name: 'Coffee',
      sku: 'CF',
      quantity: 1,
      unitPrice: 350,
      taxBps: 0,
      lineTotal: 350,
    },
  ],
};
const options: CommonRenderOptions = {
  template: defaultPrintSettings().template,
  routing: { coffee: 'bar' },
  locale: 'en',
  branchName: 'Branch',
};
const rendered: RenderedTicket = {
  dataUrl: 'data:image/png;base64,AAAA',
  widthPx: 568,
  heightPx: 300,
  paperWidth: 80,
  contentWidth: 72,
  heightMm: 38,
  lines: [],
  escpos: Uint8Array.of(27, 64),
};
beforeEach(async () => {
  vi.clearAllMocks();
  const db = await openDB('pos-au-print-jobs-v1', 1, {
    upgrade(database) {
      database.createObjectStore('jobs', { keyPath: 'id' }).createIndex('scope', 'scopeKey');
    },
  });
  await db.clear('jobs');
  db.close();
  vi.mocked(renderTicket).mockResolvedValue(rendered);
  vi.mocked(dispatchTicket).mockResolvedValue('submitted');
});
describe('Durable manual print queue', () => {
  it('saves the full snapshot before dispatch and deduplicates originals independently from reprints', async () => {
    const settings = defaultDevicePrintSettings();
    settings.zones.bar.enabled = true;
    const first = await enqueueOrderPrint(scope, order, options, settings);
    expect(first).toHaveLength(2);
    expect(dispatchTicket).not.toHaveBeenCalled();
    const repeat = await enqueueOrderPrint(scope, { ...order, receiptNo: 'SYNCED-AU-1' }, options, settings);
    expect(repeat.map((j) => j.id)).toEqual(first.map((j) => j.id));
    expect(repeat[0].receiptNo).toBe('AU-1');
    const copies = await enqueueOrderPrint(scope, order, options, settings, {
      zones: ['cashier'],
      reprint: true,
    });
    expect(copies).toHaveLength(1);
    expect(copies[0].id).not.toBe(first[0].id);
    expect(copies[0].reprint).toBe(true);
    expect(await listPrintJobs({ ...scope, branchId: 'another' })).toHaveLength(0);
  });
  it('never dispatches a submitted original twice, including overlapping button clicks', async () => {
    const [job] = await enqueueOrderPrint(scope, order, options, defaultDevicePrintSettings());
    const results = await Promise.allSettled([submitPrintJob(job.id), submitPrintJob(job.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(dispatchTicket).toHaveBeenCalledTimes(1);
    const again = await submitPrintJob(job.id);
    expect(again.status).toBe('submitted');
    expect(dispatchTicket).toHaveBeenCalledTimes(1);
  });
  it('retains uncertain jobs and requires explicit manual retry marked as a reprint', async () => {
    const [job] = await enqueueOrderPrint(scope, order, options, defaultDevicePrintSettings());
    vi.mocked(dispatchTicket).mockRejectedValueOnce(new Error('spooler disconnected'));
    await expect(submitPrintJob(job.id)).rejects.toThrow('spooler disconnected');
    expect((await listPrintJobs(scope))[0].status).toBe('review');
    await expect(submitPrintJob(job.id)).rejects.toThrow('Không thể tự gửi lại');
    expect(dispatchTicket).toHaveBeenCalledTimes(1);
    const retried = await retryPrintJob(job.id);
    expect(retried.status).toBe('submitted');
    expect(retried.reprint).toBe(true);
    expect(vi.mocked(renderTicket).mock.calls.at(-1)?.[1].reprint).toBe(true);
  });
  it('records the browser dialog separately from a physical print claim and rejects wrong-branch jobs', async () => {
    vi.mocked(dispatchTicket).mockResolvedValue('dialog_opened');
    const [job] = await enqueueOrderPrint(scope, order, options, defaultDevicePrintSettings());
    expect((await submitPrintJob(job.id)).status).toBe('dialog_opened');
    await expect(
      enqueueOrderPrint({ ...scope, branchId: 'wrong' }, order, options, defaultDevicePrintSettings())
    ).rejects.toThrow('Phiếu không thuộc');
  });
});
