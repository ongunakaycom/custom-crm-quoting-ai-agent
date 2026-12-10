import type { Quote } from './types';

const API_BASE = import.meta.env.VITE_API_URL || '';
const AUTH_TOKEN_KEY = 'crm_quote_auth_token';

export function setAuthToken(token: string) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

interface RegisterInput {
  email: string;
  username: string;
  password: string;
}

interface LoginInput {
  emailOrUsername: string;
  password: string;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  emailVerified?: boolean;
}

export interface TokenResponse {
  token: string;
}

export interface RegisterResponse {
  requiresVerification: true;
  email: string;
  emailDelivered: boolean;
  devVerificationUrl?: string;
}

export interface ResendVerificationResponse {
  ok: true;
  emailDelivered: boolean;
  devVerificationUrl?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options?.headers,
  };
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  const raw = await response.text();
  let data: (T & { error?: string; code?: string }) | { error?: string; code?: string } = {};
  if (raw) {
    try {
      data = JSON.parse(raw) as T & { error?: string; code?: string };
    } catch {
      data = { error: raw };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${response.status}.`,
      response.status,
      data.code,
    );
  }

  return data as T;
}

export function getHealth(): Promise<{ ok: boolean; mode: 'demo' | 'live-llm' }> {
  return request('/api/health');
}

export async function register(input: RegisterInput): Promise<RegisterResponse> {
  return request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function login(input: LoginInput): Promise<TokenResponse> {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function verifyEmail(token: string): Promise<TokenResponse> {
  return request('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function resendVerification(
  emailOrUsername: string,
): Promise<ResendVerificationResponse> {
  return request('/api/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ emailOrUsername }),
  });
}

export async function logout(): Promise<void> {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } catch {
    // Best-effort server revocation; always clear local state.
  }
  clearAuthToken();
}

export async function getMe(): Promise<AuthUser> {
  const data = await request<{ user: AuthUser }>('/api/auth/me');
  return data.user;
}

export interface QuoteUsage {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

export function getUsage(): Promise<QuoteUsage> {
  return request('/api/usage');
}

export function createQuote(requestText: string, customerId: string): Promise<{ quote: Quote }> {
  return request('/api/quotes', {
    method: 'POST',
    body: JSON.stringify({ request: requestText, customerId }),
  });
}

export function approveQuote(
  quoteId: string,
  approvedBy: string,
): Promise<{ quote: Quote }> {
  return request(`/api/quotes/${encodeURIComponent(quoteId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({ approvedBy }),
  });
}
