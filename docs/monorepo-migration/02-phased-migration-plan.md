# 02 — Phased Migration Plan

## Phase 0 — Alignment & Constraints

- Lock decisions (tooling, structure, CI model, cutover style) — see `01-decisions-and-scope.md`
- Confirm rollback strategy and release ownership
- Confirm FE hosting remains Netlify, deploy source shifts to GitHub Actions
- Confirm Railway service deploy strategy (Railway CLI in Actions)
- Decide Railway API service name in monorepo (`mackinac-api` or other)

## Phase 1 — Baseline Snapshot (Safety Net)

Define objective parity checks before any move.

### Frontend Baseline

- Install/lint/build pass status
- Netlify current config snapshot:
  - build command: `vite build`
  - publish directory: `apps/web/dist`
  - branch deploy settings
  - environment variables inventory

### Supabase Backend Baseline

- Current functions/migrations/config state in `services/mackinac-backend`
- `config.toml` snapshot (verify_jwt overrides for all functions)
- List of edge functions (17 total)
- Migration count and integrity (no duplicate timestamps)
- **Missing:** `deno.json`, `import_map.json`, unit tests

### Railway API Baseline

- Clone `mackinac-backend` repo for Railway code inspection
- Stack identification (Node? Express? Fastify?)
- Build entry point and dependencies
- Current Railway service deploy method (git-based or CLI?)

### CI Baseline

- Current workflow file inventory in this repo (3 files)
- Which jobs run on PR and push for `main`
- Known pass/fail behavior and runtime expectations

## Phase 2 — Repository Merge (No Behavioral Changes)

Target layout:

```txt
/
  apps/web
  services/supabase
  services/backend
  packages/
```

Rules:

- `apps/web`: already moved. Verify nothing is broken.
- `services/supabase`: already exists. Add missing `deno.json`, `import_map.json`.
- `services/backend`: import entire old `mackinac-backend` repo (Python FastAPI, scrapers, notebooks, tests, Wiki).
- Keep all backend internals unchanged in this phase (no refactors).
- Copy Railway code with no logic changes.

## Phase 3 — Staging Infrastructure Bootstrap

- Create new Supabase staging project
- Link staging project locally and push a test migration
- Verify staging edge functions can be deployed from `services/mackinac-backend`
- Set Railway staging service (or configure Railway to deploy `services/mackinac-api` subdirectory)
- Configure `dev` branch deploy on Netlify staging site

## Phase 4 — Script Normalization

- Add root workspace scripts for consistent local execution:
  ```json
  {
    "web:dev": "npm run dev -w apps/web",
    "web:build": "npm run build -w apps/web",
    "web:lint": "npm run lint -w apps/web",
    "supabase:lint": "cd services/supabase && deno lint supabase/functions/",
    "supabase:functions": "cd services/supabase && supabase functions serve"
  }
  ```
- Preserve per-project scripts intact

## Phase 5 — CI/CD Consolidation

### PR workflow (path-filtered)

- FE jobs run only on `apps/web/**`
- Supabase backend jobs run only on `services/supabase/**`
- Railway API jobs run only on `services/backend/**`
- All three run when multiple areas change

### Deploy workflows

- `deploy-staging.yml`: Push/merge to `main` → staging deploys (FE + Supabase + Railway)
- `deploy-production.yml`: GitHub Release `published` → production deploys (FE + Supabase + Railway)
- Production deploy gated by manual approval in GitHub `production` environment

### FE Deploy Flow

- Build FE in GitHub Actions
- Deploy to Netlify via CLI token (`--dir=apps/web/dist`)
- Disable Netlify auto git deploy after validation

### Railway Deploy Flow

- Build Railway API in GitHub Actions (if build step required)
- Deploy via Railway CLI (`railway up --service <name> --dir services/mackinac-api`)
- Use `RAILWAY_TOKEN` secret from GitHub Environment

## Phase 6 — Hardening & Optimization (After Parity)

- Add Deno unit test scaffolding for Supabase edge functions
- Add migration conflict detection in PR checks
- Add migration timestamp duplicate check
- Optional: cache/perf improvements in CI
- Optional: shared config/package extraction
- Tighten branch protections and required checks

## Commit-by-Commit Migration Sequence

1. **Scaffold workspace + verify FE path** (already done)
2. **Add `deno.json` + `import_map.json` to Supabase service**
3. **Import Railway API code under `services/mackinac-api/`**
4. **Consolidated PR checks with path filters**
5. **Port Supabase deploy workflows to monorepo paths**
6. **Add FE GitHub→Netlify deploy jobs**
7. **Add Railway deploy jobs via CLI**
8. **Bootstrap staging Supabase project**
9. **Add docs/runbook/rollback docs**

## Definition of Done

- FE lint/build unchanged and passing
- Supabase backend `deno lint` passes with no errors
- Railway API builds/passes basic health check locally
- `main` push/merge deploys staging for FE + Supabase + Railway
- GitHub Release deploys production for FE + Supabase + Railway with manual approval
- PR checks are path-aware and stable
- Netlify deploy source is GitHub Actions (no duplicate auto git deploy)
- Railway staging + production deploys via GitHub Actions successfully
- Old `mackinac-backend` repo can be retired
