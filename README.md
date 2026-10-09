# DisasterAI — Multi-Agent Disaster Response System

> Citizens report emergencies; an AI pipeline structures and prioritises them; a single authority reviews, edits, and approves a dispatch of seeded response units; the citizen sees status.

---

## What is DisasterAI?

DisasterAI is a production-grade, deployable-from-day-one modular monolith for rapid disaster response coordination:
- **Citizens** submit emergency reports (flood, fire, earthquake, building collapse, etc.) with GPS or manual coordinates.
- An **LLM-powered analysis pipeline** (LangGraph + Gemini) extracts hazards, urgency, people affected, and initial triage recommendations.
- A **human authority** reviews advisory AI proposals, optionally overrides triage metrics, checks resource fleet capacity, and authorizes unit dispatches.
- Seeded **response units** (ambulances, fire rescue trucks, rescue teams, medical teams) are assigned via deterministic nearest-unit allocation with concurrency safety.
- **Citizens track progress in real time** through empathetic, plain-English status updates without technical jargon or internal triage numbers.

---

## Architecture at a Glance

```
Browser (Citizen / Authority)
   │ HTTPS
   ▼
ONE Render Web Service
   │
   ├── FastAPI Application: /api/v1/*
   │   ├── Routers ──► Services / Workflows ──► Repositories ──► Database
   │   ├── AI Pipeline (LangGraph + Gemini) [Advisory Only]
   │   └── Pure Deterministic Triage (Haversine Allocation)
   │
   ├── React SPA Production Build: frontend/dist (Served statically)
   │
   ├── Neon PostgreSQL 16 (Pooled TLS connection via single DATABASE_URL)
   │
   └── Gemini API (Structured extraction & triage proposal)
```

### Local vs. Production Routing

- **Local Development:** Browser (`http://localhost:5173`) ──► Vite dev server ──► `/api` proxy ──► FastAPI (`http://localhost:8000`)
- **Production:** Browser ──► ONE Render Web Service (FastAPI serves compiled React assets from `frontend/dist` and API endpoints at `/api/v1/*`)

| Layer | Technology | Key Capabilities |
|---|---|---|
| **Frontend** | React 19 + TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form + Zod | Real-time adaptive polling, glassmorphic UI, responsive layouts, WCAG AA accessibility, root error boundary |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.x (sync), psycopg 3, Alembic, Pydantic v2 | Layered modular monolith, database transactions with row-level locks, HttpOnly JWT cookies |
| **AI Engine** | LangGraph, LangChain, `langchain-google-genai` (Gemini) | Structured schema extraction, advisory risk flags, retry/fallback mechanisms |
| **Triage Logic** | Pure Python 3.12 (Standard Library + Haversine) | Deterministic scoring, nearest-unit allocation, hospital bed selection, strictly independent of I/O |
| **Database** | PostgreSQL 16 (Neon cloud) | Relational integrity, check constraints, indexed coordinates, append-only timeline logs |
| **Hosting** | Render (Single Web Service) | Zero-downtime unified deployment of FastAPI API and React SPA |

---

## Phase 1 Milestones & Implementation Status

Phase 1 establishes a complete, robust, human-in-the-loop emergency response coordination platform:

| Milestone | Scope & Delivered Features | Status |
|---|---|---|
| **M1.1** | Repository skeleton, Dockerless workflow, Render deployment, Neon DB connection, offline CI test runner. | Completed |
| **M1.2** | Authentication & RBAC, HttpOnly JWT cookie lifecycle, `CITIZEN` and `AUTHORITY` guards, rate limiting. | Completed |
| **M1.3** | Citizen report ingestion, GPS geolocation & coordinate entry, duplicate mitigation, 20s polling. | Completed |
| **M1.4** | Advisory AI triage engine (LangGraph + Gemini), structured hazard extraction, authority review endpoints. | Completed |
| **M1.5** | Deterministic nearest-unit allocation, nearest emergency hospital selection, authority triage overrides. | Completed |
| **M1.6** | Full incident state machine (`PENDING_REVIEW` ──► `DISPATCHED` ──► `RESOLVED` / `REJECTED`), unit concurrency locking (`FOR UPDATE`), optimistic locking (`expected_version`), and audit timeline logging. | Completed |
| **M1.7** | **Authority Dashboard, Citizen Polish, UX Reliability, Accessibility & Responsive Polish** (detailed below). | Completed |

---

## Milestone M1.7 Implementation Summary

Milestone M1.7 was implemented in two coordinated parts to make DisasterAI complete, reliable, accessible, and production-ready:

### Part 1: Authority Command Dashboard & Incident Queue
- **Live Command Counters (`GET /api/v1/incidents/stats`)**:
  - Four operational metric cards: **Active** (`PENDING_REVIEW` + `DISPATCHED`), **Critical** (effective priority `CRITICAL`), **Dispatched**, and **Resolved**.
  - Grouping queries run directly on indexed database columns for sub-millisecond aggregation.
- **Resource Fleet Overview & Shortage Tracking**:
  - Live demand aggregation calculating required units from all pending incidents (`needed`).
  - Automatic deficit detection (`needed > available`) highlighting constrained resources with crimson alerts and shortage badges (e.g. `Shortage (-2)`).
  - Header warning banner (`⚠️ Resource Shortage Detected`) appears when any category is depleted.
- **Incident Queue Enhancements**:
  - **URL Parameter Filter Persistence**: Filter tabs (`ALL`, `ANALYZING`, `PENDING_REVIEW`, `SUBMITTED`, `MANUAL_REVIEW`), priority, hazard, and pagination page (`page`) persist in the URL query string across browser refreshes and direct links.
  - **Server-Side Pagination**: 50 items per page with responsive previous/next navigation.
  - **Adaptive Polling**: Base 8-second polling frequency that accelerates to 3-second polling when an incident is undergoing active AI analysis (`ANALYZING`).
  - **Tab Visibility Awareness**: Pauses background polling timers when the tab is hidden (`document.hidden === true`) and triggers an immediate refresh upon return.
  - **Visual Feedback**: Real-time `last updated` timestamp indicator and smooth 5-second fade animations (`newRowHighlight`) for newly received incidents.

### Part 2: Citizen Dashboard Polish, Global UX Reliability & Accessibility
- **Empathetic Citizen Status Experience**:
  - Plain-English guidance banners on `ReportDetail.tsx` explaining the incident stage (*Under Review*, *Dispatched*, *Resolved*, *Not Confirmed* with clean authority reasons).
  - Strict data segregation: zero exposure of internal AI triage confidence, raw priority scores (0-100), or operational allocation details.
  - Reassuring empty states with direct call-to-action buttons (`🚨 Report an Emergency`).
  - Text contrast optimized to meet WCAG AA standards (`#f8fafc` headings on dark gradients).
- **Global Error Boundary (`ErrorBoundary.tsx`)**:
  - Root React error boundary preventing blank screen crashes.
  - Presents a professional fallback screen with **Reload Page** and **Return to Home** recovery options while suppressing technical stack traces from users.
- **Network Status & Offline Experience (`NetworkStatusBanner.tsx`)**:
  - Non-blocking top notification alerting when `navigator.onLine` is false.
  - User dismissible; automatically clears upon reconnection and resumes TanStack Query refetching without unmounting or destroying existing page data.
- **Cold-Start "Waking the Server" Notification**:
  - Detects slow initial responses (> 3.5s) and automatic 2-second retry for 502/503/504 Bad Gateway responses typical of free-tier cloud host wake-ups.
  - Displays a calming status notice: *"⏳ Waking the server… this may take up to 60 seconds on cold start."*
- **Accessibility Pass (WCAG AA Compliance)**:
  - **Modal Focus Management**: Focus trapped via `Tab`/`Shift+Tab` inside `IncidentDetailModal.tsx` and confirmation dialogs; initial focus set on open; focus automatically restored to the triggering button on unmount; full `Escape` key dismissal support.
  - **Accessible Controls**: Explicit `<label>` associations and descriptive `aria-label` tags for form controls and search inputs.
  - **Color Independence**: Status badges and shortage indicators combine distinct color tokens with explicit text labels and semantic icons (⚡, 🚨, 🚒, ✅, 🛡️, ℹ️).
- **Responsive UI Polish**:
  - Single-column vertical reflow for action bars, search tools, and metadata grids on mobile screens (`max-width: 640px`).
  - Full viewport compatibility verified from 1920px desktop down to 375px mobile with zero horizontal scrolling.
- **Background Polling Session Expiry**:
  - When an API request encounters a 401 during polling and token refresh fails, `client.ts` dispatches `"auth:session-expired"`.
  - `AuthContext.tsx` transitions to `unauthenticated` and redirects to `/login`, preserving both `location.pathname` and `location.search` in `state.from` for seamless post-login restoration.
- **Opportunistic AI Sweep**:
  - Verified background stale-incident recovery in `authority_router.py` throttled to at most once per 60 seconds via FastAPI background tasks without blocking normal incident listing.

---

## Core User Flows

### 1. Citizen Flow
1. **Submit**: Citizen signs in, opens the reporting form, and enters emergency details with GPS or manual coordinates.
2. **Review**: The submission immediately generates an incident code (`INC-XXXXXX`) and enters `ANALYZING` / `PENDING_REVIEW`.
3. **Track**: Citizen views the incident detail card showing plain-language guidance (*"Your report is under review by emergency response authorities"*).
4. **Update**: Once dispatched, the citizen sees response units en route (*Ambulances*, *Fire Rescue Units*) and receives real-time resolution updates.

### 2. Authority Command Flow
1. **Command Center**: Authority monitors live operational counts (Active, Critical, Dispatched, Resolved) and fleet availability vs. pending demand.
2. **Shortage Alerts**: If pending demand exceeds fleet availability, warning badges immediately highlight the deficit.
3. **Queue Triage**: Authority filters incidents by status tab, priority, or hazard with URL query persistence.
4. **Human Review**: Authority reviews advisory AI proposals, edits required resources or priority overrides with justification, and confirms dispatch.
5. **Dispatch & Resolution**: Concurrency-safe database locking assigns specific response units with distance and ETA metrics. Later, the authority marks the incident resolved with completion notes.

---

## Repository Structure

```
disasterai/
├── backend/                  # FastAPI Application (Python 3.12)
│   ├── app/
│   │   ├── core/             # Database lifecycle, security, error definitions, config
│   │   ├── shared/           # Shared enums, pagination schemas, time helpers
│   │   └── modules/          # Domain modules:
│   │       ├── auth/         # JWT cookie management, password hashing, role guards
│   │       ├── users/        # User accounts and roles (CITIZEN, AUTHORITY)
│   │       ├── incidents/    # Incident lifecycle, repository, authority router, stats
│   │       ├── reports/      # Citizen report ingestion, schemas, validation
│   │       ├── resources/    # Response units (ambulances, fire trucks, rescue teams)
│   │       ├── hospitals/    # Hospital capacity and emergency bed tracking
│   │       ├── triage/       # Pure deterministic priority scoring & nearest-unit allocation
│   │       ├── ai/           # LangGraph analysis pipeline & Gemini adapter
│   │       ├── workflow/     # Cross-module use cases (submit, approve, reject, resolve, sweep)
│   │       └── audit/        # Append-only timeline activity logging
│   ├── alembic/              # Database migration revisions
│   ├── scripts/              # Seed scripts (seed.py, create_authority.py)
│   └── tests/                # Test suites (unit, integration, ai)
├── frontend/                 # React 19 + TypeScript (Vite)
│   └── src/
│       ├── app/              # Router, global providers, App component
│       ├── pages/            # Route components (LoginPage, CitizenHomePage, AuthorityHomePage)
│       ├── features/         # Feature modules:
│       │   ├── auth/         # AuthContext, RouteGuards, login schemas
│       │   ├── citizen-reports/     # ReportList, ReportDetail, ReportForm, hooks
│       │   ├── authority-incidents/ # AuthorityDashboard, IncidentQueue, IncidentDetailModal
│       │   ├── resources/           # Fleet inventory, shortage types, API
│       │   └── hospitals/           # Hospital capacity schemas, API
│       ├── shared/           # Shared API client, ErrorBoundary, NetworkStatusBanner
│       └── test/             # Vitest test files (51 automated tests)
├── docs/                     # Architecture specs, data model, API conventions, ADRs, runbook
└── personal_docs/            # Milestone implementation plans and completion reports
```

---

## Local Prerequisites

| Tool | Recommended Version |
|---|---|
| **Python** | `3.12.x` |
| **Node.js** | `22+` (Current LTS) |
| **npm** | `10+` |
| **Database** | Neon PostgreSQL 16 (cloud instance) |
| **Git** | Latest stable |

---

## Quickstart Guide

### 1. Backend Setup

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-dev.txt

cp .env.example .env
# Configure DATABASE_URL (Neon PostgreSQL), JWT_SECRET, and GEMINI_API_KEY in .env

# Run database migrations
alembic upgrade head

# Seed initial response units and test users
python scripts/seed.py

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
# Or from the root directory:
npm run dev:api
```

Health check endpoint: `GET http://localhost:8000/api/v1/health`

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env

# Start Vite development server
npm run dev
# Or from the root directory:
npm run dev:web
```

The frontend runs at `http://localhost:5173` and automatically proxies `/api` calls to `http://localhost:8000`.

---

## Testing & Quality Assurance

DisasterAI maintains strict testing discipline with offline-first guarantees:

```bash
# Run backend tests (244 offline tests passing)
npm run test:api
# Or inside backend/:
.venv/bin/pytest tests/ -q

# Run frontend tests (51 Vitest tests passing across 12 files)
npm run test:web
# Or inside frontend/:
npm run test

# Run frontend production build & type checking
cd frontend && npm run build
```

### Current Verification Metrics:
- **Backend Tests:** **244 passed**, 15 deselected (isolated live integration tests), 0 failures in ~7.4s.
- **Frontend Tests:** **51 passed**, 0 failures across 12 test files in ~2.2s.
- **Production Build:** `tsc -b && vite build` completes cleanly with exit code `0`.

---

## Linting & Code Standards

```bash
# Run all format and lint checks from root
npm run lint
```

Or run individually:

```bash
# Python (Ruff + Mypy)
cd backend
.venv/bin/ruff check app/ && .venv/bin/ruff format --check app/
.venv/bin/mypy app/

# TypeScript / React (ESLint + TypeScript Compiler)
cd frontend
npm run lint && npm run type-check
```

---

## Database Migrations

All schema changes are versioned and managed with Alembic:

```bash
# Apply pending migrations
npm run migrate
# Or: cd backend && .venv/bin/alembic upgrade head

# Generate a new migration after updating SQLAlchemy models
cd backend && .venv/bin/alembic revision --autogenerate -m "describe change"
```

---

## Production Deployment (Render)

The application deploys as **ONE Render Web Service**. FastAPI serves the compiled React SPA build directly alongside the API endpoints.

### Render Configuration

| Setting | Value |
|---|---|
| **Service Type** | Web Service |
| **Root Directory** | Repository root (`.`) |
| **Environment** | Python 3.12 |
| **Build Command** | `npm ci --prefix frontend && npm run build --prefix frontend && pip install -r backend/requirements.txt && cd backend && alembic upgrade head` |
| **Start Command** | `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"` |
| **Health Check Path** | `/api/v1/health` |

---

## Core Architectural Invariants

1. **The LLM is an advisor, never an actor.** AI proposals require human authority review and confirmation before any response units are dispatched.
2. **Deterministic Triage Logic.** Scoring algorithms and distance calculations in `triage/` are pure Python (stdlib/haversine) and strictly independent of FastAPI, SQLAlchemy, or external I/O.
3. **Strict Layered Monolith.** Enforced boundary flow: `Router` ──► `Workflow / Service` ──► `Repository` ──► `Database`. Routers never execute raw database queries or handle ORM instances directly.
4. **Zero-Dependency Default Tests.** Default test suites run completely offline without live database or cloud service dependencies. Live tests are isolated behind explicit markers.
5. **No Dangerous Fallbacks.** Missing credentials, database connection failures, or expired tokens result in clean, actionable errors rather than silent data corruption or unhandled exceptions.
