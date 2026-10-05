# ADR-0005 — Single Render Web Service with FastAPI-Served Frontend

**Status:** Accepted
**Date:** 2026-10-05
**Supersedes:** [ADR-0002](0002-cookie-auth-via-render-rewrite.md)

## Context

ADR-0002 originally proposed hosting the frontend on a Render Static Site and the backend on a Render Web Service, using a Render `/api/*` rewrite proxy to make API requests appear same-origin for HTTP-only cookies.

In practice, a two-service deployment topology introduces operational and architectural friction:
- Render Static Site rewrite proxies add an unnecessary proxy hop.
- Discrepancies between proxy and direct origin headers complicate cookie handling, CSRF defense, and debugging.
- Coordinating deployments across two distinct Render services increases operational overhead and cold-start complexity.
- Render free tier resource allocation is split across two separate services.

## Decision

Consolidate into **ONE Render Web Service**:
1. **Single Origin:** The browser accesses a single origin (e.g. `https://<service>.onrender.com`). All requests — both static frontend pages and API calls (`/api/v1/*`) — are handled by the same service.
2. **FastAPI Serves React Production Build:** During production builds, `frontend/dist` is generated via Vite. FastAPI mounts static assets under `/assets/*`, serves root-level static files (e.g. `/vite.svg`), and falls back to `frontend/dist/index.html` for all client-side browser routes (e.g. `/login`, `/authority/incidents/123`).
3. **Strict API Route Isolation:** The SPA fallback router explicitly excludes `/api` and `/api/*` paths, ensuring that missing API routes return standard 404 JSON envelopes and never return `index.html`.
4. **No Render Static Site & No Rewrite Proxy:** The separate static site service and rewrite rules are eliminated completely.
5. **Neon PostgreSQL Remains External:** Neon continues to provide the managed serverless PostgreSQL database via a single connection string (`DATABASE_URL`) used by both the runtime app and Alembic migrations.
6. **Local Development Unchanged:** Local development continues using two local processes:
   - FastAPI via Uvicorn on port 8000 (`uvicorn app.main:app --reload --port 8000`).
   - Vite dev server on port 5173 (`npm run dev`), which proxies `/api` to `http://localhost:8000`.
   - FastAPI serves the frontend only when `frontend/dist` is present, leaving local Vite HMR completely unhindered.

## Consequences

**Good:**
- **True Same-Origin:** Browser treats the React application and FastAPI API as identical origins. First-party HTTP-only cookies (`SameSite=Lax`, `Secure`) work natively without cross-origin restrictions, proxy rewrites, or permissive CORS.
- **Simplified Deployment:** A single service to build, deploy, monitor, and scale on Render.
- **Reliable Cold Starts:** Cold-start keep-alive pingers need to target only one URL (`/api/v1/health`), which responds in milliseconds without waking the database.
- **Frontend API Client Consistency:** The frontend continues using relative `/api/v1` paths with `credentials: "same-origin"` in both development and production.

**Tradeoffs:**
- **Coupled Deployment:** Frontend and backend are built and deployed together in a single build step (`npm ci --prefix frontend && npm run build --prefix frontend && pip install -r backend/requirements.txt && cd backend && alembic upgrade head`). A change to frontend code triggers a redeploy of the web service.
- **Reason Acceptable:** For the Phase 1 / capstone modular monolith, a unified deployment lifecycle ensures database migrations, backend API endpoints, and frontend client code remain perfectly synchronized on every release.

## Revisit When
Revisit this architecture if:
1. The frontend team and backend team diverge into separate repositories or completely decoupled release cycles.
2. Frontend asset traffic requires dedicated CDN edge caching (e.g. Cloudflare / CloudFront) with independent cache-invalidation semantics that cannot be handled through FastAPI or standard reverse proxies.
