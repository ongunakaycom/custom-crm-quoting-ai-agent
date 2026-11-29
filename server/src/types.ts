export type QuoteStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'SYNCED';

export interface DraftLineItem {
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface QuoteItem extends DraftLineItem {
  id: string;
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

export interface QuoteDraft {
  currency: string;
  items: DraftLineItem[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface LlmResponse {
  content: string | null;
  toolCalls: ToolCall[];
}

export interface LlmClient {
  complete(messages: ChatMessage[], tools: unknown[]): Promise<LlmResponse>;
}

export interface AgentTraceEvent {
  type: string;
  payload: unknown;
}
