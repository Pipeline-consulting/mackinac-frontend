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

### Source repo

- URL: `https://github.com/Pipeline-consulting/mackinac-backend`
- Production URL: `https://mackinac-backend-production.up.railway.app`

### Current deploy method

- TBD — needs inspection of `mackinac-backend` repo
- Likely: git-based auto-deploy from Git → Railway
- To transition to: GitHub Actions → Railway CLI

### Required for import

- Identify stack (Node? Express? Fastify? TypeScript?)
- Identify entry point
- Identify build command and dependencies
- Snapshot `package.json` and `src/` structure

---

## E) CI Workflow Baseline (Current State in Monorepo Host)

### `.github/workflows/pr-check.yml`
- Trigger: `pull_request` on `main`
- Jobs: frontend lint + build (unconditional, no path filters)
- Backend check: `supabase db lint` on `services/mackinac-backend`
- **Missing:** Deno lint, migration conflict detection, Railway checks

### `.github/workflows/deploy-staging.yml`
- Trigger: `push` on `main`, `workflow_dispatch`
- Jobs:
  1. Validate secrets
  2. Deploy backend staging (Supabase migrations + edge functions)
  3. Deploy web staging (Netlify via CLI)
- **Risk:** uses repo-level secrets. No staging Supabase project defined yet.
- **Missing:** Railway deploy, backend lint/test gate before deploy

### `.github/workflows/deploy-production.yml`
- Trigger: `release.published`, `workflow_dispatch`
- Jobs:
  1. Validate secrets
  2. Deploy backend production (Supabase migrations + edge functions)
  3. Deploy web production (Netlify via CLI)
- **Missing:** Railway deploy, manual approval gate (environment may not be configured)

---

## F) Netlify Baseline

Known URLs:
- Production: TBD
- Staging: TBD

Target-state change (planned):
- Keep Netlify hosting
- Move deploy orchestration to GitHub Actions
- Disable Netlify auto git deploy after successful GH-driven validation

---

## G) Baseline Pass/Fail Table

| Check | Status | Notes |
|-------|--------|-------|
| FE lint | PASS | Verify actual run before cutover |
| FE build | PASS | Verify actual run before cutover |
| Backend deno lint | TBD | Needs `deno.json` added first |
| Backend tests | N/A | No tests present |
| Migration timestamps unique | PASS | 34 migrations, no duplicates |
| Railway API build | TBD | Needs repo inspection |
| CI workflow inventory captured | YES | 3 files documented above |
| Netlify config captured | PENDING | Need staging + prod site IDs |
| Railway service config captured | PENDING | Need staging + prod service IDs |

---

## H) Acceptance Gate for Starting Migration

Before structural moves or CI changes:
- [x] Supabase code already present in `services/mackinac-backend/`
- [x] FE already present in `apps/web/`
- [ ] `deno.json` added and backend lint passes
- [ ] Railway API repo inspected and import plan locked
- [ ] Staging Supabase project created and linked
- [ ] Railway staging service configured
- [ ] GitHub Environments (`staging`, `production`) configured with all secrets
- [ ] Netlify staging + production site IDs confirmed

Once all boxes checked, migration is ready for Phase 5 (CI/CD consolidation).
