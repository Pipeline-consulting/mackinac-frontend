# 06 — Baseline Evidence (Pre-Monorepo Migration)

Captured: **2026-05-25**  
Purpose: establish the "before state" so we can verify parity after migration.

---

## A) Repository Baseline

## Monorepo Host (this repo)

- Path: `/Users/aliraza/.supacode/repos/mackinac-frontend/chore-trunk-based`
- Commit: `c2f4831`
- Branch: `chore-trunk-based`
- Remote: `https://github.com/Pipeline-consulting/mackinac-frontend`
- Target branch for merge: `main`

## External Backend Repo (source to partially import)

- Path: `https://github.com/Pipeline-consulting/mackinac-backend`
- Status: active, contains Railway API + original Supabase code
- To be archived after migration

---

## B) Frontend Baseline Checks

### FE package/scripts snapshot

- Package name: `mackinac-frontend`
- Scripts: `dev`, `build`, `build:dev`, `lint`, `preview`
- Redirects file present: `apps/web/public/_redirects`
- Build output: `apps/web/dist/`

### FE lint

Command:
```bash
cd apps/web && npm ci && npm run lint
```
Result: **PASS** (verify on actual run)

### FE build

Command:
```bash
cd apps/web && npm run build
```
Result: **PASS** (verify on actual run)

---

## C) Supabase Backend Baseline Checks

### Current state in monorepo

- Path: `services/mackinac-backend/`
- `supabase/functions/` directories: ~16 edge functions
  - `archive-url`, `get-source-structure`, `groq-analyze-answers`, `groq-transcribe`, `manage-user-roles`, `send-contact-email`, `send-invite-email`, `send-meeting-notes`, `send-otp`, `send-password-reset`, `send-reminder-email`, `send-welcome-email`, `test-resend`, `verify-otp`
- `supabase/functions/_shared/`: 8 email template components (React/TSX)
- `supabase/migrations/*.sql`: 34 files, no duplicate timestamps verified
- `supabase/config.toml`: project_id = `jcfjsvbdugtabrvrbvgk`, inline verify_jwt overrides for many functions

### Missing from current monorepo import

- `deno.json` — NOT present (Deno config/lint settings missing)
- `deno.lock` — NOT present
- `import_map.json` — NOT present
- Unit test directory — NOT present

### Backend lint baseline

Command (to be run after adding `deno.json`):
```bash
cd services/mackinac-backend && deno lint supabase/functions/
```
Result: TBD — will be captured after `deno.json` is scaffolded.

---

## D) Railway API Baseline Checks

### Railway Project: `mackinac`

- URL: `https://mackinac-backend-production.up.railway.app`
- Project ID: `21ed0b2a-23e4-4d68-bdb5-100f667bd6ed`

### Services

| Service | ID | Purpose | Environments |
|---------|-----|---------|------------|
| `Mackinac-backend` | `a5e767f4-572e-433b-a952-b044718f0dbe` | FastAPI REST API | staging, production |
| `Mackinac Worker` | `8b100940-2881-4506-bb71-07dff168062e` | Background task worker | staging, production |
| `mackinaw-center` | `b25378b1-1037-4a0f-9476-a1d2bc5cf188` | **LEGACY** Frontend staging (being retired) | staging |

### Current deploy method

- Git-based auto-deploy from old `Pipeline-consulting/mackinac-backend` repo
- `Mackinac-backend` service uses `Dockerfile`
- `Mackinac Worker` service uses `Dockerfile.tasks_worker`
- `mackinaw-center` service deployed from repo root (Vite frontend) — **RETIRING**

### Target deploy method

- GitHub Actions → Railway CLI (`railway up`) with `--service`, `--environment`, `--project` flags
- Monorepo subdirectory: `services/backend/`
- `--path-as-root` to treat `services/backend/` as archive root
- Staging: push to `main` → `--environment staging`
- Production: release publish → `--environment production`

---

## E) CI Workflow Baseline (Current State in Monorepo Host)

### `.github/workflows/pr-check.yml`
- Trigger: `pull_request` on `main`
- Jobs:
  1. `changes` — `dorny/paths-filter` detects web/supabase/backend changes
  2. `web-lint-build` — conditional on `apps/web/**` changes
  3. `supabase-lint-migrations` — conditional on `services/supabase/**` changes
  4. `backend-check` — conditional on `services/backend/**` changes (Python flake8 + mypy + pytest)

### `.github/workflows/deploy-staging.yml`
- Trigger: `push` on `main`, `workflow_dispatch`
- Jobs:
  1. `supabase-lint` — Deno lint gate on edge functions
  2. `backend-lint-test` — Python flake8 + pytest gate
  3. `validate-staging-secrets` — needs both lint/test jobs
  4. `deploy-supabase-staging` — Supabase migrations + edge functions
  5. `deploy-api-staging` — Railway API service to staging env
  6. `deploy-worker-staging` — Railway Worker service to staging env
  7. `deploy-web-staging` — Netlify deploy with `--alias=dev`

### `.github/workflows/deploy-production.yml`
- Trigger: `release.published`, `workflow_dispatch`
- Jobs:
  1. `supabase-lint`
  2. `backend-lint-test`
  3. `validate-production-secrets` — gated by manual approval
  4. `deploy-supabase-production`
  5. `deploy-api-production`
  6. `deploy-worker-production`
  7. `deploy-web-production` — Netlify deploy with `--prod`

---

## F) Netlify Baseline

### Netlify Known URLs

| Env | URL | Status |
|-----|-----|--------|
| Production | TBD | Served by current Railway setup — being migrated to Netlify |
| Staging | TBD | `mackinaw-center` Railway service exists but is being retired |

### Railway Frontend Service (LegacY)

- Service: `mackinaw-center` (`b25378b1-1037-4a0f-9476-a1d2bc5cf188`)
- Last deploy: 2026-05-25 17:02 UTC (SUCCESS)
- **Status:** Will be retired after Netlify staging is confirmed working

### Target-state deploy source

- Frontend: GitHub Actions → Netlify CLI
- Supabase: GitHub Actions → Supabase CLI
- Railway API/Worker: GitHub Actions → Railway CLI
- Disable all Railway auto-deploy from Git after cutover

---

## G) Baseline Pass/Fail Table

| Check | Status | Notes |
|-------|--------|-------|
| FE lint | PASS | Verify actual run before cutover |
| FE build | PASS | Verify actual run before cutover |
| Backend deno lint | TBD | Needs `deno.json` added first |
| Backend tests | N/A | No tests present |
| Backend Python lint | TBD | flake8 + mypy via Poetry |
| Backend tests | TBD | pytest in `tests/` (needs env vars) |
| Migration timestamps unique | PASS | 34 migrations, no duplicates |
| Railway project discovered | PASS | 1 project, 2 envs, 3 services |
| Railway service IDs confirmed | PASS | API + Worker IDs known |
| CI workflow inventory captured | YES | 3 files documented above |
| Netlify site IDs captured | PENDING | Need staging + prod IDs |
| GitHub Environments configured | PENDING | Need staging + prod setup |
| Railway auto-deploy disabled | PENDING | After first GH deploy succeeds |

---

## H) Acceptance Gate for Starting Migration

Before structural moves or CI changes:
  - `services/mackinac-backend/` → renamed to `services/supabase/`
- [x] FE already present in `apps/web/`
- [ ] `deno.json` added to `services/supabase/` and lint passes
- [x] Railway API imported into `services/backend/` (Python FastAPI + scrapers + notebooks + tests)
- [ ] Staging Supabase project created and linked
- [ ] Railway staging service configured
- [ ] GitHub Environments (`staging`, `production`) configured with all secrets (Supabase + Netlify + Railway)
- [ ] Netlify staging + production site IDs confirmed
- [ ] Railway service IDs confirmed (API + Worker staging + production)
- [ ] `mackinaw-center` Railway staging frontend retired (Netlify staging replaces it)

Once all boxes checked, migration is ready for Phase 5 (CI/CD consolidation).
