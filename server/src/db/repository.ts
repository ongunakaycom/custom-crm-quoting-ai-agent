import type { DatabaseSync } from 'node:sqlite';
import type { DraftLineItem, Quote, QuoteEvent, QuoteStatus } from '../types.js';

interface QuoteRow {
  id: string;
  request: string;
  customer_id: string;
  customer_name: string;
  status: QuoteStatus;
  currency: string;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  crm_record_id: string | null;
  created_at: string;
  updated_at: string;
}

interface QuoteItemRow {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  unit_price_cents: number;
  line_total_cents: number;
}

interface QuoteEventRow {
  id: number;
  quote_id: string;
  type: string;
  payload: string;
  created_at: string;
}

export interface NewQuote {
  id: string;
  request: string;
  customerId: string;
  customerName: string;
  userId?: string;
  draft: {
    currency: string;
    items: DraftLineItem[];
    subtotalCents: number;
    discountCents: number;
    totalCents: number;
  };
  createdAt: string;
}

export function insertQuote(db: DatabaseSync, quote: NewQuote): void {
  db.prepare(`
    INSERT INTO quotes (
      id, request, customer_id, customer_name, user_id, status, currency,
      subtotal_cents, discount_cents, total_cents, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?, ?, ?, ?)
  `).run(
    quote.id,
    quote.request,
    quote.customerId,
    quote.customerName,
    quote.userId ?? null,
    quote.draft.currency,
    quote.draft.subtotalCents,
    quote.draft.discountCents,
    quote.draft.totalCents,
    quote.createdAt,
    quote.createdAt,
  );

  const insertItem = db.prepare(`
    INSERT INTO quote_items (
      id, quote_id, sku, name, quantity, unit_price_cents, line_total_cents
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  quote.draft.items.forEach((item) => {
    insertItem.run(
      crypto.randomUUID(),
      quote.id,
      item.sku,
      item.name,
      item.quantity,
      item.unitPriceCents,
      item.lineTotalCents,
    );
  });
}

export function recordEvent(
  db: DatabaseSync,
  quoteId: string,
  type: string,
  payload: unknown,
  createdAt = new Date().toISOString(),
): void {
  db.prepare(`
    INSERT INTO quote_events (quote_id, type, payload, created_at)
    VALUES (?, ?, ?, ?)
  `).run(quoteId, type, JSON.stringify(payload), createdAt);
}

export function findQuote(db: DatabaseSync, quoteId: string): Quote | null {
  const row = db.prepare('SELECT * FROM quotes WHERE id = ?').get(quoteId) as QuoteRow | undefined;
  if (!row) return null;

  const items = db.prepare('SELECT * FROM quote_items WHERE quote_id = ? ORDER BY rowid').all(quoteId) as unknown as QuoteItemRow[];
  const events = db.prepare('SELECT * FROM quote_events WHERE quote_id = ? ORDER BY id').all(quoteId) as unknown as QuoteEventRow[];

  return {
    id: row.id,
    request: row.request,
    customerId: row.customer_id,
    customerName: row.customer_name,
    status: row.status,
    currency: row.currency,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    totalCents: row.total_cents,
    crmRecordId: row.crm_record_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map((item) => ({
      id: item.id,
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitPriceCents: item.unit_price_cents,
      lineTotalCents: item.line_total_cents,
    })),
    events: events.map((event): QuoteEvent => ({
      id: event.id,
      quoteId: event.quote_id,
      type: event.type,
      payload: JSON.parse(event.payload) as unknown,
      createdAt: event.created_at,
    })),
  };
}

export function countQuotesSince(db: DatabaseSync, userId: string, sinceIso: string): number {
  const row = db.prepare(
    'SELECT COUNT(*) AS count FROM quotes WHERE user_id = ? AND created_at >= ?',
  ).get(userId, sinceIso) as { count: number };
  return row.count;
}

export function updateQuoteStatus(
  db: DatabaseSync,
  quoteId: string,
  status: QuoteStatus,
  crmRecordId: string | null = null,
): void {
  db.prepare(`
    UPDATE quotes
    SET status = ?, crm_record_id = COALESCE(?, crm_record_id), updated_at = ?
    WHERE id = ?
  `).run(status, crmRecordId, new Date().toISOString(), quoteId);
}

export function findCrmRecord(db: DatabaseSync, quoteId: string): { externalId: string } | null {
  const row = db.prepare('SELECT external_id FROM crm_records WHERE quote_id = ?').get(quoteId) as
    | { external_id: string }
    | undefined;
  return row ? { externalId: row.external_id } : null;
}
