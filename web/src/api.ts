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
}

interface TokenResponse {
  token: string;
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

  const data = await response.json() as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}.`);
  }
  return data;
}

export function getHealth(): Promise<{ ok: boolean; mode: 'demo' | 'live-llm' }> {
  return request('/api/health');
}

export async function register(input: RegisterInput): Promise<TokenResponse> {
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
