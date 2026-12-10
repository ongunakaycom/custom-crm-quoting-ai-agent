import nodemailer, { type Transporter } from 'nodemailer';
import { VERIFICATION_TTL_HOURS } from './service.js';

export interface VerificationEmailInput {
  to: string;
  username: string;
  token: string;
}

export interface VerificationDelivery {
  /** True when a provider accepted the email for delivery. */
  delivered: boolean;
  provider: 'gmail' | 'smtp' | 'resend' | 'console';
  /** Present in non-production environments when no provider is configured. */
  devVerificationUrl?: string;
}

const DEFAULT_APP_BASE_URL =
  process.env.NODE_ENV === 'production'
    ? 'https://custom-crm-quoting-frontend.netlify.app'
    : 'http://localhost:5173';
const DEFAULT_FROM = 'CRM Quoting Agent <onboarding@resend.dev>';

export function buildVerificationUrl(token: string): string {
  const base = (process.env.APP_BASE_URL || DEFAULT_APP_BASE_URL).replace(/\/+$/, '');
  return `${base}/?verify=${encodeURIComponent(token)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmail(username: string, verificationUrl: string): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(username);
  const subject = 'Verify your email to test the CRM Quoting Agent';
  const text = [
    `Hi ${username},`,
    '',
    'Confirm your email address to activate your CRM Quoting Agent demo account:',
    verificationUrl,
    '',
    `This link expires in ${VERIFICATION_TTL_HOURS} hours.`,
    'If you did not create this account, you can safely ignore this email.',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#f8fafc;font-family:Manrope,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="padding:22px 28px;border-bottom:1px solid #e2e8f0;">
        <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">◇ CRM Quoting Agent</span>
      </div>
      <div style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;">Confirm your email</h1>
        <p style="margin:0 0 16px;color:#475569;line-height:1.7;">Hi ${safeName}, click the button below to verify your email and unlock the interactive demo.</p>
        <p style="margin:0 0 24px;">
          <a href="${verificationUrl}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:8px;">Verify email &amp; start testing</a>
        </p>
        <p style="margin:0 0 12px;color:#475569;font-size:13px;line-height:1.6;">Or paste this link into your browser:</p>
        <p style="margin:0 0 24px;word-break:break-all;font-family:'DM Mono',monospace;font-size:12px;color:#1d4ed8;">${verificationUrl}</p>
        <p style="margin:0;color:#64748b;font-size:12px;line-height:1.6;">This link expires in ${VERIFICATION_TTL_HOURS} hours. If you did not create this account, you can safely ignore this email.</p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, html, text };
}

// ---------------------------------------------------------------------------
// Gmail API (Google Workspace) — OAuth2 refresh-token flow
// ---------------------------------------------------------------------------

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let cachedGoogleToken: CachedToken | null = null;

function hasGoogleConfig(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN,
  );
}async function getGoogleAccessToken(): Promise<string> {
  if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) {
    return cachedGoogleToken.accessToken;
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Google OAuth token exchange failed (${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in?: number };
  cachedGoogleToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

function buildRawMimeMessage(from: string, to: string, subject: string, html: string): string {
  const body = Buffer.from(html, 'utf8')
    .toString('base64')
    .replace(/(.{76})/g, '$1\r\n');
  const message = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    body,
  ].join('\r\n');
  return Buffer.from(message, 'utf8').toString('base64url');
}

async function sendViaGmailApi(to: string, subject: string, html: string): Promise<void> {
  const from = process.env.EMAIL_FROM;
  if (!from) {
    throw new Error(
      'EMAIL_FROM must be set to the Gmail/Workspace sender address when using the Gmail API.',
    );
  }

  const accessToken = await getGoogleAccessToken();
  const raw = buildRawMimeMessage(from, to, subject, html);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Gmail API rejected the verification email (${response.status}): ${detail.slice(0, 300)}`);
  }
}

// ---------------------------------------------------------------------------
// Gmail SMTP (app password) — the simplest Workspace setup
// ---------------------------------------------------------------------------

let smtpTransporter: Transporter | null = null;

function hasSmtpConfig(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getSmtpTransporter(): Transporter {
  if (smtpTransporter) return smtpTransporter;

  const port = Number(process.env.SMTP_PORT || 465);
  smtpTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 20_000,
    auth: {
      user: process.env.SMTP_USER!,
      pass: process.env.SMTP_PASS!,
    },
  });

  return smtpTransporter;
}

async function sendViaSmtp(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<void> {
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  await getSmtpTransporter().sendMail({ from, to, subject, html, text });
}

// ---------------------------------------------------------------------------
// Resend API
// ---------------------------------------------------------------------------

async function sendViaResend(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [to],
      subject,
      html,
      text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Resend rejected the verification email (${response.status}): ${detail.slice(0, 300)}`);
  }
}

/**
 * Sends the verification email.
 *
 * Provider precedence:
 *   1. Gmail API (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET + GOOGLE_REFRESH_TOKEN)
 *   2. Gmail/Workspace SMTP (SMTP_USER + SMTP_PASS app password)
 *   3. Resend (RESEND_API_KEY)
 *   4. Console fallback (logs the link; returned for local/demo use)
 */

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

async function deliverEmail(payload: EmailPayload): Promise<{ delivered: boolean; provider: VerificationDelivery['provider'] }> {
  if (hasGoogleConfig()) {
    await sendViaGmailApi(payload.to, payload.subject, payload.html);
    return { delivered: true, provider: 'gmail' };
  }

  if (hasSmtpConfig()) {
    await sendViaSmtp(payload.to, payload.subject, payload.html, payload.text);
    return { delivered: true, provider: 'smtp' };
  }

  if (process.env.RESEND_API_KEY) {
    await sendViaResend(payload.to, payload.subject, payload.html, payload.text);
    return { delivered: true, provider: 'resend' };
  }

  console.log(`[auth] No email provider configured. Would send "${payload.subject}" to ${payload.to}.`);
  return { delivered: false, provider: 'console' };
}

export async function sendVerificationEmail(
  input: VerificationEmailInput,
): Promise<VerificationDelivery> {
  const verificationUrl = buildVerificationUrl(input.token);
  const { subject, html, text } = renderEmail(input.username, verificationUrl);
  const delivery = await deliverEmail({ to: input.to, subject, html, text });

  return {
    ...delivery,
    ...(delivery.provider === 'console' && process.env.NODE_ENV !== 'production'
      ? { devVerificationUrl: verificationUrl }
      : {}),
  };
}

export interface NewVerifiedUserInput {
  id: string;
  email: string;
  username: string;
  verifiedAt: string;
}

function adminRecipients(): string[] {
  return (process.env.ADMIN_NOTIFICATION_EMAIL || 'info@ongunakay.com')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Notifies the project owner that a new user finished email verification.
 * Failure here must never block the user's verification, so callers swallow errors.
 */
export async function sendNewVerifiedUserNotification(
  input: NewVerifiedUserInput,
): Promise<VerificationDelivery[]> {
  const safeName = escapeHtml(input.username);
  const safeEmail = escapeHtml(input.email);
  const subject = `New verified demo user: ${input.username}`;
  const dashboardUrl = (process.env.APP_BASE_URL || DEFAULT_APP_BASE_URL).replace(/\/+$/, '');
  const text = [
    'A new user verified their email and can now test the CRM Quoting Agent.',
    '',
    `Username: ${input.username}`,
    `Email: ${input.email}`,
    `User ID: ${input.id}`,
    `Verified at: ${input.verifiedAt}`,
  ].join('\n');
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#f8fafc;font-family:Manrope,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="padding:22px 28px;border-bottom:1px solid #e2e8f0;">
        <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">◇ CRM Quoting Agent</span>
      </div>
      <div style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;">New verified user</h1>
        <p style="margin:0 0 18px;color:#475569;line-height:1.7;">A new user verified their email and can now test the demo.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:8px 0;color:#64748b;">Username</td><td style="padding:8px 0;text-align:right;font-weight:700;">${safeName}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;border-top:1px solid #e2e8f0;">Email</td><td style="padding:8px 0;text-align:right;border-top:1px solid #e2e8f0;">${safeEmail}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;border-top:1px solid #e2e8f0;">User ID</td><td style="padding:8px 0;text-align:right;font-family:'DM Mono',monospace;font-size:12px;border-top:1px solid #e2e8f0;">${escapeHtml(input.id)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;border-top:1px solid #e2e8f0;">Verified at</td><td style="padding:8px 0;text-align:right;border-top:1px solid #e2e8f0;">${escapeHtml(input.verifiedAt)}</td></tr>
        </table>
        <p style="margin:22px 0 0;">
          <a href="${dashboardUrl}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:8px;">Open the demo</a>
        </p>
      </div>
    </div>
  </body>
</html>`;

  const results: VerificationDelivery[] = [];
  for (const to of adminRecipients()) {
    results.push(await deliverEmail({ to, subject, html, text }));
  }
  return results;
}

