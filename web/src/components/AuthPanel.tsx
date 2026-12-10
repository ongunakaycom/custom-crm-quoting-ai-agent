import { useState, type FormEvent } from 'react';

export type AuthView = 'login' | 'register';

const inputClass =
  'h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted/60 focus:border-brand focus:ring-2 focus:ring-brand/25';
const labelClass = 'mb-1.5 block text-sm font-medium text-ink';
const primaryButtonClass =
  'h-10 w-full rounded-md bg-brand text-sm font-bold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50';

function LoginForm({
  onSubmit,
}: {
  onSubmit: (input: { emailOrUsername: string; password: string }) => void;
}) {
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
      <button className={`mt-2 ${primaryButtonClass}`} type="submit">
        Sign in
      </button>
    </form>
  );
}

function RegisterForm({
  onSubmit,
}: {
  onSubmit: (input: { email: string; username: string; password: string }) => void;
}) {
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
      <button className={`mt-2 ${primaryButtonClass}`} type="submit">
        Create account
      </button>
    </form>
  );
}

interface AuthScreenProps {
  view: AuthView;
  onViewChange: (view: AuthView) => void;
  error: string;
  notice?: string;
  onLogin: (input: { emailOrUsername: string; password: string }) => void;
  onRegister: (input: { email: string; username: string; password: string }) => void;
  onBack: () => void;
}

export function AuthScreen({
  view,
  onViewChange,
  error,
  notice,
  onLogin,
  onRegister,
  onBack,
}: AuthScreenProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <div className="mx-auto flex w-full max-w-md items-center px-4 pt-6">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-semibold text-muted transition hover:text-brand"
        >
          ← Back to landing page
        </button>
      </div>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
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
                ? 'Sign in with a verified email account to draft quotes, review line items, and approve CRM sync.'
                : 'Create a reviewer account, verify your email, then draft, review, and approve quotes.'}
            </p>

            <div className="quota-note">
              <strong>3 quote drafts per day, per verified account.</strong> The allowance resets at
              midnight (Europe/Istanbul). New accounts must confirm their email before signing in.
            </div>

            {notice && (
              <div role="status" className="mb-5 rounded-md border border-brand/20 bg-brand/5 px-3 py-2.5 text-sm text-brand">
                {notice}
              </div>
            )}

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

interface PendingVerificationProps {
  email: string;
  emailDelivered?: boolean;
  devVerificationUrl?: string;
  resendMessage: string;
  resending: boolean;
  onResend: () => void;
  onBack: () => void;
}

export function PendingVerification({
  email,
  emailDelivered,
  devVerificationUrl,
  resendMessage,
  resending,
  onResend,
  onBack,
}: PendingVerificationProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-center gap-2.5 text-lg font-extrabold tracking-tight text-ink">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-md border border-brand font-mono text-base text-brand">◇</span>
            <span>CRM Quoting Agent</span>
          </div>

          <div className="rounded-xl border border-line bg-surface p-8 shadow-sm">
            <span aria-hidden="true" className="mb-4 grid h-11 w-11 place-items-center rounded-full bg-brand/10 text-lg text-brand">✉</span>
            <h1 className="mb-2 text-xl font-bold tracking-tight text-ink">Check your inbox</h1>
            <p className="mb-5 text-sm leading-6 text-muted">
              We sent a verification link to <strong className="text-ink">{email}</strong>. Open it
              to activate your account and unlock the interactive demo.
            </p>

            {emailDelivered === false && (
              <div className="mb-5 rounded-md border border-pending/30 bg-pending-bg px-3 py-2.5 text-sm text-pending">
                The email could not be confirmed as delivered. You can request a new link below.
              </div>
            )}

            {devVerificationUrl && (
              <div className="mb-5 rounded-md border border-brand/20 bg-brand/5 px-3 py-2.5 text-sm text-brand">
                <strong className="block">Local demo shortcut</strong>
                No email provider is configured on this environment.{' '}
                <a className="font-bold underline" href={devVerificationUrl}>Verify this account now ↗</a>
              </div>
            )}

            <p className="mb-5 text-xs leading-6 text-muted">
              The link expires in 24 hours. If you do not see it, check your spam folder or request
              a new one.
            </p>

            {resendMessage && (
              <div role="status" className="mb-4 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-muted">
                {resendMessage}
              </div>
            )}

            <div className="grid gap-3">
              <button
                type="button"
                onClick={onResend}
                disabled={resending}
                className={primaryButtonClass}
              >
                {resending ? 'Sending…' : 'Resend verification email'}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="h-10 w-full rounded-md border border-line bg-surface text-sm font-semibold text-ink transition hover:border-brand hover:text-brand"
              >
                Back to sign in
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface VerificationResultProps {
  status: 'verifying' | 'error';
  message?: string;
  onBack: () => void;
}

export function VerificationResult({ status, message, onBack }: VerificationResultProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <div className="mb-5 flex items-center justify-center gap-2.5 text-lg font-extrabold tracking-tight text-ink">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-md border border-brand font-mono text-base text-brand">◇</span>
            <span>CRM Quoting Agent</span>
          </div>
          {status === 'verifying' ? (
            <>
              <h1 className="mb-2 text-xl font-bold tracking-tight text-ink">Verifying your email…</h1>
              <p className="text-sm leading-6 text-muted">One moment while we activate your account.</p>
            </>
          ) : (
            <>
              <h1 className="mb-2 text-xl font-bold tracking-tight text-ink">Verification failed</h1>
              <p className="mb-6 text-sm leading-6 text-danger">
                {message || 'This verification link is invalid or has expired.'}
              </p>
              <button type="button" onClick={onBack} className={primaryButtonClass}>
                Back to sign in
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
