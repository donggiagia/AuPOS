// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import qz from 'qz-tray';
import { dispatchTicket, listSystemPrinters } from './transport';
import { defaultDevicePrintSettings } from './settings';
import type { RenderedTicket } from './types';
vi.mock('qz-tray', () => ({
  default: {
    websocket: { isActive: vi.fn(), connect: vi.fn() },
    printers: { find: vi.fn() },
    configs: { create: vi.fn() },
    print: vi.fn(),
  },
}));
const ticket: RenderedTicket = {
  dataUrl: 'data:image/png;base64,cG5n',
  widthPx: 344,
  heightPx: 500,
  paperWidth: 50,
  contentWidth: 44,
  heightMm: 62.5,
  lines: [],
  escpos: Uint8Array.of(0, 27, 255, 128),
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(qz.websocket.isActive).mockReturnValue(true);
  vi.mocked(qz.websocket.connect).mockResolvedValue(null);
  vi.mocked(qz.print).mockResolvedValue(null);
  vi.mocked(qz.configs.create).mockReturnValue('qz-config');
});
describe('QZ Tray transport contract', () => {
  it('discovers installed queues over explicit secure loopback ports with normal QZ permissions', async () => {
    vi.mocked(qz.websocket.isActive).mockReturnValue(false);
    vi.mocked(qz.printers.find).mockResolvedValue(['Kitchen USB', 'Cashier WiFi', 'Kitchen USB']);
    expect(await listSystemPrinters()).toEqual(['Cashier WiFi', 'Kitchen USB']);
    expect(qz.websocket.connect).toHaveBeenCalledWith({
      host: 'localhost',
      port: { secure: [8181, 8282, 8383, 8484], insecure: [] },
      usingSecure: true,
      retries: 0,
    });
  });
  it('submits PNG through a system driver with exact paper geometry and copy count', async () => {
    const printer = {
      ...defaultDevicePrintSettings().zones.cashier,
      mode: 'system' as const,
      printerName: 'Thermal USB',
      paperWidth: 50 as const,
      contentWidth: 44,
      copies: 2,
    };
    expect(await dispatchTicket(ticket, printer, 'AU-1')).toBe('submitted');
    expect(qz.configs.create).toHaveBeenCalledWith(
      'Thermal USB',
      expect.objectContaining({
        copies: 2,
        jobName: 'AU-1',
        size: { width: 50 / 25.4, height: 66.5 / 25.4, custom: true },
      })
    );
    expect(qz.print).toHaveBeenCalledWith('qz-config', [
      { type: 'pixel', format: 'image', flavor: 'base64', data: 'cG5n' },
    ]);
  });
  it('submits binary ESC/POS to an explicitly selected private printer and never sends raw Unicode text', async () => {
    const printer = {
      ...defaultDevicePrintSettings().zones.cashier,
      mode: 'network' as const,
      host: '192.168.10.70',
      port: 9100,
    };
    await dispatchTicket(ticket, printer);
    expect(qz.configs.create).toHaveBeenCalledWith(
      { host: '192.168.10.70', port: '9100' },
      expect.objectContaining({ copies: 1 })
    );
    const packet = vi.mocked(qz.print).mock.calls[0][1][0] as { data: string; flavor: string };
    expect(packet.flavor).toBe('base64');
    expect(Array.from(atob(packet.data), (c) => c.charCodeAt(0))).toEqual([0, 27, 255, 128]);
    await expect(dispatchTicket(ticket, { ...printer, host: 'example.com' })).rejects.toThrow();
    expect(qz.print).toHaveBeenCalledTimes(1);
  });
});
