import { useEffect, useState } from 'react';
import { approveQuote, createQuote, getHealth } from './api';
import { QuoteForm } from './components/QuoteForm';
import { QuotePreview } from './components/QuotePreview';
import { TracePanel } from './components/TracePanel';
import type { Quote } from './types';
import './styles.css';

export default function App() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'demo' | 'live-llm'>('demo');

  useEffect(() => {
    getHealth().then((health) => setMode(health.mode)).catch(() => setMode('demo'));
  }, []);

  async function handleCreateQuote(request: string, customerId: string) {
    setLoading(true);
    setError('');
    try {
      const result = await createQuote(request, customerId);
      setQuote(result.quote);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create the quote.');
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove() {
    if (!quote) return;
    setApproving(true);
    setError('');
    try {
      const result = await approveQuote(quote.id);
      setQuote(result.quote);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to approve the quote.');
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CRM Quoting Agent home">
          <span className="brand-mark" aria-hidden="true">◇</span>
          <span>CRM Quoting Agent</span>
        </a>
        <div className="topbar-meta">
          <span className="demo-pill"><span /> {mode === 'live-llm' ? 'Live LLM' : 'Demo mode'}</span>
          <a href="https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent" target="_blank" rel="noreferrer">
            Architecture case study ↗
          </a>
        </div>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">Human-in-the-loop · Tool-calling MVP</p>
          <h1>From sales request to <span>review-ready quote.</span></h1>
          <p className="hero-copy">
            An agent reads pricing and customer context, drafts line items, and stops at a mandatory human approval gate before any CRM write-back.
          </p>
          <div className="flow-strip" aria-label="Quote workflow">
            <span>Request</span><i>→</i><span>Tools</span><i>→</i><span>Draft</span><i>→</i><span>Human approval</span><i>→</i><span>CRM sync</span>
          </div>
        </section>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <div className="workspace">
          <QuoteForm loading={loading} onSubmit={handleCreateQuote} />
          <div className="result-column">
            <QuotePreview quote={quote} approving={approving} onApprove={handleApprove} />
            <TracePanel events={quote?.events || []} />
          </div>
        </div>
      </main>

      <footer>
        <span>Node.js · TypeScript · React · SQLite</span>
        <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent" target="_blank" rel="noreferrer">View source on GitHub ↗</a>
      </footer>
    </div>
  );
}
