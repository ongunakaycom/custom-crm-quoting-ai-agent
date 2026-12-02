import { useEffect, useState, type FormEvent } from 'react';
import {
  approveQuote,
  createQuote,
  getHealth,
  getMe,
  getUsage,
  login,
  logout,
  register,
  setAuthToken,
  clearAuthToken,
  getAuthToken,
  type AuthUser,
  type QuoteUsage,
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

const inputClass =
  'h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted/60 focus:border-brand focus:ring-2 focus:ring-brand/25';
const labelClass = 'mb-1.5 block text-sm font-medium text-ink';

function LoginForm({ onSubmit }: { onSubmit: (input: { emailOrUsername: string; password: string }) => void }) {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({ emailOrUsername: emailOrUsername.trim(), password });
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div>
        <label className={labelClass} htmlFor="email-or-username">Email or username</label>
        <input
          id="email-or-username"
          className={inputClass}
          type="text"
          autoComplete="username"
          value={emailOrUsername}
          onChange={(event) => setEmailOrUsername(event.target.value)}
          placeholder="reviewer@acme.co or reviewer-1"
          required
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="password">Password</label>
        <input
          id="password"
          className={inputClass}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter your password"
          required
        />
      </div>
      <button
        className="mt-2 h-10 w-full rounded-md bg-brand text-sm font-bold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="submit"
      >
        Sign in
      </button>
    </form>
  );
}

function RegisterForm({ onSubmit }: { onSubmit: (input: { email: string; username: string; password: string }) => void }) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({ email: email.trim(), username: username.trim(), password });
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div>
        <label className={labelClass} htmlFor="email">Work email</label>
        <input
          id="email"
          className={inputClass}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="reviewer@acme.co"
          required
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="username">Username</label>
        <input
          id="username"
          className={inputClass}
          type="text"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="reviewer-1"
          required
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="register-password">Password</label>
        <input
          id="register-password"
          className={inputClass}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Create a strong password"
          required
        />
      </div>
      <button
        className="mt-2 h-10 w-full rounded-md bg-brand text-sm font-bold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="submit"
      >
        Create account &amp; sign in
      </button>
    </form>
  );
}

function AuthScreen({
  view,
  onViewChange,
  error,
  onLogin,
  onRegister,
}: {
  view: View;
  onViewChange: (view: View) => void;
  error: string;
  onLogin: (input: { emailOrUsername: string; password: string }) => void;
  onRegister: (input: { email: string; username: string; password: string }) => void;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-center gap-2.5 text-lg font-extrabold tracking-tight text-ink">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-md border border-brand font-mono text-base text-brand">◇</span>
            <span>CRM Quoting Agent</span>
          </div>

          <div className="rounded-xl border border-line bg-surface p-8 shadow-sm">
            <div role="tablist" aria-label="Authentication mode" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'login'}
                onClick={() => onViewChange('login')}
                className={`h-9 rounded-md text-sm font-semibold transition ${view === 'login' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'register'}
                onClick={() => onViewChange('register')}
                className={`h-9 rounded-md text-sm font-semibold transition ${view === 'register' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                Create Account
              </button>
            </div>

            <p className="mb-5 text-sm leading-6 text-muted">
              {view === 'login'
                ? 'Sign in to draft quotes with the agent, review line items, and approve CRM sync.'
                : 'Create a reviewer account to draft, review, and approve quotes before they sync to the CRM.'}
            </p>

            <div className="quota-note">
              <strong>3 quote drafts per day, per account.</strong> The allowance resets at midnight (Europe/Istanbul), so plan your test requests accordingly.
            </div>

            {error && (
              <div role="alert" className="mb-5 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
                {error}
              </div>
            )}

            {view === 'login' ? <LoginForm onSubmit={onLogin} /> : <RegisterForm onSubmit={onRegister} />}
          </div>

          <p className="mt-6 text-center font-mono text-xs text-muted">Node.js · TypeScript · React · SQLite</p>
        </div>
      </main>
    </div>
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
  const [usage, setUsage] = useState<QuoteUsage | null>(null);

  function refreshUsage() {
    if (!getAuthToken()) {
      setUsage(null);
      return;
    }
    getUsage().then(setUsage).catch(() => setUsage(null));
  }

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

  useEffect(() => {
    if (auth) refreshUsage();
    else setUsage(null);
  }, [auth]);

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
      refreshUsage();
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
    return (
      <AuthScreen
        view={view}
        onViewChange={setView}
        error={error}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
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
          <span
            className={`usage-pill${usage && usage.remaining === 0 ? ' usage-pill-empty' : ''}`}
            title="Daily quote allowance resets at midnight (Europe/Istanbul)"
          >
            {usage ? `${usage.remaining} of ${usage.limit} quote drafts left today` : 'Checking daily allowance…'}
          </span>
          <a href="https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent" target="_blank" rel="noreferrer">
            Architecture case study ↗
          </a>
          <div className="user-chip" title={auth.user.username}>
            <span className="avatar" aria-hidden="true">{initials(auth.user.username)}</span>
            <span className="name truncate">{auth.user.username}</span>
          </div>
          <button className="secondary-button" type="button" onClick={handleLogout}>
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
          <QuoteForm loading={loading} usage={usage} onSubmit={handleCreateQuote} />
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
