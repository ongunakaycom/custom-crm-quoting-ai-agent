import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { findQuote } from './db/repository.js';
import { AgentError, HttpError } from './errors.js';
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
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({ ok: true, mode: process.env.LLM_API_KEY ? 'live-llm' : 'demo' });
  });

  app.post('/api/quotes', async (request, response, next) => {
    try {
      const input = validateQuoteRequest(request.body);
      const quote = await createQuote(db, llm, input);
      response.status(201).json({ quote });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/quotes/:id', (request, response, next) => {
    try {
      const quote = findQuote(db, request.params.id);
      if (!quote) throw new HttpError(404, 'Quote not found.');
      response.json({ quote });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/quotes/:id/approve', async (request, response, next) => {
    try {
      const body = request.body && typeof request.body === 'object'
        ? request.body as Record<string, unknown>
        : {};
      const approvedBy = typeof body.approvedBy === 'string' && body.approvedBy.trim()
        ? body.approvedBy.trim().slice(0, 80)
        : 'demo-reviewer';
      const quote = await approveQuote(db, request.params.id, approvedBy);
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
    app.get('/*splat', (_request, response) => response.sendFile(webIndex));
  }

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      response.status(error.status).json({ error: error.message });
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
