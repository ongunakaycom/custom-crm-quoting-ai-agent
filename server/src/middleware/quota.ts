import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from '../errors.js';
import { countQuotesSince } from '../db/repository.js';
import { getAuthUser } from './auth.js';

export const DAILY_QUOTE_LIMIT = 3;

/**
 * Turkey stays on UTC+3 year-round, so Istanbul day boundaries are exactly
 * 24 hours apart and a fixed offset is safe.
 */
export function istanbulDayStartIso(now = new Date()): string {
  const date = now.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
  return `${date}T00:00:00+03:00`;
}

export function istanbulNextDayStartIso(now = new Date()): string {
  return new Date(Date.parse(istanbulDayStartIso(now)) + 24 * 60 * 60 * 1000).toISOString();
}

export function requireDailyQuoteQuota(db: DatabaseSync) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const user = getAuthUser(request);
    if (!user) {
      throw new HttpError(401, 'Unauthorized: Missing or invalid token.');
    }

    const used = countQuotesSince(db, user.id, istanbulDayStartIso());
    if (used >= DAILY_QUOTE_LIMIT) {
      throw new HttpError(
        429,
        `Daily quote limit reached (${DAILY_QUOTE_LIMIT} per day). Your allowance resets at midnight Europe/Istanbul.`,
      );
    }

    next();
  };
}
