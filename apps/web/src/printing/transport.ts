import { validatePrinterConfig } from './settings';
import type { PrinterConfig, RenderedTicket } from './types';
import type qzType from 'qz-tray';

type QzClient = typeof qzType;
let connection: Promise<QzClient> | undefined;
async function qzClient(): Promise<QzClient> {
  const { default: qz } = await import('qz-tray');
  if (qz.websocket.isActive()) return qz;
  if (!connection) {
    // Use only TLS to QZ Tray on this computer. Its normal approval dialogs are preserved.
    connection = qz.websocket
      .connect({
        host: 'localhost',
        port: { secure: [8181, 8282, 8383, 8484], insecure: [] },
        usingSecure: true,
        retries: 0,
      })
      .then(() => qz)
      .catch(() => {
        throw new Error('Không kết nối được QZ Tray. Mở QZ Tray và cho phép kết nối POS.');
      })
      .finally(() => {
        connection = undefined;
      });
  }
  return connection;
}
export async function listSystemPrinters(): Promise<string[]> {
  const qz = await qzClient();
  const printers = await qz.printers.find();
  return [...new Set(typeof printers === 'string' ? [printers] : printers)].sort((a, b) =>
    a.localeCompare(b)
  );
}
export function binaryBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
}
async function openBrowserPrint(ticket: RenderedTicket, copies: number): Promise<void> {
  const frame = document.createElement('iframe');
  frame.title = 'POS AU receipt';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0;';
  document.body.append(frame);
  const win = frame.contentWindow,
    doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    throw new Error('Không thể mở hộp thoại in. Kiểm tra quyền cửa sổ in của trình duyệt.');
  }
  // Only constant markup and DOM property assignments; business text is already rasterized.
  doc.open();
  doc.write('<!doctype html><html><head><title>POS AU</title></head><body></body></html>');
  doc.close();
  const style = doc.createElement('style');
  const side = (ticket.paperWidth - ticket.contentWidth) / 2;
  style.textContent = `@page{size:${ticket.paperWidth}mm ${Math.ceil(ticket.heightMm + 4)}mm;margin:0}html,body{margin:0;padding:0;width:${ticket.paperWidth}mm;background:white}img{display:block;width:${ticket.contentWidth}mm;height:auto;margin:2mm ${side}mm;break-after:page}img:last-child{break-after:auto}`;
  doc.head.append(style);
  const loaded: Promise<void>[] = [];
  for (let i = 0; i < copies; i++) {
    const img = doc.createElement('img');
    img.alt = 'POS AU';
    loaded.push(
      new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Không tạo được hình ảnh phiếu in.'));
      })
    );
    img.src = ticket.dataUrl;
    doc.body.append(img);
  }
  try {
    await Promise.all(loaded);
    const cleanup = () => {
      frame.remove();
    };
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    // print() cannot tell whether the operator printed or cancelled. Keep status 'dialog_opened'.
    setTimeout(cleanup, 180000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
/** Resolves when the spooler/dialog accepts a submission, never as proof of paper output. */
export async function dispatchTicket(
  ticket: RenderedTicket,
  input: PrinterConfig,
  jobName = 'POS AU'
): Promise<'submitted' | 'dialog_opened'> {
  const printer = validatePrinterConfig(input);
  if (printer.mode === 'browser') {
    await openBrowserPrint(ticket, printer.copies);
    return 'dialog_opened';
  }
  const qz = await qzClient();
  if (printer.mode === 'network' || printer.output === 'escpos') {
    const target =
      printer.mode === 'network' ? { host: printer.host, port: String(printer.port) } : printer.printerName;
    const config = qz.configs.create(target, { copies: printer.copies, jobName });
    await qz.print(config, [
      { type: 'raw', format: 'command', flavor: 'base64', data: binaryBase64(ticket.escpos) },
    ]);
  } else {
    const side = (printer.paperWidth - ticket.contentWidth) / 2;
    const config = qz.configs.create(printer.printerName, {
      units: 'in',
      size: { width: printer.paperWidth / 25.4, height: (ticket.heightMm + 4) / 25.4, custom: true },
      margins: { left: side / 25.4, right: side / 25.4, top: 2 / 25.4, bottom: 2 / 25.4 },
      density: 203,
      colorType: 'blackwhite',
      interpolation: 'nearest-neighbor',
      scaleContent: true,
      copies: printer.copies,
      jobName,
    });
    await qz.print(config, [
      {
        type: 'pixel',
        format: 'image',
        flavor: 'base64',
        data: ticket.dataUrl.slice(ticket.dataUrl.indexOf(',') + 1),
      },
    ]);
  }
  return 'submitted';
}
