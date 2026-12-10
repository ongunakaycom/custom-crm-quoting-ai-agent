import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { schema } from './schema.js';

/**
 * Adds the quotes.user_id column to databases created before per-user
 * attribution existed. Idempotent; runs before the user_id index below.
 */
function migrate(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(quotes)').all() as Array<{ name: string }>;
  if (columns.length > 0 && !columns.some((column) => column.name === 'user_id')) {
    db.exec('ALTER TABLE quotes ADD COLUMN user_id TEXT');
  }
  db.exec('CREATE INDEX IF NOT EXISTS quotes_user_id_created_idx ON quotes(user_id, created_at)');

  // Email verification was added after the first users existed. Existing
  // accounts are grandfathered in as verified so they are not locked out.
  const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const hasUserTable = userColumns.length > 0;
  const hasColumn = (name: string) => userColumns.some((column) => column.name === name);

  if (hasUserTable && !hasColumn('email_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE users SET email_verified = 1');
  }
  if (hasUserTable && !hasColumn('verification_token')) {
    db.exec('ALTER TABLE users ADD COLUMN verification_token TEXT');
  }
  if (hasUserTable && !hasColumn('verification_expires_at')) {
    db.exec('ALTER TABLE users ADD COLUMN verification_expires_at TEXT');
  }
  if (hasUserTable && !hasColumn('verification_sent_at')) {
    db.exec('ALTER TABLE users ADD COLUMN verification_sent_at TEXT');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_verification_token_idx ON users(verification_token)');
}

export function openDatabase(filename = ':memory:'): DatabaseSync {
  if (filename !== ':memory:') {
    mkdirSync(dirname(filename), { recursive: true });
  }

  const db = new DatabaseSync(filename);
  db.exec(schema);
  migrate(db);
  return db;
}
