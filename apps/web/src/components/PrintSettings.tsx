import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { Bootstrap, Currency, Order } from '@pos/shared';
import {
  defaultPrintSettings,
  type BranchPrintSettings,
  type PrintZone,
  type ReceiptTemplate,
} from '@pos/shared/printing';
import { useI18n } from '../i18n/react';
import { api } from '../lib/api';
import { deviceId } from '../lib/storage';
import {
  defaultDevicePrintSettings,
  loadDevicePrintSettings,
  saveDevicePrintSettings,
  listSystemPrinters,
  renderTicket,
  enqueueOrderPrint,
  submitPrintJob,
  retryPrintJob,
  listPrintJobs,
  canRetryPrintJob,
  type DevicePrintSettings,
  type PrinterConfig,
  type PrintScope,
  type RenderOptions,
  type PrintJob,
} from '../printing';
import { Icon } from './Icons';

export const zoneLabels: Record<PrintZone, string> = {
  cashier: 'Quầy thu ngân',
  bar: 'Quầy pha chế',
  kitchen: 'Nhà bếp',
};
const zones: PrintZone[] = ['cashier', 'bar', 'kitchen'];
const statusLabels: Record<PrintJob['status'], string> = {
  queued: 'Chờ gửi máy in',
  submitting: 'Đang gửi máy in',
  submitted: 'Đã gửi máy in',
  dialog_opened: 'Đã mở hộp thoại in',
  review: 'Cần kiểm tra bản in',
};
function usePrintScope(tenantId: string, branchId: string) {
  const [scope, setScope] = useState<PrintScope | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setScope(null);
    setError('');
    void deviceId()
      .then((id) => {
        if (active) setScope({ tenantId, branchId, deviceId: id });
      })
      .catch(() => {
        if (active) setError('Không mở được bộ nhớ in trên thiết bị.');
      });
    return () => {
      active = false;
    };
  }, [tenantId, branchId]);
  return { scope, error };
}
function PrintPreview({ order, options }: { order: Order; options: RenderOptions }) {
  const { t } = useI18n();
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setImage('');
    setError('');
    void renderTicket(order, options)
      .then((result) => {
        if (active) setImage(result.dataUrl);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Không tạo được bản xem trước.');
      });
    return () => {
      active = false;
    };
  }, [order, options]);
  return (
    <div className="thermal-preview-wrap" aria-live="polite">
      {image ? (
        <img
          className="thermal-preview"
          src={image}
          alt={t('Xem trước phiếu in')}
          style={{ width: `${options.printer.contentWidth}mm` }}
        />
      ) : (
        <div className="thermal-preview-empty">{error ? t(error) : t('Đang tạo bản xem trước…')}</div>
      )}
    </div>
  );
}
function PrintJobList({
  jobs,
  busy,
  onRetry,
}: {
  jobs: PrintJob[];
  busy: boolean;
  onRetry: (job: PrintJob) => void;
}) {
  const { t, dateTime } = useI18n();
  if (!jobs.length) return <p className="muted">{t('Chưa có lệnh in trên thiết bị này.')}</p>;
  return (
    <div className="print-job-list">
      {jobs.slice(0, 25).map((job) => (
        <div className="print-job" key={job.id}>
          <div>
            <strong>{job.receiptNo}</strong>
            <small>
              {t(zoneLabels[job.zone])} · {dateTime(job.createdAt)}
              {job.reprint ? ` · ${t('Bản in lại')}` : ''}
            </small>
            {job.error && <small className="danger-text">{t(job.error)}</small>}
          </div>
          <span
            className={`status-tag ${job.status === 'review' ? 'warning' : job.status === 'submitted' ? 'success' : 'neutral'}`}
          >
            {t(statusLabels[job.status])}
          </span>
          {canRetryPrintJob(job) && (
            <button className="button secondary compact" disabled={busy} onClick={() => onRetry(job)}>
              {t('Kiểm tra và thử lại')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function ReceiptPrintPanel({
  order,
  branchName,
  tenantId,
  settings,
  cashierName,
  pending,
}: {
  order: Order;
  branchName: string;
  tenantId: string;
  settings: BranchPrintSettings;
  cashierName: string;
  pending: boolean;
}) {
  const { t, locale } = useI18n();
  const { scope, error: storageError } = usePrintScope(tenantId, order.branchId);
  const [device, setDevice] = useState<DevicePrintSettings>(defaultDevicePrintSettings);
  const [zone, setZone] = useState<PrintZone>('cashier');
  const [reprint, setReprint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  useEffect(() => {
    if (!scope) return;
    try {
      setDevice(loadDevicePrintSettings(scope));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đọc được cấu hình máy in.');
    }
    let active = true;
    void listPrintJobs(scope)
      .then((rows) => {
        if (active) setJobs(rows.filter((job) => job.orderId === order.id));
      })
      .catch(() => {
        if (active) setError('Không mở được bộ nhớ in trên thiết bị.');
      });
    return () => {
      active = false;
    };
  }, [scope, order.id]);
  const refreshJobs = useCallback(async () => {
    if (scope) setJobs((await listPrintJobs(scope)).filter((job) => job.orderId === order.id));
  }, [scope, order.id]);
  const common = useMemo(
    () => ({
      template: settings.template,
      routing: settings.routing,
      locale,
      branchName,
      cashierName,
      pending,
    }),
    [settings.template, settings.routing, locale, branchName, cashierName, pending]
  );
  const previewOptions = useMemo(
    () => ({ ...common, zone, reprint, printer: { ...device.zones[zone], enabled: false } }),
    [common, zone, reprint, device]
  );
  const send = async (requested: PrintZone[]) => {
    if (!scope || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const rows = await enqueueOrderPrint(scope, order, common, device, { zones: requested, reprint });
      if (!rows.length) setMessage('Không có món được phân vào khu vực đã chọn.');
      else {
        for (const job of rows) if (job.status === 'queued') await submitPrintJob(job.id);
        setMessage('Đã xử lý lệnh in. Kiểm tra trạng thái bên dưới và giấy tại máy in.');
      }
      setReprint(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không gửi được lệnh in.');
    } finally {
      await refreshJobs().catch(() => undefined);
      setBusy(false);
    }
  };
  const retry = async (job: PrintJob) => {
    if (
      !window.confirm(
        t(
          'Hãy kiểm tra giấy tại máy in. Thử lại có thể tạo bản in trùng nếu lệnh trước đã đến máy. Tiếp tục?'
        )
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await retryPrintJob(job.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không gửi được lệnh in.');
    } finally {
      await refreshJobs().catch(() => undefined);
      setBusy(false);
    }
  };
  return (
    <section className="receipt-print-panel">
      <div className="print-control-grid">
        <label>
          {t('Khu vực in')}
          <select value={zone} onChange={(e) => setZone(e.target.value as PrintZone)}>
            {zones.map((value) => (
              <option key={value} value={value}>
                {t(zoneLabels[value])}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Khổ giấy')}
          <select
            value={device.zones[zone].paperWidth}
            onChange={(e) => {
              const paperWidth = Number(e.target.value) as 80 | 50;
              setDevice((old) => ({
                ...old,
                zones: {
                  ...old.zones,
                  [zone]: { ...old.zones[zone], paperWidth, contentWidth: paperWidth === 80 ? 72 : 44 },
                },
              }));
            }}
          >
            <option value="80">80 mm</option>
            <option value="50">50 mm</option>
          </select>
        </label>
      </div>
      <PrintPreview order={order} options={previewOptions} />
      {!device.zones[zone].enabled && (
        <p className="notice warning">{t('Khu vực này chưa bật máy in. Mở Cài đặt để cấu hình.')}</p>
      )}
      {order.status === 'voided' && (
        <p className="notice warning">{t('Đơn đã hủy chỉ được in phiếu thu ngân để đối soát.')}</p>
      )}
      <label className="checkbox-label">
        <input type="checkbox" checked={reprint} onChange={(e) => setReprint(e.target.checked)} />
        {t('Bản in lại')}
      </label>
      <div className="print-actions">
        <button
          className="button primary"
          disabled={
            busy || !scope || !device.zones[zone].enabled || (order.status === 'voided' && zone !== 'cashier')
          }
          onClick={() => void send([zone])}
        >
          <Icon name="print" size={18} />
          {busy ? t('Đang gửi máy in…') : t('In khu vực đã chọn')}
        </button>
        <button
          className="button secondary"
          disabled={
            busy ||
            !scope ||
            order.status === 'voided' ||
            (!device.zones.bar.enabled && !device.zones.kitchen.enabled)
          }
          onClick={() => void send(['bar', 'kitchen'])}
        >
          {t('In phiếu pha chế và bếp')}
        </button>
      </div>
      {(error || storageError) && (
        <p className="form-error" role="alert">
          {t(error || storageError)}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {t(message)}
        </p>
      )}
      <p className="print-help">
        {t(
          'Trạng thái đã gửi chỉ xác nhận chuyển lệnh, không xác nhận giấy đã in. Không tự in lại khi đồng bộ đơn.'
        )}
      </p>
      <PrintJobList jobs={jobs} busy={busy} onRetry={(job) => void retry(job)} />
    </section>
  );
}

function makeSampleOrder(bootstrap: Bootstrap): Order {
  const currency: Currency = bootstrap.currency ?? 'VND';
  const source = bootstrap.products.slice(0, 3);
  const items = source.length
    ? source.map((p) => ({
        productId: p.id,
        name: p.name,
        sku: p.sku,
        quantity: 1,
        unitPrice: p.price,
        taxBps: p.taxBps,
        lineTotal: p.price + Math.round((p.price * p.taxBps) / 10000),
      }))
    : [
        {
          productId: 'sample-item',
          name: 'Sample item · Món mẫu · 示例商品',
          sku: 'TEST',
          quantity: 1,
          unitPrice: currency === 'AUD' ? 450 : 35000,
          taxBps: 0,
          lineTotal: currency === 'AUD' ? 450 : 35000,
        },
      ];
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  return {
    id: 'settings-preview',
    receiptNo: 'TEST-0001',
    branchId: bootstrap.branch.id,
    currency,
    createdAt: new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    serviceType: 'dine_in',
    tableId: null,
    tableName: 'TEST 01',
    customerName: 'Sample · Khách mẫu · 示例',
    notes: 'TEST · Không tính doanh thu · Not a sale · 非销售',
    paymentMethod: 'cash',
    cashReceived: total,
    change: 0,
    subtotal,
    tax: total - subtotal,
    total,
    status: 'paid',
    kitchenStatus: 'new',
    version: 1,
    items,
    stockWarnings: [],
  };
}

export function PrintSettings({
  bootstrap,
  online,
  onRefresh,
}: {
  bootstrap: Bootstrap;
  online: boolean;
  onRefresh: () => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const { scope, error: storageError } = usePrintScope(bootstrap.user.tenantId, bootstrap.branch.id);
  const manager = bootstrap.user.role !== 'cashier';
  const scopeKey = `${bootstrap.user.tenantId}:${bootstrap.branch.id}`;
  const liveScope = useRef(scopeKey);
  liveScope.current = scopeKey;
  useEffect(() => {
    liveScope.current = scopeKey;
    return () => {
      if (liveScope.current === scopeKey) liveScope.current = '';
    };
  }, [scopeKey]);
  const [settings, setSettings] = useState<BranchPrintSettings>(
    () => bootstrap.printSettings ?? defaultPrintSettings()
  );
  const [device, setDevice] = useState<DevicePrintSettings>(defaultDevicePrintSettings);
  const [tab, setTab] = useState<'template' | 'printers' | 'routing' | 'jobs'>('template');
  const [previewZone, setPreviewZone] = useState<PrintZone>('cashier');
  const [printers, setPrinters] = useState<string[]>([]);
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sample = useMemo(
    () => makeSampleOrder(bootstrap),
    [bootstrap.branch.id, bootstrap.products, bootstrap.currency]
  );
  useEffect(() => {
    setSettings(bootstrap.printSettings ?? defaultPrintSettings());
    setDirty(false);
    setBusy(false);
    setJobs([]);
    setDevice(defaultDevicePrintSettings());
    setError('');
    setMessage('');
  }, [scopeKey]);
  // Apply server refreshes without overwriting edits or rolling a just-saved form back to an older snapshot.
  useEffect(() => {
    if (!dirtyRef.current) setSettings(bootstrap.printSettings ?? defaultPrintSettings());
  }, [bootstrap.printSettings]);
  useEffect(() => {
    if (!scope) return;
    try {
      setDevice(loadDevicePrintSettings(scope));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đọc được cấu hình máy in.');
    }
    let active = true;
    void listPrintJobs(scope)
      .then((rows) => {
        if (active) setJobs(rows);
      })
      .catch(() => {
        if (active) setError('Không mở được bộ nhớ in trên thiết bị.');
      });
    return () => {
      active = false;
    };
  }, [scope]);
  const editTemplate = <K extends keyof ReceiptTemplate>(key: K, value: ReceiptTemplate[K]) => {
    setSettings((old) => ({ ...old, template: { ...old.template, [key]: value } }));
    setDirty(true);
  };
  const editPrinter = <K extends keyof PrinterConfig>(zone: PrintZone, key: K, value: PrinterConfig[K]) => {
    setDevice((old) => ({ ...old, zones: { ...old.zones, [zone]: { ...old.zones[zone], [key]: value } } }));
  };
  const saveCentral = async () => {
    if (!manager || !online || busy) return;
    const requestScope = scopeKey;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api<BranchPrintSettings>(`/branches/${bootstrap.branch.id}/print-settings`, {
        method: 'PUT',
        body: JSON.stringify({
          expectedVersion: settings.version,
          template: settings.template,
          routing: settings.routing,
        }),
      });
      if (liveScope.current !== requestScope) return;
      setSettings(result);
      setDirty(false);
      setMessage('Đã lưu mẫu phiếu và phân khu món cho chi nhánh.');
      await onRefresh();
    } catch (e) {
      if (liveScope.current === requestScope)
        setError(e instanceof Error ? e.message : 'Không lưu được cấu hình in.');
    } finally {
      if (liveScope.current === requestScope) setBusy(false);
    }
  };
  const saveDevice = () => {
    if (!scope || scope.tenantId !== bootstrap.user.tenantId || scope.branchId !== bootstrap.branch.id)
      return;
    setError('');
    setMessage('');
    try {
      saveDevicePrintSettings(scope, device);
      setMessage('Đã lưu máy in cho chi nhánh trên thiết bị này.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được cấu hình in.');
    }
  };
  const loadPrinters = async () => {
    const requestScope = scopeKey;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const found = await listSystemPrinters();
      if (liveScope.current !== requestScope) return;
      setPrinters(found);
      setMessage(
        found.length
          ? 'Đã nhận danh sách máy in từ QZ Tray.'
          : 'Không tìm thấy máy in. Kiểm tra driver của hệ điều hành.'
      );
    } catch (e) {
      if (liveScope.current === requestScope)
        setError(e instanceof Error ? e.message : 'Không kết nối được QZ Tray.');
    } finally {
      if (liveScope.current === requestScope) setBusy(false);
    }
  };
  const uploadLogo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const requestScope = scopeKey;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 100000) {
      setError('Logo phải là PNG/JPEG, tối đa 100 KB.');
      return;
    }
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Không đọc được logo.'));
        reader.readAsDataURL(file);
      });
      if (liveScope.current === requestScope) editTemplate('logoDataUrl', data);
    } catch (e) {
      if (liveScope.current === requestScope)
        setError(e instanceof Error ? e.message : 'Không đọc được logo.');
    }
  };
  const printTest = async (zone: PrintZone) => {
    if (
      !scope ||
      busy ||
      scope.tenantId !== bootstrap.user.tenantId ||
      scope.branchId !== bootstrap.branch.id
    )
      return;
    const requestScope = scopeKey;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const testOrder = {
        ...sample,
        id: crypto.randomUUID(),
        receiptNo: `TEST-${new Date().toISOString().slice(11, 19)}`,
      };
      const routing = Object.fromEntries(
        testOrder.items.map((item) => [item.productId, zone === 'cashier' ? 'none' : zone])
      ) as BranchPrintSettings['routing'];
      const rows = await enqueueOrderPrint(
        scope,
        testOrder,
        {
          template: settings.template,
          routing,
          locale,
          branchName: bootstrap.branch.name,
          cashierName: bootstrap.user.name,
          pending: false,
        },
        device,
        { zones: [zone] }
      );
      for (const job of rows) await submitPrintJob(job.id);
      const updatedJobs = await listPrintJobs(scope);
      if (liveScope.current !== requestScope) return;
      setJobs(updatedJobs);
      setMessage('Đã gửi phiếu thử. Kiểm tra khổ giấy, chữ và cắt giấy tại máy in.');
    } catch (e) {
      if (liveScope.current === requestScope)
        setError(e instanceof Error ? e.message : 'Không gửi được lệnh in.');
    } finally {
      if (liveScope.current === requestScope) setBusy(false);
    }
  };
  const retry = async (job: PrintJob) => {
    const requestScope = scopeKey;
    if (
      !window.confirm(
        t(
          'Hãy kiểm tra giấy tại máy in. Thử lại có thể tạo bản in trùng nếu lệnh trước đã đến máy. Tiếp tục?'
        )
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await retryPrintJob(job.id);
    } catch (e) {
      if (liveScope.current === requestScope)
        setError(e instanceof Error ? e.message : 'Không gửi được lệnh in.');
    } finally {
      if (scope && liveScope.current === requestScope) {
        try {
          const updatedJobs = await listPrintJobs(scope);
          if (liveScope.current === requestScope) setJobs(updatedJobs);
        } catch {
          if (liveScope.current === requestScope) setError('Không mở được bộ nhớ in trên thiết bị.');
        }
      }
      if (liveScope.current === requestScope) setBusy(false);
    }
  };
  const previewOptions = useMemo(
    () => ({
      zone: previewZone,
      template: settings.template,
      routing: Object.fromEntries(
        sample.items.map((item) => [item.productId, previewZone === 'cashier' ? 'none' : previewZone])
      ) as BranchPrintSettings['routing'],
      locale,
      branchName: bootstrap.branch.name,
      cashierName: bootstrap.user.name,
      pending: false,
      printer: { ...device.zones[previewZone], enabled: false },
    }),
    [previewZone, settings.template, sample, locale, bootstrap.branch.name, bootstrap.user.name, device]
  );
  const textFields: {
    key: 'businessName' | 'address' | 'phone' | 'taxNumber' | 'header' | 'footer';
    label: string;
    max: number;
    multiline?: boolean;
  }[] = [
    { key: 'businessName', label: 'Tên cửa hàng trên phiếu', max: 120 },
    { key: 'address', label: 'Địa chỉ trên phiếu', max: 250 },
    { key: 'phone', label: 'Điện thoại', max: 50 },
    { key: 'taxNumber', label: 'Mã số thuế / ABN', max: 60 },
    { key: 'header', label: 'Nội dung đầu phiếu', max: 300, multiline: true },
    { key: 'footer', label: 'Nội dung cuối phiếu', max: 300, multiline: true },
  ];
  const toggles: {
    key:
      | 'showLogo'
      | 'showAddress'
      | 'showPhone'
      | 'showTaxNumber'
      | 'showCustomer'
      | 'showNotes'
      | 'showTax'
      | 'showCashier';
    label: string;
  }[] = [
    { key: 'showLogo', label: 'Hiện logo' },
    { key: 'showAddress', label: 'Hiện địa chỉ' },
    { key: 'showPhone', label: 'Hiện điện thoại' },
    { key: 'showTaxNumber', label: 'Hiện mã số thuế / ABN' },
    { key: 'showCustomer', label: 'Hiện khách hàng' },
    { key: 'showNotes', label: 'Hiện ghi chú' },
    { key: 'showTax', label: 'Hiện dòng thuế' },
    { key: 'showCashier', label: 'Hiện nhân viên' },
  ];
  return (
    <section className="page-content print-settings">
      <div className="section-heading">
        <div>
          <h2>{t('Cài đặt in và hóa đơn')}</h2>
          <p>
            {bootstrap.branch.name} · {t('Tiền tệ')}: <strong>{bootstrap.currency ?? 'VND'}</strong> ·{' '}
            {t('Mặc định ngôn ngữ mới: English')}
          </p>
        </div>
      </div>
      <div className="settings-tabs" role="tablist" aria-label={t('Cài đặt in')}>
        {(
          [
            ['template', 'Mẫu phiếu'],
            ['printers', 'Máy in theo khu vực'],
            ['routing', 'Phân khu món'],
            ['jobs', 'Lịch sử lệnh in'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'selected' : ''}
            onClick={() => setTab(key)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {!manager && (
        <p className="notice">
          {t('Thu ngân được chọn máy in trên thiết bị. Mẫu phiếu và phân khu món do quản lý cấu hình.')}
        </p>
      )}
      {!online && (
        <p className="notice warning">
          {t(
            'Đang ngoại tuyến: dùng mẫu đã tải, có thể cấu hình máy in trên thiết bị. Lưu cấu hình chi nhánh cần có mạng.'
          )}
        </p>
      )}
      {(error || storageError) && (
        <p className="form-error" role="alert">
          {t(error || storageError)}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {t(message)}
        </p>
      )}
      {tab === 'template' && (
        <div className="print-settings-columns">
          <div className="data-card print-config-card">
            <h3>{t('Nội dung phiếu bán hàng')}</h3>
            <fieldset disabled={!manager || busy}>
              {textFields.map((field) => (
                <label key={field.key}>
                  {t(field.label)}
                  {field.multiline ? (
                    <textarea
                      value={settings.template[field.key]}
                      maxLength={field.max}
                      rows={3}
                      onChange={(e) => editTemplate(field.key, e.target.value)}
                    />
                  ) : (
                    <input
                      value={settings.template[field.key]}
                      maxLength={field.max}
                      onChange={(e) => editTemplate(field.key, e.target.value)}
                    />
                  )}
                </label>
              ))}
              <label>
                {t('Logo PNG/JPEG (tối đa 100 KB)')}
                <input type="file" accept="image/png,image/jpeg" onChange={(e) => void uploadLogo(e)} />
              </label>
              {settings.template.logoDataUrl && (
                <button className="text-button" onClick={() => editTemplate('logoDataUrl', '')}>
                  {t('Xóa logo')}
                </button>
              )}
              <label>
                {t('Cỡ chữ (pt)')}
                <input
                  type="number"
                  min={10}
                  max={18}
                  step={1}
                  value={settings.template.fontSize}
                  onChange={(e) => editTemplate('fontSize', Number(e.target.value))}
                />
              </label>
              <div className="print-checks">
                {toggles.map(({ key, label }) => (
                  <label className="checkbox-label" key={key}>
                    <input
                      type="checkbox"
                      checked={settings.template[key]}
                      onChange={(e) => editTemplate(key, e.target.checked)}
                    />
                    {t(label)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="print-actions">
              <button
                className="button primary"
                disabled={!manager || !online || busy || !dirty}
                onClick={() => void saveCentral()}
              >
                {busy ? t('Đang lưu…') : t('Lưu cấu hình chi nhánh')}
              </button>
              <button
                className="button secondary"
                disabled={busy || !online}
                onClick={() => {
                  if (!dirty || window.confirm(t('Bỏ thay đổi chưa lưu và tải cấu hình mới nhất?'))) {
                    setDirty(false);
                    void onRefresh().catch((e: unknown) =>
                      setError(e instanceof Error ? e.message : 'Không tải được cấu hình.')
                    );
                  }
                }}
              >
                {t('Tải lại cấu hình')}
              </button>
            </div>
          </div>
          <div className="data-card print-config-card print-preview-card">
            <h3>{t('Xem trước phiếu in')}</h3>
            <label>
              {t('Khu vực xem trước')}
              <select value={previewZone} onChange={(e) => setPreviewZone(e.target.value as PrintZone)}>
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {t(zoneLabels[zone])}
                  </option>
                ))}
              </select>
            </label>
            <p className="print-help">{t('Phiếu mẫu để kiểm tra bố cục, không tạo giao dịch.')}</p>
            <PrintPreview order={sample} options={previewOptions} />
          </div>
        </div>
      )}
      {tab === 'printers' && (
        <>
          <div className="notice">
            <Icon name="print" />
            <span>
              {t(
                'Cài và mở QZ Tray trên máy bán hàng để in đến máy USB hoặc mạng. Cho phép kết nối khi QZ Tray hỏi. Chế độ hộp thoại dùng chức năng in của trình duyệt.'
              )}
            </span>
          </div>
          <div className="print-actions">
            <button className="button secondary" disabled={busy} onClick={() => void loadPrinters()}>
              {t('Kết nối và tìm máy in')}
            </button>
            <button className="button primary" disabled={!scope || busy} onClick={saveDevice}>
              {t('Lưu máy in trên thiết bị')}
            </button>
          </div>
          <datalist id="system-printers">
            {printers.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <div className="printer-zones">
            {zones.map((zone) => {
              const printer = device.zones[zone];
              return (
                <div className="data-card print-config-card" key={zone}>
                  <h3>
                    <Icon name={zone === 'cashier' ? 'receipt' : zone === 'bar' ? 'coffee' : 'chef'} />
                    {t(zoneLabels[zone])}
                  </h3>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={printer.enabled}
                      onChange={(e) => editPrinter(zone, 'enabled', e.target.checked)}
                    />
                    {t('Bật khu vực in')}
                  </label>
                  <label>
                    {t('Cách kết nối')}
                    <select
                      value={printer.mode}
                      onChange={(e) => {
                        const mode = e.target.value as PrinterConfig['mode'];
                        setDevice((old) => ({
                          ...old,
                          zones: {
                            ...old.zones,
                            [zone]: {
                              ...old.zones[zone],
                              mode,
                              ...(mode === 'network' ? { output: 'escpos' as const } : {}),
                            },
                          },
                        }));
                      }}
                    >
                      <option value="browser">{t('Hộp thoại trình duyệt')}</option>
                      <option value="system">{t('Máy in hệ điều hành (USB / LAN / Wi-Fi)')}</option>
                      <option value="network">{t('IP trực tiếp (LAN / Wi-Fi, ESC/POS)')}</option>
                    </select>
                  </label>
                  {printer.mode === 'system' && (
                    <>
                      <label>
                        {t('Tên máy in hệ điều hành')}
                        <input
                          list="system-printers"
                          value={printer.printerName}
                          maxLength={200}
                          onChange={(e) => editPrinter(zone, 'printerName', e.target.value)}
                        />
                      </label>
                      <label>
                        {t('Chế độ xuất')}
                        <select
                          value={printer.output}
                          onChange={(e) =>
                            editPrinter(zone, 'output', e.target.value as PrinterConfig['output'])
                          }
                        >
                          <option value="pixel">{t('Ảnh qua driver (khuyên dùng)')}</option>
                          <option value="escpos">{t('ESC/POS raster (máy tương thích)')}</option>
                        </select>
                      </label>
                    </>
                  )}
                  {printer.mode === 'network' && (
                    <div className="form-grid">
                      <label>
                        {t('Địa chỉ IP máy in')}
                        <input
                          placeholder="192.168.1.100"
                          value={printer.host}
                          maxLength={200}
                          onChange={(e) => editPrinter(zone, 'host', e.target.value)}
                        />
                      </label>
                      <label>
                        {t('Cổng TCP')}
                        <input
                          type="number"
                          min={1}
                          max={65535}
                          value={printer.port}
                          onChange={(e) => editPrinter(zone, 'port', Number(e.target.value))}
                        />
                      </label>
                    </div>
                  )}
                  <div className="form-grid">
                    <label>
                      {t('Khổ giấy')}
                      <select
                        value={printer.paperWidth}
                        onChange={(e) => {
                          const paperWidth = Number(e.target.value) as 80 | 50;
                          setDevice((old) => ({
                            ...old,
                            zones: {
                              ...old.zones,
                              [zone]: {
                                ...old.zones[zone],
                                paperWidth,
                                contentWidth: paperWidth === 80 ? 72 : 44,
                              },
                            },
                          }));
                        }}
                      >
                        <option value="80">80 mm</option>
                        <option value="50">50 mm</option>
                      </select>
                    </label>
                    <label>
                      {t('Bề rộng nội dung (mm)')}
                      <input
                        type="number"
                        min={30}
                        max={printer.paperWidth - 2}
                        step={1}
                        value={printer.contentWidth}
                        onChange={(e) => editPrinter(zone, 'contentWidth', Number(e.target.value))}
                      />
                    </label>
                    <label>
                      {t('Số bản')}
                      <input
                        type="number"
                        min={1}
                        max={3}
                        value={printer.copies}
                        onChange={(e) => editPrinter(zone, 'copies', Number(e.target.value))}
                      />
                    </label>
                  </div>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={printer.cut}
                      onChange={(e) => editPrinter(zone, 'cut', e.target.checked)}
                    />
                    {t('Cắt giấy sau phiếu (ESC/POS)')}
                  </label>
                  <button
                    className="button secondary"
                    disabled={busy || !scope || !printer.enabled}
                    onClick={() => void printTest(zone)}
                  >
                    <Icon name="print" size={16} />
                    {t('In thử khu vực')}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="print-help">
            {t(
              'Khổ 50 mm là bố cục giấy 50 mm. Nếu máy dùng cuộn 58 mm, chọn đúng khổ cuộn trong driver và hiệu chỉnh bề rộng nội dung bằng phiếu thử. Không phải mọi máy đều hỗ trợ mọi khổ giấy hoặc lệnh ESC/POS.'
            )}
          </p>
          <p className="print-help">
            {t(
              'USB dùng driver của hệ điều hành. LAN/Wi-Fi dùng máy in đã cài trong hệ điều hành hoặc IP trực tiếp qua QZ Tray. Địa chỉ IP phải thuộc mạng cửa hàng.'
            )}
          </p>
        </>
      )}
      {tab === 'routing' && (
        <div className="data-card print-config-card">
          <h3>{t('Chuyển món đến pha chế hoặc nhà bếp')}</h3>
          <p className="print-help">
            {t(
              'Phiếu thu ngân có toàn bộ món và số tiền. Phiếu pha chế/bếp chỉ có món được phân khu, số lượng và ghi chú; không hiện giá.'
            )}
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t('Mã SKU')}</th>
                  <th>{t('Tên món')}</th>
                  <th>{t('Khu vực chế biến')}</th>
                </tr>
              </thead>
              <tbody>
                {bootstrap.products.map((product) => (
                  <tr key={product.id}>
                    <td>{product.sku}</td>
                    <td>{product.name}</td>
                    <td>
                      <select
                        disabled={!manager || busy}
                        aria-label={t('Khu vực của {name}', { name: product.name })}
                        value={settings.routing[product.id] ?? 'none'}
                        onChange={(e) => {
                          setSettings((old) => ({
                            ...old,
                            routing: {
                              ...old.routing,
                              [product.id]: e.target.value as 'bar' | 'kitchen' | 'none',
                            },
                          }));
                          setDirty(true);
                        }}
                      >
                        <option value="none">{t('Không gửi chế biến')}</option>
                        <option value="bar">{t('Quầy pha chế')}</option>
                        <option value="kitchen">{t('Nhà bếp')}</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="button primary"
            disabled={!manager || !online || busy || !dirty}
            onClick={() => void saveCentral()}
          >
            {t('Lưu cấu hình chi nhánh')}
          </button>
        </div>
      )}
      {tab === 'jobs' && (
        <div className="data-card print-config-card">
          <div className="section-heading">
            <h3>{t('Lịch sử lệnh in trên thiết bị')}</h3>
            <button
              className="button secondary"
              disabled={!scope || busy}
              onClick={() => {
                if (scope)
                  void listPrintJobs(scope)
                    .then(setJobs)
                    .catch(() => setError('Không mở được bộ nhớ in trên thiết bị.'));
              }}
            >
              {t('Làm mới')}
            </button>
          </div>
          <p className="print-help">
            {t(
              'Trạng thái đã gửi chỉ xác nhận chuyển lệnh, không xác nhận giấy đã in. Không tự in lại khi đồng bộ đơn.'
            )}
          </p>
          <PrintJobList jobs={jobs} busy={busy} onRetry={(job) => void retry(job)} />
        </div>
      )}
    </section>
  );
}
