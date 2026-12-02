export type QuoteStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'SYNCED';

export interface QuoteItem {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface QuoteEvent {
  id: number;
  quoteId: string;
  type: string;
  payload: unknown;
  createdAt: string;
}

export interface Quote {
  id: string;
  request: string;
  customerId: string;
  customerName: string;
  status: QuoteStatus;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  crmRecordId: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuoteItem[];
  events: QuoteEvent[];
}

declare global {
  interface ImportMetaEnv {
    readonly VITE_API_URL?: string;
    readonly VITE_REVIEWER_TOKEN?: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}
