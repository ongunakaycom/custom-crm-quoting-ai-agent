import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setDefaultResultOrder } from 'node:dns';
import { createApp } from './app.js';
import { openDatabase } from './db/database.js';
import { createLlmClient } from './llm.js';

// Some container networks (Railway included) have broken IPv6 egress.
// Prefer IPv4 addresses so outbound SMTP can connect.
setDefaultResultOrder('ipv4first');

for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
  if (existsSync(candidate)) process.loadEnvFile(candidate);
}

const port = Number(process.env.PORT || 3000);
const databasePath = resolve(process.cwd(), process.env.DATABASE_PATH || './data/quotes.sqlite');
const db = openDatabase(databasePath);
const app = createApp(db, createLlmClient());
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`CRM quoting agent running at http://localhost:${port}`);
  console.log(`Mode: ${process.env.LLM_API_KEY ? 'live LLM' : 'deterministic demo'}`);
});

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}, shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    console.error('[server] Forced shutdown after timeout.');
    try {
      db.close();
    } catch {
      // Ignore close errors during forced exit
    }
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(() => {
    clearTimeout(forceExit);
    db.close();
    console.log('[server] Shutdown complete.');
    process.exit(0);
  });
  server.closeIdleConnections?.();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
