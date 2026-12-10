import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  approveQuote,
  createQuote,
  getHealth,
  getMe,
  getUsage,
  login,
  logout,
  register,
  resendVerification,
  setAuthToken,
  clearAuthToken,
  getAuthToken,
  verifyEmail,
  type AuthUser,
  type QuoteUsage,
} from './api';
import { AuthScreen, PendingVerification, VerificationResult, type AuthView } from './components/AuthPanel';
import { LandingPage } from './components/LandingPage';
import { QuoteForm } from './components/QuoteForm';
import { QuotePreview } from './components/QuotePreview';
import { TracePanel } from './components/TracePanel';
import type { Quote } from './types';
import './styles.css';

interface AuthState {
  token: string;
  user: AuthUser;
}

interface PendingState {
  email: string;
  emailDelivered?: boolean;
  devVerificationUrl?: string;
}

const DEFAULT_VIEW: AuthView = 'login';

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export default function App() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'demo' | 'live-llm'>('demo');
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [view, setView] = useState<AuthView>(DEFAULT_VIEW);
  const [usage, setUsage] = useState<QuoteUsage | null>(null);
  const [screen, setScreen] = useState<'landing' | 'auth'>('landing');
  const [pending, setPending] = useState<PendingState | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [verification, setVerification] = useState<{ status: 'verifying' | 'error'; message?: string } | null>(null);
  const initialized = useRef(false);

  function refreshUsage() {
    if (!getAuthToken()) {
      setUsage(null);
      return;
    }
    getUsage().then(setUsage).catch(() => setUsage(null));
  }

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    getHealth().then((health) => setMode(health.mode)).catch(() => setMode('demo'));

    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify');
    if (verifyToken) {
      // Strip the token immediately so a StrictMode re-run cannot replay it.
      window.history.replaceState({}, '', window.location.pathname);
      setVerification({ status: 'verifying' });

      verifyEmail(verifyToken)
        .then(({ token }) => {
          setAuthToken(token);
          return getMe().then((user) => setAuth({ token, user }));
        })
        .then(() => setVerification(null))
        .catch((cause) => {
          setVerification({
            status: 'error',
            message: errorMessage(cause, 'This verification link is invalid or has expired.'),
          });
        });
      return;
    }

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

  function openAuth() {
    setError('');
    setResendMessage('');
    setPending(null);
    setVerification(null);
    setView(DEFAULT_VIEW);
    setScreen('auth');
  }

  function backToLanding() {
    setError('');
    setResendMessage('');
    setPending(null);
    setVerification(null);
    setScreen('landing');
  }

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
        if (cause instanceof ApiError && (cause.code === 'EMAIL_NOT_VERIFIED' || cause.status === 403)) {
          setPending({ email: input.emailOrUsername });
          setResendMessage('');
          return;
        }
        setError(errorMessage(cause, 'Unable to sign in.'));
      });
  }

  function handleRegister(input: { email: string; username: string; password: string }) {
    setError('');
    register(input)
      .then((result) => {
        setPending({
          email: result.email,
          emailDelivered: result.emailDelivered,
          devVerificationUrl: result.devVerificationUrl,
        });
        setResendMessage('');
      })
      .catch((cause) => {
        setError(errorMessage(cause, 'Unable to create account.'));
      });
  }

  function handleResend() {
    if (!pending) return;
    setResending(true);
    setResendMessage('');
    resendVerification(pending.email)
      .then((result) => {
        setPending((current) =>
          current
            ? {
                ...current,
                emailDelivered: result.emailDelivered,
                devVerificationUrl: result.devVerificationUrl || current.devVerificationUrl,
              }
            : current,
        );
        setResendMessage(
          result.devVerificationUrl
            ? 'A new verification link was generated below.'
            : 'If this account is unverified, a fresh verification link is on its way.',
        );
      })
      .catch((cause) => {
        setResendMessage(errorMessage(cause, 'Unable to resend the verification email.'));
      })
      .finally(() => setResending(false));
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
    setPending(null);
    setResendMessage('');
    setScreen('landing');
  }

  async function handleCreateQuote(request: string, customerId: string) {
    setLoading(true);
    setError('');
    try {
      const result = await createQuote(request, customerId);
      setQuote(result.quote);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.code === 'EMAIL_NOT_VERIFIED')) {
        handleLogout();
        return;
      }
      setError(errorMessage(cause, 'Unable to create the quote.'));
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
      if (cause instanceof ApiError && (cause.status === 401 || cause.code === 'EMAIL_NOT_VERIFIED')) {
        handleLogout();
        return;
      }
      setError(errorMessage(cause, 'Unable to approve the quote.'));
    } finally {
      setApproving(false);
    }
  }

  if (verification) {
    return (
      <VerificationResult
        status={verification.status}
        message={verification.message}
        onBack={() => {
          setVerification(null);
          setView(DEFAULT_VIEW);
          setScreen('auth');
        }}
      />
    );
  }

  if (!auth) {
    if (pending) {
      return (
        <PendingVerification
          email={pending.email}
          emailDelivered={pending.emailDelivered}
          devVerificationUrl={pending.devVerificationUrl}
          resendMessage={resendMessage}
          resending={resending}
          onResend={handleResend}
          onBack={() => {
            setPending(null);
            setResendMessage('');
            setView(DEFAULT_VIEW);
            setScreen('auth');
          }}
        />
      );
    }

    if (screen === 'landing') {
      return <LandingPage onStart={openAuth} apiMode={mode} />;
    }

    return (
      <AuthScreen
        view={view}
        onViewChange={(next) => {
          setView(next);
          setError('');
        }}
        error={error}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onBack={backToLanding}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CRM Quoting Agent home" onClick={(event) => { event.preventDefault(); backToLanding(); }}>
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
          <div className="user-chip" title={auth.user.email}>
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
