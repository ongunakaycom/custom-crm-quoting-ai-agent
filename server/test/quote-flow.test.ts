import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { DemoLlmClient } from '../src/llm.js';
import type { Quote } from '../src/types.js';

let db: DatabaseSync;
let server: Server;
let baseUrl: string;

beforeEach(async () => {
  db = openDatabase(':memory:');
  const app = createApp(db, new DemoLlmClient());
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  db.close();
});

async function tokenFor(username: string, email: string, password: string): Promise<string> {
  const register = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, username, password }),
  });
  if (register.status === 201) {
    return (await register.json() as { token: string }).token;
  }
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername: username, password }),
  });
  expect(login.status).toBe(200);
  return (await login.json() as { token: string }).token;
}

async function reviewerToken(): Promise<string> {
  return tokenFor('reviewer', 'reviewer@demo.test', 'reviewer-secret-1234');
}

async function createDemoQuote(): Promise<Quote> {
  const token = await tokenFor('creator', 'creator@demo.test', 'creator-secret-1234');
  const response = await fetch(`${baseUrl}/api/quotes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      customerId: 'acme',
      request: 'Quote 20 Pro seats and onboarding for Acme.',
    }),
  });
  expect(response.status).toBe(201);
  const data = await response.json() as { quote: Quote };
  return data.quote;
}

describe('quote agent flow', () => {
  it('uses deterministic multi-round tool calling and creates a pending draft', async () => {
    const quote = await createDemoQuote();
    const toolEvents = quote.events.filter((event) => event.type === 'tool.called');

    expect(quote.status).toBe('PENDING_APPROVAL');
    expect(quote.items).toHaveLength(2);
    expect(quote.totalCents).toBe(164350);
    expect(toolEvents.map((event) => (event.payload as { name: string }).name)).toEqual([
      'get_pricing_rules',
      'check_crm_customer_history',
      'draft_quote_line_items',
    ]);
    expect(quote.events.filter((event) => event.type === 'llm.prompt')).toHaveLength(4);

    const crmCount = db.prepare('SELECT COUNT(*) AS count FROM crm_records').get() as { count: number };
    expect(crmCount.count).toBe(0);
  });

  it('blocks CRM write-back until human approval and remains idempotent', async () => {
    const pending = await createDemoQuote();
    const before = db.prepare('SELECT COUNT(*) AS count FROM crm_records').get() as { count: number };
    expect(before.count).toBe(0);

    const token = await reviewerToken();
    const response = await fetch(`${baseUrl}/api/quotes/${pending.id}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ approvedBy: 'qa-reviewer' }),
    });
    expect(response.status).toBe(200);
    const approved = (await response.json() as { quote: Quote }).quote;

    expect(approved.status).toBe('SYNCED');
    expect(approved.crmRecordId).toMatch(/^crm_quote_/);
    const after = db.prepare('SELECT COUNT(*) AS count FROM crm_records').get() as { count: number };
    expect(after.count).toBe(1);

    const repeated = await fetch(`${baseUrl}/api/quotes/${pending.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await reviewerToken()}` },
    });
    const repeatedQuote = (await repeated.json() as { quote: Quote }).quote;
    expect(repeatedQuote.events).toHaveLength(approved.events.length);
    const finalCount = db.prepare('SELECT COUNT(*) AS count FROM crm_records').get() as { count: number };
    expect(finalCount.count).toBe(1);
  });

  it('records prompts, tool calls, approval, status transitions, and CRM sync', async () => {
    const pending = await createDemoQuote();
    const token = await reviewerToken();
    await fetch(`${baseUrl}/api/quotes/${pending.id}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ approvedBy: 'audit-reviewer' }),
    });

    const rows = db.prepare('SELECT type, payload FROM quote_events WHERE quote_id = ? ORDER BY id')
      .all(pending.id) as Array<{ type: string; payload: string }>;
    const types = rows.map((row) => row.type);

    expect(types[0]).toBe('quote.created');
    expect(types).toContain('llm.prompt');
    expect(types.filter((type) => type === 'tool.called')).toHaveLength(3);
    expect(types).toContain('quote.pending_approval');
    expect(types.indexOf('quote.approved')).toBeLessThan(types.indexOf('crm.synced'));
    expect(types).toContain('quote.status_changed');

    const approval = rows.find((row) => row.type === 'quote.approved');
    expect(JSON.parse(approval!.payload)).toMatchObject({
      from: 'PENDING_APPROVAL',
      to: 'APPROVED',
      approvedBy: 'audit-reviewer',
    });
  });
});
