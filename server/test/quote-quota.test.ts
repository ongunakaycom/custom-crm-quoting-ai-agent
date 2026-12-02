import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { DemoLlmClient } from '../src/llm.js';
import { DAILY_QUOTE_LIMIT } from '../src/middleware/quota.js';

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
    server.close((error) => (error ? reject(error) : resolve()));
  });
  db.close();
});

async function tokenFor(username: string): Promise<string> {
  const register = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `${username}@demo.test`,
      username,
      password: `${username}-secret-1234`,
    }),
  });
  if (register.status === 201) {
    return (await register.json() as { token: string }).token;
  }
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername: username, password: `${username}-secret-1234` }),
  });
  expect(login.status).toBe(200);
  return (await login.json() as { token: string }).token;
}

async function createQuote(token: string): Promise<Response> {
  return fetch(`${baseUrl}/api/quotes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      customerId: 'acme',
      request: 'Quote 20 Pro seats and onboarding for Acme.',
    }),
  });
}

describe('daily quote quota', () => {
  it('rejects anonymous quote creation', async () => {
    const response = await createQuote('not-a-token');
    expect(response.status).toBe(401);
  });

  it('allows up to the daily limit and blocks the next quote with 429', async () => {
    const token = await tokenFor('quoter');

    for (let i = 0; i < DAILY_QUOTE_LIMIT; i += 1) {
      const response = await createQuote(token);
      expect(response.status).toBe(201);
    }

    const blocked = await createQuote(token);
    expect(blocked.status).toBe(429);
    const body = await blocked.json() as { error: string };
    expect(body.error).toContain('Daily quote limit reached');
  });

  it('tracks usage separately per user', async () => {
    const first = await tokenFor('quoter-a');
    const second = await tokenFor('quoter-b');
    expect((await createQuote(first)).status).toBe(201);
    expect((await createQuote(first)).status).toBe(201);
    expect((await createQuote(second)).status).toBe(201);

    const response = await fetch(`${baseUrl}/api/usage`, {
      headers: { Authorization: `Bearer ${second}` },
    });
    expect(response.status).toBe(200);
    const usage = await response.json() as { used: number; limit: number; remaining: number; resetsAt: string };
    expect(usage.used).toBe(1);
    expect(usage.limit).toBe(DAILY_QUOTE_LIMIT);
    expect(usage.remaining).toBe(DAILY_QUOTE_LIMIT - 1);
    expect(new Date(usage.resetsAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('requires auth for the usage endpoint', async () => {
    const response = await fetch(`${baseUrl}/api/usage`);
    expect(response.status).toBe(401);
  });

  it('attributes quotes to the creating user', async () => {
    const token = await tokenFor('attributed');
    const response = await createQuote(token);
    expect(response.status).toBe(201);

    const row = db.prepare('SELECT user_id FROM quotes ORDER BY rowid DESC').get() as { user_id: string | null };
    expect(row.user_id).toBeTruthy();
  });
});
