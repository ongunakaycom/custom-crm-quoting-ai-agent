import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { DemoLlmClient } from '../src/llm.js';
import { once } from 'node:events';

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

async function register(overrides: Record<string, unknown> = {}) {
  return fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'newuser@demo.test',
      username: 'newuser',
      password: 'newuser-secret-1234',
      ...overrides,
    }),
  });
}

describe('auth', () => {
  it('registers a new user and issues a session token', async () => {
    const response = await register();
    expect(response.status).toBe(201);
    const body = (await response.json()) as { token: string; expiresAt: string };
    expect(typeof body.token).toBe('string');
    expect(body.token.length).toBeGreaterThan(0);
    expect(body.expiresAt).toBeDefined();
  });

  it('rejects duplicate registration', async () => {
    expect((await register()).status).toBe(201);
    const response = await register();
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error).toContain('already exists');
  });

  it('validates registration input', async () => {
    const shortPassword = await register({ password: 'short' });
    expect(shortPassword.status).toBe(400);

    const badEmail = await register({ email: 'not-an-email' });
    expect(badEmail.status).toBe(400);

    const badUsername = await register({ username: 'ab' });
    expect(badUsername.status).toBe(400);
  });

  it('logs in and returns the same user token', async () => {
    await register();
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: 'newuser', password: 'newuser-secret-1234' }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { userId: string; token: string; expiresAt: string };
    expect(typeof body.token).toBe('string');
    expect(typeof body.userId).toBe('string');
  });

  it('rejects wrong credentials', async () => {
    await register();
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: 'newuser', password: 'wrong-password' }),
    });
    expect(response.status).toBe(401);
  });

  it('authenticates protected quote routes with the issued token', async () => {
    const registerResponse = await register();
    const token = (await registerResponse.json() as { token: string }).token;

    const quoteResponse = await fetch(`${baseUrl}/api/quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        customerId: 'acme',
        request: 'Quote 10 seats for Acme.',
      }),
    });
    expect(quoteResponse.status).toBe(201);
    const { quote } = (await quoteResponse.json()) as { quote: { id: string } };

    const unauth = await fetch(`${baseUrl}/api/quotes/${quote.id}`);
    expect(unauth.status).toBe(401);

    const auth = await fetch(`${baseUrl}/api/quotes/${quote.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(auth.status).toBe(200);
  });

  it('returns the authenticated user from /me and clears session on logout', async () => {
    const registerResponse = await register();
    const token = (await registerResponse.json() as { token: string }).token;

    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as { user: { id: string; username: string } };
    expect(meBody.user.username).toBe('newuser');

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(logout.status).toBe(200);

    const meAgain = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meAgain.status).toBe(401);
  });
});
