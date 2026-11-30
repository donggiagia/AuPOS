import { PRINT_ZONES, type DevicePrintSettings, type PrintScope, type PrinterConfig } from './types';

export function printScopeKey(scope: PrintScope): string {
  const values = [scope.tenantId, scope.branchId, scope.deviceId];
  if (values.some((value) => !value || value.length > 200)) throw new Error('Phạm vi máy in không hợp lệ.');
  return values.map(encodeURIComponent).join(':');
}
export function defaultDevicePrintSettings(): DevicePrintSettings {
  const printer = (enabled: boolean): PrinterConfig => ({
    enabled,
    mode: 'browser',
    printerName: '',
    host: '',
    port: 9100,
    output: 'pixel',
    paperWidth: 80,
    contentWidth: 72,
    copies: 1,
    cut: false,
  });
  return { version: 1, zones: { cashier: printer(true), bar: printer(false), kitchen: printer(false) } };
}
/** Direct TCP transport is deliberately limited to private IPv4 printers. */
export function isPrivatePrinterHost(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255))
    return false;
  const [a, b] = parts.map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
export function validatePrinterConfig(input: PrinterConfig): PrinterConfig {
  if (
    !input ||
    typeof input !== 'object' ||
    typeof input.enabled !== 'boolean' ||
    !['browser', 'system', 'network'].includes(input.mode) ||
    !['pixel', 'escpos'].includes(input.output) ||
    ![80, 50].includes(input.paperWidth) ||
    !Number.isFinite(input.contentWidth) ||
    input.contentWidth < 30 ||
    input.contentWidth > input.paperWidth - 2 ||
    !Number.isInteger(input.copies) ||
    input.copies < 1 ||
    input.copies > 3 ||
    typeof input.cut !== 'boolean' ||
    !Number.isInteger(input.port) ||
    input.port < 1 ||
    input.port > 65535 ||
    typeof input.printerName !== 'string' ||
    input.printerName.length > 200 ||
    /[\u0000-\u001f]/.test(input.printerName) ||
    typeof input.host !== 'string' ||
    input.host.length > 60
  )
    throw new Error('Cấu hình máy in không hợp lệ.');
  if (input.enabled && input.mode === 'system' && !input.printerName.trim())
    throw new Error('Vui lòng chọn máy in đã cài trên máy tính.');
  if (input.enabled && input.mode === 'network' && !isPrivatePrinterHost(input.host.trim()))
    throw new Error('Máy in mạng cần địa chỉ IPv4 nội bộ hợp lệ.');
  return {
    ...input,
    printerName: input.printerName.trim(),
    host: input.host.trim(),
    output: input.mode === 'network' ? 'escpos' : input.output,
  };
}
export function validateDevicePrintSettings(settings: DevicePrintSettings): DevicePrintSettings {
  if (!settings || settings.version !== 1 || !settings.zones)
    throw new Error('Cấu hình máy in không hợp lệ.');
  return {
    version: 1,
    zones: Object.fromEntries(
      PRINT_ZONES.map((zone) => [zone, validatePrinterConfig(settings.zones[zone])])
    ) as DevicePrintSettings['zones'],
  };
}
const key = (scope: PrintScope) => `pos-au.printers.v1:${printScopeKey(scope)}`;
export function loadDevicePrintSettings(scope: PrintScope): DevicePrintSettings {
  try {
    const saved = localStorage.getItem(key(scope));
    return saved ? validateDevicePrintSettings(JSON.parse(saved)) : defaultDevicePrintSettings();
  } catch {
    return defaultDevicePrintSettings();
  }
}
export function saveDevicePrintSettings(scope: PrintScope, settings: DevicePrintSettings): void {
  const validated = validateDevicePrintSettings(settings);
  // A failure must be visible: silently claiming that a printer route was saved risks a missed kitchen ticket.
  try {
    localStorage.setItem(key(scope), JSON.stringify(validated));
  } catch {
    throw new Error('Không lưu được máy in trên thiết bị. Vui lòng kiểm tra quyền lưu trữ.');
  }
  window.dispatchEvent(new CustomEvent('pos-au-printers-changed', { detail: printScopeKey(scope) }));
}
