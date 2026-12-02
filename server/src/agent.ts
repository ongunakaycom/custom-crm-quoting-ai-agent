import { AgentError } from './errors.js';
import { executeTool, toolDefinitions } from './tools.js';
import type { AgentTraceEvent, ChatMessage, LlmClient, QuoteDraft } from './types.js';

const systemPrompt = `You are a CRM quoting agent.
Use the available tools to read pricing rules, inspect customer history, and draft quote line items.
Never approve a quote and never write to the CRM. A human reviewer must approve every draft.
Keep the final response concise and do not invent prices.`;

export async function runQuoteAgent(
  request: string,
  customerId: string,
  llm: LlmClient,
): Promise<{ draft: QuoteDraft; trace: AgentTraceEvent[] }> {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `Customer ID: ${customerId}\nSales request: ${request}\nPrepare a quote draft for human approval.`,
    },
  ];
  const trace: AgentTraceEvent[] = [];
  let draft: QuoteDraft | undefined;

  for (let round = 0; round < 6; round += 1) {
    trace.push({ type: 'llm.prompt', payload: { round, messages } });
    const response = await llm.complete(messages, toolDefinitions);

    if (response.toolCalls.length === 0) {
      if (!draft) throw new AgentError('The agent stopped without creating a quote draft.');
      return { draft, trace };
    }

    messages.push({
      role: 'assistant',
      content: response.content,
      toolCalls: response.toolCalls,
      extraContent: response.extraContent,
    });

    for (const call of response.toolCalls) {
      const result = executeTool(call.name, call.arguments);
      trace.push({
        type: 'tool.called',
        payload: { name: call.name, arguments: call.arguments, result },
      });
      messages.push({
        role: 'tool',
        name: call.name,
        toolCallId: call.id,
        content: JSON.stringify(result),
      });

      if (call.name === 'draft_quote_line_items') {
        draft = (result as { draft: QuoteDraft }).draft;
      }
    }
  }

  throw new AgentError('The agent exceeded the tool-calling round limit.');
}
