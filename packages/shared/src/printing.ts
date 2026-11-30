export type PrintZone = 'cashier' | 'bar' | 'kitchen';
export type PreparationZone = 'bar' | 'kitchen' | 'none';
export interface ReceiptTemplate {
  businessName: string;
  address: string;
  phone: string;
  taxNumber: string;
  header: string;
  footer: string;
  logoDataUrl: string;
  showLogo: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showTaxNumber: boolean;
  showCustomer: boolean;
  showNotes: boolean;
  showTax: boolean;
  showCashier: boolean;
  fontSize: number;
}
export interface BranchPrintSettings {
  /** Zero denotes the unsaved default configuration. */
  version: number;
  template: ReceiptTemplate;
  /** Product IDs, never display labels, determine production routing. */
  routing: Record<string, PreparationZone>;
}
export function defaultPrintSettings(): BranchPrintSettings {
  return {
    version: 0,
    template: {
      businessName: 'POS AU',
      address: '',
      phone: '',
      taxNumber: '',
      header: '',
      footer: 'Thank you! Please visit again.',
      logoDataUrl: '',
      showLogo: false,
      showAddress: true,
      showPhone: true,
      showTaxNumber: false,
      showCustomer: true,
      showNotes: true,
      showTax: true,
      showCashier: true,
      fontSize: 12,
    },
    routing: {},
  };
}
