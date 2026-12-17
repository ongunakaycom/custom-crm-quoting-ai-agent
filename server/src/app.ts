import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import type { DatabaseSync } from 'node:sqlite';
import { countQuotesSince, findQuote } from './db/repository.js';
import { AgentError, HttpError } from './errors.js';
import { authRoutes } from './auth/routes.js';
import { getAuthUser, requireAuth, requireVerifiedApiAccess } from './middleware/auth.js';
import { requireDailyQuoteQuota, DAILY_QUOTE_LIMIT, istanbulDayStartIso, istanbulNextDayStartIso } from './middleware/quota.js';
import { approveQuote, createQuote } from './quote-service.js';
import type { LlmClient } from './types.js';

function validateQuoteRequest(body: unknown): { request: string; customerId?: string } {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'A JSON body is required.');
  const input = body as Record<string, unknown>;
  const request = typeof input.request === 'string' ? input.request.trim() : '';

  if (request.length < 10 || request.length > 2000) {
    throw new HttpError(400, 'request must be between 10 and 2000 characters.');
  }
  if (input.customerId !== undefined && (typeof input.customerId !== 'string' || input.customerId.length > 50)) {
    throw new HttpError(400, 'customerId must be a string of at most 50 characters.');
  }

  return { request, customerId: input.customerId as string | undefined };
}

export function createApp(db: DatabaseSync, llm: LlmClient) {
  const app = express();
  // Railway terminates TLS at its proxy; trust the first proxy hop so
  // express-rate-limit sees the real client IP instead of the proxy.
  app.set('trust proxy', 1);

  // Created per app instance so rate-limit state is not shared between
  // independent app instances (important for tests and multi-tenant embeds).
  const quoteRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    message: 'Too many quote requests, please try again later.',
  });
  const approvalRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    message: 'Too many approval requests, please try again later.',
  });
  const registrationRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Too many account or verification requests. Please try again later.',
  });
  const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many sign-in attempts. Please try again later.',
  });
  const generalApiRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Too many requests, please try again later.',
  });
  const spaRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Too many requests, please try again later.',
  });
  app.use(helmet());
  app.use(
    cors({
      origin: ['https://custom-crm-quoting-frontend.netlify.app', 'http://localhost:5173'],
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: [],
      credentials: true,
      maxAge: 86400,
      optionsSuccessStatus: 204,
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use('/api/quotes', quoteRateLimit);
  app.use('/api/quotes/:id/approve', approvalRateLimit);
  app.use('/api/auth/register', registrationRateLimit);
  app.use('/api/auth/resend-verification', registrationRateLimit);
  app.use('/api/auth/login', loginRateLimit);

  // Default-deny: every /api route needs a verified session unless it is
  // explicitly allow-listed above (health, register, verify, resend, login).
  app.use('/api', requireVerifiedApiAccess(db));

  app.get('/api/health', async (_request, response, next) => {
    try {
      db.prepare('SELECT 1').get();
      response.json({
        ok: true,
        mode: process.env.LLM_API_KEY ? 'live-llm' : 'demo',
        database: 'connected',
      });
    } catch (error) {
      next(new HttpError(503, 'Database unavailable.'));
    }
  });

  app.use('/api/auth', authRoutes(db));

  app.get('/api/usage', generalApiRateLimit, requireAuth(db), (request, response) => {
    const user = getAuthUser(request);
    if (!user) throw new HttpError(401, 'Unauthorized: Missing or invalid token.');
    const used = countQuotesSince(db, user.id, istanbulDayStartIso());
    response.json({
      used,
      limit: DAILY_QUOTE_LIMIT,
      remaining: Math.max(0, DAILY_QUOTE_LIMIT - used),
      resetsAt: istanbulNextDayStartIso(),
    });
  });

  app.post('/api/quotes', requireAuth(db), requireDailyQuoteQuota(db), quoteRateLimit, async (request, response, next) => {
    try {
      const input = validateQuoteRequest(request.body);
      const quote = await createQuote(db, llm, input, getAuthUser(request)?.id);
      response.status(201).json({ quote });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/quotes/:id', requireAuth(db), (request, response, next) => {
    try {
      const quoteId = typeof request.params.id === 'string' ? request.params.id : String(request.params.id);
      const quote = findQuote(db, quoteId);
      if (!quote) throw new HttpError(404, 'Quote not found.');
      response.json({ quote });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/quotes/:id/approve', requireAuth(db), approvalRateLimit, async (request, response, next) => {
    try {
      const body = request.body && typeof request.body === 'object'
        ? request.body as Record<string, unknown>
        : {};
      const approvedBy = typeof body.approvedBy === 'string' && body.approvedBy.trim()
        ? body.approvedBy.trim().slice(0, 80)
        : (getAuthUser(request)?.username ?? 'demo-reviewer');
      const quoteId = typeof request.params.id === 'string' ? request.params.id : String(request.params.id);
      const quote = await approveQuote(db, quoteId, approvedBy);
      response.json({ quote });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'API route not found.' });
  });

  const webDirectory = fileURLToPath(new URL('../../web/dist', import.meta.url));
  const webIndex = fileURLToPath(new URL('../../web/dist/index.html', import.meta.url));
  if (existsSync(webIndex)) {
    app.use(express.static(webDirectory));
    app.get('/*splat', spaRateLimit, (_request, response) => response.sendFile(webIndex));
  }

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      response.status(error.status).json({
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
      });
      return;
    }
    if (error instanceof AgentError) {
      response.status(502).json({ error: error.message });
      return;
    }
    console.error(error);
    response.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
