# Behavior Analyst AI Copilot

A HIPAA-aware, multi-tenant clinical decision-support SaaS for Board Certified Behavior Analysts (BCBAs).

## Architecture

```
bcba-copilot/
├── api/          Node.js + Express backend (TypeScript, strict mode)
├── web/          React + Vite frontend (TypeScript, strict mode)
├── shared/       Shared enums, DTOs, and request/response types
└── docker-compose.yml   PostgreSQL + Weaviate + MinIO
```

## Quick Start

### 1. Start infrastructure
```bash
docker compose up -d
```

### 2. Configure environment
```bash
cp api/.env.example api/.env
# Edit api/.env — set JWT_SECRET, JWT_REFRESH_SECRET, KMS_KEY, ANTHROPIC_API_KEY
```

### 3. Install dependencies
```bash
npm install        # root (installs all workspaces)
```

### 4. Run database migrations
```bash
cd api && npx prisma migrate dev --name init
```

### 5. Start servers
```bash
npm run dev        # starts api (port 3001) + web (port 5173) concurrently
```

## What's Built (Phases 0–4)

### Phase 0 — Scaffold
- Monorepo with api / web / shared workspaces
- Express with helmet, cors, morgan, Zod validation
- Prisma ORM connected to PostgreSQL
- JWT auth middleware (access + refresh tokens)
- Vite + React + TypeScript + Tailwind CSS
- Docker Compose for local dev

### Phase 1 — Data Layer + Auth
- All Prisma models: Account, User, Client, Behavior, Intervention, Document, Session, Message, AuditLog
- AES-256-CBC encryption for User.email at rest
- AuthService: register (creates Account + ADMIN User), login, refresh
- ClientService, BehaviorService, AuditService (write-only, append-only)
- BAA gate: ClientService.create() throws 403 if baa_signed_at is null
- All queries include account_id WHERE clause (multi-tenant isolation)
- React screens: Login, Register, Dashboard, New Client (PII warning + alias detection), Client Profile (tabbed)

### Phase 2 — RAG Pipeline
- DocumentService: upload to MinIO → chunk (512 tokens, 50 overlap) → embed → upsert to Weaviate
- All Weaviate queries require BOTH account_id AND client_id filters
- ContextAssemblyService: assembles client record + active behaviors + last 3 interventions + top-5 semantic chunks
- DocumentUploader component: drag-drop, progress bar, PII scan status badges

### Phase 3 — AI Modules
- PromptTemplateService: system prompts for Consultation, Intervention Generation, Plan Review
- AIService: full prompt assembly → Anthropic streaming API → SSE to client → audit log
- All three clinical modes fully wired
- StructuredOutputRenderer: detects BIP / Plan Review schema, renders collapsible section cards
- ClinicalChatInterface: streaming, module selector, context strip, copy button
- DisclaimerBanner on every AI response
- SessionsPage: split-panel session list + chat

### Phase 4 — Safety + Compliance
- requireRole() RBAC middleware applied to all sensitive routes
- VIEWER role blocked from session creation and AI message endpoints
- /admin/audit: filterable, paginated, append-only audit log (ADMIN only, no prompt content)
- /admin/settings: BAA sign toggle, data region, subscription tier, user roster with role management
- AdminRoute frontend guard redirects non-admins
- All open TypeScript strict-mode errors resolved

## Security Properties
- Multi-tenant: every DB query includes account_id in WHERE clause
- PII protection: User.email encrypted AES-256-CBC; no client aliases/behaviors in app logs
- Weaviate: dual account_id + client_id filter on every query — never single-scoped
- AI prompts: never include real names, DOBs, SSNs, or direct identifiers
- Audit log: append-only, no update/delete, prompt content never stored
- RBAC: ADMIN / SUPERVISOR / CLINICIAN / VIEWER enforced at middleware layer

## Environment Variables
See `api/.env.example` for all required variables.
