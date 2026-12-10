interface LandingPageProps {
  onStart: () => void;
  apiMode: 'demo' | 'live-llm';
}

const workflow = [
  { step: '01', title: 'Sales request', copy: 'A reviewer describes the opportunity in plain language.' },
  { step: '02', title: 'Tool calls', copy: 'The agent reads pricing rules and CRM customer history.' },
  { step: '03', title: 'Draft quote', copy: 'Line items and totals are calculated server-side, never by the model.' },
  { step: '04', title: 'Human approval', copy: 'A person reviews the draft. Nothing syncs automatically.' },
  { step: '05', title: 'CRM sync', copy: 'Only after approval, an idempotent adapter writes the record.' },
];

const features = [
  {
    icon: '◇',
    title: 'Live Gemini agent',
    copy: 'A multi-round tool-calling loop drafts quotes, with a deterministic demo client when no API key is configured.',
  },
  {
    icon: '$',
    title: 'Server-authoritative pricing',
    copy: 'Discounts and totals are recalculated from the catalog on the server. The LLM cannot invent prices.',
  },
  {
    icon: '✓',
    title: 'Mandatory approval gate',
    copy: 'The AI can read and draft. Only an authenticated human can approve and trigger the CRM write.',
  },
  {
    icon: '▤',
    title: 'Full audit trail',
    copy: 'Every prompt, tool call, status change, and sync is persisted in SQLite for observability.',
  },
  {
    icon: '✉',
    title: 'Email-verified access',
    copy: 'The landing page is public. The interactive sandbox is limited to verified email accounts.',
  },
  {
    icon: '◷',
    title: 'Daily quota',
    copy: 'Each verified account gets three quote drafts per day, enforced server-side so the demo stays fair.',
  },
];

export function LandingPage({ onStart, apiMode }: LandingPageProps) {
  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="brand" href="/" aria-label="CRM Quoting Agent home">
          <span className="brand-mark" aria-hidden="true">◇</span>
          <span>CRM Quoting Agent</span>
        </a>
        <nav className="landing-links" aria-label="Sections">
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
          <a href="#access">Access</a>
          <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent" target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        </nav>
        <div className="landing-nav-actions">
          <button className="landing-ghost-button" type="button" onClick={onStart}>
            Sign in
          </button>
          <button className="primary-button landing-cta-small" type="button" onClick={onStart}>
            Test the system <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="eyebrow">Human-in-the-loop · AI quoting MVP</p>
            <h1>
              AI drafts the quote. <span>You stay in control.</span>
            </h1>
            <p className="landing-lead">
              A full-stack reference project showing how an AI agent can read pricing and customer
              context, draft line items, and stop at a mandatory human approval gate before any CRM
              write-back.
            </p>
            <div className="landing-hero-actions">
              <button className="primary-button landing-hero-cta" type="button" onClick={onStart}>
                Test the system <span aria-hidden="true">↗</span>
              </button>
              <a
                className="landing-secondary-link"
                href="https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent"
                target="_blank"
                rel="noreferrer"
              >
                Read the architecture case study
              </a>
            </div>
            <p className="landing-access-note">
              <span aria-hidden="true">✉</span>
              Browsing is open to everyone. The interactive sandbox requires a verified email
              account — three drafts per day.
            </p>
          </div>

          <div className="landing-visual" aria-hidden="true">
            <div className="mock-window">
              <div className="mock-window-bar">
                <span /><span /><span />
                <code>quote · pending approval</code>
              </div>
              <div className="mock-quote-head">
                <div>
                  <p>ACME CO.</p>
                  <strong>Enterprise rollout quote</strong>
                </div>
                <span className="mock-status">PENDING</span>
              </div>
              <div className="mock-lines">
                <div className="mock-line">
                  <span>Pro seats × 20</span>
                  <b>$1,600.00</b>
                </div>
                <div className="mock-line">
                  <span>Onboarding package × 1</span>
                  <b>$650.00</b>
                </div>
                <div className="mock-line mock-line-muted">
                  <span>Volume discount · 8%</span>
                  <b>−$180.00</b>
                </div>
              </div>
              <div className="mock-total">
                <span>Total</span>
                <b>$2,070.00</b>
              </div>
              <div className="mock-gate">
                <span className="mock-gate-dot" />
                <div>
                  <strong>Human approval required</strong>
                  <span>The agent cannot write to the CRM on its own.</span>
                </div>
              </div>
            </div>
            <div className="mock-trail">
              <span>get_pricing_rules</span>
              <span>check_crm_customer_history</span>
              <span>draft_quote_line_items</span>
            </div>
          </div>
        </section>

        <section className="landing-stats" aria-label="Project highlights">
          <div><strong>3</strong><span>tool calls per draft</span></div>
          <div><strong>0</strong><span>automatic CRM writes</span></div>
          <div><strong>100%</strong><span>audited transitions</span></div>
          <div><strong>{apiMode === 'live-llm' ? 'Live' : 'Demo'}</strong><span>LLM mode</span></div>
        </section>

        <section id="how-it-works" className="landing-section">
          <div className="landing-section-head">
            <p className="eyebrow">Safe by design</p>
            <h2>From sales request to review-ready quote.</h2>
            <p>
              The workflow keeps the model on a short leash: it can gather context and draft, but
              approval and CRM writes live outside the agent&apos;s reach.
            </p>
          </div>
          <ol className="landing-steps">
            {workflow.map((item) => (
              <li key={item.step}>
                <span className="landing-step-index">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="landing-section">
          <div className="landing-section-head">
            <p className="eyebrow">What is inside</p>
            <h2>Built like production, small enough to test.</h2>
          </div>
          <div className="landing-features">
            {features.map((feature) => (
              <article key={feature.title} className="landing-feature">
                <span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span>
                <h3>{feature.title}</h3>
                <p>{feature.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="access" className="landing-access">
          <div className="landing-access-copy">
            <p className="eyebrow">Open landing · verified sandbox</p>
            <h2>Anyone can explore the project. Verified users can test it.</h2>
            <p>
              The page you are reading is public: architecture notes, feature explanations, and
              screenshots need no account. Pressing <strong>Test the system</strong> unlocks the
              interactive workspace only after email verification.
            </p>
            <ul className="landing-access-list">
              <li><span aria-hidden="true">✓</span> Create an account with your email</li>
              <li><span aria-hidden="true">✓</span> Click the verification link in your inbox</li>
              <li><span aria-hidden="true">✓</span> Draft, review, and approve demo quotes</li>
            </ul>
            <button className="primary-button landing-hero-cta" type="button" onClick={onStart}>
              Start with email verification <span aria-hidden="true">↗</span>
            </button>
          </div>
          <div className="landing-access-card">
            <div className="access-row access-row-public">
              <span className="access-badge">PUBLIC</span>
              <div>
                <strong>Landing &amp; project story</strong>
                <p>Text, diagrams, feature explanations, and links. No login required.</p>
              </div>
            </div>
            <div className="access-connector" aria-hidden="true">↓</div>
            <div className="access-row access-row-gated">
              <span className="access-badge access-badge-gated">VERIFIED</span>
              <div>
                <strong>Interactive quoting sandbox</strong>
                <p>Quote drafting, human approval, audit trail, CRM sync, daily quota.</p>
              </div>
            </div>
            <p className="access-footnote">
              Verification emails are sent to the address you register with. Admin is notified of
              each newly verified user.
            </p>
          </div>
        </section>

        <section className="landing-final">
          <div>
            <p className="eyebrow">Ready to try it?</p>
            <h2>Draft a quote and approve it yourself.</h2>
            <p>No CRM credentials, no real customer data. Just the full review flow.</p>
          </div>
          <button className="primary-button landing-hero-cta" type="button" onClick={onStart}>
            Test the system <span aria-hidden="true">↗</span>
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <span>Node.js · TypeScript · React · SQLite · Gemini</span>
        <div>
          <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent" target="_blank" rel="noreferrer">
            Source on GitHub ↗
          </a>
          <button type="button" className="landing-footer-link" onClick={onStart}>Sign in</button>
        </div>
      </footer>
    </div>
  );
}
