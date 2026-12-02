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
