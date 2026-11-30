import type { BranchPrintSettings } from './printing.js';
export type Currency = 'AUD' | 'VND';
export type Role = 'admin' | 'manager' | 'cashier';
export type PaymentMethod = 'cash' | 'card' | 'transfer';
export type ServiceType = 'dine_in' | 'takeaway';
export type KitchenStatus = 'new' | 'preparing' | 'ready' | 'served';
export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
}
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  tenantId: string;
}
export interface Session {
  user: User;
  branches: Branch[];
}
export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  taxBps: number;
  emoji: string;
  color: string;
  active: boolean;
  version: number;
  stock: number;
  quoteToken: string;
}
export interface DiningTable {
  id: string;
  branchId: string;
  name: string;
  seats: number;
}
export interface Bootstrap extends Session {
  /** Integer minor units: cents for AUD; whole dong for legacy VND. */
  currency?: Currency;
  printSettings?: BranchPrintSettings;
  branch: Branch;
  products: Product[];
  tables: DiningTable[];
  serverTime: string;
  offlineUntil: string;
}
export interface OrderDraft {
  /** Missing only in legacy v1.0/v1.1 drafts, where amounts mean VND. */
  currency?: Currency;
  id: string;
  deviceId: string;
  branchId: string;
  createdAt: string;
  serviceType: ServiceType;
  tableId: string | null;
  customerName: string;
  notes: string;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  items: { productId: string; quantity: number; quoteToken: string }[];
  offline: boolean;
}
export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  taxBps: number;
  lineTotal: number;
}
export interface Order {
  /** Persisted per order so historical records are never relabeled. */
  currency?: Currency;
  id: string;
  receiptNo: string;
  branchId: string;
  createdAt: string;
  receivedAt: string;
  serviceType: ServiceType;
  tableId: string | null;
  tableName: string | null;
  customerName: string;
  notes: string;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  change: number;
  subtotal: number;
  tax: number;
  total: number;
  status: 'paid' | 'voided';
  kitchenStatus: KitchenStatus;
  version: number;
  items: OrderItem[];
  stockWarnings: string[];
}
export interface OrderResult {
  order: Order;
  duplicate: boolean;
  stockWarnings: string[];
}
export interface SyncResult {
  id: string;
  status: 'accepted' | 'rejected';
  order?: Order;
  code?: string;
  message?: string;
  /** Canonical presentation key, independent of the language used for this HTTP response. */
  messageKey?: string;
  retryable?: boolean;
}
export interface Dashboard {
  sales: number;
  totalOrders: number;
  averageTicket: number;
  lowStockCount: number;
  byPayment: { method: PaymentMethod; total: number; count: number }[];
  byBranch: { branchId: string; name: string; total: number; count: number }[];
  topProducts: { name: string; quantity: number; total: number }[];
  hourly: { hour: number; total: number }[];
}
export interface ProductInput {
  sku: string;
  name: string;
  category: string;
  price: number;
  taxBps: number;
  emoji: string;
  color: string;
  active: boolean;
  expectedVersion?: number;
}
export interface LocalOrder {
  id: string;
  userId: string;
  tenantId: string;
  branchId: string;
  draft: OrderDraft;
  receipt: Order;
  syncStatus: 'pending' | 'synced' | 'review';
  attempts: number;
  nextRetryAt: number;
  error?: string;
}
