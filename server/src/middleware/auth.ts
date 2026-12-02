import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../errors.js';

export function requireAuth(request: Request, _response: Response, next: NextFunction) {
  const authHeader = request.headers.authorization;
  const expectedToken = process.env.REVIEWER_TOKEN || 'demo-reviewer-token';

  if (!authHeader || authHeader !== `Bearer ${expectedToken}`) {
    throw new HttpError(401, 'Unauthorized: Missing or invalid reviewer token.');
  }

  next();
}
