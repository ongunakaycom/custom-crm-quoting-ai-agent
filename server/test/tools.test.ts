import { describe, expect, it } from 'vitest';
import { draftQuote } from '../src/tools.js';

describe('quote tools', () => {
  it('calculates authoritative prices and totals server-side', () => {
    const draft = draftQuote({
      customerId: 'acme',
      items: [
        { sku: 'PRO-SEAT', quantity: 20 },
        { sku: 'ONBOARDING', quantity: 1 },
      ],
      discountPercent: 5,
    });

    expect(draft.currency).toBe('USD');
    expect(draft.subtotalCents).toBe(173000);
    expect(draft.discountCents).toBe(8650);
    expect(draft.totalCents).toBe(164350);
    expect(draft.items[0]).toMatchObject({
      sku: 'PRO-SEAT',
      quantity: 20,
      unitPriceCents: 4900,
      lineTotalCents: 98000,
    });
  });

  it('rejects unknown SKUs and invalid quantities', () => {
    expect(() => draftQuote({
      customerId: 'acme',
      items: [{ sku: 'UNKNOWN', quantity: 1 }],
    })).toThrow('Unknown SKU');

    expect(() => draftQuote({
      customerId: 'acme',
      items: [{ sku: 'PRO-SEAT', quantity: 0 }],
    })).toThrow('Invalid quantity');
  });
});
