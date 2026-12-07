# DisasterAI

**AI-assisted emergency response coordination platform — built on a strict human-in-the-loop architecture.**

> **AI advises. Authorities decide.**  
> Every automated hazard classification, priority score, and dispatch plan is strictly advisory. No response unit is ever committed or dispatched without explicit human authority approval, backed by database row-level locks and an append-only audit trail.

---

## Table of Contents

- [Overview & Key Capabilities](#overview--key-capabilities)
- [Architecture & Backend Flowcharts](#architecture--backend-flowcharts)
  - [1. System & Deployment Architecture](#1-system--deployment-architecture)
  - [2. Backend Modular-Monolith Layer & Request Flow](#2-backend-modular-monolith-layer--request-flow)
  - [3. LangGraph AI Triage Pipeline](#3-langgraph-ai-triage-pipeline)
  - [4. Incident Lifecycle State Machine](#4-incident-lifecycle-state-machine)
- [Routes & Application Surface](#routes--application-surface)
- [Priority Scoring & Deterministic Allocation](#priority-scoring--deterministic-allocation)
- [Backend API Surface](#backend-api-surface)
- [Tech Stack](#tech-stack)
- [Architectural Invariants & Safety Guarantees](#architectural-invariants--safety-guarantees)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Environment Setup](#1-environment-setup)
  - [2. Database Migrations & Seed Data](#2-database-migrations--seed-data)
  - [3. Run Locally](#3-run-locally)
- [Testing, Linting & Verification](#testing-linting--verification)
- [Deployment (Render Single Web Service)](#deployment-render-single-web-service)
- [Architecture Decision Records](#architecture-decision-records)
- [Future Prospects & Roadmap](#future-prospects--roadmap)

---

## Overview & Key Capabilities

DisasterAI coordinates emergency incident intake, AI-assisted triage, deterministic resource allocation, and authority dispatch across four integrated experiences:

- **Public Landing Experience (`/`)**: Explains the platform end-to-end with an interactive **Priority Scoring Simulator** (live recalculation of hazard, people affected, urgency, and risk flags), a deterministic **Allocation Planner** preview, an **8-step Incident Lifecycle Stepper** synchronized with an architectural **Advisor Diagram**, and core operational **Safeguards**.
- **Interactive Authority Demo (`/demo/authority`)**: A full client-only command simulation running in-browser over synthetic data (`DEMO_ENABLED`) with zero `/api` network requests—allowing visitors to inspect queues, approve/reject dispatches, override priority, and resolve incidents safely.
- **Citizen Portal (`/citizen`)**: Authenticated emergency report submission with idempotency keys, geolocation capture, and adaptive status polling (`Submitted` → `Analyzing` → `Pending Review` → `Dispatched` → `Resolved`).
- **Authority Command Center (`/authority`)**: Role-protected operational workspace featuring a ranked incident queue, AI triage summaries, deterministic dispatch recommendations, Leaflet geospatial map overlays, fleet/unit inventory (`/authority/resources`), hospital bed capacity tracking (`/authority/hospitals`), and append-only audit timelines.

---

## Architecture & Backend Flowcharts

DisasterAI is structured as a **modular monolith** with strict architectural boundaries enforced by `import-linter` contracts. Business logic, AI advisory orchestration, and database persistence never leak across layer boundaries.

### 1. System & Deployment Architecture

```mermaid
flowchart TD
    subgraph Client["Browser — React 19 SPA"]
        direction LR
        Public["Public Surface\n/ & /demo/authority"]:::client
        Citizen["Citizen Portal\n/citizen"]:::client
        Authority["Authority Command\n/authority"]:::client
    end

    subgraph Edge["FastAPI Security & Routing"]
        direction LR
        Middleware["RequestContextMiddleware\nRequest ID • 100 KiB Cap • CSRF"]:::amber
        API["REST API\n/api/v1/*"]:::api
        Middleware --> API
    end

    subgraph Core["Modular-Monolith Core"]
        direction LR
        Workflow["Workflow Orchestration\napp/modules/workflow/"]:::workflow
        Triage["Pure Triage Engine\ntriage/"]:::pure
        AI["Advisory AI Pipeline\nai/"]:::ai
        Repo["Repositories\nSQLAlchemy 2.x"]:::data
    end

    subgraph External["Data & External Services"]
        direction LR
        Gemini["Google Gemini API\nAdvisory LLM"]:::ai
        PG[("PostgreSQL 16\nNeon Cloud")]:::db
    end

    Public -.->|"Static SPA assets"| Edge
    Citizen -->|"HTTPS + JWT Cookie + CSRF"| Edge
    Authority -->|"HTTPS + JWT Cookie + CSRF"| Edge
    API --> Workflow
    Workflow --> Triage
    Workflow --> AI
    Workflow --> Repo
    AI -->|"Structured extraction"| Gemini
    Repo -->|"Sync psycopg 3"| PG

    classDef client fill:#1e3a8a,stroke:#60a5fa,stroke-width:1.5px,color:#eff6ff
    classDef amber fill:#78350f,stroke:#fbbf24,stroke-width:1.5px,color:#fef3c7
    classDef api fill:#0f766e,stroke:#2dd4bf,stroke-width:1.5px,color:#f0fdfa
    classDef workflow fill:#1d4ed8,stroke:#93c5fd,stroke-width:1.5px,color:#eff6ff
    classDef pure fill:#065f46,stroke:#34d399,stroke-width:1.5px,color:#ecfdf5
    classDef ai fill:#5b21b6,stroke:#c084fc,stroke-width:1.5px,color:#f5f3ff
    classDef data fill:#155e75,stroke:#22d3ee,stroke-width:1.5px,color:#ecfeff
    classDef db fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#e0f2fe
```

### 2. Backend Modular-Monolith Layer & Request Flow

Every backend request follows a strict one-way dependency path: **Router → Workflow / Service → Repository → Database**. Routers never touch SQLAlchemy sessions or ORM models, `triage/` remains pure Python with zero I/O, and `ai/` never accesses repositories or database models directly.

```mermaid
flowchart TD
    Req(["Incoming HTTP Request (/api/v1/*)"]):::entry --> MW["RequestContextMiddleware\nX-Request-ID • 100 KiB Cap • X-Requested-With: fetch"]:::amber
    MW --> Router["Feature Router\nauth • reports • incidents • resources • hospitals • health"]:::api
    Router -->|"Pydantic v2 Validation & Role Guard"| WF["Workflow Layer\napp/modules/workflow/"]:::workflow

    subgraph Workflows["Cross-Module Use Cases"]
        direction LR
        WIntake["submit_report.py\nrun_analysis.py\nrecompute_plan.py"]:::workflow
        WDecision["approve.py (FOR UPDATE)\nreject.py • resolve.py\nsweep.py"]:::workflow
    end

    WF --> Workflows

    Workflows -->|"Plain data in / out"| TriageMod["triage/\nPure Python: priority, geo, allocation, rules"]:::pure
    Workflows -->|"Plain data in / out"| AIMod["ai/\nLangGraph + Gemini + Circuit Breaker"]:::ai
    Workflows -->|"Transactional persistence"| Repos["Repositories\nincidents • resources • hospitals • audit • users"]:::data

    Repos --> DB[("PostgreSQL 16 (Neon)\nRow Locks • Partial Unique Index • Append-Only audit_logs")]:::db

    classDef entry fill:#312e81,stroke:#818cf8,stroke-width:1.5px,color:#eef2ff
    classDef amber fill:#78350f,stroke:#fbbf24,stroke-width:1.5px,color:#fef3c7
    classDef api fill:#0f766e,stroke:#2dd4bf,stroke-width:1.5px,color:#f0fdfa
    classDef workflow fill:#1d4ed8,stroke:#93c5fd,stroke-width:1.5px,color:#eff6ff
    classDef pure fill:#065f46,stroke:#34d399,stroke-width:1.5px,color:#ecfdf5
    classDef ai fill:#5b21b6,stroke:#c084fc,stroke-width:1.5px,color:#f5f3ff
    classDef data fill:#155e75,stroke:#22d3ee,stroke-width:1.5px,color:#ecfeff
    classDef db fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#e0f2fe
```

### 3. LangGraph AI Triage Pipeline

The AI pipeline (`backend/app/modules/ai/graph.py`) runs a 3-node LangGraph workflow. Only the first node invokes the LLM; priority scoring and unit/hospital allocation are executed by deterministic pure-Python functions. If the LLM fails, times out, violates schema validation, or trips the circuit breaker (`ai/limiter.py`), the incident safely falls back to `needs_manual_review = True` and moves to `PENDING_REVIEW` so human operators are never blocked.

```mermaid
flowchart TD
    Start(["START: Raw Citizen Report"]):::entry --> Analysis["Analysis Agent\nGemini LLM + Pydantic Schema"]:::ai

    Analysis -->|"Valid structured hazard, urgency, casualties, risk flags"| Priority["Priority Agent\nPure triage/priority.py (Score 0-100 & Tier)"]:::pure
    Analysis -->|"Timeout / API Error / Schema Mismatch / Circuit Open"| Fallback["Manual Review Fallback\nneeds_manual_review = true"]:::amber

    Priority --> Alloc["Allocation Agent\nPure triage/allocation.py (Units + Hospital)"]:::pure
    Alloc --> Pending(["END: Incident -> PENDING_REVIEW"]):::done
    Fallback --> Pending

    classDef entry fill:#312e81,stroke:#818cf8,stroke-width:1.5px,color:#eef2ff
    classDef ai fill:#5b21b6,stroke:#c084fc,stroke-width:1.5px,color:#f5f3ff
    classDef pure fill:#065f46,stroke:#34d399,stroke-width:1.5px,color:#ecfdf5
    classDef amber fill:#78350f,stroke:#fbbf24,stroke-width:1.5px,color:#fef3c7
    classDef done fill:#1e40af,stroke:#60a5fa,stroke-width:2px,color:#eff6ff
```

### 4. Incident Lifecycle State Machine

```mermaid
stateDiagram-v2
    classDef submitted fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff
    classDef analyzing fill:#5b21b6,stroke:#c084fc,color:#f5f3ff
    classDef pending fill:#78350f,stroke:#fbbf24,color:#fef3c7
    classDef dispatched fill:#0f766e,stroke:#2dd4bf,color:#f0fdfa
    classDef resolved fill:#065f46,stroke:#34d399,color:#ecfdf5
    classDef rejected fill:#881337,stroke:#fb7185,color:#fff1f2

    [*] --> SUBMITTED: Citizen submits report (idempotency enforced)
    SUBMITTED --> ANALYZING: run_analysis starts
    ANALYZING --> PENDING_REVIEW: AI triage + deterministic plan ready
    ANALYZING --> PENDING_REVIEW: AI failure / timeout or stale sweep fallback
    PENDING_REVIEW --> DISPATCHED: Authority approves (FOR UPDATE unit lock + expected_version)
    PENDING_REVIEW --> REJECTED: Authority rejects with recorded reason
    DISPATCHED --> RESOLVED: Authority resolves incident & releases assigned units
    REJECTED --> [*]
    RESOLVED --> [*]

    class SUBMITTED submitted
    class ANALYZING analyzing
    class PENDING_REVIEW pending
    class DISPATCHED dispatched
    class RESOLVED resolved
    class REJECTED rejected
```

---

## Routes & Application Surface

| Surface | Route | Access | Purpose |
| :--- | :--- | :--- | :--- |
| **Landing Page** | `/` | Public | Product overview, live priority/allocation sandboxes, 8-step lifecycle walkthrough |
| **Authority Demo** | `/demo/authority` | Public | Client-only interactive command center over synthetic incidents (zero backend calls) |
| **System Status** | `/status` | Public | Live API & database health check view |
| **Authentication** | `/login`, `/register` | Public | JWT HTTP-only cookie login and citizen registration |
| **Citizen Portal** | `/citizen` | Citizen | Submit emergency reports and track live status updates |
| **Command Overview** | `/authority` | Authority | Operational KPIs, incident queue, and geospatial overview |
| **Incident Queue** | `/authority/incidents` | Authority | Triage details, AI rationale, priority override, approve / reject / resolve actions |
| **Response Units** | `/authority/resources` | Authority | Manage ambulance, fire, and rescue unit availability and coordinates |
| **Hospitals** | `/authority/hospitals` | Authority | Track hospital emergency bed capacity, ICU availability, and status |

---

## Priority Scoring & Deterministic Allocation

1. **Transparent Priority Formula (`triage/priority.py`)**:
   - **35%** Hazard severity weight
   - **30%** People affected
   - **25%** Urgency level (`low`, `medium`, `high`, `critical`)
   - **10%** Additional risk flags
   - **Severity Bands**: `>= 75` **Critical** · `>= 50` **High** · `>= 25` **Medium** · `< 25` **Low**
   - Authorities can override the computed priority with a mandatory recorded reason.

2. **Deterministic Allocation (`triage/allocation.py` & `triage/geo.py`)**:
   - Computes straight-line **haversine** distance and estimated travel time (ETA) from the incident to all available response units and hospitals with free emergency beds.
   - Breaks equal-distance ties deterministically by unit call sign so identical inputs always yield identical plans.
   - **No premature reservation**: Recommendations while `PENDING_REVIEW` do not lock resources. Availability is re-verified and locked atomically inside the `approve` transaction at the exact moment of human approval.

---

## Backend API Surface

All API routes are mounted under `/api/v1` via `backend/app/modules/__init__.py`:

| Prefix | Module | Responsibilities |
| :--- | :--- | :--- |
| `/api/v1/health` | `health` | Liveness and database readiness checks (used by `/status` and Render health probes) |
| `/api/v1/auth` | `auth` | Login, registration, logout, and current-session user profile via HTTP-only JWT cookies |
| `/api/v1/reports` | `reports` | Citizen report submission (`Idempotency-Key` support) and citizen-scoped report tracking |
| `/api/v1/incidents` | `incidents` | Authority incident queue, detail + audit timeline, priority override, AI re-analysis, approve, reject, resolve |
| `/api/v1/resources` | `resources` | Response unit fleet listing, status updates, and unit management |
| `/api/v1/hospitals` | `hospitals` | Hospital capacity listing, free/ICU bed updates, and hospital management |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.x (sync), psycopg 3, Alembic, Pydantic v2, Uvicorn |
| **AI & Triage** | LangGraph, `langchain-google-genai` (Gemini), pure-Python deterministic `triage/` module |
| **Database** | PostgreSQL 16 (Neon Cloud) |
| **Frontend** | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, TanStack Query 5, React Router 7, React Hook Form + Zod, Leaflet 1.9, self-hosted IBM Plex Sans & Mono (`@fontsource`) |
| **Testing & Quality** | `pytest`, `ruff`, `mypy` (strict on `core`, `shared`, `triage`), `import-linter`, `vitest`, Testing Library, `@playwright/test`, `@axe-core/playwright`, ESLint, `openapi-typescript` |

---

## Architectural Invariants & Safety Guarantees

- **Strict Layer Isolation (`import-linter`)**:
  - `triage/` cannot import FastAPI, SQLAlchemy, AI, or repository modules.
  - `ai/` cannot import repositories or ORM models.
  - Routers cannot import repositories or ORM models directly.
- **Concurrency-Safe Dispatch (`approve.py`)**:
  - Uses PostgreSQL `SELECT ... FOR UPDATE` row locks on selected response units, optimistic concurrency (`expected_version` check on the incident), and a partial unique index preventing a unit from holding multiple active dispatches simultaneously.
- **Idempotent Citizen Intake (`submit_report.py`)**:
  - Duplicate submissions with the same `Idempotency-Key` safely return the original incident without spawning duplicate records or AI runs.
- **Stale Incident Recovery (`sweep.py`)**:
  - On backend startup (and sweep triggers), incidents stuck in `ANALYZING` beyond the timeout threshold are safely transitioned to `PENDING_REVIEW` for manual authority review.
- **Security & Request Hardening (`core/middleware.py`)**:
  - HTTP-only JWT cookies, `X-Requested-With: fetch` CSRF enforcement on state-changing requests, 100 KiB request body limit, `X-Request-ID` correlation, and security headers.
- **Append-Only Audit Trail**:
  - Every state transition, AI analysis result, priority override, approval, rejection, and resolution is recorded in `audit_logs` with actor, timestamp, and reason.

---

## Repository Structure

```text
.
├── backend/
│   ├── alembic/                     # Database migrations
│   ├── app/
│   │   ├── core/                    # Config, DB lifecycle, security, errors, middleware, logging
│   │   ├── shared/                  # Shared base schemas and types
│   │   └── modules/
│   │       ├── auth/                # Cookie JWT auth & role guards
│   │       ├── users/               # User models & repositories
│   │       ├── reports/             # Citizen report schemas & endpoints
│   │       ├── incidents/           # Incident lifecycle models, repos, authority endpoints
│   │       ├── resources/           # Response unit inventory & endpoints
│   │       ├── hospitals/           # Hospital bed capacity & endpoints
│   │       ├── triage/              # Pure deterministic priority, geo, & allocation engine
│   │       ├── ai/                  # LangGraph pipeline, Gemini adapter, prompts, circuit breaker
│   │       ├── workflow/            # Cross-module use cases (submit, analyze, approve, reject, resolve, sweep)
│   │       ├── audit/               # Append-only audit log repository & helpers
│   │       └── health/              # Health check endpoints
│   ├── scripts/                     # seed.py, create_authority.py, reset_demo.py, check_invariants.py, llm_smoke.py
│   ├── tests/                       # Offline unit/API tests + isolated integration/test_postgres_live.py
│   └── pyproject.toml               # Ruff, Mypy, Pytest, and import-linter configuration
├── frontend/
│   └── src/
│       ├── app/                     # Router, providers, PublicLayout, ErrorBoundary
│       ├── features/
│       │   ├── landing/             # Hero, IncidentRun, WorkflowStepper, PriorityCard, AllocationCard, AdvisorDiagram, Safeguards
│       │   ├── demo/                # Client-only synthetic Authority Demo (/demo/authority)
│       │   ├── auth/                # Login & registration pages
│       │   ├── citizen-reports/     # Citizen report submission & live tracking
│       │   ├── authority-navigation/# Authority shell & layout
│       │   ├── authority-incidents/ # Queue, detail drawer, dispatch actions, audit timeline, Leaflet map
│       │   ├── resources/           # Response unit management
│       │   └── hospitals/           # Hospital capacity management
│       └── shared/
│           ├── api/                 # Fetch client (CSRF/cookies) & OpenAPI-generated schema.d.ts
│           ├── components/          # BrandMark, MetricCounters, PriorityFactorBars, AuditTimelineList, ConfirmActionDialog
│           └── domain/              # Pure TS priority & allocation engines mirroring backend triage/
├── docs/
│   ├── adr/                         # Architecture Decision Records (0001–0005)
│   ├── architecture.md              # System & module boundary specification
│   ├── data-model.md                # Relational schema reference
│   ├── api-conventions.md           # Envelopes, errors, CSRF, pagination
│   ├── runbook.md                   # Operational procedures
│   └── onboarding.md                # Developer onboarding
├── package.json                     # Root convenience scripts
└── render.yaml                      # Single-service Render deployment blueprint
```

---

## Getting Started

### Prerequisites

- **Python** 3.12+
- **Node.js** 20+ & **npm**
- **PostgreSQL 16** (e.g., [Neon](https://neon.tech) or local Postgres)
- **Google Gemini API Key** (optional for offline tests; required for live AI analysis)

### 1. Environment Setup

Create `backend/.env` with your database and security settings:

```env
DATABASE_URL=postgresql+psycopg://user:password@host/dbname?sslmode=require
JWT_SECRET_KEY=replace-with-a-strong-random-secret
GEMINI_API_KEY=your-google-gemini-api-key
```

Install backend and frontend dependencies:

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# Frontend
cd ../frontend
npm install
```

### 2. Database Migrations & Seed Data

From the repository root (or inside `backend/`):

```bash
# Apply Alembic migrations
npm run migrate

# Seed demo units, hospitals, and sample accounts
npm run seed

# Optionally create an authority operator account directly
cd backend && .venv/bin/python scripts/create_authority.py
```

### 3. Run Locally

Start the FastAPI backend and Vite frontend in separate terminals from the project root:

```bash
# Terminal 1 — FastAPI API (http://localhost:8000)
npm run dev:api

# Terminal 2 — Vite Dev Server (http://localhost:5173)
npm run dev:web
```

If you change backend Pydantic schemas and want to regenerate TypeScript API types:

```bash
npm run gen:api
```

---

## Testing, Linting & Verification

The default backend test suite runs **100% offline** with zero live database or LLM dependency:

```bash
# Backend offline unit & API tests
npm run test:api

# Frontend unit & component tests (Vitest)
npm run test:web

# Lint backend (Ruff check & format) + frontend (ESLint)
npm run lint
```

Additional targeted checks inside `backend/` and `frontend/`:

```bash
# Backend strict type checking & architectural boundary enforcement
cd backend
.venv/bin/mypy app/core app/shared app/modules/triage
.venv/bin/lint-imports
.venv/bin/python scripts/check_invariants.py

# Isolated live PostgreSQL integration tests (requires DATABASE_URL)
.venv/bin/python -m pytest tests/integration/test_postgres_live.py -m live_db

# Frontend TypeScript check & production build
cd ../frontend
npm run type-check
npm run build
```

---

## Deployment (Render Single Web Service)

DisasterAI deploys as a single web service defined in `render.yaml` (see ADR `0005-single-render-web-service.md`):

1. Builds the React frontend (`frontend/dist`).
2. Serves the compiled SPA directly from FastAPI (`mount_frontend` in `backend/app/main.py`) alongside `/api/v1/*`, eliminating cross-origin cookie issues (see ADR `0002-cookie-auth-via-render-rewrite.md`).
3. Runs Alembic migrations before starting Uvicorn in production.

---

## Architecture Decision Records

Key engineering trade-offs are documented in `docs/adr/`:

- [`0001-modular-monolith-fastapi.md`](docs/adr/0001-modular-monolith-fastapi.md) — Why DisasterAI uses a modular monolith with `import-linter` boundaries instead of microservices.
- [`0002-cookie-auth-via-render-rewrite.md`](docs/adr/0002-cookie-auth-via-render-rewrite.md) — HTTP-only cookie authentication and same-origin routing strategy.
- [`0003-straight-line-distance-phase1.md`](docs/adr/0003-straight-line-distance-phase1.md) — Deterministic haversine distance & ETA model for initial release.
- [`0004-llm-advisor-not-actor.md`](docs/adr/0004-llm-advisor-not-actor.md) — Enforcing the "AI advises, authorities decide" safety boundary.
- [`0005-single-render-web-service.md`](docs/adr/0005-single-render-web-service.md) — Serving frontend static assets and API from a single Render web service.

---

## Future Prospects & Roadmap

Planned evolutions to expand operational fidelity while preserving the strict human-in-the-loop and deterministic allocation core:

- **Road-Network Routing & Traffic-Aware ETAs**: Upgrade `triage/geo.py` from straight-line haversine estimates to real road-network routing and live travel-time matrices (e.g., OSRM / Mapbox Directions) while preserving deterministic tie-breaking.
- **Real-Time Streaming Updates (WebSockets / SSE)**: Replace adaptive polling in the Citizen Portal and Authority Command Center with WebSocket or Server-Sent Event channels for sub-second queue and dispatch status updates.
- **Post-Dispatch Unit Reassignment**: Support releasing individual units, replacing en-route units, or attaching backup units to already-`DISPATCHED` incidents with full audit trail entries.
- **Citizen Media & Evidence Uploads**: Allow citizens to attach photos or short clips to emergency reports with object-storage presigned uploads, malware/size validation, and multimodal AI triage enrichment.
- **Guideline-Grounded RAG Advisor**: Augment the LangGraph analysis node with retrieval-augmented generation over verified municipal emergency SOPs and triage protocols, surfacing inline citations to authorities.
- **Multi-Jurisdiction Coordination & PostGIS**: Partition incidents, response fleets, and hospitals across regional authorities/districts and migrate spatial queries to PostGIS indexes for high-volume metropolitan deployments.
