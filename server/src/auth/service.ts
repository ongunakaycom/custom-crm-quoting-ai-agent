import type { DatabaseSync } from 'node:sqlite';
import type { ChatMessage, ToolCall } from '../types.js';
import {
  expiresIn,
  expiresInHours,
  generateSessionToken,
  generateVerificationToken,
  hashPassword,
  nowIso,
  SESSION_TTL_MS,
  verifyPassword,
} from './helpers.js';

export const VERIFICATION_TTL_HOURS = 24;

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

export interface RegistrationResult {
  userId: string;
  email: string;
  username: string;
  verificationToken: string;
  verificationExpiresAt: string;
}

export interface PendingVerification {
  userId: string;
  email: string;
  username: string;
  verificationToken: string;
  verificationExpiresAt: string;
}

function createSession(db: DatabaseSync, userId: string): AuthResult {
  const token = generateSessionToken();
  const expiresAt = expiresIn(7);
  db.prepare(`
    INSERT INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), userId, token, expiresAt, nowIso());

  return { userId, token, expiresAt };
}

export async function registerUserAsync(
  db: DatabaseSync,
  input: RegisterInput,
): Promise<RegistrationResult> {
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
  const verificationToken = generateVerificationToken();
  const verificationExpiresAt = expiresInHours(VERIFICATION_TTL_HOURS);

  db.prepare(`
    INSERT INTO users (
      id, email, username, password_hash, email_verified,
      verification_token, verification_expires_at, verification_sent_at, created_at
    )
    VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).run(
    userId,
    input.email,
    input.username,
    passwordHash,
    verificationToken,
    verificationExpiresAt,
    now,
    now,
  );

  return {
    userId,
    email: input.email,
    username: input.username,
    verificationToken,
    verificationExpiresAt,
  };
}

export async function loginUser(
  db: DatabaseSync,
  emailOrUsername: string,
  password: string,
): Promise<AuthResult> {
  const row = db.prepare(
    'SELECT id, password_hash, email_verified FROM users WHERE email = ? OR username = ?',
  ).get(emailOrUsername, emailOrUsername) as
    | { id: string; password_hash: string; email_verified: number }
    | undefined;

  if (!row) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  if (!row.email_verified) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  return createSession(db, row.id);
}

export interface VerifiedSession extends AuthResult {
  user: { id: string; email: string; username: string };
  verifiedAt: string;
}

export function verifyEmailToken(
  db: DatabaseSync,
  token: string,
): VerifiedSession {
  const row = db.prepare(`
    SELECT id, email, username, verification_expires_at
    FROM users
    WHERE verification_token = ? AND email_verified = 0
  `).get(token) as
    | { id: string; email: string; username: string; verification_expires_at: string | null }
    | undefined;

  if (!row || !row.verification_expires_at || row.verification_expires_at <= nowIso()) {
    throw new Error('INVALID_VERIFICATION_TOKEN');
  }

  const verifiedAt = nowIso();
  db.prepare(`
    UPDATE users
    SET email_verified = 1,
        verification_token = NULL,
        verification_expires_at = NULL
    WHERE id = ?
  `).run(row.id);

  return {
    ...createSession(db, row.id),
    user: { id: row.id, email: row.email, username: row.username },
    verifiedAt,
  };
}

/**
 * Issues a fresh verification token for an unverified account.
 * Returns null for unknown or already-verified accounts so callers can
 * respond with a generic message and avoid leaking account state.
 */
export function resendVerification(
  db: DatabaseSync,
  emailOrUsername: string,
): PendingVerification | null {
  const row = db.prepare(`
    SELECT id, email, username
    FROM users
    WHERE (email = ? OR username = ?) AND email_verified = 0
  `).get(emailOrUsername, emailOrUsername) as
    | { id: string; email: string; username: string }
    | undefined;

  if (!row) return null;

  const verificationToken = generateVerificationToken();
  const verificationExpiresAt = expiresInHours(VERIFICATION_TTL_HOURS);
  const now = nowIso();

  db.prepare(`
    UPDATE users
    SET verification_token = ?,
        verification_expires_at = ?,
        verification_sent_at = ?
    WHERE id = ?
  `).run(verificationToken, verificationExpiresAt, now, row.id);

  return {
    userId: row.id,
    email: row.email,
    username: row.username,
    verificationToken,
    verificationExpiresAt,
  };
}

export function findUserByToken(
  db: DatabaseSync,
  token: string,
): { id: string; email: string; username: string; emailVerified: boolean } | null {
  const row = db.prepare(`
    SELECT u.id, u.email, u.username, u.email_verified
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?
  `).get(token, nowIso()) as
    | { id: string; email: string; username: string; email_verified: number }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    emailVerified: row.email_verified === 1,
  };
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
