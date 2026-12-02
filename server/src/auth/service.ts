import type { DatabaseSync } from 'node:sqlite';
import type { ChatMessage, ToolCall } from '../types.js';
import {
  expiresIn,
  generateSessionToken,
  hashPassword,
  nowIso,
  SESSION_TTL_MS,
  verifyPassword,
} from './helpers.js';

export interface RegisterInput {
  email: string;
  username: string;
  password: string;
}

export interface AuthResult {
  userId: string;
  token: string;
  expiresAt: string;
}

export async function registerUserAsync(
  db: DatabaseSync,
  input: RegisterInput,
): Promise<AuthResult> {
  const existing = db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(
    input.email,
    input.username,
  );
  if (existing) {
    throw new Error('USER_ALREADY_EXISTS');
  }

  const userId = crypto.randomUUID();
  const now = nowIso();
  const passwordHash = await hashPassword(input.password);

  db.prepare(`
    INSERT INTO users (id, email, username, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, input.email, input.username, passwordHash, now);

  const token = generateSessionToken();
  const expiresAt = expiresIn(7);

  db.prepare(`
    INSERT INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), userId, token, expiresAt, now);

  return { userId, token, expiresAt };
}

export async function loginUser(
  db: DatabaseSync,
  emailOrUsername: string,
  password: string,
): Promise<AuthResult> {
  const row = db.prepare(
    'SELECT id, password_hash FROM users WHERE email = ? OR username = ?',
  ).get(emailOrUsername, emailOrUsername) as
    | { id: string; password_hash: string }
    | undefined;

  if (!row) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const token = generateSessionToken();
  const expiresAt = expiresIn(7);
  const now = nowIso();

  db.prepare(`
    INSERT INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), row.id, token, expiresAt, now);

  return { userId: row.id, token, expiresAt };
}

export function findUserByToken(
  db: DatabaseSync,
  token: string,
): { id: string; email: string; username: string } | null {
  const row = db.prepare(`
    SELECT u.id, u.email, u.username
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?
  `).get(token, nowIso()) as
    | { id: string; email: string; username: string }
    | undefined;

  return row ?? null;
}

export function revokeSession(db: DatabaseSync, token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function revokeAllSessionsForUser(db: DatabaseSync, userId: string): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export interface MessageShape {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export function buildSystemPrompt(userId: string): MessageShape[] {
  return [
    {
      role: 'system',
      content:
        'You are a CRM quoting assistant. Draft quotes only; never write to CRM without human approval.',
    },
  ];
}
