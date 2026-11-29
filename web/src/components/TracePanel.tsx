import type { QuoteEvent } from '../types';

interface TracePanelProps {
  events: QuoteEvent[];
}

const eventLabels: Record<string, string> = {
  'quote.created': 'Quote created',
  'llm.prompt': 'LLM prompt',
  'tool.called': 'Tool call',
  'quote.pending_approval': 'Pending approval',
  'quote.approved': 'Human approval',
  'quote.status_changed': 'Status transition',
  'crm.synced': 'CRM write-back',
};

function eventDetail(event: QuoteEvent): string {
  const payload = event.payload as Record<string, unknown> | null;
  if (!payload) return '';
  if (event.type === 'tool.called') return String(payload.name || '');
  if (event.type === 'llm.prompt') return `round ${String(payload.round)}`;
  if (event.type === 'quote.approved') return String(payload.approvedBy || '');
  if (event.type === 'crm.synced') return String(payload.externalId || '');
  if (event.type === 'quote.status_changed') return `${String(payload.from)} → ${String(payload.to)}`;
  if (event.type === 'quote.pending_approval') return 'No external write yet';
  return '';
}

export function TracePanel({ events }: TracePanelProps) {
  return (
    <section className="panel trace-panel" aria-labelledby="trace-title">
      <div className="panel-heading">
        <span className="panel-index">03</span>
        <div>
          <p className="eyebrow">Observability</p>
          <h2 id="trace-title">Event trace</h2>
        </div>
        <span className="event-count">{events.length} events</span>
      </div>

      <div className="trace-log" aria-live="polite">
        {events.length === 0 ? (
          <p className="trace-empty">Prompts, tool calls, approvals, and CRM events will appear here.</p>
        ) : (
          events.map((event) => (
            <div className="trace-row" key={event.id}>
              <time dateTime={event.createdAt}>
                {new Date(event.createdAt).toLocaleTimeString('en-US', { hour12: false })}
              </time>
              <span className={`event-marker event-${event.type.replaceAll('.', '-')}`} aria-hidden="true" />
              <div>
                <strong>{eventLabels[event.type] || event.type}</strong>
                <span>{eventDetail(event)}</span>
              </div>
              <code>{event.type}</code>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
