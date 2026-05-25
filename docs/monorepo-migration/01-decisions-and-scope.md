# 01 — Decisions and Scope Lock

## Final Decisions (Locked)

1. **Preserve backend git history inside monorepo:** No (squash import)
2. **Monorepo host:** `mackinac-frontend` (frontend repo), NOT the separate backend repo
3. **Workspace tool:** npm workspaces
4. **Target structure approved:**
   - `apps/web`
   - `services/supabase`
   - `services/backend`
   - `packages/*` (empty for now)
5. **Branch model:** `main` only (PRs merge to `main`)
6. **CI strategy:** single PR workflow with path filters + separate deploy workflows for staging/production
7. **Backend deploy logic:** keep existing Supabase deploy logic unchanged first pass
8. **Frontend deploy direction:** keep hosting on Netlify, deploy through GitHub Actions (trunk-based)
9. **Railway deploy direction:** deploy via GitHub Actions using Railway CLI token
10. **Cutover style:** staging-first on `main`, then production via GitHub Release
11. **Rollback:** keep old backend deploy-capable until 2 successful monorepo deploys
12. **Required PR checks:** yes (scoped FE/backend/Railway checks)
13. **Staging Supabase project:** create a new, separate Supabase project just for staging

## Environment/Hosting Details

| Service | Production URL | Staging URL | Deploy Trigger |
|---------|----------------|-------------|----------------|
| Frontend | Netlify production site | Netlify staging site | `main` push → GH Actions |
| Supabase | `jcfjsvbdugtabrvrbvgk` | TBD (new project) | `main` push → GH Actions |
| Railway API | `mackinac-backend-production.up.railway.app` | TBD (new Railway service) | `main` push → GH Actions |

- Current staging trigger convention: merges/pushes to `main`
- Production trigger: GitHub Release publish event
- Production approvals: required via GitHub environment protection
- Release approver/owner: repo owner/dev

## Scope

### In Scope

- Monorepo layout migration and consolidation
- Supabase backend import under `services/supabase` (already partially done, renamed from mackinac-backend)
- Railway API import under `services/backend` (entire old mackinac-backend repo)
- FE move under `apps/web` (already done)
- Create dedicated staging Supabase project
- Consolidated path-aware CI/CD (PR checks + deploy workflows)
- Backend deploy workflows ported to monorepo paths (staging on `main`, production on release)
- FE deploy via GitHub Actions to Netlify (staging + production)
- Railway deploy via GitHub Actions (staging + production)
- Rollback documentation and cutover runbook
- `deno.json` and lint/test scaffolding for Supabase backend
- Edge function explicit `--no-verify-jwt` deploy list

### Out of Scope (for first pass)

- Major FE/BE refactors or feature changes
- Package manager change
- Shared package extraction beyond placeholders
- Business logic rewrites
- Railway API major structural changes during import
- Supabase realtime/WebSocket changes
- Database schema redesign
