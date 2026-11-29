import type { DatabaseSync } from 'node:sqlite';
import { findCrmRecord } from './db/repository.js';
import type { Quote } from './types.js';

export class MockCrmAdapter {
  constructor(private readonly db: DatabaseSync) {}

  sync(quote: Quote): { externalId: string } {
    const existing = findCrmRecord(this.db, quote.id);
    if (existing) return existing;

    const externalId = `crm_quote_${quote.id.slice(0, 8)}`;
    const payload = {
      quoteId: quote.id,
      customerId: quote.customerId,
      customerName: quote.customerName,
      currency: quote.currency,
      subtotalCents: quote.subtotalCents,
      discountCents: quote.discountCents,
      totalCents: quote.totalCents,
      items: quote.items,
    };

    this.db.prepare(`
      INSERT INTO crm_records (id, quote_id, external_id, payload, synced_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), quote.id, externalId, JSON.stringify(payload), new Date().toISOString());

    return { externalId };
  }
}
