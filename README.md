# Custom CRM Quoting AI Agent

<p align="center">
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ongunakaycom/custom-crm-quoting-ai-agent/ci.yml?branch=main&label=CI" alt="CI" />
  </a>
  <a href="https://custom-crm-quoting-frontend.netlify.app">
    <img src="https://img.shields.io/badge/Live_Demo-Netlify-00c7b7?logo=netlify" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/LLM-Google_Gemini_Live-8e75b2?logo=google&logoColor=white" alt="Google Gemini Live" />
  <img src="https://img.shields.io/badge/Tool_Calling-3_rounds-4285f4?logo=google&logoColor=white" alt="Tool Calling" />
  <img src="https://img.shields.io/badge/Daily_Quota-3_drafts%2Fuser-f59e0b" alt="Daily Quota 3 drafts per user" />
  <img src="https://img.shields.io/badge/Human_Approval-Mandatory-critical" alt="Mandatory Human Approval" />
  <img src="https://img.shields.io/badge/Email-Verified_Access-1d4ed8" alt="Email-Verified Access" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/ongunakaycom/custom-crm-quoting-ai-agent" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-26-green?logo=node.js" alt="Node.js 26" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Railway-Backend-2e0854?logo=railway" alt="Railway Backend" />
</p>

**Portfolio project · Human-in-the-loop AI quoting MVP**

A full-stack reference implementation of a secure AI quoting workflow: the agent reads pricing and CRM context, drafts line items, and stops at a mandatory human approval gate before any CRM write-back. Access is gated by verified email accounts, every step is audit-logged, and each user gets a server-enforced daily quota.

> **Core rule:** the AI can read and draft. Only an authenticated, email-verified human can approve and trigger a CRM write.

---

## ✨ Highlights

| Feature | Why it matters |
|---|---|
| **Live Gemini agent** | Google Gemini (`gemini-3.5-flash-lite`, OpenAI-compatible endpoint) drives a multi-round tool-calling loop with thought-signature support. Falls back to a deterministic demo client when no key is configured. |
| **Public landing, verified sandbox** | Anyone can read the project story and diagrams. The interactive workspace requires an email-verified account. |
| **Email verification** | Single-use, 24-hour tokens. Login is blocked (`403 EMAIL_NOT_VERIFIED`) until the link is opened; resend invalidates the previous link. |
| **Admin notifications** | The project owner is emailed whenever a new user completes verification. |
| **Human-in-the-loop** | The agent drafts; a human approves. No automated CRM writes. |
| **Server-authoritative pricing** | Discounts and totals are recalculated server-side from the catalog. The LLM cannot supply trusted prices. |
| **Daily usage quota** | Three quote drafts per user per day (Europe/Istanbul midnight reset), enforced in SQLite and surfaced in the UI. |
| **Full audit trail** | Prompts, tool calls, approvals, status transitions, and CRM syncs are persisted in `quote_events`. |
| **Idempotent CRM sync** | Write-back happens only after approval; repeated requests never create duplicates. |
| **Secure by default** | scrypt password hashing, session revocation, helmet, CORS allow-list, proxy-aware rate limiting. |

---

## 🌐 Live demo & access model

| | |
|---|---|
| **Landing page** | [custom-crm-quoting-frontend.netlify.app](https://custom-crm-quoting-frontend.netlify.app) |
| **API** | [delightful-light-production-786b47ba.up.railway.app](https://delightful-light-production-786b47ba.up.railway.app) |
| **Case study** | [ongunakay.com/case-studies/custom-crm-quoting-ai-agent](https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent) |

### How access works

1. The root URL is a **public landing page** — project story, workflow diagrams, feature cards, and explanations need no account.
2. **Test the system** opens sign-in / registration.
3. Registration creates an **unverified** account and sends a verification email.
4. Sign-in is blocked until the email link is opened.
5. Verification issues a session and notifies the admin.
6. The dashboard allows three quote drafts per day, review, and approval.

Verification state is re-checked on every protected API request, so a stale or unverified session cannot use the quote routes.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    V[Visitor] --> L[Public landing page]
    L -->|Test the system| A[Auth & email verification]
    A -->|Gmail API / HTTPS| M[Verification + admin alerts]
    A -->|verified session| W[Reviewer dashboard]

    W -->|POST /api/quotes| API[Express API]
    API --> AG[Quoting agent]
    AG -->|tool call| P[Pricing rules]
    AG -->|tool call| H[Customer history]
    AG -->|tool call| D[Draft line items]
    AG --> Q[(SQLite quotes)]
    AG --> E[(quote_events audit log)]

    W -->|human approval| API
    API -->|only after approval| C[Mock CRM adapter]
    C --> R[(crm_records)]
```

### Security model

- **The LLM never gets approval or CRM tools.** It can read pricing and customer history and draft items; approval and CRM writes live in the authenticated review endpoint.
- **Totals are server-calculated.** The model may suggest a discount (0–15%), but subtotals and totals are always recomputed from authoritative prices.
- **Approval is the only CRM trigger.** `POST /api/quotes/:id/approve` is protected by session auth and the approval rate limiter.
- **Verified-email gate.** Sessions are only issued after verification; `requireAuth` rejects unverified users.
- **Single-use tokens.** Tokens expire after 24 hours, are cleared on success, and rotate on resend.
- **Rate limiting.** 30 quote requests/min, 20 approvals/min, 10 registration/resend requests per 15 min, 30 login/verify requests per 15 min. `trust proxy` is enabled so Railway forwards the real client IP.
- **Transport & headers.** Helmet security headers, CORS allow-listing, JSON body limits, and scrypt password hashing.
- **Enterprise repository governance.** `main` is protected by a GitHub branch ruleset (PR-only merges, `CODEOWNERS` review, and required `test`, `build`, and CodeQL status checks), alongside CodeQL static analysis, grouped Dependabot updates, secret scanning push protection, and Private Vulnerability Reporting (`SECURITY.md` / `info@ongunakay.com`).

---

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| **Runtime** | Node.js 26 (`node:sqlite` built-in, no native DB dependency) |
| **Language** | TypeScript (strict) |
| **Backend** | Express 5, express-rate-limit, helmet, nodemailer |
| **LLM** | Google Gemini via the OpenAI-compatible endpoint |
| **Email** | Gmail API (OAuth2), SMTP, or Resend — selected by configuration |
| **Frontend** | React 19, Vite, Tailwind CSS 4 |
| **Infrastructure** | Docker (`node:26-slim`), GitHub Actions CI, Railway (persistent SQLite volume), Netlify |

---

## 🚀 Local development

### Prerequisites

- Node.js **24+** (26 recommended, uses `node:sqlite`)
- npm 10+

### Run

```bash
npm install
npm run dev
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| API | http://localhost:3000 |
| Health | http://localhost:3000/api/health |

Copy `.env.example` to `.env` as needed. With no LLM key, the deterministic demo client is used. With no email provider, the verification link is logged to the console and (outside production) a local **Verify now** shortcut appears in the UI.

Then open the landing page, press **Test the system**, register, verify, and try:

> “Quote 20 Pro seats and onboarding for Acme.”

### Build & test

```bash
npm run build   # API + web production builds
npm test        # 22 Vitest tests (4 test files)
```

---

## ⚙️ Environment variables

### Core

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | API port. |
| `DATABASE_PATH` | `./data/quotes.sqlite` | SQLite location. On Railway this lives on the `/app/data` volume. |
| `LLM_API_KEY` | — | Google AI Studio key. Empty = deterministic demo mode. |
| `LLM_BASE_URL` | Gemini OpenAI-compatible URL | LLM endpoint. |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Tool-calling model. |
| `APP_BASE_URL` | `http://localhost:5173` | Public frontend URL used in verification links. In production it should be the Netlify URL. |

### Email & notifications

Provider precedence: **Gmail API → SMTP → Resend → console fallback**.

| Variable | Purpose |
|---|---|
| `GOOGLE_CLIENT_ID` | Gmail API OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Gmail API OAuth client secret. |
| `GOOGLE_REFRESH_TOKEN` | Long-lived refresh token for the sending account. |
| `EMAIL_FROM` | Sender, e.g. `CRM Quoting Agent <info@ongunakay.com>`. Required for Gmail API. |
| `SMTP_HOST` / `SMTP_PORT` | SMTP relay (defaults: `smtp.gmail.com:465`). |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials / Gmail app password. |
| `RESEND_API_KEY` | Resend HTTP API key. |
| `ADMIN_NOTIFICATION_EMAIL` | Comma-separated addresses notified after each successful verification (default `info@ongunakay.com`). |

> **Railway note:** Railway blocks outbound SMTP (ports 465 and 587 time out), so the deployed instance uses the **Gmail API over HTTPS**. SMTP remains available for hosts that allow it.

### Gmail API setup (one-time)

1. Create a Google Cloud project and enable the **Gmail API**.
2. Configure the OAuth consent screen as **Internal** (Workspace).
3. Create an OAuth client of type **Desktop app**.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the environment.
5. Run the helper and approve access in the browser:

```bash
node server/scripts/google-oauth.mjs
```

6. Store the printed `GOOGLE_REFRESH_TOKEN` and set `EMAIL_FROM`.

---

## 🔌 API reference

| Method | Route | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | — | DB check and `demo` / `live-llm` mode. |
| `POST` | `/api/auth/register` | — | Creates an unverified account and sends the verification email. |
| `POST` | `/api/auth/verify-email` | — | Consumes a one-time token and issues a session. |
| `POST` | `/api/auth/resend-verification` | — | Rotates the token and resends; generic response for unknown accounts. |
| `POST` | `/api/auth/login` | — | Returns a session, or `403 EMAIL_NOT_VERIFIED`. |
| `POST` | `/api/auth/logout` | Bearer | Revokes the current session. |
| `GET` | `/api/auth/me` | Bearer | Current user. |
| `GET` | `/api/usage` | Bearer | Daily quota usage and reset time. |
| `POST` | `/api/quotes` | Bearer | Drafts a quote; quota-enforced. |
| `GET` | `/api/quotes/:id` | Bearer | Quote with items and audit events. |
| `POST` | `/api/quotes/:id/approve` | Bearer | Human approval → idempotent CRM sync. |

---

## 🧪 Test coverage

```bash
npm test   # → 22 tests (4 test files) across auth, quote flow, quota, and tools
```

- Unverified registration issues no session
- Verification gate, single-use and expired tokens, resend rotation
- Login, `/me`, logout, and session revocation
- Multi-round tool calling → `PENDING_APPROVAL` draft
- Daily quota: anonymous rejected (`401`), 3/day enforced (`429`), per-user usage
- CRM write-back blocked until approval; idempotent on repeat
- Audit log: prompts, tool calls, approval, status changes, CRM sync
- Authoritative price/total calculation and invalid input rejection

---

## 📦 Deployment

Deploys are automated by GitHub Actions in `.github/workflows/ci.yml`:

```
push to main → test → build → deploy (Railway + Netlify)
```

The `deploy` job only runs on `push` to `main` and is gated by `needs: [test, build]`, so a failing test or build never reaches production. Pull requests run `test` and `build` only.

Repository secrets required:

| Secret | Purpose |
| --- | --- |
| `RAILWAY_API_TOKEN` | Railway workspace token (project `delightful-light`, environment `production`) |
| `NETLIFY_AUTH_TOKEN` | Netlify personal access token |
| `NETLIFY_SITE_ID` | `ed1e4f06-53ba-4ec1-96fb-329079254f61` (`custom-crm-quoting-frontend`) |

### Frontend — Netlify

CI builds the web workspace with `VITE_API_URL` set, then uploads the prebuilt bundle (`--no-build`):

```bash
npm run build -w @custom-crm/web
netlify deploy --prod --no-build --dir=web/dist --filter @custom-crm/web --site "$NETLIFY_SITE_ID"
```

Manual fallback: `netlify deploy --build --prod --cwd web`.

### Backend — Railway

The Dockerfile builds both workspaces for the web bundle, then runs only the API in production. SQLite persists on the `/app/data` volume. CI deploys with:

```bash
railway up --ci --project 8025b8d6-908a-4938-84d6-b2b76b41ffb7 --environment production --service delightful-light
```

Set the environment variables from the sections above in the Railway service before deploying. `APP_BASE_URL` must point at the Netlify URL so verification links resolve correctly.

---

## 📁 Project structure

```text
custom-crm-quoting-ai-agent/
├─ server/
│  ├─ src/
│  │  ├─ auth/            # routes, service, email providers, crypto helpers
│  │  ├─ db/              # schema, migrations, repository
│  │  ├─ middleware/      # auth gate, daily quota
│  │  ├─ agent.ts         # tool-calling loop
│  │  ├─ quote-service.ts # draft + approval workflow
│  │  └─ tools.ts         # pricing, history, draft tools
│  ├─ scripts/            # Gmail OAuth refresh-token helper
│  └─ test/               # Vitest suites
├─ web/
│  └─ src/
│     ├─ components/      # landing, auth, quote form/preview, trace
│     ├─ api.ts           # typed API client
│     └─ App.tsx          # landing → auth → verification → dashboard
├─ .github/
│  ├─ workflows/
│  │  ├─ ci.yml           # test, build, Railway + Netlify deploy
│  │  └─ codeql.yml       # CodeQL static analysis
│  ├─ ISSUE_TEMPLATE/     # bug report template & config
│  ├─ CODEOWNERS          # required owner review
│  ├─ PULL_REQUEST_TEMPLATE.md
│  └─ dependabot.yml      # grouped weekly dependency updates
├─ Dockerfile
├─ docker-compose.yml
├─ netlify.toml
├─ SECURITY.md
└─ .env.example
```

---

## 📜 License

MIT © 2026 Ongun Akay

## 📬 Contact

- **GitHub:** [ongunakaycom](https://github.com/ongunakaycom)
- **Case study:** [Custom CRM Quoting AI Agent](https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent)
