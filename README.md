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
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/ongunakaycom/custom-crm-quoting-ai-agent" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-24-green?logo=node.js" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Railway-Backend-2e0854?logo=railway" alt="Railway Backend" />
</p>

**Portfolio Project · Human-in-the-Loop AI Quoting MVP**

A full-stack reference MVP demonstrating secure AI-mediated quoting workflow with **live Google Gemini tool calling**, server-authoritative pricing, mandatory human approval gates, per-user daily usage quotas, audit-logged CRM sync, and secure user registration/authentication. Built with Node.js 24, TypeScript, Express, React 19, Vite, Tailwind CSS 4, and SQLite.

> **⚡️ Secure Access:** Protected by database-backed multi-user authentication. AI never approves or writes to CRM — authenticated human reviewer does.

---

## ✨ Core Features (Portfolio Highlights)

| Feature | Why It Matters |
|---|---|
| **Live Gemini Agent** | Google Gemini (`gemini-3.5-flash-lite` via the OpenAI-compatible endpoint) drives a multi-round tool-calling loop with thought-signature support; falls back to a deterministic demo client when no key is configured. |
| **Daily Usage Quota** | Each authenticated user gets **3 quote drafts per day** (Europe/Istanbul midnight reset), enforced server-side in SQLite — visible in the UI so users can plan. |
| **Human-in-the-Loop** | AI drafts, human approves. No automated CRM writes — explicit approval gate prevents accidental data writes. |
| **Server-Authoritative Pricing** | Prices and totals calculated server-side from authoritative catalog; LLM cannot supply untrusted prices. |
| **Full Audit Trail** | Every prompt, tool call, approval, and status transition persisted in `quote_events` SQLite table for compliance and observability. |
| **Idempotent CRM Sync** | CRM write-back only after explicit approval; repeated requests are safe and never create duplicate records. |
| **Multi-User Authentication** | Database-backed scrypt password hashing, session tokens, registration, login, and protected dashboard access. |
| **Modern Tech Stack** | Node.js 24 + TypeScript + Express + React 19 + Vite + Tailwind CSS 4 + `node:sqlite` — no native dependencies, zero configuration. |

---

## 🏗️ Architecture (Safe-by-Design)

```mermaid
flowchart LR
    U[Sales User] --> W[React + Vite Frontend]
    W -->|POST /api/quotes| A[Express API]
    A --> G[Quoting Agent]
    G -->|tool call| P[Pricing Rules]
    G -->|tool call| H[Customer History]
    G -->|tool call| D[Draft Line Items]
    G --> Q[(SQLite Quotes)]
    G --> E[(quote_events Audit Log)]
    W -->|human approval| A
    A -->|only after approval| C[Mock CRM Adapter]
    C --> R[(crm_records)]
    A --> E
```

### Security Model (Key for Portfolios)

- **LLM Never Receives Approval or CRM Tools:** The agent can read pricing and customer history, but approval and CRM write operations exist **only** in the authenticated-by-flow review endpoint.
- **Server-Calculated Totals:** Discount percentages (0–15%) are accepted from the LLM, but subtotals and totals are always recalculated server-side — the LLM cannot bypass price authority.
- **Human-Approved CRM Write:** CRM adapter is invoked exclusively via `POST /api/quotes/:id/approve` after human confirmation.
- **Per-User Daily Quota:** Quote creation requires a session; a SQLite-backed middleware caps each user at 3 drafts per Europe/Istanbul day (`429` beyond), with a live remaining-allowance pill in the dashboard header.
- **Secure Headers & Rate Limiting:** Express `helmet` and `express-rate-limit` (30 quote requests/min, 20 approvals/min) protect against common web attacks and abuse.

---

## 🤖 LLM Configuration

The agent runs on Google Gemini through the OpenAI-compatible API, configured via environment variables:

| Variable | Value | Purpose |
|---|---|---|
| `LLM_API_KEY` | Google AI Studio key | Enables live mode — without it the deterministic demo client is used. |
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai/` | Gemini's OpenAI-compatible endpoint. |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Any OpenAI-compatible tool-calling model works. |

Gemini 3.x requires **thought signatures** to be echoed back across tool-calling rounds — the client preserves and replays `extra_content` on each round, so multi-round function calling works without degraded performance.

---

## 🚀 Live Deployment (Portfolio Ready)

- **Frontend:** [https://custom-crm-quoting-frontend.netlify.app](https://custom-crm-quoting-frontend.netlify.app)
- **Backend API:** [https://delightful-light-production-786b47ba.up.railway.app](https://delightful-light-production-786b47ba.up.railway.app)

### Deployment Architecture

The project is deployed as a split-stack architecture:

1. **Frontend:** Vite React app (Tailwind CSS 4) statically hosted on **Netlify**, with `VITE_API_URL` pointing at the Railway backend root (API paths are prefixed client-side).
2. **Backend:** Express/Node.js service hosted on **Railway**, running in live Gemini mode and persisting data on a mounted SQLite volume that survives redeploys.
3. **Connectivity:** Frontend uses HTTPS to communicate with the Railway API, protected by Express security headers, rate limiting, and CORS allow-listing.

### Combined Diagram

```text
┌─────────────┐     HTTPS      ┌─────────────────────┐
│  Netlify    │ ─────────────▶ │  Railway (API)    │
│ (React + Vite)│              │  Express + SQLite  │
└─────────────┘              └─────────────────────┘
          │                          │
          │  POST /api/quotes      │
          ▼                          │
     Human Approval Gate          │
          │                          │
          └──────────────▶          │
                              Mock CRM Sync
```

### Alternative: Local Development

```bash
# Start both servers concurrently
npm run dev

# Backend: http://localhost:3000  (API)
# Frontend:  http://localhost:5173 (UI)
# Health:    GET http://localhost:3000/api/health
```

---

## 📦 Quick Start (Local)

```bash
# Install
npm install

# Run locally
npm run dev

# Open browser to http://localhost:5173
# Register an account or sign in, then try: "Quote 20 Pro seats and onboarding for Acme."
```

---

## 🧪 Test Suite

All critical flows are verified:

```bash
npm test  # → 17 Vitest tests pass across auth, quote-flow, quota, and tools
```

Test coverage includes:
- User registration, login, session validation, and revocation
- Live or deterministic multi-round tool calling → `PENDING_APPROVAL` draft creation
- **Daily quota:** anonymous quote creation rejected (`401`), 3 drafts per user per day enforced (`429`), per-user usage tracking via `GET /api/usage`
- CRM write-back blocked until human approval; idempotent on repeat
- Audit log: prompts, tool calls, approval, status transitions, CRM sync
- Authoritative price/total calculation and invalid input rejection

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Runtime** | Node.js 24 ( `node:sqlite` built-in ) |
| **Language** | TypeScript (strict mode) |
| **Backend** | Express 5, Vitest, tsx, Docker |
| **LLM** | Google Gemini (`gemini-3.5-flash-lite`, OpenAI-compatible endpoint, thought-signature support) |
| **Frontend** | React 19, Vite, TSX, Tailwind CSS 4 (fixed light design system) |
| **Infrastructure** | Docker, GitHub Actions CI, Railway (persistent SQLite volume) / Netlify deployment |

---

## 📜 License

MIT © 2026 Ongun Akay

---

## 📬 Contact & Portfolio

- **GitHub:** [https://github.com/ongunakaycom/custom-crm-quoting-ai-agent](https://github.com/ongunakaycom/custom-crm-quoting-ai-agent)
- **Case Study:** [https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent](https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent)
- **Built with:** Node.js, TypeScript, React, Express, SQLite, Vite
