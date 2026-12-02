import { useEffect, useState, type FormEvent } from 'react';
import {
  approveQuote,
  createQuote,
  getHealth,
  getMe,
  login,
  logout,
  register,
  setAuthToken,
  clearAuthToken,
  getAuthToken,
  type AuthUser,
} from './api';
import { QuoteForm } from './components/QuoteForm';
import { QuotePreview } from './components/QuotePreview';
import { TracePanel } from './components/TracePanel';
import type { Quote } from './types';
import './styles.css';

type View = 'login' | 'register';

interface AuthState {
  token: string;
  user: AuthUser;
}

const DEFAULT_VIEW: View = 'login';

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
}

function LoginForm({ onSubmit }: { onSubmit: (input: { emailOrUsername: string; password: string }) => void }) {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    onSubmit({ emailOrUsername: emailOrUsername.trim(), password });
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
          <p className="eyebrow">Reviewer access · Human-in-the-loop approval</p>
          <h1>Sign in to <span>draft quotes.</span></h1>
          <p className="hero-copy">
            Sign in to draft quotes, review line items, and approve CRM write-back. Every action is audited under your reviewer identity.
          </p>
        </section>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <section className="panel login-panel" aria-labelledby="login-title">
          <div className="panel-heading">
            <span className="panel-index">00</span>
            <div>
              <p className="eyebrow">Reviewer access</p>
              <h2 id="login-title">Reviewer sign in</h2>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="login-form">
            <label className="field-label" htmlFor="email-or-username">Reviewer email or username</label>
            <input
              id="email-or-username"
              className="field-control"
              type="text"
              value={emailOrUsername}
              onChange={(event) => setEmailOrUsername(event.target.value)}
              placeholder="reviewer@acme.co or reviewer-1"
              required
            />
            <label className="field-label" htmlFor="password">Reviewer password</label>
            <input
              id="password"
              className="field-control"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your reviewer password"
              required
            />
            <div className="form-footer">
              <span className="field-hint">New reviewer?{' '}
                <button type="button" className="link-button" onClick={() => {}}>Create reviewer account</button>
              </span>
              <button className="primary-button" type="submit">
                Sign in to dashboard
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

function RegisterForm({ onSubmit }: { onSubmit: (input: { email: string; username: string; password: string }) => void }) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    onSubmit({ email: email.trim(), username: username.trim(), password });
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
          <p className="eyebrow">Reviewer access · Human-in-the-loop approval</p>
          <h1>Create your <span>reviewer account.</span></h1>
          <p className="hero-copy">
            Register once to draft quotes, approve line items, and sync approved quotes to the CRM under your identity.
          </p>
        </section>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <section className="panel login-panel" aria-labelledby="register-title">
          <div className="panel-heading">
            <span className="panel-index">00</span>
            <div>
              <p className="eyebrow">Reviewer access</p>
              <h2 id="register-title">Create reviewer account</h2>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="login-form">
            <label className="field-label" htmlFor="email">Work email</label>
            <input
              id="email"
              className="field-control"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="reviewer@acme.co"
              required
            />
            <label className="field-label" htmlFor="username">Reviewer username</label>
            <input
              id="username"
              className="field-control"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="reviewer-1"
              required
            />
            <label className="field-label" htmlFor="register-password">Reviewer password</label>
            <input
              id="register-password"
              className="field-control"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a strong password"
              required
            />
            <div className="form-footer">
              <span className="field-hint">Already registered?{' '}
                <button type="button" className="link-button" onClick={() => {}}>Sign in</button>
              </span>
              <button className="primary-button" type="submit">
                Create account & sign in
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
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [view, setView] = useState<View>(DEFAULT_VIEW);

  useEffect(() => {
    getHealth().then((health) => setMode(health.mode)).catch(() => setMode('demo'));

    const token = getAuthToken();
    if (token) {
      getMe()
        .then((user) => setAuth({ token, user }))
        .catch(() => {
          clearAuthToken();
        });
    }
  }, []);

  function handleLogin(input: { emailOrUsername: string; password: string }) {
    setError('');
    login(input)
      .then(({ token }) => {
        setAuthToken(token);
        return getMe();
      })
      .then((user) => {
        setAuth({ token: getAuthToken()!, user });
        setView(DEFAULT_VIEW);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
      });
  }

  function handleRegister(input: { email: string; username: string; password: string }) {
    setError('');
    register(input)
      .then(() =>
        login({ emailOrUsername: input.username, password: input.password }),
      )
      .then(({ token }) => {
        setAuthToken(token);
        return getMe();
      })
      .then((user) => {
        setAuth({ token: getAuthToken()!, user });
        setView(DEFAULT_VIEW);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Unable to create account.');
      });
  }

  async function handleLogout() {
    setError('');
    try {
      await logout();
    } catch {
      // Ignore network errors during logout; local state is cleared regardless.
    }
    clearAuthToken();
    setAuth(null);
    setQuote(null);
    setView(DEFAULT_VIEW);
  }

  async function handleCreateQuote(request: string, customerId: string) {
    setLoading(true);
    setError('');
    try {
      const result = await createQuote(request, customerId);
      setQuote(result.quote);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unable to create the quote.';
      if (message.includes('401')) {
        handleLogout();
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove() {
    if (!quote || !auth) return;
    setApproving(true);
    setError('');
    try {
      const result = await approveQuote(quote.id, auth.user.username);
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

  if (!auth) {
    const linkAction = view === 'login' ? () => setView('register') : () => setView('login');
    const linkLabel = view === 'login' ? 'Create reviewer account' : 'Sign in';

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
            <p className="eyebrow">Reviewer access · Human-in-the-loop approval</p>
            <h1>
              {view === 'login' ? 'Sign in to draft quotes.' : 'Create your reviewer account.'}
            </h1>
            <p className="hero-copy">
              {view === 'login'
                ? 'Sign in to draft quotes, review line items, and approve CRM write-back. Every action is audited under your reviewer identity.'
                : 'Register once to draft quotes, approve line items, and sync approved quotes to the CRM under your identity.'}
            </p>
          </section>

          {error && <div className="error-banner" role="alert">{error}</div>}

          <section className="panel login-panel" aria-labelledby="auth-title">
            <div className="panel-heading">
              <span className="panel-index">00</span>
              <div>
                <p className="eyebrow">Reviewer access</p>
                <h2 id="auth-title">{view === 'login' ? 'Reviewer sign in' : 'Create reviewer account'}</h2>
              </div>
            </div>
            {view === 'login' ? <LoginForm onSubmit={handleLogin} /> : <RegisterForm onSubmit={handleRegister} />}
            <div className="form-footer">
              <span className="field-hint">
                {view === 'login' ? 'New reviewer?' : 'Already registered?'} {' '}
                <button type="button" className="link-button" onClick={linkAction}>
                  {linkLabel}
                </button>
              </span>
            </div>
          </section>
        </main>

        <footer>
          <span>Node.js · TypeScript · React · SQLite</span>
        </footer>
      </section>
    );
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
          <div className="user-chip">
            <span className="avatar">{initials(auth.user.username)}</span>
            <span className="name" title={auth.user.username}>{auth.user.username}</span>
          </div>
          <button className="primary-button" type="button" onClick={handleLogout}>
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
