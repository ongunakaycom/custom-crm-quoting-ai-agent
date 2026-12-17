import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from '../errors.js';
import { extractToken, getAuthUser, requireAuth } from '../middleware/auth.js';
import { sendNewVerifiedUserNotification, sendVerificationEmail, type VerificationDelivery } from './email.js';
import {
  loginUser,
  registerUserAsync,
  resendVerification,
  revokeSession,
  verifyEmailToken,
} from './service.js';

/** Validates email syntax in linear time without backtracking regexes. */
function isValidEmail(value: string): boolean {
  if (value.length > 254 || /\s/.test(value)) return false;
  const atIndex = value.indexOf('@');
  if (atIndex <= 0 || atIndex !== value.lastIndexOf('@')) return false;
  const domain = value.slice(atIndex + 1);
  if (domain.includes('..') || domain.endsWith('.')) return false;
  const dotIndex = domain.indexOf('.');
  return dotIndex > 0 && dotIndex < domain.length - 1;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Delivers a verification email without failing the request if the provider errors. */
async function deliverVerification(
  to: string,
  username: string,
  token: string,
): Promise<VerificationDelivery> {
  try {
    return await sendVerificationEmail({ to, username, token });
  } catch (error) {
    console.error('[auth] Could not send verification email:', error);
    return { delivered: false, provider: 'console' };
  }
}

export function authRoutes(db: DatabaseSync) {
  const router = Router();
  const verifyEmailRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many verification attempts. Please try again later.',
  });
  const sessionRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: 'Too many session requests. Please try again later.',
  });

  router.post('/register', async (request, response, next) => {
    try {
      const { email, username, password } = request.body ?? {};
      if (typeof email !== 'string' || !isValidEmail(email.trim())) {
        throw new HttpError(400, 'A valid email is required.');
      }
      if (
        typeof username !== 'string' ||
        username.length < 3 ||
        username.length > 30 ||
        /[^a-zA-Z0-9_-]/.test(username)
      ) {
        throw new HttpError(400, 'Username must be 3-30 alphanumeric characters, underscores, or hyphens.');
      }
      if (typeof password !== 'string' || password.length < 8) {
        throw new HttpError(400, 'Password must be at least 8 characters.');
      }

      const normalizedEmail = email.trim().toLowerCase();
      const registration = await registerUserAsync(db, {
        email: normalizedEmail,
        username: username.trim(),
        password,
      });
      const delivery = await deliverVerification(
        registration.email,
        registration.username,
        registration.verificationToken,
      );

      response.status(201).json({
        requiresVerification: true,
        email: registration.email,
        emailDelivered: delivery.delivered,
        ...(delivery.devVerificationUrl
          ? { devVerificationUrl: delivery.devVerificationUrl }
          : {}),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'USER_ALREADY_EXISTS' ||
          (error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE')
      ) {
        throw new HttpError(409, 'An account with this email or username already exists.');
      }
      next(error);
    }
  });

  router.post('/verify-email', verifyEmailRateLimit, async (request, response, next) => {
    try {
      const { token } = request.body ?? {};
      if (typeof token !== 'string' || token.trim().length === 0) {
        throw new HttpError(400, 'A verification token is required.');
      }

      const verified = verifyEmailToken(db, token.trim());

      // Notify the project owner, but never block or fail the user's verification.
      try {
        await sendNewVerifiedUserNotification({
          id: verified.user.id,
          email: verified.user.email,
          username: verified.user.username,
          verifiedAt: verified.verifiedAt,
        });
      } catch (error) {
        console.error('[auth] Could not notify admin about the new verified user:', error);
      }

      response.json({
        userId: verified.userId,
        token: verified.token,
        expiresAt: verified.expiresAt,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_VERIFICATION_TOKEN') {
        throw new HttpError(
          400,
          'This verification link is invalid or has expired. Request a new one and try again.',
          'INVALID_VERIFICATION_TOKEN',
        );
      }
      next(error);
    }
  });

  router.post('/resend-verification', async (request, response, next) => {
    try {
      const { emailOrUsername } = request.body ?? {};
      if (typeof emailOrUsername !== 'string' || emailOrUsername.trim().length === 0) {
        throw new HttpError(400, 'emailOrUsername is required.');
      }

      const pending = resendVerification(db, emailOrUsername.trim());
      let delivery: VerificationDelivery = { delivered: false, provider: 'console' };
      if (pending) {
        delivery = await deliverVerification(
          pending.email,
          pending.username,
          pending.verificationToken,
        );
      }

      response.json({
        ok: true,
        emailDelivered: delivery.delivered,
        ...(!isProduction() && delivery.devVerificationUrl
          ? { devVerificationUrl: delivery.devVerificationUrl }
          : {}),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (request, response, next) => {
    try {
      const { emailOrUsername, password } = request.body ?? {};
      if (typeof emailOrUsername !== 'string' || emailOrUsername.trim().length === 0) {
        throw new HttpError(400, 'emailOrUsername is required.');
      }
      if (typeof password !== 'string' || password.length === 0) {
        throw new HttpError(400, 'password is required.');
      }

      const { userId, token, expiresAt } = await loginUser(
        db,
        emailOrUsername.trim(),
        password,
      );

      response.json({ userId, token, expiresAt });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_CREDENTIALS') {
        throw new HttpError(401, 'Invalid email/username or password.');
      }
      if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') {
        throw new HttpError(
          403,
          'Please verify your email address before signing in. Check your inbox for the verification link.',
          'EMAIL_NOT_VERIFIED',
        );
      }
      next(error);
    }
  });

  router.post('/logout', sessionRateLimit, requireAuth(db), (request, response) => {
    const token = extractToken(request);
    if (token) revokeSession(db, token);
    response.json({ ok: true });
  });

  router.get('/me', sessionRateLimit, requireAuth(db), (request, response) => {
    response.json({ user: getAuthUser(request) });
  });

  return router;
}
