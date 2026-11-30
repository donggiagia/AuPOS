// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { openDB } from 'idb';
import type { Bootstrap, Order, Role } from '@pos/shared';
import { defaultPrintSettings, type BranchPrintSettings } from '@pos/shared/printing';
import { PrintSettings, ReceiptPrintPanel } from './components/PrintSettings';
import { api } from './lib/api';
import { deviceId } from './lib/storage';
import { setLocale } from './i18n/runtime';
import {
  defaultDevicePrintSettings,
  loadDevicePrintSettings,
  saveDevicePrintSettings,
} from './printing/settings';
import { listPrintJobs } from './printing/queue';
import { renderTicket } from './printing/render';
import { dispatchTicket, listSystemPrinters } from './printing/transport';
import type { RenderedTicket, PrintScope } from './printing/types';

vi.mock('./lib/api', () => ({ api: vi.fn() }));
vi.mock('./printing/render', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./printing/render')>();
  return { ...actual, renderTicket: vi.fn() };
});
vi.mock('./printing/transport', () => ({ dispatchTicket: vi.fn(), listSystemPrinters: vi.fn() }));

const branchA = {
  id: '22222222-2222-4222-8222-222222222221',
  code: 'A',
  name: 'Branch A',
  address: 'Address A',
};
const branchB = {
  id: '22222222-2222-4222-8222-222222222222',
  code: 'B',
  name: 'Branch B',
  address: 'Address B',
};
const tenantId = '11111111-1111-4111-8111-111111111111';
const rendered: RenderedTicket = {
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  widthPx: 576,
  heightPx: 400,
  paperWidth: 80,
  contentWidth: 72,
  heightMm: 50,
  lines: ['Receipt'],
  escpos: new Uint8Array([27, 64]),
};
function bootstrap(role: Role = 'manager', second = false): Bootstrap {
  const printSettings = defaultPrintSettings();
  printSettings.version = second ? 9 : 7;
  printSettings.template.businessName = second ? 'Business B' : 'Business A';
  return {
    currency: 'AUD',
    printSettings,
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      tenantId,
      name: 'Operator',
      email: 'manager@example.test',
      role,
    },
    branches: [branchA, branchB],
    branch: second ? branchB : branchA,
    products: [
      {
        id: '44444444-4444-4444-8444-000000000001',
        sku: 'COFFEE',
        name: 'Cà phê 原味',
        category: 'Drinks',
        price: 350,
        taxBps: 0,
        emoji: '☕',
        color: '#eeeeee',
        active: true,
        version: 1,
        stock: 20,
        quoteToken: 'signed-prices-must-stay-unchanged',
      },
      {
        id: '44444444-4444-4444-8444-000000000002',
        sku: 'CAKE',
        name: 'Cake',
        category: 'Food',
        price: 550,
        taxBps: 0,
        emoji: '🍰',
        color: '#eeeeee',
        active: true,
        version: 1,
        stock: 20,
        quoteToken: 'signed-prices-must-stay-unchanged',
      },
    ],
    tables: [],
    serverTime: '2026-11-22T03:00:00Z',
    offlineUntil: '2099-01-01T00:00:00Z',
  };
}
function order(): Order {
  const product = bootstrap().products[0];
  return {
    id: crypto.randomUUID(),
    currency: 'AUD',
    branchId: branchA.id,
    receiptNo: 'AU-TEST-1',
    createdAt: '2026-11-22T03:00:00Z',
    receivedAt: '2026-11-22T03:00:00Z',
    serviceType: 'takeaway',
    tableId: null,
    tableName: null,
    customerName: 'Khách / 客人',
    notes: 'Ít đá / 少冰',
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
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantity: 1,
        unitPrice: 350,
        taxBps: 0,
        lineTotal: 350,
      },
    ],
  };
}
async function scope(branchId = branchA.id): Promise<PrintScope> {
  return { tenantId, branchId, deviceId: await deviceId() };
}
function station(name: string) {
  return within(screen.getByRole('heading', { name, level: 3 }).closest('.print-config-card') as HTMLElement);
}
beforeEach(async () => {
  localStorage.clear();
  setLocale('en');
  vi.clearAllMocks();
  vi.mocked(renderTicket).mockResolvedValue(rendered);
  vi.mocked(dispatchTicket).mockResolvedValue('submitted');
  vi.mocked(listSystemPrinters).mockResolvedValue(['Receipt USB', 'Kitchen LAN']);
  const db = await openDB('pos-au-print-jobs-v1', 1, {
    upgrade(db) {
      db.createObjectStore('jobs', { keyPath: 'id' }).createIndex('scope', 'scopeKey');
    },
  });
  await db.clear('jobs');
  db.close();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Real receipt settings and durable print workflow', () => {
  it('saves manager-edited receipt content and product routing with the current optimistic version', async () => {
    const snapshot = bootstrap();
    const refreshed = vi.fn().mockResolvedValue(undefined);
    vi.mocked(api).mockResolvedValue({
      ...snapshot.printSettings!,
      version: 8,
      template: {
        ...snapshot.printSettings!.template,
        businessName: 'AU Café / 澳洲',
        footer: 'Thank you\nHẹn gặp lại',
      },
      routing: { [snapshot.products[0].id]: 'bar', [snapshot.products[1].id]: 'kitchen' },
    });
    render(<PrintSettings bootstrap={snapshot} online onRefresh={refreshed} />);
    fireEvent.change(screen.getByLabelText('Business name on receipt'), {
      target: { value: 'AU Café / 澳洲' },
    });
    fireEvent.change(screen.getByLabelText('Footer text'), { target: { value: 'Thank you\nHẹn gặp lại' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Item routing' }));
    fireEvent.change(screen.getByRole('combobox', { name: /Cà phê 原味/ }), { target: { value: 'bar' } });
    fireEvent.change(screen.getByRole('combobox', { name: /Cake/ }), { target: { value: 'kitchen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save branch settings' }));
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    const [path, request] = vi.mocked(api).mock.calls[0];
    expect(path).toBe(`/branches/${branchA.id}/print-settings`);
    expect(request?.method).toBe('PUT');
    const body = JSON.parse(request?.body as string);
    expect(body.expectedVersion).toBe(7);
    expect(body.template.businessName).toBe('AU Café / 澳洲');
    expect(body.template.footer).toBe('Thank you\nHẹn gặp lại');
    expect(body.routing).toEqual({ [snapshot.products[0].id]: 'bar', [snapshot.products[1].id]: 'kitchen' });
    expect(body).not.toHaveProperty('currency');
    expect(body).not.toHaveProperty('device');
    await waitFor(() => expect(refreshed).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('tab', { name: 'Receipt template' }));
    expect(screen.getByLabelText('Business name on receipt')).toHaveValue('AU Café / 澳洲');
    expect(screen.getByLabelText('Footer text')).toHaveValue('Thank you\nHẹn gặp lại');
  });

  it('allows cashier device setup offline with independent 80/50mm stations but disables central edits', async () => {
    render(<PrintSettings bootstrap={bootstrap('cashier')} online={false} onRefresh={vi.fn()} />);
    expect(screen.getByLabelText('Business name on receipt')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save branch settings' })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Item routing' }));
    expect(screen.getByRole('combobox', { name: /Cà phê 原味/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Station printers' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save device printers' })).toBeEnabled());
    const cashier = station('Cashier counter');
    fireEvent.change(cashier.getByLabelText('Connection method'), { target: { value: 'system' } });
    fireEvent.change(cashier.getByLabelText('Operating-system printer name'), {
      target: { value: 'Receipt USB' },
    });
    expect(cashier.getByLabelText('Paper width')).toHaveValue('80');
    const bar = station('Beverage station');
    fireEvent.click(bar.getByLabelText('Enable this print station'));
    fireEvent.change(bar.getByLabelText('Connection method'), { target: { value: 'network' } });
    fireEvent.change(bar.getByLabelText('Printer IP address'), { target: { value: '192.168.1.25' } });
    fireEvent.change(bar.getByLabelText('Paper width'), { target: { value: '50' } });
    expect(bar.getByLabelText('Content width (mm)')).toHaveValue(44);
    const kitchen = station('Kitchen');
    fireEvent.click(kitchen.getByLabelText('Enable this print station'));
    fireEvent.change(kitchen.getByLabelText('Copies'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save device printers' }));
    await screen.findByText('Branch printer settings saved on this device.');
    const saved = loadDevicePrintSettings(await scope());
    expect(saved.zones.cashier).toMatchObject({
      enabled: true,
      mode: 'system',
      printerName: 'Receipt USB',
      paperWidth: 80,
    });
    expect(saved.zones.bar).toMatchObject({
      enabled: true,
      mode: 'network',
      output: 'escpos',
      host: '192.168.1.25',
      paperWidth: 50,
      contentWidth: 44,
    });
    expect(saved.zones.kitchen).toMatchObject({ enabled: true, copies: 2, paperWidth: 80 });
    expect(loadDevicePrintSettings(await scope(branchB.id))).toEqual(defaultDevicePrintSettings());
    expect(api).not.toHaveBeenCalled();
  });

  it('keeps branch-local printer choices separate when the operator switches branches', async () => {
    const a = defaultDevicePrintSettings();
    a.zones.cashier.paperWidth = 50;
    a.zones.cashier.contentWidth = 44;
    const b = defaultDevicePrintSettings();
    b.zones.cashier.mode = 'system';
    b.zones.cashier.printerName = 'Branch B USB';
    saveDevicePrintSettings(await scope(), a);
    saveDevicePrintSettings(await scope(branchB.id), b);
    const view = render(<PrintSettings bootstrap={bootstrap()} online onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Station printers' }));
    await waitFor(() => expect(station('Cashier counter').getByLabelText('Paper width')).toHaveValue('50'));
    view.rerender(<PrintSettings bootstrap={bootstrap('manager', true)} online onRefresh={vi.fn()} />);
    await waitFor(() =>
      expect(station('Cashier counter').getByLabelText('Operating-system printer name')).toHaveValue(
        'Branch B USB'
      )
    );
    expect(station('Cashier counter').getByLabelText('Paper width')).toHaveValue('80');
    fireEvent.change(station('Cashier counter').getByLabelText('Copies'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save device printers' }));
    expect(loadDevicePrintSettings(await scope()).zones.cashier).toMatchObject({ paperWidth: 50, copies: 1 });
    expect(loadDevicePrintSettings(await scope(branchB.id)).zones.cashier).toMatchObject({
      printerName: 'Branch B USB',
      copies: 2,
    });
  });

  it('ignores a completed old-branch save after the operator switched to another branch', async () => {
    let finish!: (settings: BranchPrintSettings) => void;
    vi.mocked(api).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const refresh = vi.fn().mockResolvedValue(undefined);
    const view = render(<PrintSettings bootstrap={bootstrap()} online onRefresh={refresh} />);
    fireEvent.change(screen.getByLabelText('Business name on receipt'), { target: { value: 'Updated A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save branch settings' }));
    await waitFor(() => expect(api).toHaveBeenCalledOnce());
    view.rerender(<PrintSettings bootstrap={bootstrap('manager', true)} online onRefresh={refresh} />);
    await waitFor(() => expect(screen.getByLabelText('Business name on receipt')).toHaveValue('Business B'));
    await act(async () => {
      finish({
        ...defaultPrintSettings(),
        version: 8,
        template: { ...defaultPrintSettings().template, businessName: 'Updated A' },
      });
    });
    expect(screen.getByLabelText('Business name on receipt')).toHaveValue('Business B');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('retains uncertain print outcomes and retries only after explicit operator confirmation', async () => {
    const sale = order();
    const original = JSON.stringify(sale);
    vi.mocked(dispatchTicket).mockRejectedValueOnce(new Error('Spool acknowledgement lost'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const props = {
      order: sale,
      branchName: branchA.name,
      tenantId,
      settings: defaultPrintSettings(),
      cashierName: 'Operator',
      pending: true,
    };
    const view = render(<ReceiptPrintPanel {...props} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Print selected station' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Print selected station' }));
    await screen.findByText('Check print outcome');
    expect(dispatchTicket).toHaveBeenCalledOnce();
    view.rerender(
      <ReceiptPrintPanel {...props} pending={false} order={{ ...sale, receiptNo: 'AU-SYNCED-1' }} />
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check and retry' })).toBeEnabled());
    expect(dispatchTicket).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Check and retry' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(dispatchTicket).toHaveBeenCalledOnce();
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Check and retry' }));
    await screen.findByText('Submitted to printer');
    expect(dispatchTicket).toHaveBeenCalledTimes(2);
    const jobs = await listPrintJobs(await scope());
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ status: 'submitted', reprint: true });
    expect(jobs[0].order).toEqual(sale);
    expect(JSON.stringify(sale)).toBe(original);
  });

  it('deduplicates the original print and requires choosing Reprint to create another physical job', async () => {
    const sale = order();
    render(
      <ReceiptPrintPanel
        order={sale}
        branchName={branchA.name}
        tenantId={tenantId}
        settings={defaultPrintSettings()}
        cashierName="Operator"
        pending={false}
      />
    );
    const send = screen.getByRole('button', { name: 'Print selected station' });
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    await screen.findByText('Submitted to printer');
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    await waitFor(() => expect(send).toBeEnabled());
    expect(dispatchTicket).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByLabelText('Reprint'));
    fireEvent.click(send);
    await waitFor(() => expect(dispatchTicket).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(send).toBeEnabled());
    const jobs = await listPrintJobs(await scope());
    expect(jobs).toHaveLength(2);
    expect(jobs.filter((job) => job.reprint)).toHaveLength(1);
    expect(jobs.every((job) => job.order.currency === 'AUD' && job.order.total === 350)).toBe(true);
    expect(vi.mocked(renderTicket).mock.calls.some(([, opts]) => opts.reprint === true)).toBe(true);
  });
});
