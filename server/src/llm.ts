import { AgentError } from './errors.js';
import { getCustomer, resolveCustomer, toolDefinitions } from './tools.js';
import type { ChatMessage, LlmClient, LlmResponse, ToolCall } from './types.js';

function mockDraftArguments(request: string, customerId: string): Record<string, unknown> {
  const normalized = request.toLocaleLowerCase();
  const seatMatch = normalized.match(/(\d+)\s*(?:pro\s*)?seats?/);
  const quantity = seatMatch ? Number(seatMatch[1]) : 10;
  const items = [{ sku: 'PRO-SEAT', quantity }];

  if (normalized.includes('onboarding') || normalized.includes('migration')) {
    items.push({ sku: 'ONBOARDING', quantity: 1 });
  }
  if (normalized.includes('support')) {
    items.push({ sku: 'SUPPORT', quantity: 1 });
  }

  return {
    customerId,
    items,
    discountPercent: getCustomer(customerId).openQuotes > 0 ? 5 : 0,
  };
}

export class DemoLlmClient implements LlmClient {
  async complete(messages: ChatMessage[]): Promise<LlmResponse> {
    const request = messages.find((message) => message.role === 'user')?.content || '';
    const customer = resolveCustomer(undefined, request);
    const calledTools = new Set(
      messages.filter((message) => message.role === 'tool').map((message) => message.name),
    );

    let name: string;
    let args: Record<string, unknown> = {};

    if (!calledTools.has('get_pricing_rules')) {
      name = 'get_pricing_rules';
    } else if (!calledTools.has('check_crm_customer_history')) {
      name = 'check_crm_customer_history';
      args = { customerId: customer.customerId };
    } else if (!calledTools.has('draft_quote_line_items')) {
      name = 'draft_quote_line_items';
      args = mockDraftArguments(request, customer.customerId);
    } else {
      return {
        content: 'The quote draft is ready for human review. No CRM write-back has occurred.',
        toolCalls: [],
      };
    }

    return {
      content: null,
      toolCalls: [{ id: crypto.randomUUID(), name, arguments: args }],
    };
  }
}

interface OpenAIResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      extra_content?: unknown;
      tool_calls?: Array<{
        id: string;
        function: { name: string; arguments: string };
        extra_content?: unknown;
      }>;
    };
  }>;
}

function toWireMessages(messages: ChatMessage[]) {
  return messages.map((message) => {
    if (message.role === 'assistant') {
      return {
        role: message.role,
        content: message.content,
        tool_calls: message.toolCalls?.map((call) => ({
          id: call.id,
          type: 'function',
          function: {
            name: call.name,
            arguments: JSON.stringify(call.arguments),
          },
          ...(call.extraContent !== undefined ? { extra_content: call.extraContent } : {}),
        })),
        ...(message.extraContent !== undefined ? { extra_content: message.extraContent } : {}),
      };
    }
    if (message.role === 'tool') {
      return {
        role: message.role,
        tool_call_id: message.toolCallId,
        name: message.name,
        content: message.content,
      };
    }
    return { role: message.role, content: message.content };
  });
}

export class OpenAICompatibleClient implements LlmClient {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly model: string,
  ) {}

  async complete(messages: ChatMessage[], tools: unknown[]): Promise<LlmResponse> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        messages: toWireMessages(messages),
        tools,
        tool_choice: 'auto',
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new AgentError(`LLM request failed (${response.status}): ${detail.slice(0, 500)}`);
    }

    const data = await response.json() as OpenAIResponse;
    const message = data.choices?.[0]?.message;
    if (!message) throw new AgentError('LLM response did not contain a message.');

    const toolCalls: ToolCall[] = (message.tool_calls || []).map((call) => {
      let args: Record<string, unknown>;
      try {
        args = JSON.parse(call.function.arguments) as Record<string, unknown>;
      } catch {
        throw new AgentError(`Invalid JSON arguments for tool ${call.function.name}.`);
      }
      return { id: call.id, name: call.function.name, arguments: args, extraContent: call.extra_content };
    });

    return { content: message.content ?? null, toolCalls, extraContent: message.extra_content };
  }
}

export function createLlmClient(): LlmClient {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey) return new DemoLlmClient();

  return new OpenAICompatibleClient(
    apiKey,
    process.env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1',
    process.env.LLM_MODEL?.trim() || 'gpt-4o-mini',
  );
}

export { toolDefinitions };
