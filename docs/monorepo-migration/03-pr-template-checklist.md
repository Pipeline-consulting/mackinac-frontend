# PR Template — Mackinac Monorepo Migration

```md
# Monorepo Migration: FE + Supabase + Railway API + CI/CD Consolidation

## Summary
This PR consolidates:
- Frontend into `apps/web` (verified)
- Supabase backend into `services/mackinac-backend` (squash import, missing deno.json added)
- Railway API into `services/mackinac-api` (new import from mackinac-backend repo)
- CI/CD into monorepo-aware workflows
- FE deploy orchestration from Netlify auto-deploy → GitHub Actions → Netlify
- Railway deploy orchestration from GitHub Actions using Railway CLI

## Scope
- [ ] Workspace scaffold (`npm workspaces`)
- [ ] FE verified at `apps/web` (already moved)
- [ ] Supabase backend imported to `services/mackinac-backend` (already done)
- [ ] `deno.json` added to `services/mackinac-backend`
- [ ] Railway API imported to `services/mackinac-api`
- [ ] Path-aware PR checks (FE + Supabase + Railway)
- [ ] Supabase deploy workflows ported for monorepo paths
- [ ] FE deploy via GitHub Actions (staging + production)
- [ ] Railway deploy via GitHub Actions (staging + production)
- [ ] Docs/runbook/rollback updated

## Non-Goals
- No backend business logic refactor
- No FE feature refactor
- No package manager migration (stays npm for FE + Railway)
- No deep shared package extraction

---

## Phase Checklist

### Phase A — Structure
- [ ] Root workspace configured with `apps/*`, `services/*`, `packages/*`
- [ ] FE verified at `apps/web` (all files intact, build passes)
- [ ] Supabase files present in `services/mackinac-backend/supabase/`
- [ ] `deno.json` added to `services/mackinac-backend` (lint config)
- [ ] Railway API code imported into `services/mackinac-api/`
- [ ] `packages/` added as empty placeholder

### Phase B — Local Validation
- [ ] FE lint passes from `apps/web/`
- [ ] FE build passes from `apps/web/`
- [ ] Supabase backend `deno lint` passes
- [ ] Railway API builds/starts locally (verify `package.json` scripts)
- [ ] Root workspace scripts execute correctly

### Phase C — CI Validation
- [ ] PR touching only `apps/web/**` runs only FE jobs
- [ ] PR touching only `services/mackinac-backend/**` runs only Supabase jobs
- [ ] PR touching only `services/mackinac-api/**` runs only Railway jobs
- [ ] PR touching all three runs all jobs
- [ ] Migration conflict check present for Supabase

### Phase D — Deploy Validation (Staging)
- [ ] `main` push/merge triggers Supabase staging deploy
- [ ] `main` push/merge triggers Railway staging deploy
- [ ] `main` push/merge triggers FE staging deploy
- [ ] Staging smoke tests pass (FE + Supabase + Railway)

### Phase E — Deploy Validation (Production)
- [ ] GitHub Release publish triggers production workflow
- [ ] Production deploy requires manual approval (GitHub Environment)
- [ ] Supabase production deploy succeeds
- [ ] Railway production deploy succeeds
- [ ] FE production deploy succeeds
- [ ] Production smoke tests pass

---

## Required Secrets/Environments

### GitHub Environments
- [ ] `staging`
- [ ] `production` (required reviewer: repo owner/dev)

### Staging secrets
- [ ] `SUPABASE_ACCESS_TOKEN`
- [ ] `SUPABASE_DB_PASSWORD` (staging project)
- [ ] `SUPABASE_PROJECT_ID` (staging ref: `cbhbaoloniafavgnqcqv`)
- [ ] `NETLIFY_AUTH_TOKEN`
- [ ] `NETLIFY_SITE_ID_STAGING`
- [ ] `RAILWAY_TOKEN`
- [ ] `RAILWAY_SERVICE_ID_API` (`a5e767f4-572e-433b-a952-b044718f0dbe`)
- [ ] `RAILWAY_SERVICE_ID_WORKER` (`8b100940-2881-4506-bb71-07dff168062e`)

### Production secrets
- [ ] `SUPABASE_ACCESS_TOKEN`
- [ ] `SUPABASE_DB_PASSWORD` (production)
- [ ] `SUPABASE_PROJECT_ID` (`jcfjsvbdugtabrvrbvgk`)
- [ ] `NETLIFY_AUTH_TOKEN`
- [ ] `NETLIFY_SITE_ID_PRODUCTION`
- [ ] `RAILWAY_TOKEN`
- [ ] `RAILWAY_SERVICE_ID_API` (`a5e767f4-572e-433b-a952-b044718f0dbe`)
- [ ] `RAILWAY_SERVICE_ID_WORKER` (`8b100940-2881-4506-bb71-07dff168062e`)

---

## Smoke Test Checklist

### Staging
- [ ] FE loads at staging Netlify URL
- [ ] Login/auth flow works
- [ ] Key API-backed page loads expected data (Railway or Supabase)
- [ ] One Supabase edge function health path verified
- [ ] Railway API health check responds (if exposed)

### Production
- [ ] FE loads at production Netlify URL
- [ ] Login/auth flow works
- [ ] Key API-backed page loads expected data
- [ ] One Supabase edge function health path verified
- [ ] Railway API health check responds

---

## Risk Notes
- Trunk-based cutover: merge freeze active during release window
- Path-sensitive workflows validated with working-directory assumptions
- Railway service may need `RAILWAY_ROOT_DIR` or equivalent to point at monorepo subdirectory
- Supabase staging project is NEW and must be bootstrapped with all migrations

---

## Rollback Plan
- [ ] Revert migration commit(s) on `main`
- [ ] Pause release publishing
- [ ] Create fix-forward branch/PR
- [ ] Railway emergency: use Railway dashboard for manual rollback
- [ ] Supabase emergency: old backend repo deploy path available until 2 successful monorepo deploys

---

## Sign-off
- [ ] Repo owner/dev approved
- [ ] Production approval policy verified
- [ ] Ready for cutover
```
