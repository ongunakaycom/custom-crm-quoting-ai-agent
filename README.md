> **Architecture Case Study:** Read the full system design, data flow, and production metrics at [ongunakay.com/case-studies/custom-crm-quoting-ai-agent](https://ongunakay.com/case-studies/custom-crm-quoting-ai-agent).

# Custom CRM Quoting AI Agent

A full-stack reference MVP for a safe, observable quoting agent. It reads authoritative pricing and customer context through LLM tools, drafts a quote, and stops at a mandatory human approval gate before writing to a mock CRM adapter.

**Stack:** Node.js 24 · TypeScript · Express · React · Vite · SQLite (`node:sqlite`) · Vitest · Docker

## What works end to end

- Deterministic demo mode with no API key and no external services.
- Optional OpenAI-compatible live LLM mode with real multi-round tool calling.
- Server-authoritative pricing, quantity validation, discounts, and totals.
- `PENDING_APPROVAL → APPROVED → SYNCED` lifecycle.
- CRM write-back is impossible before `POST /api/quotes/:id/approve`.
- Every prompt, tool call, approval, and status transition is persisted in `quote_events`.
- Idempotent mock CRM sync prevents duplicate records.
- Minimal React review interface with quote preview and live event trace.

## Architecture

```mermaid
flowchart LR
    U[Sales user] --> W[React + Vite]
    W -->|POST /api/quotes| A[Express API]
    A --> G[Quoting agent]
    G -->|tool call| P[Pricing rules]
    G -->|tool call| H[Customer history]
    G -->|tool call| D[Draft line items]
    G --> Q[(SQLite quotes)]
    G --> E[(quote_events audit log)]
    W -->|human approval| A
    A -->|only after approval| C[Mock CRM adapter]
    C --> R[(crm_records)]
    A --> E
```

The LLM never receives approval or CRM write tools. Those capabilities exist only in the authenticated-by-flow approval endpoint used by the reviewer UI.

## Quick start

### Prerequisites

- Node.js 24 or newer
- npm 10 or newer

Node 24 is required because the project uses the built-in `node:sqlite` module. No PostgreSQL server, Python runtime, or native SQLite package is needed.

```bash
git clone https://github.com/ongunakaycom/custom-crm-quoting-ai-agent.git
cd custom-crm-quoting-ai-agent
npm install
npm run dev
```

Open **http://localhost:5173**. The backend starts on **http://localhost:3000** and Vite proxies `/api` requests to it.

The default request is ready to run:

> Quote 20 Pro seats and onboarding for Acme.

Click **Draft quote**, inspect the line items and trace, then click **Approve & Sync to CRM**.

### Deterministic demo mode

Leave `LLM_API_KEY` empty. The demo agent performs the same tool sequence on every run:

1. `get_pricing_rules`
2. `check_crm_customer_history`
3. `draft_quote_line_items`
4. Final review-ready response

This makes the repository reproducible in CI, interviews, and local demos without spending tokens.

### Live LLM mode

```bash
cp .env.example .env
```

Set the following values in `.env`:

```dotenv
LLM_API_KEY=your_api_key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

Any OpenAI-compatible `/chat/completions` endpoint that supports function tools can be used. Restart `npm run dev` after changing environment variables.

## Docker

```bash
docker compose up --build
```

Open **http://localhost:3000**. SQLite data is persisted in the `quote-data` volume. The container runs in demo mode unless `LLM_API_KEY` is supplied.

## Test and build

```bash
npm test
npm run build
npm start
```

`npm start` serves the built React app and API from **http://localhost:3000**.

The test suite covers:

- Multi-round deterministic tool calling.
- Server-side quote calculations and invalid tool input.
- Approval gate and zero pre-approval CRM records.
- Idempotent CRM write-back.
- Prompt, tool, approval, and status audit events.

## API

### Create a pending quote

```bash
curl -X POST http://localhost:3000/api/quotes \
  -H 'Content-Type: application/json' \
  -d '{
    "customerId": "acme",
    "request": "Quote 20 Pro seats and onboarding for Acme."
  }'
```

Response highlights:

```json
{
  "quote": {
    "id": "generated-uuid",
    "status": "PENDING_APPROVAL",
    "currency": "USD",
    "subtotalCents": 173000,
    "discountCents": 8650,
    "totalCents": 164350,
    "crmRecordId": null
  }
}
```

Money values are integer cents. Creating a quote does **not** insert a `crm_records` row.

### Approve and sync

```bash
curl -X POST http://localhost:3000/api/quotes/QUOTE_ID/approve \
  -H 'Content-Type: application/json' \
  -d '{"approvedBy":"sales-reviewer"}'
```

The endpoint records the approval, changes the status to `APPROVED`, calls the mock CRM adapter, records the CRM event, and finishes in `SYNCED`. Repeating the request is safe and does not duplicate the CRM record.

### Read a quote and its audit trail

```bash
curl http://localhost:3000/api/quotes/QUOTE_ID
```

### Health check

```bash
curl http://localhost:3000/api/health
```

## Tool contracts

| Tool | Purpose | Side effects |
| --- | --- | --- |
| `get_pricing_rules` | Returns authoritative SKUs and unit prices | None |
| `check_crm_customer_history` | Returns mock customer context | Read only |
| `draft_quote_line_items` | Validates SKUs/quantities and calculates totals | None |
| `POST /api/quotes/:id/approve` | Records human approval and syncs the quote | Writes quote, audit log, and mock CRM record |

The agent can request a discount from 0–15%, but prices and totals are always recalculated by the server. The LLM cannot supply trusted prices directly.

## Project structure

```text
custom-crm-quoting-ai-agent/
├── server/
│   ├── src/
│   │   ├── agent.ts              # Multi-round tool-calling loop
│   │   ├── app.ts                # HTTP API and static web serving
│   │   ├── crm.ts                # Idempotent mock CRM adapter
│   │   ├── db/                   # SQLite schema and repository
│   │   ├── llm.ts                # Demo and OpenAI-compatible clients
│   │   ├── quote-service.ts      # Approval and write-back lifecycle
│   │   ├── tools.ts              # Tool schemas and authoritative logic
│   │   └── types.ts
│   └── test/                     # Tool and end-to-end API tests
├── web/
│   └── src/
│       ├── components/           # Intake, preview, and trace panels
│       ├── api.ts
│       └── App.tsx
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## Data and safety notes

- The bundled CRM and customer records are fictional demo data.
- Audit payloads can contain sales requests and tool outputs; protect the SQLite file accordingly.
- API keys are read only from environment variables and are never written to quote events.
- This MVP intentionally omits authentication, billing, email delivery, and a production CRM integration.
- For production, add reviewer identity/authz, transactional outbox delivery, secret management, rate limiting, retention policy, and a real CRM adapter.

## License

MIT © 2026 Ongun Akay
