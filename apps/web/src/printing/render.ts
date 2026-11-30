import type { Order, OrderItem } from '@pos/shared';
import { t, type Locale } from '../i18n/runtime';
import { validatePrinterConfig } from './settings';
import type { RenderOptions, RenderedTicket, PrintZone } from './types';

export const PRINT_DPI = 203;
const FONT = 'Arial, "Noto Sans", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';
export interface TicketRow {
  text: string;
  bold?: boolean;
  center?: boolean;
  large?: boolean;
  rule?: boolean;
}
export function routeItems(order: Order, zone: PrintZone, routing: RenderOptions['routing']): OrderItem[] {
  return zone === 'cashier' ? order.items : order.items.filter((item) => routing[item.productId] === zone);
}
export function formatTicketMoney(minor: number, locale: Locale, currency: 'AUD' | 'VND' = 'AUD'): string {
  const fraction = currency === 'AUD' ? 2 : 0;
  return new Intl.NumberFormat(locale === 'en' ? 'en-AU' : locale === 'vi' ? 'vi-VN' : 'zh-CN', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  }).format(minor / (currency === 'AUD' ? 100 : 1));
}
/** Pure content model: customer data remains plain text and never becomes HTML or printer commands. */
export function ticketRows(order: Order, options: RenderOptions): TicketRow[] {
  const { template, locale, zone } = options;
  const tr = (s: string) => t(s, {}, locale);
  const currency = order.currency ?? 'VND'; // Old offline snapshots must never be relabelled AUD.
  const money = (value: number) => formatTicketMoney(value, locale, currency);
  const items = routeItems(order, zone, options.routing);
  if (!items.length) throw new Error('Không có món cho khu vực in đã chọn.');
  const rows: TicketRow[] = [];
  const add = (text: string, style: Omit<TicketRow, 'text'> = {}) => {
    if (text) rows.push({ text, ...style });
  };
  const rule = () => rows.push({ text: '', rule: true });
  add(template.businessName || options.branchName || 'POS AU', { center: true, bold: true, large: true });
  if (options.branchName && options.branchName !== template.businessName)
    add(options.branchName, { center: true });
  if (zone === 'cashier') {
    if (template.showAddress) add(template.address, { center: true });
    if (template.showPhone) add(template.phone, { center: true });
    if (template.showTaxNumber && template.taxNumber)
      add(`${tr('Mã số thuế')}: ${template.taxNumber}`, { center: true });
    add(template.header, { center: true });
  }
  rule();
  add(tr(zone === 'cashier' ? 'PHIẾU THU NGÂN' : zone === 'bar' ? 'PHIẾU PHA CHẾ' : 'PHIẾU NHÀ BẾP'), {
    center: true,
    bold: true,
    large: true,
  });
  if (options.reprint) add(tr('BẢN IN LẠI'), { center: true, bold: true });
  if (options.pending) add(tr('CHỜ ĐỒNG BỘ'), { center: true, bold: true });
  if (order.status === 'voided') add(tr('Đơn đã hủy'), { center: true, bold: true });
  add(`${tr('Số phiếu')}: ${order.receiptNo}`, { bold: true });
  const date = new Date(order.createdAt);
  const displayedDate = Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(locale === 'en' ? 'en-AU' : locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(date)
    : order.createdAt;
  add(`${tr('Ngày bán')}: ${displayedDate}`);
  add(
    order.serviceType === 'dine_in'
      ? `${tr('Tại bàn')}: ${order.tableName ?? order.tableId ?? '—'}`
      : tr('Mang về'),
    { bold: zone !== 'cashier', large: zone !== 'cashier' }
  );
  if (template.showCashier && options.cashierName) add(`${tr('Nhân viên in phiếu')}: ${options.cashierName}`);
  if (template.showCustomer && order.customerName) add(`${tr('Khách hàng')}: ${order.customerName}`);
  rule();
  for (const item of items) {
    add(`${item.quantity} × ${item.name}`, { bold: true, large: zone !== 'cashier' });
    if (zone === 'cashier')
      add(`${money(item.unitPrice)} × ${item.quantity} = ${money(item.unitPrice * item.quantity)}`);
  }
  rule();
  if (zone === 'cashier') {
    add(`${tr('Tạm tính')}: ${money(order.subtotal)}`);
    if (template.showTax) add(`${tr('Thuế')}: ${money(order.tax)}`);
    add(`${tr('Tổng cộng')}: ${money(order.total)}`, { bold: true, large: true });
    add(
      `${tr('Phương thức thanh toán')}: ${tr(order.paymentMethod === 'cash' ? 'Tiền mặt' : order.paymentMethod === 'card' ? 'Thẻ' : 'Chuyển khoản')}`
    );
    if (order.paymentMethod === 'cash') {
      add(`${tr('Tiền khách đưa')}: ${money(order.cashReceived)}`);
      add(`${tr('Tiền thừa')}: ${money(order.change)}`);
    }
  }
  if (template.showNotes && order.notes) {
    add(`${tr('Ghi chú')}:`, { bold: true });
    add(order.notes);
  }
  if (zone === 'cashier') {
    rule();
    add(template.footer, { center: true });
  }
  return rows;
}
/** Width-based wrapping also handles strings with no spaces and combining marks. */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const result: string[] = [];
  const segmenter =
    typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    const chars = segmenter
      ? Array.from(segmenter.segment(paragraph), (part) => part.segment)
      : Array.from(paragraph);
    let line = '';
    for (const char of chars) {
      const candidate = line + char;
      if (line && measure(candidate) > maxWidth) {
        const breakAt = line.lastIndexOf(' ');
        if (breakAt > 0 && breakAt > line.length / 3) {
          result.push(line.slice(0, breakAt).trimEnd());
          line = line.slice(breakAt + 1) + char;
        } else {
          result.push(line);
          line = char;
        }
      } else line = candidate;
    }
    result.push(line.trimEnd());
  }
  return result;
}
export function encodeEscPosRaster(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
  cut = false
): Uint8Array {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    width > 2048 ||
    height < 1 ||
    height > 32000 ||
    rgba.length !== width * height * 4
  )
    throw new Error('Không tạo được hình ảnh phiếu in.');
  const bytesPerRow = Math.ceil(width / 8);
  const chunks: number[] = [0x1b, 0x40, 0x1b, 0x61, 0x00]; // init, left alignment; no text codepage involved.
  // Bounded raster stripes avoid exceeding common thermal printer buffers.
  for (let top = 0; top < height; top += 128) {
    const rows = Math.min(128, height - top);
    chunks.push(0x1d, 0x76, 0x30, 0, bytesPerRow & 255, bytesPerRow >> 8, rows & 255, rows >> 8);
    for (let y = top; y < top + rows; y++) {
      for (let byte = 0; byte < bytesPerRow; byte++) {
        let value = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = byte * 8 + bit;
          if (x >= width) continue;
          const p = (y * width + x) * 4;
          const alpha = rgba[p + 3] / 255;
          const luminance =
            (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) * alpha + 255 * (1 - alpha);
          if (luminance < 170) value |= 0x80 >> bit;
        }
        chunks.push(value);
      }
    }
  }
  chunks.push(0x1b, 0x64, 4); // feed four lines
  if (cut) chunks.push(0x1d, 0x56, 0x01); // partial cut, opt in only
  return Uint8Array.from(chunks);
}
async function loadLogo(source: string): Promise<HTMLImageElement> {
  if (source.length > 205000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(source))
    throw new Error('Logo không hợp lệ. Chọn ảnh PNG hoặc JPEG nhỏ hơn 150 KB.');
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timeout = setTimeout(() => reject(new Error('Không tạo được hình ảnh phiếu in.')), 5000);
    img.onload = () => {
      clearTimeout(timeout);
      if (img.naturalWidth > 4096 || img.naturalHeight > 4096)
        reject(new Error('Logo không hợp lệ. Chọn ảnh PNG hoặc JPEG nhỏ hơn 150 KB.'));
      else resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timeout);
      reject(new Error('Logo không hợp lệ. Chọn ảnh PNG hoặc JPEG nhỏ hơn 150 KB.'));
    };
    img.src = source;
  });
}
export async function renderTicket(order: Order, options: RenderOptions): Promise<RenderedTicket> {
  const config = validatePrinterConfig(options.printer);
  if (document.fonts?.ready) await document.fonts.ready;
  const rows = ticketRows(order, options);
  const widthPx = Math.floor((config.contentWidth * PRINT_DPI) / 25.4 / 8) * 8;
  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) throw new Error('Không tạo được hình ảnh phiếu in.');
  const pointSize = Math.min(18, Math.max(10, Number(options.template.fontSize) || 12));
  const baseSize = (pointSize * PRINT_DPI) / 72;
  const padding = 6;
  const planned: {
    text: string;
    x: number;
    y: number;
    size: number;
    bold: boolean;
    rule: boolean;
    center: boolean;
  }[] = [];
  let y = 10;
  const logo =
    options.zone === 'cashier' && options.template.showLogo && options.template.logoDataUrl
      ? await loadLogo(options.template.logoDataUrl)
      : null;
  let logoWidth = 0,
    logoHeight = 0;
  if (logo) {
    const factor = Math.min((widthPx * 0.6) / logo.naturalWidth, 150 / logo.naturalHeight, 1);
    logoWidth = logo.naturalWidth * factor;
    logoHeight = logo.naturalHeight * factor;
    y += logoHeight + 10;
  }
  for (const row of rows) {
    if (row.rule) {
      y += 8;
      planned.push({ text: '', x: 0, y, size: 0, bold: false, rule: true, center: false });
      y += 12;
      continue;
    }
    const size = baseSize * (row.large ? 1.18 : 1);
    measureCtx.font = `${row.bold ? 700 : 400} ${size}px ${FONT}`;
    for (const text of wrapText(
      row.text,
      widthPx - padding * 2,
      (value) => measureCtx.measureText(value).width
    )) {
      planned.push({
        text,
        x: row.center ? widthPx / 2 : padding,
        y,
        size,
        bold: !!row.bold,
        rule: false,
        center: !!row.center,
      });
      y += Math.ceil(size * 1.3);
    }
  }
  const heightPx = Math.ceil(y + 20);
  if (heightPx > 32000) throw new Error('Phiếu quá dài. Hãy giảm cỡ chữ hoặc chia đơn.');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không tạo được hình ảnh phiếu in.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, widthPx, heightPx);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  if (logo) ctx.drawImage(logo, (widthPx - logoWidth) / 2, 10, logoWidth, logoHeight);
  ctx.textBaseline = 'top';
  for (const row of planned) {
    if (row.rule) {
      ctx.beginPath();
      ctx.moveTo(padding, row.y);
      ctx.lineTo(widthPx - padding, row.y);
      ctx.lineWidth = 1;
      ctx.stroke();
      continue;
    }
    ctx.font = `${row.bold ? 700 : 400} ${row.size}px ${FONT}`;
    ctx.textAlign = row.center ? 'center' : 'left';
    ctx.fillText(row.text, row.x, row.y);
  }
  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthPx,
    heightPx,
    paperWidth: config.paperWidth,
    contentWidth: config.contentWidth,
    heightMm: (heightPx / PRINT_DPI) * 25.4,
    lines: planned.filter((row) => !row.rule).map((row) => row.text),
    escpos: encodeEscPosRaster(widthPx, heightPx, ctx.getImageData(0, 0, widthPx, heightPx).data, config.cut),
  };
}
