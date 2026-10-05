# Runbook — DisasterAI

## Single Render Web Service deployment verification

Verify these checks on the single Render Web Service URL (e.g. `https://<service>.onrender.com`):

| # | Check | Verification Method | Result | Date |
|---|---|---|---|---|
| 1 | Render Web Service root URL | Open `https://<service>.onrender.com/` in browser; returns HTTP 200 | — | — |
| 2 | React application loads | StatusPage / UI mounts without console errors | — | — |
| 3 | Client-side routing direct access | Navigate directly to `/login`; React Router handles route, returns `index.html` (HTTP 200) | — | — |
| 4 | `/api/v1/health` liveness probe | `GET /api/v1/health` returns `{"status": "ok"}` quickly without database query | — | — |
| 5 | `/api/v1/health/db` connectivity | `GET /api/v1/health/db` returns `{"status": "ok", "db": "reachable"}` against Neon | — | — |
| 6 | Same-origin cookie round-trip | Call spike endpoints or login; verify `Set-Cookie` and subsequent cookie return without CORS or proxy rewrites | — | — |
| 7 | Alembic migrations in build | Review Render build log to confirm `alembic upgrade head` executed against `DATABASE_URL_DIRECT` | — | — |
| 8 | Gemini smoke test | Run `python scripts/llm_smoke.py` or trigger analysis; verify Gemini response | — | — |
| 9 | Cold start behavior | After 15+ min idle on free tier, verify service resumes and responds cleanly | — | — |
| 10 | Keep-alive behavior | Pinger hits `GET /api/v1/health` to keep service warm while Neon database sleeps when idle | — | — |
| 11 | Single-service unified deployment | Confirm both frontend bundle (`frontend/dist`) and backend API deploy together in a single build | — | — |

---

## Deploy procedure

The production deployment runs as ONE Render Web Service.

1. Merge PR to `main`.
2. Render triggers the unified build command:
   ```bash
   npm ci --prefix frontend && npm run build --prefix frontend && pip install -r backend/requirements.txt && cd backend && alembic upgrade head
   ```
3. Render starts Uvicorn with proxy headers:
   ```bash
   cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"
   ```
4. Verify deployment:
   - Check `GET /api/v1/health` returns HTTP 200.
   - Open root URL `https://<service>.onrender.com/` to verify React UI loads.
   - Verify client-side route `https://<service>.onrender.com/login` loads directly.

## Rollback procedure

1. Go to Render dashboard → web service → Deploys.
2. Click **Rollback** on the previous successful deploy.
3. If a migration was deployed, create and apply a new downgrade migration (never edit deployed migrations directly).

## Database restore drill

1. Go to Neon console → Branches → Restore from point-in-time.
2. Verify on a Neon branch first, then apply to `main` if confirmed.

## Incident response (on-call)

1. Check `GET /api/v1/health/db` — if 503, Neon may be sleeping (wait 10 s and retry) or down (check Neon status page).
2. Check Render logs for stack traces.
3. Use `X-Request-ID` from the error envelope to find the exact log line.
4. If the AI pipeline is failing: incidents accumulate in SUBMITTED → they will be swept to PENDING_REVIEW with `needs_manual_review = true`.

## Environment variables

Configured in Render Web Service environment settings:
- `ENV=production`
- `DATABASE_URL=<Neon pooled connection string>`
- `DATABASE_URL_DIRECT=<Neon direct connection string>`
- `JWT_SECRET=<strong secret, >= 32 chars>`
- `COOKIE_SECURE=true`
- `GOOGLE_API_KEY=<Gemini API key>`

See `backend/.env.example` for the full list and descriptions.
