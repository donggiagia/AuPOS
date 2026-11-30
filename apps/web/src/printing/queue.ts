import { openDB, type DBSchema } from 'idb';
import type { Order } from '@pos/shared';
import {
  PRINT_ZONES,
  type CommonRenderOptions,
  type DevicePrintSettings,
  type PrintJob,
  type PrintScope,
  type PrintZone,
} from './types';
import { printScopeKey, validateDevicePrintSettings } from './settings';
import { renderTicket, routeItems } from './render';
import { dispatchTicket } from './transport';

interface PrintDatabase extends DBSchema {
  jobs: { key: string; value: PrintJob; indexes: { scope: string } };
}
const database = () =>
  openDB<PrintDatabase>('pos-au-print-jobs-v1', 1, {
    upgrade(db) {
      const store = db.createObjectStore('jobs', { keyPath: 'id' });
      store.createIndex('scope', 'scopeKey');
    },
  });
const changed = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('pos-au-print-jobs-changed'));
};
const active = new Set<string>();
export function canRetryPrintJob(job: PrintJob): boolean {
  return (
    job.status === 'queued' ||
    job.status === 'review' ||
    (job.status === 'submitting' && Date.now() - Date.parse(job.updatedAt) >= 5 * 60000)
  );
}
export async function enqueueOrderPrint(
  scope: PrintScope,
  order: Order,
  options: CommonRenderOptions,
  settings: DevicePrintSettings,
  request: { zones?: PrintZone[]; reprint?: boolean } = {}
): Promise<PrintJob[]> {
  if (scope.branchId !== order.branchId) throw new Error('Phiếu không thuộc chi nhánh đã chọn.');
  const config = validateDevicePrintSettings(settings),
    scopeKey = printScopeKey(scope);
  const chosen = request.zones ?? PRINT_ZONES;
  const jobs: PrintJob[] = [];
  const db = await database(),
    transaction = db.transaction('jobs', 'readwrite');
  try {
    for (const zone of PRINT_ZONES) {
      if (
        !chosen.includes(zone) ||
        !config.zones[zone].enabled ||
        !routeItems(order, zone, options.routing).length
      )
        continue;
      const id = request.reprint
        ? `${scopeKey}:${order.id}:${zone}:copy:${crypto.randomUUID()}`
        : `${scopeKey}:${order.id}:${zone}:original`;
      const prior = await transaction.store.get(id);
      if (prior) {
        jobs.push(prior);
        continue;
      }
      const now = new Date().toISOString();
      const job: PrintJob = {
        id,
        scopeKey,
        orderId: order.id,
        receiptNo: order.receiptNo,
        zone,
        createdAt: now,
        updatedAt: now,
        status: 'queued',
        reprint: !!request.reprint,
        config: config.zones[zone],
        order,
        options,
      };
      // IndexedDB snapshots the order/template before any transport is invoked.
      await transaction.store.add(job);
      jobs.push(job);
    }
    await transaction.done;
  } finally {
    db.close();
  }
  changed();
  return jobs;
}
export async function listPrintJobs(scope: PrintScope): Promise<PrintJob[]> {
  const db = await database();
  try {
    return (await db.getAllFromIndex('jobs', 'scope', printScopeKey(scope))).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } finally {
    db.close();
  }
}
async function update(job: PrintJob) {
  const db = await database();
  try {
    await db.put('jobs', job);
  } finally {
    db.close();
  }
  changed();
  return job;
}
async function submit(id: string, manualRetry: boolean): Promise<PrintJob> {
  if (active.has(id)) throw new Error('Lệnh in đang được gửi. Kiểm tra máy in trước khi xử lý lại.');
  active.add(id);
  let claimed: PrintJob | undefined;
  try {
    const db = await database(),
      transaction = db.transaction('jobs', 'readwrite');
    try {
      const job = await transaction.store.get(id);
      if (!job) throw new Error('Không tìm thấy lệnh in.');
      if (job.status === 'submitted' || job.status === 'dialog_opened') return job;
      if (job.status === 'submitting') {
        // Crash recovery is explicit and delayed; accepting a spooler job is not proof of paper output.
        if (!manualRetry || Date.now() - Date.parse(job.updatedAt) < 5 * 60000)
          throw new Error('Lệnh in đang được gửi. Kiểm tra máy in trước khi xử lý lại.');
      }
      if (job.status === 'review' && !manualRetry)
        throw new Error('Không thể tự gửi lại lệnh in chưa rõ kết quả.');
      claimed = {
        ...job,
        status: 'submitting',
        updatedAt: new Date().toISOString(),
        error: undefined,
        reprint: job.reprint || job.status !== 'queued',
      };
      await transaction.store.put(claimed);
      await transaction.done;
    } finally {
      db.close();
    }
    changed();
    const ticket = await renderTicket(claimed.order, {
      ...claimed.options,
      zone: claimed.zone,
      printer: claimed.config,
      reprint: claimed.reprint,
    });
    const status = await dispatchTicket(
      ticket,
      claimed.config,
      `POS AU ${claimed.receiptNo} ${claimed.zone}`
    );
    return await update({ ...claimed, status, updatedAt: new Date().toISOString() });
  } catch (error) {
    if (claimed) {
      const message =
        error instanceof Error
          ? error.message
          : 'Chưa xác nhận được lệnh in. Kiểm tra máy in trước khi thử lại để tránh in trùng.';
      await update({ ...claimed, status: 'review', updatedAt: new Date().toISOString(), error: message });
    }
    throw error;
  } finally {
    active.delete(id);
  }
}
export function submitPrintJob(id: string): Promise<PrintJob> {
  return withPrintLock(id, false);
}
/** Call only after the operator has checked actual printer output; a retry may otherwise duplicate paper. */
export function retryPrintJob(id: string): Promise<PrintJob> {
  return withPrintLock(id, true);
}
async function withPrintLock(id: string, retry: boolean): Promise<PrintJob> {
  // A tab that is still waiting for a QZ approval must not be overtaken by crash recovery in another tab.
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return await navigator.locks.request(`pos-au-print:${id}`, { ifAvailable: true }, (lock) => {
      if (!lock) throw new Error('Lệnh in đang được gửi. Kiểm tra máy in trước khi xử lý lại.');
      return submit(id, retry);
    });
  }
  return submit(id, retry);
}
