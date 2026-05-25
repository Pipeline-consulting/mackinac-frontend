# Monorepo Migration Archive — Mackinac

This folder contains the planning and execution docs for migrating Mackinac into a consolidated monorepo with proper trunk-based CI/CD.

**Status:** In Progress  
**Monorepo Host:** `mackinac-frontend` (this repo)  
**Backend Source:** `https://github.com/Pipeline-consulting/mackinac-backend` (to be archived after import)  
**Date:** 2026-05-25

## Documents

1. `01-decisions-and-scope.md` — Locked decisions, scope boundaries, environment details.
2. `02-phased-migration-plan.md` — Phase-by-phase work plan from baseline through cutover.
3. `03-pr-template-checklist.md` — PR template for the migration PR.
4. `04-big-bang-cutover-choreography.md` — Timeline, gates, and rollback procedures.
5. `05-live-cutover-checklist.md` — Execution checklist for cutover day.
6. `06-baseline-evidence.md` — Pre-migration snapshot of working state.
7. `07-agent-handoff.md` — Complete context for the next agent to continue implementation.
8. `08-railway-service-coordination.md` — Railway REST API import, deploy, and env config.

## Target Monorepo Structure

```txt
/
  apps/web/                          ← Frontend (Vite + React 18 + TS)
  services/supabase/                  ← Supabase (edge functions + migrations)
    supabase/functions/
    supabase/migrations/
    supabase/config.toml
    deno.json
    import_map.json
  services/backend/                   ← Python FastAPI backend (Railway deployed)
    backend/                          ← FastAPI app, scrapers, task workers
    scrapers/
    tests/
    Dockerfile
    pyproject.toml
    poetry.lock
    Wiki/
    ...
  packages/                           ← Empty placeholder for shared code
  .github/workflows/
    pr-check.yml                      ← Path-aware PR checks
    deploy-staging.yml               ← Staging deploy: FE + Supabase + Railway
    deploy-production.yml            ← Production deploy: FE + Supabase + Railway
  package.json                        ← Root npm workspaces config
  docs/monorepo-migration/            ← This folder
```

## Deployment Model (Locked)

- Single branch: `main`
- PRs merged → `main`
- Push/merge to `main` → **staging deploy** (FE + Supabase + Railway)
- GitHub Release `published` → **production deploy** (FE + Supabase + Railway)
- Production deploy requires manual approval via GitHub Environment `production`

## Quick Reference

| Service | Staging | Production |
|---------|---------|------------|
| Frontend | Netlify branch deploy (`--alias=dev`) | Netlify production deploy (`--prod`) |
| Netlify Site | `56f3e098-3366-4204-9f56-e2ac01a9518d` (same site for both) | Same site |
| Supabase | `cbhbaoloniafavgnqcqv` | `jcfjsvbdugtabrvrbvgk` |
| Railway API | `Mackinac-backend` service, staging env | `Mackinac-backend` service, production env |
| Railway Worker | `Mackinac Worker` service, staging env | `Mackinac Worker` service, production env |

## Decision Log

| Date | Decision | Owner |
|------|----------|-------|
| 2026-05-25 | Frontend repo becomes monorepo host | aliirz |
| 2026-05-25 | Import entire old backend repo (Python + all artifacts) into `services/backend/` | aliirz |
| 2026-05-25 | Rename existing Supabase service to `services/supabase/` | aliirz |
| 2026-05-25 | No git history preserved for backend import (squash) | aliirz |
| 2026-05-25 | Staging Supabase project: `cbhbaoloniafavgnqcqv` | aliirz |
| 2026-05-25 | Keep `config.toml` verify_jwt overrides, add explicit deploy list | aliirz |
| 2026-05-25 | Path-aware PR checks (`dorny/paths-filter`) | aliirz |
| 2026-05-25 | Railway API deploy via Railway CLI in GitHub Actions | aliirz |
| 2026-05-25 | Python backend lint/test gate before deploy (flake8, mypy, pytest) | aliirz |
| 2026-05-25 | `deno.json` + `import_map.json` added for Supabase lint consistency | aliirz |
