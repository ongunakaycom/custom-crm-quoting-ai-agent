import { useEffect, useState, type FormEvent } from 'react';
import { approveQuote, createQuote, getHealth, setReviewerToken } from './api';
import { QuoteForm } from './components/QuoteForm';
import { QuotePreview } from './components/QuotePreview';
import { TracePanel } from './components/TracePanel';
import type { Quote } from './types';
import './styles.css';

const DEFAULT_TOKEN = 'demo-reviewer-token';

function LoginForm({ onLogin }: { onLogin: (token: string) => void }) {
  const [token, setToken] = useState(DEFAULT_TOKEN);
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    onLogin(token.trim());
  }

  return (
    <section className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CRM Quoting Agent home">
          <span className="brand-mark" aria-hidden="true">◇</span>
          <span>CRM Quoting Agent</span>
        </a>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">Human-in-the-loop · Tool-calling MVP</p>
          <h1>From sales request to <span>review-ready quote.</span></h1>
          <p className="hero-copy">
            An agent reads pricing and customer context, drafts line items, and stops at a mandatory human approval gate before any CRM write-back.
          </p>
        </section>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <section className="panel login-panel" aria-labelledby="login-title">
          <div className="panel-heading">
            <span className="panel-index">00</span>
            <div>
              <p className="eyebrow">Reviewer access</p>
              <h2 id="login-title">Sign in</h2>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="login-form">
            <label className="field-label" htmlFor="reviewer-token">Reviewer token</label>
            <input
              id="reviewer-token"
              className="field-control"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Enter reviewer token"
              required
            />
            <div className="form-footer">
              <span className="field-hint">Default: demo-reviewer-token</span>
              <button className="primary-button" type="submit">
                Sign in
              </button>
            </div>
          </form>
        </section>
      </main>

      <footer>
        <span>Node.js · TypeScript · React · SQLite</span>
      </footer>
    </section>
  );
}

export default function App() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'demo' | 'live-llm'>('demo');
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    getHealth().then((health) => setMode(health.mode)).catch(() => setMode('demo'));
  }, []);

  function handleLogin(loginToken: string) {
    setReviewerToken(loginToken);
    setAuthenticated(true);
    setError('');
  }

  function handleLogout() {
    setAuthenticated(false);
    setQuote(null);
    setError('');
  }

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
      const message = cause instanceof Error ? cause.message : 'Unable to approve the quote.';
      if (message.includes('401')) {
        handleLogout();
      }
      setError(message);
    } finally {
      setApproving(false);
    }
  }

  if (!authenticated) {
    return <LoginForm onLogin={handleLogin} />;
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
          <button className="signout-button" type="button" onClick={handleLogout}>
            Sign out
          </button>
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
