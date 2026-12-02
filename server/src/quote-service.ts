import type { DatabaseSync } from 'node:sqlite';
import { runQuoteAgent } from './agent.js';
import { MockCrmAdapter } from './crm.js';
import {
  findQuote,
  insertQuote,
  recordEvent,
  updateQuoteStatus,
} from './db/repository.js';
import { HttpError } from './errors.js';
import { resolveCustomer } from './tools.js';
import type { LlmClient, Quote } from './types.js';

export interface CreateQuoteInput {
  request: string;
  customerId?: string;
}

export async function createQuote(
  db: DatabaseSync,
  llm: LlmClient,
  input: CreateQuoteInput,
  userId?: string,
): Promise<Quote> {
  const customer = resolveCustomer(input.customerId, input.request);
  const { draft, trace } = await runQuoteAgent(input.request, customer.customerId, llm);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.exec('BEGIN');
  try {
    insertQuote(db, {
      id,
      request: input.request,
      customerId: customer.customerId,
      customerName: customer.name,
      userId,
      draft,
      createdAt,
    });
    recordEvent(db, id, 'quote.created', { customerId: customer.customerId, createdBy: userId }, createdAt);
    trace.forEach((event) => recordEvent(db, id, event.type, event.payload, createdAt));
    recordEvent(db, id, 'quote.pending_approval', { status: 'PENDING_APPROVAL' }, createdAt);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const quote = findQuote(db, id);
  if (!quote) throw new Error('Quote creation failed.');
  return quote;
}

export async function approveQuote(
  db: DatabaseSync,
  quoteId: string,
  approvedBy: string,
): Promise<Quote> {
  let quote = findQuote(db, quoteId);
  if (!quote) throw new HttpError(404, 'Quote not found.');
  if (quote.status === 'SYNCED') return quote;

  if (quote.status === 'PENDING_APPROVAL') {
    db.exec('BEGIN');
    try {
      updateQuoteStatus(db, quoteId, 'APPROVED');
      recordEvent(db, quoteId, 'quote.approved', {
        from: 'PENDING_APPROVAL',
        to: 'APPROVED',
        approvedBy,
      });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    quote = findQuote(db, quoteId);
    if (!quote) throw new Error('Approved quote could not be reloaded.');
  }

  const crmRecord = new MockCrmAdapter(db).sync(quote);

  db.exec('BEGIN');
  try {
    updateQuoteStatus(db, quoteId, 'SYNCED', crmRecord.externalId);
    recordEvent(db, quoteId, 'quote.status_changed', {
      from: 'APPROVED',
      to: 'SYNCED',
    });
    recordEvent(db, quoteId, 'crm.synced', {
      externalId: crmRecord.externalId,
      adapter: 'mock-crm',
    });
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const syncedQuote = findQuote(db, quoteId);
  if (!syncedQuote) throw new Error('Synced quote could not be reloaded.');
  return syncedQuote;
}
