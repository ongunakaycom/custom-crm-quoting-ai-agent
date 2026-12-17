# Custom CRM Quoting AI Agent

<p align="left">
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ongunakaycom/custom-crm-quoting-ai-agent/ci.yml?branch=main&label=CI" alt="CI" />
  </a>
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/actions/workflows/codeql.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ongunakaycom/custom-crm-quoting-ai-agent/codeql.yml?branch=main&label=CodeQL" alt="CodeQL" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-26-green?logo=node.js" alt="Node.js 26" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/ongunakaycom/custom-crm-quoting-ai-agent" alt="MIT License" />
  </a>
</p>

A full-stack TypeScript reference implementation of a human-in-the-loop AI quoting service. An LLM tool-calling loop reads catalog pricing and customer history to draft quote line items, while all pricing calculations, quota enforcement, audit logging, and CRM write-backs remain strictly server-authoritative behind an explicit human approval gate.

> **Core invariant:** The LLM can read context and propose draft line items. Only an authenticated, email-verified human reviewer can approve a quote and trigger a CRM write-back.

---

## Core Capabilities

| Capability | Implementation |
|---|---|
| **Tool-calling agent** | Drives a multi-round (up to 3 rounds) tool-calling loop via an OpenAI-compatible endpoint (default `gemini-3.5-flash-lite`) with thought-signature support. Falls back to a deterministic client when `LLM_API_KEY` is unset. |
| **Mandatory approval gate** | Drafts enter `PENDING_APPROVAL`. The agent has no approval or CRM write tools; state transitions occur only on `POST /api/quotes/:id/approve`. |
| **Server-authoritative pricing** | Models may suggest a discount within `0–15%`, but line-item prices, subtotals, and totals are always recomputed server-side from catalog data. |
| **Email-verified access** | Registration issues single-use, 24-hour verification tokens. Login returns `403 EMAIL_NOT_VERIFIED` until verified; resending rotates and invalidates prior tokens. |
| **Daily usage quota** | Enforces 3 quote drafts per user per day (resetting at Europe/Istanbul midnight) in SQLite and exposes remaining quota via `GET /api/usage`. |
| **Audit trail** | Persists prompts, tool calls, approvals, status transitions, and CRM sync records in `quote_events`. |
| **Idempotent CRM sync** | Write-back executes only after approval and deduplicates repeated approval requests against `crm_records`. |
| **Transport & auth hardening** | Uses scrypt password hashing, session revocation, Helmet headers, CORS allow-listing, `trust proxy`, and route-specific rate limiters. |

---

## System Architecture & Execution Boundaries

```text
+-----------------------------------------------------------------------------+
| CLIENT / REVIEWER UI (React 19 + Vite)                                      |
|  - Public overview at /                                                     |
|  - Email-verified session required for /api/quotes/* and /api/usage         |
+--------------------------------------+--------------------------------------+
                                       | HTTPS (Bearer Session + Rate Limits)
                                       v
+-----------------------------------------------------------------------------+
| EXPRESS 5 API BOUNDARY (Node.js 26)                                         |
|                                                                             |
|  [1] Untrusted LLM Tool Loop (POST /api/quotes)                             |
|      +-------------------------------------------------------------------+  |
|      | LLM (OpenAI-compatible) <---> Read-only tools:                    |  |
|      |   - pricing rules             - customer history   - draft items  |  |
|      | (No approval tool. No CRM write tool. Cannot supply unit prices.) |  |
|      +---------------------------------+---------------------------------+  |
|                                        | Proposed line items & discount     |
|                                        v                                    |
|  [2] Server-Authoritative Pricing, Quota & Audit Persistence                |
|      - Recompute subtotals & totals from catalog                            |
|      - Enforce 3/day user quota -> persist PENDING_APPROVAL + quote_events  |
|                                                                             |
|  [3] Human Review Gate (POST /api/quotes/:id/approve)                       |
|      - Verifies authenticated session + approval rate limit                 |
|      - Transitions status -> executes idempotent write-back to crm_records  |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
| PERSISTENCE (node:sqlite) & NOTIFICATIONS                                   |
|  - Tables: users, sessions, quotes, quote_events, crm_records               |
|  - Email precedence: Gmail API (HTTPS) -> SMTP -> Resend -> console         |
+-----------------------------------------------------------------------------+
```

### Security & Governance Controls

- **Execution isolation:** The LLM never receives approval or CRM write tools; all authoritative totals and state transitions are computed on the server.
- **Session & verification enforcement:** `requireAuth` re-checks verification state on every protected route. Unverified accounts cannot obtain a session.
- **Rate limiting:** 30 quote requests/min, 20 approvals/min, 10 registration/resend requests per 15 min, and 30 login/verify requests per 15 min, with `trust proxy` enabled for reverse-proxy deployments.
- **Repository governance:** `main` is protected by a GitHub branch ruleset (PR-only merges, `CODEOWNERS` review, and required `test`, `build`, and CodeQL checks), alongside CodeQL static analysis, grouped Dependabot updates, secret scanning push protection, and Private Vulnerability Reporting (see [SECURITY.md](SECURITY.md) or contact `info@ongunakay.com`).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Runtime** | Node.js 26 (`node:sqlite` built-in, zero native DB bindings) |
| **Language** | TypeScript (strict mode) |
| **Backend** | Express 5, `express-rate-limit`, `helmet`, `nodemailer` |
| **LLM** | Google Gemini via OpenAI-compatible API (`gemini-3.5-flash-lite` default) |
| **Email** | Gmail API (OAuth2 over HTTPS), SMTP, or Resend |
| **Frontend** | React 19, Vite, Tailwind CSS 4 |
| **Infrastructure** | Docker (`node:26-slim`), GitHub Actions, Railway (persistent `/app/data` volume), Netlify |

---

## Reference Deployment

| Component | URL |
|---|---|
| **Frontend (Netlify)** | [custom-crm-quoting-frontend.netlify.app](https://custom-crm-quoting-frontend.netlify.app) |
| **Backend API (Railway)** | [delightful-light-production-786b47ba.up.railway.app](https://delightful-light-production-786b47ba.up.railway.app) |

---

## Local Development

### Prerequisites

- Node.js **24+** (`26` recommended; relies on built-in `node:sqlite`)
- npm **10+**

### Running Locally

```bash
npm install
npm run dev
```

| Service | Local URL |
|---|---|
| Frontend | `http://localhost:5173` |
| API | `http://localhost:3000` |
| Health check | `http://localhost:3000/api/health` |

Copy `.env.example` to `.env` as needed. When `LLM_API_KEY` is empty, the API uses the deterministic demo client. When no email provider is configured, verification links are printed to stdout and a local **Verify now** helper is enabled outside production.

### Build & Test

```bash
npm run build   # Production builds for @custom-crm/api and @custom-crm/web
npm test        # 22 Vitest tests across 4 test files
```

Test coverage (`server/test/`):
- Unverified registration, verification gate, single-use/expired tokens, and resend token rotation
- Login, `/me`, logout, and session revocation
- Multi-round tool calling to `PENDING_APPROVAL` draft creation
- Daily quota enforcement (`401` anonymous, `429` beyond 3/day, per-user isolation)
- Approval-gated CRM write-back and idempotency on repeated approvals
- Audit log recording (`quote_events`) and server-authoritative pricing validation

---

## Environment Variables

### Core

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP listen port for the API server. |
| `DATABASE_PATH` | `./data/quotes.sqlite` | SQLite database file path (mounted on `/app/data` in Docker/Railway). |
| `LLM_API_KEY` | — | API key for the OpenAI-compatible LLM endpoint. Empty = deterministic demo mode. |
| `LLM_BASE_URL` | Gemini OpenAI-compatible URL | Base URL for chat completions. |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Model identifier used for tool calling. |
| `APP_BASE_URL` | `http://localhost:5173` | Public frontend origin used to construct verification links. |

### Email & Notifications

Provider selection order: **Gmail API -> SMTP -> Resend -> console fallback**.

| Variable | Purpose |
|---|---|
| `GOOGLE_CLIENT_ID` | Gmail API OAuth2 client ID. |
| `GOOGLE_CLIENT_SECRET` | Gmail API OAuth2 client secret. |
| `GOOGLE_REFRESH_TOKEN` | Long-lived OAuth2 refresh token for the sending account. |
| `EMAIL_FROM` | Sender address (required for Gmail API). |
| `SMTP_HOST` / `SMTP_PORT` | SMTP relay host and port (defaults: `smtp.gmail.com:465`). |
| `SMTP_USER` / `SMTP_PASS` | SMTP authentication credentials. |
| `RESEND_API_KEY` | Resend HTTP API key. |
| `ADMIN_NOTIFICATION_EMAIL` | Comma-separated addresses notified upon new user verification (default `info@ongunakay.com`). |

> **Outbound SMTP note:** Platforms that block outbound ports `465`/`587` (such as Railway) should use the Gmail API over HTTPS or Resend. To generate a Gmail OAuth2 refresh token locally, run `node server/scripts/google-oauth.mjs` with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set.

---

## API Reference

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | — | Database connectivity check and `demo` / `live-llm` mode status. |
| `POST` | `/api/auth/register` | — | Creates an unverified account and dispatches verification email. |
| `POST` | `/api/auth/verify-email` | — | Consumes a single-use token and issues a session. |
| `POST` | `/api/auth/resend-verification` | — | Rotates verification token; returns a generic response for unknown emails. |
| `POST` | `/api/auth/login` | — | Issues a session, or returns `403 EMAIL_NOT_VERIFIED`. |
| `POST` | `/api/auth/logout` | Bearer | Revokes the active session. |
| `GET` | `/api/auth/me` | Bearer | Returns the authenticated user profile. |
| `GET` | `/api/usage` | Bearer | Returns daily quota usage and reset timestamp. |
| `POST` | `/api/quotes` | Bearer | Runs the quoting agent and creates a `PENDING_APPROVAL` draft. |
| `GET` | `/api/quotes/:id` | Bearer | Fetches quote details, line items, and `quote_events` audit trail. |
| `POST` | `/api/quotes/:id/approve` | Bearer | Records human approval and triggers idempotent CRM sync. |

---

## Adapting to Your Infrastructure

The codebase isolates persistence, authentication, and CRM integration behind narrow module boundaries so teams can replace reference components without modifying the agent loop or UI contract:

1. **External CRM Integration (`crm_records` -> Salesforce / HubSpot / Dynamics / Internal API):**
   - Replace the local SQLite write-back inside `server/src/quote-service.ts` with an HTTP/gRPC client targeting your CRM API.
   - Preserve the idempotency check keyed by quote ID (and/or an external idempotency key header) before dispatching writes so retries on `POST /api/quotes/:id/approve` never create duplicate opportunities or quotes.
2. **Corporate Authentication (`server/src/auth/` -> OIDC / SAML / SSO):**
   - Replace the email/password + verification routes (`server/src/auth/routes.ts`, `server/src/auth/service.ts`) and bearer token lookup in `server/src/middleware/auth.ts` with your identity provider's JWT/OIDC verification middleware or reverse-proxy identity headers.
   - Map the verified subject claim (`sub` / email) to the user identity expected by `requireDailyQuoteQuota` and quote attribution.
3. **Database & Quota Policy (`server/src/db/` & `server/src/middleware/`):**
   - Swap `node:sqlite` queries in `server/src/db/repository.ts` and `server/src/db/schema.ts` for a PostgreSQL pool (`pg` or Drizzle/Prisma) when running multiple stateless API replicas.
   - Adjust `DAILY_QUOTE_LIMIT` and window reset logic in `server/src/middleware/quota.ts` (or back it with Redis) to match organizational tiering.

---

## Deployment

Automated CI/CD is defined in `.github/workflows/ci.yml`:

```text
push to main -> test -> build -> deploy (Railway + Netlify)
```

The `deploy` job runs only on `push` to `main` after `test` and `build` succeed. Pull requests execute `test`, `build`, and CodeQL analysis only.

Required repository secrets:

| Secret | Purpose |
|---|---|
| `RAILWAY_API_TOKEN` | Railway API token for deploying `<SERVICE_NAME>` in `<RAILWAY_PROJECT_ID>` (`production`). |
| `NETLIFY_AUTH_TOKEN` | Netlify personal access token. |
| `NETLIFY_SITE_ID` | Target Netlify site ID (`<NETLIFY_SITE_ID>`). |

### Frontend (Netlify)

CI builds `@custom-crm/web` with `VITE_API_URL` configured and deploys the prebuilt bundle:

```bash
npm run build -w @custom-crm/web
netlify deploy --prod --no-build --dir=web/dist --filter @custom-crm/web --site "$NETLIFY_SITE_ID"
```

### Backend (Railway / Docker)

The multi-stage [Dockerfile](Dockerfile) (`node:26-slim`) builds both workspaces and runs `@custom-crm/api` in production with SQLite mounted at `/app/data`:

```bash
railway up --ci --project <RAILWAY_PROJECT_ID> --environment production --service <SERVICE_NAME>
```

Ensure `APP_BASE_URL` points to the deployed frontend origin so email verification links resolve to the UI.

---

## Project Structure

```text
custom-crm-quoting-ai-agent/
├─ .github/
│  ├─ workflows/
│  │  ├─ ci.yml                   # test, build, Railway + Netlify deploy
│  │  └─ codeql.yml               # CodeQL static analysis
│  ├─ ISSUE_TEMPLATE/             # bug report template & config
│  ├─ CODEOWNERS                  # required owner review
│  ├─ PULL_REQUEST_TEMPLATE.md
│  └─ dependabot.yml              # grouped weekly dependency updates
├─ server/
│  ├─ src/
│  │  ├─ auth/                    # routes, service, email providers, crypto helpers
│  │  ├─ db/                      # schema, migrations, repository
│  │  ├─ middleware/              # auth gate, daily quota
│  │  ├─ agent.ts                 # tool-calling loop
│  │  ├─ app.ts                   # Express app, security headers, rate limiters
│  │  ├─ quote-service.ts         # draft + approval workflow
│  │  └─ tools.ts                 # pricing, history, draft tools
│  ├─ scripts/                    # Gmail OAuth refresh-token helper
│  └─ test/                       # 4 Vitest suites (22 tests)
├─ web/
│  └─ src/
│     ├─ components/              # landing, auth, quote form/preview, trace
│     ├─ api.ts                   # typed API client
│     └─ App.tsx                  # routing and authenticated workspace
├─ Dockerfile
├─ docker-compose.yml
├─ netlify.toml
├─ SECURITY.md
└─ .env.example
```

---

## License

[MIT](LICENSE)
