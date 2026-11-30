import type { Order } from '@pos/shared';
import type { PrintZone, ReceiptTemplate, BranchPrintSettings } from '@pos/shared/printing';
import type { Locale } from '../i18n/runtime';

export type { PrintZone } from '@pos/shared/printing';
export const PRINT_ZONES: readonly PrintZone[] = ['cashier', 'bar', 'kitchen'];
export interface PrintScope {
  tenantId: string;
  branchId: string;
  deviceId: string;
}
export interface PrinterConfig {
  enabled: boolean;
  mode: 'browser' | 'system' | 'network';
  printerName: string;
  host: string;
  port: number;
  output: 'pixel' | 'escpos';
  paperWidth: 80 | 50;
  contentWidth: number;
  copies: number;
  cut: boolean;
}
export interface DevicePrintSettings {
  version: 1;
  zones: Record<PrintZone, PrinterConfig>;
}
export interface RenderOptions {
  zone: PrintZone;
  template: ReceiptTemplate;
  routing: BranchPrintSettings['routing'];
  locale: Locale;
  branchName: string;
  cashierName?: string;
  pending?: boolean;
  reprint?: boolean;
  printer: PrinterConfig;
}
export type CommonRenderOptions = Omit<RenderOptions, 'zone' | 'printer' | 'reprint'>;
export interface RenderedTicket {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  paperWidth: 80 | 50;
  contentWidth: number;
  heightMm: number;
  lines: string[];
  /** Already encoded binary raster, independent of printer Unicode code pages. */
  escpos: Uint8Array;
}
export type PrintJobStatus = 'queued' | 'submitting' | 'submitted' | 'dialog_opened' | 'review';
export interface PrintJob {
  id: string;
  scopeKey: string;
  orderId: string;
  receiptNo: string;
  zone: PrintZone;
  createdAt: string;
  updatedAt: string;
  status: PrintJobStatus;
  error?: string;
  reprint: boolean;
  config: PrinterConfig;
  order: Order;
  options: CommonRenderOptions;
}
