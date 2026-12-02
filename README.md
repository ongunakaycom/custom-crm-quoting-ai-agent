# Custom CRM Quoting AI Agent

**Portfolio Project · Human-in-the-Loop AI Quoting MVP**

A full-stack reference MVP demonstrating secure AI-mediated quoting workflow with server-authoritative pricing, mandatory human approval gates, and audit-logged CRM sync. Built with Node.js 24, TypeScript, Express, React 19, Vite, and SQLite.

> **⚡️ Demo Mode:** Works immediately without API keys. AI never approves or writes to CRM — human reviewer does.

<p align="center">
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ongunakaycom/custom-crm-quoting-ai-agent/ci.yml?branch=main&label=CI" alt="CI" />
  </a>
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ongunakaycom/custom-crm-quoting-ai-agent/ci.yml?branch=main&label=Tests" alt="Tests" />
  </a>
  <a href="https://github.com/ongunakaycom/custom-crm-quoting-ai-agent/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/ongunakaycom/custom-crm-quoting-ai-agent" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-24-green" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-blue" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Demo%20Mode-Enabled-brightgreen" alt="Demo Mode" />
  <img src="https://img.shields.io/badge/Netlify-Frontend-00c7b7" alt="Netlify Frontend" />
  <img src="https://img.shields.io/badge/Railway-Backend-2e0854" alt="Railway Backend" />
</p>

---

## ✨ Core Features (Portfolio Highlights)

| Feature | Why It Matters |
|---|---|
| **Human-in-the-Loop** | AI drafts, human approves. No automated CRM writes — explicit approval gate prevents accidental data writes. |
| **Server-Authoritative Pricing** | Prices and totals calculated server-side from authoritative catalog; LLM cannot supply untrusted prices. |
| **Full Audit Trail** | Every prompt, tool call, approval, and status transition persisted in `quote_events` SQLite table for compliance and observability. |
| **Idempotent CRM Sync** | CRM write-back only after explicit approval; repeated requests are safe and never create duplicate records. |
| **Deterministic Demo Mode** | Reproducible in CI, interviews, and local demos without spending tokens or external API keys. |
| **Modern Tech Stack** | Node.js 24 + TypeScript + Express + React 19 + Vite + `node:sqlite` — no native dependencies, zero configuration. |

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
- **Secure Headers & Rate Limiting:** Express `helmet` and `express-rate-limit` protect against common web attacks and abuse.

---

## 🚀 Live Deployment (Portfolio Ready)

- **Frontend:** [https://custom-crm-quoting-frontend.netlify.app](https://custom-crm-quoting-frontend.netlify.app)
- **Backend API:** [https://delightful-light-production-786b47ba.up.railway.app](https://delightful-light-production-786b47ba.up.railway.app)

### Deployment Architecture

The project is deployed as a split-stack architecture:

1. **Frontend:** Vite React app statically hosted on **Netlify**, configured with `VITE_API_URL` pointing to the live backend.
2. **Backend:** Express/Node.js service hosted on **Railway**, persisting data in a managed SQLite volume.
3. **Connectivity:** Frontend uses HTTPS to communicate with the Railway API, protected by Express security headers and rate limiting.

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

# Run in demo mode (no API key needed)
npm run dev

# Open browser to http://localhost:5173
# Try: "Quote 20 Pro seats and onboarding for Acme."
```

---

## 🧪 Test Suite

All critical flows are verified:

```bash
npm test  # → 5 Vitest tests pass
```

Test coverage includes:

- Deterministic multi-round tool calling → `PENDING_APPROVAL` draft creation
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
| **Frontend** | React 19, Vite, TSX, CSS Modules |
| **Infrastructure** | Docker, GitHub Actions CI, Railway / Netlify deployment |

---

## 📜 License

MIT © 2026 Ongun Akay

---

## 📬 Contact & Portfolio

- **GitHub:** [https://github.com/ongunakaycom/custom-crm-quoting-ai-agent](https://github.com/ongunakaycom/custom-crm-quoting-ai-agent)
- **Case Study:** [https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent](https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent)
- **Built with:** Node.js, TypeScript, React, Express, SQLite, Vite

---

### ⚠️ Production Notes (For Interview Discussion)

> This MVP intentionally omits authentication, billing, email delivery, and a production CRM adapter. For production: add reviewer identity/authz, transactional outbox delivery, secret management, rate limiting, retention policy, and a real CRM integration. The human-in-the-loop pattern and server-authoritative pricing are the core safety primitives you can extend directly.
