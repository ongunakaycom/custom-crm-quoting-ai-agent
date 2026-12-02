import type { Quote } from './types';

const API_BASE = import.meta.env.VITE_API_URL || '';
let reviewerToken = import.meta.env.VITE_REVIEWER_TOKEN || 'demo-reviewer-token';

export function setReviewerToken(token: string) {
  reviewerToken = token;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${reviewerToken}`,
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

export function createQuote(requestText: string, customerId: string): Promise<{ quote: Quote }> {
  return request('/api/quotes', {
    method: 'POST',
    body: JSON.stringify({ request: requestText, customerId }),
  });
}

export function approveQuote(quoteId: string): Promise<{ quote: Quote }> {
  return request(`/api/quotes/${encodeURIComponent(quoteId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({ approvedBy: 'demo-reviewer' }),
  });
}
