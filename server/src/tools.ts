import { AgentError } from './errors.js';

interface PricingRule {
  sku: string;
  name: string;
  unitPriceCents: number;
  description: string;
}

interface CustomerHistory {
  customerId: string;
  name: string;
  segment: string;
  openQuotes: number;
  lifetimeValueCents: number;
  preferredSkus: string[];
}

const pricingRules: PricingRule[] = [
  {
    sku: 'PRO-SEAT',
    name: 'Pro workspace seat',
    unitPriceCents: 4900,
    description: 'Per-seat monthly workspace access.',
  },
  {
    sku: 'ONBOARDING',
    name: 'Guided onboarding',
    unitPriceCents: 75000,
    description: 'One-time setup, migration, and team training.',
  },
  {
    sku: 'SUPPORT',
    name: 'Priority support',
    unitPriceCents: 19900,
    description: 'Monthly priority support plan.',
  },
];

const customerHistories: Record<string, CustomerHistory> = {
  acme: {
    customerId: 'acme',
    name: 'Acme Co.',
    segment: 'SMB',
    openQuotes: 1,
    lifetimeValueCents: 245000,
    preferredSkus: ['PRO-SEAT', 'ONBOARDING'],
  },
  northstar: {
    customerId: 'northstar',
    name: 'Northstar Labs',
    segment: 'Growth',
    openQuotes: 0,
    lifetimeValueCents: 980000,
    preferredSkus: ['PRO-SEAT', 'SUPPORT'],
  },
};

export const toolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'get_pricing_rules',
      description: 'Read the authoritative product catalog and unit prices before drafting a quote.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_crm_customer_history',
      description: 'Read customer context from the mock CRM to personalize the quote.',
      parameters: {
        type: 'object',
        properties: {
          customerId: { type: 'string', description: 'Stable mock CRM customer identifier.' },
        },
        required: ['customerId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_quote_line_items',
      description: 'Create a review-ready quote draft. Prices are always calculated server-side.',
      parameters: {
        type: 'object',
        properties: {
          customerId: { type: 'string' },
          items: {
            type: 'array',
            minItems: 1,
            maxItems: 10,
            items: {
              type: 'object',
              properties: {
                sku: { type: 'string' },
                quantity: { type: 'integer', minimum: 1, maximum: 10000 },
              },
              required: ['sku', 'quantity'],
              additionalProperties: false,
            },
          },
          discountPercent: { type: 'number', minimum: 0, maximum: 15 },
        },
        required: ['customerId', 'items'],
        additionalProperties: false,
      },
    },
  },
];

export function getCustomer(customerId: string): CustomerHistory {
  const normalized = customerId.trim().toLocaleLowerCase();
  const customer = customerHistories[normalized];
  if (!customer) {
    throw new AgentError(`Unknown demo customer: ${customerId}`);
  }
  return customer;
}

export function resolveCustomer(customerId: string | undefined, request: string): CustomerHistory {
  const explicit = customerId?.trim().toLocaleLowerCase();
  if (explicit) return getCustomer(explicit);

  if (request.toLocaleLowerCase().includes('northstar')) return getCustomer('northstar');
  return getCustomer('acme');
}

export function getPricingRules(): PricingRule[] {
  return pricingRules.map((rule) => ({ ...rule }));
}

export function draftQuote(args: Record<string, unknown>) {
  const customerId = typeof args.customerId === 'string' ? args.customerId : '';
  getCustomer(customerId);

  if (!Array.isArray(args.items) || args.items.length === 0 || args.items.length > 10) {
    throw new AgentError('draft_quote_line_items requires between 1 and 10 items.');
  }

  const discountPercent = typeof args.discountPercent === 'number' ? args.discountPercent : 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 15) {
    throw new AgentError('discountPercent must be between 0 and 15.');
  }

  const items = args.items.map((rawItem) => {
    if (!rawItem || typeof rawItem !== 'object') {
      throw new AgentError('Each quote item must be an object.');
    }

    const item = rawItem as Record<string, unknown>;
    const rule = pricingRules.find((candidate) => candidate.sku === item.sku);
    if (!rule) {
      throw new AgentError(`Unknown SKU: ${String(item.sku)}`);
    }
    if (!Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 10000) {
      throw new AgentError(`Invalid quantity for ${rule.sku}.`);
    }

    const quantity = Number(item.quantity);
    return {
      sku: rule.sku,
      name: rule.name,
      quantity,
      unitPriceCents: rule.unitPriceCents,
      lineTotalCents: rule.unitPriceCents * quantity,
    };
  });

  const subtotalCents = items.reduce((total, item) => total + item.lineTotalCents, 0);
  const discountCents = Math.round(subtotalCents * discountPercent / 100);

  return {
    currency: 'USD',
    items,
    subtotalCents,
    discountCents,
    totalCents: subtotalCents - discountCents,
  };
}

export function executeTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'get_pricing_rules':
      return { rules: getPricingRules() };
    case 'check_crm_customer_history':
      return { customer: getCustomer(typeof args.customerId === 'string' ? args.customerId : '') };
    case 'draft_quote_line_items':
      return { draft: draftQuote(args) };
    default:
      throw new AgentError(`Unknown tool: ${name}`);
  }
}
