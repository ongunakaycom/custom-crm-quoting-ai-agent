import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { DemoLlmClient } from '../src/llm.js';
import { registerAndGetToken } from './test-helpers.js';

let db: DatabaseSync;
let server: Server;
let baseUrl: string;

const credentials = {
  email: 'newuser@demo.test',
  username: 'newuser',
  password: 'newuser-secret-1234',
};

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
    body: JSON.stringify({ ...credentials, ...overrides }),
  });
}

async function login(password = credentials.password) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername: credentials.username, password }),
  });
}

function tokenFromVerificationUrl(url: string): string {
  const token = new URL(url).searchParams.get('verify');
  if (!token) throw new Error('Missing verification token.');
  return token;
}

async function verifyEmail(token: string) {
  return fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
}

describe('auth', () => {
  it('registers an unverified account without issuing a session', async () => {
    const response = await register();
    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      requiresVerification: boolean;
      email: string;
      devVerificationUrl?: string;
    };
    expect(body.requiresVerification).toBe(true);
    expect(body.email).toBe(credentials.email);
    expect(body.devVerificationUrl).toContain('?verify=');

    const row = db.prepare('SELECT email_verified FROM users WHERE email = ?').get(credentials.email) as {
      email_verified: number;
    };
    expect(row.email_verified).toBe(0);
    const sessions = db.prepare('SELECT COUNT(*) AS count FROM sessions').get() as { count: number };
    expect(sessions.count).toBe(0);
  });

  it('rejects duplicate registration', async () => {
    expect((await register()).status).toBe(201);
    const response = await register();
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error).toContain('already exists');
  });

  it('validates registration input', async () => {
    expect((await register({ password: 'short' })).status).toBe(400);
    expect((await register({ email: 'not-an-email' })).status).toBe(400);
    expect((await register({ username: 'ab' })).status).toBe(400);
  });

  it('blocks login until the email is verified', async () => {
    await register();
    const response = await login();
    expect(response.status).toBe(403);
    const body = (await response.json()) as { code?: string; error: string };
    expect(body.code).toBe('EMAIL_NOT_VERIFIED');
    expect(body.error.toLowerCase()).toContain('verify');
  });

  it('verifies the email and issues a working session', async () => {
    const registration = (await (await register()).json()) as { devVerificationUrl: string };
    const token = tokenFromVerificationUrl(registration.devVerificationUrl);

    const verify = await verifyEmail(token);
    expect(verify.status).toBe(200);
    const session = (await verify.json()) as { token: string };
    expect(session.token.length).toBeGreaterThan(0);

    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as { user: { username: string; emailVerified: boolean } };
    expect(meBody.user.username).toBe(credentials.username);
    expect(meBody.user.emailVerified).toBe(true);

    // The same link cannot be replayed after success.
    expect((await verifyEmail(token)).status).toBe(400);
  });

  it('rejects invalid and expired verification tokens', async () => {
    expect((await verifyEmail('not-a-real-token')).status).toBe(400);

    const registration = (await (await register()).json()) as { devVerificationUrl: string };
    const token = tokenFromVerificationUrl(registration.devVerificationUrl);
    db.prepare('UPDATE users SET verification_expires_at = ? WHERE email = ?').run(
      new Date(Date.now() - 1000).toISOString(),
      credentials.email,
    );
    expect((await verifyEmail(token)).status).toBe(400);
  });

  it('resends verification, invalidating the previous link', async () => {
    const first = (await (await register()).json()) as { devVerificationUrl: string };
    const firstToken = tokenFromVerificationUrl(first.devVerificationUrl);

    const resend = await fetch(`${baseUrl}/api/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: credentials.username }),
    });
    expect(resend.status).toBe(200);
    const resendBody = (await resend.json()) as { devVerificationUrl?: string };
    const secondToken = tokenFromVerificationUrl(resendBody.devVerificationUrl!);
    expect(secondToken).not.toBe(firstToken);

    expect((await verifyEmail(firstToken)).status).toBe(400);
    expect((await verifyEmail(secondToken)).status).toBe(200);

    // Already-verified accounts get a generic response and no new link.
    const again = await fetch(`${baseUrl}/api/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: credentials.username }),
    });
    expect(again.status).toBe(200);
    expect((await again.json() as { devVerificationUrl?: string }).devVerificationUrl).toBeUndefined();
  });

  it('rejects wrong credentials', async () => {
    await registerAndGetToken(baseUrl, credentials);
    const response = await login('wrong-password');
    expect(response.status).toBe(401);
  });

  it('authenticates protected quote routes with a verified token', async () => {
    const token = await registerAndGetToken(baseUrl, credentials);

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
    const token = await registerAndGetToken(baseUrl, credentials);

    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as { user: { id: string; username: string } };
    expect(meBody.user.username).toBe(credentials.username);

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

  it('blocks anonymous access to every protected API route', async () => {
    const calls: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/usage' },
      { method: 'POST', path: '/api/quotes' },
      { method: 'GET', path: '/api/quotes/unknown-quote' },
      { method: 'POST', path: '/api/quotes/unknown-quote/approve' },
      { method: 'GET', path: '/api/auth/me' },
      { method: 'POST', path: '/api/auth/logout' },
      { method: 'GET', path: '/api/does-not-exist' },
    ];

    for (const call of calls) {
      const response = await fetch(`${baseUrl}${call.path}`, {
        method: call.method,
        headers: { 'Content-Type': 'application/json' },
        body: call.method === 'POST' ? '{}' : undefined,
      });
      expect(response.status, `${call.method} ${call.path}`).toBe(401);
    }

    // An anonymous POST must not create a quote.
    const quotes = db.prepare('SELECT COUNT(*) AS count FROM quotes').get() as { count: number };
    expect(quotes.count).toBe(0);
  });

  it('blocks unverified sessions from the API, including every POST', async () => {
    await register();
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(credentials.email) as {
      id: string;
    };

    // Simulate a session that exists for an account whose email is not verified.
    const token = `unverified-${crypto.randomUUID()}`;
    db.prepare(
      'INSERT INTO sessions (id, user_id, token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(
      crypto.randomUUID(),
      user.id,
      token,
      new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      new Date().toISOString(),
    );

    const calls: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/usage' },
      { method: 'POST', path: '/api/quotes' },
      { method: 'GET', path: '/api/quotes/unknown-quote' },
      { method: 'POST', path: '/api/quotes/unknown-quote/approve' },
      { method: 'GET', path: '/api/auth/me' },
      { method: 'POST', path: '/api/auth/logout' },
    ];

    for (const call of calls) {
      const response = await fetch(`${baseUrl}${call.path}`, {
        method: call.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: call.method === 'POST' ? '{"request":"Quote 10 seats for Acme."}' : undefined,
      });
      expect(response.status, `${call.method} ${call.path}`).toBe(403);
      expect((await response.json() as { code?: string }).code).toBe('EMAIL_NOT_VERIFIED');
    }

    // The unverified session could not reach the quote handler.
    const quotes = db.prepare('SELECT COUNT(*) AS count FROM quotes').get() as { count: number };
    expect(quotes.count).toBe(0);
  });
});
